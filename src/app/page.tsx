import { Jersey_20 } from "next/font/google";
import Link from "next/link";
import type { CSSProperties } from "react";
import { HallScene } from "@/components/landing/hall/HallScene";
import { HallControls } from "@/components/landing/hall/controls";
import "./landing.css";

/** Lettering in small square steps, like the hall's own, and like the back of a team shirt. For this page only: the app keeps to the design system's fonts. */
const jersey = Jersey_20({ subsets: ["latin"], weight: "400", variable: "--font-jersey" });

/** A line each. */
const HEADLINE = ["Less work.", "More badminton."] as const;

/** Each word of the headline rises in a moment after the one before it. */
const delayed = (index: number) => ({ "--i": index }) as CSSProperties;

export default function Home() {
  return (
    <HallControls>
      <main className={`${jersey.variable} dark landing-hero`}>
        <header className="landing-top">
          <span className="landing-mark">
            <b />
            Tournament planner
          </span>
        </header>

        <div className="landing-split">
          <section className="landing-copy">
            <h1 aria-label={HEADLINE.join(" ")} className="landing-title">
              {HEADLINE.map((line, row) => (
                <span key={line} className="landing-line">
                  {line.split(" ").map((word, i) => (
                    <span key={word}>
                      {i > 0 ? " " : null}
                      <span className="landing-word" style={delayed(row * 3 + i)}>
                        {word}
                      </span>
                    </span>
                  ))}
                </span>
              ))}
            </h1>
            <p className="landing-sub">
              <strong>We help you run your tournament, so you can enjoy it the way it’s meant to be.</strong> See if it fits your courts and your budget, then run every match from one place.
            </p>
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
              Plan my tournament <span aria-hidden="true">→</span>
            </Link>
          </section>
        </div>
        {/* Behind the text, and fading out before it; under it on a narrow screen. */}
        <HallScene />
      </main>
    </HallControls>
  );
}
