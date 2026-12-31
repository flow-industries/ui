import {
  createProgram,
  createTarget,
  createTexture,
  drawScreen,
  type SceneProgram,
} from "./gl";
import { SCREEN_VERTEX } from "./glsl";
import { SCENE_LOOKS, type SceneLook } from "./looks";
import type { SceneMoment } from "./run-scene";

/**
 * Puts a look over a finished scene, using texture unit `unit`. Each frame, draw the last pass
 * into `target(look)`, then call `draw(moment)`.
 */
export function createFinish(gl: WebGL2RenderingContext, unit: number) {
  const picture = createTexture(
    gl,
    unit,
    gl.LINEAR_MIPMAP_LINEAR,
    gl.CLAMP_TO_EDGE,
  );
  const frame = createTarget(gl, picture);
  const programs = new Map<SceneLook, SceneProgram | null>();
  const programOf = (look: SceneLook) => {
    const { fragment } = SCENE_LOOKS[look];
    if (fragment && !programs.has(look))
      programs.set(look, createProgram(gl, SCREEN_VERTEX, fragment));
    return programs.get(look) ?? null;
  };

  return {
    /** Compiles a look ahead of its first use. Pass the result to `areCompiled` with the scene's own programs. */
    programOf,

    resize(width: number, height: number) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        width,
        height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
    },

    /** Where the scene's last pass goes: straight to the canvas when the look is `clean`. */
    target(look: SceneLook) {
      if (!programOf(look)) return null;
      // Unbound while it is drawn into: a texture cannot be read and written at once.
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, null);
      return frame;
    },

    draw({ look, seconds, night, dots }: SceneMoment) {
      const made = programOf(look);
      if (!made) return;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.disable(gl.DEPTH_TEST);
      made.activate();
      gl.uniform1i(made.at("picture"), unit);
      gl.uniform1f(made.at("seconds"), seconds);
      gl.uniform1f(made.at("night"), night);
      gl.uniform1f(made.at("dots"), dots);
      drawScreen(gl);
    },
  };
}
