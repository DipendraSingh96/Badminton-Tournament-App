// A 3 by 5 pixel font: each glyph is its fifteen pixels, row by row.

const GLYPHS: Readonly<Record<string, string>> = {
  "A": "010101111101101",
  "B": "110101110101110",
  "C": "011100100100011",
  "D": "110101101101110",
  "E": "111100110100111",
  "F": "111100110100100",
  "G": "011100101101011",
  "H": "101101111101101",
  "I": "111010010010111",
  "K": "101101110101101",
  "L": "100100100100111",
  "M": "101111111101101",
  "N": "110101101101101",
  "O": "010101101101010",
  "P": "110101110100100",
  "R": "110101110101101",
  "S": "011100010001110",
  "T": "111010010010010",
  "U": "101101101101111",
  "V": "101101101101010",
  "W": "101101111111101",
  "Y": "101101010010010",
  "-": "000000111000000",
  " ": "000000000000000",
  "0": "111101101101111",
  "1": "010110010010111",
  "2": "110001010100111",
  "3": "110001010001110",
  "4": "101101111001001",
  "5": "111100110001110",
  "6": "011100111101111",
  "7": "111001010010010",
  "8": "111101111101111",
  "9": "111101111001110",
};
const BLANK = "000000000000000";

/** Writes capitals, figures, spaces and hyphens, one pixel between letters; anything else is a space. */
export function drawText(c: CanvasRenderingContext2D, text: string, x: number, y: number, colour: string): void {
  c.fillStyle = colour;
  for (let i = 0; i < text.length; i++) {
    const glyph = GLYPHS[text[i]!] ?? BLANK;
    for (let k = 0; k < 15; k++) if (glyph[k] === "1") c.fillRect(x + i * 4 + (k % 3), y + Math.floor(k / 3), 1, 1);
  }
}
