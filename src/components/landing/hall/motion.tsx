"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import "./hall.css";

// Whether the hall is moving. The button sits in the page's top bar and the
// hall in its own panel, so what they share is kept here, around both.

const LESS_MOTION = "(prefers-reduced-motion: reduce)";

function subscribe(changed: () => void): () => void {
  const query = window.matchMedia(LESS_MOTION);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

interface Motion {
  paused: boolean;
  setPaused: (paused: boolean) => void;
}

const MotionContext = createContext<Motion>({ paused: false, setPaused: () => {} });

export const useHallMotion = (): Motion => useContext(MotionContext);

/** Holds the choice for the button and the hall inside it: still from the start for anyone who has asked for less motion, until they press play. */
export function HallMotion({ children }: { children: ReactNode }) {
  const lessMotion = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(LESS_MOTION).matches,
    () => false,
  );
  const [chosen, setChosen] = useState<boolean | null>(null);
  return <MotionContext value={{ paused: chosen ?? lessMotion, setPaused: setChosen }}>{children}</MotionContext>;
}

export function PauseMotion() {
  const { paused, setPaused } = useHallMotion();
  return (
    <button type="button" aria-pressed={paused} onClick={() => setPaused(!paused)} className="hall-pause">
      {paused ? "Play motion" : "Pause motion"}
    </button>
  );
}
