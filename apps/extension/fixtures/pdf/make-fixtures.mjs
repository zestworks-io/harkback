// Writes the PDF fixtures used by the tests: node fixtures/pdf/make-fixtures.mjs
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const esc = (s) => s.replace(/[\\()]/g, "\\$&");
const text = (x, y, size, str) => `BT /F1 ${size} Tf ${x} ${y} Td (${esc(str)}) Tj ET`;

/** Lines of one paragraph, top to bottom, `lead` points apart. */
function lines(x, y, size, lead, rows) {
  return rows.map((r, i) => text(Array.isArray(r) ? r[0] : x, y - i * lead, size, Array.isArray(r) ? r[1] : r)).join("\n");
}

function pdf(pages, title) {
  const objects = [];
  const add = (body) => objects.push(body) && objects.length;
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(`<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  for (const content of pages) {
    const page = objects.length + 1;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${page + 1} 0 R >>`);
    add(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`);
  }
  const info = add(`<< /Title (${esc(title)}) >>`);
  let out = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const paper = pdf(
  [
    [
      text(72, 730, 16, "Adapters for Small Language Models"),
      text(72, 690, 13, "1 Introduction"),
      lines(72, 668, 10, 12, [
        "Low-rank adaptation (LoRA) freezes the pretrained weights and injects small trainable",
        "matrices into every layer, which keeps the number of trainable parameters tiny. We study",
        "how this choice affects fine-tuning quality on small language models and report that the",
        "results hold across three model families.",
      ]),
      lines(72, 596, 10, 12, [
        [82, "A second paragraph starts with an indent and compares the method with full fine-"],
        "tuning on a comparable budget of trainable parameters. The gap stays small on every task",
        "we tried, even when the rank is reduced to a single dimension for all attention layers.",
      ]),
    ].join("\n"),
    [
      text(72, 730, 13, "2 Method"),
      lines(72, 708, 10, 12, [
        "Each adapted layer adds a product of two thin matrices to its frozen weight. LoRA needs no",
        "extra inference latency because the product can be merged into the weight after training.",
      ]),
    ].join("\n"),
  ],
  "Adapters for Small Language Models",
);

const columns = pdf(
  [
    [
      lines(72, 700, 10, 12, [
        "The left column opens the page and",
        "explains attention in a few plain lines",
        "so that the reader can follow the rest",
        "of the argument without any detours.",
      ]),
      lines(72, 640, 10, 12, [
        [82, "A new paragraph begins here and talks"],
        "about softmax over the scores of every",
        "query and key pair in the sequence.",
      ]),
      lines(330, 700, 10, 12, [
        "The right column continues after the left",
        "one and describes the feed-forward block",
        "that follows attention in each layer of the",
        "network, applied to every position alone.",
      ]),
    ].join("\n"),
  ],
  "Two Column Notes",
);

/** A PDF whose pages are only pictures: each page of `source` drawn as a grey image, with no text in the file. */
async function scanOf(source, title) {
  const requireFrom = createRequire(import.meta.url);
  const pdfjsPackage = requireFrom.resolve("pdfjs-dist/package.json");
  const { createCanvas } = createRequire(pdfjsPackage)("@napi-rs/canvas");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const fonts = path.join(path.dirname(pdfjsPackage), "standard_fonts") + "/";
  const doc = await pdfjs.getDocument({ data: new Uint8Array(source), standardFontDataUrl: fonts, verbosity: 0 }).promise;
  const SCALE = 3;
  const objects = [];
  const add = (body) => objects.push(body) && objects.length;
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add("");
  const kids = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: SCALE });
    const canvas = createCanvas(Math.floor(viewport.width), Math.floor(viewport.height));
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;
    const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const grey = Buffer.alloc(canvas.width * canvas.height);
    for (let i = 0; i < grey.length; i++) grey[i] = rgba[i * 4];
    const data = deflateSync(grey);
    const image = add(
      `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${data.length} >>\nstream\n${data.toString("latin1")}\nendstream`,
    );
    const content = "q 612 0 0 792 0 0 cm /Im0 Do Q";
    const contents = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${contents} 0 R >>`));
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  const info = add(`<< /Title (${esc(title)}) >>`);
  let out = Buffer.from("%PDF-1.4\n", "latin1");
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out = Buffer.concat([out, Buffer.from(`${i + 1} 0 obj\n${body}\nendobj\n`, "latin1")]);
  });
  const xref = out.length;
  const table = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.concat([
    out,
    Buffer.from(`${table}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`, "latin1"),
  ]);
}

/** An arXiv paper with a numbered equation; its HTML version is served in e2e builds. */
const attention = pdf(
  [
    [
      text(72, 760, 8, "arXiv:1706.03762v7 [cs.CL] 2 Aug 2023"),
      text(72, 730, 16, "Attention Is All You Need"),
      text(72, 690, 13, "3 Scaled Dot-Product Attention"),
      lines(72, 668, 10, 12, [
        "We compute the dot products of the query with all keys, divide each by the square root of",
        "the key dimension, and apply a softmax function to obtain the weights on the values.",
      ]),
      text(200, 620, 10, "Attention(Q, K, V) = softmax(QKT/dk)V"),
      text(520, 620, 10, "(1)"),
      lines(72, 596, 10, 12, ["where Q, K and V are the matrices of queries, keys and values."]),
    ].join("\n"),
  ],
  "Attention Is All You Need",
);
/** An arXiv paper whose HTML version does not exist. */
const nohtml = pdf(
  [
    [
      text(72, 760, 8, "arXiv:2401.99999v1 [cs.LG] 1 Jan 2024"),
      text(72, 730, 16, "A Paper Without an HTML Version"),
      lines(72, 690, 10, 12, ["The training objective is the negative log-likelihood of the tokens."]),
      text(200, 650, 10, "L = -sum log p(xi)"),
      text(520, 650, 10, "(1)"),
      lines(72, 626, 10, 12, ["where p is the probability the model gives each token."]),
    ].join("\n"),
  ],
  "A Paper Without an HTML Version",
);

/** A paper with a bar chart drawn as vector paths, its labels as text, and a caption below it. */
const figure = pdf(
  [
    [
      text(72, 730, 16, "Adapters at Scale"),
      text(72, 690, 13, "4 Results"),
      lines(72, 668, 10, 12, [
        "Figure 1 compares the accuracy of the three methods. As Figure 1 shows, the adapter",
        "closes most of the gap to full fine-tuning at a fraction of the cost.",
      ]),
      // Axes, then three bars.
      "0 0 0 RG 1 w 140 400 m 140 600 l S 140 400 m 480 400 l S",
      "0.2 0.4 0.8 rg 170 400 60 90 re f 270 400 60 150 re f 370 400 60 170 re f 0 0 0 rg",
      text(96, 590, 9, "100%"),
      text(104, 495, 9, "50%"),
      text(116, 398, 9, "0"),
      text(172, 385, 9, "Frozen"),
      text(272, 385, 9, "Adapter"),
      text(380, 385, 9, "Full"),
      text(186, 495, 9, "45%"),
      text(286, 555, 9, "75%"),
      text(386, 575, 9, "85%"),
      text(60, 610, 9, "Accuracy"),
      lines(72, 360, 9, 11, ["Figure 1: Accuracy of frozen, adapter and fully fine-tuned models on the", "held-out tasks."]),
      lines(72, 320, 10, 12, ["The adapter trains one percent of the parameters."]),
    ].join("\n"),
  ],
  "Adapters at Scale",
);

writeFileSync(path.join(here, "figure.pdf"), figure);
writeFileSync(path.join(here, "paper.pdf"), paper);
writeFileSync(path.join(here, "attention.pdf"), attention);
writeFileSync(path.join(here, "nohtml.pdf"), nohtml);
writeFileSync(path.join(here, "columns.pdf"), columns);
writeFileSync(path.join(here, "scanned.pdf"), await scanOf(paper, "Adapters for Small Language Models (scan)"));
