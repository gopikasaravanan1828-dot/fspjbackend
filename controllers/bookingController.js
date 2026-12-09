import Booking from '../models/Booking.js';
import Availability from '../models/Availability.js';
import { generateBookingCode, formatTime12h } from '../utils/timeSlots.js';
import { createNotification, notifyAdmins } from '../services/notificationService.js';
import {
  sendBookingConfirmationEmail,
  sendBookingApprovedEmail,
  sendBookingRejectedEmail,
  sendRescheduleUpdateEmail,
} from '../services/emailService.js';

const releaseSlot = async (availabilityId, slotId, bookingId) => {
  const avail = await Availability.findById(availabilityId);
  if (!avail) return null;

  const slot = avail.generatedSlots.id(slotId);
  if (!slot) return null;

  slot.bookedCount = Math.max(0, slot.bookedCount - 1);
  slot.bookingIds = slot.bookingIds.filter(
    (id) => id.toString() !== bookingId.toString()
  );
  slot.isBooked = slot.bookedCount >= avail.maxBookingsPerSlot;
  await avail.save();
  return avail;
};

export const createBooking = async (req, res, next) => {
  let reservedAvailabilityId = null;
  let reservedSlotId = null;

  try {
    const {
      availabilityId,
      slotId,
      service,
      userName,
      userEmail,
      userPhone,
      reason,
      notes = '',
    } = req.body;

    if (!availabilityId || !slotId || !service || !reason) {
      return res.status(400).json({
        success: false,
        message: 'Availability, time slot, service, and reason are required.',
      });
    }

    const avail = await Availability.findOne({ _id: availabilityId, isActive: true });
    if (!avail) {
      return res.status(404).json({
        success: false,
        message: 'Selected availability is not found or is currently inactive.',
      });
    }

    const targetSlot = avail.generatedSlots.id(slotId);
    if (!targetSlot) {
      return res.status(404).json({
        success: false,
        message: 'Selected time slot does not exist.',
      });
    }

    // Check if user already has an active booking on this exact date & time
    const conflictingUserBooking = await Booking.findOne({
      userId: req.user._id,
      date: avail.date,
      startTime: targetSlot.startTime,
      status: { $in: ['PENDING', 'APPROVED'] },
    });

    if (conflictingUserBooking) {
      return res.status(409).json({
        success: false,
        message: 'You already have an active booking for this date and time slot.',
      });
    }

    // Atomically reserve the slot if capacity remains
    const updatedAvail = await Availability.findOneAndUpdate(
      {
        _id: availabilityId,
        isActive: true,
        generatedSlots: {
          $elemMatch: {
            _id: slotId,
            bookedCount: { $lt: avail.maxBookingsPerSlot },
          },
        },
      },
      {
        $inc: { 'generatedSlots.$.bookedCount': 1 },
      },
      { new: true }
    );

    if (!updatedAvail) {
      return res.status(409).json({
        success: false,
        message: 'This time slot has just been booked by someone else. Please choose another slot.',
      });
    }

    reservedAvailabilityId = availabilityId;
    reservedSlotId = slotId;

    const booking = await Booking.create({
      bookingCode: generateBookingCode(),
      userId: req.user._id,
      availabilityId: avail._id,
      slotId: targetSlot._id,
      service: service.trim(),
      date: avail.date,
      startTime: targetSlot.startTime,
      endTime: targetSlot.endTime,
      userName: (userName || req.user.name).trim(),
      userEmail: (userEmail || req.user.email).toLowerCase().trim(),
      userPhone: (userPhone || req.user.phone).trim(),
      reason: reason.trim(),
      notes: notes.trim(),
      status: 'PENDING',
    });

    // Update slot metadata (isBooked & bookingIds)
    const slotAfter = updatedAvail.generatedSlots.id(slotId);
    if (slotAfter) {
      slotAfter.bookingIds.push(booking._id);
      slotAfter.isBooked = slotAfter.bookedCount >= updatedAvail.maxBookingsPerSlot;
      await updatedAvail.save();
    }

    const io = req.app.get('io');
    const timeLabel = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;

    await createNotification({
      recipientId: req.user._id,
      title: 'Booking Request Submitted',
      message: `Your request for "${booking.service}" on ${booking.date} (${timeLabel}) is pending admin approval.`,
      type: 'BOOKING_SUBMITTED',
      relatedBookingId: booking._id,
      io,
    });

    await notifyAdmins({
      title: 'New Booking Request',
      message: `${booking.userName} requested "${booking.service}" on ${booking.date} (${timeLabel}).`,
      type: 'BOOKING_SUBMITTED',
      relatedBookingId: booking._id,
      io,
    });

    sendBookingConfirmationEmail(booking).catch(() => {});

    if (io) {
      io.to('admins').emit('booking:created', booking);
      io.emit('availability:updated', { action: 'slot_reserved', availabilityId: avail._id });
    }

    res.status(201).json({
      success: true,
      message: 'Appointment request submitted successfully.',
      booking,
    });
  } catch (error) {
    // Rollback slot reservation if booking creation failed
    if (reservedAvailabilityId && reservedSlotId) {
      await Availability.findOneAndUpdate(
        { _id: reservedAvailabilityId, 'generatedSlots._id': reservedSlotId },
        { $inc: { 'generatedSlots.$.bookedCount': -1 } }
      ).catch(() => {});
    }
    next(error);
  }
};

export const getMyBookings = async (req, res, next) => {
  try {
    const { status, search, date } = req.query;
    const query = { userId: req.user._id };

    if (status && status !== 'ALL') {
      query.status = status.toUpperCase();
    }
    if (date) {
      query.date = date;
    }
    if (search) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ bookingCode: regex }, { service: regex }, { reason: regex }];
    }

    const bookings = await Booking.find(query).sort({ createdAt: -1 });

    res.json({
      success: true,
      bookings,
    });
  } catch (error) {
    next(error);
  }
};

export const getAllBookings = async (req, res, next) => {
  try {
    const { status, search, date, filter } = req.query;
    const query = {};

    if (status && status !== 'ALL') {
      query.status = status.toUpperCase();
    }

    const todayStr = new Date().toISOString().split('T')[0];
    if (filter === 'today') {
      query.date = todayStr;
    } else if (filter === 'upcoming') {
      query.date = { $gte: todayStr };
      if (!status || status === 'ALL') {
        query.status = { $in: ['PENDING', 'APPROVED'] };
      }
    } else if (date) {
      query.date = date;
    }

    if (search) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [
        { bookingCode: regex },
        { userName: regex },
        { userEmail: regex },
        { service: regex },
        { date: regex },
      ];
    }

    const bookings = await Booking.find(query)
      .populate('userId', 'name email phone profileImage isActive')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      bookings,
    });
  } catch (error) {
    next(error);
  }
};

export const getBookingById = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id).populate(
      'userId',
      'name email phone profileImage'
    );

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      });
    }

    const isOwner = booking.userId._id.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this booking.',
      });
    }

    res.json({
      success: true,
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const approveBooking = async (req, res, next) => {
  try {
    const { adminRemarks = '' } = req.body;
    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      });
    }

    if (booking.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: `Only PENDING bookings can be approved. Current status: ${booking.status}.`,
      });
    }

    // Verify capacity constraint against approved bookings
    const avail = await Availability.findById(booking.availabilityId);
    const maxPerSlot = avail ? avail.maxBookingsPerSlot : 1;
    const approvedSameSlot = await Booking.countDocuments({
      _id: { $ne: booking._id },
      availabilityId: booking.availabilityId,
      slotId: booking.slotId,
      status: 'APPROVED',
    });

    if (approvedSameSlot >= maxPerSlot) {
      return res.status(409).json({
        success: false,
        message: 'This slot has already reached its maximum approved booking capacity.',
      });
    }

    booking.status = 'APPROVED';
    booking.approvedAt = new Date();
    booking.adminRemarks = adminRemarks.trim();
    await booking.save();

    const io = req.app.get('io');
    const timeLabel = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;

    await createNotification({
      recipientId: booking.userId,
      title: 'Appointment Approved!',
      message: `Your appointment "${booking.service}" (${booking.bookingCode}) on ${booking.date} at ${timeLabel} has been approved.${booking.adminRemarks ? ` Remarks: ${booking.adminRemarks}` : ''}`,
      type: 'BOOKING_APPROVED',
      relatedBookingId: booking._id,
      io,
    });

    sendBookingApprovedEmail(booking).catch(() => {});

    if (io) {
      io.to(`user:${booking.userId.toString()}`).emit('booking:updated', booking);
      io.to('admins').emit('booking:updated', booking);
    }

    res.json({
      success: true,
      message: 'Booking approved successfully.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const rejectBooking = async (req, res, next) => {
  try {
    const { rejectionReason, adminRemarks = '' } = req.body;
    if (!rejectionReason || !rejectionReason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'A rejection reason is required.',
      });
    }

    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      });
    }

    if (booking.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: `Only PENDING bookings can be rejected. Current status: ${booking.status}.`,
      });
    }

    booking.status = 'REJECTED';
    booking.rejectionReason = rejectionReason.trim();
    booking.adminRemarks = adminRemarks.trim();
    await booking.save();

    // Make the slot available again
    await releaseSlot(booking.availabilityId, booking.slotId, booking._id);

    const io = req.app.get('io');
    const timeLabel = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;

    await createNotification({
      recipientId: booking.userId,
      title: 'Appointment Rejected',
      message: `Your appointment "${booking.service}" (${booking.bookingCode}) on ${booking.date} at ${timeLabel} was rejected. Reason: ${booking.rejectionReason}`,
      type: 'BOOKING_REJECTED',
      relatedBookingId: booking._id,
      io,
    });

    sendBookingRejectedEmail(booking).catch(() => {});

    if (io) {
      io.to(`user:${booking.userId.toString()}`).emit('booking:updated', booking);
      io.to('admins').emit('booking:updated', booking);
      io.emit('availability:updated', {
        action: 'slot_released',
        availabilityId: booking.availabilityId,
      });
    }

    res.json({
      success: true,
      message: 'Booking rejected and slot released.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const cancelBooking = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      });
    }

    const isOwner = booking.userId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to cancel this booking.',
      });
    }

    if (!['PENDING', 'APPROVED'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel a booking with status ${booking.status}.`,
      });
    }

    if (isOwner && !isAdmin && booking.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: 'Only pending bookings can be cancelled directly. Please request rescheduling or contact admin.',
      });
    }

    booking.status = 'CANCELLED';
    if (req.body.reason) {
      booking.adminRemarks = req.body.reason.trim();
    }
    await booking.save();

    await releaseSlot(booking.availabilityId, booking.slotId, booking._id);

    const io = req.app.get('io');

    await createNotification({
      recipientId: booking.userId,
      title: 'Appointment Cancelled',
      message: `Booking ${booking.bookingCode} for "${booking.service}" on ${booking.date} has been cancelled.`,
      type: 'BOOKING_CANCELLED',
      relatedBookingId: booking._id,
      io,
    });

    if (!isAdmin) {
      await notifyAdmins({
        title: 'Booking Cancelled by User',
        message: `${booking.userName} cancelled booking ${booking.bookingCode} (${booking.date}).`,
        type: 'BOOKING_CANCELLED',
        relatedBookingId: booking._id,
        io,
      });
    }

    if (io) {
      io.to(`user:${booking.userId.toString()}`).emit('booking:updated', booking);
      io.to('admins').emit('booking:updated', booking);
      io.emit('availability:updated', {
        action: 'slot_released',
        availabilityId: booking.availabilityId,
      });
    }

    res.json({
      success: true,
      message: 'Booking cancelled successfully.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const completeBooking = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      });
    }

    if (booking.status !== 'APPROVED') {
      return res.status(400).json({
        success: false,
        message: 'Only APPROVED bookings can be marked as completed.',
      });
    }

    booking.status = 'COMPLETED';
    await booking.save();

    const io = req.app.get('io');
    await createNotification({
      recipientId: booking.userId,
      title: 'Appointment Completed',
      message: `Your appointment "${booking.service}" (${booking.bookingCode}) has been marked completed. We would love your feedback!`,
      type: 'BOOKING_COMPLETED',
      relatedBookingId: booking._id,
      io,
    });

    if (io) {
      io.to(`user:${booking.userId.toString()}`).emit('booking:updated', booking);
      io.to('admins').emit('booking:updated', booking);
    }

    res.json({
      success: true,
      message: 'Booking marked as completed.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const requestOrHandleReschedule = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      });
    }

    const isOwner = booking.userId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    // Admin handling an existing reschedule request
    if (isAdmin && req.body.action) {
      const { action, adminComment = '' } = req.body;
      if (booking.rescheduleRequest?.status !== 'PENDING') {
        return res.status(400).json({
          success: false,
          message: 'No pending reschedule request for this booking.',
        });
      }

      const io = req.app.get('io');

      if (action === 'reject') {
        booking.rescheduleRequest.status = 'REJECTED';
        booking.rescheduleRequest.adminComment = adminComment.trim();
        await booking.save();

        await createNotification({
          recipientId: booking.userId,
          title: 'Reschedule Request Declined',
          message: `Your reschedule request for ${booking.bookingCode} was declined.${adminComment ? ` Note: ${adminComment}` : ''}`,
          type: 'RESCHEDULE_REJECTED',
          relatedBookingId: booking._id,
          io,
        });

        sendRescheduleUpdateEmail(booking, false, adminComment).catch(() => {});

        if (io) {
          io.to(`user:${booking.userId.toString()}`).emit('booking:updated', booking);
          io.to('admins').emit('booking:updated', booking);
        }

        return res.json({
          success: true,
          message: 'Reschedule request declined.',
          booking,
        });
      }

      if (action === 'approve') {
        const { requestedAvailabilityId, requestedSlotId } = booking.rescheduleRequest;
        const newAvail = await Availability.findOne({
          _id: requestedAvailabilityId,
          isActive: true,
        });
        if (!newAvail) {
          return res.status(404).json({
            success: false,
            message: 'Requested availability slot is no longer active.',
          });
        }

        const reservedNewAvail = await Availability.findOneAndUpdate(
          {
            _id: requestedAvailabilityId,
            isActive: true,
            generatedSlots: {
              $elemMatch: {
                _id: requestedSlotId,
                bookedCount: { $lt: newAvail.maxBookingsPerSlot },
              },
            },
          },
          { $inc: { 'generatedSlots.$.bookedCount': 1 } },
          { new: true }
        );

        if (!reservedNewAvail) {
          return res.status(409).json({
            success: false,
            message: 'The requested new slot is no longer available.',
          });
        }

        const newSlot = reservedNewAvail.generatedSlots.id(requestedSlotId);
        if (newSlot) {
          newSlot.bookingIds.push(booking._id);
          newSlot.isBooked = newSlot.bookedCount >= reservedNewAvail.maxBookingsPerSlot;
          await reservedNewAvail.save();
        }

        // Release old slot
        await releaseSlot(booking.availabilityId, booking.slotId, booking._id);

        booking.availabilityId = requestedAvailabilityId;
        booking.slotId = requestedSlotId;
        booking.date = booking.rescheduleRequest.requestedDate;
        booking.startTime = booking.rescheduleRequest.requestedStartTime;
        booking.endTime = booking.rescheduleRequest.requestedEndTime;
        booking.rescheduleRequest.status = 'APPROVED';
        booking.rescheduleRequest.adminComment = adminComment.trim();
        booking.reminderSent = false;
        await booking.save();

        await createNotification({
          recipientId: booking.userId,
          title: 'Reschedule Request Approved',
          message: `Booking ${booking.bookingCode} has been rescheduled to ${booking.date} at ${formatTime12h(booking.startTime)}.`,
          type: 'RESCHEDULE_APPROVED',
          relatedBookingId: booking._id,
          io,
        });

        sendRescheduleUpdateEmail(booking, true, adminComment).catch(() => {});

        if (io) {
          io.to(`user:${booking.userId.toString()}`).emit('booking:updated', booking);
          io.to('admins').emit('booking:updated', booking);
          io.emit('availability:updated', { action: 'rescheduled' });
        }

        return res.json({
          success: true,
          message: 'Reschedule request approved and schedule updated.',
          booking,
        });
      }

      return res.status(400).json({
        success: false,
        message: 'Invalid reschedule action. Use "approve" or "reject".',
      });
    }

    // User requesting a reschedule
    if (!isOwner) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to reschedule this booking.',
      });
    }

    if (!['PENDING', 'APPROVED'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: 'Only pending or approved bookings can be rescheduled.',
      });
    }

    const { availabilityId, slotId, reason } = req.body;
    if (!availabilityId || !slotId || !reason) {
      return res.status(400).json({
        success: false,
        message: 'Target availability, time slot, and reason are required.',
      });
    }

    const targetAvail = await Availability.findOne({ _id: availabilityId, isActive: true });
    if (!targetAvail) {
      return res.status(404).json({
        success: false,
        message: 'Target availability not found or inactive.',
      });
    }

    const targetSlot = targetAvail.generatedSlots.id(slotId);
    if (!targetSlot || targetSlot.bookedCount >= targetAvail.maxBookingsPerSlot) {
      return res.status(409).json({
        success: false,
        message: 'Selected target slot is not available.',
      });
    }

    booking.rescheduleRequest = {
      requestedDate: targetAvail.date,
      requestedStartTime: targetSlot.startTime,
      requestedEndTime: targetSlot.endTime,
      requestedAvailabilityId: targetAvail._id,
      requestedSlotId: targetSlot._id,
      reason: reason.trim(),
      status: 'PENDING',
      adminComment: '',
      requestedAt: new Date(),
    };
    await booking.save();

    const io = req.app.get('io');
    await notifyAdmins({
      title: 'Reschedule Request',
      message: `${booking.userName} requested to reschedule ${booking.bookingCode} to ${targetAvail.date} at ${formatTime12h(targetSlot.startTime)}.`,
      type: 'RESCHEDULE_REQUESTED',
      relatedBookingId: booking._id,
      io,
    });

    if (io) {
      io.to('admins').emit('booking:updated', booking);
    }

    res.json({
      success: true,
      message: 'Reschedule request submitted for admin approval.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};
