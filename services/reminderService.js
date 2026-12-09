import Booking from '../models/Booking.js';
import { createNotification } from './notificationService.js';
import { sendReminderEmail } from './emailService.js';
import { formatTime12h } from '../utils/timeSlots.js';

export const checkAndSendReminders = async (io) => {
  try {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    const bookings = await Booking.find({
      status: 'APPROVED',
      reminderSent: false,
      date: { $in: [todayStr, tomorrowStr] },
    }).populate('userId', 'reminderMinutesBefore');

    for (const booking of bookings) {
      const [hours, minutes] = booking.startTime.split(':').map(Number);
      const [year, month, day] = booking.date.split('-').map(Number);
      const appointmentDate = new Date(year, month - 1, day, hours, minutes, 0);

      const diffMinutes = (appointmentDate.getTime() - now.getTime()) / (1000 * 60);
      const reminderWindow = booking.userId?.reminderMinutesBefore || 60;

      if (diffMinutes > 0 && diffMinutes <= reminderWindow) {
        booking.reminderSent = true;
        await booking.save();

        await createNotification({
          recipientId: booking.userId._id,
          title: 'Upcoming Appointment Reminder',
          message: `Your appointment "${booking.service}" (${booking.bookingCode}) is scheduled for ${booking.date} at ${formatTime12h(booking.startTime)}.`,
          type: 'REMINDER',
          relatedBookingId: booking._id,
          io,
        });

        await sendReminderEmail(booking);
      }
    }
  } catch (error) {
    console.error('Reminder check error:', error.message);
  }
};

export const startReminderScheduler = (io) => {
  // Run every 5 minutes
  const intervalId = setInterval(() => {
    checkAndSendReminders(io);
  }, 5 * 60 * 1000);

  return intervalId;
};
