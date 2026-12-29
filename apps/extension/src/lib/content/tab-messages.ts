import { browser } from "wxt/browser";
import type { TabMessage } from "../messaging/messages";
import type { ContentApp } from "./app";

/** The toolbar button and the shortcut reach a page through these messages; only this extension may send them. */
/** `active`: whether the page has text to act on now; without it, it always does. */
export function listenForTabMessages(app: ContentApp, active: () => boolean = () => true): void {
  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id || !active()) return false;
    const m = message as TabMessage | null;
    if (m?.type === "hello") sendResponse(true);
    // The toolbar button and its shortcut: scan for reunions as before, and offer the preview without waiting for that scan.
    else if (m?.type === "preview") {
      void app.activate().catch(() => undefined);
      void app.offerPreview().catch(() => undefined);
    } else if (m?.type === "explain-selection") void app.explainSelection();
    else if (m?.type === "explain-figure") void app.pickFigure().catch(() => undefined);
    else if (m?.type === "figure-captured") app.figureCaptured();
    else if (m?.type === "site-access") void app.siteAccessChanged().catch(() => undefined);
    return false;
  });
}
