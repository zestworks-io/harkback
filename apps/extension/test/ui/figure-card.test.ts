// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { ExplainCard, type ExplainCardHandlers, type FigureView } from "../../src/lib/ui/explain-card";
import { pickBox } from "../../src/lib/ui/picker";

function handlers(): ExplainCardHandlers {
  return {
    onAnswer: vi.fn(),
    onAction: vi.fn(),
    onFollowUp: vi.fn(),
    onMarkSensitive: vi.fn(),
    onChoose: vi.fn(),
    onRetry: vi.fn(),
    onRetryWith: vi.fn(),
    onCancel: vi.fn(),
    onClose: vi.fn(),
    onReexplain: vi.fn(),
  };
}

function view(o: Partial<FigureView> = {}): FigureView {
  const crop = document.createElement("canvas");
  crop.width = 40;
  crop.height = 20;
  crop.dataset.hb = "figure-crop";
  return { crop, caption: "Figure 2: Training loss.", text: "Loss\nSteps", onPickAnother: vi.fn(), ...o };
}

describe("a figure's card", () => {
  it("shows the figure and its caption at once, then what it shows, how to read it and the text that was sent", () => {
    const h = handlers();
    const card = new ExplainCard("en", h);
    document.body.replaceChildren(card.el);
    const v = view();
    card.showFigure(v);
    const q = (hb: string) => card.el.querySelector<HTMLElement>(`[data-hb="${hb}"]`);
    expect(q("figure-crop")).toBe(v.crop);
    expect(q("figure-caption")!.textContent).toBe("Figure 2: Training loss.");
    expect(q("figure-more")).toBeNull();
    card.setStreaming("Loss fa");
    card.setFigure({ gist: "Loss falls.", read: ["The x axis is **steps**.", "Lower is better."] });
    card.formulaDone(false);
    expect(q("figure-gist")!.textContent).toBe("Loss falls.");
    expect([...card.el.querySelectorAll('[data-hb="figure-read"] li')].map((li) => li.textContent)).toEqual([
      "The x axis is steps.",
      "Lower is better.",
    ]);
    expect(q("figure-read")!.querySelector("strong")!.textContent).toBe("steps");
    expect(q("figure-text")!.querySelector("pre")!.textContent).toBe("Loss\nSteps");
    expect(q("note")!.textContent).toBe(
      "Read from the figure's text on this device; the picture was not sent. Figure explanations are not saved.",
    );
    expect(q("understood")).toBeNull();
    q("figure-again")!.click();
    expect(v.onPickAnother).toHaveBeenCalled();
    q("reexplain")!.click();
    expect(h.onReexplain).toHaveBeenCalled();
    expect(q("followup-open")).not.toBeNull();
  });

  it("cuts a long caption until More is pressed, and says when the source is sensitive", () => {
    const card = new ExplainCard("en", handlers());
    card.showFigure(view({ caption: `Figure 1: ${"long ".repeat(60)}`, text: "" }));
    const q = (hb: string) => card.el.querySelector<HTMLElement>(`[data-hb="${hb}"]`);
    expect(q("figure-caption")!.classList.contains("hb-clamp")).toBe(true);
    q("figure-more")!.click();
    expect(q("figure-caption")!.classList.contains("hb-clamp")).toBe(false);
    expect(q("figure-more")).toBeNull();
    card.setFigure({ gist: "g", read: [] });
    expect(q("figure-text")).toBeNull();
    card.formulaDone(true);
    expect(q("note")!.textContent).toMatch(/^Sensitive source: only a local model was used\. Read from the figure's text/);
  });

  it("says when there is nothing to explain, and offers another figure", () => {
    const v = view({ crop: null, caption: "", text: "" });
    const card = new ExplainCard("zh", handlers());
    card.showFigure(v);
    card.figureProblem("figureNothing");
    expect(card.el.querySelector('[data-hb="figure-problem"]')!.textContent).toContain("没有可读的内容");
    expect(card.el.querySelector('[data-hb="figure-crop"]')).toBeNull();
    card.el.querySelector<HTMLElement>('[data-hb="figure-again"]')!.click();
    expect(v.onPickAnother).toHaveBeenCalled();
  });
});

describe("pickBox", () => {
  const setup = () => {
    const host = document.createElement("div");
    document.body.replaceChildren(host);
    return host.attachShadow({ mode: "open" });
  };
  const pointer = (type: string, x: number, y: number) =>
    new PointerEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true });

  it("resolves to the box dragged, and dims the page with a hint meanwhile", async () => {
    const root = setup();
    const picked = pickBox(root, "en");
    const layer = root.querySelector<HTMLElement>('[data-hb="figure-picker"]')!;
    expect(layer.textContent).toContain("Drag a box over the figure");
    layer.dispatchEvent(pointer("pointerdown", 300, 200));
    layer.dispatchEvent(pointer("pointermove", 150, 260));
    expect(root.querySelector<HTMLElement>('[data-hb="figure-box"]')!.style.width).toBe("150px");
    layer.dispatchEvent(pointer("pointerup", 100, 280));
    const box = (await picked)!;
    expect([box.x, box.y, box.width, box.height]).toEqual([100, 200, 200, 80]);
    expect(root.querySelector('[data-hb="figure-picker"]')).toBeNull();
  });

  it("is cancelled by Esc, and by a click without a drag", async () => {
    const root = setup();
    const esc = pickBox(root, "en");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(await esc).toBeNull();
    const click = pickBox(root, "en");
    const layer = root.querySelector<HTMLElement>('[data-hb="figure-picker"]')!;
    layer.dispatchEvent(pointer("pointerdown", 300, 200));
    layer.dispatchEvent(pointer("pointerup", 310, 205));
    expect(await click).toBeNull();
  });
});

describe("pickBox when the pointer is taken away", () => {
  it("cancels on pointercancel, and captures the pointer while dragging", async () => {
    const host = document.createElement("div");
    document.body.replaceChildren(host);
    const root = host.attachShadow({ mode: "open" });
    const picked = pickBox(root, "en");
    const layer = root.querySelector<HTMLElement>('[data-hb="figure-picker"]')!;
    const capture = vi.fn();
    layer.setPointerCapture = capture;
    layer.dispatchEvent(new PointerEvent("pointerdown", { clientX: 10, clientY: 10, button: 0, pointerId: 7, bubbles: true }));
    expect(capture).toHaveBeenCalledWith(7);
    layer.dispatchEvent(new PointerEvent("pointermove", { clientX: 200, clientY: 200, bubbles: true }));
    layer.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true }));
    expect(await picked).toBeNull();
    expect(root.querySelector('[data-hb="figure-picker"]')).toBeNull();
  });
});

describe("a figure's picture", () => {
  it("is shown larger, and back, on a click", () => {
    const card = new ExplainCard("en", handlers());
    const v = view();
    card.showFigure(v);
    const head = card.el.querySelector<HTMLElement>('[data-hb="figure"]')!;
    v.crop!.click();
    expect(head.classList.contains("hb-fig-big")).toBe(true);
    v.crop!.click();
    expect(head.classList.contains("hb-fig-big")).toBe(false);
  });
});
