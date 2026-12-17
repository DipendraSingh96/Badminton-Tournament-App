// The hall from above, its courts at 7 pixels a metre. Along the top: the way
// in from the left, the control desk, the place for awards, and the order of
// play. Under them ten courts, two abreast, the bottom two for warming up,
// with benches at both ends of each; then the clock and the scoreboard. A wall
// above and below, and the audience on the left and the right. Part of the
// drawing on the landing page, not a tournament's venue.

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
/** The walls across the top and the bottom, inside edge to inside edge, and how thick they are. */
export const TOP_WALL = -10;
export const BOTTOM_WALL = SCOREBOARD.y + SCOREBOARD.h + 6;
export const WALL = 3;
/** All there is to see, walls included. */
export const HALL_TOP = TOP_WALL - WALL;
export const HALL_H = BOTTOM_WALL + WALL - HALL_TOP;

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
export const SEAT_GAP = 7;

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

/** Awards: the two presenters with the prizes behind them, the winners in front, and everyone else in rows facing them. Places are for pairs, side by side. */
export const AWARDS = {
  mat: { x: MIDDLE_X - 28, y: 8, w: 58, h: 22 },
  table: { x: MIDDLE_X - 14, y: 2, w: 28, h: 5 },
  presenters: [
    [MIDDLE_X - 6, 12],
    [MIDDLE_X + 6, 12],
  ],
  /** Where prizes are handed over: one pair in the middle, or two. */
  receive: [
    [MIDDLE_X - 5, 20],
    [MIDDLE_X + 5, 20],
  ],
  receiveTwo: [
    [MIDDLE_X - 15, 20],
    [MIDDLE_X - 5, 20],
    [MIDDLE_X + 5, 20],
    [MIDDLE_X + 15, 20],
  ],
  /** Where first, second and third stand with theirs; third is two pairs. */
  first: [
    [MIDDLE_X - 5, 22],
    [MIDDLE_X + 5, 22],
  ],
  second: [
    [MIDDLE_X - 24, 22],
    [MIDDLE_X - 15, 22],
  ],
  third: [
    [MIDDLE_X + 16, 17],
    [MIDDLE_X + 25, 17],
    [MIDDLE_X + 16, 26],
    [MIDDLE_X + 25, 26],
  ],
  rows: { x: MIDDLE_X - 94, y: 36, gap: 8, across: 24, deep: 2 },
} as const;

/** Places for two to stand and watch, next to each other, from a court's corner. */
export type PlaceForTwo = readonly [Point, Point];
/** Behind the back line at either end, in an arc. */
const ARC: readonly PlaceForTwo[] = [
  [
    [16, 15],
    [16, 26],
  ],
  [
    [11, -5],
    [14, 5],
  ],
  [
    [14, 36],
    [11, 46],
  ],
];
/** Along the sides, where the next court is empty: well back from the sidelines, and not in front of the umpire. */
const FROM_THE_SIDELINE = metres(3) + 2;
const ALONG = (y: number, places: readonly number[]): PlaceForTwo[] =>
  places.map((x, k) => [
    [x, y + (k % 2) * 2],
    [x + 10, y + ((k + 1) % 2) * 2],
  ]);
export const WATCH_FROM = {
  left: ARC.map(([a, b]): PlaceForTwo => [
    [-a[0], a[1]],
    [-b[0], b[1]],
  ]),
  right: ARC.map(([a, b]): PlaceForTwo => [
    [COURT_LENGTH - 1 + a[0], a[1]],
    [COURT_LENGTH - 1 + b[0], b[1]],
  ]),
  // With a second row behind, for the final.
  above: [...ALONG(-FROM_THE_SIDELINE - 2, [22, 62, 2, 82]), ...ALONG(-FROM_THE_SIDELINE - 14, [18, 68, -2])],
  below: [...ALONG(COURT_WIDTH - 1 + FROM_THE_SIDELINE, [22, 62, 2, 82, 42]), ...ALONG(COURT_WIDTH - 1 + FROM_THE_SIDELINE + 12, [12, 72, 32])],
} as const;

/** Where the clock and the counts begin and end. */
export const SIGNS_INSET = 12;

/** Which way someone in the stands faces: 0 right, from the left stand; 2 left, from the right one. */
export type Face = 0 | 2;

/** The stairways through each stand, by their height in the hall: level with the gaps between the rows of courts, and one for the few seats beyond the way in. */
const STAIRS: readonly number[] = [TOP_WALL + 14, ...CROSS_AISLES.slice(1)];
/** Half a stairway's width, and the room kept clear of seats beside it. */
const STAIR_HALF = 3;
const STAIR_CLEAR = 6;

export const stairHeight = (stair: number): number => STAIRS[stair]!;

/** Which of the stairways are beside a stretch of the hall. */
export const stairsBeside = (top: number, bottom: number): readonly number[] => STAIRS.flatMap((y, k) => (y >= top && y <= bottom ? [k] : []));

/** A point of a stand, so far back from the floor. */
export const standX = (face: Face, depth: number): number => (face === 0 ? STAND_W - depth : RIGHT_STAND + depth);

/** Is a point in the way in, which runs under the left stand? */
export const inEntrance = (x: number, y: number, margin = 0): boolean => x < STAND_W && y > ENTRANCE.top - margin && y < ENTRANCE.bottom + margin;

export interface StandSpot {
  face: Face;
  /** How far back from the edge of the floor. */
  depth: number;
  /** On a stairway. */
  stair: boolean;
}

/** The place in the stands at a point of the hall; null on the floor, and beyond the walls. */
export function standAt(x: number, y: number): StandSpot | null {
  const face = x < MIDDLE_X ? 0 : 2;
  const depth = face === 0 ? STAND_W - x : x - RIGHT_STAND;
  if (depth < 0 || y < TOP_WALL || y > BOTTOM_WALL) return null;
  return { face, depth, stair: STAIRS.some((at) => Math.abs(y - at) <= STAIR_HALF) };
}

export interface StandSeat {
  x: number;
  y: number;
  face: Face;
  depth: number;
  row: number;
  /** The stairway its people use. */
  stair: number;
}

/** Every seat in the stands, row by row from the floor, clear of the stairways. */
export const STAND_SEATS: readonly StandSeat[] = ([0, 2] as const).flatMap((face) => {
  const seats: StandSeat[] = [];
  for (let row = 0; row < STAND_ROWS; row++) {
    const depth = (row + 0.5) * STAND_ROW;
    const x = standX(face, depth);
    for (let at = TOP_WALL + 4; at < BOTTOM_WALL - 6; at += 7) {
      const y = at + (row % 2) * 3;
      if (inEntrance(x, y, 3)) continue;
      const away = STAIRS.map((stair) => Math.abs(stair - y));
      if (Math.min(...away) < STAIR_CLEAR) continue;
      // The nearest stairway that isn't on the far side of the way in.
      const reachable = STAIRS.map((_, k) => k).filter((k) => face !== 0 || STAIRS[k]! < ENTRANCE.top === y < ENTRANCE.top);
      seats.push({ x, y, face, depth, row, stair: reachable.reduce((best, k) => (away[k]! < away[best]! ? k : best)) });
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
