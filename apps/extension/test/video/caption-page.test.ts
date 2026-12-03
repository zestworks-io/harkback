// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { CaptionBuffer } from "../../src/lib/video/caption-buffer";
import { contextFromBuffer, pageFromLines } from "../../src/lib/video/caption-page";

function lines(...texts: string[]): Element[] {
  document.body.innerHTML = `<div id="root">${texts.map((t) => `<div class="line">${t}</div>`).join("")}</div>`;
  return [...document.querySelectorAll(".line")];
}

describe("pageFromLines", () => {
  it("keeps the lines apart, with ranges that land on the right words", () => {
    const els = lines("we fine-tune with LoRA", "which trains low rank adapters");
    const page = pageFromLines(document, document.getElementById("root"), els);
    expect(page.text).toBe("we fine-tune with LoRA\nwhich trains low rank adapters");
    expect(page.blocks).toHaveLength(2);
    expect(page.root.id).toBe("root");
    const at = page.text.indexOf("adapters");
    expect(page.segments.find((s) => s.start <= at && at < s.end)!.node.textContent).toBe("which trains low rank adapters");
  });

  it("skips a blank line and falls back to the body without a root", () => {
    const els = lines("one", "  ", "two");
    const page = pageFromLines(document, null, els);
    expect(page.text).toBe("one\ntwo");
    expect(page.blocks).toHaveLength(2);
    expect(page.root).toBe(document.body);
  });
});

describe("contextFromBuffer", () => {
  it("finds a selection among the lines shown, at their playback position", () => {
    const buffer = new CaptionBuffer();
    buffer.add(83, ["and LoRA again"]);
    expect(contextFromBuffer(buffer, "k", "LoRA")).toMatchObject({
      selection: "LoRA",
      paragraphId: "k:83",
      locator: { exact: "LoRA", t: 83 },
    });
    expect(contextFromBuffer(buffer, "k", "attention")).toBeNull();
  });
});
