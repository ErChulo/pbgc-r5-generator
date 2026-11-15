# R5 Generator — Performance report v0.11.0 (2026-11-15)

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
| Provision identification | 0.124 | 0.118 | 0.291 |
| Summarization and normalization | 0.000 | 0.000 | 0.002 |
| Amendment reconciliation | 0.001 | 0.001 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.170 | 0.164 | 0.244 |
| **Total computational time** | 0.276 | 0.270 | 0.339 |

### 3-document set — 9,347 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.235 | 0.230 | 0.250 |
| Summarization and normalization | 0.001 | 0.001 | 0.001 |
| Amendment reconciliation | 0.001 | 0.001 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.181 | 0.175 | 0.210 |
| **Total computational time** | 0.421 | 0.415 | 0.467 |

### 6-document set — 12,568 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.310 | 0.300 | 0.369 |
| Summarization and normalization | 0.001 | 0.001 | 0.002 |
| Amendment reconciliation | 0.001 | 0.001 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.290 | 0.282 | 0.575 |
| **Total computational time** | 0.629 | 0.620 | 0.706 |

### 12-document set — 16,861 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.418 | 0.405 | 0.443 |
| Summarization and normalization | 0.002 | 0.002 | 0.003 |
| Amendment reconciliation | 0.002 | 0.002 | 0.019 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.513 | 0.490 | 0.545 |
| **Total computational time** | 0.953 | 0.929 | 0.971 |

## Sample plans (real PDF extraction)

### St. Rose — 139,466 chars, 71 pages

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.007 | 0.004 | 0.041 |
| PDF text extraction | 0.732 | 0.691 | 1.599 |
| Provision identification | 3.436 | 3.346 | 3.563 |
| Summarization and normalization | 0.001 | 0.001 | 0.002 |
| Amendment reconciliation | 0.000 | 0.000 | 0.000 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.524 | 0.513 | 2.407 |
| **Total computational time (sum of medians)** | 4.700 | 4.556 | 7.611 |

### Blond — 244,264 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.002 | 0.002 | 0.021 |
| PDF text extraction | 0.779 | 0.773 | 0.816 |
| Provision identification | 6.032 | 5.939 | 6.254 |
| Summarization and normalization | 0.001 | 0.001 | 0.001 |
| Amendment reconciliation | 0.000 | 0.000 | 0.000 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.577 | 0.562 | 0.624 |
| **Total computational time (sum of medians)** | 7.391 | 7.277 | 7.715 |

## DOCX extraction

Test .docx (4 paragraphs, 384 chars extracted): file reading median 0.000 s, extraction median 0.000 s (min 0.000 s, max 0.001 s).

## Demo case

Demo generation (JSON input, 3 documents): median 0.199 s (runs 0.232, 0.199, 0.219, 0.194, 0.199 s).

## Reference measurements — Word generation

Previous independent Word-generation measurements (reference, not limits): 1 doc 0.282 s; 3 docs 0.301 s; 6 docs 0.448 s; 12 docs 0.731 s.

| Doc count | This run, generation median (s) | Reference (s) | Difference |
|---:|---:|---:|---:|
| 1 | 0.170 | 0.282 | -0.112 s (-39.8%) |
| 3 | 0.181 | 0.301 | -0.120 s (-39.8%) |
| 6 | 0.290 | 0.448 | -0.158 s (-35.4%) |
| 12 | 0.513 | 0.731 | -0.218 s (-29.8%) |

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
