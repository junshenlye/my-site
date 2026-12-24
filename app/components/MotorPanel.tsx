"use client";

import { useState } from "react";
import { useLive } from "./useLive";

const LIMIT = 10;      // half seconds: the driver gives up after 5 s, set in run_experiment.py
const BRAKED = 13;

/** A simplified simulation of the flume's motor, turning at its real test speed. */
export default function MotorPanel() {
  const [timeout, setDriverTimeout] = useState(true);
  const [quiet, setQuiet] = useState<number | null>(null);   // half seconds since the crash
  const { ref, running, setRunning } = useLive(500, () => setQuiet((q) => (q === null ? null : q + 1)));

  const crashed = quiet !== null;
  const silent = (quiet ?? 0) / 2;
  const braking = crashed && timeout && quiet >= LIMIT;
  const stopped = braking && quiet >= BRAKED;

  const reset = (next = timeout) => { setQuiet(null); setDriverTimeout(next); setRunning(true); };

  let status = "The computer is in charge, and the motor is stirring the water.";
  if (stopped) status = "Stopped. The driver did it alone, with no computer and no person.";
  else if (braking) status = "Five seconds of silence. The driver is braking.";
  else if (crashed && quiet >= LIMIT) status = "Still turning. Nobody is left to tell it to stop.";
  else if (crashed) status = "The computer has crashed. The motor is still turning.";

  return (
    <div ref={ref} className="panel">
      <div className="motor" aria-hidden="true">
        <svg viewBox="0 0 200 200">
          <circle cx="100" cy="100" r="96" className="motor-rim" />
          {Array.from({ length: 24 }, (_, i) => <line key={i} x1="100" y1="8" x2="100" y2={i % 6 ? 14 : 20} transform={`rotate(${i * 15} 100 100)`} className="motor-tick" />)}
          <g className="rotor" style={{ animationPlayState: running && !stopped ? "running" : "paused" }}>
            {[0, 120, 240].map((r) => <path key={r} d="M100 100 C 86 74 88 44 100 30 C 112 44 114 74 100 100" transform={`rotate(${r} 100 100)`} />)}
            <circle cx="100" cy="100" r="11" />
          </g>
        </svg>
        <p><b>{braking ? Math.max(0, 5 - (quiet - LIMIT) * 2) : 5}</b> rpm</p>
      </div>

      <div className="panel-side">
        <ul className="lamps">
          <li className={crashed ? "is-off" : "is-on"}>Computer<span>{crashed ? "Crashed" : "Running"}</span></li>
          <li className={stopped ? "is-off" : "is-on"}>Motor<span>{stopped ? "Stopped" : braking ? "Braking" : "Turning"}</span></li>
        </ul>
        <div className="silence">
          <div><span>Computer silent for</span><span>{silent.toFixed(1)} s</span></div>
          <div className="track"><i className="is-live" style={{ transform: `scaleX(${Math.min(1, silent / 5)})` }} /></div>
        </div>
        <p className="panel-status" role="status">{status}</p>
        <div className="buttons">
          {crashed
            ? <button type="button" className="button" onClick={() => reset()}>Start again</button>
            : <button type="button" className="button" onClick={() => { setQuiet(0); setRunning(true); }}>Crash the computer</button>}
          <div className="switch" role="group" aria-label="Driver timeout">
            <button type="button" aria-pressed={timeout} onClick={() => reset(true)}>Failsafe on</button>
            <button type="button" aria-pressed={!timeout} onClick={() => reset(false)}>Off</button>
          </div>
          <button type="button" className="text-button" onClick={() => setRunning(!running)}>{running ? "Pause" : "Play"}</button>
        </div>
      </div>
    </div>
  );
}
