const mongoose = require('mongoose');
const softDeletePlugin = require('./plugins/softDeletePlugin');

const gmailConnectionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    encryptedAccessToken: {
      type: String,
      required: true,
    },
    encryptedRefreshToken: {
      type: String,
      required: true,
    },
    accessTokenExpiresAt: {
      type: Date,
      required: true,
    },
    connectedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: 'gmailConnections',
  }
);

gmailConnectionSchema.plugin(softDeletePlugin);

gmailConnectionSchema.index({ isDeleted: 1 });

module.exports = mongoose.model('GmailConnection', gmailConnectionSchema);
