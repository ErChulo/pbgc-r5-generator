export const TOUR_STOPS = [
  { title: 'Upload documents', text: 'Put your plan documents, amendments, and restatements here. Module 0 classifies each one first — document type, effective date, adoption date, phase-in.' },
  { title: 'Scraper', text: 'Two ways to get JSON: the app’s own deterministic scraper, or “Download scraper prompt” to use an LLM and feed its JSON back in. The LLM only proposes; you approve.' },
  { title: 'Review queue', text: 'All 61 items, each with status (present / N/A / missing / ambiguous), citation, and audit. Approve, edit, or reject each one. Nothing generates until every item is approved or N/A.' },
  { title: 'Header and rates', text: 'Plan name AND plan number go together in the header. PBGC rates are Calculated by BCV add-in functions, not typed — without provenance the document says so.' },
  { title: 'Generate', text: 'The button that fills the actual Plan Summary shell. It stays locked, with the reason shown, until the review is complete.' },
  { title: 'Download', text: 'The finished R5 Word document, plus the audit log. Check the .docx in Word or LibreOffice before you file it.' },
];

export function Tour({ onClose }: { onClose: () => void }) {
  return (
    <div role="dialog" aria-label="Guided tour" className="fixed inset-x-0 bottom-0 bg-pbgc-blue-900 text-white p-4 z-50">
      <div className="max-w-4xl mx-auto">
        <h2 className="text-white">Take the tour — 2 minutes</h2>
        <ol className="list-decimal ml-6 mt-2">
          {TOUR_STOPS.map((s) => (
            <li key={s.title} className="mt-1">
              <strong>{s.title}:</strong> {s.text}
            </li>
          ))}
        </ol>
        <button type="button" className="mt-3 px-4 py-2 rounded bg-white text-pbgc-blue-900 font-semibold" onClick={onClose}>
          End tour
        </button>
      </div>
    </div>
  );
}

export function Welcome({ onTour, onSkip }: { onTour: () => void; onSkip: () => void }) {
  return (
    <div role="dialog" aria-label="Welcome to the R5 Generator" className="bg-pbgc-blue-100 border border-pbgc-blue-700 rounded p-4 mb-4">
      <h2>Welcome to the R5 Generator</h2>
      <p className="mt-2">
        Turn plan documents into a filled R5 Plan Summary Word document.
      </p>
      <p className="mt-1">Five steps: <strong>Upload → Scrape → Review → Generate → Download</strong>.</p>
      <p className="mt-1 text-small">
        New here? Try the synthetic demo case — no upload needed — or take the 2-minute tour.
        You can re-open this welcome and the tour from Help at any time.
      </p>
      <div className="flex gap-2 mt-3">
        <button type="button" className="px-4 py-2 rounded bg-pbgc-blue-700 text-white font-semibold" onClick={onTour}>
          Take the 2-minute tour
        </button>
        <button type="button" className="px-4 py-2 rounded bg-white font-semibold" onClick={onSkip}>
          Skip, I&apos;ll explore
        </button>
      </div>
    </div>
  );
}

export function HelpCentre({ onTour, onClose }: { onTour: () => void; onClose: () => void }) {
  return (
    <div role="dialog" aria-label="Help centre" className="bg-white rounded border border-pbgc-gray-200 p-4">
      <div className="flex justify-between items-center">
        <h2>Help centre</h2>
        <button type="button" className="px-3 py-2 rounded bg-pbgc-gray-100 font-semibold" onClick={onClose}>Close help</button>
      </div>
      <h3 className="mt-3">Step-by-step guides</h3>
      <ol className="list-decimal ml-6">
        <li><strong>Upload your first plan document:</strong> go to Upload, choose a .docx or .pdf, check Module 0&apos;s classification, fix the effective date if it is wrong.</li>
        <li><strong>Use the scraper prompt with an LLM:</strong> in Scrape, click “Download scraper prompt”, give the prompt and the plan document to your LLM, paste the JSON it returns into “Import JSON”, and review it.</li>
        <li><strong>Review the 61 items:</strong> in Review, work down the list. Approve what is right, Edit what is wrong, Reject what cannot stand. Ambiguous items carry a note for R1 Interpretations of Note.</li>
        <li><strong>Generate your first R5:</strong> when every item is approved or N/A, Generate unlocks. Click it, then Download the .docx and open it in Word or LibreOffice.</li>
      </ol>
      <h3 className="mt-3">Glossary</h3>
      <dl>
        <dt><strong>R5</strong></dt><dd>The Plan Summary work product.</dd>
        <dt><strong>DOPT</strong></dt><dd>Date of plan termination.</dd>
        <dt><strong>BPD</strong></dt><dd>Bankruptcy filing date.</dd>
        <dt><strong>DOTR</strong></dt><dd>Date of trusteeship.</dd>
        <dt><strong>NOD / NOIT</strong></dt><dd>Notice of Determination / Notice of Intent to Terminate.</dd>
        <dt><strong>SPARR</strong></dt><dd>Standard premium and asset recovery rate (Appendix H.1, OBA Operations Manual).</dd>
        <dt><strong>BCV</strong></dt><dd>Benefit Calculation and Valuation system; its add-in functions calculate PBGC rates.</dd>
        <dt><strong>PA_AMB</strong></dt><dd>Plan administrator&apos;s accrued monthly benefit at the date of termination of employment.</dd>
      </dl>
      <h3 className="mt-3">What&apos;s new</h3>
      <p className="text-small">v0.1.0 — walking skeleton: stepper, review queue, JSON import, demo case, real .docx generation, Module 0 classification stub.</p>
      <button type="button" className="mt-3 px-4 py-2 rounded bg-pbgc-blue-700 text-white font-semibold" onClick={onTour}>
        Re-run the 2-minute tour
      </button>
    </div>
  );
}
