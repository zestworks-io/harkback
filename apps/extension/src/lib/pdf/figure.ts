import type { PDFDocumentProxy } from "pdfjs-dist";
import type { FigureCapture } from "../content/app";
import { figureText, meanConfidence } from "../ocr/figure";
import { CAPTION_CHARS, captionLike } from "../source/figure-text";
import { groupParagraphs, type PdfTextItem } from "./layout";
import { fromPdfJs, type RawTextItem } from "./text";

/** A rectangle in PDF units, y upwards. */
export interface PdfRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Where the letters of a run of text stand, around its baseline. */
const ASCENT = 0.8;
const DESCENT = 0.2;
/** Fewer letters than this inside the box, and the figure is taken for a picture whose text has to be read by OCR. */
export const MIN_NATIVE_LETTERS = 20;
/** The region is drawn at about this resolution for OCR and for the card, */
const RENDER_DPI = 200;
/** but never more than this many pixels on its longer side. */
const MAX_SIDE = 2500;
/** Room around the box, in CSS pixels, so a label on its edge is not cut. */
const MARGIN = 2;

const boxOf = (i: PdfTextItem): PdfRect => ({ x0: i.x, y0: i.y - DESCENT * i.h, x1: i.x + i.w, y1: i.y + ASCENT * i.h });

/**
 * The PDF's own text inside a box: each run whose middle is in it, a line per row, top to bottom and left to right. The
 * text of a figure drawn as vector graphics is exact this way, where OCR of its picture would only guess.
 */
export function textInBox(items: readonly PdfTextItem[], r: PdfRect): string {
  const inside = items.filter((i) => {
    if (!i.str.trim()) return false;
    const b = boxOf(i);
    const cx = (b.x0 + b.x1) / 2;
    const cy = (b.y0 + b.y1) / 2;
    return cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1;
  });
  const sorted = [...inside].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: PdfTextItem[][] = [];
  for (const item of sorted) {
    const line = lines.find((l) => Math.abs(l[0]!.y - item.y) <= 0.5 * Math.max(l[0]!.h, item.h));
    if (line) line.push(item);
    else lines.push([item]);
  }
  return lines
    .map((l) =>
      l
        .sort((a, b) => a.x - b.x)
        .map((i) => i.str.trim())
        .join(" "),
    )
    .join("\n");
}

export interface PdfParagraphBox {
  text: string;
  rect: PdfRect;
}

/** The paragraphs of a page as the reader lays them out, each with its text and the rectangle it covers. */
export function paragraphBoxes(items: readonly PdfTextItem[]): PdfParagraphBox[] {
  return groupParagraphs([...items]).paragraphs.map((p) => {
    const its = p.items.map((k) => items[k]!).filter((i) => i.str.trim());
    const boxes = its.map(boxOf);
    return {
      text: its
        .map((i) => i.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim(),
      rect: {
        x0: Math.min(...boxes.map((b) => b.x0)),
        y0: Math.min(...boxes.map((b) => b.y0)),
        x1: Math.max(...boxes.map((b) => b.x1)),
        y1: Math.max(...boxes.map((b) => b.y1)),
      },
    };
  });
}

/**
 * The caption of the figure in a box: the paragraph nearest to it that starts like a caption, below it or else above it (as
 * tables have theirs), within a quarter of the page. One that lies across the box's width wins over one beside it.
 */
export function pdfCaption(paragraphs: readonly PdfParagraphBox[], box: PdfRect, pageHeight: number): string {
  let best: { text: string; score: number } | null = null;
  for (const p of paragraphs) {
    if (!p.text || !captionLike(p.text)) continue;
    const gap = Math.max(0, p.rect.y0 - box.y1, box.y0 - p.rect.y1);
    if (gap > pageHeight / 4) continue;
    const above = (p.rect.y0 + p.rect.y1) / 2 > (box.y0 + box.y1) / 2;
    const across = Math.min(p.rect.x1, box.x1) - Math.max(p.rect.x0, box.x0) > 0;
    const score = gap + (above ? 0.02 * pageHeight : 0) + (across ? 0 : pageHeight);
    if (!best || score < best.score) best = { text: p.text, score };
  }
  return best ? best.text.slice(0, CAPTION_CHARS) : "";
}

/** The page under most of a box drawn on the screen, and the part of the box that is on it. */
export function pageUnder<T extends { rect: DOMRect }>(box: DOMRect, pages: readonly T[]): { page: T; part: DOMRect } | null {
  let best: { page: T; part: DOMRect; area: number } | null = null;
  for (const page of pages) {
    const r = page.rect;
    const left = Math.max(box.left, r.left);
    const top = Math.max(box.top, r.top);
    const width = Math.min(box.right, r.right) - left;
    const height = Math.min(box.bottom, r.bottom) - top;
    if (width <= 0 || height <= 0) continue;
    if (!best || width * height > best.area) best = { page, part: new DOMRect(left, top, width, height), area: width * height };
  }
  return best && { page: best.page, part: best.part };
}

export interface PdfFigureDeps {
  doc(): PDFDocumentProxy;
  /** Where the pages are drawn: `section.hb-page[data-page]` elements. */
  host: HTMLElement;
  /** Reads a picture with the reader's OCR engine; null when it cannot run. */
  recognize(image: HTMLCanvasElement): Promise<{ text: string; confidence: number }[] | null>;
}

/**
 * The PDF reader's way of reading a figure: no screenshot. The box is mapped onto the page under most of it; the PDF's own
 * text inside it is taken as it is, and only when there is next to none (a picture, or a scan) is the region drawn and read
 * by OCR. The region drawn is also the picture on the card.
 */
export function pdfFigure(deps: PdfFigureDeps) {
  return async (box: DOMRect): Promise<FigureCapture | null> => {
    const sections = [...deps.host.querySelectorAll<HTMLElement>("section.hb-page[data-page]")];
    const under = pageUnder(
      box,
      sections.map((el) => ({ el, rect: el.getBoundingClientRect() })),
    );
    if (!under) return null;
    const page = await deps.doc().getPage(Number(under.page.el.dataset.page));
    const unit = page.getViewport({ scale: 1 });
    const css = page.getViewport({ scale: under.page.rect.width / unit.width });
    const left = under.part.left - under.page.rect.left;
    const top = under.part.top - under.page.rect.top;
    const [ax, ay] = css.convertToPdfPoint(left, top) as [number, number];
    const [bx, by] = css.convertToPdfPoint(left + under.part.width, top + under.part.height) as [number, number];
    const rect: PdfRect = { x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by) };

    const content = await page.getTextContent();
    const items = fromPdfJs(content.items as RawTextItem[]).filter((i) => !i.rotated);
    const native = textInBox(items, rect);

    // The region, with a margin, drawn at about 200 dpi.
    const toRender = Math.min(RENDER_DPI / 72 / css.scale, MAX_SIDE / (Math.max(under.part.width, under.part.height) + 2 * MARGIN));
    const viewport = page.getViewport({ scale: css.scale * toRender });
    const x = Math.max(0, (left - MARGIN) * toRender);
    const y = Math.max(0, (top - MARGIN) * toRender);
    const canvas = document.createElement("canvas");
    canvas.dataset.hb = "figure-crop";
    canvas.width = Math.max(1, Math.round(Math.min(viewport.width - x, (under.part.width + 2 * MARGIN) * toRender)));
    canvas.height = Math.max(1, Math.round(Math.min(viewport.height - y, (under.part.height + 2 * MARGIN) * toRender)));
    let crop: HTMLCanvasElement | null = canvas;
    await page.render({ canvas, viewport, transform: [1, 0, 0, 1, -x, -y] }).promise.catch(() => {
      crop = null;
    });

    let text = figureText(native.split("\n").map((line) => ({ text: line, confidence: 100 })));
    let confidence: number | undefined;
    if ((text.match(/\p{L}/gu) ?? []).length < MIN_NATIVE_LETTERS && crop) {
      const lines = await deps.recognize(canvas).catch(() => null);
      const read = lines ? figureText(lines) : "";
      if ((read.match(/\p{L}/gu) ?? []).length > (text.match(/\p{L}/gu) ?? []).length) {
        text = read;
        confidence = meanConfidence(lines!);
      }
    }
    return {
      text,
      ...(confidence !== undefined ? { confidence } : {}),
      crop,
      caption: pdfCaption(paragraphBoxes(items), rect, unit.height),
    };
  };
}
