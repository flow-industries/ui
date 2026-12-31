import {
  createProgram,
  createTarget,
  createTexture,
  drawScreen,
  type SceneProgram,
} from "./gl";
import { SCREEN_VERTEX } from "./glsl";

const GRAIN_SIZE = 512;
const CLOUD_SIZE = 64;

/** A texture the graphics card draws for itself once, so nothing is downloaded. */
export interface BakedTexture {
  program: SceneProgram | null;
  /** Call it once, before the first draw that samples the texture. */
  bake: () => void;
}

const GRAIN_FRAGMENT = `#version 300 es
precision highp float;
in vec2 screen;
out vec4 result;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float tiled(vec2 p, float size) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  #define AT(x, y) hash(mod(i + vec2(x, y), size) + size)
  return mix(mix(AT(0, 0), AT(1, 0), f.x), mix(AT(0, 1), AT(1, 1), f.x), f.y);
}
float rough(vec2 p) {
  float sum = 0.0, a = 0.5;
  for (float size = 4.0; size < 200.0; size *= 2.0) { sum += a * tiled(p * size, size); a *= 0.56; }
  return sum / 1.08;
}
float cracks(vec2 p) {
  float sum = 0.0, a = 0.6;
  for (float size = 5.0; size < 90.0; size *= 2.0) { sum += a * (1.0 - abs(tiled(p * size, size) * 2.0 - 1.0)); a *= 0.5; }
  return sum;
}
void main() {
  vec2 p = screen * 0.5 + 0.5;
  float h = rough(p);
  float e = 1.0 / 512.0;
  vec2 slope = vec2(rough(p + vec2(e, 0)) - h, rough(p + vec2(0, e)) - h) / e;
  result = vec4(clamp((h - 0.5) * 1.5 + 0.5, 0.0, 1.0), cracks(p) * 0.8, slope * 0.045 + 0.5);
}`;

/** A tile of rough stone on `unit`, 512 px with mipmaps: height in r, cracks in g, the slope of the height in ba. */
export function createGrain(
  gl: WebGL2RenderingContext,
  unit: number,
): BakedTexture {
  const program = createProgram(gl, SCREEN_VERTEX, GRAIN_FRAGMENT);
  const texture = createTexture(gl, unit, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
  gl.texStorage2D(gl.TEXTURE_2D, 10, gl.RGBA8, GRAIN_SIZE, GRAIN_SIZE);
  const sharper = gl.getExtension("EXT_texture_filter_anisotropic");
  if (sharper)
    gl.texParameteri(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return {
    program,
    bake() {
      if (!program) return;
      const target = createTarget(gl, texture);
      gl.viewport(0, 0, GRAIN_SIZE, GRAIN_SIZE);
      program.activate();
      drawScreen(gl);
      gl.deleteFramebuffer(target);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
  };
}

const CLOUD_FRAGMENT = `#version 300 es
precision highp float;
in vec2 screen;
uniform float slice;
out vec4 result;
vec3 hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float cells(vec3 p, float size) {
  p *= size;
  vec3 i = floor(p), f = fract(p);
  float nearest = 1.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 o = vec3(x, y, z);
    vec3 r = o + hash3(mod(i + o, size) + size) - f;
    nearest = min(nearest, dot(r, r));
  }
  return 1.0 - sqrt(nearest);
}
float value(vec3 p, float size) {
  p *= size;
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  #define V(a, b, c) hash3(mod(i + vec3(a, b, c), size) + size * 3.0).x
  return mix(mix(mix(V(0,0,0), V(1,0,0), f.x), mix(V(0,1,0), V(1,1,0), f.x), f.y),
             mix(mix(V(0,0,1), V(1,0,1), f.x), mix(V(0,1,1), V(1,1,1), f.x), f.y), f.z);
}
void main() {
  vec3 p = vec3(screen * 0.5 + 0.5, slice);
  float soft = value(p, 4.0) * 0.5 + value(p, 8.0) * 0.3 + value(p, 16.0) * 0.2;
  float billow = cells(p, 4.0) * 0.6 + cells(p, 8.0) * 0.28 + cells(p, 16.0) * 0.12;
  float curl = cells(p, 6.0) * 0.55 + cells(p, 12.0) * 0.3 + cells(p, 24.0) * 0.15;
  result = vec4(clamp(mix(soft, billow, 0.62) * 1.25 - 0.1, 0.0, 1.0), curl, soft, 1.0);
}`;

/** A tiling block of cloud on `unit`, a 64³ `sampler3D`: billows in r, finer curls to carve them with in g, soft noise in b. */
export function createCloudNoise(
  gl: WebGL2RenderingContext,
  unit: number,
): BakedTexture {
  const program = createProgram(gl, SCREEN_VERTEX, CLOUD_FRAGMENT);
  const texture = createTexture(gl, unit, gl.LINEAR, gl.REPEAT, gl.TEXTURE_3D);
  gl.texStorage3D(
    gl.TEXTURE_3D,
    1,
    gl.RGBA8,
    CLOUD_SIZE,
    CLOUD_SIZE,
    CLOUD_SIZE,
  );
  return {
    program,
    bake() {
      if (!program) return;
      const target = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, CLOUD_SIZE, CLOUD_SIZE);
      program.activate();
      for (let i = 0; i < CLOUD_SIZE; i++) {
        gl.framebufferTextureLayer(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          texture,
          0,
          i,
        );
        gl.uniform1f(program.at("slice"), (i + 0.5) / CLOUD_SIZE);
        drawScreen(gl);
      }
      gl.deleteFramebuffer(target);
    },
  };
}
