# R5 Generator — Office checklist (v0.11.1)

Print this sheet. Tick each step as you do it. Write the result.
Use it for the first office test of one case.

Case number: ____________________ Plan name: ____________________

Date: ____________________ Tested by: ____________________

File used: `r5-generator.html` (version __________)

## The 15 steps

- [ ] **1. Open the GitHub repository.**
  Result: ____________________
- [ ] **2. Download the raw `r5-generator.html` file.**
  Result: ____________________
- [ ] **3. Confirm the downloaded file has the `.html` extension.**
  Result: ____________________
- [ ] **4. Double-click the file in Windows 11.**
  Result: ____________________
- [ ] **5. Test with the fictional demo.**
  Press **Try the demo**. No upload needed. The demo plan is invented.
  Result: ____________________
- [ ] **6. Import fictional plan documents.**
  Upload `.docx` / `.pdf` / `.txt` / `.md` files, or paste text.
  A scanned image-only PDF has no text layer: OCR it first with
  bulk-ocr-studio, then upload the text or JSON it produces — the
  app cannot read a scan.
  Result: ____________________
- [ ] **7. Confirm document dates and chronological order.**
  Check each document's effective date and adoption date.
  The oldest document is column D1. The order must match the dates.
  Result: ____________________
- [ ] **8. Run extraction.**
  Press **Run deterministic scraper**. Check the counts:
  present ______ / N/A ______ / ambiguous ______ / missing ______.
  Result: ____________________
- [ ] **9. Review every material provision and source citation.**
  Check each value against its citation (document, section, page,
  supporting text). Do not approve a value you did not check.
  Check each PDF citation carries a real page: a one-page PDF cites
  page 1, and a scan PDF cites no page until you verify it (the
  final gate blocks an unverified PDF page). Check each document's
  type in the document editor and correct it if the classifier got
  it wrong — a minor amendment belongs in a footnote, not a column.
  For each document, tick **I read this document in full** in the
  document editor (Review step). An N/A that rests on a document
  search cannot reach final until you confirm you read that
  document in full. An N/A needs a documented basis. A quoted
  sentence from the source is a basis. It needs no read-in-full
  tick. A search is a basis only for a full plan document. And
  only when you tick the box. Result: ____________________
- [ ] **10. Correct unresolved or unsupported results.**
  Edit a wrong value. Reject a value with no support. An N/A with
  no basis blocks final, even if you do not reject it. A rejected
  N/A blocks final until you fix it.
  A missing or ambiguous item needs your decision before the final.
  Result: ____________________
- [ ] **11. Generate a draft R5.**
  Press **Generate the .docx (draft)**. A draft is never blocked
  by the final gate.
  Result: ____________________
- [ ] **12. Open the DOCX in Microsoft Word.**
  Open the downloaded file in Word on the office desktop.
  Result: ____________________
- [ ] **13. Check its content and layout.**
  Check the downloaded file is named `<case>R5.docx` (the closeout
  name). Check the header (plan name and number, case number — 8
  digits — dates), the rates cells, and the provisions tables
  (values, citations, "same" cells, N/A cells). Check any
  minor-amendment footnote after "Other relevant history…" — it
  names the amendment and its dates, and your summary when you
  wrote one. Note every error below.
  Result: ____________________
- [ ] **14. Test the final-publication gate.**
  Press **Generate final .docx**. The gate must block a case with
  missing, ambiguous, or unsupported items. An N/A with no basis
  is an unsupported item. It must block final. Try it with a
  document-search N/A from a document you have not confirmed
  read in full: the gate must refuse it, and must pass once you
  tick the box. An N/A from a quoted sentence needs no tick. Try
  a mistyped case number (7 digits): Generate
  must refuse it, and must pass once you fix it to 8 digits.
  Record what blocked it, if anything.
  Result: ____________________
- [ ] **15. Record the results.**
  Fill in the notes below. Save the audit log (Download step).
  Result: ____________________

## Draft and Final

- **Draft.** A working document. You can generate it any time the
  review and the header are done. It is not final. Any edit re-opens
  a final document to draft.
- **Final.** The document for the case file. The final gate must
  pass first. The header must be complete. Every pair must be
  approved, except a supported N/A. A supported N/A needs no
  approval. An N/A needs a documented basis. A basis is a quoted
  sentence from the source. Or a full-document search with no
  provision found. A search counts only for a full plan document.
  And only when you confirm you read that document in full. A
  quoted sentence needs no read-in-full tick. An N/A with no basis
  blocks final. A rejected N/A blocks final. Every citation must be
  complete. Every document date must be confirmed. Imported rates
  must be fresh.
  A missing or ambiguous item needs your explicit per-item approval
  to reach final. A citation defect still blocks final, even after
  approval.

## What this app does not do

- **No OCR.** The app cannot read text from a scanned image-only PDF.
  It has no text layer to read. OCR the scan first with
  bulk-ocr-studio (your offline OCR app), then upload the text or
  the JSON it produces. Or do one of these instead:
  - Paste the text of the document (Step 1, "Paste document text").
  - Upload JSON from the office OCR app (Step 2, "Validate and
    import JSON"). The JSON is mapped to R5 fields by key name.
  - Use the downloadable scraper prompt with Microsoft Copilot
    under the PBGC license. Copy and paste by hand. No API.
    Do not upload real PBGC documents to an unrestricted external LLM.
- **No PBGC rates calculation.** The app cannot run PPALSRATE,
  RATETIER, or SPARR. Those functions run only in Excel with the
  ATPBGC add-in. Use the rates calculator round-trip in Review.

## If something goes wrong

- **The file opens as text, not as the app.** The download saved the
  file with the wrong type, or the browser showed the raw file.
  Download the raw file again from GitHub. Confirm the name ends
  in `.html`. Double-click it in Windows 11. Do not open it from
  inside another app.
- **Extraction returns no text.** The PDF is image-only (no OCR in
  this app). Paste its text, or use the scraper prompt.
- **Rates are refused.** Check the lookup month: the lookup date is
  the first day of the month after DOPT. Check the add-in values:
  the calculator file must carry the formulas and the calculated
  values. A rate without BCV provenance is never accepted.
- **Generate is locked.** The header is incomplete (plan name, case
  number, DOPT), or items are still pending review. The locked
  message names what is missing.
- **The .docx will not open.** Check where the file was saved. On a
  desktop, use Download. On an iPhone, use **Share the .docx…**
  (Save to Files). A download from inside another app may not save
  anywhere at all. The .docx itself is a Word document: open it in
  Microsoft Word on the office desktop.

## Notes

Errors found (step, what happened, what you expected):

________________________________________________________________________

________________________________________________________________________

________________________________________________________________________

Signed off: ____________________ Date: ____________________
