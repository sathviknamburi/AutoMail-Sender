const nodemailer = require('nodemailer');

/**
 * Creates an SMTP transport dynamically based on user config.
 * Supports Gmail auto-configuration or custom SMTP servers.
 * @param {object} config - SMTP configuration parameters
 * @returns {object} - Nodemailer transporter instance
 */
function createTransporter(config) {
  const { senderEmail, appPassword, smtpHost, smtpPort, smtpSecure } = config;

  if (!senderEmail || !appPassword) {
    throw new Error('Sender email and App Password/password are required.');
  }

  // Detect Gmail vs other custom SMTP servers
  let host = smtpHost || 'smtp.gmail.com';
  let port = parseInt(smtpPort) || 465;
  let secure = smtpSecure !== undefined ? smtpSecure : (port === 465);

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: senderEmail,
      pass: appPassword,
    },
    tls: {
      // Do not fail on invalid certs (common for custom college SMTPs)
      rejectUnauthorized: false
    }
  });
}

/**
 * Sends a certificate email to a participant.
 * @param {object} transporter - Nodemailer transporter instance
 * @param {object} mailOptions - Sender, recipient, body, and attachment config
 * @returns {Promise<object>} - Send result
 */
async function sendCertificateEmail(transporter, mailOptions) {
  const { senderEmail, recipientEmail, recipientName, subject, bodyTemplate, certificatePath } = mailOptions;

  // Replace {{name}} placeholders with the participant's name
  // Standard regex to do case-insensitive search for {{name}} or {{NAME}}
  const parsedSubject = subject.replace(/\{\{\s*name\s*\}\}/gi, recipientName);
  const parsedBody = bodyTemplate.replace(/\{\{\s*name\s*\}\}/gi, recipientName);

  // Convert plain text newlines to html breaks for modern email display
  const htmlContent = parsedBody.replace(/\n/g, '<br>');

  const mailDetails = {
    from: senderEmail,
    to: recipientEmail,
    subject: parsedSubject,
    text: parsedBody, // Fallback plain text
    html: `<div style="font-family: Arial, sans-serif; font-size: 14px; color: #333; line-height: 1.6;">${htmlContent}</div>`,
    attachments: [
      {
        filename: `${recipientName.replace(/[^a-zA-Z0-9]/g, '_')}_certificate.png`,
        path: certificatePath
      }
    ]
  };

  return await transporter.sendMail(mailDetails);
}

module.exports = {
  createTransporter,
  sendCertificateEmail
};
