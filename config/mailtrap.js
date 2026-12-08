const { MailtrapClient } = require("mailtrap");

const token = process.env.MAILTRAP_API_TOKEN;
const senderEmail = process.env.MAILTRAP_SENDER_EMAIL;

if (!token) {
  throw new Error("MAILTRAP_API_TOKEN is required to send email");
}

if (!senderEmail) {
  throw new Error("MAILTRAP_SENDER_EMAIL is required to send email");
}

const mailtrapClient = new MailtrapClient({ token });
const sender = {
  email: senderEmail,
  name: process.env.MAILTRAP_SENDER_NAME || "SEF Commerce",
};

module.exports = { mailtrapClient, sender }; 
