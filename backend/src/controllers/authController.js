const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');

function createToken(user) {
  const secret = env.jwtSecret;

  if (!secret) {
    throw new HttpError('JWT_SECRET is not configured', 500);
  }

  return jwt.sign(
    {
      userId: user.id,
      email: user.email
    },
    secret,
    { expiresIn: '7d' }
  );
}

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalizedName || !normalizedEmail || typeof password !== 'string' || !password) {
    throw new HttpError('Name, email, and password are required', 400);
  }

  if (password.length < 8) {
    throw new HttpError('Password must be at least 8 characters', 400);
  }

  const existingUsers = await db.query('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
  if (existingUsers.length > 0) {
    throw new HttpError('Email already in use', 409);
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const insertResult = await db.query(
    'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
    [normalizedName, normalizedEmail, hashedPassword]
  );

  const user = {
    id: insertResult.insertId,
    name: normalizedName,
    email: normalizedEmail
  };

  const token = createToken(user);

  res.status(201).json({
    message: 'User registered successfully',
    token,
    user
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalizedEmail || typeof password !== 'string' || !password) {
    throw new HttpError('Email and password are required', 400);
  }

  const users = await db.query('SELECT id, name, email, password FROM users WHERE email = ?', [normalizedEmail]);
  const user = users[0];

  if (!user) {
    throw new HttpError('Invalid credentials', 401);
  }

  const passwordMatch = await bcrypt.compare(password, user.password);

  if (!passwordMatch) {
    throw new HttpError('Invalid credentials', 401);
  }

  const token = createToken(user);

  res.json({
    message: 'Login successful',
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email
    }
  });
});

module.exports = {
  register,
  login
};
