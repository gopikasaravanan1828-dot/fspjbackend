import express from 'express';
import { createFeedback, getFeedbacks } from '../controllers/feedbackController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router.post('/', protect, authorize('user'), createFeedback);
router.get('/', protect, getFeedbacks);

export default router;
