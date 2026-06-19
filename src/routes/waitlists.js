const express = require('express');
const {
  getWaitlists,
  getEventWaitlist,
  getUserPosition,
  joinWaitlist,
  leaveWaitlist,
  promoteWaitlist
} = require('../controllers/waitlistController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.route('/')
  .get(protect, getWaitlists)
  .post(protect, joinWaitlist);

router.route('/event/:eventId')
  .get(protect, authorize('club_admin', 'admin'), getEventWaitlist);

router.route('/event/:eventId/position')
  .get(protect, getUserPosition);

router.route('/event/:eventId/leave')
  .post(protect, leaveWaitlist);

router.route('/promote')
  .post(protect, authorize('club_admin', 'admin'), promoteWaitlist);

module.exports = router;
