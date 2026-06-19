const Waitlist = require('../models/Waitlist');
const Event = require('../models/Event');
const Registration = require('../models/Registration');

exports.getWaitlists = async (req, res, next) => {
  try {
    const { eventId, status, page = 1, limit = 20 } = req.query;
    const query = {};

    if (eventId) query.event = eventId;
    if (status) query.status = status;

    if (req.user.role === 'student') {
      query.user = req.user.id;
    }

    const waitlists = await Waitlist.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ position: 1 })
      .populate('event', 'title startTime endTime location maxParticipants')
      .populate('user', 'name studentId email department grade');

    const total = await Waitlist.countDocuments(query);

    res.status(200).json({
      success: true,
      data: waitlists,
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

exports.getEventWaitlist = async (req, res, next) => {
  try {
    const { eventId } = req.params;

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    const waitlists = await Waitlist.find({
      event: eventId,
      status: 'waiting'
    })
      .sort({ position: 1 })
      .populate('user', 'name studentId email department grade phone');

    res.status(200).json({
      success: true,
      data: waitlists,
      total: waitlists.length
    });
  } catch (error) {
    next(error);
  }
};

exports.getUserPosition = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const userId = req.user.id;

    const waitlistEntry = await Waitlist.findOne({
      event: eventId,
      user: userId,
      status: 'waiting'
    }).populate('event', 'title startTime endTime location');

    if (!waitlistEntry) {
      return res.status(404).json({
        success: false,
        message: '您不在候补队列中'
      });
    }

    res.status(200).json({
      success: true,
      data: waitlistEntry
    });
  } catch (error) {
    next(error);
  }
};

exports.joinWaitlist = async (req, res, next) => {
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

    if (!event.waitlistEnabled) {
      return res.status(400).json({
        success: false,
        message: '此活动未开放候补队列'
      });
    }

    if (event.currentParticipants < event.maxParticipants) {
      return res.status(400).json({
        success: false,
        message: '活动仍有名额，请直接报名'
      });
    }

    const existingRegistration = await Registration.findOne({
      event: eventId,
      user: userId,
      status: { $ne: 'cancelled' }
    });

    if (existingRegistration) {
      return res.status(400).json({
        success: false,
        message: '您已报名此活动'
      });
    }

    const existingWaitlist = await Waitlist.findOne({
      event: eventId,
      user: userId
    });

    if (existingWaitlist && existingWaitlist.status === 'waiting') {
      return res.status(400).json({
        success: false,
        message: '您已在候补队列中'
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
      existingWaitlist.addedAt = new Date();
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

    res.status(201).json({
      success: true,
      data: waitlistEntry,
      message: `已加入候补队列，当前位次：${waitlistCount + 1}`
    });
  } catch (error) {
    next(error);
  }
};

exports.leaveWaitlist = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const userId = req.user.id;

    const waitlistEntry = await Waitlist.findOne({
      event: eventId,
      user: userId,
      status: 'waiting'
    });

    if (!waitlistEntry) {
      return res.status(404).json({
        success: false,
        message: '您不在候补队列中'
      });
    }

    const leftPosition = waitlistEntry.position;

    waitlistEntry.status = 'cancelled';
    waitlistEntry.cancelledAt = new Date();
    await waitlistEntry.save();

    await Waitlist.updateMany(
      { event: eventId, status: 'waiting', position: { $gt: leftPosition } },
      { $inc: { position: -1 } }
    );

    res.status(200).json({
      success: true,
      message: '已退出候补队列'
    });
  } catch (error) {
    next(error);
  }
};

exports.promoteWaitlist = async (req, res, next) => {
  try {
    const { eventId, count = 1 } = req.body;

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    const availableSlots = event.maxParticipants - event.currentParticipants;
    const promoteCount = Math.min(count, availableSlots);

    if (promoteCount <= 0) {
      return res.status(400).json({
        success: false,
        message: '没有可提升的名额'
      });
    }

    const waitlistEntries = await Waitlist.find({
      event: eventId,
      status: 'waiting'
    })
      .sort({ position: 1 })
      .limit(promoteCount);

    const promoted = [];

    for (const entry of waitlistEntries) {
      if (event.currentParticipants >= event.maxParticipants) break;

      const targetUserId = entry.user;
      const existingRegistration = await Registration.findOne({
        event: eventId,
        user: targetUserId
      });

      let registrationOk = false;
      if (existingRegistration) {
        if (existingRegistration.status === 'cancelled') {
          existingRegistration.status = 'registered';
          existingRegistration.cancelledAt = undefined;
          existingRegistration.cancelReason = undefined;
          existingRegistration.answers = entry.answers && entry.answers.length > 0
            ? entry.answers
            : existingRegistration.answers;
          existingRegistration.registeredAt = new Date();
          await existingRegistration.save();
          registrationOk = true;
        }
      } else {
        await Registration.create({
          event: eventId,
          user: targetUserId,
          answers: entry.answers || []
        });
        registrationOk = true;
      }

      if (registrationOk) {
        entry.status = 'promoted';
        entry.promotedAt = new Date();
        await entry.save();
        promoted.push(targetUserId);
        event.currentParticipants += 1;
      }
    }

    await event.save();

    await Waitlist.updateMany(
      { event: eventId, status: 'waiting' },
      { position: 0 }
    );

    const remainingWaitlist = await Waitlist.find({
      event: eventId,
      status: 'waiting'
    }).sort({ addedAt: 1 });

    for (let i = 0; i < remainingWaitlist.length; i++) {
      remainingWaitlist[i].position = i + 1;
      await remainingWaitlist[i].save();
    }

    res.status(200).json({
      success: true,
      message: `已将 ${promoted.length} 名候补人员转为正式报名`,
      promotedCount: promoted.length
    });
  } catch (error) {
    next(error);
  }
};
