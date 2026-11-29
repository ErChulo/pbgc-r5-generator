# R5 Generator — Performance report v0.11.4-rc.1 (2026-11-29)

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
| Provision identification | 0.170 | 0.128 | 0.322 |
| Summarization and normalization | 0.001 | 0.000 | 0.002 |
| Amendment reconciliation | 0.000 | 0.000 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.179 | 0.172 | 0.192 |
| **Total computational time** | 0.292 | 0.284 | 0.349 |

### 3-document set — 9,347 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.255 | 0.245 | 0.328 |
| Summarization and normalization | 0.001 | 0.001 | 0.001 |
| Amendment reconciliation | 0.001 | 0.001 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.192 | 0.175 | 0.250 |
| **Total computational time** | 0.450 | 0.443 | 0.501 |

### 6-document set — 12,568 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.333 | 0.325 | 0.403 |
| Summarization and normalization | 0.001 | 0.001 | 0.002 |
| Amendment reconciliation | 0.001 | 0.001 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.327 | 0.282 | 0.454 |
| **Total computational time** | 0.644 | 0.637 | 0.734 |

### 12-document set — 16,861 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.430 | 0.410 | 0.561 |
| Summarization and normalization | 0.002 | 0.002 | 0.003 |
| Amendment reconciliation | 0.003 | 0.002 | 0.004 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.529 | 0.510 | 0.547 |
| **Total computational time** | 0.996 | 0.958 | 1.100 |

## Sample plans (real PDF extraction)

### St. Rose — 139,466 chars, 71 pages

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.012 | 0.005 | 0.046 |
| PDF text extraction | 0.758 | 0.713 | 0.846 |
| Provision identification | 3.608 | 3.471 | 4.134 |
| Summarization and normalization | 0.001 | 0.001 | 0.004 |
| Amendment reconciliation | 0.000 | 0.000 | 0.002 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.588 | 0.544 | 2.180 |
| **Total computational time (sum of medians)** | 4.968 | 4.734 | 7.213 |

### Blond — 244,264 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.019 |
| PDF text extraction | 0.813 | 0.784 | 0.915 |
| Provision identification | 6.423 | 6.213 | 6.639 |
| Summarization and normalization | 0.001 | 0.001 | 0.001 |
| Amendment reconciliation | 0.000 | 0.000 | 0.000 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.561 | 0.553 | 0.579 |
| **Total computational time (sum of medians)** | 7.798 | 7.552 | 8.153 |

## DOCX extraction

Test .docx (4 paragraphs, 384 chars extracted): file reading median 0.000 s, extraction median 0.000 s (min 0.000 s, max 0.001 s).

## Demo case

Demo generation (JSON input, 3 documents): median 0.225 s (runs 0.264, 0.214, 0.225, 0.262, 0.212 s).

## Reference measurements — Word generation

Previous independent Word-generation measurements (reference, not limits): 1 doc 0.282 s; 3 docs 0.301 s; 6 docs 0.448 s; 12 docs 0.731 s.

| Doc count | This run, generation median (s) | Reference (s) | Difference |
|---:|---:|---:|---:|
| 1 | 0.179 | 0.282 | -0.103 s (-36.6%) |
| 3 | 0.192 | 0.301 | -0.109 s (-36.1%) |
| 6 | 0.327 | 0.448 | -0.121 s (-27.1%) |
| 12 | 0.529 | 0.731 | -0.202 s (-27.7%) |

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
