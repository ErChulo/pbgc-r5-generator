# R5 Generator — Audit report v0.11.4-rc.3 (2026-11-29) — DRAFT

Audit of the v0.11.4-rc.3 follow-up work: one confirmed defect
(D3c) found after the rc.2 build, repaired and verified by the
builder on the built HTML. **Release classification: READY —
RC PASS.** The fresh-clone gate and the in-repo gate both
passed with full counts; the verification worker's runs are
recorded in the gate blocks below. Office test stays OFFICE
VERIFICATION REQUIRED.

## What was audited, and against what

- **Baseline:** the audited v0.11.4-rc.2 build
  (`r5-generator.html`, SHA-256
  `d4590d19ffc181f7669c658b98bbb21a727ff1f16ac3315586e9ea3d1cdaba3c`,
  1,344,718 bytes; `docs/RELEASE_NOTES_v0.11.4-rc.2.md`,
  `docs/AUDIT_v0.11.4-rc.2.md`). Its gates all passed:
  639 unit tests, actuarial 106/106, E2E 836, DOCX 3950,
  `verify_all.sh` RC PASS (twice in the fresh clone, once
  in the repo).
- **Final:** the v0.11.4-rc.3 built HTML (SHA-256
  `09e72fae0dec6a63024eac330007b4a216195a8b87a41bf020d1e39cacc3b3ec`,
  1,351,469 bytes), built twice from clean copies with
  `scripts/build_single_file.py --version v0.11.4-rc.3`,
  byte-identical, then copied into the repo. The shipped
  file's SHA matches both clean-copy builds exactly.
- **Fix in scope:** D3c only
  (`packages/module-1-r5/src/scrape.js`: the whitelist
  `removalWhitelist` / `removalWhitelistField` /
  `removalWhitelistForField` / `removalVerbPresent` /
  `whitelistFailureKind`, the whitelist-first pass and the
  `best`-to-conditional conversion in `explicitRemovalField`,
  and the whitelist check in the `rule.na` path). Fixtures
  f38–f42 are new (10 files). No other source file changed:
  the only other tree changes are the version pins
  (`R5_PRODUCT_VERSION`, `contribution.test.ts`,
  `verify_pdf_pages.cjs`, `verify_contribution.cjs`,
  `verify_legacy_import.cjs`, `verify_all.sh` `VERSION`),
  the new "What's new — v0.11.4-rc.3" Help entry, the new
  docs for this version, and the README / OPEN_ITEMS status
  entries.
- **Expectation changes:** none. No test was removed or
  weakened. f01–f37 are unchanged; f38–f42 add no present
  field (f38–f40 ambiguous, f41–f42 N/A explicit).

## The fix, as built

Root cause: the exception guard was a word list
(`conditionalDenial`, D3/D3b). Sentences with exception words
not on the list still gave an explicit N/A — "Save as
provided in Section 6.4" (`save` is not `except`), "With the
exception of mandatory cash-outs" (`exception` is not
`except`), "to Participants covered by a collective
bargaining agreement" (`to`, not `for`, so the population
rule did not fire). An explicit N/A goes into the final
document without review.

The repair replaces the guard with a whitelist for removal
sentences: an explicit N/A is recorded ONLY when the whole
sentence matches one of the three unconditional forms
(`does/shall/will not provide`, `provides no`,
`No ... is|shall be provided`), with an optional
section-number prefix, an optional effective-date clause, an
optional "under the|this Plan", an optional universal tail
("for any/all Participant(s)"), and the final period — nothing
else. The word list stays as a second check, tested after the
whitelist, so it cannot decline a whitelisted sentence. A
whitelist failure records a conditional removal
(`d3b: true`): status ambiguous, value null, citation to the
sentence, the fixed note "removal language with an exception
or a population limit — review the sentence.", no naBasis.

Boundary, recorded not expanded: in the `rule.na` path the
whitelist applies when the field has removal phrases in
`EXPLICIT_REMOVAL` (the supplemental fields). A field with no
phrases there (cash balance, mandatory EEC, top-heavy
details) keeps its field-specific N/A reading — its N/A
sentences are definitional negations ("is not a Cash Balance
Plan", "no contributions are required"), not removal
sentences — and a sentence with no removal verb at all is not
a removal sentence either. The word list still runs first in
that path.

## Failing before / passing after (builder evidence)

Failing-before evidence, recorded before the correction:
- D3c unit tests (`packages/module-1-r5/src/scrape.test.ts`,
  `-t "D3c"`): **3 failed, 3 passed** — f38, f39, f40 each
  expected `ambiguous`, actual `notApplicable`; f41, f42, and
  the whitelist-control test passed.
- Actuarial run (`node scripts/verify_actuarial.cjs`) on the
  unfixed built HTML with the new fixtures: **3 FAILURE(S)**
  — f38 `disabilityEligibility`, f39 `consensualLumpSum`,
  f40 `earlyReducedAgeService`, each WRONG STATUS (expected
  ambiguous, actual `notApplicable`); f41/f42 passed; totals
  42 fixtures, 106/106 TP, precision 1.000, recall 1.000,
  dates 89/89.

Passing-after evidence, on the final build:
- Unit tests: **645 passed, 0 failed** (`npm test`, exit 0);
  the D3c block is 6/6, D3+D3c 12/12.
- Actuarial suite: **106/106**, precision 1.000, recall
  1.000, dates 89/89, citation text 106/106, 0 abstentions,
  0 false positives, 42 fixtures. ALL GREEN, 0 FAIL lines;
  f27–f37 (D3/D3b) all pass, f38–f42 all pass.
- D1 / D3 / D3b / D4 probes: `verify_gate_parity.cjs` **7/7**
  (D1); `verify_review_mirror.cjs` **120/120** (TS and HTML
  gates agree); `verify_rates_roundtrip.cjs` **37/37** and
  `ratesCalc` unit tests **29/29** (D4 rates presence);
  `verify_contribution.cjs` **65/65**;
  `verify_legacy_import.cjs` **27/27**;
  `verify_pdf_pages.cjs` **85/85**.
- Build: **byte-identical on two clean-copy rebuilds**
  (SHA-256
  `09e72fae0dec6a63024eac330007b4a216195a8b87a41bf020d1e39cacc3b3ec`,
  1,351,469 bytes, 0 `fetch(`, v0.11.4-rc.3, CSP
  `connect-src 'none'`).

## Process note — the /tmp-full build attempt

What happened: the first build attempt copied the whole repo
to `/tmp/r5-build-a` (`cp -r`, 115 MB: `apps/` holds 238 MB
of GUI `node_modules`). `/tmp` is a 512 MB tmpfs and was
already 78% full (`/tmp/r5-clone`, the verification worker's
fresh clone, is 360 MB and was not touched); the copy filled
it, and the build script truncated only the `/tmp` copy's
`r5-generator.html` to 0 bytes before failing with no space
left. The in-repo file was never at risk (no build runs in
the repo) and was verified intact afterwards (1,344,830
bytes, SHA
`30c0f9ff35d14e550360c0bded3b3a374f8e29f734fa4f4f099821ee8f99b852`,
the pre-build file with the What's-new body edit).

Why the shipped file is still correct: both shipped builds
ran from minimal clean copies (`/tmp/r5-build-a`,
`/tmp/r5-build-b`, 2.4 MB each) holding exactly the files the
build script reads (`r5-generator.html`,
`scripts/build_single_file.py`,
`packages/module-1-r5/src/*.js`,
`prompts/r5-missing-items-prompt.md`, `vendor/`). The script
reads nothing else — no `node_modules`, no `apps/`, no docs
— so the output is the same as a full-copy build. Both
outputs are byte-identical (SHA `09e72fae…`), and the shipped
file's SHA matches both. The 0-byte `/tmp` copy was deleted.
The parent then confirmed the same result from a full clean
copy (`~/workspace/r5-rc3-rebuild`, full `rsync` of the repo
minus `node_modules` / `__pycache__` / vendor binaries,
build script run inside it with `--version v0.11.4-rc.3`):
1,351,469 bytes, SHA `09e72fae…`, identical to the shipped
file. The rebuild copy was deleted after the check.

## Gate run — RC PASS (verification worker, 2026-11-29)

All runs by the verification worker, on the final build, no
source/test/fixture/doc change except this audit doc's gate
blocks and the release-notes classification line. No safety
stop fired on any run in this round.

### In-repo gate

- `npm test` — exit 0; **645 passed, 0 failed** (14 test
  files). Log: `/tmp/r5-rc3-repo-npm-test.log`.
- `node scripts/verify_actuarial.cjs` — exit 0; **42
  fixtures, 106/106 TP, 0 FP, 0 abstentions, precision
  1.000, recall 1.000, dates 89/89, citation 106/106**,
  ALL GREEN. f27–f37 (D3/D3b) all pass, f38–f42 all pass.
  Log: `/tmp/r5-rc3-repo-actuarial.log`.
- Probes, re-run by the worker: `verify_gate_parity.cjs`
  **7/7** (D1); `verify_rates_roundtrip.cjs` **37/37** and
  `ratesCalc` unit tests **29/29** (D4);
  `verify_review_mirror.cjs` **120/120**;
  `verify_contribution.cjs` **65/65**;
  `verify_legacy_import.cjs` **27/27**;
  `verify_pdf_pages.cjs` **85/85**.
- `bash scripts/verify_all.sh` — exit 0. Full output saved
  at `~/workspace/r5-rc3-repo-verify-all.log` (1,676 lines).

```
R5 RELEASE VERIFICATION — v0.11.4-rc.3
UNIT TESTS: PASS (645 passed, 0 failed)
TYPESCRIPT: PASS (0 errors)
ACTUARIAL: PASS (106 TP / 0 FP / 0 abstentions)
HTML E2E: PASS (836 passed, 0 failed)
DOCX: PASS (3950 passed, 0 failed)
TEMPLATE: PASS (35 passed, 0 failed)
IMPORT: PASS (87 passed, 0 failed)
RATES: PASS (37 passed, 0 failed)
FINAL GATE: PASS (7 passed, 0 failed)
OFFLINE: PASS (10 passed, 0 failed)
BUILD: PASS (4 passed, 0 failed; size 1351469; sha 09e72fae0dec6a63024eac330007b4a216195a8b87a41bf020d1e39cacc3b3ec)
OPTIONAL TESTS PASSED/SKIPPED/FAILED: 35/2/0
TOTAL FAILURES: 0
RC RESULT: PASS
```

### Fresh-clone gate

`/tmp` is a 512 MB tmpfs, 78% full when the round started
(115 MB free; the old rc.2 `/tmp/r5-clone`, 360 MB, still
there). The worker deleted only `/tmp/r5-clone` (listed
first; nothing else in `/tmp` touched), leaving 474 MB
free, then made the fresh copy by rsync excluding
`node_modules`, `__pycache__`, and the vendor binaries
(`vendor/Plan_Summary_Shell.docx`,
`vendor/pbgc-rates-r5-header-v1.1.2.xlsx`); the `.b64`
copies stayed. Fresh copy 5.8 MB.

- `npm ci` — exit 0; **352 packages in 20 s**. Clone
  360 MB after install; 115 MB free in `/tmp`. Log:
  `/tmp/r5-rc3-clone-npm-ci.log`.
- `npm test` — exit 0; **645 passed, 0 failed** (14 test
  files). Log: `/tmp/r5-rc3-clone-npm-test.log`.
- `bash scripts/verify_all.sh` — exit 0, **first run**,
  full counts (no count gap this round: TEMPLATE 35,
  HTML E2E 836, OPTIONAL 35 on the first run). Full output
  saved at `~/workspace/r5-rc3-clone-verify-all.log`
  (1,672 lines).

```
R5 RELEASE VERIFICATION — v0.11.4-rc.3
UNIT TESTS: PASS (645 passed, 0 failed)
TYPESCRIPT: PASS (0 errors)
ACTUARIAL: PASS (106 TP / 0 FP / 0 abstentions)
HTML E2E: PASS (836 passed, 0 failed)
DOCX: PASS (3950 passed, 0 failed)
TEMPLATE: PASS (35 passed, 0 failed)
IMPORT: PASS (87 passed, 0 failed)
RATES: PASS (37 passed, 0 failed)
FINAL GATE: PASS (7 passed, 0 failed)
OFFLINE: PASS (10 passed, 0 failed)
BUILD: PASS (4 passed, 0 failed; size 1351469; sha 09e72fae0dec6a63024eac330007b4a216195a8b87a41bf020d1e39cacc3b3ec)
OPTIONAL TESTS PASSED/SKIPPED/FAILED: 35/2/0
TOTAL FAILURES: 0
RC RESULT: PASS
```

### Built-file confirmation (worker, on the shipped file)

- `r5-generator.html`: **1,351,469 bytes**, SHA-256
  `09e72fae0dec6a63024eac330007b4a216195a8b87a41bf020d1e39cacc3b3ec`
  — matches the fix worker's claim exactly. Version string
  `v0.11.4-rc.3` present. **0 `fetch(`**, CSP
  `connect-src 'none'`. Embedded Plan Summary shell decodes
  to 46,951 bytes, SHA-256
  `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`
  — matches the vendor file and the release-notes claim.
  No rebuild was run by the worker (not required: the
  shipped SHA matches the claimed double-build SHA).

### RC decision

**PASS.** Every rc.1 §11 acceptance condition holds:
fresh-clone RC PASS + in-repo RC PASS + f01–f42
precision/recall 1.000 + all D1/D3/D3b/D4 probes pass.
No condition failed; no safety stop blocked any run.

## Push-ready file list

Every changed / added file vs the sync record at
`~/workspace/pbgc-r5-generator.muse-github-snapshot-sync.json`
(sync base: commit `68c4081` on branch
`v0.11.4-rc-recovery`). Excluded: `node_modules`,
`__pycache__`, `apps/r5-gui` (untouched), the vendor
binaries (local-only), `vendor/compromise-14.14.4.js`
(already on the remote).

Verification worker, 2026-11-29: branch head is still
`68c408116f3c1f2947bf150eb2595c65e3175cb8` (commit message
"v0.11.4-rc.2 close the RC: D3b pre-verb exceptions
ambiguous, H1 fresh-clone verify_all fixes; fresh-clone RC
PASS twice, in-repo RC PASS, 639 tests, 106 TP actuarial").
All 11 changed files confirmed present on the branch at
that ref; all 12 new files confirmed absent via
`get_file_contents` "does not exist". (One check-loop
artifact: a first pass flagged `OPEN_ITEMS.md` and
`scrape.js` as missing because the grep matched the phrase
"does not exist" inside the returned file contents; a
direct re-check confirmed both present — `scrape.js` SHA
`8d14e9132ddf477a6060b29f80f18edd226154dd`,
`OPEN_ITEMS.md` SHA
`d409a16793fa9a8a6ac55f6db0a4c47b73c0eb28`.)

Files with a sync base (latest base `68c4081` on
`v0.11.4-rc-recovery` unless noted):

- `r5-generator.html`
- `README.md`
- `OPEN_ITEMS.md`
- `packages/module-1-r5/src/scrape.js`
- `packages/module-1-r5/src/scrape.test.ts`
- `packages/module-1-r5/src/contribution.js`
- `packages/module-1-r5/src/contribution.test.ts`
- `scripts/verify_all.sh`
- `scripts/verify_contribution.cjs`
- `scripts/verify_legacy_import.cjs`
- `scripts/verify_pdf_pages.cjs`

New files (no sync base; each confirmed absent on remote
branch `v0.11.4-rc-recovery` via `get_file_contents`
"does not exist"):

- `tests/fixtures/f38-save-as-provided-section.txt` and
  `f38-save-as-provided-section.expected.json`
- `tests/fixtures/f39-with-exception-mandatory-cashouts.txt`
  and `f39-with-exception-mandatory-cashouts.expected.json`
- `tests/fixtures/f40-population-collective-bargaining.txt`
  and `f40-population-collective-bargaining.expected.json`
- `tests/fixtures/f41-no-lump-sum-is-provided.txt` and
  `f41-no-lump-sum-is-provided.expected.json`
- `tests/fixtures/f42-no-suspension-of-benefits.txt` and
  `f42-no-suspension-of-benefits.expected.json`
- `docs/RELEASE_NOTES_v0.11.4-rc.3.md`
- `docs/AUDIT_v0.11.4-rc.3.md`

## Open items carried forward

- Fresh-clone gate + full `verify_all.sh` — DONE, RC PASS
  in both the repo and the fresh clone (see "Gate run"
  above). First clone run printed the full counts
  (TEMPLATE 35, HTML E2E 836, OPTIONAL 35); the rc.2
  first-run count gap did NOT recur.
- Office test (Edge file:// load, DOCX in Word, final gate on
  a real case, office timings) — the only proof for the
  office.
- Merge registry.
- 4042 authorization date / UNGB as R5-side inputs — no R5
  JSON field — Herick's decision, no fields added.
- First-clone-run count gap (open observation, not a defect):
  the first clone `verify_all.sh` run under-counted TEMPLATE
  (0 vs 35), HTML E2E (835 vs 836), and OPTIONAL (27 vs 35)
  while passing with 0 failures; the repeat run in the same
  clone printed the full counts. Cause not determined — watch
  for it at the next audit (see the rc.2 audit, "Gate run").
- D3c boundary (recorded, not expanded): in the `rule.na`
  path the whitelist applies only when the field has removal
  phrases in `EXPLICIT_REMOVAL`; cash-balance / mandatory-EEC
  / top-heavy-detail N/A sentences keep their field-specific
  readings. A removal-verb sentence for such a field with an
  unlisted exception word would still read N/A unless the word
  list catches it — no fixture or sample covers it.
