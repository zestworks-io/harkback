import { describe, expect, it } from "vitest";
import type { ExplainRequestMsg } from "../../src/lib/explain/explain";
import { answerFigure, figureFollowUp, planFigure, type FigureRequestMsg } from "../../src/lib/explain/figure";
import type { PortOut } from "../../src/lib/messaging/messages";
import { DEFAULT_SETTINGS, type ModelConfig, type Settings } from "../../src/lib/storage/settings";
import { world } from "../helpers";

const remote: ModelConfig = {
  id: "r",
  label: "Remote",
  baseUrl: "https://api.example.com/v1",
  apiKey: "k",
  model: "gpt",
  provider: "custom",
};
const local: ModelConfig = {
  id: "l",
  label: "Ollama",
  baseUrl: "http://127.0.0.1:11434/v1",
  apiKey: "",
  model: "qwen",
  provider: "ollama",
};
const settings = (o: Partial<Settings> = {}): Settings => ({
  ...DEFAULT_SETTINGS,
  models: [remote, local],
  defaultModelId: "r",
  localModelId: "l",
  ...o,
});
const ctx = { url: "https://example.com/post", incognito: false };
const figure: FigureRequestMsg = { caption: "Figure 2: Training loss over steps.", figureText: "Loss\n0.5\nSteps (k)", confidence: 83 };
const req = (o: Partial<ExplainRequestMsg> = {}): ExplainRequestMsg & { figure: FigureRequestMsg } => ({
  mode: "explain",
  selection: figure.caption,
  paragraph: figure.caption,
  paragraphId: "figure",
  section: "4 Experiments",
  pageTitle: "A post",
  abstractFirstSentence: "",
  pageText:
    "We train for a while. As Figure 2 shows, the loss falls quickly.\nFigure 2: Training loss over steps.\nFigure 3 is about time.",
  locator: { exact: figure.caption, prefix: "", suffix: "" },
  source: { source_id: "url:example.com/post", ids: {}, title: "A post", license: "unknown" },
  figure,
  ...o,
});

describe("planFigure", () => {
  it("sends a sensitive source only to the local model", () => {
    const w = world();
    w.source("url:example.com/post", "sensitive");
    const plan = planFigure(req(), ctx, settings(), w.state());
    expect(plan.kind === "ok" && plan.model.id).toBe("l");
    expect(planFigure(req(), ctx, settings({ localModelId: null }), w.state())).toEqual({ kind: "error", code: "needs_local_model" });
  });

  it("refuses a site that is turned off, and a figure with nothing to send", () => {
    expect(planFigure(req(), ctx, settings({ sites: [{ pattern: "example.com", disabled: true }] }), world().state())).toEqual({
      kind: "error",
      code: "site_disabled",
    });
    expect(planFigure(req({ figure: { caption: " ", figureText: "~ |" } }), ctx, settings(), world().state())).toEqual({
      kind: "error",
      code: "empty_selection",
    });
  });

  it("finds the label and the sentences that refer to the figure in the page text, and keeps to the limits", () => {
    const plan = planFigure(
      req({ mode: "reexplain", figure: { ...figure, figureText: "t".repeat(5000) } }),
      ctx,
      settings(),
      world().state(),
    );
    if (plan.kind !== "ok") throw new Error(plan.code);
    expect(plan.figure).toMatchObject({
      label: "Figure 2",
      references: ["As Figure 2 shows, the loss falls quickly."],
      section: "4 Experiments",
      mode: "reexplain",
      confidence: 83,
      language: "en",
    });
    expect(plan.figure.figureText).toHaveLength(1500);
    expect(plan.messages.at(-1)!.content).toContain("Figure: Figure 2");
  });

  it("ignores fields of the wrong type, as from an untrusted message", () => {
    const plan = planFigure(
      req({ figure: { caption: "Figure 2: x", figureText: 5, confidence: "high" } as unknown as FigureRequestMsg }),
      ctx,
      settings(),
      world().state(),
    );
    if (plan.kind !== "ok") throw new Error(plan.code);
    expect(plan.figure.figureText).toBe("");
    expect(plan.figure.confidence).toBeUndefined();
  });
});

describe("answerFigure", () => {
  const raw = "<gist>Loss falls with training.</gist><read>\n- The x axis is steps.\n- Lower is better.\n</read>";

  it("streams the gist, posts the result, and finishes without recording", async () => {
    const plan = planFigure(req(), ctx, settings(), world().state());
    if (plan.kind !== "ok") throw new Error(plan.code);
    const posted: PortOut[] = [];
    const result = await answerFigure(plan, {
      stream: async (onDelta) => {
        onDelta("<gist>Loss fa");
        onDelta(raw);
        return raw;
      },
      post: (m) => posted.push(m),
      sensitive: true,
    });
    expect(posted).toEqual([
      { type: "figure_delta", gist: "Loss fa" },
      { type: "figure_delta", gist: "Loss falls with training." },
      { type: "figure", result: { gist: "Loss falls with training.", read: ["The x axis is steps.", "Lower is better."] } },
      { type: "done", encounterId: null, recorded: false, sensitive: true },
    ]);
    expect(figureFollowUp(plan, result)).toEqual({
      term: "Figure 2: Training loss over steps.",
      explanation: "Loss falls with training.\n- The x axis is steps.\n- Lower is better.",
    });
  });

  it("fails, posting no result, when the reply has neither block", async () => {
    const plan = planFigure(req(), ctx, settings(), world().state());
    if (plan.kind !== "ok") throw new Error(plan.code);
    const posted: PortOut[] = [];
    await expect(
      answerFigure(plan, { stream: async () => "The figure shows loss.", post: (m) => posted.push(m), sensitive: false }),
    ).rejects.toMatchObject({
      code: "http",
    });
    expect(posted).toEqual([]);
  });
});
