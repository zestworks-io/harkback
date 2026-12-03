// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STRIP_ATTR } from "../../src/lib/video/caption-strip";
import { CUES_HIDDEN, POLL_MS, TrackTracker } from "../../src/lib/video/track-tracker";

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

/** An element the player draws over the video (inside its rectangle), holding `text`. */
function playerLine(video: HTMLVideoElement, text: string): HTMLElement {
  const own = document.createElement("div");
  own.className = "player-captions";
  own.innerHTML = `<span>${text}</span>`;
  own.getBoundingClientRect = () =>
    ({ left: 100, top: 300, width: 300, height: 30, right: 400, bottom: 330, x: 100, y: 300, toJSON: () => ({}) }) as DOMRect;
  video.parentElement!.append(own);
  return own;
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
    const video = addVideo([chosen], [640, 360]);
    addVideo([new FakeTrack("captions", "showing")], [320, 180]);
    start();
    expect(tracker.active()).toBe(true);
    expect(video.hasAttribute(CUES_HIDDEN)).toBe(true);
  });

  it("draws a showing track's cue, leaving its mode alone and hiding the browser's drawing with a style", () => {
    const track = new FakeTrack("captions", "showing");
    const video = addVideo([new FakeTrack("chapters", "hidden"), track]);
    start();
    expect(settled).not.toHaveBeenCalled();
    track.cue("we fine-tune with LoRA");
    expect(track.mode).toBe("showing");
    expect(video.hasAttribute(CUES_HIDDEN)).toBe(true);
    expect(document.getElementById("hb-cues-hidden")?.textContent).toContain(`video[${CUES_HIDDEN}]`);
    expect(tracker.active()).toBe(true);
    expect(stripLines()).toEqual(["we fine-tune with LoRA"]);
    expect(tracker.page().text).toBe("we fine-tune with LoRA");
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it("is not active on a video that has not started, even with a default track", async () => {
    const track = new FakeTrack("captions", "showing");
    const video = addVideo([track]);
    Object.defineProperty(video, "currentTime", { value: 0, configurable: true });
    Object.defineProperty(video, "paused", { value: true, configurable: true });
    start();
    track.cue("we fine-tune with LoRA");
    expect(tracker.active()).toBe(false);
    expect(stripLines()).toEqual([]);
    expect(video.hasAttribute(CUES_HIDDEN)).toBe(false);
    Object.defineProperty(video, "paused", { value: false, configurable: true });
    await tick();
    expect(tracker.active()).toBe(true);
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("reads a hidden track while the player draws its line over the video, and hides that line", () => {
    const track = new FakeTrack("captions", "hidden");
    track.activeCues = [{ text: "we fine-tune with LoRA", startTime: 0 }];
    const video = addVideo([track]);
    const own = playerLine(video, "we fine-tune with LoRA");
    start();
    expect(tracker.active()).toBe(true);
    expect(track.mode).toBe("hidden");
    expect(own.style.visibility).toBe("hidden");
    expect(stripLines()).toEqual(["we fine-tune with LoRA"]);
  });

  it("does not read a hidden track the player keeps for something else", () => {
    const track = new FakeTrack("captions", "hidden");
    track.activeCues = [{ text: "we fine-tune with LoRA", startTime: 0 }];
    addVideo([track]);
    start();
    expect(tracker.active()).toBe(false);
    expect(stripLines()).toEqual([]);
  });

  it("stops reading a hidden track once the player no longer draws it", async () => {
    const track = new FakeTrack("captions", "hidden");
    track.activeCues = [{ text: "one", startTime: 0 }];
    const video = addVideo([track]);
    const own = playerLine(video, "one");
    start();
    expect(tracker.active()).toBe(true);
    // The reader turns the player's captions off: its line empties, the track stays hidden for the transcript.
    own.innerHTML = "";
    track.cue("two");
    await tick(200);
    track.cue("three");
    await tick(200);
    await tick();
    expect(tracker.active()).toBe(false);
    expect(own.style.visibility).toBe("");
    expect(stripLines()).toEqual([]);
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("does not hide text outside the video that reads like the cue", () => {
    const track = new FakeTrack("captions", "showing");
    const article = document.createElement("article");
    document.body.append(article);
    const video = addVideo([track], [640, 360], article);
    const heading = document.createElement("h2");
    heading.textContent = "Introduction";
    heading.getBoundingClientRect = () =>
      ({ left: 0, top: 900, width: 300, height: 30, right: 300, bottom: 930, x: 0, y: 900, toJSON: () => ({}) }) as DOMRect;
    article.append(heading);
    const own = playerLine(video, "Introduction");
    start();
    track.cue("Introduction");
    expect(heading.style.visibility).toBe("");
    expect(own.style.visibility).toBe("hidden");
    // The next cue: the player's box no longer holds it, so it is shown again.
    own.innerHTML = "<span>something else</span>";
    track.cue("Next part");
    expect(own.style.visibility).toBe("");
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

  it("goes inactive and resets when the track is turned off, and back when it is on again", async () => {
    const track = new FakeTrack("captions", "showing");
    const video = addVideo([track]);
    start();
    track.cue("we fine-tune with LoRA");
    expect(tracker.buffer.size).toBe(1);
    track.mode = "disabled";
    await tick();
    expect(tracker.active()).toBe(false);
    expect(reset).toHaveBeenCalledTimes(1);
    expect(tracker.buffer.size).toBe(0);
    expect(stripLines()).toEqual([]);
    expect(video.hasAttribute(CUES_HIDDEN)).toBe(false);
    track.mode = "showing";
    await tick();
    expect(tracker.active()).toBe(true);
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
    expect(tracker.active()).toBe(true);
    expect(reset).toHaveBeenCalledTimes(1);
    french.cue("bonjour LoRA");
    expect(stripLines()).toEqual(["bonjour LoRA"]);
  });

  it("resets on another video source or address while captions are on", async () => {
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

  it("leaves the page alone while captions are off, whatever the video or the address does", async () => {
    const video = addVideo([new FakeTrack("captions", "disabled")]);
    start();
    Object.defineProperty(video, "currentSrc", { value: "https://cdn.example/b.mp4", configurable: true });
    await tick();
    url = "https://www.coursera.org/learn/ml/lecture/def";
    await tick();
    addVideo([new FakeTrack("captions", "disabled")], [1280, 720]);
    await tick();
    expect(reset).not.toHaveBeenCalled();
  });

  it("gives captions back to the browser in full screen", () => {
    const track = new FakeTrack("captions", "showing");
    const video = addVideo([track]);
    start();
    track.cue("we fine-tune with LoRA");
    Object.defineProperty(document, "fullscreenElement", { value: video.parentElement, configurable: true });
    document.dispatchEvent(new Event("fullscreenchange"));
    expect(video.hasAttribute(CUES_HIDDEN)).toBe(false);
    expect(stripLines()).toEqual([]);
    expect(tracker.active()).toBe(true);
    Object.defineProperty(document, "fullscreenElement", { value: null, configurable: true });
    document.dispatchEvent(new Event("fullscreenchange"));
    expect(video.hasAttribute(CUES_HIDDEN)).toBe(true);
    expect(stripLines()).toEqual(["we fine-tune with LoRA"]);
  });

  it("gives the browser's drawing and the player's line back on stop", () => {
    const shown = new FakeTrack("captions", "showing");
    const video = addVideo([shown]);
    const own = playerLine(video, "hello");
    start();
    shown.cue("hello");
    expect(own.style.visibility).toBe("hidden");
    stop();
    stop = () => undefined;
    expect(shown.mode).toBe("showing");
    expect(video.hasAttribute(CUES_HIDDEN)).toBe(false);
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
