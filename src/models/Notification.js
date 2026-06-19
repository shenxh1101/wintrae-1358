const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema({
  event: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event'
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  recipients: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }],
  recipientType: {
    type: String,
    enum: ['registered', 'waitlisted', 'not_checked_in', 'all', 'custom'],
    default: 'custom'
  },
  title: {
    type: String,
    required: [true, '请提供通知标题'],
    trim: true,
    maxlength: [200, '通知标题不能超过200个字符']
  },
  content: {
    type: String,
    required: [true, '请提供通知内容'],
    trim: true,
    maxlength: [5000, '通知内容不能超过5000个字符']
  },
  type: {
    type: String,
    enum: ['reminder', 'update', 'cancellation', 'info'],
    default: 'info'
  },
  readBy: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    readAt: {
      type: Date,
      default: Date.now
    }
  }],
  scheduledAt: {
    type: Date,
    default: Date.now
  },
  sentAt: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['draft', 'sending', 'sent', 'failed'],
    default: 'sent'
  }
});

NotificationSchema.index({ 'recipients.user': 1, createdAt: -1 });
NotificationSchema.index({ event: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', NotificationSchema);
