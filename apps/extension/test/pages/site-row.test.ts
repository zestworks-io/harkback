// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { triState } from "../../src/lib/pages/form";
import { siteRow } from "../../src/lib/pages/site-row";
import { DEFAULT_SETTINGS, type Settings, type SiteRule } from "../../src/lib/storage/settings";

const titles = { unset: "U", on: "N", off: "F" };
const look = (el: HTMLInputElement) => ({ state: el.dataset.state, checked: el.checked, indeterminate: el.indeterminate, title: el.title });

describe("triState", () => {
  it("goes unset → on → off → unset, ticked only when on", () => {
    const seen: (boolean | undefined)[] = [];
    const el = triState(undefined, (v) => seen.push(v), titles);
    expect(el.dataset.tri).toBe("");
    expect(look(el)).toEqual({ state: "unset", checked: false, indeterminate: true, title: "U" });
    el.click();
    expect(look(el)).toEqual({ state: "on", checked: true, indeterminate: false, title: "N" });
    el.click();
    expect(look(el)).toEqual({ state: "off", checked: false, indeterminate: false, title: "F" });
    el.click();
    expect(look(el)).toEqual({ state: "unset", checked: false, indeterminate: true, title: "U" });
    expect(seen).toEqual([true, false, undefined]);
  });

  it("starts in the state it is given", () => {
    expect(look(triState(true, () => {}, titles)).state).toBe("on");
    expect(look(triState(false, () => {}, titles))).toMatchObject({ state: "off", checked: false });
  });

  it("keeps the attributes it is given", () => {
    expect(triState(undefined, () => {}, titles, { "data-hb": "x" }).getAttribute("data-hb")).toBe("x");
  });
});

describe("siteRow", () => {
  const settings = (): Settings => structuredClone({ ...DEFAULT_SETTINGS, language: "en" as const });

  it("draws a new rule's switches unset and unchecked", () => {
    const draft = settings();
    const rule: SiteRule = { pattern: "" };
    draft.sites.push(rule);
    const row = siteRow(draft, rule, 0, () => {});
    for (const hb of ["site-auto", "site-sensitive", "site-disabled"]) {
      const el = row.querySelector<HTMLInputElement>(`[data-hb=${hb}]`)!;
      expect(look(el)).toMatchObject({ state: "unset", checked: false, indeterminate: true });
      expect(el.title).toMatch(/^Not set/);
    }
  });

  it("saves each click into the rule: undefined, true, false, and back", () => {
    const draft = settings();
    const rule: SiteRule = { pattern: "example.com" };
    draft.sites.push(rule);
    const auto = siteRow(draft, rule, 0, () => {}).querySelector<HTMLInputElement>("[data-hb=site-auto]")!;
    expect("autoScan" in rule).toBe(false);
    auto.click();
    expect(rule.autoScan).toBe(true);
    auto.click();
    expect(rule.autoScan).toBe(false);
    auto.click();
    expect("autoScan" in rule).toBe(false);
  });

  it("draws a saved rule in its states", () => {
    const draft = settings();
    const rule: SiteRule = { pattern: "example.com", autoScan: true, sensitive: false };
    draft.sites.push(rule);
    const row = siteRow(draft, rule, 0, () => {});
    const state = (hb: string) => row.querySelector<HTMLInputElement>(`[data-hb=${hb}]`)!.dataset.state;
    expect([state("site-auto"), state("site-sensitive"), state("site-disabled")]).toEqual(["on", "off", "unset"]);
  });
});
