// src/controllers/tasks.controller.js
const Task = require('../models/task.model');
const Assignment = require('../models/assignment.model');
const Project = require('../models/project.model');
const ProjectMember = require('../models/projectMember.model');
const User = require('../models/user.model');
const mailService = require('../services/mail.service');

// ============================================================
// Helper: Map status enum → tên tiếng Việt (dùng cho email)
// ============================================================
const STATUS_VI = {
  todo: 'Chưa bắt đầu',
  in_progress: 'Đang làm',
  pending: 'Đang chờ',
  done: 'Đã hoàn thành',
  cancelled: 'Đã hủy',
};

// ============================================================
// Helper: Lấy tất cả assignees của task (populate email, name)
// ============================================================
const getTaskAssignees = async (taskId) => {
  const assignments = await Assignment.find({ task: taskId }).populate(
    'assignee',
    'firstName lastName email'
  );
  return assignments.map((a) => a.assignee).filter(Boolean);
};

// ============================================================
// Helper: Gửi email tới tất cả assignees (không throw nếu lỗi)
// ============================================================
const notifyAssigneesStatusChange = (assignees, taskName, projectName, newStatusVI, managerName) => {
  for (const user of assignees) {
    mailService
      .sendTaskStatusChangedMail(
        user.email,
        user.firstName,
        taskName,
        projectName,
        newStatusVI,
        managerName
      )
      .catch((err) => {
        console.error(`Lỗi gửi email đổi trạng thái cho ${user.email}:`, err.message);
      });
  }
};

const notifyAssigneesCancel = (assignees, taskName, projectName, managerName) => {
  for (const user of assignees) {
    mailService
      .sendTaskCancelledMail(user.email, user.firstName, taskName, projectName, managerName)
      .catch((err) => {
        console.error(`Lỗi gửi email hủy task cho ${user.email}:`, err.message);
      });
  }
};

// ============================================================
// VALID TRANSITIONS — luật chuyển trạng thái
// ============================================================
// Employee: chỉ được in_progress → done
const EMPLOYEE_ALLOWED_TRANSITIONS = {
  in_progress: ['done'],
};

// Manager/Admin: được phép mọi transition hợp lý
const MANAGER_ALLOWED_TRANSITIONS = {
  todo: ['in_progress', 'pending', 'done', 'cancelled'],
  in_progress: ['todo', 'done', 'pending', 'cancelled'],
  pending: ['in_progress', 'todo', 'cancelled'],
  done: ['in_progress', 'pending', 'cancelled'],
  cancelled: ['todo', 'in_progress', 'pending'],
};

/**
 * Tạo công việc mới
 * POST /api/tasks
 * Chỉ Manager của dự án hoặc Admin.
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

    // Kiểm tra quyền: chỉ manager của dự án hoặc admin
    if (
      req.user.role !== 'admin' &&
      existingProject.createdBy.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({ message: 'Bạn không có quyền tạo công việc trong dự án này' });
    }

    // Validate deadline task vs project
    if (dueDate && existingProject.endDate) {
      const taskDue = new Date(dueDate);
      const projEnd = new Date(existingProject.endDate);
      if (taskDue > projEnd) {
        return res.status(400).json({
          message: `Deadline công việc (${taskDue.toLocaleDateString('vi-VN')}) không được vượt quá deadline dự án (${projEnd.toLocaleDateString('vi-VN')}).`,
        });
      }
    }

    if (startDate && dueDate && new Date(startDate) > new Date(dueDate)) {
      return res.status(400).json({ message: 'Ngày bắt đầu công việc không được sau deadline.' });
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
 * - Admin: xem tất cả
 * - Manager: chỉ xem task trong các dự án mình quản lý
 * - Employee: chỉ xem task được giao cho mình hoặc trong dự án mình tham gia
 */
exports.getTasks = async (req, res) => {
  try {
    const { project, status, priority, page = 1, limit = 20 } = req.query;
    let filter = {};
    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    if (req.user.role === 'manager') {
      // Manager chỉ xem task trong dự án mình quản lý
      const myProjects = await Project.find({ createdBy: req.user._id }).select('_id');
      const projectIds = myProjects.map((p) => p._id);
      filter.project = project
        ? projectIds.includes(project)
          ? project
          : { $in: [] } // filter không khớp → trả rỗng
        : { $in: projectIds };
    } else if (req.user.role === 'employee') {
      // Employee xem task trong dự án mình tham gia HOẶC task được giao trực tiếp
      const memberships = await ProjectMember.find({ user: req.user._id }).select('project');
      const projectIds = memberships.map((m) => m.project);

      const myAssignments = await Assignment.find({ assignee: req.user._id }).select('task');
      const assignedTaskIds = myAssignments.map((a) => a.task);

      const employeeFilter = {
        $or: [
          { project: { $in: projectIds } },
          { _id: { $in: assignedTaskIds } }
        ]
      };

      if (project) {
        filter.$and = [{ project: project }, employeeFilter];
      } else {
        filter.$or = employeeFilter.$or;
      }
    } else {
      // Admin xem tất cả
      if (project) filter.project = project;
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [tasks, total] = await Promise.all([
      Task.find(filter)
        .populate('project', 'name endDate startDate')
        .populate('createdBy', 'firstName lastName')
        .populate('parentTask', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      Task.countDocuments(filter),
    ]);

    // Fetch assignments to attach members to each task
    const taskIds = tasks.map((t) => t._id);
    const assignments = await Assignment.find({ task: { $in: taskIds } }).populate(
      'assignee',
      'firstName lastName email'
    );

    const tasksWithMembers = tasks.map((t) => {
      const taskObj = t.toObject();
      taskObj.members = assignments
        .filter((a) => a.task.toString() === taskObj._id.toString())
        .map((a) => a.assignee);
      return taskObj;
    });

    res.status(200).json({
      message: 'Danh sách công việc',
      data: tasksWithMembers,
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
      .populate('project', 'name createdBy startDate endDate')
      .populate('createdBy', 'firstName lastName email')
      .populate('parentTask', 'name status');

    if (!task) {
      return res.status(404).json({ message: 'Công việc không tồn tại' });
    }

    // Kiểm tra quyền truy cập
    if (req.user.role === 'manager') {
      if (task.project.createdBy.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Bạn không có quyền xem công việc này' });
      }
    } else if (req.user.role === 'employee') {
      const membership = await ProjectMember.findOne({
        project: task.project._id,
        user: req.user._id,
      });
      const assignment = await Assignment.findOne({
        task: task._id,
        assignee: req.user._id,
      });

      if (!membership && !assignment) {
        return res.status(403).json({ message: 'Bạn không có quyền xem công việc này' });
      }
    }

    res.status(200).json({ message: 'Thông tin công việc', data: task });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Cập nhật công việc (tên, mô tả, ưu tiên, ngày)
 * PUT /api/tasks/:id
 * Chỉ Manager của dự án hoặc Admin.
 * Nếu dueDate thay đổi → gửi email cho assignees.
 */
exports.updateTask = async (req, res) => {
  try {
    const { name, description, priority, startDate, dueDate, parentTask } = req.body;
    const task = await Task.findById(req.params.id).populate('project', 'createdBy endDate startDate name');
    if (!task) {
      return res.status(404).json({ message: 'Công việc không tồn tại' });
    }

    // Kiểm tra quyền
    if (
      req.user.role !== 'admin' &&
      task.project.createdBy.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa công việc này' });
    }

    const effectiveDueDate = dueDate !== undefined ? new Date(dueDate) : task.dueDate;
    const effectiveStartDate = startDate !== undefined ? new Date(startDate) : task.startDate;

    // Validate startDate vs dueDate
    if (effectiveStartDate && effectiveDueDate && effectiveStartDate > effectiveDueDate) {
      return res.status(400).json({ message: 'Ngày bắt đầu công việc không được sau deadline.' });
    }

    // Validate dueDate vs project.endDate
    if (effectiveDueDate && task.project.endDate) {
      const projEnd = new Date(task.project.endDate);
      if (effectiveDueDate > projEnd) {
        return res.status(400).json({
          message: `Deadline công việc (${effectiveDueDate.toLocaleDateString('vi-VN')}) không được vượt quá deadline dự án (${projEnd.toLocaleDateString('vi-VN')}).`,
          code: 'TASK_DEADLINE_EXCEEDS_PROJECT',
          projectEndDate: task.project.endDate,
        });
      }
    }

    // Validate startDate vs project.startDate
    if (effectiveStartDate && task.project.startDate) {
      const projStart = new Date(task.project.startDate);
      if (effectiveStartDate < projStart) {
        return res.status(400).json({
          message: `Ngày bắt đầu công việc không được trước ngày bắt đầu dự án (${projStart.toLocaleDateString('vi-VN')}).`,
        });
      }
    }

    const oldDueDate = task.dueDate;
    const dueDateChanged =
      dueDate !== undefined &&
      (!oldDueDate || new Date(dueDate).toDateString() !== new Date(oldDueDate).toDateString());

    if (name !== undefined) task.name = name;
    if (description !== undefined) task.description = description;
    if (priority !== undefined) task.priority = priority;
    if (startDate !== undefined) task.startDate = startDate;
    if (dueDate !== undefined) task.dueDate = dueDate;
    if (parentTask !== undefined) task.parentTask = parentTask;

    await task.save();

    // Gửi email cho assignees nếu dueDate thay đổi
    if (dueDateChanged) {
      const assignees = await getTaskAssignees(task._id);
      for (const user of assignees) {
        mailService
          .sendTaskDeadlineChangedMail(
            user.email,
            user.firstName,
            task.name,
            task.project.name,
            oldDueDate,
            task.dueDate
          )
          .catch((err) => {
            console.error(`Lỗi gửi email deadline task cho ${user.email}:`, err.message);
          });
      }
    }

    res.status(200).json({ message: 'Công việc đã được cập nhật', data: task });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Cập nhật trạng thái công việc
 * PATCH /api/tasks/:id/status
 * - Manager của dự án: cập nhật mọi task trong dự án mình + gửi email
 * - Employee: chỉ cập nhật task được giao cho mình, chỉ in_progress → done
 * - Admin: toàn quyền + gửi email
 * Body: { status, startDate?, dueDate? }
 */
exports.updateTaskStatus = async (req, res) => {
  const { status, startDate, dueDate } = req.body;

  try {
    if (!status) {
      return res.status(400).json({ message: 'Vui lòng cung cấp trạng thái mới' });
    }

    // Kiểm tra status có trong enum thật không
    const validStatuses = ['todo', 'in_progress', 'done', 'pending', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        message: `Trạng thái không hợp lệ. Phải là một trong: ${validStatuses.join(', ')}`,
      });
    }

    const task = await Task.findById(req.params.id).populate('project', 'createdBy name endDate startDate');
    if (!task) {
      return res.status(404).json({ message: 'Công việc không tồn tại' });
    }

    const fromStatus = task.status;
    let managerUser = null;

    // ─── PHÂN QUYỀN ───────────────────────────────────────────
    if (req.user.role === 'employee') {
      // Employee chỉ được cập nhật task được giao cho mình
      const assignment = await Assignment.findOne({
        task: req.params.id,
        assignee: req.user._id,
      });
      if (!assignment) {
        return res.status(403).json({
          message: 'Bạn chỉ có thể cập nhật trạng thái công việc được giao cho bạn',
        });
      }

      // Employee chỉ được: in_progress → done
      const allowed = EMPLOYEE_ALLOWED_TRANSITIONS[fromStatus] || [];
      if (!allowed.includes(status)) {
        return res.status(403).json({
          message: `Bạn không có quyền chuyển công việc từ "${STATUS_VI[fromStatus]}" sang "${STATUS_VI[status]}". Bạn chỉ có thể chuyển từ "Đang làm" sang "Đã hoàn thành".`,
        });
      }
    } else if (req.user.role === 'manager') {
      // Manager chỉ cập nhật task trong dự án mình quản lý
      if (task.project.createdBy.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Bạn không có quyền cập nhật trạng thái công việc này' });
      }

      // Validate transition hợp lệ
      const allowed = MANAGER_ALLOWED_TRANSITIONS[fromStatus] || [];
      if (!allowed.includes(status)) {
        return res.status(400).json({
          message: `Không thể chuyển từ "${STATUS_VI[fromStatus]}" sang "${STATUS_VI[status]}".`,
        });
      }

      managerUser = req.user;
    } else {
      // Admin — kiểm tra transition cơ bản
      const allowed = MANAGER_ALLOWED_TRANSITIONS[fromStatus] || [];
      if (!allowed.includes(status) && fromStatus !== status) {
        return res.status(400).json({
          message: `Không thể chuyển từ "${STATUS_VI[fromStatus]}" sang "${STATUS_VI[status]}".`,
        });
      }
      managerUser = req.user;
    }

    // ─── VALIDATE NGÀY ────────────────────────────────────────
    const effectiveDueDate = dueDate !== undefined ? new Date(dueDate) : task.dueDate;
    const effectiveStartDate = startDate !== undefined ? new Date(startDate) : task.startDate;

    if (effectiveStartDate && effectiveDueDate && effectiveStartDate > effectiveDueDate) {
      return res.status(400).json({ message: 'Ngày bắt đầu công việc không được sau deadline.' });
    }

    if (effectiveDueDate && task.project.endDate) {
      const projEnd = new Date(task.project.endDate);
      if (effectiveDueDate > projEnd) {
        return res.status(400).json({
          message: `Deadline công việc (${effectiveDueDate.toLocaleDateString('vi-VN')}) không được vượt quá deadline dự án (${projEnd.toLocaleDateString('vi-VN')}).`,
          code: 'TASK_DEADLINE_EXCEEDS_PROJECT',
          projectEndDate: task.project.endDate,
        });
      }
    }

    // ─── CẬP NHẬT NGÀY THEO TRANSITION ────────────────────────
    // todo/pending → in_progress: set startDate = hôm nay nếu chưa có
    if (status === 'in_progress' && (fromStatus === 'todo' || fromStatus === 'pending') && !task.startDate && !startDate) {
      task.startDate = new Date();
    }

    if (startDate !== undefined) task.startDate = startDate;
    if (dueDate !== undefined) task.dueDate = dueDate;

    // ─── ĐỔI STATUS ───────────────────────────────────────────
    task.status = status;
    await task.save();

    // ─── GỬI EMAIL TỰ ĐỘNG ────────────────────────────────────
    // Lấy thông tin manager để hiển thị trong email
    const managerName = managerUser
      ? `${managerUser.firstName} ${managerUser.lastName}`
      : 'Quản lý';

    const projectName = task.project.name;
    const taskName = task.name;

    if (req.user.role !== 'employee') {
      const assignees = await getTaskAssignees(task._id);

      if (status === 'cancelled') {
        // Task bị hủy → email hủy
        notifyAssigneesCancel(assignees, taskName, projectName, managerName);
      } else if (status === 'pending') {
        // Task bị tạm hoãn
        notifyAssigneesStatusChange(assignees, taskName, projectName, STATUS_VI['pending'], managerName);
      } else if (status === 'in_progress' && (fromStatus === 'pending' || fromStatus === 'done' || fromStatus === 'cancelled')) {
        // Task tiếp tục / mở lại
        notifyAssigneesStatusChange(assignees, taskName, projectName, STATUS_VI['in_progress'], managerName);
      } else if (status === 'done') {
        // Manager confirm hoàn thành
        notifyAssigneesStatusChange(assignees, taskName, projectName, STATUS_VI['done'], managerName);
      } else if (status === 'todo' && fromStatus !== 'todo') {
        // Chuyển về chưa bắt đầu
        notifyAssigneesStatusChange(assignees, taskName, projectName, STATUS_VI['todo'], managerName);
      }
    }

    res.status(200).json({
      message: `Trạng thái công việc đã cập nhật từ "${STATUS_VI[fromStatus]}" → "${STATUS_VI[status]}"`,
      data: task,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};

/**
 * Employee xin làm lại task đã hoàn thành
 * POST /api/tasks/:id/request-redo
 * - Employee phải được giao task này
 * - Không đổi status task
 * - Gửi email tới manager của project
 */
exports.requestRedo = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id).populate('project', 'name createdBy');
    if (!task) {
      return res.status(404).json({ message: 'Công việc không tồn tại' });
    }

    // Chỉ employee mới gọi được
    if (req.user.role !== 'employee') {
      return res.status(403).json({ message: 'Chỉ nhân viên mới có thể gửi yêu cầu làm lại' });
    }

    // Phải được giao task
    const assignment = await Assignment.findOne({
      task: req.params.id,
      assignee: req.user._id,
    });
    if (!assignment) {
      return res.status(403).json({ message: 'Bạn không được giao công việc này' });
    }

    // Chỉ xin làm lại task đã hoàn thành
    if (task.status !== 'done') {
      return res.status(400).json({ message: 'Chỉ có thể xin làm lại công việc đã hoàn thành' });
    }

    // Lấy thông tin manager của project
    const manager = await User.findById(task.project.createdBy).select('firstName lastName email');
    if (!manager) {
      return res.status(500).json({ message: 'Không tìm thấy thông tin manager của dự án' });
    }

    const employeeName = `${req.user.firstName} ${req.user.lastName}`;
    const managerName = `${manager.firstName} ${manager.lastName}`;

    // Gửi email tới manager (không await, không lưu DB)
    mailService
      .sendEmployeeRedoRequestMail(
        manager.email,
        managerName,
        employeeName,
        task.name,
        task.project.name
      )
      .catch((err) => {
        console.error(`Lỗi gửi email request redo cho manager ${manager.email}:`, err.message);
      });

    res.status(200).json({
      message: 'Yêu cầu làm lại đã được gửi tới manager. Trạng thái công việc sẽ được cập nhật sau khi manager xem xét.',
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
    const task = await Task.findById(req.params.id).populate('project', 'createdBy');
    if (!task) {
      return res.status(404).json({ message: 'Công việc không tồn tại' });
    }

    // Kiểm tra quyền
    if (req.user.role === 'manager') {
      if (task.project.createdBy.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Bạn không có quyền xem thông tin này' });
      }
    } else if (req.user.role === 'employee') {
      const membership = await ProjectMember.findOne({
        project: task.project._id,
        user: req.user._id,
      });
      const assignment = await Assignment.findOne({
        task: task._id,
        assignee: req.user._id,
      });

      if (!membership && !assignment) {
        return res.status(403).json({ message: 'Bạn không có quyền xem công việc này' });
      }
    }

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
 * Chỉ Manager của dự án hoặc Admin.
 */
exports.deleteTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id).populate('project', 'createdBy');
    if (!task) {
      return res.status(404).json({ message: 'Công việc không tồn tại' });
    }

    // Kiểm tra quyền
    if (
      req.user.role !== 'admin' &&
      task.project.createdBy.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({ message: 'Bạn không có quyền xóa công việc này' });
    }

    await Task.findByIdAndDelete(req.params.id);
    await Assignment.deleteMany({ task: req.params.id });

    res.status(200).json({ message: `Công việc "${task.name}" đã được xóa thành công` });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi hệ thống', error: error.message });
  }
};
