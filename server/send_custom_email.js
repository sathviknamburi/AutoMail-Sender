const path = require('path');
const fs = require('fs');
const { loadTemplate, saveCertificate } = require('./services/certificateService');
const { createTransporter, sendCertificateEmail } = require('./services/emailService');

async function main() {
  const templatePath = path.join(__dirname, 'uploads/user_template.png');
  const outputPath = path.join(__dirname, 'generated/varalakshmi_certificate.png');

  console.log('1. Loading template...');
  const templateImg = await loadTemplate(templatePath);

  console.log('2. Generating certificate for varalakshmi...');
  // x = 1000 (middle of 2000 width)
  // y = 728 (slightly above the detected horizontal line at 738)
  const fontOptions = {
    x: 1000,
    y: 728,
    fontFamily: 'Georgia',
    fontSize: 65,
    fontColor: '#4c1d95', // A beautiful deep dark violet/plum color to match certificate branding
    bold: true,
    italic: true,
    textAlignment: 'center'
  };

  await saveCertificate(templateImg, 'Varalakshmi', fontOptions, outputPath);
  console.log('Certificate generated at:', outputPath);

  console.log('3. Initializing mailer transport...');
  const smtpConfig = {
    senderEmail: process.env.SENDER_EMAIL,
    appPassword: process.env.APP_PASSWORD,
    smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
    smtpPort: parseInt(process.env.SMTP_PORT) || 587,
    smtpSecure: process.env.SMTP_SECURE === 'true'
  };

  const transporter = createTransporter(smtpConfig);

  console.log('4. Sending email with attachment...');
  const mailDetails = {
    senderEmail: process.env.SENDER_EMAIL,
    recipientEmail: 'varalakshminamburi5@gmail.com',
    recipientName: 'Varalakshmi',
    subject: 'Certificate of Participation - ML Explore Workshop',
    bodyTemplate: `Dear {{name}},\n\nThank you for participating in the ML Explore Workshop conducted by ACE Club, SRKR Engineering College.\n\nPlease find your participation certificate attached.\n\nRegards,\nACE Club Team`,
    certificatePath: outputPath
  };

  const result = await sendCertificateEmail(transporter, mailDetails);
  console.log('Email sent successfully!');
  console.log('Message ID:', result.messageId);
  console.log('Accepted recipients:', result.accepted);
}

main().catch(err => {
  console.error('Error in script:', err);
});
