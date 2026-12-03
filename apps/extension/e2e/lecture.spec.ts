import type { Page } from "@playwright/test";
import { eventsOf, expect, openArxiv, seedSettings, selectAndExplain, stubSettings, test } from "./harness";

const LECTURE = "https://lectures.example.com/week-3/talk";
const SITES = { sites: [{ pattern: "lectures.example.com", autoScan: true }] };

/** The reader has looked up LoRA in a paper, so it is a term to meet again. */
async function knowLora(context: Parameters<typeof openArxiv>[0]): Promise<void> {
  const paper = await openArxiv(context, "2106.09685");
  await selectAndExplain(paper, "#t-lora");
  await expect(paper.locator("[data-hb=understood]")).toBeEnabled();
  await paper.close();
}

/** Moves the video to `seconds`, where the browser makes that time's cues active. */
async function seek(page: Page, seconds: number): Promise<void> {
  await page.evaluate(async (t) => {
    const video = document.querySelector("video")!;
    if (video.readyState < 1) await new Promise((r) => video.addEventListener("loadedmetadata", r, { once: true }));
    video.currentTime = t;
  }, seconds);
}

const strip = (page: Page) => page.locator("[data-hb-captions]");

test("draws the caption track, underlines a known term in it and explains it at its time", async ({ context, sw, stub }) => {
  await seedSettings(sw, stubSettings(stub.url, SITES));
  await knowLora(context);

  const lecture = await context.newPage();
  await expect(async () => {
    await lecture.goto(LECTURE);
    await seek(lecture, 5);
    await expect(strip(lecture)).toContainText("LoRA", { timeout: 4000 });
  }).toPass({ timeout: 25_000 });

  // The browser's caption menu still has the track on; its drawing is hidden by a style, and Harkback's line shows the cue
  // without its markup.
  expect(await lecture.evaluate(() => document.querySelector("video")!.textTracks[0]!.mode)).toBe("showing");
  await expect(lecture.locator("video[data-hb-cues-hidden]")).toHaveCount(1);
  await expect(strip(lecture).locator("div")).toHaveText(["we fine-tune with", "LoRA"]);
  // While captions are on only they are read: one underline, in the caption, none in the page's text.
  await expect(lecture.locator("[data-hb=mark]")).toHaveCount(1);

  await seek(lecture, 1);
  await expect(strip(lecture)).toHaveText("nothing to see here");
  await expect(lecture.locator("[data-hb=mark]")).toHaveCount(0);

  await seek(lecture, 5);
  await expect(lecture.locator("[data-hb=mark]")).toHaveCount(1);
  await lecture.evaluate(() => document.querySelector("video")!.pause());
  const before = (await eventsOf(sw, "encounter.created")).length;
  await selectAndExplain(lecture, "[data-hb-captions] > div:nth-child(2)");
  await expect(lecture.locator("[data-hb=understood]")).toBeEnabled();
  const created = await eventsOf(sw, "encounter.created");
  expect(created).toHaveLength(before + 1);
  const last = created.at(-1)!.payload as { source_id: string; locator: { exact: string; t?: number } };
  expect(last.source_id).toContain("lectures.example.com/week-3/talk");
  expect(last.locator).toMatchObject({ exact: "LoRA", t: 5 });
});

test("reads the page as a page when captions are off", async ({ context, sw, stub }) => {
  await seedSettings(sw, stubSettings(stub.url, SITES));
  await knowLora(context);

  const lecture = await context.newPage();
  await expect(async () => {
    await lecture.goto(LECTURE);
    await seek(lecture, 5);
    await expect(strip(lecture)).toContainText("LoRA", { timeout: 4000 });
  }).toPass({ timeout: 25_000 });

  await lecture.evaluate(() => {
    document.querySelector("video")!.textTracks[0]!.mode = "disabled";
  });
  await expect(strip(lecture)).toBeHidden({ timeout: 4000 });
  // The intro paragraph mentions LoRA: read as on any page.
  await expect(lecture.locator("[data-hb=mark]")).toHaveCount(1, { timeout: 6000 });
});

test("reads the page as a page while its video, captions on by default, has not been played", async ({ context, sw, stub }) => {
  await seedSettings(sw, stubSettings(stub.url, SITES));
  await knowLora(context);

  const lecture = await context.newPage();
  // The intro paragraph mentions LoRA: underlined as on any page, with no caption line drawn.
  await expect(async () => {
    await lecture.goto(LECTURE);
    await expect(lecture.locator("[data-hb=mark]")).toHaveCount(1, { timeout: 4000 });
  }).toPass({ timeout: 25_000 });
  await lecture.waitForTimeout(1500);
  await expect(lecture.locator("[data-hb=mark]")).toHaveCount(1);
  await expect(strip(lecture)).toBeHidden();
  expect(await lecture.evaluate(() => document.querySelector("video")!.textTracks[0]!.mode)).toBe("showing");
});
