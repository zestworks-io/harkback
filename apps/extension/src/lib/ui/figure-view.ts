import type { FigureResult } from "@harkback/core";
import { h } from "./dom";
import { renderMarkdown, renderTextWithMath } from "./markdown";
import { t, type Lang } from "./strings";

/** How a figure's card shows it. */
export interface FigureView {
  /** The picture of the figure, as it was read; null when none could be taken. */
  crop: HTMLCanvasElement | null;
  caption: string;
  /** The text read from the figure: what was sent, so the reader can check what OCR made of it. */
  text: string;
  /** Close this card and pick another figure. */
  onPickAnother(): void;
}

/**
 * The figure and its caption, shown while it is explained. The picture is a canvas, not an image with a data address: a
 * page's rules on images (its content security policy) do not apply to drawing, so they cannot keep it from showing. The
 * canvas moves from card to card as the figure is explained again.
 */
export function figureHead(lang: Lang, view: FigureView): HTMLElement {
  const head = h("div", { className: "hb-fig", "data-hb": "figure" }, view.crop);
  // A click shows the figure at the card's full width, uncut, and another puts it back.
  if (view.crop) view.crop.onclick = () => head.classList.toggle("hb-fig-big");
  if (view.caption) {
    const caption = h("p", { className: "hb-fig-cap hb-clamp", "data-hb": "figure-caption", dir: "auto" }, view.caption);
    head.append(caption);
    // Long captions are cut to a few lines until the reader asks for the rest.
    if (view.caption.length > 180) {
      const more = (e: Event) => {
        caption.classList.remove("hb-clamp");
        (e.target as Element).remove();
      };
      head.append(h("button", { type: "button", className: "hb-link", "data-hb": "figure-more", onclick: more }, t(lang, "figureMore")));
    }
  }
  return head;
}

/** What the figure shows, how to read it, and the text that was read from it. */
export function figureBody(lang: Lang, view: FigureView, result: FigureResult): HTMLElement[] {
  const body: HTMLElement[] = [];
  if (result.gist) body.push(h("p", { className: "hb-gist", "data-hb": "figure-gist", dir: "auto" }, renderTextWithMath(result.gist)));
  if (result.read.length > 0) {
    body.push(
      h("p", { className: "hb-fig-h" }, t(lang, "figureHowToRead")),
      h("div", { "data-hb": "figure-read", dir: "auto" }, renderMarkdown(result.read.map((p) => `- ${p}`).join("\n"))),
    );
  }
  // What was sent, folded away; nothing when no text was read.
  if (view.text)
    body.push(
      h(
        "details",
        { className: "hb-fig-read", "data-hb": "figure-text" },
        h("summary", {}, t(lang, "figureText")),
        h("pre", { dir: "auto" }, view.text),
      ),
    );
  return body;
}
