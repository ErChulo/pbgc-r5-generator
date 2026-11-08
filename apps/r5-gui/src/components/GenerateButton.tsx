/** Generate button: disabled until review is complete, with the reason shown. */
export function GenerateButton({
  disabled,
  reason,
  onGenerate,
}: {
  disabled: boolean;
  reason: string | null;
  onGenerate: () => void;
}) {
  return (
    <div>
      <button
        type="button"
        disabled={disabled}
        onClick={onGenerate}
        className={`px-4 py-2 rounded font-semibold text-white ${
          disabled ? 'bg-pbgc-gray-200 text-pbgc-gray-700 cursor-not-allowed' : 'bg-pbgc-blue-700'
        }`}
      >
        Generate filled R5 Word document
      </button>
      {disabled && reason && (
        <p role="status" className="text-small text-pbgc-red-700 mt-2">
          Generate is locked: {reason}
        </p>
      )}
      {!disabled && (
        <p className="text-small mt-2">
          This fills the actual Plan Summary shell and downloads a .docx. Deterministic — no LLM
          in the generation path.
        </p>
      )}
    </div>
  );
}
