# Open items — R5 Generator (v0.2.0 single-file build)

These are known gaps. They are recorded, not resolved by guessing.

## 0. OFFICE CONSTRAINT — single HTML file (HARD, applies to all office projects)

In the office, only the file protocol is available: no serving, no
server calls, no Node, no Python, no npm, nothing else. Any app for
office use must be a **single HTML file, opened directly (file://)** —
an SPA in one file, no build step, no dev server, no `fetch()`, no CDN,
no external files, no ES modules, no external fonts.

The office deliverable is `r5-generator.html` at the repo root
(v0.2.0). The Vite/Node app in `apps/r5-gui/` (v0.1.0) is kept in the
repo as **development reference only** and is NOT the office
deliverable. Public Sans falls back to system fonts in the single file
— no font is downloaded, by design.

## 1. Which Plan Summary shell is the latest? (OPEN)

The Drive has three copies of `Plan Summary Shell.docx`:

- `PBGC_CASEWORK_CURATED/03_CASEWORK_TEMPLATES/02_R5_Plan_Summary` — modified 2026-07-27
- `_from_formal-templates` — modified 2026-10-29
- `shell-templates` — modified 2026-10-30

The file in hand (`~/workspace/pbgc_review/r5/Plan_Summary_Shell.docx`,
47,953 bytes) has **no explicit version number, revision number, or date
inside the document** that settles which copy is current. This build uses
the 2026-07-27 copy from `02_R5_Plan_Summary` and replicates its
structure (11-row header table, 3-row rates table, 78-row provisions
table, sections A–S). Before the generator is used on a real case, check
inside each of the three copies for a revision number / date / version
and confirm which is the latest. Do not assume the folder name or the
Drive modified date proves it.

## 2. Plan number format (OPEN)

The shell's first header row is labelled only "Plan Name:" — there is no
separate Plan Number row — so the generator writes name + number together
into that cell ("Riverbend Manufacturing Pension Plan — Plan No. 001").
The format of the plan number (PBGC plan number like "001", EIN + plan
number, or something else) is not yet confirmed with the user.

## 3. Underneath-block order (OPEN)

Documents 4–6 go in a repeated provisions block underneath the first
three, then 7–9, and so on. This build assumes the same chronological
order (oldest three on top, next three underneath). Not yet confirmed.

## 4. One approved answer per provision, not one per document (KNOWN GAP)

The draft schema (`schema/r5.schema.json`) carries a single answer per
provision field, not one answer per document column. The generator
therefore repeats the single approved value across the document columns
of each block. A real R5 needs per-document provision values (e.g. the
formula before and after an amendment). Fixing this is a schema change
(additive: v1.1.0) — it must not be worked around by inventing values.

## 5. Deterministic scraper is a stub (NOT BUILT)

`Run deterministic scraper` in the GUI extracts document dates only.
Full provision extraction (section headings, regex, compromise.js with a
PBGC lexicon) is not built yet. Until then, provision JSON comes from the
downloadable scraper prompt (LLM proposal → human review) or a JSON import.

## 6. PBGC rates have no BCV add-in call yet (NOT BUILT)

Rate cells in the generated .docx read "CALCULATED — BCV add-in function,
provenance required" unless the JSON carries `coverPage.rateProvenance`.
No BCV add-in function is called by this build, and no rate is invented.
Wiring the real BCV function (with its DOPT-era inputs and provenance)
is a later milestone.

## 7. No document text extraction yet (NOT BUILT)

Upload classifies files from their file names only (Module 0 stub).
Reading text out of uploaded .docx / .pdf files is not built yet.
In the single-file app (v0.2.0), text is read from .txt / .md files
only (FileReader, local only); .docx / .pdf files are classified from
the file name only, and the user can paste document text instead. This
limitation is stated in the app's Upload step and in its Help centre.

## 8. Design-system gaps found while building (SUGGESTIONS, not changes)

The PBGC Design System (v1.0.0 RC) has no component for: a provisions
table row with citation + status, a document-column block, a
present / N/A / ambiguous / missing status badge, or a review
approve/edit/reject control. These were built in this repo's components
instead. Propose them to the design system; do not change it unilaterally.

## 9. STE 100 minimal style (APPLIED 2026-11-08)

Provision values and citations now follow ASD STE 100 minimal style
(`docs/STE100_STYLE.md`): smallest value string that conveys the
meaning; citation as a minimal code `D1 §2.1 p3`. All 61 demo values
rewritten; no numbers, dates, ages, or meanings changed. Banned filler
("under the plan", "the plan defines", "as determined", "in the plan",
"is defined") is asserted absent from demo values by tests in
`r5.test.ts`. The 61 r5-items *questions* themselves still contain
those phrases — they are the source questions, not values — and the
scraper prompt names the banned phrases in order to forbid them.
