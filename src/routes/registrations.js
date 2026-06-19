const express = require('express');
const {
  getRegistrations,
  getRegistration,
  createRegistration,
  updateRegistration,
  cancelRegistration,
  getRegistrationList
} = require('../controllers/registrationController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.route('/')
  .get(protect, getRegistrations)
  .post(protect, createRegistration);

router.route('/:id')
  .get(protect, getRegistration)
  .put(protect, updateRegistration);

router.route('/:id/cancel')
  .post(protect, cancelRegistration);

router.route('/event/:eventId/list')
  .get(protect, authorize('club_admin', 'admin'), getRegistrationList);

module.exports = router;
