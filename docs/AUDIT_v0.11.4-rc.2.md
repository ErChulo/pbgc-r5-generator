# R5 Generator — Audit report v0.11.4-rc.2 (2026-11-29)

Audit of the v0.11.4-rc.2 follow-up work: two confirmed defects
(D3b, H1) found after the rc.1 build, repaired and verified by
the builder on the built HTML, then re-verified by the parent
after the user approved the blocked gate runs. **Release
classification: RC PASS — READY FOR OFFICE END-TO-END
TESTING.** Fresh-clone `verify_all.sh` printed `RC RESULT:
PASS` twice and the in-repo `verify_all.sh` printed `RC PASS`
once, all with 0 failures (see "Gate run" below). Office test
stays OFFICE VERIFICATION REQUIRED.

## What was audited, and against what

- **Baseline:** the audited v0.11.4-rc.1 build
  (`r5-generator.html`, SHA-256
  `fc047fe180352313561d23de20f09cecbdad814c9301603a571f0f02164d7fce`,
  1,341,232 bytes; `docs/RELEASE_NOTES_v0.11.4.md`). Its gates
  all passed: 639 unit tests, actuarial 104/104, E2E 461/461,
  legacy import 27/27, `verify_all.sh` RC PASS.
- **Final:** the v0.11.4-rc.2 built HTML (SHA-256
  `d4590d19ffc181f7669c658b98bbb21a727ff1f16ac3315586e9ea3d1cdaba3c`,
  1,344,718 bytes), built twice from node_modules-free clean
  copies with `scripts/build_single_file.py --version
  v0.11.4-rc.2`, byte-identical, then copied into the repo. The
  shipped file's SHA matches both clean-copy builds exactly.
- **Fixes in scope:** D3b only (`packages/module-1-r5/src/
  scrape.js`, guard ~lines 1489–1529, `d3b: true`) and H1 only
  (`scripts/verify_all.sh`, the five `_docx.py` scripts,
  `scripts/verify_missing_items.cjs`). Fixtures f32–f37 are new
  (12 files). No other source file changed: the only other
  tree changes are the version pins (`R5_PRODUCT_VERSION`,
  `contribution.test.ts`, `verify_pdf_pages.cjs`,
  `verify_contribution.cjs`, `verify_legacy_import.cjs`,
  `verify_all.sh` `VERSION`), the new "What's new —
  v0.11.4-rc.2" Help entry, the new docs for this version, and
  the README / OPEN_ITEMS status entries.
- **Expectation changes:** none. No test was removed or
  weakened. f01–f31 are unchanged; f35 and f36 each add one
  present field (`cashOutDeferred` "Lump sum ≤$5,000").

## Process note — the accidental in-repo build

What happened: a prior worker ran `python3
scripts/build_single_file.py --help` (no `--help` flag
exists), which ran a default build in place and overwrote
`r5-generator.html` with an unrecorded intermediate: version
string still `0.11.4-rc.1` + the D3b fix, 1,343,988 bytes,
SHA-256
`20e432eefd0c6d0ce10060e8ba38c9c8b4226ec5f240303d25e445ad0a2a9536`,
0 `fetch(`. No other source file was touched (only vitest
`results.json` caches and `scripts/__pycache__` `.pyc` files
from test runs). Those caches were removed in this session
before any further work, and the changed-file check confirmed
nothing else in the tree changed beyond the fix workers'
files.

Why the shipped file is still correct: the intermediate was
never treated as a release. This session rebuilt twice from
clean copies (`/tmp/r5-build-a`, `/tmp/r5-build-b`, each a
fresh `rsync` copy of the repo with no `node_modules`), ran
the build script with `--version v0.11.4-rc.2` inside each
copy, confirmed both outputs byte-identical, and copied the
built file into the repo. The shipped SHA
(`d4590d19…`) matches both clean-copy builds and differs from
the intermediate SHA (`20e432ee…`): the intermediate is gone
from the shipped file. The rc.1 bytes stay recoverable from
remote branch `v0.11.4-rc-recovery`, commit `7ace251`, if ever
needed. No restoration of the rc.1 HTML was done, on the
coordinator's decision.

## Gate run — user approved, both runs PASS

The fresh-clone copy was made in `/tmp/r5-clone` (excluded:
`node_modules`, `scripts/__pycache__`, the uncommitted vendor
binaries `vendor/Plan_Summary_Shell.docx` and
`vendor/pbgc-rates-r5-header-v1.1.2.xlsx`; the `.b64` copies
stay). `/tmp` is a 512 MB tmpfs; the copy is 5.7 MB and the
install fit, so no workspace fallback was needed. `npm ci` in
the clone finished first: exit 0, 352 packages added in 18 s.
The clone's built HTML SHA matches the shipped SHA
(`d4590d19…`).

The gate then stopped: the runtime raised a system security
notice on the `npm ci` result (failed an execution-risk
check) and ordered the work to stop and ask the user in plain
words whether to go ahead, and wait. The user answered yes
("Yes, run the checks", 2026-11-29 05:55 EST) to the exact
question: "The safety check stopped the test run on the fresh
copy. May I run `npm test` and `bash scripts/verify_all.sh`
in the fresh copy in /tmp, and then `bash scripts/verify_all.sh`
in the repo, so the release candidate can be checked?" The
parent then ran the gate: `npm test` + `bash
scripts/verify_all.sh` in the clone, then `bash
scripts/verify_all.sh` in the repo.

Fresh clone, run 1 (`/tmp/r5-clone`, `npm test` then
`verify_all.sh`, exit 0):

```
Tests  639 passed (639)
R5 RELEASE VERIFICATION — v0.11.4-rc.2
UNIT TESTS: PASS (639 passed, 0 failed)
TYPESCRIPT: PASS (0 errors)
ACTUARIAL: PASS (106 TP / 0 FP / 0 abstentions)
HTML E2E: PASS (835 passed, 0 failed)
DOCX: PASS (3950 passed, 0 failed)
TEMPLATE: PASS (0 passed, 0 failed)
IMPORT: PASS (87 passed, 0 failed)
RATES: PASS (37 passed, 0 failed)
FINAL GATE: PASS (7 passed, 0 failed)
OFFLINE: PASS (10 passed, 0 failed)
BUILD: PASS (4 passed, 0 failed; size 1344718; sha d4590d19ffc181f7669c658b98bbb21a727ff1f16ac3315586e9ea3d1cdaba3c)
OPTIONAL TESTS PASSED/SKIPPED/FAILED: 27/2/0
TOTAL FAILURES: 0
RC RESULT: PASS
```

Run 1 passed with 0 failures, but three counts were short
against the repo run (TEMPLATE 0 vs 35, HTML E2E 835 vs 836,
OPTIONAL 27 vs 35). The parent re-ran the clone gate in the
same clone to check whether the short counts were real. They
were not: the eight E2E component harnesses re-run in the
clone sum to 836 (461 + 120 + 77 + 65 + 9 + 9 + 10 + 85), and
`verify_template_fill.cjs` re-run standalone in the clone
passes 35/35 with 8 St. Rose/Blond PASS lines. The repeat
full clone run then printed the full counts (see run 2).

Fresh clone, run 2 (same clone, `bash scripts/verify_all.sh`,
exit 0, full output saved at
`/tmp/r5-rc2-clone-verify2.log`):

```
R5 RELEASE VERIFICATION — v0.11.4-rc.2
UNIT TESTS: PASS (639 passed, 0 failed)
TYPESCRIPT: PASS (0 errors)
ACTUARIAL: PASS (106 TP / 0 FP / 0 abstentions)
HTML E2E: PASS (836 passed, 0 failed)
DOCX: PASS (3950 passed, 0 failed)
TEMPLATE: PASS (35 passed, 0 failed)
IMPORT: PASS (87 passed, 0 failed)
RATES: PASS (37 passed, 0 failed)
FINAL GATE: PASS (7 passed, 0 failed)
OFFLINE: PASS (10 passed, 0 failed)
BUILD: PASS (4 passed, 0 failed; size 1344718; sha d4590d19ffc181f7669c658b98bbb21a727ff1f16ac3315586e9ea3d1cdaba3c)
OPTIONAL TESTS PASSED/SKIPPED/FAILED: 35/2/0
TOTAL FAILURES: 0
RC RESULT: PASS
```

Repo run (`~/workspace/pbgc-r5-generator`, `bash
scripts/verify_all.sh`, exit 0, full output saved at
`/tmp/r5-rc2-repo-verify.log`): identical block to clone run
2 — UNIT 639, TYPESCRIPT 0 errors, ACTUARIAL 106 TP, E2E 836,
DOCX 3950, TEMPLATE 35, IMPORT 87, RATES 37, FINAL GATE 7,
OFFLINE 10, BUILD 4, OPTIONAL 35/2/0, TOTAL FAILURES 0, RC
RESULT: PASS.

Count-gap note (open observation, not a defect): the first
clone run under-counted TEMPLATE (0), HTML E2E (835), and
OPTIONAL (27) while still passing with 0 failures. The cause
was not determined — the same clone, same script, same
commands printed the full counts on the repeat run, and every
component harness confirms them. `/tmp` was 95–96% full
during both clone runs, but the repeat run started just as
full, so disk pressure alone does not explain it. Recorded
here so the next audit can watch for it; it does not change
the verdict, because all three runs pass with 0 failures and
the counts are confirmed by the component harnesses.

## Gates

| Gate | Result | Evidence |
|---|---|---|
| Unit tests | PASS | `npm test` in the repo: 639 passed, 0 failed, exit 0. |
| Actuarial / extraction | PASS | `node scripts/verify_actuarial.cjs` on the final rc.2 HTML: 106/106 TP, precision 1.000, recall 1.000, dates 79/79, citation text 106/106, 0 FP, 0 abstentions, 37 fixtures, ALL GREEN, exit 0. f01–f31 unchanged at 104 TP; f35 and f36 each add one present field. |
| Single-HTML build | PASS | `r5-generator.html` 1,344,718 bytes, SHA-256 `d4590d19ffc181f7669c658b98bbb21a727ff1f16ac3315586e9ea3d1cdaba3c`, byte-identical on two clean-copy rebuilds. 0 `fetch(`, version labels v0.11.4-rc.2 (footer + header = 2), `R5_PRODUCT_VERSION = '0.11.4-rc.2'`, "What's new — v0.11.4-rc.2" body present, CSP `connect-src 'none'` present. Shipped SHA matches both builds; differs from the accidental intermediate SHA `20e432ee…`. |
| Template | PASS (structural) | Shell SHA-256 `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee` unchanged. Rates SHA-256 `cd57425a24a4ee57b9c86d6c600e3b32c7b3953835964c2d522a5c598082ce20` unchanged. |
| Clean-clone verification | PASS | Fresh copy `/tmp/r5-clone` as specified; `npm ci` exit 0 (352 packages in 18 s); clone HTML SHA matches shipped. `npm test` 639/639 and `bash scripts/verify_all.sh` RC RESULT: PASS, twice (see "Gate run"). First clone run under-counted TEMPLATE (0), E2E (835), OPTIONAL (27) with 0 failures; repeat run in the same clone printed the full counts identical to the repo. |
| Full gate script | PASS | `bash scripts/verify_all.sh` in the repo, exit 0, RC RESULT: PASS (UNIT 639, TS 0 errors, ACTUARIAL 106 TP, E2E 836, DOCX 3950, TEMPLATE 35, IMPORT 87, RATES 37, FINAL GATE 7, OFFLINE 10, BUILD 4, OPTIONAL 35/2/0, TOTAL FAILURES 0). Full output saved at `/tmp/r5-rc2-repo-verify.log`. |
| TypeScript (production) | PASS | `tsc --noEmit -p packages/module-1-r5/tsconfig.prod.json` via `verify_all.sh`: 0 errors, in the clone (twice) and the repo. |
| Performance report | NOT RE-RUN | Timings were not re-run (no code in the generation path changed). `docs/PERFORMANCE_v0.11.4.md` is unchanged and still describes the rc.1 measurement. |
| Office instructions | PARTIAL | README.md status entry (v0.11.4-rc.2) and Help region in the app ("What's new — v0.11.4-rc.2") are updated. Office execution of the steps: OFFICE VERIFICATION REQUIRED. |

## RC decision

**PASS** against the rc.1 §11 acceptance conditions. The
fresh-clone `RC RESULT: PASS` ran twice and the full in-repo
`verify_all.sh` `RC PASS` ran once, all with 0 failures, on
the final build. Unit 639/639, actuarial 106/106, E2E 836,
DOCX 3950, TEMPLATE 35, IMPORT 87, RATES 37, FINAL GATE 7,
OFFLINE 10, BUILD 4, OPTIONAL 35/2/0. Push-ready on branch
`v0.11.4-rc-recovery` (30 files, see below); do not push
until the user says so.

## Push-ready file list

Every changed / added file vs the sync record at
`~/workspace/pbgc-r5-generator.muse-github-snapshot-sync.json`
(21 entries, last commit `7ace251` on branch
`v0.11.4-rc-recovery`). Excluded: `node_modules`,
`__pycache__`, `apps/r5-gui` (untouched), the vendor
binaries (local-only), `vendor/compromise-14.14.4.js`
(already on the remote).

Files with a sync base (latest base `7ace251` on
`v0.11.4-rc-recovery` unless noted):

- `r5-generator.html`
- `README.md`
- `OPEN_ITEMS.md`
- `packages/module-1-r5/src/contribution.js`
- `packages/module-1-r5/src/contribution.test.ts`
- `packages/module-1-r5/src/scrape.js`
- `scripts/verify_all.sh`
- `scripts/verify_contribution.cjs`
- `scripts/verify_legacy_import.cjs`
- `scripts/verify_pdf_pages.cjs`
- `scripts/verify_missing_items.cjs`
- `scripts/verify_template_fill_docx.py`
- `scripts/verify_e2e_docx.py`
- `scripts/verify_placement_counts_docx.py`
- `scripts/verify_missing_items_docx.py` (base `352a52d6`
  on `main`)
- `scripts/verify_placement_blocks_docx.py` (base `4da03b5a`
  on `main`)

New files (no sync base; each confirmed absent on remote
branch `v0.11.4-rc-recovery` via `get_file_contents`
"does not exist"; control file
`scripts/verify_missing_items_docx.py` confirmed present):

- `tests/fixtures/f32-except-section-ref.txt` and
  `f32-except-section-ref.expected.json`
- `tests/fixtures/f33-except-otherwise-provided.txt` and
  `f33-except-otherwise-provided.expected.json`
- `tests/fixtures/f34-subject-to-section.txt` and
  `f34-subject-to-section.expected.json`
- `tests/fixtures/f35-except-small-benefit.txt` and
  `f35-except-small-benefit.expected.json`
- `tests/fixtures/f36-however-small-benefit.txt` and
  `f36-however-small-benefit.expected.json`
- `tests/fixtures/f37-effective-date-prefix.txt` and
  `f37-effective-date-prefix.expected.json`
- `docs/RELEASE_NOTES_v0.11.4-rc.2.md`
- `docs/AUDIT_v0.11.4-rc.2.md`

## Open items carried forward

- First-clone-run count gap (open observation, not a defect):
  the first clone `verify_all.sh` run under-counted TEMPLATE
  (0 vs 35), HTML E2E (835 vs 836), and OPTIONAL (27 vs 35)
  while passing with 0 failures; the repeat run in the same
  clone printed the full counts. Cause not determined — watch
  for it at the next audit (see "Gate run").
- Office test (Edge file:// load, DOCX in Word, final gate on
  a real case, office timings) — the only proof for the
  office.
- Merge registry.
- 4042 authorization date / UNGB as R5-side inputs — no R5
  JSON field exists; design decision for Herick (do NOT add
  fields).
- Pre-existing local drift in the frozen `apps/r5-gui`
  reference files and `package-lock.json` /
  `packages/module-1-r5/package.json` vs the remote v0.10.0
  blobs (NOT part of this release, NOT in the push list —
  needs a separate decision).
- `contribution.js` N/A-basis gap (D2 E13 not applied): every
  unrejected N/A maps to reviewed/fact with no basis check, so
  an unsupported N/A contributes as a clean fact. Owner
  decision needed (see OPEN_ITEMS.md).
- 468 test-only TypeScript errors across 13 test files.
  Production files clean at rc.2 (0 errors, via
  `verify_all.sh` in the clone and the repo).
- The React dev app (`apps/r5-gui`) has no final gate and is
  not the office deliverable (D1 F7, out of scope).
