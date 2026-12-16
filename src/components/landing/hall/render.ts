import { drawText } from "./font";
import {
  BOARD,
  CALL_AREA,
  CELL_H,
  CELL_W,
  COURT_LENGTH,
  COURT_PLACES,
  COURT_WIDTH,
  DESK,
  HALL_H,
  HALL_W,
  LEFT_WALL,
  MAIN_AISLE,
  MIDDLE_X,
  OVERRUN,
  RIGHT_STAND,
  RIGHT_WALL,
  SEATS_PER_SIDE,
  SERVICE_Y,
  STAND_ROW,
  STAND_ROWS,
  STAND_W,
} from "./layout";
import type { Palette } from "./palette";
import { clamp, lerp, shuttleProgress, type Court, type Hall } from "./sim";
import { drawPerson, drawSpectator, pixel } from "./sprites";

type Context = CanvasRenderingContext2D;

/**
 * What must be seen, in hall pixels: the courts with two rows of audience on
 * either side, and all but the very edges from top to bottom. The picture is
 * as large as whole pixels allow with that in view.
 */
const IN_VIEW_W = RIGHT_STAND - STAND_W + 4 * STAND_ROW;
const IN_VIEW_H = HALL_H - 8;
/** The middle of that view is this far below the hall's own middle: the desk is at the very bottom. */
const VIEW_DROP = 2;
/** Never smaller than this many of the screen's pixels to one of the hall's. */
const MIN_SCALE = 2;

/** Everything that never moves: floor, stands, walls, courts and the service strip. */
export function drawStatic(c: Context, colours: Palette): void {
  const fill = (colour: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = colour;
    c.fillRect(x, y, w, h);
  };
  const top = -OVERRUN;
  const height = HALL_H + 2 * OVERRUN;
  fill(colours.floor, 0, top, HALL_W, height);
  for (let y = top + 4; y < top + height; y += 6) fill(colours.floorboard, STAND_W, y, RIGHT_STAND - STAND_W, 1);

  // The stands, their rows running up and down, and the way in under the left one.
  for (const x0 of [0, RIGHT_STAND]) for (let r = 0; r < STAND_ROWS; r++) fill(r % 2 ? colours.card : colours.inset, x0 + r * STAND_ROW, top, STAND_ROW, height);
  fill(colours.dim, LEFT_WALL, top, 1, height);
  fill(colours.dim, RIGHT_WALL, top, 1, height);
  fill(colours.floor, 0, MAIN_AISLE - 5, LEFT_WALL + 1, 10);
  drawText(c, "IN", STAND_W - 12, MAIN_AISLE - 2, colours.dim);
  for (let x = LEFT_WALL + 5; x < RIGHT_WALL - 4; x += 4) fill(colours.dim, x, SERVICE_Y, 2, 1);

  for (const court of COURT_PLACES) {
    fill(colours.card, court.cellX, court.cellY, CELL_W, CELL_H);
    fill(colours.mat, court.x, court.y, COURT_LENGTH, COURT_WIDTH);
    const line = (x: number, y: number, w: number, h: number) => fill(colours.line, court.x + x, court.y + y, w, h);
    // Sidelines and back lines, the singles sidelines, the service lines, and the centre lines.
    line(0, 0, COURT_LENGTH, 1);
    line(0, COURT_WIDTH - 1, COURT_LENGTH, 1);
    line(0, 0, 1, COURT_WIDTH);
    line(COURT_LENGTH - 1, 0, 1, COURT_WIDTH);
    line(0, 2, COURT_LENGTH, 1);
    line(0, COURT_WIDTH - 3, COURT_LENGTH, 1);
    line(24, 0, 1, COURT_WIDTH);
    line(43, 0, 1, COURT_WIDTH);
    line(4, 0, 1, COURT_WIDTH);
    line(COURT_LENGTH - 5, 0, 1, COURT_WIDTH);
    line(0, 15, 24, 1);
    line(43, 15, COURT_LENGTH - 43, 1);
    // The net and its posts.
    fill(colours.dim, court.x + 33, court.y - 2, 1, COURT_WIDTH + 4);
    fill(colours.foreground, court.x + 33, court.y - 3, 1, 1);
    fill(colours.foreground, court.x + 33, court.y + COURT_WIDTH + 2, 1, 1);
    if (court.warmUp) drawText(c, "WARM-UP", court.cellX + 9, court.cellY + 1, colours.muted);
    else drawText(c, String(court.n), court.cellX + 2, court.cellY + 2, colours.dim);
  }

  drawText(c, "CONTROL DESK", DESK.x, SERVICE_Y + 3, colours.muted);
  fill(colours.inset, DESK.x, DESK.y, DESK.w, 7);
  fill(colours.dim, DESK.x, DESK.y + 6, DESK.w, 1);
  for (let k = 0; k < 4; k++) fill(colours.card, DESK.x + 6 + k * 14, DESK.y + 2, 6, 3);

  drawText(c, "ORDER OF PLAY", BOARD.x, SERVICE_Y + 3, colours.muted);
  fill(colours.card, BOARD.x, BOARD.y, BOARD.w, BOARD.h);
  fill(colours.dim, BOARD.x, BOARD.y, BOARD.w, 1);
  fill(colours.dim, BOARD.x, BOARD.y + BOARD.h - 1, BOARD.w, 1);

  drawText(c, "CALL AREA", MIDDLE_X - 17, CALL_AREA.top - 10, colours.muted);
  for (const x of CALL_AREA.benchesX) fill(colours.inset, x, CALL_AREA.top - 3, 3, (SEATS_PER_SIDE - 1) * CALL_AREA.spacing + 6);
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
  const umpire = { x: court.x + 33, y: court.y - 5 };
  c.fillStyle = colours.inset;
  c.fillRect(umpire.x - 2, umpire.y - 2, 5, 4);
  drawPerson(c, colours, umpire.x, umpire.y, 1, "muted");

  const boardX = court.x + 23;
  const boardY = court.y + COURT_WIDTH + 1;
  c.fillStyle = colours.background;
  c.fillRect(boardX, boardY, 21, 7);
  if (court.players.length > 0) {
    drawText(c, String(court.score[0]).padStart(2, "0"), boardX + 1, boardY + 1, colours.foreground);
    pixel(c, boardX + 10, boardY + 2, colours.dim);
    pixel(c, boardX + 10, boardY + 4, colours.dim);
    drawText(c, String(court.score[1]).padStart(2, "0"), boardX + 13, boardY + 1, colours.foreground);
  } else drawText(c, "- -", boardX + 5, boardY + 1, colours.dim);
}

function drawCourt(c: Context, colours: Palette, court: Court, time: number): void {
  if (!court.warmUp && court.state === "arriving" && Math.sin(time * 8) > 0) {
    c.fillStyle = colours.callWash;
    c.fillRect(court.x, court.y, COURT_LENGTH, COURT_WIDTH);
  }
  if (!court.warmUp) drawOfficials(c, colours, court);

  // The half that has just won the point.
  if (!court.warmUp && court.state === "dead" && court.timer > 1.1) {
    c.fillStyle = colours.pointWash;
    c.fillRect(court.x + (court.server ? 34 : 0), court.y, 33, COURT_WIDTH);
  }
  for (const p of court.players) drawPerson(c, colours, p.x, p.y, p.dir, p.shirt, { racket: true, swing: p.swing, step: p.moving ? p.step : undefined });
  drawShuttle(c, colours, court);
}

/** Everything that moves, over the static layer. */
export function drawDynamic(c: Context, colours: Palette, hall: Hall, still: CanvasImageSource, inView: (x: number, y: number) => boolean): void {
  const { time } = hall;
  c.drawImage(still, 0, -OVERRUN);
  for (const p of hall.crowd) if (inView(p.x, p.y)) drawSpectator(c, colours, p, time);
  hall.board.forEach((line, k) => {
    c.fillStyle = line.highlight > 0 && Math.sin(time * 16) > 0 ? colours.knockout : k === 0 ? colours.muted : colours.dim;
    c.fillRect(BOARD.x + 4, BOARD.y + 3 + k * 3, line.length, 1);
    c.fillStyle = colours.dim;
    c.fillRect(BOARD.x + BOARD.w - 10, BOARD.y + 3 + k * 3, 6, 1);
  });
  for (const court of hall.courts) drawCourt(c, colours, court, time);
  for (const d of hall.desk) drawPerson(c, colours, d.x, d.y, d.look > 0.6 ? 0 : d.look < -0.6 ? 2 : 3, "muted");
  for (const w of hall.walkers) {
    const walking = w.path.length > 0 && w.wait <= 0 && !w.sitting;
    drawPerson(c, colours, w.x, w.y, w.dir, w.shirt, { racket: w.kind === "player" && !w.sitting, step: walking ? w.step : undefined, tube: w.tube });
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

export interface Renderer {
  /** Fits the canvas to its panel, in CSS pixels. Clears it: draw again after. */
  resize: (width: number, height: number, pixelRatio: number) => void;
  draw: (hall: Hall) => void;
}

/**
 * Draws the hall at one pixel to one, then blown up by a whole number of the
 * screen's own pixels, so its pixels are all the same size and square. It sits
 * in the middle of its panel; where the panel is too short for all of it, it
 * drifts slowly up and down.
 */
export function createRenderer(canvas: HTMLCanvasElement, colours: Palette): Renderer {
  const screen = context(canvas);
  const still = document.createElement("canvas");
  still.width = HALL_W;
  still.height = HALL_H + 2 * OVERRUN;
  const floor = context(still);
  floor.setTransform(1, 0, 0, 1, 0, OVERRUN);
  drawStatic(floor, colours);
  const buffer = document.createElement("canvas");
  const small = context(buffer);
  let scale = MIN_SCALE;

  const offset = (room: number, size: number, least: number, sway: number) => Math.round((room - size) / 2 + (room < least ? ((least - room) / 2) * Math.sin(sway) : 0));

  return {
    resize(panelWidth, panelHeight, pixelRatio) {
      const width = Math.max(1, Math.round(panelWidth * (pixelRatio || 1)));
      const height = Math.max(1, Math.round(panelHeight * (pixelRatio || 1)));
      scale = Math.max(MIN_SCALE, Math.min(Math.floor(width / IN_VIEW_W), Math.floor(height / IN_VIEW_H)));
      buffer.width = Math.ceil(width / scale);
      buffer.height = Math.ceil(height / scale);
      canvas.width = width;
      canvas.height = height;
    },
    draw(hall) {
      const ox = offset(buffer.width, HALL_W, IN_VIEW_W, hall.time * 0.045);
      const oy = offset(buffer.height, HALL_H, IN_VIEW_H, hall.time * 0.03) - VIEW_DROP;
      small.setTransform(1, 0, 0, 1, 0, 0);
      small.fillStyle = colours.background;
      small.fillRect(0, 0, buffer.width, buffer.height);
      small.setTransform(1, 0, 0, 1, ox, oy);
      drawDynamic(small, colours, hall, still, (x, y) => x + ox > -4 && x + ox < buffer.width + 4 && y + oy > -4 && y + oy < buffer.height + 4);

      screen.imageSmoothingEnabled = false;
      screen.drawImage(buffer, 0, 0, buffer.width * scale, buffer.height * scale);
      // The lights over each court.
      const radius = 60 * scale;
      for (const court of hall.courts) {
        const x = (ox + court.x + 33) * scale;
        const y = (oy + court.y + 15) * scale;
        const glow = screen.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, colours.glow);
        glow.addColorStop(1, colours.glowEnd);
        screen.fillStyle = glow;
        screen.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
      }
    },
  };
}
