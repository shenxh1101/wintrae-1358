const express = require('express');
const {
  getNotifications,
  getNotification,
  getFilteredMembers,
  sendNotification,
  markAsRead,
  getUnreadCount,
  getEventStatsSummary
} = require('../controllers/notificationController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.route('/')
  .get(protect, getNotifications)
  .post(protect, authorize('club_admin', 'admin'), sendNotification);

router.route('/unread-count')
  .get(protect, getUnreadCount);

router.route('/event/:eventId/members')
  .get(protect, authorize('club_admin', 'admin'), getFilteredMembers);

router.route('/event/:eventId/summary')
  .get(protect, authorize('club_admin', 'admin'), getEventStatsSummary);

router.route('/:notificationId')
  .get(protect, getNotification);

router.route('/:notificationId/read')
  .post(protect, markAsRead);

module.exports = router;
