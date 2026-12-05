const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const {
  getPortalLinkSetting,
  updatePortalLinkSetting,
} = require('../controllers/portalLinkController');

const router = express.Router();

router.use(protect);

router.get('/', getPortalLinkSetting);
router.put('/', updatePortalLinkSetting);

module.exports = router;