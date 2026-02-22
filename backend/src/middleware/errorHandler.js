const logger = require('../utils/logger');

function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;

  if (statusCode >= 500) {
    logger.error('http', 'Unhandled application error', err, {
      method: req.method,
      path: req.originalUrl
    });
  }

  res.status(statusCode).json({
    message: err.message || 'Internal server error'
  });
}

module.exports = errorHandler;
