// @vitest-environment happy-dom
import { matcherEntriesFromState, replay, type Hit } from "@harkback/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContentApp, type PageSource } from "../../src/lib/content/app";
import type { Rpc } from "../../src/lib/content/rpc";
import type { PageInfo, Request } from "../../src/lib/messaging/messages";
import { reunionCards } from "../../src/lib/records/reunion-cards";
import { detectSource } from "../../src/lib/source/source-id";
import { pageFromLines } from "../../src/lib/video/caption-page";
import { createTrackSource } from "../../src/lib/video/track-source";
import { world } from "../helpers";

const DAY = 86_400_000;
const w = world();
w.source("arxiv:2106.09685", "normal", "LoRA paper");
const lora = w.concept("LoRA", ["Low-Rank Adaptation"]);
w.encounter(lora, "arxiv:2106.09685", "A way to fine-tune with low rank updates.");
const attention = w.concept("Attention");
w.encounter(attention, "arxiv:2106.09685", "Weighs the tokens against each other.");
const state = replay(w.events);
const entries = matcherEntriesFromState(state);
const now = Date.UTC(2026, 8, 1) + 3 * DAY;

const info = (): PageInfo => ({
  enabled: true,
  autoScan: true,
  scan: true,
  underlines: null,
  incognito: false,
  language: "en",
  strings: {},
  theme: "system",
  models: [],
  entries,
});

const rpc: Rpc = {
  request: (async (msg: Request) => {
    if (msg.type === "page-info") return info();
    if (msg.type === "reunions")
      return { cards: reunionCards(state, msg.hits as Hit[], { sourceId: msg.sourceId, now, minGapDays: 0, maxPerPage: 10 }) };
    return { ok: true };
  }) as Rpc["request"],
  connect: () => ({
    postMessage: () => undefined,
    disconnect: () => undefined,
    onMessage: { addListener: () => undefined },
    onDisconnect: { addListener: () => undefined },
  }),
};

const marks = (): number => {
  const host = [...document.documentElement.children].find((e) => e.shadowRoot);
  return host?.shadowRoot?.querySelectorAll('[data-hb="mark"]').length ?? 0;
};

const settle = async (ms = 400) => {
  await Promise.resolve();
  await vi.advanceTimersByTimeAsync(ms);
};

let isActive = false;
let onSettled: () => void = () => undefined;
let onReset: () => void = () => undefined;

function caption(text: string): void {
  document.getElementById("cap")!.innerHTML = `<div class="line">${text}</div>`;
}

function source(): PageSource {
  return {
    get url() {
      return location.href;
    },
    detect: () => detectSource(location.href, document),
    root: () => undefined,
    live: {
      pageWhenInactive: true,
      active: () => isActive,
      page: () => pageFromLines(document, document.getElementById("cap"), [...document.querySelectorAll("#cap .line")]),
      watch(settled, reset) {
        onSettled = settled;
        onReset = reset;
        return () => undefined;
      },
      context: () => null,
      text: () => document.getElementById("cap")!.textContent ?? "",
    },
  };
}

beforeEach(async () => {
  vi.useFakeTimers();
  isActive = false;
  document.documentElement.innerHTML = `<head></head><body><main><p>We fine-tune with LoRA.</p></main><div id="cap"></div></body>`;
  const app = new ContentApp(rpc, "open", source());
  const started = app.start();
  await settle(2500);
  await started;
});

afterEach(() => {
  vi.useRealTimers();
});

const markEls = (): Element[] => {
  const host = [...document.documentElement.children].find((e) => e.shadowRoot);
  return [...(host?.shadowRoot?.querySelectorAll('[data-hb="mark"]') ?? [])];
};

describe("ContentApp with a page-or-live source", () => {
  it("draws the underline in a bright variant on captions, which sit on a dark background, and plainly on the page", async () => {
    expect(markEls().map((m) => m.classList.contains("hb-on-dark"))).toEqual([false]);
    isActive = true;
    caption("and LoRA again");
    onReset();
    await settle(2500);
    expect(markEls().map((m) => m.classList.contains("hb-on-dark"))).toEqual([true]);
  });

  it("reads the page like any page while the live source is inactive", () => {
    expect(marks()).toBe(1);
  });

  it("reads only the captions while active", async () => {
    isActive = true;
    caption("nothing here");
    onReset();
    await settle(2500);
    expect(marks()).toBe(0);
    caption("and LoRA again");
    onSettled();
    await settle();
    expect(marks()).toBe(1);
  });

  it("rescans the page on change while inactive", async () => {
    const p = document.createElement("p");
    p.textContent = "Attention again";
    document.querySelector("main")!.append(p);
    await settle(2500);
    expect(marks()).toBe(2);
  });
});

describe("ContentApp with a lecture video's caption track", () => {
  it("underlines a known term in the captions, and reads the page again when they are turned off", async () => {
    document.documentElement.innerHTML = `<head></head><body><p>Intro text.</p><div><div><video></video></div></div></body>`;
    const video = document.querySelector("video")!;
    video.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 640, height: 360, right: 640, bottom: 360, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    const listeners = new Set<() => void>();
    const track = {
      kind: "captions",
      mode: "showing" as TextTrackMode,
      activeCues: [] as { text: string; startTime: number }[],
      addEventListener: (_: string, f: () => void) => listeners.add(f),
      removeEventListener: (_: string, f: () => void) => listeners.delete(f),
    };
    Object.defineProperty(video, "textTracks", { value: [track], configurable: true });
    Object.defineProperty(video, "currentTime", { value: 12, configurable: true });
    const app = new ContentApp(rpc, "open", createTrackSource(document));
    const started = app.start();
    await settle(2500);
    await started;
    expect(marks()).toBe(0);
    track.activeCues = [{ text: "we fine-tune with LoRA", startTime: 0 }];
    for (const f of listeners) f();
    await settle();
    expect(marks()).toBe(1);
    track.mode = "disabled";
    await settle(1200);
    expect(marks()).toBe(0);
  });
});
