const Event = require('../models/Event');
const Club = require('../models/Club');
const Registration = require('../models/Registration');
const Waitlist = require('../models/Waitlist');
const CheckIn = require('../models/CheckIn');
const { v4: uuidv4 } = require('uuid');
const QRCode = require('qrcode');

exports.getEvents = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      club,
      status,
      keyword,
      startDate,
      endDate
    } = req.query;

    const query = {};

    if (club) query.club = club;
    if (status) query.status = status;
    if (keyword) query.title = { $regex: keyword, $options: 'i' };
    if (startDate) query.startTime = { $gte: new Date(startDate) };
    if (endDate) query.startTime = { ...query.startTime, $lte: new Date(endDate) };

    const events = await Event.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ startTime: -1 })
      .populate('club', 'name logo')
      .populate('organizer', 'name studentId');

    const total = await Event.countDocuments(query);

    res.status(200).json({
      success: true,
      data: events,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.getEvent = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id)
      .populate('club', 'name logo description')
      .populate('organizer', 'name studentId email');

    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    res.status(200).json({
      success: true,
      data: event
    });
  } catch (error) {
    next(error);
  }
};

exports.createEvent = async (req, res, next) => {
  try {
    const { club: clubId } = req.body;

    const club = await Club.findById(clubId);
    if (!club) {
      return res.status(404).json({
        success: false,
        message: '社团不存在'
      });
    }

    const isAdmin = club.admins.some(
      (admin) => admin.toString() === req.user.id.toString()
    );

    if (!isAdmin && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '无权为该社团创建活动'
      });
    }

    const eventData = {
      ...req.body,
      organizer: req.user.id
    };

    const event = await Event.create(eventData);
    await event.populate('club', 'name');

    res.status(201).json({
      success: true,
      data: event
    });
  } catch (error) {
    next(error);
  }
};

exports.updateEvent = async (req, res, next) => {
  try {
    let event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    const isOrganizer = event.organizer.toString() === req.user.id.toString();

    const club = await Club.findById(event.club);
    const isClubAdmin = club?.admins.some(
      (admin) => admin.toString() === req.user.id.toString()
    );

    if (!isOrganizer && !isClubAdmin && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '无权修改此活动'
      });
    }

    event = await Event.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    }).populate('club', 'name');

    res.status(200).json({
      success: true,
      data: event
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteEvent = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    const club = await Club.findById(event.club);
    const isClubAdmin = club?.admins.some(
      (admin) => admin.toString() === req.user.id.toString()
    );

    if (!isClubAdmin && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '无权删除此活动'
      });
    }

    await Event.findByIdAndDelete(req.params.id);

    res.status(200).json({
      success: true,
      message: '活动已删除'
    });
  } catch (error) {
    next(error);
  }
};

exports.generateCheckInCode = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    const club = await Club.findById(event.club);
    const isClubAdmin = club?.admins.some(
      (admin) => admin.toString() === req.user.id.toString()
    );

    if (event.organizer.toString() !== req.user.id.toString() && !isClubAdmin && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '无权操作'
      });
    }

    const code = uuidv4().replace(/-/g, '').substring(0, 8).toUpperCase();
    event.checkInCode = code;
    await event.save();

    const qrData = JSON.stringify({ eventId: event._id, code });
    const qrCodeDataUrl = await QRCode.toDataURL(qrData);

    res.status(200).json({
      success: true,
      data: {
        code,
        qrCode: qrCodeDataUrl
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.exportCheckInCode = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    if (!event.checkInCode) {
      return res.status(400).json({
        success: false,
        message: '签到码尚未生成，请先生成签到码'
      });
    }

    const qrData = JSON.stringify({ eventId: event._id, code: event.checkInCode });
    const qrCodeDataUrl = await QRCode.toDataURL(qrData);

    res.status(200).json({
      success: true,
      data: {
        eventId: event._id,
        eventTitle: event.title,
        code: event.checkInCode,
        qrCode: qrCodeDataUrl,
        checkInStartTime: event.checkInStartTime || event.startTime,
        checkInEndTime: event.checkInEndTime || event.endTime
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.getEventStats = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    const registeredCount = await Registration.countDocuments({
      event: event._id,
      status: { $in: ['registered', 'checked_in'] }
    });

    const waitlistCount = await Waitlist.countDocuments({
      event: event._id,
      status: 'waiting'
    });

    const checkedInCount = await CheckIn.countDocuments({
      event: event._id
    });

    const lateCount = await CheckIn.countDocuments({
      event: event._id,
      status: 'late'
    });

    const makeupCount = await CheckIn.countDocuments({
      event: event._id,
      status: 'makeup'
    });

    const cancelledCount = await Registration.countDocuments({
      event: event._id,
      status: 'cancelled'
    });

    res.status(200).json({
      success: true,
      data: {
        eventId: event._id,
        eventTitle: event.title,
        maxParticipants: event.maxParticipants,
        registeredCount,
        waitlistCount,
        checkedInCount,
        lateCount,
        makeupCount,
        cancelledCount,
        attendanceRate: registeredCount > 0
          ? Math.round((checkedInCount / registeredCount) * 100)
          : 0
      }
    });
  } catch (error) {
    next(error);
  }
};
