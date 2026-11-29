# R5 Generator — Release notes v0.11.4-rc.3 (2026-11-29)

Follow-up to v0.11.4-rc.2: one confirmed defect (D3c) found
after the rc.2 build, repaired, with a regression test written
before the fix. Schema stays v1.6.1 — no repair changed a
shape. No test was removed or weakened.

## What changed

**D3c — the scraper recorded N/A when the plan gives the
benefit with an exception.** The exception guard was a word
list. Sentences with exception words not on the list still
gave an explicit N/A, and an explicit N/A goes into the final
document without review:
- "Save as provided in Section 6.4, the Plan does not provide
  a disability benefit."
- "With the exception of mandatory cash-outs, the Plan
  provides no lump sum option."
- "The Plan provides no early retirement benefit to
  Participants covered by a collective bargaining agreement."

The fix is a whitelist, not a longer word list. In
`explicitRemovalField` and in the `rule.na` path
(`packages/module-1-r5/src/scrape.js`), an explicit N/A is
recorded ONLY when the whole sentence matches one of these
three forms, for the provision phrase named:
- `[Effective <date>,] The|This Plan does not|shall not|will
  not provide [for] [a|an|any] <phrase> [option|election|
  distribution|form] [under the|this Plan]`
- `[Effective <date>,] The|This Plan provides no <phrase>
  [option|election|distribution|form]`
- `No <phrase> [option|election|distribution|form] is|shall
  be provided [under the|this Plan]`

Permitted besides the forms: leading and trailing whitespace,
a section-number prefix, the final period — and a universal
tail ("for any Participant", "for all Participants"), which
restricts nothing: the D3 population rule already treats
universal scope as no restriction, so the whitelist must
accept f31. The phrase may end in a plural ("Supplemental
Benefits"). Nothing else: any other head, tail, or
mid-sentence material fails the whitelist and the sentence
reads ambiguous, never N/A, with the fixed D3c note
("removal language with an exception or a population limit —
review the sentence."), value null, and a citation to the
sentence. The word list (D3/D3b) stays as a second check, and
the whitelist is tested FIRST, so it must not decline a
sentence the whitelist accepts.

- New fixtures f38–f42: f38 ("Save as provided in Section
  6.4" → `disabilityEligibility` ambiguous), f39 ("With the
  exception of mandatory cash-outs" → `consensualLumpSum`
  ambiguous), f40 ("to Participants covered by a collective
  bargaining agreement" → `earlyReducedAgeService` ambiguous),
  f41 ("No lump sum option is provided under the Plan." →
  `consensualLumpSum` N/A with an explicit basis), f42 ("The
  Plan does not provide for suspension of benefits." →
  `suspensionOfBenefits` N/A with an explicit basis — the
  field the existing D3/D3b machinery assigns for that phrase).
  f01–f37 are unchanged; f30, f31, f37 stay N/A explicit.
- Boundary, recorded not expanded: in the `rule.na` path the
  whitelist applies when the field has removal phrases in
  `EXPLICIT_REMOVAL` (the supplemental fields). A field with no
  phrases there (cash balance, mandatory EEC, top-heavy
  details) keeps its field-specific N/A reading — its N/A
  sentences are definitional negations ("is not a Cash Balance
  Plan", "no contributions are required"), not removal
  sentences — and a sentence with no removal verb at all is not
  a removal sentence either. The word list still runs first in
  that path, so a listed exception or population limit in such
  a sentence still reads ambiguous.

**Version bump to v0.11.4-rc.3** (`R5_PRODUCT_VERSION`, test /
harness pins, "What's new — v0.11.4-rc.3" body, footer / header
labels, `scripts/verify_all.sh` `VERSION` var).

## Verification (re-run on the final build)

- Unit tests: **645 passed, 0 failed** (`npm test`, exit 0).
  The 6 new tests are the D3c block in
  `packages/module-1-r5/src/scrape.test.ts`.
- Actuarial suite: **106/106**, precision 1.000, recall 1.000,
  dates 89/89, citation text 106/106, 0 abstentions, 0 false
  positives (42 fixtures: f01–f37 unchanged at 106 TP; f38–f42
  add no present field). ALL GREEN.
- Failing before / passing after: the D3c unit tests failed
  3/6 before the fix (f38, f39, f40 each expected ambiguous,
  actual `notApplicable`; f41, f42, and the whitelist-control
  test passed); the actuarial run failed the same 3 fixtures
  (WRONG STATUS, expected ambiguous, actual `notApplicable`)
  before the fix. After the fix: 6/6 unit, ALL GREEN
  actuarial.
- D1 / D3 / D3b / D4 probes on the final build:
  `verify_gate_parity.cjs` 7/7 (D1); the D3/D3b fixtures
  f27–f37 all pass in the actuarial run, 0 FAIL lines (D3/D3b);
  `ratesCalc` unit tests 29/29 and `verify_rates_roundtrip.cjs`
  37/37 (D4 rates presence); `verify_review_mirror.cjs`
  120/120 (TS and HTML gates agree); `verify_contribution.cjs`
  65/65; `verify_legacy_import.cjs` 27/27;
  `verify_pdf_pages.cjs` 85/85.
- Build byte-identical on two clean-copy rebuilds (SHA-256
  `09e72fae0dec6a63024eac330007b4a216195a8b87a41bf020d1e39cacc3b3ec`,
  1,351,469 bytes, 0 `fetch(`, v0.11.4-rc.3). Shell SHA-256
  unchanged
  (`415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`).
  CSP `connect-src 'none'` preserved. Build note: the first
  full-copy build attempt failed — `/tmp` is a 512 MB tmpfs
  and was full (`/tmp/r5-clone` 360 MB plus the copy) — and
  truncated only the `/tmp` copy's HTML to 0 bytes; the
  in-repo file was never at risk. Both shipped builds ran from
  minimal clean copies holding exactly the files the build
  script reads (`r5-generator.html`,
  `scripts/build_single_file.py`,
  `packages/module-1-r5/src/*.js`,
  `prompts/r5-missing-items-prompt.md`, `vendor/`); the script
  reads nothing else, so the output is the same as a full-copy
  build. See `docs/AUDIT_v0.11.4-rc.3.md`.
- Fresh-clone verification: **RUN — RC PASS.** The
  verification worker ran the full gate after this fix
  landed: fresh-clone `verify_all.sh` RC PASS (exit 0,
  645 unit, 106 TP actuarial, 836 E2E, 3950 DOCX, 35
  template, 35/2/0 optional) and in-repo `verify_all.sh`
  RC PASS with the same counts. See
  `docs/AUDIT_v0.11.4-rc.3.md` for both RC RESULT blocks.
- Performance: timings were NOT re-run for this build (D3c
  touches the scraper only). `docs/PERFORMANCE_v0.11.4.md`
  is unchanged and still describes the rc.1 measurement.

## Release classification

**READY — RC PASS.** The fix is built and verified in the
repo (645 unit, actuarial ALL GREEN, probes pass, double
build byte-identical), and the fresh-clone gate and the full
`verify_all.sh` run both passed (see
`docs/AUDIT_v0.11.4-rc.3.md`). Office test (Edge file://
load, DOCX in Word, final gate on a real case) is still the
only proof for the office. Still open: office test, merge
registry, 4042 authorization date / UNGB as R5-side inputs
(no R5 JSON field exists — design decision for Herick,
recorded in OPEN_ITEMS.md, no fields added), and the
first-clone-run count gap (open observation, cause not
determined — see the rc.2 audit; it did NOT recur in the
rc.3 clone gate, which printed full counts on the first
run).
