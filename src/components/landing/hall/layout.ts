// The hall from above, its courts at 7 pixels a metre. Along the top: the way in from the
// left, the control desk, the place for awards, and the order of play. Under
// them ten courts, two abreast, the bottom two for warming up, with benches at
// both ends of each. Then the clock and the scoreboard, and the audience on
// three sides, with the corners cut so the people there face the courts. Part of the drawing on the landing page, not a tournament's venue.

export type Point = readonly [number, number];

const PIXELS_PER_METRE = 7;
export const metres = (n: number): number => n * PIXELS_PER_METRE;

/** A court's playing area, and the cell (its surround) it sits in. */
export const COURT_LENGTH = 95;
export const COURT_WIDTH = 43;
export const CELL_W = 113;
export const CELL_H = 57;
const GAP_Y = 5;
const COLS = 2;
const ROWS = 5;
/** The last row of courts is for warming up. */
export const MATCH_COURTS = COLS * (ROWS - 1);
/** The net, from the court's left edge; and the middle, from its top. */
export const NET_X = (COURT_LENGTH - 1) / 2;
export const COURT_MIDDLE = (COURT_WIDTH - 1) / 2;

/** The stands on either side, deep enough to fade out of sight before they end. */
export const STAND_ROW = 8;
export const STAND_ROWS = 30;
export const STAND_W = STAND_ROW * STAND_ROWS;

/** Between a side stand and the courts: the wall, a bench, and room to walk past it. */
const SIDE_W = 28;
const MIDDLE_W = 70;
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
export const SCOREBOARD = { x: MIDDLE_X - 36, y: COURTS_BOTTOM + 11, w: 72, h: 11 } as const;
/** The audience along the bottom starts here and goes on down. */
export const BOTTOM_STAND = SCOREBOARD.y + SCOREBOARD.h + 5;
/** The hall as it has to be seen: three rows of the audience at the bottom. */
export const HALL_H = BOTTOM_STAND + 3 * STAND_ROW;
/** The floor and the side stands carry on above, and all three stands below, for a window taller than the hall. */
export const ABOVE = 84;
export const BELOW = 320;

/** Across the hall: above the first row of courts, between the rows, and below the last. */
export const CROSS_AISLES: readonly number[] = [TOP_AISLE, ...Array.from({ length: ROWS - 1 }, (_, r) => rowTop(r + 1) - GAP_Y / 2), COURTS_BOTTOM + 4];
/** Up and down the hall, on either side of each column of courts, inside the benches. */
export const OUTER_LANES: readonly [number, number] = [COLUMNS[0] - 9, COLUMNS[1] + CELL_W + 9];
export const INNER_LANES: readonly [number, number] = [COLUMNS[0] + CELL_W + 8, COLUMNS[1] - 8];

/** The way in, under the left stand: wide enough for a crowd. */
export const ENTRANCE = { top: 20, bottom: COURTS_Y - 1 } as const;
/** The far end of it, out of sight where the stands have faded away: where people come from and go to. */
export const DOOR: Point = [STAND_W - 190, 38];
export const DESK = { x: COLUMNS[0], y: 14, w: 86 } as const;
/** The four at the desk: where the first is, and how far apart they are. */
export const DESK_PLACES = { first: 13, gap: 20 } as const;
/** Where someone stands to be served at the desk. */
export const COUNTER_Y = DESK.y + 13;
export const BOARD = { x: COLUMNS[1] + CELL_W - 62, y: 8, w: 62, h: 22, lines: 6 } as const;

/** Five people to a bench. */
const BENCH_SEATS = 5;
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
  const y = rowTop(row) + 11;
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

/** Which way someone in the stands faces: 0 right, 2 left, 3 up; and from the cut corners, 4 down right, 5 down left, 6 up left, 7 up right. */
export type Face = 0 | 2 | 3 | 4 | 5 | 6 | 7;

/** The step forward, towards the courts, for each way of facing. */
export const FORWARD: Readonly<Record<Face, Point>> = { 0: [1, 0], 2: [-1, 0], 3: [0, -1], 4: [1, 1], 5: [-1, 1], 6: [-1, -1], 7: [1, -1] };

/** How much of each corner is cut off, and where the strip of bare floor across the top begins. */
const CUT = 36;
export const TOP_CUT = 32;
export const TOP_EDGE = -14;
/** Where the clock and the counts begin and end, clear of the cut corners. */
export const SIGNS_INSET = CUT - 4;

/** A stairway through one side of the stands: where it leaves the floor, along that side, and how far it shifts for each step back (those at the corners run along the join of two sides). */
interface Stair {
  at: number;
  slope: number;
}

/** One side of the stands: a point on its edge, the way along it, the way back from it, and its stairways. */
interface StandSide {
  start: Point;
  along: Point;
  back: Point;
  length: number;
  stairs: readonly Stair[];
}

const S = Math.SQRT1_2;
/** Two sides meet at 135 degrees: the join moves this far along each for every step back. */
const JOIN = Math.tan(Math.PI / 8);
const LOW = BOTTOM_STAND - CUT;
const HIGH = TOP_EDGE + TOP_CUT;
/** Level with the gaps between the rows of courts. */
const LEVELS = CROSS_AISLES.slice(1, ROWS).map((y): Stair => ({ at: y, slope: 0 }));
const SIDE_STAIRS: readonly Stair[] = [{ at: HIGH, slope: -JOIN }, ...LEVELS, { at: LOW, slope: JOIN }];
const cutCorner = (length: number, far: boolean): readonly Stair[] => [{ at: 0, slope: -JOIN }, ...(far ? [{ at: length, slope: JOIN }] : [])];
const BOTTOM_LENGTH = RIGHT_STAND - STAND_W;

/** The seven sides. Along the two long ones, distances are the hall's own heights. */
const SIDES: Readonly<Record<Face, StandSide>> = {
  0: { start: [STAND_W, 0], along: [0, 1], back: [-1, 0], length: LOW, stairs: SIDE_STAIRS },
  2: { start: [RIGHT_STAND, 0], along: [0, 1], back: [1, 0], length: LOW, stairs: [...SIDE_STAIRS, { at: TOP_AISLE, slope: 0 }] },
  3: {
    start: [STAND_W, BOTTOM_STAND],
    along: [1, 0],
    back: [0, 1],
    length: BOTTOM_LENGTH,
    stairs: [
      { at: CUT, slope: -JOIN },
      { at: BOTTOM_LENGTH / 2 - 50, slope: 0 },
      { at: BOTTOM_LENGTH / 2 + 50, slope: 0 },
      { at: BOTTOM_LENGTH - CUT, slope: JOIN },
    ],
  },
  7: { start: [STAND_W, LOW], along: [S, S], back: [-S, S], length: CUT / S, stairs: cutCorner(CUT / S, true) },
  6: { start: [RIGHT_STAND, LOW], along: [-S, S], back: [S, S], length: CUT / S, stairs: cutCorner(CUT / S, true) },
  4: { start: [STAND_W, HIGH], along: [S, -S], back: [-S, -S], length: TOP_CUT / S, stairs: cutCorner(TOP_CUT / S, false) },
  5: { start: [RIGHT_STAND, HIGH], along: [-S, -S], back: [S, -S], length: TOP_CUT / S, stairs: cutCorner(TOP_CUT / S, false) },
};

/** A point of one side of the stands, so far along it and so far back. */
export function pointInStand(face: Face, along: number, depth: number): Point {
  const { start, along: u, back } = SIDES[face];
  return [start[0] + u[0] * along + back[0] * depth, start[1] + u[1] * along + back[1] * depth];
}

/** How far along a side one of its stairways is, so far back. */
export function stairAlong(face: Face, stair: number, depth: number): number {
  const { at, slope } = SIDES[face].stairs[stair]!;
  return at + slope * depth;
}

/** Half a stairway's width, and the room kept clear of seats beside it. */
const STAIR_HALF = 3;
const STAIR_CLEAR = 6;

export interface StandSpot {
  face: Face;
  /** How far back from the edge of the floor. */
  depth: number;
  row: number;
  /** On a stairway. */
  stair: boolean;
}

/** The place in the stands at a point of the hall; null on the floor. The rows follow the edge of the floor round its corners. */
export function standAt(x: number, y: number): StandSpot | null {
  const left = STAND_W - x;
  const right = x - RIGHT_STAND;
  const low = y - BOTTOM_STAND;
  const high = TOP_EDGE - y;
  // At the top the floor stays narrow above the cut: the bare strip runs between two straight edges.
  const edges: readonly (readonly [number, Face])[] = [
    [left, 0],
    [right, 2],
    [low, 3],
    [(left + CUT + low) * S, 7],
    [(right + CUT + low) * S, 6],
    [Math.min((left + TOP_CUT + high) * S, left + TOP_CUT), 4],
    [Math.min((right + TOP_CUT + high) * S, right + TOP_CUT), 5],
  ];
  const [depth, face] = edges.reduce((best, edge) => (edge[0] > best[0] ? edge : best));
  if (depth < 0) return null;
  const { start, along } = SIDES[face];
  const at = (x - start[0]) * along[0] + (y - start[1]) * along[1];
  const stair = SIDES[face].stairs.some((_, k) => Math.abs(at - stairAlong(face, k, depth)) <= STAIR_HALF);
  return { face, depth, row: Math.floor(depth / STAND_ROW), stair };
}

/** Is a point in the way in, which runs under the left stand? */
export const inEntrance = (x: number, y: number, margin = 0): boolean => x < STAND_W && y > ENTRANCE.top - margin && y < ENTRANCE.bottom + margin;

export interface StandSeat {
  x: number;
  y: number;
  face: Face;
  depth: number;
  row: number;
  /** How far along its side it is, and the stairway its people use. */
  along: number;
  stair: number;
}

/** Every seat in the stands, row by row from the floor on each side, clear of the stairways. */
export const STAND_SEATS: readonly StandSeat[] = ([0, 2, 3, 4, 5, 6, 7] as const).flatMap((face) => {
  const seats: StandSeat[] = [];
  const { length, stairs } = SIDES[face];
  const reach = face === 0 || face === 2 ? ABOVE : 0;
  for (let row = 0; row < BELOW / STAND_ROW; row++) {
    const depth = (row + 0.5) * STAND_ROW;
    for (let t = -depth - reach; t < length + depth; t += 7) {
      const along = t + (row % 2) * 3;
      const [x, y] = pointInStand(face, along, depth).map(Math.round) as [number, number];
      if (x < 2 || x > HALL_W - 2 || y < 2 - ABOVE || y > HALL_H + BELOW - 2 || inEntrance(x, y, 3)) continue;
      const spot = standAt(x, y);
      if (spot?.face !== face || spot.row !== row) continue;
      const away = stairs.map((_, k) => Math.abs(stairAlong(face, k, depth) - along));
      if (Math.min(...away) < STAIR_CLEAR) continue;
      // The nearest stairway that isn't on the far side of the way in.
      const reachable = stairs.map((_, k) => k).filter((k) => face !== 0 || stairAlong(face, k, depth) < ENTRANCE.top === along < ENTRANCE.top);
      seats.push({ x, y, face, depth, row, along, stair: reachable.reduce((best, k) => (away[k]! < away[best]! ? k : best)) });
    }
  }
  return seats;
});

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
