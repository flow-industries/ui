/** Shapes the practice client, the provider and a practice server exchange. */

/** Where a session was started. */
export type ActionSurface = "game" | "talk" | "web";

/** The surfaces a web client may start a session from. */
export type UserActionSurface = Exclude<ActionSurface, "game">;

/** How an action turns activity into XP: a flat amount, XP per minute, or a
 * curve that saturates over the day. */
export type XpMode = "fixed" | "linear" | "consistency";

/** The curve parameters `estimateActionXp` reads. */
export interface ActionCurve {
  mode: XpMode;
  base: number;
  tauMinutes?: number | undefined;
  dailyCapXp?: number | undefined;
  minDurationSeconds?: number | undefined;
  flowMultiplier: boolean;
}

/** One action a person can start. */
export interface ActionCatalogEntry extends ActionCurve {
  id: string;
  label: string;
  description: string;
  userStartable: boolean;
  requiresSubject: boolean;
}

export interface ActionCatalogResponse {
  actions: ActionCatalogEntry[];
}

/** The subject a session is attributed to. It resolves after archiving too, so
 * history keeps its name. */
export interface ActionSubjectRef {
  id: string;
  name: string;
  field: string | null;
}

/** The person's running session. */
export interface ActiveAction {
  sessionId: string;
  source: string;
  label: string | null;
  surface: ActionSurface;
  /** ISO timestamp of the session's start. */
  startedAt: string;
  paused: boolean;
  accruedSeconds: number;
  subject: ActionSubjectRef | null;
  /** Minutes already credited to this source today, so a day-cumulative curve
   * starts from the right point. */
  priorMinutes: number;
  /** The XP multiplier, or null when it is unknown: no XP is shown then. */
  flowScore: number | null;
}

/** What a live estimate is computed from. */
export interface XpEstimateContext {
  elapsedSeconds: number;
  priorMinutes: number;
  flowScore: number;
}

/** A start as the UI requests it; the client adds its own surface. */
export interface StartFocusRequest {
  source: string;
  /** Idempotency key for the whole session; the client mints a UUID when it is
   * omitted. */
  sessionId?: string | undefined;
  subjectId?: string | undefined;
  /** Finish the running session before starting this one. */
  replace?: boolean | undefined;
}

export interface StartActionResponse {
  session: ActiveAction;
}

/** The 409 body of a start: the session already running. */
export interface ActiveSessionConflict {
  error: "active_session";
  active: ActiveAction;
}

/** The 409 is a value, not an error: the next step is a "switch?" prompt. */
export type StartActionResult = StartActionResponse | ActiveSessionConflict;

export type ActionTransitionKind =
  | "pause"
  | "resume"
  | "focus_lost"
  | "focus_gained";

export interface ActionEventRequest {
  sessionId: string;
  kind: ActionTransitionKind;
}

/** `recorded` is false when the transition changed nothing. */
export interface ActionEventResponse {
  ok: true;
  recorded: boolean;
}

export interface FinishActionRequest {
  sessionId: string;
}

export interface FinishActionResponse {
  ok: true;
  /** Null when the grant is not known yet; 0 when the session earned none. */
  xpGranted: number | null;
  durationSeconds: number;
}

/** One predefined thing a person can practice. `slug` is `category/field`,
 * lowercase ASCII and stable; `label` and `aliases` are display and search
 * only. */
export interface StudyField {
  slug: string;
  label: string;
  aliases?: readonly string[] | undefined;
}

export interface StudyCategory {
  slug: string;
  label: string;
  fields: readonly StudyField[];
}

export interface StudyCatalog {
  version: number;
  categories: readonly StudyCategory[];
}

export type StudyTrackingMode = "duration" | "check-in";
export type StudyVisibility = "public" | "private";

/** `field` is a catalog field slug, a bare category slug, or null for a subject
 * the catalog has no home for. `name` is the person's own words for it. */
export interface StudySubject {
  trackingMode?: StudyTrackingMode | undefined;
  visibility?: StudyVisibility | undefined;
  id: string;
  field: string | null;
  name: string;
  archivedAt: string | null;
  createdAt: string;
  lastUsedAt: string;
}

export interface ListStudySubjectsOptions {
  /** Include archived subjects after the live ones. */
  archived?: boolean | undefined;
}

export interface StudySubjectList {
  trackingModes?: StudyTrackingMode[] | undefined;
  supportsPrivate?: boolean | undefined;
  meditationVisibility?: StudyVisibility | undefined;
  pendingSessions?: number | undefined;
  subjects: StudySubject[];
}

export interface StudySubjectResponse {
  subject: StudySubject;
}

/** `name` defaults to the field's label. */
export interface CreateStudySubjectInput {
  visibility?: StudyVisibility | undefined;
  trackingMode?: StudyTrackingMode | undefined;
  field?: string | null | undefined;
  name?: string | undefined;
}

export interface UpdateStudySubjectInput {
  visibility?: StudyVisibility | undefined;
  trackingMode?: StudyTrackingMode | undefined;
  name?: string | undefined;
  field?: string | null | undefined;
  archived?: boolean | undefined;
}

/** A subject without sessions is removed; one with history is archived. */
export type StudySubjectRemovalResponse =
  | { ok: true; outcome: "deleted"; subject: null }
  | { ok: true; outcome: "archived"; subject: StudySubject };

/** UTC calendar days: `today` is since UTC midnight, `7d` and `30d` end today,
 * `all` is unbounded. */
export type StudyRange = "today" | "7d" | "30d" | "all";

export interface StudySubjectTotals {
  subject: ActionSubjectRef;
  seconds: number;
  focusedSeconds: number;
  sessions: number;
  /** Start of the most recent session counted. */
  lastAt: string;
}

export interface StudyCategoryTotals {
  slug: string;
  label: string;
  seconds: number;
}

/** Finished sessions only, ordered by seconds descending. Sessions without a
 * subject count in `total` only. */
export interface StudySummary {
  range: StudyRange;
  subjects: StudySubjectTotals[];
  categories: StudyCategoryTotals[];
  total: { seconds: number; sessions: number };
}

export interface ListStudySessionsOptions {
  /** The subject's id; an archived subject is readable too. */
  subject: string;
  /** The preceding page's `nextBefore`. */
  before?: string | undefined;
  limit?: number | undefined;
}

export interface StudySessionEntry {
  sessionId: string;
  startedAt: string;
  finishedAt: string;
  seconds: number;
  focusedSeconds: number;
  /** Null when the grant is not known yet. */
  xpGranted: number | null;
  surface: ActionSurface | null;
  note?: string | undefined;
  timed?: boolean | undefined;
  pending?: boolean | undefined;
  excludedFromTotals?: boolean | undefined;
  revision?: string | undefined;
}

/** Newest first; `nextBefore` is null on the last page. */
export interface StudySessionPage {
  sessions: StudySessionEntry[];
  nextBefore: string | null;
}

/** The record's CID, or zero when the day has no record. */
export type StudyCheckInRevision = string | 0;

export interface StudyCheckInDay {
  date: string;
  completed: boolean;
  revision: StudyCheckInRevision;
}

export interface ListStudyCheckInsOptions {
  subject: string;
  from: string;
  to: string;
}

export interface StudyCheckInHistory {
  subjectId: string;
  from: string;
  to: string;
  days: StudyCheckInDay[];
}

export interface SetStudyCheckInInput {
  completed: boolean;
  expectedRevision: StudyCheckInRevision;
}

export interface StudyCheckInResponse extends StudyCheckInDay {
  subjectId: string;
}

/** The data client `FocusProvider` takes. `createPracticeClient` implements it
 * over HTTP; tests and demos implement it directly. */
export interface FocusApi {
  catalog(): Promise<ActionCatalogResponse>;
  /** The person's running session, or null when idle. */
  active(): Promise<ActiveAction | null>;
  /** Resolves to the conflict as a value; every other refusal throws. */
  start(request: StartFocusRequest): Promise<StartActionResult>;
  event(request: ActionEventRequest): Promise<ActionEventResponse>;
  finish(request: FinishActionRequest): Promise<FinishActionResponse>;
  studyCatalog(): Promise<StudyCatalog>;
  subjects(options?: ListStudySubjectsOptions): Promise<StudySubjectList>;
  createSubject(
    request: CreateStudySubjectInput,
  ): Promise<StudySubjectResponse>;
  updateSubject(
    id: string,
    patch: UpdateStudySubjectInput,
  ): Promise<StudySubjectResponse>;
  deleteSubject(id: string): Promise<StudySubjectRemovalResponse>;
  /** Finished time only; the running session is folded in by the caller. */
  summary(range: StudyRange): Promise<StudySummary>;
  /** One subject's finished sessions. */
  sessions(options: ListStudySessionsOptions): Promise<StudySessionPage>;
  checkIns(options: ListStudyCheckInsOptions): Promise<StudyCheckInHistory>;
  setCheckIn(
    subjectId: string,
    date: string,
    input: SetStudyCheckInInput,
  ): Promise<StudyCheckInResponse>;
}
