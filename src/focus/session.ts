import type {
  ActionSubjectRef,
  ActiveAction,
  FinishActionResponse,
} from "./types";

export interface ClockAnchor {
  accruedSeconds: number;
  paused: boolean;
  readAt: number;
}

export type FocusPhase = "unknown" | "idle" | "active";

/** What Stop leaves behind, shown once before it is dismissed. */
export interface FinishedSummary {
  source: string;
  label: string | null;
  subject: ActionSubjectRef | null;
  xpGranted: number | null;
  durationSeconds: number;
}

export interface FocusSessionState {
  phase: FocusPhase;
  active: ActiveAction | null;
  anchor: ClockAnchor | null;
  finished: FinishedSummary | null;
  /** The other session a plain start ran into, awaiting "switch?". */
  conflict: ActiveAction | null;
  busy: boolean;
  failed: boolean;
}

export type FocusSessionEvent =
  | { type: "read"; active: ActiveAction | null; at: number }
  | { type: "read-failed" }
  | { type: "request" }
  | { type: "request-failed" }
  | { type: "started"; session: ActiveAction; at: number }
  | { type: "conflict"; active: ActiveAction }
  | { type: "paused"; at: number }
  | { type: "resumed"; at: number }
  | { type: "finished"; result: FinishActionResponse; at: number }
  | { type: "dismiss-finished" }
  | { type: "dismiss-conflict" }
  | { type: "reset" };

/** A re-read only replaces the anchor when it moves the display by more than
 * this, so request timing never makes the clock jitter. */
export const REANCHOR_TOLERANCE_SECONDS = 2;

export function anchorFor(active: ActiveAction, readAt: number): ClockAnchor {
  return {
    accruedSeconds: active.accruedSeconds,
    paused: active.paused,
    readAt,
  };
}

export function elapsedSeconds(anchor: ClockAnchor, now: number): number {
  if (anchor.paused) return anchor.accruedSeconds;
  return anchor.accruedSeconds + Math.max(0, now - anchor.readAt) / 1000;
}

/** Whether a fresh server sample should replace the current anchor: yes when
 * the pause state flipped or the server disagrees with the extrapolated clock
 * by more than the tolerance (another surface paused, a replaced session). */
export function shouldReanchor(
  current: ClockAnchor,
  next: ActiveAction,
  now: number,
): boolean {
  if (current.paused !== next.paused) return true;
  return (
    Math.abs(elapsedSeconds(current, now) - next.accruedSeconds) >
    REANCHOR_TOLERANCE_SECONDS
  );
}

/** `mm:ss`, rolling into `h:mm:ss` past an hour. */
export function formatElapsed(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  const mmss = `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return hours > 0 ? `${hours}:${mmss}` : mmss;
}

export const INITIAL_FOCUS_STATE: FocusSessionState = {
  phase: "unknown",
  active: null,
  anchor: null,
  finished: null,
  conflict: null,
  busy: false,
  failed: false,
};

function withActive(
  state: FocusSessionState,
  active: ActiveAction,
  at: number,
): FocusSessionState {
  const sameSession = state.active?.sessionId === active.sessionId;
  const anchor =
    sameSession && state.anchor && !shouldReanchor(state.anchor, active, at)
      ? state.anchor
      : anchorFor(active, at);
  return {
    ...state,
    phase: "active",
    active,
    anchor,
    conflict: null,
    failed: false,
  };
}

export function focusSessionReducer(
  state: FocusSessionState,
  event: FocusSessionEvent,
): FocusSessionState {
  switch (event.type) {
    case "read": {
      if (event.active === null) {
        return {
          ...state,
          phase: "idle",
          active: null,
          anchor: null,
          failed: false,
        };
      }
      return withActive(state, event.active, event.at);
    }
    case "read-failed":
      return { ...state, failed: true };
    case "request":
      return { ...state, busy: true, failed: false };
    case "request-failed":
      return { ...state, busy: false, failed: true };
    case "started":
      return {
        ...withActive(state, event.session, event.at),
        anchor: anchorFor(event.session, event.at),
        busy: false,
        finished: null,
      };
    case "conflict":
      return { ...state, busy: false, conflict: event.active };
    case "paused": {
      if (!state.active || !state.anchor) return { ...state, busy: false };
      const frozen = elapsedSeconds(state.anchor, event.at);
      return {
        ...state,
        busy: false,
        active: { ...state.active, paused: true, accruedSeconds: frozen },
        anchor: { accruedSeconds: frozen, paused: true, readAt: event.at },
      };
    }
    case "resumed": {
      if (!state.active || !state.anchor) return { ...state, busy: false };
      return {
        ...state,
        busy: false,
        active: { ...state.active, paused: false },
        anchor: { ...state.anchor, paused: false, readAt: event.at },
      };
    }
    case "finished": {
      const finished: FinishedSummary | null = state.active
        ? {
            source: state.active.source,
            label: state.active.label,
            subject: state.active.subject,
            xpGranted: event.result.xpGranted,
            durationSeconds: event.result.durationSeconds,
          }
        : null;
      return {
        ...state,
        phase: "idle",
        active: null,
        anchor: null,
        busy: false,
        finished,
      };
    }
    case "dismiss-finished":
      return { ...state, finished: null };
    case "dismiss-conflict":
      return { ...state, conflict: null };
    case "reset":
      return INITIAL_FOCUS_STATE;
  }
}

/** The pill and panel headline: "Meditate", or "Practice · Chinese" when a
 * subject is attached. `fallback` covers a source the catalog no longer
 * labels. */
export function actionHeadline(
  action: Pick<ActiveAction, "label" | "source" | "subject">,
  fallback: string,
): string {
  const label = action.label ?? fallback;
  return action.subject ? `${label} · ${action.subject.name}` : label;
}
