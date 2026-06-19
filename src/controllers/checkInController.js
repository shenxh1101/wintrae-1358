const CheckIn = require('../models/CheckIn');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Club = require('../models/Club');

exports.getCheckIns = async (req, res, next) => {
  try {
    const { eventId, status, page = 1, limit = 50 } = req.query;
    const query = {};

    if (eventId) query.event = eventId;
    if (status) query.status = status;

    const checkIns = await CheckIn.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ checkInTime: -1 })
      .populate('event', 'title startTime endTime location')
      .populate('user', 'name studentId email department grade')
      .populate('checkedInBy', 'name studentId');

    const total = await CheckIn.countDocuments(query);

    res.status(200).json({
      success: true,
      data: checkIns,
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

exports.getEventCheckIns = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const {
      status,
      department,
      grade,
      keyword,
      page = 1,
      limit = 50
    } = req.query;

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    const query = { event: eventId };
    if (status) query.status = status;

    let checkIns = await CheckIn.find(query)
      .populate('user', 'name studentId email department grade phone')
      .populate('checkedInBy', 'name studentId')
      .sort({ checkInTime: 1 });

    if (department || grade || keyword) {
      checkIns = checkIns.filter((ci) => {
        const user = ci.user;
        if (!user) return false;
        if (department && user.department !== department) return false;
        if (grade && user.grade !== grade) return false;
        if (keyword) {
          const kw = keyword.toLowerCase();
          if (
            !user.name.toLowerCase().includes(kw) &&
            !user.studentId.toLowerCase().includes(kw)
          ) {
            return false;
          }
        }
        return true;
      });
    }

    const total = checkIns.length;
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const paginatedData = checkIns.slice(startIndex, endIndex);

    const stats = {
      total: await CheckIn.countDocuments({ event: eventId }),
      onTime: await CheckIn.countDocuments({ event: eventId, status: 'checked_in' }),
      late: await CheckIn.countDocuments({ event: eventId, status: 'late' }),
      makeup: await CheckIn.countDocuments({ event: eventId, status: 'makeup' })
    };

    res.status(200).json({
      success: true,
      data: paginatedData,
      stats,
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

exports.verifyCheckIn = async (req, res, next) => {
  try {
    const { eventId, code, userId } = req.body;
    const checkerId = req.user.id;
    const now = new Date();

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    if (event.checkInCode) {
      if (!code) {
        return res.status(400).json({
          success: false,
          message: '该活动需要签到码，请输入签到码'
        });
      }
      if (event.checkInCode !== code) {
        return res.status(400).json({
          success: false,
          message: '签到码无效'
        });
      }
    }

    if (event.checkInStartTime && now < new Date(event.checkInStartTime)) {
      return res.status(400).json({
        success: false,
        message: '签到尚未开始'
      });
    }

    if (event.checkInEndTime && now > new Date(event.checkInEndTime)) {
      return res.status(400).json({
        success: false,
        message: '签到已结束'
      });
    }

    const targetUserId = userId || req.user.id;

    const existingCheckIn = await CheckIn.findOne({
      event: eventId,
      user: targetUserId
    });

    if (existingCheckIn) {
      return res.status(400).json({
        success: false,
        message: '该用户已签到',
        data: existingCheckIn
      });
    }

    const registration = await Registration.findOne({
      event: eventId,
      user: targetUserId,
      status: { $in: ['registered', 'checked_in'] }
    });

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: '该用户未报名此活动'
      });
    }

    let status = 'checked_in';
    const lateThreshold = event.lateThreshold || 15;
    const eventStartTime = new Date(event.startTime);
    const lateTime = new Date(eventStartTime.getTime() + lateThreshold * 60 * 1000);

    if (now > lateTime) {
      status = 'late';
    }

    const checkIn = await CheckIn.create({
      event: eventId,
      user: targetUserId,
      registration: registration._id,
      checkInTime: now,
      status,
      checkedInBy: checkerId,
      method: userId ? 'manual' : 'self'
    });

    registration.status = 'checked_in';
    await registration.save();

    await checkIn.populate('user', 'name studentId department grade');
    await checkIn.populate('event', 'title startTime location');

    res.status(201).json({
      success: true,
      data: checkIn,
      message: status === 'late' ? '签到成功（迟到）' : '签到成功'
    });
  } catch (error) {
    next(error);
  }
};

exports.selfCheckIn = async (req, res, next) => {
  try {
    const { eventId, code } = req.body;
    const userId = req.user.id;
    const now = new Date();

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    if (event.checkInCode) {
      if (!code) {
        return res.status(400).json({
          success: false,
          message: '该活动需要签到码，请扫描二维码或输入签到码'
        });
      }
      if (event.checkInCode !== code) {
        return res.status(400).json({
          success: false,
          message: '签到码无效'
        });
      }
    }

    if (event.checkInStartTime && now < new Date(event.checkInStartTime)) {
      return res.status(400).json({
        success: false,
        message: '签到尚未开始'
      });
    }

    if (event.checkInEndTime && now > new Date(event.checkInEndTime)) {
      return res.status(400).json({
        success: false,
        message: '签到已结束'
      });
    }

    const existingCheckIn = await CheckIn.findOne({
      event: eventId,
      user: userId
    });

    if (existingCheckIn) {
      return res.status(400).json({
        success: false,
        message: '您已签到',
        data: existingCheckIn
      });
    }

    const registration = await Registration.findOne({
      event: eventId,
      user: userId,
      status: { $in: ['registered', 'checked_in'] }
    });

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: '您未报名此活动'
      });
    }

    let status = 'checked_in';
    const lateThreshold = event.lateThreshold || 15;
    const eventStartTime = new Date(event.startTime);
    const lateTime = new Date(eventStartTime.getTime() + lateThreshold * 60 * 1000);

    if (now > lateTime) {
      status = 'late';
    }

    const checkIn = await CheckIn.create({
      event: eventId,
      user: userId,
      registration: registration._id,
      checkInTime: now,
      status,
      method: 'self'
    });

    registration.status = 'checked_in';
    await registration.save();

    await checkIn.populate('event', 'title startTime location');

    res.status(201).json({
      success: true,
      data: checkIn,
      message: status === 'late' ? '签到成功（迟到）' : '签到成功'
    });
  } catch (error) {
    next(error);
  }
};

exports.markAsLate = async (req, res, next) => {
  try {
    const { checkInId } = req.params;

    const checkIn = await CheckIn.findById(checkInId);
    if (!checkIn) {
      return res.status(404).json({
        success: false,
        message: '签到记录不存在'
      });
    }

    const event = await Event.findById(checkIn.event);
    const club = await Club.findById(event.club);
    const isClubAdmin = club?.admins.some(
      (admin) => admin.toString() === req.user.id.toString()
    );

    if (!isClubAdmin && event.organizer.toString() !== req.user.id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '无权操作'
      });
    }

    checkIn.status = 'late';
    await checkIn.save();
    await checkIn.populate('user', 'name studentId');

    res.status(200).json({
      success: true,
      data: checkIn,
      message: '已标记为迟到'
    });
  } catch (error) {
    next(error);
  }
};

exports.makeupCheckIn = async (req, res, next) => {
  try {
    const { eventId, userId, note } = req.body;
    const now = new Date();

    const event = await Event.findById(eventId);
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

    if (!isClubAdmin && event.organizer.toString() !== req.user.id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '无权进行补签操作'
      });
    }

    const existingCheckIn = await CheckIn.findOne({
      event: eventId,
      user: userId
    });

    if (existingCheckIn) {
      return res.status(400).json({
        success: false,
        message: '该用户已存在签到记录'
      });
    }

    const registration = await Registration.findOne({
      event: eventId,
      user: userId,
      status: { $in: ['registered', 'checked_in', 'no_show'] }
    });

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: '该用户未报名此活动'
      });
    }

    const checkIn = await CheckIn.create({
      event: eventId,
      user: userId,
      registration: registration._id,
      checkInTime: now,
      status: 'makeup',
      checkedInBy: req.user.id,
      method: 'manual',
      note: note || '补签'
    });

    if (registration.status !== 'checked_in') {
      registration.status = 'checked_in';
      await registration.save();
    }

    await checkIn.populate('user', 'name studentId department grade');
    await checkIn.populate('event', 'title startTime location');

    res.status(201).json({
      success: true,
      data: checkIn,
      message: '补签成功'
    });
  } catch (error) {
    next(error);
  }
};

exports.getUserCheckInStatus = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const userId = req.user.id;

    const checkIn = await CheckIn.findOne({
      event: eventId,
      user: userId
    }).populate('event', 'title startTime endTime checkInStartTime checkInEndTime lateThreshold');

    const registration = await Registration.findOne({
      event: eventId,
      user: userId
    });

    if (!registration) {
      return res.status(200).json({
        success: true,
        data: {
          registered: false,
          checkedIn: false
        }
      });
    }

    res.status(200).json({
      success: true,
      data: {
        registered: true,
        registrationStatus: registration.status,
        checkedIn: !!checkIn,
        checkIn: checkIn || null
      }
    });
  } catch (error) {
    next(error);
  }
};
