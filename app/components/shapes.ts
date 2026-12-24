// The objects the drawing can turn into. Each one is a few flat parts covered in small square cells,
// so the cells of one can fly off and become another.

export type V = [number, number, number];
export type Now = { t: number; clock: number; seed: number };   // ms since the shape was finished, ms in total, which question
export type Cell = { p: V; u: V; v: V; c: number; r: number };   // middle, half its width, half its height, column, row
export type At = (p: V) => { x: number; y: number; size: number; depth: number };
export type Part = {
  cells: Cell[];
  edges: V[][];
  /** Brightness of a cell. Below zero means amber. */
  light: (c: number, r: number, now: Now) => number;
  mid: V;              // what decides which part is in front
  normal?: V;          // set on closed objects, whose far side is hidden
  body?: number;       // how solid it is, 0 to 1
  edge?: number | ((now: Now) => number);
  spin?: (now: Now) => number;    // how far it has turned about the z axis
  drop?: (now: Now) => number;    // how far it has slid down
  over?: (ctx: CanvasRenderingContext2D, at: At, now: Now, alpha: number) => void;
};
/** It can be turned until `reach`, the angle past which it stops looking like anything. */
export type Shape = { is: string; yaw: number; pitch: number; reach?: number; parts: Part[]; bounds?: V[] };

const AMBER = "255,176,46";
const WHITE = "241,241,241";

/** 0 to 1. Looks random, but is always the same for the same place and beat. */
export function noise(a: number, b: number, c: number, d: number) {
  let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 1274126177) ^ Math.imul(d + 1, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const clamp = (t: number) => Math.min(1, Math.max(0, t));
export const ease = (t: number) => t * t * (3 - 2 * t);
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const minus = (a: V, b: V) => add(a, b, -1);
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: V) => Math.hypot(...a);
const times = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];

/** A quiet flicker, the same on every surface. */
function hum(a: number, c: number, r: number, clock: number) {
  const beat = Math.floor(clock / 700);
  const between = ease((clock / 700) % 1);
  return noise(a, c, r, beat) * between + noise(a, c, r, beat - 1) * (1 - between);
}
const surface = (id: number, level = 0.1) => (c: number, r: number, { clock }: Now) => level + hum(id, c, r, clock) ** 3 * 0.22;

/** A soft wide stroke under a thin bright one, so it reads as light. */
function shine(ctx: CanvasRenderingContext2D, color: string, alpha: number, width: number) {
  if (alpha < 0.02) return;
  for (const [w, a] of [[width * 5, 0.12], [width * 2.4, 0.22], [width, 1]]) {
    ctx.lineWidth = w;
    ctx.strokeStyle = `rgba(${color},${alpha * a})`;
    ctx.stroke();
  }
}

function glow(ctx: CanvasRenderingContext2D, { x, y }: { x: number; y: number }, radius: number, alpha: number) {
  if (alpha < 0.01) return;
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, `rgba(${AMBER},${alpha})`);
  light.addColorStop(1, `rgba(${AMBER},0)`);
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function curve(ctx: CanvasRenderingContext2D, at: At, points: V[]) {
  const [a, b, c, d] = points.map(at);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.bezierCurveTo(b.x, b.y, c.x, c.y, d.x, d.y);
}

/** A flat grid of cells around `mid`. `u` and `v` run from the middle to the right and top edges. */
function sheet(mid: V, u: V, v: V, cols: number, rows: number, light: Part["light"], rest: Partial<Part> = {}): Part {
  const cells: Cell[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const p = add(add(mid, u, ((c + 0.5) / cols) * 2 - 1), v, 1 - ((r + 0.5) / rows) * 2);
    cells.push({ p, u: times(u, 0.8 / cols), v: times(v, 0.8 / rows), c, r });
  }
  const corner = (a: number, b: number) => add(add(mid, u, a), v, b);
  return { cells, edges: [[corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1)]], light, mid, ...rest };
}

/** A closed box. The front has its own grid and lights, the other sides just hum. */
function box(mid: V, [w, h, d]: V, cell: number, front: { cols: number; rows: number; light: Part["light"] }, rest: Partial<Part> = {}): Part[] {
  const n = (x: number) => Math.max(1, Math.round((x * 2) / cell));
  const side = (normal: V, k: number, u: V, v: V, cols: number, rows: number, light: Part["light"]) =>
    ({ ...sheet(add(mid, normal, k), u, v, cols, rows, light, { body: 0.94, edge: 0.5, ...rest }), mid, normal });
  return [
    side([0, 0, -1], d, [w, 0, 0], [0, h, 0], front.cols, front.rows, front.light),
    side([0, 0, 1], d, [-w, 0, 0], [0, h, 0], n(w), n(h), surface(1)),
    side([1, 0, 0], w, [0, 0, d], [0, h, 0], n(d), n(h), surface(2)),
    side([-1, 0, 0], w, [0, 0, -d], [0, h, 0], n(d), n(h), surface(3)),
    side([0, 1, 0], h, [w, 0, 0], [0, 0, d], n(w), n(d), surface(4, 0.16)),
    side([0, -1, 0], h, [w, 0, 0], [0, 0, -d], n(w), n(d), surface(5)),
  ];
}

/** A rounded tube from `a` to `b`, made of flat strips. A different `rb` makes it a cone. The strips wrap around `mid`. */
function tube(a: V, b: V, ra: number, rb: number, strips: number, cols: number, rows: number, light: Part["light"], rest: Partial<Part> = {}): Part[] {
  const axis = times(minus(b, a), 1 / length(minus(b, a)));
  const u = cross(axis, Math.abs(axis[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]), across = times(u, 1 / length(u)), up = cross(axis, across);
  const at = (end: V, radius: number, i: number) => {
    const angle = ((i + 0.5) / strips) * Math.PI * 2;
    return add(add(end, across, Math.cos(angle) * radius), up, Math.sin(angle) * radius);
  };
  const mid = times(add(a, b), 0.5), ring = Array.from({ length: strips }, (_, i) => i);
  const side = { mid, body: 0.94, edge: 0.45, light, ...rest };
  return [
    ...ring.map((i) => {
      const [a0, a1, b0, b1] = [at(a, ra, i), at(a, ra, i + 1), at(b, rb, i), at(b, rb, i + 1)];
      const cells: Cell[] = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const k = (r + 0.5) / rows, from = add(times(a0, 1 - k), b0, k), to = add(times(a1, 1 - k), b1, k);
        cells.push({ p: add(times(from, 1 - (c + 0.5) / cols), to, (c + 0.5) / cols), u: times(minus(to, from), 0.4 / cols), v: times(minus(b0, a0), 0.4 / rows), c: c + i * cols, r });
      }
      const n = cross(minus(a1, a0), minus(b0, a0));
      return { ...side, cells, edges: [[a0, a1, b1, b0]], normal: times(n, 1 / length(n)) };
    }),
    { ...side, cells: [], edges: [ring.map((i) => at(a, ra, i))], normal: times(axis, -1), edge: 0.7 },
    { ...side, cells: [], edges: [ring.map((i) => at(b, rb, i))], normal: axis, edge: 0.7 },
  ];
}

// ── The transformer ──────────────────────────────────────────────────────────

const PER_BLOCK = 3, BLOCKS = 4, SIDE = 12, GAP = 0.33, BREAK = 0.34, STEP = 0.29;
const PANES = PER_BLOCK * BLOCKS;
const place = (i: number) => (i - (SIDE - 1) / 2) * STEP;
const paneY = (p: number) => p * GAP + Math.floor(p / PER_BLOCK) * BREAK - ((PANES - 1) * GAP + (BLOCKS - 1) * BREAK) / 2;
const column = (seed: number, p: number) => Math.floor(noise(seed, Math.floor(p / PER_BLOCK), 4, 2) * SIDE);   // the one that lights up
const swell = (p: number, clock: number) => Math.exp(-((p - (((clock / 3800) % 1) * (PANES + 8) - 4)) ** 2) / 3);   // a slow wave of light, always rising
const lit = (p: number, { t, clock }: Now) => clamp(ease(clamp((t - 350) / 800)) * (PANES + 0.5) - p) * (0.55 + swell(p, clock) * 0.45);

function pane(p: number): Part {
  const y = paneY(p);
  const half = place(SIDE - 1) + 0.24;
  return sheet([0, y, 0], [half, 0, 0], [0, 0, half], SIDE, SIDE, (c, r, now) => {
    const weight = hum(p, c, r, now.clock);
    const hot = c === column(now.seed, p) ? lit(p, now) : 0;
    return hot > 0.02 ? -hot * (0.45 + weight * 0.55) : 0.045 + weight ** 3 * (0.3 + swell(p, now.clock) * 0.6);
  }, {
    body: 0.62,
    edge: ({ clock }) => 0.22 + swell(p, clock) * 0.36,
    over(ctx, at, now, alpha) {
      const beat = now.clock / 1400 + noise(p, 1, 1, 1);
      const slow = Math.floor(beat);
      const hot = lit(p, now), wave = swell(p, now.clock);
      const from = hot > 0 ? column(now.seed, p) : Math.floor(noise(p, 3, 5, slow) * SIDE);
      ctx.globalCompositeOperation = "lighter";
      const heart = at([place(column(now.seed, p)), y, 0]);
      glow(ctx, heart, heart.size * (0.8 + wave * 0.5), alpha * hot * (0.07 + wave * 0.12));
      // Attention: the lit column reaching across to the others.
      for (let c = 0; c < SIDE; c++) {
        if (c === from || (wave < 0.3 && c % 3)) continue;
        const weight = noise(p, c, 77, slow) ** 2;
        const a: V = [place(from), y, place(Math.floor(noise(p, 1, 9, slow) * SIDE))];
        const b: V = [place(c), y, place(Math.floor(noise(p, c, 9, slow) * SIDE))];
        const lift: V = [0, GAP * (0.4 + Math.abs(from - c) * 0.08), 0];
        curve(ctx, at, [a, add(a, lift), add(b, lift), b]);
        shine(ctx, hot > 0 ? AMBER : WHITE, alpha * weight * Math.sin((beat % 1) * Math.PI) * (hot > 0 ? hot * 0.9 : 0.2 + wave * 0.4), 0.7 + weight);
      }
      // The light rising from the pane below.
      if (p > 0) for (let d = 1; d < SIDE; d += 3) {
        const below = paneY(p - 1), x = place(column(now.seed, p - 1));
        curve(ctx, at, [[x, below, place(d)], [x, (below + y) / 2, place(d)], [place(from), (below + y) / 2, place(d)], [place(from), y, place(d)]]);
        shine(ctx, AMBER, alpha * hot * 0.45, 0.9);
      }
      ctx.globalCompositeOperation = "source-over";
    },
  });
}

const stack: Shape = { is: "a transformer", yaw: 0.66, pitch: 0.42, parts: Array.from({ length: PANES }, (_, p) => pane(p)) };

// ── A phone with a chat ──────────────────────────────────────────────────────

const LETTERS: Record<string, string[]> = {
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["###", "..#", "###", "#..", "###"],
  "3": ["###", "..#", ".##", "..#", "###"],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "###", "..#", "###"],
  "6": ["###", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", "..#", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "###"],
  I: ["#", "#", "#", "#", "#"],
  M: ["#...#", "##.##", "#.#.#", "#...#", "#...#"],
  N: ["#..#", "##.#", "#.##", "#..#", "#..#"],
  O: ["###", "#.#", "#.#", "#.#", "###"],
  R: ["##.", "#.#", "##.", "#.#", "#.#"],
  "?": ["###", "..#", ".##", "...", ".#."],
  " ": [".", ".", ".", ".", "."],
};
const spell = (word: string) => Array.from({ length: 5 }, (_, r) => [...word].map((l) => LETTERS[l][r]).join("."));
const TICK = ["......#", ".....##", "#...##.", "##.##..", ".###...", "..#...."];

/** A speech bubble with its tail on the left or right. */
function bubble(mid: V, art: string[], tail: -1 | 1, light: (ink: boolean, c: number, r: number, now: Now) => number): Part {
  const cell = 0.12, cols = art[0].length + 4, rows = art.length + 4;
  const w = (cols * cell) / 2, h = (rows * cell) / 2, k = 0.16;
  const part = sheet(mid, [w, 0, 0], [0, h, 0], cols, rows, (c, r, now) => light(art[r - 2]?.[c - 2] === "#", c, r, now), { body: 0.96, edge: 0.95 });
  part.cells = part.cells.filter(({ c, r }) => (c > 0 && c < cols - 1) || (r > 0 && r < rows - 1));
  const s = (x: number, y: number): V => [mid[0] + x * tail, mid[1] + y, mid[2]];
  part.edges = [[s(-w + k, h), s(w - k, h), s(w, h - k), s(w, -h + k), s(w + 0.05, -h - 0.32), s(w - 0.5, -h), s(-w + k, -h), s(-w, -h + k), s(-w, h - k)]];
  return part;
}

const TYPING = 1100;   // how long the reply takes
const phone: Shape = {
  is: "a phone showing which rooms are free", yaw: 0.42, pitch: 0.14, reach: 0.85,
  parts: [
    ...box([0, 0, 0], [1.26, 2.52, 0.16], 0.3, {
      cols: 14, rows: 28,
      light: (c, r, { t, clock }) => {
        if (c === 0 || c === 13 || r === 0 || r === 27) return 0.42;             // the rim
        if (r === 1 && c > 4 && c < 9) return 0.9;                               // camera
        if (r === 26 && c > 3 && c < 10) return 0.8;                             // home bar
        if (r === 23 && c > 1 && c < 12) return 0.32;                            // where you type
        if (r > 3 && r < 21 && r % 2 === 0 && c > 1 && c < 12) {                 // the whole school: a row for each room, amber when it's free
          if (c === 2) return 0.75;
          return c > 3 && t > TYPING + r * 60 && noise(c, r, 5, 8) > 0.68 ? -0.95 : 0.2;
        }
        return 0.055 + hum(9, c, r, clock) ** 3 * 0.12;
      },
    }, { edge: 0.85 }),
    bubble([1.15, 0.95, -0.55], spell("ROOM?"), 1, (ink) => (ink ? 1 : 0.13)),
    bubble([-1.15, -0.5, -0.6], TICK, -1, (ink, c, r, { t, clock }) => {
      if (t > TYPING) return ink ? -1 : -0.16;
      const dot = [2, 5, 8].indexOf(c);
      return dot >= 0 && r === 5 ? -0.35 - 0.65 * clamp(Math.sin(clock / 140 - dot)) : -0.16;
    }),
  ],
};

// ── Two servers in a rack ────────────────────────────────────────────────────

const server = (id: number, y: number) => box([0, y, 0], [1.75, 0.52, 1.3], 0.29, {
  cols: 26, rows: 8,
  light: (c, r, { clock }) => {
    if (r === 0 || r === 7 || c === 0 || c === 25) return 0.1;
    if (c > 20) return c === 23 && r % 2 ? (noise(id, r, 3, Math.floor(clock / (240 + r * 60))) > 0.35 ? -1 : -0.2) : 0.05;   // status lights
    return c % 5 === 0 ? 0.03 : c % 5 === 1 ? 0.75 : 0.3 + hum(id, c, r, clock) ** 3 * 0.25;                                     // drives
  },
}, { edge: 0.8 });

const rack: Shape = {
  is: "two servers in a small rack", yaw: 0.55, pitch: 0.3,
  parts: [
    ...[-1, 1].flatMap((x) => [-1, 1].flatMap((z) => box([x * 1.95, 0, z * 1.36], [0.1, 1.75, 0.1], 0.2, { cols: 1, rows: 18, light: (_, r) => (r % 2 ? 0.55 : 0.2) }))),
    ...[-1, 1].flatMap((y) => box([0, y * 1.82, 0], [2.05, 0.07, 1.46], 0.5, { cols: 20, rows: 1, light: () => 0.4 }, { edge: 0.6 })),
    ...server(11, 0.72),
    ...server(12, -0.72),
  ],
};

// ── A trophy, won in 20 minutes ──────────────────────────────────────────────

const round = (x: number, y: number, z: number, radius: number, angle: number): V => [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, z];
const CUP: [number, number][] = [[0.52, -1.12], [0.2, -0.86], [0.17, -0.42], [0.62, -0.05], [0.98, 0.45], [1.14, 1.1], [1.2, 1.8]];   // radius and height, from the foot up
const MINUTES = spell("20 MIN");

const handle = (side: -1 | 1): Part => {
  const at = (radius: number, i: number) => round(side * 1.12, 1.02, 0, radius, Math.PI / 2 - side * (i / 16) * Math.PI * 1.02);
  const arc = Array.from({ length: 17 }, (_, i) => i);
  const cells = arc.slice(1).map((i): Cell => ({
    p: at(0.54, i - 0.5), u: times(minus(at(0.54, i), at(0.54, i - 1)), 0.38), v: times(minus(at(0.62, i - 0.5), at(0.46, i - 0.5)), 0.4), c: i, r: 0,
  }));
  return { cells, edges: [[...arc.map((i) => at(0.65, i)), ...arc.reverse().map((i) => at(0.43, i))]], light: () => 0.75, mid: [0, 0, 1.2], edge: 0.8 };
};

const trophy: Shape = {
  is: "a trophy that says 20 minutes", yaw: 0.34, pitch: 0.36, reach: 0.9,
  parts: [
    handle(-1), handle(1),
    ...CUP.slice(1).flatMap(([radius, y], i) => {
      const [below, foot] = CUP[i];
      return tube([0, foot, 0], [0, y, 0], below, radius, 18, i > 2 ? 2 : 1, [2, 3, 3, 4, 5, 5][i], (c, r, { clock }) =>
        0.3 + noise(i, c, r, 5) * 0.22 + (i === 5 && r === 4 ? 0.3 : 0) + 0.45 * Math.max(0, Math.sin(clock / 1500 - y - (c / (i > 2 ? 2 : 1)) * 0.35)) ** 8, { edge: 0.25 });
    }),
    ...box([0, -1.6, 0], [1.35, 0.46, 0.75], 0.3, {
      cols: 26, rows: 9,
      light: (c, r) => (MINUTES[r - 2]?.[c - 3] === "#" ? -1 : 0.08),
    }, { edge: 0.8 }),
  ],
};

// ── Down the side of a building, over the guard ──────────────────────────────

/** They slide down a little, and stop. */
const slid = ({ t }: Now) => ease(clamp((t - 300) / 2200)) * 0.62;
const HIP: V = [0, -0.62, -1.42], GUARD: V = [0, 0.52, -0.12], CURVE = 0.46;
const over = (radius: number, k: number): V => [0, GUARD[1] + Math.sin(k * Math.PI) * radius, GUARD[2] + Math.cos(k * Math.PI) * radius];   // along the arc, from inside to outside

const limb = (a: V, b: V, thick: number, level: number, end = thick) =>
  tube(add(HIP, a, 1.5), add(HIP, b, 1.5), thick * 1.5, end * 1.5, 8, 1, Math.max(1, Math.round(length(minus(b, a)) / 0.1)), (c, r) => level + noise(c, r, 4, 4) * 0.2, { drop: slid, edge: 0.5, body: 1 });

const wall = (): Part => {
  const part = sheet([0, -0.15, 0], [1.6, 0, 0], [0, 2.4, 0], 18, 27, (c, r, now) => 0.07 + ((c + (r >> 1) * 2) % 4 ? 0.05 : 0) + hum(6, c, r, now.clock) ** 3 * 0.1);
  part.cells = part.cells.filter(({ p }) => Math.abs(p[0]) > 1 || p[1] < 0.5 || p[1] > 1.95);
  part.edges.push([[-0.98, 0.5, 0], [0.98, 0.5, 0], [0.98, 1.95, 0], [-0.98, 1.95, 0]]);      // the other way round, so it is a hole
  return { ...part, mid: [0, 0, 1.5], body: 0.9, edge: 0.4 };
};

const rescue: Shape = {
  is: "a rescuer on a rope, going out of a window over a curved guard", yaw: 0.66, pitch: 0.2, reach: 1.2,
  parts: [
    wall(),
    ...[-1, 1].flatMap((x) => box([x * 1.02, 1.22, 0], [0.07, 0.8, 0.1], 0.2, { cols: 1, rows: 11, light: () => 0.6 }, { edge: 0.7 })),
    ...[0.45, 2].flatMap((y) => box([0, y, 0], [1.09, 0.07, 0.1], 0.2, { cols: 14, rows: 1, light: () => 0.6 }, { edge: 0.7 })),
    // The guard: an arc over the sill, with a groove for the rope.
    ...[-0.31, 0.31].flatMap((x): Part[] => {
      const strips = Array.from({ length: 9 }, (_, i): Part => {
        const a = over(CURVE, i / 9), b = over(CURVE, (i + 1) / 9), mid = times(add(a, b), 0.5);
        const n = minus(mid, GUARD);
        return { ...sheet([x, mid[1], mid[2]], [0.23, 0, 0], times(minus(b, a), 0.5), 4, 1, (c) => 0.72 + (c % 2) * 0.2, { edge: 0.95, body: 1 }), mid: [0, 0.7, -0.3], normal: times(n, 1 / length(n)) };
      });
      const cheek = Array.from({ length: 10 }, (_, i) => add(over(CURVE, i / 9), [x + Math.sign(x) * 0.23, 0, 0]));
      return [...strips, { cells: [], edges: [cheek], light: () => 0, mid: [0, 0.7, -0.3], normal: [Math.sign(x), 0, 0], edge: 0.95, body: 1 }];
    }),
    // Legs apart, one higher than the other, feet against the wall.
    ...limb([0.12, -0.02, 0], [0.3, 0.02, 0.56], 0.095, 0.45), ...limb([0.3, 0.02, 0.56], [0.36, -0.5, 1.14], 0.07, 0.45),
    ...limb([-0.12, 0, 0], [-0.3, 0.42, 0.5], 0.095, 0.8), ...limb([-0.3, 0.42, 0.5], [-0.36, 0.06, 1.14], 0.07, 0.8),
    ...limb([0, -0.1, 0.02], [0, 0.48, -0.13], 0.14, 0.5, 0.2), ...limb([0, 0.48, -0.13], [0, 0.6, -0.16], 0.2, 0.5, 0.07),
    ...limb([0.17, 0.52, -0.14], [0.04, 0.62, 0.3], 0.065, 0.6), ...limb([-0.18, 0.52, -0.14], [-0.1, 0.12, 0.12], 0.065, 0.9),
    // The head, in a helmet.
    ...limb([0, 0.62, -0.16], [0, 0.72, -0.17], 0.07, 0.6, 0.13), ...limb([0, 0.72, -0.17], [0, 0.84, -0.18], 0.15, 0.95, 0.15), ...limb([0, 0.84, -0.18], [0, 0.93, -0.19], 0.15, 0.95, 0.07),
  ],
};
// The rope comes out of the room, over the guard, and down to the harness.
rescue.parts.findLast((p) => p.mid[2] === -0.3)!.over = (ctx, at, now, alpha) => {
  const hip = add(HIP, [0, 0.05 - slid(now), 0]);
  const points = [[0, 0.72, 1.3] as V, ...Array.from({ length: 11 }, (_, i) => over(CURVE + 0.03, (i + 2) / 12)), hip];
  ctx.beginPath();
  points.map(at).forEach(({ x, y }, i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineJoin = "round";
  shine(ctx, AMBER, alpha, 2.2);
};

// ── A motor that stops when its computer dies ────────────────────────────────

const CRASH = 2000, COAST = 1700, SPEED = 0.0042;
const alive = ({ t }: Now) => t < CRASH;
/** How far the blades have turned. They run, slow down, and stay put. */
function turned({ t }: Now) {
  const slowing = clamp((t - CRASH) / COAST);
  return SPEED * (Math.min(t, CRASH) + COAST * (slowing - slowing ** 2 / 2));
}

const blade = (i: number): Part => {
  const turn = (i / 3) * Math.PI * 2;
  const width = (r: number) => 0.74 * Math.sin(Math.PI * clamp((r - 0.12) / 1.98) ** 0.85) ** 0.7;
  const put = (s: number, r: number): V => {
    const x = s + (r / 2) ** 2 * 0.35;
    return [x * Math.cos(turn) - r * Math.sin(turn), x * Math.sin(turn) + r * Math.cos(turn), -0.75 + s * 0.4];
  };
  const cells: Cell[] = [];
  for (let r = 0; r < 10; r++) for (let c = -4; c <= 4; c++) {
    const [s, radius] = [c * 0.16, 0.5 + r * 0.16];
    if (Math.abs(s) > width(radius) - 0.05) continue;
    const p = put(s, radius);
    cells.push({ p, u: times(add(put(s + 0.1, radius), p, -1), 0.64), v: times(add(put(s, radius + 0.1), p, -1), 0.64), c, r });
  }
  const rim = Array.from({ length: 15 }, (_, k) => 0.3 + (k / 14) * 1.79);
  return {
    cells, spin: (now) => -turned(now), mid: put(0, 1), body: 0.9, edge: 0.9,
    edges: [[...rim.map((r) => put(-width(r), r)), ...rim.reverse().map((r) => put(width(r), r))]],
    light: (c, r, now) => (now.t < CRASH + COAST ? -1 : 1) * (0.42 + noise(i, c + 5, r, 3) * 0.4),
  };
};

const screen: V = [-2.2, -1.55, -0.5];
const motor: Shape = {
  is: "a motor with a propeller, and the computer that runs it", yaw: 0.46, pitch: 0.24,
  bounds: Array.from({ length: 12 }, (_, i) => round(0, 0, -0.75, 2.05, (i / 6) * Math.PI)),
  parts: [
    ...tube([0, 0, 0.1], [0, 0, 2.1], 0.86, 0.86, 14, 2, 12, (c, r) => (r < 2 || r > 9 ? 0.42 : c % 2 ? 0.3 : 0.08)),
    ...tube([0, 0, -0.6], [0, 0, 0.1], 0.2, 0.2, 8, 2, 3, () => 0.4),
    ...[0, 1, 2].map(blade),
    ...tube([0, 0, -1.1], [0, 0, -0.6], 0.36, 0.36, 10, 2, 2, () => 0.5),
    ...box(screen, [0.84, 0.6, 0.08], 0.3, {
      cols: 15, rows: 11,
      light: (c, r, now) => {
        if (!alive(now)) return c > 2 && c < 12 && r > 0 && r < 10 && (c - 2 === r || c - 2 === 10 - r) ? 1 : 0.05;   // crashed
        const beat = Math.floor(now.clock / 90) % 15;
        const line = [5, 5, 5, 5, 4, 2, 7, 9, 5, 5, 4, 5, 5, 5, 5][c];
        return r === line ? -1 + ((beat - c + 15) % 15) * 0.05 : 0.06;
      },
    }, { edge: 0.9 }),
    ...box(add(screen, [0, -0.78, 0.1]), [0.46, 0.06, 0.25], 0.25, { cols: 6, rows: 1, light: () => 0.5 }),
  ],
};
motor.parts[14].over = (ctx, at, now, alpha) => {
  curve(ctx, at, [add(screen, [-0.3, 0.6, 0.1]), add(screen, [-0.3, 1.7, 0.5]), [-1.9, 0.1, 1.5], [-0.86, 0.1, 1.5]]);
  shine(ctx, alive(now) ? AMBER : WHITE, alpha * (alive(now) ? 0.9 : 0.3), 1.6);
};

export const shapes = { stack, trophy, rescue, phone, motor, rack };
export type ShapeName = Exclude<keyof typeof shapes, "stack">;
