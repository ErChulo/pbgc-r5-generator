# Document text extraction — v0.4.0 (2026-11-08), reading-order fix v0.4.6

Upload a `.docx` or `.pdf` plan document and the app reads its text
itself, inside the single HTML file. No server, no fetch, no OCR.
Source: `packages/module-1-r5/src/extract.js` (plain JS, `globalThis.R5Extract`),
inlined into `r5-generator.html` by `scripts/build_single_file.py`.
Tests: `packages/module-1-r5/src/extract.test.ts` (9 tests).

## What it does

- **.docx** — a `.docx` is a ZIP. `readZip()` parses the central
  directory, `inflate()` (small RFC 1951 DEFLATE inflater, written for
  this project) inflates DEFLATE entries, and `extractDocx()` reads
  `word/document.xml` paragraph by paragraph (`w:p` / `w:t`, paragraph
  breaks kept, table cells as their own lines). Stored entries
  (method 0) and deflated entries (method 8) both work.
- **.pdf** — a MINIMAL text extractor, not a full PDF reader. It finds
  content streams, inflates FlateDecode streams, and reads `Tj` / `TJ` /
  `'` / `"` text operators. Fragments are reassembled in **visual
  reading order, not content-stream order** (`orderFragsByLine`, v0.4.6):
  fragments are grouped into lines by their `Tm` y (tolerance 4pt),
  lines are sorted top-to-bottom, fragments within a line left-to-right
  — an OCR layer draws a two-column table column by column, so raw
  stream order would read "all years, then all percentages". `Td`
  offsets are glyph-space units (1 em = 1000) and are scaled by
  fontSize/1000; the text position advances by estimated width after
  each `Tj`/`TJ` (v0.4.6 — before that, a "-30.273 -0.91 Td" kerning
  nudge moved a word ~30pt left and swapped words). Literal strings
  (PDF escapes, octal codes) and hex strings (UTF-16BE when the bytes
  look like it, else WinAnsi / latin-1) are handled; WinAnsi bytes
  0x80–0x9F are mapped. Fragments that are mostly control bytes
  (binary font/image streams that happen to contain `(...)` or `BT`)
  are dropped.
- **Upload wiring** — choosing a `.docx` / `.pdf` shows "Extracting
  text from …", stores the text as `d.text`, and re-classifies the
  document from the extracted text, not just the file name. The Run
  deterministic scraper step reads `d.text` like any other document.
  A failed extraction **never drops the document**: it is kept,
  classified from its name, and the error is shown with paste as the
  fallback.

## pdf.js — evaluated, NOT vendored

The legacy pdf.js build is ~1 MB minified plus a ~1 MB worker. That
would triple the single file, and its worker cannot run from `file://`
without a Blob-worker hack. The minimal extractor already handles the
common case — including the user's two scanned-with-OCR-layer sample
PDFs — at ~20 KB. This is a deliberate trade, not a missing step.

## Honest limits

- **No OCR.** A scanned image-only PDF has no text layer and returns
  (nearly) no text. That is reported plainly ("No text layer found in
  this PDF…"), not hidden. Paste the text instead, or use the scraper
  prompt. The two sample PDFs below DO have OCR text layers, which is
  why they extract.
- **No encrypted PDFs.** No ToUnicode CMaps are parsed; literal
  strings are read as WinAnsi. Text hidden behind embedded-font glyph
  codes with no readable strings will come out as garbage or nothing.
- **Page count is an estimate when the page tree is compressed.**
  Blonder Tongue keeps its page tree in compressed object streams, so
  `/Type /Page` is not visible in the raw bytes; the page count then
  falls back to the number of content streams that yielded text
  (one per page in OCR-layer PDFs). St. Rose counts pages directly.
- **OCR noise stays noise.** The extracted text keeps the OCR layer's
  errors (e.g. "NOH-CONTRACT", "Amend~d"). The scraper normalises
  some of it; a badly OCR'd sentence simply fails to match and is
  reported missing for human review.

## Bugs found while building (fixed, with tests)

- **zlib header check too narrow.** `inflateZlib` only accepted the
  `0x78` CMF byte. The sample PDFs use `0x68 0xDE` (32K window), so
  their streams were decoded with the 2-byte header still attached
  and produced garbage / "unexpected end of data". The check now
  accepts any CMF whose low nibble is 8 (CM = deflate) with a valid
  mod-31 checksum, else falls back to raw deflate.
- **TJ array operator missed.** After a `]` the parser checked for
  `TJ` on text starting with `]`, so TJ-array text was never pushed.
  Fixed; the test fixture's TJ array and UTF-16BE hex string now
  extract correctly.
- **Stream order is not reading order (v0.4.6).** Fragments were
  concatenated in content-stream order, so two-column tables came
  out column by column. Fixed with `orderFragsByLine` (see above);
  the Blond §5.01 unit-benefit table now reads as row-joined lines.
- **`Td` read as device points (v0.4.6).** `Td` operands are
  glyph-space units; the parser added them as points, so a kerning
  nudge moved a word ~30pt left and an x-sort swapped words
  ("derived Employer from"). Fixed by scaling `Td` by fontSize/1000
  and advancing x by estimated text width after each `Tj`/`TJ`.

## End-to-end results (2026-11-08, run in Node with the same JS the
## HTML file inlines; scraper = compromise.js + PBGC lexicon)

| Document | Pages | Chars extracted | Scraper present / N/A / missing / ambiguous |
|---|---|---|---|
| Plan Summary Shell .docx (template, not a plan) | — | 2,760 | 13 / 0 / 48 / 0 — the 13 "present" are false positives from shell labels (e.g. "Top-Heavy" as a heading), not plan provisions. The shell is a template; do not read scraper results off it. |
| Synthetic test .docx (4 invented paragraphs) | — | 643 | 3 / 0 / 58 / 0 — eligibility, normal retirement age/service, accrued benefit formula. Correct: only those three were evidenced. |
| Synthetic text PDF (1 page, FlateDecode, Tj) | 1 | 443 | 3 / 0 / 58 / 0 — same three items. |
| St. Rose 1985, scanned with OCR layer, 71 pp | 71 | 139,396 (v0.4.6 reassembly; was 139,326) | 39 / 15 / 7 / 0 after the 2026-11-08 recall fix (was 13 / 5 / 42 / 1). |
| Blonder Tongue 2006, scanned with OCR layer, 106 pp | 106* | 244,264 (v0.4.6 reassembly; was 244,159) | 41 / 19 / 1 / 0 after the fix (was 17 / 0 / 39 / 5). |

\* Page count via the content-stream fallback (see limits above).

**Measurement note (v0.4.6):** the scraper counts in this table are
measured on app-extracted text — the extractor above — not on
pdftotext. The v0.4.5 numbers were pdftotext-measured and overstated
what the app itself found; v0.4.6 closes the gap (app and pdftotext
counts identical on both documents, same values).

Extraction time: St. Rose 71 pp in ~0.8 s, Blond 106 pp in ~1.1 s
(Node, same JS). The scraper counts above are proposals only — the
review queue and generate gate are unchanged, and per-document values
are still one answer per provision (OPEN_ITEMS.md item 4).

## User steps

1. Open `r5-generator.html`, Step 1 Upload → Choose documents →
   pick a `.docx` or `.pdf` (or `.txt` / `.md`).
2. "Extracting text from …" appears, then the document is listed
   with "text extracted: N chars from M page(s)" — or, on failure,
   the plain-language error and a paste fallback.
3. Continue to Scrape → Run deterministic scraper. The extracted
   text is scraped like pasted text.

## v0.9.0 notes (P0-4 — PDF page-tree extraction)

Root cause of the reported bug (one-page PDF, two text streams →
three page entries, duplicated text): the old extractor scanned the
raw bytes for the word `stream`, which also matched inside
`endstream`. After each real stream it found a phantom stream
starting at that `endstream` line, whose bytes ran to the next
stream's `endstream` — so the next stream's text was parsed twice,
and with no page map the phantom counted as an extra page. It also
never used `/Length`, and assigned pages in raw file order instead
of page-tree order.

Fix (`packages/module-1-r5/src/extract.js`):

- `findPdfStreams(latin, bytes)`: finds streams BY OBJECT (`N 0 obj
  … endobj` bodies). The stream keyword must follow the dict's
  closing `>>` (only whitespace between) and be followed by LF,
  CRLF, or CR — real files write `…/W[1 2 1]>>stream\r\n`, with no
  line break before `stream`, so requiring one missed every stream
  in them. Anchoring on `>>` still excludes `endstream` and any
  `stream` inside binary data. Bytes are sliced by a direct-number
  `/Length` only (an indirect `/Length N 0 R` is not trusted — N
  would be the object number); otherwise the endstream search
  requires a line break before `endstream` and a non-letter after
  it. Each stream is returned once, with its object number and dict.
- `pdfPageMap`: walks Catalog → `/Pages` → `/Kids` in order
  (recursive, nested `/Pages` handled) and maps `/Contents` refs
  (single or array) to pages. Tree order is authoritative. Falls
  back to the old file-order scan only when the tree is unwalkable;
  returns null when no page objects are visible.
- `extractPdf` skips object streams, xref streams, and image
  XObjects. Page numbering is `'object'` when the tree covers every
  text stream, `'stream-order'` as before when the tree is merely
  absent, and `'unknown'` when the structure is compressed
  (`/ObjStm` / `/XRef`) and no reliable page identification is
  possible — then `pages` is null, each `pageTexts[].page` is null,
  `firstTextPage` is null, and the text is joined with `'\n\n'`
  (never `'\n\f\n'`), so the scraper cannot count sequential pages
  and invent citations. A page number is never presented as
  verified unless the tree produced it: `pageVerified` is true only
  for `'object'`, and each page entry carries `verified`. The
  `compressedStructure` flag is reported on both success and
  no-text returns.

Acceptance (`scripts/verify_pdf_pages.cjs`, 32 checks, all passing
against the built HTML): one page with two streams (uncompressed
and FlateDecode) → exactly ONE page, no duplicated text; three
pages with several streams per page, with "page 2" text mapping to
page 2; `/Kids` order beating file order; a stream without
`/Length` extracting once; compressed structure → unknown pages
with text intact; `findPdfStreams` finding each stream once, by
object. The two sample PDFs still extract: St. Rose 71 pages
(`object`, verified, 139,466 chars), Blond pages unknown (tree in
compressed object streams; was a stream-order estimate of 106),
text intact (244,264 chars).

Regression note: the recall counts on the two sample plans changed
in the same window — St. Rose 38/8/14/1 and Blond 40/15/5/1,
against the v0.8.0 baseline of 39/15/7/0 and 41/19/1/0. Probed and
traced to the raw scraper output (`scrapePlanText` on the `.txt`
versions, before any reconciliation): the reconciliation is
identity on single-document runs, and the PDF extractor is not in
that path at all. The change is in `scrape.js` (Worker 1's file,
concurrent edits) — not in extraction or reconciliation.
