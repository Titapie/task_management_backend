// src/models/notification.model.js
const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    // Người nhận thông báo
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    // Loại thông báo (phân công, cập nhật trạng thái, v.v.)
    type: {
      type: String,
      enum: ['assignment', 'status_change', 'project', 'general'],
      default: 'general',
    },
    // Tham chiếu đến tài nguyên liên quan (task/project)
    refId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    refModel: {
      type: String,
      enum: ['Task', 'Project', null],
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
  }
);

const Notification = mongoose.model('Notification', notificationSchema);

module.exports = Notification;