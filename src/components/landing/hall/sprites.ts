import { FORWARD, pointInStand, stairAlong, type StandSeat } from "./layout";
import type { Palette } from "./palette";

/** A shirt's colour, by its place in the palette. */
export type Shirt = "foreground" | "green" | "knockout" | "muted" | "inset";

/** Which way someone faces: 0 right, 1 down, 2 left, 3 up. */
export type Direction = 0 | 1 | 2 | 3;

/** A place with a prize. */
export type Place = 1 | 2 | 3;

export function pixel(c: CanvasRenderingContext2D, x: number, y: number, colour: string): void {
  c.fillStyle = colour;
  c.fillRect(x, y, 1, 1);
}

export interface PersonLook {
  racket?: boolean;
  /** From -1 (racket back) to 1 (followed through). */
  swing?: number;
  /** How far through a stride; left out when standing still. */
  step?: number;
  /** Carrying a tube of shuttles. */
  tube?: boolean;
  /** Holding a prize out in front: a cup, or a medal for second and third. */
  prize?: Place | null;
  /** Both arms out, handing something over. */
  giving?: boolean;
  /** Arms flung out: fed up, or (an umpire) making a call. */
  arms?: boolean;
}

type Offset = readonly [number, number];
const RACKET_BACK: readonly [Offset, Offset, Offset] = [[-1, 3], [-2, 4], [-3, 4]];
const RACKET_THROUGH: readonly [Offset, Offset, Offset] = [[2, 2], [3, 1], [4, 1]];
const RACKET_READY: readonly [Offset, Offset, Offset] = [[1, 3], [2, 3], [3, 4]];

/** Someone from above: shoulders, head, and what they carry. Offsets are forward and to their right. */
export function drawPerson(c: CanvasRenderingContext2D, colours: Palette, atX: number, atY: number, dir: Direction, shirtName: Shirt, look: PersonLook = {}): void {
  const x = Math.round(atX);
  const y = Math.round(atY);
  const shirt = colours[shirtName];
  const dot = (u: number, v: number, colour: string) => {
    const at: Offset = dir === 0 ? [x + u, y + v] : dir === 1 ? [x - v, y + u] : dir === 2 ? [x - u, y - v] : [x + v, y - u];
    pixel(c, at[0], at[1], colour);
  };
  c.fillStyle = colours.personShadow;
  c.fillRect(x - 1, y - 1, 5, 5);
  if (look.step !== undefined) {
    const left = Math.sin(look.step) > 0;
    dot(left ? 2 : -2, -1, colours.muted);
    dot(left ? -2 : 2, 1, colours.muted);
  }
  for (let v = -2; v <= 2; v++) dot(0, v, shirt);
  for (let v = -1; v <= 1; v++) dot(-1, v, shirt);
  dot(0, 0, colours.accentForeground);
  dot(1, 0, colours.accentForeground);
  dot(1, -1, shirt);
  dot(1, 1, shirt);
  dot(0, -1, colours.accentForeground);
  if (look.racket) {
    const swing = look.swing ?? 0;
    const [grip, shaft, head] = swing < -0.3 ? RACKET_BACK : swing > 0.3 ? RACKET_THROUGH : RACKET_READY;
    dot(grip[0], grip[1], shirt);
    dot(shaft[0], shaft[1], colours.muted);
    dot(head[0], head[1], colours.knockout);
    dot(head[0] + 1, head[1], colours.knockout);
    dot(head[0], head[1] + 1, colours.knockout);
    dot(head[0] + 1, head[1] + 1, colours.racketEdge);
  }
  if (look.tube) {
    dot(1, 3, colours.foreground);
    dot(2, 3, colours.foreground);
  }
  if (look.arms) {
    for (const v of [-3, 3]) {
      dot(0, v, shirt);
      dot(1, v + Math.sign(v), shirt);
    }
  }
  if (look.giving || look.prize) {
    dot(2, -1, shirt);
    dot(2, 1, shirt);
  }
  if (look.prize) {
    const metal = look.prize === 1 ? colours.accent : look.prize === 2 ? colours.knockout : colours.bronze;
    for (let v = -1; v <= 1; v++) dot(3, v, metal);
    if (look.prize === 1) {
      dot(4, -1, metal);
      dot(4, 0, metal);
      dot(4, 1, metal);
      dot(2, 0, metal);
    }
  }
}

/** Someone in the audience, and their seat. */
export interface Spectator extends StandSeat {
  shirt: Shirt;
  /** Where they are in their own fidgeting. */
  phase: number;
  /** Seconds left on their feet. */
  up: number;
  /** In their seat, on the way to it or out by the back, or not here. */
  state: "in" | "coming" | "going" | "out";
  /** How far they have still to walk to their seat, or have walked from it. */
  away: number;
  speed: number;
}

export const standColour = (colours: Palette, row: number): string => (row % 2 ? colours.card : colours.inset);

/** Now and then someone leans forward. */
const leaning = (p: Spectator, time: number): boolean => Math.sin(time * 2 + p.phase) > 0.96;

/** In their seat, but on their feet or leaning: to be drawn again, over the picture of everyone sitting still. */
export const stirring = (p: Spectator, time: number): boolean => p.state === "in" && (p.up > 0 || leaning(p, time));

/** How far it is from someone's seat along their row to the stairway. */
export const alongRow = (p: StandSeat): number => stairAlong(p.face, p.stair, p.depth) - p.along;

/** Where someone in the stands is: in their seat, on their way along their row, or on the stairway behind it. */
export function spotOf(p: Spectator): readonly [number, number] {
  if (p.state === "in") return [p.x, p.y];
  const row = alongRow(p);
  const onStairs = p.away - Math.abs(row);
  const depth = p.depth + Math.max(0, onStairs);
  const [x, y] = pointInStand(p.face, onStairs > 0 ? stairAlong(p.face, p.stair, depth) : p.along + Math.sign(row) * p.away, depth);
  return [Math.round(x), Math.round(y)];
}

/** Someone facing a corner: as big as the others, rounded, with their head towards the corner. Steps forward along one way, and back along the other. */
const SLANTED_BODY: readonly Offset[] = [
  [-1, -1],
  [-2, 0],
  [-1, 0],
  [-2, 1],
  [-1, 1],
  [0, 1],
  [1, 1],
  [-1, 2],
  [0, 2],
];
const SLANTED_ARMS: readonly Offset[] = [
  [-1, -2],
  [2, 1],
];

/**
 * One of the audience, the size of anyone else in the hall: shoulders across
 * the way they face, their back behind, and their head. `x`, `y` is the middle
 * of their shoulders.
 */
function drawSeated(c: CanvasRenderingContext2D, x: number, y: number, face: Spectator["face"], shirt: string, hair: string, arms: boolean): void {
  const [fx, fy] = FORWARD[face];
  c.fillStyle = shirt;
  if (fx && fy) {
    for (const [u, back] of SLANTED_BODY) c.fillRect(x + u * fx, y - back * fy, 1, 1);
    if (arms) for (const [u, back] of SLANTED_ARMS) c.fillRect(x + u * fx, y - back * fy, 1, 1);
    c.fillStyle = hair;
    c.fillRect(x, y, 1, 1);
    c.fillRect(x + fx, y, 1, 1);
    c.fillRect(x, y + fy, 1, 1);
  } else if (fx) {
    c.fillRect(x, y - 2, 1, 5);
    c.fillRect(x - fx, y - 1, 1, 3);
    c.fillRect(x + fx, y - 1, 1, 3);
    if (arms) {
      c.fillRect(x + fx, y - 3, 1, 1);
      c.fillRect(x + fx, y + 3, 1, 1);
    }
    c.fillStyle = hair;
    c.fillRect(Math.min(x, x + fx), y, 2, 1);
    c.fillRect(x, y - 1, 1, 1);
  } else {
    c.fillRect(x - 2, y, 5, 1);
    c.fillRect(x - 1, y - fy, 3, 1);
    c.fillRect(x - 1, y + fy, 3, 1);
    if (arms) {
      c.fillRect(x - 3, y + fy, 1, 1);
      c.fillRect(x + 3, y + fy, 1, 1);
    }
    c.fillStyle = hair;
    c.fillRect(x, Math.min(y, y + fy), 1, 2);
    c.fillRect(x - 1, y, 1, 1);
  }
}

/** Someone in the stands: sitting still, leaning forward, or on their feet with arms out. No time given: sitting still. */
export function drawSpectator(c: CanvasRenderingContext2D, colours: Palette, p: Spectator, time: number | null): void {
  const still = time === null || p.state !== "in";
  const cheering = !still && p.up > 0;
  const step = (cheering ? 1 : 0) + (!still && leaning(p, time) ? 1 : 0);
  const [fx, fy] = FORWARD[p.face];
  const [x, y] = spotOf(p);
  drawSeated(c, x + fx * step, y + fy * step, p.face, colours[p.shirt], colours.accentForeground, cheering);
}

/** Puts back the empty seat under someone who was sitting still. */
export function clearSeat(c: CanvasRenderingContext2D, colours: Palette, p: Spectator): void {
  const seat = standColour(colours, p.row);
  drawSeated(c, p.x, p.y, p.face, seat, seat, false);
}
