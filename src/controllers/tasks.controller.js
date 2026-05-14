// src/controllers/tasks.controller.js
const Task = require('../models/task.model');
const Assignment = require('../models/assignment.model');
const Project = require('../models/project.model');


/**
 * Tạo công việc mới
 * POST /api/tasks
 */
exports.createTask = async (req, res) => {
  const { name, description, priority, startDate, dueDate, project, parentTask } = req.body;

  try {
    if (!name || !project) {
      return res.status(400).json({ message: 'Tên công việc và dự án không được để trống' });
    }

    const existingProject = await Project.findById(project);
    if (!existingProject) {
      return res.status(404).json({ message: 'Dự án không tồn tại' });
    }

    const task = await Task.create({
      name,
      description,
      priority: priority || 'medium',
      startDate,
      dueDate,
      project,
      createdBy: req.user._id,
      parentTask: parentTask || null,
    });

    res.status(201).json({ message: 'Công việc đã được tạo thành công', data: task });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Lấy danh sách công việc (có thể filter theo project)
 * GET /api/tasks
 */
exports.getTasks = async (req, res) => {
  try {
    const { project, status, priority, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (project) filter.project = project;
    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    const skip = (Number(page) - 1) * Number(limit);
    const [tasks, total] = await Promise.all([
      Task.find(filter)
        .populate('project', 'name')
        .populate('createdBy', 'firstName lastName')
        .populate('parentTask', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      Task.countDocuments(filter),
    ]);

    res.status(200).json({
      message: 'Danh sách công việc',
      data: tasks,
      pagination: { total, page: Number(page), limit: Number(limit) },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Lấy thông tin công việc theo ID
 * GET /api/tasks/:id
 */
exports.getTaskById = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id)
      .populate('project', 'name')
      .populate('createdBy', 'firstName lastName email')
      .populate('parentTask', 'name status');

    if (!task) {
      return res.status(404).json({ message: 'Công việc không tồn tại' });
    }

    res.status(200).json({ message: 'Thông tin công việc', data: task });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Cập nhật công việc
 * PUT /api/tasks/:id
 */
exports.updateTask = async (req, res) => {
  try {
    const { name, description, priority, startDate, dueDate, parentTask } = req.body;
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Công việc không tồn tại' });
    }

    if (name !== undefined) task.name = name;
    if (description !== undefined) task.description = description;
    if (priority !== undefined) task.priority = priority;
    if (startDate !== undefined) task.startDate = startDate;
    if (dueDate !== undefined) task.dueDate = dueDate;
    if (parentTask !== undefined) task.parentTask = parentTask;

    await task.save();
    res.status(200).json({ message: 'Công việc đã được cập nhật', data: task });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Cập nhật trạng thái công việc (có ghi lịch sử)
 * PATCH /api/tasks/:id/status
 */
exports.updateTaskStatus = async (req, res) => {
  const { status, note } = req.body;

  try {
    if (!status) {
      return res.status(400).json({ message: 'Vui lòng cung cấp trạng thái mới' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Công việc không tồn tại' });
    }

    const fromStatus = task.status;
    task.status = status;
    await task.save();



    res.status(200).json({
      message: `Trạng thái công việc đã cập nhật từ "${fromStatus}" → "${status}"`,
      data: task,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};


/**
 * Lấy danh sách nhân viên được phân công vào công việc
 * GET /api/tasks/:id/assignments
 */
exports.getTaskAssignments = async (req, res) => {
  try {
    const assignments = await Assignment.find({ task: req.params.id }).populate(
      'assignee',
      'firstName lastName email'
    );
    res.status(200).json({ message: 'Danh sách phân công', data: assignments });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Xóa công việc
 * DELETE /api/tasks/:id
 */
exports.deleteTask = async (req, res) => {
  try {
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Công việc không tồn tại' });
    }

    await Assignment.deleteMany({ task: req.params.id });


    res.status(200).json({ message: `Công việc "${task.name}" đã được xóa thành công` });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};
