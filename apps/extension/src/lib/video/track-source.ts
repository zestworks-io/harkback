import type { PageSource } from "../content/app";
import { detectSource } from "../source/source-id";
import { TrackTracker } from "./track-tracker";

/** Any page as a source of text: the page itself, or, while a video's caption track is turned on, the captions shown. */
export function createTrackSource(doc: Document, tracker: TrackTracker = new TrackTracker(doc)): PageSource {
  return {
    get url() {
      return doc.location.href;
    },
    detect: () => detectSource(doc.location.href, doc),
    root: () => undefined,
    live: {
      pageWhenInactive: true,
      active: () => tracker.active(),
      page: () => tracker.page(),
      watch: (onSettled, onReset) => tracker.watch(onSettled, onReset),
      context: (selection) => tracker.context(selection),
      text: () => tracker.text(),
    },
  };
}
