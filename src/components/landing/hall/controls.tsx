"use client";

import { PauseIcon, PlayIcon } from "@phosphor-icons/react";
import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import "./hall.css";
import type { Stage } from "./stages";

// What the page's buttons and the hall share: whether it is moving, and which
// part of a tournament it shows.

const LESS_MOTION = "(prefers-reduced-motion: reduce)";

function subscribe(changed: () => void): () => void {
  const query = window.matchMedia(LESS_MOTION);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

interface Controls {
  paused: boolean;
  setPaused: (paused: boolean) => void;
  /** The stage to open, and how many times one has been asked for: asking again plays it again. */
  opening: { stage: Stage; asked: number };
  open: (stage: Stage) => void;
  /** The stage the hall has got to: registration turns into the tournament by itself. */
  showing: Stage;
  reach: (stage: Stage) => void;
}

const ControlsContext = createContext<Controls | null>(null);

export function useHallControls(): Controls {
  const controls = useContext(ControlsContext);
  if (!controls) throw new Error("The hall and its buttons go inside HallControls");
  return controls;
}

/** Holds the choices for the buttons and the hall inside it: still from the start for anyone who has asked for less motion, until they press play. */
export function HallControls({ children }: { children: ReactNode }) {
  const lessMotion = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(LESS_MOTION).matches,
    () => false,
  );
  const [chosen, setChosen] = useState<boolean | null>(null);
  const [opening, setOpening] = useState<Controls["opening"]>({ stage: "registration", asked: 0 });
  const [showing, reach] = useState<Stage>("registration");
  const open = useCallback((stage: Stage) => {
    setOpening((was) => ({ stage, asked: was.asked + 1 }));
    reach(stage);
  }, []);
  const paused = chosen ?? lessMotion;
  const controls = useMemo<Controls>(() => ({ paused, setPaused: setChosen, opening, open, showing, reach }), [paused, opening, open, showing]);
  return <ControlsContext value={controls}>{children}</ControlsContext>;
}

function PauseMotion() {
  const { paused, setPaused } = useHallControls();
  return (
    <button
      type="button"
      aria-label="Pause motion"
      aria-pressed={paused}
      title={paused ? "Play motion" : "Pause motion"}
      onClick={() => setPaused(!paused)}
      className="hall-button hall-pause"
    >
      {paused ? <PlayIcon weight="fill" aria-hidden="true" /> : <PauseIcon weight="fill" aria-hidden="true" />}
    </button>
  );
}

const STAGES: readonly { value: Stage; label: string }[] = [
  { value: "registration", label: "Registration" },
  { value: "tournament", label: "Mid-tournament" },
  { value: "finals", label: "Finals" },
  { value: "awards", label: "Awards" },
];

/** Over the hall: stops and starts it, and shows a part of a tournament in it; the one it has got to is marked. */
export function HallButtons() {
  const { showing, open } = useHallControls();
  return (
    <div role="group" aria-label="See a tournament" className="hall-stages">
      <PauseMotion />
      {STAGES.map(({ value, label }) => (
        <button key={value} type="button" aria-pressed={showing === value} onClick={() => open(value)} className="hall-button">
          {label}
        </button>
      ))}
    </div>
  );
}
