import type { Page, Worker } from "@playwright/test";
import { expect, readEvents, seedSettings, sendToActiveTab, stubSettings, test, waitForSiteScript, type ChromeApi } from "./harness";
import type { StubReply } from "./stub-server";

const readerUrl = (extensionId: string, src: string) => `chrome-extension://${extensionId}/reader.html?src=${encodeURIComponent(src)}`;
/** Where screenshots of the feature are saved when HB_SHOTS names a folder. */
const shots = process.env.HB_SHOTS;

const figureReply: StubReply = {
  body: [
    "<gist>The adapter gets most of the way to full fine-tuning: 75% against 85%, with frozen weights at 45%.</gist>",
    "<read>",
    "- Each bar is one way of training the same model.",
    "- Taller bars mean higher accuracy on the held-out tasks.",
    "</read>",
  ].join("\n"),
};

/**
 * The browser shows the extension the tab only after the reader starts it from the menu, a shortcut or the toolbar, which
 * a test cannot do; the screenshot it would take is taken here instead.
 */
async function stubCapture(sw: Worker, page: Page): Promise<void> {
  const image = `data:image/png;base64,${(await page.screenshot()).toString("base64")}`;
  await sw.evaluate((image) => {
    const tabs = (globalThis as unknown as { chrome: ChromeApi & { tabs: Record<string, unknown> } }).chrome.tabs;
    Object.defineProperty(tabs, "captureVisibleTab", { configurable: true, writable: true, value: async () => image });
  }, image);
}

/** Starts picking a figure the way the shortcut does, retrying while the content script is still starting. */
async function startPicking(page: Page, sw: Worker): Promise<void> {
  await page.bringToFront();
  await expect(async () => {
    await sendToActiveTab(sw, { type: "explain-figure" });
    await expect(page.locator("[data-hb=figure-picker]")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
}

/** Drags a box from one point to another in small steps, optionally saving a screenshot half way. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, shot?: string): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  if (shot) await page.screenshot({ path: shot });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}

/** Settings under which the blog has a content script from the start, as a site the reader turned on would. */
const blogSettings = (url: string) => stubSettings(url, { language: "en", sites: [{ pattern: "blog.example.com", autoScan: true }] });

/** Whether the card's actions (and its close button) fit on one row. */
const oneRow = (card: ReturnType<Page["locator"]>) =>
  card.evaluate((el) => {
    const tops = [...el.querySelectorAll(".hb-footer > button")].map((b) => Math.round(b.getBoundingClientRect().top));
    return tops.length >= 3 && new Set(tops).size === 1;
  });

const encounters = async (sw: Worker) => (await readEvents(sw)).filter((e) => e.type.startsWith("encounter."));

test("explains a figure on a web page from its text and caption, and records nothing", async ({ context, sw, stub }) => {
  await seedSettings(sw, blogSettings(stub.url));
  await waitForSiteScript(sw, "blog.example.com");
  stub.queue.push(figureReply, { body: "Because its weights never adapt to the tasks." });
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("https://blog.example.com/figure/adapters");
  const chart = (await page.locator("#chart").boundingBox())!;
  await stubCapture(sw, page);
  await startPicking(page, sw);
  await drag(
    page,
    { x: chart.x - 2, y: chart.y - 2 },
    { x: chart.x + chart.width + 2, y: chart.y + chart.height + 2 },
    shots && `${shots}/picker-mid-drag.png`,
  );

  const card = page.locator("[data-hb=card]");
  await expect(card.locator("[data-hb=figure-gist]")).toHaveText(/75% against 85%/, { timeout: 60_000 });
  await expect(card.locator("[data-hb=figure-crop]")).toBeVisible();
  const drawn = await card.locator("[data-hb=figure-crop]").evaluate((c: HTMLCanvasElement) => c.width > 100 && c.height > 50);
  expect(drawn).toBe(true);
  await expect(card.locator("[data-hb=figure-caption]")).toHaveText(
    "Figure 1: Accuracy of frozen, adapter and fully fine-tuned models on the held-out tasks.",
  );
  await expect(card.locator("[data-hb=figure-read] li")).toHaveText([
    "Each bar is one way of training the same model.",
    "Taller bars mean higher accuracy on the held-out tasks.",
  ]);
  await expect(card.locator("[data-hb=note]")).toContainText("the picture was not sent");
  expect(await oneRow(card)).toBe(true);
  await expect(card.locator("[data-hb=understood]")).toHaveCount(0);
  if (shots) await page.screenshot({ path: `${shots}/web-card-light.png` });
  await card.locator("[data-hb=figure-text] summary").click();
  await expect(card.locator("[data-hb=figure-text] pre")).toContainText("Adapter");

  // The model got the text read from the chart, its caption and the sentence that refers to it, and no picture.
  expect(stub.requests).toHaveLength(1);
  const sent = stub.requests[0]!.body.messages.map((m) => m.content).join("\n");
  expect(sent).toContain("Figure 1: Accuracy of frozen, adapter and fully fine-tuned models");
  expect(sent).toContain("As Figure 1 shows, the adapter closes most of the gap");
  expect(sent).not.toContain("Figure 2, not shown here");
  expect(sent).toMatch(/<figure_text>[\s\S]*Adapter[\s\S]*<\/figure_text>/);
  expect(sent).not.toContain("data:image");

  // A follow-up question is answered, and nothing of it is recorded either.
  await card.locator("[data-hb=followup-open]").click();
  await card.locator("input").fill("Why is the frozen model lower?");
  await card.locator("input").press("Enter");
  await expect(card).toContainText("never adapt to the tasks");
  expect(stub.requests).toHaveLength(2);
  expect(await encounters(sw)).toEqual([]);
});

test("Esc cancels picking, and nothing is read or sent", async ({ context, sw, stub }) => {
  await seedSettings(sw, blogSettings(stub.url));
  await waitForSiteScript(sw, "blog.example.com");
  const page = await context.newPage();
  await page.goto("https://blog.example.com/figure/adapters");
  await startPicking(page, sw);
  await expect(page.locator("[data-hb=figure-picker]")).toContainText("Drag a box over the figure");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-hb=figure-picker]")).toHaveCount(0);
  await expect(page.locator("[data-hb=card]")).toHaveCount(0);
  expect(stub.requests).toHaveLength(0);
});

/** Viewport position of a word in the reader's text layer. */
async function wordAt(page: Page, word: string): Promise<{ x: number; y: number; right: number; bottom: number }> {
  const at = await page.evaluate((w) => {
    const walker = document.createTreeWalker(document.getElementById("pages")!, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const i = node.data.indexOf(w);
      if (i < 0) continue;
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + w.length);
      const r = range.getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
    }
    return null;
  }, word);
  if (!at) throw new Error(`"${word}" is not in the text layer`);
  return at;
}

test("explains a figure in a PDF from the text drawn in it, without OCR", async ({ context, sw, stub, extensionId }) => {
  await seedSettings(sw, stubSettings(stub.url, { language: "en" }));
  stub.queue.push(figureReply);
  const page = await context.newPage();
  await page.goto(readerUrl(extensionId, `${stub.url}/pdf/figure.pdf`));
  await expect(page.locator(".textLayer")).toContainText("Frozen");
  const top = await wordAt(page, "100%");
  const left = await wordAt(page, "Accuracy");
  const bottom = await wordAt(page, "Frozen");
  const right = await wordAt(page, "Full");

  await page.locator("#scanbar-figure").click();
  await expect(page.locator("[data-hb=figure-picker]")).toBeVisible();
  await drag(page, { x: left.x - 8, y: top.y - 12 }, { x: right.right + 60, y: bottom.bottom + 4 });

  const card = page.locator("[data-hb=card]");
  await expect(card.locator("[data-hb=figure-gist]")).toHaveText(/75% against 85%/, { timeout: 30_000 });
  await expect(card.locator("[data-hb=figure-crop]")).toBeVisible();
  await expect(card.locator("[data-hb=figure-caption]")).toHaveText(
    "Figure 1: Accuracy of frozen, adapter and fully fine-tuned models on the held-out tasks.",
  );
  await expect(card.locator("[data-hb=figure-read] li")).toHaveCount(2);
  if (shots) await page.screenshot({ path: `${shots}/pdf-card.png` });
  await card.locator("[data-hb=figure-text] summary").click();
  await expect(card.locator("[data-hb=figure-text] pre")).toContainText("Frozen Adapter Full");

  const sent = stub.requests[0]!.body.messages.map((m) => m.content).join("\n");
  expect(sent).toContain("As Figure 1 shows, the adapter closes most of the gap");
  expect(sent).toMatch(/<figure_text>[\s\S]*85%[\s\S]*<\/figure_text>/);
  // Text drawn in the PDF is exact: OCR was not needed, so nothing warns that the reading may be wrong.
  expect(sent).not.toContain("The OCR was unsure");
  // No scanned page was read either.
  await expect(page.locator("#scanbar-status")).not.toContainText("Reading");
  expect(await encounters(sw)).toEqual([]);
});

for (const language of ["de", "fr"]) {
  test(`keeps a figure card's actions on one row in ${language}`, async ({ context, sw, stub }) => {
    await seedSettings(sw, { ...blogSettings(stub.url), language });
    await waitForSiteScript(sw, "blog.example.com");
    stub.queue.push(figureReply);
    const page = await context.newPage();
    await page.goto("https://blog.example.com/figure/adapters");
    const chart = (await page.locator("#chart").boundingBox())!;
    await stubCapture(sw, page);
    await startPicking(page, sw);
    await drag(page, { x: chart.x, y: chart.y }, { x: chart.x + chart.width, y: chart.y + chart.height });
    const card = page.locator("[data-hb=card]");
    await expect(card.locator("[data-hb=reexplain]")).toBeVisible({ timeout: 60_000 });
    expect(await oneRow(card)).toBe(true);
  });
}
