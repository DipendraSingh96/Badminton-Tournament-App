import { describe, expect, it } from "vitest";
import { BENCHES, BOTTOM_WALL, CELL_H, CELL_W, COUNTER_Y, COURT_LENGTH, COURT_MIDDLE, COURT_PLACES, COURT_WIDTH, DESK, DOOR, INNER_LANES, MATCH_COURTS, MIDDLE_X, NET_X, STAND_SEATS, TOP_AISLE, TOP_WALL, courtAt, inEntrance, standAt, type CourtPlace, type Point } from "./layout";
import { createHall, createSeats, isLive, route, signsOf, takeSeat, winsMatch, type Court, type Fixture, type Hall, type Player, type Score, type Side, type Team, type Walker } from "./sim";
import { TEAM_COLOURS, toldApart } from "./palette";
import { spotOf, type Outfit } from "./sprites";

const STEP = 1 / 30;
const MINUTE = 60 / STEP;
/** For tests that run the hall for many minutes. */
const LONG = { timeout: 60_000 };

/** Where people go off court: the door, the desk, where referees start, and every seat. */
const PLACES: Point[] = [
  DOOR,
  [DESK.x + 4, COUNTER_Y],
  [DESK.x + DESK.w - 4, COUNTER_Y],
  ...INNER_LANES.map((x): Point => [x, TOP_AISLE]),
  ...createSeats().map((s): Point => [s.x, s.y]),
];

/** And on each court: its corners and middle, and the sides where referees and shuttles stop. */
const onCourt = (c: CourtPlace): Point[] => [
  [c.x + 5, c.y - 4],
  [c.x + COURT_LENGTH - 5, c.y + COURT_WIDTH + 4],
  [c.x + 2, c.y + 2],
  [c.x + COURT_LENGTH - 2, c.y + 2],
  [c.x + NET_X, c.y + COURT_MIDDLE],
  [c.x + NET_X - 20, c.y + 8],
  [c.x + NET_X + 20, c.y + COURT_WIDTH - 8],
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

  it("goes round the benches, not through them", () => {
    const through: { from: Point; to: Point }[] = [];
    for (const from of points) {
      for (const to of points) {
        if (legsOf(from, route(from, to)).some(([a, b]) => BENCHES.some((bench) => touches(a, b, bench.x, bench.y, 3, bench.h)))) through.push({ from, to });
      }
    }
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
    const hall = createHall(11, "tournament");
    const before = hall.courts.map((c) => c.state);
    const results: string[] = [];
    let playedOn = 0;
    for (let k = 0; k < 40 * MINUTE; k++) {
      hall.step(STEP);
      hall.courts.forEach((c, i) => {
        if ((c.state === "serve" || c.state === "flight") && (winsMatch(c.score, 0) || winsMatch(c.score, 1))) playedOn++;
        if (c.state === "handshake" && before[i] !== "handshake" && !c.retired) results.push(c.score.join("-"));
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

describe("the benches", () => {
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
    const hall = createHall(11, "tournament");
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
  it("goes from the benches to a warm-up court, and from there to a match", LONG, () => {
    const hall = createHall(11, "tournament");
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
          if (!c.called.every((w) => sitting.has(w))) problems.push("to warm up, but not from the benches");
        } else {
          matchesOn.set(c.n, (matchesOn.get(c.n) ?? 0) + 1);
          // They set off from where they were warming up, on one warm-up court, which they had used for long enough.
          const from = new Set(c.called.map((w) => courtAt([w.x, w.y])));
          const [court] = from;
          if (from.size !== 1 || !court?.warmUp) problems.push("to a match, but not from a warm-up court");
          else if (before.get(court.n)!.players !== c.called.length) problems.push("only some of those warming up");
          else warmed.set(k, before.get(court.n)!.warmedUp);
        }
        if (c.called.length !== 4) problems.push(`${c.called.length} called`);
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
    const hall = createHall(11, "tournament");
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

describe("the stands", () => {
  it("have every seat in the stands, off the floor and off the way in, with people facing the courts", () => {
    expect(STAND_SEATS.filter((seat) => inEntrance(seat.x, seat.y) || standAt(seat.x, seat.y)?.face !== seat.face)).toEqual([]);
    // Between the walls, on the left and the right, and nowhere else.
    expect(new Set(STAND_SEATS.map((seat) => seat.face))).toEqual(new Set([0, 2]));
    expect(STAND_SEATS.filter((seat) => seat.y - 3 < TOP_WALL || seat.y + 3 > BOTTOM_WALL)).toEqual([]);
    expect(standAt(MIDDLE_X, -60)).toBeNull();
    for (const c of COURT_PLACES) for (const [x, y] of [[c.cellX, c.cellY], [c.cellX + CELL_W, c.cellY + CELL_H]] as const) expect(standAt(x, y)).toBeNull();
    for (const b of BENCHES) expect(standAt(b.x, b.y + b.h)).toBeNull();
  });

  const here = (hall: Hall) => hall.crowd.filter((p) => p.state === "in" || p.state === "coming").length / hall.crowd.length;

  it("start nearly empty at registration and fill from the back", () => {
    const hall = createHall(11, "registration");
    expect(here(hall)).toBeLessThan(0.15);
    let least = here(hall);
    let shrank = 0;
    for (let k = 0; k < 25 / STEP; k++) {
      hall.step(STEP);
      if (here(hall) < least) shrank++;
      least = here(hall);
    }
    expect(shrank).toBe(0);
    expect(here(hall)).toBeGreaterThan(0.35);
    expect(here(hall)).toBeLessThan(0.65);
    expect([...hall.onTheMove].every((p) => p.state === "coming" && p.away > 0)).toBe(true);
  });

  it("are walked by the stairways and along the rows, never over the seats", () => {
    expect(STAND_SEATS.filter((seat) => standAt(seat.x, seat.y)!.stair)).toEqual([]);
    for (const stage of ["registration", "awards"] as const) {
      const hall = createHall(11, stage);
      let over = 0;
      let seen = 0;
      for (let k = 0; k < 12 / STEP; k++) {
        hall.step(STEP);
        if (k % 10) continue;
        for (const p of hall.onTheMove) {
          const [x, y] = spotOf(p);
          const spot = standAt(x, y);
          seen++;
          if (!spot || inEntrance(x, y) || !(spot.stair || Math.abs(spot.depth - p.depth) <= 1.5)) over++;
        }
      }
      expect(seen).toBeGreaterThan(1000);
      expect({ stage, over }).toEqual({ stage, over: 0 });
    }
  });

  it("are full mid-tournament", () => {
    expect(here(createHall(11, "tournament"))).toBe(1);
  });

  it("empty through the awards, with enough left to cheer the champion", LONG, () => {
    const hall = createHall(11, "awards");
    expect(here(hall)).toBeGreaterThan(0.5);
    expect(here(hall)).toBeLessThan(0.7);
    let last = here(hall);
    let grew = 0;
    let forChampion = 0;
    for (let k = 0; k < 1.5 * MINUTE; k++) {
      hall.step(STEP);
      if (here(hall) > last) grew++;
      last = here(hall);
      if (hall.sign === "CHAMPIONS" && forChampion === 0) forChampion = last;
    }
    expect(grew).toBe(0);
    expect(forChampion).toBeGreaterThan(0.35);
    expect(last).toBeLessThan(0.15);
  });
});

describe("the crowd", () => {
  it("has a wave every six to eight seconds, which comes and goes", LONG, () => {
    const hall = createHall(11, "tournament");
    const starts: number[] = [];
    let settled = 0;
    for (let k = 0; k < 5 * MINUTE; k++) {
      hall.step(STEP);
      if (hall.lastWave !== null && hall.lastWave !== starts.at(-1)) starts.push(hall.lastWave);
      // Five seconds after one sets off, next to nobody is still on their feet.
      if (hall.lastWave !== null && hall.time - hall.lastWave > 5 && hall.crowd.filter((p) => p.up > 0).length < hall.crowd.length / 10) settled++;
    }
    // A thin line of people: never more than a small share of them on their feet for it.
    const calm = createHall(11, "awards");
    let most = 0;
    for (let n = 0; n < 1.9 / STEP; n++) calm.step(STEP);
    for (let n = 0; n < 2 / STEP; n++) {
      calm.step(STEP);
      most = Math.max(most, calm.crowd.filter((p) => p.up > 0).length / calm.crowd.filter((p) => p.state === "in").length);
    }
    expect(most).toBeGreaterThan(0.01);
    expect(most).toBeLessThan(0.12);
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
    const [a, b, other] = [createHall(11, "tournament"), createHall(11, "tournament"), createHall(12, "tournament")];
    expect(seen(a)).toBe(seen(b));
    expect(seen(a)).not.toBe(seen(other));
    for (let k = 0; k < 2 * MINUTE; k++) {
      a.step(STEP);
      b.step(STEP);
    }
    expect(seen(a)).toBe(seen(b));
  });

  it("puts the clock, each live court's score in turn, and the counts on its signs", LONG, () => {
    const hall = createHall(11, "tournament");
    const said = new Set<string>();
    for (let k = 0; k < 10 * MINUTE; k++) {
      hall.step(STEP);
      said.add(signsOf(hall).scoreboard.slice(0, 7));
    }
    expect(signsOf(createHall(11, "tournament"))).toMatchObject({ clock: "SAT 10:12", counts: "8 LIVE 20 WAITING" });
    for (let n = 1; n <= MATCH_COURTS; n++) expect(said).toContain(`COURT ${n}`);
  });
});

describe("registration", () => {
  const pressing = (hall: Hall) => hall.walkers.filter((w) => w.pressing !== null && w.wait <= 0);

  it("crowds the desk for five to six seconds, then lets people go one by one; those who came together are all in when play begins by itself", LONG, () => {
    const hall = createHall(11, "registration");
    expect(hall.courts.every((c) => c.players.length === 0)).toBe(true);
    expect(hall.expected).toBe(64);
    let first: number | null = null;
    let served: number | null = null;
    let playedAt: number | null = null;
    let most = 0;
    let skipped = 0;
    let atOnce = 0;
    let before = 0;
    while (!hall.playing && hall.time < 70) {
      hall.step(STEP);
      const atDesk = pressing(hall).filter((w) => w.y < COUNTER_Y + 9 && w.x > DESK.x - 6).length;
      most = Math.max(most, pressing(hall).filter((w) => w.x > DESK.x - 20).length);
      if (atDesk > 0) first ??= hall.time;
      if (hall.registered > 0) served ??= hall.time;
      if (hall.playing) playedAt ??= hall.time;
      atOnce = Math.max(atOnce, hall.registered - before);
      before = hall.registered;
      skipped += hall.walkers.filter((w) => w.sitting && !w.registered).length + hall.courts.filter((c) => c.called.some((w) => !w.registered)).length;
    }
    expect(skipped).toBe(0);
    expect(most).toBeGreaterThan(20);
    expect(served! - first!).toBeGreaterThanOrEqual(5);
    expect(served! - first!).toBeLessThanOrEqual(6.5);
    expect(atOnce).toBe(1);
    expect(hall.registered).toBeGreaterThanOrEqual(51);
    expect(hall.registered).toBeLessThanOrEqual(56);
    expect(playedAt!).toBeLessThan(55);
  });

  it("is a huddle, not a formation: nobody stands on anyone, and nobody lines up", () => {
    const hall = createHall(11, "registration");
    let closest = Infinity;
    for (let k = 0; k < 7 / STEP; k++) hall.step(STEP);
    for (let k = 0; k < 2 / STEP; k++) {
      hall.step(STEP);
      const there = pressing(hall).filter((w) => w.patience > 0);
      there.forEach((a, i) => there.slice(i + 1).forEach((b) => (closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y)))));
    }
    expect(closest).toBeGreaterThan(2.5);
    // Behind the front row, people stand at all sorts of distances from the desk.
    const depths = pressing(hall).filter((w) => w.x > DESK.x - 20 && w.y > COUNTER_Y + 1).map((w) => Math.round(w.y * 2));
    expect(new Set(depths).size).toBeGreaterThan(depths.length * 0.5);
  });

  it("has 51 come together, 5 as their match is starting, 5 after it, and 3 never", LONG, () => {
    const hall = createHall(11, "registration");
    const here = hall.walkers.filter((w) => w.pressing !== null);
    expect(here).toHaveLength(51);
    expect(here.filter((w) => w.speed <= 18).length).toBeGreaterThan(2);
    for (let k = 0; k < 5 * MINUTE; k++) hall.step(STEP);
    expect(hall.registered).toBe(61);
    expect(hall.expected).toBe(64);
  });

  it("has five matches wait for someone: their partner at a loss, the others fed up, until they run on and it starts", LONG, () => {
    const hall = createHall(11, "registration");
    const waited = new Map<Fixture, { from: number; puzzled: boolean; fedUp: boolean; joined: number | null }>();
    for (let k = 0; k < 4 * MINUTE; k++) {
      hall.step(STEP);
      for (const c of hall.courts) {
        const f = c.fixture;
        if (!f || f.bye) continue;
        if (c.state === "waiting") {
          const one = waited.get(f) ?? { from: hall.time, puzzled: false, fedUp: false, joined: null };
          one.puzzled ||= c.players.some((p) => p.side === 1 && p.puzzled);
          one.fedUp ||= c.players.some((p) => p.side === 0 && p.fedUp);
          waited.set(f, one);
        } else if (waited.has(f) && waited.get(f)!.joined === null) {
          waited.get(f)!.joined = hall.time;
          expect(c.players).toHaveLength(4);
          expect(c.score).toEqual([0, 0]);
          expect(c.players.filter((p) => p.team === f.teams[1])).toHaveLength(2);
        }
      }
    }
    expect(waited.size).toBe(5);
    for (const { from, puzzled, fedUp, joined } of waited.values()) {
      expect([puzzled, fedUp]).toEqual([true, true]);
      expect(joined! - from).toBeGreaterThan(4);
      expect(joined! - from).toBeLessThan(20);
    }
  });

  it("gives eight byes, then three; the late find their partners in between, and three leave alone after their second", LONG, () => {
    const hall = createHall(11, "registration");
    const byes: { round: number; home: Team; away: Team }[] = [];
    const matches: Fixture[] = [];
    const before = hall.courts.map((c) => c.state);
    const waits = new Map<Fixture, number>();
    const fedUp = new Set<Fixture>();
    const reunited = new Map<Team, number>();
    const gaveUp = new Set<Team>();
    const problems = new Set<string>();
    const shirts = new Map<Team, Outfit>();
    let farFromNet = 0;
    let said = 0;
    for (let k = 0; k < 16 * MINUTE; k++) {
      hall.step(STEP);
      if (/^COURT \d {2}BYE$/.test(signsOf(hall).scoreboard)) said++;
      hall.courts.forEach((c, i) => {
        const was = before[i];
        before[i] = c.state;
        const f = c.fixture;
        if (!f) return;
        const [home, away] = f.teams;
        if (c.state === "waiting" && f.bye) {
          waits.set(f, (waits.get(f) ?? 0) + STEP);
          // The team, and the one on their own: puzzled, and after a moment up at the net on the other side.
          const alone = c.players.filter((p) => p.side === 1);
          expect([c.players.length, alone.length, alone[0]!.puzzled]).toEqual([3, 1, true]);
          if (waits.get(f)! > 3 && Math.abs(alone[0]!.x - c.x - NET_X) > 11) farFromNet++;
          if (c.players.some((p) => p.fedUp)) fedUp.add(f);
        }
        if (c.state === "bye" && was !== "bye") byes.push({ round: byes.some((b) => b.home === home || b.away === away) ? 2 : 1, home, away });
        if (isLive(c) && !c.warmUp && !matches.includes(f)) {
          matches.push(f);
          if (c.score.join("-") !== "0-0") problems.add("not from love all");
        }
        // Partners stay on one side of the net, in the shirts they came in.
        for (const p of c.players) {
          if (p.team !== f.teams[p.side]) problems.add("on the wrong side");
          if (p.team && shirts.has(p.team) && shirts.get(p.team) !== p.shirt) problems.add("another shirt");
          if (p.team) shirts.set(p.team, p.shirt);
        }
        if (!toldApart(Number(home.shirt), Number(away.shirt))) problems.add("both teams in much the same shirts");
      });
      for (const w of hall.walkers) {
        if (w.mark === "!!" && w.team && !reunited.has(w.team)) {
          reunited.set(w.team, hall.time);
          // Where the one who waited is sitting.
          const two = hall.walkers.filter((o) => o.team === w.team);
          if (!two.some((o) => o.sitting) || w.y < 54) problems.add("not where their partner was");
          if (Math.hypot(two[0]!.x - two[1]!.x, two[0]!.y - two[1]!.y) > 12) problems.add("not together");
          if (hall.walkers.filter((o) => o.team === w.team && o.hopping && o.mark === "!!").length !== 2) problems.add("celebrating alone");
          if (!byes.some((b) => b.away === w.team)) problems.add("there before the bye");
          if (matches.some((f) => f.teams.includes(w.team!))) problems.add("there after the second match");
        }
        if (w.mark === "..." && w.team) {
          gaveUp.add(w.team);
          if (byes.filter((b) => b.away === w.team).length !== 2) problems.add("left too soon");
        }
      }
    }
    expect([...problems]).toEqual([]);
    // The second ones may begin while the last of the first go on, on other courts.
    expect(byes.map((b) => b.round).sort()).toEqual([...Array<number>(8).fill(1), 2, 2, 2]);
    expect(byes.slice(0, 6).every((b) => b.round === 1)).toBe(true);
    expect(Math.min(...waits.values())).toBeGreaterThan(12);
    expect(fedUp.size).toBe(11);
    expect([farFromNet, said > 0]).toEqual([0, true]);
    // A colour of its own for every team.
    expect(new Set(shirts.values()).size).toBe(TEAM_COLOURS);
    expect(reunited.size).toBe(5);
    expect(gaveUp.size).toBe(3);
    // They have gone home.
    expect(hall.walkers.filter((w) => w.mark === "...")).toEqual([]);
    // Eight first matches and five second ones, and nobody has met the same team twice.
    expect(matches).toHaveLength(13);
    expect(hall.fixtures).toHaveLength(0);
    const pairs = [...byes.map((b) => [b.home, b.away]), ...matches.map((f) => f.teams)].map((pair) => pair.map((t) => [...shirts.keys()].indexOf(t!)).sort().join(" v "));
    expect(new Set(pairs).size).toBe(24);
  });

  it("goes on by itself after the first two rounds", LONG, () => {
    const hall = createHall(11, "registration");
    const used = new Set<number>();
    for (let k = 0; k < 12 * MINUTE; k++) {
      hall.step(STEP);
      if (hall.time > 5 * 60) for (const c of hall.courts) if (isLive(c)) used.add(c.n);
    }
    expect(used.size).toBe(MATCH_COURTS);
  });
});

describe("mid-tournament", () => {
  it("keeps pairs together, in the same colour, against a colour that isn't much like it", LONG, () => {
    const hall = createHall(11, "tournament");
    const problems = new Set<string>();
    let doubles = 0;
    let singles = 0;
    let alike = 0;
    const seen = new Set<unknown>();
    for (let k = 0; k < 20 * MINUTE; k++) {
      hall.step(STEP);
      for (const c of hall.courts) {
        if (c.players.length === 0 || seen.has(c.players)) continue;
        seen.add(c.players);
        const [home, away] = [0, 1].map((side) => c.players.filter((p) => p.side === side)) as [typeof c.players, typeof c.players];
        if (c.players.length === 4) doubles++;
        else singles++;
        for (const pair of [home, away]) {
          if (new Set(pair.map((p) => p.shirt)).size !== 1) problems.add("partners in different colours");
          if (pair.length === 2 && (!pair[0]!.team || pair[0]!.team !== pair[1]!.team)) problems.add("not a pair");
          if (pair.length === 1 && pair[0]!.team) problems.add("half a pair");
        }
        if (!toldApart(Number(home[0]!.shirt), Number(away[0]!.shirt))) alike++;
      }
    }
    expect([...problems]).toEqual([]);
    expect(doubles).toBeGreaterThan(5);
    // Nobody plays singles, not even to warm up.
    expect(singles).toBe(0);
    // Now and then only two are waiting, and theirs are not far apart.
    expect(alike / (doubles + singles)).toBeLessThan(0.1);
  });

  it("has a match on every match court from the first moment", () => {
    const hall = createHall(11, "tournament");
    expect(hall.courts.every((c) => c.players.length >= 2)).toBe(true);
    expect(hall.courts.filter((c) => !c.warmUp).every((c) => c.score[0] + c.score[1] > 0)).toBe(true);
  });
});

describe("the moments", () => {
  const scoreOf = (c: Court) => c.score.join("-");

  it("happen soon enough to be seen, one at a time, and never leave anyone stuck", LONG, () => {
    const hall = createHall(11, "tournament");
    const first: Record<string, number> = {};
    const count: Record<string, number> = { stray: 0, lastCall: 0, injury: 0, retired: 0, close: 0 };
    const problems = new Set<string>();
    const stopped = new Map<number, number>();
    const arriving = new Map<number, number>();
    let before = { angry: false, calling: false, aid: false, close: null as Court | null };
    const retired = hall.courts.map(() => false);
    for (let k = 0; k < 12 * MINUTE; k++) {
      hall.step(STEP);
      const seen = (what: string) => {
        count[what]!++;
        first[what] ??= hall.time;
      };
      const now = {
        angry: hall.courts.some((c) => c.players.some((p) => p.mark === "#")),
        calling: signsOf(hall).scoreboard.endsWith("LAST CALL"),
        aid: hall.walkers.some((w) => w.mark === "+"),
        close: hall.nailBiter,
      };
      if (now.angry && !before.angry) seen("stray");
      if (now.calling && !before.calling) seen("lastCall");
      if (now.aid && !before.aid) seen("injury");
      if (now.close && !before.close) seen("close");
      before = now;
      hall.courts.forEach((c, i) => {
        if (c.retired && !retired[i]) seen("retired");
        retired[i] = c.retired;
        stopped.set(c.n, c.state === "stopped" ? (stopped.get(c.n) ?? 0) + STEP : 0);
        arriving.set(c.n, c.state === "arriving" ? (arriving.get(c.n) ?? 0) + STEP : 0);
        if (stopped.get(c.n)! > 35) problems.add(`court ${c.n} stopped for good`);
        if (arriving.get(c.n)! > 70) problems.add(`court ${c.n} still waiting for its players`);
      });
      for (const w of hall.walkers) if (w.path.length === 0 && w.wait <= 0 && !w.then && !w.sitting && w.pressing === null && !w.gone && !w.hopping && w.kind === "volunteer" && w.giving < -8) problems.add("a volunteer with nothing to do");
    }
    expect([...problems]).toEqual([]);
    expect(first.stray).toBeLessThan(20);
    expect(first.close).toBeLessThan(60);
    expect(first.lastCall).toBeLessThan(75);
    expect(first.injury).toBeLessThan(100);
    expect(count.stray).toBeGreaterThan(8);
    expect(count.lastCall).toBeGreaterThan(9);
    expect(count.injury).toBeGreaterThan(3);
    expect(count.retired).toBeGreaterThan(0);
    expect(count.retired).toBeLessThan(count.injury!);
  });

  it("hold up play for five to six seconds when a shuttle goes astray, and less on a warm-up court", LONG, () => {
    for (const dt of [1 / 60, STEP, 0.05]) {
      const hall = createHall(11, "tournament");
      const since = new Map<Court, { from: number; hurt: boolean; warm: boolean }>();
      const took: number[] = [];
      const short: number[] = [];
      for (let t = 0; t < 8 * 60; t += dt) {
        hall.step(dt);
        // Courts that stopped at the same moment stopped for the same shuttle.
        for (const c of hall.courts) {
          if (c.state === "stopped") {
            const one = since.get(c) ?? { from: hall.time, hurt: false, warm: false };
            one.hurt ||= c.players.some((p) => p.hurt || p.hopping && p.mark === null && !c.flight);
            one.warm ||= hall.courts.some((o) => o.warmUp && o.state === "stopped" && o.col === c.col && Math.abs(o.row - c.row) === 1);
            since.set(c, one);
          } else if (since.has(c)) {
            const { from, hurt, warm } = since.get(c)!;
            since.delete(c);
            if (!hurt && !c.warmUp) (warm ? short : took).push(hall.time - from);
          }
        }
      }
      expect(took.length).toBeGreaterThan(10);
      // The court it landed on is free a little sooner than the one it came from.
      expect(Math.min(...took)).toBeGreaterThan(4);
      expect(Math.max(...took)).toBeLessThan(6.2);
      expect(Math.max(...took)).toBeGreaterThan(5);
      expect(Math.max(0, ...short)).toBeLessThan(6.2);
    }
  });

  it("send at least two shuttles astray in every full match", LONG, () => {
    for (const dt of [1 / 60, STEP]) {
      const hall = createHall(11, "tournament");
      const playing = new Map<Court, { players: Player[]; strays: number; full: boolean; flight: unknown }>();
      const done: number[] = [];
      for (let t = 0; t < 14 * 60; t += dt) {
        hall.step(dt);
        for (const c of hall.courts) {
          if (c.warmUp) continue;
          const one = playing.get(c);
          if (one && c.state === "handshake" && one.players === c.players) {
            if (one.full && !c.retired) done.push(one.strays);
            playing.delete(c);
          } else if (c.players.length > 0 && c.state !== "handshake" && one?.players !== c.players) playing.set(c, { players: c.players, strays: 0, full: c.score[0] + c.score[1] === 0, flight: null });
          const now = playing.get(c);
          if (now && c.flight?.stray && c.flight !== now.flight) {
            now.flight = c.flight;
            now.strays++;
          }
        }
      }
      expect(done.length).toBeGreaterThan(5);
      expect(Math.min(...done)).toBeGreaterThanOrEqual(2);
    }
  });

  it("have a last call every half a minute or so for as long as mid-tournament lasts", LONG, () => {
    for (const dt of [1 / 60, STEP, 0.05]) {
      const hall = createHall(11, "tournament");
      const calls = new Set<string>();
      let was = "";
      while (!hall.over && hall.time < 400) {
        hall.step(dt);
        const said = signsOf(hall).scoreboard;
        if (said.endsWith("LAST CALL") && said !== was) calls.add(`${said} ${Math.round(hall.time)}`);
        was = said;
      }
      expect(calls.size).toBeGreaterThanOrEqual(4);
    }
  });

  it("play the point again after a stray shuttle: no score changes on either court", LONG, () => {
    const hall = createHall(11, "tournament");
    const held = new Map<Court, string>();
    let strays = 0;
    let changed = 0;
    let hopping = 0;
    let calm = 0;
    for (let k = 0; k < 6 * MINUTE; k++) {
      hall.step(STEP);
      for (const c of hall.courts) {
        // The angry hop about, on and off, for as long as they are angry.
        for (const p of c.players) {
          if (p.mark === "#") hopping += Number(p.hopping);
          else if (c.state === "stopped" && p.hopping && !hall.walkers.some((w) => w.box)) calm++;
        }
        if (c.state === "handshake") held.delete(c);
        if (c.state === "stopped" && !held.has(c)) held.set(c, scoreOf(c));
        if (c.state === "serve" && held.has(c)) {
          if (held.get(c) !== scoreOf(c)) changed++;
          held.delete(c);
          strays++;
        }
      }
    }
    expect(strays).toBeGreaterThan(6);
    expect(changed).toBe(0);
    expect(hopping).toBeGreaterThan(100);
    expect(calm).toBe(0);
  });

  it("have a shuttle knocked back from a warm-up court, where nobody is angry", LONG, () => {
    const hall = createHall(11, "tournament");
    const warmUps = hall.courts.filter((c) => c.warmUp);
    let angry = 0;
    let disturbed = 0;
    let longest = 0;
    let stopped = 0;
    for (let k = 0; k < 15 * MINUTE; k++) {
      hall.step(STEP);
      if (warmUps.some((c) => c.players.some((p) => p.mark !== null || p.fedUp))) angry++;
      const now = warmUps.some((c) => c.state === "stopped");
      if (now && stopped === 0) disturbed++;
      stopped = now ? stopped + STEP : 0;
      longest = Math.max(longest, stopped);
    }
    expect(disturbed).toBeGreaterThan(0);
    expect(angry).toBe(0);
    expect(longest).toBeLessThan(9);
  });

  it("gather players behind the back lines at twenty all, and the audience at the front, until it is over", LONG, () => {
    const hall = createHall(11, "tournament");
    while (!hall.nailBiter && hall.time < 120) hall.step(STEP);
    const court = hall.nailBiter!;
    expect(Math.min(...court.score)).toBeGreaterThanOrEqual(20);
    const face = court.col === 0 ? 0 : 2;
    const inFront = () => hall.crowd.filter((p) => p.state === "front" && !p.returning && p.way.length === 0).map(spotOf);
    let most = 0;
    let front = 0;
    let onBoard = true;
    const problems = new Set<string>();
    while (hall.nailBiter === court && hall.time < 400) {
      hall.step(STEP);
      if (hall.nailBiter === court && !hall.sign) onBoard &&= signsOf(hall).scoreboard.startsWith(`COURT ${court.n}`);
      // Those who have got there, and stand and watch.
      const watching = hall.walkers.filter((w) => w.kind === "player" && !w.sitting && w.path.length === 0 && !w.then && w.y > court.y - 8 && w.y < court.y + COURT_WIDTH + 8 && Math.abs(w.x - court.x - NET_X) < 70);
      most = Math.max(most, watching.length);
      if (watching.some((w) => w.x > court.x - 8 && w.x < court.x + COURT_LENGTH + 7)) problems.add("beside the court, or on it");
      if (watching.some((w) => w.hopping)) problems.add("hopping");
      if (watching.some((w, k) => watching.slice(k + 1).some((o) => Math.hypot(o.x - w.x, o.y - w.y) < 8))) problems.add("on top of each other");
      const there = inFront();
      front = Math.max(front, there.length);
      if (there.some(([x, y]) => standAt(x, y)?.face !== face || standAt(x, y)!.depth > 40 || Math.abs(y - court.y - COURT_MIDDLE) > 40)) problems.add("not at the front, by the court");
      if (new Set(there.map(String)).size !== there.length) problems.add("two in one place");
    }
    expect([...problems]).toEqual([]);
    expect(most).toBeGreaterThanOrEqual(8);
    expect(front).toBeGreaterThan(12);
    expect(onBoard).toBe(true);
    // And back to their own seats.
    for (let k = 0; k < 15 / STEP; k++) hall.step(STEP);
    if (!hall.nailBiter) expect(hall.crowd.filter((p) => p.state !== "in")).toEqual([]);
  });
});

describe("partners", () => {
  /** How far apart the two of a pair are, whenever both are off court or on their way to one, by what they are doing. */
  const apart = (stage: "registration" | "tournament", minutes: number) => {
    const hall = createHall(11, stage);
    const far = { walking: 0, sitting: 0, crowding: 0 };
    let overlapping = 0;
    const all = { walking: 0, sitting: 0, crowding: 0 };
    let fromTwoSides = 0;
    for (let k = 0; k < minutes * MINUTE; k++) {
      hall.step(STEP);
      if (k % 5) continue;
      const pairs = new Map<Team, Walker[]>();
      for (const w of hall.walkers) if (w.team && !w.team.missing && (w.pressing === null || w.wait <= 0)) pairs.set(w.team, [...(pairs.get(w.team) ?? []), w]);
      for (const pair of pairs.values()) {
        const [a, b] = pair;
        // Not those a little late, and not the ones watching a close finish.
        if (!a || !b || a.registered !== b.registered || a.speed > 60 || b.speed > 60) continue;
        const what = a.sitting && b.sitting ? "sitting" : a.pressing !== null ? "crowding" : "walking";
        all[what]++;
        if (what === "walking" && Math.abs(a.x - b.x) < 5 && Math.abs(a.y - b.y) < 5) overlapping++;
        if (Math.hypot(a.x - b.x, a.y - b.y) > (what === "sitting" ? 8 : 30)) far[what]++;
      }
      // Both come on to a court from above, or both from below.
      for (const c of hall.courts) {
        if (c.state !== "arriving" || c.called.length < 4) continue;
        for (const side of [0, 1]) {
          const on = c.called.filter((w, i) => i % 2 === side && courtAt([w.x, w.y])?.n === c.n && !w.arrived);
          if (on.length === 2 && on[0]!.dir !== on[1]!.dir && on.every((w) => w.dir % 2 === 1)) fromTwoSides++;
        }
      }
    }
    return { overlapping: overlapping / all.walking, crowding: far.crowding / Math.max(1, all.crowding), walking: far.walking / all.walking, sitting: far.sitting / all.sitting, fromTwoSides };
  };

  it("keep together on the benches and on their way, and come on to a court from the same side", LONG, () => {
    for (const [stage, minutes] of [["registration", 6], ["tournament", 15]] as const) {
      const { walking, sitting, crowding, overlapping, fromTwoSides } = apart(stage, minutes);
      expect({ stage, walking: walking < 0.02, sitting: sitting < 0.02, crowding: crowding < 0.2, overlapping: overlapping < 0.01, fromTwoSides }).toEqual({ stage, walking: true, sitting: true, crowding: true, overlapping: true, fromTwoSides: 0 });
    }
  });
});

describe("the finals", () => {
  /** Plays them to the end, skipping as the page does. */
  const play = (seed: number, dt: number) => {
    const hall = createHall(seed, "finals");
    const problems = new Set<string>();
    const results: { n: number; score: Score; players: Player[]; winner: Side }[] = [];
    const before = hall.courts.map((c) => c.state);
    let skips = 0;
    let wait = 0;
    let wasOver = 0;
    while (hall.stage === "finals" && hall.time < 600) {
      hall.step(dt);
      if (hall.skip && (wait += dt) > 0.15) {
        hall.skip();
        wait = 0;
        skips++;
        if (hall.courts.some((c) => c.winner !== null)) problems.add("skipped past the end");
      }
      hall.courts.forEach((c, i) => {
        if (c.state === "handshake" && before[i] !== "handshake") results.push({ n: c.n, score: [...c.score], players: c.players, winner: c.score[0] > c.score[1] ? 0 : 1 });
        before[i] = c.state;
        if (c.players.length > 0 && c.n !== 5 && c.n !== 6) problems.add("a match somewhere else");
      });
      const inPlay = hall.courts.filter((c) => isLive(c) && c.state !== "handshake");
      const standing = hall.walkers.filter((w) => w.kind === "player" && !w.sitting && w.path.length === 0 && !w.then && !w.arrived);
      for (const c of inPlay) {
        for (const w of standing) {
          const [x, y] = [w.x - c.x, w.y - c.y];
          if (x > -9 && x < COURT_LENGTH + 8 && y > -21 && y < COURT_WIDTH + 20) problems.add("too close to a sideline");
          if (Math.abs(x - NET_X) < 10 && y < 0 && y > -40) problems.add("in front of the umpire");
        }
      }
    }
    if (hall.stage === "awards") wasOver = hall.time;
    return { hall, problems, results, skips, wasOver };
  };

  it("are two semi-finals, then the winners in the final, with the others gathered round well clear of play", LONG, () => {
    for (const [seed, dt] of [[11, 1 / 60], [11, 1 / 30], [11, 0.05], [5, 1 / 30], [23, 1 / 30], [71, 1 / 30], [104, 1 / 45]] as const) {
      const { hall, problems, results, skips, wasOver } = play(seed, dt);
      expect({ seed, dt, problems: [...problems], skips, courts: results.map((r) => r.n).sort() }).toEqual({ seed, dt, problems: [], skips: 1, courts: [5, 5, 6] });
      for (const { score, winner } of results) expect(winsMatch(score, winner)).toBe(true);
      const shirts = (r: (typeof results)[number], side: Side) => new Set(r.players.filter((p) => p.side === side).map((p) => p.shirt));
      const [a, b, last] = results as [(typeof results)[0], (typeof results)[0], (typeof results)[0]];
      const through = [a, b].map((r) => [...shirts(r, r.winner)][0]);
      const losers = [a, b].map((r) => [...shirts(r, r.winner === 0 ? 1 : 0)][0]);
      expect(last.n).toBe(5);
      expect(new Set(last.players.map((p) => p.shirt))).toEqual(new Set(through));
      expect(hall.podium.first).toBe([...shirts(last, last.winner)][0]);
      expect(hall.podium.second).toBe([...shirts(last, last.winner === 0 ? 1 : 0)][0]);
      expect(new Set(hall.podium.third)).toEqual(new Set(losers));
      expect(wasOver).toBeGreaterThan(80);
      expect(wasOver).toBeLessThan(420);
      // Straight on to the awards, in the same hall: set up and everyone there in seconds, and the right pairs called.
      while (hall.walkers.every((w) => !w.prize) && hall.time < wasOver + 60) hall.step(dt);
      expect(hall.time - wasOver).toBeLessThan(26);
      expect(hall.podiumSet).toMatchObject({ laid: 1, line: true });
      for (let t = 0; t < 18; t += dt) hall.step(dt);
      const prizes = (place: number) => new Set(hall.walkers.filter((w) => w.prize === place).map((w) => w.shirt));
      expect([prizes(1), prizes(2), prizes(3)]).toEqual([new Set([hall.podium.first]), new Set([hall.podium.second]), new Set(hall.podium.third)]);
      expect(hall.walkers.filter((w) => w.prize)).toHaveLength(8);
      expect(signsOf(hall)).toMatchObject({ scoreboard: "CHAMPIONS", counts: "ALL GAMES PLAYED" });
    }
  });

  /** How many of the audience are in the middle of the stands, and how many at their ends, as far back as can be seen. */
  const spread = (hall: Hall) => {
    const at = hall.crowd.filter((p) => p.state === "in" || p.state === "front").map(spotOf).filter(([x, y]) => standAt(x, y) && standAt(x, y)!.depth < 100);
    const middle = COURT_PLACES[4]!.y + COURT_MIDDLE;
    return { middle: at.filter(([, y]) => Math.abs(y - middle) < 60).length, ends: at.filter(([, y]) => Math.abs(y - middle) > 125).length };
  };

  it("have the audience packed in the middle when opened, and on its way there after the matches before", LONG, () => {
    const usual = spread(createHall(11, "tournament"));
    const opened = createHall(11, "finals");
    expect(opened.crowd.filter((p) => p.way.length > 0)).toHaveLength(0);
    expect(spread(opened).middle).toBeGreaterThan(usual.middle * 1.25);
    expect(spread(opened).ends).toBeLessThan(usual.ends * 0.6);
    const after = createHall(11, "finals", undefined, true);
    expect(spread(after).middle).toBe(usual.middle);
    for (let k = 0; k < 14 / STEP; k++) after.step(STEP);
    expect(spread(after)).toEqual(spread(opened));
    // Nobody in anybody's place.
    const spots = after.crowd.map((p) => String(spotOf(p)));
    expect(new Set(spots).size).toBe(spots.length);
  });

  it("gather people on the empty courts beside it, and by the benches in the middle", () => {
    const hall = createHall(11, "finals");
    for (let k = 0; k < 5 / STEP; k++) hall.step(STEP);
    const players = hall.walkers.filter((w) => w.kind === "player");
    expect([3, 4, 7, 8].every((n) => players.filter((w) => courtAt([w.x, w.y])?.n === n).length >= 4)).toBe(true);
    expect(players.filter((w) => Math.abs(w.x - MIDDLE_X) < 40).length).toBeGreaterThanOrEqual(8);
    expect(players.length).toBe(40);
    expect(signsOf(hall)).toMatchObject({ counts: "SEMI-FINALS" });
  });

  it("send those at the semi-final that ends first to the other one, and everyone to the final when that is over", LONG, () => {
    for (const seed of [11, 5, 23, 71]) {
      const hall = createHall(seed, "finals");
      const semis = [hall.courts[4]!, hall.courts[5]!];
      const round = (c: Court) => hall.walkers.filter((w) => w.kind === "player" && !w.sitting && Math.abs(w.x - c.x - NET_X) < 68 && Math.abs(w.y - c.y - COURT_MIDDLE) < 62).length;
      while (semis.every((c) => c.players.length > 0)) hall.step(STEP);
      const on = semis.find((c) => c.players.length > 0)!;
      const ended = hall.time;
      while (on.state !== "handshake" && hall.time < ended + 12) hall.step(STEP);
      // Given the time to get there.
      if (hall.time >= ended + 12) expect(round(on)).toBeGreaterThanOrEqual(36);
      while (!(hall.courts[4]!.players.length > 0 && hall.courts[5]!.players.length === 0 && isLive(hall.courts[4]!) && hall.caption === "FINAL") && hall.time < 400) hall.step(STEP);
      for (let k = 0; k < 5 / STEP; k++) hall.step(STEP);
      expect(round(hall.courts[4]!) + hall.walkers.filter((w) => w.kind === "player" && w.sitting).length).toBeGreaterThanOrEqual(42);
    }
  });
});

describe("a rally", () => {
  it("is over in fewer than four shots one time in four, and in fewer than eight every other time", LONG, () => {
    const hall = createHall(11, "tournament");
    const lengths: number[] = [];
    const before = hall.courts.map((c) => c.state);
    let jumps = 0;
    const was = new Map<Player, readonly [number, number]>();
    for (let k = 0; k < 20 * MINUTE; k++) {
      hall.step(STEP);
      hall.courts.forEach((c, i) => {
        if (!c.warmUp && c.state === "dead" && before[i] === "flight") lengths.push(c.rally);
        for (const p of c.players) {
          // Nobody is suddenly somewhere else.
          const [x, y] = was.get(p) ?? [p.x, p.y];
          if (before[i] === "flight" && Math.hypot(p.x - x, p.y - y) > 6) jumps++;
          was.set(p, [p.x, p.y]);
        }
        before[i] = c.state;
      });
    }
    const share = (under: number) => lengths.filter((n) => n < under).length / lengths.length;
    expect(lengths.length).toBeGreaterThan(400);
    expect(share(4)).toBeGreaterThan(0.21);
    expect(share(4)).toBeLessThan(0.32);
    expect(share(8)).toBeGreaterThan(0.46);
    expect(share(8)).toBeLessThan(0.61);
    expect(jumps / lengths.length).toBeLessThan(0.02);
  });
});

describe("a serve", () => {
  it("goes from the server's box to the one diagonally opposite, where the receiver is: right-hand boxes on an even score, left on an odd one", LONG, () => {
    const wrong = new Set<string>();
    let serves = 0;
    const doubles = new Set<boolean>();
    for (const stage of ["tournament", "finals", "registration"] as const) {
      const hall = createHall(11, stage);
      const before = hall.courts.map((c) => c.state);
      for (let k = 0; k < (stage === "finals" ? 2 : 6) * MINUTE; k++) {
        hall.step(STEP);
        hall.skip?.();
        hall.courts.forEach((c, i) => {
          const was = before[i];
          before[i] = c.state;
          if (c.state !== "flight" || was !== "serve") return;
          const f = c.flight!;
          serves++;
          doubles.add(c.players.length === 4);
          const { hitter, receiver } = f;
          const even = c.score[hitter.side] % 2 === 0;
          /** The half of the court that is on someone's right: lower for those on the left of the net, upper for the others. */
          const onRight = (side: Side, y: number) => (side === 0 ? y > COURT_MIDDLE : y < COURT_MIDDLE);
          if (hitter.side !== c.server || receiver.side === hitter.side) wrong.add("by the wrong side");
          if (onRight(hitter.side, hitter.y - c.y) !== even) wrong.add("from the wrong box");
          if (onRight(receiver.side, receiver.y - c.y) !== even) wrong.add("receiver in the wrong box");
          if (onRight(receiver.side, f.toY) !== even) wrong.add("into the wrong box");
          if (Math.abs(f.toX - NET_X) < 13.8 || Math.abs(f.toX - NET_X) > 47) wrong.add("short or long");
          if (Math.abs(hitter.x - c.x - NET_X) < 13.8) wrong.add("from over the short line");
        });
      }
    }
    expect([...wrong]).toEqual([]);
    expect(serves).toBeGreaterThan(400);
    expect([...doubles]).toEqual([true]);
  });
});

describe("the day", () => {
  it("goes on to the finals after some minutes of play, not in the middle of something", LONG, () => {
    for (const [stage, from, to] of [["registration", 325, 420], ["tournament", 270, 370]] as const) {
      const hall = createHall(11, stage);
      let lonely = 0;
      while (!hall.over && hall.time < 600) {
        hall.step(STEP);
        if (hall.walkers.some((w) => w.mark === "...")) lonely = hall.time;
      }
      expect(hall.time).toBeGreaterThan(from);
      expect(hall.time).toBeLessThan(to);
      expect(hall.nailBiter).toBeNull();
      expect(hall.courts.some((c) => c.state === "stopped")).toBe(false);
      // Those left on their own have gone home by then.
      if (stage === "registration") expect(lonely).toBeLessThan(hall.time - 5);
    }
  });

  it("ends when the awards are over: 10 to 15 seconds after the champions have the cup people start to leave, then those who ran it, until the hall is empty", LONG, () => {
    for (const opening of ["awards", "finals"] as const) {
      const hall = createHall(11, opening);
      const run = (until: () => boolean) => {
        const from = hall.time;
        while (!until() && hall.time < from + 400) {
          hall.step(STEP);
          hall.skip?.();
        }
        return hall.time;
      };
      const cup = run(() => hall.walkers.some((w) => w.cup));
      expect(hall.walkers.filter((w) => w.kind === "player")).toHaveLength(48);
      const leaving = run(() => signsOf(hall).scoreboard === "TOURNAMENT OVER");
      expect(leaving - cup).toBeGreaterThan(10);
      expect(leaving - cup).toBeLessThan(15);
      const playersGone = run(() => hall.walkers.every((w) => w.kind !== "player"));
      expect(hall.desk.length + hall.walkers.length).toBeGreaterThan(4);
      const over = run(() => hall.over);
      expect(over).toBeGreaterThan(playersGone);
      expect(over - leaving).toBeLessThan(42);
      expect(hall.walkers).toHaveLength(0);
      expect(hall.desk).toHaveLength(0);
      expect(hall.crowd.filter((p) => p.state !== "out")).toHaveLength(0);
      expect(hall.podiumSet).toEqual({ laid: 0, tableAt: null, line: false });
    }
  });
});

describe("awards", () => {
  it("call up both pairs in third, then second, then the champions, in the colours they played in, with no match going on", () => {
    const podium = { first: 2, second: 7, third: [10, 1] } as const;
    const hall = createHall(11, "awards", podium);
    // Nothing is set up yet.
    expect(hall.podiumSet).toMatchObject({ laid: 0, line: false });
    const order: number[] = [];
    let played = 0;
    for (let k = 0; k < 32 / STEP; k++) {
      hall.step(STEP);
      if (hall.courts.some((c) => c.players.length > 0 || c.state !== "empty")) played++;
      for (const w of hall.walkers) if (w.prize && !order.includes(w.prize)) order.push(w.prize);
    }
    expect(order).toEqual([3, 2, 1]);
    expect(played).toBe(0);
    expect(hall.over).toBe(false);
    expect(hall.walkers.filter((w) => w.kind === "presenter")).toHaveLength(2);
    expect(signsOf(hall)).toMatchObject({ scoreboard: "CHAMPIONS", counts: "ALL GAMES PLAYED" });
    const shirts = (place: number) => hall.walkers.filter((w) => w.prize === place).map((w) => w.shirt);
    expect([shirts(1), shirts(2), shirts(3)]).toEqual([[2, 2], [7, 7], [10, 10, 1, 1].sort((a, b) => [10, 1].indexOf(a) - [10, 1].indexOf(b))]);
    expect(hall.walkers.filter((w) => w.cup)).toHaveLength(1);
    // Everyone with a prize stands clear of the others, and stays.
    const winners = hall.walkers.filter((w) => w.prize);
    winners.forEach((a, k) => winners.slice(k + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(7)));
  });
});
