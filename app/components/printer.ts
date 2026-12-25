import { shapes, type Shape } from "./shapes";

// Draws a solid object in text characters, on the graphics card, in five passes:
//   1. scene:  light and shade, 4 × 6 samples for each character
//   2. ink:    outlines where one thing ends and another begins
//   3. layers: puts that picture on a row of sheets, from static on the left to clear on the right
//   4. pick:   finds the character whose ink is where the light is, or that follows the outline
//   5. print:  copies the characters to the page

const CHARS = " .,:;'`\"^~+*!?iltfjcvrsxzuneoaLTYCVUXZ0S38%&#@BMWNHKRAEPDGFkhbdpqwmy<>/\\|()[]{}745_-";
const char = (c: string) => `${CHARS.indexOf(c)}`;
const [ACROSS, DOWN] = [4, 6];
const FAR = "14.0";          // the depth that can be told apart

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;
const FULL = `${HEAD}void main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }`;

const scene = (code: string) => `${HEAD}
uniform vec4 view;                    // from a sample to a place in the picture: x and y times zw, plus xy
uniform vec3 from, to;                // the box that all of it is in
uniform float yaw, pitch, clock, t;   // clock and t are in seconds; t starts when the picture is clear
layout(location = 0) out vec4 light;  // white, amber, lines
layout(location = 1) out vec4 form;   // which way the surface faces, and how far away it is

mat2 turn2(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float stick(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 q = p - a, w = b - a; float h = clamp(dot(q, w) / dot(w, w), 0.0, 1.0); return length(q - w * h) - mix(ra, rb, h); }
float line(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, w = b - a; return length(q - w * clamp(dot(q, w) / dot(w, w), 0.0, 1.0)); }
float flat2(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float blend(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k / 4.0; }
float band(float x, float at, float wide) { return smoothstep(wide, 0.0, abs(x - at)); }
vec3 eye, right, up, ahead;           // where we look from, and which way that is
${code}
${code.includes("vec3 back(") ? "" : "vec3 back(vec2 at) { return vec3(0); }"}
float shadow(vec3 p, vec3 to) {
  float open = 1.0, far = 0.06;
  for (int i = 0; i < 18 && far < 4.0; i++) {
    float d = map(p + to * far);
    open = min(open, 9.0 * d / far);
    if (open < 0.01) return 0.0;
    far += clamp(d, 0.05, 0.4);
  }
  return open;
}

void main() {
  right = vec3(cos(yaw), 0, -sin(yaw));
  up = vec3(sin(yaw) * sin(pitch), cos(pitch), cos(yaw) * sin(pitch));
  ahead = vec3(sin(yaw) * cos(pitch), -sin(pitch), cos(yaw) * cos(pitch));
  vec2 at = view.xy + gl_FragCoord.xy * view.zw;
  light = vec4(back(at), 1);
  form = vec4(0.5, 0.5, 1, 1);
  eye = -11.0 * ahead;
  vec3 ray = normalize(right * at.x + up * at.y + 11.0 * ahead);

  vec3 one = (from - eye) / ray, two = (to - eye) / ray, near = min(one, two), back = max(one, two);
  float far = max(near.x, max(near.y, near.z)), end = min(back.x, min(back.y, back.z)), d = 1.0;     // into and out of its box
  for (int i = 0; i < 90 && far < end; i++) {
    d = map(eye + ray * far);
    if (d < 0.004) break;
    far += d * 0.9;
  }
  if (d > 0.02 || far > end) return;

  vec3 p = eye + ray * far;
  vec2 e = vec2(0.004, -0.004);
  vec3 n = normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
  vec4 paint = skin(p, n);

  vec3 key = normalize(-0.55 * right + 0.7 * up - 0.6 * ahead), rim = normalize(0.8 * right + 0.25 * up + 0.45 * ahead), bounce = reflect(ray, n);
  float open = 0.0;
  for (float i = 1.0; i < 5.0; i++) open += (i * 0.09 - map(p + n * i * 0.09)) / i;
  open = clamp(1.0 - 1.6 * open, 0.0, 1.0);
  float lit = max(dot(n, key), 0.0);
  if (lit > 0.0) lit *= shadow(p + n * 0.01, key);
  float side = dot(bounce, right);      // two bright windows, seen in anything shiny
  float white = paint.x * (lit * 1.15 + (0.1 + 0.08 * dot(n, up)) * open);
  white += paint.x * 0.9 * pow(clamp(1.0 + dot(n, ray), 0.0, 1.0), 2.0) * max(dot(n, rim), 0.0) * open;
  white += paint.y * (0.7 * pow(max(dot(bounce, key), 0.0), 18.0) * step(0.001, lit) + 0.55 * open * (band(side, -0.75, 0.6) + 0.6 * band(side, 0.75, 0.22)));
  light = vec4(pow(white + max(paint.z, 0.0), 0.8), paint.w, 0, 1);
  if (paint.z < 0.0) { light = vec4(-paint.z, 0, 1, 1); n = -ahead; }
  float deep = clamp((far - 4.0) / ${FAR}, 0.0, 0.999) * 255.0;
  form = vec4(dot(n, right) * 0.5 + 0.5, dot(n, up) * 0.5 + 0.5, floor(deep) / 255.0, fract(deep));
}`;

const ink = `${HEAD}
uniform sampler2D light, form;
out vec4 color;                       // white, amber, how strong the outline is, and whether there is anything
vec4 look(ivec2 at) {                 // which way it faces, and its depth
  vec4 f = texelFetch(form, clamp(at, ivec2(0), textureSize(form, 0) - 1), 0);
  vec2 n = f.xy * 2.0 - 1.0;
  return vec4(n, sqrt(max(0.0, 1.0 - dot(n, n))), (f.z * 255.0 + f.w) / 255.0 * ${FAR});
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 c = look(at), l = look(at - ivec2(1, 0)), r = look(at + ivec2(1, 0)), d = look(at - ivec2(0, 1)), u = look(at + ivec2(0, 1));
  float gap = max(l.w + r.w, d.w + u.w) - 2.0 * c.w;                      // the thing in front gets the outline
  float crease = max(1.0 - dot(c.xyz, r.xyz), 1.0 - dot(c.xyz, u.xyz));
  float edge = c.w > ${FAR} - 0.2 ? 0.0 : max(gap > 0.14 ? 0.55 + 0.45 * min(1.0, gap / 2.0) : 0.0, crease > 0.3 ? 0.5 : 0.0);
  vec3 paint = texelFetch(light, at, 0).rgb;
  color = vec4(paint.rg, max(edge, paint.b), c.w < ${FAR} - 0.2);
}`;

/** How many sheets the row has. */
export const LAYERS = 31;

const layers = `${HEAD}
uniform sampler2D ink;
uniform vec4 now;                     // where the light is, how far the old picture is put away, how far the new one has come out, and which static it is
uniform float wide;                   // the width of the picture next to its height
out vec4 color;                       // white, amber, and how strong the outline is. An outline of about 0.2 is part of a block, and one of about 0.32 the edge of a thin sheet
const int TOP = ${LAYERS - 1}, EVERY = 6;          // every sixth sheet keeps what the picture was there
const float FAR = 0.45, NEAR = 0.85;               // half the height of the first and last place in the row, next to half the picture's
const float SLIM = 0.49, CROP = 0.85;              // a sheet in the row is narrower than the picture, and shows this much of its width
const float REACH = (1.96 - 2.0 * SLIM * NEAR) / (NEAR - FAR);      // how far along the row goes for each step that a sheet gets larger
float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }

/** A sheet so far along the row: half its height, and where its middle is. The row comes towards us, so its tops and its bottoms are two straight lines. */
vec3 place(float i) {
  float k = FAR * pow(NEAR / FAR, i / float(TOP));
  return vec3((-0.98 + REACH * (k - FAR) + SLIM * k) * wide, 0, k);
}

/** Part of a block, of a sheet that is this much there. */
vec3 solid(float v, float there) { return vec3(v, 0, 0.16 + 0.08 * there); }

/** A block: the average of the picture there, in one shade, with noise that is less at every step. */
vec3 block(vec2 q, float n) {
  vec2 across = vec2(wide, 1) * n * 0.5, id = floor(q * across), mid = (id + 0.5) / across;
  vec4 c = textureLod(ink, mid * 0.5 + 0.5, log2(float(textureSize(ink, 0).y) / n));
  float doubt = n < 5.0 ? 0.7 : n < 9.0 ? 0.3 : n < 17.0 ? 0.14 : 0.05;
  float v = pow(clamp((c.r + c.g) * 2.6, 0.0, 1.0), 0.9) + doubt * (hash(vec3(id + 20.0, n + now.w)) - 0.4);
  vec2 part = fract(q * across);
  if (n < 5.0 && min(part.x, part.y) < 0.09) v *= 0.45;                                   // a hairline between the largest ones
  return solid(clamp(v, 0.0, 1.0), 1.0);
}

/** How clear the picture is: 0 is static, 1 to 4 are blocks, each half as large as the last, and 5 is all of it. Every one covers the whole sheet. */
vec3 paint(vec2 q, int level, float k) {
  vec2 size = vec2(textureSize(ink, 0)), id = floor(q * vec2(wide, 1) * k * size.y / vec2(8, 12));
  float noise = hash(vec3(id + 40.0, now.w * 7.0));
  if (level <= 0) return solid(noise * noise, 1.0);
  if (level < 5) return block(q, 4.0 * exp2(float(level - 1)));
  vec4 c = textureLod(ink, q * 0.5 + 0.5, max(0.0, log2(1.0 / k) - 0.3));
  float near = smoothstep(0.86, 0.99, k);                                  // small ones have no room for outlines, and get a soft fill instead
  vec4 soft = textureLod(ink, q * 0.5 + 0.5, log2(size.y / 64.0));
  vec3 all = vec3(max(c.r, max(c.b * 0.9, (soft.r + soft.g) * 1.4 * step(c.g, 0.2)) * (1.0 - near)) * mix(1.3, 1.0, near), c.g, c.b * near);
  if (max(all.r, all.g) < 0.07 && all.b < 0.3 && k < 0.99) return solid(0.0, 1.0 - near);     // dark is still part of the picture
  return all;
}

struct Sheet { vec2 q; vec2 px; };

/** Where this place is on a sheet: from -1 to 1 both ways. */
Sheet on(vec2 p, vec3 at, float slim) {
  vec2 half2 = vec2(wide * slim, 1) * at.z;
  return Sheet((p - at.xy) / half2, 2.0 / float(textureSize(ink, 0).y) / half2);
}

bool inside(Sheet s) { return max(abs(s.q.x), abs(s.q.y)) <= 1.0; }
bool rim(Sheet s, float thick) { return any(greaterThan(abs(s.q), 1.0 - thick * s.px)); }
bool seam(Sheet s) { return s.q.x < -1.0 && s.q.x > -1.0 - 5.0 * s.px.x && abs(s.q.y) <= 1.0; }      // a dark line beside a sheet, so it stands clear of the one behind

void main() {
  vec2 size = vec2(textureSize(ink, 0)), p = (gl_FragCoord.xy / size * 2.0 - 1.0) * vec2(wide, 1);
  float light = now.x, away = now.y, grown = now.z, there = 1.0 - smoothstep(0.0, 0.5, grown);
  color = vec4(0, 0, 0, 1);

  // The lit sheet, in front of all. It glides along the row, and at the end it goes on growing until it is all there is.
  float home = away < 1.0 ? 1.0 - away : grown;
  vec3 at = mix(place(away < 1.0 ? 0.0 : light), vec3(0, 0, 1), home);
  Sheet s = on(p, at, mix(SLIM, 1.0, home));
  if (inside(s)) {
    if (home < 0.2 && (away >= 1.0 || away > 0.25) && rim(s, 1.2)) { color = vec4(0, 0.02, 1, 1); return; }
    // The whole picture is on it by the time it is clear, and before it grows.
    float shows = max(smoothstep(0.0, 0.25, home), away < 1.0 ? 0.0 : clamp((light - 23.0) / 5.0, 0.0, 1.0));
    vec2 uv = s.q * vec2(mix(CROP, 1.0, shows), 1);
    vec3 c;
    if (away < 1.0) c = paint(uv, int(5.99 - 5.99 * away), at.z);             // the old picture breaks up again
    else {
      float x = min(5.0, (light + 1.0) / float(EVERY));
      int level = int(x);
      float change = clamp((x - float(level) - 0.55) / 0.45, 0.0, 1.0);
      c = paint(uv, level, at.z);
      if (level < 5 && change > 0.0) {                                         // it becomes the next one, each block splitting in its turn
        float n = 4.0 * exp2(float(max(level - 1, 0)));
        float when = hash(vec3(floor(uv * vec2(wide, 1) * n * 0.5) + 60.0, float(level)));
        if (when < change) {
          c = paint(uv, level + 1, at.z);
          if (level < 3 && c.r > 0.45 && change - when < 0.1 && change < 0.99) c = vec3(0, max(0.55, c.r), c.b);      // a few glow, and only on the thing itself
        }
      }
    }
    color = vec4(c, 1);
    return;
  }
  if (there <= 0.0 || (away >= 1.0 && light > 1.0 && seam(s))) return;

  // The sheets that keep what they had. The nearer one is in front.
  for (int i = TOP - EVERY; i >= 0; i -= EVERY) {
    if (away < 1.0 || light <= float(i) + 0.3) continue;
    vec3 at = place(float(i));
    Sheet k = on(p, at, SLIM);
    if (seam(k) && i > 0) return;
    if (!inside(k)) continue;
    if (rim(k, 1.5)) { if (there > 0.5) color = vec4(0.55, 0, 1, 1); return; }
    vec3 c = paint(k.q * vec2(CROP, 1), i / EVERY, at.z);
    if (c.b > 0.15 && c.b < 0.25) color = vec4(c.rg, 0.16 + (c.b - 0.16) * there, 1);
    else color = vec4(c * step(0.5, there), 1);
    return;
  }

  // The place of the last sheet, while the light has yet to come to it.
  Sheet last = on(p, place(float(TOP)), SLIM);
  if (away >= 1.0 && light < float(TOP) && inside(last)) {
    if (rim(last, 1.2)) color = vec4(0, 0, 1, 1);
    return;
  }

  // All the thin ones: only their edges, evenly spaced, and a little taller, so that they show above and below those in front.
  vec2 cell = floor(gl_FragCoord.xy / vec2(4, 6)), mid = ((cell + 0.5) * vec2(4, 6) / size * 2.0 - 1.0) * vec2(wide, 1);
  float apart = max(2.0, floor(size.x / 4.0 / 36.0)), far = mid.x / wide + 0.98, k = FAR + far / REACH;
  if (mod(cell.x, apart) == 0.0 && far >= 0.0 && k < NEAR - 0.01 && abs(mid.y) <= 1.1 * k && (away >= 1.0 || far < away * 3.2 - 0.6))
    color = vec4(0, 0, 0.28 + 0.08 * there, 1);
}`;

const pick = `${HEAD}
uniform sampler2D ink, ruler;
out vec4 color;                       // character, brightness, amber
float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float gauss(vec2 p, float k) { return sqrt(-2.0 * log(1.0 - 0.9999 * hash(vec3(p, k)))) * cos(6.2832 * hash(vec3(p, k + 17.0))); }

/** The character that follows the outline through this cell, or -1. */
int stroke(ivec2 from, float cut, out vec2 paint) {
  float count = 0.0, wide = 0.0;
  vec2 mid = vec2(0), square = vec2(0);
  float both = 0.0;
  paint = vec2(0);
  for (int x = 0; x < 4; x++) {
    bool any = false;
    for (int y = 0; y < 6; y++) {
      vec3 s = texelFetch(ink, from + ivec2(x, y), 0).rgb;
      if (s.b < cut) continue;
      vec2 p = vec2(x, y);
      count++; mid += p; square += p * p; both += p.x * p.y;
      paint = max(paint, s.rg);
      any = true;
    }
    if (any) wide++;
  }
  if (count < 3.0) return -1;
  mid /= count;
  float angle = 0.5 * atan(2.0 * (both / count - mid.x * mid.y), square.x / count - mid.x * mid.x - square.y / count + mid.y * mid.y);
  if (abs(angle) > 1.2 && (wide < 4.0 || count > 23.0)) return ${char("|")};
  if (abs(angle) > 0.62 && abs(angle) < 1.2) return angle > 0.0 ? ${char("/")} : ${char("\\")};
  if (mid.y < 1.3) return wide > 2.0 ? ${char("_")} : ${char(".")};
  if (mid.y < 3.4) return ${char("-")};
  return wide > 2.0 ? ${char('"')} : ${char("'")};
}

void main() {
  vec2 cell = floor(gl_FragCoord.xy), size = vec2(textureSize(ink, 0));
  vec3 part = texelFetch(ink, ivec2(cell) * ivec2(4, 6) + ivec2(2, 3), 0).rgb;
  if (part.b > 0.15 && part.b < 0.25) {          // part of a block: the same heavy character all over, in one of a few shades. Dark is dim, never empty
    float shade = floor(max(part.r, part.g) * 6.0 + 0.5) / 6.0;
    color = vec4(float(${char("@")}) / 255.0, (0.14 + 0.86 * shade) * clamp((part.b - 0.16) / 0.08, 0.0, 1.0), float(part.g > part.r), 1);
    return;
  }
  if (part.b > 0.27 && part.b < 0.37) {          // the edge of a thin sheet, very dim
    color = vec4(float(${char("|")}) / 255.0, 0.24 * clamp((part.b - 0.28) / 0.08, 0.0, 1.0), 0, 1);
    return;
  }
  vec2 paint;
  int best = stroke(ivec2(cell) * ivec2(4, 6), 0.4, paint);
  if (best >= 0) {
    color = vec4(float(best) / 255.0, (0.32 + 0.68 * min(1.0, 1.2 * (paint.x + paint.y))), float(paint.y > paint.x), 1);
    return;
  }

  float v[6], most = 0.0;
  vec2 all = vec2(0);
  for (int i = 0; i < 6; i++) {
    vec2 s = textureLod(ink, (cell * vec2(4, 6) + vec2(i % 2, i / 2) * 2.0 + 1.0) / size, 0.0).rg;
    all += s;
    v[i] = min(1.0, s.r + s.g);
    most = max(most, v[i]);
  }
  if (most < 0.045) { color = vec4(0); return; }
  for (int i = 0; i < 6; i++) v[i] = clamp(pow(v[i] / most, 1.6) * pow(most, 0.85) + 0.09 * most * gauss(cell, 40.0 + float(i)), 0.0, 1.0);      // a little grit, so flat sides don't turn into stripes
  float least = 1e9;
  for (int g = 0; g < ${CHARS.length}; g++) {
    vec4 a = texelFetch(ruler, ivec2(0, g), 0) - vec4(v[0], v[1], v[2], v[3]), b = texelFetch(ruler, ivec2(1, g), 0) - vec4(v[4], v[5], 0, 0);
    float off = dot(a, a) + dot(b.xy, b.xy);
    if (off < least) { least = off; best = g; }
  }
  color = vec4(float(best) / 255.0, (0.3 + 0.7 * pow(most, 0.6)), smoothstep(0.35, 0.55, all.y / (all.x + all.y + 0.001)), 1);
}`;

const print = `${HEAD}
uniform sampler2D cells, tiles;
uniform ivec2 tile;
out vec4 color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), cell = at / tile, in2 = at % tile;
  vec4 c = texelFetch(cells, cell, 0);
  float ink = texelFetch(tiles, ivec2(int(c.r * 255.0 + 0.5) * tile.x + in2.x, tile.y - 1 - in2.y), 0).a * c.g;
  color = vec4(mix(vec3(0.945), vec3(1, 0.69, 0.18), c.b), 1) * ink;
}`;

type Program = { program: WebGLProgram; since: number; works: boolean; failed: boolean; at: Record<string, WebGLUniformLocation | null> };
type Target = { frame: WebGLFramebuffer; textures: WebGLTexture[]; w: number; h: number };

const SCENES = Object.values(shapes).map((shape) => scene(shape.code));
const PATIENCE = 5000;       // ms that a program may take to get ready

export class Printer {
  private gl: WebGL2RenderingContext;
  private programs = new Map<string, Program>();
  private targets = new Map<string, Target>();
  private tiles: WebGLTexture;
  private ruler: WebGLTexture;
  private made = "";
  private polite: KHR_parallel_shader_compile | null;      // tells whether a program is finished, without waiting for it
  /** Larger characters are less work, for a slow computer. */
  size = 1;

  /** Gives null when the browser can't do it. Without a graphics card it is too slow for things that move, so then it needs `still`. */
  static on(canvas: HTMLCanvasElement, still: boolean) {
    const gl = canvas.getContext("webgl2", { antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: "low-power" });
    if (!gl || gl.isContextLost()) return null;
    const card = String(gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
    return still || !/swiftshader|llvmpipe|basic render/i.test(card) ? new Printer(gl) : null;
  }

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.tiles = gl.createTexture();
    this.ruler = gl.createTexture();
    this.polite = gl.getExtension("KHR_parallel_shader_compile");
  }

  /** Using programs before the browser has finished with them would freeze the page, and some may never work. Without a shape: those for the row at rest. */
  state(shape?: Shape) {
    const all = [layers, pick, print, ...(shape ? [ink, scene(shape.code)] : [])].map((code) => this.check(code));
    return all.includes("broken") ? "broken" : all.includes("busy") ? "busy" : "ready";
  }

  /** Prepares the objects one by one: call it while nothing much happens. True if the browser froze meanwhile. */
  warm() {
    const next = [ink, ...SCENES].find((code) => { const made = this.programs.get(code); return !made?.works && !made?.failed; });
    if (next) this.check(next);
    return !this.polite && !!next;
  }

  /** Frees everything on the graphics card. */
  dispose() {
    const { gl } = this;
    this.programs.forEach(({ program }) => gl.deleteProgram(program));
    this.targets.forEach(({ frame, textures }) => { gl.deleteFramebuffer(frame); textures.forEach((texture) => gl.deleteTexture(texture)); });
    [this.tiles, this.ruler].forEach((texture) => gl.deleteTexture(texture));
  }

  private check(code: string) {
    const { gl, polite } = this, made = this.programs.get(code) ?? this.compile(code);
    if (made.works) return "ready";
    if (polite && !gl.getProgramParameter(made.program, polite.COMPLETION_STATUS_KHR)) return performance.now() - made.since > PATIENCE ? "broken" : "busy";
    made.works = gl.getProgramParameter(made.program, gl.LINK_STATUS);
    made.failed = !made.works;
    return made.works ? "ready" : "broken";
  }

  private compile(code: string) {
    const { gl } = this, made: Program = { program: gl.createProgram(), since: performance.now(), works: false, failed: false, at: {} };
    for (const [type, source] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, code]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(made.program, shader);
      gl.deleteShader(shader);                                    // it goes when its program goes
    }
    gl.linkProgram(made.program);
    this.programs.set(code, made);
    return made;
  }

  /** Runs one pass. Numbers, lists of numbers and textures are handed to the shader by name. */
  private run(code: string, target: Target | null, values: Record<string, number | number[] | WebGLTexture>) {
    const { gl } = this, { program, at } = this.programs.get(code)!;
    gl.useProgram(program);
    let unit = 0;
    for (const [name, value] of Object.entries(values)) {
      const place = (at[name] ??= gl.getUniformLocation(program, name));
      if (typeof value === "number") gl.uniform1f(place, value);
      else if (Array.isArray(value)) { if (value.length === 4) gl.uniform4fv(place, value); else if (value.length === 3) gl.uniform3fv(place, value); else gl.uniform2iv(place, value); }
      else {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value);
        gl.uniform1i(place, unit++);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null);
    gl.viewport(0, 0, target?.w ?? gl.drawingBufferWidth, target?.h ?? gl.drawingBufferHeight);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private setup(texture: WebGLTexture, filter: number) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private target(name: string, w: number, h: number, count: number, filter: number = this.gl.NEAREST) {
    const old = this.targets.get(name), { gl } = this;
    if (old?.w === w && old.h === h) return old;
    old?.textures.forEach((texture) => gl.deleteTexture(texture));
    if (old) gl.deleteFramebuffer(old.frame);
    const made: Target = { frame: gl.createFramebuffer(), textures: [], w, h };
    gl.bindFramebuffer(gl.FRAMEBUFFER, made.frame);
    for (let i = 0; i < count; i++) {
      const texture = gl.createTexture();
      this.setup(texture, filter);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0);
      made.textures.push(texture);
    }
    gl.drawBuffers(made.textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    this.targets.set(name, made);
    return made;
  }

  /** Draws every character once, and measures where its ink is. */
  private letters(w: number, h: number, font: string) {
    const key = `${w} ${h} ${font} ${document.fonts.status}`, { gl } = this;
    if (key === this.made) return;
    this.made = key;
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    ctx.canvas.width = w * CHARS.length;
    ctx.canvas.height = h;
    ctx.font = `600 ${h * 0.98}px ${font}`;
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff";
    [...CHARS].forEach((letter, i) => ctx.fillText(letter, (i + 0.5) * w, h * 0.8));
    const { data } = ctx.getImageData(0, 0, w * CHARS.length, h);
    this.setup(this.tiles, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);

    // How much ink is in each of the 2 × 3 parts of a character, from the bottom up, next to the fullest part of all.
    const sums = new Float32Array(CHARS.length * 8);
    for (let y = 0; y < h; y++) for (let x = 0; x < w * CHARS.length; x++) {
      const part = Math.floor(((h - 1 - y) / h) * 3) * 2 + Math.floor(((x % w) / w) * 2);
      sums[Math.floor(x / w) * 8 + part] += data[(y * w * CHARS.length + x) * 4 + 3];
    }
    const full = sums.reduce((a, b) => Math.max(a, b)) * 0.88;
    this.setup(this.ruler, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 2, CHARS.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, Uint8Array.from(sums, (sum) => Math.min(255, (sum / full) * 255)));
  }

  /**
   * `open` is how far apart the sheets are, from 0 to 1. `wave` is the sheet that the picture has reached, and `light` the one that is lit.
   * `landed` goes from 0 to 1 after each jump of attention. `rest` is how much the row is just itself, with no picture in it. `clock` and `t` are in ms.
   */
  print(shape: Shape, ratio: number, font: string, now: { yaw: number; pitch: number; clock: number; t: number; wave: number; away: number; out: number; seed: number; bare: boolean }) {
    const { gl } = this, width = gl.drawingBufferWidth / ratio, height = gl.drawingBufferHeight / ratio;
    const tw = Math.max(5, Math.round(Math.max(3, Math.min(6.2, Math.max(4.2, width / 100), height / 88)) * this.size * ratio)), th = Math.round(tw * 1.7);
    const cols = Math.ceil((width * ratio) / tw), rows = Math.ceil((height * ratio) / th), samples = [cols * ACROSS, rows * DOWN] as const;
    this.letters(tw, th, font);

    const drawn = this.target("scene", ...samples, 2), inked = this.target("ink", ...samples, 1, gl.LINEAR_MIPMAP_LINEAR), stacked = this.target("layers", ...samples, 1, gl.LINEAR), picked = this.target("pick", cols, rows, 1);
    const h = height - (3 * th) / ratio;                          // which leaves a little room above and below
    // It is measured from the bottom left, like everything on the graphics card.
    const [x, y] = shape.mid ?? [0, 0], unit = Math.max((2 * shape.half[0]) / width, (2 * shape.half[1]) / h);
    const view = [x - (width / 2) * unit, y - (height / 2) * unit, (tw / ACROSS / ratio) * unit, (th / DOWN / ratio) * unit];
    if (!now.bare) {
      this.run(scene(shape.code), drawn, { view, from: shape.from, to: shape.to, yaw: now.yaw, pitch: now.pitch, clock: now.clock / 1000, t: now.t / 1000 });
      this.run(ink, inked, { light: drawn.textures[0], form: drawn.textures[1] });
    }
    gl.bindTexture(gl.TEXTURE_2D, inked.textures[0]);
    gl.generateMipmap(gl.TEXTURE_2D);                             // smaller and smaller copies, which are the blur. Without them the texture has no size, even at rest
    this.run(layers, stacked, { ink: inked.textures[0], now: [now.wave, now.away, now.out, now.seed], wide: width / height });
    this.run(pick, picked, { ink: stacked.textures[0], ruler: this.ruler });
    this.run(print, null, { cells: picked.textures[0], tiles: this.tiles, tile: [tw, th] });
  }
}
