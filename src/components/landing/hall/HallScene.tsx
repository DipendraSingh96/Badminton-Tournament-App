"use client";

import { useEffect, useRef } from "react";
import { HallButtons, useHallControls } from "./controls";
import "./hall.css";
import { readPalette } from "./palette";
import { createRenderer } from "./render";
import { createHall, type Hall, type Podium } from "./sim";
import type { Stage } from "./stages";

/** The same hall every time. */
const SEED = 11;
/** Seconds each stage has been going when it opens. */
const HEAD_START: Readonly<Record<Stage, number>> = { registration: 2.5, tournament: 2, finals: 2.5, awards: 0.5 };
/** And when it is shown as a still picture: the crowd at the desk, and the champion with the cup. */
const STILL_AT: Readonly<Record<Stage, number>> = { registration: 8, tournament: 2, finals: 6, awards: 32 };
/** The day plays through by itself: to the finals with a change of picture, from them to the awards in the same one, and then a new day. */
const NEXT: Readonly<Partial<Record<Stage, Stage>>> = { registration: "finals", tournament: "finals" };
const STEP = 1 / 30;
/** A frame moves the hall on by this much at most, however late it is. */
const LONGEST_FRAME = 0.05;
const FIRST_FRAME = 0.016;
/** Sixty frames a second is plenty: on a faster screen, the ones in between are let go. */
const SHORTEST_FRAME_MS = 13;
/** Half of the change from one stage to another: out, then in (the same as in hall.css). */
const FADE_MS = 150;

/** From the end of one day to the start of the next: seconds for the lights to go down (and come up again), and of darkness between. */
const LIGHTS = 0.9;
const IN_THE_DARK = 0.5;

const DESCRIPTION: Readonly<Record<Stage, string>> = {
  registration: "Animated top-down view of a ten-court badminton hall: players come in, register at the control desk and go to the benches",
  tournament: "Animated top-down view of a ten-court badminton hall during a tournament, with a match on every court and an audience on both sides",
  finals: "Animated top-down view of a badminton hall during the finals: two semi-finals side by side, then the final, with players and the audience gathered round",
  awards: "Animated top-down view of a badminton hall after the finals: the pairs who came third, second and first are given their prizes",
};

interface Engine {
  open: (stage: Stage, changing: boolean) => void;
  pause: (paused: boolean) => void;
}

/** The landing page's background: a tournament from above, from registration to the awards. */
export function HallScene() {
  const place = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);
  const { paused, opening, showing, reach } = useHallControls();

  useEffect(() => {
    const frame = panel.current;
    const screen = canvas.current;
    if (!frame || !screen) return;
    const renderer = createRenderer(screen, readPalette(frame));
    let hall: Hall | null = null;
    let sized = false;
    /** How dark the hall is, over 1 for the time it stays black; and which way that is going. */
    let dark = 0;
    let lights: "on" | "going down" | "coming up" = "on";
    const draw = () => {
      if (hall && sized) renderer.draw(hall, dark);
    };

    let change = 0;
    /** Fades the picture out, changes it, and lets it come back. */
    const fade = (run: () => void) => {
      window.clearTimeout(change);
      screen.dataset.changing = "";
      change = window.setTimeout(() => {
        run();
        delete screen.dataset.changing;
      }, FADE_MS);
    };

    let request = 0;
    let last: number | null = null;
    let still = true;
    const tick = (now: number) => {
      request = requestAnimationFrame(tick);
      if (!hall || (last !== null && now - last < SHORTEST_FRAME_MS)) return;
      const { playing: wasPlaying, stage: was } = hall;
      const dt = last === null ? FIRST_FRAME : Math.min(LONGEST_FRAME, (now - last) / 1000 || FIRST_FRAME);
      hall.step(dt);
      if (lights === "going down") {
        dark += dt / LIGHTS;
        if (dark >= 1 + IN_THE_DARK / LIGHTS) {
          // Black: the next day begins, and the lights come up on it.
          begin("registration");
          reach("registration");
          lights = "coming up";
          dark = 1;
        }
      } else if (lights === "coming up") {
        dark = Math.max(0, dark - dt / LIGHTS);
        if (dark === 0) lights = "on";
      }
      if (hall.playing && !wasPlaying) reach("tournament");
      if (hall.stage === "awards" && was === "finals") {
        podium = hall.podium;
        reach(hall.stage);
      }
      if (hall.over && !moving) {
        // On to the next part of the day.
        const next = NEXT[hall.stage];
        if (next) {
          moving = true;
          reach(next);
          fade(() => begin(next, true));
        } else lights = "going down";
      } else if (hall.skip && !skipping) {
        skipping = true;
        fade(() => {
          skipping = false;
          hall?.skip?.();
        });
      }
      last = now;
      draw();
    };
    /** Runs the loop only while the hall is moving and the tab is being looked at. */
    const update = () => {
      cancelAnimationFrame(request);
      last = null;
      if (!still && !document.hidden) request = requestAnimationFrame(tick);
    };

    /** Who won the finals, if they have been watched to the end. */
    let podium: Podium | undefined;
    let skipping = false;
    let moving = false;
    const begin = (stage: Stage, following = false) => {
      skipping = false;
      moving = false;
      lights = "on";
      dark = 0;
      hall = createHall(SEED, stage, stage === "awards" ? podium : undefined, following);
      for (let t = 0; t < (still ? STILL_AT : HEAD_START)[stage]; t += STEP) hall.step(STEP);
      draw();
    };
    engine.current = {
      open(stage, changing) {
        if (changing) fade(() => begin(stage));
        else begin(stage);
      },
      pause(pause) {
        still = pause;
        update();
      },
    };

    // It reports the size as soon as it starts watching, which draws the first frame.
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const margins = renderer.resize(entry.contentRect.width, entry.contentRect.height, window.devicePixelRatio, Number(getComputedStyle(frame).getPropertyValue("--hall-centre")) || 0.5);
      // The stands fade out over the same distance on both sides, where there is room, and never over the floor.
      frame.style.setProperty("--stand-left", `${margins.left}px`);
      frame.style.setProperty("--stand-right", `${margins.right}px`);
      // And the buttons sit just over it.
      place.current?.style.setProperty("--hall-top", `${margins.top}px`);
      sized = true;
      draw();
    });
    observer.observe(frame);
    document.addEventListener("visibilitychange", update);
    return () => {
      engine.current = null;
      window.clearTimeout(change);
      cancelAnimationFrame(request);
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [reach]);

  // Before the stage opens, so that it opens as a still picture where it should.
  useEffect(() => engine.current?.pause(paused), [paused]);

  useEffect(() => {
    engine.current?.open(opening.stage, opening.asked > 0);
  }, [opening]);

  return (
    <div ref={place} className="hall-place">
      <div ref={panel} role="img" aria-label={DESCRIPTION[showing]} className="hall-scene">
        <canvas ref={canvas} aria-hidden="true" className="hall-canvas" />
      </div>
      <HallButtons />
    </div>
  );
}
