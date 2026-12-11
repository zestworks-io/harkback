// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { captionAt } from "../../src/lib/source/figure";
import { CAPTION_CHARS, CAPTION_PATTERN, captionLike, figureLabel, referringSentences } from "../../src/lib/source/figure-text";
import { extractPage } from "../../src/lib/source/extract";
import { sectionOf } from "../../src/lib/source/figure";

const box = { x: 0, y: 0, width: 100, height: 100 };
/** The caption for the element matching `selector`, as if it were under the box. */
function captionFor(html: string, selector: string): string {
  document.body.innerHTML = html;
  return captionAt(box, CAPTION_PATTERN, CAPTION_CHARS, [document.querySelector(selector)!]);
}

describe("captionLike and figureLabel", () => {
  it("know a caption by its start, in several languages", () => {
    for (const c of [
      "Figure 3: Loss",
      "Fig. 3. Loss",
      "FIG 3 Loss",
      "Table II. Results",
      "图 3 训练损失",
      "表2：结果",
      "Abbildung 2: Verlauf",
      "Figura 1 – Curva",
      "Figure S1.",
    ])
      expect(captionLike(c), c).toBe(true);
    for (const c of ["Figures show the loss", "The figure 3", "Tablet 3 is", "Figure out how"]) expect(captionLike(c), c).toBe(false);
  });

  it("name the figure as the caption does", () => {
    expect(figureLabel("Figure 3: Training loss")).toBe("Figure 3");
    expect(figureLabel("Fig. 12. Loss")).toBe("Fig. 12");
    expect(figureLabel("Table II: Results")).toBe("Table II");
    expect(figureLabel("图3 训练损失")).toBe("图3");
    expect(figureLabel("A plot of loss")).toBeNull();
  });
});

describe("referringSentences", () => {
  const text = [
    "We train for 10k steps. As shown in Fig. 3, the loss falls quickly.",
    "Figure 3: Training loss of both models.",
    "Figures 2 and 3 compare the optimizers. Figure 30 is something else. See Figure 3.2 for details.",
    "Table 3 lists the settings. In Figure 3 the dashed line is the baseline.",
    "Fig 3 shows it again.",
  ].join("\n");

  it("finds up to three sentences that mention the figure, not the caption and not other figures", () => {
    expect(referringSentences(text, "Figure 3", "Figure 3: Training loss of both models.")).toEqual([
      "As shown in Fig. 3, the loss falls quickly.",
      "Figures 2 and 3 compare the optimizers.",
      "In Figure 3 the dashed line is the baseline.",
    ]);
  });

  it("knows tables and Chinese labels, and finds nothing without a label", () => {
    expect(referringSentences(text, "Table 3", "")).toEqual(["Table 3 lists the settings."]);
    expect(referringSentences("如图3所示，损失下降。图 3 训练损失。", "图3", "图 3 训练损失。")).toEqual(["如图3所示，损失下降。"]);
    expect(referringSentences(text, null, "")).toEqual([]);
  });
});

describe("captionAt", () => {
  it("reads a figure's figcaption", () => {
    expect(captionFor('<figure><img id="i" alt="chart"><figcaption>Figure 1: Accuracy by model.</figcaption></figure>', "#i")).toBe(
      "Figure 1: Accuracy by model.",
    );
  });

  it("reads arXiv's LaTeXML figures, preferring the whole figure's caption to a panel's", () => {
    const html = `<figure class="ltx_figure" id="S4.F2">
      <figure class="ltx_figure ltx_figure_panel"><img id="i" src="x.png"><figcaption class="ltx_caption">(a) Small model</figcaption></figure>
      <figcaption class="ltx_caption ltx_centering"><span class="ltx_tag">Figure 2: </span>Scaling of
        the loss.</figcaption></figure>`;
    expect(captionFor(html, "#i")).toBe("Figure 2: Scaling of the loss.");
  });

  it("reads Wikipedia's figures, old and new", () => {
    expect(
      captionFor('<figure typeof="mw:File/Thumb"><a><img id="i"></a><figcaption>Plot of the softmax function</figcaption></figure>', "#i"),
    ).toBe("Plot of the softmax function");
    expect(
      captionFor(
        '<div class="thumb tright"><div class="thumbinner"><img id="i"><div class="thumbcaption">Logistic curve</div></div></div>',
        "#i",
      ),
    ).toBe("Logistic curve");
  });

  it("falls back to a picture's own description, but not to a file name", () => {
    expect(captionFor('<p><img id="i" alt="Bar chart of accuracy by model"></p>', "#i")).toBe("Bar chart of accuracy by model");
    expect(captionFor('<p><img id="i" alt="chart.png"></p>', "#i")).toBe("");
    expect(captionFor('<div><svg id="i" aria-label="Loss over time"></svg></div>', "#i")).toBe("Loss over time");
  });

  it("finds a block just below that reads like a caption, or just above for tables", () => {
    expect(captionFor('<div><div><canvas id="i"></canvas></div><p>Fig. 4. Throughput per GPU.</p></div>', "#i")).toBe(
      "Fig. 4. Throughput per GPU.",
    );
    expect(captionFor('<div><p class="cap">Table 2: Results.</p><div><canvas id="i"></canvas></div></div>', "#i")).toBe(
      "Table 2: Results.",
    );
    expect(captionFor('<div><div><canvas id="i"></canvas></div><p>Some unrelated prose.</p></div>', "#i")).toBe("");
  });

  it("cuts a long caption", () => {
    expect(captionFor(`<figure><img id="i"><figcaption>Figure 1: ${"x".repeat(2000)}</figcaption></figure>`, "#i")).toHaveLength(
      CAPTION_CHARS,
    );
  });
});

describe("sectionOf", () => {
  it("is the section of the block holding the caption", () => {
    document.body.innerHTML = `<article><h2>1 Intro</h2><p>Text.</p><h2>4 Experiments</h2><figure><img><figcaption>Figure 3: Loss
      over steps.</figcaption></figure><p>More.</p></article>`;
    const page = extractPage(document, "https://example.com/", document.querySelector("article")!);
    expect(sectionOf(page, "Figure 3: Loss over steps.")).toBe("4 Experiments");
    expect(sectionOf(page, "Not on the page")).toBe("");
    expect(sectionOf(page, "")).toBe("");
  });
});
