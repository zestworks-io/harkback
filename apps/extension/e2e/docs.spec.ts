import type { Page } from "@playwright/test";
import { eventsOf, expect, seedSettings, selectAndExplain, stubSettings, test, waitForSiteScript } from "./harness";

const DOCS = "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise";
/** Another page of the same docs, so the name looked up on the first one is met again. */
const OTHER = "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function";

async function openDocs(page: Page): Promise<void> {
  await page.goto(DOCS);
  // The content script starts once the page is idle; select until its button answers.
  await expect(async () => {
    await page.locator("#w-callback").dblclick();
    await expect(page.locator("[data-hb=explain-button]")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 8000 });
}

test("a name looked up in code on a docs page is underlined only where it is written the same way", async ({ context, sw, stub }) => {
  await seedSettings(sw, stubSettings(stub.url, { sites: [{ pattern: "developer.mozilla.org", autoScan: true }] }));
  await waitForSiteScript(sw, "developer.mozilla.org");
  const first = await context.newPage();
  await openDocs(first);
  await selectAndExplain(first, "#c-promise");
  await expect(first.locator("[data-hb=understood]")).toBeEnabled();
  const [enc] = await eventsOf(sw, "encounter.created");
  expect(enc!.payload).toMatchObject({ selection: "Promise", flags: ["selected_in_code"] });

  // The first place the name is met as written: the head of a path in inline code. Not the verb or the plural before it, and
  // not the code sample, which is never underlined. As in devblog.spec, the page is visited again until its scan has run.
  const page = await context.newPage();
  await expect(async () => {
    await page.goto(OTHER);
    await expect(page.locator("[data-hb=mark]")).toHaveCount(1, { timeout: 4000 });
  }).toPass({ timeout: 30_000 });
  const mark = (await page.locator("[data-hb=mark]").boundingBox())!;
  const all = (await page.locator("#c-all").boundingBox())!;
  expect(mark.x).toBeCloseTo(all.x, 0);
  expect(mark.y).toBeGreaterThanOrEqual(all.y);
  expect(mark.y).toBeLessThanOrEqual(all.y + all.height);
});

test("a word looked up in the prose of a docs page is not flagged as code", async ({ context, sw, stub }) => {
  await seedSettings(sw, stubSettings(stub.url, { sites: [{ pattern: "developer.mozilla.org", autoScan: true }] }));
  await waitForSiteScript(sw, "developer.mozilla.org");
  const page = await context.newPage();
  await openDocs(page);
  await page.locator("[data-hb=explain-button]").click();
  await expect(page.locator("[data-hb=understood]")).toBeEnabled();
  const [enc] = await eventsOf(sw, "encounter.created");
  expect(enc!.payload).toMatchObject({ selection: "callback", flags: [] });
});

test("the Sites tab adds the docs, Wikipedia and forum sites", async ({ context, sw, stub, extensionId }) => {
  await seedSettings(sw, stubSettings(stub.url, { language: "en" }));
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html#sites`);
  await page.locator("[data-hb=suggest-reference]").click();
  const patterns = await page.locator("[data-hb=site-pattern]").evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value));
  expect(patterns).toEqual(expect.arrayContaining(["developer.mozilla.org", "wikipedia.org", "stackoverflow.com", "news.ycombinator.com"]));
  await expect(page.getByText("Added 15 sites.")).toBeVisible();
  await page.locator("[data-hb=suggest-reference]").click();
  await expect(page.getByText("These sites already have rules.")).toBeVisible();
});
