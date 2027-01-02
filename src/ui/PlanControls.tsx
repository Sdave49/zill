import { COPY } from './copy';

interface PlanControlsProps {
  readonly budget: number;
  readonly blockedCount: number;
  readonly delta: number | null;
  readonly showRunnerUps: boolean;
  readonly runnerUpNote: string | null;
  readonly onBudget: (budget: number) => void;
  readonly onReset: () => void;
  readonly onToggleRunnerUps: () => void;
}

const FOCUS = 'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-jade-ink';

export function PlanControls({
  budget,
  blockedCount,
  delta,
  showRunnerUps,
  runnerUpNote,
  onBudget,
  onReset,
  onToggleRunnerUps,
}: PlanControlsProps) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-hairline py-1 text-[11px] leading-4 text-muted">
      <div className="flex items-center justify-between gap-1.5">
        <div role="group" aria-label="Canopy budget" className="flex items-center gap-1">
          <span className="mr-0.5">Canopies</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === budget}
              onClick={() => onBudget(n)}
              className={`h-11 w-9 rounded-[2px] border border-hairline font-mono text-[11px] leading-4 tabular-nums md:h-[22px] md:w-6 ${FOCUS} ${n === budget ? 'border-ink bg-ink text-alabaster' : 'text-ink hover:bg-ground'}`}
            >
              {n}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-pressed={showRunnerUps}
          onClick={onToggleRunnerUps}
          className={`min-h-[44px] whitespace-nowrap rounded-[2px] border px-2 text-[11px] leading-4 md:min-h-[22px] md:px-1.5 ${FOCUS} ${showRunnerUps ? 'border-amber-ink bg-amber-ink/10 font-medium text-amber-ink' : 'border-hairline text-muted hover:text-ink'}`}
        >
          {COPY.shadeGap.runnerUpsLabel}
        </button>
      </div>
      {blockedCount > 0 ? (
        <p aria-live="polite" className="flex items-center justify-between gap-2 text-[11px] leading-4">
          <span>
            <span className="font-mono text-ink tabular-nums">{blockedCount}</span> blocked
            {delta === null
              ? ''
              : `, ${delta > 0 ? '+' : delta < 0 ? '−' : ''}${Math.abs(delta)} buildings vs. open plan`}
          </span>
          <button
            type="button"
            onClick={onReset}
            className={`min-h-11 font-medium text-ink underline md:min-h-0 ${FOCUS}`}
          >
            Reset
          </button>
        </p>
      ) : null}
      {showRunnerUps && runnerUpNote ? (
        <p className="text-[11px] leading-[14px] text-muted">{runnerUpNote}</p>
      ) : null}
    </div>
  );
}
