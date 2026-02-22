const app = require('./app');
const env = require('./config/env');

const port = env.port;

const server = app.listen(port, () => {
  console.log(`[server] Running on port ${port}`);
});

process.on('unhandledRejection', (reason) => {
  console.error('[server] Unhandled promise rejection:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[server] Uncaught exception:', error);
});

module.exports = server;
