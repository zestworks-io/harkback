import type { ExtractedPage, SelectionContext } from "../source/extract";
import { CaptionBuffer } from "./caption-buffer";
import { contextFromBuffer, pageFromLines } from "./caption-page";
import { CaptionStrip, STRIP_ATTR } from "./caption-strip";

/** Players add their video and its tracks after the page loads, and the reader turns captions on and off: looked at this often. */
export const POLL_MS = 1000;
/** A player draws its own caption line after the cue changes, perhaps after we were told: looked for again this much later. */
const PLAYER_LINE_DELAY_MS = 120;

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
 * Reads the standard caption tracks (`<track>`, `video.textTracks`) of the main video on any page. The browser is asked not to
 * draw the track; Harkback draws the cue in its own caption line, which the reader can select, and keeps what was shown.
 * While no caption track is turned on, nothing is read and the page is a page like any other.
 */
export class TrackTracker {
  readonly buffer = new CaptionBuffer();
  private readonly strip: CaptionStrip;
  private video: HTMLVideoElement | null = null;
  private track: TextTrack | null = null;
  /** Whether the browser was drawing the track when it was taken: it gets it back on stop and in full screen. */
  private taken = false;
  /** The player's own caption boxes, hidden while Harkback draws the line. */
  private readonly playerLines = new Set<HTMLElement>();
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
    return this.track !== null && this.track.mode !== "disabled";
  }

  currentTime(): number {
    const t = this.video?.currentTime;
    return typeof t === "number" && Number.isFinite(t) ? Math.max(0, Math.floor(t)) : 0;
  }

  /** Starts reading. `onSettled` runs once now and whenever the cue changes; `onReset` when captions turn on or off, or another video opens. */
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
    onSettled();
    return () => {
      clearInterval(poll);
      clearTimeout(this.lineTimer);
      this.doc.removeEventListener("fullscreenchange", this.onFullscreen);
      this.detach();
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

  /** The track the reader turned on: one the browser is drawing, else one a player keeps hidden to draw itself while it has cues. */
  private chooseTrack(video: HTMLVideoElement): TextTrack | null {
    const tracks = Array.from(video.textTracks ?? []).filter(isCaptions);
    const other = tracks.find((t) => t.mode === "showing" && t !== this.track);
    if (this.track && video === this.video && tracks.includes(this.track) && this.track.mode !== "disabled" && !other) return this.track;
    return (
      other ??
      tracks.find((t) => t.mode === "showing") ??
      tracks.find((t) => t.mode === "hidden" && (t.activeCues?.length ?? 0) > 0) ??
      null
    );
  }

  /** Follows the page: another video or track, captions turned on or off, another address. `notify` is false on the first look. */
  private sync(notify: boolean): void {
    const video = this.mainVideo();
    const track = video ? this.chooseTrack(video) : null;
    let changed = false;
    if (video !== this.video || track !== this.track) {
      // A track the reader moved away from is left as the player set it; a video that went away gets its track back.
      if (video !== this.video || track === null) this.detach();
      else this.detachTrack(false);
      changed = this.track !== null || track !== null;
      this.attach(video, track);
    }
    const src = this.video?.currentSrc ?? "";
    const address = withoutHash(this.address());
    if (src !== this.lastSrc || address !== this.lastAddress) changed = true;
    this.lastSrc = src;
    this.lastAddress = address;
    const active = this.active();
    if (active !== this.wasActive) changed = true;
    this.wasActive = active;
    if (!active) this.strip.hide();
    if (changed && notify) {
      this.buffer.clear();
      this.render();
      this.onReset();
    }
  }

  private attach(video: HTMLVideoElement | null, track: TextTrack | null): void {
    if (video !== this.video) {
      this.video = video;
      video?.addEventListener("pause", this.onPause);
      video?.addEventListener("play", this.onPlay);
      video?.addEventListener("seeked", this.onCue);
      this.strip.setPaused(video?.paused === true);
    }
    this.track = track;
    if (!track) return;
    this.taken = track.mode === "showing";
    this.fullscreen = this.inFullscreen();
    this.applyMode();
    track.addEventListener("cuechange", this.onCue);
    this.render();
    this.record();
  }

  /** Stops reading the track; `giveBack` returns its drawing to the browser. */
  private detachTrack(giveBack: boolean): void {
    const track = this.track;
    if (!track) return;
    track.removeEventListener("cuechange", this.onCue);
    if (giveBack && this.taken && track.mode === "hidden") track.mode = "showing";
    this.track = null;
    this.taken = false;
  }

  private detach(): void {
    this.detachTrack(true);
    for (const el of this.playerLines) el.style.removeProperty("visibility");
    this.playerLines.clear();
    this.video?.removeEventListener("pause", this.onPause);
    this.video?.removeEventListener("play", this.onPlay);
    this.video?.removeEventListener("seeked", this.onCue);
    this.video = null;
    this.strip.hide();
  }

  private inFullscreen(): boolean {
    const full = this.doc.fullscreenElement;
    return !!full && !!this.video && (full === this.video || full.contains(this.video));
  }

  /**
   * In full screen only the full-screen element is drawn, and Harkback's line is not in it: the captions go back to the browser
   * or the player until full screen ends, so the reader never loses them.
   */
  private applyMode(): void {
    const track = this.track;
    if (track && this.taken) {
      const want = this.fullscreen ? "showing" : "hidden";
      if (track.mode !== want && track.mode !== "disabled") track.mode = want;
    }
    for (const el of this.playerLines) {
      if (this.fullscreen) el.style.removeProperty("visibility");
      else el.style.setProperty("visibility", "hidden", "important");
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
    if (lines.length === 0) return;
    this.hidePlayerLine(lines);
    clearTimeout(this.lineTimer);
    this.lineTimer = setTimeout(() => this.hidePlayerLine(this.lines()), PLAYER_LINE_DELAY_MS);
  }

  /**
   * A player that draws the captions itself shows them as well: the box near the video that holds just the cue's text is hidden
   * while Harkback draws the line. When none is found, both show; nothing breaks.
   */
  private hidePlayerLine(lines: readonly string[]): void {
    const video = this.video;
    const want = norm(lines.join(" "));
    if (!video || !want || this.fullscreen) return;
    const near = video.parentElement;
    const wider = near?.parentElement;
    const scope = wider && wider !== this.doc.body && wider !== this.doc.documentElement ? wider : near;
    if (!scope) return;
    const matches = (el: Element): boolean => !el.contains(video) && !el.closest(`[${STRIP_ATTR}]`) && norm(el.textContent ?? "") === want;
    for (const el of scope.querySelectorAll<HTMLElement>("*")) {
      if (this.playerLines.has(el) || !matches(el)) continue;
      // The outermost such box: the player keeps it and redraws the line inside.
      if (el.parentElement && el.parentElement !== scope && matches(el.parentElement)) continue;
      this.playerLines.add(el);
      el.style.setProperty("visibility", "hidden", "important");
    }
  }

  private record(): void {
    if (!this.active() || !this.video) return;
    this.buffer.add(this.currentTime(), this.lines());
  }

  private readonly onCue = (): void => {
    this.render();
    this.record();
    this.onSettled();
  };

  private readonly onPause = (): void => {
    this.strip.setPaused(true);
    this.onCue();
  };

  private readonly onPlay = (): void => this.strip.setPaused(false);

  private readonly onFullscreen = (): void => {
    this.fullscreen = this.inFullscreen();
    this.applyMode();
    this.render();
  };
}
