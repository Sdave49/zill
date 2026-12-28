import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_SLIDER_MINUTES, MIN_SLIDER_MINUTES, type AppTab } from '../state/appState';
import type { CanopyChoice } from '../engine/shadeGap/types';
import type { SeasonId } from '../types/geo';

export const PLAY_DAY_STEP_MIN = 15;
export const PLAY_DAY_INTERVAL_MS = 700;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export interface FixedCanopyLock {
  readonly chosenAtMinutes: number;
  readonly edgeIndices: readonly number[];
  readonly canopies: readonly CanopyChoice[];
}

export interface UsePlayDayParams {
  readonly activeTab: AppTab;
  readonly minutes: number;
  readonly season: SeasonId;
  readonly canStartShadeGap: boolean;
  readonly currentPrimaryCanopies: readonly CanopyChoice[];
  readonly onStepMinutes: (minutes: number) => void;
  readonly onEvaluateFixed: (
    nextMinutes: number,
    season: SeasonId,
    edgeIndices: readonly number[],
    onDone: () => void,
  ) => void;
}

export interface UsePlayDayResult {
  readonly playing: boolean;
  readonly fixedLock: FixedCanopyLock | null;
  readonly toggle: () => void;
  readonly pause: (clearLock?: boolean) => void;
}

/**
 * Play Day controller for both tabs (06:30 to 18:30 in 15-minute steps every 700 ms).
 * - In Shade Gap, locks the first three canopies chosen at the start time and waits for
 *   the worker `evaluate` reply before advancing to the next step.
 * - Under prefers-reduced-motion, steps once per click instead of auto-playing.
 * - Auto-pauses when the page becomes hidden or the active tab changes.
 */
export function usePlayDay({
  activeTab,
  minutes,
  season,
  canStartShadeGap,
  currentPrimaryCanopies,
  onStepMinutes,
  onEvaluateFixed,
}: UsePlayDayParams): UsePlayDayResult {
  const [playing, setPlaying] = useState(false);
  const [fixedLock, setFixedLock] = useState<FixedCanopyLock | null>(null);

  const timerRef = useRef<number | null>(null);
  const waitingRef = useRef(false);
  const playingRef = useRef(false);
  playingRef.current = playing;

  const fixedLockRef = useRef<FixedCanopyLock | null>(null);
  fixedLockRef.current = fixedLock;

  const latestRef = useRef({
    activeTab,
    minutes,
    season,
    canStartShadeGap,
    currentPrimaryCanopies,
    onStepMinutes,
    onEvaluateFixed,
  });
  latestRef.current = {
    activeTab,
    minutes,
    season,
    canStartShadeGap,
    currentPrimaryCanopies,
    onStepMinutes,
    onEvaluateFixed,
  };

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const pause = useCallback(
    (clearLock = false) => {
      clearTimer();
      playingRef.current = false;
      waitingRef.current = false;
      setPlaying(false);
      if (clearLock) {
        setFixedLock(null);
        fixedLockRef.current = null;
      }
    },
    [clearTimer],
  );

  // Pause on tab change.
  const prevTabRef = useRef<AppTab>(activeTab);
  useEffect(() => {
    if (prevTabRef.current !== activeTab) {
      prevTabRef.current = activeTab;
      pause(true);
    }
  }, [activeTab, pause]);

  // Pause when page becomes hidden.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && playingRef.current) {
        pause(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [pause]);

  const scheduleNextRef = useRef<() => void>(() => {});
  const executeStep = useCallback((lockOverride?: FixedCanopyLock | null, singleStep = false) => {
    const cur = latestRef.current;
    const nextMinutes = cur.minutes + PLAY_DAY_STEP_MIN;
    if (nextMinutes > MAX_SLIDER_MINUTES) {
      pause(false);
      return;
    }

    if (cur.activeTab === 'shadegap') {
      const lock = lockOverride ?? fixedLockRef.current;
      if (!lock) {
        pause(false);
        return;
      }
      waitingRef.current = true;
      cur.onStepMinutes(nextMinutes);
      cur.onEvaluateFixed(nextMinutes, cur.season, lock.edgeIndices, () => {
        waitingRef.current = false;
        if (singleStep) {
          playingRef.current = false;
          setPlaying(false);
          return;
        }
        if (!playingRef.current) return;
        if (nextMinutes >= MAX_SLIDER_MINUTES) {
          playingRef.current = false;
          setPlaying(false);
          return;
        }
        scheduleNextRef.current();
      });
    } else {
      cur.onStepMinutes(nextMinutes);
      if (singleStep || nextMinutes >= MAX_SLIDER_MINUTES) {
        playingRef.current = false;
        setPlaying(false);
        return;
      }
      scheduleNextRef.current();
    }
  }, [pause]);

  scheduleNextRef.current = () => {
    clearTimer();
    if (!playingRef.current || waitingRef.current) return;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (!playingRef.current || waitingRef.current) return;
      executeStep(undefined, false);
    }, PLAY_DAY_INTERVAL_MS);
  };

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  const toggle = useCallback(() => {
    const cur = latestRef.current;
    if (playingRef.current) {
      pause(false);
      return;
    }

    const reduced = prefersReducedMotion();
    let activeLock = fixedLockRef.current;

    if (cur.activeTab === 'shadegap') {
      if (!activeLock) {
        if (!cur.canStartShadeGap) return;
        const first3 = cur.currentPrimaryCanopies.slice(0, 3);
        activeLock = {
          chosenAtMinutes: cur.minutes,
          edgeIndices: first3.map((c) => c.edgeIndex),
          canopies: first3,
        };
        setFixedLock(activeLock);
        fixedLockRef.current = activeLock;
      }
    }

    const atEnd = cur.minutes >= MAX_SLIDER_MINUTES;
    if (atEnd) {
      if (cur.activeTab === 'shadegap' && activeLock) {
        cur.onStepMinutes(MIN_SLIDER_MINUTES);
        if (reduced) {
          cur.onEvaluateFixed(MIN_SLIDER_MINUTES, cur.season, activeLock.edgeIndices, () => {});
          return;
        }
        setPlaying(true);
        playingRef.current = true;
        waitingRef.current = true;
        cur.onEvaluateFixed(MIN_SLIDER_MINUTES, cur.season, activeLock.edgeIndices, () => {
          waitingRef.current = false;
          if (!playingRef.current) return;
          scheduleNextRef.current();
        });
        return;
      }
      cur.onStepMinutes(MIN_SLIDER_MINUTES);
      if (reduced) return;
    }

    if (reduced) {
      executeStep(activeLock, true);
      return;
    }

    setPlaying(true);
    playingRef.current = true;
    scheduleNextRef.current();
  }, [executeStep, pause]);

  return {
    playing,
    fixedLock,
    toggle,
    pause,
  };
}
