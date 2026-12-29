import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { UI_LANGUAGES } from "../src/lib/ui/languages";

const root = join(__dirname, "../../..");
const locales = join(__dirname, "../public/_locales");
const store = join(root, "store");
const listings = readdirSync(store).flatMap((f) => /^listing\.(.+)\.md$/.exec(f)?.[1] ?? []);
const read = (lang: string) => readFileSync(join(store, `listing.${lang}.md`), "utf8");
const bullets = (text: string) => text.split("\n").filter((l) => l.startsWith("• ")).length;

describe("store listings", () => {
  it("exist, with a name and summary in the package, for every interface language", () => {
    const expected = UI_LANGUAGES.map((l) => (l.code === "zh" ? "zh-CN" : l.code)).sort();
    expect([...listings].sort()).toEqual(expected);
    expect(
      readdirSync(locales)
        .map((d) => d.replace("_", "-"))
        .sort(),
    ).toEqual(expected);
  });

  it.each(listings)("%s: the package's name and summary are the listing's, within the store's limits", (lang) => {
    const messages = JSON.parse(readFileSync(join(locales, lang.replace("-", "_"), "messages.json"), "utf8")) as Record<
      string,
      { message: string }
    >;
    const lines = read(lang).split("\n");
    const name = messages.extName!.message;
    const summary = messages.extDescription!.message;
    expect(name).toMatch(/^Harkback\s?[:：]/);
    expect(name.length).toBeLessThanOrEqual(75);
    expect(summary.length).toBeLessThanOrEqual(132);
    expect(lines[2]!.replace(/^\*\*[^*]+\*\*\s?/, "")).toBe(name);
    expect(lines[5]).toBe(summary);
  });

  it.each(listings)("%s: the description names figures, lists no site names as keywords, and is as complete as the English one", (lang) => {
    const text = read(lang);
    expect(text).toContain("Alt+Shift+F");
    // The store rejected a submission for "keyword spam" because of a list of sites like these.
    for (const name of ["MDN", "PyTorch", "Stack Overflow", "Hacker News", "Coursera", "PubMed"]) expect(text).not.toContain(name);
    expect(bullets(text)).toBe(bullets(read("en")));
    // The store's limit for a description.
    expect(text.length).toBeLessThan(16_000);
  });
});
