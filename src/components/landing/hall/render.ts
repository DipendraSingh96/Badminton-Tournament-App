import { drawText } from "./font";
import { BENCH, BOARD, CELL_H, CELL_W, COURT_LENGTH, COURT_PLACES, COURT_WIDTH, DESK, HALL_H, HALL_W, MAIN_AISLE, RIGHT_WALL, SERVICE_Y, WARM_UP } from "./layout";
import type { Palette } from "./palette";
import { clamp, lerp, shuttleProgress, type Court, type Hall } from "./sim";
import { drawPerson, drawSpectator, pixel } from "./sprites";

type Context = CanvasRenderingContext2D;

/** Rows of seats in a stand, and how deep each is. */
const STAND_ROWS = 4;
const STAND_ROW_H = 6;
/** The device's pixels beyond this many per CSS pixel aren't worth filling. */
const MAX_PIXEL_RATIO = 2;
const MIN_SCALE = 2;

/** Everything that never moves: floor, stands, walls, courts and the service strip. */
export function drawStatic(c: Context, colours: Palette): void {
  const fill = (colour: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = colour;
    c.fillRect(x, y, w, h);
  };
  fill(colours.background, 0, 0, HALL_W, HALL_H);
  fill(colours.floor, 2, 26, HALL_W - 4, HALL_H - 52);
  for (let y = 28; y < HALL_H - 26; y += 6) fill(colours.floorboard, 2, y, HALL_W - 4, 1);

  // Stands, along the top and the bottom.
  for (const top of [true, false]) {
    const y0 = top ? 0 : HALL_H - 24;
    for (let r = 0; r < STAND_ROWS; r++) fill(r % 2 ? colours.card : colours.inset, 4, y0 + r * STAND_ROW_H, RIGHT_WALL - 6, STAND_ROW_H);
    fill(colours.dim, 4, top ? y0 + 24 : y0, RIGHT_WALL - 6, 1);
  }
  for (let x = 6; x < HALL_W - 6; x += 4) fill(colours.dim, x, SERVICE_Y - 2, 2, 1);

  // Walls, and the door.
  fill(colours.dim, 2, 25, 1, HALL_H - 50);
  fill(colours.dim, HALL_W - 3, 25, 1, HALL_H - 50);
  fill(colours.floor, 2, MAIN_AISLE - 6, 1, 12);
  drawText(c, "IN", 5, MAIN_AISLE - 12, colours.dim);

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
    drawText(c, String(court.n), court.cellX + 2, court.cellY + 2, colours.dim);
  }

  drawText(c, "CONTROL DESK", DESK.x, DESK.y - 12, colours.muted);
  fill(colours.inset, DESK.x, DESK.y, DESK.w, 7);
  fill(colours.dim, DESK.x, DESK.y, DESK.w, 1);
  for (let k = 0; k < 4; k++) fill(colours.card, DESK.x + 6 + k * 14, DESK.y + 2, 6, 3);

  drawText(c, "ORDER OF PLAY", BOARD.x, BOARD.y - 8, colours.muted);
  fill(colours.card, BOARD.x, BOARD.y, BOARD.w, BOARD.h);
  fill(colours.dim, BOARD.x, BOARD.y, BOARD.w, 1);
  fill(colours.dim, BOARD.x, BOARD.y + BOARD.h - 1, BOARD.w, 1);

  drawText(c, "CALL AREA", BENCH.x, BENCH.y - 10, colours.muted);
  fill(colours.inset, BENCH.x, BENCH.y, 66, 3);
  fill(colours.inset, BENCH.x, BENCH.y + 12, 66, 3);

  drawText(c, "WARM-UP", WARM_UP.x, WARM_UP.y - 8, colours.muted);
  for (let x = WARM_UP.x; x < WARM_UP.x + WARM_UP.w; x += 3) {
    fill(colours.dim, x, WARM_UP.y, 1, 1);
    fill(colours.dim, x, WARM_UP.y + WARM_UP.h, 1, 1);
  }
  for (let y = WARM_UP.y; y <= WARM_UP.y + WARM_UP.h; y += 3) {
    fill(colours.dim, WARM_UP.x, y, 1, 1);
    fill(colours.dim, WARM_UP.x + WARM_UP.w, y, 1, 1);
  }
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

function drawCourt(c: Context, colours: Palette, court: Court, time: number): void {
  if (court.state === "arriving" && Math.sin(time * 8) > 0) {
    c.fillStyle = colours.callWash;
    c.fillRect(court.x, court.y, COURT_LENGTH, COURT_WIDTH);
  }
  // The umpire, in their chair.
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

  // The half that has just won the point.
  if (court.state === "dead" && court.timer > 1.1) {
    c.fillStyle = colours.pointWash;
    c.fillRect(court.x + (court.server ? 34 : 0), court.y, 33, COURT_WIDTH);
  }
  for (const p of court.players) drawPerson(c, colours, p.x, p.y, p.dir, p.shirt, { racket: true, swing: p.swing, step: p.moving ? p.step : undefined });
  drawShuttle(c, colours, court);
}

/** Everything that moves, over the static layer. */
export function drawDynamic(c: Context, colours: Palette, hall: Hall, still: CanvasImageSource): void {
  const { time } = hall;
  c.drawImage(still, 0, 0);
  for (const p of hall.crowd) drawSpectator(c, colours, p, time);
  hall.board.forEach((line, k) => {
    c.fillStyle = line.highlight > 0 && Math.sin(time * 16) > 0 ? colours.knockout : k === 0 ? colours.muted : colours.dim;
    c.fillRect(BOARD.x + 4, BOARD.y + 3 + k * 3, line.length, 1);
    c.fillStyle = colours.dim;
    c.fillRect(BOARD.x + BOARD.w - 10, BOARD.y + 3 + k * 3, 6, 1);
  });
  for (const court of hall.courts) drawCourt(c, colours, court, time);
  for (const d of hall.desk) drawPerson(c, colours, d.x, d.y, d.look > 0.6 ? 0 : d.look < -0.6 ? 2 : 1, "muted");
  for (const w of hall.walkers) {
    const walking = (w.path.length > 0 || w.warm > 0) && !w.sitting;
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
 * Draws the hall at one pixel to one, then blown up by a whole number so its
 * pixels stay square. A hall larger than the panel drifts slowly about in it;
 * a smaller one sits in the middle.
 */
export function createRenderer(canvas: HTMLCanvasElement, colours: Palette): Renderer {
  const screen = context(canvas);
  const still = document.createElement("canvas");
  still.width = HALL_W;
  still.height = HALL_H;
  drawStatic(context(still), colours);
  const buffer = document.createElement("canvas");
  const small = context(buffer);
  let scale = MIN_SCALE;
  let ratio = 1;

  const offset = (room: number, size: number, sway: number) => Math.round((room - size) * (size > room ? 0.5 + 0.5 * Math.sin(sway) : 0.5));

  return {
    resize(panelWidth, panelHeight, pixelRatio) {
      ratio = Math.min(pixelRatio || 1, MAX_PIXEL_RATIO);
      const width = Math.max(1, panelWidth);
      const height = Math.max(1, panelHeight);
      scale = Math.max(MIN_SCALE, Math.min(Math.floor(width / (HALL_W + 6)), Math.floor(height / (HALL_H + 6))));
      buffer.width = Math.ceil(width / scale);
      buffer.height = Math.ceil(height / scale);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    },
    draw(hall) {
      const ox = offset(buffer.width, HALL_W, hall.time * 0.045);
      const oy = offset(buffer.height, HALL_H, hall.time * 0.03);
      small.setTransform(1, 0, 0, 1, 0, 0);
      small.fillStyle = colours.background;
      small.fillRect(0, 0, buffer.width, buffer.height);
      small.setTransform(1, 0, 0, 1, ox, oy);
      drawDynamic(small, colours, hall, still);

      screen.setTransform(1, 0, 0, 1, 0, 0);
      screen.imageSmoothingEnabled = false;
      screen.drawImage(buffer, 0, 0, buffer.width * scale * ratio, buffer.height * scale * ratio);
      // The lights over each court.
      screen.setTransform(ratio, 0, 0, ratio, 0, 0);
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
