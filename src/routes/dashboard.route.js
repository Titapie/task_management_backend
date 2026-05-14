// src/routes/dashboard.route.js
const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboard.controller');
const { authenticate, requireManager } = require('../middleware/auth.middleware');

/**
 * @swagger
 * tags:
 *   - name: Dashboard
 *     description: API tổng quan và thống kê hệ thống
 */

/**
 * @swagger
 * /api/dashboard/overview:
 *   get:
 *     tags: [Dashboard]
 *     summary: Tổng quan hệ thống (Admin/Manager)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Thống kê tổng quan
 */
router.get('/overview', authenticate, requireManager, dashboardController.getOverview);


module.exports = router;