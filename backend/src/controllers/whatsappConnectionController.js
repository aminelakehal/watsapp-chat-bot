const db = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');

function maskToken(token) {
  if (!token || token.length < 8) {
    return '********';
  }

  const visible = token.slice(-6);
  return `********${visible}`;
}

const upsertConnection = asyncHandler(async (req, res) => {
  const { phone_number_id, access_token } = req.body;
  const userId = req.user?.id;
  const phoneNumberId = typeof phone_number_id === 'string' ? phone_number_id.trim() : '';
  const accessToken = typeof access_token === 'string' ? access_token.trim() : '';

  if (!userId) {
    throw new HttpError('Unauthorized', 401);
  }

  if (!phoneNumberId || !accessToken) {
    throw new HttpError('phone_number_id and access_token are required', 400);
  }

  const updateResult = await db.query(
    'UPDATE whatsapp_connections SET access_token = ? WHERE user_id = ? AND phone_number_id = ?',
    [accessToken, userId, phoneNumberId]
  );

  if (updateResult.affectedRows === 0) {
    try {
      await db.query(
        'INSERT INTO whatsapp_connections (user_id, phone_number_id, access_token) VALUES (?, ?, ?)',
        [userId, phoneNumberId, accessToken]
      );
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new HttpError('This phone_number_id is already connected to another tenant', 409);
      }
      throw error;
    }
  }

  res.status(200).json({
    message: 'WhatsApp connection saved successfully'
  });
});

const getConnections = asyncHandler(async (req, res) => {
  const userId = req.user?.id;

  if (!userId) {
    throw new HttpError('Unauthorized', 401);
  }

  const connections = await db.query(
    'SELECT id, phone_number_id, access_token FROM whatsapp_connections WHERE user_id = ? ORDER BY id DESC',
    [userId]
  );

  res.json(
    connections.map((connection) => ({
      id: connection.id,
      phone_number_id: connection.phone_number_id,
      access_token: maskToken(connection.access_token)
    }))
  );
});

module.exports = {
  upsertConnection,
  getConnections
};
