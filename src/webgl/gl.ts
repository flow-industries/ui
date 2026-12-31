export interface SceneProgram {
  program: WebGLProgram;
  /** Makes this the program that draws. Set its uniforms after. */
  activate: () => void;
  /** Where a uniform lives, looked up once. `null` when the shader doesn't use it, which WebGL ignores. */
  at: (name: string) => WebGLUniformLocation | null;
}

/** Starts compiling without waiting: ask `areCompiled` before the first draw. */
export function createProgram(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
): SceneProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  const known = new Map<string, WebGLUniformLocation | null>();
  const activate = gl.useProgram.bind(gl, program);
  return {
    program,
    activate,
    at(name) {
      if (!known.has(name))
        known.set(name, gl.getUniformLocation(program, name));
      return known.get(name) ?? null;
    },
  };
}

/** Whether every program has finished compiling. Drawing sooner freezes the page until it has. */
export function areCompiled(
  gl: WebGL2RenderingContext,
  programs: Iterable<SceneProgram | null>,
) {
  const background = gl.getExtension("KHR_parallel_shader_compile");
  if (!background) return true;
  for (const made of programs)
    if (
      made &&
      !gl.getProgramParameter(made.program, background.COMPLETION_STATUS_KHR)
    )
      return false;
  return true;
}

/** Creates a texture and leaves it bound to `unit`, ready for its storage. */
export function createTexture(
  gl: WebGL2RenderingContext,
  unit: number,
  filter: number,
  wrap: number,
  kind: number = gl.TEXTURE_2D,
) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(kind, texture);
  gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(
    kind,
    gl.TEXTURE_MAG_FILTER,
    filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR,
  );
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
    gl.texParameteri(kind, side, wrap);
  return texture;
}

/** A framebuffer that draws into these textures, the first at `layout(location = 0)`. */
export function createTarget(
  gl: WebGL2RenderingContext,
  ...colors: WebGLTexture[]
) {
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  for (const [i, color] of colors.entries())
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0 + i,
      gl.TEXTURE_2D,
      color,
      0,
    );
  gl.drawBuffers(colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  return target;
}

/** Runs the active program over the whole target. Its vertex shader is `SCREEN_VERTEX`. */
export function drawScreen(gl: WebGL2RenderingContext) {
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
