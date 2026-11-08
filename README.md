# PBGC R5 Generator

Generator of the actual R5 work product — the Plan Summary — for PBGC
terminated-plan casework.

## OFFICE CONSTRAINT — read first

In the office, only the **file protocol** is available: no serving, no
server calls, no Node, no Python, no npm, nothing else. Any app for
office use must therefore be a **single HTML file, opened directly
(file://)** — an SPA in one file.

**The office deliverable is `r5-generator.html` (repo root).** It is one
self-contained file: CSS in `<style>`, JavaScript in one `<script>`,
all data embedded. No build step, no dev server, no `fetch()`, no CDN,
no external files, no ES modules, no external fonts (Public Sans falls
back to system fonts). Double-click it to open it; it works offline.

**Use it like this:**

1. Double-click `r5-generator.html`.
2. Press **Try the demo** (invented Riverbend plan, no real data) — or
   upload your plan documents.
3. Review the 61 items (approve / edit / reject). Generate stays
   locked until all are approved or N/A.
4. Press **Generate the .docx**, then **Download** the filled Plan
   Summary Word document.

The Vite + React + TypeScript app in `apps/r5-gui/` is **development
reference only** — it is NOT the office deliverable and does not meet
the office constraint. Do not give it to an office user as the app.

## What it does

1. **Scraper → JSON.** Plan documents, amendments, and restatements are
   scraped (with human review) into JSON per `schema/r5.schema.json` —
   the 61 items from `r5-items.txt`, guided by `plan-summary-rules.txt`
   (08/03/2023).
2. **GUI generator → Word document.** Approved JSON is fed into a GUI app
   that fills the actual Plan Summary shell (`Plan Summary Shell.docx`)
   and outputs a finished R5 Word document.

## Rules the generator must follow

- **Three-column rule:** only three document columns are allowed in the
  shell's provisions table. Documents 4–6 go in a repeated provisions
  block underneath the first three, with the same row labels, then 7–9,
  and so on.
- **Header:** both the plan name AND the plan number go in the header's
  Plan Name cell (the shell has no separate Plan Number row).
- **PBGC rates:** header rates are **Calculated** using BCV add-in
  functions, with provenance — never a typed rate without it.
- **No LLM in the calculation / generation path.** The generator is
  deterministic. Human approval is a gate. An audit log is mandatory.
- **Synthetic data only** for development. No live case data, no
  participant-level census rows.
- **STE 100 minimal style** for provision values and citations
  (`docs/STE100_STYLE.md`): each value is the smallest string that
  conveys the meaning, and each citation is a minimal code
  (`D1 §2.1 p3`), not the full document name repeated in every cell.

## Design

The UI is built with the PBGC Design System
(`ErChulo/pbgc-design-system`, `docs/DESIGN.md` v1.0.0 RC) — see
`docs/PBGC_DESIGN_SYSTEM_DESIGN.md` and `docs/tailwind.config.js` in this
repo. React + Vite + Tailwind CSS, with a Storybook workbench for the UI
components. Do not invent a design; if the design system is missing a
component or token the R5 generator needs, propose the update to the
design system — do not change it unilaterally.

## The deterministic scraper (v0.3.0)

The scraper is built, in `packages/module-1-r5/src/scrape.js` (plain JS,
no build step) with a PBGC lexicon in `lexicon.js`, and inlined into
`r5-generator.html` together with **compromise.js 14.14.4** (MIT,
vendored at `vendor/compromise-14.14.4.js`, loaded as browser global
`window.nlp`). The library is inlined, not fetched — the single file
stays offline and self-contained (517 KB total with extraction, v0.4.0).

How it works: the uploaded (.docx/.pdf/.txt/.md — see "Document text
extraction" below) or pasted document text is split into sentences,
each carrying the plan section it sits under.
compromise.js shape patterns (`#Value years of service`, `age #Value`,
`#Value percent of average compensation`, money, dates) plus
deterministic regex rules (dates, fractions, written numbers like
"fifty-fifth (55)" and "five hundred") propose one STE 100 minimal
value per R5 item, with a citation code (`D1 §x sN` — section +
sentence number, since pasted text has no page numbers) and a minimal
audit trail. If compromise.js is absent, the same regex rules run
alone (tested). No match → `missing` (never guessed). Two conflicting
values → `ambiguous` with both in the note. An explicit "no such
provision" sentence → `notApplicable`. The scraper proposes only —
the review queue and the generate gate are unchanged.

Verbiage sources: the two user-provided sample plan documents (St. Rose
1985, Blonder Tongue 2006 — patterns only, no real plan identity in
the demo) and the Defined Benefit Answer Book (theory chapters 6–10,
18, 20–21, 23, 26–27). Patterns and short example phrases with
document/section citations are recorded in `docs/SCRAPER_PATTERNS.md`.
No long passages are copied into the repo.

Honest precision on the synthetic test text (50 sentences, invented
Riverbend-style paragraphs in varied wording mirroring the real
documents): **38 present, 0 ambiguous, 14 notApplicable, 9 missing**
of the 61 items. The 9 missing are genuinely un-evidenced in that
text (no early-unreduced provision, no EEC, no PIA offset, no
covered-compensation integration, no additional provisions) — that is
correct behaviour, not a bug. A second corpus of verbatim-style
St. Rose / Blond excerpts found 10–11 of the items it evidences,
including the graded and cliff vesting tables and the 1/15–1/30
reduction.

## Document text extraction (v0.4.0)

`packages/module-1-r5/src/extract.js` (plain JS, `globalThis.R5Extract`,
~20 KB inlined) reads text out of uploaded documents inside the single
file — see `docs/EXTRACTION.md` for the full detail, the pdf.js decision
(evaluated, not vendored: ~2 MB and a worker that cannot run from
`file://`), and the honest limits (no OCR, no encrypted PDFs, no
ToUnicode CMaps). `.docx` is read as a ZIP (small RFC 1951 DEFLATE
inflater written for this project + `word/document.xml` paragraphs);
`.pdf` is read with a minimal FlateDecode / Tj / TJ extractor. A failed
extraction never drops the document — it is kept, classified from its
name, and the error is shown with paste as the fallback.

End-to-end (same JS as the HTML file inlines): Plan Summary Shell
.docx 2,760 chars; synthetic text PDF 443 chars, 3 scraper items;
St. Rose 1985 (71 pp, scanned with OCR layer) 139,396 chars after
the v0.4.6 reading-order reassembly, scraper
39 present / 0 ambiguous / 15 N/A / 7 missing after the 2026-11-08
recall fix (was 13 / 1 / 5 / 42); Blonder Tongue 2006
(106 pp, scanned with OCR layer) 244,264 chars after the reassembly,
scraper 41 / 0 / 19 / 1
after the fix (was 17 / 5 / 0 / 40).
A scanned image-only PDF has no text layer — that is reported plainly,
not hidden.

**Measurement note (v0.4.6):** those recall numbers are measured on
app-extracted text — the app's own minimal PDF extractor — not on
pdftotext. The v0.4.5 numbers were pdftotext-measured and overstated
what the app itself found; v0.4.6 closes the gap (app and pdftotext
counts identical on both documents, same values). The fixes: the PDF
reader reassembles fragments in visual reading order and reads `Td`
offsets in glyph-space units; the scraper reads actuarial equivalence,
vesting tables, and top-heavy provisions it used to miss on
app-extracted text. See `docs/SCRAPER_PATTERNS.md` ("App-path fix
2026-11-08 (v0.4.6)") and `OPEN_ITEMS.md` items 5 and 7.

## Status

v0.4.6 — app-path recall fix (2026-11-08). `r5-generator.html` is the
office deliverable: the whole app in one file (573,636 bytes), verified
locally (JS syntax checked with Node; 0 `fetch(`/`<script src`/`<link`;
the only URLs in the file are OOXML namespace URIs inside the .docx
writer, not network fetches; the generated .docx opened with
python-docx and checked for plan name + number, case number, provision
values, the CALCULATED rate marker, and the 3-column rule; the scraper
was run from the HTML file's own inlined code in Node and gave the
same recall as the dev tests — St. Rose 39/0/15/7, Blond 41/0/19/1 on
app-extracted text). 76 tests pass, 0 fail. A rebuild script now lives
in the repo so the single file is not rebuilt from memory:
`scripts/build_single_file.py` (replaces the lexicon / scraper /
extractor regions with the current source files; the app code and the
vendored compromise.js are left untouched).

What works in `r5-generator.html`: stepper Upload → Scrape → Review →
Generate → Download with locked steps, first-run welcome + guided tour
+ Help centre, synthetic Riverbend demo case (3 documents, 61 items,
1 deliberately ambiguous item), review queue with approve/edit/reject
and a generate gate, JSON import validated with a plain-JS validator
(no ajv), downloadable scraper prompt, Module 0 classification from
file name / extracted text, deterministic scraper (compromise.js +
PBGC lexicon) over uploaded (.docx/.pdf/.txt/.md) or pasted text,
document text extraction (.docx + minimal PDF, no OCR), and **real
client-side .docx generation with no libraries** — a minimal stored-ZIP
writer (CRC-32, no compression) builds a valid .docx (11-row header,
rates table, 78-row provisions table per block of ≤ 3 documents).

What does not work yet: see `OPEN_ITEMS.md` — no BCV add-in function
is called (rates are marked CALCULATED with provenance required), the
draft schema has one answer per provision (not per document), no OCR
(scanned image-only PDFs have no text layer), and the latest-version
check on the three shell copies is still open.

v0.1.0 (Vite/Node walking skeleton, `apps/r5-gui/`, `packages/`) is
kept in the repo as development reference only. It does not meet the
office constraint.

## Run the development reference (not the office app)

```bash
npm install
npm run dev        # GUI on http://localhost:5173
npm run build      # production build of the GUI
npm test           # all workspace tests
npm run storybook  # component workbench on http://localhost:6006
```
