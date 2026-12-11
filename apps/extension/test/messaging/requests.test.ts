import { createEventFactory, edgeId, isSensitiveSource, replay, type EventFactory } from "@harkback/core";
import type { HarkEvent } from "@harkback/spec";
import { describe, expect, it } from "vitest";
import type { Request } from "../../src/lib/messaging/messages";
import { handleRequest, pageInfo, type RequestDeps } from "../../src/lib/messaging/requests";
import type { SenderInfo } from "../../src/lib/messaging/sender-auth";
import { withDefaults, type Settings } from "../../src/lib/storage/settings";
import { world } from "../helpers";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 8, 25);

function setup(settings: unknown = {}) {
  const w = world();
  w.source("arxiv:1", "normal", "Paper One");
  const conceptId = w.concept("LoRA");
  const encounterId = w.encounter(conceptId, "arxiv:1");
  const written: HarkEvent[] = [];
  const imported: HarkEvent[] = [];
  const calls = { compact: 0, backup: 0, sync: 0 };
  const granted = new Set<string>();
  const opened: { site: string; tabId: number | undefined }[] = [];
  const notified: string[] = [];
  const checked: { conceptId: string; answer: string }[] = [];
  const explained: string[] = [];
  const saved: Settings[] = [];
  const previewed: unknown[] = [];
  const captured: { tabId: number; box: unknown; dpr: number }[] = [];
  const deps: RequestDeps = {
    loadSettings: async () => withDefaults({ reunion: { minGapDays: 0 }, ...(settings as object) }),
    getState: async () => w.state(),
    events: async () => [...w.events, ...written],
    append: async (build: (f: EventFactory) => HarkEvent[]) => {
      const events = build(createEventFactory({ device: "dev_bbbb", nextSeq: () => written.length + 1, now: () => NOW }));
      written.push(...events);
      return events;
    },
    compact: async () => void calls.compact++,
    importEvents: async (events: HarkEvent[]) => {
      imported.push(...events);
      return events.length;
    },
    runBackup: async () => void calls.backup++,
    explainImported: async (encounterId: string) => {
      explained.push(encounterId);
      return { ok: true as const };
    },
    checkAnswer: async (conceptId: string, answer: string) => {
      checked.push({ conceptId, answer });
      return { ok: true as const, verdict: "partial" as const, feedback: "close", suggested: 2 as const, model: "m" };
    },
    saveSettings: async (settings: Settings) => void saved.push(settings),
    previewPlan: async (req) => {
      previewed.push(req);
      return { ok: true as const, model: "m", remote: false };
    },
    previewTerms: async () => ({ ok: true as const, terms: [], model: "m", remote: false }),
    previewExplain: async () => ({ ok: true as const, explanation: "x", stored: false }),
    syncContentScripts: async () => void calls.sync++,
    hasOrigin: async (pattern: string) => granted.has(pattern),
    openSiteAccess: async (site: string, tabId: number | undefined) => void opened.push({ site, tabId }),
    notifySiteAccess: async (site: string) => void notified.push(site),
    captureFigure: async (tabId, box, dpr) => {
      captured.push({ tabId, box, dpr });
      return { ok: true as const, crop: "data:image/png;base64,", lines: [], confidence: 0, caption: "" };
    },
    now: () => NOW + DAY,
  };
  return {
    deps,
    captured,
    written,
    imported,
    calls,
    checked,
    explained,
    saved,
    previewed,
    conceptId,
    encounterId,
    w,
    granted,
    opened,
    notified,
  };
}

const page = { url: "https://arxiv.org/abs/2", tab: { id: 1, incognito: false } };
const priv = { url: "https://arxiv.org/abs/2", tab: { id: 1, incognito: true } };
const sourceFor = (id: string) => ({ source_id: id, ids: {}, title: "T", license: "unknown" });

describe("page-info", () => {
  it("scans arXiv automatically and sends the matcher entries", async () => {
    const { deps } = setup();
    const info = await pageInfo(deps, "https://arxiv.org/abs/2", false);
    expect(info).toMatchObject({ enabled: true, autoScan: true, scan: true, incognito: false });
    expect(info.entries.map((e) => e.pattern)).toEqual(["LoRA"]);
  });

  it("does not scan or send entries in a private window", async () => {
    const { deps } = setup();
    expect(await pageInfo(deps, "https://arxiv.org/abs/2", true)).toMatchObject({
      enabled: true,
      scan: false,
      incognito: true,
      entries: [],
    });
  });

  it("reports a disabled site and scans an allow-listed one only when asked", async () => {
    const { deps } = setup({
      sites: [
        { pattern: "off.example.com", disabled: true },
        { pattern: "blog.example.com", autoScan: true },
      ],
    });
    expect(await pageInfo(deps, "https://off.example.com/x", false)).toMatchObject({ enabled: false, scan: false, entries: [] });
    expect(await pageInfo(deps, "https://blog.example.com/x", false)).toMatchObject({ enabled: true, autoScan: true });
    expect(await pageInfo(deps, "https://other.example.com/x", false)).toMatchObject({ enabled: true, autoScan: false });
  });
});

describe("reunion hints on a site by themselves", () => {
  const blog = { url: "https://blog.example.com/posts/1", tab: { id: 7, incognito: false } };

  it("are on for arXiv, and for an auto-scanned site only once the browser gave access", async () => {
    const { deps, granted } = setup({ sites: [{ pattern: "blog.example.com", autoScan: true }] });
    expect((await pageInfo(deps, "https://arxiv.org/abs/2", false)).underlines).toBe("on");
    expect((await pageInfo(deps, "https://blog.example.com/x", false)).underlines).toBe("off");
    granted.add("https://blog.example.com/*");
    expect((await pageInfo(deps, "https://blog.example.com/x", false)).underlines).toBe("on");
    // Access without a rule is not enough: nothing would run there.
    granted.add("https://other.example.com/*");
    expect((await pageInfo(deps, "https://other.example.com/x", false)).underlines).toBe("off");
    // A host written with a trailing dot is the same site.
    expect((await pageInfo(deps, "https://blog.example.com./x", false)).underlines).toBe("on");
  });

  it("say nothing in the PDF reader, whose hints do not depend on the PDF's site, and do not open the window from it", async () => {
    const { deps, opened } = setup();
    expect((await pageInfo(deps, "https://blog.example.com/paper.pdf", false, true)).underlines).toBeNull();
    const reader = { url: "https://blog.example.com/paper.pdf", tab: { id: 3 }, reader: true };
    expect(await handleRequest(deps, { type: "open-site-access" }, reader)).toEqual({ ok: false });
    expect(opened).toEqual([]);
  });

  it("say nothing in a private window, on a disabled site, or on a page that is not a web page", async () => {
    const { deps } = setup({ sites: [{ pattern: "off.example.com", disabled: true }] });
    expect((await pageInfo(deps, "https://arxiv.org/abs/2", true)).underlines).toBeNull();
    expect((await pageInfo(deps, "https://off.example.com/x", false)).underlines).toBeNull();
    expect((await pageInfo(deps, "file:///Users/me/notes.html", false)).underlines).toBeNull();
  });

  it("open the window for the sender's own site, and refuse a private window, a disabled site or another kind of page", async () => {
    const { deps, opened } = setup({ sites: [{ pattern: "off.example.com", disabled: true }] });
    expect(await handleRequest(deps, { type: "open-site-access" }, blog)).toEqual({ ok: true });
    expect(opened).toEqual([{ site: "blog.example.com", tabId: 7 }]);
    expect(await handleRequest(deps, { type: "open-site-access" }, { ...blog, tab: { id: 7, incognito: true } })).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "open-site-access" }, { url: "https://off.example.com/a", tab: { id: 8 } })).toEqual({
      ok: false,
    });
    expect(await handleRequest(deps, { type: "open-site-access" }, { url: "file:///x.html", tab: { id: 9 } })).toEqual({ ok: false });
    expect(opened).toHaveLength(1);
  });

  it("turn the site on as a rule of its own, keep its other settings, and tell its open pages", async () => {
    const { deps, saved, calls, notified } = setup({ sites: [{ pattern: "github.com", sensitive: true }] });
    expect(await handleRequest(deps, { type: "enable-site", site: "github.com" }, {})).toEqual({ ok: true });
    expect(saved[0]!.sites).toEqual([{ pattern: "github.com", sensitive: true, autoScan: true }]);
    expect(calls.sync).toBe(1);
    expect(notified).toEqual(["github.com"]);
    expect(await handleRequest(deps, { type: "enable-site", site: "Blog.Example.com" }, {})).toEqual({ ok: true });
    expect(saved[1]!.sites).toContainEqual({ pattern: "blog.example.com", autoScan: true });
    expect(notified).toEqual(["github.com", "blog.example.com"]);
  });

  it("refuse a site disabled while the window was open, and anything but a site name", async () => {
    const { deps, saved } = setup({ sites: [{ pattern: "example.org", disabled: true }] });
    expect(await handleRequest(deps, { type: "enable-site", site: "example.org" }, {})).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "enable-site", site: "docs.example.org" }, {})).toEqual({ ok: false });
    for (const site of ["https://example.com/docs", "", "not a site", 42 as unknown as string])
      expect(await handleRequest(deps, { type: "enable-site", site }, {})).toEqual({ ok: false });
    expect(saved).toEqual([]);
  });
});

describe("reunions", () => {
  const hit = { key: "LoRA", start: 0, end: 4, text: "LoRA" };

  it("returns cards for known concepts", async () => {
    const { deps } = setup();
    const r = (await handleRequest(deps, { type: "reunions", sourceId: "arxiv:2", hits: [hit] }, page)) as { cards: unknown[] };
    expect(r.cards).toHaveLength(1);
  });

  it("returns nothing in a private window, on a disabled site, or for malformed hits", async () => {
    const { deps } = setup({ sites: [{ pattern: "arxiv.org", disabled: true }] });
    const msg: Request = { type: "reunions", sourceId: "arxiv:2", hits: [hit] };
    expect(await handleRequest(deps, msg, page)).toEqual({ cards: [] });
    const open = setup();
    expect(await handleRequest(open.deps, msg, priv)).toEqual({ cards: [] });
    expect(await handleRequest(open.deps, { ...msg, hits: [{ key: 1 }, null, "x"] as never }, page)).toEqual({ cards: [] });
    expect(await handleRequest(open.deps, { ...msg, hits: "nope" as never }, page)).toEqual({ cards: [] });
  });
});

describe("writes", () => {
  it("records an action, mute and sensitivity mark for a normal window", async () => {
    const { deps, written, encounterId, conceptId } = setup();
    expect(await handleRequest(deps, { type: "action", encounterId, action: "marked_understood" }, page)).toEqual({ ok: true });
    expect(await handleRequest(deps, { type: "mute", conceptId }, page)).toEqual({ ok: true });
    expect(await handleRequest(deps, { type: "mark-sensitive", source: sourceFor("arxiv:1") }, page)).toEqual({ ok: true });
    expect(written.map((e) => e.type)).toEqual(["encounter.action", "concept.muted", "source.seen"]);
    expect(written[2]!.payload).toMatchObject({ source_id: "arxiv:1", sensitivity: "sensitive" });
  });

  it("records the reunions shown on a page once a day for each term, and none in a private window or on a disabled site", async () => {
    const { deps, written, conceptId, w } = setup();
    const other = w.concept("QLoRA");
    // QLoRA was already shown on this paper today, under another id of it; LoRA only two days ago.
    w.source("arxiv:2", "normal", "T", { arxiv: "2", doi: "10.1/two" });
    w.setTime(NOW + DAY);
    w.events.push(w.f.make("reunion.shown", { concept_id: other, source_id: "doi:10.1/two" }));
    w.setTime(NOW - DAY);
    w.events.push(w.f.make("reunion.shown", { concept_id: conceptId, source_id: "arxiv:2" }));
    const msg: Request = { type: "reunions-shown", conceptIds: [conceptId, other, conceptId, "nope"], sourceId: "arxiv:2" };
    expect(await handleRequest(deps, msg, page)).toEqual({ ok: true });
    expect(written.map((e) => [e.type, e.payload])).toEqual([["reunion.shown", { concept_id: conceptId, source_id: "arxiv:2" }]]);

    for (const [d, sender] of [
      [setup().deps, priv],
      [setup({ sites: [{ pattern: "arxiv.org", disabled: true }] }).deps, page],
    ] as const)
      expect(await handleRequest(d, msg, sender)).toEqual({ ok: false });
    expect(await handleRequest(deps, { ...msg, sourceId: "" }, page)).toEqual({ ok: false });
    expect(await handleRequest(deps, { ...msg, conceptIds: "x" as never }, page)).toEqual({ ok: false });
  });

  it("records that a term means something else on a page, and refuses an empty page or a private window", async () => {
    const { deps, written, conceptId } = setup();
    expect(await handleRequest(deps, { type: "dismiss-reunion", conceptId, sourceId: "arxiv:9" }, page)).toEqual({ ok: true });
    expect(written.map((e) => e.type)).toEqual(["reunion.dismissed"]);
    expect(written[0]!.payload).toMatchObject({ concept_id: conceptId, source_id: "arxiv:9" });
    expect(await handleRequest(deps, { type: "dismiss-reunion", conceptId, sourceId: "" }, page)).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "dismiss-reunion", conceptId: "nope", sourceId: "arxiv:9" }, page)).toEqual({ ok: false });
    expect(
      await handleRequest(deps, { type: "dismiss-reunion", conceptId, sourceId: "arxiv:9" }, {
        ...page,
        tab: { incognito: true },
      } as never),
    ).toEqual({
      ok: false,
    });
    expect(written).toHaveLength(1);
  });

  it("lets the reader mark a sensitive source normal again, and says so in the event", async () => {
    const { deps, written, w } = setup();
    w.source("secret", "sensitive", "Secret doc");
    expect(await handleRequest(deps, { type: "mark-normal", sourceId: "arxiv:1" }, { id: "x" })).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "mark-normal", sourceId: "secret" }, { id: "x" })).toEqual({ ok: true });
    expect(written[0]!.payload).toMatchObject({ source_id: "secret", title: "Secret doc", sensitivity: "normal", by_user: true });
  });

  it("imports only valid events", async () => {
    const { deps, imported, w, written, calls } = setup();
    const good = w.events[0]!;
    const r = await handleRequest(deps, { type: "import-events", events: [good, { nonsense: true } as never] }, { id: "x" });
    expect(r).toEqual({ ok: true, added: 1 });
    expect(imported).toEqual([good]);
    expect(written).toEqual([]);
    // A deletion that came with the backup erases what it deleted here, and the other way round.
    expect(calls.compact).toBe(1);
    expect(await handleRequest(deps, { type: "import-events", events: "x" as never }, { id: "x" })).toEqual({ ok: false });
  });

  it("records well-formed Zotero terms and ignores the rest", async () => {
    const { deps, written, conceptId } = setup();
    const paper = { sourceId: "arxiv:2106.09685", ids: { arxiv: "2106.09685" }, title: "LoRA", sensitive: false };
    const good = { annotationKey: "ANNLORA1", term: "LoRA", paper };
    const bad = [
      { ...good, term: "" },
      { ...good, paper: { ...paper, sourceId: "url:https://example.com/" } },
      { ...good, paper: { ...paper, ids: { url: 7 } } },
      null,
    ];
    expect(await handleRequest(deps, { type: "import-zotero", terms: [good, ...bad] as never }, { id: "x" })).toEqual({
      ok: true,
      added: 1,
    });
    // LoRA is already a concept here: the highlight is recorded on it.
    expect(written.map((e) => e.type)).toEqual(["source.seen", "encounter.created"]);
    expect(written[1]!.payload).toMatchObject({ concept_id: conceptId, selection: "LoRA", explanation: { text: "", model: "zotero" } });
    expect(await handleRequest(deps, { type: "import-zotero", terms: bad as never }, { id: "x" })).toEqual({ ok: false });
  });

  it("passes a look-up to explain on, and nothing else", async () => {
    const { deps, explained, encounterId } = setup();
    const extensionPage = { url: "chrome-extension://abc/library.html" };
    expect(await handleRequest(deps, { type: "explain-imported", encounterId }, extensionPage)).toEqual({ ok: true });
    expect(await handleRequest(deps, { type: "explain-imported", encounterId: 7 as never }, extensionPage)).toEqual({
      ok: false,
      code: "internal",
    });
    expect(explained).toEqual([encounterId]);
  });

  it("refuses every write from a private window", async () => {
    const { deps, written, encounterId, conceptId } = setup();
    expect(await handleRequest(deps, { type: "action", encounterId, action: "marked_understood" }, priv)).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "mute", conceptId }, priv)).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "mark-sensitive", source: sourceFor("arxiv:1") }, priv)).toEqual({ ok: false });
    expect(written).toEqual([]);
  });

  it("refuses actions that a reader cannot take or that name unknown records", async () => {
    const { deps, written, encounterId } = setup();
    expect(await handleRequest(deps, { type: "action", encounterId, action: "followed_up" as never }, page)).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "action", encounterId: "missing", action: "marked_confused" }, page)).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "mute", conceptId: "missing" }, page)).toEqual({ ok: false });
    expect(written).toEqual([]);
  });
});

describe("page-only requests", () => {
  const extensionPage = { url: "chrome-extension://abc/library.html" };

  it("deletes an encounter and compacts", async () => {
    const { deps, written, calls, encounterId } = setup();
    expect(await handleRequest(deps, { type: "delete-encounter", encounterId }, extensionPage)).toEqual({ ok: true });
    expect(written.map((e) => e.type)).toEqual(["encounter.deleted"]);
    expect(calls.compact).toBe(1);
    expect(await handleRequest(deps, { type: "delete-encounter", encounterId: "missing" }, extensionPage)).toEqual({ ok: false });
  });

  it("records a review answer on the latest encounter with an explanation, not on one imported from Zotero", async () => {
    const { deps, written, conceptId, encounterId, w } = setup();
    const paper = { sourceId: "arxiv:2106.09685", ids: { arxiv: "2106.09685" }, title: "LoRA", sensitive: false };
    await handleRequest(deps, { type: "import-zotero", terms: [{ annotationKey: "A", term: "LoRA", paper }] }, extensionPage);
    // The import is now the concept's latest encounter.
    w.events.push(...written.splice(0));
    expect(w.state().encountersByConcept.get(conceptId)!.at(-1)).not.toBe(encounterId);
    expect(await handleRequest(deps, { type: "review-answer", conceptId, action: "review_good" }, extensionPage)).toEqual({ ok: true });
    expect(written[0]!.payload).toMatchObject({ encounter_id: encounterId, action: "review_good" });
  });

  it("records a review answer on the concept's latest encounter", async () => {
    const { deps, written, conceptId } = setup();
    expect(await handleRequest(deps, { type: "review-answer", conceptId, action: "review_good" }, extensionPage)).toEqual({ ok: true });
    expect(written.map((e) => [e.type, (e.payload as { action?: string }).action])).toEqual([["encounter.action", "review_good"]]);
  });

  it("does not take the older marks as review answers", async () => {
    const { deps, written, conceptId } = setup();
    for (const action of ["marked_understood", "marked_confused", "reunion_recalled"] as const) {
      expect(await handleRequest(deps, { type: "review-answer", conceptId, action: action as never }, extensionPage)).toEqual({
        ok: false,
      });
    }
    expect(written).toEqual([]);
  });

  it("records the four review grades", async () => {
    const { deps, written, conceptId } = setup();
    for (const action of ["review_again", "review_hard", "review_good", "review_easy"] as const) {
      expect(await handleRequest(deps, { type: "review-answer", conceptId, action }, extensionPage)).toEqual({ ok: true });
    }
    expect(written.map((e) => (e.payload as { action?: string }).action)).toEqual([
      "review_again",
      "review_hard",
      "review_good",
      "review_easy",
    ]);
  });

  it("passes a typed answer to the model check, trimmed and cut to a safe length", async () => {
    const { deps, checked, conceptId } = setup();
    const r = await handleRequest(deps, { type: "check-answer", conceptId, answer: `  ${"a".repeat(3000)}  ` }, extensionPage);
    expect(r).toMatchObject({ ok: true, verdict: "partial", suggested: 2 });
    expect(checked).toHaveLength(1);
    expect(checked[0]!.answer).toHaveLength(2000);
    expect(checked[0]!.conceptId).toBe(conceptId);
  });

  it("does not call the model for an empty answer", async () => {
    const { deps, checked, conceptId } = setup();
    expect(await handleRequest(deps, { type: "check-answer", conceptId, answer: "   " }, extensionPage)).toEqual({
      ok: false,
      code: "internal",
    });
    expect(await handleRequest(deps, { type: "check-answer", conceptId, answer: 5 as never }, extensionPage)).toEqual({
      ok: false,
      code: "internal",
    });
    expect(checked).toEqual([]);
  });

  it("asks which model a scan would use without passing any page text", async () => {
    const { deps } = setup();
    const seen: unknown[] = [];
    deps.previewPlan = async (r) => {
      seen.push(r);
      return { ok: true, model: "Ollama", remote: false };
    };
    expect(
      await handleRequest(
        deps,
        { type: "preview-plan", sourceId: "arxiv:1" },
        { url: "https://arxiv.org/abs/2", tab: { id: 1, incognito: false } },
      ),
    ).toEqual({
      ok: true,
      model: "Ollama",
      remote: false,
    });
    expect(seen).toEqual([{ url: "https://arxiv.org/abs/2", sourceId: "arxiv:1" }]);
  });

  it("passes the page text of a scan on, cut to a safe length, and refuses an empty page", async () => {
    const seen: { text: string; incognito: boolean }[] = [];
    const { deps } = setup();
    deps.previewTerms = async (r) => {
      seen.push({ text: r.text, incognito: r.incognito });
      return { ok: true, terms: [], model: "m", remote: false };
    };
    const scan = (text: string, sender: SenderInfo = extensionPage) =>
      handleRequest(deps, { type: "preview-terms", sourceId: "arxiv:1", title: "T", text }, sender);
    expect(await scan("   ")).toEqual({ ok: false, code: "internal" });
    expect(seen).toEqual([]);
    await scan("x".repeat(50_000));
    expect(seen[0]!.text).toHaveLength(16_000);
    await scan("hello", { ...extensionPage, tab: { id: 1, incognito: true } });
    expect(seen[1]!.incognito).toBe(true);
  });

  it("never reads the records for a preview from a private window", async () => {
    const { deps, conceptId } = setup();
    const asked: (string | null)[] = [];
    deps.previewExplain = async (r) => {
      asked.push(r.conceptId);
      return { ok: true, explanation: "x", stored: false };
    };
    const ask = (sender: SenderInfo = extensionPage) =>
      handleRequest(deps, { type: "preview-explain", sourceId: "arxiv:1", title: "T", term: " LoRA ", conceptId, context: "" }, sender);
    await ask();
    await ask({ ...extensionPage, tab: { id: 1, incognito: true } });
    expect(asked).toEqual([conceptId, null]);
    expect(
      await handleRequest(
        deps,
        { type: "preview-explain", sourceId: "a", title: "", term: "  ", conceptId: null, context: "" },
        extensionPage,
      ),
    ).toEqual({
      ok: false,
      code: "internal",
    });
  });

  it("refuses a review answer for an unknown concept or an action it cannot take", async () => {
    const { deps, written, conceptId } = setup();
    expect(await handleRequest(deps, { type: "review-answer", conceptId: "missing", action: "review_good" }, extensionPage)).toEqual({
      ok: false,
    });
    expect(await handleRequest(deps, { type: "review-answer", conceptId, action: "followed_up" as never }, extensionPage)).toEqual({
      ok: false,
    });
    expect(written).toEqual([]);
  });

  describe("corrections", () => {
    it("merges one concept into another through their representatives", async () => {
      const { deps, written, conceptId, w } = setup();
      const other = w.concept("Low-Rank Adaptation Method");
      w.encounter(other, "arxiv:1");
      expect(await handleRequest(deps, { type: "merge-concepts", fromId: other, intoId: conceptId }, extensionPage)).toEqual({ ok: true });
      expect(written.map((e) => [e.type, e.payload])).toEqual([["concept.merged", { from: other, into: conceptId }]]);
    });

    it("refuses to merge a concept with itself or an unknown one", async () => {
      const { deps, written, conceptId } = setup();
      expect(await handleRequest(deps, { type: "merge-concepts", fromId: conceptId, intoId: conceptId }, extensionPage)).toEqual({
        ok: false,
      });
      expect(await handleRequest(deps, { type: "merge-concepts", fromId: "missing", intoId: conceptId }, extensionPage)).toEqual({
        ok: false,
      });
      expect(written).toEqual([]);
    });

    it("adds a trimmed alias once", async () => {
      const { deps, written, conceptId } = setup();
      expect(await handleRequest(deps, { type: "add-alias", conceptId, alias: "  Low-rank adapters " }, extensionPage)).toEqual({
        ok: true,
      });
      expect(written.map((e) => [e.type, e.payload])).toEqual([
        ["concept.alias_added", { concept_id: conceptId, alias: "Low-rank adapters" }],
      ]);
      expect(await handleRequest(deps, { type: "add-alias", conceptId, alias: " LoRA " }, extensionPage)).toEqual({ ok: true });
      expect(written).toHaveLength(1);
    });

    it("refuses an alias that would merge the concept with another one", async () => {
      const { deps, written, conceptId, w } = setup();
      const other = w.concept("Matrix rank");
      w.encounter(other, "arxiv:1");
      expect(await handleRequest(deps, { type: "add-alias", conceptId, alias: "matrix  RANK" }, extensionPage)).toEqual({
        ok: false,
        collides: true,
      });
      const llm = w.concept("LLM");
      w.encounter(llm, "arxiv:1");
      expect(await handleRequest(deps, { type: "add-alias", conceptId, alias: "Large Language Model" }, extensionPage)).toEqual({
        ok: false,
        collides: true,
      });
      expect(written).toEqual([]);
    });

    it("refuses an empty, oversized or unknown alias", async () => {
      const { deps, written, conceptId } = setup();
      expect(await handleRequest(deps, { type: "add-alias", conceptId, alias: "   " }, extensionPage)).toEqual({ ok: false });
      expect(await handleRequest(deps, { type: "add-alias", conceptId, alias: "x".repeat(500) }, extensionPage)).toEqual({ ok: false });
      expect(await handleRequest(deps, { type: "add-alias", conceptId: "missing", alias: "ok" }, extensionPage)).toEqual({ ok: false });
      expect(written).toEqual([]);
    });

    it("accepts or rejects a suggested name, and refuses one that was not suggested", async () => {
      const { deps, written, conceptId, w } = setup();
      const enc = w.encounter(conceptId, "arxiv:2");
      const propose = (alias: string) =>
        w.events.push(
          w.f.make("concept.alias_proposed", {
            concept_id: conceptId,
            alias,
            language: "zh",
            source: "llm_explain",
            evidence: { encounter_id: enc },
          }),
        );
      propose("低秩适配");
      propose("洛拉");
      expect(await handleRequest(deps, { type: "resolve-alias", conceptId, alias: "低秩适配", accept: true }, extensionPage)).toEqual({
        ok: true,
      });
      expect(written.map((e) => [e.type, e.payload])).toEqual([["concept.alias_confirmed", { concept_id: conceptId, alias: "低秩适配" }]]);
      expect(await handleRequest(deps, { type: "resolve-alias", conceptId, alias: "洛拉", accept: false }, extensionPage)).toEqual({
        ok: true,
      });
      expect(written.at(-1)?.type).toBe("concept.alias_rejected");
      expect(await handleRequest(deps, { type: "resolve-alias", conceptId, alias: "never offered", accept: true }, extensionPage)).toEqual({
        ok: false,
      });
    });

    it("will not accept a suggested name that belongs to another concept", async () => {
      const { deps, written, conceptId, w } = setup();
      const other = w.concept("矩阵的秩");
      w.encounter(other, "arxiv:1");
      const enc = w.encounter(conceptId, "arxiv:2");
      w.events.push(
        w.f.make("concept.alias_proposed", {
          concept_id: conceptId,
          alias: "矩阵的秩",
          language: "zh",
          source: "llm_explain",
          evidence: { encounter_id: enc },
        }),
      );
      expect(await handleRequest(deps, { type: "resolve-alias", conceptId, alias: "矩阵的秩", accept: true }, extensionPage)).toEqual({
        ok: false,
        collides: true,
      });
      expect(written).toEqual([]);
    });

    it("rejects a relation that exists and refuses one that does not", async () => {
      const { deps, written, conceptId, w } = setup();
      const other = w.concept("Matrix rank");
      w.encounter(other, "arxiv:1");
      w.events.push(
        w.f.make("edge.proposed", {
          from: conceptId,
          to: other,
          rel: "prerequisite",
          source: "llm_explain",
          confidence: 0.9,
          evidence: {},
        }),
      );
      const id = edgeId(conceptId, "prerequisite", other);
      expect(await handleRequest(deps, { type: "reject-edge", edgeId: id }, extensionPage)).toEqual({ ok: true });
      expect(written.map((e) => [e.type, e.payload])).toEqual([["edge.rejected", { edge_id: id }]]);
      expect(await handleRequest(deps, { type: "reject-edge", edgeId: "nope" }, extensionPage)).toEqual({ ok: false });
      expect(await handleRequest(deps, { type: "confirm-edge", edgeId: id }, extensionPage)).toEqual({ ok: true });
      expect(written.at(-1)).toMatchObject({ type: "edge.confirmed", payload: { edge_id: id } });
      expect(await handleRequest(deps, { type: "confirm-edge", edgeId: "nope" }, extensionPage)).toEqual({ ok: false });
      expect(written).toHaveLength(2);
    });

    it("mutes and unmutes a concept", async () => {
      const { deps, written, conceptId } = setup();
      expect(await handleRequest(deps, { type: "set-muted", conceptId, muted: true }, extensionPage)).toEqual({ ok: true });
      expect(await handleRequest(deps, { type: "set-muted", conceptId, muted: false }, extensionPage)).toEqual({ ok: true });
      expect(await handleRequest(deps, { type: "set-muted", conceptId: "missing", muted: true }, extensionPage)).toEqual({ ok: false });
      expect(written.map((e) => e.type)).toEqual(["concept.muted", "concept.unmuted"]);
    });
  });

  it("reports a failed backup with its message", async () => {
    const { deps } = setup();
    deps.runBackup = async () => {
      throw new Error("disk full");
    };
    expect(await handleRequest(deps, { type: "backup-now" }, extensionPage)).toEqual({ ok: false, error: "disk full" });
  });

  it("re-registers content scripts when settings change", async () => {
    const { deps, calls } = setup();
    expect(await handleRequest(deps, { type: "settings-changed" }, extensionPage)).toEqual({ ok: true });
    expect(calls.sync).toBe(1);
  });
});

describe("the reader's answer about a page that looks private", () => {
  const github = { url: "https://github.com/acme/secret", tab: { id: 1, incognito: false } };
  const githubPrivate = { url: "https://github.com/acme/secret", tab: { id: 1, incognito: true } };

  it("records that the reader chose to send it, as their own decision", async () => {
    const { deps, written } = setup();
    expect(await handleRequest(deps, { type: "choose-normal", source: sourceFor("github:acme/secret") }, github)).toEqual({ ok: true });
    expect(written[0]!.payload).toMatchObject({ source_id: "github:acme/secret", sensitivity: "normal", by_user: true });
  });

  it("will not make a sensitive source normal this way, nor write from a private window", async () => {
    const { deps, written, w } = setup();
    w.source("github:acme/secret", "sensitive", "t", {}, true);
    expect(await handleRequest(deps, { type: "choose-normal", source: sourceFor("github:acme/secret") }, github)).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "choose-normal", source: sourceFor("github:acme/secret#4") }, github)).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "choose-normal", source: sourceFor("other") }, githubPrivate)).toEqual({ ok: false });
    expect(written).toEqual([]);
  });

  it("remembers the answer for the whole site as a rule", async () => {
    const { deps, saved } = setup({ sites: [{ pattern: "github.com", autoScan: true }] });
    expect(await handleRequest(deps, { type: "remember-site", sensitive: true }, github)).toEqual({ ok: true });
    expect(saved[0]!.sites).toEqual([{ pattern: "github.com", autoScan: true, sensitive: true }]);
    expect(await handleRequest(deps, { type: "remember-site", sensitive: false }, github)).toEqual({ ok: true });
    expect(saved[1]!.sites).toEqual([{ pattern: "github.com", autoScan: true, sensitive: false }]);
  });

  it("adds a rule when the site has none, and refuses a private window or a page that is not a website", async () => {
    const { deps, saved } = setup();
    expect(await handleRequest(deps, { type: "remember-site", sensitive: true }, github)).toEqual({ ok: true });
    expect(saved[0]!.sites).toEqual([{ pattern: "github.com", sensitive: true }]);
    expect(await handleRequest(deps, { type: "remember-site", sensitive: true }, githubPrivate)).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "remember-site", sensitive: true }, { url: "chrome-extension://abc/x.html" })).toEqual({
      ok: false,
    });
    expect(saved).toHaveLength(1);
  });

  it("passes what the page suggests and the reader chose on to the preview, and drops anything else", async () => {
    const { deps, previewed } = setup();
    await handleRequest(deps, { type: "preview-plan", sourceId: "s", privacy: "likely-private", choice: "local" }, page);
    await handleRequest(deps, { type: "preview-plan", sourceId: "s", privacy: "bogus" as never, choice: "x" as never }, page);
    expect(previewed[0]).toMatchObject({ privacy: "likely-private", choice: "local" });
    expect(previewed[1]).not.toHaveProperty("privacy");
    expect(previewed[1]).not.toHaveProperty("choice");
  });
});

describe("unmarking a source that is sensitive only because of its repository", () => {
  const github = { url: "https://github.com/acme/secret/issues/4", tab: { id: 1, incognito: false } };

  it("records the reader's word on that one source, even if it was never recorded", async () => {
    const { deps, written, w } = setup();
    w.source("github:acme/secret", "sensitive", "Repo", {}, true);
    const source = sourceFor("github:acme/secret#4");
    expect(await handleRequest(deps, { type: "mark-normal", sourceId: source.source_id, source }, github)).toEqual({ ok: true });
    expect(written[0]!.payload).toMatchObject({ source_id: "github:acme/secret#4", sensitivity: "normal", by_user: true });
  });

  it("still refuses a source nothing makes sensitive", async () => {
    const { deps, written } = setup();
    const source = sourceFor("github:acme/open#4");
    expect(await handleRequest(deps, { type: "mark-normal", sourceId: source.source_id, source }, github)).toEqual({ ok: false });
    expect(written).toEqual([]);
  });
});

describe("source-status", () => {
  const github = { url: "https://github.com/acme/secret", tab: { id: 1, incognito: false } };
  const status = async (deps: RequestDeps, o: object, from = github) =>
    handleRequest(deps, { type: "source-status", sourceId: "github:acme/secret", ...o } as Request, from);

  it("says whether the page is sensitive, would be asked about, or is fine", async () => {
    const { deps, w } = setup();
    expect(await status(deps, {})).toEqual({ status: "normal" });
    expect(await status(deps, { privacy: "likely-private" })).toEqual({ status: "ask" });
    expect(await status(deps, { privacy: "likely-private", choice: "anyway" })).toEqual({ status: "normal" });
    w.source("github:acme/secret", "sensitive", "t", {}, true);
    expect(await status(deps, { privacy: "likely-public" })).toEqual({ status: "sensitive" });
  });

  it("follows a site rule", async () => {
    const { deps } = setup({ sites: [{ pattern: "github.com", sensitive: true }] });
    expect(await status(deps, {})).toEqual({ status: "sensitive", byRule: true });
  });
});

describe("unmarking and the lock", () => {
  const github = { url: "https://github.com/acme/secret", tab: { id: 1, incognito: false } };
  const inPrivate = { url: "https://github.com/acme/secret", tab: { id: 1, incognito: true } };

  it("never writes from a private window", async () => {
    const { deps, written, w } = setup();
    w.source("github:acme/secret", "sensitive", "Repo", {}, true);
    const source = sourceFor("github:acme/secret");
    expect(await handleRequest(deps, { type: "mark-normal", sourceId: source.source_id, source }, inPrivate)).toEqual({ ok: false });
    expect(written).toEqual([]);
  });

  it("says when a site rule is what makes a page sensitive, since the lock cannot undo that", async () => {
    const { deps } = setup({ sites: [{ pattern: "github.com", sensitive: true }] });
    expect(await handleRequest(deps, { type: "source-status", sourceId: "github:acme/secret" }, github)).toEqual({
      status: "sensitive",
      byRule: true,
    });
  });

  it("does not say so for a source the reader marked", async () => {
    const { deps, w } = setup();
    w.source("github:acme/secret", "sensitive", "Repo", {}, true);
    expect(await handleRequest(deps, { type: "source-status", sourceId: "github:acme/secret" }, github)).toEqual({ status: "sensitive" });
  });
});

describe("remembering a site from two tabs at once", () => {
  it("keeps both rules", async () => {
    const { deps } = setup();
    let current = withDefaults({});
    deps.loadSettings = async () => current;
    deps.saveSettings = async (s) => {
      await new Promise((r) => setTimeout(r, 5));
      current = s;
    };
    await Promise.all([
      handleRequest(deps, { type: "remember-site", sensitive: true }, { url: "https://a.example.com/", tab: { id: 1 } }),
      handleRequest(deps, { type: "remember-site", sensitive: false }, { url: "https://b.example.org./", tab: { id: 2 } }),
    ]);
    expect(current.sites).toEqual([
      { pattern: "a.example.com", sensitive: true },
      { pattern: "b.example.org", sensitive: false },
    ]);
  });
});

describe("marking a paper normal under its other id", () => {
  it("makes the paper normal under both ids", async () => {
    const { deps, w, written } = setup();
    const ids = { arxiv: "2401.00001", doi: "10.48550/arxiv.2401.00001" };
    w.source("arxiv:2401.00001", "sensitive", "P", ids, true);
    w.source("doi:10.48550/arxiv.2401.00001", "normal", "P", ids);
    expect(await handleRequest(deps, { type: "mark-normal", sourceId: "doi:10.48550/arxiv.2401.00001" }, page)).toEqual({ ok: true });
    const state = replay([...w.events, ...written]);
    expect(isSensitiveSource(state, "doi:10.48550/arxiv.2401.00001")).toBe(false);
    expect(isSensitiveSource(state, "arxiv:2401.00001")).toBe(false);
  });
});

describe("agreeing to contribute to the data commons", () => {
  it("records the scope for every paper, or for one openly licensed paper", async () => {
    const { deps, w, written } = setup();
    w.events.push(
      w.f.make("source.seen", { source_id: "arxiv:9", ids: { arxiv: "9" }, title: "Open", license: "cc-by-4.0", sensitivity: "normal" }),
    );
    expect(await handleRequest(deps, { type: "record-consent", scope: "all_public_sources", target: null }, page)).toEqual({ ok: true });
    expect(await handleRequest(deps, { type: "record-consent", scope: "this_source", target: "arxiv:9" }, page)).toEqual({ ok: true });
    expect(written.map((e) => e.payload)).toEqual([
      { scope: "all_public_sources", target: null },
      { scope: "this_source", target: "arxiv:9" },
    ]);
  });

  it("refuses a paper that may not be contributed, or a scope it does not know", async () => {
    const { deps, written } = setup();
    expect(await handleRequest(deps, { type: "record-consent", scope: "this_source", target: "arxiv:1" }, page)).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "record-consent", scope: "everything" as never, target: null }, page)).toEqual({ ok: false });
    expect(await handleRequest(deps, { type: "record-consent", scope: "all_public_sources", target: "x" }, page)).toEqual({ ok: false });
    expect(written).toEqual([]);
  });
});

describe("splitting a concept", () => {
  const extensionPage = { url: "chrome-extension://abc/library.html" };
  it("moves a look-up and a name to a new concept and answers with its id", async () => {
    const { deps, w, written, conceptId, encounterId } = setup();
    w.events.push(w.f.make("concept.alias_added", { concept_id: conceptId, alias: "Prompt tuning" }));
    const r = await handleRequest(
      deps,
      { type: "split-concept", conceptId, encounterIds: [encounterId], names: ["Prompt tuning"], newName: "Prompt tuning" },
      extensionPage,
    );
    expect(r).toMatchObject({ ok: true });
    const state = replay([...w.events, ...written]);
    const moved = (r as { conceptId: string }).conceptId;
    expect(state.encounters.get(encounterId)!.conceptId).toBe(moved);
    expect(state.concepts.get(conceptId)!.names).toEqual(["LoRA"]);
  });

  it("says when the two would join again, and refuses what does not fit", async () => {
    const { deps, written, conceptId, encounterId } = setup();
    expect(
      await handleRequest(
        deps,
        { type: "split-concept", conceptId, encounterIds: [encounterId], names: [], newName: "LoRA" },
        extensionPage,
      ),
    ).toEqual({ ok: false, rejoins: true });
    expect(
      await handleRequest(deps, { type: "split-concept", conceptId, encounterIds: ["nope"], names: [], newName: "X" }, extensionPage),
    ).toEqual({ ok: false });
    expect(written).toEqual([]);
  });
});

describe("figure-capture", () => {
  const box = { x: 10, y: 20, width: 300, height: 200 };

  it("reads the box of a page's own tab", async () => {
    const { deps, captured } = setup();
    expect(await handleRequest(deps, { type: "figure-capture", box, dpr: 2 }, page)).toMatchObject({ ok: true });
    expect(captured).toEqual([{ tabId: 1, box, dpr: 2 }]);
  });

  it("refuses the reader, a disabled site and a box that is not one", async () => {
    const { deps, captured } = setup({ sites: [{ pattern: "off.example.com", disabled: true }] });
    const failed = { ok: false, code: "ocr_failed" };
    expect(await handleRequest(deps, { type: "figure-capture", box, dpr: 1 }, { ...page, reader: true })).toEqual(failed);
    expect(await handleRequest(deps, { type: "figure-capture", box, dpr: 1 }, { ...page, url: "https://off.example.com/x" })).toEqual(
      failed,
    );
    expect(await handleRequest(deps, { type: "figure-capture", box: { ...box, width: 0 }, dpr: 1 }, page)).toEqual(failed);
    expect(await handleRequest(deps, { type: "figure-capture", box: { ...box, x: Number.NaN }, dpr: 1 }, page)).toEqual(failed);
    expect(await handleRequest(deps, { type: "figure-capture", box, dpr: "2" as unknown as number }, page)).toEqual(failed);
    expect(await handleRequest(deps, { type: "figure-capture", box, dpr: 1 }, { url: page.url })).toEqual(failed);
    expect(captured).toEqual([]);
  });
});
