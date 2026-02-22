const jwt = require('jsonwebtoken');
const env = require('../config/env');

function authenticateToken(req, res, next) {
  if (req.method === 'OPTIONS') {
    return next();
  }

  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ message: 'Unauthorized: Authorization header is required' });
  }

  const bearerMatch = typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(.+)$/i) : null;

  if (!bearerMatch) {
    return res.status(401).json({ message: 'Unauthorized: Bearer token is required' });
  }

  const token = bearerMatch[1];
  if (!token) {
    return res.status(401).json({ message: 'Unauthorized: token is empty' });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);

    if (!payload || payload.userId === undefined) {
      return res.status(401).json({ message: 'Unauthorized: token payload missing userId' });
    }

    req.user = { id: payload.userId };
    return next();
  } catch (_error) {
    return res.status(401).json({ message: 'Unauthorized: token expired or invalid' });
  }
}

module.exports = authenticateToken;
