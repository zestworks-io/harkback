import { h } from "./dom";
import { dirOf } from "./languages";
import { t, type Lang } from "./strings";

/** A drag smaller than this either way is a click, which cancels. */
const MIN_SIDE = 24;

/**
 * Dims the page and lets the reader drag a box over a figure. Resolves to the box, in CSS pixels of the viewport, or to null
 * when the reader pressed Esc, clicked without dragging, or the browser took the pointer away.
 */
export function pickBox(root: ShadowRoot, lang: Lang): Promise<DOMRect | null> {
  return new Promise((resolve) => {
    const box = h("div", { className: "hb-pick-box", "data-hb": "figure-box", hidden: true });
    const layer = h(
      "div",
      { className: "hb-pick", "data-hb": "figure-picker" },
      h("div", { className: "hb-pick-hint", dir: dirOf(lang) }, t(lang, "figureHint")),
      box,
    );
    let start: { x: number; y: number } | null = null;
    let rect = new DOMRect();
    const draw = (e: PointerEvent): void => {
      if (!start) return;
      rect = new DOMRect(
        Math.min(start.x, e.clientX),
        Math.min(start.y, e.clientY),
        Math.abs(e.clientX - start.x),
        Math.abs(e.clientY - start.y),
      );
      Object.assign(box.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    };
    const finish = (picked: DOMRect | null): void => {
      document.removeEventListener("keydown", onKey, true);
      layer.remove();
      resolve(picked && picked.width >= MIN_SIDE && picked.height >= MIN_SIDE ? picked : null);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      finish(null);
    };
    layer.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      // The release is seen even outside the window, so the page is never left dimmed.
      layer.setPointerCapture?.(e.pointerId);
      start = { x: e.clientX, y: e.clientY };
      box.hidden = false;
      layer.classList.add("hb-dragging");
      draw(e);
    });
    layer.addEventListener("pointermove", draw);
    layer.addEventListener("pointerup", (e) => {
      if (!start) return;
      draw(e);
      finish(rect);
    });
    layer.addEventListener("pointercancel", () => finish(null));
    document.addEventListener("keydown", onKey, true);
    root.append(layer);
  });
}
