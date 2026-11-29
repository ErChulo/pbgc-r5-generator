# R5 Generator — Audit report v0.11.4-rc.1 (2026-11-29)

Audit of the v0.11.4-rc.1 RC recovery work: four confirmed defects
(D1–D4) from four read-only investigations against v0.11.3, plus
three clean-clone gaps (R1–R3), repaired and verified by the builder
on the built HTML. **Release classification: OFFICE ACCEPTANCE
CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION REQUIRED.**
Every automated gate passes; Microsoft Word compatibility and office
browser execution stay OFFICE VERIFICATION REQUIRED.

## What was audited, and against what

- **Baseline:** the audited v0.11.3 build (`r5-generator.html`,
  SHA-256
  `ccb09770c5d22c86ae794ce112ff524b8243dd612341c2e4934f7a3ee0646f29`,
  1,328,596 bytes; `docs/RELEASE_NOTES_v0.11.3.md`). Its gates all
  passed: 613 unit tests, actuarial 103/103, E2E 461/461, legacy
  import 27/27.
- **Final:** the v0.11.4-rc.1 built HTML (SHA-256
  `fc047fe180352313561d23de20f09cecbdad814c9301603a571f0f02164d7fce`,
  1,341,232 bytes), built twice from node_modules-free clean copies
  with `scripts/build_single_file.py --version v0.11.4-rc.1`,
  byte-identical.
- **Baseline re-run before any change:** 613 unit tests passed,
  actuarial 103/103, E2E 461/461, DOCX 300/300, legacy-import 27/27,
  placements 59/177/354/708 — zero failures, matching the v0.11.3
  record. Every investigator probe was re-run before and after each
  fix, and every fix began with its regression test failing.
- **Coordinator rulings applied:** (1) D3 negative control is the
  investigator's true control ("…for any Participant." → N/A with
  explicit basis) — the task's NEG sentence ("…for participants who
  retire after age 65") is population-scoped like case C and reads
  ambiguous under the fix, so it is not a clean control. (2) The
  actuarial harness gained a status-equality assertion for
  non-present expectations before the D3 fix, so f27–f29 genuinely
  fail unfixed and pass fixed. (3) D2 E13 (CONTRIBUTION.md) was NOT
  applied as written — `contribution.js` maps every unrejected N/A
  to reviewed/fact with no basis check, so the policy wording would
  misstate the code; CONTRIBUTION.md is unchanged and the gap is
  recorded in OPEN_ITEMS.md as an unrelated finding. (4) D1 F7
  (React app) is out of scope — `apps/r5-gui` is a frozen dev
  reference with no final gate; only the TS modules + HTML mirror
  were fixed, and the app's status is recorded in OPEN_ITEMS.md.
  (5) Product version is "0.11.4-rc.1" (`R5_PRODUCT_VERSION` plus
  its test/harness pins). (6) The two `--version` regexes in the
  build script accept an optional `-rc.N` suffix. (7) R1 uses the
  vendored `vendor/compromise-14.14.4.js`. (8) R3 introduces
  `R5_AMB_REPO` / `R5_PLAN_DOCS` with SKIP-unless-set and
  hard-fail-when-set-but-missing, and re-points `extract.test.ts`
  at the vendored shell. (9) TypeScript fixes the ONE production
  error; the 452 test-only errors are a separate recorded item.
- **Expectation changes (legitimate, recorded):** two, both with a
  demonstrated misclassification and a justification. (1)
  `review.validation.test.ts:471` bulkApproveSafe test: the expected
  skipped list moves from `['c:0','d:0','e:0']` to the full grid
  `['a:1','a:2','b:1','b:2','c:0','c:1','c:2','d:0','d:1','d:2',
  'e:0','e:1','e:2']` — the fixture has 1-answer fields against 3
  demo columns, and the old list encoded the array-driven behaviour
  D1 removes. (2) `scrape.test.ts:1103` cap test: "provides no lump
  sum in excess of $5,000" now expects `ambiguous` (was `missing`)
  per the D3 spec outcome 5 — a cap sentence goes to review, never
  N/A and never silently dropped. No test was weakened to reach
  green.
- **D3 ordering note:** in assembly, a conditional removal is
  emitted as `ambiguous` after declines and before naHits; a present
  value still wins; a conditional longest match never promotes a
  shorter unconditional match. Limit construction: "above" fires
  only with a threshold after it, so "as described above" does not
  fire (a tightening over the investigation's first draft).
- **A build-step accident, found and handled during this work:** an
  early `python3 scripts/build_single_file.py --help` (no --help
  flag exists) ran a default build in-repo and overwrote
  `r5-generator.html` with v0.11.3 labels. The build preserved every
  app-region hand edit (D1/D4 mirrors, D2 Help text — verified by
  grep after the run) and picked up the regenerated regions; the
  file was then replaced by the two official clean-copy builds
  below, so the accident left no trace in the shipped file. The
  script takes no `--out` flag — it always writes the repo HTML —
  so `verify_all.sh` never runs it; the BUILD section checks the
  shipped file's labels, size, and SHA only.
- **A production type error the D1 change introduced, found and
  fixed during this work:** the new `normalizeProvisionAnswers`
  code pushed to `placed.audit` three times, but `ProvisionAnswer.
  audit` is optional in the type, so strict mode errored
  (TS18048 ×3). Fixed by pushing through a local `audit` array
  that is always present. The production-only check is clean.

## Gates

| Gate | Result | Evidence |
|---|---|---|
| Unit tests | PASS | `npm test` 639 passed, 0 failed (613 at v0.11.3 + 26 new). |
| TypeScript (production) | PASS | `tsc --noEmit -p packages/module-1-r5/tsconfig.prod.json` 0 errors. Full `tsc --noEmit` reports 468 errors, all test-only across 13 test files (see the open item below). |
| Actuarial / extraction | PASS | `verify_actuarial.cjs` 104/104 TP, precision 1.000, recall 1.000, dates 67/67, citation text 104/104, 0 abstentions (31 fixtures). f01–f26 unchanged at 103 TP; f27 adds one present field (`cashOutDeferred` "Lump sum ≤$5,000"). Sample-plan recall unchanged: St. Rose 39/15/7/0, Blond 41/19/1/0. |
| E2E | PASS | `verify_e2e.cjs` 461/461; `verify_e2e_docx.py` 300/300. |
| Legacy import / contribution | PASS | `verify_legacy_import.cjs` 27/27. `verify_contribution.cjs` 65/65 (the pre-build run failed one check — productVersion still 0.11.3 in the unbuilt HTML — which the build fixed; the final run is 65/65). |
| Review mirror / final gate | PASS | `verify_review_mirror.cjs` 120/120. New gate-parity harness (`verify_gate_parity.cjs` + `gate_parity_ts.ts`) 7/7: TS and HTML `finalBlockers` agree key-for-key on the T6 (absent D4/D5), T7 (excess answers), and T9 (complete case) fixtures. |
| Rates | PASS | `verify_rates_roundtrip.cjs` 37/37; `verify_pdf_pages.cjs` 85/85. |
| Reconciliation | PASS | `verify_reconciliation_e2e.cjs` 77/77 on the built HTML. |
| Template fill / missing items | PASS | `verify_template_fill.cjs` 35/35 + docx 46/46; `verify_missing_items.cjs` 60/60 + docx 15/15. |
| Word placement | PASS (structural) | Placement counts 59/177/354/708, 2,157 docx checks, 0 failed. Block-boundary harness (`verify_placement_blocks.cjs` 9/9 + `verify_placement_blocks_docx.py` 1,432/1,432): D4–D6 in the second block, D7–D9 in the third, first column of every block full, "same" only inside a block, minor-amendment footnote in place, case number '01234567' kept with its leading zero in the .docx and in the `<case>R5.docx` filename. Actual Microsoft Word opening: OFFICE VERIFICATION REQUIRED. |
| Template | PASS (structural) | Shell SHA-256 `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee` verified by the shared vendor loader and by the template-fill, rates, and missing-items harnesses. Rates SHA-256 `cd57425a24a4ee57b9c86d6c600e3b32c7b3953835964c2d522a5c598082ce20`. |
| Review controls | PASS | No policy change in this round. Help text, README, and checklist now state the N/A rules as the code runs them (D2 E1–E12, E14, E15); the document-editor helper was already correct and is unchanged. No live browser was used — no browser test is claimed. |
| Offline test | PASS | The built HTML has 0 fetch (grep), 0 XMLHttpRequest, 0 `<script src`, 0 http src/href attributes, 0 http CSS urls. CSP meta `connect-src 'none'` preserved. Vendored compromise, shell, and rates files present in the repo. All harnesses run from local files only. |
| Accessibility | PASS | `scripts/verify_a11y.cjs` 10/10. |
| Single-HTML build | PASS | `r5-generator.html` 1,341,232 bytes, SHA-256 `fc047fe180352313561d23de20f09cecbdad814c9301603a571f0f02164d7fce`, byte-identical on two clean-copy rebuilds (built twice in node_modules-free copies, same SHA). 0 fetch, 0 external script/link, v0.11.4-rc.1 (`R5_PRODUCT_VERSION = '0.11.4-rc.1'`, footer + app header v0.11.4-rc.1, "What's new — v0.11.4-rc.1" body). |
| Clean-clone verification | PASS | Fresh copy with no node_modules (`~/workspace/r5-cleanclone-verify` — /tmp is a 512 MB tmpfs and a full install does not fit there): `npm ci` exit 0 (352 packages in 15 s), `npm test` 639/639, `bash scripts/verify_all.sh` RC PASS with 0 failures. Scrape + pipeline tests 184/184 with `node_modules/compromise` renamed away (R1 proof, clean copy only, restored after). |
| Performance report | PASS | `docs/PERFORMANCE_v0.11.4.md`: generation medians (run 2, alone) 1 doc 0.179 s, 3 docs 0.192 s, 6 docs 0.327 s, 12 docs 0.529 s, all faster than the references (0.282 / 0.301 / 0.448 / 0.731 s). Run 1 ran concurrently with the clean-clone gate and flagged slower numbers — shared-VM noise, recorded in the variance note below. Office browser timings: OFFICE VERIFICATION REQUIRED. |
| Office instructions | PASS | README.md status entry (v0.11.4-rc.1), Help region in the app ("What's new — v0.11.4-rc.1", D2 Help edits E10–E12), `docs/OFFICE_CHECKLIST.md` (D2 edits E6–E9). Office execution of the steps: OFFICE VERIFICATION REQUIRED. |
| Full gate script | PASS | `scripts/verify_all.sh` RC PASS, 0 failures, on the repo and on the clean clone. Optional 35 passed / 2 skipped / 0 failed (the 2 skips are the browser smoke test and the Word open test, both unavailable in this VM). |

## Run-to-run variance (timing)

The timing harness was run twice on the same final build. Run 1
flagged a regression on all four generation medians (1-doc 0.431 s,
3-doc 0.495 s, 6-doc 0.788 s, 12-doc 1.537 s vs references 0.282 /
0.301 / 0.448 / 0.731 s) — but run 1 ran while the clean-clone
`verify_all.sh` was running concurrently on the same shared VM, so
its numbers are loaded-VM numbers, not build numbers. Run 2, with
nothing else running, shows no regression on any set. No v0.11.4
change touches the generation path in a way that could slow it
(the repairs are in the scraper, the final gate, the rates check,
and the vendor loading), so run 1 is shared-VM noise, recorded here
rather than hidden. Generation medians (seconds):

| Set | Run 1 (loaded VM) | Run 2 (alone) | Reference |
|---|---:|---:|---:|
| 1 doc | 0.431 | 0.179 | 0.282 |
| 3 docs | 0.495 | 0.192 | 0.301 |
| 6 docs | 0.788 | 0.327 | 0.448 |
| 12 docs | 1.537 | 0.529 | 0.731 |

Run 2 is the recorded measurement in `docs/PERFORMANCE_v0.11.4.md`
(the harness writes the file by the built version,
`PERFORMANCE_v0.11.4-rc.1.md`; it was renamed to the release
version `PERFORMANCE_v0.11.4.md`).

## Open items carried forward

- Office test (Edge file:// load, DOCX in Word, final gate on a
  real case, office timings) — the only proof for the office.
- Merge registry.
- 4042 authorization date / UNGB as R5-side inputs — no R5 JSON
  field exists; design decision for Herick (do NOT add fields).
- Pre-existing local drift in the frozen `apps/r5-gui` reference
  files and `package-lock.json` /
  `packages/module-1-r5/package.json` vs the remote v0.10.0 blobs
  (NOT part of this release, NOT in the push list — needs a separate
  decision).
- `contribution.js` N/A-basis gap (D2 E13 not applied): every
  unrejected N/A maps to reviewed/fact with no basis check, so an
  unsupported N/A contributes as a clean fact. Owner decision
  needed (see OPEN_ITEMS.md).
- 468 test-only TypeScript errors across 13 test files (was 452
  across 12 at v0.11.3; +16 from the v0.11.4 test additions).
  Production files are clean. Fix direction: add the five missing
  `.d.ts` files, then fix the remaining errors file by file.
- The React dev app (`apps/r5-gui`) has no final gate and is not
  the office deliverable (D1 F7, out of scope).
