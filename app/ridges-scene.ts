import {
  areCompiled,
  CREST,
  type CreateScene,
  createFinish,
  createProgram,
  drawScreen,
  NOISE,
  SCREEN_VERTEX,
  TONE,
} from "../src/webgl";

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 screen;
uniform vec2 eye;
uniform float aspect;
uniform float seconds;
uniform float night;
out vec4 result;
${NOISE}${CREST}${TONE}
void main() {
  vec2 p = vec2(screen.x * aspect, screen.y);
  vec3 low = mix(vec3(1.0, 0.5, 0.3), vec3(0.05, 0.11, 0.27), night);
  vec3 high = mix(vec3(0.2, 0.3, 0.68), vec3(0.004, 0.009, 0.036), night);
  vec3 c = mix(low, high, smoothstep(-0.25, 1.0, p.y));
  vec2 at = p - vec2(-0.55 * aspect, 0.42) - eye * 0.01;
  float disc = smoothstep(0.004, -0.004, length(at) - 0.1);
  vec3 lamp = mix(vec3(2.6, 1.5, 0.9), vec3(0.75, 0.8, 0.86), night);
  c += lamp * (disc + 0.2 * exp(-length(at) * 4.5));
  for (int i = 0; i < 6; i++) {
    float near = float(i) / 5.0;
    float x = p.x * mix(3.4, 0.9, near) + float(i) * 17.0 + eye.x * mix(0.02, 0.3, near);
    float height = crest(vec2(x, 3.0)) * 0.5 + crest(vec2(x * 2.7, 9.0)) * 0.17 + noise(vec2(x * 9.0, 1.0)) * 0.05 + noise(vec2(x * 31.0, 5.0)) * 0.012;
    float line = mix(0.02, -0.95, near) + height * mix(0.42, 0.62, near) - eye.y * mix(0.01, 0.09, near);
    float inside = smoothstep(0.004, -0.004, p.y - line);
    vec3 land = mix(vec3(0.035, 0.03, 0.075), vec3(0.003, 0.005, 0.014), night);
    float mist = smoothstep(0.0, 0.55, line - p.y + 0.1 * noise(vec2(x * 1.4 + seconds * 0.05, p.y * 5.0)));
    vec3 air = mix(low, high, 0.3) * mix(0.75, 0.5, near);
    c = mix(c, mix(air, land, near * near * 0.85 + 0.08), inside);
    c = mix(c, air * 1.12, inside * mist * mix(0.75, 0.3, near));
  }
  result = vec4(tone(c) + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;

/** The smallest useful scene: six ridges fading into the air, in one shader. Start from it. */
export const createRidges: CreateScene = (canvas, look) => {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) return null;
  const ridges = createProgram(gl, SCREEN_VERTEX, FRAGMENT);
  if (!ridges) return null;
  const finish = createFinish(gl, 0);
  const programs = [ridges, finish.programOf(look)];

  return {
    isReady: () => areCompiled(gl, programs),
    resize(width, height) {
      canvas.width = width;
      canvas.height = height;
      finish.resize(width, height);
    },
    draw(moment) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, finish.target(moment.look));
      gl.viewport(0, 0, canvas.width, canvas.height);
      ridges.activate();
      gl.uniform2f(
        ridges.at("eye"),
        moment.x + moment.place * 6,
        moment.y - moment.approach - moment.place * 3,
      );
      gl.uniform1f(ridges.at("aspect"), canvas.width / canvas.height);
      gl.uniform1f(ridges.at("seconds"), moment.seconds);
      gl.uniform1f(ridges.at("night"), moment.night);
      drawScreen(gl);
      finish.draw(moment);
    },
  };
};
