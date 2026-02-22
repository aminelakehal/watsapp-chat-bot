const express = require('express');
const authenticateToken = require('../middleware/auth');
const { getProducts, createProduct, deleteProduct } = require('../controllers/productController');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getProducts);
router.post('/', createProduct);
router.delete('/:id', deleteProduct);

module.exports = router;
