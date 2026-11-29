// One shared loader for the vendored binary files (R2, v0.11.4).
// Same semantics as scripts/build_single_file.py: the binary first,
// then the committed .b64 text copy (the pushable form — the GitHub
// snapshot connector is UTF-8-only), then a SHA-256 gate. A mismatch
// is a hard error, never silently substituted bytes.
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const VENDOR_SHELL_DOCX_SHA256 =
  '415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee';
export const VENDOR_RATES_XLSX_SHA256 =
  'cd57425a24a4ee57b9c86d6c600e3b32c7b3953835964c2d522a5c598082ce20';

export interface VendorBinarySpec {
  /** Path relative to the repo root, e.g. 'vendor/Plan_Summary_Shell.docx'. */
  binaryRel: string;
  /** Committed base64 text copy, same base. */
  b64Rel: string;
  sha256: string;
  /** Short name for error messages. */
  label: string;
}

export function loadVendorBinary(spec: VendorBinarySpec): Uint8Array {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = path.resolve(here, '..', '..', '..');
  const binaryPath = path.join(root, spec.binaryRel);
  let bytes: Buffer;
  if (fs.existsSync(binaryPath)) {
    bytes = fs.readFileSync(binaryPath);
  } else {
    const b64Path = path.join(root, spec.b64Rel);
    if (!fs.existsSync(b64Path)) {
      throw new Error(
        `${spec.label}: neither ${spec.binaryRel} nor ${spec.b64Rel} exists.`,
      );
    }
    bytes = Buffer.from(fs.readFileSync(b64Path, 'utf8').replace(/\s/g, ''), 'base64');
  }
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  if (digest !== spec.sha256) {
    throw new Error(
      `${spec.label}: SHA-256 mismatch: got ${digest}, want ${spec.sha256}. Refusing to use a different file.`,
    );
  }
  return new Uint8Array(bytes);
}

/** The approved Plan Summary shell, copy B (v0.6.0). */
export function loadShellDocx(): Uint8Array {
  return loadVendorBinary({
    binaryRel: 'vendor/Plan_Summary_Shell.docx',
    b64Rel: 'vendor/plan-summary-shell.docx.b64',
    sha256: VENDOR_SHELL_DOCX_SHA256,
    label: 'Plan Summary shell (.docx)',
  });
}

/** The PBGC rates calculator workbook, v1.1.2. */
export function loadRatesXlsx(): Uint8Array {
  return loadVendorBinary({
    binaryRel: 'vendor/pbgc-rates-r5-header-v1.1.2.xlsx',
    b64Rel: 'vendor/pbgc-rates-r5-header-v1.1.2.xlsx.b64',
    sha256: VENDOR_RATES_XLSX_SHA256,
    label: 'rates calculator workbook (.xlsx)',
  });
}
