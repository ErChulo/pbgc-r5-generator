import type { R5Json } from '@pbgc/module-1-r5';

/** Header form: plan name AND plan number together, as the shell requires. */
export function HeaderForm({
  data,
  onChange,
}: {
  data: R5Json;
  onChange: (next: R5Json) => void;
}) {
  const m = data.planMetadata;
  const c = data.coverPage;
  const setMeta = (patch: Partial<typeof m>) =>
    onChange({ ...data, planMetadata: { ...m, ...patch } });
  const setCover = (patch: Partial<typeof c>) =>
    onChange({ ...data, coverPage: { ...c, ...patch } });
  return (
    <section aria-label="Plan header" className="bg-white rounded border border-pbgc-gray-200 p-4">
      <h3>Plan header</h3>
      <p className="text-small text-pbgc-gray-700">
        Both the plan name <strong>and</strong> the plan number go in the header&apos;s Plan Name
        cell — the shell has no separate Plan Number row.
      </p>
      <div className="grid gap-3 mt-3 md:grid-cols-2">
        <label className="block">
          <span className="font-semibold">Plan name</span>
          <input className="block w-full border border-pbgc-gray-200 rounded px-3 mt-1"
            value={m.planName} onChange={(e) => setMeta({ planName: e.target.value })} />
        </label>
        <label className="block">
          <span className="font-semibold">Plan number</span>
          <input className="block w-full border border-pbgc-gray-200 rounded px-3 mt-1"
            value={m.planNumber ?? ''} placeholder="e.g. 001"
            onChange={(e) => setMeta({ planNumber: e.target.value || null })} />
        </label>
        <label className="block">
          <span className="font-semibold">Case number (text — leading zeros kept)</span>
          <input className="block w-full border border-pbgc-gray-200 rounded px-3 mt-1"
            value={m.caseNumber} placeholder="e.g. 12345600"
            onChange={(e) => setMeta({ caseNumber: e.target.value })} />
        </label>
        <label className="block">
          <span className="font-semibold">DOPT — date of plan termination</span>
          <input type="date" className="block w-full border border-pbgc-gray-200 rounded px-3 mt-1"
            value={c.dopt} onChange={(e) => setCover({ dopt: e.target.value })} />
        </label>
      </div>
      <p className="text-small mt-3">
        Header preview: <strong>{m.planName}{m.planNumber ? ` — Plan No. ${m.planNumber}` : ''}</strong>
        {' '}· Case {m.caseNumber} · DOPT {c.dopt}
      </p>
      <p className="text-small text-pbgc-red-700 mt-1">
        PBGC rates are Calculated by a BCV add-in function, not typed here. Until provenance is
        supplied, the generated document marks every rate cell
        “CALCULATED — BCV add-in function, provenance required”.
      </p>
    </section>
  );
}
