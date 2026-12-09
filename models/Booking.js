import mongoose from 'mongoose';

const rescheduleRequestSchema = new mongoose.Schema(
  {
    requestedDate: { type: String, default: '' },
    requestedStartTime: { type: String, default: '' },
    requestedEndTime: { type: String, default: '' },
    requestedAvailabilityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Availability',
      default: null,
    },
    requestedSlotId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    reason: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['NONE', 'PENDING', 'APPROVED', 'REJECTED'],
      default: 'NONE',
    },
    adminComment: { type: String, trim: true, default: '' },
    requestedAt: { type: Date, default: null },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    bookingCode: {
      type: String,
      unique: true,
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    availabilityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Availability',
      required: true,
    },
    slotId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    service: {
      type: String,
      required: [true, 'Service or appointment title is required'],
      trim: true,
    },
    date: {
      type: String, // YYYY-MM-DD
      required: true,
    },
    startTime: {
      type: String, // HH:mm
      required: true,
    },
    endTime: {
      type: String, // HH:mm
      required: true,
    },
    userName: {
      type: String,
      required: true,
      trim: true,
    },
    userEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    userPhone: {
      type: String,
      required: true,
      trim: true,
    },
    reason: {
      type: String,
      required: [true, 'Reason for appointment is required'],
      trim: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED'],
      default: 'PENDING',
    },
    adminRemarks: {
      type: String,
      trim: true,
      default: '',
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    rescheduleRequest: {
      type: rescheduleRequestSchema,
      default: () => ({ status: 'NONE' }),
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    reminderSent: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

bookingSchema.index({ userId: 1, createdAt: -1 });
bookingSchema.index({ status: 1, date: 1 });
bookingSchema.index({ date: 1, startTime: 1 });
// Prevent the same user from holding multiple active (PENDING/APPROVED) bookings on the exact same slot
bookingSchema.index(
  { userId: 1, availabilityId: 1, slotId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['PENDING', 'APPROVED'] } },
  }
);

const Booking = mongoose.model('Booking', bookingSchema);
export default Booking;
