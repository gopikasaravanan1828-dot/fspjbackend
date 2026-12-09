import Feedback from '../models/Feedback.js';
import Booking from '../models/Booking.js';

export const createFeedback = async (req, res, next) => {
  try {
    const { bookingId, rating, comment } = req.body;

    if (!bookingId || !rating || !comment) {
      return res.status(400).json({
        success: false,
        message: 'Booking ID, rating, and comment are required.',
      });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      });
    }

    if (booking.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only submit feedback for your own bookings.',
      });
    }

    if (booking.status !== 'COMPLETED') {
      return res.status(400).json({
        success: false,
        message: 'Feedback can only be submitted after an appointment is completed.',
      });
    }

    const existing = await Feedback.findOne({ bookingId });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'Feedback has already been submitted for this appointment.',
      });
    }

    const feedback = await Feedback.create({
      userId: req.user._id,
      bookingId,
      rating: Number(rating),
      comment: comment.trim(),
    });

    res.status(201).json({
      success: true,
      message: 'Thank you for your feedback!',
      feedback,
    });
  } catch (error) {
    next(error);
  }
};

export const getFeedbacks = async (req, res, next) => {
  try {
    const query = req.user.role === 'admin' ? {} : { userId: req.user._id };

    const feedbacks = await Feedback.find(query)
      .populate('userId', 'name email profileImage')
      .populate('bookingId', 'bookingCode service date startTime endTime')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      feedbacks,
    });
  } catch (error) {
    next(error);
  }
};
