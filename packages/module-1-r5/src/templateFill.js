// Template fill — fill the official Plan Summary shell (copy B). Plain JavaScript, no modules, no fetch.
//
// The office deliverable fills the APPROVED shell instead of rebuilding
// the .docx from scratch (audit 2026-11-14, OPEN_ITEMS.md §15): the
// shell is the document. This module takes the shell bytes, writes ONLY
// the designated cells (see TEMPLATE_CELL_MAP and docs/TEMPLATE_FILL.md),
// and re-zips the package. Every other ZIP part is copied byte-identical;
// headers, footers, styles, and all label cells are never touched.
//
// Shell: vendor/Plan_Summary_Shell.docx — copy B, Drive file
// 1RTBxeyfUK8KLuIUvrll2xSHvUaRbgZ8C, SHA-256
// 415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee,
// footer stamp "Version as of 03/30/2023". Blank shell: header 11 rows,
// rates 3 rows, provisions 78 rows, 31 package parts, landscape.
//
// Minor amendments (v0.11.0, P1): a document the ordering step put in
// `footnoteDocuments` (ordering.js orderDocuments — the ONLY place
// that classification is made) gets NO column: its provisions are
// not rendered as a full column, and its footnote is written after
// the shell's "Other relevant history of the plan could be placed
// here." paragraph (the shell's own free-text history paragraph —
// the permitted footnote block). The governing provisions stay in
// their columns untouched. The footnote list arrives in
// deps.footnoteDocuments (the app's state.reconciliation list) or
// data.footnoteDocuments; this module never classifies a document
// itself — with no list it fills every column, as before.
//
// Rules (see docs/TEMPLATE_FILL.md for the full contract):
//   - Cell write: the runs in the cell's FIRST paragraph are replaced
//     with the new text, keeping the first run's rPr; other paragraphs
//     and runs in the cell are deleted. A multi-line value becomes one
//     paragraph per line, cloning the first paragraph (with its pPr)
//     for lines 2+. An empty value clears the cell to one empty
//     paragraph (keeping its pPr), so no placeholder text survives.
//   - The Effective Date / Phase-In cells (provisions row 1) and the
//     "Effective Date of Original Plan:" body paragraph keep their
//     shell labels: the value is appended after the label in the
//     label's own run, never replacing the label.
//   - Refuse (throw, no file) if the shell's tables are not 11x5 /
//     3x4 / 78x4 in grid columns, or if an anchor label does not match
//     — a guard against embedding the wrong shell later.
//   - Documents 4-6, 7-9, ... go in cloned copies of the provisions
//     table underneath the first, each headed by a continuation heading
//     cloned from the shell's own "Plan Summary" title paragraph
//     (Heading 1 style). No style is invented.
//   - Cloned paragraphs and tables have their w14:paraId / w14:textId
//     attributes stripped, so no paragraph id is duplicated.
//   - Rates keep the BCV provenance suffix and the CALCULATED guard:
//     a rate without provenance is never rendered (same logic as
//     generate.ts lumpSumSegmentText / annuityScheduleText / rateText,
//     passed in as deps — this module does not re-implement them).
//
// Deps (all passed in by the caller; the HTML passes its own functions,
// tests pass the TS equivalents or stubs):
//   readZip, buildZip — ZIP reader (R5Extract.readZip) and the stored-
//     entry ZIP writer (the app's buildZip).
//   headerPlanNameCell, lumpSumSegmentText, annuityScheduleText, rateText,
//     provisionCellForDoc (formatProvisionCellForDoc), blockDocuments,
//     provisionRows (PROVISION_ROWS).
// fillTemplate(shellBytes, data, deps, sameMarks) -> Uint8Array (.docx).
// fillDocumentXml(documentXml, data, deps, sameMarks) -> string, the
// filled word/document.xml (useful for tests that assert on the XML).
//
// Exposes globalThis.R5TemplateFill in the browser and module.exports
// in Node (tests).

var TEMPLATE_SHELL_SHA256 = '415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee';

/* Cell-mapping contract. `cell` is the PHYSICAL w:tc index inside the
   row (the shell merges cells with gridSpan, so the physical index is
   what the fill writes to — see docs/TEMPLATE_FILL.md). Rows 8-77 of
   the provisions table come from provisionRowCellMap(PROVISION_ROWS). */
var TEMPLATE_CELL_MAP = [
  /* Header table (table 0). */
  { table: 0, row: 0, cell: 1, label: 'Plan Name:', value: 'planMetadata.planName + planNumber ("Name — Plan No. 001")' },
  { table: 0, row: 1, cell: 1, label: 'Case Number:', value: 'planMetadata.caseNumber' },
  { table: 0, row: 1, cell: 3, label: 'Case Processing Section:', value: 'planMetadata.caseProcessingSection' },
  { table: 0, row: 2, cell: 1, label: 'Actuary:', value: 'planMetadata.actuary' },
  { table: 0, row: 3, cell: 1, label: 'Auditor:', value: 'planMetadata.auditor' },
  { table: 0, row: 4, cell: 1, label: 'Dopt:', value: 'coverPage.dopt' },
  { table: 0, row: 4, cell: 3, label: 'DOTR:', value: 'coverPage.dotr' },
  { table: 0, row: 5, cell: 1, label: 'NOD Date:', value: 'coverPage.nodDate' },
  { table: 0, row: 5, cell: 3, label: 'NOIT Date:', value: 'coverPage.noitDate' },
  { table: 0, row: 6, cell: 1, label: 'BPD (Bankruptcy):', value: 'coverPage.bpd' },
  { table: 0, row: 6, cell: 3, label: 'DOBF:', value: 'coverPage.dobf' },
  { table: 0, row: 7, cell: 1, label: 'Employer Status: (shell pre-prints "Ongoing")', value: 'planMetadata.employerStatus' },
  { table: 0, row: 7, cell: 4, label: 'Facility Closing Date:', value: 'coverPage.facilityClosingDate' },
  { table: 0, row: 8, cell: 1, label: 'Successor Plan: (shell pre-prints "Yes/No")', value: 'planMetadata.successorPlan' },
  { table: 0, row: 9, cell: 1, label: 'Plan Assets:', value: 'planMetadata.planAssets ($ with thousands separators)' },
  { table: 0, row: 9, cell: 3, label: 'SPARR:', value: 'planMetadata.sparr (%)' },
  { table: 0, row: 10, cell: 1, label: 'Funding Status*:', value: 'planMetadata.fundingStatus' },
  /* Rates table (table 1). The lump-sum label column spans all 3 rows
     (vMerge) and the annuity label likewise; the annuity value cells are
     row 0 (own cell) and row 1 (merged over rows 1-2) — row 2 cell 3 is a
     vMerge continuation and is never written. */
  { table: 1, row: 0, cell: 1, label: 'PBGC Lump Sum Rates: (segment 1)', value: 'lumpSumSegmentText(segments, 0) or "Immediate Rate: " + rateText(immediate)' },
  { table: 1, row: 1, cell: 1, label: 'PBGC Lump Sum Rates: (segment 2)', value: 'lumpSumSegmentText(segments, 1) or "Deferral Rate: " + rateText(deferral)' },
  { table: 1, row: 2, cell: 1, label: 'PBGC Lump Sum Rates: (segment 3)', value: 'lumpSumSegmentText(segments, 2) or "" (legacy single rates have no third row)' },
  { table: 1, row: 0, cell: 3, label: 'PBGC Annuity Rates: (schedule 1)', value: 'annuityScheduleText(schedule, 0) or rateText(annuity)' },
  { table: 1, row: 1, cell: 3, label: 'PBGC Annuity Rates: (schedule 2, merged over rows 1-2)', value: 'annuityScheduleText(schedule, 1) or "" (legacy single rate has no second row)' },
  /* Provisions table (table 2), rows 0-7. Rows 8-77: provisionRowCellMap. */
  { table: 2, row: 0, cell: 0, label: 'Plan Provisions (header, gridSpan 4)', value: '— label, untouched —' },
  { table: 2, row: 1, cell: '1-3', label: 'Effective Date: / Phase-In:', value: 'documentColumns[k].effectiveDate + formatPhaseIn(col), appended after the shell labels' },
  { table: 2, row: 2, cell: '1-3', label: 'Adoption Date:', value: 'adoptionDateForDoc(data, docIndex)' },
  { table: 2, row: 3, cell: '1-3', label: '(blank row)', value: '— untouched —' },
  { table: 2, row: 4, cell: '1-3', label: '(blank row; "**" in cols 2-3)', value: '— untouched —' },
  { table: 2, row: 5, cell: '1-3', label: 'Plan Anniversary:', value: 'provisions.planAnniversary per document (formatProvisionCellForDoc)' },
  { table: 2, row: 6, cell: '1-3', label: 'Image Viewer Document Number(s):', value: 'documentColumns[k].imageViewerDocumentNumbers joined ", "' },
  { table: 2, row: 7, cell: '1-3', label: '(blank row)', value: '— untouched —' },
  /* Body paragraph after the rates table (not a table cell). */
  { table: -1, row: -1, cell: -1, label: 'Effective Date of Original Plan: (body paragraph)', value: 'originalPlanEffectiveDateForDoc(data) — planMetadata.originalPlanEffectiveDate only; blank when unknown, never documentColumns[0].effectiveDate' },
];

/** Map entries for provisions-table rows 8-77, from PROVISION_ROWS. */
function provisionRowCellMap(provisionRows) {
  var out = [];
  (provisionRows || []).forEach(function (pr, i) {
    if (i < 8 || !pr || !pr.field) return;
    out.push({ table: 2, row: i, cell: '1-3', label: pr.label, value: 'provisions.' + pr.field + ' per document (formatProvisionCellForDoc)' });
  });
  return out;
}

/** The full cell map: the constant above plus rows 8-77. */
function templateCellMap(provisionRows) {
  return TEMPLATE_CELL_MAP.concat(provisionRowCellMap(provisionRows));
}

/* ---------------- phase-in ---------------- */

/** Phase-in text for one document column (v1.2.0): amount first, then
 * percent, joined with "/"; the note is an extra line after it.
 * "$80/80%", "80%", "$80", "" — never a guessed value. */
function formatPhaseIn(col) {
  if (!col) return '';
  var amount = (col.phaseInAmount === null || col.phaseInAmount === undefined) ? null : col.phaseInAmount;
  var percent = (col.phaseInPercent === null || col.phaseInPercent === undefined) ? null : col.phaseInPercent;
  var amtStr = amount !== null ? ('$' + Number(amount).toLocaleString('en-US')) : '';
  var pctStr = percent !== null ? (percent + '%') : '';
  var first = (amtStr && pctStr) ? amtStr + '/' + pctStr : (amtStr || pctStr);
  var lines = [];
  if (first) lines.push(first);
  if (col.phaseInNote !== null && col.phaseInNote !== undefined && String(col.phaseInNote).trim() !== '') lines.push(String(col.phaseInNote));
  return lines.join('\n');
}

/* ---------------- adoption date ---------------- */

/** One authoritative adoption date per document (OPEN_ITEMS.md §14):
 * the document column first; else the reviewed adoptionDate provision
 * answer for that document, when it is present; else null (unknown —
 * never a made-up date, never the effective date substituted). */
function adoptionDateForDoc(data, docIndex) {
  var cols = (data && Array.isArray(data.documentColumns)) ? data.documentColumns : [];
  var col = cols[docIndex];
  if (col && col.adoptionDate !== null && col.adoptionDate !== undefined && col.adoptionDate !== '') return col.adoptionDate;
  var ans = data && data.provisions && data.provisions.adoptionDate;
  var list = Array.isArray(ans) ? ans : (ans && typeof ans === 'object' ? [ans] : []);
  var a = list[docIndex];
  if (a && a.status === 'present' && a.value !== null && a.value !== undefined && a.value !== '') return a.value;
  return null;
}

/* ---------------- original-plan effective date ---------------- */

/** The effective date of the ORIGINAL plan (v1.5.0, P0-5): read ONLY
 * from planMetadata.originalPlanEffectiveDate. The original plan's
 * effective date can precede the oldest summarized document, so it
 * is NEVER filled from documentColumns[0].effectiveDate — not even
 * as a fallback. Null means unknown, and the shell's "Effective Date
 * of Original Plan" row is left blank. A value that equals D1's
 * effective date is valid only because D1 was independently
 * established as the original plan, recorded in
 * planMetadata.originalPlanEffectiveDateSource. */
function originalPlanEffectiveDateForDoc(data) {
  var pm = (data && data.planMetadata) || null;
  var v = pm ? pm.originalPlanEffectiveDate : null;
  if (v === null || v === undefined || v === '') return null;
  return v;
}

/* ---------------- minor-amendment footnotes (v0.11.0, P1) ---------------- */

/** Footnote text for one minor amendment entry (rendering only — the
 * classification that put the document in the footnote list lives in
 * ordering.js; this function only turns the entry's own fields into
 * text. A missing summary is stated, never invented. */
function minorAmendmentFootnoteText(entry) {
  if (!entry) return '';
  var parts = ['Minor amendment: ' + (entry.documentName || 'Unnamed document')];
  if (entry.effectiveDate) parts.push('effective ' + entry.effectiveDate);
  if (entry.adoptionDate) parts.push('adopted ' + entry.adoptionDate);
  var text = parts.join(', ') + '.';
  if (entry.minorChangeSummary && String(entry.minorChangeSummary).trim() !== '') {
    text += ' ' + String(entry.minorChangeSummary).trim();
  } else {
    text += ' No summary of the change recorded.';
  }
  if (entry.imageViewerDocumentNumbers && entry.imageViewerDocumentNumbers.length) {
    text += ' (Image Viewer: ' + entry.imageViewerDocumentNumbers.join(', ') + ')';
  }
  return text;
}

/** The footnote list for this fill: deps.footnoteDocuments first
 * (the app passes state.reconciliation.footnoteDocuments), else
 * data.footnoteDocuments, else none. Never computed here. */
function footnoteDocumentsFor(data, deps) {
  if (deps && Array.isArray(deps.footnoteDocuments)) return deps.footnoteDocuments;
  if (data && Array.isArray(data.footnoteDocuments)) return data.footnoteDocuments;
  return [];
}

/** The data to fill, with footnote-only documents removed from the
 * columns (matched by document name — the stable key, since ordering
 * indices refer to the pre-reorder input order). Provision answers
 * and same-marks are remapped to the kept columns, so a governing
 * provision keeps its own value and citation in its own column and
 * no column shifts. Returns { data, sameMarks, removed } — with no
 * footnotes the input is returned unchanged. */
function effectiveFillData(data, footnoteDocuments, sameMarks) {
  if (!footnoteDocuments || !footnoteDocuments.length) return { data: data, sameMarks: sameMarks || {}, removed: [] };
  var names = {};
  footnoteDocuments.forEach(function (f) { if (f && f.documentName) names[String(f.documentName)] = true; });
  var cols = data.documentColumns || [];
  var keep = [];
  var removed = [];
  cols.forEach(function (c, i) {
    if (c && names[String(c.documentName)]) removed.push(i);
    else keep.push(i);
  });
  if (!keep.length) throw new Error('template fill: every document is a footnote-only minor amendment — no column to fill.');
  var effCols = keep.map(function (i) { return cols[i]; });
  var effProvisions = {};
  Object.keys(data.provisions || {}).forEach(function (field) {
    var list = data.provisions[field];
    effProvisions[field] = Array.isArray(list) ? keep.map(function (i) { return list[i]; }) : list;
  });
  var effSame = {};
  Object.keys(sameMarks || {}).forEach(function (key) {
    var at = key.lastIndexOf(':');
    if (at < 0) return;
    var orig = parseInt(key.slice(at + 1), 10);
    var pos = keep.indexOf(orig);
    if (pos >= 0) effSame[key.slice(0, at) + ':' + pos] = sameMarks[key];
  });
  var eff = {};
  Object.keys(data || {}).forEach(function (k) { eff[k] = data[k]; });
  eff.documentColumns = effCols;
  eff.provisions = effProvisions;
  return { data: eff, sameMarks: effSame, removed: removed };
}

/* ---------------- small XML helpers (string surgery) ----------------
   document.xml is edited as a string: only the designated cells change,
   everything else in the part stays byte-identical. Tags never nest
   inside themselves here (w:tbl holds no nested w:tbl, w:tr no nested
   w:tr, w:tc no nested w:tc, w:p no nested w:p, w:r no nested w:r), so
   tfSplitBalanced can split them by depth-counting one tag at a time. */

/** XML 1.0 allows only tab, LF, CR, #x20-#xD7FF, #xE000-#xFFFD,
 * #x10000-#x10FFFF in content. Values from plan documents and JSON
 * imports can carry invisible C0 controls and U+FFFE/U+FFFF; written
 * raw they make word/document.xml not well-formed and Word refuses
 * the file (v0.11.4-rc.4, R1). Strip them before any XML text is
 * written: vertical tab and form feed become a space (they separate
 * words); other C0 controls (except tab, LF, CR) and U+FFFE/U+FFFF
 * are removed. */
function tfStripXmlIllegalChars(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/[\u000B\u000C]/g, ' ')
    .replace(/[\u0000-\u0008\u000E-\u001F\uFFFE\uFFFF]/g, '');
}
/** True when the strip rule would change v (null/undefined never change). */
function tfStripChanged(v) {
  if (v === null || v === undefined) return false;
  return tfStripXmlIllegalChars(v) !== String(v);
}
/** Final guard: every XML text writer in the fill goes through here,
 * so imported JSON is safe too. Escapes & < > after stripping. */
function tfEscXml(s) {
  return tfStripXmlIllegalChars(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function tfUnescXml(s) {
  return String(s)
    .replace(/&#(\d+);/g, function (_, d) { return String.fromCharCode(parseInt(d, 10)); })
    .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); })
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Top-level segments <tag ...>...</tag> in xml, with start/end offsets.
 * Throws on unbalanced tags. Self-closing <tag .../> neither opens nor
 * closes. A tag name only matches whole: <w:p> never matches <w:pPr>. */
function tfSplitBalanced(xml, tag) {
  var re = new RegExp('<(/?)' + tag + '(\\s[^>]*?)?(/?)>', 'g');
  var out = [], depth = 0, start = -1, m;
  while ((m = re.exec(xml)) !== null) {
    var isClose = m[1] === '/';
    var selfClose = m[3] === '/';
    if (selfClose) continue;
    if (!isClose) {
      if (depth === 0) start = m.index;
      depth++;
    } else {
      depth--;
      if (depth < 0) throw new Error('template fill: unbalanced </' + tag + '> in the shell.');
      if (depth === 0) out.push({ start: start, end: m.index + m[0].length, xml: xml.slice(start, m.index + m[0].length) });
    }
  }
  if (depth !== 0) throw new Error('template fill: unbalanced <' + tag + '> in the shell.');
  return out;
}

/** Visible text of an XML fragment: all w:t runs, w:tab as tab, w:br as newline. */
function tfCellText(xml) {
  var out = [], re = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g, m;
  while ((m = re.exec(xml)) !== null) {
    if (m[1] !== undefined) out.push(tfUnescXml(m[1]));
    else if (m[0].indexOf('w:tab') >= 0) out.push('\t');
    else out.push('\n');
  }
  return out.join('');
}

/** The <w:rPr>...</w:rPr> of a run, or '' when the run has none. */
function tfRunRpr(runXml) {
  var m = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(runXml);
  return m ? m[0] : '';
}
/** The <w:rPr>...</w:rPr> inside a paragraph's pPr, or '' when none. */
function tfParaRpr(paraXml) {
  var ppr = tfParaPpr(paraXml);
  if (!ppr) return '';
  var m = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(ppr);
  return m ? m[0] : '';
}
/** The <w:pPr>...</w:pPr> of a paragraph, or '' when the paragraph has none. */
function tfParaPpr(paraXml) {
  var m = /<w:pPr>[\s\S]*?<\/w:pPr>/.exec(paraXml);
  return m ? m[0] : '';
}
/** Text of the first w:t in a run ('' when the run has no text run). */
function tfRunText(runXml) {
  var m = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/.exec(runXml);
  return m ? tfUnescXml(m[1]) : '';
}
/** A run with its first w:t set to text (keeps the run's rPr). When the
 * run has no w:t, one is inserted after its rPr (or its opening tag). */
function tfSetRunText(runXml, text) {
  var t = '<w:t xml:space="preserve">' + tfEscXml(text) + '</w:t>';
  var m = /<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/.exec(runXml);
  if (m) return runXml.slice(0, m.index) + t + runXml.slice(m.index + m[0].length);
  var rpr = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(runXml);
  if (rpr) {
    var at = rpr.index + rpr[0].length;
    return runXml.slice(0, at) + t + runXml.slice(at);
  }
  var openEnd = runXml.indexOf('>');
  return runXml.slice(0, openEnd + 1) + t + runXml.slice(openEnd + 1);
}
/** Drop w14:paraId / w14:textId attributes (clones must not duplicate ids). */
function tfStripParaIds(xml) {
  return xml.replace(/ w14:paraId="[^"]*"/g, '').replace(/ w14:textId="[^"]*"/g, '');
}
/** A paragraph rebuilt from a template paragraph: same opening tag and
 * pPr, the given runs, nothing else. stripIds drops the para ids
 * (for cloned paragraphs — lines 2+ and continuation headings). */
function tfParaWithRuns(template, runs, stripIds) {
  var openEnd = template.indexOf('>');
  var open = template.slice(0, openEnd + 1);
  if (stripIds) open = tfStripParaIds(open);
  return open + tfParaPpr(template) + runs.join('') + '</w:p>';
}
/** The template paragraph emptied (same opening tag and pPr, no runs). */
function tfEmptyPara(template) {
  var openEnd = template.indexOf('>');
  return template.slice(0, openEnd + 1) + tfParaPpr(template) + '</w:p>';
}
/** Replace every paragraph in a cell with newParas (tcPr is kept). */
function tfReplaceParas(cellXml, newParas) {
  var first = cellXml.indexOf('<w:p');
  var last = cellXml.lastIndexOf('</w:p>');
  if (first < 0 || last < 0) throw new Error('template fill: cell has no paragraph — unexpected shell shape.');
  return cellXml.slice(0, first) + newParas.join('') + cellXml.slice(last + '</w:p>'.length);
}

/** Write lines into a cell: the first paragraph is the template; line 1
 * keeps its run properties, lines 2+ clone it (pPr included, ids
 * stripped). An empty value clears the cell to one empty paragraph. */
function tfSetCellLines(cellXml, lines) {
  var paras = tfSplitBalanced(cellXml, 'w:p');
  if (!paras.length) throw new Error('template fill: cell has no paragraph — unexpected shell shape.');
  var template = paras[0].xml;
  var runs = tfSplitBalanced(template, 'w:r');
  var rpr = runs.length ? tfRunRpr(runs[0].xml) : tfParaRpr(template);
  var out = lines.map(function (line, i) {
    if (line === '') return tfEmptyPara(template);
    var run = '<w:r>' + rpr + '<w:t xml:space="preserve">' + tfEscXml(line) + '</w:t></w:r>';
    return tfParaWithRuns(template, [run], i > 0);
  });
  return tfReplaceParas(cellXml, out);
}

/** Fill an Effective Date / Phase-In cell (provisions row 1): the shell
 * cell has two paragraphs, "Effective Date: " and "Phase-In:" — the
 * values are appended after the labels in the labels' own runs, and a
 * phase-in note becomes a further paragraph cloned from the Phase-In
 * paragraph. The labels themselves are never replaced. */
function tfFillEffectiveCell(cellXml, col) {
  var paras = tfSplitBalanced(cellXml, 'w:p');
  if (paras.length < 2) throw new Error('template fill: Effective Date cell must have 2 paragraphs (Effective Date: / Phase-In:) — wrong shell?');
  var p0 = tfSplitBalanced(paras[0].xml, 'w:r');
  var p1 = tfSplitBalanced(paras[1].xml, 'w:r');
  if (!p0.length || !p1.length) throw new Error('template fill: Effective Date cell paragraphs must each have a run — wrong shell?');
  if (tfRunText(p0[0].xml).indexOf('Effective Date:') !== 0) throw new Error('template fill: Effective Date cell first paragraph is not the Effective Date label — wrong shell?');
  if (tfRunText(p1[0].xml).indexOf('Phase-In:') !== 0) throw new Error('template fill: Effective Date cell second paragraph is not the Phase-In label — wrong shell?');
  var date = (col && col.effectiveDate) ? String(col.effectiveDate) : '';
  var phaseLines = formatPhaseIn(col).split('\n');
  var newP0 = tfParaWithRuns(paras[0].xml, [tfSetRunText(p0[0].xml, 'Effective Date: ' + date)]);
  var newP1 = tfParaWithRuns(paras[1].xml, [tfSetRunText(p1[0].xml, 'Phase-In: ' + phaseLines[0])]);
  var extra = [];
  for (var i = 1; i < phaseLines.length; i++) {
    extra.push(tfParaWithRuns(paras[1].xml,
      ['<w:r>' + tfRunRpr(p1[0].xml) + '<w:t xml:space="preserve">' + tfEscXml(phaseLines[i]) + '</w:t></w:r>'], true));
  }
  return tfReplaceParas(cellXml, [newP0, newP1].concat(extra));
}

/** Fill the "Effective Date of Original Plan:" body paragraph: the date
 * is appended after the shell label in the label's own run. */
function tfFillOriginalPlanPara(paraXml, date) {
  var runs = tfSplitBalanced(paraXml, 'w:r');
  if (!runs.length) throw new Error('template fill: "Effective Date of Original Plan:" paragraph has no run — wrong shell?');
  if (tfRunText(runs[0].xml).indexOf('Effective Date of Original Plan:') !== 0) throw new Error('template fill: paragraph is not the Effective Date of Original Plan label — wrong shell?');
  return tfParaWithRuns(paraXml, [tfSetRunText(runs[0].xml, 'Effective Date of Original Plan: ' + (date || ''))]);
}

/** Continuation heading before a cloned provisions table: a clone of the
 * shell's own "Plan Summary" title paragraph (Heading 1 style), with
 * the block's document range as its text. No style is invented. */
function tfContinuationHeading(titleParaXml, firstDoc, lastDoc) {
  var runs = tfSplitBalanced(titleParaXml, 'w:r');
  if (!runs.length) throw new Error('template fill: title paragraph has no run — wrong shell?');
  return tfParaWithRuns(titleParaXml,
    [tfSetRunText(runs[0].xml, 'Plan Provisions (continued) — Documents ' + firstDoc + '–' + lastDoc)], true);
}

/** gridSpan of a cell (1 when the cell has no gridSpan). */
function tfGridSpan(cellXml) {
  var m = /<w:gridSpan[^>]*w:val="(\d+)"/.exec(cellXml);
  return m ? parseInt(m[1], 10) : 1;
}
/** A table as rows of cell XML strings. */
function tfTableCells(tableXml) {
  return tfSplitBalanced(tableXml, 'w:tr').map(function (row) {
    return tfSplitBalanced(row.xml, 'w:tc').map(function (c) { return c.xml; });
  });
}
/** Replace cells in a table: edits are {row, cell, text} with text the
 * new cell XML. Applied last-to-first so offsets stay valid. */
function tfReplaceCells(tableXml, edits) {
  var rows = tfSplitBalanced(tableXml, 'w:tr');
  var cellEdits = [];
  edits.forEach(function (e) {
    var row = rows[e.row];
    if (!row) throw new Error('template fill: no row ' + e.row + ' — wrong shell?');
    var cells = tfSplitBalanced(row.xml, 'w:tc');
    var cell = cells[e.cell];
    if (!cell) throw new Error('template fill: no cell ' + e.cell + ' in row ' + e.row + ' — wrong shell?');
    cellEdits.push({ start: row.start + cell.start, end: row.start + cell.end, text: e.text });
  });
  cellEdits.sort(function (a, b) { return b.start - a.start; });
  var out = tableXml;
  cellEdits.forEach(function (e) { out = out.slice(0, e.start) + e.text + out.slice(e.end); });
  return out;
}

/* ---------------- the fill ---------------- */

function tfFmt(v) { return (v === null || v === undefined || v === '') ? '' : String(v); }
function tfMoney(v) { return (v === null || v === undefined) ? '' : '$' + Number(v).toLocaleString('en-US'); }

function tfNeed(deps, name) {
  var fn = deps && deps[name];
  if (typeof fn !== 'function') throw new Error('template fill: missing helper "' + name + '" — pass it in deps.');
  return fn;
}

/** Guard: the shell must be 3 tables, 11/3/78 rows, 5/4/4 grid columns
 * per row, with the anchor labels the mapping relies on. Anything else
 * is the wrong shell — refuse, no file. */
function tfCheckShape(tables) {
  if (tables.length !== 3) throw new Error('template fill: shell must have exactly 3 tables (header, rates, provisions) — found ' + tables.length + '. Wrong shell?');
  var wantRows = [11, 3, 78], wantCols = [5, 4, 4];
  tables.forEach(function (t, ti) {
    var rows = tfTableCells(t.xml);
    if (rows.length !== wantRows[ti]) throw new Error('template fill: table ' + ti + ' must have ' + wantRows[ti] + ' rows — found ' + rows.length + '. Wrong shell?');
    rows.forEach(function (cells, ri) {
      var grid = 0;
      cells.forEach(function (c) { grid += tfGridSpan(c); });
      if (grid !== wantCols[ti]) throw new Error('template fill: table ' + ti + ' row ' + ri + ' must span ' + wantCols[ti] + ' grid columns — found ' + grid + '. Wrong shell?');
    });
  });
  function label(ti, ri, ci, want) {
    var cells = tfTableCells(tables[ti].xml);
    var got = tfCellText(cells[ri][ci]);
    if (got !== want) throw new Error('template fill: table ' + ti + ' row ' + ri + ' cell ' + ci + ' must read "' + want + '" — found "' + got + '". Wrong shell?');
  }
  label(0, 0, 0, 'Plan Name:');
  label(0, 1, 0, 'Case Number:');
  label(0, 1, 2, 'Case Processing Section:');
  label(0, 7, 0, 'Employer Status:');
  label(0, 7, 3, 'Facility Closing Date:');
  label(0, 10, 0, 'Funding Status*:');
  label(1, 0, 0, 'PBGC Lump Sum Rates:');
  label(1, 0, 2, 'PBGC Annuity Rates:');
  label(2, 0, 0, 'Plan Provisions');
  label(2, 2, 0, 'Adoption Date:');
  label(2, 5, 0, 'Plan Anniversary:');
  label(2, 6, 0, 'Image Viewer Document Number(s):');
  var r1 = tfTableCells(tables[2].xml)[1];
  var r1text = tfCellText(r1[1]);
  if (r1text.indexOf('Effective Date:') !== 0 || r1text.indexOf('Phase-In:') < 0) {
    throw new Error('template fill: provisions row 1 must read "Effective Date: / Phase-In:" — found "' + r1text + '". Wrong shell?');
  }
}

/** One lump-sum cell: segment strings when the calculator round-trip
 * filled them, else the legacy Immediate / Deferral lines (with their
 * labels — copy B dropped them from the shell). A rate without
 * provenance renders CALCULATED, never a number. */
function tfLump(h, c, prov, i) {
  var hasSeg = Array.isArray(c.pbgcLumpSumSegments) && c.pbgcLumpSumSegments.length > 0;
  if (hasSeg) return h.lumpSumSegmentText(c.pbgcLumpSumSegments, i, prov);
  if (i === 0) return 'Immediate Rate: ' + h.rateText(c.pbgcLumpSumImmediateRate, prov, 'PPALSRATE');
  if (i === 1) return 'Deferral Rate: ' + h.rateText(c.pbgcLumpSumDeferralRate, prov, 'PPALSRATE');
  return '';
}
/** One annuity cell: schedule strings when present, else the legacy
 * single annuity rate (row 0 only — a second row has no legacy value). */
function tfAnnu(h, c, prov, i) {
  var hasAnn = Array.isArray(c.pbgcAnnuitySchedule) && c.pbgcAnnuitySchedule.length > 0;
  if (hasAnn) return h.annuityScheduleText(c.pbgcAnnuitySchedule, i, prov);
  if (i === 0) return h.rateText(c.pbgcAnnuityRate, prov, 'RATETIER');
  return '';
}

function fillHeaderTable(tableXml, data, h) {
  var cells = tfTableCells(tableXml);
  var m = data.planMetadata, c = data.coverPage;
  function set(row, cell, value, field) {
    if (field && tfStripChanged(value)) h.noteStripped(field, null);
    return { row: row, cell: cell, text: tfSetCellLines(cells[row][cell], [value]) };
  }
  var edits = [
    set(0, 1, h.headerPlanNameCell(m.planName, m.planNumber), 'planName'),
    set(1, 1, tfFmt(m.caseNumber), 'caseNumber'),
    set(1, 3, tfFmt(m.caseProcessingSection), 'caseProcessingSection'),
    set(2, 1, tfFmt(m.actuary), 'actuary'),
    set(3, 1, tfFmt(m.auditor), 'auditor'),
    set(4, 1, tfFmt(c.dopt), 'dopt'),
    set(4, 3, tfFmt(c.dotr), 'dotr'),
    set(5, 1, tfFmt(c.nodDate), 'nodDate'),
    set(5, 3, tfFmt(c.noitDate), 'noitDate'),
    set(6, 1, tfFmt(c.bpd), 'bpd'),
    set(6, 3, tfFmt(c.dobf), 'dobf'),
    /* Row 7 cell 1 overwrites the shell's pre-printed "Ongoing"; an
       unknown employer status clears it — never claim "Ongoing"
       without evidence. Cell 2 ("Yes/No") has no R5 field: untouched. */
    set(7, 1, tfFmt(m.employerStatus), 'employerStatus'),
    set(7, 4, tfFmt(c.facilityClosingDate), 'facilityClosingDate'),
    /* Row 8 cell 1 overwrites the shell's "Yes/No" prompt. */
    set(8, 1, tfFmt(m.successorPlan), 'successorPlan'),
    set(9, 1, tfMoney(m.planAssets), 'planAssets'),
    set(9, 3, (m.sparr === null || m.sparr === undefined) ? '' : m.sparr + '%', 'sparr'),
    set(10, 1, tfFmt(m.fundingStatus), 'fundingStatus'),
  ];
  return tfReplaceCells(tableXml, edits);
}

function fillRatesTable(tableXml, data, h) {
  var cells = tfTableCells(tableXml);
  var c = data.coverPage, prov = c.rateProvenance || null;
  function set(row, cell, value, field) {
    if (field && tfStripChanged(value)) h.noteStripped(field, null);
    return { row: row, cell: cell, text: tfSetCellLines(cells[row][cell], [value]) };
  }
  /* Row 2 cell 3 is a vMerge continuation of row 1 cell 3: never written. */
  var edits = [
    set(0, 1, tfLump(h, c, prov, 0), 'lumpSumSegment1'),
    set(1, 1, tfLump(h, c, prov, 1), 'lumpSumSegment2'),
    set(2, 1, tfLump(h, c, prov, 2), 'lumpSumSegment3'),
    set(0, 3, tfAnnu(h, c, prov, 0), 'annuitySchedule1'),
    set(1, 3, tfAnnu(h, c, prov, 1), 'annuitySchedule2'),
  ];
  return tfReplaceCells(tableXml, edits);
}

/** Fill one provisions table for one block of documents (blockStart is
 * the first document index of the block: 0, 3, 6, ...). Columns past
 * the block's documents are cleared to empty, never "— missing —":
 * there is no document in that column. */
function fillProvisionsTable(tableXml, data, h, blockStart, sameMarks) {
  var cells = tfTableCells(tableXml);
  var cols = data.documentColumns;
  var edits = [];
  function hasDoc(k) { return blockStart + k < cols.length; }
  function set(row, k, lines, field, di) {
    if (field) {
      for (var li = 0; li < lines.length; li++) {
        if (tfStripChanged(lines[li])) { h.noteStripped(field, di); break; }
      }
    }
    edits.push({ row: row, cell: 1 + k, text: tfSetCellLines(cells[row][1 + k], lines) });
  }
  for (var k = 0; k < 3; k++) {
    var di = blockStart + k;
    if (!hasDoc(k)) {
      set(1, k, ['']);
      set(2, k, ['']);
      set(5, k, ['']);
      set(6, k, ['']);
    } else {
      var col = cols[di];
      if (tfStripChanged(col.effectiveDate)) h.noteStripped('effectiveDate', di);
      if (tfStripChanged(formatPhaseIn(col))) h.noteStripped('phaseIn', di);
      edits.push({ row: 1, cell: 1 + k, text: tfFillEffectiveCell(cells[1][1 + k], col) });
      var adop = adoptionDateForDoc(data, di);
      set(2, k, [adop === null || adop === undefined ? '' : String(adop)], 'adoptionDate', di);
      set(5, k, h.provisionCellForDoc(data.provisions.planAnniversary, di, cols, sameMarks['planAnniversary:' + di] === true).split('\n'), 'planAnniversary', di);
      set(6, k, [(col.imageViewerDocumentNumbers || []).join(', ')], 'imageViewerDocumentNumbers', di);
    }
  }
  (h.provisionRows || []).forEach(function (pr, i) {
    if (i < 8 || !pr || !pr.field) return;
    for (var k2 = 0; k2 < 3; k2++) {
      var di2 = blockStart + k2;
      if (di2 >= cols.length) {
        edits.push({ row: i, cell: 1 + k2, text: tfSetCellLines(cells[i][1 + k2], ['']) });
        continue;
      }
      var text = h.provisionCellForDoc(data.provisions[pr.field], di2, cols, sameMarks[pr.field + ':' + di2] === true);
      if (tfStripChanged(text)) h.noteStripped(pr.field, di2);
      edits.push({ row: i, cell: 1 + k2, text: tfSetCellLines(cells[i][1 + k2], String(text).split('\n')) });
    }
  });
  return tfReplaceCells(tableXml, edits);
}

/** Fill word/document.xml: header, rates, one provisions table per block
 * of 3 documents, and the Effective Date of Original Plan paragraph.
 * The shell's own text is the document — the extra paragraphs the old
 * from-scratch generator added (standalone "Plan Summary" title,
 * "Plan Provisions — Documents N–M" headings, provenance lines,
 * "Generated by..." footer) are gone: the shell already has its title,
 * and provenance lives in the audit log. */
function fillDocumentXml(docXml, data, deps, sameMarks) {
  /* Notes for values the tfEscXml guard cleaned (v0.11.4-rc.4, R1):
     when deps.fillNotes is an array, one note per field+document is
     recorded — never a blocker, never a second note for the same cell.
     The app shows these with the generated document; the fill itself
     is never blocked by them. */
  var fillNotes = (deps && Array.isArray(deps.fillNotes)) ? deps.fillNotes : null;
  var strippedNoted = {};
  function noteStripped(field, docIndex) {
    if (!fillNotes) return;
    var key = field + ':' + (docIndex === null || docIndex === undefined ? '' : docIndex);
    if (strippedNoted[key]) return;
    strippedNoted[key] = true;
    fillNotes.push({ field: field, docIndex: (docIndex === null || docIndex === undefined ? null : docIndex), note: 'invisible control characters removed' });
  }
  var h = {
    headerPlanNameCell: tfNeed(deps, 'headerPlanNameCell'),
    lumpSumSegmentText: tfNeed(deps, 'lumpSumSegmentText'),
    annuityScheduleText: tfNeed(deps, 'annuityScheduleText'),
    rateText: tfNeed(deps, 'rateText'),
    provisionCellForDoc: tfNeed(deps, 'provisionCellForDoc'),
    blockDocuments: tfNeed(deps, 'blockDocuments'),
    provisionRows: (deps && Array.isArray(deps.provisionRows)) ? deps.provisionRows : null,
    noteStripped: noteStripped,
  };
  if (!h.provisionRows) throw new Error('template fill: missing helper "provisionRows" — pass PROVISION_ROWS in deps.');
  sameMarks = sameMarks || {};
  /* Footnote-only minor amendments (v0.11.0, P1): the ordering list
     decides which documents are footnotes; this fill drops them from
     the columns and renders their footnotes instead. Governing
     provisions keep their columns, values, and citations. */
  var footnotes = footnoteDocumentsFor(data, deps);
  var eff = effectiveFillData(data, footnotes, sameMarks);
  data = eff.data;
  sameMarks = eff.sameMarks;
  var cols = data && data.documentColumns;
  if (!Array.isArray(cols) || !cols.length) throw new Error('template fill: no document columns — nothing to fill.');
  var tables = tfSplitBalanced(docXml, 'w:tbl');
  tfCheckShape(tables);
  /* Body-level paragraphs: w:p spans outside the three tables. */
  var paras = tfSplitBalanced(docXml, 'w:p').filter(function (p) {
    return !tables.some(function (t) { return p.start >= t.start && p.end <= t.end; });
  });
  var origPara = null;
  var historyPara = null;
  for (var i = 0; i < paras.length; i++) {
    if (tfCellText(paras[i].xml).indexOf('Effective Date of Original Plan:') === 0) { origPara = paras[i]; }
    if (tfCellText(paras[i].xml).indexOf('Other relevant history of the plan could be placed here.') === 0) { historyPara = paras[i]; }
  }
  if (!origPara) throw new Error('template fill: "Effective Date of Original Plan:" paragraph not found — wrong shell?');
  if (footnotes.length && !historyPara) throw new Error('template fill: minor-amendment footnotes need the "Other relevant history" paragraph — wrong shell?');
  var titlePara = paras[0];
  if (!titlePara || tfCellText(titlePara.xml) !== 'Plan Summary') throw new Error('template fill: title paragraph "Plan Summary" not found — wrong shell?');
  var blocks = h.blockDocuments(cols);
  var edits = [];
  edits.push({ start: tables[0].start, end: tables[0].end, text: fillHeaderTable(tables[0].xml, data, h), order: 0 });
  edits.push({ start: tables[1].start, end: tables[1].end, text: fillRatesTable(tables[1].xml, data, h), order: 0 });
  edits.push({ start: tables[2].start, end: tables[2].end, text: fillProvisionsTable(tables[2].xml, data, h, 0, sameMarks), order: 0 });
  var origDate = originalPlanEffectiveDateForDoc(data);
  if (tfStripChanged(origDate)) noteStripped('originalPlanEffectiveDate', null);
  edits.push({ start: origPara.start, end: origPara.end, text: tfFillOriginalPlanPara(origPara.xml, origDate), order: 0 });
  if (footnotes.length) {
    var footnoteParas = footnotes.map(function (f, n) {
      var runs = tfSplitBalanced(historyPara.xml, 'w:r');
      if (!runs.length) throw new Error('template fill: history paragraph has no run — wrong shell?');
      var fnText = 'Footnote ' + (n + 1) + ' — ' + minorAmendmentFootnoteText(f);
      if (tfStripChanged(fnText)) noteStripped('minorAmendmentFootnote', n);
      return tfParaWithRuns(historyPara.xml,
        [tfSetRunText(runs[0].xml, fnText)], true);
    }).join('');
    edits.push({ start: historyPara.end, end: historyPara.end, text: footnoteParas, order: 0 });
  }
  for (var b = 1; b < blocks.length; b++) {
    var blockStart = b * 3;
    var cloneXml = tfStripParaIds(fillProvisionsTable(tables[2].xml, data, h, blockStart, sameMarks));
    var first = blockStart + 1, last = blockStart + blocks[b].documents.length;
    edits.push({ start: tables[2].end, end: tables[2].end, text: tfContinuationHeading(titlePara.xml, first, last) + cloneXml, order: -b });
  }
  /* Apply last-to-first, so earlier offsets stay valid; inserts at the
     same offset apply in reverse block order, so block 1 lands first. */
  edits.sort(function (a, b) { return (b.start - a.start) || (a.order - b.order); });
  var out = docXml;
  edits.forEach(function (e) { out = out.slice(0, e.start) + e.text + out.slice(e.end); });
  return out;
}

/** Fill the shell with R5 data and return the finished .docx bytes.
 * Every other ZIP part is copied byte-identical, in the shell's own
 * part order. Throws (no file) on a wrong shell or missing dep. */
function fillTemplate(shellBytes, data, deps, sameMarks) {
  var readZip = (deps && deps.readZip) ||
    (typeof globalThis !== 'undefined' && globalThis.R5Extract && globalThis.R5Extract.readZip) || null;
  var buildZip = (deps && deps.buildZip) || null;
  if (typeof readZip !== 'function') throw new Error('template fill: no ZIP reader — pass {readZip} (R5Extract.readZip).');
  if (typeof buildZip !== 'function') throw new Error('template fill: no ZIP writer — pass {buildZip} (the app\'s buildZip).');
  var entries = readZip(shellBytes);
  var docXmlBytes = entries['word/document.xml'];
  if (!docXmlBytes) throw new Error('template fill: shell has no word/document.xml — not a Word document.');
  var docXml = new TextDecoder('utf-8').decode(docXmlBytes);
  var filled = fillDocumentXml(docXml, data, deps, sameMarks);
  entries['word/document.xml'] = new TextEncoder().encode(filled);
  var files = Object.keys(entries).map(function (name) { return { name: name, data: entries[name] }; });
  return buildZip(files);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    fillTemplate: fillTemplate, fillDocumentXml: fillDocumentXml,
    tfStripXmlIllegalChars: tfStripXmlIllegalChars,
    formatPhaseIn: formatPhaseIn, adoptionDateForDoc: adoptionDateForDoc,
    originalPlanEffectiveDateForDoc: originalPlanEffectiveDateForDoc,
    minorAmendmentFootnoteText: minorAmendmentFootnoteText,
    footnoteDocumentsFor: footnoteDocumentsFor, effectiveFillData: effectiveFillData,
    templateCellMap: templateCellMap, provisionRowCellMap: provisionRowCellMap,
    TEMPLATE_CELL_MAP: TEMPLATE_CELL_MAP, TEMPLATE_SHELL_SHA256: TEMPLATE_SHELL_SHA256,
  };
}
if (typeof globalThis !== 'undefined') {
  globalThis.R5TemplateFill = {
    fillTemplate: fillTemplate, fillDocumentXml: fillDocumentXml,
    tfStripXmlIllegalChars: tfStripXmlIllegalChars,
    formatPhaseIn: formatPhaseIn, adoptionDateForDoc: adoptionDateForDoc,
    originalPlanEffectiveDateForDoc: originalPlanEffectiveDateForDoc,
    minorAmendmentFootnoteText: minorAmendmentFootnoteText,
    footnoteDocumentsFor: footnoteDocumentsFor, effectiveFillData: effectiveFillData,
    templateCellMap: templateCellMap, provisionRowCellMap: provisionRowCellMap,
    TEMPLATE_CELL_MAP: TEMPLATE_CELL_MAP, TEMPLATE_SHELL_SHA256: TEMPLATE_SHELL_SHA256,
  };
}
