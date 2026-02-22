const express = require('express');
const authenticateToken = require('../middleware/auth');
const { upsertConnection, getConnections } = require('../controllers/whatsappConnectionController');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getConnections);
router.post('/', upsertConnection);

module.exports = router;
