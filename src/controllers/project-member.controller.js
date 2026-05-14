// src/controllers/project-member.controller.js
const ProjectMember = require('../models/projectMember.model');
const User = require('../models/user.model');
const Project = require('../models/project.model');

/**
 * Thêm thành viên vào dự án
 * POST /api/project-members
 */
exports.addMember = async (req, res) => {
  const { projectId, userId, role } = req.body;

  try {
    if (!projectId || !userId) {
      return res.status(400).json({ message: 'Vui lòng cung cấp projectId và userId' });
    }

    const [project, user] = await Promise.all([
      Project.findById(projectId),
      User.findById(userId),
    ]);

    if (!project) return res.status(404).json({ message: 'Dự án không tồn tại' });
    if (!user) return res.status(404).json({ message: 'Người dùng không tồn tại' });

    const existing = await ProjectMember.findOne({ project: projectId, user: userId });
    if (existing) {
      return res.status(409).json({ message: 'Người dùng đã là thành viên của dự án này' });
    }

    const member = await ProjectMember.create({
      project: projectId,
      user: userId,
      role: role || 'member',
    });

    const populated = await member.populate('user', 'firstName lastName email');

    const mailService = require('../services/mail.service');
    const Notification = require('../models/notification.model');

    // Tạo thông báo trong app
    await Notification.create({
      title: 'Dự án mới',
      message: `Bạn đã được thêm vào dự án: ${project.name}`,
      user: userId,
      type: 'project',
      refId: projectId,
      refModel: 'Project'
    });

    // Gửi email thông báo
    mailService.sendProjectInvitationMail(user.email, user.firstName, project.name).catch(err => {
      console.error('Lỗi gửi email mời vào dự án:', err.message);
    });

    res.status(201).json({ message: 'Thêm thành viên thành công', data: populated });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Xóa thành viên khỏi dự án
 * DELETE /api/project-members/:id
 */
exports.removeMember = async (req, res) => {
  try {
    const member = await ProjectMember.findByIdAndDelete(req.params.id);
    if (!member) {
      return res.status(404).json({ message: 'Bản ghi thành viên không tồn tại' });
    }
    res.status(200).json({ message: 'Đã xóa thành viên khỏi dự án' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Cập nhật vai trò thành viên
 * PATCH /api/project-members/:id
 */
exports.updateMemberRole = async (req, res) => {
  const { role } = req.body;
  try {
    const member = await ProjectMember.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    ).populate('user', 'firstName lastName email');

    if (!member) {
      return res.status(404).json({ message: 'Bản ghi thành viên không tồn tại' });
    }
    res.status(200).json({ message: 'Cập nhật vai trò thành công', data: member });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};
