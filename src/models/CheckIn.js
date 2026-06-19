const mongoose = require('mongoose');

const CheckInSchema = new mongoose.Schema({
  event: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  registration: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Registration'
  },
  checkInTime: {
    type: Date,
    required: true,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['checked_in', 'late', 'makeup'],
    default: 'checked_in'
  },
  checkedInBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  method: {
    type: String,
    enum: ['qrcode', 'manual', 'self'],
    default: 'self'
  },
  note: {
    type: String,
    trim: true
  }
});

CheckInSchema.index({ event: 1, user: 1 }, { unique: true });
CheckInSchema.index({ event: 1, status: 1 });

module.exports = mongoose.model('CheckIn', CheckInSchema);
