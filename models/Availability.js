import mongoose from 'mongoose';

const generatedSlotSchema = new mongoose.Schema(
  {
    startTime: {
      type: String,
      required: true,
    },
    endTime: {
      type: String,
      required: true,
    },
    bookedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    isBooked: {
      type: Boolean,
      default: false,
    },
    bookingIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Booking',
      },
    ],
  },
  { _id: true }
);

const availabilitySchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    date: {
      type: String, // YYYY-MM-DD
      required: [true, 'Date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'],
    },
    startTime: {
      type: String, // HH:mm (24-hour)
      required: [true, 'Start time is required'],
      match: [/^\d{2}:\d{2}$/, 'Start time must be in HH:mm format'],
    },
    endTime: {
      type: String, // HH:mm (24-hour)
      required: [true, 'End time is required'],
      match: [/^\d{2}:\d{2}$/, 'End time must be in HH:mm format'],
    },
    slotDuration: {
      type: Number,
      required: [true, 'Slot duration is required'],
      min: [5, 'Slot duration must be at least 5 minutes'],
      max: [480, 'Slot duration cannot exceed 480 minutes'],
    },
    breakDuration: {
      type: Number,
      default: 0,
      min: [0, 'Break duration cannot be negative'],
      max: [120, 'Break duration cannot exceed 120 minutes'],
    },
    maxBookingsPerSlot: {
      type: Number,
      default: 1,
      min: [1, 'Maximum bookings per slot must be at least 1'],
      max: [50, 'Maximum bookings per slot cannot exceed 50'],
    },
    title: {
      type: String,
      trim: true,
      default: 'General Consultation',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    generatedSlots: [generatedSlotSchema],
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

availabilitySchema.index({ date: 1, isActive: 1 });
availabilitySchema.index({ adminId: 1, date: 1 });

const Availability = mongoose.model('Availability', availabilitySchema);
export default Availability;
