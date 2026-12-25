import { expect, test } from "@playwright/test";
import {
  type ActiveAction,
  createPracticeClient,
  estimateActiveXp,
  FocusRequestError,
  isActiveSessionConflict,
  MEDITATION_SOURCE,
  type StartActionResponse,
  type StudyCheckInResponse,
} from "../src/focus/core";

type Answer =
  | StudyCheckInResponse
  | Partial<StartActionResponse>
  | { error: string; active?: ActiveAction };

interface RecordedCall {
  method: string | undefined;
  url: string;
  body: unknown;
}

function clientAnswering(status: number, answer: Answer) {
  const calls: RecordedCall[] = [];
  const api = createPracticeClient({
    surface: "talk",
    fetch: async (url, init) => {
      calls.push({
        method: init.method,
        url,
        body: init.body ? JSON.parse(String(init.body)) : undefined,
      });
      return Response.json(answer, { status });
    },
  });
  return { api, calls };
}

const session: ActiveAction = {
  sessionId: "11111111-1111-4111-8111-111111111111",
  source: MEDITATION_SOURCE,
  label: "Meditate",
  surface: "talk",
  startedAt: "2026-09-05T12:00:00.000Z",
  paused: false,
  accruedSeconds: 0,
  subject: null,
  priorMinutes: 0,
  flowScore: 3,
};

test("every method calls its route on the page's own origin", async () => {
  const { api, calls } = clientAnswering(200, {});
  await api.catalog();
  await api.active();
  await api.event({ sessionId: "s", kind: "pause" });
  await api.finish({ sessionId: "s" });
  await api.studyCatalog();
  await api.subjects();
  await api.subjects({ archived: true });
  await api.createSubject({ name: "Chinese" });
  await api.updateSubject("s 1", { archived: true });
  await api.deleteSubject("s/1");
  await api.summary("7d");
  await api.sessions({ subject: "s 1" });
  await api.sessions({ subject: "s", before: "a|b", limit: 10 });
  await api.checkIns({ subject: "s", from: "2026-10-01", to: "2026-10-22" });
  await api.setCheckIn("s 1", "2026-10-22", {
    completed: true,
    expectedRevision: 0,
  });
  expect(calls.map(({ method, url, body }) => [method, url, body])).toEqual([
    ["GET", "/api/practice/actions", undefined],
    ["GET", "/api/practice/active", undefined],
    ["POST", "/api/practice/event", { sessionId: "s", kind: "pause" }],
    ["POST", "/api/practice/finish", { sessionId: "s" }],
    ["GET", "/api/practice/catalog", undefined],
    ["GET", "/api/practice/subjects", undefined],
    ["GET", "/api/practice/subjects?archived=1", undefined],
    ["POST", "/api/practice/subjects", { name: "Chinese" }],
    ["PATCH", "/api/practice/subjects/s%201", { archived: true }],
    ["DELETE", "/api/practice/subjects/s%2F1", undefined],
    ["GET", "/api/practice/summary?range=7d", undefined],
    ["GET", "/api/practice/sessions?subject=s+1", undefined],
    [
      "GET",
      "/api/practice/sessions?subject=s&before=a%7Cb&limit=10",
      undefined,
    ],
    [
      "GET",
      "/api/practice/check-ins?subject=s&from=2026-10-01&to=2026-10-22",
      undefined,
    ],
    [
      "PUT",
      "/api/practice/subjects/s%201/check-ins/2026-10-22",
      { completed: true, expectedRevision: 0 },
    ],
  ]);
});

test("clearing a check-in passes back exactly the revision the account returned", async () => {
  const day = {
    subjectId: "piano",
    date: "2026-10-22",
    completed: true,
    revision: "bafyreih75j4kha3okl37ckb5l5zzfj5qd6ftmahcc5qvn27bv3few2hrvu",
  };
  const { api, calls } = clientAnswering(200, day);
  const created = await api.setCheckIn(day.subjectId, day.date, {
    completed: true,
    expectedRevision: 0,
  });
  await api.setCheckIn(day.subjectId, day.date, {
    completed: false,
    expectedRevision: created.revision,
  });
  expect(calls[1]?.body).toEqual({
    completed: false,
    expectedRevision: day.revision,
  });
});

test("a start carries the client's surface and an idempotency key", async () => {
  const { api, calls } = clientAnswering(201, { session });
  const result = await api.start({ source: MEDITATION_SOURCE });
  expect(isActiveSessionConflict(result)).toBe(false);
  expect(calls[0]?.body).toEqual({
    source: MEDITATION_SOURCE,
    surface: "talk",
    sessionId: expect.stringMatching(/^[0-9a-f-]{36}$/),
  });
  await api.start({ source: MEDITATION_SOURCE, sessionId: "mine" });
  expect(calls[1]?.body).toMatchObject({ sessionId: "mine" });
});

test("a running session is a value and any other refusal throws", async () => {
  const conflict = { error: "active_session", active: session };
  expect(
    await clientAnswering(409, conflict).api.start({ source: "action.study" }),
  ).toEqual(conflict);

  const refusal = await clientAnswering(409, { error: "session_id_taken" })
    .api.start({ source: "action.study" })
    .catch((cause: unknown) => cause);
  expect(refusal).toBeInstanceOf(FocusRequestError);
  expect(refusal).toMatchObject({ status: 409, reason: "session_id_taken" });
});

test("a refusal without a JSON body still reports its status", async () => {
  const api = createPracticeClient({
    surface: "web",
    fetch: async () => new Response("Bad gateway", { status: 502 }),
  });
  await expect(api.active()).rejects.toMatchObject({
    status: 502,
    reason: undefined,
  });
});

test("no XP is estimated without a Flow Score", () => {
  const catalog = [
    {
      id: MEDITATION_SOURCE,
      label: "Meditate",
      description: "",
      mode: "linear" as const,
      base: 10,
      flowMultiplier: true,
      userStartable: true,
      requiresSubject: false,
    },
  ];
  expect(estimateActiveXp(catalog, session, 120)).toBe(60);
  expect(
    estimateActiveXp(catalog, { ...session, flowScore: null }, 120),
  ).toBeNull();
  expect(estimateActiveXp([], session, 120)).toBeNull();
});
