const asyncHandler = require('../utils/asyncHandler');
const gmailService = require('../services/gmailService');
const GmailOAuthState = require('../models/GmailOAuthState');
const crypto = require('crypto');

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const generateSecureState = () => crypto.randomBytes(32).toString('base64url');

const connectGmail = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const state = generateSecureState();
  const expiresAt = new Date(Date.now() + OAUTH_STATE_TTL_MS);

  await GmailOAuthState.create({
    state,
    userId,
    expiresAt,
    used: false,
  });

  const authUrl = gmailService.generateAuthUrl(state);
  res.json({ success: true, authUrl });
});

const gmailCallback = asyncHandler(async (req, res) => {
  const { code, state, error } = req.query;

  const frontendUrl = process.env.CLIENT_URL;
  if (!frontendUrl) {
    console.error('❌ CLIENT_URL environment variable is not set');
    return res.status(500).json({ success: false, message: 'Server configuration error: CLIENT_URL not set' });
  }
  const redirectBase = `${frontendUrl}/dashboard/mail`;

  // Handle Google access_denied
  if (error) {
    return res.redirect(`${redirectBase}?gmail=error&message=Google authorization denied: ${error}`);
  }

  if (!code) {
    return res.redirect(`${redirectBase}?gmail=error&message=Authorization code is required`);
  }
  if (!state) {
    return res.redirect(`${redirectBase}?gmail=error&message=OAuth state is missing`);
  }

  // Find and validate OAuth state
  const oauthState = await GmailOAuthState.findOne({ state, used: false });
  if (!oauthState) {
    return res.redirect(`${redirectBase}?gmail=error&message=Invalid or expired OAuth state.`);
  }

  if (oauthState.expiresAt < new Date()) {
    return res.redirect(`${redirectBase}?gmail=error&message=OAuth state has expired. Please try again.`);
  }

  const userId = oauthState.userId;

  try {
    const result = await gmailService.connectGmail(userId, code, state);

    // Mark state as used
    oauthState.used = true;
    await oauthState.save();

    return res.redirect(`${redirectBase}?gmail=connected&email=${encodeURIComponent(result.email)}`);
  } catch (err) {
    return res.redirect(`${redirectBase}?gmail=error&message=${encodeURIComponent(err.message || 'Failed to connect Gmail')}`);
  }
});

const gmailStatus = asyncHandler(async (req, res) => {
  const status = await gmailService.getConnectionStatus(req.user._id);
  res.json({ success: true, ...status });
});

const disconnectGmail = asyncHandler(async (req, res) => {
  const result = await gmailService.disconnectGmail(req.user._id);
  res.json({ success: true, ...result });
});

module.exports = {
  connectGmail,
  gmailCallback,
  gmailStatus,
  disconnectGmail,
};
