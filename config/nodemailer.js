const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: Number(process.env.EMAIL_PORT) || 587,
  secure: Number(process.env.EMAIL_PORT) === 465,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const sender = {
  email: process.env.EMAIL_USER || 'noreply@sefcommerce.com',
  name: process.env.EMAIL_SENDER_NAME || 'SEF Commerce',
};

module.exports = { transporter, sender };