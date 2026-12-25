"use client";

import { useEffect, useRef, useState } from "react";
import { LAYERS, Printer } from "./printer";
import { clamp, ease, shapes, type Shape, type ShapeName } from "./shapes";

// A transformer that makes pictures. It is a row of sheets that stand upright: static goes in on the left, and at every sheet on its way
// to the front the picture gets clearer. Then the last one turns to face you, and the rest are gone. All of it is drawn in text characters.
const OPEN = 550;                       // ms for the row to open
const BEAT = 430;                       // ms from one sheet to the next
const IDLE = 500;                       // ms that the row is at rest at first, before any question
const PAUSE = 80;                       // ms that the last sheet stands still before it turns
const MADE = OPEN + (LAYERS - 1) * BEAT + PAUSE;
const CLOSE = 600;                      // ms for it to turn, while the rest of the row goes
const LOOK = [0.8, 0.36];                 // how far the open row is turned, and from how far above it is seen
const FRAME = 26;                       // ms between two drawings, at least: 33 on most screens
const SLOW = 42;                        // ms between them, on average, that is too slow
const REST = 2500;                      // ms it stays where a visitor leaves it
const DONE = 99_999;
export const LAST = LAYERS + 1;         // one beat for every sheet, and one more for the last words to cool down
export const FINISHED = LAST + 1;       // and then the picture is there

/** Where the light is after so many beats: it waits at every sheet, and then goes on to the next one. */
const climb = (beats: number) => Math.min(LAYERS - 1, Math.floor(beats) + ease(clamp((beats % 1) * 1.5 - 0.5)));

const within = ({ yaw, reach = Infinity }: Shape, turn: number) => Math.min(reach - yaw, Math.max(-reach - yaw, turn));

type Props = { shape: ShapeName; asked: number; live: boolean; still: boolean; flat: boolean; setFlat: (flat: boolean) => void; onTap: () => void; onBeat: (beat: number, asked: number) => void };

/** Each time a question is `asked` the row opens, the old picture is wiped off, and `shape` is made. The first time the row is open already. `onBeat` tells where it is, so everything else can keep time with it. `flat` means there is no graphics card to draw with, so it shows a saved picture. Drag it, or use the arrow keys, to turn it. A tap goes on to the next one. */
export default function Drawing({ shape, asked, live, still, flat, setFlat, onTap, onBeat }: Props) {
  const [drawn, setDrawn] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<{ printer?: Printer | null; shape: Shape; clock: number; t: number; open: number; wave: number; from: { open: number; wave: number }; pace: number; since: number; asked: number; beat: number; turn: number; tilt: number; push: number; idle: number; held: { x: number; y: number; far: number } | null; draw: () => void } | null>(null);

  useEffect(() => {
    const s = (state.current ??= { shape: shapes[shape], clock: 0, t: 0, open: 0, wave: 0, from: { open: 1, wave: 0 }, pace: FRAME, since: 0, asked, beat: -1, turn: 0, tilt: 0, push: 0, idle: 0, held: null, draw: () => {} });
    const target: Shape = shapes[shape];
    if (s.asked !== asked) { s.asked = asked; s.beat = -1; s.since = s.clock; s.from = { open: s.open, wave: s.wave }; s.push = 0; }
    const take = () => { s.shape = target; s.turn = s.tilt = 0; };
    if (still && s.clock === s.since) { s.since = s.clock - DONE; take(); }      // nothing moves, so go straight to the end

    const el = canvas.current!;
    let frame = 0, last = 0, left = false;
    const giveUp = () => { s.printer?.dispose(); s.printer = null; setFlat(true); };
    const paint = (time: number) => {
      if (s.printer === null) return;
      if (live) frame = requestAnimationFrame(paint);
      if (live && last && time - last < FRAME) return;
      if (s.printer === undefined) { s.printer = Printer.on(el, still); setFlat(!s.printer); }
      const idle = asked === 0 && !still, waits = idle && s.clock - s.since < IDLE;      // the row is at rest, so there is no hurry for the picture
      const ready = s.printer?.state(waits ? undefined : s.shape);
      if (ready === "broken") giveUp();
      if (ready === "busy") {                                        // the graphics card is still preparing
        if (!live) s.draw();
        return;
      }
      if (live && last) s.pace += (Math.min(time - last, 100) - s.pace) / 30;
      if (s.printer && s.pace > SLOW) {                                // too slow, so use larger characters, and in the end a saved picture
        s.pace = FRAME;
        s.printer.size += 0.35;
        if (s.printer.size > 2) giveUp();
      }
      const passed = live && last ? Math.min(time - last, 60) : 0;
      last = time;
      s.clock += passed;
      let t = s.clock - s.since - (idle ? IDLE - OPEN : 0);          // ms since the row started to open
      if (waits || s.shape !== target) {
        const next = s.printer?.state(target);                       // starts to prepare the new picture, if that wasn't done yet
        if (next === "broken") giveUp();
        if (next === "busy" && t >= OPEN) {                          // the row rests a little longer, and before the first question the light goes and comes back once more
          const more = idle ? 2 * IDLE : t - OPEN + 1;
          s.since += more;
          t -= more;
        }
        if (t >= OPEN) take();
      }
      const beats = Math.max(0, t - OPEN) / BEAT;
      s.open = t < OPEN ? Math.max(s.from.open, ease(clamp(t / OPEN))) : 1 - ease(clamp((t - MADE) / CLOSE));
      s.wave = t >= OPEN ? climb(beats) : s.from.wave + (Math.round(s.from.wave) - s.from.wave) * ease(clamp((t / OPEN) * 2));
      s.t = t < OPEN ? s.t + passed : Math.max(0, t - MADE - CLOSE);
      const rest = t >= OPEN ? 1 - ease(clamp((t - OPEN) / 250)) : idle ? 1 : ease(clamp((t / OPEN) * 1.6 - 0.6));
      const landed = t < OPEN ? 1 : beats < LAYERS - 1 ? beats % 1 : clamp(beats - LAYERS + 1);
      const light = idle && t < OPEN ? (0.5 - Math.cos((Math.PI * (OPEN - t)) / IDLE) / 2) * -1.2 : s.open ? s.wave : still ? 2 * LAYERS : ((t - MADE) / 200) % (4 * LAYERS);      // a glint still runs through a finished stack now and then

      if (!s.held) {
        s.turn = within(s.shape, s.turn + s.push * passed);
        s.push *= Math.exp(-passed / 260);
        s.idle += passed;
        if (s.idle > REST) {                                         // then it swings back to its best side
          const back = Math.exp(-passed / 420);
          s.turn = Math.atan2(Math.sin(s.turn), Math.cos(s.turn)) * back;
          s.tilt *= back;
        }
      }
      const degrees = String(Math.round((Math.atan2(Math.sin(s.turn), Math.cos(s.turn)) * 180) / Math.PI) || 0);
      if (stage.current!.getAttribute("aria-valuenow") !== degrees) stage.current!.setAttribute("aria-valuenow", degrees);

      const box = el.getBoundingClientRect();
      if (!s.printer || !box.width) return;
      const ratio = Math.min(window.devicePixelRatio, 2);
      const [w, h] = [Math.round(box.width * ratio), Math.round(box.height * ratio)];
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; s.pace = FRAME; }
      s.printer.print(s.shape, ratio, getComputedStyle(el).fontFamily, {
        yaw: s.shape.yaw + Math.sin(s.clock / 5200) * 0.1 + s.turn, pitch: clamp((s.shape.pitch + s.tilt) / 1.2) * 1.2,
        clock: s.clock, t: s.t, open: s.open, wave: s.wave, rest, light, landed, seed: asked,
        look: [0.4 + clamp((LOOK[0] - 0.4 + Math.sin(s.clock / 3100) * 0.06 + s.turn) / 0.8) * 0.8, clamp((LOOK[1] + s.tilt) / 0.9) * 0.9],
      });
      if (s.beat < 0) setDrawn(true);
      const beat = t < OPEN ? 0 : t < MADE + CLOSE ? Math.min(LAST, 1 + Math.floor((t - OPEN) / BEAT)) : FINISHED;
      if (beat !== s.beat) onBeat((s.beat = beat), asked);
      if (s.open === 0 && s.printer.warm()) last = 0;           // that frame says nothing about the speed
    };
    s.draw = () => { if (!live) { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); } };
    const lost = (e: Event) => { e.preventDefault(); giveUp(); };
    const back = () => { s.printer = undefined; cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); };         // paint makes a new one
    const resized = new ResizeObserver(s.draw);
    resized.observe(el);
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", back);
    document.fonts.ready.then(() => { if (!left) s.draw(); });
    frame = requestAnimationFrame(paint);
    return () => {
      left = true;
      cancelAnimationFrame(frame);
      resized.disconnect();
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", back);
    };
  }, [shape, asked, live, still, setFlat, onBeat]);

  useEffect(() => () => { state.current?.printer?.dispose(); state.current = null; }, []);

  function turn(by: number, tilt = 0) {
    const s = state.current!;
    s.idle = 0;
    s.turn = within(s.shape, s.turn + by);
    s.tilt = Math.min(0.6, Math.max(-0.4, s.tilt + tilt));
    s.draw();
  }

  return (
    <div
      className={drawn || flat ? "stage" : "stage is-empty"} ref={stage} tabIndex={0} role="slider"
      aria-label={`Turn the drawing of ${shapes[shape].is}`} aria-valuemin={-180} aria-valuemax={180} aria-valuenow={0}
      onKeyDown={(e) => {
        const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
        if (e.key === "Enter") onTap();
        if (way) { e.preventDefault(); turn(way * 0.26); }
      }}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); state.current!.held = { x: e.clientX, y: e.clientY, far: 0 }; state.current!.push = 0; }}
      onPointerMove={(e) => {
        const s = state.current!;
        if (!s.held) return;
        const x = e.clientX - s.held.x, y = e.clientY - s.held.y;
        s.held = { x: e.clientX, y: e.clientY, far: s.held.far + Math.abs(x) + Math.abs(y) };
        turn(x * 0.009, e.pointerType === "mouse" ? y * 0.005 : 0);
        s.push = x * 0.0004;
      }}
      onPointerUp={() => { const { held } = state.current!; state.current!.held = null; if (held && held.far < 6) onTap(); }}
      onPointerCancel={() => { state.current!.held = null; }}
    >
      <canvas ref={canvas} hidden={flat} aria-hidden="true" />
      {/* eslint-disable-next-line @next/next/no-img-element -- it is one small file, already the right size */}
      {flat && <img src={`/drawings/${shape}.webp`} alt="" />}
    </div>
  );
}
