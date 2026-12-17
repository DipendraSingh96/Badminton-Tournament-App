import { AWARDS, COUNTER_Y, DESK, DOOR, ENTRANCE } from "./layout";
import { finals } from "./finals";
import type { Fixture, Kit, Team, Walker } from "./sim";
import { TEAM_COLOURS, toldApart } from "./palette";

// The four parts of a tournament the landing page can show, each as how the
// hall opens and what happens in it by itself. Once play is under way the hall
// looks after itself (see sim.ts).

export type Stage = "registration" | "tournament" | "finals" | "awards";

/**
 * Who turns up, in teams of two. Eight teams all come, though one player in
 * every other team is a little late: their first matches are played. The other
 * eight first matches are byes, as one player isn't there: five come after it,
 * and three never do.
 */
const PLAYERS = 48;
const PLAYED = 4;
/** The byes in the order they are called, by whether the missing player comes in the end. */
const BYES: readonly ("late" | "never")[] = ["late", "late", "never", "late", "never", "late", "never", "late"];
/** The courts the day opens on: the matches played, and the first of the byes. */
const PLAYED_ON = [1, 4, 6, 7];
const BYES_ON = [2, 3, 5, 8];
/** Second matches, by first bye: who the team that was a player short then meets. Nobody meets the same team twice. */
const THEN_MEETS: readonly number[] = [2, 4, 0, 5, 1, 7, 3, 6];

/** Seconds they crowd round the desk before the first of them is dealt with, and between one and the next. */
const CROWDING = 5.5;
const ONE_BY_ONE = 0.4;
/** Of those who come together, a few pairs (or players) take their time. */
const SLOW = 3;
/** Nobody else comes in while the first matches are sorted out. */
const NO_MORE_FOR = 300;
/** Where partners find each other: on the open floor past the desk. */
const MEETING = { x: DESK.x + DESK.w + 14, y: 37, gap: 20 } as const;

function shuffle<T>(list: T[], random: Kit["random"]): void {
  for (let i = list.length - 1; i > 0; i--) {
    const j = random.whole(0, i);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
}

/** The teams and the day's first two rounds. */
function draw(kit: Kit): { teams: Team[]; fixtures: Fixture[]; tardy: Set<Team> } {
  const { random } = kit;
  const team = (missing: Team["missing"] = null): Team => ({ shirt: 0, missing });
  const court = (n: number | undefined) => kit.courts.find((c) => c.n === n) ?? null;
  const tardy = new Set<Team>();
  const played = Array.from({ length: PLAYED }, (_, k): Fixture => {
    const late = team();
    tardy.add(late);
    return { teams: [team(), late], court: court(PLAYED_ON[k]), bye: false, alone: null };
  });
  let met = 0;
  const byes = BYES.map((missing, k): Fixture => {
    const spot = MEETING.x + (missing === "late" ? met++ : 0) * MEETING.gap;
    const short = team(missing);
    return { teams: [team(), short], court: court(BYES_ON[k]), bye: true, alone: missing === "late" ? (w) => reunite(kit, short, w, spot) : null };
  });
  const second = BYES.map(
    (missing, k): Fixture => ({
      teams: [byes[THEN_MEETS[k]!]!.teams[0], byes[k]!.teams[1]],
      court: null,
      bye: missing === "never",
      alone: (w) => giveUp(kit, w),
    }),
  ).sort((a, b) => Number(b.bye) - Number(a.bye));
  const fixtures = [...byes, ...played, ...second];
  const teams = [...new Set(fixtures.flatMap((f) => f.teams))];
  // A colour for each team, dealt again until nobody plays a team in much the same one.
  const colours = Array.from({ length: TEAM_COLOURS }, (_, k) => k);
  for (let deal = 0; deal < 500; deal++) {
    shuffle(colours, random);
    teams.forEach((t, k) => (t.shirt = colours[k % TEAM_COLOURS]!));
    if (fixtures.every(({ teams: [a, b] }) => toldApart(Number(a.shirt), Number(b.shirt)))) break;
  }
  return { teams, fixtures, tardy };
}

/** Too late for the first match: in they run, register, and find their partner, who comes to meet them. */
function reunite(kit: Kit, team: Team, lone: Walker, x: number): void {
  const { random } = kit;
  kit.rest([lone]);
  kit.after(random.between(1, 4), () => {
    const mate = kit.addPlayer([DOOR[0], random.between(ENTRANCE.top + 8, ENTRANCE.bottom - 8)], { shirt: team.shirt, team, speed: 68, mark: "!" });
    const celebrate = () => {
      for (const [w, dir] of [[mate, 0], [lone, 2]] as const) {
        w.dir = dir;
        w.mark = "!!";
        w.hopping = true;
      }
      kit.after(3, () => {
        team.missing = null;
        const court = random.pick(kit.courts);
        for (const w of [mate, lone]) {
          w.mark = null;
          w.hopping = false;
          w.speed = 38;
        }
        kit.sit([mate, lone], court);
      });
    };
    const meet = () => {
      // Their partner may still be on the way to a bench.
      if (!lone.sitting) return kit.after(0.2, meet);
      kit.standUp(lone);
      lone.mark = "!";
      lone.speed = 60;
      kit.walk(lone, [x + 10, MEETING.y], celebrate);
    };
    kit.stroll(mate, [[random.between(DESK.x + 10, DESK.x + DESK.w - 10), COUNTER_Y]], (there) =>
      kit.register(there, (done) =>
        kit.walk(done, [x, MEETING.y], (w) => {
          w.dir = 1;
          meet();
        }),
      ),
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
  const { teams, fixtures, tardy } = draw(kit);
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
    comeIn(team, team.missing || tardy.has(team) ? 1 : 2, slow ? random.between(0, 4) : k * 0.15 + random.between(0, 0.9), slow ? random.between(15, 18) : random.between(36, 50));
  });
  for (const team of tardy) comeIn(team, 1, random.between(9, 16), random.between(60, 72));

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
  kit.fillSeats(14);
}

/** Play is over: everyone gathers by the desk, and third (two pairs), second and first are called up for their prizes. */
function awards(kit: Kit): void {
  const { random, podium } = kit;
  kit.close();
  kit.sign("AWARDS");
  kit.audience(0.58, { perSecond: -0.9, until: 0.12 });
  for (const at of AWARDS.presenters) kit.addPlayer(at, { kind: "presenter", shirt: "muted", dir: 1 });
  // In pairs: the last four in the front row, the champions in the middle, and the rest round them.
  const { x, y, gap, across, deep } = AWARDS.rows;
  const front = [podium.third[0], null, podium.first, podium.second, null, podium.third[1]];
  const others = Array.from({ length: TEAM_COLOURS }, (_, k) => k).filter((k) => !front.includes(k));
  const pairs = Array.from({ length: (across * deep) / 2 }, (_, k): Walker[] => {
    const shirt = front[k] ?? others[k]!;
    const team: Team = { shirt, missing: null };
    const row = Math.floor((k * 2) / across);
    return [0, 1].map((one) => kit.addPlayer([x + ((k * 2) % across) * gap + one * gap + (row % 2) * 3 - 1, y + row * 8], { dir: 3, registered: true, team, shirt }));
  });
  kit.fillSeats(12);
  const called = (shirt: number) => pairs.find(([w]) => w!.shirt === shirt)!;
  const calls = [
    { place: 3, sign: "THIRD PLACE", who: podium.third.flatMap(called), receive: AWARDS.receiveTwo, stand: AWARDS.third },
    { place: 2, sign: "SECOND PLACE", who: called(podium.second), receive: AWARDS.receive, stand: AWARDS.second },
    { place: 1, sign: "CHAMPIONS", who: called(podium.first), receive: AWARDS.receive, stand: AWARDS.first },
  ] as const;
  calls.forEach(({ place, sign, who, receive, stand }, k) => {
    kit.after(2 + k * 5, () => {
      kit.sign(sign);
      who.forEach((w, n) => {
        w.speed = 18;
        kit.stroll(w, [receive[n]!], (there) => {
          there.dir = 3;
          there.wait = 1;
          there.then = () => {
            there.prize = place;
            // One of the champions has the cup.
            there.cup = place === 1 && n === 0;
            if (n === 0) {
              kit.handOver();
              kit.applaud(place === 1 ? 0.8 : 0.5);
            }
            there.wait = 1;
            there.then = () =>
              kit.stroll(there, [stand[n]!], () => {
                there.dir = 1;
              });
          };
        });
      });
      if (place !== 1) return;
      // The applause goes on for the champions.
      const goOn = () => {
        kit.applaud(0.2);
        kit.after(random.between(0.8, 1.4), goOn);
      };
      kit.after(4, goOn);
    });
  });
}

export const openStage: Readonly<Record<Stage, (kit: Kit) => void>> = { registration, tournament, finals, awards };
