// src/controllers/project.controller.js
const Project = require('../models/project.model');
const ProjectMember = require('../models/projectMember.model');
const Task = require('../models/task.model');
const Assignment = require('../models/assignment.model');
const mailService = require('../services/mail.service');

/**
 * Tạo dự án mới
 * POST /api/projects
 * Chỉ Manager/Admin mới được tạo.
 */
exports.createProject = async (req, res) => {
  const { name, description, startDate, endDate } = req.body;

  try {
    if (!name || !startDate || !endDate) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ thông tin dự án' });
    }

    const project = await Project.create({
      name,
      description,
      startDate,
      endDate,
      createdBy: req.user._id,
    });

    res.status(201).json({ message: 'Dự án đã được tạo thành công', data: project });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Lấy danh sách dự án
 * GET /api/projects
 * - Admin: xem tất cả dự án
 * - Manager: chỉ xem dự án mình tạo
 * - Employee: chỉ xem dự án mình tham gia
 */
exports.getProjects = async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    let filter = {};

    if (req.user.role === 'manager') {
      // Manager chỉ thấy dự án mình quản lý
      filter = { createdBy: req.user._id };
    } else if (req.user.role === 'employee') {
      // Employee chỉ thấy dự án mình tham gia
      const memberships = await ProjectMember.find({ user: req.user._id }).select('project');
      const projectIds = memberships.map((m) => m.project);
      filter = { _id: { $in: projectIds } };
    }
    // Admin: filter = {} → xem tất cả

    const [projects, total] = await Promise.all([
      Project.find(filter)
        .populate('createdBy', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      Project.countDocuments(filter),
    ]);

    res.status(200).json({
      message: 'Danh sách dự án',
      data: projects,
      pagination: { total, page: Number(page), limit: Number(limit) },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Lấy thông tin chi tiết dự án
 * GET /api/projects/:id
 * - Admin: xem tất cả
 * - Manager: chỉ xem dự án mình quản lý
 * - Employee: chỉ xem dự án mình tham gia
 */
exports.getProjectById = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id).populate(
      'createdBy',
      'firstName lastName email'
    );
    if (!project) {
      return res.status(404).json({ message: 'Dự án không tồn tại' });
    }

    // Kiểm tra quyền truy cập
    if (req.user.role === 'manager') {
      if (project.createdBy._id.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Bạn không có quyền xem dự án này' });
      }
    } else if (req.user.role === 'employee') {
      const membership = await ProjectMember.findOne({
        project: req.params.id,
        user: req.user._id,
      });
      if (!membership) {
        return res.status(403).json({ message: 'Bạn không phải thành viên của dự án này' });
      }
    }

    res.status(200).json({ message: 'Thông tin dự án', data: project });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Cập nhật dự án
 * PUT /api/projects/:id
 * Chỉ Manager của dự án hoặc Admin.
 * Nếu endDate thay đổi → gửi email cho tất cả thành viên.
 */
exports.updateProject = async (req, res) => {
  try {
    const { name, description, startDate, endDate, progress } = req.body;
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ message: 'Dự án không tồn tại' });
    }

    // Kiểm tra quyền: chỉ manager của dự án hoặc admin
    if (req.user.role !== 'admin' && project.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa dự án này' });
    }

    // Validate startDate vs endDate mới
    const effectiveStartDate = startDate !== undefined ? new Date(startDate) : project.startDate;
    const effectiveEndDate = endDate !== undefined ? new Date(endDate) : project.endDate;

    if (effectiveStartDate && effectiveEndDate && effectiveStartDate > effectiveEndDate) {
      return res.status(400).json({
        message: 'Ngày bắt đầu dự án không được sau ngày kết thúc.',
      });
    }

    // Nếu endDate bị rút ngắn, kiểm tra các task đang có dueDate vượt quá endDate mới
    const oldEndDate = project.endDate;
    const endDateChanged =
      endDate !== undefined &&
      new Date(endDate).toDateString() !== new Date(oldEndDate).toDateString();

    if (endDateChanged && effectiveEndDate < new Date(oldEndDate)) {
      // endDate bị rút ngắn → kiểm tra task vi phạm
      const violatingTasks = await Task.find({
        project: project._id,
        dueDate: { $gt: effectiveEndDate },
        status: { $nin: ['done', 'cancelled'] },
      }).select('name dueDate status');

      if (violatingTasks.length > 0) {
        return res.status(400).json({
          message: `Không thể rút ngắn deadline dự án. Có ${violatingTasks.length} công việc đang có deadline vượt quá ngày kết thúc mới (${effectiveEndDate.toLocaleDateString('vi-VN')}). Vui lòng cập nhật các công việc đó trước.`,
          code: 'TASKS_EXCEED_NEW_PROJECT_DEADLINE',
          violatingTasks: violatingTasks.map((t) => ({
            _id: t._id,
            name: t.name,
            dueDate: t.dueDate,
            status: t.status,
          })),
        });
      }
    }

    if (name !== undefined) project.name = name;
    if (description !== undefined) project.description = description;
    if (startDate !== undefined) project.startDate = startDate;
    if (endDate !== undefined) project.endDate = endDate;
    if (progress !== undefined) project.progress = progress;

    await project.save();

    // Nếu deadline thay đổi → gửi email cho toàn bộ thành viên
    if (endDateChanged) {
      const members = await ProjectMember.find({ project: project._id }).populate(
        'user',
        'firstName lastName email'
      );

      for (const member of members) {
        const user = member.user;
        if (!user) continue;
        mailService
          .sendProjectDeadlineChangedMail(
            user.email,
            user.firstName,
            project.name,
            oldEndDate,
            project.endDate
          )
          .catch((err) => {
            console.error(`Lỗi gửi email thay đổi deadline cho ${user.email}:`, err.message);
          });
      }
    }

    res.status(200).json({ message: 'Dự án đã được cập nhật', data: project });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Xóa dự án
 * DELETE /api/projects/:id
 * Chỉ Manager của dự án hoặc Admin.
 */
exports.deleteProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Dự án không tồn tại' });
    }

    // Kiểm tra quyền
    if (req.user.role !== 'admin' && project.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Bạn không có quyền xóa dự án này' });
    }

    await Project.findByIdAndDelete(req.params.id);

    // Xóa dữ liệu liên quan
    await ProjectMember.deleteMany({ project: req.params.id });

    const tasks = await Task.find({ project: req.params.id });
    const taskIds = tasks.map((t) => t._id);
    await Assignment.deleteMany({ task: { $in: taskIds } });
    await Task.deleteMany({ project: req.params.id });

    res.status(200).json({ message: `Dự án "${project.name}" đã được xóa thành công` });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Lấy danh sách công việc của dự án
 * GET /api/projects/:id/tasks
 * Manager của dự án, Employee là thành viên, Admin đều được xem.
 */
exports.getProjectTasks = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Dự án không tồn tại' });
    }

    // Kiểm tra quyền truy cập
    if (req.user.role === 'manager') {
      if (project.createdBy.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Bạn không có quyền xem dự án này' });
      }
    } else if (req.user.role === 'employee') {
      const membership = await ProjectMember.findOne({
        project: req.params.id,
        user: req.user._id,
      });
      if (!membership) {
        return res.status(403).json({ message: 'Bạn không phải thành viên của dự án này' });
      }
    }

    const tasks = await Task.find({ project: req.params.id })
      .populate('createdBy', 'firstName lastName email')
      .sort({ createdAt: -1 });

    const taskIds = tasks.map((t) => t._id);
    const assignments = await Assignment.find({ task: { $in: taskIds } }).populate(
      'assignee',
      'firstName lastName email avatar'
    );

    const tasksWithMembers = tasks.map((t) => {
      const taskObj = t.toObject();
      taskObj.members = assignments
        .filter((a) => a.task.toString() === taskObj._id.toString())
        .map((a) => a.assignee);
      return taskObj;
    });

    res.status(200).json({
      message: `Danh sách công việc của dự án "${project.name}"`,
      data: tasksWithMembers,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Lấy danh sách thành viên của dự án
 * GET /api/projects/:id/members
 */
exports.getProjectMembers = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Dự án không tồn tại' });
    }

    // Kiểm tra quyền truy cập
    if (req.user.role === 'manager') {
      if (project.createdBy.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Bạn không có quyền xem dự án này' });
      }
    } else if (req.user.role === 'employee') {
      const membership = await ProjectMember.findOne({
        project: req.params.id,
        user: req.user._id,
      });
      if (!membership) {
        return res.status(403).json({ message: 'Bạn không phải thành viên của dự án này' });
      }
    }

    const members = await ProjectMember.find({ project: req.params.id }).populate(
      'user',
      'firstName lastName email role'
    );
    res.status(200).json({ message: 'Danh sách thành viên dự án', data: members });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};