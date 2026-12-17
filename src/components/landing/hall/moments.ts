import { COUNTER_Y, COURT_LENGTH, COURT_MIDDLE, COURT_WIDTH, DESK, NET_X, WATCH_FROM, type Point } from "./layout";
import { PLAYER_SPEED, isLive, otherSide, type Court, type Flight, type Player, type Seat, type Side, type Walker } from "./sim";

// Small things that happen now and then while play is on: a close finish that
// draws a crowd, a shuttle on the wrong court, a last call for someone who is
// chatting, someone hurt. Every match hits a shuttle or two astray (sim.ts says
// when), and the rest come round every so often.
// Each is written as a script that goes on a little with every step.

/** Seconds before the first of each, then between one and the next. */
const LAST_CALL = { first: 12, every: [8, 12] } as const;
const INJURY = { first: 62, every: [105, 135] } as const;
/** A stray shuttle holds up play for five to six seconds: so many to walk over for it, and to run back. */
const OVER = 1.9;
const BACK = 1.1;
/** Most people who get up to watch a close finish, and how many stay on the benches. */
const ONLOOKERS = 12;
const STAY_SEATED = 2;
/** Behind the back lines, at either end in turn: never along the sides, where the next court is in use. */
const BEHIND_A_COURT = WATCH_FROM.left.flatMap((place, k) => [place, WATCH_FROM.right[k]!]);

/** What the moments need of the hall. */
export interface Floor {
  random: { next: () => number; between: (a: number, b: number) => number; pick: <T>(list: readonly T[]) => T };
  courts: readonly Court[];
  walkers: readonly Walker[];
  seats: readonly Seat[];
  go: (w: Walker, to: Point, then: (w: Walker) => void) => void;
  leaveHall: (w: Walker) => void;
  /** The same for people who stay together. */
  goTogether: (who: readonly Walker[], to: readonly Point[], then: (w: Walker) => void) => void;
  seatPlayers: (who: readonly Walker[], court?: Court) => void;
  standUp: (w: Walker) => void;
  /** Back to play, the point played again. */
  resume: (c: Court) => void;
  /** A volunteer, at the desk. */
  addVolunteer: (look: Partial<Walker>) => Walker;
  endMatch: (c: Court, winner: Side) => void;
  say: (text: string, seconds: number) => void;
  /** The audience beside a court, down to the front rows and back. */
  crowdToFront: (c: Court) => void;
  crowdBack: () => void;
  /** Waiting for a match of their own. */
  isBooked: (w: Walker) => boolean;
}

export interface Moments {
  step: (dt: number) => void;
  /** The court a shot from this one strays on to; null for nearly all of them. */
  astray: (c: Court) => Court | null;
  /** A stray shuttle has come down. */
  landed: (c: Court, flight: Flight) => void;
  /** Players have been called to a court from their warm-up. */
  called: (c: Court) => void;
  readonly nailBiter: Court | null;
  /** Nothing is going on. */
  readonly quiet: boolean;
}

/** Goes on at each step; what it is given back is the length of the step. */
type Script = Generator<void, void, number>;

function* pause(seconds: number): Script {
  for (let left = seconds; left > 0; ) left -= yield;
}

/** Waits for something, but not for ever. */
function* until(done: () => boolean, most = 30): Script {
  for (let left = most; left > 0 && !done(); ) left -= yield;
}

const there = (c: Court, p: Player): boolean => Math.hypot(c.x + p.toX - p.x, c.y + p.toY - p.y) < 1;

export function createMoments(floor: Floor): Moments {
  const { random, courts, go } = floor;
  /** Everything going on: strays, last calls, someone hurt; and the close finish, of which there is one at a time. */
  let going: Script[] = [];
  let close: Script | null = null;
  let nailBiter: Court | null = null;
  let toLastCall: number = LAST_CALL.first;
  let toInjury: number = INJURY.first;
  /** So far: one in three has to retire, the second to begin with. */
  let injuries = 0;
  /** Courts with a shot on its way to the wrong one, at either end of it. */
  const straying = new Set<Court>();

  /** In the middle of a match, with nothing else the matter. */
  const inPlay = (c: Court) => c !== nailBiter && c.winner === null && c.knockUp === 0 && (c.state === "serve" || c.state === "flight" || c.state === "dead");

  function stop(c: Court): void {
    c.state = "stopped";
    for (const p of c.players) [p.toX, p.toY] = [p.x - c.x, p.y - c.y];
  }

  /* a shuttle on the wrong court */

  /** On to a warm-up court: nobody minds. Whoever is nearest goes over and knocks it back. */
  function* knockedBack(c: Court, f: Flight, other: Court): Script {
    const down = other.y > c.y;
    const { hitter } = f;
    stop(c);
    stop(other);
    other.flight = null;
    for (const p of c.players) p.looking = down ? 1 : 3;
    const [x, y] = [f.toX, f.toY - (other.y - c.y)];
    const far = (p: Player) => Math.hypot(p.x - other.x - x, p.y - other.y - y);
    const helper = other.players.reduce((a, b) => (far(a) < far(b) ? a : b));
    Object.assign(helper, { toX: x, toY: y - 2, pace: 0.8 });
    yield* pause(0.3);
    yield* until(() => there(other, helper), 6);
    helper.looking = down ? 3 : 1;
    yield* pause(0.5);
    helper.swinging = 0.25;
    const back: Flight = { ...f, fromX: f.toX, fromY: f.toY, toX: hitter.x - c.x, toY: hitter.y - c.y, t: 0, duration: 1.2, shot: "lift", stray: null };
    c.flight = back;
    while (back.t < back.duration) back.t += yield;
    c.flight = null;
    floor.resume(other);
    // Thank you.
    hitter.gesturing = true;
    yield* pause(0.7);
    floor.resume(c);
  }

  function* strayShuttle(c: Court, f: Flight, other: Court): Script {
    const down = other.y > c.y;
    const [towards, back] = down ? ([1, 3] as const) : ([3, 1] as const);
    const { hitter } = f;
    stop(c);
    // It may have come down between two matches: then there is nobody to mind.
    const disturbed = inPlay(other);
    if (disturbed) {
      stop(other);
      other.flight = null;
      for (const p of other.players) Object.assign(p, { looking: back, mark: "#" });
    }
    for (const p of c.players) p.looking = towards;
    // Hopping mad, in bursts, each in their own time, and throwing their arms about.
    let anger = 0;
    const fuming = function* (seconds: number): Script {
      for (let left = seconds; left > 0; ) {
        const dt = yield;
        left -= dt;
        anger += dt;
        if (!disturbed) continue;
        other.players.forEach((p, k) => {
          p.hopping = Math.sin(anger * 3.5 + k * 1.9) > -0.35;
          p.fedUp = Math.sin(anger * 7 + k * 2) > 0.2;
        });
      }
    };
    yield* fuming(0.8);
    // Over goes whoever hit it, taking their time; the others look at their feet.
    for (const p of c.players) p.sad = true;
    const edge = other.y - c.y + (down ? -4 : COURT_WIDTH + 3);
    [hitter.toX, hitter.toY] = [f.toX, edge];
    /** As fast as it takes to be there in so many seconds, however far it is. */
    const paceFor = (seconds: number) => Math.hypot(c.x + hitter.toX - hitter.x, c.y + hitter.toY - hitter.y) / seconds / PLAYER_SPEED;
    hitter.pace = paceFor(OVER);
    for (let left = 4; left > 0 && !there(c, hitter); left -= 0.1) yield* fuming(0.1);
    // Sorry, sorry.
    for (let k = 0; k < 3; k++) {
      hitter.gesturing = k % 2 === 0;
      yield* fuming(0.3);
    }
    hitter.gesturing = false;
    if (disturbed) for (const p of other.players) Object.assign(p, { mark: null, fedUp: false, hopping: false });
    hitter.toY = f.toY + (down ? -2 : 2);
    yield* until(() => there(c, hitter), 4);
    yield* pause(0.2);
    c.flight = null;
    Object.assign(hitter, { sad: false, looking: back });
    [hitter.toX, hitter.toY] = [f.toX, down ? COURT_WIDTH - 8 : 8];
    hitter.pace = paceFor(BACK);
    yield* until(() => (down ? hitter.y < other.y - 5 : hitter.y > other.y + COURT_WIDTH + 5), 5);
    if (disturbed) floor.resume(other);
    yield* until(() => there(c, hitter), 5);
    floor.resume(c);
  }

  /* a last call */

  function* lastCall(c: Court): Script {
    const missing = c.called.filter((_, k) => k % 2 === 1);
    const others = c.called.filter((_, k) => k % 2 === 0);
    // Instead of the court they make for a bench some way off.
    const benchBy = random.pick(courts.filter((o) => Math.abs(o.row - c.row) > 1 && !o.warmUp));
    floor.seatPlayers(missing, benchBy);
    yield* until(() => others.every((w) => w.arrived) && missing.every((w) => w.sitting), 40);
    const chat = function* (done: () => boolean, most: number): Script {
      for (let left = most; left > 0 && !done(); ) {
        left -= yield;
        missing.forEach((w, k) => {
          if (w.sitting) w.dir = Math.sin(left * 2) > -0.4 ? (k % 2 ? 3 : 1) : (w.seat?.dir ?? w.dir);
        });
      }
    };
    yield* chat(() => false, 2);
    floor.say(`COURT ${c.n}  LAST CALL`, 10);
    const runner = floor.addVolunteer({ mark: "LAST CALL" });
    let found = false;
    const seat = missing[0]?.seat;
    const beside: Point = seat ? [seat.x + (seat.dir === 0 ? 5 : -5), seat.y] : [c.x - 6, c.y + COURT_MIDDLE];
    go(runner, seat ? [seat.x, seat.y] : beside, () => {
      found = true;
    });
    // Not on to their laps.
    if (seat) runner.path[runner.path.length - 1] = beside;
    yield* chat(() => found, 20);
    runner.dir = seat?.dir === 0 ? 2 : 0;
    runner.giving = 1.2;
    yield* pause(0.8);
    for (const w of missing) {
      if (w.seat) floor.standUp(w);
      w.mark = "!";
      w.speed = 76;
    }
    floor.goTogether(
      missing,
      missing.map((_, k): Point => [c.x + NET_X + 22 + k * 12, c.y + COURT_MIDDLE + (missing.length > 1 ? k * 16 - 8 : 0)]),
      (arrived) => {
        arrived.arrived = true;
        arrived.mark = null;
      },
    );
    runner.mark = null;
    runner.speed = 34;
    // Back by the lane in front of the bench.
    if (seat) {
      [runner.x, runner.y] = [seat.x, seat.y];
      go(runner, [DESK.x + DESK.w / 2, COUNTER_Y], floor.leaveHall);
      runner.path.shift();
      [runner.x, runner.y] = beside;
    } else go(runner, [DESK.x + DESK.w / 2, COUNTER_Y], floor.leaveHall);
    yield* until(() => missing.every((w) => w.arrived), 25);
    floor.say("", 0);
  }

  /* someone hurt */

  function* injury(c: Court): Script {
    const hurt = random.pick(c.players);
    stop(c);
    c.flight = null;
    hurt.hurt = true;
    hurt.mark = "!";
    hurt.pace = 0.3;
    // A few steps on one leg, then no further.
    hurt.toX = hurt.x - c.x + (hurt.side ? 6 : -6);
    for (const p of c.players) if (p !== hurt) p.looking = p.side === hurt.side ? null : hurt.side ? 0 : 2;
    yield* pause(1.6);
    hurt.mark = null;
    hurt.sad = true;
    const aid = floor.addVolunteer({ mark: "+", box: true, speed: 70 });
    let come = false;
    go(aid, [hurt.x + (hurt.side ? 7 : -7), hurt.y], () => {
      come = true;
    });
    // The rest gather round, at a distance.
    for (const p of c.players) if (p !== hurt) [p.toX, p.toY, p.pace] = [p.side === hurt.side ? hurt.x - c.x : NET_X + (p.side ? 5 : -5), p.side === hurt.side ? (hurt.y - c.y > COURT_MIDDLE ? hurt.y - c.y - 10 : hurt.y - c.y + 10) : p.y - c.y, 0.5];
    yield* until(() => come, 20);
    aid.dir = hurt.side ? 2 : 0;
    for (let k = 0; k < 4; k++) {
      aid.giving = 0.6;
      yield* pause(1);
    }
    const leave = () => {
      aid.speed = 40;
      go(aid, [DESK.x + DESK.w / 2, COUNTER_Y], floor.leaveHall);
    };
    if (injuries++ % 3 === 1) {
      // That is the end of it.
      floor.say(`COURT ${c.n}  RETIRED`, 5);
      leave();
      floor.endMatch(c, otherSide(hurt.side));
    } else {
      // Up again, and everyone is glad of it.
      hurt.sad = false;
      hurt.hurt = false;
      hurt.hopping = true;
      for (const p of c.players) if (p !== hurt) p.gesturing = true;
      leave();
      yield* pause(1.4);
      floor.resume(c);
    }
    // The cross goes when they are off the court.
    yield* until(() => aid.gone || aid.x < c.cellX || aid.x > c.cellX + COURT_LENGTH + 18 || aid.y < c.cellY || aid.y > c.cellY + 57, 12);
    aid.mark = null;
  }

  /* twenty all */

  function* closeFinish(c: Court): Script {
    const free = floor.seats.flatMap(({ who }) => (who?.sitting && !who.resting && !who.team?.missing && !floor.isBooked(who) && !courts.some((o) => o.called.includes(who)) ? [who] : []));
    // Pairs get up together, or not at all.
    const units = free.flatMap((w, k) => {
      if (!w.team) return [[w]];
      const partner = free.slice(0, k).find((o) => o.team === w.team);
      return partner ? [[partner, w]] : [];
    });
    const far = ([w]: Walker[]) => Math.hypot(w!.x - c.x - NET_X, w!.y - c.y);
    const groups: Walker[][] = [];
    const spots = BEHIND_A_COURT.map((pair) => [...pair]);
    const watching: Walker[] = [];
    for (const unit of units.sort((a, b) => far(a) - far(b))) {
      if (groups.flat().length + unit.length > Math.min(ONLOOKERS, free.length - STAY_SEATED)) continue;
      const side = spots.find((left) => left.length >= unit.length);
      if (!side) continue;
      const places = side.splice(0, unit.length);
      groups.push(unit);
      unit.forEach((w) => {
        floor.standUp(w);
        w.speed = 46;
      });
      floor.goTogether(
        unit,
        places.map(([x, y]): Point => [c.x + x, c.y + y]),
        (w) => {
          w.dir = w.x < c.x ? 0 : 2;
          watching.push(w);
        },
      );
    }
    floor.crowdToFront(c);
    const { players } = c;
    let points = c.score[0] + c.score[1];
    let cheering = 0;
    while (c.players === players && c.state !== "handshake") {
      const dt = yield;
      if (cheering > 0) cheering -= dt;
      // Arms up at every point.
      if (c.score[0] + c.score[1] !== points) {
        points = c.score[0] + c.score[1];
        cheering = 0.9;
      }
      for (const w of watching) Object.assign(w, { cheering: cheering > 0, mark: cheering > 0 ? "!" : null });
    }
    for (const w of watching) Object.assign(w, { cheering: true, mark: "!" });
    yield* pause(2.4);
    floor.crowdBack();
    for (const unit of groups) {
      for (const w of unit) Object.assign(w, { cheering: false, mark: null, speed: 32 });
      floor.seatPlayers(unit, c);
    }
    nailBiter = null;
  }

  return {
    get quiet() {
      return going.length === 0 && !close && straying.size === 0;
    },
    get nailBiter() {
      return nailBiter;
    },
    step(dt) {
      toLastCall -= dt;
      toInjury -= dt;
      if (!close) {
        const tight = courts.find((c) => isLive(c) && inPlay(c) && c.score[0] >= 20 && c.score[1] >= 20);
        if (tight) {
          nailBiter = tight;
          close = closeFinish(tight);
          close.next();
        }
      } else if (close.next(dt).done) close = null;
      // Those that begin while the others go on are kept too.
      const before = going;
      going = [];
      going.unshift(...before.filter((script) => !script.next(dt).done));

      if (toInjury <= 0) {
        const able = courts.filter((c) => isLive(c) && inPlay(c) && c.state === "dead" && !straying.has(c));
        if (able.length === 0) return;
        toInjury = random.between(...INJURY.every);
        const script = injury(random.pick(able));
        script.next();
        going.push(script);
      }
    },
    astray(c) {
      const played = c.score[0] + c.score[1];
      if (c.strays.length === 0 || played < c.strays[0]! || straying.has(c) || !isLive(c) || c === nailBiter) return null;
      const beside = courts.filter((o) => o.col === c.col && Math.abs(o.row - c.row) === 1 && o.players.length > 0 && !straying.has(o) && inPlay(o));
      if (beside.length === 0) return null;
      c.strays.shift();
      // More often on to another match than on to a warm-up court, where nobody minds.
      const matches = beside.filter((o) => !o.warmUp);
      const on = random.pick(matches.length > 0 && random.next() < 0.75 ? matches : beside);
      straying.add(c).add(on);
      return on;
    },
    landed(c, flight) {
      const other = flight.stray!;
      straying.delete(c);
      straying.delete(other);
      const script = other.warmUp && inPlay(other) ? knockedBack(c, flight, other) : strayShuttle(c, flight, other);
      script.next();
      going.push(script);
    },
    called(c) {
      if (toLastCall > 0) return;
      toLastCall = random.between(...LAST_CALL.every);
      const script = lastCall(c);
      script.next();
      going.push(script);
    },
  };
}
