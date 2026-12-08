const { mailtrapClient, sender } = require('../config/mailtrap');

const {
  orderConfirmationEmail,
  orderStatusEmail,
} = require('./emailTemplates');

// Base email function used by all email helpers.
const sendEmail = async ({ to, subject, text, html }) => {
  try {
    const recipients = (Array.isArray(to) ? to : [to]).map((recipient) => (
      typeof recipient === 'string' ? { email: recipient } : recipient
    ));

    return await mailtrapClient.send({
      from: sender,
      to: recipients,
      subject,
      text,
      html,
      category: 'SEF Commerce',
    });
  } catch (error) {
    console.error('Email send failed:', error.message);
    throw error;
  }
};

// Send a confirmation email after successful payment.
const sendOrderConfirmationEmail = async (order, user) => {
  try {
    const recipient = user?.email;

    if (!recipient) {
      console.error(
        'Order confirmation email was not sent: user email is missing'
      );
      return;
    }

    const email = orderConfirmationEmail(order, user);

    await sendEmail({
      to: recipient,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
  } catch (error) {
    // Email failure must not break the successful payment request.
    console.error(
      `Order confirmation email error: ${error.message}`
    );
  }
};

// Send an email after the order status changes.
const sendOrderStatusEmail = async (order, user) => {
  try {
    const recipient = user?.email;

    if (!recipient) {
      console.error(
        'Order status email was not sent: user email is missing'
      );
      return;
    }

    const email = orderStatusEmail(order, user);

    await sendEmail({
      to: recipient,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
  } catch (error) {
    // Email failure must not break the order status update.
    console.error(
      `Order status email error: ${error.message}`
    );
  }
};

module.exports = {
  sendEmail,
  sendOrderConfirmationEmail,
  sendOrderStatusEmail,
};