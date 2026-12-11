import type { SiteRule } from "../storage/settings";

export interface EffectiveRule {
  autoScan: boolean;
  sensitive: boolean;
  disabled: boolean;
  modelId: string | null;
}

const NO_RULE: EffectiveRule = { autoScan: false, sensitive: false, disabled: false, modelId: null };

const isPrefix = (p: string) => /^https?:\/\//i.test(p);

/** A domain in lower case (no scheme, no leading "*.") or an absolute http(s) URL prefix; null when invalid. */
export function normalizePattern(raw: string): string | null {
  const p = raw.trim();
  if (!p) return null;
  if (isPrefix(p)) {
    try {
      return new URL(p).href;
    } catch {
      return null;
    }
  }
  const domain = p.toLowerCase().replace(/^\*\./, "").replace(/\/+$/, "");
  return /^(localhost|[a-z0-9-]+(\.[a-z0-9-]+)+)$/.test(domain) ? domain : null;
}

/** A host name without the trailing dot of a fully qualified name: `example.com.` is the same site as `example.com`. */
export function siteHost(url: URL): string {
  return url.hostname.replace(/\.$/, "");
}

function ruleMatches(pattern: string, url: URL): boolean {
  const p = normalizePattern(pattern);
  if (!p) return false;
  if (isPrefix(p)) {
    const href = url.hostname.endsWith(".") ? Object.assign(new URL(url.href), { hostname: siteHost(url) }).href : url.href;
    return href.startsWith(p) && (p.endsWith("/") || p.length === href.length || "/?#".includes(href[p.length]!));
  }
  const host = siteHost(url);
  return host === p || host.endsWith(`.${p}`);
}

/** A URL prefix is more specific than a domain; between two of a kind, the longer one is. */
function specificity(pattern: string): number {
  const p = normalizePattern(pattern) ?? "";
  return (isPrefix(p) ? 1_000_000 : 0) + p.length;
}

/** For each setting the most specific matching rule that states it wins, so a rule for one path can override its whole site, on or off. */
export function effectiveRule(rules: readonly SiteRule[], url: string): EffectiveRule {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { ...NO_RULE };
  }
  const matching = rules.filter((r) => ruleMatches(r.pattern, u)).sort((a, b) => specificity(b.pattern) - specificity(a.pattern));
  const flag = (key: "autoScan" | "sensitive" | "disabled"): boolean => matching.find((r) => typeof r[key] === "boolean")?.[key] === true;
  return {
    autoScan: flag("autoScan"),
    sensitive: flag("sensitive"),
    disabled: flag("disabled"),
    modelId: matching.find((r) => r.modelId)?.modelId ?? null,
  };
}

/** What the most specific rule that states sensitivity says for this address, true or false; null when no rule states it. */
export function sensitiveStated(rules: readonly SiteRule[], url: string): boolean | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const stated = rules
    .filter((r) => typeof r.sensitive === "boolean" && ruleMatches(r.pattern, u))
    .sort((a, b) => specificity(b.pattern) - specificity(a.pattern))[0];
  return stated?.sensitive ?? null;
}

/** A recorded source's identifiers. */
interface SourceIds {
  url?: string;
  arxiv?: string;
  doi?: string;
}

/**
 * The address site rules are matched against for a recorded source: the page it was read on, or else the page its
 * paper has on arxiv.org or doi.org, so a paper imported from Zotero or read from a local file follows the rules for those sites.
 */
export function ruleUrlOf(ids: SourceIds): string | undefined {
  if (ids.url !== undefined) return ids.url;
  if (ids.arxiv) return `https://arxiv.org/abs/${ids.arxiv}`;
  if (ids.doi) return `https://doi.org/${ids.doi}`;
  return undefined;
}

/** Whether the reader's site rules call a recorded source sensitive, whatever it was recorded as. */
export function sensitiveBySiteRule(rules: readonly SiteRule[], source: { ids: SourceIds }): boolean {
  const url = ruleUrlOf(source.ids);
  return url !== undefined && effectiveRule(rules, url).sensitive;
}

/** Match patterns for chrome.permissions / registerContentScripts. Match patterns cannot carry ports. */
export function hostPermissionPatterns(pattern: string): string[] {
  const p = normalizePattern(pattern);
  if (!p) return [];
  if (isPrefix(p)) {
    const u = new URL(p);
    return [`${u.protocol}//${u.hostname}/*`];
  }
  return [`*://${p}/*`, `*://*.${p}/*`];
}

/** `raw` as the name of a whole site ("example.com"), as the site-access window takes it; null for a URL prefix or anything else. */
export function siteName(raw: unknown): string | null {
  const p = typeof raw === "string" ? normalizePattern(raw) : null;
  return p && !isPrefix(p) ? p : null;
}

/** The rules with `site` (a domain) scanned automatically: its own rule gains the switch, or a new rule is added for it. */
export function withAutoScan(rules: readonly SiteRule[], site: string): SiteRule[] {
  return rules.some((r) => normalizePattern(r.pattern) === site)
    ? rules.map((r) => (normalizePattern(r.pattern) === site ? { ...r, autoScan: true } : r))
    : [...rules, { pattern: site, autoScan: true }];
}

export function originPattern(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? `${u.protocol}//${u.hostname}/*` : null;
  } catch {
    return null;
  }
}

/** Sites that publish papers, scanned automatically once the reader adds them. */
export const SUGGESTED_RESEARCH_SITES: readonly string[] = [
  "biorxiv.org",
  "medrxiv.org",
  "pubmed.ncbi.nlm.nih.gov",
  "papers.ssrn.com",
  "openreview.net",
  "aclanthology.org",
];

/** Research sites of other regions, by region. The reader adds them on purpose, apart from the suggested sites above. */
export const REGIONAL_RESEARCH_SITES: Readonly<Record<string, readonly string[]>> = {
  china: ["cnki.net"],
  japan: ["jstage.jst.go.jp", "cir.nii.ac.jp", "ci.nii.ac.jp"],
  korea: ["kci.go.kr"],
  "latin-america": ["scielo.org", "scielo.br", "redalyc.org"],
  france: ["hal.science", "hal.archives-ouvertes.fr"],
};

/** Video sites whose captions are read. Never part of the research sites: the reader adds them on purpose. */
export const VIDEO_SITES: readonly string[] = ["youtube.com", "coursera.org", "edx.org", "panopto.com"];

/**
 * Documentation, Wikipedia, and question-and-answer sites and forums, scanned automatically once the reader adds them. Names
 * selected in code on a docs page are matched as written. Discourse forums live on their own domains; these are a few public ones.
 */
export const REFERENCE_SITES: readonly string[] = [
  "developer.mozilla.org",
  "docs.python.org",
  "pytorch.org",
  "readthedocs.io",
  "wikipedia.org",
  "stackoverflow.com",
  "stackexchange.com",
  "mathoverflow.net",
  "superuser.com",
  "serverfault.com",
  "askubuntu.com",
  "news.ycombinator.com",
  "meta.discourse.org",
  "discuss.python.org",
  "discuss.huggingface.co",
];

/** Sites whose pages are mostly private. A page there that cannot be judged public is asked about before anything is sent. */
export const PRIVATE_BY_DEFAULT_SITES: readonly string[] = ["notion.so", "docs.google.com"];

export function onPrivateByDefaultSite(url: string): boolean {
  try {
    const host = siteHost(new URL(url));
    return PRIVATE_BY_DEFAULT_SITES.some((site) => host === site || host.endsWith(`.${site}`));
  } catch {
    return false;
  }
}

function addAutoScanRules(rules: SiteRule[], patterns: readonly string[]): number {
  const have = new Set(rules.map((r) => normalizePattern(r.pattern)));
  const missing = patterns.filter((p) => !have.has(p));
  for (const pattern of missing) rules.push({ pattern, autoScan: true });
  return missing.length;
}

/** Adds an auto-scan rule for each suggested site that has no rule yet; a rule the reader already has is left as it is. Returns how many were added. */
export function addSuggestedSites(rules: SiteRule[]): number {
  return addAutoScanRules(rules, SUGGESTED_RESEARCH_SITES);
}

/** Same for the regional research sites. */
export function addRegionalSites(rules: SiteRule[]): number {
  return addAutoScanRules(rules, Object.values(REGIONAL_RESEARCH_SITES).flat());
}

/** Same for the documentation, Wikipedia and forum sites. */
export function addReferenceSites(rules: SiteRule[]): number {
  return addAutoScanRules(rules, REFERENCE_SITES);
}

/** Same for the video sites. */
export function addVideoSites(rules: SiteRule[]): number {
  return addAutoScanRules(rules, VIDEO_SITES);
}

const ruleKey = (r: SiteRule) => normalizePattern(r.pattern) ?? r.pattern.trim().toLowerCase();
const sameRule = (a: SiteRule, b: SiteRule) =>
  a.pattern === b.pattern &&
  a.autoScan === b.autoScan &&
  a.sensitive === b.sensitive &&
  a.disabled === b.disabled &&
  a.modelId === b.modelId;

/**
 * The rules after a page that was opened with `base` saves `mine` while `theirs` was saved elsewhere in the meantime (a page's
 * "remember for this site"). A rule only one side changed takes that side's version; when both changed it, the page's version
 * wins, except that a site the other side made sensitive stays sensitive.
 */
export function mergeSiteRules(base: readonly SiteRule[], mine: readonly SiteRule[], theirs: readonly SiteRule[]): SiteRule[] {
  const byKey = (rules: readonly SiteRule[]) => {
    const m = new Map<string, SiteRule>();
    for (const r of rules) if (!m.has(ruleKey(r))) m.set(ruleKey(r), r);
    return m;
  };
  const b = byKey(base);
  const t = byKey(theirs);
  const mineKeys = new Set(mine.map(ruleKey));
  const madeSensitive = (k: string) => t.get(k)?.sensitive === true && b.get(k)?.sensitive !== true;
  const out: SiteRule[] = [];
  for (const r of mine) {
    const k = ruleKey(r);
    const before = b.get(k);
    const other = t.get(k);
    if (before && sameRule(r, before)) {
      if (other) out.push(other);
    } else if (other && !(before && sameRule(other, before)) && madeSensitive(k)) {
      out.push({ ...r, sensitive: true });
    } else {
      out.push(r);
    }
  }
  for (const [k, other] of t) {
    if (mineKeys.has(k)) continue;
    const before = b.get(k);
    // Added elsewhere, or removed here while it was made sensitive elsewhere.
    if (!before || (!sameRule(other, before) && madeSensitive(k))) out.push(other);
  }
  return out;
}
