// src/controllers/dashboard.controller.js
const Project = require('../models/project.model');
const Task = require('../models/task.model');
const User = require('../models/user.model');
const Assignment = require('../models/assignment.model');

/**
 * Tổng quan hệ thống
 * GET /api/dashboard/overview
 */
exports.getOverview = async (req, res) => {
  try {
    const [
      totalUsers,
      totalProjects,
      totalTasks,
      tasksByStatus,
      tasksByPriority,
    ] = await Promise.all([
      User.countDocuments({ isActive: true }),
      Project.countDocuments(),
      Task.countDocuments(),
      Task.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
    ]);

    // Chuyển aggregate result thành object dễ đọc
    const statusMap = {};
    tasksByStatus.forEach((s) => { statusMap[s._id] = s.count; });

    const priorityMap = {};
    tasksByPriority.forEach((p) => { priorityMap[p._id] = p.count; });

    res.status(200).json({
      message: 'Tổng quan hệ thống',
      data: {
        totalUsers,
        totalProjects,
        totalTasks,
        tasksByStatus: {
          todo: statusMap['todo'] || 0,
          in_progress: statusMap['in_progress'] || 0,
          done: statusMap['done'] || 0,
          pending: statusMap['pending'] || 0,
          cancelled: statusMap['cancelled'] || 0,
        },
        tasksByPriority: {
          low: priorityMap['low'] || 0,
          medium: priorityMap['medium'] || 0,
          high: priorityMap['high'] || 0,
        },
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Thống kê dự án của manager
 * GET /api/dashboard/my-projects
 */
exports.getMyProjects = async (req, res) => {
  try {
    const projects = await Project.find({ createdBy: req.user._id })
      .select('name progress startDate endDate')
      .sort({ createdAt: -1 });

    // Đếm số task của mỗi project
    const result = await Promise.all(
      projects.map(async (project) => {
        const taskCount = await Task.countDocuments({ project: project._id });
        const doneTasks = await Task.countDocuments({ project: project._id, status: 'done' });
        return {
          ...project.toObject(),
          taskCount,
          doneTasks,
        };
      })
    );

    res.status(200).json({ message: 'Dự án của tôi', data: result });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Thống kê công việc được giao cho nhân viên đang đăng nhập
 * GET /api/dashboard/my-tasks
 */
exports.getMyTasks = async (req, res) => {
  try {
    const assignments = await Assignment.find({ assignee: req.user._id })
      .populate({
        path: 'task',
        select: 'name status priority dueDate project',
        populate: { path: 'project', select: 'name' },
      })
      .sort({ assignedAt: -1 });

    const tasks = assignments.map((a) => a.task).filter(Boolean);

    const statusMap = {};
    tasks.forEach((t) => {
      statusMap[t.status] = (statusMap[t.status] || 0) + 1;
    });

    res.status(200).json({
      message: 'Công việc của tôi',
      data: {
        tasks,
        summary: {
          total: tasks.length,
          ...statusMap,
        },
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};