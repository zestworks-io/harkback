import type { BrowserContext, Page, Worker } from "@playwright/test";
import { eventsOf, expect, seedSettings, stubSettings, test, waitForSiteScript } from "./harness";

const URL_ = "https://en.wikipedia.org/wiki/Softmax_function";
const SOFTMAX = "\\sigma (\\mathbf {z} )_{i}={\\frac {e^{z_{i}}}{\\sum _{j=1}^{K}e^{z_{j}}}}";
const softmaxReply = {
  body: '<gist>Each score is raised to e and divided by the sum of all of them.</gist><symbols>[{"tex":"z_{i}","meaning":"the i-th score","source":"standard","quote":null}]</symbols>',
};

/** Opens the page once the settings change has registered the content script for Wikipedia. */
async function openSoftmax(context: BrowserContext, sw: Worker): Promise<Page> {
  await waitForSiteScript(sw, "wikipedia.org");
  const page = await context.newPage();
  await page.goto(URL_);
  // The content script starts once the page is idle; select until its button answers.
  await expect(async () => {
    await page.locator("#w-score").dblclick();
    await expect(page.locator("[data-hb=explain-button]")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 8000 });
  await page.evaluate(() => getSelection()!.removeAllRanges());
  return page;
}

test("a Wikipedia formula drawn by MathJax, dragged across with the word before it, gets the formula card and is not recorded", async ({
  context,
  sw,
  stub,
}) => {
  await seedSettings(sw, stubSettings(stub.url, { sites: [{ pattern: "wikipedia.org", autoScan: true }] }));
  const page = await openSoftmax(context, sw);
  stub.queue.push(softmaxReply);

  // Drag with the mouse from the start of "with" to past the end of the drawing, as a reader does.
  const word = (await page.locator("#w-with").boundingBox())!;
  const drawing = (await page.locator("#eq-drawing svg").boundingBox())!;
  await page.mouse.move(word.x + 1, word.y + word.height / 2);
  await page.mouse.down();
  await page.mouse.move(drawing.x + drawing.width / 2, drawing.y + drawing.height / 2, { steps: 5 });
  await page.mouse.move(drawing.x + drawing.width + 20, drawing.y + drawing.height - 2, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => getSelection()!.toString())).toContain("with");

  await page.locator("[data-hb=explain-button]").click();
  const card = page.locator("[data-hb=card]");
  await expect(card.locator("[data-hb=formula-gist]")).toContainText("Each score is raised to e");
  await expect(card.locator("[data-hb=formula] math")).toHaveCount(1);
  const prompt = stub.requests.at(-1)!.body.messages.at(-1)!.content;
  expect(prompt).toContain(`Formula: <formula>${SOFTMAX}</formula>`);
  expect(prompt).not.toContain("<selected>with</selected>");
  await expect(card.locator("[data-hb=reexplain]")).toBeVisible();
  expect(await eventsOf(sw, "encounter.created")).toHaveLength(0);
});

test("a word near a Wikipedia formula is still explained as a term", async ({ context, sw, stub }) => {
  await seedSettings(sw, stubSettings(stub.url, { sites: [{ pattern: "wikipedia.org", autoScan: true }] }));
  const page = await openSoftmax(context, sw);
  await page.locator("#w-softmax").dblclick();
  await page.locator("[data-hb=explain-button]").click();
  await expect(page.locator("[data-hb=understood]")).toBeEnabled();
  const prompt = stub.requests.at(-1)!.body.messages.at(-1)!.content;
  expect(prompt).not.toContain("<formula>");
  const [enc] = await eventsOf(sw, "encounter.created");
  expect(enc!.payload).toMatchObject({ selection: "softmax" });
});
