# R5 Generator — Onboarding, guided tour, and step-by-step help

## Why this exists

A new user — and even an experienced actuary returning after time away —
can get lost in this app. The R5 workflow has several stages, each with
its own screen, and a wrong turn (e.g. generating before approving the
JSON) produces a wrong work product. So the app must show the user
around, not leave them to discover it.

This is a design requirement, not a nice-to-have. It is built with the
PBGC Design System v1.1.0 draft (Helvetica Neue / Arial, PBGC Blue
#002D72, focus ring #004B8D, 44×44px touch targets, 3px focus outline,
Section 508 / WCAG 2.2 AA target).

## 1. First-run welcome (shown once, skippable, re-openable)

When the app opens for the first time, show a short welcome screen:

- What the app does, in one sentence: "Turn plan documents into a
  filled R5 Plan Summary Word document."
- The five steps, with a picture of each: Upload → Scrape → Review →
  Generate → Download.
- A "Take the 2-minute tour" button and a "Skip, I'll explore" button.
- A "Show this again" link in Help, so a returning user can re-run it.

## 2. Guided tour (in-app, step by step)

A guided tour that highlights each part of the screen in turn, with a
short card explaining it and a Next / Back / End tour control. It must
be skippable at any point, and it must never block the user from doing
real work.

Tour stops, in order:

1. **Upload documents** — where plan documents, amendments, and
   restatements go. What formats are accepted. That the documents are
   classified first (Module 0).
2. **Scraper** — the three ways to get JSON: the app's own deterministic
   scraper, "Download scraper prompt" to use an LLM and feed the JSON
   back in, or import a JSON payload from your OCR app (Step 2 → pick
   the source type, paste or upload the JSON — keys are matched by
   name, unmapped keys are listed in Review to map or ignore).
3. **Review queue** — the 61 items, each with status (present / N/A /
   missing / ambiguous), citation, and audit. Approve, edit, or reject
   each one. Nothing generates until every item is approved or marked N/A.
4. **Header and rates** — plan name + plan number in the header, and
   that PBGC rates are Calculated by BCV add-in functions, not typed.
5. **Generate** — the button that fills the actual Plan Summary shell.
   It is disabled, with a reason shown, until the review is complete.
6. **Download** — the finished R5 Word document, plus the audit log.

## 3. Step-by-step workflow wizard

The main screen is a stepper, always visible at the top, showing where
the user is and what comes next:

```
1 Upload  →  2 Scrape  →  3 Review  →  4 Generate  →  5 Download
   ✓ done      ✓ done      ● you are here     ○ locked      ○ locked
```

- A step is locked until the previous step is complete, and the lock
  says why ("3 items still need review").
- The user can go back to any completed step.
- Each step screen starts with one line: what this step does, and what
  "done" looks like.

## 4. Contextual help, everywhere

- A **?** button on every screen and every complex field, opening a
  short explanation in plain language — no jargon, no assumption the
  user knows the acronym (DOPT, BPD, SPARR are spelled out on first use).
- Example values shown in empty fields (e.g. case number "12345600").
- Error messages that say what is wrong *and* what to do next
  ("Item 19 has no citation. Add the document, page, and section, or
  mark it missing."), never just "Invalid input".

## 5. Feature showcase / Help centre

A Help screen, reachable from the top bar at all times, with:

- The 2-minute tour (re-runnable).
- Short step-by-step guides, one per task: "Upload your first plan
  document", "Use the scraper prompt with an LLM", "Import an OCR-app
  JSON payload", "Review the 61 items", "Generate your first R5".
- A glossary: R5, DOPT, BPD, DOTR, NOD, NOIT, SPARR, BCV, PA_AMB,
  TWG Memo, Trusteeship Agreement, OCR payload.
- "What's new" notes when a feature is added, so a returning user is
  not surprised.

## 6. Synthetic demo case

The app ships with a small synthetic plan (invented Riverbend-style
documents, no real case data) and a "Try the demo" button. A new user
can run the whole workflow end to end on the demo in minutes, without
uploading anything, and see a finished R5 before they touch a real
document.

## Rules

- Help is never a modal that traps the user. Every tour, guide, and
  welcome screen can be closed, skipped, and re-opened.
- Help text is written for a first-time user, in plain language.
- No step is hidden: if a feature exists, it is in the tour, the
  stepper, or the Help centre — never only in a menu the user has to
  find by accident.
- Accessibility: the tour and guides must work with keyboard only and
  with a screen reader, per the PBGC Design System.
