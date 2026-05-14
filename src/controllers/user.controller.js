const User = require('../models/user.model');
const ProjectMember = require('../models/projectMember.model');
const Assignment = require('../models/assignment.model');
const bcrypt = require('bcryptjs');

/**
 * Lấy danh sách người dùng (Manager/Admin)
 * GET /api/users
 */
exports.getUsers = async (req, res) => {
  try {
    const { role, page = 1, limit = 50, isActive } = req.query;
    const filter = {};
    if (role) filter.role = role;
    if (isActive !== undefined) filter.isActive = isActive === 'true';

    const skip = (Number(page) - 1) * Number(limit);
    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-password')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      User.countDocuments(filter),
    ]);

    res.status(200).json({
      message: 'Danh sách người dùng',
      data: users,
      pagination: { total, page: Number(page), limit: Number(limit) },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Tạo người dùng mới (Chỉ Admin)
 * POST /api/users
 */
exports.createUser = async (req, res) => {
  const { firstName, lastName, email, password, role } = req.body;
  try {
    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({ message: 'Vui lòng điền đầy đủ thông tin' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ message: 'Email đã được sử dụng' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      firstName,
      lastName,
      email,
      password: hashedPassword,
      role: role || 'employee',
      isActive: true,
    });

    const userResponse = user.toObject();
    delete userResponse.password;

    res.status(201).json({ message: 'Tạo người dùng thành công', data: userResponse });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};



/**
 * Cập nhật thông tin cá nhân của bản thân
 * PATCH /api/users/me
 */
exports.updateMe = async (req, res) => {
  try {
    const { firstName, lastName } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'Người dùng không tồn tại' });

    if (firstName !== undefined) user.firstName = firstName;
    if (lastName !== undefined) user.lastName = lastName;
    await user.save();

    const userResponse = user.toObject();
    delete userResponse.password;
    res.status(200).json({ message: 'Cập nhật thành công', data: userResponse });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Cập nhật thông tin người dùng theo ID (admin/manager)
 * PATCH /api/users/:id
 */
exports.updateUser = async (req, res) => {
  try {
    const { firstName, lastName } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'Người dùng không tồn tại' });

    if (firstName !== undefined) user.firstName = firstName;
    if (lastName !== undefined) user.lastName = lastName;
    await user.save();

    const userResponse = user.toObject();
    delete userResponse.password;
    res.status(200).json({ message: 'Cập nhật thành công', data: userResponse });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Cập nhật trạng thái tài khoản (admin/manager)
 * PATCH /api/users/:id/status
 */
exports.updateStatus = async (req, res) => {
  try {
    const { isActive } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive },
      { new: true }
    ).select('-password');

    if (!user) return res.status(404).json({ message: 'Người dùng không tồn tại' });
    res.status(200).json({
      message: `Tài khoản đã được ${isActive ? 'kích hoạt' : 'vô hiệu hóa'}`,
      data: user,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Xóa người dùng (Chỉ Admin)
 * DELETE /api/users/:id
 */
exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'Người dùng không tồn tại' });
    }

    // Xóa dữ liệu liên quan đến người dùng
    await ProjectMember.deleteMany({ user: req.params.id });
    await Assignment.deleteMany({ assignee: req.params.id });

    res.status(200).json({ message: `Người dùng "${user.email}" đã được xóa` });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};
