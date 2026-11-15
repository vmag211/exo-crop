// A compact raw WebGL1 Earth renderer shared by the globe and the descent.
// One sphere mesh (128 x 64 segments), one equirectangular texture, one draw call per frame, a
// pixel ratio that steps down by itself when frames run slow,
// simple sunlight plus a sky-coloured fresnel rim. No per-frame allocations. Two tones share one
// program: "light" (pale, sunlit, as on /data and in the descent) and "dark" (for deep teal
// sections: a dim night side, a soft light from the upper left and a thin atmosphere rim).
//
// Conventions (checked by hand, see notes inline):
// - Sphere point for (lat, lon): x = cos(lat) sin(lon), y = sin(lat), z = cos(lat) cos(lon).
//   Facing the camera (+z) at lon 0, east is +x (screen right) and north is +y (screen up).
// - Texture: u = (lon + 180) / 360, v = (90 - lat) / 180. The image's first row is lat +90 and
//   WebGL samples v = 0 from the first uploaded row when UNPACK_FLIP_Y is false (the default).
// - The view puts (view.lat, view.lon) at the centre: rotation M = Rx(lat) * Ry(-lon).
// - Camera at (0, 0, dist) looking down -z. Earth radius is 1.
// The pure math (writeRotation, projectToScreen, diskRadius, pickLatLon) lives in geo3d.ts, which
// has no imports so it also runs under plain node; this file re-exports what callers already use.

import { scaledEarth } from "@/components/globe/earth";
import { writeRotation, type EarthView } from "@/components/globe/geo3d";

export { diskRadius, projectToScreen, writeRotation } from "@/components/globe/geo3d";
export type { EarthView, ScreenPoint } from "@/components/globe/geo3d";

export type EarthTone = "light" | "dark";

export type EarthRendererOptions = {
  /** "light" (default) is the pale sunlit look; "dark" suits a deep teal background. */
  tone?: EarthTone;
};

export type EarthRenderer = {
  /** Draw one frame. Returns false when the context is lost (nothing drawn). */
  draw: (view: EarthView) => boolean;
  /** Match the drawing buffer to the canvas's CSS size times the capped pixel ratio. */
  resize: (cssWidth: number, cssHeight: number, maxDpr?: number) => void;
  dispose: () => void;
};

const SEGMENTS = 128;
// Adaptive resolution (see govern() in createEarthRenderer).
const SLOW_FRAME_MS = 22; // a smoothed frame gap above this (under ~45 fps) counts as slow
const IDLE_GAP_MS = 120; // longer gaps are pauses, not frames
const GOVERN_SAMPLES = 24; // frames to watch before each step down
const DPR_STEPS = [1.5, 1.25, 1];
const MIN_DPR = 1;
const RINGS = 64;
const DEG = Math.PI / 180;

const VERTEX = `
attribute vec3 aPos;
attribute vec2 aUv;
uniform mat3 uRot;
uniform float uDist;
uniform vec4 uProj;
varying vec2 vUv;
varying vec3 vP;
void main() {
  vec3 p = uRot * aPos;
  vP = p;
  vUv = aUv;
  float z = p.z - uDist;
  gl_Position = vec4(p.x * uProj.x, p.y * uProj.y, z * uProj.z + uProj.w, -z);
}
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;
uniform vec3 uSky;
uniform vec3 uPaper;
uniform vec3 uRimDark;
uniform float uDark;
uniform float uDist;
varying vec2 vUv;
varying vec3 vP;
void main() {
  vec3 n = normalize(vP);
  vec3 c = texture2D(uTex, vUv).rgb;
  vec3 toCam = normalize(vec3(0.0, 0.0, uDist) - vP);
  float facing = clamp(dot(n, toCam), 0.0, 1.0);
  if (uDark > 0.5) {
    // Dark tone: a slight lift only, a soft light from the upper left so the far side stays
    // readable but dim, and a thin pale atmosphere rim that is a little stronger on the lit side.
    c = pow(c, vec3(0.92)) * 1.04;
    vec3 sunD = normalize(vec3(-0.55, 0.45, 0.70));
    float diffuse = smoothstep(-0.25, 0.45, dot(n, sunD));
    c *= mix(0.28, 1.12, diffuse);
    float rimD = pow(1.0 - facing, 3.0);
    c = mix(c, uRimDark, rimD * 0.6 * mix(0.8, 1.0, diffuse));
  } else {
    // Gently brightened: lift the dark oceans so the Earth reads light and sunlit.
    c = pow(c, vec3(0.8)) * 1.06;
    vec3 sun = normalize(vec3(-0.35, 0.45, 0.82));
    c *= mix(0.74, 1.1, max(dot(n, sun), 0.0));
    float rim = pow(1.0 - facing, 2.2);
    c = mix(c, uSky, rim * 0.82);
    c = mix(c, uPaper, 0.05);
  }
  gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
}
`;

/** A colour token from globals.css as 0..1 RGB (falls back to a neutral if unreadable). */
function tokenRgb(name: string, fallback: [number, number, number]): [number, number, number] {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(raw);
  if (!m) return fallback;
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
}

function buildMesh(): { data: Float32Array; index: Uint16Array } {
  const data = new Float32Array((SEGMENTS + 1) * (RINGS + 1) * 5);
  let k = 0;
  for (let j = 0; j <= RINGS; j++) {
    const v = j / RINGS;
    const lat = (90 - v * 180) * DEG;
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i / SEGMENTS;
      const lon = (u * 360 - 180) * DEG;
      data[k++] = Math.cos(lat) * Math.sin(lon);
      data[k++] = Math.sin(lat);
      data[k++] = Math.cos(lat) * Math.cos(lon);
      data[k++] = u;
      data[k++] = v;
    }
  }
  const index = new Uint16Array(SEGMENTS * RINGS * 6);
  let n = 0;
  for (let j = 0; j < RINGS; j++) {
    for (let i = 0; i < SEGMENTS; i++) {
      const a = j * (SEGMENTS + 1) + i;
      const b = a + SEGMENTS + 1;
      index[n++] = a;
      index[n++] = b;
      index[n++] = a + 1;
      index[n++] = a + 1;
      index[n++] = b;
      index[n++] = b + 1;
    }
  }
  return { data, index };
}

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error("createShader failed");
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader: ${log ?? "compile failed"}`);
  }
  return sh;
}

/**
 * Create a renderer on `canvas` with the loaded Earth image. `options.tone` picks the look (light
 * by default, which is what the descent and /data use). Throws when WebGL is unavailable
 * (callers show a still image instead). Survives context loss: drawing pauses, and on restore
 * the resources are rebuilt and `onRestored` is called so the caller can draw again.
 */
export function createEarthRenderer(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  onRestored?: () => void,
  options: EarthRendererOptions = {},
): EarthRenderer {
  const dark = options.tone === "dark";
  const maybe = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    depth: true,
    stencil: false,
    preserveDrawingBuffer: false,
  });
  if (!maybe) throw new Error("WebGL unavailable");
  const gl: WebGLRenderingContext = maybe;

  const mesh = buildMesh();
  const sky = tokenRgb("--color-sky", [0.43, 0.61, 0.75]);
  const paper = tokenRgb("--color-paper", [1, 1, 1]);
  // The rim colour: sky lightened toward paper, so the atmosphere reads soft and pale.
  const rim: [number, number, number] = [
    sky[0] * 0.62 + paper[0] * 0.38,
    sky[1] * 0.62 + paper[1] * 0.38,
    sky[2] * 0.62 + paper[2] * 0.38,
  ];
  // Dark tone rim: the pale teal and the sky token, half and half.
  const tealSoft = tokenRgb("--color-teal-soft", [0.86, 0.92, 0.91]);
  const rimDark: [number, number, number] = [
    sky[0] * 0.5 + tealSoft[0] * 0.5,
    sky[1] * 0.5 + tealSoft[1] * 0.5,
    sky[2] * 0.5 + tealSoft[2] * 0.5,
  ];
  const rot = new Float32Array(9);

  let program: WebGLProgram | null = null;
  let vbo: WebGLBuffer | null = null;
  let ibo: WebGLBuffer | null = null;
  let tex: WebGLTexture | null = null;
  let uRot: WebGLUniformLocation | null = null;
  let uDist: WebGLUniformLocation | null = null;
  let uProj: WebGLUniformLocation | null = null;
  let lost = false;
  let disposed = false;

  function init(): void {
    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const p = gl.createProgram();
    if (!p) throw new Error("createProgram failed");
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.bindAttribLocation(p, 0, "aPos");
    gl.bindAttribLocation(p, 1, "aUv");
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`Program: ${gl.getProgramInfoLog(p) ?? "link failed"}`);
    }
    program = p;
    gl.useProgram(p);

    vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.STATIC_DRAW);

    // Power-of-two texture no larger than MAX_TEXTURE_SIZE (and 4096 to save memory).
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    let width = 4096;
    while (width > max && width > 256) width /= 2;
    const source = scaledEarth(image, width);
    tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // Anisotropic filtering keeps the picture sharp where the surface meets the camera at a slant
    // (near the limb and when zoomed in). Optional: most browsers have it.
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    if (aniso) {
      const maxAniso = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number;
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso));
    }

    gl.uniform1i(gl.getUniformLocation(p, "uTex"), 0);
    gl.uniform3f(gl.getUniformLocation(p, "uSky"), rim[0], rim[1], rim[2]);
    gl.uniform3f(gl.getUniformLocation(p, "uPaper"), paper[0], paper[1], paper[2]);
    gl.uniform3f(gl.getUniformLocation(p, "uRimDark"), rimDark[0], rimDark[1], rimDark[2]);
    gl.uniform1f(gl.getUniformLocation(p, "uDark"), dark ? 1 : 0);
    uRot = gl.getUniformLocation(p, "uRot");
    uDist = gl.getUniformLocation(p, "uDist");
    uProj = gl.getUniformLocation(p, "uProj");

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
  }

  function onLost(e: Event): void {
    e.preventDefault(); // Tells the browser we want the context back.
    lost = true;
  }
  function onRestoredEvent(): void {
    if (disposed) return;
    try {
      init();
      lost = false;
      onRestored?.();
    } catch {
      lost = true;
    }
  }
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestoredEvent);

  try {
    init();
  } catch (err) {
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestoredEvent);
    throw err;
  }

  // Adaptive resolution. Fill rate is the cost here (one draw call, ~0.2 ms of script), so when the
  // frames between draws run slow, the pixel ratio steps down (2 -> 1.5 -> 1.25 -> 1) and never
  // climbs back, so it cannot oscillate. Gaps over IDLE_GAP_MS are pauses (an idle globe), not slow
  // frames, and are ignored.
  let cssW = 0;
  let cssH = 0;
  let dprCap = 2;
  let lastDraw = 0;
  let slowMs = SLOW_FRAME_MS;
  let samples = 0;
  function applySize(): void {
    if (cssW === 0 || cssH === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  }
  function govern(now: number): void {
    const gap = lastDraw ? now - lastDraw : 0;
    lastDraw = now;
    if (gap <= 0 || gap > IDLE_GAP_MS) return;
    slowMs += (gap - slowMs) * 0.1;
    if (++samples < GOVERN_SAMPLES) return;
    const effective = Math.min(window.devicePixelRatio || 1, dprCap);
    if (slowMs > SLOW_FRAME_MS && effective > MIN_DPR) {
      dprCap = DPR_STEPS.find((d) => d < effective - 0.01) ?? MIN_DPR;
      applySize();
      samples = 0;
      slowMs = SLOW_FRAME_MS;
    }
  }

  return {
    draw(view) {
      if (lost || disposed || gl.isContextLost()) return false;
      govern(performance.now());
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      if (w === 0 || h === 0) return true;
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      writeRotation(rot, view.lon, view.lat);
      const f = 1 / Math.tan((view.fovY * DEG) / 2);
      const near = Math.max(0.0005, (view.dist - 1) * 0.5);
      const far = view.dist + 1.5;
      gl.uniformMatrix3fv(uRot, false, rot);
      gl.uniform1f(uDist, view.dist);
      gl.uniform4f(uProj, f / (w / h), f, (far + near) / (near - far), (2 * far * near) / (near - far));
      gl.drawElements(gl.TRIANGLES, mesh.index.length, gl.UNSIGNED_SHORT, 0);
      return true;
    },
    resize(cssWidth, cssHeight, maxDpr = 2) {
      cssW = cssWidth;
      cssH = cssHeight;
      // A caller's cap only lowers the ratio; a cap the governor already lowered stays lowered.
      dprCap = Math.min(dprCap, maxDpr);
      applySize();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestoredEvent);
      if (!gl.isContextLost()) {
        gl.deleteTexture(tex);
        gl.deleteBuffer(vbo);
        gl.deleteBuffer(ibo);
        gl.deleteProgram(program);
      }
      // Free the GPU context now rather than waiting for garbage collection. Callers create a
      // fresh canvas per renderer, so a lost context is never reused.
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
