// src/models/user.model.js
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: true,
      trim: true,
    },
    lastName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    // role: 'employee' (nhân viên), 'manager' (trưởng phòng/sếp), 'admin'
    role: {
      type: String,
      enum: ['employee', 'manager', 'admin'],
      default: 'employee',
    },
    // Trạng thái tài khoản
    isActive: {
      type: Boolean,
      default: true,
    },
    // Lưu refresh token để có thể invalidate khi logout
    refreshToken: {
      type: String,
      default: null,
    },
    // OTP cho quên mật khẩu/xác thực
    otp: {
      type: String,
      default: null,
    },
    otpExpiry: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
  }
);

const User = mongoose.model('User', userSchema);

module.exports = User;