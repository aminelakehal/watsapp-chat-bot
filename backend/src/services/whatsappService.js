const axios = require('axios');
const env = require('../config/env');
const logger = require('../utils/logger');

class WhatsAppSendError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'WhatsAppSendError';
    this.cause = cause;
  }
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function computeBackoffDelay(attempt) {
  const base = env.whatsappRetryBaseDelayMs;
  const maxDelay = env.whatsappRetryMaxDelayMs;
  const expDelay = Math.min(maxDelay, base * (2 ** (attempt - 1)));
  const jitter = Math.floor(Math.random() * 250);
  return expDelay + jitter;
}

function isRetryableWhatsAppError(error) {
  const status = error.response?.status;
  if (status === 429) {
    return true;
  }
  if (typeof status === 'number' && status >= 500) {
    return true;
  }

  // Network-level failures from axios where response is not available.
  return Boolean(error.code && ['ECONNABORTED', 'ENOTFOUND', 'ECONNRESET', 'ETIMEDOUT'].includes(error.code));
}

function normalizeMessageBody(message) {
  const normalized = typeof message === 'string' ? message.trim() : '';
  if (!normalized) {
    throw new WhatsAppSendError('Missing required WhatsApp message parameter: message');
  }
  return normalized;
}

async function sendWhatsAppMessage({ phoneNumberId, accessToken, to, message, context = {} }) {
  if (!phoneNumberId || typeof phoneNumberId !== 'string' || !phoneNumberId.trim()) {
    throw new WhatsAppSendError('Missing required WhatsApp message parameter: phoneNumberId');
  }
  if (!accessToken || typeof accessToken !== 'string' || !accessToken.trim()) {
    throw new WhatsAppSendError('Missing required WhatsApp message parameter: accessToken');
  }
  if (!to || typeof to !== 'string' || !to.trim()) {
    throw new WhatsAppSendError('Missing required WhatsApp message parameter: to');
  }

  const messageBody = normalizeMessageBody(message);
  const endpoint = `https://graph.facebook.com/${env.whatsappApiVersion}/${phoneNumberId}/messages`;
  const maxAttempts = env.whatsappMaxRetries;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      logger.info('whatsapp', 'Sending WhatsApp message', {
        attempt,
        maxAttempts,
        to,
        phoneNumberId,
        ...context
      });

      const response = await axios.post(
        endpoint,
        {
          messaging_product: 'whatsapp',
          to: to.trim(),
          type: 'text',
          text: { body: messageBody }
        },
        {
          timeout: env.whatsappSendTimeoutMs,
          headers: {
            Authorization: `Bearer ${accessToken.trim()}`,
            'Content-Type': 'application/json'
          }
        }
      );

      logger.info('whatsapp', 'WhatsApp message sent', {
        attempt,
        messageId: response.data?.messages?.[0]?.id,
        to,
        ...context
      });
      return response.data;
    } catch (error) {
      const retryable = isRetryableWhatsAppError(error);
      const status = error.response?.status;

      logger.error('whatsapp', 'WhatsApp API request failed', error, {
        attempt,
        maxAttempts,
        retryable,
        status,
        to,
        phoneNumberId,
        graphErrorCode: error.response?.data?.error?.code,
        graphErrorSubcode: error.response?.data?.error?.error_subcode,
        ...context
      });

      if (!retryable || attempt >= maxAttempts) {
        if (status === 401 || status === 403) {
          throw new WhatsAppSendError('WhatsApp API rejected access token (invalid/expired token)', error);
        }
        throw new WhatsAppSendError('WhatsApp API send failed after retries', error);
      }

      const waitMs = computeBackoffDelay(attempt);
      logger.warn('whatsapp', 'Retrying WhatsApp send after backoff', {
        waitMs,
        nextAttempt: attempt + 1,
        ...context
      });
      await delay(waitMs);
    }
  }

  throw new WhatsAppSendError('Unexpected send failure');
}

function isWithinCustomerCareWindow(messageTimestamp, windowHours = env.customerCareWindowHours) {
  const messageTimeSeconds = Number.parseInt(String(messageTimestamp), 10);
  if (Number.isNaN(messageTimeSeconds)) {
    return false;
  }

  const nowMs = Date.now();
  const messageMs = messageTimeSeconds * 1000;
  const ageMs = nowMs - messageMs;
  return ageMs >= 0 && ageMs <= windowHours * 60 * 60 * 1000;
}

module.exports = {
  sendWhatsAppMessage,
  isWithinCustomerCareWindow,
  WhatsAppSendError
};
