// TS side of the final-gate parity harness (v0.11.4, D3 T10).
// Reads one fixture JSON + one decisions JSON, prints the sorted
// finalBlockers keys, one JSON array on stdout. Run with tsx:
//   node node_modules/tsx/dist/cli.mjs scripts/gate_parity_ts.ts <data.json> <decisions.json>
import { readFileSync } from 'node:fs';
import { finalBlockers } from '../packages/module-1-r5/src/generate';

const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { decisions, approvalSource } = JSON.parse(readFileSync(process.argv[3], 'utf8'));
const blockers = finalBlockers(data, decisions, { approvalSource });
console.log(JSON.stringify(blockers.map((b) => b.key).sort()));
