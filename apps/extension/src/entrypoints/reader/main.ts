import "pdfjs-dist/web/pdf_viewer.css";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { browser } from "wxt/browser";
import { ContentApp } from "../../lib/content/app";
import { browserRpc } from "../../lib/content/rpc";
import { listenForTabMessages } from "../../lib/content/tab-messages";
import { startEngine } from "../../lib/ocr/engine";
import { applyLanguage } from "../../lib/ui/languages";
import { DEFAULT_LANGUAGES, normalizeLanguages } from "../../lib/ocr/languages";
import { languagePanel } from "../../lib/ocr/panel";
import { getChoice, getPack, installedPacks, putChoice } from "../../lib/ocr/store";
import { takeHandoff } from "../../lib/pdf/handoff";
import { createArxivHtml } from "../../lib/pdf/arxiv-html";
import { pdfFigure } from "../../lib/pdf/figure";
import { pdfFormula } from "../../lib/pdf/formula-source";
import { effectiveRule } from "../../lib/source/site-rules";
import { createScanner, type Scanner } from "../../lib/pdf/scan";
import { mountViewer, type ScanProgress, type Viewer } from "../../lib/pdf/viewer";
import { withDefaults } from "../../lib/storage/settings";
import { initTheme } from "../../lib/ui/theme";
import { detectPdfSource, type PdfFacts } from "../../lib/source/source-id";
import { pick } from "../../lib/ui/pick";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const FIRST_PAGE_CHARS = 6000;
/** Below this mean confidence a scan was probably read in the wrong language. */
const LOW_CONFIDENCE = 60;

class ReaderError extends Error {
  constructor(readonly kind: "file-access" | "download" | "password" | "invalid") {
    super(kind);
  }
}

/** `fetch` refuses file: URLs, but an extension that was allowed file access can read them with XHR. */
function readLocalFile(src: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", src);
    xhr.responseType = "arraybuffer";
    xhr.onload = () =>
      xhr.response instanceof ArrayBuffer && xhr.response.byteLength > 0
        ? resolve(new Uint8Array(xhr.response))
        : reject(new ReaderError("file-access"));
    xhr.onerror = () => reject(new ReaderError("file-access"));
    xhr.send();
  });
}

const LOCAL_FILES = "file:///*";

async function loadBytes(src: string, handoff: string | null): Promise<Uint8Array> {
  if (handoff) {
    const dataUrl = await takeHandoff(handoff).catch(() => null);
    if (dataUrl) return new Uint8Array(await (await fetch(dataUrl)).arrayBuffer());
  }
  if (src.startsWith("file:")) return readLocalFile(src);
  try {
    const res = await fetch(src, { credentials: "include" });
    if (!res.ok) throw new ReaderError("download");
    return new Uint8Array(await res.arrayBuffer());
  } catch (e) {
    throw e instanceof ReaderError ? e : new ReaderError(src.startsWith("file:") ? "file-access" : "download");
  }
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function main(): Promise<void> {
  void initTheme();
  const settings = withDefaults((await browser.storage.local.get("settings")).settings);
  const L = (zh: string, en: string, vars?: Record<string, string | number>) => pick(settings.language, zh, en, vars);
  const notice = document.getElementById("notice")!;
  // Only the notices follow the interface direction; the pages of the document keep theirs.
  applyLanguage(notice, settings.language);
  const host = document.getElementById("pages")!;
  const say = (title: string, ...lines: string[]) => {
    const h = Object.assign(document.createElement("h1"), { textContent: title });
    notice.replaceChildren(h, ...lines.map((l) => Object.assign(document.createElement("p"), { textContent: l })));
    notice.hidden = false;
  };

  const params = new URL(location.href).searchParams;
  const src = params.get("src") ?? "";
  if (!/^(https?|file):/i.test(src)) return say(L("没有指定要打开的 PDF。", "No PDF was given to open."));

  const assets = new URL("pdfjs/", browser.runtime.getURL("/reader.html")).href;
  let doc: pdfjs.PDFDocumentProxy;
  let hash: string | undefined;
  try {
    const bytes = await loadBytes(src, params.get("h"));
    if (src.startsWith("file:")) hash = await sha256Hex(bytes);
    doc = await pdfjs.getDocument({
      data: bytes,
      cMapUrl: `${assets}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${assets}standard_fonts/`,
      wasmUrl: `${assets}wasm/`,
      iccUrl: `${assets}iccs/`,
    }).promise;
  } catch (e) {
    const kind = e instanceof ReaderError ? e.kind : (e as { name?: string }).name === "PasswordException" ? "password" : "invalid";
    if (kind === "file-access") {
      if (await browser.permissions.contains({ origins: [LOCAL_FILES] })) {
        say(
          L("无法读取这个本地文件", "Cannot read this local file"),
          L(
            "请在 chrome://extensions 中打开 Harkback 的详情，开启「允许访问文件网址」，然后再点一次工具栏按钮。",
            'Open Harkback\'s details in chrome://extensions, turn on "Allow access to file URLs", then click the toolbar button again.',
          ),
        );
        return;
      }
      say(
        L("需要读取本地文件的权限", "Harkback needs access to local files"),
        L(
          "这个 PDF 在你的电脑上。允许后，Harkback 才能读取它来标注术语；文件不会被上传。",
          "This PDF is on your computer. Allow access so Harkback can read it and mark terms. The file is never uploaded.",
        ),
      );
      const allow = Object.assign(document.createElement("button"), {
        type: "button",
        textContent: L("允许读取本地文件", "Allow local files"),
      });
      allow.onclick = () => {
        allow.disabled = true;
        void browser.permissions.request({ origins: [LOCAL_FILES] }).then((ok) => (ok ? location.reload() : (allow.disabled = false)));
      };
      const actions = Object.assign(document.createElement("div"), { className: "actions" });
      actions.append(allow);
      notice.append(actions);
      return;
    }
    if (kind === "download") {
      return say(
        L("无法下载这个 PDF。", "Could not download this PDF."),
        L("请回到原来的页面，再点一次工具栏按钮。", "Go back to the original page and click the toolbar button again."),
      );
    }
    if (kind === "password")
      return say(L("这个 PDF 有密码保护，无法读取其中的文字。", "This PDF is password protected, so its text cannot be read."));
    return say(L("无法打开这个 PDF 文件。", "This PDF file could not be opened."));
  }

  const meta = await doc.getMetadata().catch(() => null);
  const info = (meta?.info ?? {}) as { Title?: string };
  const xmp = meta?.metadata as { get(name: string): string | null } | null | undefined;
  const metadataDoi = xmp?.get("prism:doi") ?? xmp?.get("crossmark:DOI") ?? undefined;
  const firstText = await doc
    .getPage(1)
    .then((p) => p.getTextContent())
    .then((c) => c.items.map((i) => ("str" in i ? i.str : "")).join(" "))
    .catch(() => "");
  const facts: PdfFacts = {
    url: src,
    title: info.Title ?? "",
    firstPageText: firstText.slice(0, FIRST_PAGE_CHARS),
    ...(metadataDoi ? { metadataDoi } : {}),
    ...(hash ? { contentHash: hash } : {}),
  };
  const source = detectPdfSource(facts);
  document.title = source.title ? `${source.title} · Harkback` : "Harkback · PDF";

  /** What is showing the document now: reading again with other languages replaces it without reloading the page. */
  let current: { viewer: Viewer; scanner: Scanner; languages: string[]; panelBuilt: boolean } | null = null;

  const app = new ContentApp(browserRpc, import.meta.env.MODE === "e2e" ? "open" : "closed", {
    url: src,
    // Figures are read from the PDF itself, and by the reader's OCR engine with the document's languages when they are pictures.
    figure: pdfFigure({
      doc: () => doc,
      host,
      recognize: async (image) => (current ? current.scanner.recognize(image) : null),
    }),
    detect: () => source,
    root: () => host,
    formula: pdfFormula(
      source.ids.arxiv ?? null,
      createArxivHtml({
        fetch: (input, init) => fetch(input, init),
        siteOff: async () =>
          effectiveRule(withDefaults((await browser.storage.local.get("settings")).settings).sites, "https://arxiv.org/").disabled,
      }),
    ),
  });
  listenForTabMessages(app);
  const ocrAssets = new URL("ocr/", browser.runtime.getURL("/reader.html")).href;
  const bar = document.getElementById("scanbar")!;
  const barStatus = document.getElementById("scanbar-status")!;
  const barPanel = document.getElementById("scanbar-panel")!;
  const barToggle = document.getElementById("scanbar-toggle")!;
  barToggle.textContent = L("语言", "Languages");
  const figureButton = document.getElementById("scanbar-figure")!;
  figureButton.textContent = L("解释图表", "Explain a figure");
  figureButton.addEventListener("click", () => void app.pickFigure().catch(() => undefined));
  // The bar always offers figures; its status and the languages are for documents with scanned pages.
  bar.hidden = false;
  barToggle.hidden = true;

  async function show(): Promise<void> {
    const installed = new Set(await installedPacks().catch(() => [] as string[]));
    const languages = normalizeLanguages(
      ((await getChoice(source.source_id).catch(() => null)) ?? [...DEFAULT_LANGUAGES]).filter((c) => c === "eng" || installed.has(c)),
    );
    const scanner = createScanner({
      // The file itself identifies what was read, so a changed file at the same address is read again.
      doc: doc.fingerprints[0] ?? source.source_id,
      languages,
      start: () =>
        startEngine(
          languages,
          {
            worker: `${ocrAssets}worker.min.js`,
            core: `${ocrAssets}tesseract-core-simd-lstm.wasm.js`,
            bundledPack: `${ocrAssets}eng.traineddata`,
          },
          (code) => getPack(code),
        ),
    });
    let scanFound = 0;
    const onProgress = (p: ScanProgress): void => {
      scanFound = p.found;
      if (p.found === 0) return;
      barToggle.hidden = false;
      const left = p.found - p.done - p.failed;
      barStatus.textContent =
        left > 0
          ? L("正在识别扫描页 {done}/{found}…", "Reading scanned page {done} of {found}…", { done: p.done + 1, found: p.found })
          : p.done === 0
            ? L("无法识别扫描页。", "Scanned pages could not be read.")
            : p.confidence !== null && p.confidence < LOW_CONFIDENCE
              ? L(
                  "识别结果不太确定，文档可能使用了其他语言，请在「语言」中选择。",
                  "The reading is uncertain; the document may be in another language. Choose it under Languages.",
                )
              : L("已识别 {done} 页扫描页。", "Read {done} scanned pages.", { done: p.done });
    };
    barPanel.replaceChildren();
    barPanel.hidden = true;
    barToggle.hidden = true;
    const viewer = await mountViewer(doc, host, { onTextChanged: () => app.invalidate(), scan: { scanner, onProgress } });
    current = { viewer, scanner, languages, panelBuilt: false };
    void viewer.textReady.then((chars) => {
      if (current?.viewer === viewer && chars === 0 && scanFound === 0) {
        say(
          L(
            "这个 PDF 没有可选中的文字，可能是扫描件；Harkback 无法解释其中的内容。",
            "This PDF has no selectable text, so it may be a scan; Harkback cannot explain what is in it.",
          ),
        );
      }
    });
  }

  async function readAgain(langs: string[]): Promise<void> {
    await putChoice(source.source_id, normalizeLanguages(langs)).catch(() => undefined);
    const old = current;
    current = null;
    old?.viewer.destroy();
    await old?.scanner.stop().catch(() => undefined);
    host.replaceChildren();
    barStatus.textContent = "";
    await show();
  }

  addEventListener("pagehide", () => void current?.scanner.stop());
  barToggle.addEventListener("click", async () => {
    const now = current;
    if (!now) return;
    if (!now.panelBuilt) {
      now.panelBuilt = true;
      barPanel.append(await languagePanel({ L, choose: { chosen: now.languages, apply: (langs) => void readAgain(langs) } }));
    }
    barPanel.hidden = !barPanel.hidden;
  });

  await show();
  // Opening the reader is the same request as pressing the button on a web page.
  void app.activate().catch(() => undefined);
}

void main();
