interface PlanControlsProps {
  readonly budget: number;
  readonly blockedCount: number;
  readonly delta: number | null;
  readonly onBudget: (budget: number) => void;
  readonly onReset: () => void;
}

const FOCUS = 'cursor-pointer focus-visible:outline-2 focus-visible:outline-jade-ink';

export function PlanControls({ budget, blockedCount, delta, onBudget, onReset }: PlanControlsProps) {
  return (
    <div className="border-b border-hairline py-1 text-[11px] leading-4 text-muted">
      <div role="group" aria-label="Canopy budget" className="flex items-center gap-1">
        <span className="mr-auto">Canopies</span>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-pressed={n === budget} onClick={() => onBudget(n)}
            className={`h-11 w-11 rounded-[2px] border border-hairline font-mono md:h-6 md:w-7 ${FOCUS} ${n === budget ? 'bg-ink text-alabaster' : 'text-ink'}`}>
            {n}
          </button>
        ))}
      </div>
      {blockedCount > 0 ? (
        <p aria-live="polite" className="flex items-center justify-between gap-2">
          <span>
            {blockedCount} blocked
            {delta === null ? '' : `, ${delta > 0 ? '+' : delta < 0 ? '−' : ''}${Math.abs(delta)} buildings vs. open plan`}
          </span>
          <button type="button" onClick={onReset} className={`min-h-11 underline md:min-h-0 ${FOCUS}`}>Reset</button>
        </p>
      ) : null}
    </div>
  );
}
