import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import {
  createAvailability,
  getAvailabilities,
  getAvailabilityById,
  updateAvailability,
  deleteAvailability,
} from '../controllers/availabilityController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

const optionalAuth = async (req, res, next) => {
  try {
    let token = req.cookies?.token;
    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }
    if (token && process.env.JWT_SECRET) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = await User.findById(decoded.id);
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
};

router.post('/', protect, authorize('admin'), createAvailability);
router.get('/', optionalAuth, getAvailabilities);
router.get('/:id', optionalAuth, getAvailabilityById);
router.put('/:id', protect, authorize('admin'), updateAvailability);
router.delete('/:id', protect, authorize('admin'), deleteAvailability);

export default router;
