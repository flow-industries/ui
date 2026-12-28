import {
  type Blob,
  drawnLength,
  freeStretches,
  type LineStyle,
  type Pen,
  type Row,
  swing,
} from "./geometry";
import {
  type Font,
  type FontMetrics,
  fontOf,
  inkBelow,
  type Mark,
  metricsOf,
  textWidth,
} from "./ink";

export interface Drawing {
  rows: Row[];
  pen: Pen;
  color: string;
}

/** The ink of each row as last measured, by what was measured. */
export type InkCache = Map<string, Blob[]>;

export interface LaidOut {
  drawing: Drawing;
  ink: InkCache;
}

interface Word {
  text: string;
  font: Font;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface TextRow {
  words: Word[];
  /** Words right beside the link, whose ink counts too. */
  beside: Word[];
}

/** Turns viewport rectangles into pixels from the corner the line hangs from. */
interface Frame {
  left: number;
  top: number;
  scale: number;
}

const STYLES: readonly LineStyle[] = ["solid", "dotted", "wavy"];
const ATOMIC =
  "audio,button,canvas,iframe,img,input,math,meter,object,picture,progress,select,svg,textarea,video";
const ATOMIC_DISPLAY = /^inline-|^ruby/;
const IDEOGRAPHIC =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
// Safari rounds text rectangles outwards to whole pixels.
const PLACE_TOLERANCE = 1.25;
const WIDTH_TOLERANCE = 2;
const LEAST_KEPT = 0.25;

function lineStyleOf(style: CSSStyleDeclaration): LineStyle | undefined {
  return STYLES.find((name) => name === style.textDecorationStyle);
}

/** The nearest box around the link that lays out lines of its own. */
export function hostOf(link: HTMLElement): HTMLElement {
  let host = link;
  while (host.parentElement && getComputedStyle(host).display === "inline") {
    host = host.parentElement;
  }
  return host;
}

function frameOf(link: HTMLElement, style: CSSStyleDeclaration): Frame | null {
  const first = link.getClientRects()[0];
  const host = hostOf(link);
  if (!first || !host.offsetWidth || !host.offsetHeight) return null;
  const box = host.getBoundingClientRect();
  const across = box.width / host.offsetWidth;
  const down = box.height / host.offsetHeight;
  const rounding = 1 / Math.min(host.offsetWidth, host.offsetHeight);
  if (Math.abs(across - down) > 0.02 + rounding) return null;
  const scale = Math.abs(across - 1) <= 1 / host.offsetWidth ? 1 : across;
  return {
    left: first.left + Number.parseFloat(style.borderLeftWidth) * scale,
    top: first.top + Number.parseFloat(style.borderTopWidth) * scale,
    scale,
  };
}

/** Whether the browser's line is one this pen can draw, on a box it can use. */
function isDrawable(link: HTMLElement, style: CSSStyleDeclaration): boolean {
  if (
    style.textDecorationLine !== "underline" ||
    !lineStyleOf(style) ||
    style.textUnderlinePosition.includes("under") ||
    style.writingMode !== "horizontal-tb" ||
    style.direction !== "ltr"
  ) {
    return false;
  }
  const before = getComputedStyle(link, "::before").content;
  if (before !== "none" && before !== "normal") return false;
  if (style.position !== "static") return true;
  // The line needs a positioned link, which would catch whatever is stretched past it.
  const after = getComputedStyle(link, "::after");
  if (after.content !== "none" && after.position === "absolute") return false;
  return ![...link.querySelectorAll<HTMLElement>("*")].some(
    (child) =>
      child.offsetWidth > 1 && getComputedStyle(child).position === "absolute",
  );
}

function transformed(text: string, transform: string): string {
  if (transform === "uppercase") return text.toUpperCase();
  if (transform === "lowercase") return text.toLowerCase();
  if (transform === "capitalize") {
    return text.replace(/^\P{L}*\p{L}/u, (start) => start.toUpperCase());
  }
  return text;
}

function rectanglesOf(node: Text, start: number, end: number, frame: Frame) {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  return [...range.getClientRects()]
    .filter((rect) => rect.width > 0)
    .map((rect) => ({
      left: (rect.left - frame.left) / frame.scale,
      right: (rect.right - frame.left) / frame.scale,
      top: (rect.top - frame.top) / frame.scale,
      bottom: (rect.bottom - frame.top) / frame.scale,
    }));
}

/** A word that is broken up or cut short, letter by letter. */
function lettersOf(
  node: Text,
  at: number,
  length: number,
  frame: Frame,
  { font, textTransform }: { font: Font; textTransform: string },
): Word[] {
  const letters: Word[] = [];
  let index = at;
  for (const letter of node.data.slice(at, at + length)) {
    const [rect] = rectanglesOf(node, index, index + letter.length, frame);
    index += letter.length;
    if (!rect) continue;
    // Ideographs have ink all along the foot, so the line runs straight on.
    const text = IDEOGRAPHIC.test(letter)
      ? ""
      : transformed(letter, textTransform);
    letters.push({ text, font, ...rect });
  }
  return letters;
}

/** Where an inline element's text begins, to a fraction of a pixel. */
function textStart(element: Element, style: CSSStyleDeclaration, frame: Frame) {
  const box = element.getClientRects()[0];
  if (!box || style.display !== "inline") return Number.NaN;
  return (
    (box.left - frame.left) / frame.scale +
    Number.parseFloat(style.borderLeftWidth) +
    Number.parseFloat(style.paddingLeft)
  );
}

/** The words of `node` between `start` and `end`. */
function wordsOf(
  node: Text,
  frame: Frame,
  start = 0,
  end = node.data.length,
): Word[] {
  const parent = node.parentElement;
  if (!parent) return [];
  const style = getComputedStyle(parent);
  if (style.visibility !== "visible") return [];
  const { textTransform } = style;
  const font = fontOf(style);
  const words: Word[] = [];
  let previous: { word: Word; at: number } | null = null;
  for (const match of node.data.slice(start, end).matchAll(/\S+/g)) {
    const at = start + match.index;
    const { length } = match[0];
    const text = transformed(match[0], textTransform);
    const [rect, ...others] = rectanglesOf(node, at, at + length, frame);
    if (!rect) continue;
    const width = textWidth(text, font);
    if (
      others.length > 0 ||
      IDEOGRAPHIC.test(text) ||
      Math.abs(rect.right - rect.left - width) > WIDTH_TOLERANCE
    ) {
      words.push(
        ...lettersOf(node, at, length, frame, { font, textTransform }),
      );
      previous = null;
      continue;
    }
    let left = Number.NaN;
    if (previous && Math.abs(previous.word.top - rect.top) < 1) {
      const between = node.data.slice(previous.at, at);
      left =
        previous.word.left +
        textWidth(transformed(between, textTransform), font);
    } else if (at === 0 && parent.firstChild === node) {
      left = textStart(parent, style, frame);
    }
    if (!(Math.abs(left - rect.left) <= PLACE_TOLERANCE)) left = rect.left;
    const word: Word = { ...rect, text, font, left, right: left + width };
    words.push(word);
    previous = { word, at };
  }
  return words;
}

/** The link's words in runs, with a break wherever the browser breaks its line. */
function runsOf(node: Node, frame: Frame, runs: Word[][] = [[]]): Word[][] {
  for (const child of node.childNodes) {
    if (child instanceof Text) {
      runs.at(-1)?.push(...wordsOf(child, frame));
    } else if (child instanceof Element) {
      const { display, position, float } = getComputedStyle(child);
      if (display === "none") continue;
      if (position === "absolute" || position === "fixed") continue;
      if (
        child.matches(ATOMIC) ||
        ATOMIC_DISPLAY.test(display) ||
        float !== "none"
      ) {
        runs.push([]);
      } else {
        runsOf(child, frame, runs);
      }
    }
  }
  return runs;
}

function shareRow(a: Word, b: Word): boolean {
  const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return overlap > Math.min(a.bottom - a.top, b.bottom - b.top) / 2;
}

function rowsOf(runs: Word[][]): TextRow[] {
  const rows: TextRow[] = [];
  for (const run of runs) {
    let last: Word | null = null;
    for (const word of run) {
      if (last && shareRow(last, word) && word.left >= last.left) {
        rows.at(-1)?.words.push(word);
      } else {
        rows.push({ words: [word], beside: [] });
      }
      last = word;
    }
  }
  return rows;
}

/** The text that touches the link on either side: a comma has a tail of its own. */
function addNeighbours(link: HTMLElement, rows: TextRow[], frame: Frame) {
  const first = rows[0];
  const last = rows.at(-1);
  if (!first || !last) return;
  const walker = document.createTreeWalker(hostOf(link), NodeFilter.SHOW_TEXT);
  walker.currentNode = link;
  const before = walker.previousNode();
  if (before instanceof Text) {
    const letters = before.data.match(/\S{1,3}$/)?.[0].length ?? 0;
    const words = wordsOf(before, frame, before.length - letters);
    first.beside.push(...words);
  }
  let end: Node = link;
  while (end.lastChild) end = end.lastChild;
  walker.currentNode = end;
  const after = walker.nextNode();
  if (after instanceof Text) {
    const letters = after.data.match(/^\S{1,3}/)?.[0].length ?? 0;
    last.beside.push(...wordsOf(after, frame, 0, letters));
  }
}

function lengthOr(value: string, size: number, otherwise: number): number {
  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed)) return otherwise;
  return value.endsWith("%") ? (parsed / 100) * size : parsed;
}

interface Measures {
  pen: Pen;
  font: Font;
  metrics: FontMetrics;
  /** From the baseline to the top of the line, before it is put on whole pixels. */
  offset: number;
  /** As low as the bottom of the line may be before it meets the next row. */
  lowest: number;
  skipsInk: boolean;
}

function measuresOf(style: CSSStyleDeclaration, room: number): Measures {
  const font = fontOf(style);
  const metrics = metricsOf(font);
  const wanted = Math.max(
    lengthOr(style.textDecorationThickness, font.size, metrics.dash),
    0.5,
  );
  const pixel = 1 / window.devicePixelRatio;
  // A round pen needs two pixels, and those are only thin enough on a dense screen.
  const least = pixel <= 0.5 ? 2 * pixel : pixel;
  const pen: Pen = {
    style: lineStyleOf(style) ?? "solid",
    thickness: Math.max(least, Math.round(wanted / pixel) * pixel),
    room: room * wanted,
  };
  const highest = metrics.overshoot + pen.room + swing(pen);
  const natural = metrics.descent / 2 + metrics.overshoot;
  const lineHeight = lengthOr(style.lineHeight, font.size, font.size * 1.2);
  return {
    pen,
    font,
    metrics,
    offset: Math.max(
      highest,
      lengthOr(style.textUnderlineOffset, font.size, natural),
    ),
    lowest: lineHeight - metrics.rise - pen.room,
    skipsInk: style.textDecorationSkipInk !== "none",
  };
}

function baselineOf({ words }: TextRow, font: Font): number {
  const plain = words.find((word) => word.font.at() === font.at()) ?? words[0];
  return plain ? plain.top + metricsOf(plain.font).ascent : 0;
}

function drawRow(
  row: TextRow,
  frame: Frame,
  measures: Measures,
  known: InkCache,
  ink: InkCache,
): Row {
  const { pen, font, metrics, offset, lowest, skipsInk } = measures;
  const half = pen.thickness / 2;
  const baseline = baselineOf(row, font);
  const start = Math.min(...row.words.map((word) => word.left));
  const length = Math.max(...row.words.map((word) => word.right)) - start;

  const middle = (top: number, least: number) => {
    const { devicePixelRatio: ratio } = window;
    const place = (edge: number) => frame.top + (baseline + edge) * frame.scale;
    const onPixel = (edge: number) =>
      (edge / ratio - frame.top) / frame.scale - baseline;
    const nearest = onPixel(Math.round(place(top) * ratio));
    return (
      half +
      (nearest < least - 0.01
        ? onPixel(Math.ceil(place(top) * ratio))
        : nearest)
    );
  };
  const finish = (y: number, stretches: Row["stretches"]): Row => ({
    y: baseline + y,
    stretches: stretches.map(({ from, to }) => ({
      from: start + from,
      to: start + to,
    })),
  });

  const y = middle(offset, metrics.overshoot + pen.room + swing(pen));
  if (!skipsInk) {
    return finish(y, freeStretches(0, length, y, [], pen));
  }

  const marks: Mark[] = [...row.words, ...row.beside]
    .filter(
      (word) => word.text !== "" && row.words.some((w) => shareRow(w, word)),
    )
    .map((word) => ({
      text: word.text,
      font: word.font,
      x: word.left - start,
      drop: word.top + metricsOf(word.font).ascent - baseline,
    }));
  const reach = pen.room + pen.thickness + swing(pen);
  const key = JSON.stringify([
    marks.map(({ text, font: { letterSpacing, at }, x, drop }) => [
      text,
      at(),
      letterSpacing,
      Math.round(x * 16),
      Math.round(drop * 16),
    ]),
    Math.round(length * 16),
    Math.round(reach * 16),
  ]);
  const blobs =
    known.get(key) ??
    (marks.length > 0
      ? inkBelow(marks, -reach, length + reach, metrics.overshoot + 1 / 8)
      : []);
  ink.set(key, blobs);

  const stretches = freeStretches(0, length, y, blobs, pen);
  const kept = drawnLength(stretches, pen);
  if (kept > length * LEAST_KEPT) return finish(y, stretches);

  const deepest = Math.max(0, ...blobs.flat().map((slice) => slice.bottom));
  const under = deepest + pen.room + swing(pen);
  const below = middle(under, under);
  if (stretches.length > 0 && below + half + swing(pen) > lowest) {
    return finish(y, stretches);
  }
  return finish(below, freeStretches(0, length, below, [], pen));
}

/** The link's line as it should be now, or null if it is better left to the browser. */
export function layOut(
  link: HTMLElement,
  room: number,
  known: InkCache,
): LaidOut | null {
  const style = getComputedStyle(link);
  if (!isDrawable(link, style)) return null;
  const frame = frameOf(link, style);
  if (!frame) return null;
  const rows = rowsOf(runsOf(link, frame));
  if (rows.length === 0) return null;
  addNeighbours(link, rows, frame);
  const measures = measuresOf(style, room);
  const ink: InkCache = new Map();
  return {
    drawing: {
      rows: rows.map((row) => drawRow(row, frame, measures, known, ink)),
      pen: measures.pen,
      color: colorOf(style),
    },
    ink,
  };
}

/** `currentColor` where possible, so that the line follows the words by itself. */
export function colorOf(style: CSSStyleDeclaration): string {
  return style.textDecorationColor === style.color
    ? "currentColor"
    : style.textDecorationColor;
}
