# R5 Generator — Performance report v0.9.0 (2026-11-15)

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
| Provision identification | 0.122 | 0.119 | 0.285 |
| Summarization and normalization | 0.000 | 0.000 | 0.002 |
| Amendment reconciliation | 0.000 | 0.000 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.175 | 0.169 | 0.289 |
| **Total computational time** | 0.292 | 0.287 | 0.347 |

### 3-document set — 9,347 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.245 | 0.240 | 0.263 |
| Summarization and normalization | 0.001 | 0.001 | 0.001 |
| Amendment reconciliation | 0.001 | 0.001 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.181 | 0.175 | 0.207 |
| **Total computational time** | 0.462 | 0.434 | 0.561 |

### 6-document set — 12,568 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.002 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.320 | 0.315 | 0.368 |
| Summarization and normalization | 0.001 | 0.001 | 0.002 |
| Amendment reconciliation | 0.001 | 0.001 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.295 | 0.286 | 0.349 |
| **Total computational time** | 0.653 | 0.629 | 0.919 |

### 12-document set — 16,861 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.407 | 0.400 | 0.421 |
| Summarization and normalization | 0.002 | 0.002 | 0.004 |
| Amendment reconciliation | 0.002 | 0.002 | 0.003 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.517 | 0.509 | 0.549 |
| **Total computational time** | 0.989 | 0.953 | 1.915 |

## Sample plans (real PDF extraction)

### St. Rose — 139,466 chars, 71 pages

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.004 | 0.004 | 0.029 |
| PDF text extraction | 0.700 | 0.690 | 0.744 |
| Provision identification | 3.408 | 3.384 | 3.586 |
| Summarization and normalization | 0.001 | 0.001 | 0.006 |
| Amendment reconciliation | 0.000 | 0.000 | 0.000 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.646 | 0.570 | 1.609 |
| **Total computational time (sum of medians)** | 4.759 | 4.649 | 5.974 |

### Blond — 244,264 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.002 | 0.002 | 0.019 |
| PDF text extraction | 0.771 | 0.763 | 0.819 |
| Provision identification | 6.034 | 5.948 | 6.298 |
| Summarization and normalization | 0.001 | 0.001 | 0.001 |
| Amendment reconciliation | 0.000 | 0.000 | 0.000 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.663 | 0.600 | 1.735 |
| **Total computational time (sum of medians)** | 7.472 | 7.314 | 8.872 |

## DOCX extraction

Test .docx (4 paragraphs, 384 chars extracted): file reading median 0.000 s, extraction median 0.000 s (min 0.000 s, max 0.001 s).

## Demo case

Demo generation (JSON input, 3 documents): median 0.197 s (runs 0.239, 0.197, 0.218, 0.193, 0.189 s).

## Reference measurements — Word generation

Previous independent Word-generation measurements (reference, not limits): 1 doc 0.282 s; 3 docs 0.301 s; 6 docs 0.448 s; 12 docs 0.731 s.

| Doc count | This run, generation median (s) | Reference (s) | Difference |
|---:|---:|---:|---:|
| 1 | 0.175 | 0.282 | -0.107 s (-37.9%) |
| 3 | 0.181 | 0.301 | -0.120 s (-39.8%) |
| 6 | 0.295 | 0.448 | -0.153 s (-34.0%) |
| 12 | 0.517 | 0.731 | -0.214 s (-29.2%) |

No generation median exceeds its reference by more than 0.050 s. No regression against the reference measurements.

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
