"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";

/** Whether the browser tab is in front. */
function useTabShown() {
  return useSyncExternalStore(
    (notify) => {
      document.addEventListener("visibilitychange", notify);
      return () => document.removeEventListener("visibilitychange", notify);
    },
    () => !document.hidden,
    () => true,
  );
}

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

/** Calls `onTick` every `ms` while running and on screen; null is never. A new `key` starts the wait again. Starts paused for people who prefer less motion. */
export function useLive(ms: number | null, onTick: () => void, key?: number) {
  const ref = useRef<HTMLDivElement>(null);
  const tick = useRef(onTick);
  const reduced = useReducedMotion();
  const [choice, setRunning] = useState<boolean | null>(null);
  const [onScreen, setOnScreen] = useState(false);
  const visible = useTabShown() && onScreen;
  const running = choice ?? !reduced;

  useEffect(() => { tick.current = onTick; });

  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!running || !visible || ms === null) return;
    const timer = setInterval(() => tick.current(), ms);
    return () => clearInterval(timer);
  }, [running, visible, ms, key]);

  return { ref, running, setRunning, live: running && visible };
}
