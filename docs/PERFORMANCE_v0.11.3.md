# R5 Generator — Performance report v0.11.3 (2026-11-21)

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
| Provision identification | 0.129 | 0.121 | 0.326 |
| Summarization and normalization | 0.000 | 0.000 | 0.004 |
| Amendment reconciliation | 0.000 | 0.000 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.178 | 0.169 | 0.252 |
| **Total computational time** | 0.297 | 0.278 | 0.389 |

### 3-document set — 9,347 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.234 | 0.231 | 0.242 |
| Summarization and normalization | 0.001 | 0.001 | 0.001 |
| Amendment reconciliation | 0.001 | 0.001 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.184 | 0.178 | 0.251 |
| **Total computational time** | 0.425 | 0.418 | 0.459 |

### 6-document set — 12,568 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.313 | 0.305 | 0.345 |
| Summarization and normalization | 0.001 | 0.001 | 0.002 |
| Amendment reconciliation | 0.001 | 0.001 | 0.001 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.290 | 0.280 | 0.336 |
| **Total computational time** | 0.650 | 0.631 | 0.678 |

### 12-document set — 16,861 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.000 | 0.000 | 0.000 |
| Text extraction (.txt — none) | 0.000 | 0.000 | 0.000 |
| Provision identification | 0.441 | 0.421 | 0.512 |
| Summarization and normalization | 0.002 | 0.002 | 0.003 |
| Amendment reconciliation | 0.002 | 0.002 | 0.002 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.532 | 0.517 | 0.571 |
| **Total computational time** | 0.979 | 0.950 | 1.134 |

## Sample plans (real PDF extraction)

### St. Rose — 139,466 chars, 71 pages

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.004 | 0.004 | 0.046 |
| PDF text extraction | 0.721 | 0.706 | 0.775 |
| Provision identification | 3.564 | 3.448 | 3.665 |
| Summarization and normalization | 0.001 | 0.001 | 0.002 |
| Amendment reconciliation | 0.000 | 0.000 | 0.000 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.600 | 0.576 | 2.300 |
| **Total computational time (sum of medians)** | 4.890 | 4.735 | 6.787 |

### Blond — 244,264 chars

| Stage | Median (s) | Min (s) | Max (s) |
|---|---:|---:|---:|
| File reading | 0.001 | 0.000 | 0.052 |
| PDF text extraction | 0.793 | 0.771 | 0.854 |
| Provision identification | 6.212 | 6.144 | 6.338 |
| Summarization and normalization | 0.001 | 0.001 | 0.001 |
| Amendment reconciliation | 0.000 | 0.000 | 0.000 |
| Citation verification | 0.000 | 0.000 | 0.000 |
| DOCX generation | 0.559 | 0.546 | 0.597 |
| **Total computational time (sum of medians)** | 7.567 | 7.462 | 7.843 |

## DOCX extraction

Test .docx (4 paragraphs, 384 chars extracted): file reading median 0.000 s, extraction median 0.000 s (min 0.000 s, max 0.001 s).

## Demo case

Demo generation (JSON input, 3 documents): median 0.203 s (runs 0.259, 0.213, 0.196, 0.203, 0.203 s).

## Reference measurements — Word generation

Previous independent Word-generation measurements (reference, not limits): 1 doc 0.282 s; 3 docs 0.301 s; 6 docs 0.448 s; 12 docs 0.731 s.

| Doc count | This run, generation median (s) | Reference (s) | Difference |
|---:|---:|---:|---:|
| 1 | 0.178 | 0.282 | -0.104 s (-36.9%) |
| 3 | 0.184 | 0.301 | -0.117 s (-38.9%) |
| 6 | 0.290 | 0.448 | -0.158 s (-35.2%) |
| 12 | 0.532 | 0.731 | -0.199 s (-27.2%) |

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
