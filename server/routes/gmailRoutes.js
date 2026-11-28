const express = require('express');
const router = express.Router();
const {
  connectGmail,
  gmailCallback,
  gmailStatus,
  disconnectGmail,
} = require('../controllers/gmailController');
const { protect } = require('../middleware/authMiddleware');

// Initiate Gmail OAuth connection — requires Tool JWT authentication
router.get('/connect', protect, connectGmail);

// Google OAuth callback — NO Tool JWT (Google redirects browser here without it)
router.get('/oauth/callback', gmailCallback);

// Check Gmail connection status — requires Tool JWT authentication
router.get('/status', protect, gmailStatus);

// Disconnect Gmail account — requires Tool JWT authentication
router.post('/disconnect', protect, disconnectGmail);

module.exports = router;
