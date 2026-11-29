# PBGC R5 Generator

FROZEN at r5-v0.11.4-rc.3. Changes only for a reported defect.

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
no external files, no ES modules, no external fonts (Helvetica Neue /
Arial — no font is downloaded). Double-click it to open it; it works offline.

**Use it like this — the 15-step office checklist**
(see `docs/OFFICE_CHECKLIST.md` for the printable record sheet):

1. Open the GitHub repository.
2. Download the raw `r5-generator.html` file.
3. Confirm the downloaded file has the `.html` extension.
4. Double-click the file in Windows 11.
5. Test with the fictional demo — press **Try the demo** (invented
   Riverbend plan, no real data).
6. Import fictional plan documents.
7. Confirm document dates and chronological order (oldest is D1).
8. Run extraction.
9. Review every material provision and source citation. For each
   document, tick **I read this document in full** in the document
   editor — an N/A that rests on a document search cannot reach
   final until you confirm you read that document in full. An N/A
   needs a documented basis. A quoted sentence from the source is a
   basis. It needs no read-in-full tick. A search is a basis only for
   a full plan document. And only when you tick the box. Check
   each PDF citation carries a real page (a scan PDF cites no page
   until you verify it), and correct any document type the
   classifier got wrong in the document editor — a minor amendment
   belongs in a footnote, not a column.
10. Correct unresolved or unsupported results.
11. Generate a draft R5.
12. Open the DOCX in Microsoft Word.
13. Check its content and layout — including any minor-amendment
    footnote after "Other relevant history…".
14. Test the final-publication gate. Try it with a document-search
    N/A from a document you have not confirmed read in full: the gate
    must refuse it, and must pass once you tick the box. An N/A from
    a quoted sentence needs no tick. An N/A with no basis must still
    fail.
15. Record the results.

**Draft and Final.** A draft is a working document. Generate it any
time the review and the header are done. The final gate never blocks
a draft. A final is the document for the case file. The final gate
must pass first. The header must be complete. Every pair must be
approved, except a supported N/A. A supported N/A needs no approval.
An N/A needs a documented basis. A basis is a quoted sentence from
the source. Or a full-document search with no provision found. A
search counts only for a full plan document. And only when you confirm
you read that document in full. An N/A with no basis blocks final. A
rejected N/A blocks final. A missing or ambiguous item needs your
explicit per-item approval to reach final. A citation defect still
blocks final, even after approval. Every document date must be
confirmed. Imported rates must be fresh. Any edit re-opens a final
document to draft.

**No OCR.** The app cannot read text from a scanned image-only PDF.
It has no text layer to read. Paste the text instead (Step 1), or
upload JSON from the office OCR app (Step 2), or use the downloadable
scraper prompt with Microsoft Copilot under the PBGC license
(copy-paste by hand, no API). Do not upload real PBGC documents to an
unrestricted external LLM.

**If something goes wrong.** File opens as text, not as the app: the
download saved the wrong type — download the raw file again and
confirm the name ends in `.html`. Extraction returns no text: the PDF
is image-only — paste its text, or use the scraper prompt. Rates are
refused: check the lookup month (first day of the month after DOPT)
and the add-in values in the calculator file. Generate is locked: the
header is incomplete (plan name, case number, DOPT) or items are still
pending — the locked message names what is missing. The .docx will not
open: check where the file was saved; on an iPhone use **Share the
.docx…** (Save to Files) — a download from inside another app may not
save anywhere at all.

The Vite + React + TypeScript app in `apps/r5-gui/` is **development
reference only** — it is NOT the office deliverable and does not meet
the office constraint. Do not give it to an office user as the app.

## What it does

1. **Scraper → JSON.** Plan documents, amendments, and restatements are
   scraped (with human review) into JSON per `schema/r5.schema.json` —
   the 61 items from `r5-items.txt`, guided by `plan-summary-rules.txt`
   (08/03/2023).
2. **GUI generator → Word document.** Approved JSON is fed into a GUI app
   that fills the actual Plan Summary shell (`Plan Summary Shell.docx`,
   copy B — see `docs/TEMPLATE_FILL.md`) and outputs a finished R5 Word
   document.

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

The UI is built with the PBGC Design System v1.1.0 **draft**
(`ErChulo/pbgc-design-system`, fetched 2026-11-08 — see
`docs/PBGC_DESIGN_SYSTEM_DESIGN.md`, `docs/PBGC_DESIGN_SYSTEM_tokens.json`,
`docs/PBGC_DESIGN_SYSTEM_tokens.css`, `docs/PBGC_DESIGN_SYSTEM_CRITIQUE.md`,
`docs/PBGC_DESIGN_SYSTEM_OPEN_QUESTIONS.md`, `docs/PBGC_DESIGN_SYSTEM_CHANGELOG.md`
in this repo). **v1.1.0 is a DRAFT for COLA and Section 508 review, not
approved** (v1.0.0 was labelled "Approved / Release Candidate" while
missing its color tokens). Single source of truth is `tokens/tokens.json`;
Tailwind, GSAP, and lucide were removed upstream. Tokens now in use:
brand blue #002D72 (Pantone 288 C), brand red #E4002B (accent only,
never error), medium blue #004B8D (hover / focus ring), error #B3001B
(darker than brand red, deliberately), warning #8A5700, medium green
#008065; font "Helvetica Neue", Arial, sans-serif (Public Sans withdrawn
— it contradicted the brand and could not load offline); H1 36px / H2
28px / H3 22px / Body 16px / Small 14px; weights 400/700 only; 8-point
spacing grid; radius 4px; focus outline 3px solid, offset 2px, never
box-shadow; links always underlined; status never by color alone.
The dark theme in v1.1.0 is provisional — do not ship without COLA
approval — so the app has no dark theme. Do not invent a design; if the
design system is missing a component or token the R5 generator needs,
propose the update to the design system — do not change it unilaterally.
Mapping choices made where the system is silent or the app predates it
(see `OPEN_ITEMS.md` §8): status badges keep a pill radius, the app
container stays 1000px (system container max is 1400px), cards do not
get the factsheet card's 4px red top border (factsheet-specific).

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
provision" sentence → `notApplicable`. The sentence is kept as the
N/A basis. The scraper proposes only —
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

**OCR first (v0.11.1, real-case verification G3):** the app has no OCR
by design, and none was added. A scanned image-only PDF returns nearly
no text — that is the limit, not a bug. Before uploading one, OCR it
first with bulk-ocr-studio (your offline OCR app), then upload the text
or the JSON it produces; or paste the text yourself; or use the
downloadable scraper prompt with Copilot. Do not expect the app to
read a scan.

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

## Flexible JSON import (v0.4.7)

The user has a dedicated OCR app whose output "would most likely
contain" the R5 header metadata (plan name/number, case number,
actuary, auditor, DOPT, DOTR, NOD/NOIT, BPD, DOBF, employer status,
successor plan, plan assets, SPARR, funding status). Its JSON schema
is **unknown** — the import does not assume one. It is built in
`packages/module-1-r5/src/flexImport.js` (plain JS, `globalThis.R5FlexImport`,
inlined into `r5-generator.html`) and wired into the dev reference too.

How it works: paste or upload any JSON object (or array of objects).
R5 schema JSON passes through unchanged, as before. Any other payload
is mapped flexibly: nested objects are flattened with dot paths, keys
are matched case-insensitively to header fields and the 61 provisions
by a synonym table (`planName` / `plan_name` / "Plan Name", `dopt` /
`dateOfPlanTermination`, and so on — the exact R5 field name always
matches too). Dates are read as YYYY-MM-DD, MM/DD/YYYY, YYYYMMDD, or
Month D, YYYY; numbers read `$`, commas, and `%`; case number and plan
number stay text so leading zeros survive. A bare word is only a
synonym when it is unambiguous — bare "vesting" does not map (vesting
service vs vesting schedule), bare "disability" does not map
(eligibility vs benefit), bare "lumpsum" does not map (consensual
lump sum vs cash-out).

Source tagging: when importing JSON (or uploading a document) the user
tags the source type — Plan Document, Amendment, Restatement, TWG
Memo, Trusteeship Agreement, cms-screens, PIP, Other. TWG Memo /
Trusteeship Agreement is the **preferred** source for DOPT, DOTR, BPD,
NOD, NOIT (per plan-summary-rules 08/03/2023 and the rates spreadsheet
note) — recorded in the UI and in the import warnings, never a silent
override. If two sources disagree on a header field, **neither value
is kept** — the field is left empty and the conflict is shown in
Review for the human to choose. A provision conflict marks the item
ambiguous, like the scraper.

Unmapped keys are **not dropped**: they are listed in Review as
"unmapped — map to a field or ignore", with a per-key target dropdown
(header fields + all 61 provisions). Applying a mapping saves it
(`localStorage`, key `r5-flex-mappings`) so the next payload from the
same OCR app maps automatically. Rates from a payload are accepted
only with BCV add-in provenance (PPALSRATE / RATETIER / SPARR) —
otherwise the rate stays null with a warning.

Guardrails unchanged: the import is validated, the human reviews and
approves, only approved JSON generates the .docx; no guessing, no LLM.
A flexible-import draft may lack plan name, case number, or DOPT —
Generate stays locked until those three header fields are filled in
Review. Tests in `packages/module-1-r5/src/flexImport.test.ts`
(flat JSON, nested JSON, synonyms, unmapped keys, saved mappings,
conflicting header sources → ambiguous, rate without provenance
rejected, preferred-source warnings).

## PBGC header rates — confirmed provenance (v0.4.7)

The header rates file is confirmed by the user (2026-11-08): **"Yes!
Thats the header rates file"** — `pbgc-rates-r5-header-v1.1.2.xlsx`
(Drive ID `1zNYooy2xfot0JKyTZDyXZmWLd7UpKSZ2`, modified 2026-10-29).
Its formulas are the **confirmed provenance mapping** for the R5
header rates, not candidates — see `docs/RATES_PROVENANCE.md`:

- Lump-sum segments = `PPALSRATE(lookupDate, stabilityPeriod,
  lookbackPeriod, planAnniv, segment 1/2/3)`; lookupDate = first day
  of the month following DOPT; standard stability `"M"`; lookback `1`.
- Annuity = `RATETIER("N", DOPT, "SEL"/"DUR"/"ULT")`.
- SPARR = `SPARR(TID, UNGB)`; TID derived: 4041(c) → last NOIT
  issuance date, 4042 → NOD date else 4042 authorization date.
- Preferred source for DOPT, DOTR, BPD, NOD, NOIT: TWG Memo /
  Trusteeship Agreement (per the spreadsheet's source note and
  plan-summary-rules 08/03/2023).

**Data Dictionary 1.10.xlsm is NOT the helper file** — the user
corrected that explicitly (2026-11-08). It happens to contain a sheet
"ATPBGC Functions" (a 127-row catalog of the add-in functions), but it
is not the rates file. Do not present it as such.

The schema (`schema/r5.schema.json`, `definitions.rateProvenanceEntry`)
accepts only the three confirmed function names, as a single entry or
an array, and the app (`packages/module-1-r5/src/types.ts`,
`generate.ts`, and the plain-JS copies in `r5-generator.html`) prints
one provenance line per entry under the rates table, else the
CALCULATED marker. **No rates calculator is built** — the ATPBGC add-in
is Windows/Excel desktop software reading a live Oracle DB; it cannot
run inside the single HTML file. Rates arrive with provenance (function
+ inputs + date) or are run by the user in Excel first.

## Status

v0.11.4-rc.3 — D3c follow-up (2026-11-29): a removal sentence is now an explicit N/A only when the whole sentence matches one of three plain forms — "The Plan does not provide a lump sum option.", "The Plan provides no lump sum option.", "No lump sum option is provided under the Plan." An effective-date clause at the start is not an exception, and "for any Participant" limits nothing. Every other removal sentence — an exception the word list does not know ("Save as provided in Section 6.4, ...", "With the exception of mandatory cash-outs, ...") or a population limit ("... to Participants covered by a collective bargaining agreement") — now reads ambiguous and goes to review, never N/A. Release classification: NOT READY — GATE INCOMPLETE. Verified: 645 tests pass; actuarial suite 106/106 (42 fixtures), precision 1.000, recall 1.000, 0 abstentions; gate parity 7/7; review mirror 120/120; rates round-trip 37/37; build byte-identical on two clean-copy rebuilds (SHA 09e72fae…, 1,351,469 bytes, 0 fetch). NOT verified: the fresh-clone gate and the full verify_all.sh run did not run — the verification worker runs the gate after this fix lands (see docs/AUDIT_v0.11.4-rc.3.md). Still open: office test (Edge file:// load, DOCX in Word, final gate on a real case), merge registry, 4042 authorization date / UNGB as R5-side inputs (no R5 JSON field — Herick's decision, no fields added). Full detail: `docs/RELEASE_NOTES_v0.11.4-rc.3.md`.
v0.11.4-rc.2 — D3b + H1 follow-up (2026-11-29): a removal sentence now reads the words before the removal verb too — an exception or a population limit placed before the verb now reads ambiguous and goes to review, never N/A; a leading effective-date clause is not an exception, and "however" or "but" after a comma or semicolon also marks a conditional denial. The .docx checks now skip cleanly when the harness that writes their input file skipped first, and fail (never skip) when their input file is missing but should exist. Release classification: NOT READY — GATE INCOMPLETE. Verified: 639 tests pass; actuarial suite 106/106 (37 fixtures), precision 1.000, recall 1.000, 0 abstentions; build byte-identical on two clean-copy rebuilds (SHA d4590d19…, 1,344,718 bytes, 0 fetch). NOT verified: the fresh-clone gate and the full verify_all.sh run did not run — the runtime stopped them on a safety check and the user must say go first (see docs/AUDIT_v0.11.4-rc.2.md). Still open: office test (Edge file:// load, DOCX in Word, final gate on a real case), merge registry, 4042 authorization date / UNGB as R5-side inputs (no R5 JSON field — Herick's decision, no fields added). Full detail: `docs/RELEASE_NOTES_v0.11.4-rc.2.md`.
v0.11.4-rc.1 — RC recovery (2026-11-29): the final gate now checks every provision in every document column — a missing answer in any column blocks final, and an answer past the last column blocks final too. A conditional removal sentence (an exception, a population limit, or a dollar cap) now reads ambiguous and goes to review, never N/A. A rates record now counts only when it has entries — an empty record no longer blocks final. The test and build checks now run from a clean copy with no outside files: the compromise library and the shell and rates files are vendored in the repo, and the sample-plan checks skip cleanly when the sample plans are not on the machine. The Help text and the checklist now state the N/A rules as the code runs them. Release classification: OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION REQUIRED. Verified: 639 tests pass; actuarial suite 104/104 (31 fixtures), precision 1.000, recall 1.000, 0 abstentions; E2E 461/461, E2E docx 300/300; legacy import 27/27; review mirror 120/120; gate parity 7/7; placement counts 59/177/354/708, 2,157 docx checks. Still open: office test (Edge file:// load, DOCX in Word, final gate on a real case), merge registry, 4042 authorization date / UNGB as R5-side inputs (no R5 JSON field — Herick's decision, no fields added). Full detail: `docs/RELEASE_NOTES_v0.11.4.md`.
v0.11.3 — Eight confirmed defects fixed (2026-11-21): a stale rates import now clears the SPARR too, but only when a SPARR input changed (NOIT date, NOD date, or termination type) and only when the SPARR came from the calculator; a lone calculator SPARR is now freshness-checked by the final gate; and a re-import whose SPARR was refused no longer keeps the old SPARR. The scraper now reads the service kind a sentence names — a Vesting-Service or Credited-Service sentence is no longer read as an eligibility rule, disability years keep their kind, early-retirement lists keep every alternative and the OR, and word-form years such as thirty now read in section blocks. A document-level citation that fits two columns, or names no reviewed column, is now dropped with a blocking warning instead of being cited as verified evidence. The final gate now blocks on uncertain amendment materiality in the same way the app already did, and editing the header after final generation now re-opens the document to draft and clears the stale download. Release classification: OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION REQUIRED. Verified: 613 tests pass; actuarial suite 103/103 (26 fixtures), precision 1.000, recall 1.000, 0 abstentions; E2E 461/461, E2E docx 300/300; legacy import 27/27; review mirror 120/120; placement counts 59/177/354/708, 2,156 docx checks; new 4/9-doc block-boundary harness 9/9 + 1,432/1,432. Still open: office test (Edge file:// load, DOCX in Word, final gate on a real case), merge registry, 4042 authorization date / UNGB as R5-side inputs (no R5 JSON field — Herick's decision, no fields added). Full detail: `docs/RELEASE_NOTES_v0.11.3.md`.
v0.11.2 — Legacy-import citation misattribution (2026-11-19): a citation that names a document by its short name ("Restated Plan Document") now finds the right column instead of landing on D1 or being dropped. An old single-answer JSON still imports, but its answer now goes to the column its citation names; a short name that fits two columns is never guessed, it stays on D1 and says so in the audit trail. The same fix covers the contribution export and the D-codes in the Word document. Release classification: OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION REQUIRED. Verified: 596 tests pass; new legacy-import harness 22/22; actuarial suite 103/103 (26 fixtures), precision 1.000, recall 1.000, 0 abstentions; E2E 461/461, E2E docx 300/300; recall St. Rose 39/15/7/0, Blond 41/19/1/0. Still open: office test (Edge file:// load, DOCX in Word, final gate on a real case), merge registry, SPARR-invalidation scope. Full detail: `docs/RELEASE_NOTES_v0.11.2.md`.
v0.11.1 — Real-case verification gaps (2026-11-16): (1) the .docx is
now named `<case>R5.docx`, the closeout name. (2) The case number is
checked: exactly 8 digits, text with leading zeros (ALL.CASE); a
mistyped number is refused at JSON import (schema v1.6.1) and blocks
Generate and the final gate; the header form trims stray spaces and
says 8 digits. (3) OCR first, documented: a scanned image-only PDF
returns nearly no text by design — OCR it first with bulk-ocr-studio,
or paste the text. No OCR was added to the app. Release
classification: OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED;
OFFICE VERIFICATION REQUIRED. Verified: 590 tests pass; actuarial
suite 103/103 (26 fixtures), precision 1.000, recall 1.000, 0
abstentions; E2E 461/461, E2E docx 300/300; recall St. Rose 39/15/7/0,
Blond 41/19/1/0. Still open: office test (Edge file:// load, DOCX in
Word, final gate on a real case), merge registry,
SPARR-invalidation scope. Full detail:
`docs/RELEASE_NOTES_v0.11.1.md`. Not pushed — awaiting his word.
v0.11.0 — Targeted remediation (2026-11-15): PDF citation pages,
document classification, minor-amendment footnotes, eligibility
hours. (1) PDF citations now carry the verified page: a one-page
PDF cites page 1 from the page tree, a two-page PDF cites page 2
for §3.01 on page 2, and a scan PDF cites no page until you verify
it. (2) Document types are correctable in Review (10-type
vocabulary, one place a type change is made); a correction re-derives
N/A bases, invalidates the approvals it affects, and re-opens the
case to draft. (3) Minor amendments go in footnotes after "Other
relevant history…", not columns — with your summary, or none; an
uncertain amendment keeps its column and blocks final until you
confirm it. (4) Eligibility reads bare "1,000 hours" (digits and
words, "fifteen hundred hours", "1,000 or more hours"); a schedule
("30 hours per week") is never a threshold, and a sentence whose
numbers disagree reads ambiguous, never missing and never a partial
value. Integration: E04 now expects page 1 through bindStep; the
five-year historical filter applies when BPD/DOPT are known;
footnote documents keep their own stated provisions; a re-scrape
keeps the audit log. Schema v1.6.0. Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED. Verified: 583 tests pass; actuarial suite 103/103
(26 fixtures), precision 1.000, recall 1.000, 0 abstentions;
E2E 453/453, E2E docx 300/300; recall St. Rose 39/15/7/0, Blond
41/19/1/0. Still open: office test (Edge file:// load, DOCX in
Word, final gate on a real case), merge registry,
SPARR-invalidation scope. Full detail:
`docs/RELEASE_NOTES_v0.11.0.md`.
v0.10.0 — Final corrective actions (2026-11-15): six defects from
the latest main at audited v0.9.0. (1) NRA anniversary-basis reading
("age 65 or 5th anniversary of participation, if later") reads the
later-of alternative, never a bare 65. (2) Eligibility keeps AND/OR
("age 21 OR 1 yr service" never collapses to AND) with structured
material conditions. (3) Employee-contribution types are told apart
by who pays — "not permitted to make voluntary contributions" is
never read as permission. (4) A document-search N/A now needs a
document confirmed read in full: each document in Review has an "I
read this document in full" box, and the final gate refuses a
document-search N/A from a document you have not confirmed. An N/A
from a quoted sentence needs no tick. (5) PDF page numbers from the
file-order scan are labelled "scan", never verified — only the page
tree verifies a number. (St. Rose's file has no page tree, so its
numbers are now honestly "scan".) (6) The file carries a
Content-Security-Policy (`connect-src 'none'`): it makes no network
connection. Two label gaps are fixed (header source picker, rates
paste box). Release classification: OFFICE ACCEPTANCE CANDIDATE —
AUTOMATED GATES PASSED; OFFICE VERIFICATION REQUIRED. Verified:
542 tests pass; actuarial suite 98/98 (25 fixtures), precision
1.000, recall 1.000; E2E 442/442, E2E docx 300/300; recall St. Rose
39/15/7/0, Blond 41/19/1/0. Still open: office test (Edge file://
load, DOCX in Word, final gate on a real case), merge registry,
SPARR-invalidation scope, minor-amendment footnote path. Full
detail: `docs/RELEASE_NOTES_v0.10.0.md`.
v0.9.0 — Final remediation and office acceptance (2026-11-15):
P0-1 extraction (NRA later-of alternatives kept, participation
wording classes kept distinct, 3-condition eligibility, voluntary
employee vs employer contributions, word-only percents),
P0-2 reconciliation integrated into `runScraper` (carry-forward with
trace to the governing source, amendments in effective-date order,
conflicts reported never auto-resolved), P0-3 N/A only with a
documented `naBasis`, P0-4 PDF page-tree extraction (one page / two
streams → exactly one page, no duplication; unknown page when not
verifiable), P0-5 separate source-supported original-plan effective
date (schema v1.5.0 — never D1's date by default), P1-1 document
ordering by effective date with confirmation. Office instructions
(15-step checklist), staged performance report, end-to-end suite
(E01–E19), placement counts 59/177/354/708 with 0 failures.
Release classification: OFFICE ACCEPTANCE CANDIDATE — AUTOMATED
GATES PASSED; OFFICE VERIFICATION REQUIRED. Verified: 506 tests
pass; actuarial suite 70/70, precision 1.000, recall 1.000; E2E
376/376; recall St. Rose 39/15/7/0, Blond 41/19/1/0. Still open:
office test (Edge file:// load, DOCX in Word, final gate on a real
case), merge registry, SPARR-invalidation scope, minor-amendment
footnote path. Full detail: `docs/RELEASE_NOTES_v0.9.0.md`.
v0.8.0 — Review mirror, citation-text fix, independent actuarial suite
(2026-11-15): Part 2 of the audit (defects A–D,
`docs/REVIEW_VALIDATION.md`) is now built into the HTML, and Part 1's
pipeline has its build region. Dates are classified per role — the
first date found is never the effective date, an unlabelled date is
listed for the reviewer, never assigned. "Approve all" is safe: it
approves only present pairs with a complete citation, skips the rest
with reasons, never overwrites a reject, and records
`approvalSource` (explicit vs bulk). An edit resets that pair's
approval to pending and re-opens a final document to draft. Final
Generate runs `publishFinal`: missing/ambiguous pairs, citation
defects, date conflicts, and stale rates all block, and a clean case
publishes to `final`. A citation with an unknown page can be verified
by the reviewer; verification never resets an approval. Imported
rates record their inputs; a header edit that changes an input clears
the rates and re-opens the draft. Schema is v1.4.0. Citation-text gap
fixed (Part 1 flag): block rules now return `sourceText`, `cleanText`
no longer merges a sentence-final period with the next section number,
and section numbers compare numerically (4.02 = 4.2) — `verifyCitations`
reports `[]` on both sample plans, recall unchanged (St. Rose
39/15/7/0, Blond 41/19/1/0). Independent actuarial suite
(`tests/fixtures/`, `scripts/verify_actuarial.cjs`): 15 fictional
defined-benefit plans, 59 hand-written expected fields — precision
1.000, recall 1.000, 0 false positives, 0 abstentions, dates 34/34,
citation text on 59/59 true positives. Adversarial cases covered:
age 65 vs 67, 1/180 vs 1/120, employer vs employee contributions,
QJSA % vs QPSA %, adoption vs effective date, amendment silence vs
express termination, identical provisions in different words,
different provisions in similar words. Five small parser
generalizations were needed to reach it (QPSA percent in parens after
a word percent; average-compensation divisor from a number-word with
parenthetical digits; formula percent in parens + possessives) —
each is a general drafting pattern, none is fixture-tuned, and each
has a unit test. Timing (Node, this VM, median of 5): demo generation
204 ms; St. Rose PDF extract 710 ms / scraper 3,218 ms / generation
175 ms; Blond PDF extract 1,119 ms / scraper 5,612 ms / generation
191 ms; largest fixture scraper 105 ms / generation 190 ms.
Verified: 422 tests pass (3 new), harnesses all green —
template-fill 35 + 46, missing-items 60 + 15, rates 37, contribution
60, review-mirror 77 (new), actuarial ALL GREEN (new); build
byte-identical on re-run; 0 `fetch`; `r5-generator.html` 1,116,288
bytes. Still open: Phase 4 (CI, office Word test, real file:// Edge
load), the merge registry, the SPARR-invalidation scope question
(`invalidateStaleRates` clears cover-page rates only, not
`planMetadata.sparr`), and three residual parser gaps — eligibility
years with parenthetical digits or a service qualifier ("one (1)
Year of Eligibility Service"), percents written only in words with
no parenthetical digits, and the early-service kind rendering
differing by section (sentence rule "10 yrs service" vs §4.02 block
"10 yrs vesting svc" for the same words). Full detail:
`docs/RELEASE_NOTES_v0.8.0.md`.
v0.7.1 — Header-evidence correction (2026-11-14, user ruling): the
v0.7.0 design flagged header/document facts as missing evidence. The
user ruled that flag wrong — header facts DO have sources (the Book of
Job, the plan data repository, or a prior work product). Every header
fact now carries its source (`data.headerSources`, schema v1.3.0): the
header form has one Source picker per fact, typing a value marks it as
the actuary's own entry, and a flex import records its source type per
fact. Header/document findings cite their real source; a fact whose
source truly is not recorded says so in a NON-blocking
`source-unrecorded` issue, never a blocking missing-evidence claim,
never a guessed source. A provision answer with a document but no
section now cites the document itself instead of taking the exception
path. Measured: demo blocking missing-evidence 11 → 1 (only the SPARR
rate without provenance), St. Rose 16 → 8 (7 missing provisions +
SPARR); header/document blocking missing-evidence is ZERO on both.
Demo case 194 findings, 136 citations, 3 required follow-ups. Verified:
338 tests pass (18 new), vm E2E harness
`scripts/verify_contribution.cjs` (60 checks: demo + St. Rose),
existing harnesses still pass (template-fill 35 + 46, missing-items
60 + 15, rates 37). The ledger, registry, and R1 assembly are NOT
built — this is the R5 side only.
v0.7.0 — WorkProductContribution export (2026-11-14): Step 5 now
downloads `<caseNumber>R5.contribution.json` — the R5 contribution to
the shared ledger that feeds R1 (protocol `0.1.0`, same as AMB). One
finding per (field, document) pair, one per document column, one per
non-null header date, one plan-identity, one front-page-facts, up to
three rates findings; demo case 194 findings, status `reviewed`. R1
placements only from the sourced §8 table (`docs/CONTRIBUTION.md`); 9
fields plus identity, front-page facts, and SPARR are unplaced with a
non-blocking `unplaced` issue — no topic was coined. Missing is never
silently resolved (exception finding + blocking issue); ambiguous is an
interpretation with its AMBIGUOUS statement. The download is guarded
by `state.generated` (the reviewed state that generated the `.docx`),
validated before writing, and recorded in the audit log. Review edits
now clear `state.generated`, so the `.docx` button also refuses a stale
`.docx`. The `.docx` path itself is untouched. Verified: 320 tests pass
(102 new), vm E2E harness `scripts/verify_contribution.cjs` (49 checks:
demo + St. Rose via the app's own PDF extraction + scraper, 70
findings, 7 missing), existing harnesses still pass (template-fill
35 + 46, missing-items 60 + 15, rates 37). The ledger, registry, and
R1 assembly are NOT built — this is the R5 side only.
v0.6.0 — Template fill, adoption dates, phase-in (2026-11-14, audit
Phase 1): Generate now fills the official Plan Summary shell (copy B,
Version as of 03/30/2023) instead of rebuilding the .docx from scratch
— header, rates, and provisions tables come from the shell itself, so
layout, styles, and footer are the official ones; every other ZIP part
is copied byte-identical (`docs/TEMPLATE_FILL.md`, `TEMPLATE_CELL_MAP`
in `templateFill.js`). The from-scratch builder is deleted from the
HTML; `generate.ts` is dev-reference only. Unknown effective/adoption
dates are now null, never a made-up 2000-01-01, and each document has
one authoritative adoption date — a filled adoption-date answer writes
through to the document column (merge and Review edit), and Review has
a per-document editor for dates and phase-in. Phase-in is the full
provision: percent, dollar amount, and conditions (`$80/80%`); schema
is v1.2.0 (additive). Verified: 218 tests pass (39 new: 34 template
fill, 5 flex import), vm E2E harness `scripts/verify_template_fill.cjs`
(35 checks: shell SHA-256, scraper recall unchanged — St. Rose
39/15/7/0, Blond 41/19/1/0 — demo + 6-document generation) and
python-docx harness `scripts/verify_template_fill_docx.py` (46 checks:
mapped cells, label cells equal to the shell's, all other parts
byte-identical, old-vs-new cell comparison). The older harnesses still
pass on the fill API (missing-items 60 + 15, rates round-trip 37).
v0.5.0 — Missing-items scraper prompt (2026-11-11, R5 Generator v2,
first v2 feature): after the deterministic scraper runs, Step 2 now
shows how many items are still missing and offers a "Download
missing-items prompt" button. The prompt lists ONLY those missing
items, grouped by document, under the same rules as the full scraper
prompt (STE 100 minimal values, a citation for every present answer,
never guess, one answer per document, PBGC rates left null). Feed the
prompt + plan documents to an LLM (Microsoft Copilot in the office, or
any LLM at home); the JSON it returns is partial (only the missing
fields) and the app merges it into the data already loaded — it fills
only slots that are still missing, never overwrites a value the app
already has (ignored values are listed in Review, never silently
dropped), never auto-fills an ambiguous slot, and refuses the whole
payload if the document columns do not match or one answer is
invalid. The newly filled items need review before Generate. The
deterministic scraper and the full scraper prompt are unchanged.
Verified: 179 tests pass (21 new: 9 missingPrompt, 12 partial-merge),
vm E2E harness on the HTML's own code (St. Rose: 7 missing found,
prompt lists exactly those 7, simulated LLM payload fills all 7,
generated .docx checked with python-docx). One build bug found and
fixed during this work: the new template region was first placed
before the minified compromise.js line, and the build script dropped
compromise.js from the file (file shrank to 431,639 bytes) — the
template region now sits after compromise.js, the build is
idempotent, and the build script documents the placement rule.
v0.4.12 — PBGC rates calculator round-trip (2026-11-08): a "PBGC
rates — calculator round-trip" section in Review (under the header
form, status also on Generate and Download) downloads the real
`pbgc-rates-r5-header-v1.1.2.xlsx` pre-filled from the app's data
(DOPT, stability M, lookback 1, plan anniversary as MMDD, NOIT, NOD;
termination type 4041(c)/4042 pickable in the app), and reads the
saved file back with validation (formulas present, cached values
present, lookup date = 1st of the month after DOPT, TID Status OK
before SPARR) to fill the header rates with full BCV provenance. The
generated `.docx` now shows the real segment strings ("First Segment
0.69% for first 5 years", …) instead of the CALCULATED marker. Paste-
the-Outputs fallback is secondary and says so in its provenance.
Hard limit, unchanged: the app cannot calculate the rates itself —
the values always come from Excel with the ATPBGC add-in. Verified:
158 tests pass at the v0.4.12 baseline (the README's earlier "164"
count was stale — corrected 2026-11-11), 34-check vm E2E harness
(`scripts/verify_rates_roundtrip.cjs`), pre-filled file opens in
openpyxl with all formulas byte-identical, scraper recall unchanged
(St. Rose 39/15/7/0, Blond 41/19/1/0). One build bug found by the
harness and fixed: a `u16le`/`u32le` name collision between the new
module and the extractor broke `.docx` reading in the single file —
renamed, and the build script now fails on duplicate top-level
declarations.
v0.4.11 — RELEASE CANDIDATE for end-to-end testing in the office
(2026-11-08): the full flow — upload .docx/.pdf, extract, scrape,
per-document review, generate the .docx — is built and verified on the
two sample plans. Known limits for the test: never opened in a desktop
browser yet; shell version unverified (three copies in Drive, builds use
the 2026-07-27 copy); rates need the Excel calculator + provenance
(now a guided round-trip, v0.4.12);
cash-balance rules untested; no OCR; Module 0 still a stub.
v0.4.11 — "same" block rule corrected (2026-11-08): the first column of
every repeated provisions block (D1, D4, D7, …) always shows the full
value + its own citation, even when identical to the previous document's;
"same" only happens inside a block (D2 vs D1, D3 vs D2, D5 vs D4, …).
v0.4.10 — bulk-approve auto-scroll to Continue to Generate, iPhone
Share-the-.docx button + iPhone download note (2026-11-08).
`r5-generator.html` is the office deliverable: the whole app in one
file (884,075 bytes at v0.6.0), verified locally (JS syntax checked with Node;
0 `fetch(`/`<script src`/`<link`; the only URLs in the file are OOXML
namespace URIs inside the embedded shell, not network fetches; the
generated .docx opened with python-docx and checked for plan name +
number, case number, per-column provision values with "same" cells
carrying the D2/D3 citation, changed values in full, N/A, missing,
and the 3-column rule; the scraper was run from the HTML file's own
inlined code in Node and gave the same recall as the dev tests —
St. Rose 39/0/15/7, Blond 41/0/19/1 on app-extracted text, per
document in a two-document run with no previously-present item
flipping to missing; the header gate was driven end to end through
the HTML file's own inlined code in Node — typing a case number and
DOPT updates state live, the gate empties, "Continue to Generate"
advances, and Generate produces the document; bulk approve was
verified the same way — "Approve found only" leaves only the
ambiguous item, "Approve all" clears the gate, and after either bulk
approve the page smooth-scrolls to the Continue to Generate button
and focuses it (still scrolls when the gate is blocked, landing on
the button and its blocking reason; individual approve/reject/edit
never scrolls); the Download step was verified the same way — the
Share button appears only when the browser can share the file, the
iOS note appears only on an iPhone user agent, and the generated
.docx bytes are byte-identical on repeat generation, so the shared
file is the same document the Download button saves). 135 tests pass,
0 fail. A rebuild script lives in the repo so the single file is not
rebuilt from memory: `scripts/build_single_file.py` (replaces the
lexicon / scraper / extractor / flex-import regions with the current
source files; the app code and the vendored compromise.js are left
untouched).

What works in `r5-generator.html`: stepper Upload → Scrape → Review →
Generate → Download with locked steps, first-run welcome + guided tour
+ Help centre, synthetic Riverbend demo case (3 documents, 61 items,
1 deliberately ambiguous item; Amendment 1 raises the accrual factor
to 2.0%, so the demo shows a changed value in D2 and "same" in D2/D3
for everything unchanged), review queue with approve/edit/reject per
document column, **bulk approve** ("Approve all" and "Approve found
only", recorded in the audit log), **"Mark same"** for a column whose
wording differs but whose content is the same, and a generate gate,
JSON import validated with a plain-JS validator (no ajv) — now also a
**flexible import** for OCR-app JSON payloads (synonym mapping, source
tagging, unmapped keys to map or ignore, mappings remembered, header
conflicts never silently resolved), downloadable scraper prompt,
Module 0 classification from file name / extracted text, deterministic
scraper (compromise.js + PBGC lexicon) over uploaded (.docx/.pdf/.txt/
.md) or pasted text — **one run per document, no merging** (a
cross-document difference is a change, not an ambiguity) — document
text extraction (.docx + minimal PDF, no OCR), and **real client-side
.docx generation with no libraries** — a minimal stored-ZIP writer
(CRC-32, no compression) builds a valid .docx (11-row header, rates
table, 78-row provisions table per block of ≤ 3 documents, each
document column carrying its own value, "same" + own citation where
unchanged, blank where the block has no document). The UI uses the
PBGC Design System v1.1.0 draft tokens (brand blue #002D72, Helvetica
Neue / Arial, 4px radius, 3px focus outline); v1.1.0 is a draft for
COLA / Section 508 review, not approved.

What does not work yet: see `OPEN_ITEMS.md` — no BCV add-in function
is called (rates are marked CALCULATED with provenance required; the
provenance mapping is confirmed, the calculator is not built), no OCR
(scanned image-only PDFs have no text layer), the Vite/Node GUI in
`apps/r5-gui/` no longer type-checks against the v1.1.0 schema (it is
development reference only; see OPEN_ITEMS §9), and the latest-version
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
