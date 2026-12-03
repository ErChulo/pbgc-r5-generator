// Tests for template fill (templateFill.js) — the v0.6.0 fill of the
// official Plan Summary shell (copy B). Payloads here are INVENTED
// (Riverbend demo, synthetic) — no real case data. The fill is tested
// against a minimal SYNTHETIC shell ZIP built in this file (not the
// real shell bytes), plus against the real shell bytes where useful.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  fillTemplate, fillDocumentXml, formatPhaseIn, adoptionDateForDoc,
  originalPlanEffectiveDateForDoc, minorAmendmentFootnoteText, effectiveFillData,
  templateCellMap, TEMPLATE_CELL_MAP, TEMPLATE_SHELL_SHA256,
} from './templateFill.js';
import { readZip } from './extract.js';
import { formatProvisionCellForDoc, lumpSumSegmentText, annuityScheduleText, RATE_NOT_CALCULATED } from './generate';
import { blockDocuments, headerPlanNameCell } from './columns';
import { PROVISION_ROWS } from './provisionRows';
import { DEMO_R5_JSON } from './demo';
import { validateR5Json } from './validate';
import { loadShellDocx } from './vendorBinaries';

const HERE = fileURLToPath(new URL('.', import.meta.url));

/* ---- minimal stored-ZIP writer (test scaffolding only) ---- */
const CRC_TABLE_T = (() => {
  const t = [];
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32T(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE_T[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function testBuildZip(files) {
  const out = [], central = [];
  let offset = 0;
  const u16 = (n) => [n & 0xff, (n >> 8) & 0xff];
  const u32 = (n) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff];
  for (const f of files) {
    const name = new TextEncoder().encode(f.name);
    const data = typeof f.data === 'string' ? new TextEncoder().encode(f.data) : f.data;
    const crc = crc32T(data);
    out.push(...[0x50, 0x4b, 0x03, 0x04], ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0));
    // No spread of the data bytes: a single spread of a large part
    // (document.xml) blows the call stack.
    for (const b of name) out.push(b);
    for (const b of data) out.push(b);
    central.push({ name, crc, size: data.length, offset });
    offset += 30 + name.length + data.length;
  }
  const cdStart = offset;
  for (const c of central) {
    out.push(...[0x50, 0x4b, 0x01, 0x02], ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(c.crc), ...u32(c.size), ...u32(c.size), ...u16(c.name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(c.offset), ...c.name);
    offset += 46 + c.name.length;
  }
  out.push(...[0x50, 0x4b, 0x05, 0x06], ...u16(0), ...u16(0), ...u16(central.length), ...u16(central.length), ...u32(offset - cdStart), ...u32(cdStart), ...u16(0));
  return new Uint8Array(out);
}

/* ---- minimal synthetic shell (same shapes as copy B, invented labels) ---- */
function escXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function run(text) {
  return '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">' + escXml(text) + '</w:t></w:r>';
}
function para(texts, style) {
  const ppr = '<w:pPr>' + (style ? '<w:pStyle w:val="' + style + '"/>' : '') + '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/></w:rPr></w:pPr>';
  return '<w:p>' + ppr + texts.map(run).join('') + '</w:p>';
}
function emptyPara() {
  return '<w:p><w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/></w:rPr></w:pPr></w:p>';
}
function cell(paras, gridSpan) {
  const gs = gridSpan && gridSpan > 1 ? '<w:gridSpan w:val="' + gridSpan + '"/>' : '';
  return '<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/>' + gs + '</w:tcPr>' + paras + '</w:tc>';
}
function row(cells) { return '<w:tr>' + cells.join('') + '</w:tr>'; }
function table(rows) { return '<w:tbl>' + rows.join('') + '</w:tbl>'; }

function headerTableXml() {
  const L = (t) => cell(para([t], 'CourierTable'));
  const V = () => cell(emptyPara());
  const Vs = (gs) => cell(emptyPara(), gs);
  return table([
    row([L('Plan Name:'), Vs(4)]),
    row([L('Case Number:'), Vs(2), L('Case Processing Section:'), V()]),
    row([L('Actuary:'), Vs(4)]),
    row([L('Auditor:'), Vs(4)]),
    row([L('Dopt:'), Vs(2), L('DOTR:'), V()]),
    row([L('NOD Date:'), Vs(2), L('NOIT Date:'), V()]),
    row([L('BPD (Bankruptcy):'), Vs(2), L('DOBF:'), V()]),
    row([L('Employer Status:'), cell(para(['Ongoing'], 'CourierTable')), cell(para(['Yes/No'], 'CourierTable')), L('Facility Closing Date:'), V()]),
    row([L('Successor Plan:'), cell(para(['Yes/No'], 'CourierTable'), 2), V(), V()]),
    row([L('Plan Assets:'), Vs(2), L('SPARR:'), V()]),
    row([L('Funding Status*:'), Vs(4)]),
  ]);
}
function ratesTableXml() {
  const L = (t, vm) => cell(para([t], 'CourierTable'));
  const V = () => cell(emptyPara());
  // vMerge is irrelevant to the fill (grid columns only) — keep cells plain.
  return table([
    row([L('PBGC Lump Sum Rates:'), V(), L('PBGC Annuity Rates:'), V()]),
    row([L('PBGC Lump Sum Rates:'), V(), L('PBGC Annuity Rates:'), V()]),
    row([L('PBGC Lump Sum Rates:'), V(), L('PBGC Annuity Rates:'), V()]),
  ]);
}
function provisionsTableXml() {
  const rows = [];
  rows.push(row([cell(para(['Plan Provisions'], 'CourierTable'), 4)]));
  const effCell = () => cell(para(['Effective Date: '], 'CourierTable') + para(['Phase-In:'], 'CourierTable'));
  rows.push(row([cell(emptyPara()), effCell(), effCell(), effCell()]));
  rows.push(row([cell(para(['Adoption Date:'], 'CourierTable')), cell(emptyPara()), cell(emptyPara()), cell(emptyPara())]));
  rows.push(row([cell(emptyPara()), cell(emptyPara()), cell(emptyPara()), cell(emptyPara())]));
  rows.push(row([cell(emptyPara()), cell(emptyPara()), cell(para(['**'], 'CourierTable')), cell(para(['**'], 'CourierTable'))]));
  rows.push(row([cell(para(['Plan Anniversary:'], 'CourierTable')), cell(emptyPara()), cell(emptyPara()), cell(emptyPara())]));
  rows.push(row([cell(para(['Image Viewer Document Number(s):'], 'CourierTable')), cell(emptyPara()), cell(emptyPara()), cell(emptyPara())]));
  rows.push(row([cell(emptyPara()), cell(emptyPara()), cell(emptyPara()), cell(emptyPara())]));
  for (let i = 8; i < 78; i++) {
    rows.push(row([cell(para([PROVISION_ROWS[i].label], 'CourierTable')), cell(emptyPara()), cell(emptyPara()), cell(emptyPara())]));
  }
  return table(rows);
}
function syntheticShellXml() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
    + para(['Plan Summary'], 'Heading1')
    + emptyPara()
    + headerTableXml()
    + para(['*Insufficient, GB Sufficient, Sufficient for all BLs'])
    + ratesTableXml()
    + para(['Effective Date of Original Plan: '])
    + para(['Other relevant history of the plan could be placed here.'])
    + provisionsTableXml()
    + '<w:sectPr><w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/></w:sectPr>'
    + '</w:body></w:document>';
}
function syntheticShellBytes() {
  const docXml = syntheticShellXml();
  return testBuildZip([
    { name: '[Content_Types].xml', data: '<Types/>' },
    { name: '_rels/.rels', data: '<Relationships/>' },
    { name: 'word/document.xml', data: docXml },
    { name: 'word/styles.xml', data: '<w:styles/>' },
    { name: 'docProps/core.xml', data: '<core/>' },
  ]);
}

/* ---- read cells back out of a filled document.xml (test reader) ---- */
function readTables(docXml) {
  const tables = [];
  const tre = /<w:tbl>[\s\S]*?<\/w:tbl>/g;
  let tm;
  while ((tm = tre.exec(docXml)) !== null) {
    const rows = [];
    const rre = /<w:tr[\s>][\s\S]*?<\/w:tr>/g;
    let rm;
    while ((rm = rre.exec(tm[0])) !== null) {
      const cells = [];
      const cre = /<w:tc[\s>][\s\S]*?<\/w:tc>/g;
      let cm;
      while ((cm = cre.exec(rm[0])) !== null) {
        const paras = [];
        const pre = /<w:p[\s>][\s\S]*?<\/w:p>/g;
        let pm;
        while ((pm = pre.exec(cm[0])) !== null) {
          const texts = [];
          const tre2 = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
          let t2;
          while ((t2 = tre2.exec(pm[0])) !== null) texts.push(t2[1]);
          paras.push(texts.join(''));
        }
        cells.push(paras.join('\n'));
      }
      rows.push(cells);
    }
    tables.push(rows);
  }
  return tables;
}
function bodyParas(docXml) {
  // Paragraphs outside the tables (title, footnote, original-plan, history).
  const tables = [...docXml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)];
  let outside = docXml;
  for (const t of tables) outside = outside.replace(t[0], '');
  const paras = [];
  const pre = /<w:p[\s>][\s\S]*?<\/w:p>/g;
  let pm;
  while ((pm = pre.exec(outside)) !== null) {
    const texts = [];
    const tre2 = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
    let t2;
    while ((t2 = tre2.exec(pm[0])) !== null) texts.push(t2[1]);
    paras.push(texts.join(''));
  }
  return paras;
}

function stubRateText(rate) {
  return (rate === null || rate === undefined) ? RATE_NOT_CALCULATED : rate + '%';
}
const deps = {
  readZip, buildZip: testBuildZip,
  headerPlanNameCell, lumpSumSegmentText, annuityScheduleText,
  rateText: stubRateText, provisionCellForDoc: formatProvisionCellForDoc,
  blockDocuments, provisionRows: PROVISION_ROWS,
};
function demoData() {
  return JSON.parse(JSON.stringify(DEMO_R5_JSON));
}
function filledDocXml(data, sameMarks) {
  return fillDocumentXml(syntheticShellXml(), data, deps, sameMarks);
}

describe('formatPhaseIn', () => {
  it('percent only', () => {
    expect(formatPhaseIn({ phaseInPercent: 80, phaseInAmount: null, phaseInNote: null })).toBe('80%');
  });
  it('amount only, with thousands separators', () => {
    expect(formatPhaseIn({ phaseInPercent: null, phaseInAmount: 1250, phaseInNote: null })).toBe('$1,250');
  });
  it('both, amount first', () => {
    expect(formatPhaseIn({ phaseInPercent: 80, phaseInAmount: 80, phaseInNote: null })).toBe('$80/80%');
  });
  it('note is an extra line after the phase-in line', () => {
    expect(formatPhaseIn({ phaseInPercent: 80, phaseInAmount: 80, phaseInNote: 'qualifying service only' })).toBe('$80/80%\nqualifying service only');
  });
  it('neither is empty', () => {
    expect(formatPhaseIn({ phaseInPercent: null, phaseInAmount: null, phaseInNote: null })).toBe('');
    expect(formatPhaseIn({})).toBe('');
    expect(formatPhaseIn(null)).toBe('');
  });
  it('zero is a value, not missing', () => {
    expect(formatPhaseIn({ phaseInPercent: 0, phaseInAmount: 0, phaseInNote: null })).toBe('$0/0%');
  });
});

describe('adoptionDateForDoc', () => {
  it('column wins over the provision answer', () => {
    const d = demoData();
    expect(adoptionDateForDoc(d, 0)).toBe('2010-12-15');
  });
  it('falls back to the present provision answer when the column is null', () => {
    const d = demoData();
    d.documentColumns[1].adoptionDate = null;
    expect(adoptionDateForDoc(d, 1)).toBe('2010-12-15');
  });
  it('null when both are unknown', () => {
    const d = demoData();
    d.documentColumns[0].adoptionDate = null;
    d.provisions.adoptionDate[0] = { status: 'missing', value: null, citation: null, note: null, audit: [] };
    expect(adoptionDateForDoc(d, 0)).toBeNull();
  });
  it('never substitutes the effective date', () => {
    const d = demoData();
    d.documentColumns[0].adoptionDate = null;
    d.provisions.adoptionDate[0] = { status: 'missing', value: null, citation: null, note: null, audit: [] };
    expect(adoptionDateForDoc(d, 0)).not.toBe('2011-01-01');
  });
  it('a non-present provision answer is not used', () => {
    const d = demoData();
    d.documentColumns[2].adoptionDate = null;
    d.provisions.adoptionDate[2] = { status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: [] };
    expect(adoptionDateForDoc(d, 2)).toBeNull();
  });
});

describe('template fill on the synthetic shell', () => {
  it('fills the header cells', () => {
    const tables = readTables(filledDocXml(demoData()));
    expect(tables).toHaveLength(3);
    const h = tables[0];
    expect(h[0][1]).toBe('Riverbend Manufacturing Pension Plan — Plan No. 001');
    expect(h[1][1]).toBe('98765400');
    expect(h[1][3]).toBe('Case Processing Section');
    expect(h[2][1]).toBe('Synthetic Actuary (demo)');
    expect(h[4][1]).toBe('2025-06-30');
    expect(h[7][1]).toBe('Ongoing');
    expect(h[8][1]).toBe('None');
    expect(h[9][1]).toBe('$950,000');
    expect(h[9][3]).toBe('20%');
    expect(h[10][1]).toBe('Insufficient');
  });
  it('leaves the header Yes/No prompt cell untouched', () => {
    const tables = readTables(filledDocXml(demoData()));
    expect(tables[0][7][2]).toBe('Yes/No');
  });
  it('rates cells show CALCULATED without provenance (never a typed rate)', () => {
    const tables = readTables(filledDocXml(demoData()));
    expect(tables[1][0][1]).toBe('Immediate Rate: ' + RATE_NOT_CALCULATED);
    expect(tables[1][1][1]).toBe('Deferral Rate: ' + RATE_NOT_CALCULATED);
    expect(tables[1][2][1]).toBe('');
    expect(tables[1][0][3]).toBe(RATE_NOT_CALCULATED);
    expect(tables[1][1][3]).toBe('');
  });
  it('rates cells show segment + schedule strings with provenance', () => {
    const d = demoData();
    d.coverPage.pbgcLumpSumSegments = [
      { period: 'first 5 years', rate: 0.69 },
      { period: 'years between 5 and 20', rate: 2.92 },
      { period: 'years after 20', rate: 3.69 },
    ];
    d.coverPage.pbgcAnnuitySchedule = [
      { period: '20 years', rate: 1.69 },
      { period: 'thereafter', rate: 1.66 },
    ];
    d.coverPage.rateProvenance = [
      { function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=1' },
      { function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=2' },
      { function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=3' },
      { function: 'RATETIER', inputs: 'N, DOPT=2025-06-30, SEL' },
      { function: 'RATETIER', inputs: 'N, DOPT=2025-06-30, ULT' },
    ];
    const tables = readTables(filledDocXml(d));
    expect(tables[1][0][1]).toContain('First Segment 0.69% for first 5 years');
    expect(tables[1][0][1]).toContain('(BCV add-in: PPALSRATE');
    expect(tables[1][1][1]).toContain('Second Segment 2.92% for years between 5 and 20');
    expect(tables[1][2][1]).toContain('Third Segment 3.69% for years after 20');
    expect(tables[1][0][3]).toContain('1.69% for 20 years');
    expect(tables[1][0][3]).toContain('(BCV add-in: RATETIER');
    expect(tables[1][1][3]).toContain('1.66% thereafter');
  });
  it('fills effective date / phase-in, adoption date, anniversary, image viewer numbers', () => {
    const tables = readTables(filledDocXml(demoData()));
    const p = tables[2];
    expect(p[1][1]).toBe('Effective Date: 2011-01-01\nPhase-In: $80/80%\nqualifying service only');
    expect(p[1][2]).toBe('Effective Date: 2020-01-01\nPhase-In: 100%');
    expect(p[1][3]).toBe('Effective Date: 2023-01-01\nPhase-In: $50');
    expect(p[2][1]).toBe('2010-12-15');
    expect(p[2][2]).toBe('2019-11-01');
    expect(p[2][3]).toBe('2022-12-01');
    expect(p[5][1]).toBe('Jan 1\nD1 §1.2 p2');
    expect(p[5][2]).toBe('same\nD2 §1.2 p2');
    expect(p[6][1]).toBe('SYN-DOC-001');
    expect(p[6][3]).toBe('SYN-DOC-003');
  });
  it('fills provision cells: value + citation, "same", N/A, missing', () => {
    const d = demoData();
    d.provisions.accrualFactor[1] = { status: 'missing', value: null, citation: null, note: null, audit: ['test'] };
    const tables = readTables(filledDocXml(d));
    const p = tables[2];
    // Row 29 is the accrual factor (PROVISION_ROWS index 29).
    expect(p[29][1]).toBe('1.5% per yr benefit svc\nD1 §5.1 p9');
    expect(p[29][2]).toBe('— missing —');
    // D3 cannot say "same" — D2 is missing, so there is nothing to be the same as.
    expect(p[29][3]).toBe('2.0% per yr benefit svc\nD3 §2 p2');
    // Row 33 (covered compensation) is N/A in the demo.
    expect(p[33][1]).toBe('N/A');
    // Row 9 (groups covered) is unchanged across docs: D2/D3 say "same".
    expect(p[9][2]).toBe('same\nD2 §2.1 p3');
  });
  it('leaves label cells, blank rows, and "**" markers untouched', () => {
    const tables = readTables(filledDocXml(demoData()));
    const p = tables[2];
    expect(p[0][0]).toBe('Plan Provisions');
    expect(p[2][0]).toBe('Adoption Date:');
    expect(p[4][2]).toBe('**');
    expect(p[4][3]).toBe('**');
    expect(p[8][0]).toBe('A. Participation Requirements:');
    expect(p[8][1]).toBe('');
    expect(p[8][2]).toBe('');
  });
  it('fills the Effective Date of Original Plan paragraph, leaves the history placeholder alone', () => {
    // v1.5.0 (P0-5): the paragraph reads ONLY planMetadata
    // .originalPlanEffectiveDate. The demo D1 (2011-01-01) is
    // established as the original plan here, recorded in the source
    // note — the value is never taken from D1 by default.
    const d = demoData();
    d.planMetadata.originalPlanEffectiveDate = '2011-01-01';
    d.planMetadata.originalPlanEffectiveDateSource = 'D1 (full plan document, effective 2011-01-01) established as the original plan — no earlier plan document in the Plan Document List';
    const paras = bodyParas(filledDocXml(d));
    expect(paras).toContain('Effective Date of Original Plan: 2011-01-01');
    expect(paras).toContain('Other relevant history of the plan could be placed here.');
    expect(paras[0]).toBe('Plan Summary');
  });
  it('original plan date precedes the oldest summarized document (P0-5 regression)', () => {
    // Original plan effective 1984-02-01, oldest summarized document
    // (D1) effective 2011-01-01: the paragraph shows 1984-02-01 and
    // the D1 column keeps its own 2011-01-01 in its proper location.
    const d = demoData();
    d.planMetadata.originalPlanEffectiveDate = '1984-02-01';
    d.planMetadata.originalPlanEffectiveDateSource = 'Plan Document List — original plan adopted 1984-01-15, effective 1984-02-01; D1 is a 2011 restatement';
    const paras = bodyParas(filledDocXml(d));
    expect(paras).toContain('Effective Date of Original Plan: 1984-02-01');
    const tables = readTables(filledDocXml(d));
    expect(tables[2][1][1]).toContain('Effective Date: 2011-01-01');
  });
  it('an unknown original plan date leaves the paragraph blank even when D1 has a date (P0-5)', () => {
    // D1 effective 2011-01-01 is set in the demo data, but no
    // original-plan field is entered: the paragraph stays blank —
    // never D1's date by default.
    const paras = bodyParas(filledDocXml(demoData()));
    expect(paras).toContain('Effective Date of Original Plan: ');
  });
  it('originalPlanEffectiveDateForDoc reads only the planMetadata field', () => {
    const d = demoData();
    expect(originalPlanEffectiveDateForDoc(d)).toBe(null);
    d.planMetadata.originalPlanEffectiveDate = '1984-02-01';
    expect(originalPlanEffectiveDateForDoc(d)).toBe('1984-02-01');
    d.planMetadata.originalPlanEffectiveDate = '';
    expect(originalPlanEffectiveDateForDoc(d)).toBe(null);
  });
  it('an unknown effective date leaves the label with no date (never a fake date)', () => {
    const d = demoData();
    d.documentColumns[0].effectiveDate = null;
    const tables = readTables(filledDocXml(d));
    expect(tables[2][1][1]).toBe('Effective Date: \nPhase-In: $80/80%\nqualifying service only');
    const paras = bodyParas(filledDocXml(d));
    expect(paras).toContain('Effective Date of Original Plan: ');
  });
  it('no made-up date anywhere in the filled document', () => {
    expect(filledDocXml(demoData())).not.toContain('2000-01-01');
  });
  it('fillTemplate returns a ZIP whose other parts are byte-identical', () => {
    const shell = syntheticShellBytes();
    const before = readZip(shell);
    const bytes = fillTemplate(shell, demoData(), deps, {});
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    const after = readZip(bytes);
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
    for (const name of Object.keys(before)) {
      if (name === 'word/document.xml') continue;
      expect(Buffer.from(after[name]).toString('hex')).toBe(Buffer.from(before[name]).toString('hex'));
    }
  });
  it('refuses a shell with the wrong row count', () => {
    const xml = syntheticShellXml();
    // Drop the last provisions row (row 77): 78 -> 77 rows.
    const lastTr = xml.lastIndexOf('<w:tr>');
    const broken = xml.slice(0, lastTr) + xml.slice(xml.indexOf('</w:tr>', lastTr) + '</w:tr>'.length);
    expect(() => fillDocumentXml(broken, demoData(), deps, {})).toThrow(/78 rows/);
  });
  it('refuses a shell with a wrong anchor label', () => {
    const wrong = syntheticShellXml().replace('Plan Name:', 'Plan Title:');
    expect(() => fillDocumentXml(wrong, demoData(), deps, {})).toThrow(/Plan Name:/);
  });
  it('refuses a shell without the Original Plan paragraph', () => {
    const noPara = syntheticShellXml().replace(para(['Effective Date of Original Plan: ']), '');
    expect(() => fillDocumentXml(noPara, demoData(), deps, {})).toThrow(/Effective Date of Original Plan/);
  });
  it('a block column with no document is blank, not "— missing —"', () => {
    const d = demoData();
    d.documentColumns = d.documentColumns.slice(0, 2);
    for (const f of Object.keys(d.provisions)) d.provisions[f] = d.provisions[f].slice(0, 2);
    const tables = readTables(filledDocXml(d));
    expect(tables[2][1][3]).toBe('');
    expect(tables[2][2][3]).toBe('');
    expect(tables[2][29][3]).toBe('');
  });
});

describe('template fill with more than 3 documents', () => {
  function sixDocData() {
    const d = demoData();
    const extra = [3, 4, 5].map((n) => ({
      documentName: 'Synthetic document D' + (n + 1),
      documentType: 'amendment',
      effectiveDate: '2024-01-0' + (n - 2),
      adoptionDate: '2023-12-0' + (n - 2),
      phaseInPercent: null, phaseInAmount: null, phaseInNote: null,
      imageViewerDocumentNumbers: ['SYN-DOC-00' + (n + 1)],
    }));
    d.documentColumns = d.documentColumns.concat(extra);
    for (const f of Object.keys(d.provisions)) {
      const arr = d.provisions[f];
      // D4 repeats D3's value with its own citation; D5 repeats D4; D6 changes.
      const d4 = JSON.parse(JSON.stringify(arr[2]));
      d4.citation = { ...d4.citation, document: 'Synthetic document D4' };
      const d5 = JSON.parse(JSON.stringify(d4));
      d5.citation = { ...d5.citation, document: 'Synthetic document D5' };
      const d6 = JSON.parse(JSON.stringify(d4));
      if (d6.status === 'present' && typeof d6.value === 'string') d6.value = d6.value + ' (changed D6)';
      d6.citation = { ...d6.citation, document: 'Synthetic document D6' };
      d.provisions[f] = arr.concat([d4, d5, d6]);
    }
    return d;
  }
  it('clones the provisions table for documents 4-6 with a continuation heading', () => {
    const xml = filledDocXml(sixDocData());
    const tables = readTables(xml);
    expect(tables).toHaveLength(4);
    expect(tables[3]).toHaveLength(78);
    const paras = bodyParas(xml);
    expect(paras).toContain('Plan Provisions (continued) — Documents 4–6');
    // D4 (first column of the second block) shows the FULL value, never "same".
    expect(tables[3][29][1]).toBe('2.0% per yr benefit svc\nD4 §2 p2');
    // D5 says "same" inside the block; D6 shows the changed value.
    expect(tables[3][29][2]).toBe('same\nD5 §2 p2');
    expect(tables[3][29][3]).toContain('(changed D6)');
    // The second block's header rows follow its own documents.
    expect(tables[3][1][1]).toBe('Effective Date: 2024-01-01\nPhase-In: ');
    expect(tables[3][2][1]).toBe('2023-12-01');
  });
});

describe('template fill on the real shell bytes', () => {
  it('fills copy B and leaves every other part byte-identical', () => {
    const shell = loadShellDocx();
    const before = readZip(shell);
    expect(Object.keys(before)).toHaveLength(31);
    const bytes = fillTemplate(shell, demoData(), deps, {});
    const after = readZip(bytes);
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
    for (const name of Object.keys(before)) {
      if (name === 'word/document.xml') continue;
      expect(Buffer.from(after[name]).toString('hex')).toBe(Buffer.from(before[name]).toString('hex'));
    }
    const tables = readTables(new TextDecoder().decode(after['word/document.xml']));
    expect(tables).toHaveLength(3);
    expect(tables[0]).toHaveLength(11);
    expect(tables[1]).toHaveLength(3);
    expect(tables[2]).toHaveLength(78);
    expect(tables[0][0][1]).toBe('Riverbend Manufacturing Pension Plan — Plan No. 001');
    expect(tables[2][1][1]).toBe('Effective Date: 2011-01-01\nPhase-In: $80/80%\nqualifying service only');
    expect(tables[2][29][2]).toBe('2.0% per yr benefit svc\nD2 §2 p2');
  });
});

describe('schema v1.6.0', () => {
  it('the demo validates', () => {
    expect(validateR5Json(DEMO_R5_JSON).valid).toBe(true);
  });
  it('headerSources validate: recorded sources pass, a non-object value fails', () => {
    const d = demoData();
    expect(validateR5Json(d).valid).toBe(true);
    const bare = demoData();
    delete bare.headerSources;
    expect(validateR5Json(bare).valid).toBe(true);
    const bad = demoData();
    bad.headerSources = 'TWG Memo';
    expect(validateR5Json(bad).valid).toBe(false);
  });
  it('null dates validate', () => {
    const d = demoData();
    d.documentColumns[0].effectiveDate = null;
    d.documentColumns[0].adoptionDate = null;
    expect(validateR5Json(d).valid).toBe(true);
  });
  it('the new phase-in fields validate', () => {
    const d = demoData();
    expect(validateR5Json(d).valid).toBe(true);
    d.documentColumns[1].phaseInAmount = 1250;
    d.documentColumns[1].phaseInNote = 'after 5 yrs service';
    expect(validateR5Json(d).valid).toBe(true);
  });
  it('the schema title is v1.6.0', async () => {
    const schema = JSON.parse(readFileSync(path.join(HERE, '..', '..', '..', 'schema', 'r5.schema.json'), 'utf-8'));
    expect(schema.title).toContain('v1.6.0');
  });
  it('the new classification fields validate; an unknown document type is rejected', () => {
    const d = demoData();
    d.documentColumns[1].minorChange = true;
    d.documentColumns[1].significantChange = false;
    d.documentColumns[1].materialityUncertain = false;
    d.documentColumns[1].materialityConfirmed = true;
    d.documentColumns[1].minorChangeSummary = 'Plan name changed; no benefit change.';
    d.documentColumns[1].affectsSeparatedVested = false;
    d.documentColumns[1].affectsMajorityOwner = true;
    expect(validateR5Json(d).valid).toBe(true);
    const bad = demoData();
    bad.documentColumns[1].documentType = 'plan document';
    expect(validateR5Json(bad).valid).toBe(false);
  });
});

describe('minor-amendment footnotes (v0.11.0, P1)', () => {
  function footnoteDeps() {
    return {
      ...deps,
      footnoteDocuments: [
        {
          index: 1, documentName: 'Amendment No. 1 — Freeze of Benefit Accruals',
          effectiveDate: '2020-01-01', adoptionDate: '2019-11-01',
          minorChangeSummary: 'Plan name changed; no benefit change.',
          imageViewerDocumentNumbers: ['SYN-DOC-002'],
          reason: 'Minor amendment — recorded in a footnote per plan-summary-rules.txt, not as a column.',
        },
      ],
    };
  }
  it('a minor amendment appears in a footnote, not a column, and governing provisions stay', () => {
    const d = demoData();
    const xml = fillDocumentXml(syntheticShellXml(), d, footnoteDeps(), {});
    const tables = readTables(xml);
    // Only D1 and D3 keep columns: D3 shifts into the D2 slot.
    expect(tables[2][1][1]).toContain('Effective Date: 2011-01-01');
    expect(tables[2][1][2]).toContain('Effective Date: 2023-01-01');
    expect(tables[2][1][3]).toBe('');
    // The governing accrual factor is unchanged in its column. The
    // restatement is now the 2nd column, so its citation code is D2
    // (the code follows the column, not the original document number).
    expect(tables[2][29][1]).toBe('1.5% per yr benefit svc\nD1 §5.1 p9');
    expect(tables[2][29][2]).toBe('2.0% per yr benefit svc\nD2 §2 p2');
    // The footnote names the amendment, its dates, and its summary.
    const paras = bodyParas(xml);
    const note = paras.find((p) => p.indexOf('Footnote 1') === 0);
    expect(note).toContain('Amendment No. 1 — Freeze of Benefit Accruals');
    expect(note).toContain('effective 2020-01-01');
    expect(note).toContain('Plan name changed; no benefit change.');
    expect(note).toContain('SYN-DOC-002');
    // The shell history placeholder is still there, untouched.
    expect(paras).toContain('Other relevant history of the plan could be placed here.');
  });
  it('a footnote without a summary says so — never an invented summary', () => {
    const d = demoData();
    const noSummary = { ...footnoteDeps(), footnoteDocuments: [{ index: 1, documentName: 'Amendment No. 1 — Freeze of Benefit Accruals', effectiveDate: '2020-01-01', adoptionDate: null, minorChangeSummary: null, imageViewerDocumentNumbers: [], reason: '' }] };
    const paras = bodyParas(fillDocumentXml(syntheticShellXml(), d, noSummary, {}));
    expect(paras.find((p) => p.indexOf('Footnote 1') === 0)).toContain('No summary of the change recorded.');
  });
  it('with no footnote list every column fills exactly as before', () => {
    const tables = readTables(filledDocXml(demoData()));
    expect(tables[2][1][2]).toBe('Effective Date: 2020-01-01\nPhase-In: 100%');
    expect(bodyParas(filledDocXml(demoData())).some((p) => p.indexOf('Footnote') === 0)).toBe(false);
  });
  it('effectiveFillData remaps answers and same-marks to the kept columns', () => {
    const d = demoData();
    const r = effectiveFillData(d, footnoteDeps().footnoteDocuments, { 'accrualFactor:2': true });
    expect(r.data.documentColumns.map((c) => c.documentName)).toEqual([
      'Riverbend Manufacturing Pension Plan (full plan document)',
      'Restatement of the Riverbend Manufacturing Pension Plan',
    ]);
    expect(r.data.provisions.accrualFactor.map((a) => a.value)).toEqual(['1.5% per yr benefit svc', '2.0% per yr benefit svc']);
    expect(r.sameMarks).toEqual({ 'accrualFactor:1': true });
    expect(r.removed).toEqual([1]);
  });
  it('minorAmendmentFootnoteText is rendering only: it never invents a summary', () => {
    expect(minorAmendmentFootnoteText(null)).toBe('');
    expect(minorAmendmentFootnoteText({ documentName: 'Amendment No. 2', effectiveDate: null, adoptionDate: null, minorChangeSummary: '', imageViewerDocumentNumbers: [] })).toContain('No summary of the change recorded.');
  });
});

describe('cell map', () => {
  it('covers the header, rates, and provisions rows 0-7, plus rows 8-77 from PROVISION_ROWS', () => {
    expect(TEMPLATE_SHELL_SHA256).toBe('415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee');
    const map = templateCellMap(PROVISION_ROWS);
    const header = map.filter((e) => e.table === 0);
    expect(header.length).toBe(17);
    expect(map.filter((e) => e.table === 1).length).toBe(5);
    expect(map.filter((e) => e.table === 2 && e.row === 29)[0].label).toBe('   a. Accrual Factor:');
    // Rows 0-7 (8 entries) + rows 8-77 with a field (59 of 70; 11 are section headers).
    expect(map.filter((e) => e.table === 2).length).toBe(8 + 59);
    expect(TEMPLATE_CELL_MAP.length).toBe(17 + 5 + 8 + 1);
  });
});

describe('no made-up date remains', () => {
  it('no 2000-01-01 default in src (non-test) or in the HTML', () => {
    const bad = [];
    for (const f of readdirSync(HERE)) {
      if (!/\.(js|ts)$/.test(f) || f.endsWith('.test.ts')) continue;
      if (readFileSync(path.join(HERE, f), 'utf-8').includes('2000-01-01')) bad.push('src/' + f);
    }
    const html = readFileSync(path.join(HERE, '..', '..', '..', 'r5-generator.html'), 'utf-8');
    if (html.includes('2000-01-01')) bad.push('r5-generator.html');
    expect(bad).toEqual([]);
  });
});

describe('template fill strips XML-illegal control characters (v0.11.4-rc.4, R1)', () => {
  // Every code point the fill must never write raw into document.xml:
  // C0 controls except tab, LF, CR (vertical tab and form feed become
  // a space; the rest are removed), plus U+FFFE/U+FFFF.
  const ILLEGAL_CODE_POINTS = [
    0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08,
    0x0b, 0x0c,
    0x0e, 0x0f, 0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
    0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    0xfffe, 0xffff,
  ];
  const FIELD = PROVISION_ROWS[29].field; // 'Accrual Factor' in the demo
  const REPO_ROOT = path.resolve(HERE, '..', '..', '..');
  for (const cp of ILLEGAL_CODE_POINTS) {
    it('U+' + cp.toString(16).toUpperCase().padStart(4, '0') + ' in a provision value still fills a Word-readable .docx', () => {
      const d = demoData();
      d.provisions[FIELD][0].value = 'Value' + String.fromCharCode(cp) + 'with control';
      const notes = [];
      const bytes = fillTemplate(loadShellDocx(), d, { ...deps, fillNotes: notes }, {});
      const dir = mkdtempSync(path.join(tmpdir(), 'r5-rc4-fill-'));
      const file = path.join(dir, 'fill.docx');
      writeFileSync(file, bytes);
      const out = execFileSync('python3', [path.join(REPO_ROOT, 'scripts', 'docxcheck.py'), file], { encoding: 'utf8' });
      expect(out).toMatch(/^OK/);
      expect(notes).toContainEqual({ field: FIELD, docIndex: 0, note: 'invisible control characters removed' });
      const after = readZip(bytes);
      const xml = new TextDecoder().decode(after['word/document.xml']);
      expect(xml).not.toContain(String.fromCharCode(cp));
    });
  }
});
