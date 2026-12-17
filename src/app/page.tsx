import Link from "next/link";
import type { CSSProperties } from "react";
import { HallScene } from "@/components/landing/hall/HallScene";
import { HallControls, PauseMotion, StageButtons } from "@/components/landing/hall/controls";
import "./landing.css";

const HEADLINE = "Plan a tournament that fits and pays";

/** Each word of the headline rises in a moment after the one before it. */
const delayed = (index: number) => ({ "--i": index }) as CSSProperties;

export default function Home() {
  return (
    <HallControls>
      <main className="dark landing-hero">
        <header className="landing-top">
          <span className="landing-mark">
            <b />
            Tournament planner
          </span>
          <PauseMotion />
        </header>

        <div className="landing-split">
          <section className="landing-copy">
            <h1 aria-label={HEADLINE} className="landing-title">
              {HEADLINE.split(" ").map((word, i) => (
                <span key={word}>
                  {i > 0 ? " " : null}
                  <span className="landing-word" style={delayed(i)}>
                    {word}
                  </span>
                </span>
              ))}
            </h1>
            <p className="landing-sub">
              For badminton organisers: check courts and time, see what it costs, and find the entries you need to break even.
            </p>
            <StageButtons />
            <aside aria-label="What the planner answers" className="landing-card">
              <ol>
                <li>
                  <span className="landing-number">1</span>
                  <div>
                    <p className="landing-question">Does it fit?</p>
                    <div className="landing-chips">
                      <span className="landing-chip landing-fits">Fits</span>
                      <span className="landing-chip landing-tight">Tight</span>
                      <span className="landing-chip landing-over">Doesn’t fit</span>
                    </div>
                  </div>
                </li>
                <li>
                  <span className="landing-number">2</span>
                  <div>
                    <p className="landing-question">Does it pay for itself?</p>
                  </div>
                </li>
                <li>
                  <span className="landing-number">3</span>
                  <div>
                    <p className="landing-question">Where does it break even?</p>
                  </div>
                </li>
              </ol>
            </aside>
            <Link href="/plan" className="landing-cta">
              Plan a tournament <span aria-hidden="true">→</span>
            </Link>
          </section>
        </div>
        {/* Behind the text, and fading out before it; under it on a narrow screen. */}
        <HallScene />
      </main>
    </HallControls>
  );
}
