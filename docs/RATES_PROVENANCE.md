# R5 header rates — BCV add-in provenance (CONFIRMED)

**Status: confirmed by the user 2026-11-08.** The mapping below is not a
candidate list. The source is the dedicated rates spreadsheet
**`pbgc-rates-r5-header-v1.1.2.xlsx`** (Drive ID
`1zNYooy2xfot0JKyTZDyXZmWLd7UpKSZ2`, modified 2026-10-29, 9,081 bytes;
local copy `~/workspace/pbgc_review/bcv/pbgc-rates-r5-header-v1.1.2.xlsx`,
sheets Inputs / Outputs). It requires the ATPBGC Excel Add-In.

**Not the helper file:** `Data Dictionary 1.10.xlsm` is NOT the rates
file — it only catalogues the add-in functions. Do not present it as the
source of the header rates.

## The mapping

| R5 header rate | BCV add-in call |
|---|---|
| PBGC lump-sum segments (1 / 2 / 3) | `PPALSRATE(lookupDate, stabilityPeriod, lookbackPeriod, planAnniv, segment)` — one call per segment (1, 2, 3) |
| PBGC annuity rates | `RATETIER("N", DOPT, "SEL" / "DUR" / "ULT")` — one call per tier |
| SPARR | `SPARR(TID, UNGB)` |

### Inputs

- **lookupDate** (lump-sum segments) = first day of the month following
  DOPT.
- **stabilityPeriod** = `"M"` (monthly — the standard).
- **lookbackPeriod** = `1` (month).
- **planAnniv** = plan anniversary as `MMDD`.
- **segment** = `1`, `2`, or `3`.
- **Annuity:** method `"N"`, date = DOPT, tier `"SEL"` (select),
  `"DUR"` (duration), or `"ULT"` (ultimate).
- **SPARR:** `TID` (termination identification date) and `UNGB`
  (unguaranteed benefits). TID is derived from the termination route:
  - **4041(c)** (standard termination) → last NOIT issuance date.
  - **4042** (PBGC-initiated) → NOD date; if no NOD date, the 4042
    authorization date.

## Where the inputs come from

The spreadsheet's source note (per plan-summary-rules 08/03/2023):

> "Plan Summary header source | TWG Memo / Trusteeship Agreement is
> the preferred source for DOPT, DOTR, BPD, NOD, NOIT and related
> cover-page items."

SPARR is also in Appendix H.1 of the OBA Operations Manual. The header
metadata itself (plan name/number, case number, actuary, auditor,
employer status, successor plan, plan assets, funding status) comes
from PBGC-generated documents about the plan — not from the plan
document. Candidate names the user suggested: `cms-screens`, TWG memo,
PIP. None was found in Drive by name (searched 2026-11-08); the user
cannot provide them until he is in the office. His dedicated OCR app's
JSON output is expected to contain them — see "Flexible JSON import"
in the README.

## How the app records provenance

`coverPage.rateProvenance` in `schema/r5.schema.json` accepts either a
single entry or an array of entries (one per rate group):

```json
{ "function": "PPALSRATE",
  "inputs": "lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=1",
  "appliesTo": "lumpSumSegments" }
```

- `function` must be exactly one of `PPALSRATE`, `RATETIER`, `SPARR`.
  Any other function name is a validation error — a typed rate, or a
  rate with an unrecognised function, is never accepted.
- `inputs` records the exact call inputs (the strings above).
- `appliesTo` is one of `lumpSumSegments`, `annuity`, `sparr`.
- The generated `.docx` prints one provenance line per entry, next to
  the rates table.

## What is NOT built (and why) — and what IS built instead

No rates calculator is built into the app, and none can be: the
ATPBGC add-in is Windows/Excel desktop software that reads rates and
mortality from the BCVATPBGC schema of the BCV Oracle database — it
cannot run inside the single HTML file (office constraint: `file://`,
no server, no Node). **The app cannot calculate the rates itself.
The rate values always come from Excel.**

What is built (v0.4.12) is the guided round-trip, in the Review step
under the header form ("PBGC rates — calculator round-trip"):

1. **Download the rates calculator (.xlsx).** The real
   `pbgc-rates-r5-header-v1.1.2.xlsx` is embedded in the HTML
   (base64, SHA-256 verified against the Drive copy on every build)
   and downloads **pre-filled** from the app's own data: DOPT → B4,
   stability `"M"` → B6, lookback `1` → B7, plan anniversary as MMDD
   (parsed from provision item 2; left blank with a note if it cannot
   be parsed) → B8, last NOIT date → B10, NOD date → B11. The
   termination type (4041(c) / 4042) can be picked in the app — it is
   not stored anywhere else — and then it is pre-filled into B9 too.
   The app also shows the derived lookup date, TID, TID source and
   TID status, using the sheet's own rules, so the user can see what
   Excel will derive before downloading.
2. **Open it in Excel** (where the ATPBGC add-in lives), type what is
   still missing — termination type if not picked, 4042 authorization
   date only if 4042 without a NOD, and UNGB (B16; SPARR stays blank
   without it) — save.
3. **Upload the filled calculator (.xlsx)** back. The app reads the
   Outputs sheet with its own ZIP reader and fills the header:
   lump-sum segments 1/2/3 (parsed from the "First Segment 0.69% for
   first 5 years" strings), annuity select/duration/ultimate (E3/E4),
   SPARR (B8), and records `rateProvenance` — PPALSRATE with
   `lookupDate, M, 1, MMDD, segment=N`; RATETIER with
   `N, DOPT, SEL/DUR/ULT`; SPARR with `TID, UNGB` — plus the TID
   used/source/status and the date the file was read. The generated
   `.docx` then shows the real rates in the rates table instead of
   the CALCULATED marker.
4. **Validation before anything is accepted** (refused with a plain
   message, never filled with blanks or stale numbers):
   - the Outputs cells must contain the add-in formulas (`<f>`
     elements with PPALSRATE / RATETIER / SPARR) — that is the
     provenance;
   - the cached values must be present — a file opened in Excel
     without the add-in has empty cells and is refused with "open
     this file in Excel with the ATPBGC add-in, save it, and upload
     it again";
   - TID Status (B13) must read OK before SPARR is accepted,
     otherwise SPARR stays blank with the reason shown;
   - the lookup date implied by the file must equal the first day of
     the month after the header DOPT — a mismatch is refused (the
     rates would be for the wrong month).
5. **Paste fallback** (secondary): "Paste the Outputs instead" takes
   the B3:B5 / E3:E4 / B8 lines, with a confirmation tick and a UNGB
   field. It cannot carry formula provenance, so its provenance note
   says "pasted from the calculator Outputs (file formulas not
   verified)" — and still records function + inputs + the TID /
   TID-status the user confirmed.

The pre-filled file is written by re-zipping the embedded workbook
(stored ZIP, no compression) with only the Inputs values replaced;
**all formulas are byte-identical to the original's** (verified in
the v0.4.12 build: 11 sheet-1 + 10 sheet-2 formulas, sheet-2 XML
unchanged) and the file opens in Excel/openpyxl with the dates as
real Excel dates and B8 as MMDD text.

Module: `packages/module-1-r5/src/ratesCalc.js` (+ `ratesCalc.test.ts`,
28 tests), wired into `r5-generator.html` via
`scripts/build_single_file.py` (ratesCalc region + embedded workbook
region, SHA-256 checked on every build). E2E harness:
`scripts/verify_rates_roundtrip.cjs` (34 checks, vm + python-docx).
