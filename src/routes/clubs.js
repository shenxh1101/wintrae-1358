const express = require('express');
const {
  getClubs,
  getClub,
  createClub,
  updateClub,
  deleteClub,
  addMember,
  removeMember
} = require('../controllers/clubController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.route('/')
  .get(protect, getClubs)
  .post(protect, authorize('club_admin', 'admin'), createClub);

router.route('/:id')
  .get(protect, getClub)
  .put(protect, updateClub)
  .delete(protect, authorize('admin'), deleteClub);

router.route('/:id/members')
  .post(protect, addMember)
  .delete(protect, removeMember);

module.exports = router;
