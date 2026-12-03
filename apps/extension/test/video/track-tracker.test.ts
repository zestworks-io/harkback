// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STRIP_ATTR } from "../../src/lib/video/caption-strip";
import { POLL_MS, TrackTracker } from "../../src/lib/video/track-tracker";

interface FakeCue {
  text: string;
  startTime: number;
}

class FakeTrack {
  activeCues: FakeCue[] = [];
  private listeners = new Set<() => void>();
  constructor(
    public kind: string,
    public mode: "disabled" | "hidden" | "showing",
  ) {}
  addEventListener(_type: string, f: () => void): void {
    this.listeners.add(f);
  }
  removeEventListener(_type: string, f: () => void): void {
    this.listeners.delete(f);
  }
  /** The cues on screen change, as the browser says with `cuechange`. */
  cue(...texts: string[]): void {
    this.activeCues = texts.map((text, i) => ({ text, startTime: i }));
    for (const f of this.listeners) f();
  }
}

let url = "https://www.coursera.org/learn/ml/lecture/abc";
let tracker: TrackTracker;
let stop: () => void = () => undefined;
const settled = vi.fn();
const reset = vi.fn();

function addVideo(tracks: FakeTrack[], size = [640, 360], parent: Element = document.body): HTMLVideoElement {
  const holder = document.createElement("div");
  const video = document.createElement("video");
  holder.append(video);
  parent.append(holder);
  const [width, height] = size as [number, number];
  video.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width, height, right: width, bottom: height, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  Object.defineProperty(video, "textTracks", { value: tracks, configurable: true });
  Object.defineProperty(video, "currentTime", { value: 41.7, configurable: true, writable: true });
  Object.defineProperty(video, "currentSrc", { value: "https://cdn.example/a.mp4", configurable: true, writable: true });
  Object.defineProperty(video, "paused", { value: false, configurable: true, writable: true });
  return video;
}

/** The lines the reader sees in Harkback's caption line. */
const stripLines = () => {
  const strip = document.querySelector<HTMLElement>(`[${STRIP_ATTR}]`);
  return strip && strip.style.display !== "none" ? [...strip.children].map((e) => e.textContent) : [];
};
const tick = (ms = POLL_MS) => vi.advanceTimersByTimeAsync(ms);
const start = () => {
  stop = tracker.watch(settled, reset);
};

beforeEach(() => {
  vi.useFakeTimers();
  document.documentElement.innerHTML = "<head></head><body><p>Intro</p></body>";
  url = "https://www.coursera.org/learn/ml/lecture/abc";
  settled.mockClear();
  reset.mockClear();
  tracker = new TrackTracker(document, () => url);
});

afterEach(() => {
  stop();
  stop = () => undefined;
  vi.useRealTimers();
});

describe("TrackTracker", () => {
  it("picks the largest visible video that has a caption track", () => {
    addVideo([], [1280, 720]);
    addVideo([new FakeTrack("captions", "showing")], [0, 0]);
    const chosen = new FakeTrack("subtitles", "showing");
    addVideo([chosen], [640, 360]);
    addVideo([new FakeTrack("captions", "showing")], [320, 180]);
    start();
    expect(chosen.mode).toBe("hidden");
    expect(tracker.active()).toBe(true);
  });

  it("takes a showing track, hides the browser's rendering and draws the cue", () => {
    const track = new FakeTrack("captions", "showing");
    addVideo([new FakeTrack("chapters", "hidden"), track]);
    start();
    expect(settled).toHaveBeenCalledTimes(1);
    track.cue("we fine-tune with LoRA");
    expect(track.mode).toBe("hidden");
    expect(tracker.active()).toBe(true);
    expect(stripLines()).toEqual(["we fine-tune with LoRA"]);
    expect(tracker.page().text).toBe("we fine-tune with LoRA");
    expect(settled).toHaveBeenCalledTimes(2);
  });

  it("reads a hidden track a custom player draws, and hides the player's own line", () => {
    const track = new FakeTrack("captions", "hidden");
    track.activeCues = [{ text: "we fine-tune with LoRA", startTime: 0 }];
    const video = addVideo([track]);
    const own = document.createElement("div");
    own.innerHTML = "<span>we fine-tune with LoRA</span>";
    video.parentElement!.append(own);
    start();
    expect(tracker.active()).toBe(true);
    expect(track.mode).toBe("hidden");
    expect(own.style.visibility).toBe("hidden");
    expect(stripLines()).toEqual(["we fine-tune with LoRA"]);
  });

  it("draws cue text without markup, one line per cue line", () => {
    const track = new FakeTrack("captions", "showing");
    addVideo([track]);
    start();
    track.cue("<v Ana>Q &amp; A</v>\nwith <i>LoRA</i>", "<c.yellow>second</c>");
    expect(stripLines()).toEqual(["Q & A", "with LoRA", "second"]);
  });

  it("is not active while no track is turned on", () => {
    addVideo([new FakeTrack("captions", "disabled"), new FakeTrack("subtitles", "disabled")]);
    start();
    expect(tracker.active()).toBe(false);
    expect(tracker.page().text).toBe("");
    expect(document.querySelector(`[${STRIP_ATTR}]`)).toBeNull();
  });

  it("goes inactive and resets when the track is disabled, and back when it is on again", async () => {
    const track = new FakeTrack("captions", "showing");
    addVideo([track]);
    start();
    track.cue("we fine-tune with LoRA");
    expect(tracker.buffer.size).toBe(1);
    track.mode = "disabled";
    await tick();
    expect(tracker.active()).toBe(false);
    expect(reset).toHaveBeenCalledTimes(1);
    expect(tracker.buffer.size).toBe(0);
    expect(stripLines()).toEqual([]);
    track.mode = "showing";
    await tick();
    expect(tracker.active()).toBe(true);
    expect(track.mode).toBe("hidden");
    expect(reset).toHaveBeenCalledTimes(2);
  });

  it("follows the reader to another track", async () => {
    const english = new FakeTrack("captions", "showing");
    const french = new FakeTrack("subtitles", "disabled");
    addVideo([english, french]);
    start();
    english.mode = "disabled";
    french.mode = "showing";
    await tick();
    expect(french.mode).toBe("hidden");
    expect(english.mode).toBe("disabled");
    expect(reset).toHaveBeenCalled();
    french.cue("bonjour LoRA");
    expect(stripLines()).toEqual(["bonjour LoRA"]);
  });

  it("resets on another video source or address", async () => {
    const track = new FakeTrack("captions", "showing");
    const video = addVideo([track]);
    start();
    track.cue("one");
    Object.defineProperty(video, "currentSrc", { value: "https://cdn.example/b.mp4", configurable: true });
    await tick();
    expect(reset).toHaveBeenCalledTimes(1);
    expect(tracker.buffer.size).toBe(0);
    url = "https://www.coursera.org/learn/ml/lecture/def";
    await tick();
    expect(reset).toHaveBeenCalledTimes(2);
    url = "https://www.coursera.org/learn/ml/lecture/def#notes";
    await tick();
    expect(reset).toHaveBeenCalledTimes(2);
  });

  it("gives captions back to the browser in full screen", async () => {
    const track = new FakeTrack("captions", "showing");
    const video = addVideo([track]);
    start();
    track.cue("we fine-tune with LoRA");
    Object.defineProperty(document, "fullscreenElement", { value: video.parentElement, configurable: true });
    document.dispatchEvent(new Event("fullscreenchange"));
    expect(track.mode).toBe("showing");
    expect(stripLines()).toEqual([]);
    expect(tracker.active()).toBe(true);
    Object.defineProperty(document, "fullscreenElement", { value: null, configurable: true });
    document.dispatchEvent(new Event("fullscreenchange"));
    expect(track.mode).toBe("hidden");
    expect(stripLines()).toEqual(["we fine-tune with LoRA"]);
  });

  it("gives the track and the player's line back on stop", () => {
    const shown = new FakeTrack("captions", "showing");
    const video = addVideo([shown]);
    const own = document.createElement("div");
    own.textContent = "hello";
    video.parentElement!.append(own);
    start();
    shown.cue("hello");
    expect(own.style.visibility).toBe("hidden");
    stop();
    stop = () => undefined;
    expect(shown.mode).toBe("showing");
    expect(own.style.visibility).toBe("");
    expect(document.querySelector(`[${STRIP_ATTR}]`)).toBeNull();
  });

  it("explains from what was shown, at the playback position", () => {
    const track = new FakeTrack("captions", "showing");
    const video = addVideo([track]);
    start();
    Object.defineProperty(video, "currentTime", { value: 83.4, configurable: true });
    track.cue("and LoRA again");
    track.cue("something else");
    expect(tracker.context("LoRA")).toMatchObject({
      selection: "LoRA",
      paragraphId: "https://www.coursera.org/learn/ml/lecture/abc:83",
      locator: { exact: "LoRA", t: 83 },
    });
    expect(tracker.text()).toContain("and LoRA again");
    expect(tracker.currentTime()).toBe(83);
  });

  it("lets the strip be selected while paused", () => {
    const track = new FakeTrack("captions", "showing");
    const video = addVideo([track]);
    start();
    track.cue("hello");
    Object.defineProperty(video, "paused", { value: true, configurable: true });
    video.dispatchEvent(new Event("pause"));
    expect(document.querySelector(`[${STRIP_ATTR}]`)!.hasAttribute("data-hb-selectable")).toBe(true);
    video.dispatchEvent(new Event("play"));
    expect(document.querySelector(`[${STRIP_ATTR}]`)!.hasAttribute("data-hb-selectable")).toBe(false);
  });
});
