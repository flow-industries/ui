import { expect, test } from "@playwright/test";
import {
  type ActiveAction,
  actionHeadline,
  anchorFor,
  elapsedSeconds,
  type FocusSessionState,
  focusSessionReducer,
  formatElapsed,
  INITIAL_FOCUS_STATE,
  shouldReanchor,
} from "../src/focus/core";

const T0 = 1_700_000_000_000;

function anchorOf(state: FocusSessionState) {
  if (!state.anchor) throw new Error("expected an anchor");
  return state.anchor;
}

function active(overrides: Partial<ActiveAction> = {}): ActiveAction {
  return {
    sessionId: "s1",
    source: "game.action.meditation",
    label: "Meditate",
    surface: "talk",
    startedAt: new Date(T0).toISOString(),
    paused: false,
    accruedSeconds: 100,
    priorMinutes: 0,
    flowScore: 3,
    subject: null,
    ...overrides,
  };
}

test.describe("clock anchor", () => {
  test("extrapolates accrued seconds from the read time", () => {
    const anchor = anchorFor(active(), T0);
    expect(elapsedSeconds(anchor, T0)).toBe(100);
    expect(elapsedSeconds(anchor, T0 + 12_500)).toBe(112.5);
    expect(elapsedSeconds(anchor, T0 - 5_000)).toBe(100);
  });

  test("a paused anchor does not advance", () => {
    const anchor = anchorFor(active({ paused: true }), T0);
    expect(elapsedSeconds(anchor, T0 + 60_000)).toBe(100);
  });

  test("re-anchors only on a pause flip or a material disagreement", () => {
    const anchor = anchorFor(active(), T0);
    expect(
      shouldReanchor(anchor, active({ accruedSeconds: 110 }), T0 + 10_500),
    ).toBe(false);
    expect(
      shouldReanchor(anchor, active({ accruedSeconds: 100 }), T0 + 10_000),
    ).toBe(true);
    expect(
      shouldReanchor(anchor, active({ accruedSeconds: 100, paused: true }), T0),
    ).toBe(true);
  });
});

test.describe("formatElapsed", () => {
  test("renders mm:ss and rolls into hours", () => {
    expect(formatElapsed(0)).toBe("00:00");
    expect(formatElapsed(5.9)).toBe("00:05");
    expect(formatElapsed(65)).toBe("01:05");
    expect(formatElapsed(3599)).toBe("59:59");
    expect(formatElapsed(3600)).toBe("1:00:00");
    expect(formatElapsed(-4)).toBe("00:00");
  });
});

test.describe("focusSessionReducer", () => {
  test("a read resolves the unknown phase either way", () => {
    const idle = focusSessionReducer(INITIAL_FOCUS_STATE, {
      type: "read",
      active: null,
      at: T0,
    });
    expect(idle.phase).toBe("idle");
    expect(idle.anchor).toBeNull();

    const running = focusSessionReducer(INITIAL_FOCUS_STATE, {
      type: "read",
      active: active(),
      at: T0,
    });
    expect(running.phase).toBe("active");
    expect(running.anchor).toEqual({
      accruedSeconds: 100,
      paused: false,
      readAt: T0,
    });
  });

  test("a re-read of the same session keeps the anchor when the clocks agree", () => {
    const first = focusSessionReducer(INITIAL_FOCUS_STATE, {
      type: "read",
      active: active(),
      at: T0,
    });
    const second = focusSessionReducer(first, {
      type: "read",
      active: active({ accruedSeconds: 130 }),
      at: T0 + 30_400,
    });
    expect(second.anchor).toBe(first.anchor);
    const drifted = focusSessionReducer(first, {
      type: "read",
      active: active({ accruedSeconds: 90 }),
      at: T0 + 30_000,
    });
    expect(drifted.anchor?.accruedSeconds).toBe(90);
  });

  test("pause freezes the extrapolated clock and resume restarts it", () => {
    let state = focusSessionReducer(INITIAL_FOCUS_STATE, {
      type: "started",
      session: active({ accruedSeconds: 0 }),
      at: T0,
    });
    state = focusSessionReducer(state, { type: "paused", at: T0 + 10_000 });
    expect(state.active?.paused).toBe(true);
    expect(state.anchor).toEqual({
      accruedSeconds: 10,
      paused: true,
      readAt: T0 + 10_000,
    });
    expect(elapsedSeconds(anchorOf(state), T0 + 50_000)).toBe(10);
    state = focusSessionReducer(state, { type: "resumed", at: T0 + 50_000 });
    expect(state.active?.paused).toBe(false);
    expect(elapsedSeconds(anchorOf(state), T0 + 55_000)).toBe(15);
  });

  test("finish clears the session and keeps the summary until dismissed", () => {
    let state: FocusSessionState = focusSessionReducer(INITIAL_FOCUS_STATE, {
      type: "started",
      session: active({ subject: { id: "sub", name: "Chinese", field: null } }),
      at: T0,
    });
    state = focusSessionReducer(state, {
      type: "finished",
      result: { ok: true, xpGranted: 12, durationSeconds: 300 },
      at: T0 + 300_000,
    });
    expect(state.phase).toBe("idle");
    expect(state.active).toBeNull();
    expect(state.finished).toEqual({
      source: "game.action.meditation",
      label: "Meditate",
      subject: { id: "sub", name: "Chinese", field: null },
      xpGranted: 12,
      durationSeconds: 300,
    });
    state = focusSessionReducer(state, { type: "dismiss-finished" });
    expect(state.finished).toBeNull();
  });

  test("a conflict parks the other session until dismissed or replaced", () => {
    const other = active({ sessionId: "game-1", surface: "game" });
    let state = focusSessionReducer(INITIAL_FOCUS_STATE, {
      type: "conflict",
      active: other,
    });
    expect(state.conflict).toBe(other);
    expect(state.busy).toBe(false);
    state = focusSessionReducer(state, {
      type: "started",
      session: active({ sessionId: "s2" }),
      at: T0,
    });
    expect(state.conflict).toBeNull();
    expect(state.active?.sessionId).toBe("s2");
  });

  test("request failures release busy and flag failed; the next request clears it", () => {
    let state = focusSessionReducer(INITIAL_FOCUS_STATE, { type: "request" });
    expect(state.busy).toBe(true);
    state = focusSessionReducer(state, { type: "request-failed" });
    expect(state).toMatchObject({ busy: false, failed: true });
    state = focusSessionReducer(state, { type: "request" });
    expect(state.failed).toBe(false);
  });
});

test.describe("actionHeadline", () => {
  test("joins the label and the subject", () => {
    expect(actionHeadline(active(), "Focus")).toBe("Meditate");
    expect(
      actionHeadline(
        active({
          label: "Practice",
          subject: { id: "x", name: "Chinese", field: "languages/chinese" },
        }),
        "Focus",
      ),
    ).toBe("Practice · Chinese");
    expect(actionHeadline(active({ label: null }), "Focus")).toBe("Focus");
  });
});
