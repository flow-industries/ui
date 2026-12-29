import type { Blob, Slice } from "./geometry";

export interface Font {
  size: number;
  letterSpacing: string;
  kerning: CanvasFontKerning;
  /** A canvas font, at `size` unless another is given. */
  at: (size?: number) => string;
}

/** Ink to be, in pixels of the page. */
export interface Mark {
  text: string;
  font: Font;
  x: number;
  /** How far its own baseline is below that of the row. */
  drop: number;
}

export interface FontMetrics {
  /** From the top of a text rectangle down to the baseline. */
  ascent: number;
  /** Height of the en dash, which is as thick as the type designer draws a line. */
  dash: number;
  /** How far an o goes through the baseline. */
  overshoot: number;
  /** How far a p goes below the baseline. */
  descent: number;
  /** How far a d rises above the baseline. */
  rise: number;
}

const FINEST = 8;
const WIDEST_CANVAS = 8192;
const STRIP_HEIGHT = 0.6;
const METRICS_SIZE = 200;
const MOST_WIDTHS = 5000;
const HALF_COVERED = 127;
const NO_METRICS: FontMetrics = {
  ascent: 0,
  dash: 0,
  overshoot: 0,
  descent: 0,
  rise: 0,
};

let context: CanvasRenderingContext2D | null = null;
const metricsCache = new Map<string, FontMetrics>();
const widthCache = new Map<string, number>();

function canvas(): CanvasRenderingContext2D | null {
  context ??= document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  return context;
}

/** False, not a throw, in the partial DOMs that unit tests run in. */
export function canMeasureInk(): boolean {
  return (
    "CSS" in globalThis &&
    CSS.supports("clip-path", 'path("M0 0H1V1Z")') &&
    CSS.supports("text-decoration-thickness", "1px") &&
    canvas() !== null
  );
}

export function fontOf(style: CSSStyleDeclaration): Font {
  const size = Number.parseFloat(style.fontSize);
  const caps = style.fontVariantCaps === "small-caps" ? "small-caps " : "";
  const at = (wanted = size) =>
    `${style.fontStyle} ${caps}${style.fontWeight} ${wanted}px ${style.fontFamily}`;
  return {
    size,
    letterSpacing:
      style.letterSpacing === "normal" ? "0px" : style.letterSpacing,
    kerning: style.fontKerning === "none" ? "none" : "auto",
    at,
  };
}

function apply(target: CanvasRenderingContext2D, font: Font) {
  target.font = font.at();
  target.fontKerning = font.kerning;
  if ("letterSpacing" in target) target.letterSpacing = font.letterSpacing;
}

export function textWidth(text: string, font: Font): number {
  const key = `${font.at()} ${font.letterSpacing} ${font.kerning} ${text}`;
  const known = widthCache.get(key);
  if (known !== undefined) return known;
  const target = canvas();
  if (!target) return 0;
  apply(target, font);
  const { width } = target.measureText(text);
  if (widthCache.size >= MOST_WIDTHS) widthCache.clear();
  widthCache.set(key, width);
  return width;
}

/** Laid out in the page, because browsers round a font's ascent in their own ways. */
function layoutAscent(font: Font): number {
  const probe = document.createElement("span");
  probe.style.cssText =
    "all:initial;position:absolute;visibility:hidden;white-space:nowrap";
  probe.style.font = font.at();
  const marker = document.createElement("span");
  marker.style.cssText = "all:initial;display:inline-block";
  probe.append("x", marker);
  document.documentElement.append(probe);
  const range = document.createRange();
  range.selectNodeContents(probe.firstChild ?? probe);
  const ascent =
    marker.getBoundingClientRect().bottom - range.getBoundingClientRect().top;
  probe.remove();
  return ascent;
}

/** Read from the middle of a drawn dash: Safari only measures down to the baseline. */
function dashHeight(target: CanvasRenderingContext2D, font: Font): number {
  const middle = target.measureText("–").width / 2;
  target.canvas.width = 1;
  target.canvas.height = METRICS_SIZE;
  target.font = font.at(METRICS_SIZE);
  target.fillText("–", -middle, METRICS_SIZE);
  const { data } = target.getImageData(0, 0, 1, METRICS_SIZE);
  let covered = 0;
  for (let index = 3; index < data.length; index += 4) {
    covered += (data[index] ?? 0) / 255;
  }
  return covered;
}

export function metricsOf(font: Font): FontMetrics {
  const key = font.at();
  const known = metricsCache.get(key);
  if (known) return known;
  const target = canvas();
  if (!target) return NO_METRICS;
  const scale = font.size / METRICS_SIZE;
  apply(target, { ...font, letterSpacing: "0px" });
  target.font = font.at(METRICS_SIZE);
  target.textBaseline = "alphabetic";
  const foot = (text: string) =>
    Math.max(0, target.measureText(text).actualBoundingBoxDescent * scale);
  const metrics = {
    ascent: layoutAscent(font),
    overshoot: foot("o"),
    descent: foot("p"),
    rise: target.measureText("d").actualBoundingBoxAscent * scale,
    dash: dashHeight(target, font) * scale,
  };
  metricsCache.set(key, metrics);
  return metrics;
}

export function forgetFonts() {
  metricsCache.clear();
  widthCache.clear();
}

interface Run {
  top: number;
  bottom: number;
  blob: Blob;
}

/** Joins the runs of ink in neighbouring columns into connected blobs. */
function connect(columns: { x: number; runs: [number, number][] }[]): Blob[] {
  const blobs = new Set<Blob>();
  let previous: Run[] = [];
  for (const { x, runs } of columns) {
    const current: Run[] = [];
    for (const [top, bottom] of runs) {
      const slice: Slice = { x, top, bottom };
      const touching = previous.filter(
        (run) => run.top < bottom && run.bottom > top,
      );
      const blob = touching[0]?.blob ?? [];
      blobs.add(blob);
      for (const { blob: other } of touching) {
        if (other === blob) continue;
        blob.push(...other);
        blobs.delete(other);
        for (const run of [...previous, ...current]) {
          if (run.blob === other) run.blob = blob;
        }
      }
      blob.push(slice);
      current.push({ top, bottom, blob });
    }
    previous = current;
  }
  return [...blobs];
}

/**
 * Sets `marks` a second time on a hidden canvas and reads back everything
 * between `top` and the deepest descender, measured from the row's baseline.
 */
export function inkBelow(
  marks: Mark[],
  from: number,
  to: number,
  top: number,
): Blob[] {
  const target = canvas();
  const size = Math.max(...marks.map((mark) => mark.font.size));
  if (!target || !(to > from)) return [];
  const scale = Math.min(
    FINEST,
    Math.max(2, 256 / size),
    WIDEST_CANVAS / (to - from),
  );
  const width = Math.ceil((to - from) * scale);
  const height = Math.ceil((size * STRIP_HEIGHT - top) * scale);
  if (height <= 0) return [];
  target.canvas.width = width;
  target.canvas.height = height;
  target.setTransform(scale, 0, 0, scale, 0, 0);
  target.textBaseline = "alphabetic";
  for (const { text, font, x, drop } of marks) {
    apply(target, font);
    target.fillText(text, x - from, drop - top);
  }
  const { data } = target.getImageData(0, 0, width, height);
  const columns = Array.from({ length: width }, (_, column) => {
    const runs: [number, number][] = [];
    let start = -1;
    for (let line = 0; line <= height; line++) {
      const covered =
        line < height &&
        (data[(line * width + column) * 4 + 3] ?? 0) > HALF_COVERED;
      if (covered && start < 0) start = line;
      if (!covered && start >= 0) {
        runs.push([top + start / scale, top + line / scale]);
        start = -1;
      }
    }
    return { x: from + (column + 0.5) / scale, runs };
  });
  return connect(columns);
}
