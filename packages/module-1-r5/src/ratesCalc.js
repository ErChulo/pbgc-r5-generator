// PBGC header rates — calculator round-trip. Plain JavaScript, no modules, no fetch.
//
// THE HARD LIMIT, stated here and in the app UI: this code CANNOT calculate
// the rates. PPALSRATE / RATETIER / SPARR only run inside Excel with the
// ATPBGC add-in, reading rates and mortality from the BCVATPBGC schema of
// the BCV Oracle database. A single HTML file cannot run Excel formulas,
// load the add-in, or reach the database. The rate VALUES always come
// from Excel. What this module does is the guided round-trip:
//
//   app prepares the inputs (pre-filled calculator) -> user opens it in
//   Excel, where the add-in lives, enters the remaining inputs, saves
//   -> app reads the saved file's Outputs back, validates it, and fills
//   the R5 header rates with full BCV provenance.
//
// Never invents a rate, never presents a computed-looking rate that did
// not come from the file. A file whose Outputs have no cached values
// (Excel never calculated — e.g. opened without the add-in) is refused.
// A file whose Outputs have no formulas (values typed or pasted over the
// formulas) is refused. SPARR is accepted only when the file's TID Status
// reads OK.
//
// The calculator is pbgc-rates-r5-header-v1.1.2.xlsx (sheets Inputs /
// Outputs), vendored at vendor/pbgc-rates-r5-header-v1.1.2.xlsx and
// embedded in the HTML as base64 (see scripts/build_single_file.py).
// SHA-256 of the vendored copy (verified against the Drive copy):
// cd57425a24a4ee57b9c86d6c600e3b32c7b3953835964c2d522a5c598082ce20
//
// Inputs (user-entered in the sheet): B4 DOPT, B6 Stability Period "M",
// B7 Lookback Period 1 (1-5), B8 Plan Anniversary as 4-char MMDD text,
// B9 Termination Type 4041(c) or 4042, B10 Last NOIT Issuance Date,
// B11 NOD Date, B12 4042 Authorization Date, B16 UNGB (number).
// Inputs (calculated by the sheet, never overwritten here): B5 Lookup
// Date =EOMONTH(B4,0)+1 (first day of the month after DOPT); B13 TID
// (4041(c) -> B10, 4042 -> B11 else B12); B14 TID Source; B15 TID Status.
// Formulas: PPALSRATE(Inputs!$B$5,$B$6,$B$7,$B$8,segment 1/2/3),
// RATETIER("N",DOPT,"SEL"/"DUR"/"ULT"), SPARR(Inputs!$B$13,Inputs!$B$16).
// Outputs (read back): B3/B4/B5 lump-sum segment strings, E3/E4 annuity
// strings, B8 SPARR, B11 TID Used, B12 TID Source, B13 TID Status.
//
// Exposes globalThis.R5RatesCalc in the browser and module.exports in
// Node (tests). The ZIP reader is injected (R5Extract.readZip in the app,
// imported readZip in tests) so this module stays standalone.

var RATES_CALC_VERSION = '1.1.2';
var RATES_CALC_XLSX_SHA256 = 'cd57425a24a4ee57b9c86d6c600e3b32c7b3953835964c2d522a5c598082ce20';
var RATES_CALC_INPUTS_SHEET = 'Inputs';
var RATES_CALC_OUTPUTS_SHEET = 'Outputs';
var SEGMENT_ORDINALS = ['First', 'Second', 'Third'];

/* ---------------- dates ---------------- */

function isIsoDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));
}

/** Excel serial for an ISO date (UTC, 1899-12-30 epoch; the 1900 leap-year
 *  bug only affects dates before 1900-03-01, never a DOPT). */
function dateToExcelSerial(iso) {
  var ms = Date.parse(iso + 'T00:00:00Z') - Date.parse('1899-12-30T00:00:00Z');
  return Math.round(ms / 86400000);
}

/** ISO date for an Excel serial (number or numeric string), or null. */
function excelSerialToISODate(serial) {
  var n = typeof serial === 'number' ? serial : parseFloat(String(serial).trim());
  if (!isFinite(n) || n <= 0 || n > 100000) return null;
  var ms = Date.parse('1899-12-30T00:00:00Z') + Math.round(n) * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

/** First day of the calendar month following the given ISO date. */
function firstDayOfMonthAfter(iso) {
  if (!isIsoDate(iso)) return null;
  var y = parseInt(iso.slice(0, 4), 10), m = parseInt(iso.slice(5, 7), 10);
  if (m === 12) return (y + 1) + '-01-01';
  return y + '-' + ('0' + (m + 1)).slice(-2) + '-01';
}

/* ---------------- plan anniversary -> MMDD ---------------- */

var MONTH_NAMES = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

function validMonthDay(m, d) {
  if (m < 1 || m > 12 || d < 1) return false;
  var days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return d <= days[m - 1];
}

/** Parse a plan-anniversary value to a 4-char MMDD string, or null.
 *  Accepts "Jan 1", "January 1", "1 Jan", "01/01", "1/1", "01-01", "0101".
 *  Never guesses: an unparseable value returns null and the caller leaves
 *  the calculator's B8 blank and says so. */
function parsePlanAnniversaryToMMDD(value) {
  if (value === null || value === undefined) return null;
  var s = String(value).trim();
  if (!s) return null;
  var m, d;
  var digits = s.match(/^(\d{4})$/);
  if (digits) {
    m = parseInt(digits[1].slice(0, 2), 10);
    d = parseInt(digits[1].slice(2), 10);
    return validMonthDay(m, d) ? digits[1] : null;
  }
  var slash = s.match(/^(\d{1,2})[\/\-](\d{1,2})$/);
  if (slash) {
    m = parseInt(slash[1], 10);
    d = parseInt(slash[2], 10);
    return validMonthDay(m, d)
      ? ('0' + m).slice(-2) + ('0' + d).slice(-2)
      : null;
  }
  var named = s.toLowerCase().replace(/\./g, '').match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?$|^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)$/);
  if (named) {
    var name = named[1] || named[4];
    var day = parseInt(named[2] || named[3], 10);
    m = MONTH_NAMES[name];
    if (!m) return null;
    return validMonthDay(m, day) ? ('0' + m).slice(-2) + ('0' + day).slice(-2) : null;
  }
  return null;
}

/* ---------------- TID derivation (the sheet's own rules) ---------------- */

/** Derive TID / TID source / TID status exactly as the calculator's
 *  B13/B14/B15 formulas do. authDate is the 4042 authorization date
 *  (only used when 4042 has no NOD date); the app does not hold it, so
 *  it is null here and the status then reads MISSING until the user
 *  enters it in Excel. */
function deriveTid(termType, noitDate, nodDate, authDate) {
  var t = termType ? String(termType).trim() : '';
  if (t === '4041(c)') {
    if (noitDate && isIsoDate(noitDate)) {
      return { tid: noitDate, source: 'Last NOIT issuance', status: 'OK' };
    }
    return { tid: null, source: '', status: 'MISSING LAST NOIT ISSUANCE DATE' };
  }
  if (t === '4042') {
    if (nodDate && isIsoDate(nodDate)) {
      return { tid: nodDate, source: 'Notice of Determination', status: 'OK' };
    }
    if (authDate && isIsoDate(authDate)) {
      return { tid: authDate, source: '4042 authorization', status: 'OK' };
    }
    return { tid: null, source: '', status: 'MISSING NOD / 4042 AUTHORIZATION DATE' };
  }
  return { tid: null, source: '', status: 'SELECT TERMINATION TYPE' };
}

/* ---------------- pre-fill description ---------------- */

/** What the app will pre-fill into the calculator, what it cannot, and
 *  what is still for the user in Excel. `data` is the R5 JSON (or any
 *  object with planMetadata / coverPage / provisions in that shape);
 *  `termType` is the selector value ("4041(c)" / "4042" / null).
 *  The plan anniversary is read from the D1 answer of provision item 2
 *  (planAnniversary); if it is not present or not parseable, B8 is left
 *  blank and the reason is listed. */
function describePrefill(data, termType) {
  var c = (data && data.coverPage) || {};
  var prov = (data && data.provisions) || {};
  var ann = prov.planAnniversary && prov.planAnniversary[0];
  var annValue = ann && ann.status === 'present' ? ann.value : null;
  var mmdd = parsePlanAnniversaryToMMDD(annValue);
  var dopt = isIsoDate(c.dopt) ? c.dopt : null;
  var lookupDate = dopt ? firstDayOfMonthAfter(dopt) : null;
  var tid = deriveTid(termType, c.noitDate || null, c.nodDate || null, null);
  var prefilled = [];
  var toType = [];
  var blockers = [];
  if (!dopt) blockers.push('Fill in DOPT in the header form first — the calculator needs it for the lookup date and the annuity rates.');
  if (dopt) prefilled.push({ label: 'DOPT (B4)', value: dopt });
  prefilled.push({ label: 'Stability Period (B6)', value: 'M' });
  prefilled.push({ label: 'Lookback Period (B7)', value: '1' });
  if (mmdd) prefilled.push({ label: 'Plan Anniversary (B8)', value: mmdd });
  else toType.push({ label: 'Plan Anniversary (B8)', hint: 'type the 4-char MMDD in Excel' + (annValue ? ' — the app could not read it from "' + annValue + '"' : ' — the app has no plan anniversary yet') });
  if (termType) prefilled.push({ label: 'Termination Type (B9)', value: termType });
  else toType.push({ label: 'Termination Type (B9)', hint: 'choose 4041(c) or 4042 in Excel (or pick it above and download again)' });
  if (c.noitDate) prefilled.push({ label: 'Last NOIT Issuance Date (B10)', value: c.noitDate });
  if (c.nodDate) prefilled.push({ label: 'NOD Date (B11)', value: c.nodDate });
  toType.push({ label: '4042 Authorization Date (B12)', hint: 'only if 4042 and no NOD date — otherwise leave blank' });
  toType.push({ label: 'UNGB (B16)', hint: 'enter in Excel; SPARR stays blank without it' });
  return {
    canDownload: blockers.length === 0,
    blockers: blockers,
    prefill: {
      dopt: dopt, stabilityPeriod: 'M', lookbackPeriod: 1, planAnnivMMDD: mmdd,
      termType: termType || null, noitDate: c.noitDate || null, nodDate: c.nodDate || null,
      authDate: null, ungb: null,
    },
    lookupDate: lookupDate,
    tid: tid,
    prefilled: prefilled,
    toType: toType,
  };
}

/* ---------------- minimal stored-ZIP writer (for the pre-filled file) ---------------- */

var CRC_TABLE_RATES = (function () {
  var table = [], c, n, k;
  for (n = 0; n < 256; n++) {
    c = n;
    for (k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32Bytes(bytes) {
  var c = 0xffffffff, i;
  for (i = 0; i < bytes.length; i++) c = CRC_TABLE_RATES[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function u16leBytes(n) { return [n & 0xff, (n >> 8) & 0xff]; }
function u32leBytes(n) { return [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff]; }

function pushAll(out, arr) {
  var CH = 8192, i;
  for (i = 0; i < arr.length; i += CH) out.push.apply(out, Array.prototype.slice.call(arr, i, i + CH));
}

function utf8BytesOf(s) { return new TextEncoder().encode(s); }

/** Build a stored (uncompressed) ZIP from [{name, data: Uint8Array}].
 *  Excel opens stored ZIPs; no compression keeps the writer small and
 *  avoids any dependency. */
function buildStoredZip(files) {
  var out = [], central = [], offset = 0, now = new Date();
  var dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
  var dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;
  files.forEach(function (f) {
    var name = utf8BytesOf(f.name);
    var data = typeof f.data === 'string' ? utf8BytesOf(f.data) : f.data;
    var crc = crc32Bytes(data);
    out.push.apply(out, [0x50, 0x4b, 0x03, 0x04].concat(u16leBytes(20), u16leBytes(0), u16leBytes(0), u16leBytes(dosTime), u16leBytes(dosDate), u32leBytes(crc), u32leBytes(data.length), u32leBytes(data.length), u16leBytes(name.length), u16leBytes(0)));
    pushAll(out, name);
    pushAll(out, data);
    central.push({ name: name, crc: crc, size: data.length, offset: offset });
    offset += 30 + name.length + data.length;
  });
  var cdStart = offset;
  central.forEach(function (cc) {
    out.push.apply(out, [0x50, 0x4b, 0x01, 0x02].concat(u16leBytes(20), u16leBytes(20), u16leBytes(0), u16leBytes(0), u16leBytes(dosTime), u16leBytes(dosDate), u32leBytes(cc.crc), u32leBytes(cc.size), u32leBytes(cc.size), u16leBytes(cc.name.length), u16leBytes(0), u16leBytes(0), u16leBytes(0), u16leBytes(0), u32leBytes(0), u32leBytes(cc.offset)));
    pushAll(out, cc.name);
    offset += 46 + cc.name.length;
  });
  var cdSize = offset - cdStart;
  out.push.apply(out, [0x50, 0x4b, 0x05, 0x06].concat(u16leBytes(0), u16leBytes(0), u16leBytes(central.length), u16leBytes(central.length), u32leBytes(cdSize), u32leBytes(cdStart), u16leBytes(0)));
  return new Uint8Array(out);
}

/* ---------------- sheet XML cell editing ---------------- */

function xmlEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function xmlUnescape(s) {
  return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

/** Replace one cell in a worksheet XML string. `value` is the raw cell
 *  value to write; `asText` writes it as an inline string (t="str"),
 *  otherwise as a number (no t attribute). The cell's existing style
 *  (s="…") is preserved; formulas are never touched — this only writes
 *  the user-entered Input cells, never B5/B13/B14/B15. Returns the new
 *  XML, or null if the cell was not found. */
function setSheetCell(sheetXml, ref, value, asText) {
  var re = new RegExp('<x:c r="' + ref + '"([^>]*?)(?:/>|>([\\s\\S]*?)</x:c>)');
  var m = re.exec(sheetXml);
  if (!m) return null;
  var attrs = m[1] || '';
  // Drop any existing t="…" and re-add it only for text values.
  attrs = attrs.replace(/\s*t="[^"]*"/, '');
  if (asText) attrs += ' t="str"';
  var replacement = '<x:c r="' + ref + '"' + attrs + '><x:v>' + xmlEscape(value) + '</x:v></x:c>';
  return sheetXml.slice(0, m.index) + replacement + sheetXml.slice(m.index + m[0].length);
}

/** Write the pre-filled Inputs into a copy of the template workbook.
 *  `templateBytes` is the vendored .xlsx; `prefill` is the `.prefill`
 *  object from describePrefill(); `deps` is { readZip } (R5Extract.readZip
 *  in the app, imported readZip in tests). Only the user-entered Input
 *  cells are written; every formula cell is left byte-for-byte alone.
 *  Returns { bytes, applied, notes } — `applied` lists what was written,
 *  `notes` lists what was left blank and why. Throws on a bad template. */
function buildPrefilledXlsx(templateBytes, prefill, deps) {
  var readZip = (deps && deps.readZip) || (typeof globalThis !== 'undefined' && globalThis.R5Extract && globalThis.R5Extract.readZip);
  if (!readZip) throw new Error('ZIP reader unavailable (R5Extract.readZip).');
  var entries;
  try {
    entries = readZip(templateBytes);
  } catch (e) {
    throw new Error('The embedded rates calculator could not be read: ' + (e && e.message ? e.message : String(e)));
  }
  var sheetPath = 'xl/worksheets/sheet1.xml';
  var sheetXml = entries[sheetPath] ? new TextDecoder('utf-8').decode(entries[sheetPath]) : null;
  if (!sheetXml || sheetXml.indexOf('DOPT') < 0) throw new Error('The embedded rates calculator is not the expected file (Inputs sheet not found).');
  var applied = [], notes = [];
  function set(ref, value, asText, label, display) {
    if (value === null || value === undefined || value === '') { notes.push(label + ' left blank.'); return; }
    var next = setSheetCell(sheetXml, ref, value, asText);
    if (next === null) { notes.push(label + ' could not be written (cell ' + ref + ' not found in the template).'); return; }
    sheetXml = next;
    applied.push(label + ' = ' + (display !== undefined ? display : value));
  }
  if (!prefill.dopt) throw new Error('DOPT is required to pre-fill the calculator.');
  set('B4', dateToExcelSerial(prefill.dopt), false, 'DOPT (B4)', prefill.dopt);
  set('B6', 'M', true, 'Stability Period (B6)');
  set('B7', 1, false, 'Lookback Period (B7)');
  if (prefill.planAnnivMMDD) set('B8', prefill.planAnnivMMDD, true, 'Plan Anniversary (B8)');
  else notes.push('Plan Anniversary (B8) left blank — the app could not read it as MMDD; type it in Excel.');
  if (prefill.termType) set('B9', prefill.termType, true, 'Termination Type (B9)');
  else notes.push('Termination Type (B9) left blank — choose 4041(c) or 4042 in Excel, or pick it in the app and download again.');
  if (prefill.noitDate) set('B10', dateToExcelSerial(prefill.noitDate), false, 'Last NOIT Issuance Date (B10)', prefill.noitDate);
  if (prefill.nodDate) set('B11', dateToExcelSerial(prefill.nodDate), false, 'NOD Date (B11)', prefill.nodDate);
  // B12 (4042 Authorization Date) and B16 (UNGB) are always left for the
  // user in Excel. B5/B13/B14/B15 are formulas — never written here.
  notes.push('4042 Authorization Date (B12) and UNGB (B16) are for you to enter in Excel.');
  var files = Object.keys(entries).map(function (name) {
    return { name: name, data: name === sheetPath ? utf8BytesOf(sheetXml) : entries[name] };
  });
  return { bytes: buildStoredZip(files), applied: applied, notes: notes };
}

/* ---------------- reading a filled calculator back ---------------- */

/** Parse one worksheet's cells: { REF: { formula, value, type } }.
 *  `type` is the cell's t attribute ("str", "n", "e", or null). */
function parseSheetCells(sheetXml) {
  var cells = {};
  var re = /<x:c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/x:c>)/g, m;
  while ((m = re.exec(sheetXml)) !== null) {
    var ref = m[1], attrs = m[2] || '', inner = m[3] || '';
    var t = /t="([^"]*)"/.exec(attrs);
    var f = /<x:f[^>]*>([\s\S]*?)<\/x:f>/.exec(inner);
    var v = /<x:v>([\s\S]*?)<\/x:v>/.exec(inner);
    cells[ref] = {
      formula: f ? xmlUnescape(f[1]) : null,
      value: v ? xmlUnescape(v[1]) : null,
      type: t ? t[1] : null,
    };
  }
  return cells;
}

/** Map sheet names to files from xl/workbook.xml + its .rels. Falls back
 *  to sheet order (first = Inputs, second = Outputs) when the mapping
 *  cannot be read. */
function findSheetFiles(entries) {
  var dec = new TextDecoder('utf-8');
  var fallback = { Inputs: 'xl/worksheets/sheet1.xml', Outputs: 'xl/worksheets/sheet2.xml' };
  try {
    var wb = entries['xl/workbook.xml'] ? dec.decode(entries['xl/workbook.xml']) : null;
    var rels = entries['xl/_rels/workbook.xml.rels'] ? dec.decode(entries['xl/_rels/workbook.xml.rels']) : null;
    if (!wb || !rels) return fallback;
    var idToTarget = {};
    var rr = /<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g, rm;
    while ((rm = rr.exec(rels)) !== null) idToTarget[rm[1]] = rm[2];
    var out = {};
    var sr = /<x:sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g, sm;
    while ((sm = sr.exec(wb)) !== null) {
      var target = idToTarget[sm[2]];
      if (target) out[sm[1]] = target.charAt(0) === '/' ? target.slice(1) : ('xl/' + target.replace(/^\//, ''));
    }
    if (out[RATES_CALC_INPUTS_SHEET] && out[RATES_CALC_OUTPUTS_SHEET]) return out;
    return fallback;
  } catch (e) {
    return fallback;
  }
}

function cellText(cells, ref) {
  var c = cells[ref];
  if (!c || c.value === null || c.value === undefined) return null;
  var s = String(c.value).trim();
  return s === '' ? null : s;
}

/** Parse one "… 0.69% for …" string into { rate, period }, or null. */
function parsePercentFor(text) {
  if (!text) return null;
  var m = String(text).match(/([\d]+(?:\.[\d]+)?)\s*%\s+for\s+(.+?)\s*$/i);
  if (m) return { rate: parseFloat(m[1]), period: m[2].trim() };
  var bare = String(text).match(/([\d]+(?:\.[\d]+)?)\s*%/);
  if (bare) return { rate: parseFloat(bare[1]), period: '' };
  return null;
}

/** Parse the Outputs strings into the R5 rate fields.
 *  Returns { segments, annuity, errors[] } — errors name the cell. */
function parseOutputStrings(out) {
  var errors = [];
  var segments = [], annuity = [];
  var refs = ['B3', 'B4', 'B5'];
  for (var i = 0; i < 3; i++) {
    var text = out[refs[i]];
    if (!text) { errors.push('Outputs ' + refs[i] + ' is empty — Excel did not calculate this rate.'); continue; }
    var seg = parsePercentFor(text);
    if (!seg || !isFinite(seg.rate)) { errors.push('Outputs ' + refs[i] + ' could not be read as a rate ("' + text + '").'); continue; }
    segments.push({ period: seg.period || '', rate: seg.rate });
  }
  var e3 = parsePercentFor(out.E3);
  if (!out.E3) errors.push('Outputs E3 is empty — Excel did not calculate the annuity select rate.');
  else if (!e3) errors.push('Outputs E3 could not be read as a rate ("' + out.E3 + '").');
  else annuity.push({ period: e3.period || '', rate: e3.rate });
  if (!out.E4) errors.push('Outputs E4 is empty — Excel did not calculate the annuity ultimate rate.');
  else {
    var e4m = String(out.E4).match(/([\d]+(?:\.[\d]+)?)\s*%\s+thereafter/i);
    if (e4m) annuity.push({ period: 'thereafter', rate: parseFloat(e4m[1]) });
    else {
      var e4 = parsePercentFor(out.E4);
      if (!e4) errors.push('Outputs E4 could not be read as a rate ("' + out.E4 + '").');
      else annuity.push({ period: e4.period || 'thereafter', rate: e4.rate });
    }
  }
  return { segments: segments, annuity: annuity, errors: errors };
}

/** Read a saved (filled) rates calculator and validate it.
 *  `bytes` is the uploaded .xlsx; `expected` is { dopt } (the header DOPT
 *  the rates must belong to); `deps` is { readZip }.
 *  Returns { ok, errors[], warnings[], result } — `result` is null when
 *  ok is false. SPARR is the only soft failure: when TID Status is not
 *  OK (or UNGB is missing), the lump-sum and annuity rates are still
 *  accepted and SPARR is left out with the reason in `warnings`. */
function parseRatesXlsx(bytes, expected, deps) {
  var errors = [], warnings = [];
  var readZip = (deps && deps.readZip) || (typeof globalThis !== 'undefined' && globalThis.R5Extract && globalThis.R5Extract.readZip);
  if (!readZip) return { ok: false, errors: ['ZIP reader unavailable (R5Extract.readZip).'], warnings: warnings, result: null };
  var entries;
  try {
    entries = readZip(bytes);
  } catch (e) {
    return { ok: false, errors: ['This file could not be read as a spreadsheet (.xlsx ZIP). ' + (e && e.message ? e.message : String(e))], warnings: warnings, result: null };
  }
  var files = findSheetFiles(entries);
  var dec = new TextDecoder('utf-8');
  if (!entries[files[RATES_CALC_OUTPUTS_SHEET]] || !entries[files[RATES_CALC_INPUTS_SHEET]]) {
    return { ok: false, errors: ['This file is not the PBGC rates calculator — its Inputs and Outputs sheets were not found.'], warnings: warnings, result: null };
  }
  var outCells = parseSheetCells(dec.decode(entries[files[RATES_CALC_OUTPUTS_SHEET]]));
  var inCells = parseSheetCells(dec.decode(entries[files[RATES_CALC_INPUTS_SHEET]]));
  // 1. The formulas must still be there — that is the provenance. A file
  // whose Outputs were typed or pasted over has no formulas left.
  var formulaChecks = [
    ['B3', 'PPALSRATE'], ['B4', 'PPALSRATE'], ['B5', 'PPALSRATE'],
    ['E3', 'RATETIER'], ['E4', 'RATETIER'], ['B8', 'SPARR'],
  ];
  formulaChecks.forEach(function (fc) {
    var cell = outCells[fc[0]];
    if (!cell || !cell.formula || cell.formula.indexOf(fc[1]) < 0) {
      errors.push('Outputs ' + fc[0] + ' has no ' + fc[1] + ' formula — the rates were typed or pasted over the calculator formulas instead of calculated in Excel. Run the calculator in Excel with the ATPBGC add-in, save it, and upload it again.');
    }
  });
  if (errors.length) return { ok: false, errors: errors, warnings: warnings, result: null };
  // 2. Cached values must be present — otherwise Excel never calculated.
  var out = {
    B3: cellText(outCells, 'B3'), B4: cellText(outCells, 'B4'), B5: cellText(outCells, 'B5'),
    E3: cellText(outCells, 'E3'), E4: cellText(outCells, 'E4'), B8: cellText(outCells, 'B8'),
    B11: cellText(outCells, 'B11'), B12: cellText(outCells, 'B12'), B13: cellText(outCells, 'B13'),
  };
  var errorCells = ['B3', 'B4', 'B5', 'E3', 'E4', 'B8', 'B11', 'B12', 'B13'];
  var notCalculated = [];
  errorCells.forEach(function (ref) {
    var cell = outCells[ref];
    if (!cell) return;
    if (cell.type === 'e' || (cell.value !== null && String(cell.value).trim().charAt(0) === '#')) {
      notCalculated.push(ref + ' (' + String(cell.value).trim() + ')');
    }
  });
  if (notCalculated.length) {
    errors.push('Excel did not calculate this file (' + notCalculated.join(', ') + ') — open it in Excel with the ATPBGC add-in, save it, and upload it again. No rates were filled.');
    return { ok: false, errors: errors, warnings: warnings, result: null };
  }
  if (!out.B3 || !out.B4 || !out.B5 || !out.E3 || !out.E4) {
    errors.push('The calculator Outputs have no calculated values — open the file in Excel with the ATPBGC add-in, save it, and upload it again. No rates were filled.');
    return { ok: false, errors: errors, warnings: warnings, result: null };
  }
  // 3. The rates must belong to this case: the file's lookup date must be
  // the first day of the month after the header DOPT.
  var dopt = expected && expected.dopt;
  var lookupDate = null;
  var inB5 = inCells.B5;
  if (inB5 && inB5.value !== null && inB5.value !== undefined && String(inB5.value).trim() !== '') {
    lookupDate = excelSerialToISODate(inB5.value);
  }
  var expectedLookup = dopt && isIsoDate(dopt) ? firstDayOfMonthAfter(dopt) : null;
  if (!lookupDate) {
    errors.push('The file has no calculated lookup date (Inputs B5) — open it in Excel with the ATPBGC add-in, save it, and upload it again. No rates were filled.');
    return { ok: false, errors: errors, warnings: warnings, result: null };
  }
  if (expectedLookup && lookupDate !== expectedLookup) {
    errors.push('This file was calculated for lookup date ' + lookupDate + ', but the header DOPT ' + dopt + ' needs ' + expectedLookup + ' (first day of the month after DOPT). The rates would be for the wrong month. Run the calculator again with DOPT ' + dopt + '. No rates were filled.');
    return { ok: false, errors: errors, warnings: warnings, result: null };
  }
  // 4. Parse the output strings.
  var parsed = parseOutputStrings(out);
  if (parsed.errors.length) {
    return { ok: false, errors: parsed.errors, warnings: warnings, result: null };
  }
  // 5. SPARR: accepted only when TID Status reads OK and UNGB is present.
  var tidStatus = out.B13 || null;
  // Outputs B11 (TID Used) is a date serial in the saved file — convert
  // it to an ISO date for the provenance; a text date is kept as-is.
  var tid = null;
  if (out.B11) {
    tid = isIsoDate(out.B11) ? out.B11 : excelSerialToISODate(out.B11);
    if (!tid) tid = out.B11;
  }
  var tidSource = out.B12 || null;
  var sparr = null, sparrReason = null;
  var ungb = null;
  var inB16 = inCells.B16;
  if (inB16 && inB16.value !== null && String(inB16.value).trim() !== '') {
    var n = parseFloat(String(inB16.value).trim());
    if (isFinite(n)) ungb = n;
  }
  if (tidStatus !== 'OK') {
    sparrReason = 'SPARR not filled: TID Status is "' + (tidStatus || 'missing') + '" (expected OK). ' + (tidStatus && tidStatus.indexOf('MISSING') === 0 ? 'Enter the missing date in the calculator and run it again.' : 'Check the termination type and dates in the calculator.');
  } else if (ungb === null) {
    sparrReason = 'SPARR not filled: UNGB was not entered in the calculator (Inputs B16). The lump-sum and annuity rates were still filled.';
  } else if (!out.B8) {
    sparrReason = 'SPARR not filled: the calculator returned no SPARR value (Outputs B8 empty).';
  } else {
    var s = String(out.B8).trim().replace('%', '');
    var sv = parseFloat(s);
    if (!isFinite(sv)) {
      sparrReason = 'SPARR not filled: Outputs B8 could not be read as a number ("' + out.B8 + '").';
    } else {
      // A cached fraction (0.0234) is a rate; a plain number with a %
      // sign already stripped is a percent (2.34).
      sparr = out.B8.indexOf('%') >= 0 ? Math.round(sv * 100) / 100 : Math.round(sv * 10000) / 100;
    }
  }
  if (sparrReason) warnings.push(sparrReason);
  // 6. Provenance, from the file's own Inputs (what was actually used).
  var planAnniv = cellText(inCells, 'B8');
  var stability = cellText(inCells, 'B6') || 'M';
  var lookback = cellText(inCells, 'B7') || '1';
  var provenance = [];
  for (var i = 0; i < 3; i++) {
    provenance.push({
      function: 'PPALSRATE',
      inputs: 'lookupDate=' + lookupDate + ', stabilityPeriod=' + stability + ', lookbackPeriod=' + lookback + ', planAnniv=' + (planAnniv || '') + ', segment=' + (i + 1),
      appliesTo: 'lumpSumSegments',
    });
  }
  ['SEL', 'DUR', 'ULT'].forEach(function (tier) {
    provenance.push({
      function: 'RATETIER',
      inputs: 'N, DOPT=' + (dopt || '') + ', ' + tier,
      appliesTo: 'annuity',
    });
  });
  if (sparr !== null && tid) {
    provenance.push({
      function: 'SPARR',
      inputs: 'TID=' + tid + ', UNGB=' + ungb,
      appliesTo: 'sparr',
    });
  }
  return {
    ok: true,
    errors: [],
    warnings: warnings,
    result: {
      source: 'file',
      segments: parsed.segments,
      annuity: parsed.annuity,
      sparr: sparr,
      tid: tid, tidSource: tidSource, tidStatus: tidStatus,
      lookupDate: lookupDate, ungb: ungb,
      planAnniv: planAnniv, stabilityPeriod: stability, lookbackPeriod: lookback,
      provenance: provenance,
    },
  };
}

/* ---------------- paste fallback ---------------- */

/** Parse pasted Outputs text (the B3:B5 / E3:E4 / B8 lines) into the same
 *  result shape as parseRatesXlsx. `context` carries what the paste
 *  cannot: { dopt, planAnnivMMDD, stabilityPeriod, lookbackPeriod,
 *  tid, tidSource, tidStatus, ungb, confirmed }.
 *  `confirmed` must be true — the user confirms these outputs are from
 *  the calculator run for this case. The provenance records that the
 *  file formulas were NOT verified, so a pasted rate never looks like a
 *  file-verified one. */
function parsePastedOutputs(text, context) {
  var errors = [], warnings = [];
  var ctx = context || {};
  if (!ctx.confirmed) {
    return { ok: false, errors: ['Confirm that these outputs are from the rates calculator run for this case (DOPT ' + (ctx.dopt || '—') + ') before applying them.'], warnings: warnings, result: null };
  }
  if (!ctx.dopt || !isIsoDate(ctx.dopt)) {
    return { ok: false, errors: ['Fill in DOPT in the header form first — the pasted outputs must belong to a DOPT.'], warnings: warnings, result: null };
  }
  var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l !== ''; });
  if (!lines.length) {
    return { ok: false, errors: ['Nothing pasted. Paste the calculator Outputs (the B3:B5 / E3:E4 / B8 lines).'], warnings: warnings, result: null };
  }
  var joined = lines.join('\n');
  var out = {};
  var segRe = [/first segment/i, /second segment/i, /third segment/i];
  var segRefs = ['B3', 'B4', 'B5'];
  for (var i = 0; i < 3; i++) {
    var found = null;
    lines.forEach(function (l) { if (!found && segRe[i].test(l)) found = l; });
    out[segRefs[i]] = found;
  }
  var e3 = null, e4 = null;
  lines.forEach(function (l) {
    if (!e3 && /%[\s\S]*for\s+\d+\s+years/i.test(l) && !/segment/i.test(l)) e3 = l;
    if (!e4 && /thereafter/i.test(l)) e4 = l;
  });
  out.E3 = e3; out.E4 = e4;
  var sparrLine = null;
  lines.forEach(function (l) { if (!sparrLine && /sparr/i.test(l)) sparrLine = l; });
  out.B8 = sparrLine;
  var parsed = parseOutputStrings(out);
  if (parsed.errors.length) {
    return { ok: false, errors: parsed.errors, warnings: warnings, result: null };
  }
  var lookupDate = firstDayOfMonthAfter(ctx.dopt);
  var sparr = null;
  if (sparrLine) {
    if (ctx.tidStatus !== 'OK') {
      warnings.push('SPARR not filled: TID Status is "' + (ctx.tidStatus || 'missing') + '" (expected OK). The lump-sum and annuity rates were still filled.');
    } else if (ctx.ungb === null || ctx.ungb === undefined || ctx.ungb === '') {
      warnings.push('SPARR not filled: UNGB was not entered. The lump-sum and annuity rates were still filled.');
    } else {
      var sm = sparrLine.match(/([\d]+(?:\.[\d]+)?)\s*%/);
      if (!sm) warnings.push('SPARR not filled: the pasted SPARR line could not be read as a number ("' + sparrLine + '").');
      else sparr = Math.round(parseFloat(sm[1]) * 100) / 100;
    }
  }
  var provenance = [];
  for (var s = 0; s < 3; s++) {
    provenance.push({
      function: 'PPALSRATE',
      inputs: 'lookupDate=' + lookupDate + ', stabilityPeriod=' + (ctx.stabilityPeriod || 'M') + ', lookbackPeriod=' + (ctx.lookbackPeriod || '1') + ', planAnniv=' + (ctx.planAnnivMMDD || '') + ', segment=' + (s + 1) + '; pasted from calculator Outputs (file formulas not verified)',
      appliesTo: 'lumpSumSegments',
    });
  }
  ['SEL', 'DUR', 'ULT'].forEach(function (tier) {
    provenance.push({
      function: 'RATETIER',
      inputs: 'N, DOPT=' + ctx.dopt + ', ' + tier + '; pasted from calculator Outputs (file formulas not verified)',
      appliesTo: 'annuity',
    });
  });
  if (sparr !== null && ctx.tid) {
    provenance.push({
      function: 'SPARR',
      inputs: 'TID=' + ctx.tid + ', UNGB=' + ctx.ungb + '; pasted from calculator Outputs (file formulas not verified)',
      appliesTo: 'sparr',
    });
  }
  return {
    ok: true,
    errors: [],
    warnings: warnings,
    result: {
      source: 'paste',
      segments: parsed.segments,
      annuity: parsed.annuity,
      sparr: sparr,
      tid: ctx.tid || null, tidSource: ctx.tidSource || null, tidStatus: ctx.tidStatus || null,
      lookupDate: lookupDate, ungb: ctx.ungb === '' ? null : (ctx.ungb === null || ctx.ungb === undefined ? null : Number(ctx.ungb)),
      planAnniv: ctx.planAnnivMMDD || null, stabilityPeriod: ctx.stabilityPeriod || 'M', lookbackPeriod: ctx.lookbackPeriod || '1',
      provenance: provenance,
    },
  };
}

/* ---------------- applying the result to the R5 JSON ---------------- */

/** Apply a parsed result (file or paste) to a copy of the R5 JSON.
 *  Sets coverPage.pbgcLumpSumSegments / pbgcAnnuitySchedule /
 *  rateProvenance and planMetadata.sparr (only when SPARR was accepted).
 *  When the re-import's SPARR was refused (parsed.sparr null — TID
 *  Status not OK, UNGB missing), a calculator-derived SPARR already
 *  in the data is cleared too (v0.11.3, R5-01c): the provenance is
 *  replaced wholesale, so keeping the old value would leave it with
 *  no SPARR provenance entry. A provenance-less SPARR (flex import,
 *  actuary entry) is left alone — it was never calculator-derived.
 *  The single-rate fields are left alone — the rates table renders the
 *  segment/schedule arrays when present, and falls back to the single
 *  rates otherwise. Returns { data, applied, warnings }. */
function applyRatesToData(data, parsed) {
  var next = JSON.parse(JSON.stringify(data));
  next.coverPage.pbgcLumpSumSegments = parsed.segments;
  next.coverPage.pbgcAnnuitySchedule = parsed.annuity;
  next.coverPage.rateProvenance = parsed.provenance;
  var sparrApplied = false;
  if (parsed.sparr !== null && parsed.sparr !== undefined) {
    next.planMetadata.sparr = parsed.sparr;
    sparrApplied = true;
  } else {
    var oldProv = (data.coverPage && data.coverPage.rateProvenance) || null;
    var oldEntries = Array.isArray(oldProv) ? oldProv : (oldProv ? [oldProv] : []);
    var hadSparrProv = oldEntries.some(function (e) { return e && e.function === 'SPARR'; });
    if (hadSparrProv && next.planMetadata) next.planMetadata.sparr = null;
  }
  return {
    data: next,
    applied: { segments: parsed.segments.length, annuity: parsed.annuity.length, sparr: sparrApplied, provenance: parsed.provenance.length },
    warnings: [],
  };
}

/** One-line status for the UI: filled or not, with the source. */
function ratesStatusText(data) {
  var c = (data && data.coverPage) || {};
  var segs = c.pbgcLumpSumSegments;
  if (Array.isArray(segs) && segs.length > 0) {
    var prov = c.rateProvenance;
    var fns = [];
    (Array.isArray(prov) ? prov : prov ? [prov] : []).forEach(function (e) {
      if (e && e.function && fns.indexOf(e.function) < 0) fns.push(e.function);
    });
    return 'Rates filled (' + fns.join(' / ') + '): ' + segs.map(function (s) { return s.rate + '%'; }).join(', ') + '.';
  }
  return 'Rates not filled — the rates table will show CALCULATED until the calculator output is imported.';
}

/** Base64 (standard alphabet) to Uint8Array. Uses atob in the browser,
 *  Buffer in Node. */
function decodeBase64ToBytes(b64) {
  var clean = String(b64).replace(/\s+/g, '');
  if (typeof globalThis !== 'undefined' && typeof globalThis.atob === 'function') {
    var bin = globalThis.atob(clean);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 0xff;
    return out;
  }
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(clean, 'base64'));
  throw new Error('No base64 decoder available.');
}

var R5RatesCalc = {
  RATES_CALC_VERSION: RATES_CALC_VERSION,
  RATES_CALC_XLSX_SHA256: RATES_CALC_XLSX_SHA256,
  isIsoDate: isIsoDate,
  dateToExcelSerial: dateToExcelSerial,
  excelSerialToISODate: excelSerialToISODate,
  firstDayOfMonthAfter: firstDayOfMonthAfter,
  parsePlanAnniversaryToMMDD: parsePlanAnniversaryToMMDD,
  deriveTid: deriveTid,
  describePrefill: describePrefill,
  setSheetCell: setSheetCell,
  buildStoredZip: buildStoredZip,
  buildPrefilledXlsx: buildPrefilledXlsx,
  parseSheetCells: parseSheetCells,
  findSheetFiles: findSheetFiles,
  parsePercentFor: parsePercentFor,
  parseOutputStrings: parseOutputStrings,
  parseRatesXlsx: parseRatesXlsx,
  parsePastedOutputs: parsePastedOutputs,
  applyRatesToData: applyRatesToData,
  ratesStatusText: ratesStatusText,
  decodeBase64ToBytes: decodeBase64ToBytes,
};

if (typeof globalThis !== 'undefined') globalThis.R5RatesCalc = R5RatesCalc;
if (typeof module !== 'undefined' && module.exports) module.exports = R5RatesCalc;
