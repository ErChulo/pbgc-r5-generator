// Tests for the PBGC rates calculator round-trip (ratesCalc.js).
// Fixtures are built in-test from the vendored calculator copy — no real
// case data. The "Excel save" is simulated by injecting the cached values
// Excel would write after running the ATPBGC add-in.
import { describe, it, expect } from 'vitest';
import {
  RATES_CALC_XLSX_SHA256,
  dateToExcelSerial,
  excelSerialToISODate,
  firstDayOfMonthAfter,
  parsePlanAnniversaryToMMDD,
  deriveTid,
  describePrefill,
  setSheetCell,
  buildStoredZip,
  buildPrefilledXlsx,
  parseSheetCells,
  parseRatesXlsx,
  parsePastedOutputs,
  applyRatesToData,
  ratesStatusText,
} from './ratesCalc.js';
import { readZip } from './extract.js';
import { DEMO_R5_JSON } from './demo';
import { validateR5Json } from './validate';
import { generateR5DocxBuffer } from './generate';
import { loadRatesXlsx } from './vendorBinaries';

// R2 (v0.11.4): the vendored workbook, via the shared loader — the
// committed .b64 copy stands in when the binary is absent.
const TEMPLATE = loadRatesXlsx();

function sheetText(entries, path) {
  return new TextDecoder('utf-8').decode(entries[path]);
}

/** Insert (or replace) a cached <x:v> in a formula cell, keeping <x:f>. */
function setCachedValue(sheetXml, ref, value) {
  var re = new RegExp('(<x:c r="' + ref + '"[^>]*>(?:[\\s\\S]*?<x:f>[\\s\\S]*?</x:f>)?)(?:<x:v>[\\s\\S]*?</x:v>)?(</x:c>)');
  var m = re.exec(sheetXml);
  if (!m) throw new Error('cell ' + ref + ' not found');
  return sheetXml.slice(0, m.index) + m[1] + '<x:v>' + value + '</x:v>' + m[2] + sheetXml.slice(m.index + m[0].length);
}

/** Simulate Excel saving the pre-filled file after running the add-in:
 *  cached values appear on the calculated cells; formulas stay. */
function simulateExcelSave(prefilledBytes, opts) {
  var o = opts || {};
  var entries = readZip(new Uint8Array(prefilledBytes));
  var s1 = sheetText(entries, 'xl/worksheets/sheet1.xml');
  var s2 = sheetText(entries, 'xl/worksheets/sheet2.xml');
  var lookup = dateToExcelSerial(o.lookupDate || '2025-07-01');
  var tid = dateToExcelSerial(o.tid || '2025-08-01');
  s1 = setCachedValue(s1, 'B5', lookup);
  s1 = setCachedValue(s1, 'B13', tid);
  s1 = setCachedValue(s1, 'B14', o.tidSource || 'Notice of Determination');
  s1 = setCachedValue(s1, 'B15', o.tidStatus || 'OK');
  if (o.ungb !== undefined && o.ungb !== null) {
    var next = setSheetCell(s1, 'B16', String(o.ungb), false);
    if (next === null) throw new Error('B16 not found');
    s1 = next;
  }
  s2 = setCachedValue(s2, 'B3', 'First Segment 0.69% for first 5 years');
  s2 = setCachedValue(s2, 'B4', 'Second Segment 2.92% for years between 5 and 20');
  s2 = setCachedValue(s2, 'B5', 'Third Segment 3.69% for years after 20');
  s2 = setCachedValue(s2, 'E3', '1.69% for 20 years');
  s2 = setCachedValue(s2, 'E4', '1.66% thereafter');
  if (o.sparr !== undefined && o.sparr !== null) s2 = setCachedValue(s2, 'B8', String(o.sparr));
  s2 = setCachedValue(s2, 'B11', tid);
  s2 = setCachedValue(s2, 'B12', o.tidSource || 'Notice of Determination');
  s2 = setCachedValue(s2, 'B13', o.tidStatus || 'OK');
  var files = Object.keys(entries).map(function (name) {
    if (name === 'xl/worksheets/sheet1.xml') return { name: name, data: new TextEncoder().encode(s1) };
    if (name === 'xl/worksheets/sheet2.xml') return { name: name, data: new TextEncoder().encode(s2) };
    return { name: name, data: entries[name] };
  });
  return buildStoredZip(files);
}

function filledFile(opts) {
  var desc = describePrefill(DEMO_R5_JSON, '4042');
  var pre = buildPrefilledXlsx(TEMPLATE, desc.prefill, { readZip: readZip });
  return simulateExcelSave(pre.bytes, Object.assign({ ungb: 151485, sparr: 0.0234 }, opts || {}));
}

describe('rates calculator template', () => {
  it('the vendored copy is byte-identical to the Drive copy (SHA-256)', async () => {
    var crypto = await import('node:crypto');
    var hash = crypto.createHash('sha256').update(Buffer.from(TEMPLATE)).digest('hex');
    expect(hash).toBe(RATES_CALC_XLSX_SHA256);
  });
  it('has the Inputs and Outputs sheets with the confirmed layout', () => {
    var entries = readZip(TEMPLATE);
    var s1 = sheetText(entries, 'xl/worksheets/sheet1.xml');
    var s2 = sheetText(entries, 'xl/worksheets/sheet2.xml');
    expect(s1).toContain('EOMONTH(B4,0)+1');
    expect(s2).toContain('PPALSRATE(Inputs!$B$5');
    expect(s2).toContain('RATETIER("N",Inputs!$B$4');
    expect(s2).toContain('SPARR(Inputs!$B$13,Inputs!$B$16)');
  });
});

describe('plan anniversary -> MMDD', () => {
  it('parses the demo value and common forms', () => {
    expect(parsePlanAnniversaryToMMDD('Jan 1')).toBe('0101');
    expect(parsePlanAnniversaryToMMDD('January 15')).toBe('0115');
    expect(parsePlanAnniversaryToMMDD('1 Jan')).toBe('0101');
    expect(parsePlanAnniversaryToMMDD('12/25')).toBe('1225');
    expect(parsePlanAnniversaryToMMDD('1/1')).toBe('0101');
    expect(parsePlanAnniversaryToMMDD('1231')).toBe('1231');
    expect(parsePlanAnniversaryToMMDD('Feb. 29')).toBe('0229');
  });
  it('never guesses an unparseable value', () => {
    expect(parsePlanAnniversaryToMMDD('first of the year')).toBeNull();
    expect(parsePlanAnniversaryToMMDD('13/01')).toBeNull();
    expect(parsePlanAnniversaryToMMDD('')).toBeNull();
    expect(parsePlanAnniversaryToMMDD(null)).toBeNull();
  });
  it('DOPT 2025-06-30 looks up 2025-07-01', () => {
    expect(firstDayOfMonthAfter('2025-06-30')).toBe('2025-07-01');
    expect(firstDayOfMonthAfter('2023-09-30')).toBe('2023-10-01');
    expect(firstDayOfMonthAfter('2025-12-15')).toBe('2026-01-01');
    expect(dateToExcelSerial('2025-06-30')).toBe(45838);
    expect(excelSerialToISODate(45838)).toBe('2025-06-30');
  });
});

describe('TID derivation (the sheet rules)', () => {
  it('4041(c) uses the last NOIT date', () => {
    expect(deriveTid('4041(c)', '2025-08-01', null, null)).toEqual({ tid: '2025-08-01', source: 'Last NOIT issuance', status: 'OK' });
    expect(deriveTid('4041(c)', null, null, null).status).toBe('MISSING LAST NOIT ISSUANCE DATE');
  });
  it('4042 uses NOD, else the authorization date, else MISSING', () => {
    expect(deriveTid('4042', null, '2025-08-01', null)).toEqual({ tid: '2025-08-01', source: 'Notice of Determination', status: 'OK' });
    expect(deriveTid('4042', null, null, '2025-07-01')).toEqual({ tid: '2025-07-01', source: '4042 authorization', status: 'OK' });
    expect(deriveTid('4042', null, null, null).status).toBe('MISSING NOD / 4042 AUTHORIZATION DATE');
  });
  it('no type selected', () => {
    expect(deriveTid(null, null, null, null).status).toBe('SELECT TERMINATION TYPE');
  });
});

describe('pre-fill', () => {
  it('describePrefill fills from the demo data and derives lookup + TID', () => {
    var d = describePrefill(DEMO_R5_JSON, '4042');
    expect(d.canDownload).toBe(true);
    expect(d.lookupDate).toBe('2025-07-01');
    expect(d.prefill.dopt).toBe('2025-06-30');
    expect(d.prefill.planAnnivMMDD).toBe('0101');
    expect(d.prefill.noitDate).toBe('2025-08-01');
    expect(d.prefill.nodDate).toBe('2025-08-01');
    expect(d.tid).toEqual({ tid: '2025-08-01', source: 'Notice of Determination', status: 'OK' });
    expect(d.toType.map(function (t) { return t.label; })).toContain('UNGB (B16)');
  });
  it('no DOPT blocks the download', () => {
    var data = JSON.parse(JSON.stringify(DEMO_R5_JSON));
    data.coverPage.dopt = null;
    var d = describePrefill(data, '4042');
    expect(d.canDownload).toBe(false);
    expect(d.blockers.join(' ')).toContain('DOPT');
  });
  it('unparseable anniversary leaves B8 blank with a note', () => {
    var data = JSON.parse(JSON.stringify(DEMO_R5_JSON));
    data.provisions.planAnniversary[0].value = 'whenever the plan says';
    var d = describePrefill(data, null);
    expect(d.prefill.planAnnivMMDD).toBeNull();
    expect(d.toType.map(function (t) { return t.label; })).toContain('Plan Anniversary (B8)');
  });
  it('pre-filled file round-trips: values written, formulas untouched', () => {
    var desc = describePrefill(DEMO_R5_JSON, '4042');
    var out = buildPrefilledXlsx(TEMPLATE, desc.prefill, { readZip: readZip });
    expect(out.applied).toContain('DOPT (B4) = 2025-06-30');
    expect(out.notes.join(' ')).toContain('UNGB (B16)');
    var entries = readZip(out.bytes);
    expect(Object.keys(entries).sort()).toEqual(Object.keys(readZip(TEMPLATE)).sort());
    var s1 = sheetText(entries, 'xl/worksheets/sheet1.xml');
    var cells = parseSheetCells(s1);
    expect(cells.B4.value).toBe(String(dateToExcelSerial('2025-06-30')));
    expect(cells.B6.value).toBe('M');
    expect(cells.B7.value).toBe('1');
    expect(cells.B8.value).toBe('0101');
    expect(cells.B9.value).toBe('4042');
    expect(cells.B10.value).toBe(String(dateToExcelSerial('2025-08-01')));
    expect(cells.B11.value).toBe(String(dateToExcelSerial('2025-08-01')));
    // Formulas byte-identical to the template's.
    expect(s1).toContain('EOMONTH(B4,0)+1');
    expect(s1).toContain('IF(TRIM(B9&amp;"")="4041(c)",B10,IF(TRIM(B9&amp;"")="4042",IF(B11&lt;&gt;"",B11,B12),""))');
    var s2 = sheetText(entries, 'xl/worksheets/sheet2.xml');
    expect(s2).toBe(sheetText(readZip(TEMPLATE), 'xl/worksheets/sheet2.xml'));
    // No cached values yet — Excel has not run.
    expect(cells.B5.value).toBeNull();
  });
  it('without a term type, B9 stays blank', () => {
    var desc = describePrefill(DEMO_R5_JSON, null);
    var out = buildPrefilledXlsx(TEMPLATE, desc.prefill, { readZip: readZip });
    var cells = parseSheetCells(sheetText(readZip(out.bytes), 'xl/worksheets/sheet1.xml'));
    expect(cells.B9.value).toBeNull();
  });
});

describe('reading a filled calculator back', () => {
  it('fills segments, annuity, SPARR and provenance from the file', () => {
    var r = parseRatesXlsx(filledFile(), { dopt: '2025-06-30' }, { readZip: readZip });
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual([]);
    expect(r.result.segments).toEqual([
      { period: 'first 5 years', rate: 0.69 },
      { period: 'years between 5 and 20', rate: 2.92 },
      { period: 'years after 20', rate: 3.69 },
    ]);
    expect(r.result.annuity).toEqual([
      { period: '20 years', rate: 1.69 },
      { period: 'thereafter', rate: 1.66 },
    ]);
    expect(r.result.sparr).toBe(2.34);
    expect(r.result.tid).toBe('2025-08-01');
    expect(r.result.tidStatus).toBe('OK');
    expect(r.result.lookupDate).toBe('2025-07-01');
    expect(r.result.provenance.map(function (p) { return p.function; })).toEqual(
      ['PPALSRATE', 'PPALSRATE', 'PPALSRATE', 'RATETIER', 'RATETIER', 'RATETIER', 'SPARR'],
    );
    expect(r.result.provenance[0].inputs).toContain('lookupDate=2025-07-01');
    expect(r.result.provenance[0].inputs).toContain('segment=1');
    expect(r.result.provenance[6].inputs).toContain('TID=2025-08-01, UNGB=151485');
  });
  it('refuses a file Excel never calculated (blank template)', () => {
    var r = parseRatesXlsx(TEMPLATE, { dopt: '2025-06-30' }, { readZip: readZip });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/did not calculate|no calculated values/i);
  });
  it('refuses a file whose formulas were typed over', () => {
    var entries = readZip(filledFile());
    var s2 = sheetText(entries, 'xl/worksheets/sheet2.xml');
    // Strip the PPALSRATE formula from B3, leaving the typed value.
    s2 = s2.replace(/(<x:c r="B3"[^>]*>)(?:<x:f>[\s\S]*?<\/x:f>)/, '$1');
    var files = Object.keys(entries).map(function (name) {
      return { name: name, data: name === 'xl/worksheets/sheet2.xml' ? new TextEncoder().encode(s2) : entries[name] };
    });
    var r = parseRatesXlsx(buildStoredZip(files), { dopt: '2025-06-30' }, { readZip: readZip });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toContain('B3 has no PPALSRATE formula');
  });
  it('refuses rates calculated for the wrong month', () => {
    var bytes = filledFile({ lookupDate: '2025-08-01' });
    var r = parseRatesXlsx(bytes, { dopt: '2025-06-30' }, { readZip: readZip });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toContain('wrong month');
  });
  it('TID not OK: SPARR skipped, the rest still fills', () => {
    var bytes = filledFile({ tidStatus: 'MISSING NOD / 4042 AUTHORIZATION DATE', sparr: null });
    var r = parseRatesXlsx(bytes, { dopt: '2025-06-30' }, { readZip: readZip });
    expect(r.ok).toBe(true);
    expect(r.result.sparr).toBeNull();
    expect(r.result.segments).toHaveLength(3);
    expect(r.warnings.join(' ')).toContain('TID Status');
    expect(r.result.provenance.map(function (p) { return p.function; })).not.toContain('SPARR');
  });
  it('UNGB missing: SPARR skipped with a reason', () => {
    var bytes = filledFile({ ungb: null, sparr: null });
    var r = parseRatesXlsx(bytes, { dopt: '2025-06-30' }, { readZip: readZip });
    expect(r.ok).toBe(true);
    expect(r.result.sparr).toBeNull();
    expect(r.warnings.join(' ')).toContain('UNGB');
  });
  it('a SPARR cached as a percent string reads the same', () => {
    var bytes = filledFile({ sparr: '2.34%' });
    var r = parseRatesXlsx(bytes, { dopt: '2025-06-30' }, { readZip: readZip });
    expect(r.ok).toBe(true);
    expect(r.result.sparr).toBe(2.34);
  });
  it('refuses a file that is not the calculator at all', () => {
    var entries = readZip(filledFile());
    // A zip with no Inputs/Outputs sheets.
    var r = parseRatesXlsx(buildStoredZip([{ name: 'hello.txt', data: new TextEncoder().encode('hello') }]), { dopt: '2025-06-30' }, { readZip: readZip });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toContain('not the PBGC rates calculator');
  });
});

describe('paste fallback', () => {
  var PASTE = [
    'First Segment 0.69% for first 5 years',
    'Second Segment 2.92% for years between 5 and 20',
    'Third Segment 3.69% for years after 20',
    '1.69% for 20 years',
    '1.66% thereafter',
    'SPARR 2.34%',
  ].join('\n');
  var CTX = {
    dopt: '2025-06-30', planAnnivMMDD: '0101', stabilityPeriod: 'M', lookbackPeriod: '1',
    tid: '2025-08-01', tidSource: 'Notice of Determination', tidStatus: 'OK',
    ungb: 151485, confirmed: true,
  };
  it('fills the same rates from pasted Outputs, marked as pasted', () => {
    var r = parsePastedOutputs(PASTE, CTX);
    expect(r.ok).toBe(true);
    expect(r.result.source).toBe('paste');
    expect(r.result.segments).toEqual([
      { period: 'first 5 years', rate: 0.69 },
      { period: 'years between 5 and 20', rate: 2.92 },
      { period: 'years after 20', rate: 3.69 },
    ]);
    expect(r.result.annuity).toEqual([
      { period: '20 years', rate: 1.69 },
      { period: 'thereafter', rate: 1.66 },
    ]);
    expect(r.result.sparr).toBe(2.34);
    expect(r.result.provenance[0].inputs).toContain('pasted from calculator Outputs (file formulas not verified)');
  });
  it('refuses without the confirmation', () => {
    var r = parsePastedOutputs(PASTE, Object.assign({}, CTX, { confirmed: false }));
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toContain('Confirm');
  });
  it('refuses a paste missing a segment', () => {
    var r = parsePastedOutputs('First Segment 0.69% for first 5 years', CTX);
    expect(r.ok).toBe(false);
  });
});

describe('applying the rates to the R5 JSON', () => {
  it('fills the header fields and still validates against the schema', () => {
    var r = parseRatesXlsx(filledFile(), { dopt: '2025-06-30' }, { readZip: readZip });
    expect(r.ok).toBe(true);
    var applied = applyRatesToData(DEMO_R5_JSON, r.result);
    expect(applied.applied).toEqual({ segments: 3, annuity: 2, sparr: true, provenance: 7 });
    expect(applied.data.coverPage.pbgcLumpSumSegments).toEqual(r.result.segments);
    expect(applied.data.coverPage.pbgcAnnuitySchedule).toEqual(r.result.annuity);
    expect(applied.data.planMetadata.sparr).toBe(2.34);
    expect(validateR5Json(applied.data).valid).toBe(true);
    expect(ratesStatusText(applied.data)).toContain('Rates filled');
  });
  it('an unfilled demo still reports not filled', () => {
    expect(ratesStatusText(DEMO_R5_JSON)).toContain('not filled');
  });
  it('the generated .docx shows the real rates, not CALCULATED', async () => {
    var r = parseRatesXlsx(filledFile(), { dopt: '2025-06-30' }, { readZip: readZip });
    var applied = applyRatesToData(DEMO_R5_JSON, r.result);
    var buf = await generateR5DocxBuffer(applied.data);
    var xml = new TextDecoder('utf-8').decode(readZip(new Uint8Array(buf))['word/document.xml']);
    expect(xml).toContain('First Segment 0.69% for first 5 years');
    expect(xml).toContain('Second Segment 2.92% for years between 5 and 20');
    expect(xml).toContain('Third Segment 3.69% for years after 20');
    expect(xml).toContain('1.69% for 20 years');
    expect(xml).toContain('1.66% thereafter');
    expect(xml).toContain('2.34%');
    expect(xml).not.toContain('CALCULATED');
    expect(xml).toContain('PPALSRATE');
  });
  it('the unfilled demo .docx still shows the CALCULATED marker', async () => {
    var buf = await generateR5DocxBuffer(DEMO_R5_JSON);
    var xml = new TextDecoder('utf-8').decode(readZip(new Uint8Array(buf))['word/document.xml']);
    expect(xml).toContain('CALCULATED');
  });
  it('R5-01c (F, v0.11.3): a re-import whose SPARR was refused clears the old calculator-derived SPARR', () => {
    var imported = JSON.parse(JSON.stringify(DEMO_R5_JSON));
    imported.coverPage.pbgcLumpSumSegments = [{ period: 'first 5 years', rate: 0.69 }];
    imported.coverPage.pbgcAnnuitySchedule = [{ period: 'select', rate: 2.1 }];
    imported.coverPage.rateProvenance = [
      { function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=1', appliesTo: 'lumpSumSegments' },
      { function: 'SPARR', inputs: 'TID=2025-08-01, UNGB=151485', appliesTo: 'sparr' },
    ];
    imported.planMetadata.sparr = 20;
    // The re-import's SPARR was refused (TID Status not OK, UNGB
    // missing): parseRatesXlsx returns sparr null + a warning, and
    // the new provenance has no SPARR entry. The old value must not
    // survive with no provenance behind it.
    var refused = {
      segments: [{ period: 'first 5 years', rate: 0.71 }],
      annuity: [{ period: 'select', rate: 2.2 }],
      sparr: null,
      provenance: [
        { function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=1', appliesTo: 'lumpSumSegments' },
      ],
    };
    var out = applyRatesToData(imported, refused);
    expect(out.data.planMetadata.sparr).toBeNull();
    expect(out.applied.sparr).toBe(false);
    expect(out.data.coverPage.pbgcLumpSumSegments).toEqual(refused.segments);
    expect(validateR5Json(out.data).valid).toBe(true);
    // Control: a provenance-less SPARR (flex import, actuary entry)
    // is left alone by the same refused re-import.
    var flex = JSON.parse(JSON.stringify(DEMO_R5_JSON));
    flex.coverPage.rateProvenance = [
      { function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=1', appliesTo: 'lumpSumSegments' },
    ];
    flex.planMetadata.sparr = 20;
    var flexOut = applyRatesToData(flex, refused);
    expect(flexOut.data.planMetadata.sparr).toBe(20);
  });
});
