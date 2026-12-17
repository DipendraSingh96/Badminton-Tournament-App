// The hall's colours, read once from the app's dark tokens. Shades without a
// token are worked out from the tokens. Only the players' shirts have colours
// of their own: a soft one for each pair, so that partners can be told.

/** Pastels for the players: this many hues, each in a lighter and a deeper tone. */
const HUES = 12;
export const TEAM_COLOURS = HUES * 2;

/** Can two of the players' colours be told apart across a net? Not the same hue, nor the one next to it. */
export function toldApart(a: number, b: number): boolean {
  const steps = Math.abs((a % HUES) - (b % HUES));
  return Math.min(steps, HUES - steps) >= 2;
}

export interface Palette {
  background: string;
  floor: string;
  card: string;
  mat: string;
  inset: string;
  foreground: string;
  muted: string;
  green: string;
  knockout: string;
  accent: string;
  accentForeground: string;
  bronze: string;
  /** Anger, and first aid. */
  red: string;
  /** Court lines, and quieter lines and labels. */
  line: string;
  dim: string;
  floorboard: string;
  /** The rail between the stands and the floor. */
  rail: string;
  /** The edge of a step on the stairways. */
  stairEdge: string;
  /** A court whose players have been called, and the half that won the point. */
  callWash: string;
  pointWash: string;
  racketEdge: string;
  shuttleTrail: string;
  /** Behind a smash, nearest the shuttle first. */
  smashTrail: readonly [string, string, string];
  glow: string;
  glowEnd: string;
  personShadow: string;
  shuttleShadow: string;
  /** The players' shirts. */
  teams: readonly string[];
}

type Rgb = readonly [number, number, number];

/** A token's value ("#071F15", "#fff", "rgb(7 31 21)") as red, green and blue. */
export function parseColour(value: string): Rgb {
  const text = value.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((d) => d + d).join("") : hex;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as unknown as Rgb;
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(text);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  throw new Error(`Can't read the colour "${value}"`);
}

const solid = ([r, g, b]: Rgb) => `rgb(${r}, ${g}, ${b})`;
const fade = ([r, g, b]: Rgb, alpha: number) => `rgba(${r}, ${g}, ${b}, ${alpha})`;
const mix = (from: Rgb, to: Rgb, share: number): Rgb => [0, 1, 2].map((i) => Math.round(from[i]! + (to[i]! - from[i]!) * share)) as unknown as Rgb;

/** A hue (in degrees), how strong and how light, as red, green and blue. */
function fromHue(hue: number, strength: number, light: number): Rgb {
  const reach = strength * Math.min(light, 1 - light);
  const part = (n: number) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (light - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [part(0), part(8), part(4)];
}

/** The palette from a way to read a CSS variable. */
export function paletteFrom(read: (variable: string) => string): Palette {
  const colour = (variable: string) => parseColour(read(variable));
  const background = colour("--background");
  const card = colour("--card");
  const foreground = colour("--foreground");
  const knockout = colour("--tl-knockout");
  // The yellow is the app's primary; its --accent is a hover wash.
  const accent = colour("--primary");
  const black: Rgb = [0, 0, 0];
  return {
    background: solid(background),
    // Between the ground and a card: there is no token for the hall's floor.
    floor: solid(mix(background, card, 0.62)),
    card: solid(card),
    mat: solid(colour("--card-system")),
    inset: solid(colour("--surface-inset")),
    foreground: solid(foreground),
    muted: solid(colour("--muted-foreground")),
    green: solid(colour("--tl-group")),
    knockout: solid(knockout),
    accent: solid(accent),
    accentForeground: solid(colour("--primary-foreground")),
    bronze: solid(colour("--tl-bronze")),
    red: solid(colour("--destructive")),
    line: fade(foreground, 0.72),
    dim: fade(foreground, 0.28),
    floorboard: fade(foreground, 0.018),
    rail: solid(mix(card, foreground, 0.28)),
    stairEdge: solid(mix(card, foreground, 0.1)),
    callWash: fade(knockout, 0.1),
    pointWash: fade(accent, 0.1),
    racketEdge: fade(knockout, 0.5),
    shuttleTrail: fade(accent, 0.45),
    smashTrail: [fade(accent, 0.45), fade(accent, 0.3), fade(accent, 0.15)],
    glow: fade(foreground, 0.05),
    glowEnd: fade(foreground, 0),
    personShadow: fade(black, 0.35),
    shuttleShadow: fade(black, 0.5),
    teams: Array.from({ length: TEAM_COLOURS }, (_, k) => solid(k < HUES ? fromHue((k * 360) / HUES, 0.62, 0.82) : fromHue((k * 360) / HUES, 0.42, 0.67))),
  };
}

/** The palette as the tokens stand on an element (inside the dark theme). */
export function readPalette(element: Element): Palette {
  const style = getComputedStyle(element);
  return paletteFrom((variable) => style.getPropertyValue(variable));
}
