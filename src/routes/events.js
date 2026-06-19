const express = require('express');
const {
  getEvents,
  getEvent,
  createEvent,
  updateEvent,
  deleteEvent,
  generateCheckInCode,
  exportCheckInCode,
  getEventStats
} = require('../controllers/eventController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.route('/')
  .get(protect, getEvents)
  .post(protect, authorize('club_admin', 'admin'), createEvent);

router.route('/:id')
  .get(protect, getEvent)
  .put(protect, updateEvent)
  .delete(protect, authorize('club_admin', 'admin'), deleteEvent);

router.route('/:id/checkin-code')
  .post(protect, generateCheckInCode)
  .get(protect, exportCheckInCode);

router.route('/:id/stats')
  .get(protect, getEventStats);

module.exports = router;
