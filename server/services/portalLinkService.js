const PortalLinkSetting = require('../models/PortalLinkSetting');

const SETTING_KEY = 'portalLink';
const DEFAULT_NAME = 'Portal Link';
const DEFAULT_STATUS = 1; // Active by default when first introduced

// Retrieve the singleton Portal Link setting, creating it (Active) on first access.
const getPortalLinkSetting = async () => {
  let setting = await PortalLinkSetting.findOne({ key: SETTING_KEY });
  if (!setting) {
    setting = await PortalLinkSetting.create({
      key: SETTING_KEY,
      name: DEFAULT_NAME,
      status: DEFAULT_STATUS,
    });
  }
  return setting;
};

// Persist the Portal Link setting (name and/or Active/Inactive status).
const updatePortalLinkSetting = async (payload = {}, editorName) => {
  const setting = await getPortalLinkSetting();

  if (payload.name !== undefined) {
    const name = String(payload.name).trim();
    setting.name = name || DEFAULT_NAME;
  }

  if (payload.status !== undefined) {
    setting.status = payload.status ? 1 : 0;
  }

  setting.updatedBy = editorName || 'System';
  setting.updatedAt = new Date();

  await setting.save();
  return setting;
};

module.exports = {
  getPortalLinkSetting,
  updatePortalLinkSetting,
};