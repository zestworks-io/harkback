import { chromium, expect, test as base, type BrowserContext, type Page, type Worker } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startStubServer, type StubServer } from "./stub-server";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extensionPath = [".output/chrome-mv3-e2e", ".output/chrome-mv3"]
  .map((p) => path.join(root, p))
  .find((p) => existsSync(path.join(p, "manifest.json")));

/** The subset of chrome.* used inside sw.evaluate callbacks (they run in the service worker). */
export interface ChromeApi {
  storage: { local: { set(items: Record<string, unknown>): Promise<void>; get(key: string): Promise<Record<string, unknown>> } };
  alarms: { get(name: string): Promise<unknown>; create(name: string, info: { when: number }): Promise<void> };
  tabs: { query(q: Record<string, unknown>): Promise<{ id?: number }[]>; sendMessage(id: number, m: unknown): Promise<unknown> };
  downloads: { search(query: Record<string, unknown>): Promise<{ filename: string; state: string }[]> };
  scripting: { getRegisteredContentScripts(): Promise<{ matches?: string[] }[]> };
}

function fixture(name: string): string {
  return readFileSync(path.join(root, "fixtures", name), "utf8");
}

export const test = base.extend<{ stub: StubServer; context: BrowserContext; sw: Worker; extensionId: string }>({
  stub: async ({}, use) => {
    const stub = await startStubServer();
    await use(stub);
    await stub.close();
  },
  context: async ({}, use) => {
    if (!extensionPath) throw new Error("Build first: pnpm --filter @harkback/extension build:e2e");
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
    });
    await context.route("https://arxiv.org/**", (route) => {
      const id = /\/(?:html|abs)\/(\d{4}\.\d{4,5})/.exec(route.request().url())?.[1];
      const file = id ? `arxiv-${id}.html` : null;
      if (file && existsSync(path.join(root, "fixtures", file))) {
        return route.fulfill({ contentType: "text/html; charset=utf-8", body: fixture(file) });
      }
      return route.fulfill({ status: 404, body: "not found" });
    });
    await context.route("https://blog.example.com/**", (route) =>
      route.fulfill({ contentType: "text/html; charset=utf-8", body: fixture("blog.html") }),
    );
    const page = (file: string) => (route: { fulfill(o: { contentType: string; body: string }): Promise<void> }) =>
      route.fulfill({ contentType: "text/html; charset=utf-8", body: fixture(file) });
    const pathOf = (route: { request(): { url(): string } }) => new URL(route.request().url()).pathname;
    await context.route("https://github.com/**", (route) =>
      page(/^\/acme\/secret(\/|$)/.test(pathOf(route)) ? "github/private.html" : "github/public.html")(route),
    );
    await context.route(/^https:\/\/(www\.notion\.so|[\w-]+\.notion\.site)\//, (route) => page("notion/page.html")(route));
    // The published and mobile views are written as HTML; every other view of a document is the editor.
    await context.route("https://docs.google.com/**", (route) =>
      page(/\/(pub|mobilebasic)\/?$/.test(pathOf(route)) ? "gdocs/pub.html" : "gdocs/edit.html")(route),
    );
    await context.route("https://example.github.io/**", (route) => page("devblog/post.html")(route));
    // A reference page with names in code, at a host among the reference sites.
    await context.route("https://developer.mozilla.org/**", (route) => page("reference/promise.html")(route));
    // Wikipedia's reading view, whose formulas MathJax draws as SVG after a hidden MathML copy for screen readers.
    await context.route("https://en.wikipedia.org/**", (route) => page("wikipedia/softmax.html")(route));
    // Formulas drawn by KaTeX and MathJax, on a site the test build may run on; routes added later take precedence.
    await context.route("https://blog.example.com/math/**", (route) => page("rendered-math.html")(route));
    // A post with a chart drawn as an image, its caption below it, and a paragraph that refers to it.
    await context.route("https://blog.example.com/figure/**", (route) => page("figure.html")(route));
    // A lecture page with a video and its WebVTT caption track, as Coursera, edX or Panopto serve them.
    await context.route("https://lectures.example.com/**", (route) => {
      const file = pathOf(route);
      if (file === "/blank.webm") {
        // Media is fetched in byte ranges; without them the browser cannot seek.
        const body = readFileSync(path.join(root, "fixtures/video/blank.webm"));
        const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers()["range"] ?? "");
        const from = range ? Number(range[1]) : 0;
        const to = range?.[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
        return route.fulfill({
          status: range ? 206 : 200,
          headers: {
            "content-type": "video/webm",
            "accept-ranges": "bytes",
            ...(range ? { "content-range": `bytes ${from}-${to}/${body.length}` } : {}),
          },
          body: body.subarray(from, to + 1),
        });
      }
      if (file === "/lecture.vtt") return route.fulfill({ contentType: "text/vtt; charset=utf-8", body: fixture("video/lecture.vtt") });
      return page("video/lecture.html")(route);
    });
    await context.route("https://www.youtube.com/**", (route) =>
      route.fulfill({ contentType: "text/html; charset=utf-8", body: fixture("youtube/watch.html") }),
    );
    await use(context);
    await context.close();
  },
  sw: async ({ context }, use) => {
    // Ports opened before the worker is registered get no answer, so always wait for it first.
    const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await use(sw);
  },
  extensionId: async ({ sw }, use) => {
    await use(new URL(sw.url()).host);
  },
});

export { expect };

export function stubSettings(stubUrl: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 1,
    onboarded: true,
    consentAt: "2026-09-25T00:00:00.000Z",
    language: "zh",
    models: [{ id: "stub", label: "Stub", baseUrl: `${stubUrl}/v1`, apiKey: "", model: "stub-model" }],
    defaultModelId: "stub",
    localModelId: "stub",
    sites: [],
    rateLimit: { perMinute: 100, perHour: 1000 },
    reunion: { minGapDays: 0, maxPerPage: 3 },
    backup: { enabled: false },
    ...extra,
  };
}

export async function seedSettings(sw: Worker, settings: Record<string, unknown>): Promise<void> {
  await sw.evaluate(async (s) => {
    await (globalThis as unknown as { chrome: ChromeApi }).chrome.storage.local.set({ settings: s });
  }, settings);
}

/**
 * Waits until the content script for a site rule's pattern ("wikipedia.org") is registered. A settings change registers it a
 * moment later; a page opened before that has no content script, and would have to be loaded again.
 */
export async function waitForSiteScript(sw: Worker, pattern: string): Promise<void> {
  await expect
    .poll(
      () =>
        sw.evaluate(async (p) => {
          const scripts = await (globalThis as unknown as { chrome: ChromeApi }).chrome.scripting.getRegisteredContentScripts();
          return scripts.some((s) => s.matches?.includes(`*://${p}/*`));
        }, pattern),
      { timeout: 15_000 },
    )
    .toBe(true);
}

export async function readEvents(sw: Worker): Promise<{ type: string; payload: Record<string, unknown> | null }[]> {
  return sw.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("harkback");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const get = db.transaction("events").objectStore("events").getAll();
          get.onsuccess = () => {
            resolve(get.result);
            db.close();
          };
          get.onerror = () => reject(get.error);
        };
      }),
  );
}

export async function openArxiv(context: BrowserContext, id: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`https://arxiv.org/html/${id}`);
  return page;
}

/** Selects a word and presses the explain button; retries the selection while the content script is still starting. */
export async function selectAndExplain(page: Page, selector: string): Promise<void> {
  const button = page.locator("[data-hb=explain-button]");
  await expect(async () => {
    await page.locator(selector).dblclick();
    await expect(button).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await button.click();
}

/** Delivers a message from the service worker to the content script of the active tab, like the toolbar button and the shortcut do. */
export async function sendToActiveTab(sw: Worker, message: { type: string }): Promise<void> {
  await sw.evaluate(async (message) => {
    const chrome = (globalThis as unknown as { chrome: ChromeApi }).chrome;
    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.tabs.sendMessage(tab!.id!, message);
  }, message);
}

export async function eventsOf(sw: Worker, type: string): Promise<{ type: string; payload: Record<string, unknown> | null }[]> {
  return (await readEvents(sw)).filter((e) => e.type === type);
}
