import type { Request } from "./messages";
import { SETUP_SOURCE } from "../pages/setup-source";

export interface SenderInfo {
  id?: string;
  url?: string;
  tab?: { id?: number; incognito?: boolean; url?: string };
  /** Set by the background for the PDF reader page, whose `url` it has replaced with the PDF's. */
  reader?: boolean;
}

/** `setup`: the setup page, whose last step explains a sentence with the same card as a web page. */
export type SenderKind = "content" | "page" | "reader" | "setup";

/** Extension pages are identified by URL; content scripts by the tab they run in. Anything else is ignored. */
export function senderKind(sender: SenderInfo, extensionId: string, extensionOrigin: string): SenderKind | null {
  if (sender.id !== extensionId) return null;
  if (sender.url !== undefined && sender.url.startsWith(`${extensionOrigin}/`)) {
    if (isPage(sender.url, extensionOrigin, READER_PATH)) return "reader";
    return isPage(sender.url, extensionOrigin, SETUP_PATH) ? "setup" : "page";
  }
  if (sender.tab?.id !== undefined) return "content";
  return null;
}

const READER_PATH = "/reader.html";
const SETUP_PATH = "/onboarding.html";

function isPage(url: string, extensionOrigin: string, path: string): boolean {
  const rest = url.slice(extensionOrigin.length);
  return rest === path || rest.startsWith(`${path}?`) || rest.startsWith(`${path}#`);
}

/** The address site rules and history refer to: what the reader and the setup page show, not the extension page itself. */
export function documentUrl(kind: SenderKind | null, url: string | undefined): string {
  if (kind === "reader") return readerSource(url);
  return kind === "setup" ? SETUP_SOURCE.ids.url : (url ?? "");
}

/** The PDF the reader page shows. */
export function readerSource(readerUrl: string | undefined): string {
  if (!readerUrl) return "";
  try {
    const src = new URL(readerUrl).searchParams.get("src") ?? "";
    return /^(https?|file):/i.test(src) ? new URL(src).toString() : "";
  } catch {
    return "";
  }
}

const PAGE_ONLY = new Set<Request["type"]>([
  "delete-encounter",
  "import-events",
  "import-zotero",
  "explain-imported",
  "review-answer",
  "check-answer",
  "merge-concepts",
  "add-alias",
  "resolve-alias",
  "reject-edge",
  "confirm-edge",
  "split-concept",
  "record-consent",
  "set-muted",
  "backup-now",
  "settings-changed",
  "enable-site",
]);

/** Unmarking from the lock on a page, or from the library; a page may already tell a whole site it is fine (`remember-site`). */
const EVERYWHERE = new Set<Request["type"]>(["mark-normal"]);

export function allowed(type: Request["type"], kind: SenderKind): boolean {
  if (EVERYWHERE.has(type)) return true;
  // The setup page explains like a web page, and also saves the settings it asks for.
  if (kind === "setup" && type === "settings-changed") return true;
  return kind === "page" ? PAGE_ONLY.has(type) : !PAGE_ONLY.has(type);
}
