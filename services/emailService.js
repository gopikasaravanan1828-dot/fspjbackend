import { sendEmail } from '../config/email.js';
import { formatTime12h } from '../utils/timeSlots.js';

const wrapEmailTemplate = (title, bodyHtml) => `
  <div style="font-family: 'Inter', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f8fafc; padding: 24px;">
    <div style="background: #ffffff; border-radius: 12px; padding: 32px; border: 1px solid #e2e8f0;">
      <div style="margin-bottom: 20px; border-bottom: 2px solid #4f46e5; padding-bottom: 12px;">
        <h2 style="margin: 0; color: #1e293b; font-size: 20px;">AppointFlow</h2>
      </div>
      <h3 style="color: #0f172a; margin-top: 0;">${title}</h3>
      <div style="color: #334155; line-height: 1.6; font-size: 15px;">
        ${bodyHtml}
      </div>
      <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b;">
        This is an automated message from AppointFlow Appointment Management System.
      </div>
    </div>
  </div>
`;

export const sendBookingConfirmationEmail = async (booking) => {
  const timeRange = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;
  return sendEmail({
    to: booking.userEmail,
    subject: `Booking Request Received (${booking.bookingCode})`,
    html: wrapEmailTemplate(
      'Booking Request Submitted',
      `
        <p>Hi ${booking.userName},</p>
        <p>We have received your appointment request. It is currently <strong>PENDING</strong> admin review.</p>
        <p><strong>Booking ID:</strong> ${booking.bookingCode}<br/>
        <strong>Service:</strong> ${booking.service}<br/>
        <strong>Date:</strong> ${booking.date}<br/>
        <strong>Time:</strong> ${timeRange}</p>
        <p>You will receive an email and dashboard notification once an administrator reviews your request.</p>
      `
    ),
  });
};

export const sendBookingApprovedEmail = async (booking) => {
  const timeRange = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;
  return sendEmail({
    to: booking.userEmail,
    subject: `Appointment Approved (${booking.bookingCode})`,
    html: wrapEmailTemplate(
      'Appointment Approved',
      `
        <p>Hi ${booking.userName},</p>
        <p>Great news! Your appointment request has been <strong style="color: #16a34a;">APPROVED</strong>.</p>
        <p><strong>Booking ID:</strong> ${booking.bookingCode}<br/>
        <strong>Service:</strong> ${booking.service}<br/>
        <strong>Date:</strong> ${booking.date}<br/>
        <strong>Time:</strong> ${timeRange}</p>
        ${booking.adminRemarks ? `<p><strong>Admin Remarks:</strong> ${booking.adminRemarks}</p>` : ''}
        <p>We look forward to seeing you!</p>
      `
    ),
  });
};

export const sendBookingRejectedEmail = async (booking) => {
  const timeRange = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;
  return sendEmail({
    to: booking.userEmail,
    subject: `Appointment Request Update (${booking.bookingCode})`,
    html: wrapEmailTemplate(
      'Appointment Request Rejected',
      `
        <p>Hi ${booking.userName},</p>
        <p>Unfortunately, your appointment request (${booking.bookingCode}) for <strong>${booking.date}</strong> at <strong>${timeRange}</strong> has been <strong style="color: #dc2626;">REJECTED</strong>.</p>
        <p><strong>Reason:</strong> ${booking.rejectionReason || 'No reason provided.'}</p>
        <p>You are welcome to browse other available slots and submit a new booking request.</p>
      `
    ),
  });
};

export const sendRescheduleUpdateEmail = async (booking, approved, comment) => {
  const timeRange = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;
  return sendEmail({
    to: booking.userEmail,
    subject: `Reschedule Request ${approved ? 'Approved' : 'Declined'} (${booking.bookingCode})`,
    html: wrapEmailTemplate(
      `Reschedule Request ${approved ? 'Approved' : 'Declined'}`,
      `
        <p>Hi ${booking.userName},</p>
        <p>Your reschedule request for booking <strong>${booking.bookingCode}</strong> has been <strong>${approved ? 'APPROVED' : 'REJECTED'}</strong>.</p>
        <p><strong>Current Schedule:</strong> ${booking.date} at ${timeRange}</p>
        ${comment ? `<p><strong>Admin Comment:</strong> ${comment}</p>` : ''}
      `
    ),
  });
};

export const sendReminderEmail = async (booking) => {
  const timeRange = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;
  return sendEmail({
    to: booking.userEmail,
    subject: `Upcoming Appointment Reminder (${booking.bookingCode})`,
    html: wrapEmailTemplate(
      'Appointment Reminder',
      `
        <p>Hi ${booking.userName},</p>
        <p>This is a friendly reminder for your upcoming approved appointment:</p>
        <p><strong>Booking ID:</strong> ${booking.bookingCode}<br/>
        <strong>Service:</strong> ${booking.service}<br/>
        <strong>Date:</strong> ${booking.date}<br/>
        <strong>Time:</strong> ${timeRange}</p>
      `
    ),
  });
};
