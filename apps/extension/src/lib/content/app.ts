import { locateEvidence, Matcher, MAX_PREVIEW_PAGE_CHARS, type Hit, type MatcherEntry } from "@harkback/core";
import type { ExplainRequestMsg } from "../explain/explain";
import type { FigureRequestMsg } from "../explain/figure";
import type { FormulaRequestMsg } from "../explain/formula";
import { joinLines } from "../ocr/figure";
import { sectionOf } from "../source/figure";
import { definitionsFor, formulaSelection } from "../source/formula";
import {
  contextForRange,
  extractPage,
  inCodeBlock,
  selectionInCode,
  proseText,
  rangeFor,
  type ExtractedPage,
  type SelectionContext,
} from "../source/extract";
import { h } from "../ui/dom";
import type { PageInfo, PortIn, PortOut, PrivacyFields } from "../messaging/messages";
import type { PreviewTerm } from "../explain/preview";
import type { ReunionCard } from "../records/reunion-cards";
import type { Choice } from "../source/privacy-gate";
import { profileFor, type Privacy } from "../source/site-profiles";
import { detectSource, type DetectedSource } from "../source/source-id";
import { ExplainCard, type ExplainCardHandlers, type FigureView, type FormulaView } from "../ui/explain-card";
import { dirOf } from "../ui/languages";
import { createOverlay, placeBeside, placeNear, runsRtl, visibleRects, type Overlay } from "../ui/overlay";
import { pickBox } from "../ui/picker";
import { LockChip } from "../ui/lock-chip";
import { PreviewPanel } from "../ui/preview-panel";
import { ReunionLayer, type ReunionAction } from "../ui/reunion-layer";
import { t, useStrings, type Lang } from "../ui/strings";
import type { PortLike, Rpc } from "./rpc";

const MAX_SELECTION = 200;
const PING_MS = 20_000;
const PREVIEW_CONTEXT_CHARS = 400;
/** Screens of captions whose reunion cards are kept; a long video has many. */
const MAX_CACHED_SCREENS = 200;

export interface ExplainOptions {
  mode: ExplainRequestMsg["mode"];
  earlierEncounterId?: string;
  conceptId?: string;
  /** The reader chose this model after a failure. */
  modelId?: string;
  /** The selected text, kept for a retry: a caption line may be gone from the page, and its Range with it. */
  text?: string;
  /** The formula the selection is; null once it is known not to be one, undefined before anyone looked. */
  formula?: FormulaPick | null;
}

/** A selection that is a formula, or a symbol of one: what is asked about it, and how its card shows it. */
export interface FormulaPick {
  request: FormulaRequestMsg;
  view: { tex: string; symbol?: string; original?: Element; note?: "pdf_text" };
  /** Whether the quotes are on the page shown, so Show on page can find them. */
  quotesOnPage: boolean;
}

/** A figure picked with a box: what is asked about it, and how its card shows it. */
interface FigurePick {
  box: DOMRect;
  section: string;
  request: FigureRequestMsg;
  view: FigureView;
}

/** The same formula, asked about as a whole. */
function wholeFormula(pick: FormulaPick): FormulaPick {
  const { symbol: _r, ...request } = pick.request;
  const { symbol: _v, ...view } = pick.view;
  return { ...pick, request, view };
}

interface Session {
  key: string;
  card: ExplainCard;
  port: PortLike;
  ping: ReturnType<typeof setInterval>;
  encounterId: string | null;
  finished: boolean;
  /** Set for a formula's card. */
  formula?: FormulaView;
  /** Set for a figure's card. */
  figure?: FigureView;
  /** What was selected (nothing, for a figure), and how it was asked about: the same again keeps this card. */
  range: Range | null;
  mode: ExplainOptions["mode"];
}

/** Whether two ranges cover the same text. */
function sameRange(a: Range | null, b: Range): boolean {
  if (!a) return false;
  try {
    return a.compareBoundaryPoints(Range.START_TO_START, b) === 0 && a.compareBoundaryPoints(Range.END_TO_END, b) === 0;
  } catch {
    // In different documents.
    return false;
  }
}

function lastRect(range: Range): DOMRect | null {
  const rects = range.getClientRects();
  const r = rects.length > 0 ? rects[rects.length - 1]! : range.getBoundingClientRect();
  return r.width === 0 && r.height === 0 ? null : r;
}

/** A source whose text changes under the reader's eyes, such as the captions of a video. */
export interface LiveSource {
  /** Whether live text is on screen now (a video page) or the page is to be read like any other. */
  active(): boolean;
  /** What is on screen now. */
  page(): ExtractedPage;
  /** Calls `onSettled` when the text has stopped changing and `onReset` when another document opens. Returns a function that stops. */
  watch(onSettled: () => void, onReset: () => void): () => void;
  /** The text around a selection from what has been shown, and where in the document it was. */
  context(selection: string): SelectionContext | null;
  /** Everything shown so far: what a quoted definition is checked against. */
  text(): string;
  /**
   * While not active, the page is read like any other page: a page that has a video on it, whose captions are read only while
   * they are turned on. The app reads it first itself; the source calls `onReset` whenever `active()` changes.
   */
  pageWhenInactive?: boolean;
}

/** Where a page's text and identity come from when it is not an ordinary web page. */
export interface PageSource {
  /** The address that site rules and history refer to. */
  readonly url: string;
  detect(): DetectedSource;
  /** Where the text is; undefined to find it as for any web page. */
  root(): Element | undefined;
  /** Whether a selection is in the text to explain, for a page that also has text of its own; without it, every selection is. */
  covers?(range: Range): boolean;
  live?: LiveSource;
  /** The formula a selection is, for a page that finds it its own way (the PDF reader); null when it is not one. */
  formula?(range: Range, page: ExtractedPage, mayLookUp: () => Promise<boolean>): Promise<FormulaPick | null>;
  /** The figure under a box drawn on the screen, for a page that reads it its own way (the PDF reader); null when none is there. */
  figure?(box: DOMRect): Promise<FigureCapture | null>;
}

/** What was read from a figure under a box, before anything is sent. */
export interface FigureCapture {
  /** Its text, cleaned and cut to the limit. */
  text: string;
  /** Mean OCR confidence of that text; absent when it is the document's own. */
  confidence?: number;
  crop: HTMLCanvasElement | null;
  caption: string;
}

/** A PNG data URL drawn onto a canvas, decoded here so that no address is loaded and a page's image rules do not apply. */
async function canvasOf(dataUrl: string): Promise<HTMLCanvasElement> {
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes]));
  const canvas = h("canvas", { width: image.width, height: image.height, "data-hb": "figure-crop" });
  canvas.getContext("2d")?.drawImage(image, 0, 0);
  return canvas;
}

const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

export class ContentApp {
  private info: PageInfo | null = null;
  private page: ExtractedPage | null = null;
  private overlay: Overlay | null = null;
  private listening = false;
  private trigger: HTMLButtonElement | null = null;
  private triggerRange: Range | null = null;
  private session: Session | null = null;
  private layer: ReunionLayer | null = null;
  private previewPanel: PreviewPanel | null = null;
  private rescan: ReturnType<typeof setTimeout> | undefined;
  /** Rebuilt only when the page-info entries change, not on every rescan. */
  private matcher: { entries: MatcherEntry[]; value: Matcher } | null = null;
  private observer: MutationObserver | null = null;
  private watch: ReturnType<typeof setTimeout> | undefined;
  private href = location.href;
  private scanGen = 0;
  /**
   * Reunion cards found for a video, by the set of terms on screen. A caption repeats the same terms often, and the choice of
   * cards (page limit, ambiguous abbreviations that need a corroborating term) depends on all the terms together, so a screen
   * is asked about as a whole.
   */
  private readonly reunions = new Map<string, { key: string; card: ReunionCard }[]>();
  /** Reunions already reported as shown, by day, page and concept: a caption shows the same ones again and again. */
  private readonly reported = new Set<string>();
  /** Concepts the reader has answered for on this video; not shown again on it. */
  private readonly answered = new Set<string>();
  /** What the reader chose about pages that looked private, by source, for as long as this page lives. */
  private readonly choices = new Map<string, Choice>();
  private lockChip: LockChip | null = null;
  private explainGen = 0;
  private picking = false;
  /** Shows the page's overlay again once the figure under it has been photographed. */
  private unhide: (() => void) | null = null;
  /** The card shown while the page source looks a formula up; `done` once closed or replaced. */
  private lookup: { card: ExplainCard; done: boolean } | null = null;
  private lockGen = 0;

  constructor(
    private readonly rpc: Rpc,
    private readonly shadowMode: "open" | "closed",
    private readonly source?: PageSource,
  ) {}

  /** The source's live text, when it has some on screen now. */
  private live(): LiveSource | null {
    const live = this.source?.live;
    return live?.active() ? live : null;
  }

  private extract(): ExtractedPage {
    return this.live()?.page() ?? extractPage(document, this.source?.url ?? location.href, this.source?.root());
  }

  /** What the page suggests about being private and what the reader chose about it; the background decides what to do. */
  private privacyFields(sourceId: string): PrivacyFields {
    const href = this.source?.url ?? location.href;
    let privacy: Privacy = "unknown";
    try {
      privacy = profileFor(href)?.privacy(new URL(href), document) ?? "unknown";
    } catch {
      // The page's address or markup is not usable: nothing is known about it.
    }
    const choice = this.choices.get(sourceId);
    return { privacy, ...(choice ? { choice } : {}) };
  }

  private detect(): DetectedSource {
    return this.source?.detect() ?? detectSource(location.href, document);
  }

  /** The page text changed (more of a PDF was drawn): read it again before the next use, and refresh the reunion marks. */
  invalidate(): void {
    this.page = null;
    if (!this.listening) return;
    clearTimeout(this.rescan);
    this.rescan = setTimeout(() => void this.scan().catch(() => undefined), 400);
  }

  private get lang(): Lang {
    return this.info?.language ?? "en";
  }

  private take(info: PageInfo): PageInfo {
    useStrings(info.language, info.strings);
    return info;
  }

  async start(): Promise<void> {
    const info = this.take(await this.rpc.request({ type: "page-info" }));
    if (info.enabled && info.autoScan) await this.activate(info);
    else {
      this.info = info;
      void this.refreshLock();
    }
  }

  /** Shows the lock when the page is sensitive or would be asked about, and hides it otherwise or when that cannot be found out. */
  private async refreshLock(): Promise<void> {
    const gen = ++this.lockGen;
    // What the lock says is about the page in front of the reader: when that is unknown, it says nothing.
    if (!this.info?.enabled) return this.lockChip?.set("normal");
    const source = this.detect();
    let answer: { status?: unknown; byRule?: unknown };
    try {
      answer = await this.rpc.request({ type: "source-status", sourceId: source.source_id, ...this.privacyFields(source.source_id) });
    } catch {
      if (gen === this.lockGen) this.lockChip?.set("normal");
      return;
    }
    if (gen !== this.lockGen) return;
    const status = answer.status;
    if (status !== "sensitive" && status !== "ask" && status !== "normal") return void this.lockChip?.set("normal");
    if (status === "normal" && !this.lockChip) return;
    this.lockChip ??= this.createLock();
    this.lockChip.set(status, answer.byRule === true);
  }

  private createLock(): LockChip {
    const chip = new LockChip(this.lang, {
      onUnmark: () => {
        const source = this.detect();
        // An answer given on this page would otherwise keep it sensitive.
        this.choices.delete(source.source_id);
        void this.rpc
          .request({ type: "mark-normal", sourceId: source.source_id, source })
          .catch(() => undefined)
          .then(() => this.refreshLock());
      },
      onChoose: (choice, remember) => this.applyChoice(this.detect(), choice, remember),
    });
    this.ensureOverlay().root.append(chip.el);
    return chip;
  }

  /** Also the "rescan" action: the toolbar button calls it again. `known` is a page-info answer that is still fresh. */
  async activate(known?: PageInfo): Promise<void> {
    this.info = this.take(known ?? (await this.rpc.request({ type: "page-info" })));
    if (!this.info.enabled) return void this.refreshLock();
    // New page-info means new records: reunions found before no longer hold.
    this.reunions.clear();
    const first = !this.listening;
    if (first) {
      this.listening = true;
      document.addEventListener("mouseup", this.onMouseUp, true);
      document.addEventListener("mousedown", this.onMouseDown, true);
      document.addEventListener("keyup", this.onKeyUp, true);
      document.addEventListener("touchend", this.onTouchEnd, true);
      // Live text tells when it has changed; the page-wide observer would fire on every caption.
      // Watching lasts as long as the page does.
      if (this.source?.live) this.source.live.watch(this.onLiveSettled, this.onLiveReset);
      if (!this.source?.live || this.source.live.pageWhenInactive) this.observe();
    }
    // The first read of live text is started by the watcher itself; a page that is read as a page until captions are on reads now.
    if (!(first && this.source?.live && !this.source.live.pageWhenInactive)) await this.scan();
    void this.refreshLock();
  }

  async scan(): Promise<void> {
    const info = this.info;
    const gen = ++this.scanGen;
    if (this.source?.live && !this.source.live.pageWhenInactive && !this.live()) {
      this.layer?.clear();
      return;
    }
    if (!info?.scan || info.entries.length === 0) return;
    // Live text moves on in a few seconds: waiting for an idle moment would show marks on a line that is gone.
    if (!this.live())
      await new Promise<void>((resolve) => {
        if ("requestIdleCallback" in window) requestIdleCallback(() => resolve(), { timeout: 2000 });
        else setTimeout(resolve, 50);
      });
    if (gen !== this.scanGen) return;
    const page = this.extract();
    this.page = page;
    const firstPerKey = new Map<string, Hit>();
    if (this.matcher?.entries !== info.entries) this.matcher = { entries: info.entries, value: new Matcher(info.entries) };
    // Live text is captions, often written by speech recognition: lower case, letters spelled out, names misheard.
    // A term in a code sample is a name in the code, not the reader meeting it again.
    for (const hit of this.matcher.value.scan(page.text, { speech: this.live() !== null }))
      if (!firstPerKey.has(hit.key) && !inCodeBlock(page, hit.start)) firstPerKey.set(hit.key, hit);
    if (firstPerKey.size === 0) {
      this.layer?.clear();
      return;
    }
    const sourceId = this.detect().source_id;
    const hits = [...firstPerKey.values()];
    let cards: ReunionCard[];
    if (this.live()) {
      const screen = hits
        .map((hit) => hit.key)
        .sort()
        .join("\u0000");
      let found = this.reunions.get(screen);
      if (!found) {
        const { cards: fresh } = await this.rpc.request({ type: "reunions", sourceId, hits });
        const keyAt = new Map(hits.map((hit) => [`${hit.start}:${hit.end}`, hit.key]));
        found = fresh.flatMap((card) => {
          const key = keyAt.get(`${card.start}:${card.end}`);
          return key === undefined ? [] : [{ key, card }];
        });
        if (this.reunions.size >= MAX_CACHED_SCREENS) this.reunions.clear();
        this.reunions.set(screen, found);
      }
      const hitOf = new Map(hits.map((hit) => [hit.key, hit]));
      cards = found.flatMap(({ key, card }) => {
        const hit = hitOf.get(key);
        // The same terms may stand at other places in the line this time.
        return hit && !this.answered.has(card.conceptId) ? [{ ...card, start: hit.start, end: hit.end, matched: hit.text }] : [];
      });
    } else {
      cards = (await this.rpc.request({ type: "reunions", sourceId, hits })).cards;
    }
    if (gen !== this.scanGen) return;
    this.layer?.clear();
    const entries = cards.flatMap((card) => {
      const range = rangeFor(page, card.start, card.end);
      return range ? [{ card, range }] : [];
    });
    if (entries.length === 0) return;
    this.layer ??= new ReunionLayer(this.ensureOverlay(), this.lang, (card, action, range) => this.onReunionAction(card, action, range));
    // Captions are drawn on a dark background over the video.
    this.layer.show(entries, this.live() !== null);
    this.reportShown(
      sourceId,
      entries.map((e) => e.card),
    );
  }

  /** Records which reunions were offered, so the digest can say how often they happen. */
  private reportShown(sourceId: string, cards: readonly ReunionCard[]): void {
    const day = new Date().toDateString();
    const keyOf = (id: string) => `${day}\u0000${sourceId}\u0000${id}`;
    const fresh = [...new Set(cards.map((c) => c.conceptId))].filter((id) => !this.reported.has(keyOf(id)));
    if (fresh.length === 0) return;
    for (const id of fresh) this.reported.add(keyOf(id));
    // Not recorded (the background was restarting): forget them, so the next scan of the page tries again.
    const retry = () => {
      for (const id of fresh) this.reported.delete(keyOf(id));
    };
    this.rpc
      .request({ type: "reunions-shown", conceptIds: fresh, sourceId })
      .then((r) => r.ok || retry())
      .catch(retry);
  }

  /** The caption has held still: read it again. */
  private readonly onLiveSettled = (): void => {
    this.page = null;
    void this.scan().catch(() => undefined);
  };

  /** Another video opened: nothing about the last one applies. */
  private readonly onLiveReset = (): void => {
    this.scanGen++;
    this.endSession();
    this.closePreview();
    this.layer?.clear();
    this.stopEvidence?.();
    this.page = null;
    this.reunions.clear();
    this.answered.clear();
    void this.refresh().catch(() => undefined);
  };

  /** Opens the window that asks the browser for access to this site; it tells this page when it was given. */
  private readonly openSiteAccess = (): void => void this.rpc.request({ type: "open-site-access" }).catch(() => undefined);

  /** The reader turned this site on from the preview panel: say so there, and show the hints at once. */
  async siteAccessChanged(): Promise<void> {
    const info = this.take(await this.rpc.request({ type: "page-info" }));
    this.previewPanel?.siteStatus(info.underlines, this.openSiteAccess);
    if (info.enabled) await this.activate(info);
  }

  /** Records may have changed since the page opened (a single-page site never reloads): read the page info again. */
  private async refresh(): Promise<void> {
    const info = this.take(await this.rpc.request({ type: "page-info" }));
    if (!info.enabled) return;
    this.info = info;
    this.reunions.clear();
    await this.scan();
  }

  /** Pages change after they load: more text arrives, or a single-page app moves to another document. */
  private observe(): void {
    if (this.observer || typeof MutationObserver === "undefined") return;
    this.observer = new MutationObserver((records) => {
      // Captions say themselves when they have changed.
      if (this.live()) return;
      const host = this.overlay?.host;
      if (
        host &&
        records.every((r) => r.target === host || host.contains(r.target) || [...r.addedNodes, ...r.removedNodes].every((n) => n === host))
      )
        return;
      clearTimeout(this.watch);
      this.watch = setTimeout(() => void this.onPageChanged(), 1500);
    });
    this.observer.observe(document.body ?? document.documentElement, { childList: true, subtree: true, characterData: true });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && this.changedWhileHidden) void this.onPageChanged();
    });
  }

  /** The page changed while its tab was in the background; it is looked at again when the tab comes back. */
  private changedWhileHidden = false;

  private async onPageChanged(): Promise<void> {
    if (document.hidden) {
      this.changedWhileHidden = true;
      return;
    }
    this.changedWhileHidden = false;
    if ((!this.source || this.source.live?.pageWhenInactive) && location.href !== this.href) {
      // Another page of a single-page app: the rules, the source and the card no longer apply.
      this.href = location.href;
      this.endSession();
      this.closePreview();
      this.layer?.clear();
      this.stopEvidence?.();
      this.page = null;
      await this.activate().catch(() => undefined);
      return;
    }
    this.invalidate();
  }

  private onReunionAction(card: ReunionCard, action: ReunionAction, range: Range): void {
    // A term the reader has answered for is not shown again on the same video.
    if (this.source?.live && (action === "recalled" || action === "mute" || action === "different")) this.answered.add(card.conceptId);
    if (action === "recalled") void this.rpc.request({ type: "action", encounterId: card.encounterId, action: "reunion_recalled" });
    else if (action === "mute") void this.rpc.request({ type: "mute", conceptId: card.conceptId });
    else if (action === "different")
      void this.rpc.request({ type: "dismiss-reunion", conceptId: card.conceptId, sourceId: this.detect().source_id });
    // A term only highlighted in Zotero has never been explained: this is its first explanation, not another one.
    else if (!card.preview) this.explain(range, { mode: "explain", conceptId: card.conceptId, text: card.matched });
    else this.explain(range, { mode: action, earlierEncounterId: card.encounterId, conceptId: card.conceptId, text: card.matched });
  }

  /** The toolbar button and its shortcut: offer to scan the page for its key concepts. Nothing is sent until the reader agrees. */
  async offerPreview(): Promise<void> {
    this.info ??= this.take(await this.rpc.request({ type: "page-info" }));
    // A video's captions are only what has been shown so far, so there is no whole page to pick key terms from.
    if (!this.info.enabled || this.previewPanel || this.live()) return;
    const source = this.detect();
    const profile = profileFor(this.source?.url ?? location.href);
    const unreadable = profile?.readable === false;
    const readableUrl = profile?.readableUrl?.();
    const panel: PreviewPanel = new PreviewPanel(this.lang, {
      onScan: () => {
        panel.scanning();
        // Code samples would use up the limit with names, not the concepts the page explains.
        const text = proseText((this.page ??= this.extract()));
        // A long page is read only up to a limit; the reader is told how much was left out.
        const note =
          text.length > MAX_PREVIEW_PAGE_CHARS ? t(this.lang, "previewCovered", { n: MAX_PREVIEW_PAGE_CHARS, total: text.length }) : "";
        this.rpc
          .request({
            type: "preview-terms",
            sourceId: source.source_id,
            title: source.title,
            text: text.slice(0, MAX_PREVIEW_PAGE_CHARS),
            ...this.privacyFields(source.source_id),
          })
          .then(
            (r) => {
              if (this.previewPanel !== panel) return;
              if (r.ok) panel.show(r.terms, note);
              else panel.error(r.code, r.retryAfterMs);
            },
            () => this.previewPanel === panel && panel.error("internal"),
          );
      },
      onExplain: (term: PreviewTerm) => {
        const text = proseText((this.page ??= this.extract()));
        // Not `toLowerCase().indexOf`: some letters change length when lower-cased, which would shift the offset.
        const at = new RegExp(term.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").exec(text)?.index ?? -1;
        const context = at < 0 ? "" : text.slice(Math.max(0, at - PREVIEW_CONTEXT_CHARS), at + term.term.length + PREVIEW_CONTEXT_CHARS);
        return this.rpc.request({
          type: "preview-explain",
          sourceId: source.source_id,
          title: source.title,
          term: term.term,
          conceptId: term.conceptId,
          context,
          ...this.privacyFields(source.source_id),
        });
      },
      onChoose: (choice, remember) => {
        this.applyChoice(source, choice, remember);
        if (this.previewPanel === panel) this.planPreview(panel, source);
      },
      onClose: () => this.closePreview(),
      onFigure: () => void this.pickFigure(),
      ...(readableUrl ? { onOpenReadable: () => void window.open(readableUrl, "_blank", "noopener") } : {}),
    });
    panel.siteStatus(this.info.underlines, this.openSiteAccess);
    this.previewPanel = panel;
    this.ensureOverlay().root.append(panel.el);
    if (unreadable) panel.unavailable("unreadable_page");
    else this.planPreview(panel, source);
  }

  private planPreview(panel: PreviewPanel, source: DetectedSource): void {
    this.rpc.request({ type: "preview-plan", sourceId: source.source_id, ...this.privacyFields(source.source_id) }).then(
      (r) => {
        if (this.previewPanel !== panel) return;
        if (r.ok) panel.offer(r);
        else panel.unavailable(r.code, r.retryAfterMs);
      },
      () => this.previewPanel === panel && panel.unavailable("internal"),
    );
  }

  /** Remembers the reader's answer for this page and, outside a private window, records it. */
  private applyChoice(source: DetectedSource, choice: Choice, remember: boolean): void {
    this.choices.set(source.source_id, choice);
    // A private window records nothing; the answer then holds for this page only.
    if (this.info?.incognito) return void this.refreshLock();
    const writes = [this.rpc.request(choice === "local" ? { type: "mark-sensitive", source } : { type: "choose-normal", source })];
    if (remember) writes.push(this.rpc.request({ type: "remember-site", sensitive: choice === "local" }));
    // The lock reads what was just written.
    void Promise.allSettled(writes).then(() => this.refreshLock());
  }

  private closePreview(): void {
    this.previewPanel?.close();
    this.previewPanel = null;
  }

  async explainSelection(): Promise<void> {
    // Nothing is selectable in a page that draws its text; say why, and where the document can be read, instead of staying silent.
    if (profileFor(this.source?.url ?? location.href)?.readable === false) return this.offerPreview();
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0).cloneRange();
    if (this.source?.covers?.(range) === false) return;
    // The first press scans the page like the toolbar button; later presses reuse that scan.
    if (!this.listening) await this.activate();
    if (this.info?.enabled) this.explain(range, { mode: "explain" });
  }

  /** The text was taken off the page: closes everything shown for it and drops what is still being looked up. */
  dismiss(): void {
    this.explainGen++;
    this.scanGen++;
    this.hideTrigger();
    this.closeLookup();
    this.endSession();
    this.closePreview();
    this.layer?.clear();
    this.stopEvidence?.();
    this.page = null;
  }

  explain(range: Range, opts: ExplainOptions): void {
    // A page that draws its text has nothing of the document to read; what is selected there is its menus.
    if (profileFor(this.source?.url ?? location.href)?.readable === false) return;
    // However the explanation was asked for (the shortcut, the menu), the Explain button would sit on top of its card.
    this.hideTrigger();
    const page = (this.page ??= this.extract());
    const live = this.live();
    // Each explanation asked for counts; one whose formula lookup comes back after a newer one was asked for is dropped.
    const asked = ++this.explainGen;
    this.closeLookup();
    // Explaining a hinted term, or comparing it with an earlier look-up, is about that term even inside a formula.
    const formulaAllowed = opts.mode !== "compare" && !opts.earlierEncounterId && !opts.conceptId;
    if (opts.formula === undefined && !live && formulaAllowed) {
      const find = this.source?.formula;
      if (find) {
        // The same selection asked about again while its card is open keeps that card, as on a web page.
        if (this.session && this.session.mode === opts.mode && sameRange(this.session.range, range)) return;
        // Anything else replaces it now, not once the lookup is back, so two cards are never open at once.
        this.endSession();
        // The lookup may wait on the network: a card shows at once, and closing it drops the lookup.
        const lookup = this.waiting((el) => placeNear(el, lastRect(range), undefined, runsRtl(range)));
        const source = this.detect();
        void find(range, page, () => this.mayLookUp(source))
          .catch(() => null)
          .then((formula) => {
            if (asked !== this.explainGen || lookup.done) return;
            this.closeLookup();
            this.explain(range, { ...opts, formula });
          });
        return;
      }
      opts = { ...opts, formula: this.formulaOnPage(range, page) };
    }
    const pick = opts.formula ?? null;
    // Selected in the captions, or elsewhere on the page (the description, a comment): the latter is read like any page.
    const ctx = (live ? live.context(opts.text ?? range.toString()) : null) ?? contextForRange(page, range);
    if (!ctx) return;
    const selection = (pick ? (pick.request.symbol ?? pick.request.tex) : ctx.selection).slice(0, MAX_SELECTION);
    const key = `${opts.mode}\u0000${selection}\u0000${ctx.paragraphId}`;
    // A second click or shortcut press for the same selection while its card is open.
    if (this.session?.key === key) return;
    this.endSession();

    const source = this.detect();
    const request: ExplainRequestMsg = {
      mode: opts.mode,
      selection,
      paragraph: ctx.paragraph,
      paragraphId: ctx.paragraphId,
      section: ctx.section,
      pageTitle: source.title,
      abstractFirstSentence: page.abstractFirstSentence,
      pageText: live ? live.text() : page.text,
      locator: ctx.locator,
      source,
      ...(opts.earlierEncounterId ? { earlierEncounterId: opts.earlierEncounterId } : {}),
      ...(opts.conceptId ? { conceptId: opts.conceptId } : {}),
      ...(opts.modelId ? { modelId: opts.modelId } : {}),
      ...(pick ? { formula: pick.request } : {}),
      // Captions are speech, never code.
      ...(!pick && !live && selectionInCode(range) ? { inCode: true } : {}),
      ...this.privacyFields(source.source_id),
    };
    const formulaView: FormulaView | undefined = pick
      ? {
          ...pick.view,
          ...(pick.quotesOnPage ? { showOnPage: (quote: string) => this.showEvidence(quote) } : {}),
          ...(pick.request.symbol
            ? {
                onExplainWhole: () => {
                  this.endSession();
                  this.explain(range, { ...opts, mode: "explain", formula: wholeFormula(pick) });
                },
              }
            : {}),
        }
      : undefined;

    this.openSession(
      key,
      range,
      request,
      (o) => this.explain(range, { ...opts, text: ctx.selection, ...o }),
      (el) => placeNear(el, lastRect(range), undefined, runsRtl(range)),
      formulaView ? { formula: formulaView } : {},
    );
  }

  /**
   * Opens the card and the port for one explanation. `again` asks for it once more in place of this card: after a failure,
   * with another model, from another angle, or once the reader said how to handle a page that looks private.
   */
  private openSession(
    key: string,
    range: Range | null,
    request: ExplainRequestMsg,
    again: (o: { mode?: ExplainOptions["mode"]; modelId?: string }) => void,
    place: (el: HTMLElement) => void,
    view: { formula?: FormulaView; figure?: FigureView },
  ): Session {
    const source = request.source;
    const port = this.rpc.connect();
    const send = (m: PortIn) => {
      try {
        port.postMessage(m);
      } catch {
        // The port is already closed.
      }
    };
    const redo = (o: { mode?: ExplainOptions["mode"]; modelId?: string }) => {
      if (this.session !== session) return;
      this.endSession();
      again(o);
    };
    const session: Session = {
      key,
      range,
      mode: request.mode,
      port,
      encounterId: null,
      finished: false,
      ...view,
      ping: setInterval(() => send({ type: "ping" }), PING_MS),
      card: new ExplainCard(
        this.lang,
        {
          onAnswer: (sameConcept) => send({ type: "answer", sameConcept }),
          onAction: (action) => {
            if (session.encounterId) void this.rpc.request({ type: "action", encounterId: session.encounterId, action });
          },
          onFollowUp: (question) => send({ type: "followup", question }),
          onMarkSensitive: () =>
            void this.rpc
              .request({ type: "mark-sensitive", source })
              .catch(() => undefined)
              .then(() => this.refreshLock()),
          onChoose: (choice, remember) => {
            this.applyChoice(source, choice, remember);
            redo({});
          },
          onRetry: () => redo({}),
          onRetryWith: (modelId) => redo({ modelId }),
          onCancel: () => send({ type: "cancel" }),
          onReexplain: () => redo({ mode: "reexplain" }),
          onClose: () => {
            if (this.session === session) this.endSession();
          },
        },
        this.info?.models ?? [],
      ),
    };
    this.session = session;
    if (view.figure) session.card.showFigure(view.figure);
    place(session.card.el);
    this.ensureOverlay().root.append(session.card.el);
    port.onMessage.addListener((m) => this.onPortMessage(session, m));
    port.onDisconnect.addListener(() => {
      clearInterval(session.ping);
      if (this.session === session && !session.finished) session.card.error("internal");
    });
    send({ type: "start", request });
    return session;
  }

  private onPortMessage(s: Session, m: PortOut): void {
    switch (m.type) {
      case "delta":
        s.card.setStreaming(m.text);
        break;
      case "explained": {
        // Captions scroll away, so only a page's own text can be pointed at.
        const evidence = m.evidence && !this.live() ? m.evidence : null;
        s.card.setExplained(m.explanation, m.tier, evidence ? () => this.showEvidence(evidence) : undefined);
        break;
      }
      case "ask":
        s.card.ask(m.name, m.daysAgo);
        break;
      case "formula_delta":
        s.card.setFormulaStreaming(m.gist);
        break;
      case "formula":
        if (s.formula) s.card.setFormula({ ...s.formula, ...(m.approximate ? { note: "pdf_text" as const } : {}) }, m.result);
        break;
      case "figure_delta":
        s.card.setStreaming(m.gist);
        break;
      case "figure":
        s.card.setFigure(m.result);
        break;
      case "done":
        s.finished = true;
        s.encounterId = m.encounterId;
        if (s.formula || s.figure) s.card.formulaDone(m.sensitive);
        else s.card.done(m.recorded, m.sensitive);
        break;
      case "followup_delta":
        s.card.followUpDelta(m.text);
        break;
      case "followup_done":
        s.card.followUpDone(m.answer);
        break;
      case "followup_error":
        s.card.followUpError(m.code, m.retryAfterMs);
        break;
      case "error":
        s.finished = true;
        if (m.code === "needs_choice") s.card.choose();
        else s.card.error(m.code, m.retryAfterMs, m.modelId);
        break;
    }
  }

  /**
   * "Explain a figure": the reader drags a box over a figure, and what it shows is explained from the text read from it on
   * this device, its caption and the sentences about it. The picture itself is never sent.
   */
  async pickFigure(): Promise<void> {
    if (this.picking) return;
    if (!this.listening) await this.activate();
    if (!this.info?.enabled) return;
    this.hideTrigger();
    this.explainGen++;
    this.closeLookup();
    this.endSession();
    this.closePreview();
    this.picking = true;
    let box: DOMRect | null;
    try {
      box = await pickBox(this.ensureOverlay().root, this.lang);
    } finally {
      this.picking = false;
    }
    if (box) await this.readFigure(box);
  }

  /** The background has the picture of the tab: the overlay may show again while the figure is read. */
  figureCaptured(): void {
    this.unhide?.();
  }

  private async readFigure(box: DOMRect): Promise<void> {
    const asked = ++this.explainGen;
    const read = this.source?.figure;
    let got: FigureCapture | "no_permission" | "ocr_failed" | null;
    let waiting: { card: ExplainCard; done: boolean } | null = null;
    // Reading takes a few seconds: a card says so at once. On a web page it shows once the screen has been photographed.
    const wait = () => {
      waiting = this.waiting((el) => placeBeside(el, box));
      waiting.card.status("figureReading");
    };
    if (read) {
      wait();
      got = await read(box).catch(() => "ocr_failed" as const);
    } else {
      got = await this.capture(box, wait);
    }
    const w = waiting as { card: ExplainCard; done: boolean } | null;
    if (asked !== this.explainGen || w?.done) return;
    const capture: FigureCapture = typeof got === "object" && got ? got : { text: "", crop: null, caption: "" };
    const view: FigureView = {
      crop: capture.crop,
      caption: capture.caption,
      text: capture.text,
      onPickAnother: () => void this.pickFigure(),
    };
    const problem = typeof got === "string" ? got : /[\p{L}\p{N}]/u.test(capture.text + capture.caption) ? null : "nothing";
    if (problem && w) {
      // Nothing to send: the card says why, and offers another try.
      w.card.showFigure(view);
      w.card.figureProblem(problem === "nothing" ? "figureNothing" : problem === "no_permission" ? "figureNoPermission" : "figureFailed");
      return;
    }
    this.closeLookup();
    const pick: FigurePick = {
      box,
      section: sectionOf((this.page ??= this.extract()), capture.caption),
      request: {
        caption: capture.caption,
        figureText: capture.text,
        ...(capture.confidence !== undefined ? { confidence: Math.round(capture.confidence) } : {}),
      },
      view,
    };
    this.explainFigure(pick, "explain");
  }

  /**
   * Has the background photograph the screen under the box, with Harkback's own marks hidden, find the figure's caption and
   * read its text.
   */
  private async capture(box: DOMRect, wait: () => void): Promise<FigureCapture | "no_permission" | "ocr_failed"> {
    const host = this.ensureOverlay().host;
    host.style.visibility = "hidden";
    let shown = false;
    this.unhide = () => {
      if (shown) return;
      shown = true;
      this.unhide = null;
      host.style.visibility = "";
      wait();
    };
    await frame();
    await frame();
    try {
      const r = await this.rpc.request({ type: "figure-capture", box, dpr: devicePixelRatio || 1 });
      if (!r.ok) return r.code;
      return { text: joinLines(r.lines), confidence: r.confidence, crop: await canvasOf(r.crop).catch(() => null), caption: r.caption };
    } catch {
      return "ocr_failed";
    } finally {
      this.unhide?.();
    }
  }

  private explainFigure(pick: FigurePick, mode: ExplainOptions["mode"], modelId?: string): void {
    this.endSession();
    const page = (this.page ??= this.extract());
    const source = this.detect();
    const selection = (pick.request.caption || "figure").slice(0, MAX_SELECTION);
    const request: ExplainRequestMsg = {
      mode,
      selection,
      paragraph: pick.request.caption,
      paragraphId: "figure",
      section: pick.section,
      pageTitle: source.title,
      abstractFirstSentence: page.abstractFirstSentence,
      // Where the sentences that refer to the figure are found.
      pageText: page.text,
      locator: { exact: selection, prefix: "", suffix: "" },
      source,
      ...(modelId ? { modelId } : {}),
      figure: pick.request,
      ...this.privacyFields(source.source_id),
    };
    this.openSession(
      `figure\u0000${mode}`,
      null,
      request,
      (o) => this.explainFigure(pick, o.mode ?? mode, o.modelId),
      (el) => placeBeside(el, pick.box),
      {
        figure: pick.view,
      },
    );
  }

  /** The formula a selection on a web page is, read from the page's math markup. */
  private formulaOnPage(range: Range, page: ExtractedPage): FormulaPick | null {
    const sel = formulaSelection(range);
    if (!sel) return null;
    return {
      request: { tex: sel.tex, ...(sel.symbol ? { symbol: sel.symbol } : {}), definitions: definitionsFor(page, sel.tex, sel.element) },
      view: { tex: sel.tex, ...(sel.symbol ? { symbol: sel.symbol } : {}), ...(sel.mathml ? { original: sel.mathml } : {}) },
      quotesOnPage: true,
    };
  }

  /** Ends the card shown while a formula is looked up, without cancelling anything else. */
  private closeLookup(): void {
    const l = this.lookup;
    if (!l) return;
    this.lookup = null;
    l.done = true;
    l.card.close();
  }

  /** A card shown while something is looked up or read; closing it drops what comes back. */
  private waiting(place: (el: HTMLElement) => void): { card: ExplainCard; done: boolean } {
    const card = new ExplainCard(this.lang, this.waitingHandlers(), this.info?.models ?? []);
    this.lookup = { card, done: false };
    place(card.el);
    this.ensureOverlay().root.append(card.el);
    return this.lookup;
  }

  private waitingHandlers(): ExplainCardHandlers {
    const none = () => undefined;
    return {
      onAnswer: none,
      onAction: none,
      onFollowUp: none,
      onMarkSensitive: none,
      onChoose: none,
      onRetry: none,
      onRetryWith: none,
      // Stop while the formula is looked up: nothing is asked, and the card goes.
      onCancel: () => this.closeLookup(),
      // Closed by the reader: the lookup's answer is dropped.
      onClose: () => {
        if (this.lookup && !this.lookup.done) {
          this.lookup.done = true;
          this.lookup = null;
        }
      },
    };
  }

  /** Whether the page source may ask an outside site about this document: a normal source, in a normal window. */
  private async mayLookUp(source: DetectedSource): Promise<boolean> {
    if (this.info?.incognito || this.info?.enabled === false) return false;
    try {
      const answer = await this.rpc.request({ type: "source-status", sourceId: source.source_id, ...this.privacyFields(source.source_id) });
      return answer.status === "normal";
    } catch {
      return false;
    }
  }

  private endSession(): void {
    const s = this.session;
    if (!s) return;
    this.session = null;
    // Close the card first: an open "same concept?" question sends its answer on the port.
    s.card.close();
    clearInterval(s.ping);
    s.port.disconnect();
  }

  /** Ends the marks on the passage last shown, if they are still there. */
  private stopEvidence: (() => void) | null = null;

  /**
   * Scrolls to the passage an explanation quotes and marks it for a few seconds, drawn in the overlay like the underlines. The
   * marks are placed again whenever anything scrolls, so they stay on the text in a panel that scrolls on its own too.
   */
  showEvidence(evidence: string): void {
    const page = (this.page ??= this.extract());
    const at = locateEvidence(evidence, page.text);
    const range = at && rangeFor(page, at.start, at.end);
    if (!range) return;
    this.stopEvidence?.();
    const start = range.startContainer;
    (start.nodeType === Node.ELEMENT_NODE ? (start as Element) : start.parentElement)?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    });
    const root = this.ensureOverlay().root;
    let marks: HTMLElement[] = [];
    let faded = false;
    const place = (): void => {
      const rects = visibleRects(range);
      while (marks.length > rects.length) marks.pop()!.remove();
      while (marks.length < rects.length) {
        const mark = h("div", { className: "hb-evidence", "data-hb": "evidence-mark" });
        if (faded) mark.style.opacity = "0";
        root.append(mark);
        marks.push(mark);
      }
      rects.forEach((r, i) => {
        const mark = marks[i]!;
        mark.style.left = `${r.left + window.scrollX}px`;
        mark.style.top = `${r.top + window.scrollY}px`;
        mark.style.width = `${r.width}px`;
        mark.style.height = `${r.height}px`;
      });
    };
    let frame = 0;
    const onMove = (): void => {
      if (!frame) frame = requestAnimationFrame(() => ((frame = 0), place()));
    };
    // Capturing: a panel that scrolls on its own does not pass its scroll on to the page.
    document.addEventListener("scroll", onMove, { capture: true, passive: true });
    window.addEventListener("resize", onMove, { passive: true });
    const fade = setTimeout(() => {
      faded = true;
      for (const mark of marks) mark.style.opacity = "0";
    }, 5000);
    const end = setTimeout(() => stop(), 6000);
    const stop = (): void => {
      document.removeEventListener("scroll", onMove, { capture: true });
      window.removeEventListener("resize", onMove);
      cancelAnimationFrame(frame);
      clearTimeout(fade);
      clearTimeout(end);
      for (const mark of marks) mark.remove();
      marks = [];
      if (this.stopEvidence === stop) this.stopEvidence = null;
    };
    this.stopEvidence = stop;
    place();
  }

  private ensureOverlay(): Overlay {
    this.overlay ??= createOverlay(this.shadowMode);
    this.overlay.host.setAttribute("data-theme", this.info?.theme ?? "system");
    return this.overlay;
  }

  private isOwn(e: Event): boolean {
    return this.overlay !== null && e.composedPath().includes(this.overlay.host);
  }

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (!this.isOwn(e)) this.hideTrigger();
  };

  private readonly onMouseUp = (e: MouseEvent): void => {
    if (!e.isTrusted || this.isOwn(e)) return;
    // The selection is final only after this mouseup has been handled.
    setTimeout(() => this.showTrigger(), 0);
  };

  /** A selection made with the keyboard (Shift + arrows, Select All). */
  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (!e.isTrusted || this.isOwn(e)) return;
    if (
      e.key === "Shift" ||
      e.key.startsWith("Arrow") ||
      e.key === "Home" ||
      e.key === "End" ||
      ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a")
    ) {
      setTimeout(() => this.showTrigger(), 0);
    }
  };

  /** A selection made by touch settles a moment after the finger lifts. */
  private readonly onTouchEnd = (e: TouchEvent): void => {
    if (!e.isTrusted || this.isOwn(e)) return;
    setTimeout(() => this.showTrigger(), 350);
  };

  private showTrigger(): void {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const text = sel.toString().trim();
    if (text.length > MAX_SELECTION) return;
    const range = sel.getRangeAt(0).cloneRange();
    if (this.source?.covers?.(range) === false) return;
    // MathJax 3 draws a formula's glyphs with CSS and keeps its text out of the selection: selected, it has no text.
    if (!text && !formulaSelection(range)) return;
    const rect = lastRect(range);
    if (!rect) return;
    this.hideTrigger();
    const button = h(
      "button",
      { className: "hb-trigger", type: "button", "data-hb": "explain-button", dir: dirOf(this.lang) },
      t(this.lang, "explain"),
    );
    // Keep the page selection: pressing the button must not collapse it.
    button.addEventListener("mousedown", (e) => e.preventDefault());
    button.addEventListener("click", (e) => {
      if (!e.isTrusted) return;
      const r = this.triggerRange;
      this.hideTrigger();
      if (r) this.explain(r, { mode: "explain" });
    });
    // The button sits after the end of the selection: to its right in left-to-right text, to its left in right-to-left text.
    if (runsRtl(range)) {
      button.style.left = `${rect.left + window.scrollX - 4}px`;
      // `translate` composes with the entry animation, which sets `transform`.
      button.style.translate = "-100% 0";
    } else button.style.left = `${rect.right + window.scrollX + 4}px`;
    button.style.top = `${rect.bottom + window.scrollY + 4}px`;
    this.ensureOverlay().root.append(button);
    // Too close to the left edge for the button to fit before the selection: put it after the other end.
    if (button.style.translate && button.getBoundingClientRect().left < 8) {
      button.style.translate = "";
      button.style.left = `${rect.right + window.scrollX + 4}px`;
    }
    this.trigger = button;
    this.triggerRange = range;
  }

  private hideTrigger(): void {
    this.trigger?.remove();
    this.trigger = null;
    this.triggerRange = null;
  }
}
