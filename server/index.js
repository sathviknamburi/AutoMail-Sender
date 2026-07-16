require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const certificateRoutes = require('./routes/certificateRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

// Ensure necessary directories exist on startup
const dirs = ['uploads', 'generated'];
dirs.forEach(dir => {
  const dirPath = path.join(__dirname, dir);
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    console.log(`[BOOT] Created directory: ${dirPath}`);
  }
});

// Configure CORS to allow access from local/external frontends
app.use(cors({
  origin: '*', // Allow all origins for local/development accessibility
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static previews for node-canvas generated files safely
app.use('/api/generated', express.static(path.join(__dirname, 'generated')));
app.use('/api/uploads', express.static(path.join(__dirname, 'uploads')));

// Mount routes
app.use('/api', certificateRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[SERVER ERROR]', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

app.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(` ACE CLUB CERTIFICATE MAILER SERVER RUNNING `);
  console.log(` PORT: ${PORT}                                  `);
  console.log(` ENV:  ${process.env.NODE_ENV || 'development'} `);
  console.log(`===============================================`);
});
