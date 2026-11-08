// Module 0 — Repository read / manage / classify (STUB, deterministic).
// Classifies one uploaded plan document from its file name and any text
// the caller supplies. No LLM, no guessing: a document that matches no
// rule is "other" / ambiguous and goes to the human review queue.

export type DocumentType =
  | 'full plan document'
  | 'amendment'
  | 'restatement'
  | 'SPD'
  | 'AVR'
  | 'CBA'
  | 'minutes'
  | 'adoption agreement'
  | 'prototype plan document'
  | 'other';

export interface CaseResult<T> {
  ok: boolean;
  value: T | null;
  errors: string[];
  audit: string[];
}

export interface ClassifiedDocument {
  fileName: string;
  documentType: DocumentType;
  /** Effective date found in the file name or text (YYYY-MM-DD), or null. */
  effectiveDate: string | null;
  /** Adoption date found in the file name or text (YYYY-MM-DD), or null. */
  adoptionDate: string | null;
  /** Phase-in percent found in the text, or null. */
  phaseInPercent: number | null;
  imageViewerDocumentNumbers: string[];
  /** Human-readable reasons for the classification, for the audit log. */
  reasons: string[];
}

const TYPE_PATTERNS: Array<{ re: RegExp; type: DocumentType }> = [
  { re: /amend/i, type: 'amendment' },
  { re: /restate/i, type: 'restatement' },
  { re: /\bspd\b|summary plan description/i, type: 'SPD' },
  { re: /\bavr\b|annual valuation/i, type: 'AVR' },
  { re: /\bcba\b|collective bargaining/i, type: 'CBA' },
  { re: /minute/i, type: 'minutes' },
  { re: /adoption agreement/i, type: 'adoption agreement' },
  { re: /prototype|pre-approved/i, type: 'prototype plan document' },
  { re: /plan document|plan doc/i, type: 'full plan document' },
];

const DATE_RE = /(\d{4})[-/](\d{2})[-/](\d{2})/g;
const PHASE_IN_RE = /phase[\s-]?in[^0-9]{0,20}(\d{1,3}(?:\.\d+)?)\s*%/i;
const DOC_NUM_RE = /\b(?:doc(?:ument)?(?:\s*(?:no|#|number))?[:#\s]*)(\d{4,})\b/gi;

export function classifyDocument(
  fileName: string,
  text = '',
): CaseResult<ClassifiedDocument> {
  const audit: string[] = [`Module 0 classify: ${fileName}`];
  const haystack = `${fileName} ${text}`;
  const match = TYPE_PATTERNS.find((p) => p.re.test(haystack));
  const documentType = match?.type ?? 'other';
  audit.push(
    match
      ? `Document type "${documentType}" matched pattern ${match.re}`
      : 'No document-type pattern matched; classified as "other"',
  );

  const dates = [...haystack.matchAll(DATE_RE)].map((m) => m[0]);
  const effectiveDate = dates[0] ?? null;
  const adoptionDate = dates[1] ?? effectiveDate;
  if (effectiveDate) audit.push(`Date found in name/text: ${effectiveDate}`);

  const phaseIn = PHASE_IN_RE.exec(text);
  const phaseInPercent = phaseIn ? Number(phaseIn[1]) : null;
  if (phaseIn) audit.push(`Phase-in ${phaseInPercent}% found in text`);

  const imageViewerDocumentNumbers = [
    ...new Set([...haystack.matchAll(DOC_NUM_RE)].map((m) => m[1])),
  ];

  const reasons: string[] = [];
  if (match) reasons.push(`File name/text matches "${match.type}"`);
  if (effectiveDate) reasons.push(`Effective date ${effectiveDate}`);
  if (!match) reasons.push('No type pattern matched — human review required');

  const value: ClassifiedDocument = {
    fileName,
    documentType,
    effectiveDate,
    adoptionDate,
    phaseInPercent,
    imageViewerDocumentNumbers,
    reasons,
  };
  const ok = documentType !== 'other' && effectiveDate !== null;
  return {
    ok,
    value,
    errors: ok
      ? []
      : [
          documentType === 'other'
            ? 'Could not classify document type from file name or text.'
            : 'No effective date found in file name or text.',
        ],
    audit,
  };
}

export function sortDocumentsOldestFirst<T extends { effectiveDate: string | null }>(
  docs: T[],
): T[] {
  return [...docs].sort((a, b) =>
    (a.effectiveDate ?? '9999-12-31').localeCompare(b.effectiveDate ?? '9999-12-31'),
  );
}
