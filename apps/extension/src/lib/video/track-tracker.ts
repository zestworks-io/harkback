import type { ExtractedPage, SelectionContext } from "../source/extract";
import { CaptionBuffer } from "./caption-buffer";
import { contextFromBuffer, pageFromLines } from "./caption-page";
import { CaptionStrip, STRIP_ATTR } from "./caption-strip";

/** Players add their video and its tracks after the page loads, and the reader turns captions on and off: looked at this often. */
export const POLL_MS = 1000;
/** A player draws its own caption line after the cue changes, perhaps after we were told: looked for again this much later. */
const PLAYER_LINE_DELAY_MS = 120;
/** Cues in a row a player-drawn track was not seen on the video before its captions count as turned off. */
const MISSES_OFF = 2;

/** Set on a video while Harkback draws its captions: the browser's own drawing of them is hidden by a style, not by the track's mode. */
export const CUES_HIDDEN = "data-hb-cues-hidden";
const STYLE_ID = "hb-cues-hidden";
// Separate rules: a browser drops a whole rule over one pseudo-element it does not know.
const CUES_STYLE =
  `video[${CUES_HIDDEN}]::-webkit-media-text-track-container { display: none !important; }\n` +
  `video[${CUES_HIDDEN}]::cue { color: transparent !important; background: transparent !important; text-shadow: none !important; }`;

const isCaptions = (t: TextTrack): boolean => t.kind === "subtitles" || t.kind === "captions";
const norm = (s: string): string => s.replace(/\s+/g, " ").trim();
const withoutHash = (url: string): string => url.replace(/#.*$/, "");

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", nbsp: " ", lrm: "", rlm: "", quot: '"', apos: "'" };

/** A cue's text as it reads: WebVTT tags (voice, class, italics, timestamps) removed and entities decoded, one string per line. */
export function cueLines(text: string): string[] {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, name: string) => {
      if (name[0] === "#") {
        const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
      }
      return ENTITIES[name.toLowerCase()] ?? all;
    })
    .split("\n")
    .map((line) => line.replace(/[ \t\f\r]+/g, " ").trim())
    .filter(Boolean);
}

/**
 * Reads the standard caption tracks (`<track>`, `video.textTracks`) of the main video on any page, and draws the cue in Harkback's
 * own caption line, which the reader can select. Captions count as on when the reader is watching a video whose track the browser
 * draws (`showing`), or whose player draws a `hidden` track itself, seen by its line over the video. The track's mode is never
 * changed: the browser's caption menu stays the reader's, and the browser's drawing is hidden by a style. While captions are off,
 * nothing is read or reset and the page is a page like any other.
 */
export class TrackTracker {
  readonly buffer = new CaptionBuffer();
  private readonly strip: CaptionStrip;
  private video: HTMLVideoElement | null = null;
  private track: TextTrack | null = null;
  /** For a `hidden` track: whether the player was seen drawing it over the video, and how many cues in a row it was not. */
  private drawn = false;
  private misses = 0;
  /** The player's own caption boxes, hidden while Harkback draws the line. */
  private playerLines = new Set<HTMLElement>();
  private wasActive = false;
  private lastSrc = "";
  private lastAddress = "";
  private fullscreen = false;
  private lineTimer: ReturnType<typeof setTimeout> | undefined;
  private onSettled: () => void = () => undefined;
  private onReset: () => void = () => undefined;

  constructor(
    private readonly doc: Document,
    private readonly address: () => string = () => doc.location.href,
  ) {
    this.strip = new CaptionStrip(doc);
  }

  active(): boolean {
    const { video, track } = this;
    if (!video || !track || !started(video)) return false;
    return track.mode === "showing" || (track.mode === "hidden" && this.drawn);
  }

  currentTime(): number {
    const t = this.video?.currentTime;
    return typeof t === "number" && Number.isFinite(t) ? Math.max(0, Math.floor(t)) : 0;
  }

  /** Starts reading. `onSettled` runs whenever the cue changes; `onReset` when captions turn on or off, or, while on, another video or address opens. */
  watch(onSettled: () => void, onReset: () => void): () => void {
    this.onSettled = onSettled;
    this.onReset = onReset;
    this.lastAddress = withoutHash(this.address());
    this.sync(false);
    this.doc.addEventListener("fullscreenchange", this.onFullscreen);
    const poll = setInterval(() => {
      // Nobody is watching a hidden tab; reading resumes when it is shown again.
      if (!this.doc.hidden) this.sync(true);
    }, POLL_MS);
    return () => {
      clearInterval(poll);
      clearTimeout(this.lineTimer);
      this.doc.removeEventListener("fullscreenchange", this.onFullscreen);
      this.setTrack(null);
      this.setVideo(null);
      this.strip.destroy();
    };
  }

  page(): ExtractedPage {
    return pageFromLines(this.doc, this.strip.element, this.active() ? this.strip.lineElements() : []);
  }

  text(): string {
    this.record();
    return this.buffer.text();
  }

  context(selection: string): SelectionContext | null {
    this.record();
    return contextFromBuffer(this.buffer, withoutHash(this.address()), selection);
  }

  /** The largest video on screen that has a caption track. */
  private mainVideo(): HTMLVideoElement | null {
    let best: HTMLVideoElement | null = null;
    let bestArea = 0;
    for (const video of this.doc.querySelectorAll("video")) {
      if (!Array.from(video.textTracks ?? []).some(isCaptions)) continue;
      const r = video.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > bestArea) {
        best = video;
        bestArea = area;
      }
    }
    return best;
  }

  /** The track the browser draws; else a hidden one, which a player may be drawing itself (kept between its cues once chosen). */
  private chooseTrack(video: HTMLVideoElement): TextTrack | null {
    const tracks = Array.from(video.textTracks ?? []).filter(isCaptions);
    const showing = tracks.filter((t) => t.mode === "showing");
    if (showing.length > 0) return this.track && showing.includes(this.track) ? this.track : showing[0]!;
    const hidden = tracks.filter((t) => t.mode === "hidden");
    if (this.track && hidden.includes(this.track)) return this.track;
    return hidden.find((t) => (t.activeCues?.length ?? 0) > 0) ?? null;
  }

  /**
   * Follows the page: another video or track, captions turned on or off, another address. A reset is called for when captions turn
   * on or off, or when, while they are on, what they belong to changes; while they are off the page is left alone. `notify` is
   * false on the first look. Returns whether it reset.
   */
  private sync(notify: boolean): boolean {
    const video = this.mainVideo();
    const track = video ? this.chooseTrack(video) : null;
    let moved = false;
    if (video !== this.video) {
      this.setTrack(null);
      this.setVideo(video);
      moved = true;
    }
    if (track !== this.track) {
      this.setTrack(track);
      moved = true;
    }
    const src = this.video?.currentSrc ?? "";
    const address = withoutHash(this.address());
    if (src !== this.lastSrc || address !== this.lastAddress) moved = true;
    this.lastSrc = src;
    this.lastAddress = address;
    if (moved) this.buffer.clear();
    const active = this.active();
    const flipped = active !== this.wasActive;
    this.wasActive = active;
    this.applyHiding();
    if (moved || flipped) this.render();
    if (!notify || !(flipped || (active && moved))) return false;
    this.onReset();
    return true;
  }

  private setVideo(video: HTMLVideoElement | null): void {
    const old = this.video;
    if (old) {
      old.removeEventListener("pause", this.onPause);
      old.removeEventListener("play", this.onPlay);
      old.removeEventListener("seeked", this.onCue);
      old.removeAttribute(CUES_HIDDEN);
    }
    this.showPlayerLines(new Set());
    this.video = video;
    this.fullscreen = this.inFullscreen();
    if (!video) return this.strip.hide();
    video.addEventListener("pause", this.onPause);
    video.addEventListener("play", this.onPlay);
    video.addEventListener("seeked", this.onCue);
    this.strip.setPaused(video.paused === true);
  }

  private setTrack(track: TextTrack | null): void {
    this.track?.removeEventListener("cuechange", this.onCue);
    this.track = track;
    this.drawn = false;
    this.misses = 0;
    if (!track) return;
    track.addEventListener("cuechange", this.onCue);
    if (track.mode === "hidden") this.lookForPlayer(true);
  }

  private inFullscreen(): boolean {
    const full = this.doc.fullscreenElement;
    return !!full && !!this.video && (full === this.video || full.contains(this.video));
  }

  /**
   * While Harkback draws the line, the browser's and the player's are hidden. In full screen only the full-screen element is
   * drawn, and Harkback's line is not in it: the captions go back to the browser or the player until full screen ends.
   */
  private applyHiding(): void {
    const video = this.video;
    if (!video) return;
    const drawing = this.active() && !this.fullscreen;
    if (drawing) {
      ensureStyle(this.doc);
      video.setAttribute(CUES_HIDDEN, "");
    } else {
      video.removeAttribute(CUES_HIDDEN);
      this.showPlayerLines(new Set());
    }
  }

  private lines(): string[] {
    const cues = Array.from(this.track?.activeCues ?? []).sort((a, b) => a.startTime - b.startTime);
    return cues.flatMap((cue) => cueLines((cue as VTTCue).text ?? ""));
  }

  private render(): void {
    const video = this.video;
    if (!video || !this.active() || this.fullscreen) return this.strip.hide();
    const lines = this.lines();
    this.strip.show(video, lines);
    this.showPlayerLines(lines.length > 0 ? this.findPlayerLines(lines) : new Set());
  }

  /**
   * The player's own caption boxes: over the video, near it in the page, holding just the cue's text. Searched from the text
   * nodes up, so a long page costs a walk over its text, not a read of every element's text.
   */
  private findPlayerLines(lines: readonly string[]): Set<HTMLElement> {
    const found = new Set<HTMLElement>();
    const video = this.video;
    const want = norm(lines.join(" "));
    if (!video || !want) return found;
    const near = video.parentElement;
    const wider = near?.parentElement;
    const scope = wider && wider !== this.doc.body && wider !== this.doc.documentElement ? wider : near;
    if (!scope) return found;
    const box = video.getBoundingClientRect();
    const walker = this.doc.createTreeWalker(scope, 4 /* NodeFilter.SHOW_TEXT */);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const piece = norm((n as Text).data);
      if (!piece || !want.includes(piece)) continue;
      let best: HTMLElement | null = null;
      for (let el = n.parentElement; el && el !== scope && !el.contains(video); el = el.parentElement) {
        if (el.closest(`[${STRIP_ATTR}]`)) break;
        const text = norm(el.textContent ?? "");
        if (text === want) best = el;
        else if (text.length > want.length) break;
      }
      if (best && !found.has(best) && over(best.getBoundingClientRect(), box)) found.add(best);
    }
    return found;
  }

  /** Hides `lines` and shows again the boxes hidden before that no longer hold the cue. */
  private showPlayerLines(lines: Set<HTMLElement>): void {
    for (const el of this.playerLines) if (!lines.has(el)) el.style.removeProperty("visibility");
    for (const el of lines) el.style.setProperty("visibility", "hidden", "important");
    this.playerLines = lines;
  }

  /** Whether the player draws its hidden track: seen once is enough; `MISSES_OFF` cues in a row without it, and it is off. */
  private lookForPlayer(final: boolean): void {
    const lines = this.lines();
    if (lines.length === 0) return;
    if (this.findPlayerLines(lines).size > 0) {
      this.drawn = true;
      this.misses = 0;
    } else if (final && ++this.misses >= MISSES_OFF) this.drawn = false;
  }

  private record(): void {
    if (!this.active() || !this.video) return;
    this.buffer.add(this.currentTime(), this.lines());
  }

  private readonly onCue = (): void => {
    const hidden = this.track?.mode === "hidden";
    if (hidden) this.lookForPlayer(false);
    clearTimeout(this.lineTimer);
    // The player may draw its line only after it hears of the cue too.
    this.lineTimer = setTimeout(() => {
      if (this.track?.mode === "hidden") this.lookForPlayer(true);
      if (!this.sync(true) && this.active() && !this.fullscreen) this.showPlayerLines(this.findPlayerLines(this.lines()));
    }, PLAYER_LINE_DELAY_MS);
    if (this.sync(true) || !this.active()) return;
    this.render();
    this.record();
    this.onSettled();
  };

  private readonly onPause = (): void => {
    this.strip.setPaused(true);
    this.onCue();
  };

  private readonly onPlay = (): void => {
    this.strip.setPaused(false);
    this.sync(true);
  };

  private readonly onFullscreen = (): void => {
    this.fullscreen = this.inFullscreen();
    this.applyHiding();
    this.render();
  };
}

/** Whether the reader has started the video: a track shown by default on a video nobody plays is not captions turned on. */
function started(video: HTMLVideoElement): boolean {
  return video.paused === false || (Number.isFinite(video.currentTime) && video.currentTime > 0) || (video.played?.length ?? 0) > 0;
}

/** Whether the box `r` sits over the video `v`: its middle inside the video's rectangle. */
function over(r: DOMRect, v: DOMRect): boolean {
  if (r.width === 0 && r.height === 0) return false;
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  return x >= v.left && x <= v.right && y >= v.top && y <= v.bottom;
}

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CUES_STYLE;
  (doc.head ?? doc.documentElement).append(style);
}
