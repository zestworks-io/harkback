// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SELECTABLE } from "../../src/lib/video/caption-select";
import { CaptionStrip, STRIP_ATTR } from "../../src/lib/video/caption-strip";

let video: HTMLVideoElement;
let strip: CaptionStrip;

beforeEach(() => {
  document.documentElement.innerHTML = "<head></head><body><div id=player><video></video></div></body>";
  video = document.querySelector("video")!;
  video.getBoundingClientRect = () => ({
    left: 100,
    top: 50,
    width: 640,
    height: 360,
    bottom: 410,
    right: 740,
    x: 100,
    y: 50,
    toJSON: () => ({}),
  });
  strip = new CaptionStrip(document);
});

afterEach(() => strip.destroy());

describe("CaptionStrip", () => {
  it("draws one line per cue line, as text", () => {
    strip.show(video, ["a <b>", "line two"]);
    expect(strip.element?.parentElement).toBe(document.body);
    expect(strip.element?.hasAttribute(STRIP_ATTR)).toBe(true);
    expect(strip.lineElements().map((e) => e.textContent)).toEqual(["a <b>", "line two"]);
    expect(strip.element?.querySelector("b")).toBeNull();
  });

  it("sits over the bottom of the video", () => {
    strip.show(video, ["hello"]);
    const top = parseFloat(strip.element!.style.top);
    expect(top).toBeGreaterThan(50);
    expect(top).toBeLessThan(410);
  });

  it("sits above a player's control bar", () => {
    strip.show(video, ["hello"]);
    expect(parseFloat(strip.element!.style.top)).toBeLessThanOrEqual(410 - 64);
  });

  it("hides when there is nothing to show", () => {
    strip.show(video, ["hello"]);
    strip.show(video, []);
    expect(strip.element!.style.display).toBe("none");
    strip.show(video, ["again"]);
    expect(strip.element!.style.display).not.toBe("none");
    strip.hide();
    expect(strip.element!.style.display).toBe("none");
  });

  it("can be selected only while the video is paused", () => {
    strip.show(video, ["hello"]);
    strip.setPaused(true);
    expect(strip.element!.hasAttribute(SELECTABLE)).toBe(true);
    strip.setPaused(false);
    expect(strip.element!.hasAttribute(SELECTABLE)).toBe(false);
  });

  it("goes away on destroy", () => {
    strip.show(video, ["hello"]);
    strip.destroy();
    expect(document.querySelector(`[${STRIP_ATTR}]`)).toBeNull();
    expect(strip.element).toBeNull();
  });
});
