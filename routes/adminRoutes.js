import express from 'express';
import {
  getDashboardStats,
  getUsers,
  getUserById,
  toggleUserStatus,
  getReports,
} from '../controllers/adminController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/dashboard', getDashboardStats);
router.get('/users', getUsers);
router.get('/users/:id', getUserById);
router.patch('/users/:id/toggle-status', toggleUserStatus);
router.get('/reports', getReports);

export default router;
