import { drawText } from "./font";
import { stairHeight, standX, type StandSeat } from "./layout";
import type { Palette } from "./palette";

/** A shirt's colour, by its place in the palette. */
export type Shirt = "foreground" | "green" | "knockout" | "muted" | "inset";

/** What someone wears: a shirt by name, or one of the players' colours by number. */
export type Outfit = Shirt | number;
const outfitColour = (colours: Palette, outfit: Outfit): string => (typeof outfit === "number" ? colours.teams[outfit]! : colours[outfit]);

/** Which way someone faces: 0 right, 1 down, 2 left, 3 up. */
export type Direction = 0 | 1 | 2 | 3;

/** A place with a prize. */
export type Place = 1 | 2 | 3;

/** What shows over someone's head: at a loss, startled or delighted, angry, let down, or bringing first aid, or a last call. */
export type Mark = "?" | "!" | "!!" | "#" | "..." | "+" | "LAST CALL";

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
  /** Carrying a first-aid box. */
  box?: boolean;
  /** Holding a prize out in front: a cup, or a medal for second and third. */
  prize?: Place | null;
  /** The cup, and not a medal. */
  cup?: boolean;
  /** Both arms out, handing something over. */
  giving?: boolean;
  /** Arms flung out: fed up, or (an umpire) making a call. */
  arms?: boolean;
  /** Let down: head hanging, racket trailing. */
  sad?: boolean;
}

/** A mark over someone's head; `x`, `y` is the middle of them. */
export function drawMark(c: CanvasRenderingContext2D, colours: Palette, mark: Mark, atX: number, atY: number): void {
  const x = Math.round(atX);
  const y = Math.round(atY);
  if (mark === "...") {
    for (const k of [-2, 0, 2]) pixel(c, x + k, y - 6, colours.muted);
    return;
  }
  if (mark === "+") {
    // Big, to be found at a glance: a red cross with a pale edge.
    for (const [colour, edge] of [[colours.foreground, 1], [colours.red, 0]] as const) {
      c.fillStyle = colour;
      c.fillRect(x - 1 - edge, y - 16 - edge, 3 + 2 * edge, 9 + 2 * edge);
      c.fillRect(x - 4 - edge, y - 13 - edge, 9 + 2 * edge, 3 + 2 * edge);
    }
    return;
  }
  if (mark === "LAST CALL") {
    // As big as the cross: a yellow exclamation mark with a dark edge.
    for (const [colour, edge] of [[colours.accentForeground, 1], [colours.accent, 0]] as const) {
      c.fillStyle = colour;
      c.fillRect(x - 1 - edge, y - 18 - edge, 3 + 2 * edge, 7 + 2 * edge);
      c.fillRect(x - 1 - edge, y - 9 - edge, 3 + 2 * edge, 3 + 2 * edge);
    }
    return;
  }
  if (mark === "#") {
    // Wider than a letter, or it reads as an H.
    c.fillStyle = colours.red;
    for (const k of [-1, 1]) {
      c.fillRect(x + k, y - 11, 1, 5);
      c.fillRect(x - 2, y - 9 + k, 5, 1);
    }
    return;
  }
  drawText(c, mark, x - 1 - (mark.length - 1) * 2, y - 11, mark === "?" ? colours.knockout : colours.accent);
}

type Offset = readonly [number, number];
const RACKET_BACK: readonly [Offset, Offset, Offset] = [[-1, 3], [-2, 4], [-3, 4]];
const RACKET_THROUGH: readonly [Offset, Offset, Offset] = [[2, 2], [3, 1], [4, 1]];
const RACKET_TRAILING: readonly [Offset, Offset, Offset] = [[-1, 2], [-2, 2], [-4, 2]];
const RACKET_READY: readonly [Offset, Offset, Offset] = [[1, 3], [2, 3], [3, 4]];

/** Someone from above: shoulders, head, and what they carry. Offsets are forward and to their right. */
export function drawPerson(c: CanvasRenderingContext2D, colours: Palette, atX: number, atY: number, dir: Direction, outfit: Outfit, look: PersonLook = {}): void {
  const x = Math.round(atX);
  const y = Math.round(atY);
  const shirt = outfitColour(colours, outfit);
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
  if (look.sad) dot(2, 0, colours.accentForeground);
  else dot(0, -1, colours.accentForeground);
  if (look.racket) {
    const swing = look.swing ?? 0;
    const [grip, shaft, head] = look.sad ? RACKET_TRAILING : swing < -0.3 ? RACKET_BACK : swing > 0.3 ? RACKET_THROUGH : RACKET_READY;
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
  if (look.box) {
    for (const u of [-1, 0, 1]) for (const v of [3, 4]) dot(u, v, u === 0 ? colours.red : colours.foreground);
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
    if (look.cup) {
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
  state: "in" | "coming" | "going" | "out" | "front";
  /** Gone down to the front for a close finish ("front"): where they are, and the way they still have to go. */
  at: [number, number] | null;
  way: (readonly [number, number])[];
  /** On their way back from there; or out of the hall. */
  returning: boolean;
  leaving: boolean;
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
export const alongRow = (p: StandSeat): number => stairHeight(p.stair) - p.y;

/** Where someone in the stands is: in their seat, on their way along their row, or on the stairway behind it. */
export function spotOf(p: Spectator): readonly [number, number] {
  if (p.at) return [Math.round(p.at[0]), Math.round(p.at[1])];
  if (p.state === "in") return [p.x, p.y];
  const row = alongRow(p);
  const onStairs = p.away - Math.abs(row);
  if (onStairs > 0) return [Math.round(standX(p.face, p.depth + onStairs)), stairHeight(p.stair)];
  return [p.x, Math.round(p.y + Math.sign(row) * p.away)];
}

/**
 * One of the audience: a plain block with a head, as broad as a player's
 * shoulders. `x`, `y` is the middle of it. On their feet, both arms go up and
 * out past the rest of the row, so a wave shows.
 */
function drawSeated(c: CanvasRenderingContext2D, x: number, y: number, forward: 1 | -1, shirt: string, hair: string, arms: boolean): void {
  c.fillStyle = shirt;
  c.fillRect(x - 1, y - 2, 3, 5);
  if (arms) {
    const hands = Math.min(x + forward, x + 2 * forward);
    c.fillRect(hands, y - 3, 2, 1);
    c.fillRect(hands, y + 3, 2, 1);
  }
  c.fillStyle = hair;
  c.fillRect(Math.min(x, x + forward), y, 2, 1);
}

const forwardOf = (p: Spectator): 1 | -1 => (p.face === 0 ? 1 : -1);

/** Someone in the stands: sitting still, leaning forward, or on their feet with arms out. No time given: sitting still. */
export function drawSpectator(c: CanvasRenderingContext2D, colours: Palette, p: Spectator, time: number | null): void {
  const still = time === null || !(p.state === "in" || (p.state === "front" && p.way.length === 0));
  const cheering = !still && p.up > 0;
  const step = cheering ? 2 : !still && leaning(p, time) ? 1 : 0;
  const [x, y] = spotOf(p);
  drawSeated(c, x + forwardOf(p) * step, y, forwardOf(p), colours[p.shirt], colours.accentForeground, cheering);
}

/** Puts back the empty seat under someone who was sitting still. */
export function clearSeat(c: CanvasRenderingContext2D, colours: Palette, p: Spectator): void {
  const seat = standColour(colours, p.row);
  drawSeated(c, p.x, p.y, forwardOf(p), seat, seat, false);
}
