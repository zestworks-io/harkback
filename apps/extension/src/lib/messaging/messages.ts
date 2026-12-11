import type { FigureResult, FormulaResult, Grade, Hit, MatcherEntry, ReviewAction, Verdict } from "@harkback/core";
import type { ConsentScope, HarkEvent, Tier } from "@harkback/spec";
import type { ExplainRequestMsg, PlanError } from "../explain/explain";
import type { ModelErrorCode } from "../models/model-client";
import type { PreviewTerm } from "../explain/preview";
import type { ReunionCard } from "../records/reunion-cards";
import type { Theme } from "../storage/settings";
import type { Choice, Gate } from "../source/privacy-gate";
import type { Privacy } from "../source/site-profiles";
import type { DetectedSource } from "../source/source-id";
import type { ZoteroTerm } from "../zotero/highlights";
import type { Lang, StringKey } from "../ui/strings";

export type ErrorCode = PlanError | ModelErrorCode | "local_rate" | "no_permission" | "expired" | "internal" | "unreadable_page";

/** Content script → background, on the "explain" port. */
export type PortIn =
  | { type: "start"; request: ExplainRequestMsg }
  | { type: "answer"; sameConcept: boolean }
  | { type: "followup"; question: string }
  | { type: "cancel" }
  | { type: "ping" };

/** Background → content script, on the "explain" port. */
export type PortOut =
  | { type: "delta"; text: string }
  /** `evidence`: the passage of the page the explanation quotes, when it was found there (defined in source). */
  | { type: "explained"; explanation: string; tier: Tier; evidence?: string }
  | { type: "ask"; name: string; daysAgo: number }
  /** A formula's explanation: the gist while it is written, then all of it. */
  | { type: "formula_delta"; gist: string }
  | { type: "formula"; result: FormulaResult; approximate: boolean }
  /** A figure's explanation: the gist while it is written, then all of it. */
  | { type: "figure_delta"; gist: string }
  | { type: "figure"; result: FigureResult }
  | { type: "done"; encounterId: string | null; recorded: boolean; sensitive: boolean }
  | { type: "followup_delta"; text: string }
  | { type: "followup_done"; answer: string }
  | { type: "followup_error"; code: ErrorCode; retryAfterMs?: number }
  /** `modelId`: the model that failed, which is not offered again as another model to try. */
  | { type: "error"; code: ErrorCode; retryAfterMs?: number; modelId?: string };

export interface PageInfo {
  /** False when the site is disabled in settings. */
  enabled: boolean;
  /** Scan and enable the selection button as soon as the page loads (arXiv and allow-listed sites). */
  autoScan: boolean;
  /** Reunions may be shown (enabled and not in a private window). */
  scan: boolean;
  /**
   * Whether reunion hints appear on this site by themselves, without a click: on for arXiv and for an auto-scanned site the
   * browser gave access to. Null where the question does not arise: a private window, a disabled site, a page that is not a
   * web page.
   */
  underlines: "on" | "off" | null;
  incognito: boolean;
  language: Lang;
  /** The explain card and reunion text for `language`, when it is not Chinese or English. */
  strings: Partial<Record<StringKey, string>>;
  theme: Theme;
  /** The configured models, so a failed explanation can be tried with another one. Never carries addresses or keys. */
  models: { id: string; label: string }[];
  entries: MatcherEntry[];
}

/** What the page suggests about being private and what the reader chose about it; see the privacy gate. */
export interface PrivacyFields {
  privacy?: Privacy;
  choice?: Choice;
}

export type Request =
  | { type: "page-info" }
  | { type: "reunions"; sourceId: string; hits: Hit[] }
  | { type: "action"; encounterId: string; action: "marked_understood" | "marked_confused" | "reunion_recalled" }
  | { type: "mute"; conceptId: string }
  /** The term on this page means something else than the concept that was offered. */
  | { type: "dismiss-reunion"; conceptId: string; sourceId: string }
  /** These terms were underlined as reunions on this page: recorded once a day for each, to count how often reunions happen. */
  | { type: "reunions-shown"; conceptIds: string[]; sourceId: string }
  | { type: "mark-sensitive"; source: DetectedSource }
  /** `source` is for a page that has no record yet but is sensitive through its repository. */
  | { type: "mark-normal"; sourceId: string; source?: DetectedSource }
  /** The reader chose to send a page that looked private. Refused for a source that is sensitive. */
  | { type: "choose-normal"; source: DetectedSource }
  /** Whether this page is sensitive, would be asked about, or is fine, as the privacy gate sees it. */
  | ({ type: "source-status"; sourceId: string } & PrivacyFields)
  /** Makes the choice for the whole site this message came from, as a site rule. */
  | { type: "remember-site"; sensitive: boolean }
  /** From a page: open the window that asks to show reunion hints on its site by themselves. */
  | { type: "open-site-access" }
  /** From that window, once the browser gave access: scan `site` automatically and tell its open pages. */
  | { type: "enable-site"; site: string }
  | { type: "import-events"; events: HarkEvent[] }
  | { type: "import-zotero"; terms: ZoteroTerm[] }
  | { type: "explain-imported"; encounterId: string }
  | { type: "delete-encounter"; encounterId: string }
  | { type: "review-answer"; conceptId: string; action: ReviewAction }
  | { type: "check-answer"; conceptId: string; answer: string }
  | ({ type: "preview-plan"; sourceId: string } & PrivacyFields)
  | ({ type: "preview-terms"; sourceId: string; title: string; text: string } & PrivacyFields)
  | ({ type: "preview-explain"; sourceId: string; title: string; term: string; conceptId: string | null; context: string } & PrivacyFields)
  | { type: "merge-concepts"; fromId: string; intoId: string }
  | { type: "add-alias"; conceptId: string; alias: string }
  | { type: "resolve-alias"; conceptId: string; alias: string; accept: boolean }
  | { type: "reject-edge"; edgeId: string }
  | { type: "confirm-edge"; edgeId: string }
  | { type: "split-concept"; conceptId: string; encounterIds: string[]; names: string[]; newName: string }
  | { type: "record-consent"; scope: ConsentScope; target: string | null }
  | { type: "set-muted"; conceptId: string; muted: boolean }
  | { type: "backup-now" }
  | { type: "settings-changed" }
  /** A screenshot of the box the reader drew over a figure, in CSS pixels of the viewport, read on this device. */
  | { type: "figure-capture"; box: FigureBox; dpr: number };

/** A box on the screen, in CSS pixels from the top left of the viewport. */
export interface FigureBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One line of text read from a figure, cleaned, with how sure the reading was (0 to 100). */
export interface FigureLine {
  text: string;
  confidence: number;
}

export interface ResponseMap {
  "page-info": PageInfo;
  reunions: { cards: ReunionCard[] };
  action: { ok: boolean };
  mute: { ok: boolean };
  "dismiss-reunion": { ok: boolean };
  "reunions-shown": { ok: boolean };
  "mark-sensitive": { ok: boolean };
  "mark-normal": { ok: boolean };
  "choose-normal": { ok: boolean };
  /** `byRule`: a site rule makes the page sensitive, which the reader cannot undo from the page. */
  "source-status": { status: Gate; byRule?: true };
  "remember-site": { ok: boolean };
  "open-site-access": { ok: boolean };
  "enable-site": { ok: boolean };
  "import-events": { ok: boolean; added?: number };
  /** `added`: how many highlights were recorded. */
  "import-zotero": { ok: boolean; added?: number };
  /** Explains one look-up recorded without an explanation, and records the explanation on it. */
  "explain-imported": { ok: true } | { ok: false; code: ErrorCode; retryAfterMs?: number };
  "delete-encounter": { ok: boolean };
  "review-answer": { ok: boolean };
  /** A model's opinion of an answer given from memory. `suggested` is only a hint: the reader grades. */
  "check-answer":
    | { ok: true; verdict: Verdict; feedback: string; suggested: Grade; model: string }
    | { ok: false; code: ErrorCode; retryAfterMs?: number };
  /** Which model a scan of this page would use, and whether it is remote; nothing is sent. */
  "preview-plan": { ok: true; model: string; remote: boolean } | { ok: false; code: ErrorCode; retryAfterMs?: number };
  /** The terms of a page sorted by what the reader knows. Nothing is recorded; `remote` says whether the page text left this machine. */
  "preview-terms":
    { ok: true; terms: PreviewTerm[]; model: string; remote: boolean } | { ok: false; code: ErrorCode; retryAfterMs?: number };
  /** `stored`: the reader's own earlier explanation, no model involved. */
  "preview-explain": { ok: true; explanation: string; stored: boolean } | { ok: false; code: ErrorCode; retryAfterMs?: number };
  "merge-concepts": { ok: boolean };
  /** `collides`: the alias belongs to another concept, so adding it would merge the two. */
  "add-alias": { ok: boolean; collides?: boolean };
  /** `collides`: accepting the name would merge this concept with another one that has it. */
  "resolve-alias": { ok: boolean; collides?: boolean };
  "reject-edge": { ok: boolean };
  "confirm-edge": { ok: boolean };
  "split-concept": { ok: true; conceptId: string } | { ok: false; rejoins?: true };
  "record-consent": { ok: boolean };
  "set-muted": { ok: boolean };
  "backup-now": { ok: boolean; error?: string };
  "settings-changed": { ok: boolean };
  /**
   * The text read from the figure, the picture of it (a PNG data URL) for the card, and its caption found in the page.
   * `no_permission`: the browser did not let the extension see the tab (it was not started from the menu, the shortcut or the
   * toolbar).
   */
  "figure-capture":
    | { ok: true; crop: string; lines: FigureLine[]; confidence: number; caption: string }
    | { ok: false; code: "no_permission" | "ocr_failed" };
}

/** Background → content script, via tabs.sendMessage. */
export type TabMessage =
  | { type: "hello" }
  | { type: "preview" }
  | { type: "explain-selection" }
  | { type: "site-access" }
  /** Pick a figure to explain. */
  | { type: "explain-figure" }
  /** The tab was photographed for a figure: the page's overlay, hidden for the picture, may show again. */
  | { type: "figure-captured" };

const REQUEST_TYPES = new Set<string>([
  "page-info",
  "reunions",
  "action",
  "mute",
  "dismiss-reunion",
  "reunions-shown",
  "mark-sensitive",
  "mark-normal",
  "choose-normal",
  "source-status",
  "remember-site",
  "open-site-access",
  "enable-site",
  "import-events",
  "import-zotero",
  "explain-imported",
  "delete-encounter",
  "review-answer",
  "check-answer",
  "preview-plan",
  "preview-terms",
  "preview-explain",
  "merge-concepts",
  "add-alias",
  "resolve-alias",
  "reject-edge",
  "confirm-edge",
  "split-concept",
  "record-consent",
  "set-muted",
  "backup-now",
  "settings-changed",
  "figure-capture",
]);

export function isRequest(m: unknown): m is Request {
  return typeof m === "object" && m !== null && REQUEST_TYPES.has(String((m as { type?: unknown }).type));
}
