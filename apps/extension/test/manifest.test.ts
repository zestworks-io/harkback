import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const out = "apps/extension/.output/chrome-mv3";
// Only meaningful right after a production build (an e2e build may write to the same folder).
const enabled = process.env.HB_CHECK_BUILD === "1" && existsSync(join(out, "manifest.json"));

describe.skipIf(!enabled)("production manifest", () => {
  const manifest = enabled ? JSON.parse(readFileSync(join(out, "manifest.json"), "utf8")) : {};

  it("asks for no host access up front and exposes nothing to web pages", () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest).toMatchObject({ name: "__MSG_extName__", description: "__MSG_extDescription__", default_locale: "en" });
    expect(existsSync(join(out, "_locales/zh_CN/messages.json"))).toBe(true);
    expect(manifest.host_permissions ?? []).toEqual([]);
    expect(manifest.optional_host_permissions).toEqual(["*://*/*", "file:///*"]);
    expect(manifest.web_accessible_resources).toBeUndefined();
    expect(manifest.externally_connectable).toBeUndefined();
    // Entrypoint names like "history" or "newtab" silently become browser page overrides.
    expect(manifest.chrome_url_overrides).toBeUndefined();
    expect(manifest.content_scripts).toEqual([expect.objectContaining({ matches: ["https://arxiv.org/*"] })]);
    expect(manifest.commands["explain-selection"].suggested_key.default).toBe("Alt+Shift+E");
    expect(manifest.commands["preview-page"].suggested_key.default).toBe("Alt+Shift+P");
    expect(manifest.commands["explain-figure"].suggested_key.default).toBe("Alt+Shift+F");
    expect(manifest.permissions).toContain("activeTab");
  });

  it("keeps the schema library and OCR out of the script injected into web pages", () => {
    const file = join(out, "content-scripts/content.js");
    const code = readFileSync(file, "utf8");
    expect(code).not.toContain("ZodError");
    // Figures are read in the offscreen document; the page only draws the box and the card.
    expect(code).not.toMatch(/tesseract|createWorker|traineddata/i);
    expect(statSync(file).size).toBeLessThan(172_000);
  });

  it("carries no address of a script hosted elsewhere (Manifest V3 forbids remote code)", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? files(join(dir, e.name)) : /\.([mc]?js|html)$/.test(e.name) ? [join(dir, e.name)] : [],
      );
    // A script or WebAssembly file named in full, or any address on a package CDN however the rest is put together.
    // Project homepages such as github.com/naptha/tesseract.js are links, not code.
    const remote =
      /https?:\/\/(?!(?:www\.)?(?:github|gitlab)\.com\/)[^\s"'`)]*?\.(?:[mc]?js|wasm)(?=[?#\s"'`)]|$)|https?:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|esm\.run|cdn\.skypack\.dev)\/[^\s"'`)]*/g;
    const offenders = files(out).flatMap((f) => (readFileSync(f, "utf8").match(remote) ?? []).map((u) => `${f}: ${u}`));
    expect(offenders).toEqual([]);
  });

  it("uses closed shadow roots in the production content script", () => {
    const dir = join(out, "content-scripts");
    const code = readdirSync(dir)
      .filter((f) => f.endsWith(".js"))
      .map((f) => readFileSync(join(dir, f), "utf8"))
      .join("\n");
    expect(code).toContain("attachShadow");
    // The mode reaches attachShadow through a variable; minifiers may quote the literal with any quote style.
    expect(code).toMatch(/["'`]closed["'`]/);
    expect(code).not.toMatch(/["'`]open["'`]/);
  });
});
