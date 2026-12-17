import { awards } from "./awards";
import { COUNTER_Y, CROSS_AISLES, DESK, DOOR, ENTRANCE, INNER_LANES, OUTER_LANES, type Point } from "./layout";
import { finals } from "./finals";
import type { Court, Fixture, Kit, Team, Walker } from "./sim";
import type { Direction } from "./sprites";
import { TEAM_COLOURS, toldApart } from "./palette";

// The four parts of a tournament the landing page can show, each as how the
// hall opens and what happens in it by itself. Once play is under way the hall
// looks after itself (see sim.ts).

export type Stage = "registration" | "tournament" | "finals" | "awards";

/**
 * Who turns up, in teams of two: 64 players, so 16 first matches. Five of them
 * are waiting on court for someone who runs on just as they should begin, and
 * three have everyone there. The other eight are byes, as one player isn't
 * there: five come after it, and three never do.
 */
const PLAYERS = 64;
const WAITED_FOR = 5;
const COMPLETE = 3;
/** The byes in the order they are called, by whether the missing player comes in the end. */
const BYES: readonly ("late" | "never")[] = ["late", "never", "late", "late", "never", "late", "never", "late"];
/** The courts the day opens on: those waiting for someone, and the first of the byes. */
const WAITING_ON = [1, 3, 4, 6, 7];
const BYES_ON = [2, 5, 8];
/** Second matches, by first bye: who the team that was a player short then meets. Nobody meets the same team twice. */
const THEN_MEETS: readonly number[] = [4, 0, 3, 5, 2, 7, 1, 6];

/** Seconds they crowd round the desk before the first of them is dealt with, and between one and the next. */
const CROWDING = 5.5;
const ONE_BY_ONE = 0.32;
/** Of those who come together, a few pairs (or players) take their time. */
const SLOW = 3;
/** Nobody else comes in while the first matches are sorted out. */
const NO_MORE_FOR = 300;
/** How fast someone runs who has missed their first match. */
const RUSH = 68;

function shuffle<T>(list: T[], random: Kit["random"]): void {
  for (let i = list.length - 1; i > 0; i--) {
    const j = random.whole(0, i);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
}

/** The teams and the day's first two rounds. */
function draw(kit: Kit): { teams: Team[]; fixtures: Fixture[] } {
  const { random } = kit;
  const team = (missing: Team["missing"] = null): Team => ({ shirt: 0, missing });
  const court = (n: number | undefined) => kit.courts.find((c) => c.n === n) ?? null;
  const waitedFor = Array.from({ length: WAITED_FOR }, (_, k): Fixture => {
    const short = team("soon");
    return { teams: [team(), short], court: court(WAITING_ON[k]), bye: false, waiting: (c) => justInTime(kit, short, c), alone: null };
  });
  const complete = Array.from({ length: COMPLETE }, (): Fixture => ({ teams: [team(), team()], court: null, bye: false, waiting: null, alone: null }));
  const byes = BYES.map((missing, k): Fixture => {
    const short = team(missing);
    return { teams: [team(), short], court: court(BYES_ON[k]), bye: true, waiting: null, alone: missing === "late" ? (w) => reunite(kit, short, w) : null };
  });
  const second = BYES.map(
    (missing, k): Fixture => ({
      teams: [byes[THEN_MEETS[k]!]!.teams[0], byes[k]!.teams[1]],
      court: null,
      bye: missing === "never",
      waiting: null,
      alone: (w) => giveUp(kit, w),
    }),
  ).sort((a, b) => Number(b.bye) - Number(a.bye));
  const fixtures = [...byes, ...waitedFor, ...complete, ...second];
  const teams = [...new Set(fixtures.flatMap((f) => f.teams))];
  // A colour for each team; then some change with each other, until nobody plays a team in much the same one.
  const colours = Array.from({ length: TEAM_COLOURS }, (_, k) => k);
  shuffle(colours, random);
  teams.forEach((t, k) => (t.shirt = colours[k % TEAM_COLOURS]!));
  const alike = () => fixtures.filter(({ teams: [a, b] }) => !toldApart(Number(a.shirt), Number(b.shirt)));
  for (let tries = 0, left = alike(); left.length > 0 && tries < 2000; tries++) {
    const one = random.pick(left).teams[1];
    const two = random.pick(teams);
    [one.shirt, two.shirt] = [two.shirt, one.shirt];
    const now = alike();
    if (now.length <= left.length) left = now;
    else [one.shirt, two.shirt] = [two.shirt, one.shirt];
  }
  return { teams, fixtures };
}

/** A little late: their partner is on court already, at a loss, and the other side has had enough. In they run, register, and straight on. */
function justInTime(kit: Kit, team: Team, c: Court): void {
  const { random } = kit;
  kit.after(random.between(0.5, 3), () => {
    const w = kit.addPlayer([DOOR[0], random.between(ENTRANCE.top + 8, ENTRANCE.bottom - 8)], { shirt: team.shirt, team, speed: RUSH, mark: "!" });
    kit.stroll(w, [[random.between(DESK.x + 10, DESK.x + DESK.w - 10), COUNTER_Y]], (there) =>
      kit.register(there, (done) => {
        done.speed = RUSH;
        kit.join(done, c);
      }),
    );
  });
}

/** Too late for the first match: in they run, register, and dash round the hall looking for their partner, who is waiting on a bench. That is where they meet. */
function reunite(kit: Kit, team: Team, lone: Walker): void {
  const { random } = kit;
  kit.rest([lone]);
  kit.after(random.between(1, 4), () => {
    const mate = kit.addPlayer([DOOR[0], random.between(ENTRANCE.top + 8, ENTRANCE.bottom - 8)], { shirt: team.shirt, team, speed: RUSH, mark: "!" });
    const celebrate = (dir: Direction) => {
      team.missing = null;
      for (const w of [mate, lone]) Object.assign(w, { mark: "!!", hopping: true });
      mate.dir = dir;
      kit.after(3, () => {
        for (const w of [mate, lone]) Object.assign(w, { mark: null, hopping: false, speed: 38 });
        // Next to them, where they have kept a place.
        kit.sit([mate]);
      });
    };
    const find = () => {
      const { seat } = lone;
      // Not sitting down yet: another look round.
      if (!lone.sitting || !seat) return look(1);
      mate.mark = "!";
      kit.walk(mate, [seat.x, seat.y], () => celebrate(seat.dir === 0 ? 2 : 0));
      // Up to them, not on to their lap.
      mate.path[mate.path.length - 1] = [seat.x + (seat.dir === 0 ? 9 : -9), seat.y];
    };
    /** Runs to a corner somewhere in the hall, and looks about; so many times, then they see them. */
    const look = (times: number): void => {
      if (times === 0) return find();
      mate.mark = "!";
      const corner: Point = [random.pick([...INNER_LANES, ...OUTER_LANES]), random.pick(CROSS_AISLES.slice(1, -1))];
      kit.walk(mate, corner, (there) => {
        there.mark = "?";
        there.dir = random.pick([0, 2] as const);
        there.wait = 0.45;
        there.then = () => {
          there.dir = there.dir === 0 ? 2 : 0;
          there.wait = 0.35;
          there.then = () => look(times - 1);
        };
      });
    };
    kit.stroll(mate, [[random.between(DESK.x + 10, DESK.x + DESK.w - 10), COUNTER_Y]], (there) =>
      kit.register(there, (done) => {
        done.speed = RUSH;
        look(random.pick([1, 2]));
      }),
    );
  });
}

/** Two byes against them, and nobody to play with: they trail off home. */
function giveUp(kit: Kit, w: Walker): void {
  w.sad = true;
  w.mark = "...";
  w.speed = 17;
  kit.goHome(w);
}

/** The doors open: players press round the desk, and go to the benches one by one; the audience drifts in. */
function registration(kit: Kit): void {
  const { random } = kit;
  kit.sign("REGISTRATION OPEN");
  kit.expect(PLAYERS);
  kit.audience(0.1, { perSecond: 1.5, until: 1 });
  kit.holdArrivals(NO_MORE_FOR);
  const { teams, fixtures } = draw(kit);
  kit.book(fixtures);

  const players: Walker[] = [];
  /** One of a team, or both side by side. */
  const comeIn = (team: Team, people: number, wait: number, speed: number) => {
    const y = random.between(ENTRANCE.top + 4, ENTRANCE.bottom - 9);
    const pressing = random.between(DESK.x - 4, DESK.x + DESK.w + 3);
    for (let k = 0; k < people; k++) {
      players.push(kit.addPlayer([DOOR[0] - random.between(0, 4), y + k * 6], { team, shirt: team.shirt, wait: wait + k * 0.1, speed, pressing: pressing + k * 5 }));
    }
  };
  // In no order; but those who take their time come last.
  const together = [...teams];
  shuffle(together, random);
  together.forEach((team, k) => {
    const slow = k >= together.length - SLOW;
    comeIn(team, team.missing ? 1 : 2, slow ? random.between(0, 4) : k * 0.12 + random.between(0, 0.9), slow ? random.between(15, 18) : random.between(36, 50));
  });

  const atDesk = (w: Walker) => w.pressing !== null && w.wait <= 0 && w.y < COUNTER_Y + 9 && w.x > DESK.x - 6;
  /** The one of a pair who is next, as their partner has just been dealt with and is waiting for them. */
  let next: { w: Walker; partner: Walker } | null = null;
  const serveNext = () => {
    if (next) {
      const { w, partner } = next;
      next = null;
      kit.register(w, () => kit.sit([partner, w], kit.courtOf(w)));
      kit.after(ONE_BY_ONE, serveNext);
      return;
    }
    const left = players.filter((w) => w.pressing !== null);
    if (left.length === 0) return;
    // Whoever has got nearest the desk; and with them their partner, who has stayed close.
    const partnerOf = (w: Walker) => left.find((o) => o !== w && o.team === w.team && o.wait <= 0);
    const near = left.filter((w) => atDesk(w) && (!partnerOf(w) || atDesk(partnerOf(w)!))).sort((a, b) => a.y - b.y)[0];
    if (near) {
      const partner = partnerOf(near);
      if (partner) next = { w: partner, partner: near };
      kit.register(near, partner ? () => undefined : undefined);
    }
    kit.after(ONE_BY_ONE, serveNext);
  };
  const open = () => {
    if (players.some(atDesk)) kit.after(CROWDING, serveNext);
    else kit.after(0.1, open);
  };
  open();
}

/** Play in full swing. */
function tournament(kit: Kit): void {
  kit.audience(1);
  kit.fillCourts();
  kit.fillSeats(10);
}

export const openStage: Readonly<Record<Stage, (kit: Kit) => void>> = { registration, tournament, finals, awards };
