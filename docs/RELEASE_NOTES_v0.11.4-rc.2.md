# R5 Generator — Release notes v0.11.4-rc.2 (2026-11-29)

Follow-up to v0.11.4-rc.1: two confirmed defects (D3b, H1) found
after the rc.1 build, both repaired, each with a regression test
written before the fix. Schema stays v1.6.1 — no repair changed a
shape. No test was removed or weakened.

## What changed

**D3b — a removal sentence was read only after the removal verb.**
The D3 fix (v0.11.4-rc.1) inspected the text after the removal
verb, so an exception or a population limit placed *before* the
verb was missed: "Except as provided in Section 7.3, the Plan
does not provide a lump sum distribution." was read as an
unconditional N/A, and the provision vanished from the summary.
- `conditionalDenial` in `packages/module-1-r5/src/scrape.js`
  now reads the text before the removal verb too. An exception or
  population marker before the verb (`except`, `unless`, `if`,
  `only`, `provided that`, `subject to`, `notwithstanding`,
  `prior to`, `before` / `after`, `for participants` /
  `for employees`, `hired` / `employed`, `who`) makes the denial
  conditional, never an unconditional N/A. A leading
  effective-date clause ("Effective January 1, 2010,") is
  stripped first: a date prefix is not an exception.
- After the phrase, "however" / "but" only after a comma or
  semicolon also marks a conditional denial ("…; however,
  benefits of $5,000 or less are paid as a single sum").
- D3b firings carry `d3b: true`, so the assembly uses the fixed
  D3b note. Present-beats-absence is preserved: a present grant
  elsewhere still beats a conditional denial.
- New fixtures f32–f37: f32 (leading "Except as provided in
  Section 7.3" → ambiguous), f33 ("Except as otherwise provided
  herein" → ambiguous), f34 ("Subject to Section 7.3" →
  ambiguous), f35 (leading dollar exception → `cashOutDeferred`
  present "Lump sum ≤$5,000" + `consensualLumpSum` ambiguous),
  f36 ("; however, benefits of $5,000 or less are paid as a
  single sum" → same pair), f37 (leading effective-date clause
  only → N/A with an explicit basis; the date prefix is not an
  exception). f01–f31 are unchanged.

**H1 — a .docx check could read a stale file or skip silently.**
When the harness that writes a .docx check's input file skipped
(the St. Rose PDF is not on the machine, `R5_PLAN_DOCS` unset),
the .docx script checked whatever stale file an earlier full run
had left in `/tmp`, or skipped with no record — a skipped check
could read as a pass on old data.
- `scripts/verify_missing_items.cjs` clears a stale skip marker
  at the start of each run and writes `/tmp/missing-filled.skipped`
  with the reason when it skips before writing the file.
  `scripts/verify_missing_items_docx.py` checks the marker first
  and prints SKIP instead of checking a stale `.docx`.
- The other four .docx scripts (`verify_template_fill_docx.py`,
  `verify_e2e_docx.py`, `verify_placement_counts_docx.py`,
  `verify_placement_blocks_docx.py`) now FAIL, never skip, when
  their input file is missing: their harnesses always write the
  file when they run, so a missing file means the harness crashed
  or never ran.
- `scripts/verify_all.sh` counts the new SKIP line as a skip (it
  already counts SKIP lines per section), so a skipped .docx check
  stays a skip, never a pass.

**Version bump to v0.11.4-rc.2** (`R5_PRODUCT_VERSION`, test /
harness pins, "What's new — v0.11.4-rc.2" body, footer / header
labels, `scripts/verify_all.sh` `VERSION` var).

## Verification (re-run on the final build)

- Unit tests: **639 passed, 0 failed** (`npm test`, exit 0).
- Actuarial suite: **106/106**, precision 1.000, recall 1.000,
  dates 79/79, citation text 106/106, 0 abstentions, 0 false
  positives (37 fixtures: f01–f31 unchanged at 104 TP, f35 and
  f36 each add one present field, `cashOutDeferred`
  "Lump sum ≤$5,000"). ALL GREEN.
- Build byte-identical on two clean-copy rebuilds (SHA-256
  `d4590d19ffc181f7669c658b98bbb21a727ff1f16ac3315586e9ea3d1cdaba3c`,
  1,344,718 bytes, 0 `fetch(`, v0.11.4-rc.2). Shell SHA-256
  unchanged
  (`415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`).
  CSP `connect-src 'none'` preserved.
- Fresh-clone verification: **PASS.** A fresh copy was made in
  `/tmp/r5-clone` (no `node_modules`, no `__pycache__`, no
  vendor binaries — the `.b64` copies stay) and `npm ci` passed
  (exit 0, 352 packages in 18 s); the clone's built HTML matches
  the shipped SHA. After the user approved the runs (a runtime
  security notice had stopped them first), `npm test` passed
  639/639 and `bash scripts/verify_all.sh` printed
  `RC RESULT: PASS` twice in the clone (full blocks in
  `docs/AUDIT_v0.11.4-rc.2.md`). The first clone run
  under-counted three sections (TEMPLATE 0, E2E 835, OPTIONAL
  27) with 0 failures; the repeat run in the same clone printed
  the full counts identical to the repo (TEMPLATE 35, E2E 836,
  OPTIONAL 35) — cause not determined, recorded as an open
  observation in the audit.
- In-repo verification: **PASS.** `bash scripts/verify_all.sh`
  in the repo, exit 0: UNIT 639, TYPESCRIPT 0 errors, ACTUARIAL
  106 TP, E2E 836, DOCX 3950, TEMPLATE 35, IMPORT 87, RATES 37,
  FINAL GATE 7, OFFLINE 10, BUILD 4, OPTIONAL 35/2/0, TOTAL
  FAILURES 0, `RC RESULT: PASS`.
- Performance: timings were NOT re-run for this build (no code
  in the generation path changed; D3b touches the scraper only,
  H1 touches the harnesses only). `docs/PERFORMANCE_v0.11.4.md`
  is unchanged and still describes the rc.1 measurement.

## Release classification

**RC PASS — READY FOR OFFICE END-TO-END TESTING.** Fresh-clone
`verify_all.sh` printed `RC RESULT: PASS` twice and the
in-repo run printed `RC PASS` once, all with 0 failures, on
the final build (see the audit report for the full blocks).
Office test (Edge file:// load, DOCX in Word, final gate on a
real case) is still the only proof for the office. Still open:
office test, merge registry, 4042 authorization date / UNGB as
R5-side inputs (no R5 JSON field exists — design decision for
Herick, recorded in OPEN_ITEMS.md, no fields added), and the
first-clone-run count gap (open observation, cause not
determined — see the audit).
