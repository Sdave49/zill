import type { RoutingMode } from '../types/geo';
import { COPY } from './copy';

export interface LegendProps {
  readonly mode: RoutingMode;
  readonly inline?: boolean;
  readonly raised?: boolean;
}

export function Legend({ mode, inline = false, raised = false }: LegendProps) {
  const bottomClass = raised ? 'bottom-[54px]' : 'bottom-9';
  const containerClass = inline
    ? 'flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-xs leading-4 text-muted'
    : `pointer-events-auto fixed right-4 ${bottomClass} z-10 flex max-w-[300px] flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[10px] border border-line bg-[#FFFDF9] px-3 py-2 text-[11px] leading-4 text-muted shadow-[0_1px_2px_rgb(28_36_48/0.08)] min-[1100px]:max-w-[340px]`;

  return (
    <div aria-label="Map legend" className={containerClass}>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <svg width="20" height="6" viewBox="0 0 20 6" aria-hidden="true">
          <line
            x1="0"
            y1="3"
            x2="20"
            y2="3"
            stroke="#D9532F"
            strokeWidth="3"
            strokeDasharray="4 3"
          />
        </svg>
        {COPY.legend.shortest}
      </span>

      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <svg width="20" height="6" viewBox="0 0 20 6" aria-hidden="true">
          <line x1="0" y1="3" x2="10" y2="3" stroke="#0D9488" strokeWidth="4" />
          <line x1="10" y1="3" x2="20" y2="3" stroke="#E8A33D" strokeWidth="4" />
        </svg>
        {COPY.legend.cool}
      </span>

      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <svg width="20" height="6" viewBox="0 0 20 6" aria-hidden="true">
          <line x1="0" y1="3" x2="20" y2="3" stroke="#0284C7" strokeWidth="5" />
          <line x1="0" y1="3" x2="20" y2="3" stroke="#FFFDF9" strokeWidth="1.5" />
        </svg>
        {COPY.legend.ac}
      </span>

      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span
          className="inline-block h-2.5 w-3 rounded-[2px] border border-shade/30 bg-[#16243A]/30"
          aria-hidden="true"
        />
        {COPY.legend.shadow}
      </span>

      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span
          className="inline-block h-3 w-3 rounded-full border-2 border-[#FFFDF9] bg-indoor shadow-[0_0_0_1px_rgb(28_36_48/0.16)]"
          aria-hidden="true"
        />
        {COPY.legend.hub}
      </span>

      {mode === 'rider' ? (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span
            className="inline-block h-3 w-3 rounded-full border-2 border-[#FFFDF9] bg-ink shadow-[0_0_0_1px_rgb(28_36_48/0.16)]"
            aria-hidden="true"
          />
          {COPY.legend.riderHub}
        </span>
      ) : null}
    </div>
  );
}
