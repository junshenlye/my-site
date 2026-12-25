"use client";

import { useEffect, useRef, useState } from "react";
import { LAYERS, Printer } from "./printer";
import { clamp, ease, shapes, type Shape, type ShapeName } from "./shapes";

// A transformer that makes pictures. It is a row of sheets that stand upright and come towards us from left to right. A lit one glides along
// it, from static to clear, and at the end it grows until it is all there is. All of it is drawn in text characters.
const OPEN = 450;                       // ms for the old picture to be put away, while the row appears
const BEAT = 70;                        // ms for the light to go from one sheet to the next
const IDLE = 500;                       // ms that the row is at rest at first, before any question
const PAUSE = 300;                      // ms that the whole row can be read, with the finished picture at its end
const MADE = OPEN + (LAYERS - 1) * BEAT + PAUSE;
const CLOSE = 600;                      // ms for the last sheet to grow until it is all there is
const FRAME = 26;                       // ms between two drawings, at least: 33 on most screens
const SLOW = 42;                        // ms between them, on average, that is too slow
const REST = 2500;                      // ms it stays where a visitor leaves it
const DONE = 99_999;
export const LAST = LAYERS + 1;         // one beat for every sheet, and one more for the last words to cool down
export const FINISHED = LAST + 1;       // and then the picture is there

const within = ({ yaw, reach = Infinity }: Shape, turn: number) => Math.min(reach - yaw, Math.max(-reach - yaw, turn));

type Props = { shape: ShapeName; asked: number; live: boolean; still: boolean; flat: boolean; setFlat: (flat: boolean) => void; onTap: () => void; onBeat: (beat: number, asked: number) => void };

/** Each time a question is `asked` the old picture goes back to the start of the row, and `shape` is made. The first time the row is there already. `onBeat` tells where it is, so everything else can keep time with it. `flat` means there is no graphics card to draw with, so it shows a saved picture. Drag it, or use the arrow keys, to turn it. A tap goes on to the next one. */
export default function Drawing({ shape, asked, live, still, flat, setFlat, onTap, onBeat }: Props) {
  const [drawn, setDrawn] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<{ printer?: Printer | null; shape: Shape; clock: number; t: number; pace: number; since: number; asked: number; beat: number; turn: number; tilt: number; push: number; idle: number; held: { x: number; y: number; far: number } | null; draw: () => void } | null>(null);

  useEffect(() => {
    const s = (state.current ??= { shape: shapes[shape], clock: 0, t: 0, pace: FRAME, since: 0, asked, beat: -1, turn: 0, tilt: 0, push: 0, idle: 0, held: null, draw: () => {} });
    const target: Shape = shapes[shape];
    if (s.asked !== asked) { s.asked = asked; s.beat = -1; s.since = s.clock; s.push = 0; }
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
        if (next === "busy" && t >= OPEN) {                          // the row rests a little longer
          const more = idle ? 2 * IDLE : t - OPEN + 1;
          s.since += more;
          t -= more;
        }
        if (t >= OPEN) take();
      }
      const beats = Math.max(0, t - OPEN) / BEAT;
      const wave = Math.min(LAYERS - 1, beats);
      const away = asked === 0 || t >= OPEN ? 1 : ease(clamp(t / OPEN));
      const out = t < OPEN ? 0 : ease(clamp((t - MADE) / CLOSE));
      s.t = t < OPEN ? s.t + passed : Math.max(0, t - MADE - CLOSE);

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
        clock: s.clock, t: s.t, wave, away, out, seed: asked, bare: waits,
      });
      if (s.beat < 0) setDrawn(true);
      const beat = t < OPEN ? 0 : t < MADE + CLOSE ? Math.min(LAST, 1 + Math.floor((t - OPEN) / BEAT)) : FINISHED;
      if (beat !== s.beat) onBeat((s.beat = beat), asked);
      if (out === 1 && s.printer.warm()) last = 0;           // that frame says nothing about the speed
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
