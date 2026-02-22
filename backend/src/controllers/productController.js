const db = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');

const getProducts = asyncHandler(async (req, res) => {
  const products = await db.query(
    'SELECT id, name, description, price, currency FROM products WHERE user_id = ? ORDER BY id DESC',
    [req.user.id]
  );

  res.json(products);
});

const createProduct = asyncHandler(async (req, res) => {
  const { name, description, price, currency } = req.body;

  if (!name || !description || price === undefined || !currency) {
    throw new HttpError('name, description, price, and currency are required', 400);
  }

  const numericPrice = Number(price);

  if (Number.isNaN(numericPrice) || numericPrice < 0) {
    throw new HttpError('price must be a valid non-negative number', 400);
  }

  const result = await db.query(
    'INSERT INTO products (user_id, name, description, price, currency) VALUES (?, ?, ?, ?, ?)',
    [req.user.id, name.trim(), description.trim(), numericPrice, currency.trim().toUpperCase()]
  );

  const createdProducts = await db.query(
    'SELECT id, name, description, price, currency FROM products WHERE id = ? AND user_id = ?',
    [result.insertId, req.user.id]
  );

  res.status(201).json(createdProducts[0]);
});

const deleteProduct = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await db.query('DELETE FROM products WHERE id = ? AND user_id = ?', [id, req.user.id]);

  if (result.affectedRows === 0) {
    throw new HttpError('Product not found', 404);
  }

  res.status(204).send();
});

module.exports = {
  getProducts,
  createProduct,
  deleteProduct
};
