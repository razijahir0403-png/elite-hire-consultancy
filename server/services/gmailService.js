const { google } = require('googleapis');
const GmailConnection = require('../models/GmailConnection');
const { encrypt, decrypt } = require('../config/encryption');
const AppError = require('../utils/AppError');

const requiredGoogleEnv = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'];
const missingGoogleEnv = requiredGoogleEnv.filter((key) => !process.env[key]);
if (missingGoogleEnv.length > 0) {
  throw new Error(
    `Missing required Gmail OAuth environment variables: ${missingGoogleEnv.join(', ')}. ` +
      'Configure these on the backend (Render) environment. Secret values are not logged.'
  );
}

const oAuth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.modify',
];

const generateAuthUrl = (state) => {
  return oAuth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES,
    state,
    response_type: 'code',
    redirect_uri: process.env.GOOGLE_REDIRECT_URI,
  });
};

const exchangeCodeForTokens = async (code) => {
  const { tokens } = await oAuth2Client.getToken(code);
  return tokens;
};

const getGmailProfile = async (accessToken) => {
  oAuth2Client.setCredentials({ access_token: accessToken });
  const gmail = google.gmail({ version: 'v1', auth: oAuth2Client });
  const profile = await gmail.users.getProfile({ userId: 'me' });
  return profile.data;
};

const connectGmail = async (userId, code, state) => {
  const tokens = await exchangeCodeForTokens(code);

  const profile = await getGmailProfile(tokens.access_token);
  const email = profile.emailAddress;

  const expiresAt = tokens.expiry_date ? new Date(tokens.expiry_date) : null;

  // Preserve existing refresh token if Google does not return a new one
  // (e.g., user already granted consent previously). Check both active and
  // soft-deleted connections so reconnection can reuse a valid refresh token.
  let refreshToken = tokens.refresh_token;
  if (!refreshToken) {
    const existing = await GmailConnection.findOne({ user: userId, isDeleted: { $ne: true } });
    if (existing) {
      refreshToken = decrypt(existing.encryptedRefreshToken);
    }
    if (!refreshToken) {
      const softDeleted = await GmailConnection.findOne({ user: userId, isDeleted: true });
      if (softDeleted) {
        refreshToken = decrypt(softDeleted.encryptedRefreshToken);
      }
    }
  }

  if (!refreshToken) {
    throw new AppError('Unable to obtain refresh token. Please revoke access in your Google Account and try again.', 400);
  }

  const updateData = {
    user: userId,
    email,
    encryptedAccessToken: encrypt(tokens.access_token),
    encryptedRefreshToken: encrypt(refreshToken),
    accessTokenExpiresAt: expiresAt,
    isDeleted: false,
  };

  try {
    const connection = await GmailConnection.findOneAndUpdate(
      { user: userId },
      updateData,
      { upsert: true, new: true, setDefaultsOnInsert: true, includeDeleted: true }
    );
    return { email, connectedAt: connection.connectedAt };
  } catch (err) {
    // Recover from E11000 duplicate-key race condition: another concurrent
    // callback may have inserted/updated the record first. Update the existing
    // active document for this user instead of inserting a duplicate.
    if (err.code === 11000) {
      const connection = await GmailConnection.findOneAndUpdate(
        { user: userId, isDeleted: { $ne: true } },
        updateData,
        { new: true }
      );
      return { email, connectedAt: connection.connectedAt };
    }
    throw err;
  }
};

const getValidAccessToken = async (userId) => {
  const connection = await GmailConnection.findOne({ user: userId, isDeleted: { $ne: true } });
  if (!connection) {
    throw new AppError('Gmail not connected', 404);
  }

  let accessToken = decrypt(connection.encryptedAccessToken);
  const now = Date.now();

  const expiresAt = connection.accessTokenExpiresAt ? connection.accessTokenExpiresAt.getTime() : 0;
  if (!expiresAt || now >= expiresAt - 5 * 60 * 1000) {
    oAuth2Client.setCredentials({
      refresh_token: decrypt(connection.encryptedRefreshToken),
    });
    const { credentials } = await oAuth2Client.refreshAccessToken();
    accessToken = credentials.access_token;

    await GmailConnection.findOneAndUpdate(
      { user: userId },
      {
        encryptedAccessToken: encrypt(credentials.access_token),
        accessTokenExpiresAt: credentials.expiry_date ? new Date(credentials.expiry_date) : null,
      }
    );
  }

  return accessToken;
};

const getConnectionStatus = async (userId) => {
  const connection = await GmailConnection.findOne({ user: userId, isDeleted: { $ne: true } });
  if (!connection) {
    return { connected: false };
  }
  return {
    connected: true,
    email: connection.email,
    connectedAt: connection.connectedAt,
  };
};

const disconnectGmail = async (userId) => {
  const connection = await GmailConnection.findOneAndUpdate(
    { user: userId, isDeleted: { $ne: true } },
    { isDeleted: true },
    { new: true }
  );
  if (!connection) {
    throw new AppError('Gmail connection not found', 404);
  }
  return { message: 'Gmail disconnected successfully' };
};

module.exports = {
  oAuth2Client,
  generateAuthUrl,
  connectGmail,
  getValidAccessToken,
  getConnectionStatus,
  disconnectGmail,
};
