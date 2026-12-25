// The objects in the drawing, as shaders. `map` gives the distance to the nearest surface, which is all a solid needs.
// `skin` says what that surface is like: how light its paint is, how glossy, how much it glows in white (below zero: it is a
// thin line, without an outline of its own), and how much it glows in amber. `back`, if there is one, draws what is behind
// everything: white, amber, and lines. x goes right, y goes up, and z goes away from the viewer.

type Corner = [number, number, number];

/** `half` is half the width and height that must fit in the picture, around `mid`. It can be turned until `reach`. All of it is in the box between `from` and `to`. */
export type Shape = { is: string; yaw: number; pitch: number; reach?: number; half: [number, number]; mid?: [number, number]; from: Corner; to: Corner; code: string };

/** 0 to 1. Looks random, but is always the same for the same place and beat. */
export function noise(a: number, b: number, c: number, d: number) {
  let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 1274126177) ^ Math.imul(d + 1, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const clamp = (t: number) => Math.min(1, Math.max(0, t));
export const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * Gives a shader `word`, for text on a flat front around `spot`. All of it moves together and is made of whole characters,
 * at 1, 1.5, 2… times its size here, so it stays solid when it is small. It may be a little wider than `size`.
 * With `air`, large text keeps some room around it, and has more sizes to pick from.
 */
const letters = (rows: string[], { name = "word", air = false } = {}) => {
  const columns = Array.from(rows[0], (_, x) => rows.reduce((bits, row) => bits * 2 + (row[x] === "#" ? 1 : 0), 0));
  const each = [...rows[0].matchAll(/[#.]+/g)].map((letter) => `vec2(${letter.index}, ${letter[0].length})`);
  const steps = air ? "4.0" : "2.0";
  return `
const int ${name}Columns[${columns.length}] = int[](${columns.join(", ")});
const vec2 ${name}Letters[${each.length}] = vec2[](${each.join(", ")});     // where each one starts, and how wide it is
float ${name}(vec3 spot, vec2 size) {
  vec2 count = vec2(${columns.length}, ${rows.length}), grid = view.zw * vec2(4, 6), room = size / grid / count;
${air ? "  if (room.x > 1.25) room.x *= 0.85;\n" : ""}  float big = max(1.0, floor(min(room.x, room.y) * ${steps} + 0.25) / ${steps}), wide = min(room.x, 1.15 * big);
  vec3 way = spot - eye;
  vec2 mid = (vec2(dot(way, right), dot(way, up)) * 11.0 / dot(way, ahead) - view.xy) / grid;
  vec2 here = floor(gl_FragCoord.xy / vec2(4, 6)) - floor(mid - count * vec2(wide, big) / 2.0 + 0.5);
  for (int i = 0; i < ${each.length}; i++) {
    vec2 letter = vec2(${name}Letters[i].y, count.y);
    float start = floor((${name}Letters[i].x + letter.x / 2.0) * wide - letter.x * big / 2.0 + 0.5);
    vec2 at = floor((here - vec2(start, 0)) / big);
    float left = here.x - start, right = ceil(letter.x * big) - 1.0 - left;
    if (right < left && letter.x > 4.0) at.x = letter.x - 1.0 - floor(right / big);           // counted from the right, so both sides are as thick
    if (at == clamp(at, vec2(0), letter - 1.0)) return float((${name}Columns[int(${name}Letters[i].x + at.x)] >> int(at.y)) & 1);
  }
  return 0.0;
}`;
};
const ROOM = letters([
  "#####. .####. .####. ##...## ###.",
  "##..## ##..## ##..## ###.### ..##",
  "##..## ##..## ##..## ####### ..##",
  "#####. ##..## ##..## ##.#.## .##.",
  "####.. ##..## ##..## ##...## .##.",
  "##.##. ##..## ##..## ##...## ....",
  "##..## ##..## ##..## ##...## .##.",
  "##..## .####. .####. ##...## .##.",
], { name: "wide", air: true }) + letters([              // where there is no room for thick letters
  "###. .##. .##. #...# ##.",
  "#..# #..# #..# ##.## ..#",
  "#..# #..# #..# #.#.# ..#",
  "###. #..# #..# #.#.# .#.",
  "#.#. #..# #..# #...# .#.",
  "#..# #..# #..# #...# ...",
  "#..# .##. .##. #...# .#.",
], { name: "thin" }) + "float word(vec3 spot, vec2 size) { return size.x / view.z < 150.0 ? thin(spot, size) : wide(spot, size); }";
const TWENTY = letters([
  ".#####.  .#####.     ##.....##  ##  ##....##",
  "##...##  ##...##     ###...###  ##  ###...##",
  ".....##  ##...##     ####.####  ##  ####..##",
  "....##.  ##...##     ##.###.##  ##  ##.##.##",
  "..###..  ##...##     ##..#..##  ##  ##..####",
  ".##....  ##...##     ##.....##  ##  ##...###",
  "##.....  ##...##     ##.....##  ##  ##....##",
  "#######  .#####.     ##.....##  ##  ##....##",
], { air: true });

const DEAD = letters([
  "##..##......##..##",
  "..##..........##..",
  "##..##......##..##",
  "..................",
  "....##########....",
  "..####......####..",
]);

// A hand holding a phone. The free rooms light up one after another, and then one of them is picked.
const phone: Shape = {
  is: "a hand holding a phone that shows which rooms are free", yaw: 0.2, pitch: 0.06, reach: 0.7, half: [2.0, 2.78], mid: [0.05, -0.16], from: [-1.95, -4.5, -0.75], to: [2.6, 2.6, 1.9],
  code: `${ROOM}
const vec2 ROOM = vec2(0.58, 0.58), GRID = vec2(0, -0.78);     // the size of a room, and the middle of all 4 × 5
vec2 roomOf(vec2 p) { return clamp(floor((p - GRID) / ROOM + vec2(2, 2.5)), vec2(0), vec2(3, 4)); }
vec2 inRoom(vec2 p) { return p - GRID - (roomOf(p) - vec2(1.5, 2)) * ROOM; }
float body(vec3 p) {
  vec2 w = vec2(flat2(p.xy, vec2(1.3, 2.55), 0.34), abs(p.z) - 0.15) + 0.04;
  return length(max(w, 0.0)) + min(max(w.x, w.y), 0.0) - 0.04;
}
float fingers(vec3 p) {               // four come round from behind, on the left
  float d = 9.0;
  for (float i = 0.0; i < 4.0; i++) {
    float y = -1.72 + i * 0.54, tip = i == 0.0 ? 0.16 : i == 3.0 ? 0.08 : 0.0;
    d = min(d, blend(stick(p, vec3(-0.4, y - 0.2, 0.6), vec3(-1.4, y, 0.24), 0.26, 0.23), stick(p, vec3(-1.4, y, 0.2), vec3(-1.0 - tip, y + 0.17, -0.26), 0.22, 0.11), 0.08));
  }
  return d;
}
float hand(vec3 p) {
  float palm = blend(stick(p, vec3(0.3, -1.4, 0.72), vec3(0.8, -2.8, 0.75), 0.55, 0.55), stick(p, vec3(0.8, -2.8, 0.75), vec3(1.5, -6.0, 1.2), 0.55, 0.75), 0.3);
  float thumb = blend(stick(p, vec3(0.9, -2.0, 0.6), vec3(1.66, -1.3, 0.12), 0.4, 0.27), stick(p, vec3(1.66, -1.3, 0.08), vec3(1.2, -0.35, -0.36), 0.25, 0.18), 0.1);
  return min(blend(palm, thumb, 0.25), fingers(p));
}
float map(vec3 p) { return min(body(p), hand(p)); }
vec4 skin(vec3 p, vec3 n) {
  if (body(p) > 0.01) {
    bool nail = flat2((p.xy - vec2(1.2, -0.36)) * turn2(-0.45), vec2(0.1, 0.14), 0.08) < 0.0 && p.z < -0.45;
    return vec4(nail ? 1.0 : 0.62, 0, nail ? 0.3 : 0.03, 0);
  }
  if (n.z > -0.7) return vec4(0.7, 0.4, 0.06, 0);
  float edge = flat2(p.xy, vec2(1.3, 2.55), 0.34), notch = flat2(p.xy - vec2(0, 2.24), vec2(0.3, 0.07), 0.07);
  if (edge > -0.1) return vec4(0.6, 0, 0.35, 0);
  if (notch < 0.0) return vec4(0, 0, 0.45, 0);
  float letters = word(vec3(0, 1.43, -0.15), vec2(2.2, 0.86));
  if (letters > 0.0) return vec4(0, 0, letters, 0);
  vec2 room = roomOf(p.xy), q = inRoom(p.xy);
  float turn = (4.0 - room.y) * 4.0 + room.x;
  bool open = turn == 1.0 || turn == 6.0 || turn == 8.0 || turn == 11.0 || turn == 14.0;
  float seen = smoothstep(0.0, 0.2, t - 0.2 - turn * 0.09), pick = turn == 6.0 ? smoothstep(1.8, 2.1, t) : 0.0;
  if (flat2(q, vec2(0.22 + 0.05 * pick), 0.06) > 0.0) return vec4(0);
  float tick = min(line(q, vec2(-0.15, 0.0), vec2(-0.04, -0.11)), line(q, vec2(-0.04, -0.11), vec2(0.16, 0.14)));
  if (pick > 0.0) return vec4(0, 0, 0.55 * (1.0 - pick), tick < 0.05 ? 0.0 : pick);
  return vec4(0, 0, open ? 0.1 + 0.45 * seen : 0.1, 0);
}` };

const trophy: Shape = {
  is: "a trophy that says 20 minutes", yaw: 0.14, pitch: 0.14, reach: 0.9, half: [2.15, 2.72], mid: [0, -0.12], from: [-2.1, -2.6, -1.5], to: [2.1, 2.45, 1.5],
  code: `${TWENTY}
float outside(float y) {              // the radius of the cup and its stem at each height
  float bowl = 1.36 * pow(clamp((y + 0.32) / 2.7, 0.0, 1.0), 0.38);
  float stem = 0.18 + 0.55 * exp(-6.0 * (y + 1.24)) + 0.17 * exp(-60.0 * (y + 0.6) * (y + 0.6));
  return max(bowl, stem) + 0.08 * smoothstep(2.18, 2.26, y);
}
float cup(vec3 p) {
  float r = length(p.xz), y = clamp(p.y, -1.24, 2.4);
  float d = (r - outside(y)) * 0.6;
  d = max(d, -(r - outside(y) + 0.1) * 0.6 * step(0.0, p.y) - 9.0 * step(p.y, 0.0));
  return max(d, abs(p.y - 0.56) - 1.8);
}
float handles(vec3 p) {
  float r = length(p.xz) - outside(clamp(p.y, -0.3, 2.1)) + 0.03;
  vec2 q = vec2(abs(p.x) - 1.24, p.y - 1.25);
  return max(length(vec2(length(q * vec2(1, 0.84)) - 0.62, p.z)) - 0.13, -r);
}
float plinth(vec3 p) { return min(box(p - vec3(0, -1.76, 0), vec3(1.5, 0.52, 0.8), 0.04), box(p - vec3(0, -2.4, 0), vec3(1.68, 0.12, 0.96), 0.04)); }
float map(vec3 p) { return min(min(cup(p), handles(p)), plinth(p)); }
vec4 skin(vec3 p, vec3 n) {
  if (plinth(p) > 0.01) return vec4(0.55, 1, 0.02, 0);
  float ink = n.z < -0.5 && p.y > -2.28 ? word(vec3(0, -1.76, -0.8), vec2(2.8, 0.9)) : 0.0;
  return vec4(n.z < -0.5 ? 0.03 : 0.45, 0, 0, ink);
}` };

// A rescuer on a tight rope that runs out of the window, over the guard, and down.
const rescue: Shape = {
  is: "a rescuer on a rope, going down a building over a curved guard", yaw: -1.08, pitch: 0.12, reach: 1.3, half: [2.3, 2.65], mid: [-0.55, 0.2], from: [-1.3, -6, -3.4], to: [7, 6, 2.2],
  code: `
const float BIG = 1.42;
const vec2 SILL = vec2(0.24, 1.0);                             // the middle of the guard, as z and y
vec3 hip() { return vec3(0, -0.85 - 0.45 * smoothstep(0.2, 2.4, t) - 0.03 * sin(clock * 1.6), -1.58); }
float wall(vec3 p) { return max(max(-p.z, -1.25 - p.x), -box(p - vec3(0, 4, 0), vec3(0.95, 3, 1.9), 0.0)); }
float guard(vec3 p) {                 // a curved saddle: a groove between two raised edges
  vec2 q = p.zy - SILL;
  float x = abs(p.x), r = length(q), rim = smoothstep(0.24, 0.3, x);
  float d = max(abs(r - 0.6 - rim * 0.05) - 0.06 - rim * 0.06, -q.y);
  d = min(d, max(abs(-q.x - 0.6 - rim * 0.05) - 0.06 - rim * 0.06, abs(q.y + 0.3) - 0.31));
  return max(d, x - 0.44) * 0.9;
}
float rope(vec3 p) {
  vec2 q = p.zy - SILL;
  vec3 h = hip() + vec3(0, 0.15, 0.15);
  float d = max(length(vec2(length(q) - 0.73, p.x)) - 0.05, -q.y);
  d = min(d, stick(p, vec3(0, SILL.y, SILL.x - 0.73), h, 0.05, 0.05));
  d = min(d, stick(p, vec3(0, SILL.y, SILL.x + 0.73), vec3(0, 0.9, 3), 0.05, 0.05));
  return min(d, stick(p, h + vec3(0.3, -0.2, -0.35), h + vec3(0.3, -9.0, -0.35), 0.035, 0.035));
}
float helmet(vec3 p) {
  p -= vec3(0, 1.14, -0.36);
  float shell = max(length(p * vec3(1.05, 0.95, 0.9)) - 0.25, -p.y - 0.01);
  return min(shell, box(p - vec3(0, 0.0, 0.08), vec3(0.2, 0.025, 0.29), 0.02));
}
float legs(vec3 p) {
  float s = p.x > 0.0 ? 1.0 : 0.0;                             // the near leg stands higher
  p.x = abs(p.x);
  vec3 knee = vec3(0.24, 0.08 + 0.2 * s, 0.52), foot = vec3(0.26, -0.24 + 0.36 * s, 1.0);
  float d = min(stick(p, vec3(0.12, 0, 0), knee, 0.17, 0.125), stick(p, knee, foot, 0.125, 0.085));
  return min(d, box(p - foot - vec3(0, 0.05, 0.05), vec3(0.09, 0.2, 0.075), 0.05));
}
float torso(vec3 p) {
  float d = blend(stick(p, vec3(0, 0, 0), vec3(0, 0.62, -0.27), 0.18, 0.24), stick(p, vec3(-0.17, 0.72, -0.3), vec3(0.17, 0.72, -0.3), 0.13, 0.13), 0.12);
  return min(d, length(p - vec3(0, 1.08, -0.33)) - 0.17);
}
float arms(vec3 p) {                  // one hand on the rope above, the other on the brake
  float d = min(stick(p, vec3(-0.25, 0.72, -0.3), vec3(-0.26, 0.74, 0.1), 0.095, 0.08), stick(p, vec3(-0.26, 0.74, 0.1), vec3(-0.02, 1.02, 0.4), 0.08, 0.075));
  return min(d, min(stick(p, vec3(0.28, 0.7, -0.3), vec3(0.38, 0.32, -0.44), 0.1, 0.085), stick(p, vec3(0.38, 0.32, -0.44), vec3(0.24, 0.02, -0.12), 0.085, 0.075)));
}
float person(vec3 p) {
  p = (p - hip()) / BIG;
  float near = length(p - vec3(0, 0.4, 0.2)) - 1.35;           // far away, a ball around all of it will do
  if (near > 0.3) return near * BIG;
  return BIG * min(min(helmet(p), torso(p)), min(legs(p), arms(p)));
}
float map(vec3 p) { return min(min(wall(p), guard(p)), min(rope(p), person(p))); }
vec4 skin(vec3 p, vec3 n) {
  if (rope(p) < 0.01) return vec4(0, 0, 0, 1);
  if (guard(p) < 0.01) return abs(p.x) < 0.25 ? vec4(0.12, 0, 0, 0) : vec4(0.4, 0, 0.6, 0);         // a dark groove between light edges
  if (person(p) < 0.01) {
    vec3 q = (p - hip()) / BIG;
    if (helmet(q) < 0.01) return vec4(1, 0.5, 0.12, 0);
    bool leg = legs(q) < 0.01, belt = abs(dot(q, vec3(0, 0.92, -0.39)) - 0.08) < 0.06;
    return belt && !leg ? vec4(0.03, 0, 0, 0) : vec4(leg ? 0.7 : 0.85, 0, q.y > 0.9 ? 0.25 : leg ? 0.22 : 0.05, 0);
  }
  if (n.z > -0.5) return vec4(0.02, 0, 0, 0);
  float frame = box(vec3(p.xy - vec2(0, 4), 0), vec3(1.15, 3.2, 1), 0.0);
  return vec4(0, 0, frame < 0.0 ? 0.3 : 0.045 * exp(-0.4 * max(0.0, p.x - 1.0)), 0);
}` };

// Under water. The computer dies, the blades slow down by themselves, and the last bubbles leave.
const motor: Shape = {
  is: "a motor with a propeller under water, and the computer that runs it", yaw: 0.62, pitch: 0.1, half: [2.95, 2.85], mid: [0.65, -0.05], from: [-2.6, -2.75, -3.8], to: [2.2, 2.4, 2.9],
  code: `${DEAD}
const float CRASH = 2.0, COAST = 1.7, TOP = 2.35;
const vec3 AXIS = vec3(0, 0.38, 0);
const vec2 SCREEN = vec2(0.82, 0.6);
float turned() {                      // the blades run, slow down, and stop with one straight up
  float slowing = clamp((t - CRASH) / COAST, 0.0, 1.0);
  return 0.6 + 4.2 * (min(t, CRASH) + COAST * (slowing - slowing * slowing / 2.0));
}
float blades(vec3 p) {
  p.z += 3.0;
  float near = abs(p.z) - 0.4;
  if (near > 0.3) return near;
  p.xy *= turn2(turned());
  float a = mod(atan(p.x, p.y) + 1.0472, 2.0944) - 1.0472;
  vec2 q = length(p.xy) * vec2(sin(a), cos(a)), s = vec2(q.x, p.z) * turn2(0.2);
  vec3 b = vec3(s.x, q.y - 0.76, s.y), size = vec3(0.36, 0.64, 0.07);
  float k = length(b / size), g = length(b / (size * size));
  return k * (k - 1.0) / g * 0.7;
}
float hub(vec3 p) { return stick(p, vec3(0, 0, -3.4), vec3(0, 0, -2.85), 0.16, 0.3); }
float can(vec3 p) {
  float r = length(p.xy), z = p.z - 1.0;
  vec2 w = vec2(r - 0.8, abs(z) - 1.25) + 0.1;
  float d = (length(max(w, 0.0)) + min(max(w.x, w.y), 0.0) - 0.1) * 0.8;
  d = min(d, stick(p, vec3(0, 0, -0.4), vec3(0, 0, -0.5), 0.36, 0.3));
  return min(d, max(r - 0.15, abs(p.z + 1.6) - 1.3));
}
vec3 atScreen(vec3 p) { p -= vec3(-0.95, -1.68, 0.55); p.xz *= turn2(-0.72); return p; }
float computer(vec3 p) {
  vec3 q = atScreen(p);
  float d = box(q, vec3(SCREEN, 0.09), 0.05);
  return min(d, min(box(q - vec3(0, -0.75, 0.05), vec3(0.1, 0.2, 0.05), 0.02), box(q - vec3(0, -0.93, 0), vec3(0.42, 0.04, 0.24), 0.03)));
}
float wire(vec3 p) {
  vec3 a = vec3(-0.35, -1.55, 1.25), b = vec3(0.1, -1.35, 2.1), c = vec3(0, 0.0, 2.1);
  return min(stick(p, a, b, 0.05, 0.05), stick(p, b, c, 0.05, 0.05));
}
float map(vec3 p) { vec3 m = p - AXIS; return min(min(min(blades(m), hub(m)), can(m)), min(computer(p), wire(p))); }
vec4 skin(vec3 p, vec3 n) {
  bool alive = t < CRASH;
  vec3 m = p - AXIS;
  if (computer(p) < 0.01) {
    vec3 q = atScreen(p);
    if (q.z > -0.08 || flat2(q.xy, SCREEN - 0.09, 0.03) > 0.0) return vec4(0.6, 0, 0.2, 0);
    if (alive) {
      float x = q.x * 5.0 - clock * 5.0, slow = sin(x * 0.25), beat = 0.3 * sin(x) * exp(-3.0 * slow * slow);
      return vec4(0, 0, 0, smoothstep(0.08, 0.05, abs(q.y - beat)));
    }
    return vec4(0, 0, word(vec3(-1.01, -1.67, 0.48), vec2(1.44, 0.98)), 0);      // x x, and a mouth that turns down
  }
  if (wire(p) < 0.01) return vec4(0.4, 0, 0.1, alive ? 1.0 : 0.0);
  if (blades(m) < 0.01) return vec4(0.8, 0.3, 0.3, 0);
  if (hub(m) < 0.01) return vec4(0.6, 0.8, 0.03, 0);
  if (abs(m.z - 0.12) < 0.1 && length(m.xy) > 0.6) return vec4(0, 0, 0, 1);       // the motor's own light never goes out
  if (n.z < -0.6) return vec4(0.22, 0, 0, 0);
  bool groove = abs(m.z - 1.05) < 1.0 && fract(m.z * 2.0) < 0.2;
  return vec4(groove ? 0.1 : 0.5, groove ? 0.0 : 0.3, 0, 0);
}
vec3 back(vec2 at) {
  float wave = TOP + 0.05 * sin(at.x * 3.1 + clock * 1.3) + 0.035 * sin(at.x * 7.3 - clock * 0.9);
  vec3 seen = vec3(0.3 * smoothstep(0.03, 0.0, abs(at.y - wave)), 0, step(abs(at.y - wave), 0.02) * 0.9);
  for (float i = 0.0; i < 9.0; i++) {                          // bubbles, while the blades turn
    float age = 3.0 * fract(clock / 3.0 + hash(vec2(i, 1)));
    if (t - age > CRASH + COAST * 0.4) continue;
    vec2 b = vec2(-1.8 + 1.7 * hash(vec2(i, 2)) + 0.05 * sin(age * 4.0 + i), -0.2 + 1.2 * hash(vec2(i, 3)) + 0.35 * age + 0.1 * age * age);
    float size = 0.08 + 0.08 * hash(vec2(i, 4)), d = length(at - b);
    if (b.y + size < wave && d < size) seen = vec3(0.35, 0, d > size - 0.035 ? 0.8 : 0.0);
  }
  return seen;
}` };

const rack: Shape = {
  is: "two servers in a rack", yaw: 0.26, pitch: 0, reach: 0.9, half: [3.3, 3], mid: [0.12, 0], from: [-3.1, -5, -1.85], to: [3.1, 5, 1.5],
  code: `
const vec3 UNIT = vec3(2.58, 0.66, 1.4);
const float STEP = 1.54, BAY = 1.06, LEFT = -2.12;            // from one unit to the next, the width of a drive, and where the four begin
float place(float y) { return clamp(floor(y / STEP), -3.0, 2.0); }
vec3 inUnit(vec3 p) { return p - vec3(0, (place(p.y) + 0.5) * STEP, 0); }
float posts(vec3 p) { return box(vec3(abs(p.x) - 2.88, 0, p.z + 1.5), vec3(0.22, 9, 0.1), 0.02); }
float map(vec3 p) { return min(box(inUnit(p), UNIT, 0.04) * 0.9, posts(p)); }
vec4 skin(vec3 p, vec3 n) {
  vec3 q = inUnit(p);
  if (posts(p) < 0.01) return vec4(n.z < -0.5 && flat2(vec2(abs(p.x) - 2.88, mod(p.y, STEP / 3.0) - STEP / 6.0), vec2(0.09, 0.11), 0.0) > 0.0 ? 0.28 : 0.0, 0, 0, 0);
  bool ours = place(p.y) == 0.0 || place(p.y) == -1.0;         // the rest of the rack is empty
  if (n.z > -0.5) return vec4(0, 0, n.y > 0.5 && ours ? 0.8 : 0.0, 0);
  if (flat2(q.xy, UNIT.xy, 0.04) > -0.03) return vec4(0, 0, ours ? -1.0 : -0.2, 0);
  if (!ours) return vec4(0);
  if (q.y > UNIT.y - 0.13) return vec4(0, 0, 0.8, 0);          // light falls on the top edge
  float side = abs(q.x);
  if (side > 2.12) return vec4(0, 0, side < 2.15 ? -0.5 : length(vec2(side - 2.36, abs(q.y + 0.07) - 0.3)) < 0.07 ? 0.7 : 0.0, 0);      // an ear, with two screws
  float bay = floor((q.x - LEFT) / BAY), x = q.x - LEFT - (bay + 0.5) * BAY;
  if (bay > 0.0 && x < 0.03 - BAY / 2.0) return vec4(0, 0, -0.4, 0);
  if (abs(x) < 0.36 && min(abs(q.y - 0.3), abs(q.y - 0.02)) < 0.015) return vec4(0, 0, -0.45, 0);                                       // slots for air
  if (flat2(vec2(x - 0.14, q.y + 0.34), vec2(0.22, 0.06), 0.0) < 0.0) return vec4(0, 0, 0.75, 0);                                       // a handle
  bool on = hash(vec2(bay + place(p.y) * 5.0, floor(clock * 2.5))) > 0.25;
  return vec4(0, 0, 0, length(vec2(x + 0.28, q.y + 0.34)) < 0.085 ? (on ? 1.0 : 0.3) : 0.0);
}` };

export const shapes = { trophy, rescue, phone, motor, rack };
export type ShapeName = keyof typeof shapes;
