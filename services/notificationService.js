import Notification from '../models/Notification.js';
import User from '../models/User.js';

export const createNotification = async ({
  recipientId,
  title,
  message,
  type = 'SYSTEM',
  relatedBookingId = null,
  io = null,
}) => {
  const notification = await Notification.create({
    recipientId,
    title,
    message,
    type,
    relatedBookingId,
  });

  if (io) {
    io.to(`user:${recipientId.toString()}`).emit('notification:new', notification);
  }

  return notification;
};

export const notifyAdmins = async ({
  title,
  message,
  type = 'SYSTEM',
  relatedBookingId = null,
  io = null,
}) => {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  const notifications = await Promise.all(
    admins.map((admin) =>
      Notification.create({
        recipientId: admin._id,
        title,
        message,
        type,
        relatedBookingId,
      })
    )
  );

  if (io && notifications.length > 0) {
    io.to('admins').emit('notification:new', notifications[0]);
  }

  return notifications;
};
