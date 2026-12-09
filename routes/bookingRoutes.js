import express from 'express';
import {
  createBooking,
  getMyBookings,
  getAllBookings,
  getBookingById,
  approveBooking,
  rejectBooking,
  cancelBooking,
  completeBooking,
  requestOrHandleReschedule,
} from '../controllers/bookingController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router.post('/', protect, authorize('user'), createBooking);
router.get('/my-bookings', protect, authorize('user'), getMyBookings);
router.get('/', protect, authorize('admin'), getAllBookings);
router.get('/:id', protect, getBookingById);
router.patch('/:id/approve', protect, authorize('admin'), approveBooking);
router.patch('/:id/reject', protect, authorize('admin'), rejectBooking);
router.patch('/:id/complete', protect, authorize('admin'), completeBooking);
router.patch('/:id/cancel', protect, cancelBooking);
router.patch('/:id/reschedule', protect, requestOrHandleReschedule);

export default router;
