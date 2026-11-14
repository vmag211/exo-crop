// A compact raw WebGL1 Earth renderer shared by the globe and the descent.
// One sphere mesh (64 x 32 segments), one equirectangular texture, one draw call per frame,
// simple sunlight plus a sky-coloured fresnel rim. No per-frame allocations.
//
// Conventions (checked by hand, see notes inline):
// - Sphere point for (lat, lon): x = cos(lat) sin(lon), y = sin(lat), z = cos(lat) cos(lon).
//   Facing the camera (+z) at lon 0, east is +x (screen right) and north is +y (screen up).
// - Texture: u = (lon + 180) / 360, v = (90 - lat) / 180. The image's first row is lat +90 and
//   WebGL samples v = 0 from the first uploaded row when UNPACK_FLIP_Y is false (the default).
// - The view puts (view.lat, view.lon) at the centre: rotation M = Rx(lat) * Ry(-lon).
// - Camera at (0, 0, dist) looking down -z. Earth radius is 1.

import { scaledEarth } from "@/components/globe/earth";

export type EarthView = {
  /** Longitude and latitude (degrees) at the centre of the view. */
  lon: number;
  lat: number;
  /** Camera distance from the Earth's centre, in Earth radii (> 1). */
  dist: number;
  /** Vertical field of view, degrees. */
  fovY: number;
};

export type EarthRenderer = {
  /** Draw one frame. Returns false when the context is lost (nothing drawn). */
  draw: (view: EarthView) => boolean;
  /** Match the drawing buffer to the canvas's CSS size times the capped pixel ratio. */
  resize: (cssWidth: number, cssHeight: number, maxDpr?: number) => void;
  dispose: () => void;
};

const SEGMENTS = 64;
const RINGS = 32;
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
uniform float uDist;
varying vec2 vUv;
varying vec3 vP;
void main() {
  vec3 n = normalize(vP);
  vec3 c = texture2D(uTex, vUv).rgb;
  // Gently brightened: lift the dark oceans so the Earth reads light and sunlit.
  c = pow(c, vec3(0.8)) * 1.06;
  vec3 sun = normalize(vec3(-0.35, 0.45, 0.82));
  c *= mix(0.74, 1.1, max(dot(n, sun), 0.0));
  vec3 toCam = normalize(vec3(0.0, 0.0, uDist) - vP);
  float rim = pow(1.0 - clamp(dot(n, toCam), 0.0, 1.0), 2.2);
  c = mix(c, uSky, rim * 0.82);
  c = mix(c, uPaper, 0.05);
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

/** Fill `out` (column-major mat3) with Rx(lat) * Ry(-lon). */
export function writeRotation(out: Float32Array, lonDeg: number, latDeg: number): void {
  const b = -lonDeg * DEG;
  const a = latDeg * DEG;
  const cb = Math.cos(b);
  const sb = Math.sin(b);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  // Rows: [cb, 0, sb], [sa*sb, ca, -sa*cb], [-ca*sb, sa, ca*cb]; stored by column.
  out[0] = cb;
  out[1] = sa * sb;
  out[2] = -ca * sb;
  out[3] = 0;
  out[4] = ca;
  out[5] = sa;
  out[6] = sb;
  out[7] = -sa * cb;
  out[8] = ca * cb;
}

export type ScreenPoint = { x: number; y: number; visible: boolean; facing: number };

/**
 * Where (lat, lon) lands on a cssWidth x cssHeight canvas for `view`, written into `out`.
 * `facing` is how far the point is in front of the horizon (0 at the limb, 1 at the centre).
 */
export function projectToScreen(
  lat: number,
  lon: number,
  view: EarthView,
  cssWidth: number,
  cssHeight: number,
  out: ScreenPoint,
): ScreenPoint {
  const la = lat * DEG;
  const lo = lon * DEG;
  const px = Math.cos(la) * Math.sin(lo);
  const py = Math.sin(la);
  const pz = Math.cos(la) * Math.cos(lo);
  const b = -view.lon * DEG;
  const a = view.lat * DEG;
  const cb = Math.cos(b);
  const sb = Math.sin(b);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const x = cb * px + sb * pz;
  const y = sa * sb * px + ca * py - sa * cb * pz;
  const z = -ca * sb * px + sa * py + ca * cb * pz;
  // Visible when the camera is above the point's tangent plane: dot(p, cam - p) > 0, |p| = 1.
  const horizon = 1 / view.dist;
  out.visible = z > horizon;
  out.facing = Math.max(0, (z - horizon) / (1 - horizon));
  const f = 1 / Math.tan((view.fovY * DEG) / 2);
  const aspect = cssWidth / cssHeight;
  const w = view.dist - z;
  out.x = ((x * f) / aspect / w + 1) * 0.5 * cssWidth;
  out.y = (1 - (y * f) / w) * 0.5 * cssHeight;
  return out;
}

/** Screen radius of the Earth's disk in CSS px for a canvas `cssHeight` tall. */
export function diskRadius(view: EarthView, cssHeight: number): number {
  const s = 1 / view.dist;
  const t = s / Math.sqrt(Math.max(1e-6, 1 - s * s));
  return (t / Math.tan((view.fovY * DEG) / 2)) * 0.5 * cssHeight;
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
 * Create a renderer on `canvas` with the loaded Earth image. Throws when WebGL is unavailable
 * (callers show a still image instead). Survives context loss: drawing pauses, and on restore
 * the resources are rebuilt and `onRestored` is called so the caller can draw again.
 */
export function createEarthRenderer(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  onRestored?: () => void,
): EarthRenderer {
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

    gl.uniform1i(gl.getUniformLocation(p, "uTex"), 0);
    gl.uniform3f(gl.getUniformLocation(p, "uSky"), rim[0], rim[1], rim[2]);
    gl.uniform3f(gl.getUniformLocation(p, "uPaper"), paper[0], paper[1], paper[2]);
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

  return {
    draw(view) {
      if (lost || disposed || gl.isContextLost()) return false;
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
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const w = Math.max(1, Math.round(cssWidth * dpr));
      const h = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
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
