# Multi-Tenant WhatsApp SaaS Platform

Production-ready SaaS starter with strict tenant isolation (`user_id`), JWT auth, WhatsApp Cloud API webhook automation, and Gemini-powered sales replies.

## Folder Structure

```text
.
+-- backend
|   +-- .env.example
|   +-- package.json
|   +-- schema.sql
|   +-- src
|       +-- app.js
|       +-- server.js
|       +-- config
|       |   +-- db.js
|       |   +-- env.js
|       +-- controllers
|       |   +-- authController.js
|       |   +-- productController.js
|       |   +-- webhookController.js
|       |   +-- whatsappConnectionController.js
|       +-- middleware
|       |   +-- auth.js
|       |   +-- errorHandler.js
|       +-- routes
|       |   +-- authRoutes.js
|       |   +-- productRoutes.js
|       |   +-- webhookRoutes.js
|       |   +-- whatsappConnectionRoutes.js
|       +-- services
|       |   +-- aiService.js
|       |   +-- whatsappService.js
|       +-- utils
|           +-- asyncHandler.js
|           +-- errorUtils.js
|           +-- httpError.js
|           +-- logger.js
+-- frontend
    +-- .env.example
    +-- index.html
    +-- package.json
    +-- vite.config.js
    +-- src
        +-- App.jsx
        +-- main.jsx
        +-- styles.css
        +-- api
        |   +-- client.js
        +-- components
        |   +-- ProtectedRoute.jsx
        +-- context
        |   +-- AuthContext.jsx
        +-- pages
            +-- DashboardPage.jsx
            +-- LoginPage.jsx
            +-- RegisterPage.jsx
```

## Backend Setup

1. Install dependencies:

```bash
cd backend
npm install
```

2. Create `.env` from `.env.example` and fill all values.

3. Create schema:

```bash
mysql -u root -p < schema.sql
```

4. Start backend:

```bash
npm run dev
```

Backend default URL: `http://localhost:5000`

## API Summary

### Public

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/webhook` (Meta verify challenge)
- `POST /api/webhook` (incoming WhatsApp events)

### Private (JWT required)

- `GET /api/products`
- `POST /api/products`
- `DELETE /api/products/:id`
- `GET /api/whatsapp/connections`
- `POST /api/whatsapp/connections`

## Webhook Behavior

- Returns `200` immediately for incoming webhook POST requests to avoid Meta retries.
- Processes webhook payload asynchronously (`setImmediate`) and logs a trace ID for each request.
- Parses and handles both incoming `messages` and delivery/read `statuses` events.
- Applies in-memory message ID deduplication to avoid duplicate replies on repeated webhook deliveries.
- Enforces WhatsApp 24-hour customer care window before sending free-form replies.
- Logs full Gemini and WhatsApp API errors (including HTTP status and response payloads when available).
- Uses fallback messaging only when `AI_FALLBACK_ENABLED=true` and `AI_FALLBACK_MESSAGE` is configured.

## Environment Variables

Required:

- `PORT`
- `DB_HOST`
- `DB_USER`
- `DB_NAME`
- `JWT_SECRET`
- `GEMINI_API_KEY`
- `WHATSAPP_VERIFY_TOKEN`

Common optional:

- `DB_PASSWORD` (can be empty locally)
- `GEMINI_MODEL` (default `gemini-1.5-flash`)
- `CORS_ORIGIN`

Webhook/WhatsApp tuning optional:

- `WHATSAPP_API_VERSION` (default `v21.0`)
- `WHATSAPP_SEND_TIMEOUT_MS` (default `30000`)
- `WHATSAPP_MAX_RETRIES` (default `3`)
- `WHATSAPP_RETRY_BASE_DELAY_MS` (default `700`)
- `WHATSAPP_RETRY_MAX_DELAY_MS` (default `5000`)
- `WHATSAPP_CUSTOMER_CARE_WINDOW_HOURS` (default `24`)
- `WEBHOOK_MESSAGE_DEDUP_TTL_MS` (default `1800000`)
- `AI_FALLBACK_ENABLED` (default `false`)
- `AI_FALLBACK_MESSAGE` (required only when fallback is enabled)

## Example Logs

Success flow:

```text
[2026-02-22T10:15:00.220Z] [webhook] [INFO] Webhook accepted for async processing { traceId: "..." }
[2026-02-22T10:15:00.445Z] [ai] [INFO] Gemini reply generated successfully { replyLength: 142 }
[2026-02-22T10:15:00.803Z] [whatsapp] [INFO] WhatsApp message sent { attempt: 1, messageId: "wamid.HBg..." }
```

Gemini error flow:

```text
[2026-02-22T10:20:03.110Z] [ai] [ERROR] Gemini API request failed {
  model: "gemini-1.5-flash",
  error: { name: "Error", message: "...", stack: "..." }
}
```

WhatsApp token/API error flow:

```text
[2026-02-22T10:21:40.912Z] [whatsapp] [ERROR] WhatsApp API request failed {
  status: 401,
  graphErrorCode: 190,
  error: { response: { data: { error: { message: "...", code: 190 } } } }
}
```
