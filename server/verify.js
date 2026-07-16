const fs = require('fs');
const path = require('path');
const xlsx = require('xlsx');
const { createCanvas } = require('canvas');

// Set paths to target directories
const uploadsDir = path.join(__dirname, 'uploads');
const generatedDir = path.join(__dirname, 'generated');

// Ensure server folders exist
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(generatedDir)) fs.mkdirSync(generatedDir, { recursive: true });

async function main() {
  // 1. Create a dummy template PNG image
  console.log('Generating dummy template certificate image...');
  const templatePath = path.join(uploadsDir, 'test_template.png');
  const width = 1200;
  const height = 800;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  // Draw background border & certificate frame
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#6366f1';
  ctx.lineWidth = 20;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  ctx.strokeStyle = '#a78bfa';
  ctx.lineWidth = 4;
  ctx.strokeRect(25, 25, width - 50, height - 50);

  // Draw titles
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 45px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('CERTIFICATE OF PARTICIPATION', width / 2, 220);

  ctx.fillStyle = '#64748b';
  ctx.font = 'italic 25px Arial';
  ctx.fillText('This certificate is proudly presented to', width / 2, 330);

  // Leave space for the name (y = 450)
  ctx.fillStyle = '#64748b';
  ctx.font = '22px Arial';
  ctx.fillText('for successfully completing the ML Explore Workshop', width / 2, 570);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '16px Arial';
  ctx.fillText('ACE Club, SRKR Engineering College', width / 2, 620);

  // Save template PNG
  const buffer = canvas.toBuffer('image/png');
  fs.writeFileSync(templatePath, buffer);
  console.log('Template created at:', templatePath);

  // 2. Create a dummy Excel workbook
  console.log('Generating dummy Excel spreadsheet...');
  const excelPath = path.join(uploadsDir, 'test_participants.xlsx');
  const wsData = [
    { Name: 'Alice Green', Email: 'alice.green@test.com' },
    { Name: 'Bob White', Email: 'bob.white@test.com' },
    { Name: 'Charlie Brown', Email: 'charlie.brown@test.com' },
    { Name: 'Invalid User', Email: 'invalid-email-format' } // Should trigger warning but parse others
  ];
  const ws = xlsx.utils.json_to_sheet(wsData);
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, ws, 'Sheet1');
  xlsx.writeFile(wb, excelPath);
  console.log('Excel file created at:', excelPath);

  // 3. Test reader and canvas rendering services
  console.log('\nRunning component logic test:');
  
  // Import components
  const { readExcel } = require('./utils/excelReader');
  const certificateService = require('./services/certificateService');

  console.log('- Testing excel reader...');
  const result = readExcel(excelPath);
  console.log('  Parsed successfully. Total Valid:', result.participants.length);
  console.log('  Skipped errors:', result.errors.length, result.errors);

  console.log('- Testing certificate drawing...');
  const templateImg = await certificateService.loadTemplate(templatePath);
  
  for (const p of result.participants) {
    const filename = `cert_${p.name.replace(/\s+/g, '_')}.png`;
    const outPath = path.join(generatedDir, filename);
    
    await certificateService.saveCertificate(
      templateImg,
      p.name,
      {
        x: width / 2,
        y: 440,
        fontFamily: 'Arial',
        fontSize: 45,
        fontColor: '#4f46e5',
        bold: true,
        italic: false,
        textAlignment: 'center'
      },
      outPath
    );
    console.log(`  Generated certificate for ${p.name} at:`, outPath);
  }

  // 4. Test Zip Compression
  console.log('- Testing ZIP archiving...');
  const { ZipArchive } = require('archiver');
  const zipPath = path.join(uploadsDir, 'test_certificates.zip');
  const output = fs.createWriteStream(zipPath);
  const archive = new ZipArchive({ zlib: { level: 9 } });

  output.on('close', () => {
    console.log(`  ZIP Archive created: ${archive.pointer()} total bytes at ${zipPath}`);
    console.log('\n=============================================');
    console.log('✓ VERIFICATION SUCCESSFUL: Server components compiled and run correctly!');
    console.log('=============================================');
  });

  archive.on('error', (err) => {
    throw err;
  });

  archive.pipe(output);
  
  result.participants.forEach(p => {
    const filename = `cert_${p.name.replace(/\s+/g, '_')}.png`;
    const filepath = path.join(generatedDir, filename);
    archive.file(filepath, { name: filename });
  });

  await archive.finalize();
}

main().catch(err => console.error('\nVerification component failed with error:', err));
