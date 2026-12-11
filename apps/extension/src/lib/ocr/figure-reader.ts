import { browser } from "wxt/browser";
import type { FigureLine } from "../messaging/messages";
import { startEngine, type Engine } from "./engine";
import { cropFor, figureLines, meanConfidence, type Box } from "./figure";
import { BUNDLED_LANGUAGE, normalizeLanguages } from "./languages";
import { getPack, installedPacks } from "./store";

/** The engine is ended after this long without a figure to read; starting it again takes a second or two. */
const IDLE_MS = 120_000;
const START_TIMEOUT_MS = 60_000;
const READ_TIMEOUT_MS = 60_000;
/** Every language read at once slows the engine down; English and the first packs installed are enough for a figure. */
const MAX_LANGUAGES = 3;
/** The picture sent back for the card is no bigger than this on its longer side. */
const CARD_SIDE = 1200;

let engine: Promise<Engine> | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let queue: Promise<unknown> = Promise.resolve();

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out")), ms))]);
}

/** The engine, started with English and the language packs the reader installed, the same files the PDF reader uses. */
function engineNow(): Promise<Engine> {
  clearTimeout(idle);
  if (!engine) {
    // The same files the reader uses, beside the page that runs them.
    const assets = new URL("ocr/", browser.runtime.getURL("/offscreen.html")).href;
    const started = installedPacks()
      .catch(() => [] as string[])
      .then((packs) =>
        startEngine(
          normalizeLanguages([BUNDLED_LANGUAGE, ...packs]).slice(0, MAX_LANGUAGES),
          {
            worker: `${assets}worker.min.js`,
            core: `${assets}tesseract-core-simd-lstm.wasm.js`,
            bundledPack: `${assets}eng.traineddata`,
          },
          (code) => getPack(code),
        ),
      );
    const current = within(started, START_TIMEOUT_MS);
    engine = current;
    current.catch(() => {
      // A failed start is not kept: the next figure tries again. A start that finishes after giving up on it is ended.
      if (engine === current) engine = null;
      void started.then((e) => e.terminate()).catch(() => undefined);
    });
  }
  return engine;
}

function endWhenIdle(): void {
  clearTimeout(idle);
  idle = setTimeout(() => {
    const e = engine;
    engine = null;
    void e?.then((x) => x.terminate()).catch(() => undefined);
  }, IDLE_MS);
}

function canvas(width: number, height: number): HTMLCanvasElement {
  return Object.assign(document.createElement("canvas"), { width, height });
}

/**
 * Cuts the box out of a screenshot of the tab and reads its text. The screenshot and the cut stay on this device: the cut
 * goes back to the page only to be shown on its card.
 */
type Read = { ok: true; crop: string; lines: FigureLine[]; confidence: number } | { ok: false; code: "ocr_failed" };

async function read(image: string, box: Box, dpr: number): Promise<Read> {
  const shot = await createImageBitmap(await (await fetch(image)).blob());
  try {
    const crop = cropFor(box, dpr, shot);
    if (!crop) return { ok: false, code: "ocr_failed" };
    const large = canvas(crop.dw, crop.dh);
    const ctx = large.getContext("2d")!;
    // Text on a transparent background reads as black on black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, crop.dw, crop.dh);
    ctx.drawImage(shot, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, crop.dw, crop.dh);
    // The card shows just the box: a margin would bring in the edge of the caption, which the card shows below it anyway.
    const exact = cropFor(box, dpr, shot, 0) ?? crop;
    const fit = Math.min(1, CARD_SIDE / Math.max(exact.sw, exact.sh));
    const small = canvas(Math.max(1, Math.round(exact.sw * fit)), Math.max(1, Math.round(exact.sh * fit)));
    small.getContext("2d")!.drawImage(shot, exact.sx, exact.sy, exact.sw, exact.sh, 0, 0, small.width, small.height);
    const running = engineNow();
    const reader = await running;
    const found = await within(reader.recognize(large), READ_TIMEOUT_MS).catch((e: unknown) => {
      // A stuck read keeps its engine busy: it is ended, and the next figure starts a fresh one.
      if (engine === running) engine = null;
      void reader.terminate().catch(() => undefined);
      throw e;
    });
    // Only the lines worth sending go back, cleaned; the page joins them.
    const lines: FigureLine[] = figureLines(found).map((l) => ({ text: l.text, confidence: l.confidence }));
    return { ok: true, crop: small.toDataURL("image/png"), lines, confidence: meanConfidence(found) };
  } finally {
    shot.close();
  }
}

/** One figure at a time: the engine reads one picture at once. */
export function readFigure(image: string, box: Box, dpr: number): Promise<Read> {
  const run = () => read(image, box, dpr).catch(() => ({ ok: false, code: "ocr_failed" }) as const);
  const next = queue.then(run, run);
  queue = next.finally(endWhenIdle);
  return next;
}
