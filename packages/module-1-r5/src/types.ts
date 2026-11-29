// Types mirroring schema/r5.schema.json (draft). Extra fields are allowed
// on coverPage so a future BCV add-in provenance object can be carried
// without breaking validation of the known fields.

export type ProvisionStatus = 'present' | 'notApplicable' | 'missing' | 'ambiguous';

/** Lifecycle of one provision in one document (v1.4.0, defect A —
 * the carry-forward model, docs/REVIEW_VALIDATION.md).
 * - notApplicable: the plan has no such provision — ONLY with affirmative
 *   evidence (see hasAffirmativeAbsenceEvidence in review.ts). Silence
 *   in an amendment is never notApplicable.
 * - missing: this document says nothing usable about the provision, and
 *   no earlier document governs it either.
 * - unchanged: the operative rule in this document is the governing rule
 *   (first stated here, or the same as the governing rule, or carried
 *   forward from an earlier governing document because this amendment
 *   is silent about the provision).
 * - amended: this document states a different operative rule — it
 *   becomes the governing rule from here on.
 * - superseded: this document's rule governed until a later document
 *   amended it. The value is still shown (it governed at the time);
 *   the lifecycle only records that a later document replaced it. */
export type ProvisionLifecycle = 'notApplicable' | 'missing' | 'unchanged' | 'amended' | 'superseded';

/** Trace for a carried-forward value (v1.4.0, defect A): the value in
 * this document's column comes from the earlier governing document
 * named here — the amendment was silent about the provision, so the
 * governing rule carries forward instead of the cell going missing. */
export interface CarriedForward {
  fromDocumentIndex: number;
  fromDocument: string;
  value: string | number | null;
}

/** One document's extraction result, as produced by the extraction
 * builder (per-document output shape, v1.4.0 contract). The
 * reconciliation in review.ts consumes this shape: `normalized`
 * (operative rule + conditions) is the comparison input for
 * unchanged / amended / superseded, and `citation` carries the trace
 * to the source document. A missing value is safer than an incorrect
 * one — when the source is insufficient the builder returns `missing`
 * or `ambiguous`, never a guessed value. */
export interface PerDocumentExtractionCitation {
  document?: string | null;
  page?: string | number | null;
  section?: string | null;
  /** Extracted supporting text (the sentence or passage the value comes from). */
  text?: string | null;
  imageViewerDocumentNumber?: string | null;
  /** Date the cited provision was in effect, when the source states it. */
  effectiveDate?: string | null;
}

/** How a PDF's page numbers were established (v0.11.0, P0 — the one
 * shared page-metadata shape; the runtime twin is
 * normalizePdfPageMetadata / pdfPagesVerified in pipeline.js, and the
 * producer is R5Extract.extractFile in extract.js, v0.10.0).
 * - 'object': the page tree (/Pages /Kids order) — the ONLY verified
 *   numbering. - 'scan': page objects in file order — an estimate,
 *   never verified. - 'stream-order': content-stream order — an
 *   estimate, never verified. - 'unknown': no reliable number at all.
 * A page number is trusted only when pageNumbering is 'object' AND
 * pageVerified is true; the two must agree. Written once, by the
 * extractor, stored once per document (bindStep), passed once to the
 * pipeline (runScraper) — never recomputed downstream. An unknown
 * page stays unknown (null), never a guessed number. */
export type PdfPageNumbering = 'object' | 'scan' | 'stream-order' | 'unknown';

/** One page of extracted PDF text, with its (possibly unknown) page. */
export interface PdfPageText {
  page: number | null;
  verified: boolean;
  text: string;
}

/** Verified PDF page numbers for one document, as produced by the
 * extractor. firstTextPage is the real page of the first page with
 * text (null when no page is known — e.g. an image-only PDF, or a
 * file whose page tree is hidden). pageTexts carries each text page
 * in order; it duplicates the document's joined text per page, so it
 * is stored on the document only, never copied into every record —
 * records carry the derived fact alone (citation.page: a verified
 * number, or null). */
export interface PdfPageMetadata {
  firstTextPage: number | null;
  pageNumbering: PdfPageNumbering | null;
  pageVerified: boolean;
  pageTexts: PdfPageText[] | null;
}

/** True only when the page numbers are verified: the page tree
 * numbering AND the extractor's verified flag agree. */
export function pdfPagesVerified(meta: PdfPageMetadata | null | undefined): boolean {
  return !!meta && meta.pageNumbering === 'object' && meta.pageVerified === true;
}

/** Defensive copy of extractor page metadata: unknown fields become
 * null, a non-positive or non-numeric first page becomes null, and a
 * missing shape stays null (unverified, never guessed). */
export function normalizePdfPageMetadata(meta: PdfPageMetadata | null | undefined): PdfPageMetadata | null {
  if (!meta || typeof meta !== 'object') return null;
  let first: number | null =
    meta.firstTextPage === null || meta.firstTextPage === undefined ? null : Number(meta.firstTextPage);
  if (first !== null && (isNaN(first) || first < 1)) first = null;
  else if (first !== null) first = Math.floor(first);
  const numbering =
    meta.pageNumbering === 'object' ||
    meta.pageNumbering === 'scan' ||
    meta.pageNumbering === 'stream-order' ||
    meta.pageNumbering === 'unknown'
      ? meta.pageNumbering
      : null;
  return {
    firstTextPage: first,
    pageNumbering: numbering,
    pageVerified: meta.pageVerified === true,
    pageTexts: Array.isArray(meta.pageTexts) ? meta.pageTexts : null,
  };
}

/** Basis for a notApplicable answer (v1.5.0, P0-3). An N/A value must
 * have a documented basis; no provision found does not imply not
 * applicable. `kind: 'explicit'` is a quoted sentence from the
 * document ("The Plan is not a Cash Balance Plan") — the sentence
 * stands on its own. `kind: 'documentSearch'` is a full-document
 * search for the provision's trigger terms with none found — it only
 * counts when `documentTypeEstablished` is true, i.e. the document
 * was established as a full plan document or restatement; amendment
 * silence is never N/A, and a document-search basis whose document
 * type is not established is recorded but NOT sufficient — the
 * final-publication gate must block it until a reviewer confirms the
 * document type. */
export interface NaBasis {
  kind: 'explicit' | 'documentSearch';
  /** Quoted sentence (explicit) or search statement naming the terms
   * searched and that none were found (documentSearch). */
  text: string;
  /** Section of the explicit sentence, when the sentence has one;
   * null for a document search. */
  section?: string | null;
  /** True only when the document was established as a full plan
   * document or restatement. */
  documentTypeEstablished: boolean;
}

/** Does a notApplicable answer carry a documented basis? (v1.5.0,
 * P0-3; plain-JS twin in scrape.js and ordering.js.) When `naBasis`
 * is present it is authoritative: an explicit basis counts when its
 * text is non-empty; a document-search basis counts only when the
 * document type is established. Legacy / imported answers without
 * `naBasis` count on quoted supporting text, a builder
 * affirmative-evidence statement, or the reconciled evidence
 * statement in the note (the v1.4.0 contract in review.ts). A bare
 * audit line alone never counts.
 *
 * Completeness (v0.10.0, defect 4): a search claims the WHOLE
 * document was searched, so when the source document column is
 * supplied a document-search basis — or a legacy basis with no
 * structured naBasis — counts only when that column records
 * `readComplete: true` (the reviewer confirmed the document was
 * read in full and its type is correct). An explicit quoted
 * sentence stands on its own and needs no confirmation. When no
 * column is supplied the v0.9.0 basis-only rule applies: the caller
 * cannot check a completeness it was not given. The final gate
 * always supplies the column, so the gate is strict; a caller with
 * no document at hand gets the basis check only. */
export function hasDocumentedNaBasis(
  answer: { status?: string; naBasis?: NaBasis | null; normalized?: { affirmativeEvidence?: string | null } | null; sourceText?: string | null; operativeText?: string | null; citation?: { text?: string | null } | null; note?: string | null } | null | undefined,
  documentColumn?: DocumentColumn | null,
): boolean {
  if (!answer || answer.status !== 'notApplicable') return false;
  const columnSupplied = documentColumn !== null && documentColumn !== undefined;
  const complete = !columnSupplied || documentColumn.readComplete === true;
  const b = answer.naBasis;
  if (b && typeof b.text === 'string' && b.text.trim() !== '') {
    if (b.kind === 'explicit') return true;
    if (b.kind === 'documentSearch' && b.documentTypeEstablished) return complete;
    return false;
  }
  if (answer.normalized && typeof answer.normalized.affirmativeEvidence === 'string' && answer.normalized.affirmativeEvidence.trim() !== '') return complete;
  if (typeof answer.sourceText === 'string' && answer.sourceText.trim() !== '') return complete;
  if (typeof answer.operativeText === 'string' && answer.operativeText.trim() !== '') return complete;
  if (answer.citation && typeof answer.citation.text === 'string' && answer.citation.text.trim() !== '') return complete;
  if (typeof answer.note === 'string' && answer.note.trim() !== '') return complete;
  return false;
}

export interface PerDocumentExtraction {
  field: string;
  documentIndex: number;
  status: 'present' | 'notApplicable' | 'missing' | 'ambiguous';
  value: string | number | null;
  /** Normalized operative rule + conditions: the comparison input for
   * unchanged / amended / superseded. `affirmativeEvidence` is the
   * builder's statement of what shows the plan has no such provision
   * (required for a notApplicable claim). */
  normalized?: {
    operativeRule?: string | null;
    conditions?: string[];
    affirmativeEvidence?: string | null;
    [key: string]: unknown;
  } | null;
  conditions?: string[];
  operativeText?: string | null;
  groups?: string[] | null;
  dates?: unknown;
  exceptions?: string[] | null;
  alternatives?: string[] | null;
  /**
   * True when the document was not read at all (no text extracted),
   * so the scraper produced no record for this field. A missing
   * extraction with `notRead` is never carried forward: silence
   * cannot be established for an unread document (v0.9.0, E13).
   */
  notRead?: boolean;
  citation?: PerDocumentExtractionCitation | null;
  sourceText?: string | null;
  /** Basis for a notApplicable answer (v1.5.0, P0-3). Absent on
   * pre-v1.5.0 answers: they are read by the legacy fallback in
   * hasDocumentedNaBasis. */
  naBasis?: NaBasis | null;
}

export interface ProvisionAnswer {
  status: ProvisionStatus;
  value: string | number | null;
  citation?: {
    document?: string | null;
    page?: string | number | null;
    section?: string | null;
    imageViewerDocumentNumber?: string | null;
    /** Extracted supporting text (v1.4.0, defect B). Never invented;
     * null means the extraction did not supply it. */
    text?: string | null;
    /** Date the cited provision was in effect (v1.4.0, defect B).
     * Falls back to the document column's effective date. */
    effectiveDate?: string | null;
  } | null;
  note?: string | null;
  audit?: string[];
  /** Lifecycle of this provision in this document (v1.4.0, defect A).
   * Absent on pre-v1.4.0 answers: they were written before the
   * carry-forward model and are read as before. */
  lifecycle?: ProvisionLifecycle;
  /** Set when the value was carried forward from an earlier governing
   * document (v1.4.0, defect A). Null/absent means the value comes
   * from this document itself. */
  carriedForward?: CarriedForward | null;
  /** True when a reviewer has checked the citation against the source
   * document (v1.4.0, defect B). Only clears the page-unknown
   * ("citation verification required") block; a missing document,
   * section, supporting text, or effective date must be fixed by an
   * edit, not waved through. */
  citationVerified?: boolean;
  /** Basis for a notApplicable answer (v1.5.0, P0-3). Absent on
   * pre-v1.5.0 answers: they are read by the legacy fallback in
   * hasDocumentedNaBasis. */
  naBasis?: NaBasis | null;
}

/** Per-document answers for one provision (v1.1.0): one answer per
 * document column, in documentColumns order (index 0 = D1). */
export type ProvisionAnswers = ProvisionAnswer[];

/** A "nothing found" answer: never guessed, for review. */
export function missingAnswer(audit = 'no answer for this document'): ProvisionAnswer {
  return { status: 'missing', value: null, citation: null, note: null, audit: [audit] };
}

/** The answer for one document column, or a missing answer when the
 * array has no entry for that column. */
export function answerFor(
  answers: ProvisionAnswers | ProvisionAnswer | undefined,
  docIndex: number,
): ProvisionAnswer {
  const list = normalizeProvisionAnswers(answers, docIndex + 1);
  return list[docIndex] ?? missingAnswer();
}

/** All columns a citation document name matches (exact or short-name
 * prefix), in column order. An exact match is returned alone: identity
 * is never ambiguous with a longer name that merely starts the same
 * way. Returns [] when the citation names no reviewed column. Mirror
 * of contribution.js findCitationColumnMatches (v0.11.2 legacy rule,
 * documented in the schema description). */
export function findCitationColumnMatches(
  citationDocument: string,
  columns: DocumentColumn[],
): DocumentColumn[] {
  const out: DocumentColumn[] = [];
  if (typeof citationDocument !== 'string' || citationDocument.trim() === '') return out;
  if (!Array.isArray(columns)) return out;
  const shortName = citationDocument.trim();
  for (const column of columns) {
    const name = column?.documentName;
    if (typeof name !== 'string') continue;
    if (name.trim() === shortName) return [column];
    if (name.trim().indexOf(shortName) === 0) out.push(column);
  }
  return out;
}

/** Normalize one provision entry to per-document answers.
 * A legacy v1.0.0 single answer object is placed at the column its
 * citation names (v0.11.2 rule, D1 F3): the one column whose
 * documentName starts with the citation's document short name;
 * ambiguous (>1 match) or no match / no citation → D1, with the
 * placement in the answer's audit trail. A missing entry becomes
 * missing answers; a short array is padded with missing answers up
 * to docCount. A long array is NEVER silently truncated (D1 F4): the
 * extra entries are kept, so the final gate's excess-position
 * blocker fires on them instead of data being dropped. */
export function normalizeProvisionAnswers(
  value: ProvisionAnswers | ProvisionAnswer | unknown,
  docCount: number,
  documentColumns?: DocumentColumn[],
): ProvisionAnswers {
  const n = Math.max(1, docCount);
  let list: ProvisionAnswers;
  if (Array.isArray(value)) list = value as ProvisionAnswers;
  else if (value && typeof value === 'object' && 'status' in (value as Record<string, unknown>)) {
    const single = value as ProvisionAnswer;
    const cols = Array.isArray(documentColumns) ? documentColumns : [];
    const citDoc =
      single.citation && typeof single.citation.document === 'string'
        ? single.citation.document
        : null;
    // A local copy: ProvisionAnswer.audit is optional in the type,
    // so push through the local (always an array) instead.
    const audit: string[] = Array.isArray(single.audit) ? [...single.audit] : [];
    const placed: ProvisionAnswer = { ...single, audit };
    let at = 0;
    if (citDoc && citDoc.trim() !== '' && cols.length > 0) {
      const matches = findCitationColumnMatches(citDoc, cols);
      if (matches.length === 1) {
        at = cols.indexOf(matches[0]);
        audit.push(
          `Legacy single answer placed at D${at + 1} by citation "${citDoc}" (short-name match to "${cols[at].documentName}").`,
        );
      } else if (matches.length > 1) {
        audit.push(
          `Citation "${citDoc}" matches ${matches.length} document columns (${matches.map((c) => c.documentName).join('; ')}); placed at D1 by the legacy rule — not guessed, needs review.`,
        );
      } else {
        audit.push(
          `Citation "${citDoc}" names no reviewed document column; placed at D1 by the legacy rule.`,
        );
      }
    }
    list = [];
    for (let i = 0; i < n; i++) list.push(i === at ? placed : missingAnswer());
    return list;
  } else list = [];
  const out = [...list];
  while (out.length < n) out.push(missingAnswer());
  return out;
}

/** One date of a document, kept apart from every other date (v1.4.0,
 * defect D). Each date has its own value, its own meaning, and its own
 * source. A date is never taken from another date's slot: the first
 * date found in a document is NOT its effective date. `confirmed` is
 * true only when the source establishes the date's meaning — an
 * explicitly labelled date ("Effective Date: January 1, 2011") or a
 * value typed by the actuary under a labelled field. A value found
 * with no label is never assigned to a role; it is listed in
 * DocumentDates.unlabelledDates for the reviewer to place. `conflict`
 * names the disagreement when two different dates claim one role. */
export type DocumentDateKind = 'adoption' | 'effective' | 'execution' | 'freeze' | 'termination';

export interface DocumentDateEntry {
  value: string | null;
  meaning: string;
  source: string | null;
  confirmed: boolean;
  conflict?: string | null;
}

export interface DocumentDates {
  adoption: DocumentDateEntry;
  effective: DocumentDateEntry;
  execution: DocumentDateEntry;
  freeze: DocumentDateEntry;
  termination: DocumentDateEntry;
  /** Dates found in the document with no label saying what they are.
   * Offered for confirmation; never assigned to a role by the app. */
  unlabelledDates?: string[];
}

/** One labelled date entry. `meaning` is a short plain phrase, e.g.
 * "Date the provisions take effect". */
export function makeDocumentDateEntry(
  value: string | null,
  meaning: string,
  source: string | null,
  confirmed: boolean,
  conflict?: string | null,
): DocumentDateEntry {
  const entry: DocumentDateEntry = { value, meaning, source, confirmed };
  if (conflict !== null && conflict !== undefined) entry.conflict = conflict;
  return entry;
}

/** The short meaning phrase for each document-date kind. */
export const DOCUMENT_DATE_MEANINGS: Record<DocumentDateKind, string> = {
  adoption: 'Date the plan or amendment was adopted',
  effective: 'Date the provisions take effect',
  execution: 'Date the document was signed',
  freeze: 'Date benefit accruals ceased',
  termination: 'Date the plan terminated',
};

/** Document-type vocabulary (v1.6.0, shared shape). The ONLY type
 * names the app knows: the schema enum (schema/r5.schema.json), which
 * is the vocabulary the classifier / ordering code already used, plus
 * adoption agreement (plan-summary-rules.txt: prototype plans cite
 * the master document and the Adoption Agreement together). Never
 * coin a new type name — an unknown value is rejected by
 * normalizeDocumentType, never silently accepted. */
export const DOCUMENT_TYPES = [
  'full plan document',
  'amendment',
  'restatement',
  'SPD',
  'AVR',
  'CBA',
  'minutes',
  'adoption agreement',
  'prototype plan document',
  'other',
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** Types that establish a document as a full plan document for N/A
 * purposes (v1.5.0, P0-3): a full-document search for a provision
 * proves absence only when the document is one of these. This list
 * is the single source — ordering.js, scrape.js, and review.ts all
 * read the same set (spelled out in each plain-JS twin). */
export const FULL_DOCUMENT_TYPES: readonly string[] = [
  'full plan document',
  'restatement',
  'adoption agreement',
  'prototype plan document',
];

/** Normalize a document-type value to the vocabulary, or null when it
 * is not a known type. Matching is case- and separator-insensitive
 * ('Full Plan Document', 'full-plan-document' both read as
 * 'full plan document'); an unknown string returns null, never a
 * guessed type. */
export function normalizeDocumentType(value: unknown): DocumentType | null {
  if (value === null || value === undefined) return null;
  const norm = String(value).toLowerCase().replace(/[\s_-]+/g, ' ').trim();
  for (const t of DOCUMENT_TYPES) {
    if (t.toLowerCase() === norm) return t;
  }
  return null;
}

/** True when the type is one that establishes a full-document search
 * (see FULL_DOCUMENT_TYPES). */
export function isFullDocumentType(value: unknown): boolean {
  const t = normalizeDocumentType(value);
  return t !== null && (FULL_DOCUMENT_TYPES as readonly string[]).includes(t);
}

/** Materiality of an amendment's change (v1.6.0, plan-summary-rules.txt
 * 2023-08-03: subsequent columns are amendments with significant
 * changes; amendments with minor changes are summarized in footnotes).
 * - 'significant': significantChange is true.
 * - 'minor': minorChange is true, or significantChange is false, and
 *   nothing contradicts it.
 * - 'uncertain': the flags contradict each other (both true), or the
 *   reviewer flagged the materiality as uncertain and has not
 *   confirmed a classification. An uncertain amendment is NEVER
 *   footnoted on a guess — it keeps a column and needs confirmation.
 * - 'unknown': no flag says anything — the amendment keeps a column
 *   (never dropped on unknown).
 * - 'notAmendment': the document is not an amendment; materiality
 *   does not apply. */
export type AmendmentMateriality = 'significant' | 'minor' | 'uncertain' | 'unknown' | 'notAmendment';

export function classifyAmendmentMateriality(col: {
  documentType?: string | null;
  minorChange?: boolean | null;
  significantChange?: boolean | null;
  materialityUncertain?: boolean | null;
  materialityConfirmed?: boolean | null;
} | null | undefined): AmendmentMateriality {
  if (!col) return 'unknown';
  if (normalizeDocumentType(col.documentType) !== 'amendment') return 'notAmendment';
  const minor = col.minorChange === true;
  const significant = col.significantChange === true;
  const sigFalse = col.significantChange === false;
  if (col.materialityUncertain === true && col.materialityConfirmed !== true) return 'uncertain';
  if (minor && significant) return 'uncertain';
  if (significant) return 'significant';
  if (minor || sigFalse) return 'minor';
  return 'unknown';
}

export interface DocumentColumn {
  documentName: string;
  documentType: string;
  /** Unknown until the reviewer types it — null, never a made-up date. */
  effectiveDate: string | null;
  /** Unknown until the reviewer types it — null, never a made-up date. */
  adoptionDate: string | null;
  phaseInPercent: number | null;
  /** Phase-in dollar amount, e.g. 80 for "$80" (v1.2.0). */
  phaseInAmount: number | null;
  /** Phase-in qualifying conditions, as text (v1.2.0). */
  phaseInNote: string | null;
  imageViewerDocumentNumbers: string[];
  /** True only when the reviewer confirmed this document was read in
   * full — the whole text extracted or pasted, all pages — and its
   * listed type is correct (v0.10.0, defect 4). Absent or false means
   * unconfirmed, never "complete by default": the file name alone
   * never establishes it (the classifier guesses the type from the
   * name, and a "full-document search" over a partly read document
   * proves nothing). A document-search N/A from this document cannot
   * reach final publication until this is true; an explicit quoted
   * sentence needs no confirmation. Set in Review; never guessed. */
  readComplete?: boolean;
  /** Whether the amendment's change is minor (v1.6.0). Preserved
   * through the scraper into the column — runScraper must pass these
   * through, never drop them (v0.10.0 audit: the footnote path was
   * unreachable because runScraper rebuilt the columns without
   * them). minorChange and significantChange are the reviewer's
   * classification of the change; both null means unknown — the
   * amendment keeps a column, never a guessed footnote. Both true is
   * a contradiction: materiality is uncertain (see
   * classifyAmendmentMateriality). */
  minorChange?: boolean | null;
  significantChange?: boolean | null;
  /** True when the reviewer is unsure whether the amendment's change
   * is minor or significant (v1.6.0). While true and unconfirmed the
   * amendment keeps a column and final publication is blocked until
   * the reviewer confirms a classification — never footnoted on a
   * guess. */
  materialityUncertain?: boolean;
  /** True when the reviewer confirmed the minor/significant
   * classification (v1.6.0). Clears materialityUncertain. */
  materialityConfirmed?: boolean;
  /** Short STE 100 summary of what a minor amendment changes
   * (v1.6.0), typed once by the reviewer in the document editor and
   * rendered verbatim in the footnote — never re-typed elsewhere
   * (single-entry rule). Null means no summary recorded: the
   * footnote names the document and its dates and says nothing about
   * the change, never an invented summary. */
  minorChangeSummary?: string | null;
  /** Whether the document's provisions affect a separated vested
   * employee (v1.6.0, plan-summary-rules.txt: provisions in effect
   * before the five-year window are documented only if they affect
   * one). Null means not established — the document is kept
   * provisionally and needs confirmation. */
  affectsSeparatedVested?: boolean | null;
  /** Whether the document's provisions affect a majority owner in
   * the plan population at DOPT (v1.6.0). Null means not established. */
  affectsMajorityOwner?: boolean | null;
  /** Per-date model (v1.4.0, defect D): adoption, effective, execution,
   * freeze, and termination dates kept apart, each with value, meaning,
   * source, and confirmation. Absent on pre-v1.4.0 columns. The flat
   * effectiveDate / adoptionDate stay the authoritative rendered values;
   * normalizeR5Json keeps them in step with dates.effective /
   * dates.adoption (single-entry rule: one value, entered once). */
  dates?: DocumentDates | null;
}

/** One BCV add-in call that produced a header rate. Confirmed mapping
 * (docs/RATES_PROVENANCE.md, pbgc-rates-r5-header-v1.1.2.xlsx): PPALSRATE
 * for the lump-sum segments, RATETIER for the annuity tiers, SPARR for
 * the SPARR field. No other function name is accepted. */
export interface RateProvenanceEntry {
  function: 'PPALSRATE' | 'RATETIER' | 'SPARR';
  inputs?: string;
  appliesTo?: 'lumpSumSegments' | 'annuity' | 'sparr';
  note?: string;
}

/** Legacy single-entry shape, kept for backward compatibility. */
export type RateProvenance = RateProvenanceEntry | RateProvenanceEntry[];

/** The three confirmed BCV add-in functions for header rates. */
export const RATE_FUNCTIONS = ['PPALSRATE', 'RATETIER', 'SPARR'] as const;

/** Normalize a rateProvenance value (single entry or array) to an array. */
export function rateProvenanceEntries(prov: RateProvenance | null | undefined): RateProvenanceEntry[] {
  if (!prov) return [];
  return Array.isArray(prov) ? prov : [prov];
}

/** The provenance entry for a rate kind, if one was supplied. */
export function rateProvenanceFor(
  prov: RateProvenance | null | undefined,
  fn: RateProvenanceEntry['function'],
): RateProvenanceEntry | null {
  const entries = rateProvenanceEntries(prov);
  return entries.find((e) => e.function === fn) ?? null;
}

/** Where one header fact came from (v1.3.0, v0.7.1 correction). The
 * source label is recorded where the fact arrived — the flex import
 * records its sourceType (TWG Memo, Trusteeship Agreement, cms-screens,
 * PIP, ...); the header form records "Actuary entry" for a fact the
 * actuary typed, and the reviewer can set any fact's source to a
 * repository document, the Book of Job, or a prior work product
 * ("PA_AMB contribution"). A fact with no entry here has an UNRECORDED
 * source — the contribution says so (non-blocking), never a guessed
 * source. The labels the header form offers are R5_HEADER_SOURCES in
 * contribution.js; an import label outside that list is still cited
 * verbatim as a repository document. */
export type HeaderSource = string;

export interface R5Json {
  /** Per-fact header sources, keyed by field name (planMetadata and
   * coverPage fields). Optional: absent means unrecorded. */
  headerSources?: Record<string, HeaderSource>;
  /** Working draft or approved final document (v1.4.0, defect C).
   * Absent means draft: only an explicit publish step (publishFinal in
   * generate.ts, after the final gate passes) sets 'final', and any
   * edit re-opens the document to 'draft'. */
  documentStatus?: 'draft' | 'final';
  planMetadata: {
    planName: string;
    planNumber?: string | null;
    /** ALL.CASE, text with leading zeros, never a number. Exactly 8 digits
     * (schema v1.6.1); the import validators and both gates refuse
     * anything else. */
    caseNumber: string;
    caseProcessingSection?: string | null;
    actuary?: string | null;
    auditor?: string | null;
    employerStatus?: string | null;
    successorPlan?: string | null;
    planAssets?: number | null;
    sparr?: number | null;
    fundingStatus?: string | null;
    /** Effective date of the ORIGINAL plan (v1.5.0, P0-5). A separate,
     * source-supported field: the original plan's effective date can
     * precede the oldest summarized document, so it is NEVER filled
     * automatically from documentColumns[0].effectiveDate. Null means
     * unknown — the shell's "Effective Date of Original Plan" row is
     * left blank. When the value equals D1's effective date because
     * D1 IS the original plan, `originalPlanEffectiveDateSource`
     * must record that establishment explicitly. */
    originalPlanEffectiveDate?: string | null;
    /** How the original plan effective date was established (v1.5.0,
     * P0-5). E.g. "D1 (full plan document, effective 2011-01-01)
     * established as the original plan — no earlier plan document in
     * the Plan Document List". */
    originalPlanEffectiveDateSource?: string | null;
  };
  coverPage: {
    dopt: string;
    dotr?: string | null;
    nodDate?: string | null;
    noitDate?: string | null;
    bpd?: string | null;
    dobf?: string | null;
    facilityClosingDate?: string | null;
    pbgcLumpSumImmediateRate?: number | null;
    pbgcLumpSumDeferralRate?: number | null;
    pbgcAnnuityRate?: number | null;
    pbgcLumpSumSegments?: Array<{ period: string; rate: number }> | null;
    pbgcAnnuitySchedule?: Array<{ period: string; rate: number }> | null;
    /** BCV add-in provenance, when a rate was calculated. Absent = no rate. */
    rateProvenance?: RateProvenance | null;
    [key: string]: unknown;
  };
  documentColumns: DocumentColumn[];
  /** v1.1.0: one answer per document column, in documentColumns order
   * (index 0 = D1). A legacy v1.0.0 single answer object is normalized
   * to the D1 answer on import (see normalizeR5Json). */
  provisions: Record<string, ProvisionAnswers>;
}

/** The 61 r5-items fields, in order (mirrors provisionRows.ITEM_QUESTIONS). */
export const PROVISION_FIELDS: string[] = [
  'adoptionDate', 'planAnniversary', 'groupsCovered', 'eligibilityRequirements',
  'participationDate', 'normalRetirementAgeService', 'normalRetirementStartDate',
  'earlyUnreducedAgeService', 'earlyReducedAgeService', 'earlyRetirementStartDate',
  'deferredVestedNormalAgeService', 'deferredVestedEarlyAgeService', 'lateRetirement',
  'disabilityEligibility', 'eligibilityParticipationService', 'vestingService',
  'benefitService', 'otherService', 'accruedBenefitFormula', 'accrualFactor',
  'shortServiceFactor', 'compensationUsed', 'averageCompensation',
  'coveredCompensationIntegrated', 'piaOffset', 'cashBalanceInitialBalance',
  'cashBalanceBenefitCredit', 'cashBalanceInterestCredit', 'cashBalanceInterestTiming',
  'cashBalanceAnnuityConversionFactor', 'cashBalanceAnnuityConversionMethod',
  'supplementalEligibility', 'supplementalAmount', 'supplementalDuration',
  'normalSingleForm', 'normalMarriedForm', 'formConversionBasis',
  'earlyRetirementAdjustment', 'lateRetirementAdjustment', 'suspensionOfBenefits',
  'disabilityBenefit', 'preRetirementDeathBenefit', 'postRetirementDeathBenefit',
  'vestingScheduleDeferred', 'cashOutDeferred', 'oneYearBreakInService',
  'transferProvisions', 'mandatoryEECContributions', 'mandatoryEECInterest',
  'mandatoryEECWithdrawn', 'voluntaryEEC', 'topHeavy', 'topHeavyMinimumAppliesToKey',
  'topHeavyService', 'topHeavyAverageCompensation', 'topHeavyMinimumFormula',
  'topHeavyVesting', 'defaultActuarialEquivalence', 'consensualLumpSum',
  'additionalProvisions', 'majorityOwners',
];

/** Normalize parsed R5 JSON to the v1.1.0 shape: every one of the 61
 * provision fields becomes an array with one answer per document
 * column. Legacy single-answer entries are placed at the column their
 * citation names (v0.11.2 rule; D1 if the citation names no column or
 * more than one); fields with no entry at all become missing answers
 * (never guessed). */
export function normalizeR5Json(data: unknown): R5Json {
  const d = data as R5Json;
  const docCount = Array.isArray(d.documentColumns) ? Math.max(1, d.documentColumns.length) : 1;
  const provisions: Record<string, ProvisionAnswers> = {};
  const src = (d.provisions ?? {}) as Record<string, unknown>;
  for (const field of PROVISION_FIELDS) {
    provisions[field] = normalizeProvisionAnswers(src[field], docCount, d.documentColumns);
  }
  // Keep any extra (unknown) provision keys, normalized the same way.
  for (const field of Object.keys(src)) {
    if (!(field in provisions)) provisions[field] = normalizeProvisionAnswers(src[field], docCount, d.documentColumns);
  }
  // Unknown dates / phase-in fields are null, never a made-up date.
  // Single-entry rule (v1.4.0, defect D): when a column carries the
  // per-date model (`dates`), the flat effectiveDate / adoptionDate and
  // dates.effective / dates.adoption are kept in step — the flat field
  // is the authoritative rendered value, so when both are present the
  // dates entry follows the flat field, and when only the dates entry
  // has a value the flat field takes it. A column with no `dates`
  // passes through unchanged, so v1.3.0 files normalize exactly as
  // before (their canonical contribution input is untouched).
  const documentColumns = (Array.isArray(d.documentColumns) ? d.documentColumns : []).map((c) => {
    const col: DocumentColumn = {
      ...c,
      effectiveDate: c.effectiveDate ?? null,
      adoptionDate: c.adoptionDate ?? null,
      phaseInPercent: c.phaseInPercent ?? null,
      phaseInAmount: c.phaseInAmount ?? null,
      phaseInNote: c.phaseInNote ?? null,
      // v1.6.0 classification fields (minorChange, significantChange,
      // materialityUncertain, materialityConfirmed, minorChangeSummary,
      // affectsSeparatedVested, affectsMajorityOwner) pass through
      // unchanged via the spread above when present, and stay absent
      // when absent — like `dates` in v1.4.0, so pre-v1.6.0 data
      // normalizes exactly as before. Null means unknown, never a
      // guessed classification.
    };
    const dates = (c as DocumentColumn).dates;
    if (dates && typeof dates === 'object') {
      const next: DocumentDates = { ...(dates as DocumentDates) };
      ([
        ['effective', 'effectiveDate'],
        ['adoption', 'adoptionDate'],
      ] as Array<['effective' | 'adoption', 'effectiveDate' | 'adoptionDate']>).forEach(([kind, flat]) => {
        const entry = (next as DocumentDates)[kind];
        if (entry && typeof entry === 'object') {
          if (col[flat] !== null && col[flat] !== undefined && col[flat] !== '') {
            next[kind] = { ...entry, value: col[flat] };
          } else if (entry.value !== null && entry.value !== undefined && entry.value !== '') {
            col[flat] = entry.value;
          }
        }
      });
      col.dates = next;
    }
    return col;
  });
  // Header sources pass through unchanged when present; absent means
  // unrecorded (never a guessed source). A non-object value is dropped,
  // and the key is omitted entirely when absent so the canonical
  // contribution input is unchanged for data without sources.
  const out: R5Json = { ...d, documentColumns, provisions };
  if (d.headerSources && typeof d.headerSources === 'object' && !Array.isArray(d.headerSources)) {
    out.headerSources = d.headerSources;
  } else {
    delete (out as unknown as Record<string, unknown>).headerSources;
  }
  return out;
}
