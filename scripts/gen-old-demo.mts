// Dev-reference only: generate the OLD from-scratch .docx for the demo,
// so scripts/verify_template_fill_docx.py can compare its cell texts
// against the template-filled .docx. generate.ts is dev-reference only
// since v0.6.0 (the office deliverable fills the shell).
// Usage, from the repo root: npx tsx scripts/gen-old-demo.mts
import { generateR5DocxBuffer } from '../packages/module-1-r5/src/generate.ts';
import { DEMO_R5_JSON } from '../packages/module-1-r5/src/demo.ts';
import { writeFileSync } from 'node:fs';
const buf = await generateR5DocxBuffer(DEMO_R5_JSON, {});
writeFileSync('/tmp/old-demo.docx', buf);
console.log('old demo bytes:', buf.length);
