"use client";

import Link from "next/link";
import { Fragment, useRef, useState } from "react";
import type { Question } from "../../lib/content";
import Drawing from "./Drawing";
import { noise } from "./shapes";
import { useLive } from "./useLive";
import "./ask.css";

// How long things take, in ms. OPEN is how long the page shows the transformer first. A picked answer stays up for longer.
const OPEN = 2600, START = 700, WORD = 260, SMALL_WORD = 85, HOLD = 6000, HOLD_PICKED = 10_000;

const split = (text: string) => text.split(" ");

/** Pick a question. Like a diffusion model, the picture forms out of noise and the words fill in from blanks. */
export default function Ask({ questions, children }: { questions: Question[]; children: React.ReactNode }) {
  // It moves on by itself. `asked` counts, so picking the same question again starts it again.
  const [{ at, said, picked, asked }, set] = useState<{ at: number; said: number | null; picked: boolean; asked: number }>({ at: 0, said: null, picked: false, asked: 0 });
  const root = useRef<HTMLDivElement>(null);
  const now = questions[at];
  const headline = split(now.answer).length;
  const total = headline + split(now.more).length;
  const spoken = said ?? 0;
  const wait = spoken === 0 ? START : spoken < headline ? WORD : spoken < total ? SMALL_WORD : picked ? HOLD_PICKED : HOLD;

  const { ref, running, setRunning, live } = useLive(wait, () => {
    if (spoken < total) set({ at, said: spoken + 1, picked, asked });
    else if (!root.current?.querySelector(".ask-words:hover, .ask-words a:focus, .stage:active, .stage:focus-visible"))
      set({ at: (at + 1) % questions.length, said: 0, picked: false, asked: asked + 1 });
  }, asked);

  // While paused, or for someone who prefers less motion, an answer is already said.
  const shown = said ?? (running ? 0 : total);
  const lit = shown < total ? shown : Infinity;
  const ask = (i: number) => set({ at: i, said: running ? 0 : Infinity, picked: true, asked: asked + 1 });

  return (
    <div ref={ref} className="ask-frame">
      <div className="ask" ref={root}>
        <div className="ask-intro">{children}</div>
        <Drawing shape={now.shape} seed={at} asked={asked} wait={asked === 0 ? OPEN : 0} live={live} still={!running} />

        <div className="ask-words">
          {/* Every answer sits in the same cell, so the tallest one sets the height and nothing jumps. */}
          {questions.map((q, i) => (
            <div key={q.ask} className={i === at ? "is-on" : undefined} inert={i !== at}>
              <p className="ask-now" aria-hidden="true">{q.ask}</p>
              <h2><Said text={q.answer} said={lit} /></h2>
              <p><Said text={q.more} said={lit - headline} /></p>
              <Link href={q.href}>{q.link}</Link>
            </div>
          ))}
        </div>

        <ul className="ask-list">
          {questions.map((q, i) => (
            <li key={q.ask}><button aria-pressed={i === at} onClick={() => ask(i)}>{q.ask}</button></li>
          ))}
        </ul>

        <button className="ask-pause text-button" onClick={() => { set({ at, said: shown, picked, asked }); setRunning(!running); }}>{running ? "Pause" : "Play"}</button>
        <span className="sr-only" aria-live={picked ? "polite" : "off"}>{picked ? `${now.answer}. ${now.more}` : ""}</span>
      </div>
    </div>
  );
}

/** The order the words are filled in: shuffled, but the same every time. */
const shuffled = (count: number) => Array.from({ length: count }, (_, i) => i).sort((a, b) => noise(a, count, 3, 1) - noise(b, count, 3, 1));

/** Text that starts as blanks and fills in, in any order. Screen readers get all of it at once. */
function Said({ text, said }: { text: string; said: number }) {
  const words = split(text), order = shuffled(words.length);
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, i) => {
          const turn = order.indexOf(i);
          return <Fragment key={i}><span className={turn < said - 1 ? "is-said" : turn === said - 1 ? "is-new" : undefined}>{word}</span> </Fragment>;
        })}
      </span>
    </>
  );
}
