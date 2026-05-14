// src/controllers/notification.controller.js
const Notification = require('../models/notification.model');

/**
 * Lấy tất cả thông báo của người dùng đang đăng nhập
 * GET /api/notifications
 */
exports.getNotifications = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const [notifications, total] = await Promise.all([
      Notification.find({ user: req.user._id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      Notification.countDocuments({ user: req.user._id }),
    ]);

    res.status(200).json({
      message: 'Danh sách thông báo',
      data: notifications,
      pagination: { total, page: Number(page), limit: Number(limit) },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Tạo thông báo mới
 * POST /api/notifications
 */
exports.createNotification = async (req, res) => {
  try {
    const { title, message, userId, type, refId, refModel } = req.body;
    const notification = await Notification.create({
      title,
      message,
      user: userId || req.user._id,
      type: type || 'general',
      refId: refId || null,
      refModel: refModel || null,
    });

    res.status(201).json({ message: 'Thông báo đã được tạo thành công', data: notification });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Đánh dấu một thông báo là đã đọc
 * PATCH /api/notifications/:id/read
 */
exports.markAsRead = async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { isRead: true },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ message: 'Thông báo không tồn tại' });
    }

    res.status(200).json({ message: 'Đã đánh dấu là đã đọc', data: notification });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Đánh dấu tất cả thông báo là đã đọc
 * PATCH /api/notifications/read-all
 */
exports.markAllAsRead = async (req, res) => {
  try {
    await Notification.updateMany({ user: req.user._id, isRead: false }, { isRead: true });
    res.status(200).json({ message: 'Tất cả thông báo đã được đánh dấu là đã đọc' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Xóa một thông báo
 * DELETE /api/notifications/:id
 */
exports.deleteNotification = async (req, res) => {
  try {
    const notification = await Notification.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!notification) {
      return res.status(404).json({ message: 'Thông báo không tồn tại' });
    }

    res.status(200).json({ message: 'Thông báo đã được xóa' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Xóa tất cả thông báo của người dùng
 * DELETE /api/notifications
 */
exports.deleteAllNotifications = async (req, res) => {
  try {
    await Notification.deleteMany({ user: req.user._id });
    res.status(200).json({ message: 'Tất cả thông báo đã được xóa' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};