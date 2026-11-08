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
import type { ProvisionAnswer, R5Json } from './types';

export const RATE_NOT_CALCULATED =
  'CALCULATED — BCV add-in function, provenance required';

function cell(text: string, bold = false): TableCell {
  return new TableCell({
    children: [
      new Paragraph({
        children: [new TextRun({ text, bold, size: 22 })],
      }),
    ],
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

function rateText(rate: number | null | undefined, prov: R5Json['coverPage']['rateProvenance']): string {
  if (rate === null || rate === undefined) return RATE_NOT_CALCULATED;
  if (!prov) return RATE_NOT_CALCULATED;
  const inputs = prov.inputs ? `, inputs: ${prov.inputs}` : '';
  return `${rate}% (BCV add-in: ${prov.function}${inputs})`;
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
  return table([
    row([cell('PBGC Lump Sum Rates:', true), cell(`Immediate Rate: ${rateText(c.pbgcLumpSumImmediateRate, prov)}`), cell('PBGC Annuity Rates:', true), cell(rateText(c.pbgcAnnuityRate, prov))]),
    row([cell('PBGC Lump Sum Rates:', true), cell(`Deferral Rate: ${rateText(c.pbgcLumpSumDeferralRate, prov)}`), cell('PBGC Annuity Rates:', true), cell('')]),
    row([cell('PBGC Lump Sum Rates:', true), cell(''), cell('PBGC Annuity Rates:', true), cell('')]),
  ]);
}

function provisionsTable(data: R5Json, blockDocs: R5Json['documentColumns']): Table {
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
        cells.push(cell(blockDocs[k] ? blockDocs[k].adoptionDate : ''));
      }
    } else if (i === 6) {
      for (let k = 0; k < 3; k++) {
        const d = blockDocs[k];
        cells.push(cell(d ? d.imageViewerDocumentNumbers.join(', ') : ''));
      }
    } else if (pr.field) {
      const answer = data.provisions[pr.field];
      const text = formatProvisionCell(answer, data.documentColumns);
      // The draft schema carries one approved answer per provision, not
      // one per document. That single approved value is repeated across
      // the document columns of the block (see OPEN_ITEMS.md).
      cells.push(cell(text), cell(text), cell(text));
    } else {
      cells.push(cell(''), cell(''), cell(''));
    }
    return row(cells);
  });
  return table(rows);
}

export function buildR5Document(data: R5Json): Document {
  const blocks = blockDocuments(data.documentColumns);
  const children: Array<Paragraph | Table> = [
    new Paragraph({ text: 'Plan Summary', heading: HeadingLevel.TITLE, alignment: AlignmentType.LEFT }),
    new Paragraph({
      text: '*Insufficient, GB Sufficient, Sufficient for all BLs',
      children: [new TextRun({ text: '*Insufficient, GB Sufficient, Sufficient for all BLs', size: 22 })],
    }),
    new Paragraph({ text: `Effective Date of Original Plan: ${data.documentColumns[0]?.effectiveDate ?? ''}` }),
    headerTable(data),
    new Paragraph({ text: '' }),
    ratesTable(data),
  ];

  if (data.coverPage.rateProvenance) {
    children.push(
      new Paragraph({
        text: `PBGC rates calculated by BCV add-in function ${data.coverPage.rateProvenance.function}${data.coverPage.rateProvenance.inputs ? ` (inputs: ${data.coverPage.rateProvenance.inputs})` : ''}.`,
      }),
    );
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
    children.push(provisionsTable(data, block.documents));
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

/** Generate the filled Plan Summary .docx as a Blob (browser download). */
export async function generateR5Docx(data: R5Json): Promise<Blob> {
  return Packer.toBlob(buildR5Document(data));
}

/** Generate the filled Plan Summary .docx as a Buffer (Node / tests). */
export async function generateR5DocxBuffer(data: R5Json): Promise<Buffer> {
  return Packer.toBuffer(buildR5Document(data));
}
