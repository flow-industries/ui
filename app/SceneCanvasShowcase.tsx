import { useState } from "react";
import { Button } from "../src/components/ui/button";
import {
  isSceneLook,
  SCENE_LOOKS,
  SceneCanvas,
  type SceneLook,
  VhsFilter,
  vhsFilter,
} from "../src/webgl";
import { createRidges } from "./ridges-scene";

const looks = Object.keys(SCENE_LOOKS).filter(isSceneLook);

export function SceneCanvasShowcase() {
  const [look, setLook] = useState<SceneLook>("vhs");
  const [place, setPlace] = useState(0);

  return (
    <div className="space-y-4" data-testid="scene-canvas-demo">
      <div className="relative h-[32rem] overflow-hidden rounded-3xl bg-linear-to-b from-[#7f8fcb] to-[#f0b8a6] dark:from-[#0d1733] dark:to-[#2a4672]">
        <SceneCanvas
          scene={createRidges}
          look={look}
          place={place}
          className="absolute inset-0"
        />
        <VhsFilter />
        <div
          className="absolute inset-x-0 top-16 mx-auto grid w-fit justify-items-center gap-5"
          style={look === "vhs" ? { filter: vhsFilter } : undefined}
        >
          <p className="text-3xl font-medium text-black dark:text-white">
            Drawn in code
          </p>
          <Button onClick={() => setPlace(1 - place)}>
            {place ? "Go back" : "Continue"}
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {looks.map((name) => (
          <Button
            key={name}
            size="sm"
            variant={name === look ? "default" : "secondary"}
            aria-pressed={name === look}
            onClick={() => setLook(name)}
          >
            {SCENE_LOOKS[name].label}
          </Button>
        ))}
      </div>
    </div>
  );
}
