import { WATCH_FROM, type Point } from "./layout";
import type { Court, Kit } from "./sim";
import type { Direction } from "./sprites";

// Where people stand round a court to watch a match, two by two.

export type From = keyof typeof WATCH_FROM;

export interface Place {
  court: Court;
  spots: readonly Point[];
  facing: Direction;
}

const FACING: Readonly<Record<From, Direction>> = { left: 0, right: 2, above: 1, below: 3 };

/** The places round a court, the best first: one from each side in turn. */
export function placesRound(court: Court, sides: readonly From[]): Place[] {
  const longest = Math.max(...sides.map((from) => WATCH_FROM[from].length));
  return Array.from({ length: longest }, (_, k) =>
    sides.flatMap((from): Place[] => {
      const two = WATCH_FROM[from][k];
      return two ? [{ court, facing: FACING[from], spots: two.map(([x, y]): Point => [court.x + x, court.y + y]) }] : [];
    }),
  ).flat();
}

/** Pairs who are out by the semi-finals, and have stayed to watch. */
export const PAIRS_WATCHING = 20;

/** The court the final is on, and the places round it. */
export const FINAL_COURT = 5;
export function roundTheFinal(kit: Pick<Kit, "courts">): { court: Court; places: Place[] } {
  const court = kit.courts.find((c) => c.n === FINAL_COURT)!;
  return { court, places: placesRound(court, ["above", "below", "left", "right"]) };
}
