import { COURT_LENGTH, COURT_WIDTH, WATCH_FROM, type PlaceForTwo, type Point } from "./layout";
import { TEAM_COLOURS } from "./palette";
import type { Court, Kit, Score, Team, Walker } from "./sim";

// The last four pairs: two semi-finals side by side in the middle of the hall,
// then the winners in the final, with everyone else gathered round.

const SEMI_FINALS: readonly { court: number; score: Readonly<Score> }[] = [
  { court: 5, score: [18, 16] },
  { court: 6, score: [17, 18] },
];
const FINAL_COURT = 5;
/** Pairs who are out by now, and have stayed to watch. */
const PAIRS_WATCHING = 16;
/** Seconds to sit down before the final, and how many of its points are played before it skips ahead, to what score. */
const BREATHER = 8;
const POINTS_FIRST = 2;
const SKIP_TO: Readonly<Score> = [18, 17];
/** Rows at the front of the stand that fill for the final. */
const ROWS_FOR_THE_FINAL = 9;
/** Seconds the champions have to themselves. */
const CELEBRATION = 6;

interface Place {
  court: Court;
  from: keyof typeof WATCH_FROM;
  at: PlaceForTwo;
}

const FACING = { left: 0, right: 2, above: 1, below: 3 } as const;
const spotsOf = ({ court, at }: Place): Point[] => at.map(([x, y]): Point => [court.x + x, court.y + y]);

/** The places round a court, the best first: an even share of each side in turn. */
function placesRound(court: Court, sides: readonly Place["from"][]): Place[] {
  const longest = Math.max(...sides.map((from) => WATCH_FROM[from].length));
  return Array.from({ length: longest }, (_, k) => sides.flatMap((from) => (WATCH_FROM[from][k] ? [{ court, from, at: WATCH_FROM[from][k] }] : []))).flat();
}

export function finals(kit: Kit): void {
  const { random } = kit;
  // No other matches, and nobody else comes in.
  kit.close();
  kit.audience(1);
  kit.say("SEMI-FINALS", 4);
  kit.caption("SEMI-FINALS");
  const court = (n: number) => kit.courts.find((c) => c.n === n)!;
  const { first, second, third } = kit.podium;
  const last = [first, third[0], second, third[1]].map((shirt): Team => ({ shirt, missing: null }));
  const semis = SEMI_FINALS.map(({ court: n, score }, k) => {
    const c = court(n);
    kit.startAt(c, [last[k * 2]!, last[k * 2 + 1]!], score);
    kit.crowdToFront(c);
    return c;
  });

  // The space between the two courts stays clear while both are in play.
  const [left, right] = semis as [Court, Court];
  const roundLeft = placesRound(left, ["above", "below", "left"]).slice(0, PAIRS_WATCHING / 2);
  const roundRight = placesRound(right, ["above", "below", "right"]).slice(0, PAIRS_WATCHING / 2);
  const colours = Array.from({ length: TEAM_COLOURS }, (_, k) => k).filter((k) => !last.some((t) => t.shirt === k));
  const watching = [...roundLeft, ...roundRight].map((place, k) => {
    const team: Team = { shirt: colours[k % colours.length]!, missing: null };
    const who = spotsOf(place).map((at) => kit.addPlayer(at, { team, shirt: team.shirt, registered: true, dir: FACING[place.from] }));
    return { who, place };
  });

  /** Arms up at every point, for those watching that court. */
  let cheering: { c: Court; seen: number; left: number }[] = semis.map((c) => ({ c, seen: c.score[0] + c.score[1], left: 0 }));
  const cheer = () => {
    for (const one of cheering) {
      const points = one.c.score[0] + one.c.score[1];
      if (points !== one.seen) {
        one.seen = points;
        one.left = 0.9;
      }
      one.left -= 0.1;
      watching.filter(({ place }) => place.court === one.c).forEach(({ who }) => who.forEach((w) => (w.cheering = one.left > 0 && w.path.length === 0)));
    }
    kit.after(0.1, cheer);
  };
  cheer();

  /** To a place to watch from, and stay there. */
  const goAndWatch = (who: Walker[], place: Place) => {
    watching.push({ who, place });
    kit.goTogether(who, spotsOf(place), (w) => {
      w.dir = FACING[place.from];
    });
  };

  const finalists: Walker[][] = [];
  const out: Walker[][] = [];
  const round = placesRound(court(FINAL_COURT), ["above", "below", "left", "right"]);
  const taken = (place: Place) => watching.some((w) => w.place.court === place.court && w.place.at === place.at);
  semis.forEach((c) => {
    c.then = (winners, losers) => {
      kit.sit(winners, court(FINAL_COURT));
      finalists.push(winners);
      out.push(losers);
      for (const w of losers) Object.assign(w, { sad: true, speed: 22 });
      // Not across the other match: by their own end of the court until it is over.
      const place = placesRound(c, c === left ? ["left"] : ["right"]).find((p) => !taken(p));
      if (place) goAndWatch(losers, place);
      if (finalists.length === semis.length) kit.after(1.5, gather);
    };
  });

  /** Everyone makes for the court the final is on. */
  function gather(): void {
    kit.caption("FINAL");
    right.umpire = false;
    kit.crowdBack(2);
    kit.crowdToFront(court(FINAL_COURT), ROWS_FOR_THE_FINAL);
    const moving = watching.filter(({ place }) => place.court !== court(FINAL_COURT));
    for (const one of moving) {
      watching.splice(watching.indexOf(one), 1);
      const place = round.find((p) => !taken(p));
      for (const w of one.who) Object.assign(w, { cheering: false, speed: 34 });
      if (place) goAndWatch(one.who, place);
      else kit.sit(one.who);
    }
    for (const w of out.flat()) w.sad = false;
    kit.after(BREATHER, () => {
      kit.say("FINAL", 6);
      const c = court(FINAL_COURT);
      const [home, away] = finalists as [Walker[], Walker[]];
      c.then = celebrate;
      // Those still on the way to a bench go from there.
      kit.callTo(c, home, away);
      cheering = [{ c, seen: 0, left: 0 }];
      c.score = [0, 0];
      play(c);
    });
  }

  /** The first points, then most of the match is skipped. */
  function play(c: Court): void {
    const points = c.score[0] + c.score[1];
    if (c.knockUp > 0 || c.state === "arriving" || points < POINTS_FIRST || c.state !== "serve") return kit.after(0.1, () => play(c));
    const lead = random.next() < 0.5;
    kit.offerSkip(() => {
      c.score = lead ? [...SKIP_TO] : [SKIP_TO[1], SKIP_TO[0]];
      cheering = [{ c, seen: c.score[0] + c.score[1], left: 0 }];
      c.server = lead ? 0 : 1;
    });
    end(c);
  }

  /** Waits for the last point, and the whole hall gets up. */
  function end(c: Court): void {
    if (c.state !== "handshake") return kit.after(0.1, () => end(c));
    cheering = [];
    kit.say("CHAMPIONS", 60);
    const standing = (share: number) => {
      kit.applaud(share);
      kit.after(random.between(0.5, 0.9), () => standing(0.35));
    };
    standing(0.95);
    for (const { who } of watching) for (const w of who) Object.assign(w, { cheering: true, mark: "!" });
    kit.after(2.5, () => {
      for (const { who } of watching) for (const w of who) w.mark = null;
    });
  }

  function celebrate(winners: Walker[], losers: Walker[]): void {
    const shirt = (who: Walker[]) => Number(who[0]!.shirt);
    const thirds = out.map(shirt);
    kit.won({ first: shirt(winners), second: shirt(losers), third: [thirds[0]!, thirds[1]!] });
    const c = court(FINAL_COURT);
    const middle: Point[] = [-5, 5].map((x) => [c.x + COURT_LENGTH / 2 + x, c.y + COURT_WIDTH / 2]);
    winners.forEach((w, k) => {
      w.speed = 30;
      kit.stroll(w, [middle[k]!], (there) => Object.assign(there, { hopping: true, mark: "!!", dir: 1 }));
    });
    for (const w of losers) Object.assign(w, { sad: true, speed: 18 });
    kit.goTogether(losers, losers.map((w, k): Point => [w.x + (w.x > c.x + COURT_LENGTH / 2 ? 24 : -24), c.y + 14 + k * 11]), (w) => {
      w.dir = w.x > c.x + COURT_LENGTH / 2 ? 2 : 0;
      w.sad = false;
    });
    kit.after(CELEBRATION, kit.finish);
  }
}
