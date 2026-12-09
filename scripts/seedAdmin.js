import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import connectDB from '../config/db.js';
import User from '../models/User.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '..', '.env') });

export const ensureAdminSeeded = async () => {
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@bookingsystem.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'AdminPassword123!';
  const adminName = process.env.ADMIN_NAME || 'System Administrator';
  const adminPhone = process.env.ADMIN_PHONE || '+1234567890';

  const existingAdmin = await User.findOne({ email: adminEmail.toLowerCase() });
  if (existingAdmin) {
    if (existingAdmin.role !== 'admin') {
      existingAdmin.role = 'admin';
      await existingAdmin.save();
    }
    return existingAdmin;
  }

  const admin = await User.create({
    name: adminName,
    email: adminEmail.toLowerCase(),
    phone: adminPhone,
    password: adminPassword,
    role: 'admin',
    isActive: true,
  });

  console.log(`Seeded initial admin account: ${admin.email}`);
  return admin;
};

// Allow running directly via `npm run seed:admin`
if (process.argv[1] && process.argv[1].endsWith('seedAdmin.js')) {
  (async () => {
    try {
      await connectDB();
      await ensureAdminSeeded();
      console.log('Admin seed check complete.');
      process.exit(0);
    } catch (err) {
      console.error('Failed to seed admin:', err.message);
      process.exit(1);
    }
  })();
}
