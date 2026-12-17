import {
  ABOVE,
  BELOW,
  BENCHES,
  BOARD,
  BOTTOM_STAND,
  CELL_H,
  COUNTER_Y,
  COURT_PLACES,
  COURT_WIDTH,
  CROSS_AISLES,
  DESK,
  DOOR,
  ENTRANCE,
  HALL_H,
  INNER_LANES,
  LEFT_WALL,
  NET_X,
  OUTER_LANES,
  RIGHT_STAND,
  RIGHT_WALL,
  STAND_ROW,
  STAND_ROWS,
  TOP_AISLE,
  courtAt,
  type CourtPlace,
  type Point,
} from "./layout";
import { openStage, type Stage } from "./stages";
import type { Direction, Place, Shirt, Spectator } from "./sprites";

// The tournament going on in the landing page's hall. It is a picture that
// moves, not the app's tournament engine: nothing here is read by a plan. All
// of it starts from one seed, so the hall always opens the same way; that
// depends on the ORDER of the random calls, so keep it when editing.

/** A match in the hall: to 21, two points clear, and 30 at most. */
const MATCH_POINTS = 21;
const MATCH_LEAD = 2;
const MATCH_CAP = 30;

/** How fast a player moves on court, in pixels a second. */
const PLAYER_SPEED = 22;
/** People warming up take it easy: their steps and their shots, next to a match's. */
const WARM_UP_TEMPO = 0.6;
/** Seconds of warming up before anyone is called to a match. */
const WARM_UP_LEAST = 10;
/** How fast the wave goes round the stands, in pixels a second, and how much of them is up at once. */
const WAVE_SPEED = 340;
const WAVE_REACH = 10;
/** No more arrivals once this many players are about (those on court aside). */
const MAX_WAITING_PLAYERS = 22;
/** Saturday: registration at half past eight, play in full swing at twelve minutes past ten, awards at five. */
const OPENING_MINUTE: Readonly<Record<Stage, number>> = { registration: 8 * 60 + 30, tournament: 10 * 60 + 12, awards: 17 * 60 };
/** Seconds each court stays on the scoreboard. */
const SCOREBOARD_TURN = 3;
const SHIRTS: readonly Shirt[] = ["foreground", "green", "knockout"];
const CROWD_SHIRTS: readonly Shirt[] = ["foreground", "green", "knockout", "muted", "inset"];

export type Side = 0 | 1;
export type Score = [number, number];
export const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

export const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

interface Random {
  next: () => number;
  between: (a: number, b: number) => number;
  whole: (a: number, b: number) => number;
  pick: <T>(list: readonly T[]) => T;
}

function seededRandom(seed: number): Random {
  let state = seed;
  const next = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  const between = (a: number, b: number) => a + (b - a) * next();
  return {
    next,
    between,
    whole: (a, b) => Math.floor(between(a, b + 1)),
    pick: (list) => list[Math.floor(next() * list.length)]!,
  };
}

/* ---------- getting about ---------- */

/** Where someone joins the aisles: at what height, by which lanes, and from what they come. */
interface Junction {
  y: number;
  /** Empty for the top of the hall, which is open from side to side. */
  lanes: readonly number[];
}

function junctionOf(p: Point): Junction {
  const court = courtAt(p);
  if (court) {
    const above = p[1] < court.cellY + CELL_H / 2;
    return { y: CROSS_AISLES[court.row + (above ? 0 : 1)]!, lanes: [OUTER_LANES[court.col], INNER_LANES[court.col]] };
  }
  const bench = BENCHES.find((b) => b.seatX === p[0] && b.seatsY.includes(p[1]));
  if (bench) return { y: p[1], lanes: [bench.lane] };
  return { y: TOP_AISLE, lanes: [] };
}

const lengthOf = (points: readonly Point[]): number => points.slice(1).reduce((sum, p, i) => sum + Math.abs(p[0] - points[i]![0]) + Math.abs(p[1] - points[i]![1]), 0);

/**
 * The shortest way from one place to another along the aisles: out to the
 * nearest one, round by the lanes beside the courts, and straight in. The only
 * courts it enters are the ones it starts and ends on, and it goes round the
 * benches.
 */
export function route(from: Point, to: Point): Point[] {
  const a = junctionOf(from);
  const b = junctionOf(to);
  const ways: Point[][] = [];
  const out: Point = [from[0], a.y];
  const back: Point[] = [[to[0], b.y], to];
  if (a.lanes.length === 0 && b.lanes.length === 0) return [out, ...back];
  if (a.lanes.length === 0) for (const lane of b.lanes) ways.push([out, [lane, a.y], [lane, b.y], ...back]);
  else if (b.lanes.length === 0) for (const lane of a.lanes) ways.push([out, [lane, a.y], [lane, b.y], ...back]);
  else {
    for (const first of a.lanes) {
      for (const last of b.lanes) {
        if (first === last) ways.push([out, [first, a.y], [first, b.y], ...back]);
        else for (const y of CROSS_AISLES) ways.push([out, [first, a.y], [first, y], [last, y], [last, b.y], ...back]);
      }
    }
  }
  return ways.reduce((best, way) => (lengthOf([from, ...way]) < lengthOf([from, ...best]) ? way : best));
}

/** Someone on their feet: a player off court, a referee doing the rounds, a volunteer with shuttles, a presenter at the awards. */
export interface Walker {
  kind: "player" | "referee" | "volunteer" | "presenter";
  x: number;
  y: number;
  shirt: Shirt;
  speed: number;
  /** How far through their stride. */
  step: number;
  dir: Direction;
  path: Point[];
  /** Seconds to stand before going on. */
  wait: number;
  /** What to do once there. */
  then: ((w: Walker) => void) | null;
  seat: Seat | null;
  sitting: boolean;
  /** When they sat down: whoever has waited longest is called first. */
  since: number;
  /** Has been to the control desk. */
  registered: boolean;
  /** Out of the tournament: on a bench for a breather, not waiting for a match. */
  resting: boolean;
  /** Has reached the court they were called to. */
  arrived: boolean;
  /** The place they have a prize for. */
  prize: Place | null;
  /** Seconds of handing something over left. */
  giving: number;
  tube: boolean;
  gone: boolean;
}

/* ---------- benches ---------- */

export interface Seat {
  x: number;
  y: number;
  dir: Direction;
  who: Walker | null;
}

export function createSeats(): Seat[] {
  return BENCHES.flatMap((b) => b.seatsY.map((y): Seat => ({ x: b.seatX, y, dir: b.facing, who: null })));
}

/** Gives someone a free seat, the first unless told how to choose; null when every seat is taken. */
export function takeSeat(seats: readonly Seat[], who: Walker, choose: (free: readonly Seat[]) => Seat = (free) => free[0]!): Seat | null {
  const free = seats.filter((s) => !s.who);
  if (free.length === 0) return null;
  const seat = choose(free);
  seat.who = who;
  who.seat = seat;
  return seat;
}

/* ---------- matches ---------- */

type Shot = "clear" | "lift" | "drop" | "net" | "smash" | "drive" | "serve" | "low";
/** Each shot's time in the air, in seconds, and how high it goes. */
const SHOTS: Readonly<Record<Shot, readonly [number, number]>> = {
  clear: [1.3, 14],
  lift: [1.15, 12],
  drop: [0.9, 5],
  net: [0.7, 3],
  smash: [0.36, 0],
  drive: [0.5, 2],
  serve: [1.1, 10],
  low: [0.7, 3],
};

export interface Player {
  x: number;
  y: number;
  shirt: Shirt;
  side: Side;
  /** Doubles: the front or the second player of a pair. */
  slot: 0 | 1;
  /** Where they are heading, from the court's corner. */
  toX: number;
  toY: number;
  step: number;
  dir: Direction;
  moving: boolean;
  swing: number;
  /** Seconds of the swing left. */
  swinging: number;
}

/** The shuttle in flight, from the court's corner. */
export interface Flight {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  t: number;
  duration: number;
  height: number;
  shot: Shot;
  receiver: Player;
  hitter: Player;
  /** It will be returned. */
  reached: boolean;
}

export interface Court extends CourtPlace {
  state: "empty" | "arriving" | "serve" | "flight" | "dead" | "handshake";
  /** Seconds until the state moves on. */
  timer: number;
  doubles: boolean;
  players: Player[];
  score: Score;
  server: Side;
  flight: Flight | null;
  /** Shots so far in the rally. */
  rally: number;
  /** A warm-up court: how long its players have been at it, in seconds. */
  warmedUp: number;
  /** A match court that hasn't had a match today: its first players come straight from the benches. */
  fresh: boolean;
  /** Seconds of knocking up left before that first match. */
  knockUp: number;
  /** Its umpire is in the chair. */
  umpire: boolean;
  winner: Side | null;
  /** Players on their way to it. */
  called: Walker[];
}

/** The side's last point won it the match: 21 with two points clear, or 30. */
export function winsMatch(score: Readonly<Score>, side: Side): boolean {
  const points = score[side];
  return (points >= MATCH_POINTS && points - score[otherSide(side)] >= MATCH_LEAD) || points >= MATCH_CAP;
}

type Stance = Pick<Player, "side" | "slot">;

/** Where a player stands between shots, from the court's corner. */
function basePosition(doubles: boolean, p: Stance): Point {
  const towards = p.side ? 1 : -1;
  if (!doubles) return [NET_X + towards * 16, 15];
  return [NET_X + towards * (p.slot ? 20 : 10), p.slot ? 15 + (p.side ? -6 : 6) : 15 + (p.side ? 6 : -6)];
}

/* ---------- the hall ---------- */

/** A line on the order of play board. */
export interface BoardLine {
  length: number;
  /** Seconds of highlight left. */
  highlight: number;
}

/** Someone at the control desk, glancing about. */
export interface DeskStaff {
  x: number;
  y: number;
  look: number;
}

/** What a stage works the hall with. */
export interface Kit {
  random: Random;
  courts: readonly Court[];
  addPlayer: (at: Point, look?: Partial<Walker>) => Walker;
  /** Walks someone straight from point to point, not by the aisles. */
  stroll: (w: Walker, path: readonly Point[], then: (w: Walker) => void) => void;
  /** Deals with someone at the desk, then sends them to a bench. */
  register: (w: Walker) => void;
  after: (seconds: number, run: () => void) => void;
  holdArrivals: (seconds: number) => void;
  /** Puts something on the scoreboard in place of the courts' scores. */
  sign: (text: string | null) => void;
  /** Every match court part-way through a match, and the warm-up courts in use. */
  fillCourts: () => void;
  fillSeats: (people: number) => void;
  /** No more play, and nobody else comes in. */
  close: () => void;
  /** The presenters hand something over. */
  handOver: () => void;
  /** Gets about this share of the whole audience on its feet. */
  applaud: (share: number) => void;
}

export interface Hall {
  readonly stage: Stage;
  readonly courts: readonly Court[];
  readonly walkers: readonly Walker[];
  readonly seats: readonly Seat[];
  readonly crowd: readonly Spectator[];
  readonly board: readonly BoardLine[];
  readonly desk: readonly DeskStaff[];
  /** Seconds since the start. */
  readonly time: number;
  /** The hall's clock, in minutes since midnight. */
  readonly clock: number;
  /** When the last wave set off, in seconds since the start; null before the first. */
  readonly lastWave: number | null;
  /** What the scoreboard says in place of scores. */
  readonly sign: string | null;
  /** A match is being played (or has been): registration has turned into the tournament. */
  readonly playing: boolean;
  /** The court just called, while it flashes. */
  readonly calling: { court: Court | null; left: number };
  step: (dt: number) => void;
}

export function createHall(seed: number, stage: Stage): Hall {
  const random = seededRandom(seed);
  const walkers: Walker[] = [];
  const seats = createSeats();
  const cheers: { court: Court; t: number }[] = [];
  const timers: { left: number; run: () => void }[] = [];
  const calling: { court: Court | null; left: number } = { court: null, left: 0 };
  let time = 0;
  let clock = OPENING_MINUTE[stage];
  let open = true;
  let playing = stage === "tournament";
  let sign: string | null = null;
  let nextArrival = 2;
  let nextCourier = 3;
  let nextWave = 2;
  /** How far round the stands the wave is; null between waves. */
  let wave: number | null = null;
  let lastWave: number | null = null;

  const courts: Court[] = COURT_PLACES.map((place) => ({
    ...place,
    state: "empty",
    timer: 0,
    doubles: false,
    players: [],
    score: [0, 0],
    server: 0,
    flight: null,
    rally: 0,
    warmedUp: 0,
    fresh: false,
    knockUp: 0,
    umpire: !place.warmUp && stage === "tournament",
    winner: null,
    called: [],
  }));

  /* people on their feet */

  function addWalker(who: Pick<Walker, "kind" | "x" | "y" | "shirt"> & Partial<Walker>): Walker {
    const w: Walker = {
      speed: 20,
      step: random.next() * 6,
      dir: 1,
      path: [],
      wait: 0,
      then: null,
      seat: null,
      sitting: false,
      since: 0,
      registered: false,
      resting: false,
      arrived: false,
      prize: null,
      giving: 0,
      tube: false,
      gone: false,
      ...who,
    };
    walkers.push(w);
    return w;
  }

  function stroll(w: Walker, path: readonly Point[], then: (w: Walker) => void): void {
    w.path = [...path];
    w.then = then;
  }

  const go = (w: Walker, to: Point, then: (w: Walker) => void) => stroll(w, route([w.x, w.y], to), then);

  const after = (seconds: number, run: () => void) => {
    timers.push({ left: seconds, run });
  };

  function moveWalker(w: Walker, dt: number): void {
    if (w.wait > 0) {
      w.wait -= dt;
      return;
    }
    const next = w.path[0];
    if (!next) {
      const then = w.then;
      w.then = null;
      then?.(w);
      return;
    }
    const dx = next[0] - w.x;
    const dy = next[1] - w.y;
    const distance = Math.hypot(dx, dy);
    const stride = w.speed * dt;
    if (distance <= stride) {
      w.x = next[0];
      w.y = next[1];
      w.path.shift();
    } else {
      w.x += (dx / distance) * stride;
      w.y += (dy / distance) * stride;
    }
    if (distance > 0.3) w.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3;
    w.step += dt * 14;
  }

  const leaveHall = (w: Walker) => {
    w.gone = true;
  };

  function seatPlayer(w: Walker): void {
    const seat = takeSeat(seats, w, random.pick);
    if (!seat) {
      go(w, DOOR, leaveHall);
      return;
    }
    go(w, [seat.x, seat.y], (there) => {
      there.sitting = true;
      there.since = time;
      there.dir = seat.dir;
      if (!there.resting) return;
      // A breather, then home.
      after(random.between(6, 12), () => {
        seat.who = null;
        there.seat = null;
        there.sitting = false;
        go(there, DOOR, leaveHall);
      });
    });
  }

  const addPlayer = (at: Point, look: Partial<Walker> = {}) => addWalker({ kind: "player", shirt: random.pick(SHIRTS), x: at[0], y: at[1], ...look });
  const atCounter = (): Point => [random.between(DESK.x + 4, DESK.x + DESK.w - 4), COUNTER_Y];

  function register(w: Walker): void {
    w.dir = 3;
    w.registered = true;
    w.wait = 0.4;
    w.then = (done) => {
      done.speed = 28;
      seatPlayer(done);
    };
  }

  function newArrival(): void {
    const w = addPlayer([DOOR[0], random.between(ENTRANCE.top + 4, ENTRANCE.bottom - 4)]);
    stroll(w, [atCounter()], (there) => {
      there.wait = random.between(0.5, 1.5);
      there.dir = 3;
      there.then = register;
    });
  }

  function roam(w: Walker): void {
    const court = random.pick(courts);
    const x = court.x + random.between(4, 63);
    go(w, [x, random.next() < 0.5 ? court.y - 4 : court.y + COURT_WIDTH + 4], (there) => {
      there.wait = random.between(1.5, 4);
      there.then = roam;
    });
  }

  function sendCourier(): void {
    const court = random.pick(courts);
    const w = addWalker({ kind: "volunteer", x: DESK.x + 30, y: COUNTER_Y, shirt: "knockout", tube: true, speed: 24 });
    go(w, [court.x + 33, court.y + COURT_WIDTH + 4], (there) => {
      there.tube = false;
      there.wait = 0.8;
      there.then = () => go(there, atCounter(), leaveHall);
    });
  }

  /* rallies */

  function placeForServe(c: Court): void {
    const even = c.score[c.server] % 2 === 0;
    for (const p of c.players) {
      let at = basePosition(c.doubles, p);
      if (!c.doubles || p.slot === 0) {
        const serving = p.side === c.server;
        // Right court on an even score, left on an odd one; the receiver stands diagonally opposite.
        const lower = serving === (p.side === 0) ? even : !even;
        at = [NET_X + (p.side ? 1 : -1) * (serving ? 12 : 13), lower ? 23 : 8];
      }
      p.toX = at[0];
      p.toY = at[1];
    }
  }

  function startMatch(c: Court, players: Player[], score: Score): void {
    c.doubles = players.length === 4;
    c.players = players;
    c.score = score;
    c.server = 0;
    c.state = "serve";
    c.timer = 1.2;
    c.flight = null;
    c.rally = 0;
    placeForServe(c);
  }

  function hit(c: Court, hitter: Player, shot: Shot): void {
    const away = hitter.side ? -1 : 1;
    let toY = random.between(4, 27);
    const depth: readonly [number, number] =
      shot === "clear" || shot === "lift" || shot === "serve" ? [26, 31] : shot === "drop" || shot === "net" || shot === "low" ? [4, 10] : [12, 22];
    const toX = NET_X + away * random.between(depth[0], depth[1]);
    const serve = shot === "serve" || shot === "low";
    if (serve) {
      const even = c.score[c.server] % 2 === 0;
      toY = (hitter.side === 1) === even ? random.between(17, 27) : random.between(4, 14);
    }
    // Now and then it goes wide.
    if (random.next() < 0.06 && !serve) toY = random.next() < 0.5 ? -2 : COURT_WIDTH + 2;
    const [seconds, height] = SHOTS[shot];
    const distanceTo = (p: Player) => Math.hypot(p.x - c.x - toX, p.y - c.y - toY);
    const receiver = c.players.filter((p) => p.side !== hitter.side).reduce((a, b) => (distanceTo(a) < distanceTo(b) ? a : b));
    const reachable = distanceTo(receiver) <= PLAYER_SPEED * seconds * 1.05 + 4;
    const duration = seconds * random.between(0.92, 1.08);
    const reached = reachable && toY >= 0 && toY <= COURT_WIDTH && !(shot === "smash" && random.next() < 0.3);
    c.flight = { fromX: hitter.x - c.x + (hitter.side ? -3 : 3), fromY: hitter.y - c.y + 2, toX, toY, t: 0, duration, height, shot, receiver, hitter, reached };
    hitter.swinging = 0.25;
    c.rally++;
    if (reached) {
      receiver.toX = toX + (receiver.side ? 2 : -2);
      receiver.toY = toY - 2;
    } else {
      receiver.toX = lerp(receiver.x - c.x, toX, 0.7);
      receiver.toY = lerp(receiver.y - c.y, toY, 0.7);
    }
    for (const p of c.players) {
      if (p === receiver) continue;
      const base = basePosition(c.doubles, p);
      p.toX = p === hitter ? lerp(p.x - c.x, base[0], 0.8) : base[0];
      p.toY = p === hitter ? lerp(p.y - c.y, base[1], 0.8) : base[1];
    }
  }

  function chooseShot(c: Court, p: Player): Shot {
    const fromNet = Math.abs(p.x - c.x - NET_X);
    if (c.rally >= random.whole(5, 14)) return random.next() < 0.6 ? "smash" : "drop";
    if (fromNet < 12) return random.next() < 0.45 ? "net" : "lift";
    if (fromNet > 20) return random.pick(["clear", "drop", "smash", "clear", "drop", "drive"] as const);
    return random.pick(["drive", "drop", "smash", "lift"] as const);
  }

  function winPoint(c: Court, side: Side): void {
    // Nobody keeps score of a warm-up: the shuttle is fetched, and off they go again.
    if (c.warmUp || c.knockUp > 0) {
      c.state = "dead";
      c.timer = 1;
      c.server = side;
      return;
    }
    c.score[side]++;
    c.server = side;
    c.state = "dead";
    c.timer = 1.6;
    cheers.push({ court: c, t: 0 });
    if (winsMatch(c.score, side)) c.winner = side;
  }

  function stepPlay(c: Court, dt: number): void {
    for (const p of c.players) {
      const dx = c.x + p.toX - p.x;
      const dy = c.y + p.toY - p.y;
      const distance = Math.hypot(dx, dy);
      const stride = Math.min(distance, PLAYER_SPEED * dt);
      if (distance > 0.01) {
        p.x += (dx / distance) * stride;
        p.y += (dy / distance) * stride;
      }
      p.moving = distance > 0.6;
      if (p.moving) p.step += dt * 16;
      p.dir = p.side ? 2 : 0;
      if (p.swinging > 0) p.swinging -= dt;
      p.swing = p.swinging > 0 ? lerp(1, -1, p.swinging / 0.25) : 0;
    }
    if (c.state === "serve") {
      c.timer -= dt;
      const server = c.players.find((p) => p.side === c.server && (!c.doubles || p.slot === 0));
      if (c.timer <= 0 && server) {
        c.state = "flight";
        hit(c, server, c.doubles ? "low" : "serve");
      }
    } else if (c.state === "flight" && c.flight) {
      const f = c.flight;
      f.t += dt;
      if (f.t >= f.duration) {
        if (f.reached) {
          const r = f.receiver;
          r.x = c.x + f.toX + (r.side ? 2 : -2);
          r.y = c.y + f.toY - 2;
          hit(c, r, c.warmUp || c.knockUp > 0 ? random.pick(["clear", "lift"] as const) : chooseShot(c, r));
        } else {
          f.t = f.duration;
          const wide = f.toY < 0 || f.toY > COURT_WIDTH;
          winPoint(c, wide ? otherSide(f.hitter.side) : f.hitter.side);
        }
      }
    } else if (c.state === "dead") {
      c.timer -= dt;
      if (c.timer <= 0) {
        if (c.winner !== null) endMatch(c, c.winner);
        else {
          c.state = "serve";
          c.timer = random.between(0.8, 1.4);
          c.flight = null;
          c.rally = 0;
          placeForServe(c);
        }
      }
    }
  }

  /* a court's day */

  /** Hands shaken at the net; then the score goes to the desk, the winners back to the benches, and the losers too for a breather before they go home. */
  function endMatch(c: Court, winner: Side): void {
    c.winner = null;
    c.state = "handshake";
    c.flight = null;
    for (const p of c.players) {
      p.toX = NET_X + (p.side ? 3 : -3);
      p.toY = 12 + p.slot * 6;
    }
    after(2.2, () => {
      for (const p of c.players) {
        const w = addPlayer([p.x, p.y], { shirt: p.shirt, registered: true, resting: p.side !== winner });
        go(w, atCounter(), (there) => {
          there.wait = random.between(0.8, 1.6);
          there.dir = 3;
          there.then = seatPlayer;
        });
      }
      c.players = [];
      c.state = "empty";
      c.timer = random.between(1.5, 3.5);
      board.shift();
      board.push(newLine());
    });
  }

  /** Sends players to a court, a step apart so they don't walk as one. */
  function send(c: Court, players: readonly Walker[]): void {
    c.state = "arriving";
    c.called = [...players];
    players.forEach((w, k) => {
      const [x, y] = basePosition(players.length === 4, stanceOf(k));
      w.arrived = false;
      w.wait = k * 0.4;
      go(w, [c.x + x, c.y + y], (there) => {
        there.arrived = true;
      });
    });
  }

  /** Calls whoever has waited longest on the benches to a court, two or four together; false when there aren't two. */
  function callFromBenches(c: Court): boolean {
    const seated = seats.flatMap((s) => (s.who?.sitting && !s.who.resting ? [s.who] : [])).sort((a, b) => a.since - b.since);
    const four = random.next() < 0.35 && seated.length >= 4;
    if (seated.length < 2) return false;
    const called = seated.slice(0, four ? 4 : 2);
    for (const w of called) {
      if (w.seat) w.seat.who = null;
      w.seat = null;
      w.sitting = false;
    }
    send(c, called);
    return true;
  }

  /** Calls the players who have warmed up longest to a match; false when nobody is ready. */
  function callMatch(c: Court): boolean {
    const ready = courts.filter((w) => w.warmUp && w.players.length > 0 && w.warmedUp >= WARM_UP_LEAST);
    if (ready.length === 0) return false;
    const from = ready.reduce((a, b) => (b.warmedUp > a.warmedUp ? b : a));
    const called = from.players.map((p) => addPlayer([p.x, p.y], { shirt: p.shirt, registered: true }));
    from.players = [];
    from.flight = null;
    from.state = "empty";
    from.timer = random.between(1, 2);
    send(c, called);
    announce(c);
    return true;
  }

  function announce(c: Court): void {
    c.umpire = true;
    calling.court = c;
    calling.left = 2.4;
    board[0]!.highlight = 1.6;
  }

  /** Finds an empty court its next players; false when there are none yet. */
  function fill(c: Court): boolean {
    if (c.fresh) {
      if (!callFromBenches(c)) return false;
      c.fresh = false;
      c.knockUp = random.between(4, 6);
      announce(c);
      return true;
    }
    // The day's first matches come before anyone warms up for a later one.
    if (c.warmUp) return !courts.some((other) => other.fresh) && callFromBenches(c);
    return callMatch(c);
  }

  function stepCourt(c: Court, dt: number): void {
    if (c.state === "empty") {
      c.timer -= dt;
      if (c.timer <= 0 && open && !fill(c)) c.timer = 0.5;
    } else if (c.state === "arriving" && c.called.every((w) => w.arrived)) {
      const players = c.called.map((w, k) => {
        w.gone = true;
        return newPlayer(k, w.shirt, 0, w.x, w.y);
      });
      c.called = [];
      c.warmedUp = 0;
      startMatch(c, players, [0, 0]);
    }
    if (c.players.length === 0) return;
    if (c.warmUp) c.warmedUp += dt;
    stepPlay(c, c.warmUp || c.knockUp > 0 ? dt * WARM_UP_TEMPO : dt);
    if (c.knockUp > 0) {
      c.knockUp -= dt;
      if (c.knockUp > 0) return;
      // Knocked up enough: the match starts from love all.
      c.knockUp = 0;
      c.server = 0;
      c.state = "dead";
      c.timer = 1;
      c.flight = null;
    }
    if (!c.warmUp && !playing) {
      playing = true;
      sign = null;
    }
  }

  /* the crowd */

  function stepCrowd(dt: number): void {
    for (const cheer of cheers) {
      cheer.t += dt;
      if (cheer.t >= 0.05) continue;
      for (const p of crowd) {
        // The stand on that court's side, level with it.
        const near = p.face === (cheer.court.col === 0 ? 0 : 2) && Math.abs(p.y - cheer.court.y - 15) < 34;
        if (near && random.next() < 0.45) p.up = random.between(0.4, 0.9);
      }
    }
    for (let i = cheers.length - 1; i >= 0; i--) if (cheers[i]!.t > 1) cheers.splice(i, 1);
    for (const p of crowd) if (p.up > 0) p.up -= dt;
    // A wave every few seconds: down the left stand, along the bottom, up the right, and everyone settles again.
    nextWave -= dt;
    if (nextWave <= 0) {
      nextWave += random.between(6, 8);
      wave = 0;
      lastWave = time;
    }
    if (wave === null) return;
    wave += dt * WAVE_SPEED;
    const side = BOTTOM_STAND + ABOVE;
    const across = RIGHT_WALL - LEFT_WALL;
    for (const p of crowd) {
      const down = Math.min(p.y, BOTTOM_STAND) + ABOVE;
      const along = p.face === 0 ? down : p.face === 3 ? side + p.x - LEFT_WALL : side + across + side - down;
      if (Math.abs(along - wave) < WAVE_REACH) p.up = Math.max(p.up, 0.35);
    }
    if (wave > 2 * side + across) wave = null;
  }

  function applaud(share: number): void {
    for (const p of crowd) if (random.next() < share) p.up = random.between(0.4, 1.2);
  }

  function step(dt: number): void {
    time += dt;
    clock += dt * 0.2;
    for (const timer of [...timers]) {
      timer.left -= dt;
      if (timer.left > 0) continue;
      timers.splice(timers.indexOf(timer), 1);
      timer.run();
    }
    for (const c of courts) stepCourt(c, dt);
    for (const w of walkers) {
      if (!w.sitting) moveWalker(w, dt);
      if (w.giving > 0) w.giving -= dt;
    }
    for (let i = walkers.length - 1; i >= 0; i--) if (walkers[i]!.gone) walkers.splice(i, 1);
    nextArrival -= dt;
    if (open && nextArrival <= 0) {
      nextArrival = random.between(3, 6);
      if (walkers.filter((w) => w.kind === "player").length < MAX_WAITING_PLAYERS) newArrival();
    }
    nextCourier -= dt;
    if (open && playing && nextCourier <= 0) {
      nextCourier = random.between(5, 9);
      sendCourier();
    }
    stepCrowd(dt);
    if (calling.left > 0) calling.left -= dt;
    for (const line of board) if (line.highlight > 0) line.highlight -= dt;
    for (const d of desk) d.look = Math.sin(time * 0.7 + d.x);
  }

  /* as the page opens: the order below is the order of the random calls */

  const newLine = (): BoardLine => ({ length: random.whole(20, 44), highlight: 0 });
  const board = Array.from({ length: BOARD.lines }, newLine);
  const desk: DeskStaff[] = [0, 1, 2, 3].map((k) => ({ x: DESK.x + 9 + k * 14, y: DESK.y - 4, look: 0 }));
  for (const x of INNER_LANES) roam(addWalker({ kind: "referee", x, y: TOP_AISLE, shirt: "muted" }));

  const crowd: Spectator[] = [];
  const seatSpectator = (x: number, y: number, face: Spectator["face"], row: number) => {
    if (random.next() < 0.72) crowd.push({ x, y, face, row, shirt: random.pick(CROWD_SHIRTS), phase: random.next() * 6, up: 0 });
  };
  for (const face of [0, 2] as const) {
    for (let r = 0; r < STAND_ROWS; r++) {
      for (let y = 4 - ABOVE; y < HALL_H + BELOW - 4; y += 5) {
        const at = y + (r % 2) * 2;
        // Nobody sits over the way in.
        if (face === 0 && at > ENTRANCE.top - 3 && at < ENTRANCE.bottom + 3) continue;
        seatSpectator((face === 0 ? 0 : RIGHT_STAND) + r * STAND_ROW + 3, at, face, r);
      }
    }
  }
  for (let r = 0; BOTTOM_STAND + (r + 1) * STAND_ROW <= HALL_H + BELOW; r++) {
    for (let x = LEFT_WALL + 4; x < RIGHT_WALL - 3; x += 5) seatSpectator(x + (r % 2) * 2, BOTTOM_STAND + r * STAND_ROW + 3, 3, r);
  }

  function fillCourts(): void {
    for (const c of courts) {
      const steps = Array.from({ length: random.next() < 0.35 ? 4 : 2 }, () => random.next() * 6);
      const home = random.pick(SHIRTS);
      const away = random.pick(SHIRTS.filter((shirt) => shirt !== home));
      const players = steps.map((stride, i) => newPlayer(i, i % 2 ? away : home, stride, 0, 0));
      startMatch(c, players, c.warmUp ? [0, 0] : [random.whole(3, 19), random.whole(3, 19)]);
      if (c.warmUp) c.warmedUp = random.between(4, 9);
      for (const p of players) {
        p.x = c.x + p.toX;
        p.y = c.y + p.toY;
      }
      c.timer = random.between(0.2, 2.5);
    }
  }

  function fillSeats(people: number): void {
    for (let k = 0; k < people; k++) {
      const w = addPlayer(DOOR, { registered: true, sitting: true });
      const seat = takeSeat(seats, w, random.pick);
      if (seat) [w.x, w.y, w.dir] = [seat.x, seat.y, seat.dir];
      else w.gone = true;
    }
  }

  openStage[stage]({
    random,
    courts,
    addPlayer,
    stroll,
    register,
    after,
    holdArrivals: (seconds) => {
      nextArrival = seconds;
    },
    sign: (text) => {
      sign = text;
    },
    fillCourts,
    fillSeats,
    close: () => {
      open = false;
    },
    handOver: () => {
      for (const w of walkers) if (w.kind === "presenter") w.giving = 0.8;
    },
    applaud,
  });

  return {
    stage,
    courts,
    walkers,
    seats,
    crowd,
    board,
    desk,
    calling,
    get time() {
      return time;
    },
    get clock() {
      return clock;
    },
    get sign() {
      return sign;
    },
    get playing() {
      return playing;
    },
    get lastWave() {
      return lastWave;
    },
    step,
  };
}

/** Sides alternate as players are named: home, away, home, away. */
function stanceOf(index: number): Stance {
  return { side: index % 2 === 0 ? 0 : 1, slot: index < 2 ? 0 : 1 };
}

function newPlayer(index: number, shirt: Shirt, step: number, x: number, y: number): Player {
  return { ...stanceOf(index), x, y, shirt, step, toX: 0, toY: 0, dir: 0, moving: false, swing: 0, swinging: 0 };
}

/* ---------- the clock, the scoreboard and the counts ---------- */

export interface Signs {
  clock: string;
  scoreboard: string;
  counts: string;
}

const clockText = (minute: number) => `SAT ${String(Math.floor(minute / 60) % 24).padStart(2, "0")}:${String(Math.floor(minute % 60)).padStart(2, "0")}`;

/** What the signs along the bottom say: the live courts take turns on the scoreboard. */
export function signsOf(hall: Hall): Signs {
  const live = hall.courts.filter((c) => !c.warmUp && c.players.length > 0 && c.knockUp === 0);
  const shown = live[Math.floor(hall.time / SCOREBOARD_TURN) % Math.max(1, live.length)];
  const waiting = hall.seats.filter((s) => s.who?.sitting).length;
  const registered = hall.walkers.filter((w) => w.registered).length + hall.courts.reduce((sum, c) => sum + c.players.length, 0);
  return {
    clock: clockText(hall.clock),
    scoreboard: hall.sign ?? (shown ? `COURT ${shown.n}  ${shown.score.map((n) => String(n).padStart(2, "0")).join("-")}` : "NEXT MATCH SOON"),
    counts: hall.stage === "awards" ? "ALL GAMES PLAYED" : hall.playing ? `${live.length} LIVE · ${waiting} WAITING` : `${registered} REGISTERED`,
  };
}

/** The shuttle's share of a shot's way after a share of its time: quick off the racket, then slowing. */
export const shuttleProgress = (share: number): number => 1 - Math.pow(1 - clamp(share, 0, 1), 1.25);
