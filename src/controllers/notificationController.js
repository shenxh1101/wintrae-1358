const Notification = require('../models/Notification');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Waitlist = require('../models/Waitlist');
const CheckIn = require('../models/CheckIn');
const Club = require('../models/Club');

exports.getNotifications = async (req, res, next) => {
  try {
    const { eventId, page = 1, limit = 20 } = req.query;
    const query = {};

    if (eventId) query.event = eventId;

    if (req.user.role === 'student') {
      query.recipients = req.user.id;
    }

    const notifications = await Notification.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ sentAt: -1 })
      .populate('event', 'title startTime location')
      .populate('sender', 'name studentId');

    const total = await Notification.countDocuments(query);

    res.status(200).json({
      success: true,
      data: notifications,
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

exports.getNotification = async (req, res, next) => {
  try {
    const notification = await Notification.findById(req.params.id)
      .populate('event', 'title startTime location')
      .populate('sender', 'name studentId email')
      .populate('recipients', 'name studentId email');

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: '通知不存在'
      });
    }

    res.status(200).json({
      success: true,
      data: notification
    });
  } catch (error) {
    next(error);
  }
};

exports.getFilteredMembers = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const {
      filterType,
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

    let userIds = [];
    let membersData = [];

    switch (filterType) {
      case 'registered': {
        const registrations = await Registration.find({
          event: eventId,
          status: { $in: ['registered', 'checked_in'] }
        }).populate('user', 'name studentId email department grade phone');
        membersData = registrations.map((r) => ({
          registrationId: r._id,
          user: r.user,
          registeredAt: r.registeredAt,
          status: r.status
        }));
        break;
      }
      case 'waitlisted': {
        const waitlists = await Waitlist.find({
          event: eventId,
          status: 'waiting'
        }).populate('user', 'name studentId email department grade phone');
        membersData = waitlists.map((w) => ({
          waitlistId: w._id,
          user: w.user,
          position: w.position,
          addedAt: w.addedAt
        }));
        break;
      }
      case 'not_checked_in': {
        const registrations = await Registration.find({
          event: eventId,
          status: 'registered'
        }).populate('user', 'name studentId email department grade phone');
        membersData = registrations.map((r) => ({
          registrationId: r._id,
          user: r.user,
          registeredAt: r.registeredAt,
          status: r.status
        }));
        break;
      }
      case 'all': {
        const registrations = await Registration.find({
          event: eventId,
          status: { $in: ['registered', 'checked_in'] }
        }).populate('user', 'name studentId email department grade phone');
        membersData = registrations.map((r) => ({
          registrationId: r._id,
          user: r.user,
          registeredAt: r.registeredAt,
          status: r.status
        }));
        const waitlists = await Waitlist.find({
          event: eventId,
          status: 'waiting'
        }).populate('user', 'name studentId email department grade phone');
        waitlists.forEach((w) => {
          membersData.push({
            waitlistId: w._id,
            user: w.user,
            position: w.position,
            addedAt: w.addedAt,
            isWaitlisted: true
          });
        });
        break;
      }
      default: {
        const registrations = await Registration.find({
          event: eventId,
          status: { $in: ['registered', 'checked_in'] }
        }).populate('user', 'name studentId email department grade phone');
        membersData = registrations.map((r) => ({
          registrationId: r._id,
          user: r.user,
          registeredAt: r.registeredAt,
          status: r.status
        }));
      }
    }

    if (department || grade || keyword) {
      membersData = membersData.filter((item) => {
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

    userIds = membersData
      .map((item) => item.user?._id)
      .filter((id) => id);

    const total = membersData.length;
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const paginatedData = membersData.slice(startIndex, endIndex);

    res.status(200).json({
      success: true,
      data: paginatedData,
      userIds,
      totalMembers: userIds.length,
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

exports.sendNotification = async (req, res, next) => {
  try {
    const {
      eventId,
      recipientType,
      customRecipients,
      title,
      content,
      type = 'info'
    } = req.body;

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
        message: '无权发送通知'
      });
    }

    let recipients = [];

    switch (recipientType) {
      case 'registered': {
        const registrations = await Registration.find({
          event: eventId,
          status: { $in: ['registered', 'checked_in'] }
        });
        recipients = registrations.map((r) => r.user);
        break;
      }
      case 'waitlisted': {
        const waitlists = await Waitlist.find({
          event: eventId,
          status: 'waiting'
        });
        recipients = waitlists.map((w) => w.user);
        break;
      }
      case 'not_checked_in': {
        const registrations = await Registration.find({
          event: eventId,
          status: 'registered'
        });
        recipients = registrations.map((r) => r.user);
        break;
      }
      case 'all': {
        const registrations = await Registration.find({
          event: eventId,
          status: { $in: ['registered', 'checked_in'] }
        });
        const waitlists = await Waitlist.find({
          event: eventId,
          status: 'waiting'
        });
        recipients = [
          ...registrations.map((r) => r.user),
          ...waitlists.map((w) => w.user)
        ];
        break;
      }
      case 'custom': {
        if (!customRecipients || customRecipients.length === 0) {
          return res.status(400).json({
            success: false,
            message: '请选择收件人'
          });
        }
        recipients = customRecipients;
        break;
      }
      default: {
        return res.status(400).json({
          success: false,
          message: '无效的收件人类型'
        });
      }
    }

    recipients = [...new Set(recipients.map((id) => id.toString()))];

    if (recipients.length === 0) {
      return res.status(400).json({
        success: false,
        message: '没有符合条件的收件人'
      });
    }

    const notification = await Notification.create({
      event: eventId,
      sender: req.user.id,
      recipients,
      recipientType,
      title,
      content,
      type,
      status: 'sent'
    });

    await notification.populate('event', 'title startTime location');
    await notification.populate('sender', 'name studentId');

    res.status(201).json({
      success: true,
      data: notification,
      recipientCount: recipients.length,
      message: `通知已发送给 ${recipients.length} 人`
    });
  } catch (error) {
    next(error);
  }
};

exports.markAsRead = async (req, res, next) => {
  try {
    const { notificationId } = req.params;
    const userId = req.user.id;

    const notification = await Notification.findById(notificationId);

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: '通知不存在'
      });
    }

    const alreadyRead = notification.readBy.some(
      (item) => item.user.toString() === userId.toString()
    );

    if (!alreadyRead) {
      notification.readBy.push({ user: userId, readAt: new Date() });
      await notification.save();
    }

    res.status(200).json({
      success: true,
      message: '已标记为已读'
    });
  } catch (error) {
    next(error);
  }
};

exports.getUnreadCount = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const notifications = await Notification.find({ recipients: userId });

    let unreadCount = 0;
    notifications.forEach((n) => {
      const hasRead = n.readBy.some(
        (item) => item.user.toString() === userId.toString()
      );
      if (!hasRead) unreadCount++;
    });

    res.status(200).json({
      success: true,
      data: {
        unreadCount,
        totalCount: notifications.length
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.getEventStatsSummary = async (req, res, next) => {
  try {
    const { eventId } = req.params;

    const event = await Event.findById(eventId)
      .populate('club', 'name')
      .populate('organizer', 'name studentId');

    if (!event) {
      return res.status(404).json({
        success: false,
        message: '活动不存在'
      });
    }

    const registeredUsers = await Registration.find({
      event: eventId,
      status: { $in: ['registered', 'checked_in'] }
    }).populate('user', 'department grade');

    const waitlistCount = await Waitlist.countDocuments({
      event: eventId,
      status: 'waiting'
    });

    const checkInRecords = await CheckIn.find({ event: eventId });
    const checkedInIds = checkInRecords.map((c) => c.user.toString());
    const onTimeCount = checkInRecords.filter((c) => c.status === 'checked_in').length;
    const lateCount = checkInRecords.filter((c) => c.status === 'late').length;
    const makeupCount = checkInRecords.filter((c) => c.status === 'makeup').length;

    const notCheckedIn = registeredUsers.filter(
      (r) => !checkedInIds.includes(r.user._id.toString())
    ).length;

    const departmentStats = {};
    const gradeStats = {};

    registeredUsers.forEach((r) => {
      const user = r.user;
      if (user?.department) {
        departmentStats[user.department] = (departmentStats[user.department] || 0) + 1;
      }
      if (user?.grade) {
        gradeStats[user.grade] = (gradeStats[user.grade] || 0) + 1;
      }
    });

    const totalRegistered = registeredUsers.length;
    const attendanceRate = totalRegistered > 0
      ? Math.round(((onTimeCount + lateCount + makeupCount) / totalRegistered) * 100)
      : 0;

    res.status(200).json({
      success: true,
      data: {
        event: {
          id: event._id,
          title: event.title,
          club: event.club?.name,
          organizer: event.organizer?.name,
          startTime: event.startTime,
          endTime: event.endTime,
          location: event.location,
          maxParticipants: event.maxParticipants
        },
        summary: {
          totalRegistered,
          waitlistCount,
          checkedInCount: onTimeCount + lateCount + makeupCount,
          onTimeCount,
          lateCount,
          makeupCount,
          notCheckedIn,
          attendanceRate
        },
        departmentStats,
        gradeStats
      }
    });
  } catch (error) {
    next(error);
  }
};
