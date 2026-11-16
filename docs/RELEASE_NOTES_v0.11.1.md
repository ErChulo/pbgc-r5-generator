# R5 Generator — Release notes v0.11.1 (2026-11-16)

Real-case verification gaps G1–G3, from the read-only audit of v0.11.0.
Not pushed — the user has not said to push yet.

## What changed

**G1 — output filename.** The `.docx` is now named `<case>R5.docx`,
the closeout standard (was `Plan-Summary-<case>.docx`). Both paths:
draft and final. With no case number yet, the fallback is
`draftR5.docx`.

**G2 — case-number format checked.** ALL.CASE is exactly 8 digits,
text with leading zeros (BCV Data Dictionary). A mistyped number is
now refused at JSON import (schema pattern `^[0-9]{8}$`, schema
v1.6.1 — a validation tightening, no shape change) and blocked by the
header gate and the final gate ("Case number must be 8 digits.").
The header form trims stray spaces at the one place it writes the
value and says "8 digits" next to the field. The HTML import
validator got the same check as the schema (its own mirror of the
rule). The flexible import is unchanged: a partial OCR-app payload
without a case number still warns and lets you fill it in Review.

**G3 — OCR first, documented.** No OCR was added to the app — a
scanned image-only PDF returns nearly no text by design. The
OCR-first step is now in the README (Document text extraction) and
the office checklist (steps 6, 13, 14, "What this app does not do"):
OCR the scan first with bulk-ocr-studio, then upload the text or
JSON it produces; or paste the text; or use the scraper prompt with
Copilot.

## Verification (all re-run on the final build)

- `npm test`: **590 passed, 0 failed** (583 at v0.11.0 + 7 new).
- Actuarial suite: **103/103**, precision 1.000, recall 1.000,
  dates 57/57, citation text 103/103, 0 abstentions.
- E2E: **461/461** (453 + 8 new G1/G2 checks through the real
  workflow: mistyped number names the header gate, blocks Generate
  and the final gate, fixed number produces `98765400R5.docx`);
  E2E docx **300/300**.
- Review mirror 109/109; PDF pages 85/85; reconciliation 77/77;
  template fill 35/35 + 46/46 docx; missing items 60/60 + 15/15
  docx; rates 37/37; contribution 65/65.
- Placement counts 59/177/354/708, 0 failures, 2,156 docx checks.
- Accessibility 10/10. Recall St. Rose 39/15/7/0, Blond 41/19/1/0.
- Build byte-identical on rebuild from a clean copy (SHA-256
  `00085da0331e586f20438bf8db1d35f4990bef36b6b01ee97579dee85f574ae5`,
  1,306,629 bytes, 0 `fetch(`, 0 `Plan-Summary-`, 0 fake dates,
  CSP `connect-src 'none'`, v0.11.1).
- Timing: 12-doc DOCX generation medians 1.131 s and 0.830 s on two
  runs of the identical build (6-doc 0.304 s and 0.588 s) —
  shared-VM measurement noise, not a regression; no v0.11.1 change
  touches the generation path (`buildGeneratedDocx` calls only the
  template fill). Full detail: `docs/PERFORMANCE_v0.11.1.md`.

## Release classification

OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE
VERIFICATION REQUIRED. No production readiness declared. Office test
still pending: Edge file:// load, DOCX in Word, final gate on a real
case, office timings.

## Still open (not in this release)

- Office test (Edge file://, Word, office timings).
- Merge registry / source registry not built.
- SPARR-invalidation scope question.
- Early-service rendering differs by section.
- Pre-existing local drift in the frozen `apps/r5-gui` reference
  files and `package-lock.json` /
  `packages/module-1-r5/package.json` vs the remote v0.10.0 blobs
  (needs a separate decision; not in the push list).
