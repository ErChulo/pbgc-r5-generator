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

v0.1.0 — walking skeleton (2026-11-08, built and verified locally, not yet pushed).

What works: Vite + React + TypeScript GUI (`apps/r5-gui`, `npm run dev` /
`npm run build`), Storybook (`npm run storybook`, 5 component stories),
stepper Upload → Scrape → Review → Generate → Download with locked steps,
first-run welcome + guided tour + Help centre, synthetic Riverbend demo
case (3 documents, 61 items, 1 deliberately ambiguous item), review queue
with approve/edit/reject and a generate gate, JSON import validated against
`schema/r5.schema.json` with plain-language errors, downloadable scraper
prompt, Module 0 classification stub, and **real .docx generation** —
`packages/module-1-r5` builds a filled Plan Summary .docx (11-row header,
rates table, 78-row provisions table per block of ≤ 3 documents) with the
`docx` library; the generated file was opened with python-docx and checked
for plan name + number, case number, and provision values.

What does not work yet: see `OPEN_ITEMS.md` — the deterministic scraper is
a date-only stub, document text extraction is not built, no BCV add-in
function is called (rates are marked CALCULATED with provenance required),
the draft schema has one answer per provision (not per document), and the
latest-version check on the three shell copies is still open.

## Run it

```bash
npm install
npm run dev        # GUI on http://localhost:5173
npm run build      # production build of the GUI
npm test           # all workspace tests
npm run storybook  # component workbench on http://localhost:6006
```
