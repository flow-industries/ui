const LOOK = `#version 300 es
precision highp float;
in vec2 screen;
uniform sampler2D picture;
uniform float seconds;
uniform float night;
uniform float dots;
out vec4 result;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float drift(float x) { float i = floor(x), f = fract(x); return mix(hash(vec2(i, 7.0)), hash(vec2(i + 1.0, 7.0)), f * f * (3.0 - 2.0 * f)) - 0.5; }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 pick(vec2 uv, float blur) { return textureLod(picture, uv, blur).rgb; }
`;

/** Worn tape: color bleeds sideways, lines slip, and a soft ripple drifts through. */
const VHS = `${LOOK}
const mat3 TO_YIQ = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
const mat3 TO_RGB = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
void main() {
  vec2 size = vec2(textureSize(picture, 0)) / dots;
  vec2 uv = screen * 0.5 + 0.5;
  float row = floor(uv.y * size.y / 2.5);
  float beat = floor(seconds * 24.0);
  float shake = drift(row * 0.06 + seconds * 2.3) * 3.4 + (hash(vec2(row, beat)) - 0.5) * 1.3;
  float band = uv.y - fract(seconds * 0.045) * 1.5 + 0.25;
  float crease = exp(-band * band * 2600.0);
  shake += crease * (drift(row * 0.22 + seconds * 5.0) * 7.0 + 2.5);
  float foot = smoothstep(9.0, 0.0, uv.y * size.y);
  shake += foot * (26.0 + 30.0 * drift(row * 0.4 + beat));
  vec2 px = 1.0 / size;
  vec2 at = vec2(uv.x + shake * px.x, (row + 0.5) * 2.5 * px.y);

  float y = 0.0, soft = 0.0;
  for (int i = -2; i <= 2; i++) y += luma(pick(at + vec2(float(i) * 1.5 * px.x, 0.0), 0.0)) * (i == 0 ? 0.32 : 0.17);
  for (int i = 1; i <= 4; i++) soft += luma(pick(at - vec2(float(i) * 2.6 * px.x, 0.0), 1.0)) * 0.25;
  y += clamp((y - soft) * 0.75, -0.09, 0.12);
  vec2 hue = vec2(0.0);
  for (int i = 0; i < 9; i++) hue += (TO_YIQ * pick(at + vec2((float(i) - 6.0) * 5.5 * px.x, -3.0 * px.y), 2.5)).yz / 9.0;

  float tape = hash(vec2(floor(uv.x * size.x / 3.0 + hash(vec2(row, beat)) * 90.0), row + beat * 3.1)) - 0.5;
  y += tape * (0.032 + 0.03 * crease + 0.2 * foot);
  float speck = step(0.99965, hash(vec2(floor(uv.x * size.x / 26.0), row * 1.7 + beat)));
  y = mix(y, 0.95, speck * 0.7);
  hue *= 1.0 - max(0.2 * crease, 0.6 * foot);
  vec3 c = TO_RGB * vec3(0.045 + y * 0.93, hue * 1.25);
  c *= 0.965 + 0.035 * sin(uv.y * size.y * 2.513);
  result = vec4(c, 1.0);
}`;

/** A tube television: scanlines, color stripes, a slight bulge and darker corners. */
const TV = `${LOOK}
void main() {
  vec2 size = vec2(textureSize(picture, 0)) / dots;
  vec2 bent = screen * (1.0 + 0.022 * dot(screen.yx, screen.yx)) / 1.03;
  vec2 uv = bent * 0.5 + 0.5;
  vec2 px = 1.0 / size;
  const float PITCH = 4.0;
  float line = uv.y * size.y / PITCH;
  vec3 c = vec3(0.0);
  for (int i = -1; i <= 1; i++) {
    float row = floor(line) + float(i) + 0.5;
    vec2 at = vec2(uv.x + drift(row * 0.11 + seconds * 3.0) * 0.5 * px.x, row * PITCH * px.y);
    vec3 beam = vec3(pick(at - vec2(1.3 * px.x, 0.0), 0.7).r, pick(at, 0.7).g, pick(at + vec2(1.3 * px.x, 0.0), 0.7).b);
    beam = pow(beam, vec3(2.0));
    float off = line - row;
    vec3 wide = mix(vec3(0.24), vec3(0.42), beam);
    c += beam * exp(-off * off / (wide * wide)) * 1.12;
  }
  float third = mod(floor(gl_FragCoord.x / dots), 3.0);
  vec3 mask = vec3(third < 0.5, abs(third - 1.0) < 0.5, third > 1.5);
  c *= mix(vec3(1.0), mask * 2.1 + 0.3, 0.4);
  c += pow(pick(uv, 4.5), vec3(2.0)) * 0.16 + pow(pick(uv, 6.0), vec3(2.0)) * 0.1;
  float roll = fract(uv.y * 0.7 + seconds * 0.09);
  c *= 1.0 + 0.05 * smoothstep(0.0, 0.2, roll) * smoothstep(0.4, 0.2, roll);
  c = pow(c * 1.12, vec3(0.5));
  c *= 1.0 - 0.32 * pow(dot(screen, screen) * 0.5, 2.2);
  c += (hash(gl_FragCoord.xy + floor(seconds * 24.0)) - 0.5) * 0.03;
  result = vec4(c, 1.0);
}`;

/** Big pixels with few brightness steps, dithered between them. Colors stay smooth: stepping them too makes blotches. */
const PIXEL = `${LOOK}
float bayer(vec2 p) {
  float sum = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 b = mod(floor(p / float(1 << i)), 2.0);
    sum += (b.x == b.y ? (b.x > 0.5 ? 1.0 : 0.0) : (b.x > 0.5 ? 2.0 : 3.0)) * float(1 << (2 * (2 - i)));
  }
  return (sum + 0.5) / 64.0;
}
void main() {
  vec3 c = pick(screen * 0.5 + 0.5, 0.0);
  c = mix(vec3(luma(c)), c, 1.3);
  float y = max(luma(c), 0.001);
  float steps = mix(11.0, 13.0, night);
  float level = floor(y * steps + bayer(gl_FragCoord.xy)) / steps;
  result = vec4(level * c / y, 1.0);
}`;

/**
 * Ways to finish a scene. `sharpness` is how many pixels the scene draws per CSS pixel at most:
 * a look that hides detail needs fewer, which makes it cheaper than the clean picture.
 */
export const SCENE_LOOKS = {
  clean: { label: "Clean", sharpness: 1.75, fragment: null },
  tv: { label: "TV", sharpness: 2, fragment: TV },
  pixel: { label: "Pixel", sharpness: 0.25, fragment: PIXEL },
  vhs: { label: "VHS", sharpness: 1, fragment: VHS },
} satisfies Record<
  string,
  { label: string; sharpness: number; fragment: string | null }
>;

export type SceneLook = keyof typeof SCENE_LOOKS;

export const isSceneLook = (name: string): name is SceneLook =>
  name in SCENE_LOOKS;
