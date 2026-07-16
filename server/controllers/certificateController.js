const path = require('path');
const fs = require('fs');
const { ZipArchive } = require('archiver');
const { readExcel } = require('../utils/excelReader');
const certificateService = require('../services/certificateService');
const emailService = require('../services/emailService');

// In-memory state tracking active tasks
const state = {
  status: 'idle', // 'idle' | 'processing' | 'completed' | 'failed'
  currentAction: '', // 'generate' | 'send' | 'retry'
  total: 0,
  generated: 0,
  sent: 0,
  failed: 0,
  error: null,
  logs: [], // Array of log entry objects
  participants: [], // Detailed participant list with status
  uploadedTemplatePath: null,
  uploadedExcelPath: null,
  configOptions: {},
  emailConfig: {}
};

/**
 * Handle certificate template and excel uploads.
 */
async function uploadFiles(req, res) {
  try {
    if (!req.files || !req.files.template || !req.files.excel) {
      return res.status(400).json({ error: 'Please upload both certificate template and Excel sheet' });
    }

    const templateFile = req.files.template[0];
    const excelFile = req.files.excel[0];

    // Read and parse Excel file
    const parsed = readExcel(excelFile.path);

    // Update state with newly uploaded details, reset progress counters
    state.status = 'idle';
    state.currentAction = '';
    state.total = parsed.participants.length;
    state.generated = 0;
    state.sent = 0;
    state.failed = 0;
    state.error = null;
    state.logs = [];
    
    // Add custom helper fields to each participant
    state.participants = parsed.participants.map(p => ({
      ...p,
      emailSent: false,
      certificatePath: null,
      certificateFilename: null
    }));

    state.uploadedTemplatePath = templateFile.path;
    state.uploadedExcelPath = excelFile.path;

    // Log upload success
    state.logs.push({
      name: 'System',
      email: '-',
      action: 'upload',
      status: 'success',
      message: `Uploaded template (${templateFile.originalname}) and excel (${excelFile.originalname}). Found ${state.total} participants.`,
      timestamp: new Date().toISOString()
    });

    if (parsed.errors.length > 0) {
      state.logs.push({
        name: 'System Warnings',
        email: '-',
        action: 'upload',
        status: 'warning',
        message: `Parsed excel with ${parsed.errors.length} skipped rows:\n${parsed.errors.join('\n')}`,
        timestamp: new Date().toISOString()
      });
    }

    return res.status(200).json({
      message: 'Files uploaded and processed successfully',
      participantCount: state.total,
      participants: state.participants.slice(0, 10), // Return top 10 for display
      warnings: parsed.errors
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}

/**
 * Trigger background certificate generation.
 */
async function generateCertificates(req, res) {
  if (state.status === 'processing') {
    return res.status(400).json({ error: 'Another task is currently running' });
  }
  if (!state.uploadedTemplatePath || state.participants.length === 0) {
    return res.status(400).json({ error: 'Please upload certificate template and Excel sheet first' });
  }

  // Parse configuration options
  const { x, y, fontFamily, fontSize, fontColor, bold, italic, textAlignment } = req.body;
  state.configOptions = {
    x: x !== undefined ? parseInt(x) : 820,
    y: y !== undefined ? parseInt(y) : 640,
    fontFamily: fontFamily || 'Arial',
    fontSize: fontSize !== undefined ? parseInt(fontSize) : 50,
    fontColor: fontColor || '#000000',
    bold: bold === 'true' || bold === true,
    italic: italic === 'true' || italic === true,
    textAlignment: textAlignment || 'center'
  };

  // Run in background
  runGenerationBackgroundJob();

  return res.status(202).json({ message: 'Certificate generation started' });
}

/**
 * Helper to run generation in background.
 */
async function runGenerationBackgroundJob() {
  state.status = 'processing';
  state.currentAction = 'generate';
  state.generated = 0;
  state.sent = 0;
  state.failed = 0;
  state.error = null;
  state.logs = [
    {
      name: 'System',
      email: '-',
      action: 'generate',
      status: 'info',
      message: 'Starting bulk certificate generation...',
      timestamp: new Date().toISOString()
    }
  ];

  try {
    const templateImage = await certificateService.loadTemplate(state.uploadedTemplatePath);
    const genDir = path.join(__dirname, '../generated');

    // Create or clear generated folder
    if (fs.existsSync(genDir)) {
      fs.rmSync(genDir, { recursive: true, force: true });
    }
    fs.mkdirSync(genDir, { recursive: true });

    for (let i = 0; i < state.participants.length; i++) {
      const p = state.participants[i];
      const filename = `${p.name.replace(/[^a-zA-Z0-9]/g, '_')}_${p.rowNumber}.png`;
      const outputPath = path.join(genDir, filename);

      try {
        await certificateService.saveCertificate(
          templateImage,
          p.name,
          state.configOptions,
          outputPath
        );
        p.certificatePath = outputPath;
        p.certificateFilename = filename;
        state.generated++;
        state.logs.push({
          name: p.name,
          email: p.email,
          action: 'generate',
          status: 'success',
          message: 'Certificate generated successfully',
          timestamp: new Date().toISOString()
        });
      } catch (err) {
        state.failed++;
        state.logs.push({
          name: p.name,
          email: p.email,
          action: 'generate',
          status: 'failed',
          message: `Generation error: ${err.message}`,
          timestamp: new Date().toISOString()
        });
      }
    }

    state.status = 'completed';
    state.logs.push({
      name: 'System',
      email: '-',
      action: 'generate',
      status: 'success',
      message: `Completed certificate generation. Generated: ${state.generated}, Failed: ${state.failed}`,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    state.status = 'failed';
    state.error = err.message;
    state.logs.push({
      name: 'System',
      email: '-',
      action: 'generate',
      status: 'failed',
      message: `Batch failed: ${err.message}`,
      timestamp: new Date().toISOString()
    });
  }
}

/**
 * Trigger background certificate generation and email sending.
 */
async function sendCertificates(req, res) {
  if (state.status === 'processing') {
    return res.status(400).json({ error: 'Another task is currently running' });
  }
  if (!state.uploadedTemplatePath || state.participants.length === 0) {
    return res.status(400).json({ error: 'Please upload certificate template and Excel sheet first' });
  }

  const {
    senderEmail,
    appPassword,
    smtpHost,
    smtpPort,
    smtpSecure,
    subject,
    bodyTemplate,
    x, y, fontFamily, fontSize, fontColor, bold, italic, textAlignment
  } = req.body;

  if (!senderEmail || !appPassword) {
    return res.status(400).json({ error: 'Sender email and App Password are required' });
  }

  // Save configurations
  state.configOptions = {
    x: x !== undefined ? parseInt(x) : 820,
    y: y !== undefined ? parseInt(y) : 640,
    fontFamily: fontFamily || 'Arial',
    fontSize: fontSize !== undefined ? parseInt(fontSize) : 50,
    fontColor: fontColor || '#000000',
    bold: bold === 'true' || bold === true,
    italic: italic === 'true' || italic === true,
    textAlignment: textAlignment || 'center'
  };

  state.emailConfig = {
    senderEmail,
    appPassword,
    smtpHost: smtpHost || 'smtp.gmail.com',
    smtpPort: smtpPort || 465,
    smtpSecure: smtpSecure === 'true' || smtpSecure === true || smtpSecure === undefined,
    subject: subject || 'Your Certificate',
    bodyTemplate: bodyTemplate || 'Dear {{name}},\n\nPlease find your certificate attached.'
  };

  // Reset participant state flags for a fresh sending run
  state.participants.forEach(p => {
    p.emailSent = false;
  });

  // Run in background
  runSendingBackgroundJob(false);

  return res.status(202).json({ message: 'Certificate generation and email delivery started' });
}

/**
 * Retry failed email deliveries.
 */
async function retryFailed(req, res) {
  if (state.status === 'processing') {
    return res.status(400).json({ error: 'Another task is currently running' });
  }
  
  const failedCount = state.participants.filter(p => !p.emailSent).length;
  if (failedCount === 0) {
    return res.status(400).json({ error: 'No failed email deliveries to retry' });
  }

  // Run in background (isRetry = true)
  runSendingBackgroundJob(true);

  return res.status(202).json({ message: 'Retrying failed email deliveries' });
}

/**
 * Background sending orchestration.
 * @param {boolean} isRetry - Whether to only process unsent/failed emails.
 */
async function runSendingBackgroundJob(isRetry = false) {
  state.status = 'processing';
  state.currentAction = isRetry ? 'retry' : 'send';
  
  if (!isRetry) {
    state.generated = 0;
    state.sent = 0;
    state.failed = 0;
  } else {
    // If retrying, keep successfully sent counts, reset fails
    state.failed = 0;
  }
  
  state.error = null;
  state.logs.push({
    name: 'System',
    email: '-',
    action: state.currentAction,
    status: 'info',
    message: isRetry ? 'Retrying failed deliveries...' : 'Starting generation & distribution...',
    timestamp: new Date().toISOString()
  });

  try {
    const templateImage = await certificateService.loadTemplate(state.uploadedTemplatePath);
    const genDir = path.join(__dirname, '../generated');

    if (!fs.existsSync(genDir)) {
      fs.mkdirSync(genDir, { recursive: true });
    }

    const transporter = emailService.createTransporter(state.emailConfig);

    for (let i = 0; i < state.participants.length; i++) {
      const p = state.participants[i];

      // If retrying, skip already sent ones
      if (isRetry && p.emailSent) {
        continue;
      }

      if (state.status !== 'processing') {
        break; // Job cancelled/aborted
      }

      // Step 1: Ensure certificate is generated
      const filename = `${p.name.replace(/[^a-zA-Z0-9]/g, '_')}_${p.rowNumber}.png`;
      const outputPath = path.join(genDir, filename);
      p.certificatePath = outputPath;
      p.certificateFilename = filename;

      // Only generate if not exists or if doing fresh non-retry run
      if (!isRetry || !fs.existsSync(outputPath)) {
        try {
          await certificateService.saveCertificate(
            templateImage,
            p.name,
            state.configOptions,
            outputPath
          );
          state.generated++;
        } catch (err) {
          state.failed++;
          state.logs.push({
            name: p.name,
            email: p.email,
            action: 'generate',
            status: 'failed',
            message: `Generation failed: ${err.message}`,
            timestamp: new Date().toISOString()
          });
          continue;
        }
      }

      // Step 2: Send email
      try {
        await emailService.sendCertificateEmail(transporter, {
          senderEmail: state.emailConfig.senderEmail,
          recipientEmail: p.email,
          recipientName: p.name,
          subject: state.emailConfig.subject,
          bodyTemplate: state.emailConfig.bodyTemplate,
          certificatePath: p.certificatePath
        });

        p.emailSent = true;
        state.sent++;
        state.logs.push({
          name: p.name,
          email: p.email,
          action: 'send',
          status: 'success',
          message: 'Certificate sent successfully',
          timestamp: new Date().toISOString()
        });
      } catch (err) {
        p.emailSent = false;
        state.failed++;
        state.logs.push({
          name: p.name,
          email: p.email,
          action: 'send',
          status: 'failed',
          message: `Email delivery failed: ${err.message}`,
          timestamp: new Date().toISOString()
        });
      }

      // Delay between sends (e.g. 500ms) to satisfy SMTP policies
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    state.status = 'completed';
    state.logs.push({
      name: 'System',
      email: '-',
      action: state.currentAction,
      status: 'success',
      message: `Distribution job finished. Success: ${state.sent}, Failed: ${state.failed}`,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    state.status = 'failed';
    state.error = err.message;
    state.logs.push({
      name: 'System',
      email: '-',
      action: state.currentAction,
      status: 'failed',
      message: `Mailer batch error: ${err.message}`,
      timestamp: new Date().toISOString()
    });
  }
}

/**
 * Returns current task status and logs.
 */
function getStatus(req, res) {
  // Return progress status to client
  res.status(200).json({
    status: state.status,
    currentAction: state.currentAction,
    total: state.total,
    generated: state.generated,
    sent: state.sent,
    failed: state.failed,
    error: state.error,
    logsCount: state.logs.length,
    logs: state.logs.slice(-100), // Return last 100 logs to prevent payload bloating
    hasFilesUploaded: !!state.uploadedTemplatePath,
    templateFilename: state.uploadedTemplatePath ? path.basename(state.uploadedTemplatePath) : null
  });
}

/**
 * Streams a ZIP file of all generated certificates.
 */
function downloadZip(req, res) {
  const genDir = path.join(__dirname, '../generated');
  if (!fs.existsSync(genDir) || state.generated === 0) {
    return res.status(404).json({ error: 'No certificates generated yet' });
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename=certificates.zip');

  const archive = new ZipArchive({ zlib: { level: 9 } });

  archive.on('error', (err) => {
    res.status(500).send({ error: err.message });
  });

  // Pipe archive to client
  archive.pipe(res);

  // Append all generated files from state
  let fileAdded = false;
  state.participants.forEach(p => {
    if (p.certificatePath && fs.existsSync(p.certificatePath)) {
      archive.file(p.certificatePath, { name: path.basename(p.certificatePath) });
      fileAdded = true;
    }
  });

  // If some are in folder but not state (fallback)
  if (!fileAdded) {
    archive.directory(genDir, false);
  }

  archive.finalize();
}

/**
 * Streams a CSV log report.
 */
function downloadCsv(req, res) {
  if (state.logs.length === 0) {
    return res.status(404).json({ error: 'No logs recorded yet' });
  }

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=delivery_report.csv');

  // Build CSV headers and content
  let csvContent = 'Timestamp,Participant Name,Email,Action,Status,Detail\n';
  
  state.logs.forEach(log => {
    const safeName = `"${log.name.replace(/"/g, '""')}"`;
    const safeMsg = `"${log.message.replace(/"/g, '""').replace(/\n/g, ' ')}"`;
    csvContent += `${log.timestamp},${safeName},${log.email},${log.action},${log.status},${safeMsg}\n`;
  });

  res.send(csvContent);
}

/**
 * Serves single certificate files.
 */
function downloadSingleCertificate(req, res) {
  const { filename } = req.params;
  const filePath = path.join(__dirname, '../generated', filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Certificate not found' });
  }

  res.download(filePath);
}

/**
 * Preview endpoint: draws name on canvas and returns a preview image instantly without saving.
 */
async function getPreview(req, res) {
  try {
    if (!state.uploadedTemplatePath) {
      return res.status(400).json({ error: 'Please upload a template certificate first' });
    }

    const { x, y, fontFamily, fontSize, fontColor, bold, italic, textAlignment, previewName } = req.query;
    
    const previewOptions = {
      x: x !== undefined ? parseInt(x) : 820,
      y: y !== undefined ? parseInt(y) : 640,
      fontFamily: fontFamily || 'Arial',
      fontSize: fontSize !== undefined ? parseInt(fontSize) : 50,
      fontColor: fontColor || '#000000',
      bold: bold === 'true' || bold === true,
      italic: italic === 'true' || italic === true,
      textAlignment: textAlignment || 'center'
    };

    const templateImage = await certificateService.loadTemplate(state.uploadedTemplatePath);
    const buffer = certificateService.generateCertificateBuffer(
      templateImage,
      previewName || 'John Doe',
      previewOptions
    );

    res.setHeader('Content-Type', 'image/png');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  uploadFiles,
  generateCertificates,
  sendCertificates,
  retryFailed,
  getStatus,
  downloadZip,
  downloadCsv,
  downloadSingleCertificate,
  getPreview
};
