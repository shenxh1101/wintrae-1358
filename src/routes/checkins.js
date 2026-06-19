const express = require('express');
const {
  getCheckIns,
  getEventCheckIns,
  verifyCheckIn,
  selfCheckIn,
  markAsLate,
  makeupCheckIn,
  getUserCheckInStatus
} = require('../controllers/checkInController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.route('/')
  .get(protect, getCheckIns);

router.route('/verify')
  .post(protect, authorize('club_admin', 'admin'), verifyCheckIn);

router.route('/self')
  .post(protect, selfCheckIn);

router.route('/makeup')
  .post(protect, authorize('club_admin', 'admin'), makeupCheckIn);

router.route('/event/:eventId')
  .get(protect, authorize('club_admin', 'admin'), getEventCheckIns);

router.route('/event/:eventId/status')
  .get(protect, getUserCheckInStatus);

router.route('/:checkInId/late')
  .put(protect, authorize('club_admin', 'admin'), markAsLate);

module.exports = router;
