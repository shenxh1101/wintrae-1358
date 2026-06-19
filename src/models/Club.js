const mongoose = require('mongoose');

const ClubSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, '请提供社团名称'],
    trim: true,
    maxlength: [100, '社团名称不能超过100个字符']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [1000, '社团描述不能超过1000个字符']
  },
  category: {
    type: String,
    enum: ['学术', '艺术', '体育', '科技', '公益', '文化', '其他'],
    default: '其他'
  },
  logo: {
    type: String,
    trim: true
  },
  coverImage: {
    type: String,
    trim: true
  },
  contactPerson: {
    type: String,
    trim: true
  },
  contactEmail: {
    type: String,
    trim: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      '请提供有效的邮箱地址'
    ]
  },
  contactPhone: {
    type: String,
    trim: true
  },
  advisors: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  admins: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  members: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  status: {
    type: String,
    enum: ['active', 'inactive', 'pending'],
    default: 'active'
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

ClubSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

ClubSchema.index({ name: 'text', description: 'text' });

module.exports = mongoose.model('Club', ClubSchema);
