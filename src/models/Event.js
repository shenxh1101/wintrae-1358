const mongoose = require('mongoose');

const QuestionSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  type: {
    type: String,
    enum: ['text', 'single_choice', 'multiple_choice', 'boolean'],
    default: 'text'
  },
  options: [{
    type: String,
    trim: true
  }],
  required: {
    type: Boolean,
    default: false
  }
});

const CancelRuleSchema = new mongoose.Schema({
  allowCancel: {
    type: Boolean,
    default: true
  },
  cancelDeadline: {
    type: Date
  },
  cancelPenalty: {
    type: String,
    enum: ['none', 'warning', 'ban'],
    default: 'none'
  }
});

const EventSchema = new mongoose.Schema({
  club: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Club',
    required: [true, '请选择所属社团']
  },
  title: {
    type: String,
    required: [true, '请提供活动标题'],
    trim: true,
    maxlength: [200, '活动标题不能超过200个字符']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [2000, '活动描述不能超过2000个字符']
  },
  coverImage: {
    type: String,
    trim: true
  },
  startTime: {
    type: Date,
    required: [true, '请提供活动开始时间']
  },
  endTime: {
    type: Date,
    required: [true, '请提供活动结束时间']
  },
  location: {
    type: String,
    required: [true, '请提供活动地点'],
    trim: true
  },
  maxParticipants: {
    type: Number,
    required: [true, '请提供人数上限'],
    min: [1, '人数上限至少为1']
  },
  currentParticipants: {
    type: Number,
    default: 0
  },
  waitlistEnabled: {
    type: Boolean,
    default: true
  },
  waitlistMax: {
    type: Number,
    default: 50
  },
  registrationStartTime: {
    type: Date,
    default: Date.now
  },
  registrationEndTime: {
    type: Date
  },
  questions: [QuestionSchema],
  cancelRule: CancelRuleSchema,
  checkInStartTime: {
    type: Date
  },
  checkInEndTime: {
    type: Date
  },
  lateThreshold: {
    type: Number,
    default: 15
  },
  organizer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  status: {
    type: String,
    enum: ['draft', 'published', 'ongoing', 'completed', 'cancelled'],
    default: 'draft'
  },
  tags: [{
    type: String,
    trim: true
  }],
  checkInCode: {
    type: String,
    unique: true,
    sparse: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

EventSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

EventSchema.index({ club: 1, startTime: -1 });
EventSchema.index({ status: 1, startTime: 1 });

module.exports = mongoose.model('Event', EventSchema);
