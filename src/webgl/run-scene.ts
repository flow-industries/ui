import { SCENE_LOOKS, type SceneLook } from "./looks";

const SLOW_FRAME = 1 / 28;
const START = 24;
const ARRIVAL = 2.6;
/** How fast the camera travels to a new place. It is there in about two seconds. */
const TRAVEL = 3.2;

/** Everything a scene needs to know to draw one frame. */
export interface SceneMoment {
  /** Where the camera looks, from -1 to 1: the visitor's gaze and a slow drift of its own. */
  x: number;
  y: number;
  /** The visitor's gaze alone, eased. Lean controls with this one, so they rest when the mouse does. */
  gaze: Readonly<{ x: number; y: number }>;
  seconds: number;
  /** 0 in the light theme, 1 in the dark one, and in between while it changes. */
  night: number;
  /** 1 while the camera is still far back, 0 once it has arrived. */
  approach: number;
  /** The camera's place on its path: `place` of the canvas, eased while it travels. */
  place: number;
  /** This frame stands alone, under reduced motion: refine it now, as no other follows. */
  isStill: boolean;
  look: SceneLook;
  /** Canvas pixels per CSS pixel. Size details with it, so they look the same on every screen. */
  dots: number;
}

export interface SceneRenderer {
  /** Whether the shaders have compiled (`areCompiled`). */
  isReady: () => boolean;
  /** Sets the canvas and every texture that follows its size. */
  resize: (width: number, height: number) => void;
  draw: (moment: SceneMoment) => void;
}

/** Builds a scene on a canvas, or returns `null` where the graphics card can't. `look` is the first one it will draw. */
export type CreateScene = (
  canvas: HTMLCanvasElement,
  look: SceneLook,
) => SceneRenderer | null;

/**
 * Runs a scene: waits for its shaders, follows the pointer and the page's `.dark` class, pauses
 * out of view, draws fewer pixels on a slow device, and holds one frame under reduced motion.
 * Sets `data-ready` on the canvas after the first frame.
 */
export function runScene(
  canvas: HTMLCanvasElement,
  create: CreateScene,
  firstLook: SceneLook,
  onDraw?: (moment: SceneMoment) => void,
  firstPlace = 0,
) {
  const scene = create(canvas, firstLook);
  if (!scene) return null;

  const page = document.documentElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const controller = new AbortController();
  const { signal } = controller;
  const isDark = () => (page.classList.contains("dark") ? 1 : 0);
  const aim = { x: 0, y: 0 };
  const gaze = { x: 0, y: 0 };
  let look = firstLook;
  let goalPlace = firstPlace;
  let place = firstPlace;
  let speed = 0;
  let night = isDark();
  let isVisible = false;
  let frame = 0;
  let before = 0;
  let arrivedAt = 0;
  let sharpness: number = SCENE_LOOKS[look].sharpness;
  let pace = 1 / 60;

  /** A critically damped spring: it starts and stops softly, and can turn around halfway. */
  const travel = (elapsed: number) => {
    const gap = place - goalPlace;
    const pull = speed + TRAVEL * gap;
    const fade = Math.exp(-TRAVEL * elapsed);
    place = goalPlace + (gap + pull * elapsed) * fade;
    speed = (speed - TRAVEL * pull * elapsed) * fade;
  };
  const draw = (now: number) => {
    const elapsed = Math.min((now - before) / 1000, 0.1);
    before = now;
    const isStill = calm.matches;
    const ease = isStill ? 1 : 1 - Math.exp(-elapsed * 4.5);
    gaze.x += ((isStill ? 0 : aim.x) - gaze.x) * ease;
    gaze.y += ((isStill ? 0 : aim.y) - gaze.y) * ease;
    const goal = isDark();
    night = isStill
      ? goal
      : night + (goal - night) * (1 - Math.exp(-elapsed * 2.4));
    if (isStill) {
      place = goalPlace;
      speed = 0;
    } else travel(elapsed);
    arrivedAt ||= now;
    const left = Math.max(1 - (now - arrivedAt) / 1000 / ARRIVAL, 0);
    const seconds = isStill ? START : START + now / 1000;
    const moment: SceneMoment = {
      x: gaze.x + (isStill ? 0 : 0.16 * Math.sin(seconds * 0.23)),
      y: gaze.y + (isStill ? 0 : 0.16 * Math.sin(seconds * 0.31)),
      gaze,
      seconds,
      night,
      approach: isStill ? 0 : left ** 4,
      place,
      isStill,
      look,
      dots: canvas.width / Math.max(canvas.clientWidth, 1),
    };
    scene.draw(moment);
    onDraw?.(moment);
  };
  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio, sharpness);
    scene.resize(
      Math.max(1, Math.round(canvas.clientWidth * ratio)),
      Math.max(1, Math.round(canvas.clientHeight * ratio)),
    );
  };
  const keepUp = (elapsed: number) => {
    pace += (elapsed - pace) * 0.03;
    if (pace < SLOW_FRAME || sharpness <= 1) return;
    sharpness = Math.max(
      Math.min(sharpness, window.devicePixelRatio) * 0.75,
      1,
    );
    pace = 1 / 60;
    resize();
  };
  const loop = (now: number) => {
    keepUp(Math.min((now - before) / 1000, 0.1));
    draw(now);
    frame = isVisible && !calm.matches ? requestAnimationFrame(loop) : 0;
  };
  const wake = () => {
    if (canvas.dataset.ready === undefined) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(loop);
  };

  const sizes = new ResizeObserver(() => {
    resize();
    draw(performance.now());
    canvas.dataset.ready = "";
  });
  const visibility = new IntersectionObserver((entries) => {
    isVisible = entries.some((entry) => entry.isIntersecting);
    wake();
  });
  const theme = new MutationObserver(wake);
  const begin = () => {
    if (!scene.isReady()) {
      frame = requestAnimationFrame(begin);
      return;
    }
    sizes.observe(canvas);
    visibility.observe(canvas);
    theme.observe(page, { attributeFilter: ["class"] });
  };
  begin();

  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse") return;
      aim.x = (event.clientX / window.innerWidth) * 2 - 1;
      aim.y = (event.clientY / window.innerHeight) * 2 - 1;
    },
    { passive: true, signal },
  );
  page.addEventListener(
    "pointerleave",
    () => {
      aim.x = 0;
      aim.y = 0;
    },
    { signal },
  );
  calm.addEventListener("change", wake, { signal });
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      cancelAnimationFrame(frame);
      delete canvas.dataset.ready;
    },
    { signal },
  );

  return {
    setLook(next: SceneLook) {
      if (next === look) return;
      look = next;
      sharpness = SCENE_LOOKS[look].sharpness;
      if (canvas.dataset.ready === undefined) return;
      resize();
      wake();
    },
    setPlace(next: number) {
      if (next === goalPlace) return;
      goalPlace = next;
      wake();
    },
    stop() {
      cancelAnimationFrame(frame);
      controller.abort();
      sizes.disconnect();
      visibility.disconnect();
      theme.disconnect();
    },
  };
}
