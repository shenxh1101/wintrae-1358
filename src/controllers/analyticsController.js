const mongoose = require('mongoose');
const Event = require('../models/Event');
const Club = require('../models/Club');
const Registration = require('../models/Registration');
const Waitlist = require('../models/Waitlist');
const CheckIn = require('../models/CheckIn');

const buildEventFilter = async ({ club, startDate, endDate, eventId }) => {
  const eventQuery = {};
  if (eventId) {
    eventQuery._id = new mongoose.Types.ObjectId(eventId);
  }
  if (club) {
    eventQuery.club = new mongoose.Types.ObjectId(club);
  }
  if (startDate) {
    eventQuery.startTime = { $gte: new Date(startDate) };
  }
  if (endDate) {
    eventQuery.startTime = eventQuery.startTime || {};
    eventQuery.startTime.$lte = new Date(endDate);
  }

  const events = await Event.find(eventQuery, { _id: 1 });
  return events.map((e) => e._id);
};

exports.getRegistrationTrend = async (req, res, next) => {
  try {
    const { club, startDate, endDate, eventId, granularity = 'day' } = req.query;
    const eventIds = await buildEventFilter({ club, startDate, endDate, eventId });

    if (eventIds.length === 0) {
      return res.status(200).json({
        success: true,
        data: [],
        total: 0
      });
    }

    const dateFormat = {
      hour: '%Y-%m-%d %H:00',
      day: '%Y-%m-%d',
      week: '%Y-%U',
      month: '%Y-%m'
    }[granularity] || '%Y-%m-%d';

    const pipeline = [
      {
        $match: {
          event: { $in: eventIds },
          status: { $in: ['registered', 'checked_in'] }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: dateFormat,
              date: '$registeredAt',
              timezone: 'Asia/Shanghai'
            }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          date: '$_id',
          count: 1
        }
      }
    ];

    const trend = await Registration.aggregate(pipeline);

    const total = trend.reduce((sum, item) => sum + item.count, 0);

    res.status(200).json({
      success: true,
      data: trend,
      total,
      filter: { club, startDate, endDate, eventId, granularity }
    });
  } catch (error) {
    next(error);
  }
};

exports.getPromotionRecords = async (req, res, next) => {
  try {
    const { club, startDate, endDate, eventId, page = 1, limit = 30 } = req.query;
    const eventIds = await buildEventFilter({ club, startDate, endDate, eventId });

    if (eventIds.length === 0) {
      return res.status(200).json({
        success: true,
        data: [],
        pagination: { page: parseInt(page), limit: parseInt(limit), total: 0, totalPages: 0 }
      });
    }

    const query = {
      event: { $in: eventIds },
      status: 'promoted'
    };

    const total = await Waitlist.countDocuments(query);

    const records = await Waitlist.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ promotedAt: -1 })
      .populate('event', 'title startTime location club')
      .populate('user', 'name studentId department grade email')
      .populate({
        path: 'event',
        populate: { path: 'club', select: 'name' }
      });

    res.status(200).json({
      success: true,
      data: records,
      summary: {
        totalPromoted: total
      },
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

exports.getNoShowList = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { department, grade, keyword, page = 1, limit = 50 } = req.query;

    const event = await Event.findById(eventId).populate('club', 'name');
    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    const registeredDocs = await Registration.find({
      event: eventId,
      status: 'registered'
    }).populate('user', 'name studentId department grade email phone registeredAt');

    const checkedInUserIds = new Set(
      (await CheckIn.find({ event: eventId }).select('user -_id')).map((c) => c.user.toString())
    );

    let noShowList = registeredDocs
      .filter((reg) => !checkedInUserIds.has(reg.user._id.toString()))
      .map((reg) => ({
        registrationId: reg._id,
        user: reg.user,
        registeredAt: reg.registeredAt,
        answers: reg.answers
      }));

    if (department || grade || keyword) {
      noShowList = noShowList.filter((item) => {
        const user = item.user;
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

    const total = noShowList.length;
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const paginatedData = noShowList.slice(startIndex, endIndex);

    const totalRegistered = await Registration.countDocuments({
      event: eventId,
      status: { $in: ['registered', 'checked_in'] }
    });
    const totalCheckedIn = checkedInUserIds.size;

    res.status(200).json({
      success: true,
      data: paginatedData,
      summary: {
        event: {
          id: event._id,
          title: event.title,
          club: event.club?.name,
          startTime: event.startTime,
          location: event.location
        },
        totalRegistered,
        totalCheckedIn,
        totalNoShow: total,
        noShowRate: totalRegistered > 0
          ? Math.round((total / totalRegistered) * 100)
          : 0
      },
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

exports.getOverallAnalytics = async (req, res, next) => {
  try {
    const { club, startDate, endDate, eventId } = req.query;
    const eventIds = await buildEventFilter({ club, startDate, endDate, eventId });

    const result = {
      filter: { club, startDate, endDate, eventId },
      events: {
        total: eventIds.length
      },
      registration: {
        total: 0,
        cancelled: 0
      },
      waitlist: {
        totalJoined: 0,
        totalPromoted: 0,
        currentlyWaiting: 0
      },
      checkIn: {
        total: 0,
        onTime: 0,
        late: 0,
        makeup: 0,
        onTimeRate: 0,
        lateRate: 0,
        makeupRate: 0
      },
      clubBreakdown: []
    };

    if (eventIds.length === 0) {
      return res.status(200).json({ success: true, data: result });
    }

    result.registration.total = await Registration.countDocuments({
      event: { $in: eventIds },
      status: { $in: ['registered', 'checked_in'] }
    });
    result.registration.cancelled = await Registration.countDocuments({
      event: { $in: eventIds },
      status: 'cancelled'
    });

    result.waitlist.totalJoined = await Waitlist.countDocuments({
      event: { $in: eventIds }
    });
    result.waitlist.totalPromoted = await Waitlist.countDocuments({
      event: { $in: eventIds },
      status: 'promoted'
    });
    result.waitlist.currentlyWaiting = await Waitlist.countDocuments({
      event: { $in: eventIds },
      status: 'waiting'
    });

    const allCheckIns = await CheckIn.find({ event: { $in: eventIds } });
    result.checkIn.total = allCheckIns.length;
    result.checkIn.onTime = allCheckIns.filter((c) => c.status === 'checked_in').length;
    result.checkIn.late = allCheckIns.filter((c) => c.status === 'late').length;
    result.checkIn.makeup = allCheckIns.filter((c) => c.status === 'makeup').length;

    if (result.checkIn.total > 0) {
      result.checkIn.onTimeRate = Math.round((result.checkIn.onTime / result.checkIn.total) * 100);
      result.checkIn.lateRate = Math.round((result.checkIn.late / result.checkIn.total) * 100);
      result.checkIn.makeupRate = Math.round((result.checkIn.makeup / result.checkIn.total) * 100);
    }

    const eventsWithClubs = await Event.find(
      { _id: { $in: eventIds } },
      'club _id'
    ).populate('club', 'name');

    const clubMap = {};
    for (const e of eventsWithClubs) {
      const cid = e.club?._id?.toString();
      if (!cid) continue;
      if (!clubMap[cid]) {
        clubMap[cid] = {
          clubId: cid,
          clubName: e.club.name,
          eventIds: [],
          registeredCount: 0,
          checkedInCount: 0,
          lateCount: 0,
          makeupCount: 0
        };
      }
      clubMap[cid].eventIds.push(e._id);
    }

    for (const key of Object.keys(clubMap)) {
      const item = clubMap[key];
      const eids = item.eventIds;

      item.registeredCount = await Registration.countDocuments({
        event: { $in: eids },
        status: { $in: ['registered', 'checked_in'] }
      });

      const checkIns = await CheckIn.find({ event: { $in: eids } });
      item.checkedInCount = checkIns.length;
      item.lateCount = checkIns.filter((c) => c.status === 'late').length;
      item.makeupCount = checkIns.filter((c) => c.status === 'makeup').length;
      item.attendanceRate = item.registeredCount > 0
        ? Math.round((item.checkedInCount / item.registeredCount) * 100)
        : 0;
      item.eventsCount = eids.length;

      result.clubBreakdown.push({
        clubId: item.clubId,
        clubName: item.clubName,
        eventsCount: item.eventsCount,
        registeredCount: item.registeredCount,
        checkedInCount: item.checkedInCount,
        lateCount: item.lateCount,
        makeupCount: item.makeupCount,
        attendanceRate: item.attendanceRate
      });
    }

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

exports.getEventAnalyticsList = async (req, res, next) => {
  try {
    const { club, startDate, endDate, page = 1, limit = 20 } = req.query;
    const eventIds = await buildEventFilter({ club, startDate, endDate });

    if (eventIds.length === 0) {
      return res.status(200).json({
        success: true,
        data: [],
        pagination: { page: parseInt(page), limit: parseInt(limit), total: 0, totalPages: 0 }
      });
    }

    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const pageEventIds = eventIds.slice(startIndex, endIndex);

    const events = await Event.find(
      { _id: { $in: pageEventIds } },
      'title club startTime endTime location maxParticipants currentParticipants status'
    )
      .sort({ startTime: -1 })
      .populate('club', 'name');

    const data = [];
    for (const event of events) {
      const registeredCount = await Registration.countDocuments({
        event: event._id,
        status: { $in: ['registered', 'checked_in'] }
      });
      const cancelledCount = await Registration.countDocuments({
        event: event._id,
        status: 'cancelled'
      });
      const waitlistWaiting = await Waitlist.countDocuments({
        event: event._id,
        status: 'waiting'
      });
      const promotedCount = await Waitlist.countDocuments({
        event: event._id,
        status: 'promoted'
      });

      const checkIns = await CheckIn.find({ event: event._id });
      const checkedInCount = checkIns.length;
      const lateCount = checkIns.filter((c) => c.status === 'late').length;
      const makeupCount = checkIns.filter((c) => c.status === 'makeup').length;
      const onTimeCount = checkIns.filter((c) => c.status === 'checked_in').length;

      const noShowCount = registeredCount - checkedInCount;

      data.push({
        eventId: event._id,
        title: event.title,
        club: event.club,
        startTime: event.startTime,
        endTime: event.endTime,
        location: event.location,
        status: event.status,
        capacity: {
          max: event.maxParticipants,
          registered: registeredCount,
          waitlist: waitlistWaiting
        },
        registration: {
          registered: registeredCount,
          cancelled: cancelledCount,
          promotedFromWaitlist: promotedCount
        },
        checkIn: {
          total: checkedInCount,
          onTime: onTimeCount,
          late: lateCount,
          makeup: makeupCount,
          noShow: Math.max(0, noShowCount),
          attendanceRate: registeredCount > 0
            ? Math.round((checkedInCount / registeredCount) * 100)
            : 0,
          lateRate: checkedInCount > 0
            ? Math.round((lateCount / checkedInCount) * 100)
            : 0,
          makeupRate: checkedInCount > 0
            ? Math.round((makeupCount / checkedInCount) * 100)
            : 0
        }
      });
    }

    res.status(200).json({
      success: true,
      data,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: eventIds.length,
        totalPages: Math.ceil(eventIds.length / limit)
      }
    });
  } catch (error) {
    next(error);
  }
};
