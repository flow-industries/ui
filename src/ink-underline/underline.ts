import { drawnLength, type Progress, trace } from "./geometry";
import { canMeasureInk, forgetFonts } from "./ink";
import { colorOf, type Drawing, hostOf, type InkCache, layOut } from "./layout";

export interface InkUnderlineOptions {
  /** Which elements inside the root get the line, where CSS underlines them. */
  of?: string | undefined;
  /** Clear distance between the line and any ink, in times its thickness. */
  room?: number | undefined;
  /** Write the line again when its link is hovered or focused by keyboard. */
  rewrite?: boolean | undefined;
}

interface Line {
  link: HTMLElement;
  /** The box whose lines the link is on, once it has been measured. */
  host: HTMLElement | null;
  near: boolean;
  drawing: Drawing | null;
  ink: InkCache;
  /** `requested` until the next frame, then the time the pen set off. */
  rewriting:
    | "requested"
    | { since: number; length: number; fresh: boolean }
    | null;
}

const ATTRIBUTE = "data-ink-underline";
const PROPERTY = "--ink-underline";
const PEN_SPEED = 1.5;
const SHORTEST_REWRITE = 360;
const LONGEST_REWRITE = 800;
const PEN_LAG = 90;
const SHEET_MARGIN = 1;
const PAGE_ATTRIBUTES = ["class", "style", "data-theme"];

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

const eased = (part: number) => {
  const at = clamp(part, 0, 1);
  return at * at * (3 - 2 * at);
};

function setProperty(link: HTMLElement, name: string, value: string) {
  if (link.style.getPropertyValue(name) !== value) {
    link.style.setProperty(name, value);
  }
}

function lengthOf({ rows, pen }: Drawing): number {
  return rows.reduce((sum, row) => sum + drawnLength(row.stretches, pen), 0);
}

function progressAt(
  { since, length, fresh }: Exclude<Line["rewriting"], string | null>,
  now: number,
): Progress | null {
  const duration = clamp(length / PEN_SPEED, SHORTEST_REWRITE, LONGEST_REWRITE);
  const elapsed = now - since;
  if (elapsed >= duration + PEN_LAG) return null;
  return {
    lifted: fresh
      ? Number.POSITIVE_INFINITY
      : eased(elapsed / duration) * length,
    written: eased((elapsed - PEN_LAG) / duration) * length,
  };
}

/** The line is a sheet of colour over the link, cut to shape by a path. */
function paint(
  link: HTMLElement,
  { rows, pen, color }: Drawing,
  progress?: Progress,
) {
  const reach = pen.thickness * 2 + SHEET_MARGIN;
  const stretches = rows.flatMap((row) => row.stretches);
  const left = Math.floor(Math.min(...stretches.map((s) => s.from)) - reach);
  const right = Math.ceil(Math.max(...stretches.map((s) => s.to)) + reach);
  const top = Math.floor(Math.min(...rows.map((row) => row.y)) - reach);
  const bottom = Math.ceil(Math.max(...rows.map((row) => row.y)) + reach);
  const onSheet = rows.map((row) => ({
    y: row.y - top,
    stretches: row.stretches.map(({ from, to }) => ({
      from: from - left,
      to: to - left,
    })),
  }));
  const path = trace(onSheet, pen, progress) || "M0 0Z";
  setProperty(link, `${PROPERTY}-left`, `${left}px`);
  setProperty(link, `${PROPERTY}-top`, `${top}px`);
  setProperty(link, `${PROPERTY}-width`, `${right - left}px`);
  setProperty(link, `${PROPERTY}-height`, `${bottom - top}px`);
  setProperty(link, `${PROPERTY}-color`, color);
  setProperty(link, `${PROPERTY}-path`, `path("${path}")`);
}

function clear(link: HTMLElement) {
  link.removeAttribute(ATTRIBUTE);
  for (const name of ["left", "top", "width", "height", "color", "path"]) {
    link.style.removeProperty(`${PROPERTY}-${name}`);
  }
  if (link.getAttribute("style") === "") link.removeAttribute("style");
}

/**
 * Draws the underlines inside `root` with a round pen that keeps the same
 * distance from the letters on every side. Whatever it cannot draw keeps the
 * browser's underline. Returns a function that gives them all back.
 */
export function inkUnderline(
  root: HTMLElement,
  { of = "a[href]", room = 1.1, rewrite = true }: InkUnderlineOptions = {},
): () => void {
  if (!canMeasureInk()) return () => {};

  const lines = new Map<Element, Line>();
  const stale = new Set<Line>();
  const fading = new Set<Line>();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const listening = new AbortController();
  let frame = 0;

  const schedule = () => {
    frame ||= requestAnimationFrame(tick);
  };
  const refresh = (line: Line) => {
    stale.add(line);
    schedule();
  };
  const refreshWhere = (affected: (line: Line) => boolean) => {
    let any = false;
    for (const line of lines.values()) {
      if (!affected(line)) continue;
      stale.add(line);
      any = true;
    }
    if (any) schedule();
  };
  const refreshAll = () => refreshWhere(() => true);

  // Links inside a scroller of its own are only near with a scroll margin.
  const margin = "100% 0px";
  const nearby: IntersectionObserverInit & { scrollMargin: string } = {
    rootMargin: margin,
    scrollMargin: margin,
  };
  const proximity = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const line = lines.get(target);
      if (line) line.near = isIntersecting;
    }
    schedule();
  }, nearby);
  const size = new ResizeObserver((entries) => {
    const resized = new Set<Element>(entries.map((entry) => entry.target));
    refreshWhere(({ host }) => host !== null && resized.has(host));
  });

  const find = () => {
    const found = new Set<Element>(root.querySelectorAll(of));
    if (root.matches(of)) found.add(root);
    for (const [link, line] of lines) {
      if (found.has(link)) continue;
      proximity.unobserve(link);
      stale.delete(line);
      fading.delete(line);
      lines.delete(link);
      clear(line.link);
    }
    for (const link of found) {
      if (lines.has(link) || !(link instanceof HTMLElement)) continue;
      const line: Line = {
        link,
        host: null,
        near: false,
        drawing: null,
        ink: new Map(),
        rewriting: null,
      };
      lines.set(link, line);
      stale.add(line);
      proximity.observe(link);
    }
  };

  /**
   * A line is drawn from its link's own corner, so only its host's contents can
   * change it. What happens elsewhere can resize the host, which `size` sees.
   */
  const reaches = ({ type, target }: MutationRecord, line: Line) =>
    line.host?.contains(target) ||
    (type === "attributes" && target.contains(line.link));
  const content = new MutationObserver((records) => changed(records));
  const changed = (records: MutationRecord[]) => {
    if (records.length === 0) return;
    if (records.some((record) => record.type !== "characterData")) find();
    refreshWhere((line) => records.some((record) => reaches(record, line)));
    if (stale.size > 0) schedule();
  };
  /** Changes made in `work` are the line's own, and no reason to look again. */
  const unobserved = (work: () => void) => {
    changed(content.takeRecords());
    work();
    content.takeRecords();
  };

  const measure = () => {
    const batch = [...stale].filter((line) => line.near);
    if (batch.length === 0) return;
    for (const line of batch) stale.delete(line);
    // Without the attribute the link has the underline its own CSS gives it.
    for (const { link } of batch) link.removeAttribute(ATTRIBUTE);
    const results = batch.map((line) => ({
      line,
      laidOut: layOut(line.link, room, line.ink),
      host: hostOf(line.link),
    }));
    for (const { line, laidOut, host } of results) {
      if (line.host !== host) {
        line.host = host;
        size.observe(host);
      }
      const fresh = line.drawing === null;
      line.drawing = laidOut?.drawing ?? null;
      line.ink = laidOut?.ink ?? new Map();
      if (!line.drawing) {
        line.rewriting = null;
        clear(line.link);
        continue;
      }
      if (line.rewriting === "requested") {
        const length = lengthOf(line.drawing);
        line.rewriting = { since: performance.now(), length, fresh };
      }
      line.link.setAttribute(ATTRIBUTE, "");
      const { rewriting } = line;
      paint(
        line.link,
        line.drawing,
        (rewriting && progressAt(rewriting, performance.now())) ?? undefined,
      );
    }
  };

  const animate = () => {
    for (const line of lines.values()) {
      const { drawing, rewriting, link } = line;
      if (!drawing || !rewriting || rewriting === "requested") continue;
      const progress = progressAt(rewriting, performance.now());
      if (!progress) line.rewriting = null;
      paint(link, drawing, progress ?? undefined);
    }
    for (const { link, drawing } of fading) {
      if (!drawing) continue;
      drawing.color = colorOf(getComputedStyle(link));
      setProperty(link, `${PROPERTY}-color`, drawing.color);
    }
  };

  function tick() {
    frame = 0;
    unobserved(() => {
      measure();
      animate();
    });
    const writing = [...lines.values()].some(
      ({ rewriting }) => rewriting !== null && rewriting !== "requested",
    );
    if (writing || fading.size > 0) schedule();
  }

  const lineAt = (target: EventTarget | null): Line | undefined => {
    const link = target instanceof Element ? target.closest(of) : null;
    return link ? lines.get(link) : undefined;
  };
  const arrive = (line: Line) => {
    if (rewrite && !calm.matches && line.rewriting === null) {
      line.rewriting = "requested";
    }
    refresh(line);
  };
  const crossed = (event: PointerEvent): Line | undefined => {
    const line = lineAt(event.target);
    const other = event.relatedTarget;
    if (other instanceof Node && line?.link.contains(other)) return undefined;
    return line;
  };

  const options = { signal: listening.signal, passive: true };
  root.addEventListener(
    "pointerover",
    (event) => {
      const line = crossed(event);
      if (!line) return;
      if (event.pointerType === "touch") refresh(line);
      else arrive(line);
    },
    options,
  );
  root.addEventListener(
    "pointerout",
    (event) => {
      const line = crossed(event);
      if (line) refresh(line);
    },
    options,
  );
  root.addEventListener(
    "focusin",
    ({ target }) => {
      const line = lineAt(target);
      if (line?.link.matches(":focus-visible")) arrive(line);
    },
    options,
  );
  root.addEventListener(
    "focusout",
    ({ target }) => {
      const line = lineAt(target);
      if (line) refresh(line);
    },
    options,
  );

  const isColor = ({ propertyName }: TransitionEvent) =>
    propertyName === "color" || propertyName === "text-decoration-color";
  root.addEventListener(
    "transitionrun",
    (event) => {
      const line = lineAt(event.target);
      if (!line || !isColor(event)) return;
      fading.add(line);
      schedule();
    },
    options,
  );
  const settle = (event: Event) => {
    const { target } = event;
    if (!(target instanceof Element)) return;
    if (event instanceof TransitionEvent && isColor(event)) {
      const line = lineAt(target);
      if (line && fading.delete(line)) refresh(line);
      return;
    }
    refreshWhere(
      ({ link, host }) =>
        target.contains(link) || host?.contains(target) === true,
    );
  };
  for (const type of ["transitionend", "transitioncancel", "animationend"]) {
    document.addEventListener(type, settle, options);
  }

  // Zooming and moving to another screen both resize the window's pixels.
  window.addEventListener("resize", refreshAll, options);
  document.fonts.addEventListener(
    "loadingdone",
    () => {
      forgetFonts();
      for (const line of lines.values()) line.ink = new Map();
      refreshAll();
    },
    options,
  );
  const page = new MutationObserver(refreshAll);
  for (const element of [document.documentElement, document.body]) {
    page.observe(element, { attributeFilter: PAGE_ATTRIBUTES });
  }

  content.observe(root, {
    attributeFilter: ["class", "style", "href"],
    characterData: true,
    childList: true,
    subtree: true,
  });
  find();

  return () => {
    cancelAnimationFrame(frame);
    listening.abort();
    content.disconnect();
    page.disconnect();
    proximity.disconnect();
    size.disconnect();
    for (const { link } of lines.values()) clear(link);
    lines.clear();
  };
}
