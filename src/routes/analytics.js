const express = require('express');
const {
  getRegistrationTrend,
  getPromotionRecords,
  getNoShowList,
  getOverallAnalytics,
  getEventAnalyticsList
} = require('../controllers/analyticsController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.route('/trend')
  .get(protect, authorize('club_admin', 'admin'), getRegistrationTrend);

router.route('/promotions')
  .get(protect, authorize('club_admin', 'admin'), getPromotionRecords);

router.route('/overview')
  .get(protect, authorize('club_admin', 'admin'), getOverallAnalytics);

router.route('/events')
  .get(protect, authorize('club_admin', 'admin'), getEventAnalyticsList);

router.route('/event/:eventId/noshow')
  .get(protect, authorize('club_admin', 'admin'), getNoShowList);

module.exports = router;
