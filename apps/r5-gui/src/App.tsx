import { useMemo, useState } from 'react';
import { classifyDocument, sortDocumentsOldestFirst, type ClassifiedDocument } from '@pbgc/module-0-repository';
import {
  DEMO_R5_JSON,
  generateR5Docx,
  ITEM_QUESTIONS,
  parseAndValidateR5Json,
  remainingItems,
  type ProvisionAnswer,
  type R5Json,
} from '@pbgc/module-1-r5';
import { Stepper, type StepInfo } from './components/Stepper';
import { HeaderForm } from './components/HeaderForm';
import { ProvisionRow, type ReviewDecision } from './components/ProvisionRow';
import { GenerateButton } from './components/GenerateButton';
import { HelpCentre, Tour, Welcome } from './components/Onboarding';

const STEPS = ['Upload', 'Scrape', 'Review', 'Generate', 'Download'];

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<R5Json | null>(null);
  const [docs, setDocs] = useState<ClassifiedDocument[]>([]);
  const [decisions, setDecisions] = useState<Record<string, ReviewDecision>>({});
  const [edited, setEdited] = useState<Record<string, ProvisionAnswer>>({});
  const [jsonText, setJsonText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [generated, setGenerated] = useState<{ url: string; filename: string } | null>(null);
  const [welcome, setWelcome] = useState(() => {
    try { return localStorage.getItem('r5-welcome-seen') !== '1'; } catch { return true; }
  });
  const [tour, setTour] = useState(false);
  const [help, setHelp] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const provisions = useMemo(() => {
    if (!data) return {};
    const out: Record<string, ProvisionAnswer> = { ...data.provisions };
    for (const [k, v] of Object.entries(edited)) out[k] = v;
    return out;
  }, [data, edited]);

  const remainingFields = useMemo(() => {
    if (!data) return ITEM_QUESTIONS.map((q) => q.field);
    return remainingItems(
      ITEM_QUESTIONS.map((q) => q.field),
      provisions,
      decisions,
    );
  }, [data, provisions, decisions]);
  const remaining = remainingFields.length;

  const reviewBlockReason =
    remaining > 0 ? `${remaining} of the 61 items still need review (approve, edit, or mark N/A).` : null;

  const stepsInfo: StepInfo[] = [
    { label: 'Upload', done: docs.length > 0 || data !== null },
    { label: 'Scrape', done: data !== null, lockedReason: docs.length === 0 && !data ? 'Upload a document or try the demo first.' : null },
    { label: 'Review', done: data !== null && remaining === 0, lockedReason: !data ? 'Import or scrape JSON first.' : reviewBlockReason },
    { label: 'Generate', done: generated !== null, lockedReason: !data ? 'No R5 JSON yet.' : reviewBlockReason },
    { label: 'Download', done: downloaded, lockedReason: !generated ? 'Generate the document first.' : null },
  ];

  const goTo = (i: number) => {
    if (stepsInfo[i].lockedReason && !stepsInfo[i].done && i !== step) return;
    setStep(i);
  };

  const dismissWelcome = () => {
    setWelcome(false);
    try { localStorage.setItem('r5-welcome-seen', '1'); } catch { /* ignore */ }
  };

  const loadData = (next: R5Json) => {
    setData(next);
    setDecisions({});
    setEdited({});
    setGenerated(null);
    setDownloaded(false);
    setErrors([]);
  };

  const loadDemo = () => {
    const demo = JSON.parse(JSON.stringify(DEMO_R5_JSON)) as R5Json;
    setDocs(
      demo.documentColumns.map((d) => ({
        fileName: d.documentName,
        documentType: d.documentType as ClassifiedDocument['documentType'],
        effectiveDate: d.effectiveDate,
        adoptionDate: d.adoptionDate,
        phaseInPercent: d.phaseInPercent,
        imageViewerDocumentNumbers: d.imageViewerDocumentNumbers,
        reasons: ['Synthetic demo case — invented documents.'],
      })),
    );
    loadData(demo);
    setStep(2);
  };

  const onUpload = async (files: FileList | null) => {
    if (!files) return;
    const classified: ClassifiedDocument[] = [];
    for (const f of Array.from(files)) {
      // Module 0 stub: classify from the file name only. Full text
      // extraction from .docx/.pdf is not built yet (see OPEN_ITEMS.md).
      const r = classifyDocument(f.name, '');
      classified.push(r.value!);
    }
    setDocs(sortDocumentsOldestFirst([...docs, ...classified]));
    setStep(1);
  };

  const runDeterministicScraper = () => {
    // Stub, labelled honestly: extracts document dates only. Full
    // provision extraction (regex + compromise.js) is not built yet.
    if (docs.length === 0) { setErrors(['No documents uploaded yet. Upload documents or try the demo.']); return; }
    const skeleton = JSON.parse(JSON.stringify(DEMO_R5_JSON)) as R5Json;
    skeleton.documentColumns = docs.map((d) => ({
      documentName: d.fileName,
      documentType: d.documentType,
      effectiveDate: d.effectiveDate ?? '2000-01-01',
      adoptionDate: d.adoptionDate ?? d.effectiveDate ?? '2000-01-01',
      phaseInPercent: d.phaseInPercent,
      imageViewerDocumentNumbers: d.imageViewerDocumentNumbers,
    }));
    skeleton.planMetadata.planName = 'Untitled Plan (scraper stub — edit the header)';
    skeleton.planMetadata.planNumber = null;
    skeleton.planMetadata.caseNumber = '';
    for (const q of ITEM_QUESTIONS) {
      skeleton.provisions[q.field] = {
        status: 'missing', value: null,
        citation: null, note: 'Deterministic scraper stub: provision text not extracted yet. Use the scraper prompt or import JSON.',
        audit: ['stub: no text read'],
      };
    }
    loadData(skeleton);
    setErrors([]);
    setStep(2);
  };

  const importJson = () => {
    const { data: parsed, errors: errs } = parseAndValidateR5Json(jsonText);
    setErrors(errs);
    if (parsed) {
      loadData(parsed as R5Json);
      setStep(2);
    }
  };

  const importJsonFile = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const text = await f.text();
    setJsonText(text);
    const { data: parsed, errors: errs } = parseAndValidateR5Json(text);
    setErrors(errs);
    if (parsed) { loadData(parsed as R5Json); setStep(2); }
  };

  const effectiveData: R5Json | null = data ? { ...data, provisions } : null;

  const generate = async () => {
    if (!effectiveData || remaining > 0) return;
    const blob = await generateR5Docx(effectiveData);
    const filename = `Plan-Summary-${effectiveData.planMetadata.caseNumber || 'draft'}.docx`;
    setGenerated({ url: URL.createObjectURL(blob), filename });
    setStep(4);
  };

  const downloadAuditLog = () => {
    if (!effectiveData) return;
    const log = {
      generatedAt: new Date().toISOString(),
      planName: effectiveData.planMetadata.planName,
      caseNumber: effectiveData.planMetadata.caseNumber,
      decisions,
      documents: docs,
      validationErrors: errors,
    };
    downloadBlob(new Blob([JSON.stringify(log, null, 2)], { type: 'application/json' }), 'r5-audit-log.json');
  };

  return (
    <div className="min-h-screen">
      <header className="bg-pbgc-blue-900 text-white px-4 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap gap-3 items-center justify-between">
          <div>
            <h1 className="text-white">PBGC R5 Generator</h1>
            <p className="text-small">Plan Summary — turn plan documents into a filled R5 Word document.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="px-3 py-2 rounded bg-white text-pbgc-blue-900 font-semibold" onClick={() => setHelp(true)}>
              Help ?
            </button>
            <button type="button" className="px-3 py-2 rounded bg-pbgc-blue-100 text-pbgc-blue-900 font-semibold" onClick={loadDemo}>
              Try the demo
            </button>
          </div>
        </div>
      </header>

      <Stepper steps={stepsInfo} current={step} onGoTo={goTo} />

      <main className="max-w-6xl mx-auto px-4 py-4">
        {welcome && <Welcome onTour={() => { dismissWelcome(); setTour(true); }} onSkip={dismissWelcome} />}
        {help && <HelpCentre onTour={() => { setHelp(false); setTour(true); }} onClose={() => setHelp(false)} />}
        {tour && <Tour onClose={() => setTour(false)} />}

        <p className="text-small text-pbgc-gray-700 mb-3">
          Step {step + 1} of 5: <strong>{STEPS[step]}</strong> —{' '}
          {step === 0 && 'Done when at least one document is uploaded and classified.'}
          {step === 1 && 'Done when R5 JSON is in the app — from the scraper, the scraper prompt, or an import.'}
          {step === 2 && 'Done when every one of the 61 items is approved or N/A.'}
          {step === 3 && 'Done when the filled .docx has been generated.'}
          {step === 4 && 'Done when you have downloaded and opened the .docx.'}
        </p>

        {step === 0 && (
          <section>
            <h2>1. Upload plan documents</h2>
            <p>Plan documents, amendments, and restatements (.docx or .pdf). Module 0 classifies each one — document type, effective date, adoption date, phase-in — before anything else happens.</p>
            <label className="block mt-3 font-semibold">
              Choose documents
              <input type="file" multiple accept=".docx,.pdf,.txt" className="block mt-1" onChange={(e) => void onUpload(e.target.files)} />
            </label>
            {docs.length > 0 && (
              <ul className="mt-3">
                {docs.map((d, i) => (
                  <li key={i} className="bg-white rounded border border-pbgc-gray-200 p-3 mt-2">
                    <strong>{d.fileName}</strong> — {d.documentType}
                    {d.effectiveDate ? ` · effective ${d.effectiveDate}` : ' · no effective date found'}
                    {d.adoptionDate ? ` · adopted ${d.adoptionDate}` : ''}
                    {d.phaseInPercent !== null ? ` · phase-in ${d.phaseInPercent}%` : ''}
                    <br /><span className="text-small">{d.reasons.join('; ')}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2 mt-4">
              <button type="button" className="px-4 py-2 rounded bg-pbgc-blue-700 text-white font-semibold" onClick={() => setStep(1)} disabled={docs.length === 0}>
                Continue to Scrape
              </button>
              <button type="button" className="px-4 py-2 rounded bg-pbgc-gray-100 font-semibold" onClick={loadDemo}>
                Or try the demo — no upload needed
              </button>
            </div>
          </section>
        )}

        {step === 1 && (
          <section>
            <h2>2. Scrape — get the R5 JSON</h2>
            <p>Two ways. The app&apos;s own deterministic scraper reads the documents itself; or download the scraper prompt, give it and the plan document to an LLM, and feed the JSON it returns back into the app. Either way, the JSON is only a proposal until you review it.</p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button type="button" className="px-4 py-2 rounded bg-pbgc-blue-700 text-white font-semibold" onClick={runDeterministicScraper}>
                Run deterministic scraper (stub)
              </button>
              <a href="/r5-scraper-prompt.md" download="r5-scraper-prompt.md" className="px-4 py-2 rounded bg-pbgc-gray-100 font-semibold inline-flex items-center">
                Download scraper prompt
              </a>
            </div>
            <p className="text-small mt-2">Deterministic scraper (stub): extracts document dates only. Full provision extraction is not built yet — use the scraper prompt or import JSON for now.</p>

            <h3 className="mt-4">Import JSON</h3>
            <p className="text-small">Paste JSON, or upload a .json file. It is validated against schema/r5.schema.json and errors are listed plainly.</p>
            <label className="block mt-2 font-semibold">
              Upload a JSON file
              <input type="file" accept=".json,application/json" className="block mt-1" onChange={(e) => void importJsonFile(e.target.files)} />
            </label>
            <label className="block mt-3 font-semibold" htmlFor="json-paste">Or paste JSON here</label>
            <textarea id="json-paste" rows={8} className="block w-full border border-pbgc-gray-200 rounded px-3 py-2 mt-1 font-mono text-small"
              value={jsonText} onChange={(e) => setJsonText(e.target.value)} placeholder='{"planMetadata": …}' />
            <button type="button" className="mt-2 px-4 py-2 rounded bg-pbgc-blue-700 text-white font-semibold" onClick={importJson}>
              Validate and import JSON
            </button>
            {errors.length > 0 && (
              <div role="alert" className="bg-white border border-pbgc-red-600 rounded p-3 mt-3">
                <strong className="text-pbgc-red-700">Validation failed — fix these and import again:</strong>
                <ul className="list-disc ml-6 mt-1">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
              </div>
            )}
            {data && <p className="mt-3">JSON loaded: <strong>{data.planMetadata.planName}</strong>, case {data.planMetadata.caseNumber}, {data.documentColumns.length} document(s), {Object.keys(data.provisions).length} provisions.</p>}
            <div className="mt-4">
              <button type="button" className="px-4 py-2 rounded bg-pbgc-blue-700 text-white font-semibold" onClick={() => setStep(2)} disabled={!data}>
                Continue to Review
              </button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section>
            <h2>3. Review the 61 items</h2>
            {data ? (
              <>
                <HeaderForm data={effectiveData!} onChange={(next) => { setData(next); setEdited({}); }} />
                <p className="mt-3">
                  {remaining === 0
                    ? 'All 61 items are approved or N/A. Generate is unlocked.'
                    : `${remaining} of 61 items still need review. Approve, edit, or reject each one — generate stays locked until they are all approved or N/A.`}
                </p>
                <div className="grid gap-3 mt-3">
                  {ITEM_QUESTIONS.map((q) => (
                    <ProvisionRow key={q.field} n={q.n} field={q.field} question={q.question}
                      answer={provisions[q.field]}
                      documentColumns={effectiveData!.documentColumns}
                      decision={decisions[q.field] ?? 'pending'}
                      onDecision={(d) => setDecisions((prev) => ({ ...prev, [q.field]: d }))}
                      onEdit={(next) => setEdited((prev) => ({ ...prev, [q.field]: next }))}
                    />
                  ))}
                </div>
                <div className="mt-4">
                  <button type="button" className="px-4 py-2 rounded bg-pbgc-blue-700 text-white font-semibold" onClick={() => setStep(3)} disabled={remaining > 0}>
                    Continue to Generate
                  </button>
                </div>
              </>
            ) : (
              <p>No R5 JSON yet. Go back to Scrape, import JSON, or try the demo.</p>
            )}
          </section>
        )}

        {step === 3 && (
          <section>
            <h2>4. Generate the filled R5 Word document</h2>
            <p>This fills the actual Plan Summary shell: header table with plan name and plan number together, rates table, and a 78-row provisions table for each block of at most 3 documents (documents 4–6 go in a repeated block underneath, then 7–9, and so on).</p>
            {data && (
              <p className="mt-2">Ready to generate: <strong>{effectiveData!.planMetadata.planName}</strong> — {effectiveData!.documentColumns.length} document(s), {Math.ceil(effectiveData!.documentColumns.length / 3)} provisions block(s).</p>
            )}
            <div className="mt-3">
              <GenerateButton disabled={!data || remaining > 0} reason={!data ? 'No R5 JSON yet.' : reviewBlockReason} onGenerate={() => void generate()} />
            </div>
          </section>
        )}

        {step === 4 && (
          <section>
            <h2>5. Download</h2>
            {generated ? (
              <>
                <p>Your filled R5 Word document is ready. Open it in Word or LibreOffice and check the header, the rates cells, and the provisions tables before you file it.</p>
                <div className="flex flex-wrap gap-2 mt-3">
                  <a href={generated.url} download={generated.filename} onClick={() => setDownloaded(true)}
                    className="px-4 py-2 rounded bg-pbgc-blue-700 text-white font-semibold">
                    Download {generated.filename}
                  </a>
                  <button type="button" className="px-4 py-2 rounded bg-pbgc-gray-100 font-semibold" onClick={downloadAuditLog}>
                    Download audit log (JSON)
                  </button>
                </div>
                <p className="text-small mt-3">Rates in the document: CALCULATED via BCV add-in function — no typed rate was accepted, and no rate was invented. If provenance was supplied, the rate and its BCV function are shown in the document.</p>
              </>
            ) : (
              <p>No document generated yet. Go back to Generate.</p>
            )}
          </section>
        )}
      </main>

      <footer className="max-w-6xl mx-auto px-4 py-4 text-small text-pbgc-gray-700">
        R5 Generator v0.1.0 — walking skeleton. Synthetic data only. No LLM in the calculation or
        generation path. UI built with the PBGC Design System v1.0.0 RC.
      </footer>
    </div>
  );
}
