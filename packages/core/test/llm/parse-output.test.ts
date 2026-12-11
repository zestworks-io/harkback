import { describe, expect, it } from "vitest";
import { parseModelOutput, streamingExplanation } from "../../src";

const labels = new Map([
  ["c1", "CONCEPT_1"],
  ["c2", "CONCEPT_2"],
]);
const card = (o: Record<string, unknown>) =>
  JSON.stringify({
    match: null,
    canonical: "LoRA",
    aliases: [],
    domain: "ml",
    broader: [],
    variants: [],
    prerequisites: [],
    confidence: {},
    ...o,
  });
const out = (c: string, evidence = "NONE") => `<explanation>低秩适配。</explanation>\n<evidence>${evidence}</evidence>\n<card>${c}</card>`;

describe("parseModelOutput", () => {
  it("parses the three blocks and maps the match label", () => {
    const r = parseModelOutput(out(card({ match: "c2" }), "we freeze the weights"), labels);
    expect(r.explanation).toBe("低秩适配。");
    expect(r.evidence).toBe("we freeze the weights");
    expect(r.card?.matchConceptId).toBe("CONCEPT_2");
    expect(r.flags).toEqual([]);
  });

  it("accepts a card wrapped in a json code fence and text outside the tags", () => {
    const r = parseModelOutput(`Sure!\n${out("```json\n" + card({}) + "\n```")}\nHope this helps.`, labels);
    expect(r.card?.canonical).toBe("LoRA");
  });

  it("treats NONE evidence as null", () => {
    expect(parseModelOutput(out(card({})), labels).evidence).toBeNull();
  });

  it("falls back to the whole output when the explanation tag is missing", () => {
    const r = parseModelOutput("LoRA 是一种微调方法。", labels);
    expect(r).toEqual({ explanation: "LoRA 是一种微调方法。", evidence: null, card: null, flags: ["card_missing"] });
  });

  // What a small built-in model writes: no tags, the card as a fenced JSON block, before or after the prose.
  const json = '{"match": "c1", "canonical": "Scaled Dot-Product Attention", "aliases": ["Scaled Dot Product Attention"], "domain": "ml"}';

  it("lifts an untagged card in a code fence out of the explanation", () => {
    const r = parseModelOutput("```json\n" + json + "\n```\nIt scales dot products by the key size.", labels);
    expect(r.explanation).toBe("It scales dot products by the key size.");
    expect(r.card?.canonical).toBe("Scaled Dot-Product Attention");
    expect(r.card?.matchConceptId).toBe("CONCEPT_1");
    expect(r.flags).toEqual([]);
  });

  it("lifts a bare untagged card, and an unclosed card block, out of the explanation", () => {
    expect(parseModelOutput("It scales dot products. " + json, labels).explanation).toBe("It scales dot products.");
    const r = parseModelOutput("It scales dot products.\n<card>" + json, labels);
    expect(r.explanation).toBe("It scales dot products.");
    expect(r.card?.canonical).toBe("Scaled Dot-Product Attention");
  });

  it("leaves an explanation empty when the reply is only a card", () => {
    expect(parseModelOutput("```json\n" + json + "\n```", labels).explanation).toBe("");
  });

  it("keeps braces of prose that are not a card", () => {
    expect(parseModelOutput("A set {1, 2} has two elements.", labels).explanation).toBe("A set {1, 2} has two elements.");
  });

  it("flags a malformed card", () => {
    const r = parseModelOutput(out("{not json"), labels);
    expect(r.card).toBeNull();
    expect(r.flags).toEqual(["card_missing"]);
  });

  it("validates and truncates card fields", () => {
    const r = parseModelOutput(
      out(
        card({
          match: "c9",
          domain: "deep-learning",
          aliases: Array.from({ length: 12 }, (_, i) => `alias${i}`).concat(["<script>", "x".repeat(81)]),
          broader: ["PEFT", "Fine-tuning"],
          variants: ["QLoRA", "DoRA", "LoRA+", "AdaLoRA", "VeRA"],
          prerequisites: ["Low-rank matrix", 42],
          confidence: { broader: 0.95, variants: -1, prerequisites: "high" },
        }),
      ),
      labels,
    );
    expect(r.card).toEqual({
      matchConceptId: null,
      translations: [],
      canonical: "LoRA",
      aliases: Array.from({ length: 8 }, (_, i) => `alias${i}`),
      domain: "other",
      broader: ["PEFT"],
      variants: ["QLoRA", "DoRA", "LoRA+"],
      prerequisites: ["Low-rank matrix"],
      confidence: { broader: 0.8, variants: 0, prerequisites: 0.5 },
    });
  });

  it("rejects a card whose canonical name is invalid", () => {
    expect(parseModelOutput(out(card({ canonical: "" })), labels).card).toBeNull();
    expect(parseModelOutput(out(card({ canonical: "a\nb" })), labels).card).toBeNull();
  });
});

describe("streamingExplanation", () => {
  it("returns the explanation text received so far", () => {
    expect(streamingExplanation("<expl")).toBe("");
    expect(streamingExplanation("<explanation>低秩")).toBe("低秩");
    expect(streamingExplanation("<explanation>低秩适配。</expla")).toBe("低秩适配。");
    expect(streamingExplanation("<explanation>低秩适配。</explanation><evidence>")).toBe("低秩适配。");
    expect(streamingExplanation("No tags at all")).toBe("No tags at all");
    expect(streamingExplanation("It scales. <card>{")).toBe("It scales.");
    expect(streamingExplanation('It scales. ```json\n{"match"')).toBe("It scales.");
    expect(streamingExplanation('{"match": "c1"')).toBe("");
  });
});

describe("parseModelOutput: name content", () => {
  it("drops card names without any letter or digit", () => {
    const r = parseModelOutput(out(card({ broader: ["()"], variants: ["**", "QLoRA"] })), labels);
    expect(r.card?.broader).toEqual([]);
    expect(r.card?.variants).toEqual(["QLoRA"]);
    expect(parseModelOutput(out(card({ canonical: "→" })), labels).card).toBeNull();
  });
});

describe("card translations", () => {
  const parse = (translations: unknown, language?: string, aliases: string[] = []) =>
    parseModelOutput(out(card({ translations, aliases })), labels, language).card?.translations;

  it("keeps names written in the explain language", () => {
    expect(parse(["低秩适配", "低秩自适应", "third"], "zh")).toEqual(["低秩适配", "低秩自适应"]);
  });
  it("drops names in the wrong script, English names and names already listed", () => {
    expect(parse(["Low-Rank Adaptation", "LoRA", "低秩适配"], "zh", ["低秩适配"])).toEqual([]);
    expect(parse(["ローラ", "Rang faible"], "ja")).toEqual(["ローラ"]);
    expect(parse(["Adaptación de rango bajo"], "es")).toEqual(["Adaptación de rango bajo"]);
    expect(parse(["anything"], "en")).toEqual([]);
  });
  it("is empty when the field is missing or malformed", () => {
    expect(parse(undefined, "zh")).toEqual([]);
    expect(parse(42, "zh")).toEqual([]);
  });
});

describe("tags of the prompt written back by the model", () => {
  it("drops <selected> around the term and keeps the term", () => {
    const tagged = parseModelOutput("<explanation>A <selected>Promise</selected> is an object.</explanation>", labels);
    expect(tagged.explanation).toBe("A Promise is an object.");
    const loose = parseModelOutput("A <selected>Promise</selected> is an object. <page_content>", labels);
    expect(loose.explanation).toBe("A Promise is an object.");
  });

  it("drops them while the reply is still being written", () => {
    expect(streamingExplanation("<explanation>A <selected>Promise</selected> is")).toBe("A Promise is");
    expect(streamingExplanation("A <selected>Promise</selected> is")).toBe("A Promise is");
    // A tag still being written, with an underscore in its name, is not shown either.
    expect(streamingExplanation("<explanation>see <page_con")).toBe("see");
    expect(streamingExplanation("see <earlier_cont")).toBe("see");
  });

  it("keeps tags the prompt does not use, which may be part of the explanation", () => {
    expect(parseModelOutput("<explanation>Use <div> for a block.</explanation>", labels).explanation).toBe("Use <div> for a block.");
  });
});
