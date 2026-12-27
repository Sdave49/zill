import type { ComparisonOutcome, HubRoute, RoutingMode } from '../types/geo';
import { COPY } from './copy';
import { ExposureBar } from './ExposureBar';
import { formatDuration, formatMetres } from './format';
import { RouteTable } from './RouteTable';

export interface ComparisonCardProps {
  readonly mode: RoutingMode;
  readonly outcome: ComparisonOutcome | null;
  readonly hubRoute: HubRoute | null;
  readonly isDay: boolean;
  readonly hubActive?: boolean;
  readonly hasStart?: boolean;
  readonly collapsed?: boolean;
  readonly onToggleCollapse?: () => void;
}

function PanelRightIcon({ open }: { readonly open: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="2.5" width="12" height="11" rx="2" />
      <line x1="10" y1="2.5" x2="10" y2="13.5" />
      {open ? (
        <path d="M5.5 6.5 7 8l-1.5 1.5" />
      ) : (
        <path d="M7 6.5 5.5 8 7 9.5" />
      )}
    </svg>
  );
}

function CollapseButton({ onClick }: { readonly onClick: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={true}
      aria-label={COPY.panels.collapseComparison}
      title={`${COPY.panels.collapseComparison} (${COPY.panels.toggleShortcutHint})`}
      onClick={onClick}
      className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-transparent text-muted transition-colors hover:border-line hover:bg-ground hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oasis"
    >
      <PanelRightIcon open={true} />
    </button>
  );
}

function CollapsedSummary({
  showHub,
  hasStart,
  hubRoute,
  outcome,
  isDay,
}: {
  readonly showHub: boolean;
  readonly hasStart: boolean;
  readonly hubRoute: HubRoute | null;
  readonly outcome: ComparisonOutcome | null;
  readonly isDay: boolean;
}) {
  if (showHub) {
    if (!hasStart) return <span>{COPY.panels.hub}</span>;
    if (!hubRoute) return <span>{COPY.panels.noHub}</span>;
    return (
      <span>
        <span className="font-mono font-semibold text-indoor-ink tabular-nums">
          {formatDuration(hubRoute.route.durationSec)}
        </span>{' '}
        to hub
      </span>
    );
  }
  if (!outcome) return <span>{COPY.panels.route}</span>;
  if (!outcome.ok) {
    return (
      <span>{outcome.reason === 'same-point' ? COPY.panels.samePoint : COPY.panels.noPath}</span>
    );
  }
  if (!isDay) {
    return (
      <span>
        <span className="font-mono font-semibold tabular-nums">
          {formatDuration(outcome.value.shortest.durationSec)}
        </span>{' '}
        night
      </span>
    );
  }
  const pct = outcome.value.sunReductionPct;
  if (pct === null) return <span>{COPY.panels.littleSun}</span>;
  if (pct < 0) {
    return (
      <span className="text-shortest-ink">
        <span className="font-mono font-semibold tabular-nums">{Math.abs(pct)}%</span> more sun
      </span>
    );
  }
  return (
    <span className="text-oasis-ink">
      <span className="font-mono font-semibold tabular-nums">{pct}%</span> less sun
    </span>
  );
}

export function ComparisonCard({
  mode,
  outcome,
  hubRoute,
  isDay,
  hubActive = false,
  hasStart = true,
  collapsed = false,
  onToggleCollapse,
}: ComparisonCardProps) {
  const showHub = hubActive || (hubRoute !== null && outcome === null);

  if (collapsed && onToggleCollapse) {
    return (
      <aside
        aria-label="Route comparison"
        aria-live="polite"
        className="zill-panel-surface pointer-events-auto fixed top-4 right-4 z-20"
      >
        <button
          type="button"
          aria-expanded={false}
          aria-label={COPY.panels.expandComparison}
          title={`${COPY.panels.expandComparison} (${COPY.panels.toggleShortcutHint})`}
          onClick={onToggleCollapse}
          className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center gap-2 rounded-full border border-line bg-panel px-3.5 py-1.5 text-xs leading-4 font-semibold text-ink shadow-[0_1px_2px_rgb(28_36_48/0.08)] backdrop-blur-sm transition-colors hover:bg-[#FFFDF9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oasis"
        >
          <CollapsedSummary
            showHub={showHub}
            hasStart={hasStart}
            hubRoute={hubRoute}
            outcome={outcome}
            isDay={isDay}
          />
          <PanelRightIcon open={false} />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Route comparison"
      aria-live="polite"
      className="zill-panel-surface pointer-events-auto fixed top-4 right-4 z-20 flex max-h-[calc(100dvh-140px)] w-[300px] flex-col gap-3 overflow-y-auto rounded-[10px] border border-line bg-panel p-4 shadow-[0_1px_2px_rgb(28_36_48/0.08)] backdrop-blur-sm min-[1100px]:w-[340px]"
    >
      {showHub ? (
        <HubSummary hubRoute={hubRoute} hasStart={hasStart} onToggleCollapse={onToggleCollapse} />
      ) : !outcome ? (
        <div className="flex items-start justify-between gap-2">
          <p className="pt-1.5 text-sm leading-5 text-muted">
            {hasStart ? COPY.noEndYet : COPY.noStartYet}
          </p>
          {onToggleCollapse ? <CollapseButton onClick={onToggleCollapse} /> : null}
        </div>
      ) : !outcome.ok ? (
        <div className="flex items-start justify-between gap-2">
          <p className="pt-1.5 text-sm leading-5 text-ink">
            {outcome.reason === 'same-point' ? COPY.samePoint : COPY.noPath}
          </p>
          {onToggleCollapse ? <CollapseButton onClick={onToggleCollapse} /> : null}
        </div>
      ) : !isDay ? (
        <NightSummary
          durationSec={outcome.value.shortest.durationSec}
          lengthM={outcome.value.shortest.lengthM}
          sunSec={outcome.value.shortest.sunSec}
          shadeSec={outcome.value.shortest.shadeSec}
          acSec={outcome.value.shortest.acSec}
          onToggleCollapse={onToggleCollapse}
        />
      ) : (
        <DayComparison
          mode={mode}
          comparison={outcome.value}
          onToggleCollapse={onToggleCollapse}
        />
      )}
    </aside>
  );
}

function HubSummary({
  hubRoute,
  hasStart,
  onToggleCollapse,
}: {
  readonly hubRoute: HubRoute | null;
  readonly hasStart: boolean;
  readonly onToggleCollapse?: () => void;
}) {
  if (!hasStart) {
    return (
      <div className="flex items-start justify-between gap-2">
        <p className="pt-1.5 text-sm leading-5 text-muted">{COPY.hub.needsStart}</p>
        {onToggleCollapse ? <CollapseButton onClick={onToggleCollapse} /> : null}
      </div>
    );
  }
  if (!hubRoute) {
    return (
      <div className="flex items-start justify-between gap-2">
        <p className="pt-1.5 text-sm leading-5 text-ink">{COPY.hub.none}</p>
        {onToggleCollapse ? <CollapseButton onClick={onToggleCollapse} /> : null}
      </div>
    );
  }

  const { hub, route } = hubRoute;
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-base leading-6 font-semibold text-ink">{hub.name}</p>
        <p className="text-sm leading-5 text-indoor-ink">
          <span className="font-mono font-semibold tabular-nums">
            {formatDuration(route.durationSec)}
          </span>{' '}
          away
        </p>
        <p className="text-xs leading-4 text-muted">
          {hub.access === 'riders' ? COPY.hub.ridersOnly : COPY.hub.openToEveryone}
        </p>
        {hub.id === 'dmcc-riders-summer' ? (
          <p className="text-xs leading-4 text-muted">{COPY.hub.dmccSummer2026}</p>
        ) : null}
        {hub.amenities.length > 0 ? (
          <p className="text-xs leading-4 text-muted">
            {hub.amenities.map((a) => COPY.hub.amenities[a]).join(', ')}
          </p>
        ) : null}
        </div>
        {onToggleCollapse ? <CollapseButton onClick={onToggleCollapse} /> : null}
      </div>

      <ExposureBar
        label={COPY.tableColumns.cool}
        sunSec={route.sunSec}
        shadeSec={route.shadeSec}
        acSec={route.acSec}
        scaleSec={Math.max(route.durationSec, 1)}
        showLegend
      />

      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 border-t border-line pt-2.5 text-xs leading-4">
        <dt className="text-muted">{COPY.tableRows.walkingTime}</dt>
        <dd className="text-right font-mono font-medium text-ink tabular-nums">
          {formatDuration(route.durationSec)}
        </dd>
        <dt className="text-muted">{COPY.tableRows.distance}</dt>
        <dd className="text-right font-mono font-medium text-ink tabular-nums">
          {formatMetres(route.lengthM)}
        </dd>
        <dt className="text-muted">{COPY.tableRows.sunTime}</dt>
        <dd className="text-right font-mono font-medium text-ink tabular-nums">
          {formatDuration(route.sunSec)}
        </dd>
        <dt className="text-muted">{COPY.tableRows.longestSun}</dt>
        <dd className="text-right font-mono font-semibold text-ink tabular-nums">
          {formatDuration(route.longestSunSec)}
        </dd>
      </dl>

      {hub.sourceUrl.startsWith('https://') ? (
        <a
          href={hub.sourceUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="w-fit text-xs leading-4 font-medium text-oasis-ink underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oasis"
        >
          {COPY.hub.source}
        </a>
      ) : null}

      <p className="border-t border-line pt-2 text-[11px] leading-4 text-muted">
        {COPY.estimateNote}
      </p>
    </>
  );
}

function DurationHeadline({ seconds, suffix }: { readonly seconds: number; readonly suffix?: string }) {
  const totalSec = Math.max(0, Math.round(seconds));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;

  return (
    <p className="flex flex-wrap items-baseline gap-x-1 text-ink">
      {mins > 0 ? (
        <>
          <span className="font-mono text-[28px] leading-8 font-semibold tabular-nums">
            {mins}
          </span>
          <span className="text-base leading-5 font-medium text-ink">min</span>
        </>
      ) : null}
      <span className="font-mono text-[28px] leading-8 font-semibold tabular-nums">{secs}</span>
      <span className="text-base leading-5 font-medium text-ink">s</span>
      {suffix ? <span className="pl-0.5 text-sm leading-5 font-medium text-ink">{suffix}</span> : null}
    </p>
  );
}

function NightSummary({
  durationSec,
  lengthM,
  sunSec,
  shadeSec,
  acSec,
  onToggleCollapse,
}: {
  readonly durationSec: number;
  readonly lengthM: number;
  readonly sunSec: number;
  readonly shadeSec: number;
  readonly acSec: number;
  readonly onToggleCollapse?: () => void;
}) {
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <DurationHeadline seconds={durationSec} />
          <p className="text-xs leading-4 text-muted">{COPY.night}</p>
        </div>
        {onToggleCollapse ? <CollapseButton onClick={onToggleCollapse} /> : null}
      </div>
      <ExposureBar
        label={COPY.tableColumns.shortest}
        sunSec={sunSec}
        shadeSec={shadeSec}
        acSec={acSec}
        scaleSec={Math.max(durationSec, 1)}
        showLegend
      />
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 border-t border-line pt-2.5 text-xs leading-4">
        <dt className="text-muted">{COPY.tableRows.walkingTime}</dt>
        <dd className="text-right font-mono font-medium text-ink tabular-nums">
          {formatDuration(durationSec)}
        </dd>
        <dt className="text-muted">{COPY.tableRows.distance}</dt>
        <dd className="text-right font-mono font-medium text-ink tabular-nums">
          {formatMetres(lengthM)}
        </dd>
      </dl>
      <p className="border-t border-line pt-2 text-[11px] leading-4 text-muted">
        {COPY.estimateNote}
      </p>
    </>
  );
}

function DayComparison({
  mode,
  comparison,
  onToggleCollapse,
}: {
  readonly mode: RoutingMode;
  readonly comparison: Extract<ComparisonOutcome, { ok: true }>['value'];
  readonly onToggleCollapse?: () => void;
}) {
  const { shortest, cool, extraSec, sunReductionPct, streakCapSec } = comparison;
  const roundedExtra = Math.round(extraSec);
  const scaleSec = Math.max(shortest.durationSec, cool.durationSec, 1);

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
        {roundedExtra > 0 ? (
          <DurationHeadline seconds={roundedExtra} suffix="longer walk" />
        ) : roundedExtra < 0 ? (
          <DurationHeadline seconds={Math.abs(roundedExtra)} suffix="shorter walk" />
        ) : (
          <p className="text-xl leading-7 font-semibold text-ink">{COPY.headline.same}</p>
        )}

        {sunReductionPct === null ? (
          <p className="text-sm leading-5 font-medium text-muted">{COPY.subHeadline.littleSun}</p>
        ) : sunReductionPct < 0 ? (
          <p className="text-sm leading-5 font-medium text-shortest-ink">
            <span className="font-mono tabular-nums">{Math.abs(sunReductionPct)}%</span> more direct
            sun
          </p>
        ) : (
          <p className="text-sm leading-5 font-medium text-oasis-ink">
            <span className="font-mono tabular-nums">{sunReductionPct}%</span> less direct sun
          </p>
        )}

        {mode === 'heat' ? (
          <p
            className={[
              'text-xs leading-4',
              streakCapSec !== null ? 'font-medium text-oasis-ink' : 'text-muted',
            ].join(' ')}
          >
            {streakCapSec !== null
              ? COPY.capMet(formatDuration(streakCapSec))
              : COPY.capNotMet}
          </p>
        ) : null}
        </div>
        {onToggleCollapse ? <CollapseButton onClick={onToggleCollapse} /> : null}
      </div>

      <div className="flex flex-col gap-2.5 border-t border-line pt-3">
        <ExposureBar
          label={COPY.tableColumns.shortest}
          sunSec={shortest.sunSec}
          shadeSec={shortest.shadeSec}
          acSec={shortest.acSec}
          scaleSec={scaleSec}
        />
        <ExposureBar
          label={COPY.tableColumns.cool}
          sunSec={cool.sunSec}
          shadeSec={cool.shadeSec}
          acSec={cool.acSec}
          scaleSec={scaleSec}
          showLegend
        />
      </div>

      <div className="border-t border-line pt-2">
        <RouteTable shortest={shortest} cool={cool} />
      </div>

      <p className="border-t border-line pt-2 text-[11px] leading-4 text-muted">
        {COPY.estimateNote}
      </p>
    </>
  );
}
