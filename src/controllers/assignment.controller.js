// src/controllers/assignment.controller.js
const Assignment = require('../models/assignment.model');
const Task = require('../models/task.model');
const User = require('../models/user.model');

/**
 * Tạo phân công (giao việc)
 * POST /api/assignments
 */
exports.createAssignment = async (req, res) => {
  const { taskId, assigneeId } = req.body;

  try {
    if (!taskId || !assigneeId) {
      return res.status(400).json({ message: 'Vui lòng cung cấp taskId và assigneeId' });
    }

    const [task, assignee] = await Promise.all([
      Task.findById(taskId),
      User.findById(assigneeId),
    ]);

    if (!task) return res.status(404).json({ message: 'Công việc không tồn tại' });
    if (!assignee) return res.status(404).json({ message: 'Nhân viên không tồn tại' });

    const existing = await Assignment.findOne({ task: taskId, assignee: assigneeId });
    if (existing) {
      return res.status(409).json({ message: 'Nhân viên đã được phân công vào công việc này' });
    }

    const assignment = await Assignment.create({
      task: taskId,
      assignee: assigneeId,
      assignedBy: req.user._id,
    });

    const populated = await assignment
      .populate('task', 'name status')
      .then((a) => a.populate('assignee', 'firstName lastName email'));

    res.status(201).json({ message: 'Phân công thành công', data: populated });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Xóa phân công
 * DELETE /api/assignments/:id
 */
exports.deleteAssignment = async (req, res) => {
  try {
    const assignment = await Assignment.findByIdAndDelete(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: 'Bản ghi phân công không tồn tại' });
    }
    res.status(200).json({ message: 'Đã hủy phân công' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Lấy danh sách phân công theo task
 * GET /api/assignments?taskId=...
 */
exports.getAssignmentsByTask = async (req, res) => {
  const { taskId } = req.query;
  try {
    const filter = taskId ? { task: taskId } : {};
    const assignments = await Assignment.find(filter)
      .populate('task', 'name status')
      .populate('assignee', 'firstName lastName email')
      .populate('assignedBy', 'firstName lastName');

    res.status(200).json({ message: 'Danh sách phân công', data: assignments });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Lấy danh sách công việc được giao cho một nhân viên
 * GET /api/assignments/my-tasks
 */
exports.getMyAssignments = async (req, res) => {
  try {
    const assignments = await Assignment.find({ assignee: req.user._id })
      .populate({
        path: 'task',
        populate: { path: 'project', select: 'name' },
      })
      .sort({ assignedAt: -1 });

    res.status(200).json({ message: 'Công việc được giao cho tôi', data: assignments });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};
