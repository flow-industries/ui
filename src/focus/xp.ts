import type {
  ActionCatalogEntry,
  ActionCurve,
  ActiveAction,
  XpEstimateContext,
} from "./types";

export const FLOW_SCORE_MAX = 10;

export function clampFlowScore(score: number): number {
  return Math.min(FLOW_SCORE_MAX, Math.max(0, Math.trunc(score)));
}

/** The Flow Score IS the XP multiplier: score 10 grants 10x. Floored at 1x so a
 * lapsed player (score 0 or 1) still earns full base XP. */
export function flowMultiplier(flowScore: number): number {
  return Math.max(1, clampFlowScore(flowScore));
}

/** The (unrounded) cumulative pre-multiplier XP a consistency source has earned
 * after `totalMinutes` of activity in the day — a saturating curve toward
 * `base`. A single session's grant is the delta between this at the new and old
 * totals, so the first minutes of the day are worth the most. The live timer
 * uses this raw form for a smooth count-up; grants round it. */
export function consistencyCurve(
  source: Pick<ActionCurve, "base" | "tauMinutes">,
  totalMinutes: number,
): number {
  const tau = source.tauMinutes ?? 40;
  return source.base * (1 - Math.exp(-Math.max(0, totalMinutes) / tau));
}

/**
 * The XP a session of `elapsedSeconds` would grant if it finished now,
 * mirroring the grant service: consistency is the delta on the day-cumulative
 * curve from today's prior minutes, linear is `base` per minute, fixed is flat;
 * below the source's minimum duration it is 0. The Flow Score multiplies the
 * result, and a daily cap bounds it by what is left of the day's ceiling after
 * the prior minutes. Unrounded curve, rounded once at the end, so a count-up
 * advances smoothly and lands on the number the ledger will show.
 */
export function estimateActionXp(
  entry: ActionCurve,
  context: XpEstimateContext,
): number {
  const { elapsedSeconds, priorMinutes, flowScore } = context;
  if (
    entry.minDurationSeconds !== undefined &&
    elapsedSeconds < entry.minDurationSeconds
  ) {
    return 0;
  }
  const elapsedMinutes = Math.max(0, elapsedSeconds) / 60;
  const prior = Math.max(0, priorMinutes);
  const multiplier = entry.flowMultiplier ? flowMultiplier(flowScore) : 1;

  let base: number;
  let priorBase = 0;
  if (entry.mode === "fixed") {
    base = entry.base;
  } else if (entry.mode === "linear") {
    base = entry.base * elapsedMinutes;
    priorBase = entry.base * prior;
  } else {
    base =
      consistencyCurve(entry, prior + elapsedMinutes) -
      consistencyCurve(entry, prior);
    priorBase = consistencyCurve(entry, prior);
  }

  const xp = Math.max(0, Math.round(base * multiplier));
  if (entry.dailyCapXp === undefined) return xp;
  const remaining = Math.max(
    0,
    entry.dailyCapXp - Math.round(priorBase * multiplier),
  );
  return Math.min(xp, remaining);
}

export function catalogEntryFor(
  catalog: readonly ActionCatalogEntry[] | null,
  source: string,
): ActionCatalogEntry | null {
  return catalog?.find((entry) => entry.id === source) ?? null;
}

/** The running session's estimate, or null when its action or Flow Score is
 * unknown and no XP should be shown. */
export function estimateActiveXp(
  catalog: readonly ActionCatalogEntry[] | null,
  active: ActiveAction,
  elapsed: number,
): number | null {
  const entry = catalogEntryFor(catalog, active.source);
  if (!entry || active.flowScore === null) return null;
  return estimateActionXp(entry, {
    elapsedSeconds: elapsed,
    priorMinutes: active.priorMinutes,
    flowScore: active.flowScore,
  });
}
