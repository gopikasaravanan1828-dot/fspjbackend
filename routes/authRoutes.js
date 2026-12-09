import express from 'express';
import {
  registerUser,
  loginUser,
  loginAdmin,
  logout,
  getMe,
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import { uploadImage } from '../middleware/upload.js';

const router = express.Router();

router.post('/register', uploadImage.single('profileImage'), registerUser);
router.post('/login', loginUser);
router.post('/admin/login', loginAdmin);
router.post('/logout', logout);
router.get('/me', protect, getMe);

export default router;
