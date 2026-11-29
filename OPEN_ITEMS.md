# Open items — R5 Generator (v0.8.0 single-file build)

These are known gaps. They are recorded, not resolved by guessing.

## 16. WorkProductContribution export — open placements and rulings (OPEN, v0.7.1)

`docs/CONTRIBUTION.md` describes the export. The ledger, registry,
and R1 assembly are NOT built — this is the R5 side only. Still open:

- **9 provision fields are unplaced** (no sourced R1 destination):
  `planAnniversary`, `groupsCovered`, `eligibilityRequirements`,
  `participationDate`, `eligibilityParticipationService`,
  `mandatoryEECContributions`, `mandatoryEECInterest`,
  `mandatoryEECWithdrawn`, `voluntaryEEC`. Also unplaced: plan
  identity, front-page facts, and the SPARR finding. Each carries a
  non-blocking `unplaced` open issue until a sourced placement exists.
- **Weak placements need his ruling:** `oneYearBreakInService` in
  `vesting`, `dobf` in `plan_documents`, `cashOutDeferred` in
  `additional_comments`, and the `additionalProvisions` freeze rule
  (a value containing freeze / frozen / freezing adds
  `interpretations`).
- **OACD / proposed-DOPT-in-NOIT:** whether they count as header
  dates (not in the R1 shell relevant-dates list).
- **Per-document `summarized` flag** on document findings: undecided.
- **Date N/A vs unknown:** a null header date is currently skipped
  (no finding); whether it should be an exception finding is open.
- **Benefit-increase facts** (§15 of the design): no R5 source yet.
- **Customer IDs** (§16): findings carry none by construction
  (`subjectIds []`); whether R5 should ever carry one is undecided.
- **Header-evidence flag — CORRECTED v0.7.1 (user ruling, 2026-11-14).**
  The v0.7.0 design flagged header/document facts as missing evidence.
  The user ruled that flag wrong: header facts DO have sources — the
  Book of Job, the plan data repository (TWG Memo, Trusteeship
  Agreement, cms-screens, PIP), or a prior work product that computed
  them. v0.7.1 records one source per header fact
  (`data.headerSources`, schema v1.3.0) and cites it; document findings
  cite the document itself. A fact whose source truly is not recorded
  says so in a NON-blocking `source-unrecorded` issue — never a blocking
  missing-evidence claim, never a guessed source. Measured: demo
  blocking missing-evidence 11 → 1 (only the SPARR rate without
  provenance), St. Rose 16 → 8 (7 missing provisions + SPARR);
  header/document blocking missing-evidence is ZERO on both. Still
  open: whether R1 accepts a header finding whose source is unrecorded
  — the reviewer records the source in the header form.
- **Freeze-substring deviation:** the design said `"freez"`, but the
  design's own demo example is `"frozen"`; the build matches
  `/freez|froz/i`. If the rule should be narrower, say so.

## 0. OFFICE CONSTRAINT — single HTML file (HARD, applies to all office projects)

In the office, only the file protocol is available: no serving, no
server calls, no Node, no Python, no npm, nothing else. Any app for
office use must be a **single HTML file, opened directly (file://)** —
an SPA in one file, no build step, no dev server, no `fetch()`, no CDN,
no external files, no ES modules, no external fonts.

The office deliverable is `r5-generator.html` at the repo root
 (v0.4.8). The Vite/Node app in `apps/r5-gui/` (v0.1.0) is kept in the
repo as **development reference only** and is NOT the office
deliverable. Helvetica Neue / Arial in the single file — no font is
downloaded, by design (PBGC Design System v1.1.0 draft).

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

**DECIDED 2026-11-14 — build v0.6.0 on the 2026-10-29 copy (B).**
Full comparison: `~/workspace/pbgc_review/r5/shell_version_compare_2026-11-14.md`.
- **Use:** Drive file `1RTBxeyfUK8KLuIUvrlr2xSHvUaRbgZ8C` (`_from_formal-templates`,
  Drive modified 2026-10-29), 46,951 bytes, SHA-256
  `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`.
- **Why:** it is the only *blank* shell carrying the newest in-document
  version stamp — footer "Version as of 03/30/2023" on both footers. It has
  the full 3-row rates table and a clean 31-part package with styles
  byte-identical (after stripping Word revision IDs) to the 2026-07-27 copy.
- **The 2026-07-27 copy (A, `1bj288DhzOQQSZZcyxXgbaLETocMP8tWW`) is NOT a
  blank shell** — it is a filled-in example (United Changers, Inc. Pension
  Plan, Case Number 23173400, dates 01/01/2011 and 01/01/2003). Same 2023
  template generation as B, so it stays useful as a filled-output
  cross-check, but it must not be embedded as the template.
- **The 2026-10-30 copy (C, `1WHehP8oTTKy7ZxgvmCmgvtsr1-XjQxYm`) is an
  OLDER template revision despite its newer Drive date.** Its footer reads
  "Version of 08/26/2020", its core.xml dates are all 2020-08-26, its Drive
  createdTime equals its modifiedTime (copied into `shell-templates`, not
  revised), its body text is identical to B but its rates table has only
  2 rows (B has 3), it lacks `word/header2.xml`, and it carries copy
  artifacts (`customXml/item5.xml`, `[trash]/` parts). Do not use.
- Caveat: no copy has an explicit version/revision number; the footer date
  is the only in-document version marker. If a newer shell appears later,
  re-check the footer stamp first. Item status: RESOLVED (decision recorded);
  the v0.6.0 template swap itself is still to be done.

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

## 4. Per-document provision values (BUILT 2026-11-08 — v0.4.9, schema v1.1.0)

The draft schema (`schema/r5.schema.json`) used to carry a single
answer per provision field, not one answer per document column, so the
generator repeated the single approved value across the document
columns of each block. v1.1.0 fixes it: `provisions.<field>` is now an
ARRAY of answers, one per document column in `documentColumns` order
(index 0 = D1). A legacy single-answer object still imports and is
read as the D1 answer (later documents missing until supplied).

User-specified mechanics (2026-11-08), as built: each plan document /
amendment / restatement gets its own column (D1, D2, D3 in the first
block; D4–D6 in the repeated block underneath, etc.). The scraper runs
per document, so each document produces its own 61 answers, each with
its own citation (that document's section/sentence) — no more merging,
and a cross-document difference is NOT ambiguous (ambiguity is only
within one document). The generator writes each document's own value
into its own column. If document N's value is identical to document
N−1's value (judged on the STE-100 minimized value string) AND N is
not the first column of its block, the cell says just the word "same"
(lowercase, user confirmed 2026-11-08) AND keeps that document's own
location reference (e.g. "same / D2 §5.02 s196"). If it differs, the
cell shows the new value + its own citation. **CORRECTION (user,
2026-11-08, v0.4.11): the first column of EVERY block (D1, D4, D7, …)
always shows the full value + its own citation, even when identical to
the previous document's — each repeated block stands on its own, so its
first column anchors the block. "Same" only happens inside a block
(D2 vs D1, D3 vs D2, D5 vs D4, D6 vs D5, …).** "Same" is judged on the
STE-100 minimized value string; if the scraper produced two different
wordings for the same content, the reviewer can mark "Same" manually in
review ("Mark same" per column; the mark also approves that column) —
never on a block's first column. A document with no such provision
shows "N/A" (no citation); a document where the scraper found nothing
shows "— missing —" for review, never guessed. The review queue is
per-document (one row per document per item, with per-column Approve /
Edit / Reject / Mark same, plus "Approve all columns" per item and bulk
approve buttons — see item 9). A block column with no document at all
(e.g. D3 of a two-document block) is blank, not "— missing —".

Verified 2026-11-08: 120 tests pass (new tests for per-document
scrape/cells, "same", N/A/missing in D2, manual "same", legacy JSON
import, bulk approve); scraper recall on app-extracted text unchanged
(St. Rose 39/15/7/0, Blond 41/19/1/0) in single-document runs and,
per document, in a two-document run (St. Rose + Blond), with no
previously-present item flipping to missing; demo .docx checked with
python-docx (3 tables, 78-row provisions table; accrual factor D1
"1.5% per yr benefit svc", D2 "2.0% per yr benefit svc", D3 "same" +
D3 citation; unchanged items "same" + D2/D3 citation). v0.4.11
correction verified: 6-document .docx generated by the HTML's own code
— D4 shows the FULL value + D4 citation when identical to D3, D5/D6
say "same" inside the block, a changed D6 shows the new value; a
permanent regression test locks the rule (r5.test.ts).

Cell line breaks (fixed in v0.4.9 while verifying the above): the
single-file .docx writer used to split a cell's lines into runs in one
paragraph with no break between them, so value and citation rendered
jammed together on one line ("1.5% per yr benefit svcD1 §5.1 p9").
Cells now emit one paragraph per line (and `xmlPara` inserts a
`<w:br/>` between lines), so the value and its citation are separate
lines, as the cell contract always said. Same fix in the TS
`generate.ts` cell helper (one paragraph per line).

## 5. Deterministic scraper (BUILT 2026-11-08 — v0.3.0; RECALL FIX 2026-11-08)

`Run deterministic scraper` now reads pasted or uploaded
(.docx/.pdf/.txt/.md — .docx/.pdf text extracted in the app since
v0.4.0, see item 7) document text with compromise.js 14.14.4 (inlined)
+ a PBGC lexicon and
proposes one STE 100 value per item, with citation and minimal audit.
On the synthetic test text: 38 present, 0 ambiguous, 14 N/A, 9 missing
(the 9 are genuinely un-evidenced — no early-unreduced provision, no
EEC, no PIA offset, no covered-comp integration, no additional
provisions). Patterns are in `docs/SCRAPER_PATTERNS.md`.

**Recall fix (2026-11-08, rebuilt into `r5-generator.html`, pushed as
commit c93afe66):** on the two sample plan documents the scraper went from
unusable to reviewable — St. Rose 13 present / 1 ambiguous / 5 N/A /
42 missing → **39 / 0 / 15 / 7**; Blond 17 / 5 / 0 / 40 → **41 / 0 /
19 / 1**. Failure classes fixed: multi-line provisions (paragraph
joining before sentence splitting), phrases split across OCR line
breaks (`\s+` / `[^.]` windows, never `.*`), wrapped cross-references
cutting section blocks (heading regex now case-sensitive), IRC
cross-references polluting section tracking, definitions split across
sentences or into sub-items, "all" inside "shall", a rule that never
fired (undeclared `ctx`, silently swallowed by the RULES `try/catch`),
a missing `/i` flag on the plan-anniversary regex, bare-number and
indented unit-benefit table rows, word-form cash-out amounts,
"ofVesting" with no space, headings split off as their own sentence,
and look-alike sentences (payment-timing floor vs NRA, 415-limit vs
plan-default actuarial equivalence, required distributions vs
pre-retirement death benefit). Full detail in
`docs/SCRAPER_PATTERNS.md` ("Recall fix 2026-11-08"). Regression
tests added in `scrape.test.ts` (76 tests pass total, 0 fail).

**App-path fix (2026-11-08, v0.4.6, rebuilt into
`r5-generator.html`, pushed as commit 580cc9f3):** the recall numbers above were
measured on **pdftotext** text. Re-running the scraper on the app's
own extractor output showed worse recall (St. Rose: actuarial
equivalence missing, 10 missing, 2 ambiguous; Blond: 6 missing, 2
ambiguous). Root causes, all fixed at the root rather than per
document: the PDF extractor emitted fragments in content-stream
order instead of visual reading order (now `orderFragsByLine`: lines
by `Tm` y, fragments left-to-right); `Td` operands were added as
device points instead of glyph-space units (now scaled by
fontSize/1000); the actuarial-equivalence trigger missed
"Actuarial (or Actuarially) Equivalent" and the 415-limit
look-alike degraded the value (now a shared
`actuarialEquivalenceValue` reader + exclusions, definition read
from §2.1(b) / §1.02); vesting tables in column and jumbled form
(now token-pairing in `vestingTablesIn`); false ambiguities from a
break-in-service "Immediately", a one-hour grandfather threshold,
and a conditional top-heavy vesting sentence; `cleanText` not
rejoining "3. 4" section numbers and "2/ 6/04" dates; the §1.58
benefit-service table in column form; phrase-based block rules
needing `flat()` for line breaks. Recall is now measured on
**app-extracted text** and is identical to pdftotext on both
documents — St. Rose 39 / 0 / 15 / 7, Blond 41 / 0 / 19 / 1, same
values; the only remaining app-vs-pdftotext differences are
citation-only (Blond values cited "Art I" where pdftotext cites a
numbered section). Full detail in `docs/SCRAPER_PATTERNS.md`
("App-path fix 2026-11-08 (v0.4.6)"). Regression tests added in
`scrape.test.ts` (10 new) and `extract.test.ts` (2 new: reading
order, `Td` glyph-space units).

**Start-date fix (2026-11-08, v0.4.8, rebuilt into
`r5-generator.html`, not pushed):** items 7 and 10 (Normal / Early
Retirement Start Date) no longer match a single phrasing with a
hardcoded age 65. The rule now reads the NRD / ERD definition form
("coincident" as well as "coinciding"), commencement sentences, and
— when the plan states benefits commence ON the retirement date but
no first-day rule exists anywhere — infers the start date, flagged
in the note ("Inferred: …") and the audit ("inferred from D1 §x
sN"), never inventing an age. The age is derived from the plan
(item 6 / 9 or the NRA definition in the same run, via a post-pass),
never a constant; `ageServiceValue` now reads any word-form ordinal
age ("sixty-second (62nd) birthday" → 62) and the item-6 hardcoded
65 fallback is gone. Two traps found while fixing: Blond §4.02's
early start rule mentions the Normal Retirement Date and would have
handed item 7 the Early Retirement Age 45 (the old hardcoded 65
masked it), and Blond §1.38 reads "first of day the month" in the
OCR layer (word swap — now normalised for matching). Recall
unchanged on app-extracted text (St. Rose 39 / 0 / 15 / 7, Blond
41 / 0 / 19 / 1); item 7 and item 10 values unchanged on both
documents, and the merged two-document runs (St. Rose + Blond,
Blond twice, Blond + shell) plus the generated .docx "b. Start
Date:" row were verified end to end. Full detail in
`docs/SCRAPER_PATTERNS.md` ("Start-date fix 2026-11-08 (v0.4.8)").
Regression tests added in `scrape.test.ts` (8 new; 103 tests pass
total, 0 fail). The build script's `--version` regex was also fixed
(it matched only "v0.4", which would have produced "v0.4.8.7").

Still missing after the fix (every one checked in the document text,
not assumed): **St. Rose** — adoption date (no signature date),
compensation used (no "Compensation shall mean" definition),
late-retirement adjustment (no actuarial-increase sentence),
mandatory EEC 48–50 ("mandatory" occurs once, in a Form 5300
question), top-heavy minimum applies to key ("Non-Key" not in §6.2).
**Blond** — adoption date only (blank date line by the signature).

What it still fails at (honest list):
- **Cash balance** (items 26–31): rules exist from DB Answer Book
  ch. 18 phrasing, but no cash-balance text was in either sample plan
  document, so the rules are untested against real cash-balance
  wording. A document with a cash-balance formula may return missing
  instead of a value — it will not guess.
- **Per-document values**: the scraper runs once per document and
  merges (later documents fill missing fields; a conflict marks the
  item ambiguous), but the schema still holds one answer per
  provision — see item 4. A value that changed by amendment is
  flagged ambiguous, not stored per document.
- **OCR noise**: the sample documents are scans. Ligatures, curly
  quotes, hyphenation, and written numbers are normalised, but a
  badly OCR'd sentence simply fails to match and is reported missing
  for human review.
- **.docx/.pdf text**: now extracted in the app — see item 7.

## 6. PBGC rates — provenance CONFIRMED, round-trip BUILT (v0.4.12, 2026-11-08)

The header rates file is confirmed by the user: **"Yes! Thats the
header rates file"** — `pbgc-rates-r5-header-v1.1.2.xlsx` (Drive ID
`1zNYooy2xfot0JKyTZDyXZmWLd7UpKSZ2`, modified 2026-10-29). Its formulas
are the confirmed provenance mapping (see `docs/RATES_PROVENANCE.md`):
lump-sum segments = `PPALSRATE(lookupDate, stabilityPeriod,
lookbackPeriod, planAnniv, segment 1/2/3)`, lookupDate = first day of
the month following DOPT, standard stability `"M"`, lookback `1`;
annuity = `RATETIER("N", DOPT, "SEL"/"DUR"/"ULT")`; SPARR =
`SPARR(TID, UNGB)`; TID derived: 4041(c) → last NOIT issuance date,
4042 → NOD date else 4042 authorization date. The schema accepts only
those three function names (`definitions.rateProvenanceEntry`, single
or array), and the app prints one provenance line per entry under the
rates table, else the CALCULATED marker. Tests in `r5.test.ts`
("BCV add-in rate provenance") assert the mapping, including that the
schema rejects any other function name.

**Data Dictionary 1.10.xlsm is NOT the helper file** — the user
corrected that explicitly. It contains a sheet "ATPBGC Functions" (a
127-row catalog), but it is not the rates file. Do not present it as
such.

No BCV add-in function is called by this build, and no rate is
invented — no rates calculator is built, because the ATPBGC add-in is
Windows/Excel desktop software reading a live Oracle DB and cannot run
inside the single HTML file. Rates arrive with provenance (function +
inputs + date) or are run by the user in Excel first.

**BUILT in v0.4.12 (2026-11-08): the guided round-trip.** The real
`pbgc-rates-r5-header-v1.1.2.xlsx` is embedded in the HTML (base64,
SHA-256 verified on every build) and downloads pre-filled from the
app's data (DOPT, M, 1, plan anniversary as MMDD, NOIT, NOD;
termination type pickable in the app); the user opens it in Excel,
types the termination type (if not picked) and UNGB, saves, and
uploads it back. The app validates before accepting anything
(formulas present, cached values present, lookup date = 1st of the
month after DOPT, TID Status OK before SPARR) and fills the header
with full BCV provenance; the generated `.docx` shows the real
segment strings instead of the CALCULATED marker. Paste-the-Outputs
fallback is secondary and says so in its provenance. Hard limit,
unchanged: **the app cannot calculate the rates itself** — the values
always come from Excel. See `docs/RATES_PROVENANCE.md` for the
step-by-step flow, `packages/module-1-r5/src/ratesCalc.js` (+ 28
tests), and `scripts/verify_rates_roundtrip.cjs` (34-check E2E
harness). One real bug found and fixed while building it: the new
module's `u16le`/`u32le` (ZIP writers) shadowed `extract.js`'s
same-named ZIP readers in the single-file scope, which emptied
`readZip` and broke `.docx` extraction — renamed to `u16leBytes` /
`u32leBytes` (and `CRC_TABLE` → `CRC_TABLE_RATES`, duplicate
`SEGMENT_ORDINALS` removed), and `scripts/build_single_file.py` now
fails the build on any duplicate top-level `function`/`var`
declaration, so this class of bug cannot ship silently again.
Verified in v0.4.12: 164 tests pass; pre-filled file opens in
openpyxl with formulas byte-identical; scraper recall unchanged
(St. Rose 39/15/7/0, Blond 41/19/1/0 on app-extracted text).

## 7. Document text extraction (BUILT 2026-11-08 — v0.4.0)

`packages/module-1-r5/src/extract.js`, inlined into `r5-generator.html`
(~20 KB). Upload now extracts text from `.docx` (ZIP + DEFLATE
inflater + `word/document.xml` paragraphs) and `.pdf` (minimal
FlateDecode / Tj / TJ extractor), shows "Extracting text from …",
stores it as `d.text`, classifies from the extracted text, and lets
Run deterministic scraper use it. A failed extraction never drops the
document — it is kept, classified from its name, and the error is
shown with paste as the fallback. Full detail, including the pdf.js
decision and honest limits, in `docs/EXTRACTION.md`.

End-to-end (same JS as the HTML file inlines): Plan Summary Shell
.docx 2,760 chars; synthetic text PDF 443 chars, 3 scraper items;
St. Rose 1985 (71 pp, scanned with OCR layer) 139,396 chars after
the v0.4.6 reading-order reassembly (was 139,326), scraper
**39 present / 0 ambiguous / 15 N/A / 7 missing** after the 2026-11-08
recall fix (was 13 / 1 / 5 / 42); Blonder Tongue 2006
(106 pp, scanned with OCR layer) 244,264 chars after the reassembly
(was 244,159), scraper **41 / 0 / 19 / 1** after the fix (was 17 / 5 /
0 / 40). **Measurement note (v0.4.6):** those recall numbers are now
measured on app-extracted text, not pdftotext — the v0.4.5 numbers
were pdftotext-measured and overstated what the app itself found.
The app and pdftotext counts are now identical on both documents.

**Reading-order reassembly (v0.4.6):** fragments are grouped into
visual lines by `Tm` y and sorted left-to-right (`orderFragsByLine`,
exported for tests), so two-column tables come out row by row
instead of column by column; `Td` offsets are scaled by
fontSize/1000 (glyph-space units, not device points) and x advances
by estimated text width after each `Tj`/`TJ`. Known imperfection:
St. Rose §5.4's vesting table is jumbled even after y-sorting — the
OCR layer puts two rows on one baseline because the years and %
columns have different row spacing — so pure y-grouping cannot
reconstruct it; the scraper's token-pairing (`vestingTablesIn`)
reads it anyway. `'`/`"` line operators are effectively unused for
real text in these two PDFs (a `'`-shown fragment would keep its
stale y) — a known limitation, not yet hit.

What still does not work (honest list):
- **No OCR.** A scanned image-only PDF has no text layer and returns
  (nearly) no text — reported plainly, not hidden. Paste its text
  instead, or use the scraper prompt.
- **No encrypted PDFs, no ToUnicode CMaps.** Text hidden behind
  embedded-font glyph codes with no readable strings comes out as
  garbage or nothing.
- **Page count is an estimate when the page tree is compressed**
  in object streams (Blonder Tongue): it falls back to the number of
  content streams that yielded text.

## 8. Design-system gaps found while building (SUGGESTIONS, not changes)

The PBGC Design System is now **v1.1.0 DRAFT for COLA and Section 508
review, not approved** (fetched 2026-11-08; see
`docs/PBGC_DESIGN_SYSTEM_DESIGN.md`, `docs/PBGC_DESIGN_SYSTEM_tokens.json`,
`docs/PBGC_DESIGN_SYSTEM_CRITIQUE.md`, `docs/PBGC_DESIGN_SYSTEM_OPEN_QUESTIONS.md`).
The R5 generator's styles were updated to v1.1.0 in v0.4.7 (brand blue
#002D72, Helvetica Neue / Arial, 4px radius, 3px focus outline; Tailwind
removed upstream — `docs/tailwind.config.js` in this repo is now a
WITHDRAWN note, kept only so the dev-reference GUI still builds).
Mapping choices made where the system is silent or the app predates it,
recorded here rather than guessed silently:

- Status badges keep a pill radius (999px) though the system radius
  token is 4px — a pill reads as a status, a 4px box reads as a button.
- The app container stays 1000px though the system container max is
  1400px — the R5 workflow is a narrow form, not a full-width page.
- Cards do not get the factsheet card's 4px red top border — that
  border is factsheet-specific in the system.
- No dark theme: the v1.1.0 dark theme is provisional and must not ship
  without COLA approval.

The system still has no component for: a provisions table row with
citation + status, a document-column block, a present / N/A /
ambiguous / missing status badge, or a review approve/edit/reject
control. These were built in this repo's components instead. Propose
them to the design system; do not change it unilaterally.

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

## 10. Flexible JSON import (BUILT 2026-11-08 — v0.4.7)

`packages/module-1-r5/src/flexImport.js` (plain JS, `globalThis.R5FlexImport`,
inlined into `r5-generator.html`, exported from the module index and
wired into the dev reference's `App.tsx` import fallback) accepts any
JSON payload from the user's dedicated OCR app, whose schema is
unknown: R5 schema JSON passes through unchanged; flat or nested
key-value payloads are mapped by a synonym table (case-insensitive,
dot-path flattening; the exact R5 field name always matches). Dates
and numbers are normalised only into the formats the app already
uses; case/plan numbers stay text. Source tagging (Plan Document,
Amendment, Restatement, TWG Memo, Trusteeship Agreement, cms-screens,
PIP, Other); TWG Memo / Trusteeship Agreement is the preferred source
for DOPT, DOTR, BPD, NOD, NOIT — a preference, never an override.
Header conflicts leave the field empty for the human to choose;
provision conflicts mark the item ambiguous. Unmapped keys are listed
in Review with a per-key target dropdown and Apply / Ignore; applied
mappings are saved (`localStorage`, `r5-flex-mappings`) and re-applied
on the next payload. Rates need BCV provenance (PPALSRATE / RATETIER /
SPARR) or stay null with a warning. A flex draft may lack plan name,
case number, or DOPT — Generate stays locked until those three header
fields are filled. Tests in `flexImport.test.ts`; end-to-end drive of
the HTML file's own inlined code in Node (flat/nested payloads,
unmapped keys, header conflict, manual mapping remembered and
re-applied on re-import) passes.

What it still does not do (honest list):
- **The OCR app's real schema has never been seen.** The synonym
  table covers the header fields and common provision names; a key
  phrased differently will surface as unmapped, not guessed — that is
  the design, but the first payload from the real app will need a
  round of manual mapping.
- **Per-document values (v0.4.9):** a flex import writes one answer
  per provision *per document column* (an array, schema v1.1.0), same
  as the scraper (see item 4). Its `documentColumns` entry is a single
  placeholder ("OCR JSON payload") unless the caller supplies columns.
- **No automatic re-import.** A saved mapping applies when the user
  imports the next payload; nothing watches a folder or polls the OCR
  app (it cannot — the office constraint forbids server calls).
- **Bare ambiguous words stay unmapped by design** ("vesting",
  "disability", "lumpsum") — the user maps them once and the mapping
  is remembered.

## 11. Review UX — bulk approve + header gate (BUILT 2026-11-08 — v0.4.9)

Two user-reported Review-step problems, fixed in v0.4.9:

- **Bulk approve.** Approving 61 items one by one was annoying. Two
  buttons now sit at the top of the Review step, above the 61 items:
  "Approve all" approves every (item, document) pair — present,
  notApplicable, ambiguous, and missing alike. A missing item approved
  this way still renders as "— missing —" in the .docx, never an
  invented value. "Approve found only" approves only pairs the scraper
  found (status present); N/A pairs need no decision, and ambiguous /
  missing pairs stay pending for individual review. After either action
  the page re-renders and the count line shows how many items still
  need review. Each bulk approval is recorded (`state.bulkApprovals`:
  kind, timestamp, items and columns covered) and included in the
  downloadable audit log. Both buttons respect the generate gate
  (Generate stays locked until every pair is approved-or-N/A and the
  header is complete). Decision logic lives in `review.ts`
  (`bulkApproveAll` / `bulkApproveFound`) with tests; the HTML mirrors
  it in `bulkApprove()`.

  Note (v0.9.0 and later): for the final document, an N/A also needs
  a documented basis. See Defect 4 below.
- **Header gate bug.** The user entered the case number as the GUI
  asked and still could not go to the next step. Root cause, verified
  in the code (not patched over): the header form inputs (`[data-meta]`
  in `headerFormHtml`) listened ONLY to the "change" event, which does
  not fire reliably on iOS before tapping a button — so the typed case
  number never reached `state.data`, and the "Continue to Generate"
  button is rendered disabled, so tapping it could not trigger any
  sync either. The "change" handler also never called `render()`, so
  even when it fired, the disabled button did not re-enable on screen.
  Compounding it: the gate requires THREE fields (plan name, case
  number, DOPT) and the scraper never sets DOPT (it comes from TWG
  memo / metadata), so DOPT still blocked after the case number — and
  the locked message listed raw keys ("dopt"). Fix: `[data-meta]`
  inputs now listen to "input" as well as "change" (state updates live
  as the user types, with no re-render on "input" so focus is kept);
  "change" syncs and re-renders (restoring keyboard focus to the next
  header field across the re-render); `handleAction` for "to-generate"
  and "generate" syncs the header inputs from the DOM first (defense
  in depth, same pattern as the paste fix); the locked message uses
  plain labels ("DOPT", "Case number", "Plan name") via
  `headerMissingLabels()`. The gate itself is unchanged: plan name,
  case number, and DOPT are all still required before Generate.
  Verified end to end through the HTML file's own inlined code in Node
  (vm harness with recording DOM stubs): typing a case number and DOPT
  updates state live, `headerMissing()` empties, "Continue to
  Generate" advances to step 3, and Generate produces the document.

## 12. Vite/Node GUI no longer type-checks against schema v1.1.0 (OPEN)

`apps/r5-gui/` (v0.1.0, development reference only — NOT the office
deliverable) still models provisions as one answer per field. After
the v1.1.0 schema change (`R5Json.provisions` is now
`Record<string, ProvisionAnswer[]>`), `npx tsc --noEmit -p
apps/r5-gui/tsconfig.app.json` fails with 7 errors in
`src/App.tsx` (provisions memo, review gate call, scraper skeleton,
effective data) and `src/components/ProvisionRow.stories.tsx`
(stories pass single answers). `npm test` does not run `tsc`, so the
test suite still passes (120 tests), but `npm run build` for the GUI
would fail. The GUI needs its own per-document rework (per-column
review UI, same as the HTML file) before it compiles again. Left
open deliberately: the GUI is a frozen v0.1.0 reference and rewriting
its React review UI is a separate job from the office deliverable.

## 13. Review/download UX — bulk-approve scroll + iPhone .docx (BUILT 2026-11-08 — v0.4.10)

Two user-reported problems, fixed in v0.4.10:

- **Scroll after bulk approve.** After clicking Approve all / Approve
  found only, the user had to scroll the whole 61-item list to reach
  Continue to Generate. Now `bulkApprove()` calls `scrollToNextStep()`
  after the re-render: the button (`id="continue-to-generate"`) is
  smooth-scrolled into the centre of the view and focused when it is
  enabled. The scroll happens even when the gate is still blocked
  (e.g. Approve found only left items pending, or the header is
  incomplete) — the button is there with its blocking reason, so the
  user lands exactly where the next action is. A still-disabled
  button is scrolled to but not focused (a disabled button cannot
  take focus). Plain `scrollIntoView()` fallback for browsers that
  reject the options object; scrolling/focus never throw. Individual
  per-item Approve / Edit / Reject never scrolls. The bulk-approval
  count line is still rendered above the items; the button's own
  adjacent status text ("N item(s) still need review" / "Header
  incomplete: …") is what is visible at the scroll target. A second
  Continue to Generate button at the top of Review was considered
  and NOT added: with the auto-scroll in place it would be a second
  target, and the scroll would carry the user past the nearer button
  they could have clicked immediately. Pure helpers live in
  `packages/module-1-r5/src/uiHelpers.ts` (`scrollToNextStep`,
  tested with stubbed documents) and are mirrored in plain JS in the
  HTML file.
- **.docx download on iPhone.** The user clicked Download and could
  not locate the file on his iPhone. Diagnosis, from the code (no
  real iPhone is available in this environment, so this is not
  verified on device): the download is a Blob URL + a temporary
  `<a download>` click. That works in desktop browsers and in Safari
  on iPhone (the file lands in Files app → Downloads), but the
  `download` attribute is commonly ignored inside an in-app browser /
  webview, where the blob just opens or vanishes with no saved file —
  which matches the report. Fix: a "Share the .docx…" button on the
  Download step, next to Download, using
  `navigator.share({ files: [new File([blob], name, …)] })` — on iOS
  this opens the native share sheet (Save to Files, AirDrop, Mail),
  the reliable iPhone path. It appears only when `navigator.share`
  AND `navigator.canShare({files:[…]})` accept the file
  (`canShareFile` in `uiHelpers.ts`, tested); otherwise it is not
  rendered at all, never a dead button. The shared file is the SAME
  Blob the Download button saves — generation is byte-identical on
  repeat (verified: same SHA-256 prefix), so Share and Download
  cannot diverge. If sharing is unavailable after all, the Share
  action falls back to the plain download. The audit log got the
  same treatment ("Share audit log…", same terms). On iOS (user-agent
  match) the Download step also shows a plain note: in Safari,
  Download should save to Files → Downloads; if the file does not
  appear — or the file was opened from inside another app, where a
  download may not save anywhere at all — use Share instead. The
  note appears only on iOS; desktop is unchanged. Verified end to
  end through the HTML file's own inlined code in Node (vm harness
  with recording DOM stubs): share buttons appear only with a
  sharing-capable navigator, the iOS note only on an iPhone UA, and
  the .docx regression-checked with python-docx (3 tables, accrual
  factor D1 1.5% / D2 2.0% / D3 "same" + citation). Residual: the
  share path itself has not been run on a real iPhone — the user
  should try Share first on his phone and report back if the sheet
  does not offer Save to Files.

## 14. Missing-items scraper prompt (BUILT 2026-11-11 — v0.5.0, R5 Generator v2 first feature)

The deterministic scraper finds most provisions but not all — on the
two sample plans it leaves 7 items missing on St. Rose and 1 on
Blond, and the user corrected the design: the goal is to AUTOMATICALLY
find ALL cells, not patterns + human filling the gaps. The new
feature closes the gaps with an LLM proposal, patterns unchanged:

- **Prompt.** `prompts/r5-missing-items-prompt.md` is the repo-side
  template; `scripts/build_single_file.py` embeds it as
  `MISSING_ITEMS_PROMPT_TEMPLATE` (same pattern as `SCRAPER_PROMPT`).
  `packages/module-1-r5/src/missingPrompt.js` fills it:
  `missingItemsCollect` gathers the (field, document) pairs whose
  status is "missing" (an absent slot counts as missing, never
  guessed), `missingItemsBuildPrompt` groups them by document and
  fills `{{MISSING_ITEMS}}` / `{{MISSING_COUNT}}`, or returns null
  when nothing is missing. The prompt lists ONLY those items, with
  the same rules as the full prompt (STE 100, citation for every
  present answer, never guess, one answer per document, rates null),
  and asks for a PARTIAL JSON: `documentColumns` + only the listed
  provision fields, each an array with one answer per document;
  unlisted slots as `{"status": "missing", "value": null}`.
- **UI.** Step 2 shows a card when ≥1 item is missing ("7 items
  missing — this prompt covers those 7", per-document counts) with a
  "Download missing-items prompt" button next to "Download scraper
  prompt" (`r5-missing-items-prompt.md`); nothing is offered when
  nothing is missing. Step 2 text and Review point to it; Help has a
  guide item and a "What's new — v0.5.0" entry.
- **Merge.** `flexImport.js` gains `flexIsPartialR5Json`,
  `validatePartialAnswer`, `mergePartialR5Json` (exported via
  module.exports + `globalThis.R5FlexImport`; declared in
  `flexImport.d.ts`). `importJson` in the HTML intercepts a
  partial-shaped payload (provisions + documentColumns, but no
  planMetadata/coverPage or <61 fields) before the flex path. Rules:
  fills ONLY slots currently missing; a payload value for a slot the
  app already has (present / notApplicable / ambiguous) is NOT
  overwritten — recorded as ignored and shown in Review; ambiguous
  slots are never auto-filled; documentColumns mismatch (count or
  names) refuses the WHOLE payload; every partial answer is validated
  as a CaseResult (one invalid answer refuses the whole payload,
  atomic); unknown fields are reported, never silently dropped;
  header keys in a partial payload are ignored and noted. Merge
  resets decisions/sameMarks only for newly filled pairs; clears
  generated/downloaded; shows a merge report card in Review
  (`state.mergeInfo` / `state.mergeIgnored`, cleared in `loadData`).
  Full-import behaviour is unchanged for full payloads.
- **Verified.** 179 tests pass (21 new: 9 `missingPrompt.test.ts`,
  12 partial-merge tests in `flexImport.test.ts`); vm E2E harness on
  the HTML's own code (St. Rose: 7 missing found, prompt lists
  exactly those 7, simulated LLM payload fills all 7, generated
  .docx checked with python-docx). `npm run build` still fails at
  baseline with the 7 known §12 GUI `tsc` errors, unchanged.

**Build incident, fixed (record it so it is not repeated):** the new
template region was first placed right after the `SCRAPER_PROMPT`
var, BEFORE the minified compromise.js line — and the build script's
region replacement dropped compromise.js from the file (782,760 →
431,639 bytes; the scraper would have fallen back to regex only).
The template region now sits AFTER the compromise.js line, the build
is byte-identical on re-run, and `scripts/build_single_file.py`
documents the placement rule in its header comment.

**New open items from this feature:**
- The missing-items prompt has not yet been run against a real LLM
  (Copilot in the office, or any LLM at home) — the end-to-end loop
  (prompt → LLM JSON → merge → .docx) was verified only with a
  SIMULATED payload. The first real LLM payload will show whether
  the prompt's format instructions hold.
- A partial payload whose `documentColumns` names differ only in
  whitespace or case from the loaded documents is refused, not
  fuzzy-matched — the user must re-export with matching names.
- **Filled adoptionDate does not reach the .docx Adoption Date row —
  CLOSED 2026-11-14 (v0.6.0).** Decided: one authoritative value per
  document — the document column. The merge now writes a filled
  `provisions.adoptionDate[D]` answer through to
  `documentColumns[D].adoptionDate` when the value is a real date
  (a non-date value leaves the column alone and is reported); the
  Review edit save does the same; the generator renders the column
  first, falling back to the provision answer when the column is
  blank. Review has a per-document editor for the dates. See
  `docs/TEMPLATE_FILL.md` ("Adoption dates").
- The merge report is recorded in the audit log (`buildAuditLog`
  carries `mergeInfo` / `mergeIgnored`), but it is cleared from the
  screen on the next `loadData` — download the audit log before
  reloading if the merge record matters.

## 15. External audit, 2026-11-14 — v0.5.0, commit 31a2b7b (Phase 1 BUILT 2026-11-14 — v0.6.0; Phases 2–3 BUILT 2026-11-15 — v0.8.0; Phase 4 OPEN)

An external source-code and business-rule audit was received in the
v2 chat on 2026-11-14. Verdict: functional foundation, NOT recommended
for production PBGC casework. Muse checked the worst claims against
the code the same day; the findings below marked CONFIRMED were
verified in the code (line refs are to `r5-generator.html` at v0.5.0
unless noted).

**P0 — confirmed in code:**
- **The app does NOT fill the official Word template.** It rebuilds
  the .docx from scratch (`buildDocumentXml` / `buildDocxBytes`,
  HTML lines 4887/4919). The official shell text does not appear
  anywhere in the file (`grep "Plan Summary Shell"` = 0). The
  generated file looks like the template but is not the template:
  styles, margins and protected content are not preserved.
  Required fix: use the approved shell as the input, modify
  designated cells only. **BUILT 2026-11-14 (v0.6.0)** — see
  `docs/TEMPLATE_FILL.md`.
- **Unknown dates are faked as 2000-01-01.** HTML line 5487:
  `effectiveDate: d.effectiveDate||"2000-01-01"`,
  `adoptionDate: d.adoptionDate||d.effectiveDate||"2000-01-01"`;
  same at HTML line 2972 and `flexImport.js:319`. Required fix:
  store unknown dates as null, require explicit review, never
  invent a date to satisfy the schema. **BUILT 2026-11-14 (v0.6.0)**
  — unknown dates are null; the 2000-01-01 default is gone.
- **Page citations are missing.** `scrape.js:1949` builds the
  citation as `{ document, page: null, section, ... }` — page is
  always null. Required fix: capture verifiable page + section
  references; require correction before final approval.
- **Adoption-date edits can be ignored.** Same gap as §14: the
  .docx Adoption Date row renders from
  `documentColumns[D].adoptionDate`, not the reviewed
  `provisions.adoptionDate` answer. One authoritative value per
  document is required; this is the §14 decision. **BUILT 2026-11-14
  (v0.6.0)** — §14 CLOSED; see `docs/TEMPLATE_FILL.md`.
- **Review gate permits incomplete summaries.** "Approve all"
  approves missing and ambiguous items too (README §11 records
  this); they render as "— missing —" in the .docx. Required fix:
  block final generation while material items are unresolved, or
  require documented exceptions.
- **Rates can go stale.** The rates import validates DOPT at import
  time (`ratesCalc.js` checks the uploaded calculator against the
  header DOPT), but no mechanism was found that clears or
  invalidates imported rates when DOPT (or another calculation
  input) changes afterwards. Required fix: invalidate dependent
  rates on input change.

**P1 — consistent with the code (not all line-checked):**
- N/A can be assigned without affirmative evidence in some rules
  (scraper infers N/A from absence in places); distinguish
  "not found" from "not applicable". (Re-check: the scraper now
  records `naBasis` on the explicit and document-search paths, and
  reconciliation downgrades a bare claim. Confirm this item is
  still open, or close it.)
- A new full JSON import replaces existing case data and review
  state; no source registry or conflict-aware merge.
- Amendments are not reconciled across effective dates; document
  columns are largely independent extractions (no carry-forward /
  supersession model).
- No mechanism found that resets an item's approval when its value
  or evidence is edited (`review.ts`: an 'approved' decision makes
  `itemNeedsReview` return false).
- Office validation (plain JS in the HTML) and the formal JSON
  schema are two implementations; they can drift.
- Phase-in model is percentage-only; the sample shell shows
  $80/80% entries the model cannot represent. **BUILT 2026-11-14
  (v0.6.0)** — `phaseInAmount` + `phaseInNote` added; schema v1.2.0.

**P2 — confirmed:** no CI workflow (`.github/workflows` does not
exist); no file-size limits, progress reporting, or measured
end-to-end runtime benchmark on the office workstation.

**Audit's recommended correction order (not yet agreed):**
Phase 1 — template-cell population, adoption dates, phase-in.
Phase 2 — citations, temporal provisions, N/A vs not-found, stop
fabricated dates. Phase 3 — approval controls (invalidate on edit,
stale rates, safe merge, block unresolved finals). Phase 4 —
performance, office-browser tests, Word compatibility, CI.

**Phase 1 — BUILT 2026-11-14 (v0.6.0, schema v1.2.0):** template fill
on copy B (`docs/TEMPLATE_FILL.md`, `templateFill.js`, shell embedded
as base64 with a SHA-256 check; from-scratch builder deleted);
adoption dates — one authoritative value per document, write-through
on merge and Review edit, per-document editor in Review (§14
CLOSED); phase-in — full provision (percent + amount + note);
effectiveDate 2000-01-01 default removed (unknown dates are null).
Verified: 218 tests pass; `scripts/verify_template_fill.cjs` (35
checks) + `scripts/verify_template_fill_docx.py` (46 checks);
missing-items and rates harnesses still pass on the fill API.

**Phase 2 — BUILT 2026-11-15 (v0.8.0, schema v1.4.0):**
citations, temporal provisions, N/A vs not-found, stop fabricated
dates — see `docs/REVIEW_VALIDATION.md` defects A–D and
`docs/SCRAPER_PATTERNS.md` "v0.8.0 — structured extraction
pipeline + 8 extraction defects". Real page citations (`extract.js`
`pdfPageMap`: St. Rose 71 pages, object numbering; Blond 106
pages, stream-order numbering — stated, never fabricated);
citation-text gap fixed (8 present provisions had `citation.text =
null` — block rules now return `sourceText`; `cleanText` no longer
merges a sentence-final period with the next section number;
sections compare numerically, 4.02 = 4.2 — `verifyCitations` is `[]`
on both sample plans); N/A only on affirmative evidence
(amendment silence is never N/A); structured extraction pipeline
(`pipeline.js`, new build region; condition extraction, value
normalization, reconciliation keys, citation verification, human
review queue); the 8 extraction defects fixed (NRA conditions, NRD
wording, formula/SSF, early-adjustment fractions, service kinds,
average compensation, QPSA %, employee contributions). Verified:
422 tests pass; actuarial suite `tests/fixtures/` +
`scripts/verify_actuarial.cjs` — precision 1.000, recall 1.000
(59/59), 0 FP, 0 abstentions, dates 34/34, citation text 59/59;
recall on the sample plans unchanged (St. Rose 39/15/7/0, Blond
41/19/1/0).

**Phase 3 — BUILT 2026-11-15 (v0.8.0):** approval controls
(stale rates, safe merge, block unresolved finals) — see
`docs/REVIEW_VALIDATION.md` defects A–D and
`scripts/verify_review_mirror.cjs` (77 checks). Safe bulk approve
(only present pairs with a complete citation; skips with reasons;
never overwrites a reject; `approvalSource` recorded); editing a
pair resets its approval and re-opens a final document to draft;
draft vs final with `publishFinal` blocking missing/ambiguous
pairs, citation defects, date conflicts, and stale rates; rates
inputs recorded on import and invalidated on header edits
(`invalidateStaleRates`); per-date classification (one date per
role, first date never effective, unlabelled dates listed, never
assigned). Verified: 422 tests pass; review-mirror harness 77/77;
all earlier harnesses still pass (template-fill 35 + 46,
missing-items 60 + 15, rates 37, contribution 60).

**Still open after Phases 2–3 (v0.8.0):**
- **Phase 4 — NOT STARTED:** no CI workflow (`.github/workflows`
  does not exist); office Word test — **DOCX-in-Word
  compatibility is OFFICE TEST REQUIRED, not claimed**; real
  file:// Edge load not verified; no measured runtime benchmark on
  the office workstation (Node timings on this VM only:
  `scripts/measure_timing.cjs` — St. Rose scraper 3,218 ms, Blond
  scraper 5,612 ms, generation ~175–204 ms; see
  `docs/RELEASE_NOTES_v0.8.0.md`).
- **Merge registry — NOT BUILT:** a new full JSON import still
  replaces existing case data and review state; no source registry
  or conflict-aware merge (audit P1, `docs/REVIEW_VALIDATION.md`
  §C "Open: source registry / conflict-aware merge"). The Phase 1
  correction order above needs the user's call before building it.
- **SPARR-invalidation scope (open question):**
  `invalidateStaleRates` clears the cover-page rates only, not
  `planMetadata.sparr` — `dataHasRates` does not count sparr
  alone. Whether a calculator-derived SPARR should also be cleared
  on invalidation is undecided.
- **Residual parser gaps (found by the actuarial suite, not
  fixed):** eligibility years with parenthetical digits or a
  service qualifier ("one (1) Year of Eligibility Service" reads
  only the age); percents written only in words with no
  parenthetical digits; the early-service kind rendering differs
  by section (sentence rule "10 yrs service" vs §4.02 block "10
  yrs vesting svc" for the same words).

**What this does NOT change:** the app remains a development-test
tool with synthetic documents. The audit's "not for production"
verdict matches that status. Phases 1–3 are built; Phase 4 has not
started — the order above needs the user's call before building it.

**Phase 4 — v0.9.0 status note (2026-11-15, Worker 3):** office
instructions, performance report, and the end-to-end baseline are
done; the Phase 4 gates are NOT closed. Office instructions —
README 15-step checklist, app Help, `docs/OFFICE_CHECKLIST.md`.
Performance — `docs/PERFORMANCE_v0.9.0.md` (stage medians/min/max;
generation 1 doc 0.191 s, 3 docs 0.215 s, 6 docs 0.516 s re-measured
0.327 s, 12 docs 0.560 s; St. Rose 4.442 s, Blond 7.638 s; office
browser OFFICE VERIFICATION REQUIRED). End-to-end baseline against
the v0.8.0 HTML — `scripts/verify_e2e.cjs` **222 passed, 25 failed**
of 247 checks; `scripts/verify_e2e_docx.py` **142 passed, 1 failed**
of 143 checks. All 25 failures fall into three causes: (1) no
carry-forward in the v0.8.0 HTML `runScraper` (E01 ×4, E15 ×1);
(2) the early-unreduced rule can never fire — it rejects any
sentence matching `/reduced|reduction/i` before checking
`/unreduced/i` (E02 ×2); (3) generate-final is blocked in every
standard case by `adoptionDate` + `otherService` "Citation has no
plan section" — the per-pair Edit form has no field to repair a
citation section, and the HTML's `citationIssues` does not exempt
explicit-absence readings the way `pipeline.js` `verifyCitations`
does. E19 proves the gate logic itself works with complete
citations. Note: the repo HTML changed under Worker 3 at 18:32
(Worker 2's `runScraper` rewrite requires
`R5Pipeline.reconcileAllProvisions`, which the embedded pipeline
does not provide), so the current HTML refuses every scrape —
**22 passed, 32 failed, 0 .docx files**. The v0.8.0 baseline was
re-verified against a reconstruction from the 18:20 script snapshot
(`/tmp/r5-v080.html`, not in the repo). The coordinator must rebuild
and re-run the harness before any release decision. `npm test`:
**486 passed, 0 failed**. Audit: `docs/AUDIT_v0.9.0.md` — no
release classification given; Word compatibility and office browser
execution stay OFFICE VERIFICATION REQUIRED. Also noted: the
embedded `scrape.js` region (3,057 lines) is older than the source
file (3,290 lines) — Worker 1 is actively editing it; the coordinator
rebuilds.

**Final remediation — BUILT 2026-11-15 (v0.9.0, schema v1.5.0):**
P0-1 extraction (NRA alternatives, participation wording classes,
3-condition eligibility, voluntary EEC vs employer, word percents);
P0-2 reconciliation integrated into `runScraper` (`reconcileAllProvisions`,
order confirmation, `state.performance`); P0-3 N/A only with documented
`naBasis` (`hasDocumentedNaBasis` authoritative); P0-4 PDF page-tree
extraction (one page/two streams → one page, no duplication; unknown
page when not verifiable); P0-5 separate `originalPlanEffectiveDate`
(never D1 by default; regression 1984-02-01 vs D1 2011-01-01);
P1-1 `ordering.js` (effective-date order, confirmation when unknown/
conflicting). Office instructions (15-step checklist, Draft vs Final,
no-OCR note, diagnostics), staged performance report, E2E suite
(E01–E19), placement counts 59/177/354/708 with 0 failures.
Verified by the coordinator on the built HTML: 506 tests pass;
actuarial 70/70, precision/recall 1.000; E2E 376/376; recall St. Rose
39/15/7/0, Blond 41/19/1/0; build byte-identical (SHA-256
`9aa428feaf715935d36d5d3f1ba19aee0a12d7628ba3c10151644aeeb4ba5051`).
Release classification: OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES
PASSED; OFFICE VERIFICATION REQUIRED. Still open: office test (Edge
file://, DOCX in Word, final gate on a real case, office timings);
merge registry; SPARR-invalidation scope; minor-amendment footnote
unreachable from the app; early-service rendering differs by section.
No production readiness declared.

**Final corrective actions — BUILT 2026-11-15 (v0.10.0, schema v1.5.0,
unchanged):** six defects from the latest main at audited v0.9.0.
- **Defect 1 — NRA alternatives.** The anniversary-basis reader is
  generalized (`ordinalWordValue`, compound ordinals, basis phrases):
  "age 65 or 5th anniversary of participation, if later" reads as the
  later-of alternative, never as a bare 65. Fixture f22. Changed:
  `scrape.js`, `scrape.test.ts`.
- **Defect 2 — eligibility conditions.** Every eligibility condition
  is extracted (age 21, 1 yr service, 1,000 hrs) and the AND/OR
  connectors are preserved with structured `materialConditions` —
  "age 21 OR 1 yr service" is never collapsed to AND. Fixture f23.
  Changed: `scrape.js`, `scrape.test.ts`.
- **Defect 3 — employee contributions.** Employee-contribution types
  are distinguished by actor with a general negation test: "not
  permitted to make voluntary contributions" is never read as
  permission, and voluntary employer contributions are never read as
  employee contributions. Fixture f24. Changed: `scrape.js`,
  `scrape.test.ts`.
- **Defect 4 — N/A needs a complete document, not just a basis.**
  A document-search N/A (or a legacy N/A with no structured basis)
  reaches final only when the source document column records
  `readComplete: true` (schema already carries the optional flag;
  the TS gate `pairReadyForFinal`/`finalBlockers` in `review.ts` /
  `generate.ts` supplies the column). An explicit quoted sentence
  stands on its own; no column supplied keeps the v0.9.0 basis-only
  rule; an N/A claimed for an unread document reconciles to missing.
  Fixture f25. **Integrator gap A (GUI wiring, closed by the
  coordinator):** the strict gate lived only in the TS path — the
  built HTML's `naBasisSupported(answer)` took no column and the
  Review had no way to set `readComplete`. Now the HTML's
  `naBasisSupported(answer, documentColumn)` passes the column to
  every delegate (scrape.js / ordering.js twins, which gained the
  same optional column param for parity, and the pipeline fallback),
  `pairReadyForFinal` / `pairBlockerReason` pass it through with a
  distinct "not confirmed as read in full" reason, and Review has a
  per-document "I read this document in full" checkbox in the
  document editor, saved with the document and recorded in the audit
  log (`state.docEdits`). The HTML demo's three columns now carry
  `readComplete: true` (Part 2 set it only in `demo.ts`; the HTML's
  own `DEMO_R5_JSON` copy lacked it, which the review-mirror
  harness caught). Proved through the built HTML's own code:
  `verify_review_mirror.cjs` §10 (19 checks) and the E2E suite,
  which drives the control for every final-bound case
  (`confirmDocumentsRead`). Changed: `types.ts`, `review.ts`,
  `generate.ts`, `scrape.js`, `ordering.js`, `pipeline.js`,
  `r5-generator.html` (gate + control + demo), `review.validation.test.ts`,
  `ordering.test.ts`, `scrape.test.ts`, `verify_review_mirror.cjs`,
  `verify_e2e.cjs`.
- **Defect 5 — PDF page numbers.** Indirect `/Contents` and `/Kids`
  resolution, inherited `/Contents`, and the scan fallback surviving
  blank pages (a blank page no longer loses the whole map). **Gap B
  (closed by the coordinator):** `extractPdf` labelled scan-fallback
  results `verified: true` (`pageNumbering === 'object'` whenever
  every text stream mapped, regardless of `via: 'scan'`). Scan-built
  maps now report `pageNumbering: 'scan'` with `verified` /
  `pageVerified` false — only the page tree verifies a number.
  **Correction this exposed:** the v0.9.0 audit's "St. Rose 71 pages
  object/verified" was the same mislabelling — the St. Rose file has
  71 `/Type /Page` objects but NO `/Type /Pages` node, so its map
  comes from the scan; it is now honestly `scan`, verified false.
  Numbers, text (139,466 chars), and recall are unchanged.
  `verify_pdf_pages.cjs` check 13 and the `extract.test.ts` blank-page
  test now assert the corrected expectation. Changed: `extract.js`,
  `extract.test.ts`, `verify_pdf_pages.cjs`,
  `docs/SCRAPER_PATTERNS.md`.
- **Defect 6 — CSP + accessibility + performance.** CSP meta
  `<meta http-equiv="Content-Security-Policy" content="connect-src 'none'">`
  at line 6 of the built HTML's static head; 2 real label gaps fixed
  (`headerSourceSelect` aria-label, `#ratesPaste` aria-label);
  `scripts/verify_a11y.cjs` (10 checks, including 2 new CSP checks);
  `docs/PERFORMANCE_v0.10.0.md`. The a11y fixes live in the app-code
  region the build preserves byte-for-byte, and the coordinator
  verified they survive the rebuild.
Verified by the coordinator on the built HTML: 542 tests pass;
actuarial 98/98 (25 fixtures), precision/recall 1.000, dates 55/55;
E2E 442/442, E2E docx 300/300; review mirror 109/109; PDF pages
56/56; reconciliation 47/47; template fill 35/35 + 46/46 docx;
missing items 60/60 + 15/15 docx; rates 37/37; contribution 65/65;
placement counts 59/177/354/708 with 0 failures, 2,156 docx checks;
a11y 10/10; recall St. Rose 39/15/7/0, Blond 41/19/1/0; build
byte-identical on rebuild twice (SHA-256
`9945fec3faadaeb5de022a058d07805640e759fdafd2d9414c9841e8477ac5c8`,
1,253,930 bytes, 0 fetch, v0.10.0). Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED. Still open: office test (Edge file://, DOCX in Word, final
gate on a real case, office timings); merge registry;
SPARR-invalidation scope; minor-amendment footnote unreachable from
the app; early-service rendering differs by section. No production
readiness declared.

**Targeted remediation — BUILT 2026-11-15 (v0.11.0, schema v1.6.0):**
PDF citation pages, document classification, minor-amendment
footnotes, eligibility hours, plus integration of the three builder
parts.
- **Defect 1 — PDF citation pages (NEW P0).** `bindStep()` dropped
  the page metadata from `R5Extract.extractFile()`, and
  `runScraper()` passed dead fields and no page metadata, so the
  scraper defaulted to page 1 or null. `PdfPageMetadata` is declared
  in `types.ts`; `pipeline.js` `identifyProvisions()` takes kind +
  pageMetadata, applies the verified `firstTextPage`, and nulls
  unverified pages; `bindStep` stores `d.pageMetadata`;
  `runScraper` passes kind + pageMetadata. A one-page PDF cites
  page 1, a two-page PDF cites page 2 for §3.01 on page 2, a scan
  PDF cites no page until you verify it. No schema change. Changed:
  `types.ts`, `pipeline.js`, `pipeline.test.ts`,
  `verify_pdf_pages.cjs`, `r5-generator.html`.
- **Defect 2 — document classification (NEW P1).** The document
  type came only from the filename classifier and was never
  correctable. Schema v1.6.0 adds a 10-value type enum and optional
  `DocumentColumn` fields (`minorChange`, `significantChange`,
  `materialityUncertain`, `materialityConfirmed`,
  `minorChangeSummary`, `affectsSeparatedVested`,
  `affectsMajorityOwner`); `classifyAmendmentMateriality` in
  `types.ts` with a twin in `ordering.js`; `reclassifyDocument` is
  the ONE place a type change is made; `applyDocumentTypeChange`
  re-derives N/A bases, invalidates the approvals the change
  affects, and re-opens the case to draft; the HTML document editor
  has a type select, minor/significant checkboxes, summary +
  confirmation controls. Changed: `types.ts`, `ordering.js`,
  `ordering.test.ts`, `review.ts`, `review.validation.test.ts`,
  `schema/r5.schema.json`, `verify_reconciliation_e2e.cjs`,
  `verify_e2e.cjs`, `r5-generator.html`.
- **Defect 3 — minor-amendment footnotes (STILL_THERE P1).**
  `runScraper` rebuilt `documentColumns` without
  `minorChange` / `significantChange`, so the footnote path was
  unreachable. Footnote documents are now removed from the columns
  and rendered as numbered footnote paragraphs after "Other relevant
  history…" — with your summary, or none. An amendment whose
  materiality is uncertain keeps its column and blocks final until
  you confirm it. Changed: `templateFill.js`,
  `templateFill.test.ts`, `verify_e2e.cjs`, `r5-generator.html`.
- **Defect 4 — eligibility hours (STILL_THERE P0).**
  `hoursOfServiceMatch` required the literal words "hours of
  service", so "with 1,000 hours" returned null and the hours
  condition was silently dropped. Bare "N hours" now reads in
  digits and words ("fifteen hundred hours", "1,000 or more
  hours") with guards: a qualified reading wins, "N hours per
  week/day/month" is a schedule never a threshold, word/digit
  disagreement returns conflict, longer-number fragments are never
  read. Fixture f26. Changed: `scrape.js`, `scrape.test.ts`,
  `tests/fixtures/f26-eligibility-hours.txt` +
  `.expected.json`.
- **Ambiguous, not missing (assignment requirement 4) —
  IMPLEMENTED, not a deviation.** The builder declined
  unresolvable sentences so the item became missing, arguing a
  single rule cannot emit merge-level ambiguous status. The
  integrator found a contained, general merge-level change that
  can: a rule test returns `{ declined: true, reason }`;
  `scrapePlanText` records the first decline per field; at
  assembly, a decline with no present value emits
  `status: 'ambiguous'`, value null, the declined sentence as the
  citation, and the reason in the note. A decline outranks a
  document-search N/A but never outranks a present value from
  another sentence. The 5 builder tests changed missing →
  ambiguous, plus a "clean sentence wins over a declined one"
  test. `scrape.test.ts` 122/122.
- **Integration items (closed by the integrator).** (a) E04 now
  expects page 1 through `bindStep` (legitimate correction — the
  behaviour itself changed; the harness FileReader stub became a
  delivering stub). (b) Version bump to v0.11.0 everywhere
  (`R5_PRODUCT_VERSION`, test/harness pins, "What's new —
  v0.11.0" body, footer/header labels). (c) Pipeline gaps: (i)
  BPD/DOPT five-year historical filtering threaded through
  `resolveOrdering` / `reconcileAllProvisions` (HTML
  `orderingOptsFor()` guards against inheriting the demo's DOPT
  on a fresh upload); (ii) `reconcileAllProvisions` returns
  full-length provision arrays — footnote documents get their own
  extraction records, no carry-forward in or out; (iii) `loadData`
  preserves `state.docEdits` across re-scrapes (remapped to the
  new column order; a new case drops all entries). (d) Build
  marker: `ordering.js` line 1 already matched the build script's
  expectation, so no script change was needed; the build passes
  from a clean copy.
Verified by the integrator on the built HTML: 583 tests pass;
actuarial 103/103 (26 fixtures), precision/recall 1.000, dates
57/57, citation text 103/103, 0 abstentions; E2E 453/453, E2E docx
300/300; review mirror 109/109; PDF pages 85/85; reconciliation
77/77; template fill 35/35 + 46/46 docx; missing items 60/60 +
15/15 docx; rates 37/37; contribution 65/65; placement counts
59/177/354/708 with 0 failures, 2,156 docx checks; a11y 10/10;
recall St. Rose 39/15/7/0, Blond 41/19/1/0; build byte-identical on
rebuild twice (SHA-256
`094485c71b3af09b47e7d1eb8da42ddb549b8b590f44214fec0eb6bb0ebf2694`,
1,305,093 bytes, 0 fetch, v0.11.0). Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED. Still open: office test (Edge file://, DOCX in Word,
final gate on a real case, office timings); merge registry;
SPARR-invalidation scope; early-service rendering differs by
section; pre-existing local drift in the frozen `apps/r5-gui`
reference files and `package-lock.json` /
`packages/module-1-r5/package.json` vs the remote v0.10.0 blobs
(NOT part of this release, NOT in the push list — needs a separate
decision). No production readiness declared.

**Real-case verification gaps — BUILT 2026-11-16 (v0.11.1, schema v1.6.1):**
Gaps G1–G3 from the read-only real-case verification audit of v0.11.0.
- **G1 — output filename (code).** The .docx was named
  `Plan-Summary-<case>.docx`; the closeout standard is `<case>R5.docx`.
  Fixed in both generation paths (draft and final):
  `(caseNumber||"draft")+"R5.docx"`. Changed: `r5-generator.html`
  (2 lines, app-code region — the build preserves it), `docs/CONTRIBUTION_DESIGN.md`
  (§12.2). The dev-reference GUI (`apps/r5-gui/src/App.tsx`) still
  builds the old name — dev reference only, left unchanged; see the
  local-drift note below.
- **G2 — case-number format not validated (code).** The schema accepted
  any string, so a mistyped case number flowed into the filename and
  the header unchecked. ALL.CASE is exactly 8 digits, text with
  leading zeros (BCV Data Dictionary). Now: schema pattern
  `^(|[0-9]{8})$` (empty only when not yet entered — fill it in
  Review); the header gate (`headerMissing`) flags a mistyped number
  the same way it flags a missing one, with the label "Case number
  (must be 8 digits)"; the final gate (`finalBlockers`, TS +
  HTML mirror) blocks with "Case number must be 8 digits."; the
  header form trims stray spaces at the one place it writes the
  value and says "8 digits" next to the field. Schema v1.6.1
  (validation tightening, no shape change). Changed:
  `schema/r5.schema.json`, `types.ts`, `generate.ts`,
  `r5.test.ts`, `review.validation.test.ts`, `r5-generator.html`,
  `verify_e2e.cjs` (new G1/G2 section through the real workflow).
- **G3 — no OCR (workflow, not a code fix).** Scanned image-only PDFs
  return nearly no text by design — the app has no OCR and none was
  added. Documented as the OCR-first step in `README.md` (Document
  text extraction) and `docs/OFFICE_CHECKLIST.md` (steps 6, 13, 14,
  "What this app does not do"): OCR the scan first with
  bulk-ocr-studio, then upload the text or JSON it produces; or paste
  the text; or use the scraper prompt with Copilot.
- **Version bump to v0.11.1** (`R5_PRODUCT_VERSION`, test/harness
  pins, "What's new — v0.11.1" body, footer/header labels).
Verified: 590 tests pass (583 at v0.11.0 + 7 new: 5 schema-pattern
cases + 1 empty-number case in `r5.test.ts`, 1 final-gate case in
`review.validation.test.ts`); actuarial 103/103 (26 fixtures),
precision/recall 1.000, dates 57/57, citation text 103/103, 0
abstentions; E2E 461/461 (453 + 8 new G1/G2 checks through the real
workflow), E2E docx 300/300; review mirror 109/109; PDF pages 85/85;
reconciliation 77/77; template fill 35/35 + 46/46 docx; missing items
60/60 + 15/15 docx; rates 37/37; contribution 65/65; placement counts
59/177/354/708 with 0 failures, 2,156 docx checks; a11y 10/10; recall
St. Rose 39/15/7/0, Blond 41/19/1/0; build byte-identical on rebuild
(SHA-256 `00085da0331e586f20438bf8db1d35f4990bef36b6b01ee97579dee85f574ae5`,
1,306,629 bytes, 0 fetch, 0 `Plan-Summary-`, v0.11.1). Timing: 12-doc
DOCX generation medians 1.131 s and 0.830 s on two runs of the
identical build (6-doc 0.304 s and 0.588 s) — shared-VM noise, not a
regression; no v0.11.1 change touches the generation path.
Release classification: OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES
PASSED; OFFICE VERIFICATION REQUIRED. Still open: office test (Edge
file://, DOCX in Word, final gate on a real case, office timings);
merge registry; SPARR-invalidation scope; early-service rendering
differs by section; pre-existing local drift in the frozen
`apps/r5-gui` reference files and `package-lock.json` /
`packages/module-1-r5/package.json` vs the remote v0.10.0 blobs (NOT
part of this release, NOT in the push list — needs a separate
decision). No production readiness declared.

**Legacy-import citation misattribution — BUILT 2026-11-19 (v0.11.2):**
Fix for the adapt436 program's finding (Gate 2 v0.7.7, N13-FA): the
restated-document answers in FA case 24680135 all read 'missing'.
- **Cause (two defects, one root).** (1) `normalizeProvisions`
  (app code) read a legacy v1.0.0 single-object answer as the D1
  answer whatever it cited, so the restated "January 1" plan-anniversary
  answer landed on the Original plan document (D1) and the restated
  column (D4) read missing. (2) The contribution builder matched
  `citation.document` against column names by exact equality only, so
  a citation using the short name "Restated Plan Document" was dropped
  when the column reads "Restated Plan Document (2019) — Cedar Falls …".
- **Fix.** One citation rule everywhere (exact match wins; a short name
  must match exactly one column, otherwise no match — never guessed):
  `resolveCitationColumn` / `findCitationColumnMatches` /
  `citationMatchesColumnName` in `contribution.js`, used by the
  dropped-citation gate, the passage and document-level column lookups,
  the missing-evidence issue gate, and the header-source kind check;
  `normalizeProvisions` places a legacy single answer at the column
  its citation names (D1 when there is no citation, no match, or an
  ambiguous match — the ambiguity is written to the answer's audit
  trail); `citationCode` in `columns.ts` and its HTML mirror render
  the same short name as the D-code. A short name matching more than
  one column is dropped with a distinct blocking
  `ambiguous-citation:<findingId>` warning, never guessed. Schema text
  (no validation change, still v1.6.1) and `docs/CONTRIBUTION.md` /
  `docs/CONTRIBUTION_DESIGN.md` now state the rule. The N13 expectation
  and the R1-O-23 routing do NOT change.
- **Version bump to v0.11.2** (`R5_PRODUCT_VERSION`, test/harness
  pins, "What's new — v0.11.2" body, footer/header labels).
Verified: 596 tests pass (590 at v0.11.1 + 6 new: 5 citation
short-name cases in `contribution.test.ts`, 1 `citationCode` case in
`r5.test.ts`); new harness `scripts/verify_legacy_import.cjs` 22/22
(restated citation at D4, citation survives the contribution builder,
ambiguous → D1 with audit note, no-citation → D1, unknown citation →
D1 with audit note, citationCode D4/ambiguous/exact, array form
untouched); actuarial 103/103 (26 fixtures), precision/recall 1.000,
dates 57/57, citation text 103/103, 0 abstentions; E2E 461/461, E2E
docx 300/300; review mirror 109/109; PDF pages 85/85; reconciliation
77/77; template fill 35/35 + 46/46 docx; missing items 60/60 + 15/15
docx; rates 37/37; contribution 65/65; placement counts 59/177/354/708
with 0 failures, 2,156 docx checks; a11y 10/10; build byte-identical
on rebuild (SHA-256
`ddc65bcbd87a5ef250c7672c62898d5de924a00148d600d32e433a9dabd7c883`,
1,314,677 bytes, 0 fetch, v0.11.2). Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED. Still open: office test (Edge file://, DOCX in Word, final
gate on a real case, office timings); merge registry;
SPARR-invalidation scope; early-service rendering differs by section;
pre-existing local drift in the frozen `apps/r5-gui` reference files
and `package-lock.json` / `packages/module-1-r5/package.json` vs the
remote v0.10.0 blobs (NOT part of this release, NOT in the push list —
needs a separate decision). No production readiness declared.

**Eight confirmed defects — BUILT 2026-11-21 (v0.11.3):**
Four read-only investigations against v0.11.2 confirmed eight
defects; all eight repaired, each with regression tests.
- **R5-01a/b/c — SPARR and stale rates.** `invalidateStaleRates`
  cleared rates and provenance but left `planMetadata.sparr`; a lone
  calculator SPARR was never freshness-checked; a refused re-import
  kept the old SPARR. Fixed per-rate: SPARR clears only when a SPARR
  input changed (NOIT date, NOD date, termination type) and only when
  calculator-derived; `dataHasRates` counts a lone calculator SPARR;
  a refused re-import clears the old calculator SPARR. DOPT-only and
  plan-anniversary-only changes keep it; a provenance-less SPARR is
  left to reviewer judgment. Mirrored in the HTML.
- **R5-02/1–4 — scraper service kinds.** Eligibility now reads with
  the `eligibility|participation` qualifier (vesting/credited
  sentences decline; kind carried as `serviceKind`); disability
  age-40 labels by kind; early-reduced lists read the same in a
  paragraph and in a section (all alternatives, kinds, OR kept;
  block rule generalised beyond §4.02/§4.2); word-form years read via
  the shared NUMBER_TOKEN reader. Fixture expected JSONs f01/f02/f11/
  f25 and three E2E expectations updated to the corrected
  "10 yrs vesting svc" label (their texts say "Years of Vesting
  Service") — behaviour changes per the defect fixes, recorded here.
- **R5-03 — document-level citation.** An ambiguous or no-match
  document-level citation is now dropped with a blocking
  ambiguous-citation / dropped-evidence warning and a blocking
  missing-evidence issue, never cited as verified evidence. Unique
  match unchanged.
- **R5-04A — TS final gate.** `finalBlockers` now calls
  `materialityUncertainBlockers`; uncertain amendment materiality
  blocks, a confirmed classification clears it.
- **R5-04B — header edit after final.** A changed `[data-meta]`
  value (and a `[data-header-source]` change) now re-opens to draft
  and clears the generated download.
- **Version bump to v0.11.3** (`R5_PRODUCT_VERSION`, test/harness
  pins, "What's new — v0.11.3" body, footer/header labels). Schema
  stays v1.6.1.
- **New harness** `scripts/verify_placement_blocks.cjs` +
  `verify_placement_blocks_docx.py` (4- and 9-doc block boundaries,
  footnote, leading-zero case number): 9/9 + 1,432/1,432.
Verified: 613 tests pass (596 at v0.11.2 + 17 new); actuarial 103/103
(26 fixtures), precision/recall 1.000, dates 57/57, citation text
103/103, 0 abstentions; E2E 461/461, E2E docx 300/300; legacy import
27/27 (22 + 5 new check-h); review mirror 120/120; PDF pages 85/85;
reconciliation 77/77; template fill 35/35 + 46/46 docx; missing items
60/60 + 15/15 docx; rates 37/37; contribution 65/65; placement counts
59/177/354/708 with 0 failures, 2,156 docx checks; a11y 10/10;
generation medians 1 doc 0.193 s, 3 docs 0.192 s, 6 docs 0.331 s,
12 docs 0.703 s — all faster than the references, no regression; build
byte-identical on rebuild (SHA-256
`ccb09770c5d22c86ae794ce112ff524b8243dd612341c2e4934f7a3ee0646f29`,
1,328,596 bytes, 0 fetch, v0.11.3). Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED. Still open: office test (Edge file://, DOCX in Word, final
gate on a real case, office timings); merge registry; 4042
authorization date / UNGB as R5-side inputs — no R5 JSON field exists,
design decision for Herick (do NOT add fields); pre-existing local
drift in the frozen `apps/r5-gui` reference files and
`package-lock.json` / `packages/module-1-r5/package.json` vs the
remote v0.10.0 blobs (NOT part of this release, NOT in the push list —
needs a separate decision). No production readiness declared.

**RC recovery — BUILT 2026-11-29 (v0.11.4-rc.1):**
Four investigations (D1–D4) plus clean-clone gaps (R1–R3) against
v0.11.3; all repaired, each with a regression test written before
the fix.
- **D1 — final gate checks the document grid.** `finalBlockers`
  (TS + HTML mirror) now loops the document grid from
  `documentColumns`, never the stored answers array: an absent
  position blocks with "No answer for this document — needs review.";
  an answer past the last column blocks as "No such document column
  (Dn)"; an empty field blocks every column. `remainingPairs` /
  `bulkApproveSafe` are grid-driven the same way. Strict validators
  reject a provision array whose length ≠ document columns (field +
  both counts named). A legacy single answer is placed by citation
  (TS adopts the HTML v0.11.2 rule); a long array is never truncated.
  Flex import pads with "flex import: no answer for this document";
  a partial merge reports still-missing coverage. The explicit-review
  policy for ordinary missing answers is unchanged (pinned by T8).
- **D3 — conditional removals read ambiguous, never N/A.**
  Whole-sentence inspection; exception / population / limit
  constructions (never lone words) make a removal sentence ambiguous
  with the sentence + explanation, no naBasis minted; present-beats-
  absence preserved; unconditional absence stays N/A with an explicit
  basis. The same tail inspection applies to all 17 rule.na tests.
  New fixtures f27–f29 (ambiguous), f30 (unconditional N/A guard),
  f31 (control: "for any Participant" stays N/A). The actuarial
  harness now asserts status equality for non-present expectations,
  so a wrong status fails instead of passing.
- **D4 — rates detection.** `dataHasRates` now uses
  `rateProvenanceEntries(...).length > 0`: an absent key, null, or []
  means no rates; a single entry counts. SPARR branches unchanged.
  A rate-less document now publishes final.
- **R1 — vendored compromise.** `vendor/compromise-14.14.4.js`
  (SHA-256
  `104c3a47e772d3d40b672f7935114b1b71fbce7a0a4a90cb76e29b164e49ba2a`,
  351,120 bytes) via a vitest alias; scrape + pipeline tests pass
  with `node_modules/compromise` absent (184/184 in a clean copy).
- **R2 — shared vendor-binary loader.** One helper per language (TS
  `src/vendorBinaries.ts`, CJS `scripts/vendorBinaries.cjs`, Python
  `scripts/vendor_binaries.py`), binary → Base64 → SHA-256; all six
  consumers converted (shell
  `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`,
  rates
  `cd57425a24a4ee57b9c86d6c600e3b32c7b3953835964c2d522a5c598082ce20`).
- **R3 — outside files are optional.** `R5_AMB_REPO` (contribution
  protocol cross-check) and `R5_PLAN_DOCS` (sample-plan PDFs) skip
  with a printed SKIP line naming the variable and path when
  unset/absent, and hard-fail when set-but-missing;
  `extract.test.ts` shell tests now read the in-repo vendored shell.
- **D2 — N/A wording (docs only).** README, OFFICE_CHECKLIST, and
  in-app Help now state the N/A rules as the code runs them (E1–E12,
  E14, E15): a basis is a quoted sentence or a full-document search;
  a quoted sentence needs no read-in-full tick; a search counts only
  for a full plan document with the tick; no approval clears an N/A
  with no basis; a rejected N/A blocks final. No policy change.
  CONTRIBUTION.md left as-is (E13 not applied — see the unrelated
  finding below).
- **TypeScript.** The production check is clean: the one production
  error (`review.ts:508`, widened to `DocumentColumn | null`) is
  fixed, plus three strict-null errors the new D1 code introduced in
  `types.ts` (`placed.audit` pushes go through a local array). New
  `packages/module-1-r5/tsconfig.prod.json`;
  `scripts/verify_all.sh` runs the production-only check.
- **Version bump to v0.11.4-rc.1** (`R5_PRODUCT_VERSION`, test/harness
  pins, "What's new — v0.11.4-rc.1" body, footer/header labels; the
  build-script `--version` regexes accept an optional `-rc.N`).
  Schema stays v1.6.1.
- **New harnesses** `scripts/verify_all.sh` (the §7 R5 RELEASE
  VERIFICATION block) and `scripts/verify_gate_parity.cjs` +
  `scripts/gate_parity_ts.ts` (TS/HTML final-gate parity on the
  T6/T7/T9 fixtures): 7/7.
- **Two justified expectation changes** (recorded in
  `docs/AUDIT_v0.11.4.md`): `review.validation.test.ts`
  bulkApproveSafe skipped list (array-driven → full grid);
  `scrape.test.ts` cap sentence ("no lump sum in excess of $5,000")
  now ambiguous per the D3 spec.
Verified: 639 tests pass (613 at v0.11.3 + 26 new); actuarial 104/104
(31 fixtures), precision/recall 1.000, dates 67/67, citation text
104/104, 0 abstentions; E2E 461/461, E2E docx 300/300; legacy import
27/27; review mirror 120/120; gate parity 7/7; PDF pages 85/85;
reconciliation 77/77; template fill 35/35 + 46/46 docx; missing items
60/60 + 15/15 docx; rates 37/37; contribution 65/65; placement counts
59/177/354/708 with 0 failures, 2,157 docx checks; placement blocks
9/9 + 1,432/1,432; a11y 10/10; clean-clone verification: fresh copy
(no node_modules), `npm ci` exit 0 (352 packages), `npm test` 639/639,
`bash scripts/verify_all.sh` RC PASS; scrape + pipeline tests 184/184
with `node_modules/compromise` absent. Build byte-identical on two
clean-copy rebuilds (SHA-256
`fc047fe180352313561d23de20f09cecbdad814c9301603a571f0f02164d7fce`,
1,341,232 bytes, 0 fetch, v0.11.4-rc.1). Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED. Still open: office test (Edge file://, DOCX in Word, final
gate on a real case, office timings); merge registry; 4042
authorization date / UNGB as R5-side inputs — no R5 JSON field exists,
design decision for Herick (do NOT add fields). No production
readiness declared.

**RC follow-up — BUILT 2026-11-29 (v0.11.4-rc.2), GATE
INCOMPLETE:** D3b (scraper now reads the text before the removal
verb; fixtures f32–f37) + H1 (.docx checks skip cleanly on a
skipped harness, fail on a missing input file). Version bump to
v0.11.4-rc.2 (`R5_PRODUCT_VERSION`, test/harness pins, "What's
new — v0.11.4-rc.2" body, footer/header labels). Build
byte-identical on two clean-copy rebuilds (SHA-256
`d4590d19ffc181f7669c658b98bbb21a727ff1f16ac3315586e9ea3d1cdaba3c`,
1,344,718 bytes, 0 fetch, v0.11.4-rc.2); the shipped SHA matches
both builds and differs from the accidental in-repo intermediate
SHA `20e432ee…` (see `docs/AUDIT_v0.11.4-rc.2.md`). Verified on
the final build: 639 unit tests, actuarial 106/106 (37 fixtures),
precision/recall 1.000, dates 79/79, citation 106/106. NOT
verified: the fresh-clone gate (`npm test` + `verify_all.sh` in
`/tmp/r5-clone`) and the final in-repo `verify_all.sh` run did
NOT run — the runtime raised an execution-risk check and ordered
the work to stop and ask the user first. `npm ci` in the clone
passed (exit 0, 352 packages). RC decision: FAIL against the
rc.1 §11 acceptance conditions (gate blocked, not a failed
defect). Do NOT push until the user clears the gate and the two
runs pass. Performance timings were not re-run (no generation-path
change); `docs/PERFORMANCE_v0.11.4.md` is unchanged.

**RC follow-up — BUILT 2026-11-29 (v0.11.4-rc.3), GATE
INCOMPLETE:** D3c (a removal sentence is an explicit N/A only
when the whole sentence matches one of three plain forms;
fixtures f38–f42). Version bump to v0.11.4-rc.3
(`R5_PRODUCT_VERSION`, test/harness pins, "What's new —
v0.11.4-rc.3" body, footer/header labels). Build
byte-identical on two clean-copy rebuilds (SHA-256
`09e72fae0dec6a63024eac330007b4a216195a8b87a41bf020d1e39cacc3b3ec`,
1,351,469 bytes, 0 fetch, v0.11.4-rc.3); the shipped SHA matches
both builds. The first full-copy build attempt failed on a full
/tmp (512 MB tmpfs; `/tmp/r5-clone` 360 MB untouched) and
truncated only the /tmp copy's HTML — the in-repo file was never
at risk; both shipped builds ran from minimal clean copies
holding exactly the files the build script reads (see
`docs/AUDIT_v0.11.4-rc.3.md`). Verified on the final build:
645 unit tests, actuarial 106/106 (42 fixtures),
precision/recall 1.000, dates 89/89, citation 106/106; gate
parity 7/7, review mirror 120/120, rates round-trip 37/37.
NOT verified: the fresh-clone gate and the full verify_all.sh
run did NOT run — the verification worker runs the gate after
this fix lands. Do NOT push until the gate passes. Performance
timings were not re-run (scraper-only change);
`docs/PERFORMANCE_v0.11.4.md` is unchanged. Boundary recorded
(not expanded): in the `rule.na` path the whitelist applies
only when the field has removal phrases in `EXPLICIT_REMOVAL`
(see `docs/AUDIT_v0.11.4-rc.3.md`).

**Unrelated findings recorded during the v0.11.4 recovery (not part
of it, not fixed here):**
- **contribution.js N/A-basis gap (D2 E13 not applied).**
  `contribution.js:509-513` (`reviewStateForPair`) and `:1209-1216`
  (N/A finding) map every unrejected N/A to `reviewed` / `fact`
  with no basis check, so an unsupported N/A — which blocks final —
  contributes as a clean fact with no issue. `docs/CONTRIBUTION.md`
  was left as-is; the E13 wording fix would misstate the code. Owner
  decision needed: either the contribution mapping gains a basis
  check, or the doc records the divergence.
- **React dev app has no final gate (D1 F7, out of scope).**
  `apps/r5-gui` is a frozen dev reference with no final gate and is
  not the office deliverable; it was not touched.
- **468 test-only TypeScript errors (separate item).** Full
  `tsc --noEmit` reports 468 errors, all test-only, across 13 test
  files (452 across 12 files at the v0.11.3 investigation; the
  v0.11.4 recovery added 16 — flexImport T4/T5 +14, the new
  finalGateCompleteness file +2). Production files are clean (see
  `tsconfig.prod.json`). By file: contribution.test.ts 215,
  templateFill.test.ts 93, flexImport.test.ts 81, ratesCalc.test.ts
  47, missingPrompt.test.ts 9, ordering.test.ts 5,
  review.validation.test.ts 4, extract.test.ts 4,
  dates.validation.test.ts 4, r5.test.ts 2,
  finalGateCompleteness.test.ts 2, scrape.test.ts 1,
  pipeline.test.ts 1. Dominant codes: TS2554 171, TS7006 160,
  TS18047 90, TS7016 13, TS2345 9, TS18046 6, TS18048 4, TS7053 3,
  TS2532 3, TS7031 2, TS2533 2, TS2353 2, TS2352 1, TS2339 1,
  TS18049 1. Root causes: missing `.d.ts` for plain-JS modules
  (`contribution.js`, `templateFill.js`, `pipeline.js`,
  `ordering.js`, `scrape.js` — TS7016 13×, driving the implicit-any
  TS7006 and arity TS2554 errors); unchecked nullables in tests
  (TS18047/TS18046/TS18048); `tsc` is not part of `npm test`. Fix
  direction: add the five missing `.d.ts` files, then fix the
  remaining errors file by file. Not fixed in this round; the
  production-only check (`tsconfig.prod.json`) is clean.
