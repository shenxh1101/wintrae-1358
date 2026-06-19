const Club = require('../models/Club');

exports.getClubs = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, category, status, keyword } = req.query;
    const query = {};

    if (category) query.category = category;
    if (status) query.status = status;
    if (keyword) {
      query.$text = { $search: keyword };
    }

    const clubs = await Club.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 })
      .populate('admins', 'name studentId')
      .populate('advisors', 'name studentId');

    const total = await Club.countDocuments(query);

    res.status(200).json({
      success: true,
      data: clubs,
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

exports.getClub = async (req, res, next) => {
  try {
    const club = await Club.findById(req.params.id)
      .populate('admins', 'name studentId email')
      .populate('advisors', 'name studentId')
      .populate('members', 'name studentId department grade');

    if (!club) {
      return res.status(404).json({
        success: false,
        message: '社团不存在'
      });
    }

    res.status(200).json({
      success: true,
      data: club
    });
  } catch (error) {
    next(error);
  }
};

exports.createClub = async (req, res, next) => {
  try {
    const clubData = { ...req.body };
    if (!clubData.admins) {
      clubData.admins = [req.user.id];
    }

    const club = await Club.create(clubData);

    res.status(201).json({
      success: true,
      data: club
    });
  } catch (error) {
    next(error);
  }
};

exports.updateClub = async (req, res, next) => {
  try {
    let club = await Club.findById(req.params.id);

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
        message: '无权修改此社团'
      });
    }

    club = await Club.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });

    res.status(200).json({
      success: true,
      data: club
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteClub = async (req, res, next) => {
  try {
    const club = await Club.findById(req.params.id);

    if (!club) {
      return res.status(404).json({
        success: false,
        message: '社团不存在'
      });
    }

    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '无权删除此社团'
      });
    }

    await Club.findByIdAndDelete(req.params.id);

    res.status(200).json({
      success: true,
      message: '社团已删除'
    });
  } catch (error) {
    next(error);
  }
};

exports.addMember = async (req, res, next) => {
  try {
    const { userId } = req.body;
    const club = await Club.findById(req.params.id);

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
        message: '无权操作'
      });
    }

    if (club.members.includes(userId)) {
      return res.status(400).json({
        success: false,
        message: '用户已是社团成员'
      });
    }

    club.members.push(userId);
    await club.save();

    res.status(200).json({
      success: true,
      data: club
    });
  } catch (error) {
    next(error);
  }
};

exports.removeMember = async (req, res, next) => {
  try {
    const { userId } = req.body;
    const club = await Club.findById(req.params.id);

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
        message: '无权操作'
      });
    }

    club.members = club.members.filter(
      (member) => member.toString() !== userId.toString()
    );
    await club.save();

    res.status(200).json({
      success: true,
      data: club
    });
  } catch (error) {
    next(error);
  }
};
