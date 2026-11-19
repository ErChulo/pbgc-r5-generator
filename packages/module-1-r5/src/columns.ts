// Three-column rule (user, 2026-11-08): only THREE document columns are
// allowed in the shell's provisions table (1 label column + 3 document
// columns). Documents 4-6 go in a repeated provisions block underneath
// the first three, with the same row labels, then 7-9, and so on.

export const MAX_DOCUMENT_COLUMNS = 3;

export interface DocumentBlock<T> {
  /** 0-based block index: 0 = documents 1-3, 1 = documents 4-6, ... */
  blockIndex: number;
  documents: T[];
}

/** Split an ordered list of documents (oldest first) into blocks of at most 3. */
export function blockDocuments<T>(documents: T[]): Array<DocumentBlock<T>> {
  const blocks: Array<DocumentBlock<T>> = [];
  for (let i = 0; i < documents.length; i += MAX_DOCUMENT_COLUMNS) {
    blocks.push({
      blockIndex: blocks.length,
      documents: documents.slice(i, i + MAX_DOCUMENT_COLUMNS),
    });
  }
  return blocks;
}

/** Header cell for the Plan Name row: plan name AND plan number together. */
export function headerPlanNameCell(planName: string, planNumber?: string | null): string {
  const name = planName.trim();
  const number = (planNumber ?? '').trim();
  return number ? `${name} — Plan No. ${number}` : name;
}

/** Minimal citation code, ASD STE 100 style: "D1 §2.1 p3".
 * D1/D2/D3 = document column 1/2/3 (the full document name lives once in
 * the documentColumns header, never repeated in a cell). `documents` is
 * the ordered documentColumns list; the code is resolved by matching the
 * citation's document name. Unknown document: fall back to the name.
 * A citation may name a column by its short name ("Restated Plan
 * Document" for the "Restated Plan Document (2019) — …" column,
 * v0.11.2 — same rule as contribution.js resolveCitationColumn):
 * exact match wins, a short name must match exactly one column,
 * otherwise the full name is kept, never guessed. */
export function citationCode(
  citation: { document?: string | null; page?: string | number | null; section?: string | null } | null | undefined,
  documents?: Array<{ documentName: string }>,
): string {
  if (!citation || !citation.document) return '';
  let doc = citation.document;
  if (documents) {
    const i = documents.findIndex((d) => d.documentName === citation.document);
    if (i >= 0) doc = `D${i + 1}`;
    else {
      const shortName = citation.document.trim();
      const prefix = documents.filter(
        (d) => typeof d.documentName === 'string' && d.documentName.trim().startsWith(shortName),
      );
      if (shortName !== '' && prefix.length === 1) {
        doc = `D${documents.indexOf(prefix[0]) + 1}`;
      }
    }
  }
  const parts = [doc];
  if (citation.section) parts.push(`§${citation.section}`);
  if (citation.page !== null && citation.page !== undefined) parts.push(`p${citation.page}`);
  return parts.join(' ');
}
