# R5 Generator — Performance report v0.10.0 (2026-11-15)

Measured with `node scripts/measure_timing.cjs` through the built HTML’s own code (Node v24.22.1, this VM). All times are in **seconds** and are median / minimum / maximum of repeated runs. **Computer time only — human review time is not included.** Node timings are relative, not absolute: the app runs the same code in the browser.

## How each stage is measured

- **File reading** — reading the input bytes from disk (`fs.readFileSync`).
- **Text extraction** — `R5Extract.extractFile` / `extractPdf` / `extractDocx` on those bytes.
- **Provision identification** — `R5Pipeline.identifyProvisions` (the deterministic scraper).
- **Summarization and normalization** — `R5Pipeline.buildRecord` per provision field (condition extraction + value normalization).
- **Amendment reconciliation** — `R5Pipeline.buildReconciliationInput` over the set’s records (the comparison keys the reconciliation layer consumes).
- **Citation verification** — `R5Pipeline.verifyCitations` over the records.
- **DOCX generation** — `R5.buildGeneratedDocx` on reviewed data (template fill of the shell).
- **Total computational time** — the whole sequence timed as one call (fixture sets); for the sample PDFs, the sum of the stage medians.

The harness times the separate module calls. It does not modify `pipeline.js` or `scrape.js`.

## Benchmark sets (actuarial fixtures, .txt input)

Sets of 1, 3, 6, and 12 documents, built from `tests/fixtures/fNN-*.txt` (fictional defined-benefit plans). Text input needs no extraction, so the extraction stage is 0.000 s for these sets and is measured on PDF/DOCX below.

### 1-document set — 4,104 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.192 | 0.146 | 0.480 |
| Summarization and normalization | 0.000 | 0.000 | 0.002 |
| Amendment reconciliation | 0.000 | 0.000 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.267 | 0.226 | 0.279 |
| **Total computational time** | 0.426 | 0.372 | 0.476 |

### 3-document set — 9,347 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.027 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.379 | 0.306 | 0.437 |
| Summarization and normalization | 0.001 | 0.001 | 0.001 |
| Amendment reconciliation | 0.001 | 0.001 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.275 | 0.239 | 0.317 |
| **Total computational time** | 0.713 | 0.617 | 0.914 |

### 6-document set — 12,568 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.471 | 0.379 | 0.742 |
| Summarization and normalization | 0.001 | 0.001 | 0.037 |
| Amendment reconciliation | 0.001 | 0.001 | 0.027 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.415 | 0.398 | 0.683 |
| **Total computational time** | 0.955 | 0.949 | 1.050 |

### 12-document set — 16,861 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.563 | 0.468 | 0.965 |
| Summarization and normalization | 0.002 | 0.002 | 0.003 |
| Amendment reconciliation | 0.002 | 0.002 | 0.003 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.756 | 0.652 | 1.220 |
| **Total computational time** | 1.484 | 1.360 | 1.591 |

## Sample plans (real PDF extraction)

### St. Rose — 139,466 chars, 71 pages

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.005 | 0.004 | 0.033 |
| PDF text extraction | 1.101 | 1.002 | 1.135 |
| Provision identification | 5.103 | 5.011 | 5.803 |
| Summarization and normalization | 0.001 | 0.001 | 0.030 |
| Amendment reconciliation | 0.000 | 0.000 | 0.000 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.880 | 0.756 | 1.005 |
| **Total computational time (sum of medians)** | 7.089 | 6.775 | 8.006 |

### Blond — 244,264 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.002 | 0.000 | 0.051 |
| PDF text extraction | 1.152 | 1.082 | 1.325 |
| Provision identification | 7.766 | 6.236 | 9.344 |
| Summarization and normalization | 0.001 | 0.001 | 0.001 |
| Amendment reconciliation | 0.000 | 0.000 | 0.031 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.856 | 0.798 | 0.898 |
| **Total computational time (sum of medians)** | 9.778 | 8.118 | 11.652 |

## DOCX extraction

Test .docx (4 paragraphs, 384 chars extracted): file reading median 0.000 s, extraction median 0.000 s (min 0.000 s, max 0.001 s).

## Demo case

Demo generation (JSON input, 3 documents): median 0.278 s (runs 0.393, 0.265, 0.278, 0.277, 0.293 s).

## Reference measurements — Word generation

Previous independent Word-generation measurements (reference, not limits): 1 doc 0.282 s; 3 docs 0.301 s; 6 docs 0.448 s; 12 docs 0.731 s.

| Doc count | This run, generation median (s) | Reference (s) | Difference |
|---:|---:|---:|---:|
| 1 | 0.267 | 0.282 | -0.015 s (-5.4%) |
| 3 | 0.275 | 0.301 | -0.026 s (-8.5%) |
| 6 | 0.415 | 0.448 | -0.033 s (-7.3%) |
| 12 | 0.756 | 0.731 | +0.025 s (3.4%) |

No generation median exceeds its reference by more than 0.050 s. No regression against the reference measurements.

### Run-to-run variance (shared VM)

12-doc generation medians across nine harness runs of the identical v0.10.0 build ranged 0.537–0.803 s (0.537, 0.574, 0.737, 0.756, 0.763, 0.772, 0.797, 0.802, 0.803). One run measured 0.802 s (+0.071 s vs reference) and was flagged REGRESSION by that run; the other eight were within the 0.050 s tolerance. The spread exceeds any difference from v0.9.0, and no v0.10.0 change touches the DOCX generation path (template fill unchanged). This is shared-VM measurement noise, not a code regression.

## Office browser — OFFICE VERIFICATION REQUIRED

The office browser (Edge, file://, office workstation) is **not measurable here**. These Node numbers are relative, not absolute. To verify in the office:

1. Open `r5-generator.html` in Edge from the office workstation.
2. Press **Try the demo**, review, and generate. Note the wall-clock time for each step (upload, scrape, review, generate, download).
3. Repeat with a real case (fictional documents first, then a permitted real case).
4. Record the times and the document/page counts in `docs/OFFICE_CHECKLIST.md` step 15.
5. The Download step shows the run time per stage when the run records it (`state.performance`); a run that records nothing says so.

## What is not measured

- Human review time (reading provisions, checking citations, approving items).
- Microsoft Word opening time for the generated .docx (office test).
- The office workstation hardware (these numbers are from this VM).
