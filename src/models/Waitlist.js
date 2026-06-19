const mongoose = require('mongoose');

const AnswerSchema = new mongoose.Schema({
  questionId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  answer: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  }
});

const WaitlistSchema = new mongoose.Schema({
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
  answers: [AnswerSchema],
  position: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['waiting', 'promoted', 'cancelled', 'expired'],
    default: 'waiting'
  },
  addedAt: {
    type: Date,
    default: Date.now
  },
  promotedAt: {
    type: Date
  },
  cancelledAt: {
    type: Date
  }
});

WaitlistSchema.index({ event: 1, user: 1 }, { unique: true });
WaitlistSchema.index({ event: 1, position: 1 });

module.exports = mongoose.model('Waitlist', WaitlistSchema);
