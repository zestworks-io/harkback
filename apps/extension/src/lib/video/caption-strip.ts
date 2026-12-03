import { allowCaptionSelection, setSelectable } from "./caption-select";

/** Room left below the caption line for a player's controls. */
const CONTROLS_PX = 64;

/** Marks Harkback's caption line. */
export const STRIP_ATTR = "data-hb-captions";

const BOX =
  "position:absolute !important; z-index:2147483646 !important; transform:translate(-50%,-100%) !important; margin:0 !important;" +
  "padding:.2em .5em !important; border-radius:4px !important; background:rgba(0,0,0,.78) !important; color:#fff !important;" +
  "font:500 var(--hb-cap-size,18px)/1.35 system-ui,-apple-system,'Segoe UI',sans-serif !important; text-align:center !important;" +
  "white-space:pre-wrap !important; letter-spacing:normal !important; text-transform:none !important; box-sizing:border-box !important;";

/**
 * The caption line Harkback draws over a video, in place of the browser's own. It is part of the page itself, not of Harkback's
 * overlay: a selection does not reach into a shadow root, and the reader selects a term in it to explain it. While the video
 * plays it lets clicks through to the video; while paused its text can be selected.
 */
export class CaptionStrip {
  private el: HTMLElement | null = null;
  private video: HTMLVideoElement | null = null;
  private paused = false;
  private release: (() => void) | null = null;

  constructor(private readonly doc: Document) {}

  get element(): HTMLElement | null {
    return this.el;
  }

  /** Shows `lines` over `video`; with no lines, hides the strip. */
  show(video: HTMLVideoElement, lines: readonly string[]): void {
    if (lines.length === 0) return this.hide();
    const el = this.ensure();
    this.video = video;
    el.replaceChildren(
      ...lines.map((text) => {
        const line = this.doc.createElement("div");
        line.textContent = text;
        return line;
      }),
    );
    el.style.display = "block";
    this.place();
  }

  hide(): void {
    if (this.el) this.el.style.display = "none";
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.el) return;
    setSelectable(this.el, paused);
    this.el.style.setProperty("pointer-events", paused ? "auto" : "none", "important");
  }

  lineElements(): Element[] {
    return this.el && this.el.style.display !== "none" ? [...this.el.children] : [];
  }

  destroy(): void {
    const win = this.doc.defaultView;
    win?.removeEventListener("resize", this.place);
    win?.removeEventListener("scroll", this.place, true);
    this.release?.();
    this.release = null;
    this.el?.remove();
    this.el = null;
    this.video = null;
  }

  private ensure(): HTMLElement {
    if (this.el) return this.el;
    const el = this.doc.createElement("div");
    el.setAttribute(STRIP_ATTR, "");
    el.style.cssText = BOX;
    (this.doc.body ?? this.doc.documentElement).append(el);
    this.el = el;
    this.release = allowCaptionSelection(this.doc, el, `[${STRIP_ATTR}]`, () => this.paused);
    this.setPaused(this.paused);
    const win = this.doc.defaultView;
    win?.addEventListener("resize", this.place, { passive: true });
    win?.addEventListener("scroll", this.place, { passive: true, capture: true });
    return el;
  }

  /** Over the bottom of the video, above its controls, where captions usually are, and as wide as it at most. */
  private readonly place = (): void => {
    const el = this.el;
    const video = this.video;
    if (!el || !video || el.style.display === "none") return;
    const r = video.getBoundingClientRect();
    const win = this.doc.defaultView;
    const x = win?.scrollX ?? 0;
    const y = win?.scrollY ?? 0;
    el.style.setProperty("left", `${r.left + x + r.width / 2}px`, "important");
    // Clear of a control bar along the bottom (the browser's own is about 60 pixels tall), as the browser's captions are.
    el.style.setProperty("top", `${r.bottom + y - Math.max(CONTROLS_PX, r.height * 0.12)}px`, "important");
    el.style.setProperty("max-width", `${Math.max(200, r.width * 0.9)}px`, "important");
    el.style.setProperty("--hb-cap-size", `${Math.max(14, Math.round(r.height * 0.045))}px`);
  };
}
