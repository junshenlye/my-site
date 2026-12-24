"use client";

import { useEffect, useRef } from "react";
import { clamp, ease, noise, shapes, type At, type Now, type Part, type Shape, type ShapeName, type V } from "./shapes";

const COUNT = 1728;      // every cell of the stack, and no shape has more
const DIFFUSE = 2600;    // ms for the cells to turn into noise, and the noise into something else
const STEPS = 26;        // the noise is taken away a little at a time
const CLOUD = 2;         // how far the noise reaches
const CHARS = "abcdefghijkmnopqrstuvwxyz0123456789?!@#%&*+=<>/";   // noise is made of these
const REST = 2500;       // ms it stays where a visitor leaves it
const DONE = 99_999;
const GLOW = 3400;       // ms for a band of light to climb what the cells have become

type Box = { x0: number; x1: number; y0: number; y1: number };
type Look = { yaw: number; pitch: number; box: Box };
type Flyer = { p: V; u: V; v: V; on: number; hot: number; char?: string };
/** Where each of the cells sits in a shape. Spare ones hide behind a cell that is already taken. */
type Seats = { part: number; cell: number; spare: boolean }[];

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixV = (a: V, b: V, k: number): V => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const COLORS = Array.from({ length: 9 }, (_, i) => `rgb(${[[241, 255], [241, 176], [241, 46]].map(([a, b]) => Math.round(mix(a, b, i / 8))).join()})`);   // white to amber

const seats = new Map<Shape, Seats>();
/** A random spot for cell `i`, evenly spread through a ball. */
function spot(i: number, step: number): V {
  const up = noise(i, step, 1, 5) * 2 - 1, around = noise(i, step, 2, 5) * Math.PI * 2, far = Math.cbrt(noise(i, step, 3, 5)) * CLOUD, flat = Math.sqrt(1 - up * up);
  return [Math.cos(around) * flat * far, up * far, Math.sin(around) * flat * far];
}
const CLOUDS = Array.from({ length: COUNT }, (_, i) => spot(i, 0));

/** Cells are handed out from the bottom up, so the foot of one shape becomes the foot of the next. */
function seatsOf(shape: Shape) {
  let list = seats.get(shape);
  if (!list) {
    const all = shape.parts.flatMap((part, p) => part.cells.map((c, cell) => ({ part: p, cell, y: c.p[1], x: c.p[0] }))).sort((a, b) => a.y - b.y || a.x - b.x);
    const taken = new Set<number>();
    list = Array.from({ length: COUNT }, (_, i) => {
      const n = Math.floor((i * all.length) / COUNT);
      const spare = taken.has(n);
      taken.add(n);
      return { part: all[n].part, cell: all[n].cell, spare };
    });
    seats.set(shape, list);
  }
  return list;
}

const within = ({ yaw, reach = Infinity }: Shape, turn: number) => Math.min(reach - yaw, Math.max(-reach - yaw, turn));

const camera = (yaw: number, pitch: number, x = 0, y = 0, scale = 1): At => {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return (p) => {
    const z1 = p[0] * sy + p[2] * cy;
    const depth = z1 * cp - p[1] * sp;
    const size = (9 / (9 + depth)) * scale;
    return { x: x + (p[0] * cy - p[2] * sy) * size, y: y - (p[1] * cp + z1 * sp) * size, size, depth };
  };
};

function boxOf(shape: Shape, yaw: number, pitch: number): Box {
  const at = camera(yaw, pitch);
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const points of [...shape.parts.filter((p) => !p.spin || !shape.bounds).flatMap((p) => p.edges), shape.bounds ?? []]) for (const point of points) {
    const { x, y } = at(point);
    box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x);
    box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
  }
  return box;
}

/** Moves a point, or a direction, along with its part. */
function moved(part: Part, now: Now, [x, y, z]: V, direction = false): V {
  if (part.drop) return [x, direction ? y : y - part.drop(now), z];
  if (!part.spin) return [x, y, z];
  const a = part.spin(now);
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
}

/** The cells, wherever they are right now. */
class Cells {
  shape: Shape = shapes.stack;
  now: Now = { t: 0, clock: 0, seed: 0 };
  look: Look = { yaw: shapes.stack.yaw, pitch: shapes.stack.pitch, box: boxOf(shapes.stack, shapes.stack.yaw, shapes.stack.pitch) };
  flown = 1;             // 0 to 1, how far along the change is
  turn = 0; tilt = 0;    // how far a visitor has turned it
  private from: { flyers: Flyer[]; look: Look; shape: Shape; now: Now; solid: number } | null = null;

  become(shape: Shape, animate: boolean) {
    if (animate) {
      const full = Math.PI * 2;
      const look = { ...this.look, yaw: this.look.yaw - Math.round((this.look.yaw - shape.yaw) / full) * full };
      this.from = { flyers: this.flyers(), look, shape: this.shape, now: this.now, solid: this.solid() };
      this.flown = 0;
      this.turn = this.tilt = 0;
    } else if (!animate) { this.from = null; this.flown = 1; this.turn = this.tilt = 0; }
    this.shape = shape;
  }

  private solid() { return ease(clamp((this.flown - 0.82) / 0.18)); }

  /** 0 when a side faces away. */
  private facing(part: Part) {
    if (!part.normal) return 1;
    const at = camera(this.look.yaw, this.look.pitch);
    const [n, m] = [part.normal, moved(part, this.now, part.edges[0][0])];
    const { yaw, pitch } = this.look;
    const toward = -((n[0] * Math.sin(yaw) + n[2] * Math.cos(yaw)) * Math.cos(pitch) - n[1] * Math.sin(pitch));
    const eye = at(m), side = (n[0] * Math.cos(yaw) - n[2] * Math.sin(yaw)) * (eye.x / eye.size), up = (n[1] * Math.cos(pitch) + (n[0] * Math.sin(yaw) + n[2] * Math.cos(yaw)) * Math.sin(pitch)) * (-eye.y / eye.size);
    return clamp((toward * (9 + eye.depth) - side - up) * 2);
  }

  private flyers(): Flyer[] {
    const { shape, now, from } = this;
    const facing = shape.parts.map((p) => this.facing(p));
    const band = shape === shapes.stack || shape === shapes.phone || now.t > DONE / 2 ? -1 : ((now.t / GLOW) % 1.5) - 0.2;
    // Like a diffusion model: noise first, then a little less of it at every step.
    const wild = this.flown < 0.3 ? ease(this.flown / 0.3) : 1 - ease((this.flown - 0.3) / 0.7);
    const step = Math.floor(this.flown * STEPS), between = ease(this.flown * STEPS - step);
    return seatsOf(shape).map(({ part: p, cell, spare }, i) => {
      const part = shape.parts[p], { p: mid, u, v, c, r } = part.cells[cell];
      const light = part.light(c, r, now);
      const glow = Math.exp(-(((i / COUNT - band) * 9) ** 2));      // cells count from the bottom up
      const to = { p: moved(part, now, mid), u: moved(part, now, u, true), v: moved(part, now, v, true), on: spare ? 0 : Math.min(1, Math.abs(light) + glow * 0.35) * facing[p], hot: light < 0 ? 1 : glow };
      if (!from || this.flown === 1) return to;
      const a = from.flyers[i];
      const k = ease(clamp((this.flown - 0.15) / 0.3));                          // which object is behind the noise
      const shake = mixV(CLOUDS[(i * 7 + step * 131) % COUNT], CLOUDS[(i * 7 + (step + 1) * 131) % COUNT], between);   // new noise at every step
      const at = mixV(mixV(a.p, to.p, k), CLOUDS[i], wild);
      const flicker = noise(i, step, 4, 5);
      return {
        char: wild > 0.12 + noise(i, 0, 6, 5) * 0.6 ? CHARS[Math.floor(noise(i, Math.floor(step / 3), 7, 5) * CHARS.length)] : undefined,   // each one turns into a block in its own time
        p: mixV(at, shake, wild * 0.12), u: mixV(a.u, to.u, k), v: mixV(a.v, to.v, k),
        on: mix(mix(a.on, to.on, k), 0.08 + flicker * 0.6, wild), hot: mix(mix(a.hot, to.hot, k), i % 5 ? 0 : 1, wild),
      };
    });
  }

  paint(ctx: CanvasRenderingContext2D, room: { x: number; y: number; w: number; h: number }) {
    const { shape, from, now } = this;
    if (this.flown === 1) this.from = null;
    const k = ease(this.flown);
    const sway = Math.sin(now.clock / 5200) * 0.1;
    const aim = { yaw: shape.yaw + sway + this.turn, pitch: clamp((shape.pitch + this.tilt) / 1.2) * 1.2 };
    const box = boxOf(shape, aim.yaw, aim.pitch);
    this.look = !from ? { ...aim, box } : {
      yaw: mix(from.look.yaw, aim.yaw, k), pitch: mix(from.look.pitch, aim.pitch, k),
      box: { x0: mix(from.look.box.x0, box.x0, k), x1: mix(from.look.box.x1, box.x1, k), y0: mix(from.look.box.y0, box.y0, k), y1: mix(from.look.box.y1, box.y1, k) },
    };
    const { x0, x1, y0, y1 } = this.look.box;
    const scale = Math.min(room.w / (x1 - x0), room.h / (y1 - y0));
    const at = camera(this.look.yaw, this.look.pitch, room.x + room.w / 2 - ((x0 + x1) / 2) * scale, room.y + room.h / 2 - ((y0 + y1) / 2) * scale, scale);

    // The cells keep their old order until the old object has faded, then take the new one.
    const leaving = from !== null && this.flown < 0.15;
    const drawn = leaving ? from.shape : shape;
    const time = leaving ? from.now : now;
    const solid = leaving ? from.solid * (1 - this.flown / 0.15) : this.solid();
    const flyers = this.flyers();
    const members: Flyer[][] = drawn.parts.map(() => []);
    seatsOf(drawn).forEach((seat, i) => { if (flyers[i].on > 0.015) members[seat.part].push(flyers[i]); });
    ctx.font = `600 ${Math.max(8, scale * 0.19)}px ${getComputedStyle(ctx.canvas).fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const order = drawn.parts.map((part, i) => ({ part, i, depth: at(moved(part, time, part.mid)).depth })).sort((a, b) => b.depth - a.depth);

    for (const { part, i } of order) {
      const seen = solid * this.facing(part);
      if (seen > 0.01 && (part.body ?? 1) > 0) {
        ctx.beginPath();
        for (const loop of part.edges) {
          loop.forEach((p, n) => { const { x, y } = at(moved(part, time, p)); if (n) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
          ctx.closePath();
        }
        ctx.globalAlpha = seen * (part.body ?? 1);
        ctx.fillStyle = "#121212";
        ctx.fill();
        ctx.globalAlpha = seen * (typeof part.edge === "function" ? part.edge(time) : part.edge ?? 0.5);
        ctx.strokeStyle = COLORS[0];
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      const { yaw, pitch } = this.look;
      const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
      for (const { p, u, v, on, hot, char } of members[i]) {
        const { x, y, size } = at(p);
        ctx.globalAlpha = Math.min(1, on);
        ctx.fillStyle = COLORS[Math.round(hot * 8)];
        if (char) { ctx.fillText(char, x, y); continue; }
        const ux = (u[0] * cy - u[2] * sy) * size, uy = -(u[1] * cp + (u[0] * sy + u[2] * cy) * sp) * size;
        const vx = (v[0] * cy - v[2] * sy) * size, vy = -(v[1] * cp + (v[0] * sy + v[2] * cy) * sp) * size;
        ctx.beginPath();
        ctx.moveTo(x - ux - vx, y - uy - vy);
        ctx.lineTo(x + ux - vx, y + uy - vy);
        ctx.lineTo(x + ux + vx, y + uy + vy);
        ctx.lineTo(x - ux + vx, y - uy + vy);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (solid > 0.01) part.over?.(ctx, at, time, solid);
    }
  }
}

type Props = { shape: ShapeName; seed: number; asked: number; wait: number; live: boolean; still: boolean };

/** Glowing cells. Each time a question is `asked` they wait for `wait` ms, dissolve into noise, and come out as `shape`. Drag it, or use the arrow keys, to turn it. */
export default function Drawing({ shape, seed, asked, wait, live, still }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<{ cells: Cells; since: number; asked: number; due: boolean; push: number; idle: number; held: { x: number; y: number } | null; draw: () => void } | null>(null);

  useEffect(() => {
    const s = (state.current ??= { cells: new Cells(), since: 0, asked, due: true, push: 0, idle: 0, held: null, draw: () => {} });
    const { cells } = s;
    const target: Shape = shapes[shape];
    const clock = cells.now.clock;
    if (s.asked !== asked) {
      s.asked = asked;
      s.since = clock;
      s.due = true;
      s.push = 0;
    }
    if (still && clock === s.since) {              // nothing moves, so go straight to the end
      s.since = clock - DONE;
      s.due = false;
      cells.become(target, false);
    }

    const el = canvas.current!, ctx = el.getContext("2d")!;
    let frame = 0, last = 0;
    const paint = (time: number) => {
      const step = live && last ? Math.min(time - last, 50) : 0;
      last = time;
      const clock = cells.now.clock + step, t = clock - s.since;
      cells.flown = Math.min(1, cells.flown + step / DIFFUSE);
      if (s.due && t >= wait) { s.due = false; cells.become(target, true); }
      cells.now = { clock, seed, t: t < wait ? t : Math.max(0, t - wait - DIFFUSE) };
      if (!s.held) {
        cells.turn = within(target, cells.turn + s.push * step);
        s.push *= Math.exp(-step / 260);
        s.idle += step;
        if (s.idle > REST) {                       // then it swings back to its best side
          const back = Math.exp(-step / 420);
          cells.turn = Math.atan2(Math.sin(cells.turn), Math.cos(cells.turn)) * back;
          cells.tilt *= back;
        }
      }
      const degrees = String(Math.round((Math.atan2(Math.sin(cells.turn), Math.cos(cells.turn)) * 180) / Math.PI) || 0);
      if (stage.current!.getAttribute("aria-valuenow") !== degrees) stage.current!.setAttribute("aria-valuenow", degrees);

      const box = el.getBoundingClientRect(), room = stage.current!.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio, 2);
      const [w, h] = [Math.round(box.width * ratio), Math.round(box.height * ratio)];
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, box.width, box.height);
      cells.paint(ctx, { x: room.left - box.left, y: room.top - box.top, w: room.width, h: room.height });
      if (live) frame = requestAnimationFrame(paint);
    };
    s.draw = () => { if (!live) { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); } };
    const resized = new ResizeObserver(s.draw);
    resized.observe(el);
    frame = requestAnimationFrame(paint);
    return () => { cancelAnimationFrame(frame); resized.disconnect(); };
  }, [shape, seed, asked, wait, live, still]);

  function turn(by: number, tilt = 0) {
    const { cells, draw } = state.current!;
    state.current!.idle = 0;
    cells.turn = within(shapes[shape], cells.turn + by);
    cells.tilt = Math.min(0.6, Math.max(-0.4, cells.tilt + tilt));
    draw();
  }

  return (
    <div
      className="stage" ref={stage} tabIndex={0} role="slider"
      aria-label={`Turn the drawing of ${shapes[shape].is}`} aria-valuemin={-180} aria-valuemax={180} aria-valuenow={0}
      onKeyDown={(e) => {
        const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
        if (way) { e.preventDefault(); turn(way * 0.26); }
      }}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); state.current!.held = { x: e.clientX, y: e.clientY }; state.current!.push = 0; }}
      onPointerMove={(e) => {
        const s = state.current!;
        if (!s.held) return;
        const x = e.clientX - s.held.x, y = e.clientY - s.held.y;
        s.held = { x: e.clientX, y: e.clientY };
        turn(x * 0.009, e.pointerType === "mouse" ? y * 0.005 : 0);
        s.push = x * 0.0004;
      }}
      onPointerUp={() => { state.current!.held = null; }}
      onPointerCancel={() => { state.current!.held = null; }}
    >
      <canvas ref={canvas} aria-hidden="true" />
    </div>
  );
}
