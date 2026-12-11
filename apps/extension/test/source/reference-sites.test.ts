import { describe, expect, it } from "vitest";
import {
  addReferenceSites,
  addSuggestedSites,
  effectiveRule,
  hostPermissionPatterns,
  normalizePattern,
  REFERENCE_SITES,
  REGIONAL_RESEARCH_SITES,
  SUGGESTED_RESEARCH_SITES,
  VIDEO_SITES,
} from "../../src/lib/source/site-rules";
import type { SiteRule } from "../../src/lib/storage/settings";

describe("reference sites", () => {
  it("are valid patterns, each listed once", () => {
    expect(new Set(REFERENCE_SITES).size).toBe(REFERENCE_SITES.length);
    for (const p of REFERENCE_SITES) {
      expect(normalizePattern(p)).toBe(p);
      expect(hostPermissionPatterns(p)).toEqual([`*://${p}/*`, `*://*.${p}/*`]);
    }
    const rules: SiteRule[] = [];
    expect(addReferenceSites(rules)).toBe(REFERENCE_SITES.length);
  });

  it("cover docs, Wikipedia and forum pages", () => {
    const rules: SiteRule[] = [];
    addReferenceSites(rules);
    for (const url of [
      "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise",
      "https://docs.python.org/3/library/asyncio.html",
      "https://pytorch.org/docs/stable/generated/torch.no_grad.html",
      "https://numpy.readthedocs.io/en/latest/",
      "https://en.wikipedia.org/wiki/Attention_(machine_learning)",
      "https://zh.wikipedia.org/wiki/注意力机制",
      "https://stackoverflow.com/questions/1/x",
      "https://math.stackexchange.com/questions/1/x",
      "https://mathoverflow.net/questions/1/x",
      "https://superuser.com/questions/1/x",
      "https://serverfault.com/questions/1/x",
      "https://askubuntu.com/questions/1/x",
      "https://news.ycombinator.com/item?id=1",
      "https://meta.discourse.org/t/x/1",
      "https://discuss.python.org/t/x/1",
      "https://discuss.huggingface.co/t/x/1",
    ])
      expect(effectiveRule(rules, url).autoScan, url).toBe(true);
  });

  it("do not cover look-alike or unrelated hosts", () => {
    const rules: SiteRule[] = [];
    addReferenceSites(rules);
    for (const url of ["https://notwikipedia.org/wiki/x", "https://ycombinator.com/", "https://discourse.org/", "https://example.com/docs"])
      expect(effectiveRule(rules, url).autoScan, url).toBe(false);
  });

  it("are not scanned until added, and overlap neither the research nor the video sites", () => {
    expect(effectiveRule([], "https://en.wikipedia.org/wiki/X").autoScan).toBe(false);
    const others = [...SUGGESTED_RESEARCH_SITES, ...Object.values(REGIONAL_RESEARCH_SITES).flat(), ...VIDEO_SITES];
    for (const p of REFERENCE_SITES) {
      expect(others).not.toContain(p);
      for (const o of others) {
        expect(p.endsWith(`.${o}`), `${p} under ${o}`).toBe(false);
        expect(o.endsWith(`.${p}`), `${o} under ${p}`).toBe(false);
      }
    }
    const rules: SiteRule[] = [];
    addSuggestedSites(rules);
    expect(effectiveRule(rules, "https://en.wikipedia.org/wiki/X").autoScan).toBe(false);
  });

  it("add nothing twice and leave a rule the reader already has alone", () => {
    const rules: SiteRule[] = [{ pattern: "Wikipedia.org", sensitive: true }];
    expect(addReferenceSites(rules)).toBe(REFERENCE_SITES.length - 1);
    expect(rules[0]).toEqual({ pattern: "Wikipedia.org", sensitive: true });
    expect(addReferenceSites(rules)).toBe(0);
  });
});
