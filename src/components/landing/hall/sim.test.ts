import { describe, expect, it } from "vitest";
import { BENCH, CELL_H, CELL_W, COURT_PLACES, COURT_WIDTH, DESK, DOOR, GAPS, MAIN_AISLE, WARM_UP, type CourtPlace, type Point } from "./layout";
import { OPENING_CAPTION, captionOf, createHall, createSeats, route, takeSeat, winsMatch, type Hall, type Walker } from "./sim";

const STEP = 1 / 30;
const MINUTE = 60 / STEP;

/** Where people go off court: the door, the desk, the referees' gaps, the warm-up area and every seat. */
const PLACES: Point[] = [
  DOOR,
  [DESK.x + 4, DESK.y + 12],
  [DESK.x + DESK.w - 4, DESK.y + 14],
  [GAPS[1]!, MAIN_AISLE],
  [GAPS[3]!, MAIN_AISLE],
  [WARM_UP.x + 8, WARM_UP.y + 8],
  [WARM_UP.x + WARM_UP.w - 8, WARM_UP.y + WARM_UP.h - 8],
  [BENCH.x + 3, BENCH.y - 2],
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

const inCell = (c: CourtPlace, [x, y]: Point) => x >= c.cellX && x < c.cellX + CELL_W && y >= c.cellY && y < c.cellY + CELL_H;

/** The courts a way goes into. Every leg runs straight along or across, so it is in a court where its box overlaps the court's. */
function courtsEntered(from: Point, way: Point[]): number[] {
  const entered: number[] = [];
  let at = from;
  for (const next of way) {
    const [left, right] = [Math.min(at[0], next[0]), Math.max(at[0], next[0])];
    const [top, bottom] = [Math.min(at[1], next[1]), Math.max(at[1], next[1])];
    for (const c of COURT_PLACES) if (right >= c.cellX && left < c.cellX + CELL_W && bottom >= c.cellY && top < c.cellY + CELL_H) entered.push(c.n);
    at = next;
  }
  return entered;
}

describe("route", () => {
  const points = [...PLACES, ...COURT_PLACES.flatMap(onCourt)];
  const home = (p: Point) => COURT_PLACES.find((c) => inCell(c, p))?.n;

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

  it("ends in the hall only when it has been won, and never plays on after", () => {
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

  it("never holds more than its seats through the day, nor anyone twice", () => {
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

describe("the hall", () => {
  const seen = (hall: Hall) =>
    JSON.stringify({
      courts: hall.courts.map((c) => [c.state, c.score, c.players.map((p) => [p.x, p.y, p.shirt])]),
      walkers: hall.walkers.map((w) => [w.kind, w.x, w.y, w.shirt]),
      crowd: hall.crowd,
      board: hall.board,
    });

  it("starts and goes on the same way from the same seed", () => {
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
    expect(OPENING_CAPTION).toEqual({ clock: "MAIN HALL · SAT 10:12", counts: "8 courts · 7 live" });
    expect(captionOf(createHall(11))).toEqual({ clock: "MAIN HALL · SAT 10:12", counts: "8 courts · 7 live · 6 in call area · next call: court 7" });
  });
});
