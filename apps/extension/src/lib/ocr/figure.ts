import { joinCjk } from "./convert";

/** A box in CSS pixels from the top left of the viewport. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A box drawn on the screen, when it is one: finite numbers, a size of its own, and no bigger than any screen. */
export function figureBox(box: unknown, dpr: unknown): { box: Box; dpr: number } | null {
  const b = box as Partial<Record<keyof Box, unknown>> | null;
  const n = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null);
  const x = n(b?.x, -20_000, 20_000);
  const y = n(b?.y, -20_000, 20_000);
  const width = n(b?.width, 1, 20_000);
  const height = n(b?.height, 1, 20_000);
  const ratio = n(dpr, 0.1, 10);
  if (x === null || y === null || width === null || height === null || ratio === null) return null;
  return { box: { x, y, width, height }, dpr: ratio };
}

/** Where to cut a figure out of a screenshot, in its pixels, and how big to draw it for OCR. */
export interface Crop {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** The size to draw the cut at for OCR: small text is read far better large. */
  dw: number;
  dh: number;
}

/** Room around the box, in CSS pixels, so a label drawn on its edge is not cut in half. */
const MARGIN = 8;
/** OCR reads text best when the figure's shorter side is at least this many pixels, */
const MIN_SHORT_SIDE = 600;
/** and takes too long with more than this on its longer side. */
const MAX_LONG_SIDE = 2500;

/**
 * The part of a screenshot under a box drawn on the page. The screenshot is in device pixels (`dpr` per CSS pixel); the
 * box gets a small margin and is cut to the screenshot. Null when nothing of it is on the screenshot.
 */
export function cropFor(box: Box, dpr: number, image: { width: number; height: number }, margin = MARGIN): Crop | null {
  const left = Math.max(0, Math.floor((box.x - margin) * dpr));
  const top = Math.max(0, Math.floor((box.y - margin) * dpr));
  const right = Math.min(image.width, Math.ceil((box.x + box.width + margin) * dpr));
  const bottom = Math.min(image.height, Math.ceil((box.y + box.height + margin) * dpr));
  const sw = right - left;
  const sh = bottom - top;
  if (sw <= 0 || sh <= 0) return null;
  const scale = Math.min(Math.max(1, MIN_SHORT_SIDE / Math.min(sw, sh)), MAX_LONG_SIDE / Math.max(sw, sh));
  return { sx: left, sy: top, sw, sh, dw: Math.max(1, Math.round(sw * scale)), dh: Math.max(1, Math.round(sh * scale)) };
}

/** Lines read with less confidence than this are mostly noise: the edge of a plot, a marker taken for a letter. */
export const FIGURE_MIN_CONFIDENCE = 40;
export const FIGURE_TEXT_CHARS = 1500;

/**
 * The lines of a figure worth sending: each read with enough confidence and with a letter or digit in it, its spaces
 * collapsed (and those OCR puts between Chinese and Japanese characters taken out).
 */
export function figureLines<T extends { text: string; confidence: number }>(
  lines: readonly T[],
  minConfidence = FIGURE_MIN_CONFIDENCE,
): T[] {
  return lines
    .filter((l) => l.confidence >= minConfidence)
    .map((l) => ({ ...l, text: joinCjk(l.text) }))
    .filter((l) => /[\p{L}\p{N}]/u.test(l.text));
}

/** The text of a figure as it is sent: its lines worth sending, one a line, cut to the limit. */
export const figureText = (lines: readonly { text: string; confidence: number }[], minConfidence = FIGURE_MIN_CONFIDENCE): string =>
  joinLines(figureLines(lines, minConfidence));

/** Lines already cleaned, as the text that is sent. */
export const joinLines = (lines: readonly { text: string }[]): string =>
  lines
    .map((l) => l.text)
    .join("\n")
    .slice(0, FIGURE_TEXT_CHARS);

/** The mean confidence of the lines `figureText` keeps; 0 when it keeps none. */
export function meanConfidence(lines: readonly { text: string; confidence: number }[], minConfidence = FIGURE_MIN_CONFIDENCE): number {
  const kept = figureLines(lines, minConfidence);
  return kept.length > 0 ? kept.reduce((n, l) => n + l.confidence, 0) / kept.length : 0;
}
