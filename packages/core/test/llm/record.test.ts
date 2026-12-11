import { describe, expect, it } from "vitest";
import { parseEvent, type HarkEvent } from "@harkback/spec";
import { buildRecordEvents, clampSource, createEventFactory, replay, resolveConcept, type ParsedOutput, type RecordInput } from "../../src";
import { concept, ev, id } from "../helpers";

const source = {
  source_id: "arxiv:2305.14314",
  ids: { arxiv: "2305.14314" },
  title: "QLoRA",
  license: "unknown",
  sensitivity: "normal" as const,
};
const locator = { exact: "LoRA", prefix: "we apply ", suffix: " to", section: "3" };

const parsed = (card: ParsedOutput["card"]): ParsedOutput => ({
  explanation: "低秩适配。",
  evidence: null,
  card,
  flags: card ? [] : ["card_missing"],
});

const card = (o: Partial<NonNullable<ParsedOutput["card"]>> = {}): NonNullable<ParsedOutput["card"]> => ({
  matchConceptId: null,
  canonical: "LoRA",
  aliases: ["Low-Rank Adaptation", "低秩适配"],
  translations: [],
  domain: "ml",
  broader: ["PEFT"],
  variants: ["QLoRA"],
  prerequisites: ["Matrix rank"],
  confidence: { broader: 0.7, variants: 0.7, prerequisites: 0.5 },
  ...o,
});

function input(o: Partial<RecordInput>, events: HarkEvent[] = []): RecordInput {
  let seq = 0;
  let n = 0;
  return {
    factory: createEventFactory({ device: "dev_aaaa", nextSeq: () => ++seq, now: () => Date.UTC(2026, 8, 24) }),
    state: replay(events),
    source,
    selection: "LoRA",
    locator,
    parsed: parsed(card()),
    tier: "external_knowledge",
    model: "test-model",
    conceptId: null,
    newId: () => id(500 + ++n),
    ...o,
  };
}

describe("resolveConcept", () => {
  const candidate = { conceptId: id(1), canonicalName: "LoRA", domain: "ml" as const, score: 0.7, isPlaceholder: false };
  it("uses the model's match first", () => {
    expect(resolveConcept(parsed(card({ matchConceptId: id(1) })), [])).toEqual({ kind: "existing", conceptId: id(1) });
  });
  it("asks the user when a close candidate exists but the model did not match", () => {
    expect(resolveConcept(parsed(card()), [candidate])).toEqual({ kind: "ask_user", candidate });
  });
  it("creates a new concept otherwise", () => {
    expect(resolveConcept(parsed(card()), [{ ...candidate, score: 0.4 }])).toEqual({ kind: "new" });
  });

  describe("by the names on the card", () => {
    const attention = (o: Partial<NonNullable<ParsedOutput["card"]>> = {}) =>
      parsed(card({ canonical: "Attention mechanism", aliases: ["注意力机制"], ...o }));

    it("joins a selection in another language to the concept that already has the card's English name", () => {
      const state = replay([concept(1, "Attention mechanism")]);
      expect(resolveConcept(attention(), [], state)).toEqual({ kind: "existing", conceptId: id(1) });
    });
    it("also joins through an alias of the existing concept, and goes ahead of asking the user", () => {
      const state = replay([concept(1, "Attention", "ml", ["Attention mechanism"])]);
      const close = { conceptId: id(9), canonicalName: "Other", domain: "ml" as const, score: 0.8, isPlaceholder: false };
      expect(resolveConcept(attention(), [close], state)).toEqual({ kind: "existing", conceptId: id(1) });
    });
    it("keeps the same name in another domain a different concept", () => {
      const state = replay([concept(1, "Attention mechanism", "bio")]);
      expect(resolveConcept(attention(), [], state)).toEqual({ kind: "new" });
    });
    it("does not join on a loose alias the model listed", () => {
      const state = replay([concept(1, "Attention")]);
      expect(resolveConcept(attention({ canonical: "Self-attention", aliases: ["Attention"] }), [], state)).toEqual({ kind: "new" });
    });
    it("never joins when the card's field is only 'other'", () => {
      const state = replay([concept(1, "Attention mechanism", "other")]);
      expect(resolveConcept(attention({ domain: "other" }), [], state)).toEqual({ kind: "new" });
    });
    it("prefers the model's own match, and does nothing without a state", () => {
      const state = replay([concept(1, "Attention mechanism")]);
      expect(resolveConcept(attention({ matchConceptId: id(7) }), [], state)).toEqual({ kind: "existing", conceptId: id(7) });
      expect(resolveConcept(attention(), [])).toEqual({ kind: "new" });
    });
    it("records the selection and the card's names as aliases of the joined concept", () => {
      const state = replay([concept(1, "Attention mechanism")]);
      const out = buildRecordEvents(input({ state, selection: "注意力机制", parsed: attention(), conceptId: id(1) }));
      expect(out.filter((e) => e.type === "concept.created").length).toBe(3); // placeholders only
      const aliases = out.filter((e) => e.type === "concept.alias_added").map((e) => (e.payload as { alias: string }).alias);
      expect(aliases).toContain("注意力机制");
      expect(replay([...[concept(1, "Attention mechanism")], ...out]).concepts.size).toBe(4);
    });
  });
});

describe("buildRecordEvents", () => {
  it("creates source, concept, encounter, placeholders and edges for a new concept", () => {
    const events = buildRecordEvents(input({}));
    expect(events.map((e) => e.type)).toEqual([
      "source.seen",
      "concept.created",
      "encounter.created",
      "concept.created",
      "edge.proposed",
      "concept.created",
      "edge.proposed",
      "concept.created",
      "edge.proposed",
    ]);
    for (const e of events) expect(parseEvent(e).kind).toBe("event");
    const state = replay(events);
    const lora = [...state.concepts.values()].find((c) => c.canonicalName === "LoRA")!;
    expect(lora.isPlaceholder).toBe(false);
    expect(lora.names).toEqual(["LoRA", "Low-Rank Adaptation", "低秩适配"]);
    const qlora = [...state.concepts.values()].find((c) => c.canonicalName === "QLoRA")!;
    expect(qlora.isPlaceholder).toBe(true);
    expect(state.edges.get(`${qlora.id}>variant_of>${lora.id}`)?.confidence).toBe(0.7);
  });

  it("adds only unknown aliases to an existing concept and reuses known concepts for edges", () => {
    const prior = [ev("source.seen", source), concept(1, "LoRA", "ml", ["Low-Rank Adaptation"]), concept(2, "PEFT")];
    const events = buildRecordEvents(input({ conceptId: id(1) }, prior));
    expect(events.filter((e) => e.type === "source.seen")).toHaveLength(0);
    const aliasEvents = events.filter((e) => e.type === "concept.alias_added");
    expect(aliasEvents.map((e) => (e.type === "concept.alias_added" ? e.payload.alias : ""))).toEqual(["低秩适配"]);
    const edgeToPeft = events.find((e) => e.type === "edge.proposed" && e.payload.to === id(2));
    expect(edgeToPeft).toBeDefined();
  });

  it("resolves a merged concept id to its representative", () => {
    const prior = [concept(1, "LoRA"), concept(2, "Low-Rank Adaptation"), ev("concept.merged", { from: id(2), into: id(1) })];
    const events = buildRecordEvents(input({ conceptId: id(2), parsed: parsed(null) }, prior));
    const enc = events.find((e) => e.type === "encounter.created");
    expect(enc?.type === "encounter.created" && enc.payload?.concept_id).toBe(id(1));
  });

  it("records card_missing without edges when there is no card", () => {
    const events = buildRecordEvents(input({ parsed: parsed(null) }));
    expect(events.some((e) => e.type === "edge.proposed")).toBe(false);
    const enc = events.find((e) => e.type === "encounter.created");
    expect(enc?.type === "encounter.created" && enc.payload?.flags).toEqual(["card_missing"]);
  });

  it("flags a selection made in code, and only then", () => {
    const flags = (o: Partial<RecordInput>) => {
      const enc = buildRecordEvents(input(o)).find((e) => e.type === "encounter.created");
      return enc?.type === "encounter.created" ? enc.payload?.flags : undefined;
    };
    expect(flags({ inCode: true })).toEqual(["selected_in_code"]);
    expect(flags({ inCode: true, parsed: parsed(null) })).toEqual(["card_missing", "selected_in_code"]);
    expect(flags({ inCode: false })).toEqual([]);
    expect(flags({})).toEqual([]);
    for (const e of buildRecordEvents(input({ inCode: true }))) expect(parseEvent(e).kind).toBe("event");
  });

  it("skips edges that point back to the concept itself", () => {
    const events = buildRecordEvents(
      input({ parsed: parsed(card({ broader: ["Low-Rank Adaptation"], variants: [], prerequisites: [] })) }),
    );
    expect(events.some((e) => e.type === "edge.proposed")).toBe(false);
  });

  it("rejects a selection that normalizes to nothing", () => {
    expect(() => buildRecordEvents(input({ selection: " ,.; " }))).toThrow("empty selection");
  });
});

describe("buildRecordEvents: field limits and sensitivity", () => {
  it("clamps long fields so every event stays schema-valid", () => {
    const longId = `url:https://intranet.example.com/${"p".repeat(600)}`;
    const events = buildRecordEvents(
      input({
        source: { ...source, source_id: longId, title: "T".repeat(600), ids: { url: longId } },
        locator: { exact: "LoRA", prefix: "p".repeat(80), suffix: "s".repeat(80), section: "S".repeat(300) },
      }),
    );
    for (const e of events) expect(parseEvent(e).kind).toBe("event");
  });

  it("keeps the playback position of a video locator through recording and replay", () => {
    const events = buildRecordEvents(input({ locator: { exact: "LoRA", prefix: "we apply ", suffix: " to", t: 754 } }));
    const created = events.find((e) => e.type === "encounter.created");
    expect(created?.payload?.locator.t).toBe(754);
    for (const e of events) expect(parseEvent(e).kind).toBe("event");
    expect([...replay(events).encounters.values()][0]?.locator.t).toBe(754);
  });

  it("leaves t out of a locator that has none", () => {
    const created = buildRecordEvents(input({})).find((e) => e.type === "encounter.created");
    expect(created?.payload?.locator).not.toHaveProperty("t");
  });

  it("never downgrades a sensitive source to normal", () => {
    const prior = [ev("source.seen", { ...source, sensitivity: "sensitive" })];
    const events = buildRecordEvents(input({ source: { ...source, sensitivity: "normal" } }, prior));
    expect(replay([...prior, ...events]).sources.get(source.source_id)?.sensitivity).toBe("sensitive");
  });

  it("rejects symbol-only selections", () => {
    expect(() => buildRecordEvents(input({ selection: "**" }))).toThrow("empty selection");
    expect(() => buildRecordEvents(input({ selection: "→" }))).toThrow("empty selection");
  });
});

describe("buildRecordEvents: edge targets", () => {
  it("does not link edges to a same-named concept in another domain", () => {
    const prior = [concept(1, "Transformer", "physics")];
    const events = buildRecordEvents(input({ parsed: parsed(card({ broader: [], variants: [], prerequisites: ["Transformer"] })) }, prior));
    const edge = events.find((e) => e.type === "edge.proposed");
    expect(edge?.type === "edge.proposed" && edge.payload.to).not.toBe(id(1));
    const placeholder = events.find((e) => e.type === "concept.created" && e.payload.canonical_name === "Transformer");
    expect(placeholder?.type === "concept.created" && placeholder.payload.domain).toBe("ml");
  });
});

describe("proposed translations", () => {
  const withTranslation = parsed(card({ aliases: ["Low-Rank Adaptation"], translations: ["低秩适配"] }));
  const proposed = (events: HarkEvent[]) => events.filter((e) => e.type === "concept.alias_proposed");

  it("proposes translations for a new concept instead of saving them", () => {
    const events = buildRecordEvents(input({ parsed: withTranslation, language: "zh" }));
    const created = events.find((e) => e.type === "concept.created");
    expect(created?.type === "concept.created" && created.payload.aliases).not.toContain("低秩适配");
    const p = proposed(events);
    expect(p).toHaveLength(1);
    expect(p[0]?.type === "concept.alias_proposed" && p[0].payload).toMatchObject({
      alias: "低秩适配",
      language: "zh",
      source: "llm_explain",
    });
    const enc = events.find((e) => e.type === "encounter.created");
    expect(p[0]?.type === "concept.alias_proposed" && enc?.type === "encounter.created" && enc.payload).toBeTruthy();
    expect(events.every((e) => parseEvent(e).kind === "event")).toBe(true);
  });

  it("proposes nothing without a language", () => {
    expect(proposed(buildRecordEvents(input({ parsed: withTranslation })))).toHaveLength(0);
  });

  it("does not propose a name the concept already has, has been offered, or was rejected", () => {
    const prior = [
      concept(1, "LoRA", "ml", ["低秩适配"]),
      ev("concept.alias_proposed", {
        concept_id: id(1),
        alias: "低秩自适应",
        language: "zh",
        source: "llm_explain",
        evidence: { encounter_id: id(7) },
      }),
      ev("concept.alias_proposed", {
        concept_id: id(1),
        alias: "洛拉",
        language: "zh",
        source: "llm_explain",
        evidence: { encounter_id: id(7) },
      }),
      ev("concept.alias_rejected", { concept_id: id(1), alias: "洛拉" }),
    ];
    const events = buildRecordEvents(
      input(
        { conceptId: id(1), language: "zh", parsed: parsed(card({ translations: ["低秩适配", "低秩自适应", "洛拉", "低秩调整"] })) },
        prior,
      ),
    );
    expect(proposed(events).map((e) => e.type === "concept.alias_proposed" && e.payload.alias)).toEqual(["低秩调整"]);
  });

  it("still saves the selected text as an alias at once", () => {
    const prior = [concept(1, "LoRA")];
    const events = buildRecordEvents(input({ conceptId: id(1), selection: "低秩适配", language: "zh", parsed: withTranslation }, prior));
    expect(events.some((e) => e.type === "concept.alias_added" && e.payload.alias === "低秩适配")).toBe(true);
    expect(proposed(events)).toHaveLength(0);
  });
});

describe("clampSource", () => {
  it("trims source fields to the event schema limits", () => {
    const payload = clampSource(
      { source_id: "url:x", ids: { url: `https://x/${"a".repeat(3000)}` }, title: "T".repeat(900), license: "unknown" },
      "sensitive",
    );
    expect(payload.title).toHaveLength(500);
    expect(payload.ids.url).toHaveLength(2048);
    expect(payload.sensitivity).toBe("sensitive");
  });
});
