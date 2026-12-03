import { describe, expect, it } from "vitest";
import {
  addSuggestedSites,
  addVideoSites,
  effectiveRule,
  hostPermissionPatterns,
  normalizePattern,
  SUGGESTED_RESEARCH_SITES,
  VIDEO_SITES,
} from "../../src/lib/source/site-rules";
import type { SiteRule } from "../../src/lib/storage/settings";

describe("video sites", () => {
  it("are valid patterns that cover the watch page", () => {
    for (const p of VIDEO_SITES) {
      expect(normalizePattern(p)).toBe(p);
      expect(hostPermissionPatterns(p)).toEqual([`*://${p}/*`, `*://*.${p}/*`]);
    }
    const rules: SiteRule[] = [];
    expect(addVideoSites(rules)).toBe(VIDEO_SITES.length);
    expect(effectiveRule(rules, "https://www.youtube.com/watch?v=dQw4w9WgXcQ").autoScan).toBe(true);
  });

  it("cover the lecture sites' video pages", () => {
    const rules: SiteRule[] = [];
    addVideoSites(rules);
    for (const url of [
      "https://www.coursera.org/learn/ml/lecture/abc",
      "https://learning.edx.org/course/course-v1:x/block-v1:y",
      "https://uni.hosted.panopto.com/Panopto/Pages/Viewer.aspx?id=1",
    ])
      expect(effectiveRule(rules, url).autoScan).toBe(true);
  });

  it("are not scanned until added, and are not among the research sites", () => {
    expect(effectiveRule([], "https://www.youtube.com/watch?v=dQw4w9WgXcQ").autoScan).toBe(false);
    for (const p of VIDEO_SITES) expect(SUGGESTED_RESEARCH_SITES).not.toContain(p);
    const rules: SiteRule[] = [];
    addSuggestedSites(rules);
    expect(effectiveRule(rules, "https://www.youtube.com/watch?v=dQw4w9WgXcQ").autoScan).toBe(false);
  });

  it("add nothing twice and leave a rule the reader already has alone", () => {
    const rules: SiteRule[] = [{ pattern: "YouTube.com", sensitive: true }];
    expect(addVideoSites(rules)).toBe(VIDEO_SITES.length - 1);
    expect(rules[0]).toEqual({ pattern: "YouTube.com", sensitive: true });
    expect(addVideoSites(rules)).toBe(0);
  });

  it("keep a sensitive rule in force for a video", () => {
    const rules: SiteRule[] = [{ pattern: "youtube.com", autoScan: true, sensitive: true }];
    expect(effectiveRule(rules, "https://www.youtube.com/watch?v=dQw4w9WgXcQ").sensitive).toBe(true);
  });
});
