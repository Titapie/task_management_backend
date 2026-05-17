// src/controllers/dashboard.controller.js
const Project = require('../models/project.model');
const Task = require('../models/task.model');
const User = require('../models/user.model');
const Assignment = require('../models/assignment.model');
const ProjectMember = require('../models/projectMember.model');

/**
 * Tổng quan hệ thống
 * GET /api/dashboard/overview
 * - Admin: thống kê toàn hệ thống
 * - Manager: thống kê trong phạm vi dự án mình quản lý
 * - Employee: thống kê công việc được giao cho mình
 */
exports.getOverview = async (req, res) => {
  try {
    if (req.user.role === 'admin') {
      // Admin xem toàn hệ thống
      const [totalUsers, totalProjects, totalTasks, tasksByStatus, tasksByPriority] =
        await Promise.all([
          User.countDocuments({ isActive: true }),
          Project.countDocuments(),
          Task.countDocuments(),
          Task.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
          Task.aggregate([{ $group: { _id: '$priority', count: { $sum: 1 } } }]),
        ]);

      const statusMap = {};
      tasksByStatus.forEach((s) => { statusMap[s._id] = s.count; });

      const priorityMap = {};
      tasksByPriority.forEach((p) => { priorityMap[p._id] = p.count; });

      return res.status(200).json({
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
    }

    if (req.user.role === 'manager') {
      // Manager xem thống kê trong dự án mình quản lý
      const myProjects = await Project.find({ createdBy: req.user._id }).select('_id');
      const projectIds = myProjects.map((p) => p._id);

      const [totalTasks, tasksByStatus] = await Promise.all([
        Task.countDocuments({ project: { $in: projectIds } }),
        Task.aggregate([
          { $match: { project: { $in: projectIds } } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
      ]);

      const statusMap = {};
      tasksByStatus.forEach((s) => { statusMap[s._id] = s.count; });

      return res.status(200).json({
        message: 'Tổng quan dự án của tôi',
        data: {
          totalProjects: myProjects.length,
          totalTasks,
          tasksByStatus: {
            todo: statusMap['todo'] || 0,
            in_progress: statusMap['in_progress'] || 0,
            done: statusMap['done'] || 0,
            pending: statusMap['pending'] || 0,
            cancelled: statusMap['cancelled'] || 0,
          },
        },
      });
    }

    // Employee: xem thống kê task được giao cho mình
    const assignments = await Assignment.find({ assignee: req.user._id }).populate(
      'task',
      'status priority'
    );
    const tasks = assignments.map((a) => a.task).filter(Boolean);

    const statusMap = {};
    tasks.forEach((t) => { statusMap[t.status] = (statusMap[t.status] || 0) + 1; });

    return res.status(200).json({
      message: 'Thống kê công việc của tôi',
      data: {
        totalAssignedTasks: tasks.length,
        tasksByStatus: {
          todo: statusMap['todo'] || 0,
          in_progress: statusMap['in_progress'] || 0,
          done: statusMap['done'] || 0,
          pending: statusMap['pending'] || 0,
          cancelled: statusMap['cancelled'] || 0,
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
    let projects;

    if (req.user.role === 'manager') {
      projects = await Project.find({ createdBy: req.user._id })
        .select('name progress startDate endDate')
        .sort({ createdAt: -1 });
    } else if (req.user.role === 'employee') {
      const memberships = await ProjectMember.find({ user: req.user._id }).select('project');
      const projectIds = memberships.map((m) => m.project);
      projects = await Project.find({ _id: { $in: projectIds } })
        .select('name progress startDate endDate')
        .sort({ createdAt: -1 });
    } else {
      // Admin
      projects = await Project.find()
        .select('name progress startDate endDate')
        .sort({ createdAt: -1 });
    }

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

    const taskIds = tasks.map((t) => t._id);
    const allAssignments = await Assignment.find({ task: { $in: taskIds } }).populate(
      'assignee',
      'firstName lastName email avatar'
    );

    const tasksWithMembers = tasks.map((t) => {
      const taskObj = t.toObject();
      taskObj.members = allAssignments
        .filter((a) => a.task.toString() === taskObj._id.toString())
        .map((a) => a.assignee);
      return taskObj;
    });

    const statusMap = {};
    tasksWithMembers.forEach((t) => {
      statusMap[t.status] = (statusMap[t.status] || 0) + 1;
    });

    res.status(200).json({
      message: 'Công việc của tôi',
      data: {
        tasks: tasksWithMembers,
        summary: {
          total: tasksWithMembers.length,
          ...statusMap,
        },
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};