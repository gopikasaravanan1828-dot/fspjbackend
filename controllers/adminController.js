import Booking from '../models/Booking.js';
import User from '../models/User.js';

export const getDashboardStats = async (req, res, next) => {
  try {
    const todayStr = new Date().toISOString().split('T')[0];

    const [
      totalBookings,
      pendingBookings,
      approvedBookings,
      rejectedBookings,
      cancelledBookings,
      completedBookings,
      totalUsers,
      todaysAppointments,
      upcomingAppointments,
      recentBookings,
    ] = await Promise.all([
      Booking.countDocuments(),
      Booking.countDocuments({ status: 'PENDING' }),
      Booking.countDocuments({ status: 'APPROVED' }),
      Booking.countDocuments({ status: 'REJECTED' }),
      Booking.countDocuments({ status: 'CANCELLED' }),
      Booking.countDocuments({ status: 'COMPLETED' }),
      User.countDocuments({ role: 'user' }),
      Booking.countDocuments({ date: todayStr, status: { $in: ['PENDING', 'APPROVED'] } }),
      Booking.countDocuments({
        date: { $gte: todayStr },
        status: { $in: ['PENDING', 'APPROVED'] },
      }),
      Booking.find()
        .populate('userId', 'name email phone profileImage')
        .sort({ createdAt: -1 })
        .limit(8),
    ]);

    // Daily trends (last 14 days by createdAt)
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
    fourteenDaysAgo.setHours(0, 0, 0, 0);

    const dailyTrends = await Booking.aggregate([
      { $match: { createdAt: { $gte: fourteenDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          total: { $sum: 1 },
          approved: { $sum: { $cond: [{ $eq: ['$status', 'APPROVED'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ['$status', 'PENDING'] }, 1, 0] } },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          date: '$_id',
          total: 1,
          approved: 1,
          pending: 1,
        },
      },
    ]);

    // Monthly trends (last 6 months)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const monthlyTrends = await Booking.aggregate([
      { $match: { createdAt: { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          total: { $sum: 1 },
          approved: { $sum: { $cond: [{ $eq: ['$status', 'APPROVED'] }, 1, 0] } },
          rejected: { $sum: { $cond: [{ $eq: ['$status', 'REJECTED'] }, 1, 0] } },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          month: '$_id',
          total: 1,
          approved: 1,
          rejected: 1,
        },
      },
    ]);

    const statusDistribution = [
      { name: 'Pending', value: pendingBookings, color: '#f59e0b' },
      { name: 'Approved', value: approvedBookings, color: '#10b981' },
      { name: 'Rejected', value: rejectedBookings, color: '#ef4444' },
      { name: 'Cancelled', value: cancelledBookings, color: '#64748b' },
      { name: 'Completed', value: completedBookings, color: '#6366f1' },
    ];

    res.json({
      success: true,
      stats: {
        totalBookings,
        pendingBookings,
        approvedBookings,
        rejectedBookings,
        cancelledBookings,
        completedBookings,
        totalUsers,
        todaysAppointments,
        upcomingAppointments,
      },
      dailyTrends,
      monthlyTrends,
      statusDistribution,
      recentBookings,
    });
  } catch (error) {
    next(error);
  }
};

export const getUsers = async (req, res, next) => {
  try {
    const { search, isActive } = req.query;
    const query = { role: 'user' };

    if (isActive === 'true') query.isActive = true;
    if (isActive === 'false') query.isActive = false;

    if (search) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }

    const users = await User.find(query).sort({ createdAt: -1 }).lean();

    const bookingCounts = await Booking.aggregate([
      { $group: { _id: '$userId', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(bookingCounts.map((b) => [b._id.toString(), b.count]));

    const enrichedUsers = users.map((u) => ({
      ...u,
      bookingCount: countMap.get(u._id.toString()) || 0,
    }));

    res.json({
      success: true,
      users: enrichedUsers,
    });
  } catch (error) {
    next(error);
  }
};

export const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user || user.role !== 'user') {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }

    const bookings = await Booking.find({ userId: user._id }).sort({ createdAt: -1 });

    res.json({
      success: true,
      user,
      bookings,
    });
  } catch (error) {
    next(error);
  }
};

export const toggleUserStatus = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user || user.role !== 'user') {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }

    user.isActive = !user.isActive;
    await user.save();

    res.json({
      success: true,
      message: `User account ${user.isActive ? 'activated' : 'deactivated'} successfully.`,
      user,
    });
  } catch (error) {
    next(error);
  }
};

const escapeCsv = (val) => {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export const getReports = async (req, res, next) => {
  try {
    const { date, month, status, format } = req.query;
    const query = {};

    if (date) {
      query.date = date;
    } else if (month) {
      query.date = { $regex: `^${month}` };
    }

    if (status && status !== 'ALL') {
      query.status = status.toUpperCase();
    }

    const bookings = await Booking.find(query).sort({ date: -1, startTime: 1 }).lean();

    if (format === 'csv') {
      const headers = [
        'Booking ID',
        'User Name',
        'User Email',
        'Phone',
        'Service',
        'Date',
        'Start Time',
        'End Time',
        'Status',
        'Reason',
        'Admin Remarks',
        'Rejection Reason',
        'Created At',
      ];

      const rows = bookings.map((b) => [
        b.bookingCode,
        b.userName,
        b.userEmail,
        b.userPhone,
        b.service,
        b.date,
        b.startTime,
        b.endTime,
        b.status,
        b.reason,
        b.adminRemarks,
        b.rejectionReason,
        new Date(b.createdAt).toISOString(),
      ]);

      const csvContent = [
        headers.map(escapeCsv).join(','),
        ...rows.map((r) => r.map(escapeCsv).join(',')),
      ].join('\n');

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="bookings-report.csv"');
      return res.status(200).send(csvContent);
    }

    const summary = {
      total: bookings.length,
      pending: bookings.filter((b) => b.status === 'PENDING').length,
      approved: bookings.filter((b) => b.status === 'APPROVED').length,
      rejected: bookings.filter((b) => b.status === 'REJECTED').length,
      cancelled: bookings.filter((b) => b.status === 'CANCELLED').length,
      completed: bookings.filter((b) => b.status === 'COMPLETED').length,
    };

    res.json({
      success: true,
      summary,
      bookings,
    });
  } catch (error) {
    next(error);
  }
};
