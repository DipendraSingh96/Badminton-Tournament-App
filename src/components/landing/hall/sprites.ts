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

export interface Spectator {
  x: number;
  y: number;
  /** Facing the courts: right from the left stand, left from the right one, up from the bottom. */
  face: 0 | 2 | 3;
  /** Which row of the stand, for the colour behind them. */
  row: number;
  shirt: Shirt;
  /** Where they are in their own fidgeting. */
  phase: number;
  /** Seconds left on their feet. */
  up: number;
}

export const standColour = (colours: Palette, row: number): string => (row % 2 ? colours.card : colours.inset);

/** Now and then someone leans forward. */
const leaning = (p: Spectator, time: number): boolean => Math.sin(time * 2 + p.phase) > 0.96;

/** On their feet or leaning: to be drawn again, over the picture of everyone sitting still. */
export const stirring = (p: Spectator, time: number): boolean => p.up > 0 || leaning(p, time);

/** Takes someone sitting still out of the picture, so they can be drawn moving. */
export function clearSeat(c: CanvasRenderingContext2D, colours: Palette, p: Spectator): void {
  c.fillStyle = standColour(colours, p.row);
  if (p.face === 3) c.fillRect(p.x - 1, p.y - 1, 3, 2);
  else c.fillRect(p.face === 0 ? p.x - 1 : p.x, p.y - 1, 2, 3);
}

/** Someone in the stands: sitting still, leaning forward, or on their feet with arms out. No time given: sitting still. */
export function drawSpectator(c: CanvasRenderingContext2D, colours: Palette, p: Spectator, time: number | null): void {
  const up = time !== null && p.up > 0 ? 1 : 0;
  const lean = time !== null && leaning(p, time) ? 1 : 0;
  if (p.face === 3) {
    const y = p.y - up - lean;
    c.fillStyle = colours[p.shirt];
    c.fillRect(p.x - 1, y - 1, 3, 2);
    pixel(c, p.x, y - 1, colours.accentForeground);
    if (up) {
      pixel(c, p.x - 2, y - 2, colours[p.shirt]);
      pixel(c, p.x + 2, y - 2, colours[p.shirt]);
    }
    return;
  }
  const forward = p.face === 0 ? 1 : -1;
  const x = p.x + forward * (up + lean);
  const shirt = colours[p.shirt];
  c.fillStyle = shirt;
  c.fillRect(p.face === 0 ? x - 1 : x, p.y - 1, 2, 3);
  pixel(c, x, p.y, colours.accentForeground);
  if (up) {
    pixel(c, x + forward, p.y - 2, shirt);
    pixel(c, x + forward, p.y + 2, shirt);
  }
}
