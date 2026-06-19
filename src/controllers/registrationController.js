const Registration = require('../models/Registration');
const Event = require('../models/Event');
const Waitlist = require('../models/Waitlist');

exports.getRegistrations = async (req, res, next) => {
  try {
    const { eventId, status, page = 1, limit = 20 } = req.query;
    const query = {};

    if (eventId) query.event = eventId;
    if (status) query.status = status;

    if (req.user.role === 'student') {
      query.user = req.user.id;
    }

    const registrations = await Registration.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ registeredAt: -1 })
      .populate('event', 'title startTime endTime location')
      .populate('user', 'name studentId email department grade');

    const total = await Registration.countDocuments(query);

    res.status(200).json({
      success: true,
      data: registrations,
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

exports.getRegistration = async (req, res, next) => {
  try {
    const registration = await Registration.findById(req.params.id)
      .populate('event', 'title startTime endTime location maxParticipants questions cancelRule')
      .populate('user', 'name studentId email department grade phone');

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: '报名记录不存在'
      });
    }

    if (req.user.role === 'student' && registration.user._id.toString() !== req.user.id.toString()) {
      return res.status(403).json({
        success: false,
        message: '无权查看此报名记录'
      });
    }

    res.status(200).json({
      success: true,
      data: registration
    });
  } catch (error) {
    next(error);
  }
};

exports.createRegistration = async (req, res, next) => {
  try {
    const { eventId, answers } = req.body;
    const userId = req.user.id;

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    if (event.status !== 'published' && event.status !== 'ongoing') {
      return res.status(400).json({
        success: false,
        message: '活动尚未开放报名'
      });
    }

    const now = new Date();
    if (event.registrationStartTime && now < new Date(event.registrationStartTime)) {
      return res.status(400).json({
        success: false,
        message: '报名尚未开始'
      });
    }
    if (event.registrationEndTime && now > new Date(event.registrationEndTime)) {
      return res.status(400).json({
        success: false,
        message: '报名已结束'
      });
    }

    const existingRegistration = await Registration.findOne({
      event: eventId,
      user: userId
    });

    const existingWaitlist = await Waitlist.findOne({
      event: eventId,
      user: userId
    });

    if (existingRegistration && existingRegistration.status !== 'cancelled') {
      return res.status(400).json({
        success: false,
        message: '您已报名此活动'
      });
    }

    if (existingWaitlist && existingWaitlist.status === 'waiting') {
      return res.status(400).json({
        success: false,
        message: '您已在候补队列中'
      });
    }

    if (event.currentParticipants >= event.maxParticipants) {
      if (!event.waitlistEnabled) {
        return res.status(400).json({
          success: false,
          message: '活动名额已满'
        });
      }

      const waitlistCount = await Waitlist.countDocuments({
        event: eventId,
        status: 'waiting'
      });

      if (event.waitlistMax && waitlistCount >= event.waitlistMax) {
        return res.status(400).json({
          success: false,
          message: '候补队列已满'
        });
      }

      let waitlistEntry;
      if (existingWaitlist) {
        existingWaitlist.status = 'waiting';
        existingWaitlist.cancelledAt = undefined;
        existingWaitlist.promotedAt = undefined;
        existingWaitlist.answers = answers || existingWaitlist.answers;
        existingWaitlist.position = waitlistCount + 1;
        waitlistEntry = await existingWaitlist.save();
      } else {
        waitlistEntry = await Waitlist.create({
          event: eventId,
          user: userId,
          answers: answers || [],
          position: waitlistCount + 1
        });
      }

      await waitlistEntry.populate('event', 'title startTime endTime location');

      return res.status(201).json({
        success: true,
        data: waitlistEntry,
        message: `活动名额已满，已加入候补队列，当前位次：${waitlistCount + 1}`,
        waitlisted: true
      });
    }

    let registration;
    if (existingRegistration && existingRegistration.status === 'cancelled') {
      existingRegistration.status = 'registered';
      existingRegistration.cancelledAt = undefined;
      existingRegistration.cancelReason = undefined;
      existingRegistration.answers = answers || existingRegistration.answers;
      existingRegistration.registeredAt = new Date();
      registration = await existingRegistration.save();
    } else {
      registration = await Registration.create({
        event: eventId,
        user: userId,
        answers: answers || []
      });
    }

    event.currentParticipants += 1;
    await event.save();

    await registration.populate('event', 'title startTime endTime location');

    res.status(201).json({
      success: true,
      data: registration,
      message: existingRegistration ? '已重新报名' : '报名成功'
    });
  } catch (error) {
    next(error);
  }
};

exports.updateRegistration = async (req, res, next) => {
  try {
    const { answers } = req.body;
    const registration = await Registration.findById(req.params.id);

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: '报名记录不存在'
      });
    }

    if (registration.user.toString() !== req.user.id.toString() && req.user.role === 'student') {
      return res.status(403).json({
        success: false,
        message: '无权修改此报名'
      });
    }

    if (registration.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: '报名已取消，无法修改'
      });
    }

    if (answers) {
      registration.answers = answers;
    }

    await registration.save();
    await registration.populate('event', 'title startTime endTime location');

    res.status(200).json({
      success: true,
      data: registration
    });
  } catch (error) {
    next(error);
  }
};

exports.cancelRegistration = async (req, res, next) => {
  try {
    const { cancelReason } = req.body;
    const registration = await Registration.findById(req.params.id);

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: '报名记录不存在'
      });
    }

    if (registration.user.toString() !== req.user.id.toString() && req.user.role === 'student') {
      return res.status(403).json({
        success: false,
        message: '无权取消此报名'
      });
    }

    if (registration.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: '报名已取消'
      });
    }

    const event = await Event.findById(registration.event);

    if (event.cancelRule && !event.cancelRule.allowCancel) {
      return res.status(400).json({
        success: false,
        message: '此活动不允许取消报名'
      });
    }

    if (event.cancelRule && event.cancelRule.cancelDeadline) {
      if (new Date() > new Date(event.cancelRule.cancelDeadline)) {
        return res.status(400).json({
          success: false,
          message: '已超过取消报名截止时间'
        });
      }
    }

    registration.status = 'cancelled';
    registration.cancelledAt = new Date();
    registration.cancelReason = cancelReason;
    await registration.save();

    event.currentParticipants = Math.max(0, event.currentParticipants - 1);
    await event.save();

    if (event.waitlistEnabled) {
      const nextWaitlist = await Waitlist.findOne({
        event: event._id,
        status: 'waiting'
      }).sort({ position: 1 });

      if (nextWaitlist && event.currentParticipants < event.maxParticipants) {
        const promotedUserId = nextWaitlist.user;
        const oldRegistration = await Registration.findOne({
          event: event._id,
          user: promotedUserId
        });

        if (oldRegistration) {
          oldRegistration.status = 'registered';
          oldRegistration.cancelledAt = undefined;
          oldRegistration.cancelReason = undefined;
          oldRegistration.answers = nextWaitlist.answers && nextWaitlist.answers.length > 0
            ? nextWaitlist.answers
            : oldRegistration.answers;
          oldRegistration.registeredAt = new Date();
          await oldRegistration.save();
        } else {
          await Registration.create({
            event: event._id,
            user: promotedUserId,
            answers: nextWaitlist.answers || []
          });
        }

        const promotedPosition = nextWaitlist.position;
        nextWaitlist.status = 'promoted';
        nextWaitlist.promotedAt = new Date();
        await nextWaitlist.save();

        event.currentParticipants += 1;
        await event.save();

        await Waitlist.updateMany(
          { event: event._id, status: 'waiting', position: { $gt: promotedPosition } },
          { $inc: { position: -1 } }
        );
      }
    }

    res.status(200).json({
      success: true,
      message: '报名已取消'
    });
  } catch (error) {
    next(error);
  }
};

exports.getRegistrationList = async (req, res, next) => {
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

    let registrations = await Registration.find(query)
      .populate('user', 'name studentId email department grade phone')
      .sort({ registeredAt: 1 });

    if (department || grade || keyword) {
      registrations = registrations.filter((reg) => {
        const user = reg.user;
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

    const total = registrations.length;
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const paginatedData = registrations.slice(startIndex, endIndex);

    res.status(200).json({
      success: true,
      data: paginatedData,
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
