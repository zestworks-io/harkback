import type { BrowserContext, Page, Worker } from "@playwright/test";
import { eventsOf, expect, seedSettings, sendToActiveTab, stubSettings, test, type ChromeApi } from "./harness";

interface StoredSettings {
  onboarded: boolean;
  language: string;
  defaultModelId: string | null;
  localModelId: string | null;
  models: unknown[];
  sites: unknown[];
}

async function storedSettings(sw: Worker): Promise<StoredSettings> {
  return sw.evaluate(
    async () => (await (globalThis as unknown as { chrome: ChromeApi }).chrome.storage.local.get("settings")).settings,
  ) as Promise<StoredSettings>;
}

/** Opens setup in a new tab, with `state` as what Chrome says about its built-in model, and goes to the Model step. */
async function setupAtModelStep(context: BrowserContext, extensionId: string, state: string): Promise<Page> {
  const page = await context.newPage();
  await page.addInitScript((state) => {
    let now = state;
    const create = async () => ((now = "available"), { destroy() {} });
    Object.defineProperty(globalThis, "LanguageModel", { value: { availability: async () => now, create }, configurable: true });
  }, state);
  await page.goto(`chrome-extension://${extensionId}/onboarding.html`);
  await page.locator("[data-hb=next]").click();
  await expect(page.locator("[data-hb=next]")).toBeDisabled();
  await page.locator("[data-hb=consent]").check();
  await page.locator("[data-hb=next]").click();
  await expect(page.locator("[data-hb=panel-model]")).toBeVisible();
  return page;
}

test("setup connects a local model and explains a real sentence with it", async ({ context, sw, stub, extensionId }) => {
  const page = await setupAtModelStep(context, extensionId, "unavailable");
  // Chrome's model cannot run here, so the address of a local model is asked for.
  await page.locator("[data-hb=base-url]").fill(`${stub.url}/v1`);
  await page.locator("[data-hb=test]").click();
  await expect(page.locator("[data-hb=test-result]")).toContainText("Connected");
  await expect(page.locator("[data-hb=model]")).toHaveValue("stub-model");
  await page.locator("[data-hb=next]").click();
  await expect(page.locator("[data-hb=panel-try]")).toBeVisible();
  const settings = await storedSettings(sw);
  expect(settings.onboarded).toBe(true);
  expect(settings.defaultModelId).not.toBeNull();
  expect(settings.localModelId).toBe(settings.defaultModelId);

  await page.locator("[data-hb=try-explain]").click();
  await expect(page.locator("[data-hb=explanation]")).toContainText("attention mechanisms");
  await expect(page.locator("[data-hb=understood]")).toBeEnabled();
  const prompt = stub.requests[0]!.body.messages.map((m) => m.content).join("\n");
  expect(prompt).toContain("dispensing with recurrence and convolutions entirely.");
  const sources = await eventsOf(sw, "source.seen");
  expect(sources.map((e) => e.payload!.source_id)).toEqual(["arxiv:1706.03762"]);
  expect(await eventsOf(sw, "encounter.created")).toHaveLength(1);

  // Another word of the sentence, selected as on a web page; the page's own text is not offered.
  await page.locator("[data-hb=close]").click();
  await page.locator("[data-hb=panel-try] h2").first().dblclick();
  await page.waitForTimeout(300);
  await expect(page.locator("[data-hb=explain-button]")).toHaveCount(0);
  await page.locator("[data-hb=try-sentence]").dblclick({ position: { x: 20, y: 12 } });
  await page.locator("[data-hb=explain-button]").click();
  await expect.poll(() => stub.requests.length).toBe(2);
  await expect(page.locator("[data-hb=card]")).toBeVisible();

  // Going back to choose another model takes the card away.
  await page.locator("[data-hb=back]").click();
  await expect(page.locator("[data-hb=panel-model]")).toBeVisible();
  await expect(page.locator("[data-hb=card]")).toHaveCount(0);

  // Done ends setup in the history, which has the look-up.
  await expect(page.locator("[data-hb=done]")).toBeHidden();
  await page.locator("[data-hb=next]").click();
  await page.locator("[data-hb=done]").click();
  await expect(page).toHaveURL(/\/library\.html$/);
  await expect(page.getByText("attention mechanisms").first()).toBeVisible();
});

test("a model that fails on the last setup step says so, and Back leads to the choice of model", async ({
  context,
  sw,
  stub,
  extensionId,
}) => {
  const page = await setupAtModelStep(context, extensionId, "unavailable");
  await page.locator("[data-hb=base-url]").fill(`${stub.url}/v1`);
  await page.locator("[data-hb=model]").fill("stub-model");
  await page.locator("[data-hb=next]").click();
  stub.queue.push({ status: 401 });
  await page.locator("[data-hb=try-explain]").click();
  await expect(page.locator("[data-hb=error]")).toBeVisible();
  // What the toolbar button opened goes away with the step it belongs to, and is not offered on the others.
  await page.bringToFront();
  await sendToActiveTab(sw, { type: "preview" });
  await expect(page.locator("[data-hb=preview]")).toBeVisible();
  await page.locator("[data-hb=back]").click();
  await expect(page.locator("[data-hb=base-url]")).toHaveValue(`${stub.url}/v1`);
  await expect(page.locator("[data-hb=preview]")).toHaveCount(0);

  // The model that failed is replaced by the next one, not kept beside it.
  await page.locator("[data-hb=model]").fill("other-model");
  await page.locator("[data-hb=next]").click();
  await expect(page.locator("[data-hb=panel-try]")).toBeVisible();
  const settings = await storedSettings(sw);
  expect(settings.models).toEqual([expect.objectContaining({ model: "other-model" })]);
  expect(settings.localModelId).toBe(settings.defaultModelId);
});

test("setup preselects Chrome's built-in model where it can run, and waits until it is downloaded", async ({
  context,
  sw,
  extensionId,
}) => {
  const page = await setupAtModelStep(context, extensionId, "downloadable");
  await expect(page.locator("[data-hb=template] input").first()).toHaveValue("chrome-ai");
  await expect(page.locator("[data-hb=template] input").first()).toBeChecked();
  await expect(page.locator("[data-hb=remote-fields]")).toBeHidden();
  await expect(page.locator("[data-hb=more-in-settings]")).toBeVisible();
  // Without a ready model, going on says so instead of saving a model that cannot answer.
  await page.locator("[data-hb=next]").click();
  await expect(page.locator("[data-hb=test-result]")).toContainText("built-in model");
  await page.locator("[data-hb=builtin-download]").click();
  await expect(page.locator("[data-hb=builtin-result]")).toHaveAttribute("data-state", "ok");
  await page.locator("[data-hb=next]").click();
  await expect(page.locator("[data-hb=panel-try]")).toBeVisible();
  expect((await storedSettings(sw)).models).toEqual([expect.objectContaining({ provider: "chrome-ai", model: "gemini-nano" })]);
});

test("setup takes its message away once what it was about has changed", async ({ context, stub, extensionId }) => {
  const page = await setupAtModelStep(context, extensionId, "downloadable");
  const message = page.locator("[data-hb=test-result]");
  const pickService = (name: string) => page.locator("[data-hb=template] label", { hasText: name }).click();
  await page.locator("[data-hb=next]").click();
  await expect(message).toContainText("built-in model");
  await pickService("Custom");
  await expect(message).toBeHidden();

  // Typing what was missing.
  await page.locator("[data-hb=next]").click();
  await expect(message).toContainText("model name");
  await page.locator("[data-hb=model]").fill("stub-model");
  await expect(message).toBeHidden();

  // A connection that was fine says nothing about another address or service, but still holds for another model name.
  await page.locator("[data-hb=base-url]").fill(`${stub.url}/v1`);
  await page.locator("[data-hb=test]").click();
  await expect(message).toContainText("Connected");
  await page.locator("[data-hb=model]").fill("other");
  await expect(message).toContainText("Connected");
  await page.locator("[data-hb=base-url]").fill(`${stub.url}/v2`);
  await expect(message).toBeHidden();

  // A test still running when another service is picked does not report on it.
  let answer = (): void => undefined;
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/v1/models", async (route) => {
    await held;
    await route.continue();
  });
  await page.locator("[data-hb=base-url]").fill(`${stub.url}/v1`);
  await page.locator("[data-hb=test]").click();
  await expect(message).toContainText("Connecting");
  await pickService("Mistral");
  await expect(message).toBeHidden();
  answer();
  await expect(page.locator("[data-hb=test]")).toBeEnabled();
  await expect(message).toBeHidden();

  // Downloading the built-in model answers the request to get it ready.
  await pickService("Chrome");
  await page.locator("[data-hb=next]").click();
  await expect(message).toContainText("built-in model");
  await page.locator("[data-hb=builtin-download]").click();
  await expect(page.locator("[data-hb=builtin-result]")).toHaveAttribute("data-state", "ok");
  await expect(message).toBeHidden();
});

test("setup falls back to Ollama where Chrome's model cannot run, and does not change the default of someone with a model", async ({
  context,
  sw,
  stub,
  extensionId,
}) => {
  const page = await setupAtModelStep(context, extensionId, "unavailable");
  await expect(page.locator("[data-hb=template] input").first()).toHaveValue("ollama");
  await expect(page.locator("[data-hb=template] input").first()).toBeChecked();
  await page.locator("[data-hb=template] label", { hasText: "Chrome" }).click();
  await expect(page.locator("[data-hb=builtin-result]")).toContainText("Not available on this device");
  // The built-in model's stand-in address never shows up as one to type over.
  await page.locator("[data-hb=template] label", { hasText: "Custom" }).click();
  await expect(page.locator("[data-hb=base-url]")).toHaveValue("http://127.0.0.1:11434/v1");

  await seedSettings(sw, stubSettings(stub.url, { language: "en" }));
  const again = await setupAtModelStep(context, extensionId, "available");
  await expect(again.locator("[data-hb=template] input").first()).toHaveValue("ollama");
});

test("options save site rules and reject an insecure remote model", async ({ context, sw, stub, extensionId }) => {
  await seedSettings(sw, stubSettings(stub.url));
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html#sites`);
  await page.locator("[data-hb=add-site]").click();
  await page.locator("[data-hb=site-pattern]").fill("blog.example.com");
  await page.locator("[data-hb=site-sensitive]").check();
  await page.locator("[data-hb=save]").click();
  await expect(page.locator("[data-hb=status]")).toHaveText("已保存。");
  expect((await storedSettings(sw)).sites).toEqual([{ pattern: "blog.example.com", sensitive: true }]);

  await page.locator("[data-hb=tab-models]").click();
  await page.locator("[data-hb=add-model]").click();
  await page.locator("[data-hb=model-base-url]").last().fill("http://api.example.com/v1");
  await page.locator("[data-hb=model-name]").last().fill("gpt");
  await page.locator("[data-hb=save]").click();
  await expect(page.locator("[data-hb=status]")).toContainText("models[1].baseUrl");
});

test("options pick a provider, which fills the address and decides the format, and keep a custom address", async ({
  context,
  sw,
  stub,
  extensionId,
}) => {
  await seedSettings(sw, stubSettings(stub.url, { language: "en" }));
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  // A new row: the seeded model is the sensitive-source model, which has to stay local.
  await page.locator("[data-hb=add-model]").click();
  const provider = page.locator("[data-hb=model-provider]").last();
  const address = page.locator("[data-hb=model-base-url]").last();
  const modelName = page.locator("[data-hb=model-name]").last();
  await expect(provider).toHaveValue("ollama");
  await expect(page.locator("[data-hb=model-api-type]")).toHaveCount(0);

  await provider.selectOption("anthropic");
  await expect(address).toHaveValue("https://api.anthropic.com/v1");
  await expect(modelName).toHaveAttribute("placeholder", "claude-sonnet-5-5");

  await provider.selectOption("grok");
  await expect(address).toHaveValue("https://api.x.ai/v1");

  await provider.selectOption("custom");
  await address.fill("https://llm.blog.example.com/v1");
  await expect(provider).toHaveValue("custom");

  await modelName.fill("some-model");
  await page.locator("[data-hb=save]").click();
  await expect(page.locator("[data-hb=status]")).toHaveText("Saved.");
  const saved = ((await storedSettings(sw)) as unknown as { models: { baseUrl: string; provider: string; model: string }[] }).models;
  expect(saved[1]).toMatchObject({ baseUrl: "https://llm.blog.example.com/v1", provider: "custom", model: "some-model" });
});

test("options switch the interface and the explanation language", async ({ context, sw, stub, extensionId }) => {
  await seedSettings(sw, stubSettings(stub.url, { language: "en" }));
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html#general`);
  await expect(page.locator("h1")).toHaveText("Harkback settings");

  await page.getByLabel("Interface language").selectOption("ja");
  await expect(page.locator("h1")).toHaveText("Harkback の設定");
  await page.getByLabel("解説の言語").selectOption("ko");

  await page.locator("[data-hb=save]").click();
  await expect(page.locator("[data-hb=status]")).toHaveText("保存しました。");
  const saved = (await storedSettings(sw)) as unknown as { language: string; explainLanguage: string };
  expect(saved).toMatchObject({ language: "ja", explainLanguage: "ko" });
});

test("options show that a connection is being tested, then the result", async ({ context, sw, stub, extensionId }) => {
  await seedSettings(sw, stubSettings(stub.url, { language: "en" }));
  const page = await context.newPage();
  await page.route("**/v1/models", async (route) => {
    await new Promise((r) => setTimeout(r, 700));
    await route.continue();
  });
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.locator("[data-hb=add-model]").click();
  await page.locator("[data-hb=model-base-url]").last().fill(`${stub.url}/v1`);
  const test = page.locator("[data-hb=model-test]").last();
  const result = page.locator("[data-hb=model-result]").last();
  await test.click();
  await expect(result).toHaveAttribute("data-spin", "");
  await expect(result).toContainText("Connecting");
  await expect(test).toBeDisabled();
  await expect(result).toContainText("Connected");
  await expect(result).not.toHaveAttribute("data-spin", "");
  await expect(test).toBeEnabled();
});

test("options in Arabic read right to left", async ({ context, sw, stub, extensionId }) => {
  await seedSettings(sw, stubSettings(stub.url, { language: "en" }));
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html#general`);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

  await page.getByLabel("Interface language").selectOption("ar");
  await expect(page.locator("h1")).toHaveText("إعدادات Harkback");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  // Nothing sticks out past the right edge, which is where the page starts.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("options: Saved. goes away after a few seconds, and a warning stays", async ({ context, sw, stub, extensionId }) => {
  await seedSettings(sw, stubSettings(stub.url, { language: "en" }));
  const page = await context.newPage();
  // The page's timers run on a fake clock, moved on by hand, so the test does not wait out the seconds.
  await page.clock.install();
  await page.goto(`chrome-extension://${extensionId}/options.html#general`);
  const status = page.locator("[data-hb=status]");
  const save = async (shows: string | RegExp) => {
    await page.locator("[data-hb=save]").click();
    await expect(status).toContainText(shows);
  };

  await save("Saved.");
  await page.clock.runFor(3500);
  await expect(status).toHaveText("Saved.");
  await page.clock.runFor(600);
  await expect(status).toHaveText("");

  // Saving again restarts the time: the first save's timer does not clear the second "Saved." early.
  await save("Saved.");
  await page.clock.runFor(2500);
  await save("Saved.");
  await page.clock.runFor(2500);
  await expect(status).toHaveText("Saved.");
  await page.clock.runFor(1600);
  await expect(status).toHaveText("");

  // A warning stays, and a "Saved." timer from before does not clear it.
  await save("Saved.");
  await page.locator("[data-hb=tab-models]").click();
  await page.locator("[data-hb=add-model]").click();
  await page.locator("[data-hb=model-base-url]").last().fill("http://api.example.com/v1");
  await page.locator("[data-hb=model-name]").last().fill("gpt");
  await save("Please check:");
  await page.clock.runFor(60_000);
  await expect(status).toContainText("Please check:");
});

test("options: saving clears what a suggestion button said", async ({ context, sw, stub, extensionId }) => {
  await seedSettings(sw, stubSettings(stub.url, { language: "en" }));
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html#sites`);
  // The browser's permission prompt cannot be answered from a test; grant the new sites as if the reader had.
  await page.evaluate(() => {
    const chrome = (globalThis as unknown as { chrome: { permissions: { request: (o: unknown) => Promise<boolean> } } }).chrome;
    chrome.permissions.request = () => Promise.resolve(true);
  });
  const note = page.locator("[data-hb=suggest-note]");
  await page.locator("[data-hb=add-youtube]").click();
  await expect(note).toContainText("Save to grant site access");
  await page.locator("[data-hb=save]").click();
  await expect(page.locator("[data-hb=status]")).toHaveText("Saved.");
  await expect(note).toHaveText("");
});

test("options: a site switch goes not set, on, off and back, and only on looks ticked", async ({ context, sw, stub, extensionId }) => {
  await seedSettings(sw, stubSettings(stub.url, { language: "en" }));
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html#sites`);
  await page.locator("[data-hb=add-site]").click();
  // A host the test build is already allowed on, so saving asks for nothing.
  await page.locator("[data-hb=site-pattern]").fill("blog.example.com");
  const auto = page.locator("[data-hb=site-auto]");
  const look = () =>
    auto.evaluate((el: HTMLInputElement) => ({
      state: el.dataset.state,
      checked: el.checked,
      indeterminate: el.indeterminate,
      background: getComputedStyle(el).backgroundColor,
      mark: getComputedStyle(el, "::before").content,
    }));
  const saved = async () => {
    await page.locator("[data-hb=save]").click();
    await expect(page.locator("[data-hb=status]")).toHaveText("Saved.");
    const s = (await sw.evaluate(
      async () => (await (globalThis as unknown as { chrome: ChromeApi }).chrome.storage.local.get("settings")).settings,
    )) as {
      sites: Record<string, unknown>[];
    };
    return s.sites[0]!;
  };

  const empty = await look();
  expect(empty).toMatchObject({ state: "unset", checked: false, indeterminate: true, mark: "none" });
  expect("autoScan" in (await saved())).toBe(false);

  await auto.click();
  const on = await look();
  expect(on).toMatchObject({ state: "on", checked: true, indeterminate: false, mark: '"✓"' });
  // Only "on" is filled.
  expect(on.background).not.toBe(empty.background);
  expect((await saved()).autoScan).toBe(true);

  await auto.click();
  const off = await look();
  expect(off).toMatchObject({ state: "off", checked: false, indeterminate: false, mark: '"✕"' });
  expect(off.background).toBe(empty.background);
  expect((await saved()).autoScan).toBe(false);

  // Space toggles it like a click.
  await auto.focus();
  await page.keyboard.press("Space");
  expect(await look()).toMatchObject({ state: "unset", checked: false, indeterminate: true, mark: "none" });
  expect("autoScan" in (await saved())).toBe(false);
  // Saving draws the rows again; focus the new switch.
  await auto.focus();
  await page.keyboard.press("Space");
  expect(await look()).toMatchObject({ state: "on", checked: true });
});
