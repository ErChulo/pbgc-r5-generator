export interface StepInfo {
  label: string;
  done: boolean;
  lockedReason?: string | null;
}

export function Stepper({
  steps,
  current,
  onGoTo,
}: {
  steps: StepInfo[];
  current: number;
  onGoTo: (i: number) => void;
}) {
  return (
    <nav aria-label="R5 workflow" className="bg-white border-b border-pbgc-gray-200">
      <ol className="flex flex-wrap gap-1 px-4 py-3 max-w-6xl mx-auto list-none">
        {steps.map((s, i) => {
          const locked = !!s.lockedReason && !s.done && i !== current;
          return (
            <li key={s.label} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onGoTo(i)}
                disabled={locked}
                aria-current={i === current ? 'step' : undefined}
                title={locked ? s.lockedReason ?? undefined : s.label}
                className={`px-3 py-2 rounded text-body font-semibold ${
                  i === current
                    ? 'bg-pbgc-blue-700 text-white'
                    : s.done
                      ? 'bg-pbgc-blue-100 text-pbgc-blue-900'
                      : 'bg-pbgc-gray-100 text-pbgc-gray-700'
                } ${locked ? 'opacity-60 cursor-not-allowed' : ''}`}
              >
                {s.done ? '✓ ' : `${i + 1}. `}
                {s.label}
                {locked ? ' (locked)' : ''}
              </button>
              {s.lockedReason && !s.done && (
                <span className="text-small text-pbgc-red-700 max-w-[220px]">{s.lockedReason}</span>
              )}
              {i < steps.length - 1 && <span aria-hidden="true" className="text-pbgc-gray-700 px-1">→</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
