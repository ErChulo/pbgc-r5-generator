# PBGC R5 Generator

Generator of the actual R5 work product — the Plan Summary — for PBGC
terminated-plan casework.

## What it does

1. **Scraper → JSON.** Plan documents, amendments, and restatements are
   scraped (with human review) into JSON per `schema/r5.schema.json` —
   the 61 items from `r5-items.txt`, guided by `plan-summary-rules.txt`
   (08/03/2023).
2. **GUI generator → Word document.** Approved JSON is fed into a GUI app
   that fills the actual Plan Summary shell (`Plan Summary Shell.docx`)
   and outputs a finished R5 Word document.

## Rules the generator must follow

- **Three-column rule:** only three document columns are allowed in the
  shell's provisions table. Documents 4–6 go in a repeated provisions
  block underneath the first three, with the same row labels, then 7–9,
  and so on.
- **Header:** both the plan name AND the plan number go in the header's
  Plan Name cell (the shell has no separate Plan Number row).
- **PBGC rates:** header rates are **Calculated** using BCV add-in
  functions, with provenance — never a typed rate without it.
- **No LLM in the calculation / generation path.** The generator is
  deterministic. Human approval is a gate. An audit log is mandatory.
- **Synthetic data only** for development. No live case data, no
  participant-level census rows.

## Design

The UI is built with the PBGC Design System
(`ErChulo/pbgc-design-system`, `docs/DESIGN.md` v1.0.0 RC) — see
`docs/PBGC_DESIGN_SYSTEM_DESIGN.md` and `docs/tailwind.config.js` in this
repo. React + Vite + Tailwind CSS, with a Storybook workbench for the UI
components. Do not invent a design; if the design system is missing a
component or token the R5 generator needs, propose the update to the
design system — do not change it unilaterally.

## Status

Work in progress. Module 1 of the CaseWorkbench rebuild, module by module
from the beginning of the deliverables arrow, oriented toward R1 as the
final work product. First files in this repo: the R5 JSON schema and the
design-system reference. The GUI generator is not built yet.
