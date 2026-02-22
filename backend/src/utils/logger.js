const { serializeError } = require('./errorUtils');

function write(level, scope, message, meta) {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [${scope}] [${level}] ${message}`;

  if (meta === undefined) {
    console[level === 'ERROR' ? 'error' : level === 'WARN' ? 'warn' : 'log'](prefix);
    return;
  }

  console[level === 'ERROR' ? 'error' : level === 'WARN' ? 'warn' : 'log'](prefix, meta);
}

function info(scope, message, meta) {
  write('INFO', scope, message, meta);
}

function warn(scope, message, meta) {
  write('WARN', scope, message, meta);
}

function error(scope, message, err, meta) {
  const payload = {
    ...(meta || {}),
    error: serializeError(err)
  };
  write('ERROR', scope, message, payload);
}

module.exports = {
  info,
  warn,
  error
};
