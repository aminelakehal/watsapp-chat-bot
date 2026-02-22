const path = require('path');

require('dotenv').config({
  path: path.join(__dirname, '../../.env')
});

function parsePositiveInt(rawValue, key, fallback) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return fallback;
  }

  const parsed = Number.parseInt(rawValue, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${key}: must be a positive integer`);
  }

  return parsed;
}

function parseBoolean(rawValue, fallback = false) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return fallback;
  }

  return String(rawValue).toLowerCase() === 'true';
}

function requireNonEmpty(key) {
  const value = process.env[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value.trim();
}

const env = {
  port: parsePositiveInt(process.env.PORT, 'PORT', 5000),
  dbHost: requireNonEmpty('DB_HOST'),
  dbUser: requireNonEmpty('DB_USER'),
  // DB_PASSWORD can be empty string in local MySQL development setups.
  dbPassword: process.env.DB_PASSWORD ?? '',
  dbName: requireNonEmpty('DB_NAME'),
  jwtSecret: requireNonEmpty('JWT_SECRET'),
  geminiKey: requireNonEmpty('GEMINI_API_KEY'),
  geminiModel: requireNonEmpty('GEMINI_MODEL'),
  whatsappVerifyToken: requireNonEmpty('WHATSAPP_VERIFY_TOKEN'),
  whatsappApiVersion: (process.env.WHATSAPP_API_VERSION || 'v21.0').trim(),
  whatsappSendTimeoutMs: parsePositiveInt(process.env.WHATSAPP_SEND_TIMEOUT_MS, 'WHATSAPP_SEND_TIMEOUT_MS', 30000),
  whatsappMaxRetries: parsePositiveInt(process.env.WHATSAPP_MAX_RETRIES, 'WHATSAPP_MAX_RETRIES', 3),
  whatsappRetryBaseDelayMs: parsePositiveInt(
    process.env.WHATSAPP_RETRY_BASE_DELAY_MS,
    'WHATSAPP_RETRY_BASE_DELAY_MS',
    700
  ),
  whatsappRetryMaxDelayMs: parsePositiveInt(
    process.env.WHATSAPP_RETRY_MAX_DELAY_MS,
    'WHATSAPP_RETRY_MAX_DELAY_MS',
    5000
  ),
  webhookDedupTtlMs: parsePositiveInt(process.env.WEBHOOK_MESSAGE_DEDUP_TTL_MS, 'WEBHOOK_MESSAGE_DEDUP_TTL_MS', 1800000),
  customerCareWindowHours: parsePositiveInt(
    process.env.WHATSAPP_CUSTOMER_CARE_WINDOW_HOURS,
    'WHATSAPP_CUSTOMER_CARE_WINDOW_HOURS',
    24
  ),
  aiFallbackEnabled: parseBoolean(process.env.AI_FALLBACK_ENABLED, false),
  aiFallbackMessage: (process.env.AI_FALLBACK_MESSAGE || '').trim(),
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173').trim()
};

if (env.aiFallbackEnabled && !env.aiFallbackMessage) {
  throw new Error('AI_FALLBACK_ENABLED=true requires AI_FALLBACK_MESSAGE');
}

module.exports = env;
