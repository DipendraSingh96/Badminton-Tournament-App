import {
  BENCHES,
  BOARD,
  CELL_H,
  COUNTER_Y,
  BOTTOM_WALL,
  COURT_LENGTH,
  COURT_MIDDLE,
  COURT_PLACES,
  COURT_WIDTH,
  CROSS_AISLES,
  DESK,
  DESK_PLACES,
  DOOR,
  ENTRANCE,
  INNER_LANES,
  NET_X,
  OUTER_LANES,
  SEAT_GAP,
  STAND_ROW,
  STAND_ROWS,
  STAND_SEATS,
  TOP_AISLE,
  TOP_WALL,
  courtAt,
  inEntrance,
  metres,
  stairHeight,
  stairsBeside,
  standX,
  type CourtPlace,
  type Point,
  type StandSeat,
} from "./layout";
import { createMoments } from "./moments";
import { TEAM_COLOURS, toldApart } from "./palette";
import { openStage, type Stage } from "./stages";
import { alongRow, type Direction, type Mark, type Outfit, type Place, type Shirt, type Spectator } from "./sprites";

// The tournament going on in the landing page's hall. It is a picture that
// moves, not the app's tournament engine: nothing here is read by a plan. All
// of it starts from one seed, so the hall always opens the same way; that
// depends on the ORDER of the random calls, so keep it when editing.

/** A match in the hall: to 21, two points clear, and 30 at most. */
const MATCH_POINTS = 21;
const MATCH_LEAD = 2;
const MATCH_CAP = 30;

/** How fast a player moves on court, in pixels a second. */
export const PLAYER_SPEED = metres(4.4);
/** People warming up take it easy: their steps and their shots, next to a match's. */
const WARM_UP_TEMPO = 0.6;
/** Seconds of warming up before anyone is called to a match. */
const WARM_UP_LEAST = 10;
/**
 * A wave runs down the left stand and back up the right, at this many pixels
 * a second. Only a few people in each row are up at once, so it is a thin line
 * that travels, not a block: straight across the stand, give or take the few
 * pixels by which people are early or late.
 */
const WAVE_SPEED = 170;
const WAVE_REACH = 4.5;
const WAVE_UP = 0.08;
const WAVE_RAGGED = 3;
/** People come into the stands and leave them this far back, and this fast. */
const BACK_OF_STAND = 170;
const STAND_PACE: readonly [number, number] = [28, 42];
/** Round the desk: how close people stand to one another. */
const ELBOW_ROOM = 5;
/** Partners walk this far apart, and wait for each other for this many seconds at most. */
const STEP_APART = 10;
const LET_CATCH_UP = 3;
/** No more arrivals once this many players are about (those on court aside). */
const MAX_WAITING_PLAYERS = 22;
/** Saturday: registration at half past eight, play in full swing at twelve minutes past ten, awards at five. */
const OPENING_MINUTE: Readonly<Record<Stage, number>> = { registration: 8 * 60 + 30, tournament: 10 * 60 + 12, finals: 15 * 60 + 55, awards: 17 * 60 };
/** The scores Mid-tournament opens with, court by court: one at twenty all, and the rest so far apart that one ends, and another is called, every half a minute or so. */
const OPENING_SCORES: readonly Readonly<Score>[] = [
  [7, 5],
  [18, 9],
  [3, 4],
  [13, 10],
  [20, 20],
  [10, 8],
  [15, 11],
  [2, 5],
];
/** Seconds of play before the finals: longer after registration, for its first two rounds. */
const PLAY_FOR: Readonly<Partial<Record<Stage, number>>> = { registration: 300, tournament: 270 };
/** Seconds each court stays on the scoreboard. */
const SCOREBOARD_TURN = 3;
/** How many of those who come to play come as a pair, for doubles; the rest play singles. */
const PAIRS = 0.4;
/** For a close finish, this many rows at the front fill up, and people hurry to them. */
const FRONT_ROWS = 5;
const HURRY = 1.3;
/** For the finals they pack in round the middle of the stands: so far back, and so far along on either side. And this many rows can be seen at all. */
const MIDDLE_ROUND = { deep: 104, along: 112 } as const;
const ROWS_SEEN = 17;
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

/** The lanes on the left and the right of each column of courts. */
const OUTER_INNER: readonly (readonly [number, number])[] = [
  [OUTER_LANES[0], INNER_LANES[0]],
  [INNER_LANES[1], OUTER_LANES[1]],
];

/** `middle` is the height a pair's way on to a court, or off it, is chosen by: the same for both of them. */
function junctionOf(p: Point, middle = p[1]): Junction {
  const court = courtAt(p);
  if (court) {
    const above = middle < court.cellY + CELL_H / 2;
    return { y: CROSS_AISLES[court.row + (above ? 0 : 1)]!, lanes: [OUTER_LANES[court.col], INNER_LANES[court.col]] };
  }
  // Behind a court's back line, between it and the lane.
  const behind = COURT_PLACES.find((c) => p[1] >= c.cellY && p[1] <= c.cellY + CELL_H && p[0] >= OUTER_INNER[c.col]![0] && p[0] <= OUTER_INNER[c.col]![1]);
  if (behind) {
    const [left, right] = OUTER_INNER[behind.col]!;
    return { y: p[1], lanes: [p[0] < behind.x ? left : right] };
  }
  const bench = BENCHES.find((b) => b.seatX === p[0] && b.seatsY.includes(p[1]));
  if (bench) return { y: p[1], lanes: [bench.lane] };
  // Beside a bench, by its lane.
  const by = BENCHES.find((b) => p[1] >= b.y && p[1] <= b.y + b.h && p[0] >= Math.min(b.seatX, b.lane) && p[0] <= Math.max(b.seatX, b.lane));
  if (by) return { y: p[1], lanes: [by.lane] };
  // In an aisle between two rows of courts: by the lanes on either side.
  const aisle = CROSS_AISLES.slice(1).find((y) => Math.abs(y - p[1]) < 4);
  if (aisle !== undefined) {
    const lanes = OUTER_INNER.find(([left, right]) => p[0] >= left && p[0] <= right) ?? INNER_LANES;
    return { y: aisle, lanes };
  }
  return { y: TOP_AISLE, lanes: [] };
}

const lengthOf = (points: readonly Point[]): number => points.slice(1).reduce((sum, p, i) => sum + Math.abs(p[0] - points[i]![0]) + Math.abs(p[1] - points[i]![1]), 0);

/** How far along a way (straight along or across, leg by leg) a point is, the last time it comes by; null when it doesn't. */
function distanceTo(way: readonly Point[], [x, y]: Point): number | null {
  let at: number | null = null;
  let gone = 0;
  way.slice(1).forEach((to, k) => {
    const from = way[k]!;
    const within = x >= Math.min(from[0], to[0]) && x <= Math.max(from[0], to[0]) && y >= Math.min(from[1], to[1]) && y <= Math.max(from[1], to[1]);
    if (within) at = gone + Math.abs(x - from[0]) + Math.abs(y - from[1]);
    gone += lengthOf([from, to]);
  });
  return at;
}

/** Every way from one place to another: out to the nearest aisle, round by the lanes beside the courts, and straight in. */
function waysBetween(from: Point, to: Point, a: Junction, b: Junction): Point[][] {
  const ways: Point[][] = [];
  const out: Point = [from[0], a.y];
  const back: Point[] = [[to[0], b.y], to];
  if (a.lanes.length === 0 && b.lanes.length === 0) return [[out, ...back]];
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
  return ways;
}

const shortest = (from: Point, ways: readonly Point[][]): Point[] => ways.reduce((best, way) => (lengthOf([from, ...way]) < lengthOf([from, ...best]) ? way : best));

/**
 * The shortest way from one place to another along the aisles. The only courts
 * it enters are the ones it starts and ends on, and it goes round the benches.
 */
export const route = (from: Point, to: Point): Point[] => shortest(from, waysBetween(from, to, junctionOf(from), junctionOf(to)));

/** The same for people going together: by the same aisles and lanes, where they start and end side by side. */
export function routesTogether(from: readonly Point[], to: readonly Point[]): Point[][] {
  /** Their junctions, if they share the lanes; null when they start (or end) apart. */
  const shared = (points: readonly Point[]): Junction[] | null => {
    const courts = new Set(points.map((p) => courtAt(p)?.n));
    const middle = courts.size === 1 && !courts.has(undefined) ? points.reduce((sum, p) => sum + p[1], 0) / points.length : undefined;
    const all = points.map((p) => junctionOf(p, middle));
    return all.every((j) => j.lanes.join() === all[0]!.lanes.join()) ? all : null;
  };
  const a = shared(from);
  const b = shared(to);
  if (!a || !b) return from.map((p, k) => route(p, to[k]!));
  const ways = from.map((p, k) => waysBetween(p, to[k]!, a[k]!, b[k]!));
  const total = (way: number) => from.reduce((sum, p, k) => sum + lengthOf([p, ...ways[k]![way]!]), 0);
  const best = ways[0]!.reduce((least, _, way) => (total(way) < total(least) ? way : least), 0);
  return ways.map((own) => own[best]!);
}

/** Someone on their feet: a player off court, a referee doing the rounds, a volunteer with shuttles, a presenter at the awards. */
export interface Walker {
  kind: "player" | "referee" | "volunteer" | "presenter";
  x: number;
  y: number;
  shirt: Outfit;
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
  /** In the crowd at the desk, pressing forward to this far along it; null elsewhere. */
  pressing: number | null;
  /** Seconds of standing still before they press on again. */
  patience: number;
  /** The place they have a prize for. */
  prize: Place | null;
  /** It is the cup. */
  cup: boolean;
  /** Seconds of handing something over left. */
  giving: number;
  tube: boolean;
  /** The pair they are one of; null for someone who plays singles. */
  team: Team | null;
  mark: Mark | null;
  /** Let down: head hanging. */
  sad: boolean;
  /** Jumping up and down. */
  hopping: boolean;
  /** Arms in the air. */
  cheering: boolean;
  /** Limping. */
  hurt: boolean;
  /** Carrying a first-aid box. */
  box: boolean;
  gone: boolean;
}

/** Two players entered together. They wear the same colour, sit together and stay together. */
export interface Team {
  shirt: Outfit;
  /** One of them isn't here: they come just as their match is starting, or too late for it, or never. Null once both are. */
  missing: "soon" | "late" | "never" | null;
}

/** A match the day opens with. A team that may be a player short is the second of the two. */
export interface Fixture {
  teams: readonly [Team, Team];
  /** The court it is on; null for whichever is free. */
  court: Court | null;
  /** The other team will get a bye: courts are kept for these before the rest. */
  bye: boolean;
  /** The match is waiting on court for someone who is on their way. */
  waiting: ((c: Court) => void) | null;
  /** What the one on their own does after the bye. */
  alone: ((w: Walker) => void) | null;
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
  clear: [1.3, metres(2.8)],
  lift: [1.15, metres(2.4)],
  drop: [0.9, metres(1)],
  net: [0.7, metres(0.6)],
  smash: [0.36, 0],
  drive: [0.5, metres(0.4)],
  serve: [1.1, metres(2)],
  low: [0.7, metres(0.6)],
};

export interface Player {
  x: number;
  y: number;
  shirt: Outfit;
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
  /** Arms flung out: their opponents haven't come. */
  fedUp: boolean;
  /** Their partner hasn't come, and they don't know why; and making a case to the other side of the net. */
  puzzled: boolean;
  gesturing: boolean;
  team: Team | null;
  mark: Mark | null;
  sad: boolean;
  hopping: boolean;
  hurt: boolean;
  /** How fast they go, next to a player in a rally. */
  pace: number;
  /** Which way to look when not playing; null for across the net. */
  looking: Direction | null;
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
  /** It has gone astray, on to this court. */
  stray: Court | null;
}

export interface Court extends CourtPlace {
  /** "waiting" for opponents who haven't come, then a "bye" from the umpire; "stopped" while something is seen to; the rest is a match. */
  state: "stopped" | "empty" | "arriving" | "serve" | "flight" | "dead" | "handshake" | "waiting" | "bye";
  /** Seconds until the state moves on. */
  timer: number;
  doubles: boolean;
  players: Player[];
  score: Score;
  server: Side;
  flight: Flight | null;
  /** Shots so far in the rally, and the one that will win it. */
  rally: number;
  lasts: number;
  /** At how many points played it hits a shuttle on to the wrong court: what is left of them. */
  strays: number[];
  /** A warm-up court: how long its players have been at it, in seconds. */
  warmedUp: number;
  /** Which of the day's first matches is on it, or on its way there. */
  fixture: Fixture | null;
  /** Seconds of knocking up left before that first match. */
  knockUp: number;
  /** Its umpire is in the chair. */
  umpire: boolean;
  winner: Side | null;
  /** The match ended because someone was hurt. */
  retired: boolean;
  /** What its players do after the match, in place of going to the desk. */
  then: ((winners: Walker[], losers: Walker[]) => void) | null;
  /** Players on their way to it. */
  called: Walker[];
}

/** The side's last point won it the match: 21 with two points clear, or 30. */
export function winsMatch(score: Readonly<Score>, side: Side): boolean {
  const points = score[side];
  return (points >= MATCH_POINTS && points - score[otherSide(side)] >= MATCH_LEAD) || points >= MATCH_CAP;
}

type Stance = Pick<Player, "side" | "slot">;

/** A team, and the one opponent who turned up. */
const SHORT_HANDED: readonly Stance[] = [
  { side: 0, slot: 0 },
  { side: 0, slot: 1 },
  { side: 1, slot: 0 },
];

/** Is a match under way on a court (not a warm-up, a knock-up or a wait)? */
export const isLive = (c: Court): boolean => !c.warmUp && c.players.length > 0 && c.knockUp === 0 && c.state !== "waiting" && c.state !== "bye";

const unlike = (a: Outfit, b: Outfit): boolean => typeof a !== "number" || typeof b !== "number" || toldApart(a, b);

/** Where a player stands between shots, from the court's corner. */
function basePosition(doubles: boolean, p: Stance): Point {
  const towards = p.side ? 1 : -1;
  if (!doubles) return [NET_X + towards * metres(3.2), COURT_MIDDLE];
  // Partners stand one in front of the other, on opposite sides of the middle.
  return [NET_X + towards * metres(p.slot ? 4 : 2), COURT_MIDDLE + (Boolean(p.side) === Boolean(p.slot) ? -1 : 1) * metres(1.2)];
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

/** The last four, by their colours. Third place is shared. */
export interface Podium {
  first: number;
  second: number;
  third: readonly [number, number];
}

/** What is set up for the awards: how much of the mat is down (0 to 1), where the table is, and the line people wait behind. */
export interface PodiumSet {
  laid: number;
  tableAt: Point | null;
  line: boolean;
}

/** What a stage works the hall with. */
export interface Kit {
  random: Random;
  courts: readonly Court[];
  addPlayer: (at: Point, look?: Partial<Walker>) => Walker;
  /** Walks someone straight from point to point, not by the aisles. */
  stroll: (w: Walker, path: readonly Point[], then: (w: Walker) => void) => void;
  /** Deals with someone at the desk, then sends them to a bench: by the court they are booked on, if they are; or does something else with them. */
  register: (w: Walker, then?: (w: Walker) => void) => void;
  /** The court someone's first match is on, if it has one. */
  courtOf: (w: Walker) => Court | undefined;
  /** The matches the day opens with, in the order they are called. */
  book: (fixtures: readonly Fixture[]) => void;
  /** Walks someone by the aisles. */
  walk: (w: Walker, to: Point, then: (w: Walker) => void) => void;
  standUp: (w: Walker) => void;
  /** To a bench, together: any, or one near a court. */
  sit: (who: readonly Walker[], court?: Court) => void;
  /** Someone comes on to a court where their partner is waiting for them, and the match can start. */
  join: (w: Walker, c: Court) => void;
  /** Off court: to the desk, then a bench. */
  rest: (who: readonly Walker[]) => void;
  goHome: (w: Walker) => void;
  /** How many players are expected today, for the counter. */
  expect: (players: number) => void;
  /** The audience: how much of it is here now, then how many seats in a hundred fill (or empty, below zero) each second until it is this full. */
  audience: (now: number, changing?: { perSecond: number; until: number }) => void;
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
  goTogether: (who: readonly Walker[], to: readonly Point[], then: (w: Walker) => void) => void;
  /** Puts two pairs on a court, part-way through their match. */
  startAt: (c: Court, teams: readonly [Team, Team], score: Readonly<Score>) => void;
  /** Two pairs to a court, to knock up and then play from love all. */
  callTo: (c: Court, home: readonly Walker[], away: readonly Walker[]) => void;
  /** Something on the scoreboard for a while; and what stands in place of the counts. */
  say: (text: string, seconds: number) => void;
  caption: (text: string | null) => void;
  /** The audience packs in round the middle of both stands, level with a court: there already, or on their way. */
  crowdToMiddle: (c: Court, already: boolean) => void;
  /** The audience goes home, so many seats in a hundred each second, until it is this full. */
  thinOut: (perSecond: number, until: number) => void;
  /** The hall follows straight on from another stage. */
  following: boolean;
  /** From here on it is the awards. */
  toAwards: () => PodiumSet;
  /** Everyone left in the stands goes home, the last of them setting off after so many seconds. */
  emptyStands: (seconds: number) => void;
  /** The desk packs up: those behind it come round, to leave with the referees. */
  closeDesk: () => Walker[];
  /** This part of the tournament is over. */
  finish: () => void;
  /** Is anybody still in the hall? */
  anyoneLeft: () => boolean;
  /** Offers to skip ahead: whoever shows the hall does it when the picture has faded out. */
  offerSkip: (skip: () => void) => void;
  /** Puts a match at a score, everyone in place for the next serve. */
  putAt: (c: Court, score: Readonly<Score>, server: Side) => void;
  /** Who won, from the finals; or for the awards. */
  podium: Podium;
  won: (podium: Podium) => void;
}

export interface Hall {
  readonly stage: Stage;
  readonly courts: readonly Court[];
  readonly walkers: readonly Walker[];
  readonly seats: readonly Seat[];
  readonly crowd: readonly Spectator[];
  /** Those on their way to a seat or out. */
  readonly onTheMove: ReadonlySet<Spectator>;
  /** Who has sat down or got up since this was last asked. */
  takeMoves: () => Spectator[];
  /** How many have registered, of how many expected (null when nobody is counting). */
  readonly registered: number;
  readonly expected: number | null;
  /** Matches the day opens with that haven't been called yet. */
  readonly fixtures: readonly Fixture[];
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
  /** The match everyone is watching, at twenty all and after. */
  readonly nailBiter: Court | null;
  /** What stands in place of the counts. */
  readonly caption: string | null;
  /** Skips ahead, if there is something to skip: meant for when the picture has faded out. */
  readonly skip: (() => void) | null;
  /** The last four: as they were given, or as the finals have turned out. */
  readonly podium: Podium;
  readonly podiumSet: Readonly<PodiumSet>;
  /** This part of the tournament is over, and the next can begin. */
  readonly over: boolean;
  step: (dt: number) => void;
}

/** The four pairs in the finals, and how it turns out if nobody has watched. */
export const LAST_FOUR: Podium = { first: 9, second: 13, third: [1, 3] };

export function createHall(seed: number, opening: Stage, lastFour: Podium = LAST_FOUR, following = false): Hall {
  /** The finals turn into the awards. */
  let stage = opening;
  const random = seededRandom(seed);
  const walkers: Walker[] = [];
  const seats = createSeats();
  const cheers: { court: Court; t: number; share: number }[] = [];
  const fixtures: Fixture[] = [];
  const timers: { left: number; run: () => void }[] = [];
  const calling: { court: Court | null; left: number } = { court: null, left: 0 };
  let time = 0;
  let clock = OPENING_MINUTE[stage];
  let open = true;
  let playing = stage === "tournament" || stage === "finals";
  let sign: string | null = null;
  let registered = 0;
  let expected: number | null = null;
  /** Something to say on the scoreboard for a moment. */
  const notice = { text: "", left: 0 };
  let nextArrival = 2;
  let nextCourier = 3;
  let nextWave = 2;
  /** How far round the stands the wave is; null between waves. */
  let wave: number | null = null;
  let lastWave: number | null = null;
  let caption: string | null = null;
  let skip: (() => void) | null = null;
  let podium = lastFour;
  let finished = false;
  const podiumSet: PodiumSet = { laid: 0, tableAt: null, line: false };
  /** Seconds since play began. */
  let playedFor = 0;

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
    lasts: 1,
    strays: [],
    warmedUp: 0,
    fixture: null,
    knockUp: 0,
    umpire: !place.warmUp && stage === "tournament",
    winner: null,
    retired: false,
    then: null,
    called: [],
  }));

  /* people on their feet */

  function addWalker(who: Pick<Walker, "kind" | "x" | "y" | "shirt"> & Partial<Walker>): Walker {
    const w: Walker = {
      speed: 26,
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
      pressing: null,
      patience: 0,
      prize: null,
      cup: false,
      giving: 0,
      tube: false,
      team: null,
      mark: null,
      sad: false,
      hopping: false,
      cheering: false,
      hurt: false,
      box: false,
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

  /** Sends people off together, by the same way, a step apart: whoever is ahead lets the other catch up. */
  function goTogether(who: readonly Walker[], to: readonly Point[], then: (w: Walker) => void): void {
    const ways = routesTogether(who.map((w): Point => [w.x, w.y]), to);
    const pace = Math.min(...who.map((w) => w.speed));
    const waits = ways.map(() => 0);
    if (who.length === 2) {
      // Their ways come together at some corner, and part again near the end: first past it is the one with further to go.
      const whole = ways.map((way, k): Point[] => [[who[k]!.x, who[k]!.y], ...way]);
      const meeting = whole
        .flat()
        .flatMap((p) => {
          const [one, two] = whole.map((way) => distanceTo(way, p)) as [number | null, number | null];
          return one === null || two === null ? [] : [[one, two]];
        })
        .reduce((best, at) => (Math.min(...at) > Math.min(...best) ? at : best), [0, 0]);
      const parts = whole.map((way, k) => ({ before: meeting[k]!, after: lengthOf(way) - meeting[k]! })) as [{ before: number; after: number }, { before: number; after: number }];
      const lead = Math.abs(parts[0].after - parts[1].after) > 1 ? Number(parts[1].after > parts[0].after) : Number(parts[1].before < parts[0].before);
      const gap = parts[1 - lead]!.before - parts[lead]!.before - STEP_APART;
      waits[lead] = clamp(gap / pace, 0, LET_CATCH_UP);
      waits[1 - lead] = Math.max(0, -gap / pace);
    }
    who.forEach((w, k) => {
      w.speed = pace;
      w.wait = waits[k]!;
      stroll(w, ways[k]!, then);
    });
  }

  /** Does something once, when the last of them has got there. */
  function whenAll(who: readonly Walker[], run: () => void): () => void {
    let left = who.length;
    return () => {
      if (--left === 0) run();
    };
  }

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

  /** Where the other one of a pair is sitting, or on their way to. */
  const partnerSeat = (w: Walker): Seat | null => (w.team ? (walkers.find((o) => o !== w && o.team === w.team && o.seat)?.seat ?? null) : null);
  const nextTo =
    (seat: Seat) =>
    (free: readonly Seat[]): Seat => {
      const far = (s: Seat) => Math.abs(s.x - seat.x) * 3 + Math.abs(s.y - seat.y);
      return free.reduce((best, s) => (far(s) < far(best) ? s : best));
    };

  /** A colour for a pair or a singles player: one that the fewest of those here are wearing, and not like one they are about to play. */
  function newColour(against: Outfit | null = null): number {
    const worn = Array<number>(TEAM_COLOURS).fill(0);
    for (const { shirt } of [...walkers, ...courts.flatMap((c) => c.players)]) if (typeof shirt === "number") worn[shirt]!++;
    const able = worn.flatMap((_, k) => (typeof against !== "number" || toldApart(k, against) ? [k] : []));
    const least = Math.min(...able.map((k) => worn[k]!));
    return random.pick(able.filter((k) => worn[k] === least));
  }

  /** A seat for the first of a pair: one with room beside it. */
  const withRoom = (free: readonly Seat[]): readonly Seat[] => {
    const roomy = free.filter((s) => free.some((o) => o.x === s.x && Math.abs(o.y - s.y) <= SEAT_GAP && o !== s));
    return roomy.length > 0 ? roomy : free;
  };

  /** Finds people seats: any, or the nearest free to a court. A pair sits side by side, and keeps a place for a partner on their way. False when the benches are full. */
  function findSeats(who: readonly Walker[], court?: Court): boolean {
    const from = (s: Seat) => Math.abs(s.x - court!.x - NET_X) + Math.abs(s.y - court!.y - COURT_MIDDLE);
    const anywhere = (free: readonly Seat[]) => (court ? free.reduce((best, s) => (from(s) < from(best) ? s : best)) : random.pick(free));
    for (const w of who) {
      // Kept for them already.
      if (w.seat) continue;
      const partner = partnerSeat(w);
      if (!takeSeat(seats, w, partner ? nextTo(partner) : w.team ? (free) => anywhere(withRoom(free)) : anywhere)) return false;
    }
    const [w] = who;
    const coming = w?.team && who.length === 1 ? walkers.find((o) => o !== w && o.team === w.team && !o.seat && !o.gone) : undefined;
    if (coming) takeSeat(seats, coming, nextTo(w!.seat!));
    return true;
  }

  /** Sends people to a bench, together. */
  function seatPlayers(who: readonly Walker[], court?: Court): void {
    if (!findSeats(who, court)) {
      for (const w of who) standUp(w);
      goTogether(who, who.map(() => DOOR), leaveHall);
      return;
    }
    const seated = whenAll(who, () => {
      if (!who[0]!.resting) return;
      // A breather, then home.
      after(random.between(6, 12), () => {
        who.forEach(standUp);
        goTogether(who, who.map(() => DOOR), leaveHall);
      });
    });
    goTogether(who, who.map((w): Point => [w.seat!.x, w.seat!.y]), (w) => {
      w.sitting = true;
      w.since = time;
      w.dir = w.seat!.dir;
      seated();
    });
  }

  const addPlayer = (at: Point, look: Partial<Walker> = {}) => addWalker({ kind: "player", shirt: look.shirt ?? newColour(), x: at[0], y: at[1], ...look });
  const atCounter = (): Point => [random.between(DESK.x + 4, DESK.x + DESK.w - 4), COUNTER_Y];
  /** Places at the counter next to each other. */
  function sideBySide(who: readonly Walker[]): Point[] {
    const x = random.between(DESK.x + 4, DESK.x + DESK.w - 13);
    return who.map((_, k) => [x + k * 9, COUNTER_Y]);
  }
  const courtOf = (w: Walker) => fixtures.find((f) => f.teams.includes(w.team!))?.court ?? undefined;

  function register(w: Walker, then?: (w: Walker) => void): void {
    w.dir = 3;
    w.pressing = null;
    w.registered = true;
    registered++;
    w.wait = 0.4;
    w.then = (done) => {
      done.speed = 38;
      if (then) then(done);
      else seatPlayers([done], courtOf(done));
    };
  }

  /** Someone to play singles, or a pair, one a step behind the other. */
  function newArrival(): void {
    const shirt = newColour();
    const team: Team | null = random.next() < PAIRS ? { shirt, missing: null } : null;
    const y = random.between(ENTRANCE.top + 4, ENTRANCE.bottom - 12);
    const who = Array.from({ length: team ? 2 : 1 }, (_, k) => addPlayer([DOOR[0] - k * 6, y + k * 8], { shirt, team }));
    // Whoever is in front goes to the place further along.
    const to = sideBySide(who).reverse();
    const dealtWith = whenAll(who, () => seatPlayers(who));
    const there = whenAll(who, () => {
      for (const w of who) {
        w.wait = 0.9;
        w.then = (done) => register(done, dealtWith);
      }
    });
    who.forEach((w, k) =>
      stroll(w, [to[k]!], (arrived) => {
        arrived.dir = 3;
        there();
      }),
    );
  }

  function roam(w: Walker): void {
    const court = random.pick(courts);
    const x = court.x + random.between(5, COURT_LENGTH - 5);
    go(w, [x, random.next() < 0.5 ? court.y - 4 : court.y + COURT_WIDTH + 4], (there) => {
      there.wait = random.between(1.5, 4);
      there.then = roam;
    });
  }

  function sendCourier(): void {
    const court = random.pick(courts);
    const w = addWalker({ kind: "volunteer", x: DESK.x + DESK.w / 2, y: COUNTER_Y, shirt: "knockout", tube: true, speed: 30 });
    go(w, [court.x + NET_X, court.y + COURT_WIDTH + 4], (there) => {
      there.tube = false;
      there.wait = 0.8;
      there.then = () => go(there, atCounter(), leaveHall);
    });
  }

  /* rallies */

  function placeForServe(c: Court): void {
    // From the right-hand box on an even score, the left on an odd one, and the receiver is in the box diagonally
    // opposite: on the same hand, facing the other way. A partner keeps to the other half, further back.
    const even = c.score[c.server] % 2 === 0;
    for (const p of c.players) {
      const behind = c.doubles && p.slot === 1;
      const lower = ((p.side === 0) === even) !== behind;
      p.toX = NET_X + (p.side ? 1 : -1) * metres(behind ? 4.6 : p.side === c.server ? 2.4 : 2.7);
      p.toY = COURT_MIDDLE + metres(lower ? 1.5 : -1.5);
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
    c.strays = c.warmUp ? [] : [random.whole(5, 9), random.whole(13, 17)];
    placeForServe(c);
  }

  function hit(c: Court, hitter: Player, shot: Shot): void {
    const away = hitter.side ? -1 : 1;
    const [near, far] = [5, COURT_WIDTH - 6];
    const depth: readonly [number, number] =
      shot === "clear" || shot === "lift" || shot === "serve" ? [5.2, 6.2] : shot === "low" ? [2.2, 3] : shot === "drop" || shot === "net" ? [0.8, 2] : [2.4, 4.4];
    const serve = shot === "serve" || shot === "low";
    if (serve) c.lasts = rallyLength(c);
    const wins = c.rally + 1 >= c.lasts;
    const [seconds, height] = SHOTS[shot];
    /** Somewhere for it to land: in the box diagonally opposite for a serve. */
    const aim = (): [number, number] => {
      const even = c.score[c.server] % 2 === 0;
      const toY = !serve ? random.between(near, far) : (hitter.side === 1) === even ? random.between(COURT_MIDDLE + 3, far) : random.between(near, COURT_MIDDLE - 1);
      return [NET_X + away * metres(random.between(depth[0], depth[1])), toY];
    };
    const distanceTo = (p: Player, [x, y]: readonly [number, number]) => Math.hypot(p.x - c.x - x, p.y - c.y - y);
    const others = c.players.filter((p) => p.side !== hitter.side && (!serve || p.slot === 0));
    const nearestTo = (at: readonly [number, number]) => others.reduce((a, b) => (distanceTo(a, at) < distanceTo(b, at) ? a : b));
    let at = aim();
    if (wins) {
      // Well away from everyone; or now and then it goes wide.
      for (let k = 0; k < 5; k++) {
        const next = aim();
        if (distanceTo(nearestTo(next), next) > distanceTo(nearestTo(at), at)) at = next;
      }
      if (!serve && random.next() < 0.25) at[1] = random.next() < 0.5 ? -2 : COURT_WIDTH + 2;
    }
    const receiver = nearestTo(at);
    if (!wins) {
      // It comes back, so it has to be somewhere they can get to.
      const reach = PLAYER_SPEED * seconds * 0.95;
      const short = reach / Math.max(reach, distanceTo(receiver, at));
      at = [lerp(receiver.x - c.x, at[0], short), lerp(receiver.y - c.y, at[1], short)];
    }
    const [toX, toY] = at;
    const duration = seconds * random.between(0.95, 1.08);
    const reached = !wins;
    c.flight = { fromX: hitter.x - c.x + (hitter.side ? -3 : 3), fromY: hitter.y - c.y + 2, toX, toY, t: 0, duration, height, shot, receiver, hitter, reached, stray: null };
    const astray = serve ? null : moments.astray(c);
    if (astray) {
      // Off the frame of the racket, and away on to the next court: just inside its nearer line.
      const down = astray.y > c.y;
      const across = random.pick([random.between(14, NET_X - 16), random.between(NET_X + 16, COURT_LENGTH - 14)]);
      Object.assign(c.flight, { toX: across, toY: astray.y - c.y + (down ? 9 : COURT_WIDTH - 9), duration: 1.5, height: metres(2.8), shot: "lift", reached: false, stray: astray });
      hitter.swinging = 0.25;
      c.rally++;
      return;
    }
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

  /** How many shots the next rally has: one in four is over in three or fewer, as many again in seven or fewer, and the rest are longer. */
  function rallyLength(c: Court): number {
    // Nobody is out to win a warm-up.
    if (c.warmUp || c.knockUp > 0) return random.whole(7, 18);
    const kind = random.next();
    return kind < 0.25 ? random.whole(1, 3) : kind < 0.5 ? random.whole(4, 7) : random.whole(8, 15);
  }

  function chooseShot(c: Court, p: Player): Shot {
    // The one that wins it.
    if (c.rally + 1 >= c.lasts) return random.pick(Math.abs(p.x - c.x - NET_X) < metres(2.4) ? (["net", "smash", "drive"] as const) : (["smash", "smash", "drop", "drive"] as const));
    const fromNet = Math.abs(p.x - c.x - NET_X);
    if (random.next() < 0.12) return "smash";
    if (fromNet < metres(2.4)) return random.next() < 0.45 ? "net" : "lift";
    if (fromNet > metres(4)) return random.pick(["clear", "drop", "smash", "clear", "drop", "drive"] as const);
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
    cheers.push({ court: c, t: 0, share: moments.nailBiter === c || stage === "finals" ? 0.75 : 0.3 });
    if (winsMatch(c.score, side)) c.winner = side;
  }

  function stepPlay(c: Court, dt: number): void {
    for (const p of c.players) {
      const dx = c.x + p.toX - p.x;
      const dy = c.y + p.toY - p.y;
      const distance = Math.hypot(dx, dy);
      const stride = Math.min(distance, PLAYER_SPEED * p.pace * dt);
      if (distance > 0.01) {
        p.x += (dx / distance) * stride;
        p.y += (dy / distance) * stride;
      }
      p.moving = distance > 0.6;
      if (p.moving) p.step += dt * 16;
      p.dir = p.looking ?? (p.side ? 2 : 0);
      if (p.swinging > 0) p.swinging -= dt;
      p.swing = p.swinging > 0 ? lerp(1, -1, p.swinging / 0.25) : 0;
    }
    if (c.state === "serve") {
      c.timer -= dt;
      const server = c.players.find((p) => p.side === c.server && (!c.doubles || p.slot === 0));
      // Not before both are in their boxes.
      const set = c.players.every((p) => p.slot === 1 || Math.hypot(c.x + p.toX - p.x, c.y + p.toY - p.y) < 1);
      if (c.timer <= 0 && server && set) {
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
          if (f.stray) {
            moments.landed(c, f);
            return;
          }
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

  /** Play goes on, the last point played again. */
  function resume(c: Court): void {
    for (const p of c.players) Object.assign(p, { mark: null, sad: false, fedUp: false, hopping: false, gesturing: false, hurt: false, pace: 1, looking: null });
    c.state = "serve";
    c.timer = 1.2;
    c.flight = null;
    c.rally = 0;
    placeForServe(c);
  }

  /** A moment for the winners to jump about and the losers to take it in. Hands shaken at the net; then the score goes to the desk, the winners back to the benches, and the losers too for a breather before they go home. */
  function endMatch(c: Court, winner: Side): void {
    c.winner = null;
    c.state = "handshake";
    c.flight = null;
    for (const p of c.players) {
      p.pace = 1;
      p.looking = null;
      p.hopping = p.side === winner;
      p.sad = !p.hopping;
      // Partners who have won meet for a high five.
      const [x, y] = basePosition(c.doubles, p);
      [p.toX, p.toY] = c.doubles && p.hopping ? [NET_X + (p.side ? 1 : -1) * metres(3), COURT_MIDDLE + (p.slot ? 4 : -4)] : p.hopping ? [x, y] : [p.x - c.x, p.y - c.y];
      if (c.doubles && p.hopping) p.looking = p.slot ? 3 : 1;
    }
    after(2.2, () => {
      for (const p of c.players) {
        p.hopping = false;
        p.looking = null;
        // Someone who is hurt stays where they are.
        if (p.hurt) continue;
        p.toX = NET_X + (p.side ? 3 : -3);
        p.toY = COURT_MIDDLE - 3 + p.slot * 7;
      }
    });
    after(4.4, () => leaveCourt(c, winner));
  }

  /** To the desk with the score, then to a bench. */
  function rest(who: readonly Walker[]): void {
    const there = whenAll(who, () => {
      for (const w of who) w.wait = 1.2;
      who[0]!.then = () => seatPlayers(who);
    });
    goTogether(who, sideBySide(who), (w) => {
      w.dir = 3;
      there();
    });
  }

  /** The score goes to the desk, and the court is free for the next. Nobody is out after one of the day's first matches. */
  function leaveCourt(c: Court, winner: Side): void {
    const { fixture } = c;
    const off = c.players.map((p) => {
      const w = addPlayer([p.x, p.y], { shirt: p.shirt, registered: true, resting: !fixture && !c.then && p.side !== winner, team: p.team });
      if (p.hurt) Object.assign(w, { hurt: true, sad: true, speed: 13 });
      return w;
    });
    const { then } = c;
    c.then = null;
    if (then) then(off.filter((_, k) => c.players[k]!.side === winner), off.filter((_, k) => c.players[k]!.side !== winner));
    else for (const side of [0, 1] as const) {
      const who = off.filter((_, k) => c.players[k]!.side === side);
      if (who.length === 0) continue;
      if (fixture?.bye && fixture.alone && side === 1) fixture.alone(who[0]!);
      else rest(who);
    }
    c.fixture = null;
    c.retired = false;
    c.players = [];
    c.state = "empty";
    c.timer = random.between(1.5, 3.5);
    board.shift();
    board.push(newLine());
  }

  /** Sends players to a court, a step apart so they don't walk as one. */
  function send(c: Court, players: readonly Walker[], doubles = players.length === 4, stances: readonly Stance[] = players.map((_, k) => stanceOf(k))): void {
    c.state = "arriving";
    c.called = [...players];
    const at = players.map((_, k): Point => {
      const [x, y] = basePosition(doubles, stances[k]!);
      return [c.x + x, c.y + y];
    });
    for (const side of [0, 1] as const) {
      const own = players.flatMap((w, k) => (stances[k]!.side === side ? [k] : []));
      for (const k of own) players[k]!.arrived = false;
      goTogether(
        own.map((k) => players[k]!),
        own.map((k) => at[k]!),
        (there) => {
          there.arrived = true;
        },
      );
    }
  }

  /** Gets someone up from their bench. */
  function standUp(w: Walker): void {
    if (w.seat) w.seat.who = null;
    w.seat = null;
    w.sitting = false;
  }

  /** Are both its teams on the benches, as many of them as are coming, with nothing to play before it? */
  function ready(f: Fixture): boolean {
    return f.teams.every((team) => {
      if (fixtures.find((other) => other.teams.includes(team)) !== f || (team.missing === "late" && !f.bye)) return false;
      return walkers.filter((w) => w.team === team && w.sitting).length === (team.missing ? 1 : 2);
    });
  }

  /** The next of the day's first matches for a court; undefined when none can start there yet. */
  function nextFixture(c: Court): Fixture | undefined {
    if (c.warmUp) {
      // Once the byes are over, a match with no court free for it warms up meanwhile.
      return fixtures.some((f) => f.bye || f.court) || courts.some((m) => !m.warmUp && m.state === "empty") ? undefined : fixtures.find(ready);
    }
    const own = fixtures.find((f) => f.court === c);
    if (own) return ready(own) ? own : undefined;
    const free = courts.filter((m) => !m.warmUp && m.state === "empty" && !fixtures.some((f) => f.court === m)).length;
    const byes = fixtures.filter((f) => f.bye && !f.court).length;
    return fixtures.find((f) => !f.court && (f.bye || free > byes) && ready(f));
  }

  /** Calls one of the day's first matches from the benches: four players, or a team and the one opponent whose partner hasn't come. */
  function callFixture(c: Court, f: Fixture): void {
    fixtures.splice(fixtures.indexOf(f), 1);
    c.fixture = f;
    const [home, away] = f.teams.map((team) => walkers.filter((w) => w.team === team && w.sitting)) as [Walker[], Walker[]];
    [...home, ...away].forEach(standUp);
    if (away.length < 2) send(c, [...home, ...away], true, SHORT_HANDED);
    else {
      send(c, [home[0]!, away[0]!, home[1]!, away[1]!]);
      if (!c.warmUp) c.knockUp = random.between(4, 6);
    }
  }

  /** Calls whoever has waited longest on the benches to a court: two singles players, or two pairs; false when there aren't two of either. */
  function callFromBenches(c: Court): boolean {
    const booked = new Set(fixtures.flatMap((f) => f.teams));
    const seated = seats.flatMap((s) => (s.who?.sitting && !s.who.resting && !courts.some((m) => m.called.includes(s.who!)) && !(s.who.team && booked.has(s.who.team)) ? [s.who] : [])).sort((a, b) => a.since - b.since);
    // A pair has waited since the second of them sat down.
    const pairs = seated.flatMap((w, k) => {
      const first = w.team ? seated.slice(0, k).find((o) => o.team === w.team) : undefined;
      return first ? [[first, w]] : [];
    });
    const singles = seated.filter((w) => !w.team).map((w) => [w]);
    const kinds = [singles, pairs].filter((units) => units.length >= 2).sort((a, b) => a[0]!.at(-1)!.since - b[0]!.at(-1)!.since);
    const units = kinds[0];
    if (!units) return false;
    const home = units[0]!;
    // Against the next in turn whose colour isn't much like theirs.
    const away = units.slice(1).find((unit) => unlike(unit[0]!.shirt, home[0]!.shirt)) ?? units[1]!;
    const called = home.flatMap((w, k) => [w, away[k]!]);
    called.forEach(standUp);
    send(c, called);
    return true;
  }

  /** Calls the players who have warmed up longest to a match; false when nobody is ready. */
  function callMatch(c: Court): boolean {
    const ready = courts.filter((w) => w.warmUp && w.players.length > 0 && w.state !== "stopped" && w.warmedUp >= WARM_UP_LEAST);
    if (ready.length === 0) return false;
    const from = ready.reduce((a, b) => (b.warmedUp > a.warmedUp ? b : a));
    const called = from.players.map((p) => addPlayer([p.x, p.y], { shirt: p.shirt, registered: true, team: p.team }));
    c.fixture = from.fixture;
    from.fixture = null;
    from.players = [];
    from.flight = null;
    from.state = "empty";
    from.timer = random.between(1, 2);
    send(c, called);
    announce(c);
    moments.called(c);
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
    const next = nextFixture(c);
    if (next) {
      callFixture(c, next);
      if (!c.warmUp) announce(c);
      return true;
    }
    // The byes, and the matches with a court of their own, come before anyone warms up for a later one.
    if (c.warmUp) return !fixtures.some((f) => f.bye || f.court) && callFromBenches(c);
    return callMatch(c);
  }

  /** A team on court whose opponents are one short. */
  function awaitOpponents(c: Court, players: Player[]): void {
    players.forEach((p, k) => {
      Object.assign(p, SHORT_HANDED[k]);
      [p.toX, p.toY] = basePosition(true, p);
    });
    c.doubles = true;
    c.players = players;
    c.state = "waiting";
    c.timer = random.between(12.5, 14);
    c.fixture?.waiting?.(c);
  }

  /** The one everybody has been waiting for runs on: the two are four, and they knock up. */
  function join(w: Walker, c: Court): void {
    const stance: Stance = { side: 1, slot: 1 };
    const [x, y] = basePosition(true, stance);
    go(w, [c.x + x, c.y + y], () => {
      w.gone = true;
      if (w.team) w.team.missing = null;
      const players = [...c.players, { ...newPlayer(3, w.shirt, w.step, w.x, w.y), ...stance, team: w.team }];
      for (const p of players) Object.assign(p, { puzzled: false, gesturing: false, fedUp: false, mark: p.side === 1 ? "!" : null });
      startMatch(c, players, [0, 0]);
      c.knockUp = random.between(4, 6);
      after(1.6, () => {
        for (const p of players) if (p.mark === "!") p.mark = null;
      });
    });
  }

  /** The team waits, paces about, looks over at the desk and loses patience, while the one on their own stays by the net trying to explain; then the umpire gives the team a bye, and it goes through. */
  function stepWait(c: Court, dt: number): void {
    c.timer -= dt;
    stepPlay(c, dt * 0.7);
    if (c.state === "waiting") {
      const impatient = c.timer < 10.5;
      c.players.forEach((p, k) => {
        if (p.side === 1) {
          // Up at the net, level with whichever of them is nearer.
          const other = c.players.filter((o) => o.side === 0).reduce((a, b) => (Math.abs(a.x - p.x) < Math.abs(b.x - p.x) ? a : b));
          p.toX = NET_X + 6;
          p.toY = clamp(other.y - c.y, 9, COURT_WIDTH - 9);
          p.puzzled = true;
          if (p.moving) return;
          // Now making their case, now a look back for their partner.
          const turn = (time + c.n) % 4;
          p.dir = turn > 3 ? 3 : 2;
          p.gesturing = turn < 3 && Math.sin(time * 6) > 0;
          return;
        }
        if (!p.moving) {
          p.dir = impatient && Math.sin(time * 1.3 + k * 2) > 0 ? 3 : 0;
          if (impatient && random.next() < dt * 0.9) [p.toX, p.toY] = [random.between(10, NET_X - 6), p.slot ? random.between(COURT_MIDDLE + 5, COURT_WIDTH - 6) : random.between(5, COURT_MIDDLE - 5)];
        }
        p.fedUp = impatient && !p.moving && Math.sin(time * 5 + k * 1.7) > 0.1;
      });
      // No bye for those whose opponent is on the way.
      if (c.timer > 0 || !c.fixture?.bye) return;
      c.state = "bye";
      c.timer = 3;
      notice.text = `COURT ${c.n}  BYE`;
      notice.left = 4;
      for (const p of c.players) {
        p.fedUp = false;
        p.gesturing = false;
        // It has sunk in.
        if (p.puzzled && p.team?.missing === "never" && !fixtures.some((f) => f.teams.includes(p.team!))) {
          p.puzzled = false;
          p.sad = true;
          p.mark = "...";
        }
        [p.toX, p.toY] = basePosition(true, p);
      }
      return;
    }
    if (c.timer > 0) return;
    leaveCourt(c, 0);
  }

  function stepCourt(c: Court, dt: number): void {
    if (c.state === "empty") {
      c.timer -= dt;
      if (c.timer <= 0 && open && !fill(c)) c.timer = 0.5;
    } else if (c.state === "arriving" && c.called.every((w) => w.arrived)) {
      const players = c.called.map((w, k) => {
        w.gone = true;
        return { ...newPlayer(k, w.shirt, 0, w.x, w.y), team: w.team };
      });
      c.called = [];
      c.warmedUp = 0;
      if (players.length === 3) awaitOpponents(c, players);
      else startMatch(c, players, [0, 0]);
    }
    if (c.state === "waiting" || c.state === "bye") {
      stepWait(c, dt);
      return;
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
        const near = (p.state === "in" || (p.state === "front" && p.way.length === 0)) && p.face === (cheer.court.col === 0 ? 0 : 2) && Math.abs(p.y - cheer.court.y - COURT_MIDDLE) < 46;
        if (near && random.next() < cheer.share) rise(p, random.between(0.4, 0.9));
      }
    }
    for (let i = cheers.length - 1; i >= 0; i--) if (cheers[i]!.t > 1) cheers.splice(i, 1);
    for (const p of standing) {
      p.up -= dt;
      if (p.up <= 0) standing.delete(p);
    }
    // A wave every few seconds: down the left stand, up the right, and everyone settles again.
    nextWave -= dt;
    if (nextWave <= 0) {
      nextWave += random.between(6, 8);
      wave = 0;
      lastWave = time;
    }
    if (wave === null) return;
    wave += dt * WAVE_SPEED;
    // They are in order round the stands: from the first the wave has reached to the last.
    let [from, to] = [0, round.length];
    while (from < to) {
      const middle = (from + to) >> 1;
      if (round[middle]!.turn < wave - WAVE_REACH) from = middle + 1;
      else to = middle;
    }
    for (let i = from; i < round.length && round[i]!.turn < wave + WAVE_REACH; i++) if (round[i]!.state === "in") rise(round[i]!, Math.max(round[i]!.up, WAVE_UP));
    if (wave > round.at(-1)!.turn + WAVE_REACH) wave = null;
  }

  function rise(p: Spectator, seconds: number): void {
    p.up = seconds;
    standing.add(p);
  }

  function applaud(share: number): void {
    for (const p of crowd) if ((p.state === "in" || (p.state === "front" && p.way.length === 0)) && random.next() < share) rise(p, random.between(0.4, 1.2));
  }

  /* the audience coming and going: in this order, so that it fills evenly, and the last in are the first to leave */

  /** The whole way from the back of the stand: down the stairway, then along the row. */
  const walkTo = (p: Spectator) => Math.abs(alongRow(p)) + Math.max(12, BACK_OF_STAND - p.depth);

  /** On the way to the front, or back: along their row, by the stairway, and along another. */
  function stepToFront(p: Spectator, dt: number): void {
    let stride = p.speed * HURRY * dt;
    while (p.way.length > 0 && stride > 0) {
      const [x, y] = p.way[0]!;
      const left = Math.hypot(x - p.at![0], y - p.at![1]);
      if (left <= stride) {
        p.at = [x, y];
        p.way.shift();
        stride -= left;
      } else {
        p.at = [p.at![0] + ((x - p.at![0]) / left) * stride, p.at![1] + ((y - p.at![1]) / left) * stride];
        stride = 0;
      }
    }
    if (p.way.length > 0) return;
    if (p.leaving) {
      p.at = null;
      p.leaving = false;
      p.state = "out";
      onTheMove.delete(p);
      return;
    }
    if (!p.returning) return;
    p.at = null;
    p.returning = false;
    p.state = "in";
    p.up = 0;
    moves.push(p);
    onTheMove.delete(p);
  }

  /** A close finish on a court: those further back beside it come down and fill the front rows, the stairs too. */
  function crowdToFront(c: Court): void {
    const face = c.col === 0 ? 0 : 2;
    const [top, bottom] = [c.cellY - 5, c.cellY + CELL_H + 5];
    const beside = (y: number) => y >= top && y <= bottom;
    const free: { depth: number; y: number }[] = [
      ...spareSeats.filter((s) => s.face === face && s.row < FRONT_ROWS && beside(s.y)),
      ...stairsBeside(top, bottom).flatMap((stair) => Array.from({ length: FRONT_ROWS }, (_, row) => ({ depth: (row + 0.5) * STAND_ROW, y: stairHeight(stair) }))),
    ].sort((a, b) => a.depth - b.depth);
    const behind = crowd.filter((p) => p.state === "in" && p.face === face && p.row >= FRONT_ROWS && beside(p.y) && !inEntrance(p.x, p.y)).sort((a, b) => a.row - b.row);
    free.slice(0, behind.length).forEach((place, k) => {
      const p = behind[k]!;
      const stairs = stairHeight(p.stair);
      const x = standX(face, place.depth);
      moves.push(p);
      standing.delete(p);
      onTheMove.add(p);
      Object.assign(p, { state: "front", up: 0, at: [p.x, p.y], returning: false, way: [[p.x, stairs], [x, stairs], [x, place.y]] });
    });
  }

  /** For the finals: people from the ends of both stands, as far back as can be seen, pack in round the middle, level with a court, the stairs too. */
  function crowdToMiddle(c: Court, already: boolean): void {
    const middle = c.y + COURT_MIDDLE;
    const near = (depth: number, y: number) => Math.hypot(depth / MIDDLE_ROUND.deep, (y - middle) / MIDDLE_ROUND.along) < 1;
    for (const face of [0, 2] as const) {
      const places = [
        ...spareSeats.filter((s) => s.face === face).map(({ depth, y, stair }) => ({ depth, y, stair })),
        ...stairsBeside(middle - MIDDLE_ROUND.along, middle + MIDDLE_ROUND.along).flatMap((stair) => Array.from({ length: STAND_ROWS }, (_, row) => ({ depth: (row + 0.5) * STAND_ROW, y: stairHeight(stair), stair }))),
      ].filter((s) => near(s.depth, s.y));
      // Those beyond the way in would have to cross it.
      const coming = crowd
        .filter((p) => p.state === "in" && p.face === face && p.row < ROWS_SEEN && !near(p.depth, p.y) && (face !== 0 || p.y > ENTRANCE.bottom))
        // Mostly those with the worst view, from the far ends.
        .map((p) => ({ p, worst: Math.abs(p.y - middle) * random.between(0.6, 1) }))
        .sort((a, b) => b.worst - a.worst)
        .slice(0, places.length)
        .map(({ p }) => p);
      // Everyone keeps their order along the stand, so nobody crosses anybody.
      places.sort((a, b) => a.y - b.y || a.depth - b.depth);
      coming.sort((a, b) => a.y - b.y || a.depth - b.depth);
      coming.forEach((p, k) => {
        const place = places[Math.floor((k * places.length) / coming.length)]!;
        const x = standX(face, place.depth);
        const stairs = stairHeight(place.stair);
        moves.push(p);
        standing.delete(p);
        onTheMove.add(p);
        Object.assign(p, { state: "front", up: 0, returning: false, at: already ? [x, place.y] : [p.x, p.y], way: already ? [] : [[p.x, stairs], [x, stairs], [x, place.y]] });
      });
    }
  }

  /** And back to their own seats. */
  function crowdBack(): void {
    for (const p of onTheMove) {
      if (p.state !== "front" || p.returning) continue;
      const stairs = stairHeight(p.stair);
      p.returning = true;
      p.up = 0;
      p.way = [[p.at![0], stairs], [p.x, stairs], [p.x, p.y]];
    }
  }

  function stepAudience(dt: number): void {
    if (audience.rate !== 0) {
      audience.due += (Math.abs(audience.rate) / 100) * crowd.length * dt;
      for (; audience.due >= 1; audience.due--) {
        const share = audience.here / crowd.length;
        if (audience.rate > 0 ? share >= audience.until : share <= audience.until) {
          audience.rate = 0;
          audience.due = 0;
          break;
        }
        if (audience.rate > 0) {
          const p = crowd[audience.here++]!;
          p.state = "coming";
          p.away = walkTo(p);
          onTheMove.add(p);
        } else {
          const p = crowd[--audience.here]!;
          if (p.state === "front") {
            // Straight out from where they are: by the nearest stairway, to the back.
            const stairs = stairsBeside(ENTRANCE.bottom, BOTTOM_WALL).map(stairHeight).reduce((a, b) => (Math.abs(a - p.at![1]) < Math.abs(b - p.at![1]) ? a : b));
            p.leaving = true;
            p.up = 0;
            standing.delete(p);
            p.way = [[p.at![0], stairs], [standX(p.face, BACK_OF_STAND), stairs]];
            continue;
          }
          if (p.state === "in") moves.push(p);
          p.state = "going";
          p.up = 0;
          standing.delete(p);
          onTheMove.add(p);
        }
      }
    }
    for (const p of onTheMove) {
      if (p.state === "front") {
        stepToFront(p, dt);
        continue;
      }
      p.away += (p.state === "coming" ? -1 : 1) * p.speed * dt;
      if (p.state === "coming" && p.away <= 0) {
        p.state = "in";
        p.away = 0;
        moves.push(p);
        onTheMove.delete(p);
      } else if (p.state === "going" && p.away > walkTo(p)) {
        p.state = "out";
        onTheMove.delete(p);
      }
    }
  }

  /* the crowd at the desk: everyone makes for it, and nobody can stand where someone else is */

  function stepHuddle(dt: number): void {
    const huddle = walkers.filter((w) => w.pressing !== null);
    for (const w of huddle) {
      if (w.wait > 0) {
        w.wait -= dt;
        continue;
      }
      if (w.patience > 0) {
        w.patience -= dt;
        continue;
      }
      const [wasX, wasY] = [w.x, w.y];
      // Round the back of the crowd to their own side of it, then up to the desk.
      const dx = w.pressing! - w.x;
      const aimY = Math.min(COUNTER_Y + Math.max(0, Math.abs(dx) - 5) * 0.8, ENTRANCE.bottom - 4 - (w.step % 1) * 8);
      const dy = aimY - w.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0.5) {
        const stride = Math.min(distance, w.speed * dt);
        w.x += (dx / distance) * stride;
        w.y += (dy / distance) * stride;
      }
      for (let round = 0; round < 2; round++) {
        for (const other of huddle) {
          if (other === w || other.wait > 0) continue;
          const ox = w.x - other.x;
          const oy = w.y - other.y;
          const apart = Math.hypot(ox, oy);
          if (apart >= ELBOW_ROOM) continue;
          const push = ELBOW_ROOM - apart;
          // Straight on top of someone: step aside, whichever way their stride goes.
          const [nx, ny] = apart > 0.01 ? [ox / apart, oy / apart] : [Math.cos(w.step), Math.sin(w.step)];
          w.x += nx * push;
          w.y += ny * push;
        }
        w.y = clamp(w.y, COUNTER_Y, ENTRANCE.bottom - 2);
      }
      const moved = Math.hypot(w.x - wasX, w.y - wasY);
      w.step += dt * 14;
      w.dir = moved > 0 && Math.abs(w.x - wasX) > Math.abs(w.y - wasY) ? (w.x > wasX ? 0 : 2) : 3;
      // Getting nowhere: stand a while, look about, then try again.
      if (distance - Math.hypot(w.pressing! - w.x, aimY - w.y) < w.speed * dt * 0.25) {
        // Those still on their way round are quicker to try again.
        w.patience = Math.abs(dx) > 14 ? random.between(0.1, 0.4) : random.between(0.4, 1.8);
        w.dir = random.next() < 0.75 ? 3 : random.pick([0, 2] as const);
        // A gap somewhere else along the desk, perhaps: and their partner, if they have one there, makes for it too.
        if (random.next() < 0.3) {
          w.pressing = random.between(DESK.x - 4, DESK.x + DESK.w + 3);
          const partner = w.team && huddle.find((o) => o !== w && o.team === w.team && o.wait <= 0);
          if (partner) {
            partner.pressing = w.pressing + ELBOW_ROOM;
            partner.patience = Math.min(partner.patience, 0.2);
          }
        }
      }
    }
  }

  function step(dt: number): void {
    time += dt;
    clock += dt * 0.2;
    if (playing) playedFor += dt;
    for (const timer of [...timers]) {
      timer.left -= dt;
      if (timer.left > 0) continue;
      timers.splice(timers.indexOf(timer), 1);
      timer.run();
    }
    for (const c of courts) stepCourt(c, dt);
    for (const w of walkers) {
      if (!w.sitting && w.pressing === null) moveWalker(w, dt);
      if (w.giving > 0) w.giving -= dt;
      // On a bench on their own: a look at the way in, every now and then.
      if (w.sitting && w.team?.missing && w.seat) w.dir = Math.sin(time * 1.1 + w.x) > 0 ? 3 : w.seat.dir;
    }
    if (playing && open) moments.step(dt);
    stepHuddle(dt);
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
    stepAudience(dt);
    if (notice.left > 0) notice.left -= dt;
    if (calling.left > 0) calling.left -= dt;
    for (const line of board) if (line.highlight > 0) line.highlight -= dt;
    for (const d of desk) d.look = Math.sin(time * 0.7 + d.x);
  }

  /* as the page opens: the order below is the order of the random calls */

  const newLine = (): BoardLine => ({ length: random.whole(20, 44), highlight: 0 });
  const board = Array.from({ length: BOARD.lines }, newLine);
  const desk: DeskStaff[] = [0, 1, 2, 3].map((k) => ({ x: DESK.x + DESK_PLACES.first + k * DESK_PLACES.gap, y: DESK.y - 4, look: 0 }));
  for (const x of INNER_LANES) roam(addWalker({ kind: "referee", x, y: TOP_AISLE, shirt: "muted" }));

  const crowd: (Spectator & { turn: number })[] = [];
  /** Seats that stay empty, but for a close finish. */
  const spareSeats: StandSeat[] = [];
  const onTheMove = new Set<Spectator>();
  let moves: Spectator[] = [];
  /** Those on their feet. */
  const standing = new Set<Spectator>();
  const audience = { here: 0, rate: 0, until: 0, due: 0 };
  for (const seat of STAND_SEATS) {
    if (random.next() >= 0.72) {
      spareSeats.push(seat);
      continue;
    }
    // When the wave gets to them, as how far it has run: down the left, then up the right.
    const turn = (seat.face === 0 ? seat.y - TOP_WALL : BOTTOM_WALL - TOP_WALL + BOTTOM_WALL - seat.y) + random.between(-WAVE_RAGGED, WAVE_RAGGED);
    crowd.push({ ...seat, shirt: random.pick(CROWD_SHIRTS), phase: random.next() * 6, up: 0, state: "out", at: null, way: [], returning: false, leaving: false, away: 0, speed: random.between(...STAND_PACE), turn });
  }
  const round = [...crowd].sort((a, b) => a.turn - b.turn);
  for (let i = crowd.length - 1; i > 0; i--) {
    const j = Math.floor(random.next() * (i + 1));
    [crowd[i], crowd[j]] = [crowd[j]!, crowd[i]!];
  }

  const moments = createMoments({
    random,
    courts,
    walkers,
    seats,
    go,
    leaveHall,
    goTogether,
    seatPlayers,
    standUp,
    resume,
    addVolunteer: (look) => addWalker({ kind: "volunteer", x: DESK.x + DESK.w / 2, y: COUNTER_Y, shirt: "knockout", speed: 62, ...look }),
    endMatch: (c, winner) => {
      c.retired = true;
      endMatch(c, winner);
    },
    say: (text, seconds) => {
      notice.text = text;
      notice.left = seconds;
    },
    crowdToFront,
    crowdBack,
    isBooked: (w) => fixtures.some((f) => f.teams.includes(w.team!)),
  });

  /** A match at a score, everyone in place for the next serve. */
  function putAt(c: Court, score: Readonly<Score>, server: Side): void {
    c.score = [...score];
    c.server = server;
    // What is left of the match has its share of them, unless it is nearly over.
    const played = score[0] + score[1];
    c.strays = c.strays.filter((at) => at > played);
    if (c.strays.length === 0 && Math.max(...score) < 17) c.strays = [played + random.whole(2, 5)];
    resume(c);
    for (const p of c.players) [p.x, p.y] = [c.x + p.toX, c.y + p.toY];
  }

  function fillCourts(): void {
    for (const c of courts) {
      const steps = Array.from({ length: random.next() < 0.35 ? 4 : 2 }, () => random.next() * 6);
      const home = newColour();
      const shirts = [home, newColour(home)] as const;
      const teams = shirts.map((shirt): Team | null => (steps.length === 4 ? { shirt, missing: null } : null));
      const players = steps.map((stride, i) => ({ ...newPlayer(i, shirts[i % 2]!, stride, 0, 0), team: teams[i % 2]! }));
      startMatch(c, players, [0, 0]);
      if (c.warmUp) c.warmedUp = random.between(4, 9);
      for (const p of players) {
        p.x = c.x + p.toX;
        p.y = c.y + p.toY;
      }
      c.timer = random.between(0.2, 2.5);
    }
    OPENING_SCORES.forEach((score, k) => putAt(courts[k]!, score, random.next() < 0.5 ? 0 : 1));
  }

  function fillSeats(people: number): void {
    for (let left = people; left > 0; ) {
      const shirt = newColour();
      const team: Team | null = left >= 2 && random.next() < PAIRS ? { shirt, missing: null } : null;
      for (let k = 0; k < (team ? 2 : 1); k++, left--) {
        const w = addPlayer(DOOR, { registered: true, sitting: true, shirt, team });
        if (findSeats([w])) [w.x, w.y, w.dir] = [w.seat!.x, w.seat!.y, w.seat!.dir];
        else w.gone = true;
      }
    }
  }

  function startAt(c: Court, teams: readonly [Team, Team], score: Readonly<Score>): void {
    const players = [0, 1, 0, 1].map((side, k) => ({ ...newPlayer(k, teams[side]!.shirt, random.next() * 6, 0, 0), team: teams[side]! }));
    startMatch(c, players, [...score]);
    c.umpire = true;
    for (const p of players) [p.x, p.y] = [c.x + p.toX, c.y + p.toY];
    c.timer = random.between(0.4, 1.5);
  }

  openStage[stage]({
    random,
    courts,
    addPlayer,
    stroll,
    register,
    courtOf,
    book: (matches) => {
      fixtures.push(...matches);
    },
    walk: go,
    standUp,
    sit: seatPlayers,
    rest,
    join,
    goHome: (w) => go(w, DOOR, leaveHall),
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
    goTogether,
    startAt,
    callTo: (c, home, away) => {
      for (const w of [...home, ...away]) standUp(w);
      send(c, [home[0]!, away[0]!, home[1]!, away[1]!]);
      c.knockUp = random.between(4, 6);
      announce(c);
    },
    say: (text, seconds) => {
      notice.text = text;
      notice.left = seconds;
    },
    caption: (text) => {
      caption = text;
    },
    crowdToMiddle,
    offerSkip: (run) => {
      skip = () => {
        skip = null;
        run();
      };
    },
    get podium() {
      return podium;
    },
    won: (result) => {
      podium = result;
    },
    following,
    toAwards: () => {
      stage = "awards";
      for (const c of courts) c.umpire = false;
      return podiumSet;
    },
    emptyStands: (seconds) => {
      audience.rate = -(audience.here / crowd.length / seconds) * 100;
      audience.until = 0;
    },
    closeDesk: () => {
      const staff = desk.splice(0).map(({ x, y }) => addWalker({ kind: "volunteer", x, y, shirt: "muted" }));
      return [...staff, ...walkers.filter((w) => w.kind === "referee")];
    },
    finish: () => {
      finished = true;
    },
    anyoneLeft: () => walkers.some((w) => !w.gone) || crowd.some((p) => p.state !== "out"),
    putAt,
    thinOut: (perSecond, until) => {
      audience.rate = -perSecond;
      audience.until = until;
    },
    expect: (players) => {
      expected = players;
    },
    audience: (now, changing) => {
      audience.here = Math.round(crowd.length * now);
      crowd.forEach((p, i) => {
        p.state = i < audience.here ? "in" : "out";
      });
      audience.rate = changing?.perSecond ?? 0;
      audience.until = changing?.until ?? now;
    },
  });

  return {
    get stage() {
      return stage;
    },
    courts,
    fixtures,
    walkers,
    seats,
    crowd,
    onTheMove,
    takeMoves: () => {
      const taken = moves;
      moves = [];
      return taken;
    },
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
      return notice.left > 0 ? notice.text : sign;
    },
    get registered() {
      return registered;
    },
    get expected() {
      return expected;
    },
    get playing() {
      return playing;
    },
    get nailBiter() {
      return moments.nailBiter;
    },
    get caption() {
      return caption;
    },
    get skip() {
      return skip;
    },
    podiumSet,
    get podium() {
      return podium;
    },
    get over() {
      // A matter of time, but not in the middle of something.
      return finished || (playedFor >= (PLAY_FOR[stage] ?? Infinity) && moments.quiet);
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

function newPlayer(index: number, shirt: Outfit, step: number, x: number, y: number): Player {
  return { ...stanceOf(index), x, y, shirt, step, toX: 0, toY: 0, dir: 0, moving: false, swing: 0, swinging: 0, fedUp: false, puzzled: false, gesturing: false, team: null, mark: null, sad: false, hopping: false, hurt: false, pace: 1, looking: null };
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
  const live = hall.courts.filter(isLive);
  const shown = hall.nailBiter ?? live[Math.floor(hall.time / SCOREBOARD_TURN) % Math.max(1, live.length)];
  const waiting = hall.seats.filter((s) => s.who?.sitting).length;
  // Who has come, until play begins; then in turn with the rest while the day's first matches are called.
  const countingIn = hall.expected !== null && (!hall.playing || (hall.fixtures.length > 0 && hall.time % 8 < 4));
  return {
    clock: clockText(hall.clock),
    scoreboard: hall.sign ?? (shown ? `COURT ${shown.n}  ${shown.score.map((n) => String(n).padStart(2, "0")).join("-")}` : "NEXT MATCH SOON"),
    counts: hall.caption ?? (hall.stage === "awards" ? "ALL GAMES PLAYED" : countingIn ? `${hall.registered} OF ${hall.expected} IN` : `${live.length} LIVE ${waiting} WAITING`),
  };
}

/** The shuttle's share of a shot's way after a share of its time: quick off the racket, then slowing. */
export const shuttleProgress = (share: number): number => 1 - Math.pow(1 - clamp(share, 0, 1), 1.25);
