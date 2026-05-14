// src/routes/user.route.js
const express = require('express');
const router = express.Router();
const userController = require('../controllers/user.controller');
const { authenticate, requireManager, requireAdmin } = require('../middleware/auth.middleware');

/**
 * @swagger
 * tags:
 *   - name: Người dùng
 *     description: API quản lý thông tin người dùng
 */

/**
 * @swagger
 * /api/users:
 *   get:
 *     tags: [Người dùng]
 *     summary: Lấy danh sách người dùng (Manager/Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách người dùng
 */
router.get('/', authenticate, requireManager, userController.getUsers);

/**
 * @swagger
 * /api/users:
 *   post:
 *     tags: [Người dùng]
 *     summary: Tạo người dùng mới (Admin)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [firstName, lastName, email, password]
 *             properties:
 *               firstName:
 *                 type: string
 *               lastName:
 *                 type: string
 *               email:
 *                 type: string
 *               password:
 *                 type: string
 *               role:
 *                 type: string
 *                 enum: [employee, manager, admin]
 *     responses:
 *       201:
 *         description: Người dùng đã được tạo
 */
router.post('/', authenticate, requireAdmin, userController.createUser);

/**
 * @swagger
 * /api/users/me:
 *   patch:
 *     tags: [Người dùng]
 *     summary: Cập nhật thông tin cá nhân
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               firstName:
 *                 type: string
 *               lastName:
 *                 type: string
 *     responses:
 *       200:
 *         description: Cập nhật thành công
 */
router.patch('/me', authenticate, userController.updateMe);


/**
 * @swagger
 * /api/users/{id}:
 *   patch:
 *     tags: [Người dùng]
 *     summary: Cập nhật thông tin người dùng (Manager/Admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               firstName:
 *                 type: string
 *               lastName:
 *                 type: string
 *     responses:
 *       200:
 *         description: Cập nhật thành công
 */
router.patch('/:id', authenticate, requireManager, userController.updateUser);

/**
 * @swagger
 * /api/users/{id}/status:
 *   patch:
 *     tags: [Người dùng]
 *     summary: Cập nhật trạng thái tài khoản (Manager/Admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               isActive:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Trạng thái đã được cập nhật
 */
router.patch('/:id/status', authenticate, requireManager, userController.updateStatus);

/**
 * @swagger
 * /api/users/{id}:
 *   delete:
 *     tags: [Người dùng]
 *     summary: Xóa người dùng (Admin)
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
 *         description: Người dùng đã được xóa
 */
router.delete('/:id', authenticate, requireAdmin, userController.deleteUser);


module.exports = router;