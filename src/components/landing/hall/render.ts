import { drawText } from "./font";
import {
  AWARDS,
  BENCHES,
  BOARD,
  BOTTOM_WALL,
  CELL_H,
  CELL_W,
  COURT_LENGTH,
  COURT_MIDDLE,
  COURT_PLACES,
  COURT_WIDTH,
  DESK,
  DESK_PLACES,
  ENTRANCE,
  HALL_H,
  HALL_TOP,
  HALL_W,
  MIDDLE_X,
  NET_X,
  RIGHT_STAND,
  SCOREBOARD,
  SIGNS_INSET,
  STAND_ROW,
  STAND_ROWS,
  STAND_W,
  TOP_WALL,
  WALL,
  metres,
  standAt,
} from "./layout";
import type { Palette } from "./palette";
import { clamp, lerp, shuttleProgress, signsOf, type Court, type Hall } from "./sim";
import { clearSeat, drawMark, drawPerson, drawSpectator, pixel, spotOf, standColour, stirring, type Spectator } from "./sprites";

type Context = CanvasRenderingContext2D;

/** A court's lines, from its edges: the singles sideline, the short service line, and the doubles long service line. */
const SIDELINE = Math.round(metres(0.46));
const SERVICE_LINE = Math.round(NET_X - metres(1.98));
const LONG_SERVICE = Math.round(metres(0.76));

/** What must be seen, in hall pixels: the floor from side to side, and everything from wall to wall. The picture is as large as whole pixels allow with that in view. */
const IN_VIEW_W = RIGHT_STAND - STAND_W;
const IN_VIEW_H = HALL_H;
/** Room over the hall for the page's buttons, and a little under it, in CSS pixels. */
const BUTTON_STRIP = 66;
const FOOT = 10;
/** How far each court's light reaches, in hall pixels. */
const LIGHT_RADIUS = 80;
/** Never smaller than this many of the screen's pixels to one of the hall's. */
const MIN_SCALE = 1;

/** Everything that never moves: floor, stands, walls, courts, benches, the desk and the boards. */
export function drawStatic(c: Context, colours: Palette): void {
  const fill = (colour: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = colour;
    c.fillRect(x, y, w, h);
  };
  const inside = BOTTOM_WALL - TOP_WALL;
  fill(colours.floor, 0, TOP_WALL, HALL_W, inside);
  for (let y = TOP_WALL + 4; y < BOTTOM_WALL; y += 6) fill(colours.floorboard, STAND_W, y, RIGHT_STAND - STAND_W, 1);

  // The stands: their rows, the stairways through them, and a rail along the floor.
  for (const [x0, rail] of [
    [0, STAND_W - 1],
    [RIGHT_STAND, RIGHT_STAND],
  ] as const) {
    for (let r = 0; r < STAND_ROWS; r++) fill(standColour(colours, x0 === 0 ? STAND_ROWS - 1 - r : r), x0 + r * STAND_ROW, TOP_WALL, STAND_ROW, inside);
    for (let y = TOP_WALL; y < BOTTOM_WALL; y++) {
      if (!standAt(rail, y)?.stair) continue;
      fill(colours.floor, x0, y, STAND_W, 1);
      for (let x = x0; x < x0 + STAND_W; x += 3) fill(colours.stairEdge, x, y, 1, 1);
    }
    fill(colours.rail, rail, TOP_WALL, 1, inside);
  }
  // The way in, under the left stand.
  fill(colours.floor, 0, ENTRANCE.top, STAND_W, ENTRANCE.bottom - ENTRANCE.top);
  fill(colours.dim, 0, ENTRANCE.top, STAND_W, 1);
  fill(colours.dim, 0, ENTRANCE.bottom - 1, STAND_W, 1);
  // The walls, from one end to the other.
  for (const y of [HALL_TOP, BOTTOM_WALL]) {
    fill(colours.inset, 0, y, HALL_W, WALL);
    fill(colours.rail, 0, y === HALL_TOP ? y + WALL - 1 : y, HALL_W, 1);
  }

  for (const court of COURT_PLACES) {
    fill(colours.card, court.cellX, court.cellY, CELL_W, CELL_H);
    fill(colours.mat, court.x, court.y, COURT_LENGTH, COURT_WIDTH);
    const line = (x: number, y: number, w: number, h: number) => fill(colours.line, court.x + x, court.y + y, w, h);
    // Sidelines and back lines, the singles sidelines, the service lines, and the centre lines.
    line(0, 0, COURT_LENGTH, 1);
    line(0, COURT_WIDTH - 1, COURT_LENGTH, 1);
    line(0, 0, 1, COURT_WIDTH);
    line(COURT_LENGTH - 1, 0, 1, COURT_WIDTH);
    line(0, SIDELINE, COURT_LENGTH, 1);
    line(0, COURT_WIDTH - 1 - SIDELINE, COURT_LENGTH, 1);
    line(SERVICE_LINE, 0, 1, COURT_WIDTH);
    line(COURT_LENGTH - 1 - SERVICE_LINE, 0, 1, COURT_WIDTH);
    line(LONG_SERVICE, 0, 1, COURT_WIDTH);
    line(COURT_LENGTH - 1 - LONG_SERVICE, 0, 1, COURT_WIDTH);
    line(0, COURT_MIDDLE, SERVICE_LINE, 1);
    line(COURT_LENGTH - SERVICE_LINE, COURT_MIDDLE, SERVICE_LINE, 1);
    // The net and its posts.
    fill(colours.dim, court.x + NET_X, court.y - 2, 1, COURT_WIDTH + 4);
    fill(colours.foreground, court.x + NET_X, court.y - 3, 1, 1);
    fill(colours.foreground, court.x + NET_X, court.y + COURT_WIDTH + 2, 1, 1);
    if (court.warmUp) drawText(c, "WARM-UP", court.cellX + 9, court.cellY + 1, colours.muted);
    else drawText(c, String(court.n), court.cellX + 2, court.cellY + 2, colours.dim);
  }

  for (const b of BENCHES) fill(colours.inset, b.x, b.y, 3, b.h);

  drawText(c, "CONTROL DESK", DESK.x, 1, colours.muted);
  fill(colours.inset, DESK.x, DESK.y, DESK.w, 7);
  fill(colours.dim, DESK.x, DESK.y, DESK.w, 1);
  for (let k = 0; k < 4; k++) fill(colours.card, DESK.x + DESK_PLACES.first - 3 + k * DESK_PLACES.gap, DESK.y + 2, 6, 3);

  drawText(c, "ORDER OF PLAY", BOARD.x, 1, colours.muted);
  fill(colours.card, BOARD.x, BOARD.y, BOARD.w, BOARD.h);
  fill(colours.dim, BOARD.x, BOARD.y, BOARD.w, 1);
  fill(colours.dim, BOARD.x, BOARD.y + BOARD.h - 1, BOARD.w, 1);

  fill(colours.background, SCOREBOARD.x, SCOREBOARD.y, SCOREBOARD.w, SCOREBOARD.h);
  fill(colours.dim, SCOREBOARD.x, SCOREBOARD.y, SCOREBOARD.w, 1);
  fill(colours.dim, SCOREBOARD.x, SCOREBOARD.y + SCOREBOARD.h - 1, SCOREBOARD.w, 1);
}

/** A letter's width, with the space after it. */
const LETTER = 4;

/** The clock, the scoreboard and the counts. */
function drawSigns(c: Context, colours: Palette, hall: Hall): void {
  const { clock, scoreboard, counts } = signsOf(hall);
  const y = SCOREBOARD.y + 3;
  if (hall.time % 1.6 < 0.8) {
    c.fillStyle = colours.accent;
    c.fillRect(STAND_W + SIGNS_INSET, y + 1, 3, 3);
  }
  drawText(c, clock, STAND_W + SIGNS_INSET + 6, y, colours.foreground);
  drawText(c, scoreboard, Math.round(MIDDLE_X - (scoreboard.length * LETTER - 1) / 2), y, colours.accent);
  drawText(c, counts, RIGHT_STAND - SIGNS_INSET - counts.length * LETTER, y, colours.muted);
}

/** The place for awards: a mat, and a table with the prizes not given yet. */
function drawAwards(c: Context, colours: Palette, hall: Hall): void {
  const { mat, rows } = AWARDS;
  const { laid, tableAt, line } = hall.podiumSet;
  c.fillStyle = colours.mat;
  c.fillRect(mat.x, mat.y, Math.round(mat.w * laid), mat.h);
  if (line) {
    c.fillStyle = colours.dim;
    for (let x: number = rows.x - 4; x < rows.x + rows.across * rows.gap; x += 4) c.fillRect(x, rows.y - 5, 2, 1);
  }
  if (!tableAt) return;
  const table = { ...AWARDS.table, x: Math.round(tableAt[0]), y: Math.round(tableAt[1]) };
  c.fillStyle = colours.inset;
  c.fillRect(table.x, table.y, table.w, table.h);
  const given = new Set(hall.walkers.map((w) => w.prize));
  const metals = { 2: colours.knockout, 1: colours.accent, 3: colours.bronze } as const;
  ([2, 1, 3] as const).forEach((place, k) => {
    if (given.has(place)) return;
    c.fillStyle = metals[place];
    c.fillRect(table.x + 4 + k * 9, table.y + 1, place === 1 ? 3 : 2, place === 1 ? 3 : 2);
  });
}

/** The shuttle: its shadow on the floor, a trail, and itself above. */
function drawShuttle(c: Context, colours: Palette, court: Court): void {
  const f = court.flight;
  if (!f) return;
  const share = clamp(f.t / f.duration, 0, 1);
  const flying = share < 1;
  /** Where it is a little earlier (0 for now), on the floor. */
  const at = (earlier: number) => {
    const way = shuttleProgress((f.t - earlier) / f.duration);
    return { way, x: court.x + lerp(f.fromX, f.toX, way), y: court.y + lerp(f.fromY, f.toY, way) };
  };
  const now = at(0);
  const height = f.height * 4 * now.way * (1 - now.way) + (flying ? 1.5 : 0);
  const x = Math.round(now.x);
  pixel(c, x, Math.round(now.y), colours.shuttleShadow);
  if (flying && f.shot !== "smash") {
    const t = at(0.05);
    pixel(c, Math.round(t.x), Math.round(t.y - (f.height * 4 * t.way * (1 - t.way) + 1.5)), colours.shuttleTrail);
  }
  if (flying && f.shot === "smash") {
    colours.smashTrail.forEach((colour, k) => {
      const t = at(0.03 * (k + 1));
      pixel(c, Math.round(t.x), Math.round(t.y - 1.5), colour);
    });
  }
  const y = Math.round(now.y - height);
  pixel(c, x, y, colours.accent);
  pixel(c, x + (f.toX > f.fromX ? -1 : 1), y, colours.foreground);
}

/** A match court's umpire, in their chair, and its scoreboard. */
function drawOfficials(c: Context, colours: Palette, court: Court): void {
  const umpire = { x: court.x + NET_X, y: court.y - 5 };
  c.fillStyle = colours.inset;
  c.fillRect(umpire.x - 2, umpire.y - 2, 5, 4);
  if (court.umpire) drawPerson(c, colours, umpire.x, umpire.y, 1, "muted", { arms: court.state === "bye" });

  const boardX = court.x + NET_X - 10;
  const boardY = court.y + COURT_WIDTH + 1;
  c.fillStyle = colours.background;
  c.fillRect(boardX, boardY, 21, 7);
  if (court.state === "bye") drawText(c, "BYE", boardX + 5, boardY + 1, colours.accent);
  else if (court.players.length > 0 && court.state !== "waiting" && court.knockUp === 0) {
    drawText(c, String(court.score[0]).padStart(2, "0"), boardX + 1, boardY + 1, colours.foreground);
    pixel(c, boardX + 10, boardY + 2, colours.dim);
    pixel(c, boardX + 10, boardY + 4, colours.dim);
    drawText(c, String(court.score[1]).padStart(2, "0"), boardX + 13, boardY + 1, colours.foreground);
  } else drawText(c, "- -", boardX + 5, boardY + 1, colours.dim);
}

/** How far off the floor someone jumping up and down is. */
const hop = (time: number, x: number): number => Math.round(Math.abs(Math.sin(time * 9 + x)) * 2);

function drawCourt(c: Context, colours: Palette, court: Court, time: number): void {
  if (!court.warmUp && court.state === "arriving" && Math.sin(time * 8) > 0) {
    c.fillStyle = colours.callWash;
    c.fillRect(court.x, court.y, COURT_LENGTH, COURT_WIDTH);
  }
  if (!court.warmUp) drawOfficials(c, colours, court);

  // The half that has just won the point.
  if (!court.warmUp && court.knockUp === 0 && court.state === "dead" && court.timer > 1.1) {
    c.fillStyle = colours.pointWash;
    c.fillRect(court.x + (court.server ? NET_X + 1 : 0), court.y, NET_X, COURT_WIDTH);
  }
  for (const p of court.players) {
    const y = p.y - (p.hopping ? hop(time, p.x) : 0) + (p.hurt && p.moving && Math.sin(p.step) > 0 ? 1 : 0);
    drawPerson(c, colours, p.x, y, p.dir, p.shirt, {
      racket: true,
      swing: p.swing,
      step: p.moving ? p.step : undefined,
      arms: p.fedUp || (p.hopping && Math.sin(time * 9 + p.x) > 0),
      giving: p.gesturing,
      sad: p.sad,
    });
    const mark = p.mark ?? (p.puzzled ? "?" : p.fedUp ? "!" : null);
    if (mark) drawMark(c, colours, mark, p.x, y);
  }
  drawShuttle(c, colours, court);
}

/** Everything that moves, over the static layer. */
export function drawDynamic(c: Context, colours: Palette, hall: Hall, seated: CanvasImageSource, audience: readonly Spectator[], inView: (x: number, y: number) => boolean): void {
  const { time } = hall;
  c.drawImage(seated, 0, HALL_TOP);
  drawSigns(c, colours, hall);
  if (hall.stage === "awards") drawAwards(c, colours, hall);
  // Everyone sitting still is in the picture already: only those who stir are drawn again.
  const stirred = audience.filter((p) => stirring(p, time));
  for (const p of stirred) clearSeat(c, colours, p);
  for (const p of stirred) drawSpectator(c, colours, p, time);
  for (const p of hall.onTheMove) if (inView(...spotOf(p))) drawSpectator(c, colours, p, time);
  hall.board.forEach((line, k) => {
    c.fillStyle = line.highlight > 0 && Math.sin(time * 16) > 0 ? colours.knockout : k === 0 ? colours.muted : colours.dim;
    c.fillRect(BOARD.x + 4, BOARD.y + 3 + k * 3, line.length, 1);
    c.fillStyle = colours.dim;
    c.fillRect(BOARD.x + BOARD.w - 10, BOARD.y + 3 + k * 3, 6, 1);
  });
  for (const court of hall.courts) drawCourt(c, colours, court, time);
  for (const d of hall.desk) drawPerson(c, colours, d.x, d.y, d.look > 0.6 ? 0 : d.look < -0.6 ? 2 : 1, "muted");
  for (const w of hall.walkers) {
    // Still outside.
    if (w.pressing !== null && w.wait > 0) continue;
    const walking = w.pressing !== null ? w.patience <= 0 : w.path.length > 0 && w.wait <= 0 && !w.sitting;
    const y = w.y - (w.hopping ? hop(time, w.x) : 0) + (w.hurt && walking && Math.sin(w.step) > 0 ? 1 : 0);
    drawPerson(c, colours, w.x, y, w.dir, w.shirt, {
      // Rackets stay in their bags until someone has registered.
      racket: w.kind === "player" && w.registered && !w.sitting && hall.stage !== "awards",
      step: walking ? w.step : undefined,
      tube: w.tube,
      box: w.box,
      prize: w.prize,
      cup: w.cup,
      giving: w.giving > 0,
      sad: w.sad,
      arms: (w.hopping || w.cheering) && Math.sin(time * 9 + w.x) > 0,
    });
    if (w.mark) drawMark(c, colours, w.mark, w.x, y);
  }
  const called = hall.calling.left > 0 ? hall.calling.court : null;
  if (called && Math.sin(time * 10) > 0) {
    c.strokeStyle = colours.knockout;
    c.lineWidth = 1;
    c.strokeRect(called.cellX + 0.5, called.cellY + 0.5, CELL_W - 1, CELL_H - 1);
  }
}

function context(canvas: HTMLCanvasElement): Context {
  const c = canvas.getContext("2d");
  if (!c) throw new Error("No 2D canvas here");
  return c;
}

/** What there is of the stands on either side of the floor, and how far down the hall starts, in CSS pixels. */
export interface Margins {
  left: number;
  right: number;
  top: number;
}

export interface Renderer {
  /** Fits the canvas to its place, in CSS pixels, with the middle of the hall this share of the way across; says where that puts it. Clears it: draw again after. */
  resize: (width: number, height: number, pixelRatio: number, centre: number) => Margins;
  /** How dark it is: 0 with the lights on, 1 for black. */
  draw: (hall: Hall, dark: number) => void;
}

/**
 * Draws the hall at one pixel to one, then blown up by a whole number of the
 * screen's own pixels, so its pixels are all the same size and square. It
 * starts near the top; where there isn't the
 * height for all of it, it drifts slowly up and down.
 */
export function createRenderer(canvas: HTMLCanvasElement, colours: Palette): Renderer {
  const screen = context(canvas);
  const picture = () => {
    const made = document.createElement("canvas");
    made.width = HALL_W;
    made.height = HALL_H;
    const c = context(made);
    c.setTransform(1, 0, 0, 1, 0, -HALL_TOP);
    return { made, c };
  };
  const empty = picture();
  drawStatic(empty.c, colours);
  const seated = picture();
  /** The hall the picture of the audience is of: each one seats its own. */
  let pictured: Hall | null = null;
  /** Those of its audience whose seats are in view; worked out again when the hall, the size or the view moves. */
  let audience: readonly Spectator[] = [];
  let viewed = "";
  /** One court's light, drawn once and copied to each. */
  const light = document.createElement("canvas");
  const buffer = document.createElement("canvas");
  const small = context(buffer);
  let scale = MIN_SCALE;
  /** How far down the hall starts, in hall pixels. */
  let above = 0;
  let middle = 0.5;

  return {
    resize(panelWidth, panelHeight, pixelRatio, centre) {
      middle = centre;
      const width = Math.max(1, Math.round(panelWidth * (pixelRatio || 1)));
      const height = Math.max(1, Math.round(panelHeight * (pixelRatio || 1)));
      const room = height - (BUTTON_STRIP + FOOT) * (pixelRatio || 1);
      scale = Math.max(MIN_SCALE, Math.min(Math.floor(width / IN_VIEW_W), Math.floor(room / IN_VIEW_H)));
      // The buttons and the hall together in the middle of the height.
      above = Math.round((BUTTON_STRIP * (pixelRatio || 1) + Math.max(0, room - IN_VIEW_H * scale) / 2) / scale);
      buffer.width = Math.ceil(width / scale);
      buffer.height = Math.ceil(height / scale);
      canvas.width = width;
      canvas.height = height;
      const radius = LIGHT_RADIUS * scale;
      light.width = light.height = 2 * radius;
      const c = context(light);
      const glow = c.createRadialGradient(radius, radius, 0, radius, radius, radius);
      glow.addColorStop(0, colours.glow);
      glow.addColorStop(1, colours.glowEnd);
      c.fillStyle = glow;
      c.fillRect(0, 0, 2 * radius, 2 * radius);
      viewed = "";
      const from = Math.round(buffer.width * middle - HALL_W / 2);
      const css = (pixels: number) => Math.max(0, pixels * scale) / (pixelRatio || 1);
      return { left: css(from + STAND_W), right: css(buffer.width - from - RIGHT_STAND), top: css(above) };
    },
    draw(hall, dark) {
      const moved = hall.takeMoves();
      if (hall !== pictured) {
        seated.c.drawImage(empty.made, 0, HALL_TOP);
        for (const p of hall.crowd) if (p.state === "in") drawSpectator(seated.c, colours, p, null);
        pictured = hall;
        viewed = "";
      } else {
        // Those who have sat down or got up since the last frame.
        for (const p of moved) {
          clearSeat(seated.c, colours, p);
          if (p.state === "in") drawSpectator(seated.c, colours, p, null);
        }
      }
      const ox = Math.round(buffer.width * middle - HALL_W / 2);
      const short = Math.max(0, above + IN_VIEW_H - buffer.height);
      const oy = Math.round(above - HALL_TOP - short * (0.5 - 0.5 * Math.cos(hall.time * 0.1)));
      small.setTransform(1, 0, 0, 1, 0, 0);
      small.fillStyle = colours.background;
      small.fillRect(0, 0, buffer.width, buffer.height);
      small.setTransform(1, 0, 0, 1, ox, oy);
      const inView = (x: number, y: number) => x + ox > -4 && x + ox < buffer.width + 4 && y + oy > -4 && y + oy < buffer.height + 4;
      const view = `${ox} ${oy}`;
      if (view !== viewed) {
        viewed = view;
        audience = hall.crowd.filter((p) => inView(p.x, p.y));
      }
      drawDynamic(small, colours, hall, seated.made, audience, inView);

      screen.imageSmoothingEnabled = false;
      screen.drawImage(buffer, 0, 0, buffer.width * scale, buffer.height * scale);
      // The lights over each court.
      for (const court of hall.courts) screen.drawImage(light, (ox + court.x + NET_X - LIGHT_RADIUS) * scale, (oy + court.y + COURT_MIDDLE - LIGHT_RADIUS) * scale);
      if (dark > 0) {
        // The hall only, from wall to wall: the page round it stays as it is.
        screen.fillStyle = `rgba(0, 0, 0, ${Math.min(1, dark)})`;
        screen.fillRect(ox * scale, (oy + HALL_TOP) * scale, HALL_W * scale, HALL_H * scale);
      }
    },
  };
}
