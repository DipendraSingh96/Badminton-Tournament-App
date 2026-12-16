import { describe, expect, it } from "vitest";
import { CALL_AREA, CELL_H, CELL_W, COURT_PLACES, COURT_WIDTH, DESK, DOOR, INNER_LANES, MAIN_AISLE, MATCH_COURTS, SEATS_PER_SIDE, courtAt, type CourtPlace, type Point } from "./layout";
import { OPENING_CAPTION, captionOf, createHall, createSeats, route, takeSeat, winsMatch, type Hall, type Walker } from "./sim";

const STEP = 1 / 30;
const MINUTE = 60 / STEP;
/** For tests that run the hall for many minutes. */
const LONG = { timeout: 60_000 };

/** Where people go off court: the door, the desk, where referees start, and every seat. */
const PLACES: Point[] = [
  DOOR,
  [DESK.x + 4, DESK.y - 4],
  [DESK.x + DESK.w - 4, DESK.y - 4],
  ...INNER_LANES.map((x): Point => [x, MAIN_AISLE]),
  ...createSeats().map((s): Point => [s.x, s.y]),
];

/** And on each court: its corners and middle, and the sides where referees and shuttles stop. */
const onCourt = (c: CourtPlace): Point[] => [
  [c.x + 4, c.y - 4],
  [c.x + 63, c.y + COURT_WIDTH + 4],
  [c.x + 2, c.y + 2],
  [c.x + 65, c.y + 2],
  [c.x + 33.5, c.y + 15],
  [c.x + 17.5, c.y + 8],
  [c.x + 49.5, c.y + 23],
];

/** Does a leg of a way, always straight along or across, touch a box? */
const touches = (a: Point, b: Point, x: number, y: number, w: number, h: number) =>
  Math.max(a[0], b[0]) >= x && Math.min(a[0], b[0]) < x + w && Math.max(a[1], b[1]) >= y && Math.min(a[1], b[1]) < y + h;

const legsOf = (from: Point, way: Point[]) => way.map((to, i): [Point, Point] => [i === 0 ? from : way[i - 1]!, to]);

/** The courts a way goes into. */
const courtsEntered = (from: Point, way: Point[]): number[] =>
  legsOf(from, way).flatMap(([a, b]) => COURT_PLACES.filter((c) => touches(a, b, c.cellX, c.cellY, CELL_W, CELL_H)).map((c) => c.n));

describe("route", () => {
  const points = [...PLACES, ...COURT_PLACES.flatMap(onCourt)];
  const home = (p: Point) => courtAt(p)?.n;

  it("always ends at the destination", () => {
    for (const from of points) for (const to of points) expect(route(from, to).at(-1)).toEqual(to);
  });

  it("goes straight along or across, a leg at a time", () => {
    const slanted = points.flatMap((from) =>
      points.filter((to) => {
        const way = [from, ...route(from, to)];
        return way.some((p, i) => i > 0 && p[0] !== way[i - 1]![0] && p[1] !== way[i - 1]![1]);
      }),
    );
    expect(slanted).toEqual([]);
  });

  it("never crosses a court: it enters only the one it leaves and the one it is going to", () => {
    const crossings: { from: Point; to: Point; court: number }[] = [];
    for (const from of points) {
      for (const to of points) {
        for (const court of courtsEntered(from, route(from, to))) if (court !== home(from) && court !== home(to)) crossings.push({ from, to, court });
      }
    }
    expect(crossings).toEqual([]);
  });

  it("goes round the call area's benches, not through them", () => {
    const [left, right] = [CALL_AREA.benchesX[0], CALL_AREA.benchesX[1] + 3];
    const through = points.flatMap((from) =>
      points.filter((to) => legsOf(from, route(from, to)).some(([a, b]) => touches(a, b, left, CALL_AREA.top - 3, right - left, (SEATS_PER_SIDE - 1) * CALL_AREA.spacing + 6))),
    );
    expect(through).toEqual([]);
  });
});

describe("a match", () => {
  it("is won at 21 with two points clear, or at 30", () => {
    expect(winsMatch([21, 19], 0)).toBe(true);
    expect(winsMatch([5, 21], 1)).toBe(true);
    expect(winsMatch([20, 3], 0)).toBe(false);
    expect(winsMatch([21, 20], 0)).toBe(false);
    expect(winsMatch([29, 28], 0)).toBe(false);
    expect(winsMatch([26, 24], 0)).toBe(true);
    expect(winsMatch([30, 29], 0)).toBe(true);
    expect(winsMatch([29, 30], 1)).toBe(true);
  });

  it("ends in the hall only when it has been won, and never plays on after", LONG, () => {
    const hall = createHall(11);
    const before = hall.courts.map((c) => c.state);
    const results: string[] = [];
    let playedOn = 0;
    for (let k = 0; k < 40 * MINUTE; k++) {
      hall.step(STEP);
      hall.courts.forEach((c, i) => {
        if ((c.state === "serve" || c.state === "flight") && (winsMatch(c.score, 0) || winsMatch(c.score, 1))) playedOn++;
        if (c.state === "handshake" && before[i] !== "handshake") results.push(c.score.join("-"));
        before[i] = c.state;
      });
    }
    expect(playedOn).toBe(0);
    expect(results.length).toBeGreaterThan(8);
    for (const result of results) {
      const [low, high] = result.split("-").map(Number).sort((a, b) => a - b) as [number, number];
      expect({ result, ok: (high === 21 && high - low >= 2) || (high > 21 && high < 30 && high - low === 2) || (high === 30 && high - low <= 2) }).toEqual({ result, ok: true });
    }
  });
});

describe("the call area", () => {
  const someone = () => ({ seat: null }) as Walker;

  it("has no seat for one player more than it has seats", () => {
    const seats = createSeats();
    const players = Array.from({ length: seats.length + 7 }, someone);
    const given = players.map((p) => takeSeat(seats, p));
    expect(given.filter(Boolean)).toHaveLength(seats.length);
    expect(given.slice(seats.length)).toEqual(Array.from({ length: 7 }, () => null));
    expect(new Set(given.filter(Boolean)).size).toBe(seats.length);
    // A seat given up can be taken again.
    seats[4]!.who = null;
    expect(takeSeat(seats, someone())).toBe(seats[4]);
  });

  it("never holds more than its seats through the day, nor anyone twice", LONG, () => {
    const hall = createHall(11);
    let most = 0;
    let twice = 0;
    let unseated = 0;
    for (let k = 0; k < 40 * MINUTE; k++) {
      hall.step(STEP);
      const seated = hall.walkers.filter((w) => w.sitting);
      const holding = hall.seats.flatMap((s) => (s.who ? [s.who] : []));
      most = Math.max(most, seated.length);
      if (new Set(holding).size !== holding.length) twice++;
      if (!seated.every((w) => w.seat?.who === w)) unseated++;
    }
    expect(most).toBeGreaterThan(2);
    expect(most).toBeLessThanOrEqual(hall.seats.length);
    expect({ twice, unseated }).toEqual({ twice: 0, unseated: 0 });
  });
});

describe("how players move through the hall", () => {
  it("goes from the call area to a warm-up court, and from there to a match", LONG, () => {
    const hall = createHall(11);
    let sitting = new Set<Walker>();
    let called = new Map<number, Walker[]>();
    const warmed = new Map<number, number>();
    const problems: string[] = [];
    let toWarmUp = 0;
    const matchesOn = new Map<number, number>();
    for (let k = 0; k < 40 * MINUTE; k++) {
      const before = new Map(hall.courts.map((c) => [c.n, { players: c.players.length, warmedUp: c.warmedUp }]));
      hall.step(STEP);
      for (const c of hall.courts) {
        if (c.state !== "arriving" || called.has(c.n)) continue;
        if (c.warmUp) {
          toWarmUp++;
          if (!c.called.every((w) => sitting.has(w))) problems.push("to warm up, but not from the call area");
        } else {
          matchesOn.set(c.n, (matchesOn.get(c.n) ?? 0) + 1);
          // They set off from where they were warming up, on one warm-up court, which they had used for long enough.
          const from = new Set(c.called.map((w) => courtAt([w.x, w.y])));
          const [court] = from;
          if (from.size !== 1 || !court?.warmUp) problems.push("to a match, but not from a warm-up court");
          else if (before.get(court.n)!.players !== c.called.length) problems.push("only some of those warming up");
          else warmed.set(k, before.get(court.n)!.warmedUp);
        }
        if (c.called.length !== 2 && c.called.length !== 4) problems.push(`${c.called.length} called`);
      }
      called = new Map(hall.courts.filter((c) => c.state === "arriving").map((c) => [c.n, c.called]));
      sitting = new Set(hall.walkers.filter((w) => w.sitting));
    }
    expect([...new Set(problems)]).toEqual([]);
    expect(Math.min(...warmed.values())).toBeGreaterThanOrEqual(9.9);
    expect(toWarmUp).toBeGreaterThan(10);
    // Every match court goes on being used: nobody is stuck on the way.
    expect(matchesOn.size).toBe(MATCH_COURTS);
  });

  it("keeps score on the match courts only", LONG, () => {
    const hall = createHall(11);
    const warmUps = hall.courts.filter((c) => c.warmUp);
    expect(warmUps.map((c) => c.n)).toEqual([9, 10]);
    let scored = 0;
    for (let k = 0; k < 10 * MINUTE; k++) {
      hall.step(STEP);
      if (warmUps.some((c) => c.score[0] + c.score[1] > 0 || c.winner !== null)) scored++;
    }
    expect(scored).toBe(0);
  });
});

describe("the crowd", () => {
  it("has a wave every six to eight seconds, which comes and goes", LONG, () => {
    const hall = createHall(11);
    const starts: number[] = [];
    let settled = 0;
    for (let k = 0; k < 5 * MINUTE; k++) {
      hall.step(STEP);
      if (hall.lastWave !== null && hall.lastWave !== starts.at(-1)) starts.push(hall.lastWave);
      // Five seconds after one sets off, next to nobody is still on their feet.
      if (hall.lastWave !== null && hall.time - hall.lastWave > 5 && hall.crowd.filter((p) => p.up > 0).length < hall.crowd.length / 10) settled++;
    }
    const gaps = starts.slice(1).map((t, i) => t - starts[i]!);
    expect(starts.length).toBeGreaterThan(35);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(6 - 2 * STEP);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(8 + 2 * STEP);
    expect(settled).toBeGreaterThan(MINUTE / 2);
  });
});

describe("the hall", () => {
  const seen = (hall: Hall) =>
    JSON.stringify({
      courts: hall.courts.map((c) => [c.state, c.score, c.players.map((p) => [p.x, p.y, p.shirt])]),
      walkers: hall.walkers.map((w) => [w.kind, w.x, w.y, w.shirt]),
      crowd: hall.crowd,
      board: hall.board,
    });

  it("starts and goes on the same way from the same seed", LONG, () => {
    const [a, b, other] = [createHall(11), createHall(11), createHall(12)];
    expect(seen(a)).toBe(seen(b));
    expect(seen(a)).not.toBe(seen(other));
    for (let k = 0; k < 2 * MINUTE; k++) {
      a.step(STEP);
      b.step(STEP);
    }
    expect(seen(a)).toBe(seen(b));
  });

  it("says the time, and what is going on, in its caption", () => {
    expect(OPENING_CAPTION).toEqual({ clock: "MAIN HALL · SAT 10:12", counts: "10 courts · 7 live" });
    expect(captionOf(createHall(11))).toEqual({ clock: "MAIN HALL · SAT 10:12", counts: "10 courts · 7 live · 4 warming up · 6 in call area" });
  });
});
