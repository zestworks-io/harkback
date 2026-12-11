import {
  buildExplainPrompt,
  buildRecordEvents,
  DAY_MS,
  candidatesForModel,
  findCandidates,
  isSensitiveSource,
  parseModelOutput,
  resolveConcept,
  verifyEvidence,
  type BuiltPrompt,
  type Candidate,
  type EventFactory,
  type ParsedOutput,
  type Resolution,
  type State,
} from "@harkback/core";
import type { HarkEvent, Locator, Tier } from "@harkback/spec";
import { understandingOf } from "../records/concept-detail";
import { cooccurrenceEdge, type LastLookup } from "../records/cooccurrence";
import { chooseModel } from "../models/model-policy";
import { explainLanguageOf, type ModelConfig, type Settings, type SiteRule } from "../storage/settings";
import { gateSource, type Choice } from "../source/privacy-gate";
import type { Privacy } from "../source/site-profiles";
import { effectiveRule, sensitiveBySiteRule } from "../source/site-rules";
import type { DetectedSource } from "../source/source-id";
import type { FigureRequestMsg } from "./figure";
import type { FormulaRequestMsg } from "./formula";

export interface ExplainRequestMsg {
  mode: "explain" | "reexplain" | "compare";
  selection: string;
  paragraph: string;
  paragraphId: string;
  section: string;
  pageTitle: string;
  abstractFirstSentence: string;
  pageText: string;
  locator: Locator;
  source: DetectedSource;
  /** For explanations started from a reunion card: the earlier encounter. */
  earlierEncounterId?: string;
  /** For explanations started from a reunion card: the concept found on the page; recorded without asking. */
  conceptId?: string;
  /** A model the reader picked for this explanation, instead of the one the settings choose. */
  modelId?: string;
  /** What the page itself suggests about being private; a page that looks private is not sent anywhere until the reader chooses. */
  privacy?: Privacy;
  /** The reader's answer to that question on this page, for when it could not be recorded. */
  choice?: Choice;
  /** Set when the selection is a formula or a symbol of one: explained as such, and never recorded. */
  formula?: FormulaRequestMsg;
  /** Set when the reader picked a figure: explained from its text, caption and the sentences about it, and never recorded. */
  figure?: FigureRequestMsg;
  /** Set when the selection was made inside code (inline code or a code sample): the term is recorded as a name in code. */
  inCode?: boolean;
}

export interface PageContext {
  url: string;
  incognito: boolean;
}

export type PlanError =
  "site_disabled" | "no_model" | "needs_local_model" | "insecure_model" | "sensitive_compare" | "empty_selection" | "needs_choice";

export interface ExplainPlan {
  model: ModelConfig;
  remote: boolean;
  sensitive: boolean;
  prompt: BuiltPrompt;
  language: string;
  /** All candidates, including ones withheld from a remote model; used for the local "same concept?" question. */
  candidates: Candidate[];
}

/** Sources whose URL matches a sensitive site rule count as sensitive, even if they were recorded before the rule existed. */
export function applySiteRules(state: State, rules: readonly SiteRule[]): State {
  if (!rules.some((r) => r.sensitive)) return state;
  const sources = new Map(state.sources);
  for (const [id, src] of sources) {
    if (src.sensitivity !== "sensitive" && sensitiveBySiteRule(rules, src)) {
      sources.set(id, { ...src, sensitivity: "sensitive" });
    }
  }
  return { ...state, sources };
}

type Routed =
  | { kind: "ok"; rule: ReturnType<typeof effectiveRule>; sensitive: boolean; model: ModelConfig; remote: boolean }
  | { kind: "error"; code: PlanError };

function route(req: ExplainRequestMsg, ctx: PageContext, settings: Settings, state: State): Routed {
  const rule = effectiveRule(settings.sites, ctx.url);
  if (rule.disabled) return { kind: "error", code: "site_disabled" };
  const gate = gateSource({
    rules: settings.sites,
    state,
    sourceId: req.source.source_id,
    url: ctx.url,
    privacy: req.privacy ?? "unknown",
    choice: req.choice,
  });
  // With no model at all there is nothing to choose between.
  if (gate === "ask") return { kind: "error", code: settings.models.length === 0 ? "no_model" : "needs_choice" };
  const sensitive = gate === "sensitive";
  const chosen = chooseModel(settings, rule, sensitive, req.modelId);
  if (chosen.kind === "error") return chosen;
  return { kind: "ok", rule, sensitive, model: chosen.model, remote: chosen.remote };
}

/** Follow-ups re-check the route: the source may have been marked sensitive after the explanation. */
export function routeFollowUp(
  req: ExplainRequestMsg,
  ctx: PageContext,
  settings: Settings,
  state: State,
): { kind: "ok"; model: ModelConfig } | { kind: "error"; code: PlanError } {
  const r = route(req, ctx, settings, applySiteRules(state, settings.sites));
  return r.kind === "ok" ? { kind: "ok", model: r.model } : r;
}

export function planExplain(
  req: ExplainRequestMsg,
  ctx: PageContext,
  settings: Settings,
  recorded: State,
): { kind: "ok"; plan: ExplainPlan } | { kind: "error"; code: PlanError } {
  const selection = req.selection.trim();
  if (!/[\p{L}\p{N}]/u.test(selection)) return { kind: "error", code: "empty_selection" };
  const state = applySiteRules(recorded, settings.sites);
  const routed = route(req, ctx, settings, state);
  if (routed.kind === "error") return routed;

  let earlier: { title: string; context: string; explanation: string } | undefined;
  if (req.mode === "compare" && req.earlierEncounterId) {
    const enc = state.encounters.get(req.earlierEncounterId);
    // A look-up imported without an explanation has nothing to compare with: the term is explained as usual.
    if (enc && enc.explanation.text !== "") {
      const source = state.sources.get(enc.sourceId);
      if (isSensitiveSource(state, enc.sourceId) && routed.remote) return { kind: "error", code: "sensitive_compare" };
      earlier = {
        title: source?.title || enc.sourceId,
        context: `${enc.locator.prefix} ${enc.locator.exact} ${enc.locator.suffix}`.trim(),
        explanation: enc.explanation.text,
      };
    }
  }

  const candidates = findCandidates(state, selection);
  const forModel = candidatesForModel(state, candidates, routed.remote);
  const prompt = buildExplainPrompt({
    selection,
    paragraph: req.paragraph,
    section: req.section,
    pageTitle: req.pageTitle,
    abstractFirstSentence: req.abstractFirstSentence,
    candidates: forModel,
    understood: new Set(forModel.filter((c) => understandingOf(state, c.conceptId) === "understood").map((c) => c.conceptId)),
    language: explainLanguageOf(settings),
    mode: req.mode,
    ...(earlier ? { earlier } : {}),
  });
  return {
    kind: "ok",
    plan: {
      model: routed.model,
      remote: routed.remote,
      sensitive: routed.sensitive,
      prompt,
      language: explainLanguageOf(settings),
      candidates,
    },
  };
}

export interface ExplainOutcome {
  parsed: ParsedOutput;
  tier: Tier;
  language: string;
  resolution: Resolution;
}

export function finishExplain(raw: string, plan: ExplainPlan, req: ExplainRequestMsg, state: State): ExplainOutcome {
  const parsed = parseModelOutput(raw, plan.prompt.labels, plan.language);
  const tier: Tier = verifyEvidence(parsed.evidence, req.pageText) ? "defined_in_source" : "external_knowledge";
  return { parsed, tier, language: plan.language, resolution: resolveConcept(parsed, plan.candidates, state) };
}

export interface RecordContext {
  state: State;
  model: ModelConfig;
  sensitive: boolean;
  now: number;
  previous: LastLookup | undefined;
}

export interface ExplainRecord {
  events: HarkEvent[];
  encounterId: string;
  conceptId: string;
  lookup: LastLookup;
}

export function buildExplainRecord(
  f: EventFactory,
  outcome: ExplainOutcome,
  req: ExplainRequestMsg,
  conceptId: string | null,
  rc: RecordContext,
): ExplainRecord {
  const events = buildRecordEvents({
    factory: f,
    state: rc.state,
    source: { ...req.source, sensitivity: rc.sensitive ? "sensitive" : "normal" },
    selection: req.selection,
    locator: req.locator,
    parsed: outcome.parsed,
    tier: outcome.tier,
    model: rc.model.model,
    conceptId,
    language: outcome.language,
    ...(req.inCode ? { inCode: true } : {}),
  });
  const created = events.find((e) => e.type === "encounter.created");
  if (created?.type !== "encounter.created" || !created.payload) throw new Error("record without encounter");
  const { encounter_id: encounterId, concept_id: recordedConcept } = created.payload;
  const lookup: LastLookup = { sourceId: req.source.source_id, paragraphId: req.paragraphId, conceptId: recordedConcept, at: rc.now };
  const edge = cooccurrenceEdge(rc.previous, lookup);
  if (edge) {
    events.push(
      f.make("edge.proposed", {
        ...edge,
        rel: "related",
        source: "cooccurrence",
        confidence: 0.3,
        evidence: { encounter_id: encounterId },
      }),
    );
  }
  if (req.earlierEncounterId && req.mode !== "explain" && rc.state.encounters.has(req.earlierEncounterId)) {
    events.push(
      f.make("encounter.action", {
        encounter_id: req.earlierEncounterId,
        action: req.mode === "compare" ? "reunion_compare" : "reunion_reexplain",
      }),
    );
  }
  return { events, encounterId, conceptId: recordedConcept, lookup };
}

export function daysSinceLastEncounter(state: State, conceptId: string, now: number): number {
  const ids = state.encountersByConcept.get(state.representative.get(conceptId) ?? conceptId) ?? [];
  const last = ids.length > 0 ? state.encounters.get(ids[ids.length - 1]!)?.createdAt : undefined;
  return last === undefined ? 0 : Math.max(0, Math.floor((now - last) / DAY_MS));
}
