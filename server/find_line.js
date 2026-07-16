const { loadImage } = require('canvas');
const path = require('path');

async function main() {
  const imgPath = path.join(__dirname, 'uploads/user_template.png');
  const img = await loadImage(imgPath);
  const canvas = require('canvas').createCanvas(img.width, img.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  
  const imgData = ctx.getImageData(0, 0, img.width, img.height);
  const data = imgData.data;

  // Let's find rows with horizontal lines in the middle region (Y from 600 to 900)
  // A line has a dark color (not background white/grey which has R>200, G>200, B>200)
  // And it runs horizontally across a large fraction of the width (e.g. from X = 600 to 1400)
  console.log('Scanning Y rows from 600 to 900 for horizontal line...');
  let linesFound = [];

  for (let y = 600; y < 900; y++) {
    let nonWhitePixels = 0;
    const testWidthStart = 700;
    const testWidthEnd = 1300;
    const testWidth = testWidthEnd - testWidthStart;

    for (let x = testWidthStart; x < testWidthEnd; x++) {
      const idx = (y * img.width + x) * 4;
      const r = data[idx];
      const g = data[idx+1];
      const b = data[idx+2];

      // Check if it's brown/grey (not white/light grey background)
      // Background is light textured paper, R,G,B are probably > 220
      if (r < 180 && g < 150 && b < 150) {
        nonWhitePixels++;
      }
    }

    if (nonWhitePixels > testWidth * 0.9) {
      linesFound.push({ y, density: nonWhitePixels / testWidth });
    }
  }

  console.log('Horizontal lines found at Y coordinates:', linesFound.map(l => l.y));
}

main().catch(err => console.error(err));
