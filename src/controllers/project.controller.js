// src/controllers/project.controller.js
const Project = require('../models/project.model');
const ProjectMember = require('../models/projectMember.model');
const Task = require('../models/task.model');
const Assignment = require('../models/assignment.model');

/**
 * Tạo dự án mới
 * POST /api/projects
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
 * Lấy danh sách tất cả dự án
 * GET /api/projects
 */
exports.getProjects = async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const [projects, total] = await Promise.all([
      Project.find()
        .populate('createdBy', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      Project.countDocuments(),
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
    res.status(200).json({ message: 'Thông tin dự án', data: project });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Cập nhật dự án
 * PUT /api/projects/:id
 */
exports.updateProject = async (req, res) => {
  try {
    const { name, description, startDate, endDate, progress } = req.body;
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ message: 'Dự án không tồn tại' });
    }

    if (name !== undefined) project.name = name;
    if (description !== undefined) project.description = description;
    if (startDate !== undefined) project.startDate = startDate;
    if (endDate !== undefined) project.endDate = endDate;
    if (progress !== undefined) project.progress = progress;

    await project.save();
    res.status(200).json({ message: 'Dự án đã được cập nhật', data: project });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Xóa dự án
 * DELETE /api/projects/:id
 */
exports.deleteProject = async (req, res) => {
  try {
    const project = await Project.findByIdAndDelete(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Dự án không tồn tại' });
    }
    // Xóa dữ liệu liên quan
    await ProjectMember.deleteMany({ project: req.params.id });

    // Tìm các task của project để xóa assignment
    const tasks = await Task.find({ project: req.params.id });
    const taskIds = tasks.map(t => t._id);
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
 */
exports.getProjectTasks = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Dự án không tồn tại' });
    }

    const tasks = await Task.find({ project: req.params.id })
      .populate('createdBy', 'firstName lastName email')
      .sort({ createdAt: -1 });

    res.status(200).json({
      message: `Danh sách công việc của dự án "${project.name}"`,
      data: tasks,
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
    const members = await ProjectMember.find({ project: req.params.id }).populate(
      'user',
      'firstName lastName email role'
    );
    res.status(200).json({ message: 'Danh sách thành viên dự án', data: members });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};