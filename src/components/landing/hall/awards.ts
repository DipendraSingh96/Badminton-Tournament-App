import { AWARDS, DESK, type Point } from "./layout";
import { TEAM_COLOURS } from "./palette";
import { roundTheFinal } from "./places";
import type { Kit, Team, Walker } from "./sim";

// The awards: the desk sets up a podium, everyone comes over from the final,
// and third (two pairs), second and first are called up for their prizes.

/** Places in the rows kept for the last four, by pairs: in the middle of the front one. */
const FOR_THE_LAST_FOUR = { third: [4, 7], first: 5, second: 6 } as const;
/** Seconds after which the prizes are given, even if someone is still on the way. */
const WAIT_AT_MOST = 16;

/** Two of the desk carry the table over and stay to give the prizes; a third rolls out the mat. */
function setUp(kit: Kit): void {
  const set = kit.toAwards();
  const { table, mat, presenters } = AWARDS;
  const from = DESK.x + DESK.w - 24;
  const ends = [-4, table.w + 3];
  const carriers = ends.map((end) => kit.addPlayer([from + end, table.y + 3], { kind: "presenter", shirt: "muted", speed: 22, dir: 0 }));
  let carrying = true;
  const carry = () => {
    if (!carrying) return;
    set.tableAt = [carriers[0]!.x - ends[0]!, table.y];
    kit.after(0, carry);
  };
  carry();
  carriers.forEach((w, k) =>
    kit.stroll(w, [[table.x + ends[k]!, table.y + 3]], () => {
      carrying = false;
      set.tableAt = [table.x, table.y];
      w.wait = 0.5;
      w.then = () => {
        const side = presenters[k]![0] + (k ? 13 : -13);
        kit.stroll(w, [[side, w.y], [side, presenters[k]![1]], presenters[k]!], (there) => {
          there.dir = 1;
        });
      };
    }),
  );
  const roller = kit.addPlayer([DESK.x + DESK.w + 4, mat.y + mat.h / 2], { kind: "volunteer", shirt: "knockout", speed: 34 });
  const roll = () => {
    set.laid = Math.max(set.laid, Math.min(1, (roller.x - mat.x) / mat.w));
    if (set.laid < 1) return kit.after(0, roll);
    set.line = true;
    kit.stroll(roller, [[roller.x + 6, 33], [DESK.x + DESK.w - 8, 33], [DESK.x + DESK.w - 8, DESK.y + 13]], (w) => {
      w.gone = true;
    });
  };
  kit.stroll(roller, [[mat.x + mat.w + 1, roller.y]], () => undefined);
  roll();
}

/** Everyone over to the rows, then the prizes. */
export function ceremony(kit: Kit, pairs: readonly (readonly Walker[])[]): void {
  const { random } = kit;
  const { first, second, third } = kit.podium;
  kit.caption(null);
  kit.say("", 0);
  kit.sign("AWARDS");
  setUp(kit);

  const { x, y, gap, across, deep } = AWARDS.rows;
  const kept = new Map<number, number>([
    [third[0], FOR_THE_LAST_FOUR.third[0]],
    [third[1], FOR_THE_LAST_FOUR.third[1]],
    [first, FOR_THE_LAST_FOUR.first],
    [second, FOR_THE_LAST_FOUR.second],
  ]);
  const taken = new Set(kept.values());
  const free = Array.from({ length: (across * deep) / 2 }, (_, k) => k).filter((k) => !taken.has(k));
  const shirtOf = (who: readonly Walker[]) => Number(who[0]!.shirt);
  let onTheWay = pairs.length * 2;
  for (const who of pairs) {
    const k = kept.get(shirtOf(who)) ?? free.shift()!;
    const row = Math.floor((k * 2) / across);
    const at = [0, 1].map((one): Point => [x + ((k * 2) % across) * gap + one * gap + (row % 2) * 3 - 1, y + row * 8]);
    // Those with further to go hurry.
    const speed = Math.max(40, (Math.abs(who[0]!.x - at[0]![0]) + Math.abs(who[0]!.y - at[0]![1])) / random.between(5.5, 7.5));
    for (const w of who) {
      kit.standUp(w);
      Object.assign(w, { mark: null, sad: false, hopping: false, cheering: false, speed });
    }
    kit.goTogether(who, at, (w) => {
      w.dir = 3;
      onTheWay--;
    });
  }

  let waited = 0;
  const begin = () => {
    waited += 0.2;
    if (onTheWay > 0 && waited < WAIT_AT_MOST) return kit.after(0.2, begin);
    kit.after(0.8, () => prizes(kit, (shirt) => pairs.find((who) => shirtOf(who) === shirt)!));
  };
  begin();
}

function prizes(kit: Kit, called: (shirt: number) => readonly Walker[]): void {
  const { random } = kit;
  const { first, second, third } = kit.podium;
  const calls = [
    { place: 3, sign: "THIRD PLACE", who: third.flatMap(called), receive: AWARDS.receiveTwo, stand: AWARDS.third },
    { place: 2, sign: "SECOND PLACE", who: called(second), receive: AWARDS.receive, stand: AWARDS.second },
    { place: 1, sign: "CHAMPIONS", who: called(first), receive: AWARDS.receive, stand: AWARDS.first },
  ] as const;
  calls.forEach(({ place, sign, who, receive, stand }, k) => {
    kit.after(k * 5, () => {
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

/** Opened by itself: as the final has just ended, with everyone still round its court. */
export function awards(kit: Kit): void {
  const { first, second, third } = kit.podium;
  kit.close();
  kit.audience(0.58);
  const { court, places } = roundTheFinal(kit);
  const pair = (shirt: number, at: readonly Point[], dir: Walker["dir"]) => {
    const team: Team = { shirt, missing: null };
    return at.map((p) => kit.addPlayer(p, { team, shirt, registered: true, dir }));
  };
  const onCourt = (x: number): Point[] => [12, 30].map((y) => [court.x + x, court.y + y]);
  const last = [pair(first, onCourt(36), 0), pair(second, onCourt(60), 2)];
  const others = Array.from({ length: TEAM_COLOURS }, (_, k) => k).filter((k) => k !== first && k !== second && !third.includes(k));
  const watching = [...third, ...others].flatMap((shirt, k) => (places[k] ? [pair(shirt, places[k].spots, places[k].facing)] : []));
  kit.thinOut(0.9, 0.12);
  ceremony(kit, [...last, ...watching]);
}
