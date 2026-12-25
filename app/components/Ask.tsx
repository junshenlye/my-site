"use client";

import Link from "next/link";
import { Fragment, useCallback, useRef, useState } from "react";
import type { Question } from "../../lib/content";
import Drawing, { FINISHED, LAST } from "./Drawing";
import { LAYERS } from "./printer";
import { noise } from "./shapes";
import { useLive } from "./useLive";
import "./ask.css";

const HOLD = 7000;          // ms that a finished answer stays

const STATIC = "@#%&$8XZ0ox*+=;:,.";

const split = (text: string) => text.split(" ");

/** One question after another. The picture goes through the layers of a transformer, and gets clearer in each. The words fill in with it. */
export default function Ask({ questions, children }: { questions: Question[]; children: React.ReactNode }) {
  const [{ at, beat, asked }, set] = useState<{ at: number; beat: number; asked: number }>({ at: 0, beat: 0, asked: 0 });   // `asked` counts up
  const [flat, setFlat] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const now = questions[at];

  // The drawing keeps the time: the words follow its `beat`, and an answer starts to wait when its picture is finished.
  const onBeat = useCallback((beat: number, asked: number) => set((s) => (s.asked === asked ? { ...s, beat } : s)), []);
  const next = () => set({ at: (at + 1) % questions.length, beat: 0, asked: asked + 1 });
  const { ref, running, live } = useLive(flat || beat === FINISHED ? HOLD : null, () => {
    const hover = matchMedia("(hover: hover)").matches ? ".ask-words:hover, " : "";      // on a touch screen, a tap would count as hovering for good
    if (!root.current?.querySelector(`${hover}.ask-words a:focus, .stage:active, .stage:focus-visible`)) next();
  }, asked);

  // Every layer that the picture goes through brings some more words of both texts, and the last one brings the last. A still picture has all of them.
  const shown = running && !flat ? Math.min(beat, LAST) : LAST;
  const opening = asked === 0 && shown === 0;      // no question yet, so nothing of it can be read

  return (
    <div ref={ref} className="ask-frame">
      <div className="ask" ref={root}>
        <div className="ask-intro">{children}</div>
        <Drawing shape={now.shape} asked={asked} live={live} still={!running} flat={flat} setFlat={setFlat} onTap={next} onBeat={onBeat} />

        <noscript><style>{".ask-words [data-static] { color: inherit !important } .ask-words [data-static]::after { content: none !important } .ask-words a { opacity: 1 !important }"}</style></noscript>
        <div className="ask-words">
          {/* Every answer sits in the same cell, so the tallest one sets the height and nothing jumps. */}
          {questions.map((q, i) => (
            <div key={q.ask} className={i === at ? "is-on" : undefined} inert={i !== at}>
              <p className="ask-now"><Said text={q.ask} shown={opening ? 0 : LAST} /></p>
              <h2><Said text={q.answer} shown={i === at ? shown : LAST} /></h2>
              <p><Said text={q.more} shown={i === at ? shown : LAST} /></p>
              <Link href={q.href} className={opening ? "is-hidden" : undefined}>{q.link}</Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The static in place of a word. It is cut off where the word ends, so nothing moves. */
const scramble = (word: string, beat: number) => Array.from(word + "..", (_, i) => STATIC[Math.floor(noise(i, word.length, beat, 6) * STATIC.length)]).join("");

/** Text that starts as static. After `shown` layers its share of the words is there, and the newest are lit. Screen readers get all of it at once. */
function Said({ text, shown }: { text: string; shown: number }) {
  const words = split(text), after = (layers: number) => Math.round((words.length * layers) / LAYERS - 0.01);
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, i) => <Fragment key={i}><span data-static={i < after(shown) ? undefined : scramble(word, i + shown)} className={i < after(shown - 1) ? "is-said" : i < after(shown) ? "is-new" : undefined}>{word}</span> </Fragment>)}
      </span>
    </>
  );
}
