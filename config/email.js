import nodemailer from 'nodemailer';

let transporter = null;

export const getEmailTransporter = () => {
  if (transporter) return transporter;

  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  if (!user || !pass) {
    return null;
  }

  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user,
      pass,
    },
  });

  return transporter;
};

export const sendEmail = async ({ to, subject, html, text }) => {
  try {
    const mailTransporter = getEmailTransporter();
    if (!mailTransporter) {
      console.log(`[Email Skipped - Credentials not configured] To: ${to} | Subject: ${subject}`);
      return { skipped: true };
    }

    const info = await mailTransporter.sendMail({
      from: `"AppointFlow" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      text: text || '',
      html,
    });

    return { sent: true, messageId: info.messageId };
  } catch (error) {
    console.error(`Email send error to ${to}:`, error.message);
    return { error: error.message };
  }
};
