import User from '../models/User.js';
import {
  isCloudinaryConfigured,
  uploadBufferToCloudinary,
  deleteFromCloudinary,
} from '../config/cloudinary.js';

export const getProfile = async (req, res) => {
  res.json({
    success: true,
    user: req.user,
  });
};

export const updateProfile = async (req, res, next) => {
  try {
    const { name, email, phone, reminderMinutesBefore } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (name) user.name = name.trim();
    if (phone) user.phone = phone.trim();

    if (email && email.toLowerCase().trim() !== user.email) {
      const existing = await User.findOne({ email: email.toLowerCase().trim() });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'Email address is already in use.',
        });
      }
      user.email = email.toLowerCase().trim();
    }

    if (reminderMinutesBefore !== undefined) {
      const mins = Number(reminderMinutesBefore);
      if (mins >= 5 && mins <= 1440) {
        user.reminderMinutesBefore = mins;
      }
    }

    await user.save();

    res.json({
      success: true,
      message: 'Profile updated successfully.',
      user,
    });
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'All password fields are required.',
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'New passwords do not match.',
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long.',
      });
    }

    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect.',
      });
    }

    user.password = newPassword;
    await user.save();

    res.json({
      success: true,
      message: 'Password changed successfully.',
    });
  } catch (error) {
    next(error);
  }
};

export const uploadProfileImage = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please select an image file to upload.',
      });
    }

    if (!isCloudinaryConfigured()) {
      return res.status(400).json({
        success: false,
        message: 'Cloudinary is not configured. Please set CLOUDINARY_* environment variables.',
      });
    }

    const user = await User.findById(req.user._id);
    const oldPublicId = user.profileImage?.publicId;

    const uploaded = await uploadBufferToCloudinary(req.file.buffer, 'appointflow/profiles');
    user.profileImage = uploaded;
    await user.save();

    if (oldPublicId) {
      await deleteFromCloudinary(oldPublicId);
    }

    res.json({
      success: true,
      message: 'Profile image uploaded successfully.',
      profileImage: user.profileImage,
      user,
    });
  } catch (error) {
    next(error);
  }
};
