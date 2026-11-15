// Pure UI helpers for the single-file app (v0.4.10), tested here and
// mirrored in plain JavaScript in r5-generator.html (the HTML cannot
// import TypeScript modules, so the two copies must stay in step).
// None of these touch the .docx bytes: sharing re-uses the same Blob
// the download button saves.

import type {
  DocumentColumn,
  DocumentDateEntry,
  DocumentDateKind,
  DocumentDates,
  ProvisionAnswer,
} from './types';
import { DOCUMENT_DATE_MEANINGS, makeDocumentDateEntry } from './types';

/** True for iPhone / iPad / iPod user-agent strings. */
export function isIOSDevice(userAgent: string): boolean {
  return /iPad|iPhone|iPod/.test(userAgent || '');
}

export interface ShareNavigator {
  share?: (data: { files: unknown[] }) => unknown;
  canShare?: (data: { files: unknown[] }) => boolean;
}

/**
 * True only when the browser can share this exact file (Web Share API
 * level 2). Every failure mode — no navigator.share, no canShare,
 * canShare says no, canShare throws — is false, never an exception,
 * so the Share button simply does not appear on browsers that cannot
 * do it. The caller passes the real File object (same Blob as the
 * download path), so a "true" here means the share sheet will accept
 * the file it is handed.
 */
export function canShareFile(
  nav: ShareNavigator | null | undefined,
  file: unknown,
): boolean {
  try {
    return !!(
      nav &&
      typeof nav.share === 'function' &&
      typeof nav.canShare === 'function' &&
      nav.canShare({ files: [file] })
    );
  } catch {
    return false;
  }
}

export interface ScrollTarget {
  scrollIntoView?: (options?: { behavior?: string; block?: string }) => void;
  focus?: (options?: { preventScroll?: boolean }) => void;
  disabled?: boolean;
}

export interface ScrollDocument {
  getElementById: (id: string) => ScrollTarget | null;
}

/**
 * Bring the "Continue to Generate" button to the user after a bulk
 * approve, instead of leaving them at the top of the 61-item list.
 * Smooth scroll, centred, with a plain scrollIntoView() fallback for
 * browsers that reject the options object, and no scrollIntoView at
 * all. Focus moves to the button when it is enabled; a still-disabled
 * button (gate blocked) is scrolled to but not focused, because a
 * disabled button cannot take focus — the blocking reason is printed
 * next to it, so the user lands exactly where the next action is.
 * Scrolling and focus are conveniences: they never throw. Returns
 * false only when the button does not exist.
 */
export function scrollToNextStep(
  doc: ScrollDocument,
  buttonId = 'continue-to-generate',
): boolean {
  const el = doc.getElementById(buttonId);
  if (!el) return false;
  try {
    if (typeof el.scrollIntoView === 'function') {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch {
        el.scrollIntoView();
      }
    }
  } catch {
    // Scrolling is a convenience — never block the review.
  }
  try {
    if (!el.disabled && typeof el.focus === 'function') {
      el.focus({ preventScroll: true });
    }
  } catch {
    // Focus is a convenience — never block the review.
  }
  return true;
}

// ---------------------------------------------------------------------------
// Defect D — per-date classification of a document.
// ---------------------------------------------------------------------------

const DATE_MONTHS: Record<string, string> = {
  january: '01', february: '02', march: '03', april: '04', may: '05', june: '06',
  july: '07', august: '08', september: '09', october: '10', november: '11', december: '12',
  jan: '01', feb: '02', mar: '03', apr: '04', jun: '06', jul: '07', aug: '08',
  sep: '09', sept: '09', oct: '10', nov: '11', dec: '12',
};

const MONTH_NAMES = Object.keys(DATE_MONTHS).join('|');

/* Dates in the forms the app already reads: ISO, MM/DD/YYYY, and
   "Month D, YYYY" / "D Month YYYY". One global pattern so every date
   found also carries its position (needed to tell labelled dates from
   unlabelled ones). */
const DATE_RE = new RegExp(
  '(\\d{4})-(\\d{2})-(\\d{2})' +
    '|(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})' +
    '|((?:' + MONTH_NAMES + ')\\.?)\\s+(\\d{1,2}),?\\s+(\\d{4})' +
    '|(\\d{1,2})\\s+((?:' + MONTH_NAMES + ')\\.?)\\s+(\\d{4})',
  'gi',
);

interface FoundDate {
  value: string;
  index: number;
  length: number;
}

function dateFromMatch(m: RegExpExecArray): string | null {
  const pad = (s: string) => ('0' + s).slice(-2);
  if (m[1]) return `${m[1]}-${m[2]}-${m[3]}`;
  if (m[4]) return `${m[6]}-${pad(m[4])}-${pad(m[5])}`;
  if (m[7]) {
    const mo = DATE_MONTHS[m[7].replace('.', '').toLowerCase()];
    if (mo) return `${m[9]}-${mo}-${pad(m[8])}`;
  }
  if (m[10]) {
    const mo = DATE_MONTHS[m[11].replace('.', '').toLowerCase()];
    if (mo) return `${m[12]}-${mo}-${pad(m[10])}`;
  }
  return null;
}

function findDates(text: string): FoundDate[] {
  const out: FoundDate[] = [];
  DATE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = DATE_RE.exec(text)) !== null) {
    const value = dateFromMatch(m);
    if (value) out.push({ value, index: m.index, length: m[0].length });
    if (m[0].length === 0) DATE_RE.lastIndex++;
  }
  return out;
}

/* Label phrases that establish what a date IS. A date counts for a
 * kind only when it sits next to one of these labels — the label is
 * what establishes the meaning. The old classifier took the first
 * date found anywhere in the text as the effective date; this one
 * never does that. */
const DATE_LABELS: Record<DocumentDateKind, RegExp[]> = {
  effective: [/effective\s+date/gi, /effective\s+as\s+of/gi, /date\s+effective/gi],
  adoption: [/adoption\s+date/gi, /date\s+of\s+adoption/gi, /adopted\s+(on|as\s+of)/gi],
  execution: [/execution\s+date/gi, /date\s+of\s+execution/gi, /executed\s+(on|as\s+of)?/gi, /signed\s+(on|as\s+of)?/gi],
  freeze: [
    /benefit\s+freeze\s+date/gi,
    /date\s+of\s+benefit\s+freeze/gi,
    /freeze\s+date/gi,
    /frozen\s+(effective|as\s+of)/gi,
    /accruals\s+(ceased|frozen|freeze)/gi,
  ],
  termination: [
    /plan\s+termination\s+date/gi,
    /termination\s+date/gi,
    /date\s+of\s+(plan\s+)?termination/gi,
    /terminated\s+(effective|as\s+of)/gi,
  ],
};

const ALL_DATE_KINDS: DocumentDateKind[] = ['adoption', 'effective', 'execution', 'freeze', 'termination'];

/** An empty per-date model: every date unknown, never a made-up date. */
export function blankDocumentDates(): DocumentDates {
  const dates = {} as DocumentDates;
  for (const kind of ALL_DATE_KINDS) {
    dates[kind] = makeDocumentDateEntry(null, DOCUMENT_DATE_MEANINGS[kind], null, false);
  }
  dates.unlabelledDates = [];
  return dates;
}

/**
 * Classify the dates of one document, each apart from the others.
 * `name` is the file name, `text` the extracted document text.
 * A date is assigned to a role ONLY when it sits next to a label
 * that says what it is ("Effective Date: January 1, 2011"). A date
 * with no label is listed in `unlabelledDates` for the reviewer to
 * place — never assigned to a role by the app, and never taken as
 * the effective date. Two different dates claiming one role give a
 * conflict (value null) instead of a pick. An unknown date stays
 * null. Replaces the old classifyFile date behaviour (first date
 * found = effective date; adoption always null); the HTML mirror
 * must call this and apply the result with applyClassifiedDates.
 */
export function classifyDocumentDates(name: string, text: string): DocumentDates {
  const src = `${name || ''}\n${text || ''}`;
  const dates = findDates(src);
  const used = new Set<number>(); // indexes into `dates` claimed by a label
  const out = blankDocumentDates();

  for (const kind of ALL_DATE_KINDS) {
    const found: Array<{ value: string; snippet: string }> = [];
    for (const label of DATE_LABELS[kind]) {
      label.lastIndex = 0;
      let lm: RegExpExecArray | null;
      while ((lm = label.exec(src)) !== null) {
        const labelIndex = lm.index;
        const afterStart = labelIndex + lm[0].length;
        // The date must come before the next sentence boundary after
        // the label: a date in a later sentence belongs to that
        // sentence, not to this label ("Accruals ceased on that date.
        // Plan Termination Date: June 30, 2025" — the June date is
        // not the freeze date). A period inside a section number
        // ("Section 2.1") is not a boundary.
        const after = dates.find((d) => {
          if (d.index < afterStart || d.index >= afterStart + 80) return false;
          return !/\.\s/.test(src.slice(afterStart, d.index));
        });
        const before =
          after ??
          [...dates].reverse().find((d) => d.index + d.length <= labelIndex && d.index >= labelIndex - 40);
        const hit = after ?? before;
        if (hit) {
          const start = Math.max(0, lm.index - 10);
          const end = Math.min(src.length, hit.index + hit.length + 10);
          found.push({
            value: hit.value,
            snippet: src.slice(start, end).replace(/\s+/g, ' ').trim().slice(0, 120),
          });
          used.add(dates.indexOf(hit));
        }
        if (lm[0].length === 0) label.lastIndex++;
      }
    }
    const distinct = [...new Set(found.map((f) => f.value))];
    if (distinct.length === 1) {
      out[kind] = makeDocumentDateEntry(distinct[0], DOCUMENT_DATE_MEANINGS[kind], found[0].snippet, true);
    } else if (distinct.length > 1) {
      out[kind] = makeDocumentDateEntry(
        null,
        DOCUMENT_DATE_MEANINGS[kind],
        found[0].snippet,
        false,
        `Two dates for the ${kind} date: ${distinct.join(', ')} — pick one.`,
      );
    }
  }

  const unlabelled: string[] = [];
  dates.forEach((d, i) => {
    if (!used.has(i) && !unlabelled.includes(d.value)) unlabelled.push(d.value);
  });
  out.unlabelledDates = unlabelled.slice(0, 5);
  return out;
}

/** True when a date entry needs the reviewer's confirmation before
 * final publication: it has a value that was never confirmed, and its
 * source does not establish what the date is (no source, or a source
 * marked as an unlabelled classifier guess). A value typed by the
 * actuary under a labelled field, or found next to an explicit label,
 * is confirmed and needs nothing. */
export function dateNeedsConfirmation(entry: DocumentDateEntry | null | undefined): boolean {
  if (!entry) return false;
  if (entry.value === null || entry.value === undefined || entry.value === '') return false;
  if (entry.confirmed) return false;
  return (
    entry.source === null ||
    entry.source === undefined ||
    entry.source === '' ||
    /^classifier:unlabelled/i.test(entry.source)
  );
}

export interface ClassifiedDatesResult {
  column: DocumentColumn;
  /** Short lines of what was filled, e.g. "effective date 2011-01-01". */
  filled: string[];
  /** Short lines of what disagreed and was left alone. */
  conflicts: string[];
}

/**
 * Apply classified dates to a document column (single-entry rule).
 * Fills only values the column does not already have — a value the
 * actuary already entered (by JSON upload or GUI typing) is never
 * overwritten and never asked for again. A classifier date that
 * disagrees with an entered value is reported as a conflict and the
 * entered value is kept. Classifier conflicts are carried onto the
 * dates entries so the final gate sees them. Returns the new column
 * plus filled / conflict lines for the UI. */
export function applyClassifiedDates(
  column: DocumentColumn,
  classified: DocumentDates,
): ClassifiedDatesResult {
  const next: DocumentColumn = { ...column };
  const filled: string[] = [];
  const conflicts: string[] = [];

  for (const kind of ['effective', 'adoption'] as const) {
    const entry = classified[kind];
    const flat = kind === 'effective' ? 'effectiveDate' : 'adoptionDate';
    if (entry?.value) {
      if (next[flat] === null || next[flat] === undefined || next[flat] === '') {
        next[flat] = entry.value;
        filled.push(`${kind} date ${entry.value}`);
      } else if (next[flat] !== entry.value) {
        conflicts.push(
          `The ${kind} date in the file (${next[flat]}) differs from the classified date (${entry.value}) — the entered date was kept.`,
        );
      }
    }
  }

  const prev = next.dates;
  const nextDates: DocumentDates = prev ? { ...prev } : blankDocumentDates();
  for (const kind of ALL_DATE_KINDS) {
    const entry = classified[kind];
    if (!entry) continue;
    const cur = nextDates[kind];
    if ((!cur || cur.value === null || cur.value === '') && entry.value) {
      nextDates[kind] = { ...entry };
      if (!filled.includes(`${kind} date ${entry.value}`)) filled.push(`${kind} date ${entry.value}`);
    } else if (cur?.value && entry.value && cur.value !== entry.value) {
      conflicts.push(
        `The ${kind} date in the file (${cur.value}) differs from the classified date (${entry.value}) — the entered date was kept.`,
      );
    }
    if (entry.conflict && (!cur || !cur.conflict)) {
      nextDates[kind] = { ...(nextDates[kind] ?? entry), conflict: entry.conflict };
    }
  }
  if (classified.unlabelledDates?.length && !nextDates.unlabelledDates?.length) {
    nextDates.unlabelledDates = [...classified.unlabelledDates];
  }
  next.dates = nextDates;
  return { column: next, filled, conflicts };
}

/** Short Review-row message when a citation needs verification
 * (defect B): the citation page is unknown and no reviewer has
 * verified it yet. Null when nothing needs verifying. STE 100. */
export function citationVerificationMessage(answer: ProvisionAnswer | undefined): string | null {
  if (!answer) return null;
  if (answer.status !== 'present' && answer.status !== 'ambiguous') return null;
  const page = answer.citation?.page;
  if ((page === null || page === undefined || page === '') && !answer.citationVerified) {
    return 'Page unknown — check the document and confirm the page before final approval.';
  }
  return null;
}
