import type { Block, ExtractedPage, Segment, SelectionContext } from "../source/extract";
import type { CaptionBuffer } from "./caption-buffer";

/** Caption lines on screen as a page: one block per line, lines apart from each other. */
export function pageFromLines(doc: Document, root: Element | null, lines: readonly Element[]): ExtractedPage {
  let text = "";
  const segments: Segment[] = [];
  const blocks: Block[] = [];
  for (const el of lines) {
    const walker = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    const start = text.length + (text ? 1 : 0);
    let own = "";
    const mine: Segment[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const data = (n as Text).data;
      if (!data) continue;
      mine.push({ node: n, start: start + own.length, end: start + own.length + data.length });
      own += data;
    }
    if (!/\S/.test(own)) continue;
    if (text) text += "\n";
    text += own;
    segments.push(...mine);
    blocks.push({ id: `b${blocks.length}`, el, start, end: start + own.length, section: "" });
  }
  return { root: root ?? doc.body, text, segments, blocks, abstractFirstSentence: "" };
}

/** The text around a selection from the lines shown, or null when it was never on screen. `key` names the video in paragraph ids. */
export function contextFromBuffer(buffer: CaptionBuffer, key: string, selection: string): SelectionContext | null {
  const found = buffer.context(selection);
  if (!found) return null;
  const exact = found.matched;
  return {
    selection: exact,
    paragraph: found.paragraph,
    paragraphId: `${key}:${found.t}`,
    section: "",
    locator: { exact: exact.slice(0, 500), prefix: found.prefix, suffix: found.suffix, t: found.t },
  };
}
