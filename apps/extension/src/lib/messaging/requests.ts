import {
  acronymOf,
  clampSource,
  isContributable,
  planSplit,
  ulid,
  identityKey,
  matcherEntriesFromState,
  MAX_PREVIEW_PAGE_CHARS,
  REVIEW_ACTIONS,
  sameSource,
  type EventFactory,
  isSensitiveSource,
  type Hit,
  type State,
} from "@harkback/core";
import { CARD_LIMITS, CONSENT_SCOPES, parseEvent, type HarkEvent } from "@harkback/spec";
import type { FigureBox, PageInfo, PrivacyFields, Request, ResponseMap } from "./messages";
import { figureBox } from "../ocr/figure";
import { reunionCards } from "../records/reunion-cards";
import type { SenderInfo } from "./sender-auth";
import type { Settings } from "../storage/settings";
import { gateSource, isChoice, isPrivacy } from "../source/privacy-gate";
import {
  effectiveRule,
  normalizePattern,
  sensitiveBySiteRule,
  sensitiveStated,
  siteHost,
  siteName,
  withAutoScan,
} from "../source/site-rules";
import { isArxivUrl } from "../source/source-id";
import { UI_STRINGS } from "../ui/locales/ui";
import { buildImportEvents, isZoteroTerm } from "../zotero/highlights";

const USER_ACTIONS = new Set(["marked_understood", "marked_confused", "reunion_recalled"]);
const REVIEW_ANSWERS = new Set<string>(REVIEW_ACTIONS);
const MAX_HITS = 500;
const MAX_ANSWER_CHARS = 2000;
const MAX_TERM_CHARS = 200;

let siteWrites: Promise<void> = Promise.resolve();

/** What the one-shot request handlers need from the background page; tests supply fakes. */
export interface RequestDeps {
  loadSettings(): Promise<Settings>;
  getState(): Promise<State>;
  /** Every event in the log, for changes that must be checked against all of it. */
  events(): Promise<HarkEvent[]>;
  append(build: (f: EventFactory) => HarkEvent[]): Promise<HarkEvent[]>;
  /** Erases the payloads of deleted encounters and refreshes the cached state. */
  compact(): Promise<void>;
  /** Adds events from a backup; the ones already present are skipped. Returns how many were new. */
  importEvents(events: HarkEvent[]): Promise<number>;
  runBackup(): Promise<void>;
  saveSettings(settings: Settings): Promise<void>;
  /** Asks the model whether a typed answer matches the stored explanation; the model, rate limit and sensitivity rules are the background's. */
  checkAnswer(conceptId: string, answer: string): Promise<ResponseMap["check-answer"]>;
  explainImported(encounterId: string): Promise<ResponseMap["explain-imported"]>;
  /** Which model a scan would use, without sending anything. */
  previewPlan(req: { url: string; sourceId: string } & PrivacyFields): Promise<ResponseMap["preview-plan"]>;
  /** Asks a model for the key terms of a page and sorts them by what the reader knows; nothing is recorded. */
  previewTerms(
    req: {
      url: string;
      sourceId: string;
      title: string;
      text: string;
      incognito: boolean;
    } & PrivacyFields,
  ): Promise<ResponseMap["preview-terms"]>;
  /** A stored explanation, or a model's short one for a term never looked up; nothing is recorded. */
  previewExplain(
    req: {
      url: string;
      sourceId: string;
      title: string;
      term: string;
      conceptId: string | null;
      context: string;
    } & PrivacyFields,
  ): Promise<ResponseMap["preview-explain"]>;
  syncContentScripts(): Promise<void>;
  /** Whether the browser gave the extension access to the pages of an origin pattern (`https://example.com/*`). */
  hasOrigin(pattern: string): Promise<boolean>;
  /** Opens the page that asks to show reunion hints on `site` by themselves, next to the page in `tabId`. */
  openSiteAccess(site: string, tabId: number | undefined): Promise<void>;
  /** Tells the open pages of `site` that it was just turned on. */
  notifySiteAccess(site: string): Promise<void>;
  /** Takes a picture of what tab `tabId` shows and reads the text in `box` on this device; the picture is never sent anywhere. */
  captureFigure(tabId: number, box: FigureBox, dpr: number): Promise<ResponseMap["figure-capture"]>;
  now(): number;
}

/** The site of a web page, as a site rule names it ("example.com"); null for anything else. */
function siteOf(url: string | undefined): string | null {
  try {
    const u = new URL(url ?? "");
    return u.protocol === "http:" || u.protocol === "https:" ? normalizePattern(siteHost(u)) : null;
  } catch {
    return null;
  }
}

/** One read-modify-write of the site rules at a time, so two tabs answering at once both keep their rule. */
async function writeSites(deps: RequestDeps, change: (sites: Settings["sites"]) => Settings["sites"]): Promise<void> {
  const write = siteWrites.then(async () => {
    const settings = await deps.loadSettings();
    await deps.saveSettings({ ...settings, sites: change(settings.sites) });
  });
  siteWrites = write.catch(() => undefined);
  await write;
}

/** The page's privacy hint and the reader's choice, when they are what they should be; a message is not a trusted channel. */
function privacyFields(msg: { privacy?: unknown; choice?: unknown }): PrivacyFields {
  return {
    ...(isPrivacy(msg.privacy) && { privacy: msg.privacy }),
    ...(isChoice(msg.choice) && { choice: msg.choice }),
  };
}

function isHit(h: unknown): h is Hit {
  const x = h as Hit | null;
  return typeof x?.key === "string" && typeof x.text === "string" && Number.isInteger(x.start) && Number.isInteger(x.end);
}

/** `reader`: the PDF reader page, whose hints do not depend on the PDF's site. */
export async function pageInfo(deps: RequestDeps, url: string, incognito: boolean, reader = false): Promise<PageInfo> {
  const settings = await deps.loadSettings();
  const rule = effectiveRule(settings.sites, url);
  const enabled = !rule.disabled;
  const scan = enabled && !incognito;
  const autoScan = enabled && (rule.autoScan || isArxivUrl(url));
  const site = siteOf(url);
  // An auto-scan rule does nothing until the browser gives access to the site, so that is checked too. The pattern names
  // the host as the rules do, without a trailing dot.
  const underlines =
    !scan || reader || site === null
      ? null
      : autoScan && (isArxivUrl(url) || (await deps.hasOrigin(`${new URL(url).protocol}//${site}/*`).catch(() => false)))
        ? ("on" as const)
        : ("off" as const);
  return {
    enabled,
    autoScan,
    scan,
    underlines,
    incognito,
    language: settings.language,
    strings: UI_STRINGS[settings.language] ?? {},
    theme: settings.theme,
    models: settings.models.map((m) => ({ id: m.id, label: m.label })),
    entries: scan ? matcherEntriesFromState(await deps.getState()) : [],
  };
}

/** Private windows explain but never record and never show reunions; every write below refuses them. */
export async function handleRequest(deps: RequestDeps, msg: Request, sender: SenderInfo): Promise<ResponseMap[Request["type"]]> {
  const incognito = sender.tab?.incognito === true;
  switch (msg.type) {
    case "page-info":
      return pageInfo(deps, sender.url ?? "", incognito, sender.reader === true);
    case "reunions": {
      const settings = await deps.loadSettings();
      if (incognito || effectiveRule(settings.sites, sender.url ?? "").disabled || !Array.isArray(msg.hits)) return { cards: [] };
      const hits = msg.hits.filter(isHit).slice(0, MAX_HITS);
      return { cards: reunionCards(await deps.getState(), hits, { sourceId: String(msg.sourceId), now: deps.now(), ...settings.reunion }) };
    }
    case "action": {
      if (incognito || !USER_ACTIONS.has(msg.action) || !(await deps.getState()).encounters.has(msg.encounterId)) return { ok: false };
      await deps.append((f) => [f.make("encounter.action", { encounter_id: msg.encounterId, action: msg.action })]);
      return { ok: true };
    }
    case "mute": {
      const rep = (await deps.getState()).representative.get(msg.conceptId);
      if (incognito || !rep) return { ok: false };
      await deps.append((f) => [f.make("concept.muted", { concept_id: rep })]);
      return { ok: true };
    }
    case "dismiss-reunion": {
      const rep = (await deps.getState()).representative.get(msg.conceptId);
      if (incognito || !rep || typeof msg.sourceId !== "string" || msg.sourceId === "") return { ok: false };
      await deps.append((f) => [f.make("reunion.dismissed", { concept_id: rep, source_id: msg.sourceId })]);
      return { ok: true };
    }
    case "reunions-shown": {
      if (incognito || !Array.isArray(msg.conceptIds) || typeof msg.sourceId !== "string" || msg.sourceId === "") return { ok: false };
      if (effectiveRule((await deps.loadSettings()).sites, sender.url ?? "").disabled) return { ok: false };
      const state = await deps.getState();
      const now = new Date(deps.now());
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const already = new Set<string>();
      // Oldest first: only today's, at the end, are looked at.
      for (let i = state.reunionsShown.length - 1; i >= 0; i--) {
        const r = state.reunionsShown[i]!;
        if (r.at < startOfDay) break;
        if (sameSource(state, r.sourceId, msg.sourceId)) already.add(r.conceptId);
      }
      const fresh = new Set<string>();
      for (const id of msg.conceptIds.slice(0, 50)) {
        const rep = typeof id === "string" ? state.representative.get(id) : undefined;
        if (rep && !already.has(rep)) fresh.add(rep);
      }
      if (fresh.size > 0)
        await deps.append((f) => [...fresh].map((rep) => f.make("reunion.shown", { concept_id: rep, source_id: msg.sourceId })));
      return { ok: true };
    }
    case "mark-sensitive": {
      if (incognito) return { ok: false };
      await deps.append((f) => [f.make("source.seen", clampSource(msg.source, "sensitive", true))]);
      return { ok: true };
    }
    case "mark-normal": {
      if (incognito) return { ok: false };
      const state = await deps.getState();
      const sourceId = String(msg.sourceId);
      if (!isSensitiveSource(state, sourceId)) return { ok: false };
      // A source recorded as sensitive keeps what it is called; one that is sensitive through its repository may not be recorded.
      const recorded = state.sources.get(sourceId);
      const detected = recorded
        ? { source_id: recorded.id, ids: recorded.ids, title: recorded.title, license: recorded.license }
        : msg.source?.source_id === sourceId
          ? msg.source
          : null;
      if (!detected) return { ok: false };
      await deps.append((f) => [f.make("source.seen", clampSource(detected, "normal", true))]);
      return { ok: true };
    }
    case "choose-normal": {
      if (incognito) return { ok: false };
      const state = await deps.getState();
      // Only a source nobody called sensitive: this is the answer to a question, not a way to unmark one.
      if (isSensitiveSource(state, String(msg.source?.source_id))) return { ok: false };
      await deps.append((f) => [f.make("source.seen", clampSource(msg.source, "normal", true))]);
      return { ok: true };
    }
    case "source-status": {
      const settings = await deps.loadSettings();
      const hint = privacyFields(msg);
      const status = gateSource({
        rules: settings.sites,
        state: await deps.getState(),
        sourceId: String(msg.sourceId),
        url: sender.url ?? "",
        privacy: hint.privacy ?? "unknown",
        choice: hint.choice,
      });
      return {
        status,
        ...(status === "sensitive" && sensitiveStated(settings.sites, sender.url ?? "") === true ? { byRule: true as const } : {}),
      };
    }
    case "remember-site": {
      const site = siteOf(sender.url);
      if (incognito || !site) return { ok: false };
      const sensitive = msg.sensitive === true;
      await writeSites(deps, (sites) =>
        sites.some((r) => normalizePattern(r.pattern) === site)
          ? sites.map((r) => (normalizePattern(r.pattern) === site ? { ...r, sensitive } : r))
          : [...sites, { pattern: site, sensitive }],
      );
      return { ok: true };
    }
    case "open-site-access": {
      // The site is the sender's own, never one the message names.
      const site = siteOf(sender.url);
      if (incognito || sender.reader || !site || effectiveRule((await deps.loadSettings()).sites, sender.url ?? "").disabled)
        return { ok: false };
      await deps.openSiteAccess(site, sender.tab?.id);
      return { ok: true };
    }
    case "enable-site": {
      // A whole site only: the window is opened for a page's site, never for a path.
      const site = siteName(msg.site);
      // The site may have been disabled in settings while the window was open.
      if (!site || effectiveRule((await deps.loadSettings()).sites, `https://${site}/`).disabled) return { ok: false };
      await writeSites(deps, (sites) => withAutoScan(sites, site));
      await deps.syncContentScripts();
      await deps.notifySiteAccess(site).catch(() => undefined);
      return { ok: true };
    }
    case "import-events": {
      if (!Array.isArray(msg.events)) return { ok: false };
      // The page parsed them, but a message is not a trusted channel: check each event again.
      const events = msg.events.flatMap((e) => {
        const r = parseEvent(e);
        return r.kind === "event" ? [r.event] : [];
      });
      const added = await deps.importEvents(events);
      // A backup can hold a deletion of an encounter that is here in full, or the full encounter of one deleted here.
      if (added > 0) await deps.compact();
      return { ok: true, added };
    }
    case "import-zotero": {
      // A message is not a trusted channel: only well-formed terms are recorded.
      const terms = Array.isArray(msg.terms) ? msg.terms.filter(isZoteroTerm) : [];
      if (terms.length === 0) return { ok: false };
      const state = await deps.getState();
      let added = 0;
      await deps.append((f) => {
        const events = buildImportEvents(f, state, terms);
        added = events.filter((e) => e.type === "encounter.created").length;
        return events;
      });
      return { ok: true, added };
    }
    case "delete-encounter": {
      if (!(await deps.getState()).encounters.has(msg.encounterId)) return { ok: false };
      await deps.append((f) => [f.make("encounter.deleted", { encounter_id: msg.encounterId })]);
      await deps.compact();
      return { ok: true };
    }
    case "review-answer": {
      const state = await deps.getState();
      const rep = state.representative.get(msg.conceptId);
      // On the latest look-up with an explanation, the one review shows: a term only highlighted in Zotero is not reviewed.
      const encounterId = (rep ? (state.encountersByConcept.get(rep) ?? []) : []).findLast(
        (id) => state.encounters.get(id)?.explanation.text !== "",
      );
      if (!encounterId || !REVIEW_ANSWERS.has(msg.action)) return { ok: false };
      await deps.append((f) => [f.make("encounter.action", { encounter_id: encounterId, action: msg.action })]);
      return { ok: true };
    }
    case "explain-imported":
      if (typeof msg.encounterId !== "string") return { ok: false, code: "internal" };
      return deps.explainImported(msg.encounterId);
    case "check-answer": {
      const answer = typeof msg.answer === "string" ? msg.answer.trim().slice(0, MAX_ANSWER_CHARS) : "";
      if (!answer) return { ok: false, code: "internal" };
      return deps.checkAnswer(String(msg.conceptId), answer);
    }
    case "preview-plan":
      return deps.previewPlan({ url: sender.url ?? "", sourceId: String(msg.sourceId), ...privacyFields(msg) });
    case "preview-terms": {
      const text = typeof msg.text === "string" ? msg.text.slice(0, MAX_PREVIEW_PAGE_CHARS) : "";
      if (!text.trim()) return { ok: false, code: "internal" };
      return deps.previewTerms({
        url: sender.url ?? "",
        sourceId: String(msg.sourceId),
        title: String(msg.title ?? ""),
        text,
        incognito,
        ...privacyFields(msg),
      });
    }
    case "preview-explain": {
      const term = typeof msg.term === "string" ? msg.term.trim().slice(0, MAX_TERM_CHARS) : "";
      if (!term) return { ok: false, code: "internal" };
      return deps.previewExplain({
        url: sender.url ?? "",
        sourceId: String(msg.sourceId),
        title: String(msg.title ?? ""),
        term,
        // A private window never reads the records.
        conceptId: incognito || typeof msg.conceptId !== "string" ? null : msg.conceptId,
        context: typeof msg.context === "string" ? msg.context.slice(0, 2000) : "",
        ...privacyFields(msg),
      });
    }
    case "merge-concepts": {
      const { representative } = await deps.getState();
      const from = representative.get(msg.fromId);
      const into = representative.get(msg.intoId);
      if (!from || !into || from === into) return { ok: false };
      await deps.append((f) => [f.make("concept.merged", { from, into })]);
      return { ok: true };
    }
    case "add-alias": {
      const state = await deps.getState();
      const rep = state.representative.get(msg.conceptId);
      const alias = typeof msg.alias === "string" ? msg.alias.trim() : "";
      if (!rep || !alias || alias.length > CARD_LIMITS.maxNameLength) return { ok: false };
      const key = identityKey(alias);
      if (!key) return { ok: false };
      if (state.concepts.get(rep)!.names.some((n) => identityKey(n) === key)) return { ok: true };
      // Replay merges concepts that share a name or an abbreviation, so such an alias would merge them without asking.
      const acronym = acronymOf(alias);
      const keys = [key, ...(acronym && acronym.length >= 3 ? [identityKey(acronym)] : [])];
      if (keys.some((k) => state.aliases.get(k)?.conceptIds.some((id) => id !== rep))) return { ok: false, collides: true };
      await deps.append((f) => [f.make("concept.alias_added", { concept_id: rep, alias })]);
      return { ok: true };
    }
    case "resolve-alias": {
      const state = await deps.getState();
      const rep = state.representative.get(msg.conceptId);
      const alias = typeof msg.alias === "string" ? msg.alias : "";
      const key = identityKey(alias);
      const concept = rep ? state.concepts.get(rep) : undefined;
      const proposed = concept?.proposedAliases.find((n) => identityKey(n) === key);
      if (!rep || !key || !proposed) return { ok: false };
      if (msg.accept !== true) {
        await deps.append((f) => concept!.members.map((m) => f.make("concept.alias_rejected", { concept_id: m, alias: proposed })));
        return { ok: true };
      }
      // Confirming makes the name match, and replay merges concepts that share a name or an abbreviation.
      const acronym = acronymOf(proposed);
      const keys = [key, ...(acronym && acronym.length >= 3 ? [identityKey(acronym)] : [])];
      if (keys.some((k) => state.aliases.get(k)?.conceptIds.some((id) => id !== rep))) return { ok: false, collides: true };
      // Sent for every member: the proposal was made for one of them, and the other events are ignored.
      await deps.append((f) => concept!.members.map((m) => f.make("concept.alias_confirmed", { concept_id: m, alias: proposed })));
      return { ok: true };
    }
    case "reject-edge": {
      if (!(await deps.getState()).edges.has(String(msg.edgeId))) return { ok: false };
      await deps.append((f) => [f.make("edge.rejected", { edge_id: msg.edgeId })]);
      return { ok: true };
    }
    case "confirm-edge": {
      if (!(await deps.getState()).edges.has(String(msg.edgeId))) return { ok: false };
      await deps.append((f) => [f.make("edge.confirmed", { edge_id: msg.edgeId })]);
      return { ok: true };
    }
    case "split-concept": {
      const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
      const plan = planSplit(
        await deps.events(),
        {
          conceptId: String(msg.conceptId),
          encounterIds: strings(msg.encounterIds).slice(0, MAX_HITS),
          names: strings(msg.names).slice(0, MAX_HITS),
          newName: typeof msg.newName === "string" ? msg.newName : "",
        },
        ulid(),
      );
      if (!plan.ok) return plan.reason === "rejoins" ? { ok: false, rejoins: true } : { ok: false };
      await deps.append(plan.build);
      return { ok: true, conceptId: plan.conceptId };
    }
    case "record-consent": {
      const state = await deps.getState();
      const settings = await deps.loadSettings();
      const target = typeof msg.target === "string" ? msg.target : null;
      const contributable = (sourceId: string | undefined) =>
        sourceId !== undefined && isContributable(state, sourceId, (s) => sensitiveBySiteRule(settings.sites, s));
      const known =
        msg.scope === "all_public_sources"
          ? target === null
          : msg.scope === "this_source"
            ? target !== null && contributable(target)
            : msg.scope === "this_record" && target !== null && contributable(state.encounters.get(target)?.sourceId);
      if (!CONSENT_SCOPES.includes(msg.scope) || !known) return { ok: false };
      await deps.append((f) => [f.make("contribution.consent", { scope: msg.scope, target })]);
      return { ok: true };
    }
    case "set-muted": {
      const rep = (await deps.getState()).representative.get(msg.conceptId);
      if (incognito || !rep) return { ok: false };
      await deps.append((f) => [f.make(msg.muted === true ? "concept.muted" : "concept.unmuted", { concept_id: rep })]);
      return { ok: true };
    }
    case "backup-now":
      try {
        await deps.runBackup();
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    case "settings-changed":
      await deps.syncContentScripts();
      return { ok: true };
    case "figure-capture": {
      // Only a page in a tab: the reader draws its figures from the PDF itself, and a disabled site sends nothing.
      const valid = figureBox(msg.box, msg.dpr);
      if (sender.tab?.id === undefined || sender.reader || !valid) return { ok: false, code: "ocr_failed" };
      if (effectiveRule((await deps.loadSettings()).sites, sender.url ?? "").disabled) return { ok: false, code: "ocr_failed" };
      return deps.captureFigure(sender.tab.id, valid.box, valid.dpr);
    }
  }
}
