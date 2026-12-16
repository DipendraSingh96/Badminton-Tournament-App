// The hall from above, at 5 pixels a metre: eight courts in two rows of four,
// aisles around them, stands along the top and bottom, and a service strip
// under the courts (warm-up, call area, order of play, control desk). Part of
// the drawing on the landing page, not a tournament's venue.

export type Point = readonly [number, number];

/** A court's playing area, and the cell (its surround) it sits in. */
export const COURT_LENGTH = 67;
export const COURT_WIDTH = 31;
export const CELL_W = 85;
export const CELL_H = 45;
const GAP_X = 6;
const GAP_Y = 10;
const COURTS_X = 12;
export const COURTS_Y = 34;
export const COLS = 4;
export const ROWS = 2;
/** The net, from the court's left edge. */
export const NET_X = 33.5;

export const COURTS_BOTTOM = COURTS_Y + ROWS * CELL_H + (ROWS - 1) * GAP_Y;
/** The aisle between the courts and the service strip. */
export const MAIN_AISLE = COURTS_BOTTOM + 5;
export const SERVICE_Y = MAIN_AISLE + 6;
export const HALL_H = SERVICE_Y + 58 + 24;
export const RIGHT_WALL = COURTS_X + COLS * CELL_W + (COLS - 1) * GAP_X + 8;
export const HALL_W = RIGHT_WALL + 2;

export const rowTop = (row: number): number => COURTS_Y + row * (CELL_H + GAP_Y);
export const aisleAbove = (row: number): number => (row === 0 ? 29 : rowTop(row) - 5);
export const aisleBelow = (row: number): number => (row === ROWS - 1 ? MAIN_AISLE : rowTop(row) + CELL_H + 5);

/** Where people can walk up and down between the courts. */
export const GAPS: readonly number[] = [COURTS_X - 4, ...Array.from({ length: COLS - 1 }, (_, i) => COURTS_X + (i + 1) * (CELL_W + GAP_X) - 3)];

export const DESK = { x: RIGHT_WALL - 76, y: SERVICE_Y + 16, w: 66 } as const;
export const BOARD = { x: RIGHT_WALL - 150, y: SERVICE_Y + 12, w: 62, h: 22 } as const;
export const BENCH = { x: 132, y: SERVICE_Y + 16 } as const;
export const WARM_UP = { x: 12, y: SERVICE_Y + 10, w: 108, h: 40 } as const;
export const DOOR: Point = [4, MAIN_AISLE];

export interface CourtPlace {
  /** The court's number, from 1. */
  n: number;
  row: number;
  /** The playing area's top left. */
  x: number;
  y: number;
  /** The cell's top left. */
  cellX: number;
  cellY: number;
}

export const COURT_PLACES: readonly CourtPlace[] = Array.from({ length: ROWS * COLS }, (_, k) => {
  const row = Math.floor(k / COLS);
  const cellX = COURTS_X + (k % COLS) * (CELL_W + GAP_X);
  const cellY = rowTop(row);
  return { n: k + 1, row, x: cellX + 9, y: cellY + 7, cellX, cellY };
});
