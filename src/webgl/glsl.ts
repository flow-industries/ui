/** Covers the screen with one triangle and hands the fragment shader `screen`, from -1 to 1. */
export const SCREEN_VERTEX = `#version 300 es
out vec2 screen;
void main() {
  screen = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  gl_Position = vec4(screen, 0.99999, 1.0);
}`;

/** `hash(vec2)` and `hash2(vec2)`, random from 0 to 1, and `noise(vec2)`, smooth value noise. */
export const NOISE = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 71.7)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

/** `crest(vec2)`: ridges for mountain ranges, 0 to about 0.9. Needs `NOISE`. */
export const CREST = `
// Rounded, because a crease would tear any gullies that follow the slope.
float crest(vec2 p) {
  float fold = noise(p) * 2.0 - 1.0;
  return 1.0 - sqrt(fold * fold + 0.02);
}`;

/**
 * `gullies(point, dir)`: stripes that run along `dir`, as (height, slope). Add a few octaves
 * with `dir` across the slope so far, and noise hills turn into eroded mountains. Needs `NOISE`.
 */
export const GULLIES = `
vec3 gullies(vec2 p, vec2 dir) {
  vec2 cell = floor(p), f = fract(p);
  vec3 sum = vec3(0.0);
  float weight = 0.0;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
    vec2 o = vec2(x, y);
    vec2 r = f - o - (hash2(cell + o) - 0.5) * 0.6;
    float w = exp(-dot(r, r) * 2.0);
    float a = dot(r, dir) * 6.2832;
    sum += vec3(cos(a), -sin(a) * dir * 6.2832) * w;
    weight += w;
  }
  return sum / weight;
}`;

/** `tone(vec3)`: linear light to screen color, with a filmic shoulder. Light a scene in linear values, then call it once. */
export const TONE = `
vec3 tone(vec3 light) {
  light = light * (2.51 * light + 0.03) / (light * (2.43 * light + 0.59) + 0.14);
  return pow(clamp(light, 0.0, 1.0), vec3(1.0 / 2.2));
}`;
