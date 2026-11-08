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
