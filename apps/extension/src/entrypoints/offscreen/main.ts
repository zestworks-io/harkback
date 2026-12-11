import { browser } from "wxt/browser";
import { figureBox } from "../../lib/ocr/figure";
import { readFigure } from "../../lib/ocr/figure-reader";

// Service workers cannot create blob URLs or run OCR; this document creates one for each backup download, and reads the
// text of a figure from a screenshot of its tab.
browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  const m = message as { type?: unknown; text?: unknown; image?: unknown; box?: unknown; dpr?: unknown } | null;
  if (sender.id !== browser.runtime.id) return false;
  if (m?.type === "offscreen:blob-url" && typeof m.text === "string") {
    const url = URL.createObjectURL(new Blob([m.text], { type: "application/x-ndjson" }));
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
    sendResponse({ url });
    return false;
  }
  // Only from the background: a page of a tab, even one of this extension, never hands this document a picture to read.
  if (m?.type === "offscreen:figure" && sender.tab === undefined && typeof m.image === "string" && m.image.startsWith("data:image/png;")) {
    const valid = figureBox(m.box, m.dpr);
    if (!valid) return false;
    void readFigure(m.image, valid.box, valid.dpr).then(sendResponse);
    return true;
  }
  return false;
});
