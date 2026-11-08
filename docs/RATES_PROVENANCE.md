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

## What is NOT built (and why)

No rates calculator is built into the app. The ATPBGC add-in is
Windows/Excel desktop software that reads rates and mortality from the
BCVATPBGC schema of the BCV Oracle database — it cannot run inside the
single HTML file (office constraint: `file://`, no server, no Node).
The rates must be calculated in Excel with the add-in (or in the
`pbgc-rates-r5-header-v1.1.2.xlsx` spreadsheet) and arrive in the app
with their provenance, or the rate cells read "CALCULATED — BCV add-in
function, provenance required" and no rate appears.
