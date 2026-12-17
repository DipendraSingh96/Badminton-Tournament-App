import { AWARDS, COUNTER_Y, DESK, DOOR, ENTRANCE } from "./layout";
import type { Court, Kit, Walker } from "./sim";

// The three parts of a tournament the landing page can show, each as how the
// hall opens and what happens in it by itself. Once play is under way the hall
// looks after itself (see sim.ts).

export type Stage = "registration" | "tournament" | "awards";

/** Players entered, in teams of two; and the two who never come, from two different teams: their place in the order of the first matches. */
const PLAYERS = 48;
const ABSENT: readonly number[] = [4 * 2 + 3, 4 * 5 + 3];
/** Seconds they crowd round the desk before the first of them is dealt with, and between one and the next. */
const CROWDING = 5.5;
const ONE_BY_ONE = 0.4;
/** Of those who come: a few late and in a hurry, and a few who take their time. The rest come in together. */
const LATE = 6;
const SLOW = 5;

/** The doors open: players press round the desk, and go to the benches one by one; the audience drifts in. */
function registration(kit: Kit): void {
  const { random } = kit;
  kit.sign("REGISTRATION OPEN");
  kit.expect(PLAYERS);
  kit.audience(0.1, { perSecond: 1.5, until: 1 });
  kit.holdArrivals(90);
  // The first matches, four to a court, in the order people register; the absent leave a gap in theirs.
  const places: Court[] = [];
  const matchCourts = kit.courts.filter((c) => !c.warmUp);
  matchCourts.forEach((c, m) => {
    const coming = [0, 1, 2, 3].filter((k) => !ABSENT.includes(m * 4 + k));
    c.fresh = true;
    c.due = coming.length;
    c.timer = random.between(0.2, 1);
    for (let k = 0; k < coming.length; k++) places.push(c);
  });
  const register = (w: Walker) => {
    const court = places.shift();
    court?.booked.push(w);
    kit.register(w, court);
  };

  const players: Walker[] = [];
  const coming = PLAYERS - ABSENT.length;
  for (let k = 0; k < coming; k++) {
    const late = k >= coming - LATE;
    const slow = !late && k >= coming - LATE - SLOW;
    players.push(
      kit.addPlayer([DOOR[0] - random.between(0, 14), random.between(ENTRANCE.top + 4, ENTRANCE.bottom - 4)], {
        // Into the hall when the wait is over: until then they are still outside.
        wait: late ? random.between(6, 15) : slow ? random.between(0, 4) : k * 0.1 + random.between(0, 0.9),
        speed: late ? random.between(60, 72) : slow ? random.between(15, 18) : random.between(36, 50),
        pressing: random.between(DESK.x - 4, DESK.x + DESK.w + 8),
      }),
    );
  }
  const atDesk = (w: Walker) => w.pressing !== null && w.wait <= 0 && w.y < COUNTER_Y + 9 && w.x > DESK.x - 6;
  const serveNext = () => {
    const left = players.filter((w) => w.pressing !== null);
    if (left.length === 0) return;
    // Whoever has got nearest the desk.
    const near = left.filter(atDesk).sort((a, b) => a.y - b.y)[0];
    if (near) register(near);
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

/** Play is over: everyone gathers by the desk, and third, second and first are called up for their prizes. */
function awards(kit: Kit): void {
  const { random } = kit;
  kit.close();
  kit.sign("AWARDS");
  kit.audience(0.58, { perSecond: -0.9, until: 0.12 });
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
      w.speed = 18;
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
