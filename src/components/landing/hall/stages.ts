import { AWARDS, COUNTER_Y, DESK, DOOR, ENTRANCE, type Point } from "./layout";
import type { Kit, Walker } from "./sim";

// The three parts of a tournament the landing page can show, each as how the
// hall opens and what happens in it by itself. Once play is under way the hall
// looks after itself (see sim.ts).

export type Stage = "registration" | "tournament" | "awards";

/** How many come in together when registration opens. */
const FIRST_CROWD = 32;
/** Seconds they crowd round the desk before the first of them is dealt with, and between one and the next. */
const CROWDING = 5.5;
const ONE_BY_ONE = 0.45;
const BRISK = 36;

/** Where people stand round the desk: the middle of the front row first. */
const CROWD_SPOTS: readonly Point[] = [0, 1, 2, 3].flatMap((row) => {
  const middle = 5;
  return Array.from({ length: 11 }, (_, k) => k)
    .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))
    .map((k): Point => [DESK.x - 10 + k * 8.5 + (row % 2) * 4, COUNTER_Y + row * 6.5]);
});

/** The doors open on an empty hall: a crowd at the desk, then to the benches one by one. */
function registration(kit: Kit): void {
  const { random } = kit;
  kit.sign("REGISTRATION OPEN");
  kit.holdArrivals(30);
  for (const c of kit.courts) {
    c.fresh = !c.warmUp;
    c.timer = random.between(0.2, 2);
  }
  const crowd: Walker[] = [];
  let opened = false;
  const serveNext = () => {
    const next = crowd.shift();
    if (!next) return;
    const counter = Math.min(Math.max(next.x, DESK.x + 4), DESK.x + DESK.w - 4);
    kit.stroll(next, [[counter, COUNTER_Y]], kit.register);
    kit.after(ONE_BY_ONE, serveNext);
  };
  CROWD_SPOTS.slice(0, FIRST_CROWD).forEach((spot, k) => {
    // Several abreast, all the width of the way in.
    const y = random.between(ENTRANCE.top + 4, ENTRANCE.bottom - 4);
    const w = kit.addPlayer([DOOR[0] - k * 3, y], { speed: BRISK * random.between(0.9, 1.1) });
    crowd.push(w);
    kit.stroll(w, [[spot[0] + random.between(-1.5, 1.5), spot[1] + random.between(-1, 1)]], (there) => {
      there.dir = 3;
      if (opened) return;
      opened = true;
      kit.after(CROWDING, serveNext);
    });
  });
}

/** Play in full swing. */
function tournament(kit: Kit): void {
  kit.fillCourts();
  kit.fillSeats(14);
}

/** Play is over: everyone gathers by the desk, and third, second and first are called up for their prizes. */
function awards(kit: Kit): void {
  const { random } = kit;
  kit.close();
  kit.sign("AWARDS");
  kit.fillSeats(12);
  for (const at of AWARDS.presenters) kit.addPlayer(at, { kind: "presenter", shirt: "muted", dir: 1 });
  const { x, y, gap, across, deep } = AWARDS.rows;
  const players: Walker[] = [];
  for (let row = 0; row < deep; row++) {
    for (let k = 0; k < across; k++) players.push(kit.addPlayer([x + k * gap + (row % 2) * 3 - 1, y + row * 8], { dir: 3, registered: true }));
  }
  const calls = [
    { place: 3, sign: "THIRD PLACE", from: 8 },
    { place: 2, sign: "SECOND PLACE", from: 2 },
    { place: 1, sign: "CHAMPION", from: 5 },
  ] as const;
  calls.forEach(({ place, sign, from }, k) => {
    kit.after(2 + k * 5, () => {
      const w = players[from]!;
      kit.sign(sign);
      w.speed = 16;
      kit.stroll(w, [AWARDS.receive], (there) => {
        there.dir = 3;
        there.wait = 1;
        there.then = () => {
          there.prize = place;
          kit.handOver();
          kit.applaud(place === 1 ? 0.8 : 0.5);
          there.wait = 1;
          there.then = () =>
            kit.stroll(there, [AWARDS.places[place]], () => {
              there.dir = 1;
            });
        };
      });
      if (place !== 1) return;
      // The applause goes on for the champion.
      const goOn = () => {
        kit.applaud(0.2);
        kit.after(random.between(0.8, 1.4), goOn);
      };
      kit.after(4, goOn);
    });
  });
}

export const openStage: Readonly<Record<Stage, (kit: Kit) => void>> = { registration, tournament, awards };
