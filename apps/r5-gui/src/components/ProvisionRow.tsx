import { useState } from 'react';
import { citationCode } from '@pbgc/module-1-r5';
import type { ProvisionAnswer } from '@pbgc/module-1-r5';

export type ReviewDecision = 'pending' | 'approved' | 'rejected';

const STATUS_LABEL: Record<string, string> = {
  present: 'Present',
  notApplicable: 'N/A',
  missing: 'Missing',
  ambiguous: 'Ambiguous',
};

export function ProvisionRow({
  n,
  field,
  question,
  answer,
  decision,
  documentColumns,
  onDecision,
  onEdit,
}: {
  n: number;
  field: string;
  question: string;
  answer: ProvisionAnswer;
  decision: ReviewDecision;
  documentColumns?: Array<{ documentName: string }>;
  onDecision: (d: ReviewDecision) => void;
  onEdit: (next: ProvisionAnswer) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(answer.value ?? ''));
  return (
    <article className="bg-white rounded border border-pbgc-gray-200 p-4" aria-label={`Item ${n}: ${field}`}>
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <h3 className="text-body">
          {n}. {question}
        </h3>
        <span className="text-small font-semibold px-2 py-1 rounded bg-pbgc-blue-100 text-pbgc-blue-900">
          {STATUS_LABEL[answer.status] ?? answer.status}
          {decision === 'approved' ? ' · Approved' : decision === 'rejected' ? ' · Rejected' : ' · Needs review'}
        </span>
      </div>
      {editing ? (
        <div className="mt-2">
          <label className="block text-small font-semibold" htmlFor={`edit-${field}`}>
            Edit value
          </label>
          <textarea id={`edit-${field}`} className="block w-full border border-pbgc-gray-200 rounded px-3 py-2 mt-1"
            rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex gap-2 mt-2">
            <button type="button" className="px-3 py-2 rounded bg-pbgc-blue-700 text-white font-semibold"
              onClick={() => { onEdit({ ...answer, value: draft, status: draft === 'N/A' ? 'notApplicable' : 'present' }); setEditing(false); onDecision('approved'); }}>
              Save and approve
            </button>
            <button type="button" className="px-3 py-2 rounded bg-pbgc-gray-100 font-semibold"
              onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <p className="mt-2">{answer.value === null ? <em>— missing —</em> : String(answer.value)}</p>
      )}
      {answer.note && <p className="text-small mt-1"><strong>Note:</strong> {answer.note}</p>}
      <p className="text-small mt-1 text-pbgc-gray-700">
        Citation: {answer.citation?.document ? citationCode(answer.citation, documentColumns) : '—'}
        {!answer.citation?.document && answer.status === 'present' && (
          <span className="text-pbgc-red-700"> — present answer with no citation. Add one, or mark it missing.</span>
        )}
      </p>
      {answer.audit && answer.audit.length > 0 && (
        <details className="text-small mt-1">
          <summary>Audit trail</summary>
          <ul>{answer.audit.map((a, i) => <li key={i}>{a}</li>)}</ul>
        </details>
      )}
      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" className="px-3 py-2 rounded bg-pbgc-blue-700 text-white font-semibold"
          onClick={() => onDecision('approved')}>Approve</button>
        <button type="button" className="px-3 py-2 rounded bg-pbgc-gray-100 font-semibold"
          onClick={() => setEditing(true)}>Edit</button>
        <button type="button" className="px-3 py-2 rounded bg-white border border-pbgc-red-600 text-pbgc-red-700 font-semibold"
          onClick={() => onDecision('rejected')}>Reject</button>
      </div>
    </article>
  );
}
