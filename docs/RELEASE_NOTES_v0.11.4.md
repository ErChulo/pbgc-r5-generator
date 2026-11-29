# R5 Generator — Release notes v0.11.4-rc.1 (2026-11-29)

RC recovery against v0.11.3: four confirmed defects (D1–D4) from
four read-only investigations, plus three clean-clone gaps (R1–R3),
all repaired, each with a regression test written before the fix.
Schema stays v1.6.1 — no repair changed a shape.

## What changed

**D1 — the final gate checked the stored answers, not the
documents.** `finalBlockers` (TypeScript and the HTML mirror) looped
the stored answers array, so a provision answer missing from the
array for a document column was never examined: a case with a short
array could pass final with whole columns unreviewed.
- The gate now loops the document grid from `documentColumns` (61
  fields × N columns). An absent position blocks with "No answer for
  this document — needs review." An answer past the last column
  blocks as "No such document column (Dn) — remove this answer or
  add the document." An empty field blocks every column.
- `remainingPairs` and `bulkApproveSafe` (`review.ts` + HTML mirror)
  are grid-driven the same way; an absent position is recorded as
  skipped with reason "missing — no answer for this document".
- Strict validators (`validate.ts` + HTML mirror) now reject a
  provision array whose length ≠ `documentColumns.length`, naming
  the field and both counts. The single-object legacy form is exempt.
- A legacy single answer is placed by citation (the TypeScript side
  adopts the HTML v0.11.2 rule: exact short-name match wins, an
  ambiguous match lands on D1 with an audit note, no match lands on
  D1). A long array is never silently truncated — the extra entries
  are kept, so the gate's excess-position blocker fires on them.
- Flex import pads every field to the supplied columns with audit
  "flex import: no answer for this document"; a partial merge reports
  still-missing coverage ("Still missing after this import:
  accrualFactor D4-D5").
- The explicit-review policy for ordinary missing answers is
  unchanged (pinned by test T8): explicit approval clears a missing
  answer, bulk approval does not, a pending decision does not.

**D3 — a conditional removal was read as N/A.** A sentence that
removes a provision only in some cases ("except for a benefit whose
present value is $5,000 or less", "other than the mandatory cash-out
under Section 7.3", "for Participants hired on or after January 1,
2005") was read as `notApplicable` with no basis, so a provision
that exists for some participants vanished from the summary.
- The scraper now inspects the whole sentence and reads exception,
  population, and limit constructions — never lone words — as
  `ambiguous`, with the sentence and an explanation in the note and
  no naBasis minted. Present-beats-absence is preserved: a present
  grant elsewhere still beats a conditional denial. An unconditional
  absence ("The Plan does not provide a lump sum distribution.")
  stays N/A with an explicit basis, as does the control "…for any
  Participant."
- The same tail inspection applies to all 17 `rule.na` tests. One
  tightening: "above" fires a limit construction only with a
  threshold after it, so "as described above" does not fire.
- New fixtures f27 (dollar exception → ambiguous;
  `cashOutDeferred` present "Lump sum ≤$5,000"), f28 (mandatory
  cash-out exception → ambiguous), f29 (population restriction →
  ambiguous), f30 (unconditional → N/A, regression guard), f31
  (control: "for any Participant" → N/A).
- The actuarial harness (`scripts/verify_actuarial.cjs`) now asserts
  status equality for non-present expectations, so a wrong status
  (N/A vs missing vs ambiguous) fails instead of passing. That gap
  is why f27–f29 would have passed even unfixed.

**D4 — a rates record with no entries counted as rates.**
`dataHasRates` treated any non-null `rateProvenance` as rates, so a
key present with an empty record blocked final on stale-rates
grounds for a document with no rates at all.
- The final disjunct (`validate.ts:301` and the HTML mirror) is now
  `rateProvenanceEntries(...).length > 0`: an absent key, null, or
  `[]` means no rates; a single entry counts. The SPARR branches are
  unchanged. A rate-less key-absent document now publishes final.

**R1 — the compromise library came from node_modules.**
`scrape.js` imports the `compromise` npm package, so a clean clone
without an install could not run the scraper tests.
- `vendor/compromise-14.14.4.js` (351,120 bytes, SHA-256
  `104c3a47e772d3d40b672f7935114b1b71fbce7a0a4a90cb76e29b164e49ba2a`,
  byte-identical to the locked npm build) is vendored in the repo and
  reached through a vitest alias. Scrape + pipeline tests pass with
  `node_modules/compromise` absent (184/184 in a clean copy).

**R2 — the shell and rates files were read by path.**
Six consumers read the vendored shell `.docx` and rates `.xlsx` from
fixed paths with their own SHA constants.
- One shared loader per language (TS `src/vendorBinaries.ts`, CJS
  `scripts/vendorBinaries.cjs`, Python `scripts/vendor_binaries.py`),
  binary → Base64 → SHA-256, with the committed `.b64` copy standing
  in when the binary is absent. All six consumers converted (shell
  SHA-256
  `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`,
  rates SHA-256
  `cd57425a24a4ee57b9c86d6c600e3b32c7b3953835964c2d522a5c598082ce20`).

**R3 — outside files were required.**
The contribution test read the AMB repo from a fixed sibling path
and three harnesses read sample-plan PDFs from a fixed home path, so
a clean clone crashed with ENOENT.
- `R5_AMB_REPO` names the AMB repo root (else the sibling checkout
  is tried, else the one protocol cross-check skips with a printed
  reason); `R5_PLAN_DOCS` names the sample-plan directory (else the
  historical default is tried). Unset or absent → the affected
  section skips with a printed SKIP line naming the variable and the
  path. Set but missing → hard fail. `extract.test.ts` shell tests
  now read the in-repo vendored shell.

**D2 — the N/A wording contradicted the code (docs only).**
README, `docs/OFFICE_CHECKLIST.md`, and in-app Help now state the
N/A rules as the code runs them (edits E1–E12, E14, E15): a basis is
a quoted sentence from the source or a full-document search with no
provision found; a quoted sentence needs no read-in-full tick; a
search counts only for a full plan document and only when you
confirm you read it in full; an N/A with no basis blocks final; a
rejected N/A blocks final; no approval clears an N/A with no basis.
No policy change, no bulk-approval change, no new manual approval
requirement. `docs/CONTRIBUTION.md` is unchanged: E13 was not
applied (see the open item in `OPEN_ITEMS.md` — `contribution.js`
maps every unrejected N/A to reviewed/fact with no basis check, so
the policy wording would misstate the code).

**TypeScript.** The one production error is fixed (`review.ts:508`,
widened to `DocumentColumn | null`), plus three strict-null errors
the new D1 code introduced in `types.ts` (`placed.audit` pushes go
through a local array). New
`packages/module-1-r5/tsconfig.prod.json` (production files only);
`scripts/verify_all.sh` runs that check. The 468 test-only errors
are a separate recorded item (see `OPEN_ITEMS.md`); they are not
fixed in this round.

**Version bump to v0.11.4-rc.1** (`R5_PRODUCT_VERSION`, test/harness
pins, "What's new — v0.11.4-rc.1" body, footer/header labels). The
build-script `--version` regexes accept an optional `-rc.N` suffix,
so a second run or an rc.1 → rc.2 bump replaces the labels instead of
failing the count check.

**New harnesses.** `scripts/verify_all.sh` runs every required gate
and prints the §7 R5 RELEASE VERIFICATION block (exit 0 only when
every required test passes; optional tests skip with a printed SKIP
line). `scripts/verify_gate_parity.cjs` (+ `gate_parity_ts.ts`)
checks TS/HTML final-gate parity on the T6/T7/T9 fixtures: 7/7.

**Two justified expectation changes** (recorded in
`docs/AUDIT_v0.11.4.md`): the `review.validation.test.ts`
bulkApproveSafe skipped list (array-driven → full grid — the fixture
has 1-answer fields against 3 demo columns); the `scrape.test.ts`
cap sentence ("provides no lump sum in excess of $5,000") now
expects `ambiguous`, per the D3 spec (a cap sentence goes to review,
never N/A and never silently dropped). No test was weakened to reach
green.

## Verification (all re-run on the final build)

- Unit tests: **639 passed, 0 failed** (613 at v0.11.3 + 26 new:
  D1 final-gate completeness 13, D4 rates tests, D3 scraper tests,
  flex-import T4/T5, R1 vendoring pin).
- TypeScript production-only (`tsc --noEmit -p
  packages/module-1-r5/tsconfig.prod.json`): **0 errors**.
- Actuarial suite: **104/104**, precision 1.000, recall 1.000,
  dates 67/67, citation text 104/104, 0 abstentions (31 fixtures:
  f01–f26 unchanged at 103 TP, f27–f31 add one present field).
- E2E: **461/461**; E2E docx **300/300**.
- Legacy import: **27/27**.
- Review mirror: **120/120**.
- Gate parity (TS vs HTML final gate): **7/7**.
- PDF pages 85/85; rates round-trip 37/37; contribution 65/65;
  reconciliation 77/77; template fill 35/35 + 46/46 docx; missing
  items 60/60 + 15/15 docx; a11y 10/10.
- Placement counts 59/177/354/708, 0 failures, 2,157 docx checks.
  Placement blocks **9/9 + 1,432/1,432** — D4–D6 in the second
  block, D7–D9 in the third, first column of every block full,
  "same" only inside a block, minor-amendment footnote in place,
  case number '01234567' kept with its leading zero in the .docx
  and in the `<case>R5.docx` filename.
- `scripts/verify_all.sh`: **RC PASS, 0 failures** (optional
  35 passed / 2 skipped / 0 failed; the 2 skips are the browser
  smoke test and the Word open test, both unavailable in this VM).
- Clean-clone verification: fresh copy with no node_modules
  (`~/workspace/r5-cleanclone-verify`, because /tmp is a 512 MB
  tmpfs and a full install does not fit there): `npm ci` exit 0
  (352 packages), `npm test` 639/639, `bash scripts/verify_all.sh`
  RC PASS. Scrape + pipeline tests **184/184** with
  `node_modules/compromise` absent (renamed away in the clean copy
  only, then restored).
- Performance: generation medians 1 doc 0.179 s, 3 docs 0.192 s,
  6 docs 0.327 s, 12 docs 0.529 s — all faster than the references
  (0.282 / 0.301 / 0.448 / 0.731 s); no regression. (A first run
  flagged slower numbers while the clean-clone gate ran
  concurrently on the same VM; a second run alone shows no
  regression — see `docs/AUDIT_v0.11.4.md`.)
  `docs/PERFORMANCE_v0.11.4.md`.
- Build byte-identical on two clean-copy rebuilds (SHA-256
  `fc047fe180352313561d23de20f09cecbdad814c9301603a571f0f02164d7fce`,
  1,341,232 bytes, 0 `fetch(`, v0.11.4-rc.1). Shell SHA-256 unchanged
  (`415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`).
  CSP `connect-src 'none'` preserved.

## Release classification

OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE
VERIFICATION REQUIRED. No production readiness declared. Office test
(Edge file:// load, DOCX in Word, final gate on a real case) is still
the only proof for the office. Still open: office test, merge
registry, 4042 authorization date / UNGB as R5-side inputs (no R5
JSON field exists — design decision for Herick, recorded in
OPEN_ITEMS.md, no fields added).
