const mongoose = require('mongoose');

const portalLinkSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'portalLink',
    },
    name: {
      type: String,
      required: true,
      trim: true,
      default: 'Portal Link',
    },
    // 1 = Active, 0 = Inactive
    status: {
      type: Number,
      required: true,
      default: 1,
      min: 0,
      max: 1,
    },
    updatedBy: {
      type: String,
      default: 'System',
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: 'portalLinkSettings',
  }
);

module.exports = mongoose.model('PortalLinkSetting', portalLinkSettingSchema);