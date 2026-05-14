// src/routes/notification.route.js
const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notification.controller');
const { authenticate, requireManager } = require('../middleware/auth.middleware');

/**
 * @swagger
 * tags:
 *   - name: Thông báo
 *     description: API quản lý thông báo người dùng
 */

/**
 * @swagger
 * /api/notifications:
 *   get:
 *     tags: [Thông báo]
 *     summary: Lấy danh sách thông báo của tôi
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: page
 *         in: query
 *         schema:
 *           type: integer
 *           default: 1
 *       - name: limit
 *         in: query
 *         schema:
 *           type: integer
 *           default: 20
 *     responses:
 *       200:
 *         description: Danh sách thông báo
 */
router.get('/', authenticate, notificationController.getNotifications);

/**
 * @swagger
 * /api/notifications:
 *   post:
 *     tags: [Thông báo]
 *     summary: Tạo thông báo mới (Chỉ dành cho Manager/Admin)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, message]
 *             properties:
 *               title:
 *                 type: string
 *               message:
 *                 type: string
 *               userId:
 *                 type: string
 *               type:
 *                 type: string
 *                 enum: [assignment, status_change, project, general]
 *     responses:
 *       201:
 *         description: Thông báo đã được tạo
 *       403:
 *         description: Không có quyền truy cập (Yêu cầu Manager/Admin)
 */
router.post('/', authenticate, requireManager, notificationController.createNotification);

/**
 * @swagger
 * /api/notifications/read-all:
 *   patch:
 *     tags: [Thông báo]
 *     summary: Đánh dấu tất cả là đã đọc
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Tất cả thông báo đã được đánh dấu đã đọc
 */
router.patch('/read-all', authenticate, notificationController.markAllAsRead);

/**
 * @swagger
 * /api/notifications/{id}/read:
 *   patch:
 *     tags: [Thông báo]
 *     summary: Đánh dấu một thông báo là đã đọc
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Đã đánh dấu đã đọc
 *       404:
 *         description: Thông báo không tồn tại
 */
router.patch('/:id/read', authenticate, notificationController.markAsRead);

/**
 * @swagger
 * /api/notifications:
 *   delete:
 *     tags: [Thông báo]
 *     summary: Xóa tất cả thông báo của tôi
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Tất cả thông báo đã được xóa
 */
router.delete('/', authenticate, notificationController.deleteAllNotifications);

/**
 * @swagger
 * /api/notifications/{id}:
 *   delete:
 *     tags: [Thông báo]
 *     summary: Xóa một thông báo
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Thông báo đã được xóa
 *       404:
 *         description: Thông báo không tồn tại
 */
router.delete('/:id', authenticate, notificationController.deleteNotification);

module.exports = router;