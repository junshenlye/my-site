"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";

function useReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(REDUCED);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

/** Calls `onTick` while running and on screen. A new `key` starts the wait again. Starts paused for people who prefer less motion. */
export function useLive(ms: number, onTick: () => void, key?: number) {
  const ref = useRef<HTMLDivElement>(null);
  const tick = useRef(onTick);
  const reduced = useReducedMotion();
  const [choice, setRunning] = useState<boolean | null>(null);
  const [visible, setVisible] = useState(false);
  const running = choice ?? !reduced;

  useEffect(() => { tick.current = onTick; });

  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!running || !visible) return;
    const timer = setInterval(() => tick.current(), ms);
    return () => clearInterval(timer);
  }, [running, visible, ms, key]);

  return { ref, running, setRunning, live: running && visible };
}
