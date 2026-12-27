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
}

export function ComparisonCard({
  mode,
  outcome,
  hubRoute,
  isDay,
  hubActive = false,
  hasStart = true,
}: ComparisonCardProps) {
  const showHub = hubActive || (hubRoute !== null && outcome === null);

  return (
    <aside
      aria-label="Route comparison"
      aria-live="polite"
      className="pointer-events-auto fixed top-4 right-4 z-20 flex max-h-[calc(100dvh-140px)] w-[300px] flex-col gap-3 overflow-y-auto rounded-[10px] border border-line bg-panel p-4 shadow-[0_1px_2px_rgb(28_36_48/0.08)] backdrop-blur-sm min-[1100px]:w-[340px]"
    >
      {showHub ? (
        <HubSummary hubRoute={hubRoute} hasStart={hasStart} />
      ) : !outcome ? (
        <p className="text-sm leading-5 text-muted">
          {hasStart ? COPY.noEndYet : COPY.noStartYet}
        </p>
      ) : !outcome.ok ? (
        <p className="text-sm leading-5 text-ink">
          {outcome.reason === 'same-point' ? COPY.samePoint : COPY.noPath}
        </p>
      ) : !isDay ? (
        <NightSummary
          durationSec={outcome.value.shortest.durationSec}
          lengthM={outcome.value.shortest.lengthM}
          sunSec={outcome.value.shortest.sunSec}
          shadeSec={outcome.value.shortest.shadeSec}
          acSec={outcome.value.shortest.acSec}
        />
      ) : (
        <DayComparison mode={mode} comparison={outcome.value} />
      )}
    </aside>
  );
}

function HubSummary({
  hubRoute,
  hasStart,
}: {
  readonly hubRoute: HubRoute | null;
  readonly hasStart: boolean;
}) {
  if (!hasStart) {
    return <p className="text-sm leading-5 text-muted">{COPY.hub.needsStart}</p>;
  }
  if (!hubRoute) {
    return <p className="text-sm leading-5 text-ink">{COPY.hub.none}</p>;
  }

  const { hub, route } = hubRoute;
  return (
    <>
      <div className="flex flex-col gap-1">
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
}: {
  readonly durationSec: number;
  readonly lengthM: number;
  readonly sunSec: number;
  readonly shadeSec: number;
  readonly acSec: number;
}) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <DurationHeadline seconds={durationSec} />
        <p className="text-xs leading-4 text-muted">{COPY.night}</p>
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
}: {
  readonly mode: RoutingMode;
  readonly comparison: Extract<ComparisonOutcome, { ok: true }>['value'];
}) {
  const { shortest, cool, extraSec, sunReductionPct, streakCapSec } = comparison;
  const roundedExtra = Math.round(extraSec);
  const scaleSec = Math.max(shortest.durationSec, cool.durationSec, 1);

  return (
    <>
      <div className="flex flex-col gap-1">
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
