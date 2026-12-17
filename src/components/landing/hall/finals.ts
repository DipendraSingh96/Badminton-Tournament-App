import { ceremony } from "./awards";
import { COURT_LENGTH, COURT_WIDTH, type Point } from "./layout";
import { TEAM_COLOURS } from "./palette";
import { PAIRS_WATCHING, placesRound, roundTheFinal, type Place } from "./places";
import type { Kit, Score, Team, Walker } from "./sim";

// The last four pairs: two semi-finals side by side in the middle of the hall,
// then the winners in the final, with everyone else gathered round, and from
// there straight on to the awards.

const SEMI_FINALS: readonly { court: number; score: Readonly<Score> }[] = [
  { court: 5, score: [18, 16] },
  { court: 6, score: [17, 18] },
];
/** Seconds to sit down (or stand about) before the final, and how many of its points are played before it skips ahead, to what score. */
const BREATHER = 6;
const POINTS_FIRST = 2;
const SKIP_TO: Readonly<Score> = [18, 17];
/** Seconds the champions have to themselves. */
const CELEBRATION = 5;

/** Two people who are out, and have stayed to watch; with a place, or standing about. */
interface Onlookers {
  who: Walker[];
  place: Place | null;
}

export function finals(kit: Kit): void {
  const { random } = kit;
  // No other matches, and nobody else comes in.
  kit.close();
  kit.audience(1);
  kit.say("SEMI-FINALS", 4);
  kit.caption("SEMI-FINALS");
  const { court: finalCourt, places: round } = roundTheFinal(kit);
  const { first, second, third } = kit.podium;
  const last = [first, third[0], second, third[1]].map((shirt): Team => ({ shirt, missing: null }));
  const semis = SEMI_FINALS.map(({ court: n, score }, k) => {
    const c = kit.courts.find((o) => o.n === n)!;
    kit.startAt(c, [last[k * 2]!, last[k * 2 + 1]!], score);
    return c;
  });
  // Straight from the matches before, the audience is still on its way.
  kit.crowdToMiddle(finalCourt, !kit.following);

  // On the empty courts above and below, at the far end, and by the benches in the middle.
  const colours = Array.from({ length: TEAM_COLOURS }, (_, k) => k)
    .filter((k) => !last.some((t) => t.shirt === k))
    .slice(0, PAIRS_WATCHING);
  const each = colours.length / semis.length;
  const rings = new Map(semis.map((c, k) => [c, placesRound(c, k === 0 ? ["above", "below", "left", "right"] : ["above", "below", "right", "left"])]));
  const watching: Onlookers[] = semis.flatMap((c, k) =>
    rings
      .get(c)!
      .slice(0, each)
      .map((place, n): Onlookers => {
        const team: Team = { shirt: colours[k * each + n]!, missing: null };
        return { place, who: place.spots.map((at) => kit.addPlayer(at, { team, shirt: team.shirt, registered: true, dir: place.facing })) };
      }),
  );

  /** Arms up at every point, for those watching that court. */
  let cheering = semis.map((c) => ({ c, seen: c.score[0] + c.score[1], left: 0 }));
  /** Between matches people stand about, and look this way and that. */
  let idle = false;
  const stir = () => {
    for (const one of cheering) {
      const points = one.c.score[0] + one.c.score[1];
      if (points !== one.seen) {
        one.seen = points;
        one.left = 0.9;
      }
      one.left -= 0.1;
      for (const { place, who } of watching) if (place?.court === one.c) for (const w of who) w.cheering = one.left > 0 && w.path.length === 0;
    }
    if (idle) for (const { who } of watching) for (const w of who) if (!w.sitting && w.path.length === 0 && random.next() < 0.05) w.dir = random.pick([0, 1, 2, 3] as const);
    kit.after(0.1, stir);
  };
  stir();

  /** To the best place left round a court; or a bench beside it, if there is none. */
  function goAndWatch(one: Onlookers, places: readonly Place[], speed: number): void {
    const place = places.find((p) => !watching.some((o) => o !== one && o.place === p));
    for (const w of one.who) {
      kit.standUp(w);
      Object.assign(w, { cheering: false, speed });
    }
    one.place = place ?? null;
    if (!place) return kit.sit(one.who, places[0]!.court);
    kit.goTogether(one.who, place.spots, (w) => {
      w.dir = place.facing;
    });
  }

  const finalists: Walker[][] = [];
  const out: Walker[][] = [];
  for (const c of semis) {
    const other = semis.find((o) => o !== c)!;
    c.then = (winners, losers) => {
      finalists.push(winners);
      out.push(losers);
      kit.sit(winners, c);
      for (const w of losers) Object.assign(w, { sad: true });
      const beaten: Onlookers = { who: losers, place: null };
      watching.push(beaten);
      cheering = cheering.filter((one) => one.c !== c);
      if (finalists.length === semis.length) {
        goAndWatch(beaten, rings.get(c)!, 22);
        standAbout();
        return;
      }
      // The other one is still on: over they go, a few at a time.
      for (const one of watching.filter((o) => o === beaten || o.place?.court === c)) {
        kit.after(random.between(0.4, 4), () => {
          if (!idle) goAndWatch(one, rings.get(other)!, one === beaten ? 24 : random.between(26, 34));
        });
      }
    };
  }

  /** Both semi-finals are over: whoever was on the way to one stops where they are, and everyone waits for the final. */
  function standAbout(): void {
    idle = true;
    for (const one of watching) {
      for (const w of one.who) w.cheering = false;
      if (one.who === out.at(-1) || one.who.every((w) => w.path.length === 0)) continue;
      kit.after(random.between(0.2, 1.4), () => {
        one.place = null;
        for (const w of one.who) Object.assign(w, { path: [], then: null, wait: 0 });
      });
    }
    kit.after(BREATHER, gather);
  }

  /** Everyone makes for the court the final is on, and the finalists go on. */
  function gather(): void {
    idle = false;
    kit.caption("FINAL");
    kit.say("FINAL", 6);
    for (const c of semis) if (c !== finalCourt) c.umpire = false;
    for (const w of out.flat()) w.sad = false;
    for (const one of watching) if (!one.place || one.place.court !== finalCourt) one.place = null;
    // The places are the final's own, so those round its court already keep theirs.
    for (const one of watching) if (one.place) one.place = round.find((p) => p.spots[0]![0] === one.place!.spots[0]![0] && p.spots[0]![1] === one.place!.spots[0]![1]) ?? null;
    for (const one of watching) {
      if (one.place) for (const w of one.who) w.dir = one.place.facing;
      else goAndWatch(one, round, random.between(34, 44));
    }
    const [home, away] = finalists as [Walker[], Walker[]];
    finalCourt.then = celebrate;
    finalCourt.score = [0, 0];
    kit.after(1.5, () => {
      kit.callTo(finalCourt, home, away);
      cheering = [{ c: finalCourt, seen: 0, left: 0 }];
      play();
    });
  }

  /** The first points, then most of the match is skipped. */
  function play(): void {
    const c = finalCourt;
    if (c.knockUp > 0 || c.state !== "serve" || c.score[0] + c.score[1] < POINTS_FIRST) return kit.after(0.1, play);
    const lead = random.next() < 0.5;
    kit.offerSkip(() => {
      kit.putAt(c, lead ? SKIP_TO : [SKIP_TO[1], SKIP_TO[0]], lead ? 0 : 1);
      cheering = [{ c, seen: c.score[0] + c.score[1], left: 0 }];
    });
    end();
  }

  /** Waits for the last point, and the whole hall gets up. */
  let celebrating = true;
  function end(): void {
    if (finalCourt.state !== "handshake") return kit.after(0.1, end);
    cheering = [];
    kit.say("CHAMPIONS", 60);
    const standing = (share: number) => {
      if (!celebrating) return;
      kit.applaud(share);
      kit.after(random.between(0.5, 0.9), () => standing(0.35));
    };
    standing(0.95);
    for (const { who } of watching) for (const w of who) if (!w.sitting) Object.assign(w, { cheering: true, mark: "!" });
    kit.after(2.5, () => {
      for (const { who } of watching) for (const w of who) w.mark = null;
    });
  }

  function celebrate(winners: Walker[], losers: Walker[]): void {
    const shirt = (who: Walker[]) => Number(who[0]!.shirt);
    const thirds = out.map(shirt);
    kit.won({ first: shirt(winners), second: shirt(losers), third: [thirds[0]!, thirds[1]!] });
    const c = finalCourt;
    const middle: Point[] = [-5, 5].map((x) => [c.x + COURT_LENGTH / 2 + x, c.y + COURT_WIDTH / 2]);
    winners.forEach((w, k) => {
      w.speed = 30;
      kit.stroll(w, [middle[k]!], (there) => Object.assign(there, { hopping: true, mark: "!!", dir: 1 }));
    });
    const away = losers[0]!.x > c.x + COURT_LENGTH / 2 ? 24 : -24;
    for (const w of losers) Object.assign(w, { sad: true, speed: 18 });
    losers.forEach((w, k) =>
      kit.stroll(w, [[w.x + away, c.y + 14 + k * 14]], (there) => {
        there.dir = away > 0 ? 2 : 0;
        there.sad = false;
      }),
    );
    kit.after(CELEBRATION, () => {
      celebrating = false;
      kit.thinOut(1.1, 0.12);
      ceremony(kit, [winners, losers, ...watching.map(({ who }) => who)]);
    });
  }
}
