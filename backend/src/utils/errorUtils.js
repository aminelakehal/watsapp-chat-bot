function serializeError(error, depth = 0) {
  if (!error) {
    return { message: 'Unknown error' };
  }

  if (depth > 2) {
    return { message: error.message || String(error) };
  }

  const serialized = {
    name: error.name,
    message: error.message,
    stack: error.stack,
    code: error.code,
    status: error.status,
    statusCode: error.statusCode
  };

  if (error.config) {
    serialized.request = {
      method: error.config.method,
      url: error.config.url,
      timeout: error.config.timeout
    };
  }

  if (error.response) {
    serialized.response = {
      status: error.response.status,
      statusText: error.response.statusText,
      headers: error.response.headers,
      data: error.response.data
    };
  }

  if (error.cause) {
    serialized.cause = serializeError(error.cause, depth + 1);
  }

  return serialized;
}

module.exports = {
  serializeError
};
