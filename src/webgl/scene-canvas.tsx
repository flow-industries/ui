import { type ComponentProps, useEffect, useRef } from "react";
import { cn } from "../utils/cn";
import type { SceneLook } from "./looks";
import { type CreateScene, runScene, type SceneMoment } from "./run-scene";

export interface SceneCanvasProps
  extends Omit<ComponentProps<"div">, "ref" | "children"> {
  /** Builds the scene. Define it outside the component: a new function starts the scene again. */
  scene: CreateScene;
  look?: SceneLook | undefined;
  /** Runs after each frame, for things that move with the scene. Keep React state out of it. */
  onDraw?: ((moment: SceneMoment) => void) | undefined;
}

/**
 * A 3D scene drawn in code, filling its parent. Give the parent the scene's sky as a CSS
 * background: it is there in the first frame, and it stays wherever WebGL is missing.
 */
export function SceneCanvas({
  scene,
  look = "clean",
  onDraw,
  className,
  ...props
}: SceneCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const running = useRef<ReturnType<typeof runScene>>(null);
  const latest = useRef({ look, onDraw });

  useEffect(() => {
    latest.current = { look, onDraw };
    running.current?.setLook(look);
  }, [look, onDraw]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const made = runScene(element, scene, latest.current.look, (moment) =>
      latest.current.onDraw?.(moment),
    );
    running.current = made;
    return () => {
      running.current = null;
      made?.stop();
    };
  }, [scene]);

  return (
    <div
      aria-hidden="true"
      data-slot="scene-canvas"
      className={cn("size-full overflow-hidden", className)}
      {...props}
    >
      <canvas
        ref={canvas}
        data-look={look}
        className="block size-full opacity-0 transition-opacity duration-600 ease-(--ease-out) data-[look=pixel]:[image-rendering:pixelated] data-[ready]:opacity-100"
      />
    </div>
  );
}
