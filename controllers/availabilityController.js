import Availability from '../models/Availability.js';
import Booking from '../models/Booking.js';
import { generateTimeSlots } from '../utils/timeSlots.js';

export const createAvailability = async (req, res, next) => {
  try {
    const {
      date,
      dates,
      startTime,
      endTime,
      slotDuration,
      breakDuration = 0,
      maxBookingsPerSlot = 1,
      title = 'General Consultation',
      description = '',
      isActive = true,
    } = req.body;

    const targetDates = Array.isArray(dates) && dates.length > 0 ? dates : date ? [date] : [];
    if (targetDates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one date is required.',
      });
    }

    if (!startTime || !endTime || !slotDuration) {
      return res.status(400).json({
        success: false,
        message: 'Start time, end time, and slot duration are required.',
      });
    }

    let generatedSlots;
    try {
      generatedSlots = generateTimeSlots(
        startTime,
        endTime,
        Number(slotDuration),
        Number(breakDuration)
      );
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }

    const createdDocs = [];
    for (const d of targetDates) {
      const doc = await Availability.create({
        adminId: req.user._id,
        date: d,
        startTime,
        endTime,
        slotDuration: Number(slotDuration),
        breakDuration: Number(breakDuration),
        maxBookingsPerSlot: Number(maxBookingsPerSlot),
        title: title.trim() || 'General Consultation',
        description: description.trim(),
        generatedSlots: generatedSlots.map((s) => ({ ...s })),
        isActive,
      });
      createdDocs.push(doc);
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('availability:updated', { action: 'created', dates: targetDates });
    }

    res.status(201).json({
      success: true,
      message:
        createdDocs.length > 1
          ? `Created availability for ${createdDocs.length} dates.`
          : 'Availability created successfully.',
      availability: createdDocs.length === 1 ? createdDocs[0] : createdDocs,
      availabilities: createdDocs,
    });
  } catch (error) {
    next(error);
  }
};

export const getAvailabilities = async (req, res, next) => {
  try {
    const { date, fromDate, toDate, includeInactive } = req.query;
    const isAdmin = req.user && req.user.role === 'admin';

    const query = {};
    if (!isAdmin || includeInactive !== 'true') {
      query.isActive = true;
    }

    if (date) {
      query.date = date;
    } else if (fromDate || toDate) {
      query.date = {};
      if (fromDate) query.date.$gte = fromDate;
      if (toDate) query.date.$lte = toDate;
    } else if (!isAdmin) {
      const today = new Date().toISOString().split('T')[0];
      query.date = { $gte: today };
    }

    const availabilities = await Availability.find(query).sort({ date: 1, startTime: 1 });

    res.json({
      success: true,
      availabilities,
    });
  } catch (error) {
    next(error);
  }
};

export const getAvailabilityById = async (req, res, next) => {
  try {
    const availability = await Availability.findById(req.params.id);
    if (!availability) {
      return res.status(404).json({
        success: false,
        message: 'Availability record not found.',
      });
    }
    res.json({
      success: true,
      availability,
    });
  } catch (error) {
    next(error);
  }
};

export const updateAvailability = async (req, res, next) => {
  try {
    const availability = await Availability.findById(req.params.id);
    if (!availability) {
      return res.status(404).json({
        success: false,
        message: 'Availability record not found.',
      });
    }

    const {
      date,
      startTime,
      endTime,
      slotDuration,
      breakDuration,
      maxBookingsPerSlot,
      title,
      description,
      isActive,
    } = req.body;

    const hasBookedSlots = availability.generatedSlots.some((s) => s.bookedCount > 0);
    const timeChanged =
      (date && date !== availability.date) ||
      (startTime && startTime !== availability.startTime) ||
      (endTime && endTime !== availability.endTime) ||
      (slotDuration !== undefined && Number(slotDuration) !== availability.slotDuration) ||
      (breakDuration !== undefined && Number(breakDuration) !== availability.breakDuration);

    if (timeChanged && hasBookedSlots) {
      return res.status(409).json({
        success: false,
        message:
          'Cannot modify date, time range, or slot duration because some slots already have pending or approved bookings.',
      });
    }

    if (timeChanged) {
      const newDate = date || availability.date;
      const newStart = startTime || availability.startTime;
      const newEnd = endTime || availability.endTime;
      const newDur = slotDuration !== undefined ? Number(slotDuration) : availability.slotDuration;
      const newBreak =
        breakDuration !== undefined ? Number(breakDuration) : availability.breakDuration;

      try {
        availability.generatedSlots = generateTimeSlots(newStart, newEnd, newDur, newBreak);
      } catch (err) {
        return res.status(400).json({
          success: false,
          message: err.message,
        });
      }
      availability.date = newDate;
      availability.startTime = newStart;
      availability.endTime = newEnd;
      availability.slotDuration = newDur;
      availability.breakDuration = newBreak;
    }

    if (maxBookingsPerSlot !== undefined) {
      const newMax = Number(maxBookingsPerSlot);
      availability.maxBookingsPerSlot = newMax;
      availability.generatedSlots.forEach((slot) => {
        slot.isBooked = slot.bookedCount >= newMax;
      });
    }

    if (title !== undefined) availability.title = title.trim();
    if (description !== undefined) availability.description = description.trim();
    if (typeof isActive === 'boolean') availability.isActive = isActive;

    await availability.save();

    const io = req.app.get('io');
    if (io) {
      io.emit('availability:updated', { action: 'updated', id: availability._id });
    }

    res.json({
      success: true,
      message: 'Availability updated successfully.',
      availability,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAvailability = async (req, res, next) => {
  try {
    const availability = await Availability.findById(req.params.id);
    if (!availability) {
      return res.status(404).json({
        success: false,
        message: 'Availability record not found.',
      });
    }

    const activeBookingsCount = await Booking.countDocuments({
      availabilityId: availability._id,
      status: { $in: ['PENDING', 'APPROVED'] },
    });

    if (activeBookingsCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete availability with ${activeBookingsCount} active pending or approved booking(s). Please resolve them first or disable availability instead.`,
      });
    }

    await availability.deleteOne();

    const io = req.app.get('io');
    if (io) {
      io.emit('availability:updated', { action: 'deleted', id: req.params.id });
    }

    res.json({
      success: true,
      message: 'Availability deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
