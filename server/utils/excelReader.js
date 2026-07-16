const xlsx = require('xlsx');
const fs = require('fs');

/**
 * Reads an Excel file and extracts participant names and emails.
 * Supports flexible column header mapping (case-insensitive, partial matching).
 * @param {string} filePath - Path to the Excel file
 * @returns {Array<{name: string, email: string}>} - List of participants
 */
function readExcel(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error('Excel file does not exist');
  }

  const workbook = xlsx.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const data = xlsx.utils.sheet_to_json(worksheet, { defval: '' });

  if (data.length === 0) {
    throw new Error('The uploaded Excel file is empty');
  }

  // Find column keys for name and email dynamically (flexible headers)
  const firstRowKeys = Object.keys(data[0]);
  
  let nameKey = firstRowKeys.find(key => 
    /name|participant|student|fullname/i.test(key.trim())
  );
  let emailKey = firstRowKeys.find(key => 
    /email|e-mail|mail|address/i.test(key.trim())
  );

  // Fallbacks if regex doesn't match perfectly, use exact headers if they exist
  if (!nameKey && firstRowKeys.includes('Name')) nameKey = 'Name';
  if (!emailKey && firstRowKeys.includes('Email')) emailKey = 'Email';

  if (!nameKey || !emailKey) {
    throw new Error(
      `Could not find required columns. Please ensure your Excel sheet has columns for 'Name' and 'Email'. Found headers: ${firstRowKeys.join(', ')}`
    );
  }

  // Map data to standard format and validate emails
  const participants = data
    .map((row, index) => {
      const name = String(row[nameKey]).trim();
      const email = String(row[emailKey]).trim();
      return { name, email, rowNumber: index + 2 }; // Excel sheets are 1-indexed, first row is header
    })
    .filter(p => {
      // Basic filtering to ensure we don't process completely empty rows
      return p.name !== '' || p.email !== '';
    });

  // Validate values
  const validatedParticipants = [];
  const errors = [];

  for (const p of participants) {
    if (!p.name) {
      errors.push(`Row ${p.rowNumber}: Name is empty`);
      continue;
    }
    if (!p.email) {
      errors.push(`Row ${p.rowNumber}: Email is empty for ${p.name}`);
      continue;
    }
    
    // Simple email regex validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(p.email)) {
      errors.push(`Row ${p.rowNumber}: Invalid email format "${p.email}" for ${p.name}`);
      continue;
    }

    validatedParticipants.push({
      name: p.name,
      email: p.email,
      rowNumber: p.rowNumber
    });
  }

  if (validatedParticipants.length === 0) {
    throw new Error(`No valid participant records found. Errors:\n${errors.join('\n')}`);
  }

  return {
    participants: validatedParticipants,
    errors
  };
}

module.exports = { readExcel };
