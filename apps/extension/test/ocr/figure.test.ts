import { describe, expect, it } from "vitest";
import { cropFor, figureBox, figureLines, figureText, joinLines, meanConfidence } from "../../src/lib/ocr/figure";

describe("cropFor", () => {
  const shot = { width: 2560, height: 1600 };

  it("maps the box to device pixels with a margin, and enlarges a small figure for OCR", () => {
    // 200 × 100 CSS pixels at 2x, with 8 px of margin on each side.
    const c = cropFor({ x: 100, y: 50, width: 200, height: 100 }, 2, shot)!;
    expect([c.sx, c.sy, c.sw, c.sh]).toEqual([184, 84, 432, 232]);
    // The shorter side becomes 600 pixels; the shape stays.
    expect(c.dh).toBe(600);
    expect(c.dw).toBe(Math.round(432 * (600 / 232)));
  });

  it("is cut to the screenshot at its edges", () => {
    const c = cropFor({ x: -40, y: 1500 / 2, width: 300, height: 200 }, 2, shot)!;
    expect(c.sx).toBe(0);
    expect(c.sy).toBe(1484);
    expect(c.sy + c.sh).toBe(1600);
    expect(c.sx + c.sw).toBe(Math.ceil((260 + 8) * 2));
  });

  it("keeps a large figure within the longest side OCR is given", () => {
    const c = cropFor({ x: 0, y: 0, width: 1280, height: 800 }, 2, shot)!;
    expect(Math.max(c.dw, c.dh)).toBeLessThanOrEqual(2500);
    expect(c.dw / c.dh).toBeCloseTo(c.sw / c.sh, 2);
  });

  it("takes the box exactly when asked for no margin, as the card shows it", () => {
    const c = cropFor({ x: 100, y: 50, width: 200, height: 100 }, 2, shot, 0)!;
    expect([c.sx, c.sy, c.sw, c.sh]).toEqual([200, 100, 400, 200]);
  });

  it("is null for a box off the screenshot", () => {
    expect(cropFor({ x: 3000, y: 0, width: 100, height: 100 }, 1, shot)).toBeNull();
  });
});

describe("figure text", () => {
  const lines = [
    { text: "Accuracy  (%)", confidence: 91 },
    { text: "~~ |", confidence: 80 },
    { text: "garble", confidence: 12 },
    { text: "训 练 步 数", confidence: 70 },
  ];

  it("keeps the lines read with enough confidence and some letters, cleaned", () => {
    expect(figureLines(lines).map((l) => l.text)).toEqual(["Accuracy (%)", "训练步数"]);
    expect(figureText(lines)).toBe("Accuracy (%)\n训练步数");
    expect(meanConfidence(lines)).toBeCloseTo((91 + 70) / 2);
    expect(meanConfidence([])).toBe(0);
  });

  it("is cut to its limit", () => {
    expect(joinLines(Array.from({ length: 400 }, () => ({ text: "label" })))).toHaveLength(1500);
  });
});

describe("figureBox", () => {
  it("accepts a box on the screen and refuses anything else", () => {
    expect(figureBox({ x: 1, y: 2, width: 30, height: 40, top: 2 }, 2)).toEqual({ box: { x: 1, y: 2, width: 30, height: 40 }, dpr: 2 });
    expect(figureBox({ x: 1, y: 2, width: 0, height: 40 }, 1)).toBeNull();
    expect(figureBox({ x: "1", y: 2, width: 30, height: 40 }, 1)).toBeNull();
    expect(figureBox({ x: 1, y: 2, width: 30, height: Infinity }, 1)).toBeNull();
    expect(figureBox({ x: 1, y: 2, width: 30, height: 40 }, 0)).toBeNull();
    expect(figureBox(null, 1)).toBeNull();
  });
});
