// src/controllers/statistics.controller.js
const Task = require('../models/task.model');
const Assignment = require('../models/assignment.model');
const Project = require('../models/project.model');
const User = require('../models/user.model');

/**
 * Thống kê công việc theo trạng thái
 * GET /api/statistics/tasks/status
 */
exports.getTaskStatusStats = async (req, res) => {
  try {
    const { projectId } = req.query;
    const match = projectId ? { project: require('mongoose').Types.ObjectId(projectId) } : {};

    const stats = await Task.aggregate([
      { $match: match },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const result = {
      todo: 0,
      in_progress: 0,
      done: 0,
      pending: 0,
      cancelled: 0,
      total: 0,
    };

    stats.forEach((s) => {
      if (result.hasOwnProperty(s._id)) {
        result[s._id] = s.count;
      }
      result.total += s.count;
    });

    res.status(200).json({ message: 'Thống kê công việc theo trạng thái', data: result });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Thống kê công việc của từng nhân viên
 * GET /api/statistics/tasks/user/:userId
 */
exports.getUserTaskStats = async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId).select('firstName lastName email');
    if (!user) return res.status(404).json({ message: 'Người dùng không tồn tại' });

    const assignments = await Assignment.find({ assignee: userId }).populate('task', 'status priority');

    const stats = {
      total: assignments.length,
      todo: 0,
      in_progress: 0,
      done: 0,
      pending: 0,
      cancelled: 0,
    };

    assignments.forEach((a) => {
      if (a.task && stats.hasOwnProperty(a.task.status)) {
        stats[a.task.status]++;
      }
    });

    res.status(200).json({
      message: `Thống kê công việc của ${user.firstName} ${user.lastName}`,
      data: { user, stats },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Thống kê tổng quan công việc (theo project hoặc toàn hệ thống)
 * GET /api/statistics/tasks
 */
exports.getTaskStatistics = async (req, res) => {
  try {
    const { projectId } = req.query;
    const filter = projectId ? { project: projectId } : {};

    const [total, byStatus, byPriority] = await Promise.all([
      Task.countDocuments(filter),
      Task.aggregate([
        { $match: filter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: filter },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
    ]);

    const statusResult = {};
    byStatus.forEach((s) => { statusResult[s._id] = s.count; });

    const priorityResult = {};
    byPriority.forEach((p) => { priorityResult[p._id] = p.count; });

    res.status(200).json({
      message: 'Thống kê công việc',
      data: {
        total,
        byStatus: statusResult,
        byPriority: priorityResult,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Thống kê tiến độ dự án
 * GET /api/statistics/projects
 */
exports.getProjectStats = async (req, res) => {
  try {
    const projects = await Project.find().select('name progress startDate endDate createdBy');

    const result = await Promise.all(
      projects.map(async (project) => {
        const [totalTasks, doneTasks] = await Promise.all([
          Task.countDocuments({ project: project._id }),
          Task.countDocuments({ project: project._id, status: 'done' }),
        ]);
        return {
          ...project.toObject(),
          totalTasks,
          doneTasks,
          completionRate: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0,
        };
      })
    );

    res.status(200).json({ message: 'Thống kê dự án', data: result });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};
