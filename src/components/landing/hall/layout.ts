// The hall from above, at 5 pixels a metre: ten courts, two abreast in five
// rows, the bottom two for warming up. The call area is in the middle aisle,
// the order of play and the control desk along the bottom, and the audience
// on the left and the right. Part of the drawing on the landing page, not a
// tournament's venue.

export type Point = readonly [number, number];

/** A court's playing area, and the cell (its surround) it sits in. */
export const COURT_LENGTH = 67;
export const COURT_WIDTH = 31;
export const CELL_W = 85;
export const CELL_H = 45;
const GAP_Y = 5;
export const COLS = 2;
export const ROWS = 5;
/** The last row of courts is for warming up. */
export const MATCH_COURTS = COLS * (ROWS - 1);
/** The net, from the court's left edge. */
export const NET_X = 33.5;

/** The stands, deep enough to fill a wide panel; a narrow one shows only the rows nearest the courts. */
export const STAND_ROW = 6;
export const STAND_ROWS = 20;
export const STAND_W = STAND_ROW * STAND_ROWS;

/** The middle aisle, with the call area in it. */
const MIDDLE_W = 52;
const COLUMNS: readonly [number, number] = [STAND_W + 8, STAND_W + 8 + CELL_W + MIDDLE_W];
export const LEFT_WALL = STAND_W + 1;
export const RIGHT_STAND = COLUMNS[1] + CELL_W + 8;
export const RIGHT_WALL = RIGHT_STAND - 2;
export const HALL_W = RIGHT_STAND + STAND_W;
const MIDDLE = COLUMNS[0] + CELL_W + MIDDLE_W / 2;

const COURTS_Y = 8;
export const rowTop = (row: number): number => COURTS_Y + row * (CELL_H + GAP_Y);
const COURTS_BOTTOM = rowTop(ROWS - 1) + CELL_H;
/** The aisle along the bottom, from the door. */
export const MAIN_AISLE = COURTS_BOTTOM + 4;
export const SERVICE_Y = MAIN_AISLE + 5;
export const HALL_H = SERVICE_Y + 30;
/** The floor and the stands carry on this far above and below, for a panel taller than the hall. */
export const OVERRUN = 90;

/** Across the hall: above the first row, between the rows, and the main aisle below the last. */
export const CROSS_AISLES: readonly number[] = [5, ...Array.from({ length: ROWS - 1 }, (_, r) => rowTop(r + 1) - GAP_Y / 2), MAIN_AISLE];
/** Up and down the hall: beside the stands, and on either side of the call area. */
export const OUTER_LANES: readonly [number, number] = [COLUMNS[0] - 3, COLUMNS[1] + CELL_W + 3];
export const INNER_LANES: readonly [number, number] = [COLUMNS[0] + CELL_W + 4, COLUMNS[1] - 4];

/** The call area: two benches back to back, a column of seats on each side. */
export const SEATS_PER_SIDE = 9;
export const CALL_AREA = { seatsX: [MIDDLE - 8, MIDDLE + 8], benchesX: [MIDDLE - 4, MIDDLE + 1], top: 70, spacing: 7 } as const;
const CALL_AREA_BOTTOM = CALL_AREA.top + (SEATS_PER_SIDE - 1) * CALL_AREA.spacing;
/** The aisles that go right across, clear of the benches. */
export const CROSSINGS: readonly number[] = CROSS_AISLES.filter((y) => y < CALL_AREA.top - 8 || y > CALL_AREA_BOTTOM + 8);

export const BOARD = { x: COLUMNS[0], y: SERVICE_Y + 10, w: 62, h: 16, lines: 4 } as const;
export const DESK = { x: COLUMNS[1] + 8, y: SERVICE_Y + 16, w: 66 } as const;
/** In from the left, under the stand. */
export const DOOR: Point = [STAND_W - 52, MAIN_AISLE];

export interface CourtPlace {
  /** The court's number, from 1. */
  n: number;
  col: 0 | 1;
  row: number;
  /** For warming up: no umpire, no score. */
  warmUp: boolean;
  /** The playing area's top left. */
  x: number;
  y: number;
  /** The cell's top left. */
  cellX: number;
  cellY: number;
}

export const COURT_PLACES: readonly CourtPlace[] = Array.from({ length: ROWS * COLS }, (_, k) => {
  const row = Math.floor(k / COLS);
  const col = k % COLS === 0 ? 0 : 1;
  const cellX = COLUMNS[col];
  const cellY = rowTop(row);
  return { n: k + 1, col, row, warmUp: k >= MATCH_COURTS, x: cellX + 9, y: cellY + 7, cellX, cellY };
});

/** The court whose cell a point is in. */
export function courtAt([x, y]: Point): CourtPlace | undefined {
  return COURT_PLACES.find((c) => x >= c.cellX && x < c.cellX + CELL_W && y >= c.cellY && y < c.cellY + CELL_H);
}

/** Is a point in the middle aisle, beside the courts? */
export const inMiddle = ([x, y]: Point): boolean => Math.abs(x - MIDDLE) < MIDDLE_W / 2 && y < COURTS_BOTTOM;
export const MIDDLE_X = MIDDLE;
