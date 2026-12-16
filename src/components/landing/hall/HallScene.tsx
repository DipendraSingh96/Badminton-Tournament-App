"use client";

import { useEffect, useRef, useState } from "react";
import "./hall.css";
import { useHallMotion } from "./motion";
import { readPalette } from "./palette";
import { createRenderer } from "./render";
import { OPENING_CAPTION, captionOf, createHall, type Caption } from "./sim";

/** The same hall every time. */
const SEED = 11;
/** The hall has been going for two seconds when the page opens. */
const HEAD_START = { steps: 60, seconds: 1 / 30 };
/** A frame moves the hall on by this much at most, however late it is. */
const LONGEST_FRAME = 0.05;
const FIRST_FRAME = 0.016;

/** The landing page's hall: a tournament under way, from above, in a framed panel, with its clock and live counts underneath. */
export function HallScene() {
  const panel = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const running = useRef<((paused: boolean) => void) | null>(null);
  const [caption, setCaption] = useState<Caption>(OPENING_CAPTION);
  const { paused } = useHallMotion();

  useEffect(() => {
    const frame = panel.current;
    const screen = canvas.current;
    if (!frame || !screen) return;
    const hall = createHall(SEED);
    for (let k = 0; k < HEAD_START.steps; k++) hall.step(HEAD_START.seconds);
    const renderer = createRenderer(screen, readPalette(frame));

    let shown = OPENING_CAPTION;
    const draw = () => {
      renderer.draw(hall);
      const next = captionOf(hall);
      if (next.clock === shown.clock && next.counts === shown.counts) return;
      shown = next;
      setCaption(next);
    };

    let request = 0;
    let last: number | null = null;
    let still = true;
    const tick = (now: number) => {
      request = requestAnimationFrame(tick);
      hall.step(last === null ? FIRST_FRAME : Math.min(LONGEST_FRAME, (now - last) / 1000 || FIRST_FRAME));
      last = now;
      draw();
    };
    /** Runs the loop only while the hall is moving and the tab is being looked at. */
    const update = () => {
      cancelAnimationFrame(request);
      last = null;
      if (!still && !document.hidden) request = requestAnimationFrame(tick);
    };
    running.current = (pause) => {
      still = pause;
      update();
    };

    // It reports the panel's size as soon as it starts watching, which draws the first frame.
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      renderer.resize(entry.contentRect.width, entry.contentRect.height, window.devicePixelRatio);
      draw();
    });
    observer.observe(frame);
    document.addEventListener("visibilitychange", update);
    return () => {
      running.current = null;
      cancelAnimationFrame(request);
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    running.current?.(paused);
  }, [paused]);

  return (
    <div className="hall-wrap">
      <div ref={panel} role="img" aria-label="Animated top-down view of an eight-court badminton hall during a tournament" className="hall-panel">
        <canvas ref={canvas} aria-hidden="true" className="hall-canvas" />
      </div>
      <div aria-hidden="true" className="hall-caption">
        <span>
          <i />
          <em>{caption.clock}</em>
        </span>
        <span>{caption.counts}</span>
      </div>
    </div>
  );
}
