const { createCanvas, loadImage } = require('canvas');
const fs = require('fs');
const path = require('path');

/**
 * Loads a certificate template image.
 * @param {string} templatePath - Path to template image file
 * @returns {Promise<Image>} - Canvas Image object
 */
async function loadTemplate(templatePath) {
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Template image does not exist at ${templatePath}`);
  }
  return await loadImage(templatePath);
}

/**
 * Generates a certificate buffer for a participant.
 * @param {Image} templateImage - Canvas Image object of template
 * @param {string} name - Participant name
 * @param {object} options - Font and positioning options
 * @returns {Buffer} - PNG buffer
 */
function generateCertificateBuffer(templateImage, name, options) {
  const {
    x = 820,
    y = 640,
    fontFamily = 'Arial',
    fontSize = 50,
    fontColor = '#000000',
    bold = false,
    italic = false,
    textAlignment = 'center'
  } = options;

  // Create canvas of identical dimensions
  const canvas = createCanvas(templateImage.width, templateImage.height);
  const ctx = canvas.getContext('2d');

  // Draw background image
  ctx.drawImage(templateImage, 0, 0);

  // Configure style
  let styleString = '';
  if (italic) styleString += 'italic ';
  if (bold) styleString += 'bold ';
  ctx.font = `${styleString}${fontSize}px "${fontFamily}"`;
  ctx.fillStyle = fontColor;
  ctx.textAlign = textAlignment;
  ctx.textBaseline = 'middle'; // Center vertical alignment to placement line

  // Draw name
  ctx.fillText(name, parseFloat(x), parseFloat(y));

  return canvas.toBuffer('image/png');
}

/**
 * Generates a certificate and saves it to a file.
 * @param {Image} templateImage - Canvas Image object of template
 * @param {string} name - Participant name
 * @param {object} options - Font and positioning options
 * @param {string} outputPath - Path to write the output PNG file
 * @returns {Promise<string>} - Output file path
 */
async function saveCertificate(templateImage, name, options, outputPath) {
  const buffer = generateCertificateBuffer(templateImage, name, options);
  
  // Ensure target directory exists
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  await fs.promises.writeFile(outputPath, buffer);
  return outputPath;
}

module.exports = {
  loadTemplate,
  generateCertificateBuffer,
  saveCertificate
};
