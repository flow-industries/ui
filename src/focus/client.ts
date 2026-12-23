import { z } from "zod/mini";
import type {
  ActiveSessionConflict,
  FocusApi,
  StartActionResult,
  UserActionSurface,
} from "./types";

/** Any refused practice request. `reason` is the server's machine-readable code
 * (`name_taken`, `subject_limit`, `rate_limited`, ...). */
export class FocusRequestError extends Error {
  readonly status: number;
  readonly reason: string | undefined;

  constructor(status: number, reason?: string) {
    super(reason ?? `Request failed (${status})`);
    this.name = "FocusRequestError";
    this.status = status;
    this.reason = reason;
  }
}

/** Whether a start ran into a running session instead of opening one. */
export function isActiveSessionConflict(
  result: StartActionResult,
): result is ActiveSessionConflict {
  return "error" in result;
}

export interface PracticeClientOptions {
  /** Recorded on every session this client starts. */
  surface: UserActionSurface;
  /** Defaults to `/api/practice` on the page's own origin. */
  baseUrl?: string | undefined;
  fetch?: ((url: string, init: RequestInit) => Promise<Response>) | undefined;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

const refusalSchema = z.object({ error: z.string() });

/** The practice API over HTTP. Requests are same-origin by default, so the
 * page's session cookie identifies the person and no credential reaches the
 * browser. Create it once and keep the instance stable. */
export function createPracticeClient({
  surface,
  baseUrl = "/api/practice",
  fetch: send = (url, init) => globalThis.fetch(url, init),
}: PracticeClientOptions): FocusApi {
  async function exchange(method: Method, path: string, body?: string) {
    const response = await send(
      `${baseUrl}${path}`,
      body === undefined
        ? { method }
        : {
            method,
            headers: { "Content-Type": "application/json" },
            body,
          },
    );
    const payload: unknown = await response.json().catch(() => null);
    const refusal = refusalSchema.safeParse(payload);
    return {
      ok: response.ok,
      status: response.status,
      payload,
      reason: refusal.success ? refusal.data.error : undefined,
    };
  }

  async function request<T>(
    method: Method,
    path: string,
    body?: string,
  ): Promise<T> {
    const answer = await exchange(method, path, body);
    if (!answer.ok) throw new FocusRequestError(answer.status, answer.reason);
    /* SAFETY: each caller names the response type of the route it just called. */
    return answer.payload as T;
  }

  const subjectPath = (id: string) => `/subjects/${encodeURIComponent(id)}`;

  return {
    catalog: () => request("GET", "/actions"),
    active: () => request("GET", "/active"),
    async start(input) {
      const answer = await exchange(
        "POST",
        "/start",
        JSON.stringify({
          ...input,
          sessionId: input.sessionId ?? crypto.randomUUID(),
          surface,
        }),
      );
      const conflict =
        answer.status === 409 && answer.reason === "active_session";
      if (!answer.ok && !conflict)
        throw new FocusRequestError(answer.status, answer.reason);
      /* SAFETY: /start answers a session, or the conflict just recognised. */
      return answer.payload as StartActionResult;
    },
    event: (input) => request("POST", "/event", JSON.stringify(input)),
    finish: (input) => request("POST", "/finish", JSON.stringify(input)),
    studyCatalog: () => request("GET", "/catalog"),
    subjects: (options) =>
      request("GET", options?.archived ? "/subjects?archived=1" : "/subjects"),
    createSubject: (input) =>
      request("POST", "/subjects", JSON.stringify(input)),
    updateSubject: (id, patch) =>
      request("PATCH", subjectPath(id), JSON.stringify(patch)),
    deleteSubject: (id) => request("DELETE", subjectPath(id)),
    summary: (range) =>
      request("GET", `/summary?${new URLSearchParams({ range })}`),
    sessions({ subject, before, limit }) {
      const query = new URLSearchParams({ subject });
      if (before !== undefined) query.set("before", before);
      if (limit !== undefined) query.set("limit", String(limit));
      return request("GET", `/sessions?${query}`);
    },
    checkIns: ({ subject, from, to }) =>
      request(
        "GET",
        `/check-ins?${new URLSearchParams({ subject, from, to })}`,
      ),
    setCheckIn: (id, date, input) =>
      request(
        "PUT",
        `${subjectPath(id)}/check-ins/${encodeURIComponent(date)}`,
        JSON.stringify(input),
      ),
  };
}
