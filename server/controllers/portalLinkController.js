const portalLinkService = require('../services/portalLinkService');
const asyncHandler = require('../utils/asyncHandler');

const getPortalLinkSetting = asyncHandler(async (req, res) => {
  const setting = await portalLinkService.getPortalLinkSetting();
  res.json(setting);
});

const updatePortalLinkSetting = asyncHandler(async (req, res) => {
  const setting = await portalLinkService.updatePortalLinkSetting(req.body, req.user.name);
  res.json(setting);
});

module.exports = {
  getPortalLinkSetting,
  updatePortalLinkSetting,
};