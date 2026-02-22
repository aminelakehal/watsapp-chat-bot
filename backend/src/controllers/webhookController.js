const crypto = require('crypto');
const db = require('../config/db');
const env = require('../config/env');
const { generateSalesReply } = require('../services/aiService');
const { sendWhatsAppMessage, isWithinCustomerCareWindow } = require('../services/whatsappService');
const logger = require('../utils/logger');

// In-memory dedup cache prevents duplicate sends when Meta retries the same event.
const processedMessageIds = new Map();

function createTraceId() {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

function trimProcessedMessageCache() {
  const now = Date.now();
  for (const [messageId, processedAt] of processedMessageIds.entries()) {
    if (now - processedAt > env.webhookDedupTtlMs) {
      processedMessageIds.delete(messageId);
    }
  }
}

function isDuplicateMessage(messageId) {
  trimProcessedMessageCache();
  if (processedMessageIds.has(messageId)) {
    return true;
  }
  processedMessageIds.set(messageId, Date.now());
  return false;
}

function extractMessageText(message) {
  if (!message || typeof message !== 'object') {
    return '';
  }

  if (message.type === 'text') {
    return (message.text?.body || '').trim();
  }

  if (message.type === 'button') {
    return (message.button?.text || '').trim();
  }

  if (message.type === 'interactive') {
    const interactive = message.interactive || {};
    if (interactive.type === 'button_reply') {
      return (interactive.button_reply?.title || interactive.button_reply?.id || '').trim();
    }
    if (interactive.type === 'list_reply') {
      return (interactive.list_reply?.title || interactive.list_reply?.id || '').trim();
    }
  }

  return '';
}

async function saveMessage({ userId, customerNumber, content, direction, traceId, messageId }) {
  const normalizedContent = typeof content === 'string' ? content.trim() : '';
  if (!normalizedContent) {
    return;
  }

  try {
    await db.query(
      'INSERT INTO messages (user_id, customer_number, content, direction) VALUES (?, ?, ?, ?)',
      [userId, customerNumber, normalizedContent, direction]
    );
  } catch (error) {
    logger.error('webhook', 'Failed to persist message record', error, {
      traceId,
      userId,
      customerNumber,
      direction,
      messageId
    });
  }
}

async function loadTenantByPhoneNumberId(phoneNumberId, traceId) {
  const tenantRows = await db.query(
    'SELECT user_id, access_token FROM whatsapp_connections WHERE phone_number_id = ? LIMIT 1',
    [phoneNumberId]
  );

  if (!tenantRows.length) {
    logger.warn('webhook', 'No tenant mapping found for phone_number_id', {
      traceId,
      phoneNumberId
    });
    return null;
  }

  return tenantRows[0];
}

async function loadProductsForTenant(userId) {
  return db.query(
    'SELECT name, description, price, currency FROM products WHERE user_id = ? ORDER BY id DESC',
    [userId]
  );
}

async function processIncomingMessageEvent({ value, message, traceId, entryIndex, changeIndex, messageIndex }) {
  const messageId = message?.id;
  const messageType = message?.type;
  const phoneNumberId = value?.metadata?.phone_number_id;
  const customerNumber = message?.from;
  const customerMessage = extractMessageText(message);

  const commonContext = {
    traceId,
    entryIndex,
    changeIndex,
    messageIndex,
    messageId,
    messageType,
    phoneNumberId,
    customerNumber
  };

  if (!messageId) {
    logger.warn('webhook', 'Skipping message event: missing message id', commonContext);
    return;
  }

  if (isDuplicateMessage(messageId)) {
    logger.warn('webhook', 'Duplicate message detected, skipping processing', commonContext);
    return;
  }

  if (!phoneNumberId) {
    logger.warn('webhook', 'Skipping message event: missing phone_number_id in metadata', commonContext);
    return;
  }

  if (!customerNumber) {
    logger.warn('webhook', 'Skipping message event: missing customer phone number', commonContext);
    return;
  }

  if (!customerMessage) {
    logger.info('webhook', 'Ignoring unsupported/empty incoming message type', commonContext);
    return;
  }

  if (!isWithinCustomerCareWindow(message?.timestamp)) {
    logger.warn('webhook', 'Skipping reply: message outside WhatsApp 24h customer care window', {
      ...commonContext,
      messageTimestamp: message?.timestamp
    });
    return;
  }

  const tenant = await loadTenantByPhoneNumberId(phoneNumberId, traceId);
  if (!tenant) {
    return;
  }

  const userId = tenant.user_id;
  const accessToken = tenant.access_token;

  if (!accessToken || typeof accessToken !== 'string') {
    logger.warn('webhook', 'Skipping reply: tenant access token missing/invalid', {
      ...commonContext,
      userId
    });
    return;
  }

  await saveMessage({
    userId,
    customerNumber,
    content: customerMessage,
    direction: 'incoming',
    traceId,
    messageId
  });

  let aiReply;
  try {
    const products = await loadProductsForTenant(userId);
    aiReply = await generateSalesReply({
      products,
      customerMessage
    });
  } catch (error) {
    logger.error('webhook', 'AI reply generation failed', error, {
      ...commonContext,
      userId
    });

    if (!env.aiFallbackEnabled) {
      logger.warn('webhook', 'AI fallback is disabled, no message will be sent', {
        ...commonContext,
        userId
      });
      return;
    }

    aiReply = env.aiFallbackMessage;
    logger.warn('webhook', 'Using configured AI fallback message', {
      ...commonContext,
      userId
    });
  }

  try {
    await sendWhatsAppMessage({
      phoneNumberId,
      accessToken,
      to: customerNumber,
      message: aiReply,
      context: {
        traceId,
        userId,
        customerNumber,
        sourceMessageId: messageId
      }
    });
  } catch (error) {
    logger.error('webhook', 'Failed to send WhatsApp reply', error, {
      ...commonContext,
      userId
    });
    return;
  }

  await saveMessage({
    userId,
    customerNumber,
    content: aiReply,
    direction: 'outgoing',
    traceId,
    messageId
  });

  logger.info('webhook', 'Webhook message processed successfully', {
    ...commonContext,
    userId
  });
}

function processStatusEvent({ status, traceId, entryIndex, changeIndex, statusIndex }) {
  logger.info('webhook', 'Received WhatsApp status update', {
    traceId,
    entryIndex,
    changeIndex,
    statusIndex,
    status: status?.status,
    messageId: status?.id,
    recipientId: status?.recipient_id,
    timestamp: status?.timestamp,
    conversationId: status?.conversation?.id,
    expirationTimestamp: status?.conversation?.expiration_timestamp,
    pricingCategory: status?.pricing?.category
  });
}

async function processWebhookPayload(payload, traceId) {
  if (!payload || typeof payload !== 'object') {
    logger.warn('webhook', 'Received empty or invalid webhook payload', { traceId });
    return;
  }

  const entries = Array.isArray(payload.entry) ? payload.entry : [];
  if (!entries.length) {
    logger.warn('webhook', 'Webhook payload has no entries', {
      traceId,
      object: payload.object
    });
    return;
  }

  for (let entryIndex = 0; entryIndex < entries.length; entryIndex += 1) {
    const entry = entries[entryIndex];
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];

    if (!changes.length) {
      logger.info('webhook', 'Entry has no changes; skipping', {
        traceId,
        entryIndex
      });
      continue;
    }

    for (let changeIndex = 0; changeIndex < changes.length; changeIndex += 1) {
      const change = changes[changeIndex];
      const value = change?.value || {};

      if (Array.isArray(value.statuses)) {
        value.statuses.forEach((status, statusIndex) => {
          processStatusEvent({ status, traceId, entryIndex, changeIndex, statusIndex });
        });
      }

      if (Array.isArray(value.errors) && value.errors.length > 0) {
        logger.warn('webhook', 'Webhook payload contains provider errors', {
          traceId,
          entryIndex,
          changeIndex,
          errors: value.errors
        });
      }

      if (Array.isArray(value.messages)) {
        for (let messageIndex = 0; messageIndex < value.messages.length; messageIndex += 1) {
          try {
            await processIncomingMessageEvent({
              value,
              message: value.messages[messageIndex],
              traceId,
              entryIndex,
              changeIndex,
              messageIndex
            });
          } catch (error) {
            logger.error('webhook', 'Unhandled message-processing exception', error, {
              traceId,
              entryIndex,
              changeIndex,
              messageIndex
            });
          }
        }
      }

      if (!Array.isArray(value.messages) && !Array.isArray(value.statuses)) {
        logger.info('webhook', 'Unhandled webhook change type received', {
          traceId,
          entryIndex,
          changeIndex,
          field: change?.field,
          keys: Object.keys(value)
        });
      }
    }
  }
}

function verifyWebhook(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === env.whatsappVerifyToken) {
    logger.info('webhook', 'Webhook verification succeeded');
    return res.status(200).send(challenge);
  }

  logger.warn('webhook', 'Webhook verification failed', {
    mode,
    tokenProvided: Boolean(token)
  });
  return res.sendStatus(403);
}

function receiveWebhook(req, res) {
  const traceId = createTraceId();
  const payload = req.body;

  // Meta retries non-200 responses aggressively, so we ACK first and process async.
  res.status(200).json({ status: 'accepted' });

  setImmediate(async () => {
    try {
      logger.info('webhook', 'Webhook accepted for async processing', {
        traceId,
        object: payload?.object
      });
      await processWebhookPayload(payload, traceId);
    } catch (error) {
      logger.error('webhook', 'Unhandled webhook pipeline failure', error, { traceId });
    }
  });
}

module.exports = {
  verifyWebhook,
  receiveWebhook
};
