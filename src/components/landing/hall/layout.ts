// The hall from above, at 5 pixels a metre. Along the top: the way in from the
// left, the control desk, the place for awards, and the order of play. Under
// them ten courts, two abreast, the bottom two for warming up, with benches at
// both ends of each. Then the clock and the scoreboard, and the audience on
// three sides. Part of the drawing on the landing page, not a tournament's venue.

export type Point = readonly [number, number];

/** A court's playing area, and the cell (its surround) it sits in. */
export const COURT_LENGTH = 67;
export const COURT_WIDTH = 31;
export const CELL_W = 85;
export const CELL_H = 45;
const GAP_Y = 5;
const COLS = 2;
const ROWS = 5;
/** The last row of courts is for warming up. */
export const MATCH_COURTS = COLS * (ROWS - 1);
/** The net, from the court's left edge. */
export const NET_X = 33.5;

/** The stands on either side, deep enough to fade out of sight before they end. */
export const STAND_ROW = 6;
export const STAND_ROWS = 32;
export const STAND_W = STAND_ROW * STAND_ROWS;

/** Between a side stand and the courts: the wall, a bench, and room to walk past it. */
const SIDE_W = 17;
const MIDDLE_W = 52;
const COLUMNS: readonly [number, number] = [STAND_W + SIDE_W, STAND_W + SIDE_W + CELL_W + MIDDLE_W];
export const RIGHT_STAND = COLUMNS[1] + CELL_W + SIDE_W;
export const HALL_W = RIGHT_STAND + STAND_W;
export const LEFT_WALL = STAND_W + 1;
export const RIGHT_WALL = RIGHT_STAND - 2;
export const MIDDLE_X = HALL_W / 2;

const COURTS_Y = 54;
const rowTop = (row: number): number => COURTS_Y + row * (CELL_H + GAP_Y);
const COURTS_BOTTOM = rowTop(ROWS - 1) + CELL_H;
/** The aisle between the top of the hall and the courts. */
export const TOP_AISLE = COURTS_Y - 5;

/** The scoreboard, with the clock on its left and the counts on its right. */
export const SCOREBOARD = { x: MIDDLE_X - 40, y: COURTS_BOTTOM + 11, w: 80, h: 11 } as const;
/** The audience along the bottom starts here and goes on down. */
export const BOTTOM_STAND = SCOREBOARD.y + SCOREBOARD.h + 5;
/** The hall as it has to be seen: three rows of the audience at the bottom. */
export const HALL_H = BOTTOM_STAND + 3 * STAND_ROW;
/** The floor and the side stands carry on above, and all three stands below, for a window taller than the hall. */
export const ABOVE = 60;
export const BELOW = 320;

/** Across the hall: above the first row of courts, between the rows, and below the last. */
export const CROSS_AISLES: readonly number[] = [TOP_AISLE, ...Array.from({ length: ROWS - 1 }, (_, r) => rowTop(r + 1) - GAP_Y / 2), COURTS_BOTTOM + 4];
/** Up and down the hall, on either side of each column of courts, inside the benches. */
export const OUTER_LANES: readonly [number, number] = [COLUMNS[0] - 5, COLUMNS[1] + CELL_W + 5];
export const INNER_LANES: readonly [number, number] = [COLUMNS[0] + CELL_W + 4, COLUMNS[1] - 4];

/** The way in, under the left stand: wide enough for a crowd. */
export const ENTRANCE = { top: 20, bottom: COURTS_Y - 1 } as const;
export const DOOR: Point = [STAND_W - 70, 38];
export const DESK = { x: COLUMNS[0], y: 14, w: 66 } as const;
/** Where someone stands to be served at the desk. */
export const COUNTER_Y = DESK.y + 13;
export const BOARD = { x: COLUMNS[1] + 10, y: 8, w: 62, h: 22, lines: 6 } as const;

/** Four people to a bench. */
const BENCH_SEATS = 4;
const SEAT_GAP = 7;

export interface BenchPlace {
  /** The bench itself. */
  x: number;
  y: number;
  h: number;
  /** Where people sit along it, which way they face, and the lane in front of them. */
  seatX: number;
  seatsY: readonly number[];
  facing: 0 | 2;
  lane: number;
}

/** A bench at each end of every court: against the stands outside, back to back in the middle. */
export const BENCHES: readonly BenchPlace[] = Array.from({ length: ROWS }, (_, row) => {
  const y = rowTop(row) + 9;
  const seatsY = Array.from({ length: BENCH_SEATS }, (_, k) => y + 3 + k * SEAT_GAP);
  const bench = (x: number, seatX: number, facing: 0 | 2, lane: number): BenchPlace => ({ x, y, h: BENCH_SEATS * SEAT_GAP, seatX, seatsY, facing, lane });
  return [
    bench(LEFT_WALL + 2, LEFT_WALL + 5, 0, OUTER_LANES[0]),
    bench(MIDDLE_X - 4, MIDDLE_X - 8, 2, INNER_LANES[0]),
    bench(MIDDLE_X + 1, MIDDLE_X + 8, 0, INNER_LANES[1]),
    bench(RIGHT_WALL - 4, RIGHT_WALL - 5, 2, OUTER_LANES[1]),
  ];
}).flat();

/** Awards: the two presenters with the prizes behind them, the winners in front, and everyone else in rows facing them. */
export const AWARDS = {
  table: { x: MIDDLE_X - 14, y: 2, w: 28, h: 5 },
  presenters: [
    [MIDDLE_X - 6, 12],
    [MIDDLE_X + 6, 12],
  ],
  /** Where a prize is handed over, and where third, second and first stand with theirs. */
  receive: [MIDDLE_X, 20],
  places: { 1: [MIDDLE_X, 21], 2: [MIDDLE_X - 13, 21], 3: [MIDDLE_X + 13, 21] },
  rows: { x: MIDDLE_X - 40, y: 35, gap: 8, across: 11, deep: 2 },
} as const satisfies { [key: string]: unknown; presenters: readonly Point[]; receive: Point };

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
