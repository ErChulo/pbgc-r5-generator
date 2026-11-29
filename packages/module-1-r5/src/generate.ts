// REAL .docx generation — the critical path of the R5 Generator.
// Deterministic, no LLM anywhere in this path. Builds a filled Plan
// Summary .docx with the `docx` library, replicating the shell structure:
// an 11-row header table, a rates table, and one 78-row provisions table
// per block of at most 3 documents (three-column rule).
//
// PBGC rates: a typed rate is NEVER accepted. A rate is shown only when
// the JSON carries BCV add-in provenance (coverPage.rateProvenance);
// otherwise the cell reads "CALCULATED — BCV add-in function, provenance
// required". No rate is ever invented.

import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { blockDocuments, citationCode, headerPlanNameCell } from './columns';
import { PROVISION_ROWS } from './provisionRows';
import type { ProvisionAnswer, ProvisionAnswers, R5Json } from './types';
import { PROVISION_FIELDS, hasDocumentedNaBasis, rateProvenanceEntries, rateProvenanceFor } from './types';
import type { DocumentDateKind } from './types';
import {
  isMateriallyUnresolved,
  materialityUncertainBlockers,
  pairKey,
  pairReadyForFinal,
  type ApprovalSource,
  type ReviewDecision,
} from './review';
import {
  checkRatesFreshness,
  citationIssues,
  dataHasRates,
  type RatesRecord,
} from './validate';
import { dateNeedsConfirmation } from './uiHelpers';

export const RATE_NOT_CALCULATED =
  'CALCULATED — BCV add-in function, provenance required';

/* One cell: one paragraph per line of the text, so a provision value and
 * its citation code render on separate lines (the cell text joins lines
 * with "\n"). A single TextRun would jam the lines together. */
function cell(text: string, bold = false): TableCell {
  const lines = String(text ?? '').split('\n');
  return new TableCell({
    children: lines.map(
      (line) =>
        new Paragraph({
          children: [new TextRun({ text: line, bold, size: 22 })],
        }),
    ),
    width: { size: 20, type: WidthType.DXA },
  });
}

function row(cells: TableCell[]): TableRow {
  return new TableRow({ children: cells });
}

function table(rows: TableRow[]): Table {
  return new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } });
}

function fmt(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  return String(value);
}

function rateText(
  rate: number | null | undefined,
  prov: R5Json['coverPage']['rateProvenance'],
  fn: 'PPALSRATE' | 'RATETIER',
): string {
  if (rate === null || rate === undefined) return RATE_NOT_CALCULATED;
  const entry = rateProvenanceFor(prov, fn);
  if (!entry) return RATE_NOT_CALCULATED;
  const inputs = entry.inputs ? `, inputs: ${entry.inputs}` : '';
  return `${rate}% (BCV add-in: ${entry.function}${inputs})`;
}

const SEGMENT_ORDINALS = ['First', 'Second', 'Third'];

/** The provenance entry for one call: the entry whose inputs name the
 *  segment (or tier), falling back to the first entry for the function. */
function provenanceForCall(
  prov: R5Json['coverPage']['rateProvenance'],
  fn: 'PPALSRATE' | 'RATETIER',
  marker: string,
) {
  const entries = rateProvenanceEntries(prov).filter((e) => e.function === fn);
  return entries.find((e) => e.inputs && e.inputs.indexOf(marker) >= 0) ?? entries[0] ?? null;
}

/** One lump-sum segment cell (v0.4.12): "First Segment 0.69% for first 5
 *  years" + the BCV provenance. Without the segment value or without a
 *  PPALSRATE provenance entry, the CALCULATED marker — a rate without
 *  provenance is never rendered. */
export function lumpSumSegmentText(
  segments: R5Json['coverPage']['pbgcLumpSumSegments'],
  i: number,
  prov: R5Json['coverPage']['rateProvenance'],
): string {
  const seg = Array.isArray(segments) ? segments[i] : undefined;
  if (!seg || seg.rate === null || seg.rate === undefined) return RATE_NOT_CALCULATED;
  const entry = provenanceForCall(prov, 'PPALSRATE', `segment=${i + 1}`);
  if (!entry) return RATE_NOT_CALCULATED;
  const inputs = entry.inputs ? `, inputs: ${entry.inputs}` : '';
  return `${SEGMENT_ORDINALS[i]} Segment ${seg.rate}% for ${seg.period} (BCV add-in: PPALSRATE${inputs})`;
}

/** One annuity schedule cell (v0.4.12): "1.69% for 20 years" / "1.66%
 *  thereafter" + the BCV provenance. Same CALCULATED guard as above. */
export function annuityScheduleText(
  schedule: R5Json['coverPage']['pbgcAnnuitySchedule'],
  i: number,
  prov: R5Json['coverPage']['rateProvenance'],
): string {
  const s = Array.isArray(schedule) ? schedule[i] : undefined;
  if (!s || s.rate === null || s.rate === undefined) return RATE_NOT_CALCULATED;
  const entry = provenanceForCall(prov, 'RATETIER', i === 0 ? 'SEL' : 'ULT');
  if (!entry) return RATE_NOT_CALCULATED;
  const inputs = entry.inputs ? `, inputs: ${entry.inputs}` : '';
  const period = s.period === 'thereafter' ? 'thereafter' : `for ${s.period}`;
  return `${s.rate}% ${period} (BCV add-in: RATETIER${inputs})`;
}

/** One provenance line per entry, for the paragraph under the rates table. */
export function rateProvenanceLines(prov: R5Json['coverPage']['rateProvenance']): string[] {
  return rateProvenanceEntries(prov).map(
    (e) =>
      `PBGC rates calculated by BCV add-in function ${e.function}${e.inputs ? ` (inputs: ${e.inputs})` : ''}${e.appliesTo ? ` — ${e.appliesTo}` : ''}.`,
  );
}

/** One provision cell, STE 100 style: the minimal value string, then —
 * only for present/ambiguous answers — the minimal citation code
 * ("D1 §2.1 p3"), one line. No full document name in the cell; the name
 * lives once in the documentColumns header of the block. */
export function formatProvisionCell(
  answer: ProvisionAnswer | undefined,
  documentColumns?: R5Json['documentColumns'],
): string {
  if (!answer) return '';
  const base =
    answer.status === 'notApplicable'
      ? 'N/A'
      : answer.status === 'missing'
        ? '— missing —'
        : fmt(answer.value);
  const lines = [base];
  if (answer.status === 'ambiguous' && answer.note) {
    lines.push(`[AMBIGUOUS: ${answer.note}]`);
  }
  if ((answer.status === 'present' || answer.status === 'ambiguous') && answer.citation?.document) {
    const code = citationCode(answer.citation, documentColumns);
    if (code) lines.push(code);
  }
  return lines.join('\n');
}

/** "Same" is judged on the STE-100 minimized value string: document N's
 * value equals document N−1's, and both documents have a value — BUT only
 * inside one block of three columns. The first column of every block
 * (D1, D4, D7, …) always shows the full value: each repeated provisions
 * block stands on its own in the Word document, so its first column must
 * carry the value instead of sending the reader back to the previous
 * block to find out what "same" means (user correction, 2026-11-08). */
export function isSameAsPrevious(answers: ProvisionAnswers | undefined, docIndex: number): boolean {
  if (!answers || docIndex <= 0) return false;
  if (docIndex % 3 === 0) return false; // first column of a block: full value, never "same"
  const a = answers[docIndex];
  const p = answers[docIndex - 1];
  if (!a || !p) return false;
  if (a.status !== 'present' && a.status !== 'ambiguous') return false;
  if (p.status !== 'present' && p.status !== 'ambiguous') return false;
  return String(a.value) === String(p.value);
}

/** One provision cell for one document column (v1.1.0).
 * - First column of each block (D1, D4, D7, …): the full value + its own
 *   citation, even when the value is identical to the previous document's.
 *   Each repeated provisions block stands on its own, so its first column
 *   anchors the block (user correction, 2026-11-08).
 * - Later column inside a block, value identical to the previous
 *   document's (or the reviewer marked it "same" — `sameMarked`): just
 *   the word "same" (lowercase) + that document's own citation, so the
 *   reader can verify the provision is unchanged and find it in that
 *   document. A manual "same" mark likewise never applies to a block's
 *   first column.
 * - Later column, value differs: the new value + its own citation.
 * - No such provision in that document: "N/A" (no citation).
 * - Nothing found in that document: "— missing —" (never guessed).
 * Cross-document differences are NOT ambiguous — ambiguity is only
 * within one document. A manual "same" mark only applies when the
 * previous document has a value to be the same as AND the column is not
 * a block's first column; otherwise the cell shows the document's own value. */
export function formatProvisionCellForDoc(
  answers: ProvisionAnswers | undefined,
  docIndex: number,
  documentColumns?: R5Json['documentColumns'],
  sameMarked = false,
): string {
  const answer = answers?.[docIndex];
  if (!answer) return '— missing —';
  if (answer.status === 'notApplicable') return 'N/A';
  if (answer.status === 'missing') return '— missing —';
  const prev = docIndex > 0 ? answers?.[docIndex - 1] : undefined;
  const prevHasValue =
    !!prev &&
    (prev.status === 'present' || prev.status === 'ambiguous') &&
    prev.value !== null &&
    prev.value !== undefined;
  const blockStart = docIndex % 3 === 0;
  const same = !blockStart && (sameMarked ? prevHasValue : isSameAsPrevious(answers, docIndex));
  const lines = [same ? 'same' : fmt(answer.value)];
  if (answer.status === 'ambiguous' && answer.note) {
    lines.push(`[AMBIGUOUS: ${answer.note}]`);
  }
  if (answer.citation?.document) {
    const code = citationCode(answer.citation, documentColumns);
    if (code) lines.push(code);
  }
  return lines.join('\n');
}

function headerTable(data: R5Json): Table {
  const m = data.planMetadata;
  const c = data.coverPage;
  const money = (v: number | null | undefined) =>
    v === null || v === undefined ? '' : `$${v.toLocaleString('en-US')}`;
  return table([
    row([cell('Plan Name:', true), cell(headerPlanNameCell(m.planName, m.planNumber)), cell(''), cell(''), cell('')]),
    row([cell('Case Number:', true), cell(fmt(m.caseNumber)), cell(''), cell('Case Processing Section:', true), cell(fmt(m.caseProcessingSection))]),
    row([cell('Actuary:', true), cell(fmt(m.actuary)), cell(''), cell(''), cell('')]),
    row([cell('Auditor:', true), cell(fmt(m.auditor)), cell(''), cell(''), cell('')]),
    row([cell('Dopt:', true), cell(fmt(c.dopt)), cell(''), cell('DOTR:', true), cell(fmt(c.dotr))]),
    row([cell('NOD Date:', true), cell(fmt(c.nodDate)), cell(''), cell('NOIT Date:', true), cell(fmt(c.noitDate))]),
    row([cell('BPD (Bankruptcy):', true), cell(fmt(c.bpd)), cell(''), cell('DOBF:', true), cell(fmt(c.dobf))]),
    row([cell('Employer Status:', true), cell(fmt(m.employerStatus)), cell(''), cell('Facility Closing Date:', true), cell(fmt(c.facilityClosingDate))]),
    row([cell('Successor Plan:', true), cell(fmt(m.successorPlan)), cell(''), cell(''), cell('')]),
    row([cell('Plan Assets:', true), cell(money(m.planAssets)), cell(''), cell('SPARR:', true), cell(m.sparr === null || m.sparr === undefined ? '' : `${m.sparr}%`)]),
    row([cell('Funding Status*:', true), cell(fmt(m.fundingStatus)), cell(''), cell(''), cell('')]),
  ]);
}

function ratesTable(data: R5Json): Table {
  const c = data.coverPage;
  const prov = c.rateProvenance ?? null;
  // When the calculator round-trip filled the segment/schedule arrays,
  // the table shows the segment strings (as in the filled sample). When
  // only the single rates are present (older JSON), the previous
  // Immediate / Deferral rendering is kept.
  const hasSegments = Array.isArray(c.pbgcLumpSumSegments) && c.pbgcLumpSumSegments.length > 0;
  const hasSchedule = Array.isArray(c.pbgcAnnuitySchedule) && c.pbgcAnnuitySchedule.length > 0;
  const lump = (i: number) =>
    hasSegments
      ? lumpSumSegmentText(c.pbgcLumpSumSegments, i, prov)
      : i === 0
        ? `Immediate Rate: ${rateText(c.pbgcLumpSumImmediateRate, prov, 'PPALSRATE')}`
        : i === 1
          ? `Deferral Rate: ${rateText(c.pbgcLumpSumDeferralRate, prov, 'PPALSRATE')}`
          : '';
  const annu = (i: number) =>
    hasSchedule
      ? annuityScheduleText(c.pbgcAnnuitySchedule, i, prov)
      : i === 0
        ? rateText(c.pbgcAnnuityRate, prov, 'RATETIER')
        : '';
  return table([
    row([cell('PBGC Lump Sum Rates:', true), cell(lump(0)), cell('PBGC Annuity Rates:', true), cell(annu(0))]),
    row([cell('PBGC Lump Sum Rates:', true), cell(lump(1)), cell('PBGC Annuity Rates:', true), cell(annu(1))]),
    row([cell('PBGC Lump Sum Rates:', true), cell(lump(2)), cell('PBGC Annuity Rates:', true), cell('')]),
  ]);
}

function provisionsTable(
  data: R5Json,
  blockDocs: R5Json['documentColumns'],
  blockStart: number,
  sameMarks: Record<string, boolean> = {},
): Table {
  const rows: TableRow[] = PROVISION_ROWS.map((pr, i) => {
    const cells: TableCell[] = [cell(pr.label, pr.kind === 'section' || pr.kind === 'header')];
    if (i === 0) {
      // Header row: "Plan Provisions" repeated, as in the shell.
      cells.push(cell('Plan Provisions'), cell('Plan Provisions'), cell('Plan Provisions'));
    } else if (i === 1) {
      for (let k = 0; k < 3; k++) {
        const d = blockDocs[k];
        cells.push(
          cell(d ? `Effective Date: ${d.effectiveDate}\nPhase-In: ${d.phaseInPercent === null ? '' : `${d.phaseInPercent}%`}` : ''),
        );
      }
    } else if (i === 2) {
      // Adoption Date row: per-document adoption dates.
      for (let k = 0; k < 3; k++) {
        cells.push(cell(blockDocs[k] ? (blockDocs[k].adoptionDate ?? '') : ''));
      }
    } else if (i === 6) {
      for (let k = 0; k < 3; k++) {
        const d = blockDocs[k];
        cells.push(cell(d ? d.imageViewerDocumentNumbers.join(', ') : ''));
      }
    } else if (pr.field) {
      // v1.1.0: each document column gets its own answer. An unchanged
      // value renders as "same" + that document's own citation (see
      // formatProvisionCellForDoc); a changed value renders in full.
      for (let k = 0; k < 3; k++) {
        const docIndex = blockStart + k;
        // No document in this column (e.g. D3 of a two-document block):
        // blank, not "— missing —" — there is no document to be missing from.
        if (docIndex >= data.documentColumns.length) {
          cells.push(cell(''));
          continue;
        }
        const text = formatProvisionCellForDoc(
          data.provisions[pr.field],
          docIndex,
          data.documentColumns,
          sameMarks[`${pr.field}:${docIndex}`] === true,
        );
        cells.push(cell(text));
      }
    } else {
      cells.push(cell(''), cell(''), cell(''));
    }
    return row(cells);
  });
  return table(rows);
}

export function buildR5Document(data: R5Json, sameMarks: Record<string, boolean> = {}): Document {
  const blocks = blockDocuments(data.documentColumns);
  const children: Array<Paragraph | Table> = [
    new Paragraph({ text: 'Plan Summary', heading: HeadingLevel.TITLE, alignment: AlignmentType.LEFT }),
    new Paragraph({
      text: '*Insufficient, GB Sufficient, Sufficient for all BLs',
      children: [new TextRun({ text: '*Insufficient, GB Sufficient, Sufficient for all BLs', size: 22 })],
    }),
    // The original-plan effective date comes ONLY from
    // planMetadata.originalPlanEffectiveDate (schema v1.5.0) — never
    // from D1's date. D1 may be a later restatement or amendment;
    // its effective date is not the original plan's. Null means
    // unknown and the row is left blank (mirror of
    // originalPlanEffectiveDateForDoc in templateFill.js).
    new Paragraph({ text: `Effective Date of Original Plan: ${data.planMetadata?.originalPlanEffectiveDate ?? ''}` }),
    headerTable(data),
    new Paragraph({ text: '' }),
    ratesTable(data),
  ];

  const provLines = rateProvenanceLines(data.coverPage.rateProvenance);
  if (provLines.length > 0) {
    provLines.forEach((line) => {
      children.push(new Paragraph({ text: line }));
    });
  } else {
    children.push(
      new Paragraph({
        text: 'PBGC rates: CALCULATED via BCV add-in function. No typed rate was accepted; provenance is required before a rate may appear.',
      }),
    );
  }

  blocks.forEach((block) => {
    const first = block.blockIndex * 3 + 1;
    const last = block.blockIndex * 3 + block.documents.length;
    children.push(new Paragraph({ text: '' }));
    children.push(
      new Paragraph({
        text:
          block.blockIndex === 0
            ? `Plan Provisions — Documents ${first}–${last}`
            : `Plan Provisions (continued) — Documents ${first}–${last}`,
        heading: HeadingLevel.HEADING_2,
      }),
    );
    children.push(
      new Paragraph({
        text: block.documents.map((d) => d.documentName).join(' | '),
      }),
    );
    children.push(provisionsTable(data, block.documents, block.blockIndex * 3, sameMarks));
  });

  children.push(new Paragraph({ text: '' }));
  children.push(
    new Paragraph({
      text: 'Generated by the PBGC R5 Generator from approved R5 JSON. Deterministic generation; no LLM in the generation path. Every value above carries its citation code in the cell.',
    }),
  );

  return new Document({
    title: `Plan Summary — ${data.planMetadata.planName}`,
    creator: 'PBGC R5 Generator',
    sections: [{ children }],
  });
}

/** Generate the filled Plan Summary .docx as a Blob (browser download).
 * `sameMarks` maps "field:docIndex" to true for columns the reviewer
 * marked "same" by hand (see formatProvisionCellForDoc). */
export async function generateR5Docx(
  data: R5Json,
  sameMarks: Record<string, boolean> = {},
): Promise<Blob> {
  return Packer.toBlob(buildR5Document(data, sameMarks));
}

/** Generate the filled Plan Summary .docx as a Buffer (Node / tests). */
export async function generateR5DocxBuffer(
  data: R5Json,
  sameMarks: Record<string, boolean> = {},
): Promise<Buffer> {
  return Packer.toBuffer(buildR5Document(data, sameMarks));
}

// ---------------------------------------------------------------------------
// Defect C — draft vs final, and the final-publication gate.
// ---------------------------------------------------------------------------

/** The document's status: 'draft' while it is being worked on, 'final'
 * only after the gate below passes and publishFinal runs. Absent
 * means draft. */
export type DocumentStatus = 'draft' | 'final';

export function documentStatusOf(data: R5Json): DocumentStatus {
  return data.documentStatus === 'final' ? 'final' : 'draft';
}

export interface FinalBlocker {
  /** "field:docIndex" for a provision pair, "header:<field>", "dates:D<n>.<kind>", or "rates". */
  key: string;
  /** Short plain reason (STE 100). */
  reason: string;
}

export interface FinalGateOptions {
  /** Where each approval came from. An approval with no recorded
   * source counts as non-explicit — fail closed. */
  approvalSource?: Record<string, ApprovalSource>;
  /** The inputs the imported rates were calculated under, recorded at
   * import time. Without it, imported rates are unverifiable and block
   * final publication. */
  ratesRecord?: RatesRecord | null;
  /** Termination type the rates were calculated for (4041(c) / 4042). */
  terminationType?: string | null;
}

const DATE_KINDS: DocumentDateKind[] = ['adoption', 'effective', 'execution', 'freeze', 'termination'];

function pairBlockerReason(
  answer: ProvisionAnswer | undefined,
  decision: ReviewDecision | undefined,
  source: ApprovalSource | undefined,
  documentColumn?: R5Json['documentColumns'][number],
): string {
  if (!answer) return 'No answer for this document — needs review.';
  if (answer.status === 'notApplicable' && decision === 'rejected') return 'N/A rejected — needs review.';
  if (answer.status === 'notApplicable' && !hasDocumentedNaBasis(answer, documentColumn)) {
    // Basis or completeness: a documented basis over a document never
    // confirmed read in full is a different block from no basis at
    // all — the reviewer confirms the document, not the wording.
    // (v0.10.0, defect 4.)
    return hasDocumentedNaBasis(answer)
      ? 'Document not confirmed as read in full — confirm the document is complete before this N/A can stand.'
      : 'N/A has no documented basis — say what shows the plan has no such provision.';
  }
  if (decision !== 'approved') {
    if (answer.status === 'missing') return 'Missing — needs explicit review.';
    if (answer.status === 'ambiguous') return 'Ambiguous — needs explicit review.';
    return 'Needs review.';
  }
  const issues = citationIssues(answer, documentColumn);
  if (issues.length > 0) return issues[0].message;
  if (isMateriallyUnresolved(answer, documentColumn)) {
    return 'Needs explicit review — a bulk approval does not clear it.';
  }
  return 'Needs review.';
}

/** Every reason final publication is blocked (defect C). Empty means
 * the document may be published as final. Blocks:
 * - header incomplete (plan name, case number, DOPT);
 * - any provision pair not ready for final (unreviewed, or
 *   materially unresolved without explicit per-item review, or with
 *   a hard citation defect — see pairReadyForFinal in review.ts);
 * - any document date with a conflict, or a classifier date whose
 *   meaning the source does not establish (unconfirmed);
 * - an amendment whose materiality is uncertain (unconfirmed or
 *   contradictory flags — review.ts materialityUncertainBlockers);
 * - imported rates that are stale (a calculation input changed) or
 *   unverifiable (no rates record).
 * A working draft is never blocked by this gate: it guards only the
 * Generate / Download of the FINAL .docx. */
export function finalBlockers(
  data: R5Json,
  decisions: Record<string, ReviewDecision>,
  opts: FinalGateOptions = {},
): FinalBlocker[] {
  const blockers: FinalBlocker[] = [];
  const approvalSource = opts.approvalSource ?? {};
  if (!data.planMetadata?.planName?.trim()) {
    blockers.push({ key: 'header:planName', reason: 'Plan name missing.' });
  }
  const caseNumber = data.planMetadata?.caseNumber?.trim() ?? '';
  if (!caseNumber) {
    blockers.push({ key: 'header:caseNumber', reason: 'Case number missing.' });
  } else if (!/^[0-9]{8}$/.test(caseNumber)) {
    // G2 (real-case verification, v0.11.1): ALL.CASE is 8 digits, text
    // with leading zeros. A mistyped number must never reach the
    // filename or the header of a final document.
    blockers.push({ key: 'header:caseNumber', reason: 'Case number must be 8 digits.' });
  }
  if (!data.coverPage?.dopt) {
    blockers.push({ key: 'header:dopt', reason: 'DOPT missing.' });
  }
  // D1 F1 (v0.11.4): the examined set is the document grid, never the
  // stored answers array. A position absent from the array is examined
  // as an unanswered pair; an answer past the last column is an excess
  // position with no document to belong to.
  const docCount = (data.documentColumns ?? []).length;
  for (const field of PROVISION_FIELDS) {
    const answers = data.provisions?.[field] ?? [];
    for (let docIndex = 0; docIndex < docCount; docIndex++) {
      const key = pairKey(field, docIndex);
      const answer = answers[docIndex];
      const column = data.documentColumns?.[docIndex];
      if (!pairReadyForFinal(answer, decisions[key], approvalSource[key], column)) {
        blockers.push({ key, reason: pairBlockerReason(answer, decisions[key], approvalSource[key], column) });
      }
    }
    for (let docIndex = docCount; docIndex < answers.length; docIndex++) {
      blockers.push({
        key: pairKey(field, docIndex),
        reason: `No such document column (D${docIndex + 1}) — remove this answer or add the document.`,
      });
    }
  }
  (data.documentColumns ?? []).forEach((column, docIndex) => {
    const dates = column.dates;
    if (!dates) return;
    for (const kind of DATE_KINDS) {
      const entry = dates[kind];
      if (!entry) continue;
      if (entry.conflict) {
        blockers.push({ key: `dates:D${docIndex + 1}.${kind}`, reason: entry.conflict });
      } else if (dateNeedsConfirmation(entry)) {
        blockers.push({
          key: `dates:D${docIndex + 1}.${kind}`,
          reason: `Confirm the ${kind} date — the source does not say what this date is.`,
        });
      }
    }
  });
  // v0.11.3 (R5-04A): an amendment whose materiality is uncertain
  // blocks final publication (review.ts materialityUncertainBlockers).
  // The HTML final gate already inlines this check; the TS gate
  // omitted it, so an uncertain amendment could publish final.
  blockers.push(...materialityUncertainBlockers(data));
  if (dataHasRates(data)) {
    const check = checkRatesFreshness(data, opts.ratesRecord ?? null, opts.terminationType ?? null);
    if (!check.fresh) {
      blockers.push({
        key: 'rates',
        reason: check.changedInputs.includes('rates record missing')
          ? 'Rates were imported but their inputs were not recorded — re-import the calculator or confirm the inputs are unchanged.'
          : `Rates are stale — changed: ${check.changedInputs.join(', ')}. Re-run the calculator.`,
      });
    }
  }
  return blockers;
}

/** True when nothing blocks final publication. */
export function canPublishFinal(
  data: R5Json,
  decisions: Record<string, ReviewDecision>,
  opts: FinalGateOptions = {},
): boolean {
  return finalBlockers(data, decisions, opts).length === 0;
}

/** Publish as final: when the gate passes, returns a copy of the data
 * with documentStatus 'final'; when it does not pass, returns the
 * data unchanged with the blockers listed. The caller generates /
 * downloads the final .docx only when ok is true. */
export function publishFinal(
  data: R5Json,
  decisions: Record<string, ReviewDecision>,
  opts: FinalGateOptions = {},
): { ok: boolean; blockers: FinalBlocker[]; data: R5Json } {
  const blockers = finalBlockers(data, decisions, opts);
  if (blockers.length > 0) return { ok: false, blockers, data };
  return { ok: true, blockers: [], data: { ...data, documentStatus: 'final' } };
}

/** Re-open a final document as a working draft (any edit does this —
 * see applyAnswerEdit in review.ts and invalidateStaleRates in
 * validate.ts). */
export function reopenDraft(data: R5Json): R5Json {
  return { ...data, documentStatus: 'draft' };
}
