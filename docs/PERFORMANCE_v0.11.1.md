# R5 Generator — Performance report v0.11.1 (2026-11-16)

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
| Provision identification | 0.293 | 0.229 | 0.613 |
| Summarization and normalization | 0.000 | 0.000 | 0.002 |
| Amendment reconciliation | 0.000 | 0.000 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.290 | 0.247 | 0.324 |
| **Total computational time** | 0.563 | 0.439 | 0.703 |

### 3-document set — 9,347 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.424 | 0.293 | 0.542 |
| Summarization and normalization | 0.001 | 0.001 | 0.023 |
| Amendment reconciliation | 0.001 | 0.001 | 0.002 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.375 | 0.328 | 0.482 |
| **Total computational time** | 0.878 | 0.664 | 1.052 |

### 6-document set — 12,568 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.928 | 0.621 | 1.300 |
| Summarization and normalization | 0.001 | 0.001 | 0.005 |
| Amendment reconciliation | 0.001 | 0.001 | 0.002 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.588 | 0.512 | 1.223 |
| **Total computational time** | 1.099 | 0.946 | 1.231 |

### 12-document set — 16,861 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.031 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.749 | 0.529 | 1.128 |
| Summarization and normalization | 0.002 | 0.002 | 0.005 |
| Amendment reconciliation | 0.002 | 0.002 | 0.003 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.830 | 0.519 | 1.050 |
| **Total computational time** | 1.585 | 0.989 | 2.003 |

## Sample plans (real PDF extraction)

### St. Rose — 139,466 chars, 71 pages

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.008 | 0.004 | 0.055 |
| PDF text extraction | 2.001 | 1.804 | 2.579 |
| Provision identification | 7.198 | 5.190 | 9.181 |
| Summarization and normalization | 0.001 | 0.001 | 0.002 |
| Amendment reconciliation | 0.000 | 0.000 | 0.000 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 1.154 | 0.985 | 1.408 |
| **Total computational time (sum of medians)** | 10.361 | 7.983 | 13.225 |

### Blond — 244,264 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.001 | 0.000 | 0.045 |
| PDF text extraction | 1.349 | 1.207 | 1.450 |
| Provision identification | 10.372 | 7.291 | 11.850 |
| Summarization and normalization | 0.001 | 0.001 | 0.001 |
| Amendment reconciliation | 0.000 | 0.000 | 0.000 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 1.827 | 1.561 | 2.906 |
| **Total computational time (sum of medians)** | 13.549 | 10.060 | 16.254 |

## DOCX extraction

Test .docx (4 paragraphs, 384 chars extracted): file reading median 0.000 s, extraction median 0.000 s (min 0.000 s, max 0.001 s).

## Demo case

Demo generation (JSON input, 3 documents): median 0.382 s (runs 0.596, 0.416, 0.379, 0.331, 0.382 s).

## Reference measurements — Word generation

Previous independent Word-generation measurements (reference, not limits): 1 doc 0.282 s; 3 docs 0.301 s; 6 docs 0.448 s; 12 docs 0.731 s.

| Doc count | This run, generation median (s) | Reference (s) | Difference |
|---:|---:|---:|---:|
| 1 | 0.290 | 0.282 | +0.008 s (3.0%) |
| 3 | 0.375 | 0.301 | +0.074 s (24.6%) |
| 6 | 0.588 | 0.448 | +0.140 s (31.2%) |
| 12 | 0.830 | 0.731 | +0.099 s (13.6%) |

**Regression found:** 3-doc generation 0.375 s vs reference 0.301 s; 6-doc generation 0.588 s vs reference 0.448 s; 12-doc generation 0.830 s vs reference 0.731 s. Cause: shared-VM measurement noise, not a code regression — a second run of the identical build gave 12-doc 0.830 s (first run: 1.131 s) and 6-doc 0.588 s (first run: 0.304 s); the 6-doc median nearly doubled while the 12-doc median fell by 27% between runs with no code change, and within-run ranges are wide (12-doc DOCX generation min 0.519 s, max 1.050 s; provision identification min 0.529 s, max 1.128 s). No v0.11.1 change touches the measured path: `buildGeneratedDocx` calls only `R5TemplateFill.fillTemplate` plus base64 decode and cell formatters, and `templateFill.js` is unchanged. Same pattern as v0.10.0 (12-doc medians 0.537–0.803 s across 9 runs of one build).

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
