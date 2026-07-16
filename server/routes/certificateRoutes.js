const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const controller = require('../controllers/certificateController');

// Ensure uploads folder exists
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${file.fieldname}${ext}`);
  }
});

// File validator filter
const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (file.fieldname === 'template') {
    if (ext === '.png' || ext === '.jpg' || ext === '.jpeg') {
      cb(null, true);
    } else {
      cb(new Error('Certificate template must be a PNG or JPG/JPEG image.'), false);
    }
  } else if (file.fieldname === 'excel') {
    if (ext === '.xlsx' || ext === '.xls') {
      cb(null, true);
    } else {
      cb(new Error('Participant file must be a valid Excel spreadsheet (.xlsx, .xls).'), false);
    }
  } else {
    cb(null, true);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

const uploadFields = upload.fields([
  { name: 'template', maxCount: 1 },
  { name: 'excel', maxCount: 1 }
]);

// Map Routes
router.post('/upload', (req, res, next) => {
  uploadFields(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: `Upload error: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ error: err.message });
    }
    next();
  });
}, controller.uploadFiles);

router.post('/generate', controller.generateCertificates);
router.post('/send', controller.sendCertificates);
router.post('/retry', controller.retryFailed);
router.get('/status', controller.getStatus);
router.get('/preview', controller.getPreview);
router.get('/download/zip', controller.downloadZip);
router.get('/download/csv', controller.downloadCsv);
router.get('/download/certificate/:filename', controller.downloadSingleCertificate);

module.exports = router;
