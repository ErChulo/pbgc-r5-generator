// One shared loader for the vendored binary files (R2, v0.11.4).
// Same semantics as scripts/build_single_file.py: the binary first,
// then the committed .b64 text copy (the pushable form — the GitHub
// snapshot connector is UTF-8-only), then a SHA-256 gate. A mismatch
// is a hard error, never silently substituted bytes.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');

const SHELL_DOCX_SHA256 =
  '415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee';
const RATES_XLSX_SHA256 =
  'cd57425a24a4ee57b9c86d6c600e3b32c7b3953835964c2d522a5c598082ce20';

function loadVendorBinary({ binaryRel, b64Rel, sha256, label }) {
  const binaryPath = path.join(ROOT, binaryRel);
  let bytes;
  if (fs.existsSync(binaryPath)) {
    bytes = fs.readFileSync(binaryPath);
  } else {
    const b64Path = path.join(ROOT, b64Rel);
    if (!fs.existsSync(b64Path)) {
      throw new Error(`${label}: neither ${binaryRel} nor ${b64Rel} exists.`);
    }
    bytes = Buffer.from(fs.readFileSync(b64Path, 'utf8').replace(/\s/g, ''), 'base64');
  }
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  if (digest !== sha256) {
    throw new Error(
      `${label}: SHA-256 mismatch: got ${digest}, want ${sha256}. Refusing to use a different file.`,
    );
  }
  return bytes;
}

// The approved Plan Summary shell, copy B (v0.6.0).
function loadShellDocx() {
  return loadVendorBinary({
    binaryRel: path.join('vendor', 'Plan_Summary_Shell.docx'),
    b64Rel: path.join('vendor', 'plan-summary-shell.docx.b64'),
    sha256: SHELL_DOCX_SHA256,
    label: 'Plan Summary shell (.docx)',
  });
}

// The PBGC rates calculator workbook, v1.1.2.
function loadRatesXlsx() {
  return loadVendorBinary({
    binaryRel: path.join('vendor', 'pbgc-rates-r5-header-v1.1.2.xlsx'),
    b64Rel: path.join('vendor', 'pbgc-rates-r5-header-v1.1.2.xlsx.b64'),
    sha256: RATES_XLSX_SHA256,
    label: 'rates calculator workbook (.xlsx)',
  });
}

module.exports = {
  loadVendorBinary,
  loadShellDocx,
  loadRatesXlsx,
  SHELL_DOCX_SHA256,
  RATES_XLSX_SHA256,
};
