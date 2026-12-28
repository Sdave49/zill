import type { ZoneId } from '../types/geo';
import { COPY } from './copy';

export type TabId = 'shadegap' | 'route';
export type BasemapChoice = 'map' | 'satellite';

export interface TabBarProps {
  readonly activeTab: TabId;
  readonly zone: ZoneId;
  readonly basemap: BasemapChoice;
  readonly tilesDown: boolean;
  readonly satelliteDisabled: boolean;
  readonly isDesktop: boolean;
  readonly orbiting: boolean;
  readonly reducedMotion: boolean;
  readonly onTab: (tab: TabId) => void;
  readonly onZone: (zone: ZoneId) => void;
  readonly onBasemap: (basemap: BasemapChoice) => void;
  readonly onToggleOrbit: () => void;
}

const TABS: readonly TabId[] = ['shadegap', 'route'];
const ZONES: readonly ZoneId[] = ['marina', 'downtown'];
const BASEMAPS: readonly BasemapChoice[] = ['map', 'satellite'];

export function TabBar({
  activeTab,
  zone,
  basemap,
  tilesDown,
  satelliteDisabled,
  isDesktop,
  orbiting,
  reducedMotion,
  onTab,
  onZone,
  onBasemap,
  onToggleOrbit,
}: TabBarProps) {
  if (!isDesktop) {
    return (
      <header className="zill-blur-surface pointer-events-auto fixed top-0 right-0 left-0 z-30 flex min-h-[calc(52px+env(safe-area-inset-top))] items-center justify-between gap-2 border-b border-hairline px-3 pt-[env(safe-area-inset-top)]">
        <span className="text-[17px] leading-5 font-light tracking-[-0.01em] text-ink">
          {COPY.wordmark}
        </span>
        <nav aria-label={COPY.tabsAriaLabel} className="flex items-center gap-1">
          {TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onTab(tab)}
                className={[
                  'inline-flex min-h-[44px] cursor-pointer items-center border-b-2 px-3 text-[13px] leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-jade-ink',
                  active
                    ? 'border-ink font-medium text-ink'
                    : 'border-transparent font-normal text-muted hover:text-ink',
                ].join(' ')}
              >
                {COPY.tabs[tab]}
              </button>
            );
          })}
        </nav>
      </header>
    );
  }

  return (
    <header className="pointer-events-none fixed top-0 right-0 left-0 z-30 flex h-12 items-start justify-between px-4 pt-2">
      <div className="zill-blur-surface pointer-events-auto flex h-10 items-center gap-5 rounded-[2px] border border-hairline px-4">
        <h1 className="text-[16px] leading-5 font-light tracking-[-0.01em] text-ink">
          {COPY.wordmark}
        </h1>
        <nav aria-label={COPY.tabsAriaLabel} className="flex h-full items-center gap-4">
          {TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onTab(tab)}
                className={[
                  'inline-flex h-full cursor-pointer items-center border-b-2 px-0.5 text-[13px] leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-jade-ink',
                  active
                    ? 'border-ink font-medium text-ink'
                    : 'border-transparent font-normal text-muted hover:text-ink',
                ].join(' ')}
              >
                {COPY.tabs[tab]}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pointer-events-auto flex h-10 items-center gap-4 rounded-[2px] border border-hairline bg-alabaster-solid px-4">
        <div role="radiogroup" aria-label={COPY.zonesAriaLabel} className="flex h-full items-center gap-3">
          {ZONES.map((z) => {
            const active = zone === z;
            return (
              <label
                key={z}
                className={[
                  'inline-flex h-full cursor-pointer select-none items-center border-b-2 px-0.5 text-[13px] leading-5 transition-colors',
                  active
                    ? 'border-ink font-medium text-ink'
                    : 'border-transparent font-normal text-muted hover:text-ink',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-jade-ink',
                ].join(' ')}
              >
                <input
                  type="radio"
                  name="header-zone"
                  value={z}
                  checked={active}
                  onChange={() => onZone(z)}
                  className="sr-only"
                />
                {COPY.zonesShort[z]}
              </label>
            );
          })}
        </div>

        {!tilesDown ? (
          <>
            <span className="h-4 w-px bg-hairline" aria-hidden="true" />
            <div
              role="radiogroup"
              aria-label={COPY.basemapAriaLabel}
              className="flex h-full items-center gap-3"
            >
              {BASEMAPS.map((mode) => {
                const active = basemap === mode;
                const disabled = mode === 'satellite' && satelliteDisabled;
                return (
                  <label
                    key={mode}
                    className={[
                      'inline-flex h-full select-none items-center border-b-2 px-0.5 text-[13px] leading-5 transition-colors',
                      disabled
                        ? 'cursor-not-allowed border-transparent text-muted/45'
                        : active
                          ? 'cursor-pointer border-ink font-medium text-ink'
                          : 'cursor-pointer border-transparent font-normal text-muted hover:text-ink',
                      'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-jade-ink',
                    ].join(' ')}
                  >
                    <input
                      type="radio"
                      name="header-basemap"
                      value={mode}
                      checked={active}
                      disabled={disabled}
                      onChange={() => {
                        if (!disabled) onBasemap(mode);
                      }}
                      className="sr-only"
                    />
                    {COPY.basemap[mode]}
                  </label>
                );
              })}
            </div>
          </>
        ) : null}

        {!reducedMotion ? (
          <>
            <span className="h-4 w-px bg-hairline" aria-hidden="true" />
            <button
              type="button"
              aria-pressed={orbiting}
              onClick={onToggleOrbit}
              className={[
                'inline-flex h-full cursor-pointer items-center border-b-2 px-0.5 text-[13px] leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-jade-ink',
                orbiting
                  ? 'border-ink font-medium text-ink'
                  : 'border-transparent font-normal text-muted hover:text-ink',
              ].join(' ')}
            >
              Orbit
            </button>
          </>
        ) : null}
      </div>
    </header>
  );
}
