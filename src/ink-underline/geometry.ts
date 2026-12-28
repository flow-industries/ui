export type LineStyle = "solid" | "dotted" | "wavy";

/** A column of ink: where it is along the row, and its extent below the baseline. */
export interface Slice {
  x: number;
  top: number;
  bottom: number;
}

/** The slices of one connected mark, such as a descender or a comma. */
export type Blob = Slice[];

/** Where the middle of the pen may go, from the leftmost place to the rightmost. */
export interface Stretch {
  from: number;
  to: number;
}

export interface Pen {
  style: LineStyle;
  thickness: number;
  /** Clear distance between the rim of the pen and any ink. */
  room: number;
}

export interface Row {
  /** Middle of the line, below the top of the coordinate space. */
  y: number;
  stretches: Stretch[];
}

/** The part of the line that is on the page while it is being rewritten. */
export interface Progress {
  /** The old line is gone up to here. */
  lifted: number;
  /** The new line is there up to here. */
  written: number;
}

export const WHOLE: Progress = { lifted: 0, written: 0 };

const SHORTEST_PIECE = 3;
const DOT_STEP = 2;
const WAVE_STEP = 3.2;
const WAVE_HEIGHT = 0.9;
const WAVE_SAMPLES = 8;

/** How far the middle of the pen strays from the middle of the line. */
export function swing({ style, thickness }: Pen): number {
  return style === "wavy" ? thickness * WAVE_HEIGHT : 0;
}

function waveRadius(step: number, height: number): number {
  return (step ** 2 / 4 + height ** 2) / (2 * height);
}

/** How far the pen is off the middle at places `along` the way from a stretch's end. */
function endSamples(pen: Pen): { along: number; off: number }[] {
  if (pen.style !== "wavy") return [{ along: 0, off: 0 }];
  const step = pen.thickness * WAVE_STEP;
  const height = swing(pen);
  const radius = waveRadius(step, height);
  return Array.from({ length: WAVE_SAMPLES + 1 }, (_, index) => {
    const along = (step * index) / WAVE_SAMPLES;
    const off = Math.sqrt(radius ** 2 - (along - step / 2) ** 2);
    return { along, off: off - (radius - height) };
  });
}

function gap(slice: Slice, low: number, high: number): number {
  return Math.max(0, slice.top - high, low - slice.bottom);
}

/** The places along the line at `y` that `blob` keeps the pen out of. */
function blocked(blob: Blob, pen: Pen, y: number): Stretch | null {
  const reach = pen.room + pen.thickness / 2;
  const height = swing(pen);
  const samples = endSamples(pen);
  let from = Number.POSITIVE_INFINITY;
  let to = Number.NEGATIVE_INFINITY;
  for (const slice of blob) {
    if (gap(slice, y - height, y + height) >= reach) continue;
    let half = 0;
    for (const { along, off } of samples) {
      const distance = gap(slice, y - off, y + off);
      if (distance >= reach) continue;
      half = Math.max(half, Math.sqrt(reach ** 2 - distance ** 2) - along);
    }
    from = Math.min(from, slice.x - half);
    to = Math.max(to, slice.x + half);
  }
  return from <= to ? { from, to } : null;
}

/** What the ink leaves of a line from `from` to `to`, without the crumbs. */
export function freeStretches(
  from: number,
  to: number,
  y: number,
  blobs: Blob[],
  pen: Pen,
): Stretch[] {
  const half = pen.thickness / 2;
  const end = Math.max(from + half, to - half);
  const stops = blobs
    .flatMap((blob) => blocked(blob, pen, y) ?? [])
    .filter((stop) => stop.to > from && stop.from < to)
    .sort((a, b) => a.from - b.from);
  if (stops.length === 0) return [{ from: from + half, to: end }];

  const stretches: Stretch[] = [];
  let at = from + half;
  for (const stop of [...stops, { from: end, to: end }]) {
    const till = Math.min(stop.from, end);
    if (till - at + pen.thickness >= SHORTEST_PIECE * pen.thickness) {
      stretches.push({ from: at, to: till });
    }
    at = Math.max(at, stop.to);
  }
  return stretches;
}

export function drawnLength(stretches: Stretch[], pen: Pen): number {
  return stretches.reduce(
    (sum, { from, to }) => sum + to - from + pen.thickness,
    0,
  );
}

/** The step near `ideal` that divides every length most evenly. */
function sharedStep(lengths: number[], ideal: number): number {
  let best = ideal;
  let least = Number.POSITIVE_INFINITY;
  for (let percent = 85; percent <= 115; percent++) {
    const step = (ideal * percent) / 100;
    const misfit = Math.max(
      ...lengths.map((length) => {
        const count = Math.max(1, Math.round(length / step));
        return Math.abs(length / count / step - 1);
      }),
    );
    if (misfit < least) {
      least = misfit;
      best = step;
    }
  }
  return best;
}

const number = (value: number) => String(Math.round(value * 100) / 100);

function capsule({ from, to }: Stretch, y: number, radius: number): string {
  const r = number(radius);
  const top = number(y - radius);
  const bottom = number(y + radius);
  return `M${number(from)} ${top}H${number(to)}A${r} ${r} 0 0 1 ${number(to)} ${bottom}H${number(from)}A${r} ${r} 0 0 1 ${number(from)} ${top}Z`;
}

/** The outline of a round-ended stroke through arcs that bow up and down in turn. */
function wave(
  start: number,
  step: number,
  first: number,
  last: number,
  y: number,
  pen: Pen,
): string {
  const half = pen.thickness / 2;
  const radius = waveRadius(step, swing(pen));
  const sin = step / 2 / radius;
  const cos = Math.sqrt(1 - sin ** 2);
  const bowsUp = (index: number) => index % 2 === 0;
  const edge = (joint: number, side: 1 | -1) => {
    const lean = bowsUp(joint) ? -1 : 1;
    return `${number(start + joint * step + side * lean * half * sin)} ${number(y - side * half * cos)}`;
  };
  const arc = (index: number, side: 1 | -1) => {
    const r = number(radius + (bowsUp(index) ? side : -side) * half);
    const clockwise = bowsUp(index) === (side === 1) ? 1 : 0;
    return `A${r} ${r} 0 0 ${clockwise} ${edge(side === 1 ? index + 1 : index, side)}`;
  };
  const cap = `A${number(half)} ${number(half)} 0 0 1`;
  let path = `M${edge(first, 1)}`;
  for (let index = first; index < last; index++) path += arc(index, 1);
  path += `${cap} ${edge(last, -1)}`;
  for (let index = last - 1; index >= first; index--) path += arc(index, -1);
  return `${path}${cap} ${edge(first, 1)}Z`;
}

/** The parts of a stretch that starts `before` into the line which are on the page. */
function present(
  { from, to }: Stretch,
  before: number,
  { lifted, written }: Progress,
): Stretch[] {
  const drawn = { from, to: Math.min(to, from + written - before) };
  const left = { from: Math.max(from, from + lifted - before), to };
  if (left.from <= drawn.to) return [{ from, to }];
  return [drawn, left].filter((part) => part.to >= part.from);
}

/** An SVG path of every row's line, as far as it is written. */
export function trace(rows: Row[], pen: Pen, progress = WHOLE): string {
  const half = pen.thickness / 2;
  const step =
    pen.style === "solid"
      ? 0
      : sharedStep(
          rows.flatMap((row) => row.stretches.map(({ from, to }) => to - from)),
          pen.thickness * (pen.style === "wavy" ? WAVE_STEP : DOT_STEP),
        );
  let path = "";
  let before = 0;
  for (const { y, stretches } of rows) {
    for (const stretch of stretches) {
      const length = stretch.to - stretch.from;
      const count = Math.max(1, Math.round(length / (step || length || 1)));
      const spacing = length / count;
      const plain = pen.style === "solid" || spacing < 2 * swing(pen);
      for (const part of present(stretch, before, progress)) {
        if (plain || spacing === 0) {
          path += capsule(part, y, half);
          continue;
        }
        const first = Math.ceil((part.from - stretch.from) / spacing - 1e-6);
        const last = Math.floor((part.to - stretch.from) / spacing + 1e-6);
        if (pen.style === "dotted") {
          for (let index = first; index <= last; index++) {
            const x = stretch.from + index * spacing;
            path += capsule({ from: x, to: x }, y, half);
          }
        } else if (last > first) {
          path += wave(stretch.from, spacing, first, last, y, pen);
        }
      }
      before += length + pen.thickness;
    }
  }
  return path;
}
