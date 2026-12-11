import {
  buildFigurePrompt,
  FIGURE_LIMITS,
  parseFigureOutput,
  streamingFigureGist,
  type ChatMessage,
  type FigureRequest,
  type FigureResult,
  type State,
} from "@harkback/core";
import type { PortOut } from "../messaging/messages";
import { ModelError } from "../models/model-error";
import { figureLabel, referringSentences } from "../source/figure-text";
import { explainLanguageOf, type ModelConfig, type Settings } from "../storage/settings";
import { routeFollowUp, type ExplainRequestMsg, type PageContext, type PlanError } from "./explain";

/**
 * What the page adds to an explain request when a figure was picked: only text, never the picture. The figure's label and
 * the sentences that refer to it are found here, in the request's page text, which keeps the script in web pages small.
 */
export interface FigureRequestMsg {
  caption: string;
  /** The text read from the figure. */
  figureText: string;
  /** Mean OCR confidence, 0 to 100; absent when the text is the document's own. */
  confidence?: number;
}

export interface FigurePlan {
  kind: "ok";
  model: ModelConfig;
  messages: ChatMessage[];
  figure: FigureRequest;
}

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * Routed exactly as a term is: site rules, sensitive sources to the local model only, the page's privacy question. The
 * message is not a trusted channel, so every field is checked and cut to its limit here.
 */
export function planFigure(
  req: ExplainRequestMsg & { figure: FigureRequestMsg },
  ctx: PageContext,
  settings: Settings,
  state: State,
): FigurePlan | { kind: "error"; code: PlanError } {
  const f = req.figure;
  const caption = text(f.caption, FIGURE_LIMITS.caption);
  const figureText = text(f.figureText, FIGURE_LIMITS.figureText);
  // Nothing was read and there is no caption: there is nothing to send.
  if (!/[\p{L}\p{N}]/u.test(caption + figureText)) return { kind: "error", code: "empty_selection" };
  const routed = routeFollowUp(req, ctx, settings, state);
  if (routed.kind === "error") return routed;
  const label = figureLabel(caption)?.slice(0, FIGURE_LIMITS.label) ?? "";
  const references = typeof req.pageText === "string" ? referringSentences(req.pageText, label || null, caption) : [];
  const confidence = typeof f.confidence === "number" && Number.isFinite(f.confidence) ? f.confidence : undefined;
  const figure: FigureRequest = {
    caption,
    figureText,
    references,
    ...(label ? { label } : {}),
    section: req.section,
    pageTitle: req.pageTitle,
    language: explainLanguageOf(settings),
    mode: req.mode === "reexplain" ? "reexplain" : "explain",
    ...(confidence !== undefined ? { confidence } : {}),
  };
  return { kind: "ok", model: routed.model, messages: buildFigurePrompt(figure), figure };
}

export interface FigureDeps {
  /** Streams the model's reply, calling `onDelta` with all of it so far; resolves to the whole reply. */
  stream(onDelta: (full: string) => void): Promise<string>;
  post(m: PortOut): void;
  sensitive: boolean;
}

/** Asks the model and shows the answer. A figure's explanation is never recorded: no event is written for it. */
export async function answerFigure(plan: FigurePlan, deps: FigureDeps): Promise<FigureResult> {
  let shown = "";
  const raw = await deps.stream((full) => {
    const gist = streamingFigureGist(full);
    if (gist === shown) return;
    shown = gist;
    deps.post({ type: "figure_delta", gist });
  });
  const result = parseFigureOutput(raw);
  if (!result.gist.trim() && result.read.length === 0) throw new ModelError("http", "the reply had no explanation");
  deps.post({ type: "figure", result });
  deps.post({ type: "done", encounterId: null, recorded: false, sensitive: deps.sensitive });
  return result;
}

/** What a follow-up question is told: the figure, by its caption, and what the card said about it. */
export function figureFollowUp(plan: FigurePlan, result: FigureResult): { term: string; explanation: string } {
  return {
    term: plan.figure.caption || plan.figure.label || "the figure",
    explanation: [result.gist, ...result.read.map((p) => `- ${p}`)].join("\n"),
  };
}
