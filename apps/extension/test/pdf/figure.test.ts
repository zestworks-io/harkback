// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { pageUnder, paragraphBoxes, pdfCaption, textInBox, type PdfRect } from "../../src/lib/pdf/figure";
import type { PdfTextItem } from "../../src/lib/pdf/layout";

const item = (str: string, x: number, y: number, h = 10, w = str.length * 5): PdfTextItem => ({ str, x, y, w, h });

describe("textInBox", () => {
  // A plot between y = 400 and y = 600, its labels drawn as text, with prose above and below it.
  const items = [
    item("Prose above the figure.", 50, 650),
    item("Loss", 60, 560),
    item("1.0", 80, 540),
    item("0.5", 80, 480),
    item("Steps", 250, 410),
    item("(k)", 285, 410),
    item("Prose below.", 50, 350),
    item(" ", 100, 500),
  ];
  const box: PdfRect = { x0: 40, y0: 400, x1: 500, y1: 600 };

  it("takes the runs whose middle is in the box, a line per row, top to bottom and left to right", () => {
    expect(textInBox(items, box)).toBe("Loss\n1.0\n0.5\nSteps (k)");
  });

  it("is empty for a box with no text in it", () => {
    expect(textInBox(items, { x0: 600, y0: 0, x1: 700, y1: 100 })).toBe("");
  });
});

describe("pdfCaption", () => {
  const page = 800;
  const box: PdfRect = { x0: 100, y0: 400, x1: 400, y1: 600 };

  it("is the paragraph below that starts like a caption", () => {
    const paragraphs = paragraphBoxes([
      item("Figure 2: Training loss over", 100, 380, 9, 250),
      item("steps for both models.", 100, 369, 9, 200),
      item("The text goes on here and here.", 100, 330, 10, 300),
    ]);
    expect(pdfCaption(paragraphs, box, page)).toBe("Figure 2: Training loss over steps for both models.");
  });

  it("is the one above when there is none below, as tables have it", () => {
    const paragraphs = paragraphBoxes([item("Table 1: Results.", 100, 620), item("Plain prose below the table.", 100, 330)]);
    expect(pdfCaption(paragraphs, box, page)).toBe("Table 1: Results.");
  });

  it("prefers one across the box to one in the other column, and ignores captions far away", () => {
    const beside = { text: "Figure 9: Another figure.", rect: { x0: 450, y0: 590, x1: 700, y1: 600 } };
    const under = { text: "Figure 2: This one.", rect: { x0: 120, y0: 350, x1: 380, y1: 360 } };
    expect(pdfCaption([beside, under], box, page)).toBe("Figure 2: This one.");
    const far = { text: "Figure 5: Far away.", rect: { x0: 100, y0: 50, x1: 300, y1: 60 } };
    expect(pdfCaption([far], box, page)).toBe("");
    expect(pdfCaption([{ text: "Plain prose.", rect: { x0: 100, y0: 380, x1: 300, y1: 390 } }], box, page)).toBe("");
  });
});

describe("pageUnder", () => {
  it("is the page under most of the box, with the part of the box on it", () => {
    const pages = [
      { n: 1, rect: new DOMRect(0, 0, 600, 800) },
      { n: 2, rect: new DOMRect(0, 812, 600, 800) },
    ];
    const r = pageUnder(new DOMRect(100, 700, 200, 300), pages)!;
    expect(r.page.n).toBe(2);
    expect([r.part.x, r.part.y, r.part.width, r.part.height]).toEqual([100, 812, 200, 188]);
    expect(pageUnder(new DOMRect(700, 0, 50, 50), pages)).toBeNull();
  });
});
