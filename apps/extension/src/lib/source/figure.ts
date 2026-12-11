import type { ExtractedPage } from "./extract";
import { collapse } from "./figure-text";

/**
 * The caption of the figure under a box drawn on a web page: from the elements at its centre and corners, centre first. A
 * `figure`'s figcaption (arXiv's and Wikipedia's included), a table's caption, else a picture's own description, else a
 * block just below or above it that starts like a caption. "" when there is none.
 *
 * The background runs this in the page with `scripting.executeScript`, while Harkback's own marks are hidden for the
 * screenshot, so it keeps the script that stays in every page small. It has to stand alone: everything it uses is inside it
 * or passed in. `pattern` is how a caption starts (`CAPTION_PATTERN`); `given` stands for the elements under the box in tests.
 */
export function captionAt(
  box: { x: number; y: number; width: number; height: number },
  pattern: string,
  max: number,
  given?: Element[],
): string {
  const like = new RegExp(pattern, "iu");
  const clean = (s: string | null | undefined): string => (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const textOf = (el: Element | null | undefined): string => clean(el?.textContent);
  let elements = given;
  if (!elements) {
    const inset = Math.min(8, box.width / 4, box.height / 4);
    const xs = [box.x + box.width / 2, box.x + inset, box.x + box.width - inset];
    const ys = [box.y + box.height / 2, box.y + inset, box.y + box.height - inset];
    const found = new Set<Element>();
    for (const [i, j] of [
      [0, 0],
      [1, 1],
      [2, 1],
      [1, 2],
      [2, 2],
    ] as const)
      for (const el of document.elementsFromPoint(xs[i]!, ys[j]!))
        if (el !== document.documentElement && el !== document.body) found.add(el);
    elements = [...found];
  }
  // The figure (or Wikipedia thumbnail, or table) an element is in; an outer one whose caption reads like one wins over
  // the inner one of a panel ("(a) …").
  let fallback = "";
  for (const el of elements) {
    for (let f = el.closest("figure, .thumb, table"); f; f = f.parentElement?.closest("figure, .thumb, table") ?? null) {
      // Its own caption first: a figure of panels holds the panels' captions too.
      const caption = textOf(
        f.matches("table")
          ? f.querySelector(":scope > caption")
          : (f.querySelector(":scope > figcaption") ?? f.querySelector(".thumbcaption, figcaption")),
      );
      if (like.test(caption)) return caption;
      fallback ||= caption;
    }
  }
  if (fallback) return fallback;
  // A picture's own description, when it is one: not a file name, and with a few letters in it.
  for (const el of elements) {
    const media = el.closest("img, svg, canvas, [role='img']");
    for (const name of ["alt", "aria-label", "title"]) {
      const v = clean(media?.getAttribute(name));
      if (/\p{L}{3}/u.test(v) && !/^\S+\.(?:png|jpe?g|gif|svg|webp|avif)$/i.test(v)) return v;
    }
  }
  // A block next to the figure that reads like a caption: just below it, or just above it (where tables have theirs).
  for (const el of elements) {
    let node: Element | null = el;
    for (let level = 0; node && level < 4 && node !== document.body; level++, node = node.parentElement) {
      for (const step of ["nextElementSibling", "previousElementSibling"] as const) {
        let sibling = node[step];
        for (let i = 0; sibling && i < 2; i++, sibling = sibling[step]) {
          const caption = textOf(sibling);
          if (like.test(caption)) return caption;
          if (caption) break;
        }
      }
    }
  }
  return "";
}

/** The section a figure is in: that of the page's block where its caption is; "" when the caption is not in the page text. */
export function sectionOf(page: ExtractedPage, caption: string): string {
  const head = collapse(caption)
    .slice(0, 40)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/ /g, "\\s+");
  const at = head ? page.text.search(new RegExp(head)) : -1;
  let found = "";
  if (at >= 0) for (const b of page.blocks) if (b.start <= at) found = b.section;
  return found;
}
