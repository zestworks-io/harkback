import { ulid } from "@harkback/core";
import { browser } from "wxt/browser";
import { ContentApp } from "../../lib/content/app";
import { browserRpc } from "../../lib/content/rpc";
import { listenForTabMessages } from "../../lib/content/tab-messages";
import { testConnection, type ConnectionResult } from "../../lib/models/connection";
import { h } from "../../lib/ui/dom";
import { privacyNotes } from "../../lib/pages/privacy";
import { request, requestOrigins } from "../../lib/pages/request";
import { builtInMessage, connectionMessage, onboardingSettings, setupProviders } from "../../lib/pages/setup";
import { SETUP_SENTENCE, SETUP_SOURCE } from "../../lib/pages/setup-source";
import { BUILTIN_MODEL, BUILTIN_URL, builtInState, downloadBuiltIn, type BuiltInState } from "../../lib/models/builtin-ai";
import { providerById } from "../../lib/models/providers";
import { modelUrlError } from "../../lib/models/model-policy";
import { withDefaults } from "../../lib/storage/settings";
import { initTheme } from "../../lib/ui/theme";
import { secretInput } from "../../lib/ui/secret-input";
import { originPattern } from "../../lib/source/site-rules";
import { applyLanguage, isLang, UI_LANGUAGES, type Lang } from "../../lib/ui/languages";
import { pick } from "../../lib/ui/pick";

const PRIVACY_STEP = 1;
const MODEL_STEP = 2;
const TRY_STEP = 3;

type ResultState = "busy" | "ok" | "error" | "help";

function stateOf(r: ConnectionResult): ResultState {
  if (r.kind === "ok") return "ok";
  return r.kind === "origin_blocked" ? "help" : "error";
}

async function main(): Promise<void> {
  void initTheme();
  const settings = withDefaults((await browser.storage.local.get("settings")).settings);
  let lang: Lang = settings.language;
  const root = document.getElementById("app")!;
  const L = (zh: string, en: string, vars?: Record<string, string | number>) => pick(lang, zh, en, vars);
  let offered = setupProviders(undefined);
  // Kept outside render() so switching language does not clear what was typed.
  const form = {
    templateId: offered[0]!.id,
    baseUrl: offered[0]!.baseUrl,
    apiKey: "",
    model: "",
    consent: false,
    models: [] as string[],
  };
  // Also outside render(), so the example stays open when the language changes.
  let sampleOpen = false;
  let step = 0;
  let modelStepSeen = false;
  // Also outside render(): a download goes on while the steps are redrawn, and its progress must reach the card now showing.
  const builtin = {
    state: undefined as BuiltInState | undefined,
    percent: undefined as number | undefined,
    downloading: false,
    paint: () => {},
  };
  // The model this visit added: one that turns out not to work is replaced by the next choice, not kept beside it.
  let added: { id: string; localModelId: string | null } | undefined;
  const go = (to: number): void => {
    if (step === TRY_STEP) app?.dismiss();
    step = Math.max(0, Math.min(TRY_STEP, to));
    if (step === MODEL_STEP) modelStepSeen = true;
    render();
    if (step === TRY_STEP) startApp();
    window.scrollTo(0, 0);
  };

  const render = (): void => {
    applyLanguage(document.documentElement, lang);

    const language = h(
      "select",
      { className: "lang-select", "aria-label": L("界面语言", "Interface language"), "data-hb": "language" },
      ...UI_LANGUAGES.map((l) => h("option", { value: l.code, selected: lang === l.code }, l.native)),
    );
    language.addEventListener("change", () => {
      if (!isLang(language.value) || language.value === lang) return;
      lang = language.value;
      render();
    });

    const result = h("div", { className: "result", role: "status", "aria-live": "polite", "data-hb": "test-result" });
    const show = (text: string, state: ResultState): void => {
      result.textContent = text;
      result.dataset.state = state;
      // The ring turns only while something is running; a model that is offered for download is not running.
      result.toggleAttribute("data-spin", state === "busy");
    };
    /** Counts changes to what is being connected: a connection test started before one says nothing about it. */
    let changes = 0;
    const clear = (): void => {
      changes++;
      show("", "ok");
    };

    const consent = h("input", { type: "checkbox", "data-hb": "consent", checked: form.consent });
    consent.addEventListener("change", () => (form.consent = consent.checked));

    const baseUrl = h("input", { type: "url", "data-hb": "base-url", value: form.baseUrl, spellcheck: "false" });
    baseUrl.addEventListener("input", () => {
      form.baseUrl = baseUrl.value;
      clear();
    });
    const providers = h(
      "div",
      { className: "providers", role: "radiogroup", "aria-label": L("模型服务", "Model service"), "data-hb": "template" },
      ...offered.map((tp) => {
        const radio = h("input", { type: "radio", name: "template", value: tp.id, checked: form.templateId === tp.id });
        radio.addEventListener("change", () => {
          form.templateId = tp.id;
          clear();
          // "Custom" keeps whatever address was typed; the others fill in theirs.
          if (tp.baseUrl && tp.apiType !== "builtin") form.baseUrl = baseUrl.value = tp.baseUrl;
          sync();
          model.placeholder = tp.modelHint || L("先测试连接，再从列表中选择", "Test the connection, then pick from the list");
        });
        return h(
          "label",
          {},
          radio,
          h(
            "span",
            {},
            tp.id === "custom" ? L("自定义", "Custom") : tp.apiType === "builtin" ? L("Chrome 内置 (Gemini Nano)", tp.label) : tp.label,
          ),
          h(
            "small",
            {},
            tp.apiType === "builtin"
              ? L("在这台电脑上运行，无需 key", "On this computer, no key")
              : tp.local
                ? L("本机运行", "Runs locally")
                : tp.id === "custom"
                  ? L("其他地址", "Any address")
                  : L("云端服务", "Cloud service"),
          ),
        );
      }),
    );

    const apiKey = h("input", { type: "password", "data-hb": "api-key", autocomplete: "off", value: form.apiKey });
    apiKey.addEventListener("input", () => {
      form.apiKey = apiKey.value;
      clear();
    });
    const modelList = h("datalist", { id: "models" }, ...form.models.map((m) => h("option", { value: m })));
    const model = h("input", {
      type: "text",
      "data-hb": "model",
      list: "models",
      value: form.model,
      spellcheck: "false",
      placeholder: L("先测试连接，再从列表中选择", "Test the connection, then pick from the list"),
    });
    model.addEventListener("input", () => {
      form.model = model.value;
      // The name is not part of a connection test, so its result stays.
      if (result.dataset.state === "error") clear();
    });

    const test = h("button", { type: "button", className: "btn", "data-hb": "test" }, L("测试连接", "Test connection"));
    test.addEventListener("click", async () => {
      const pattern = originPattern(baseUrl.value.trim());
      if (!pattern || modelUrlError(baseUrl.value)) {
        show(connectionMessage(lang, { kind: "insecure" }, location.origin), "error");
        return;
      }
      test.disabled = true;
      const asked = changes;
      const r = await requestOrigins([pattern])
        .then(() => {
          if (asked === changes) show(L("正在连接…", "Connecting…"), "busy");
          return testConnection({ baseUrl: baseUrl.value, apiKey: apiKey.value, provider: form.templateId });
        })
        .finally(() => (test.disabled = false));
      if (asked !== changes) return;
      show(connectionMessage(lang, r, location.origin), stateOf(r));
      if (r.kind === "ok") {
        form.models = r.models;
        modelList.replaceChildren(...r.models.map((m) => h("option", { value: m })));
        if (!model.value && r.models[0]) form.model = model.value = r.models[0];
      }
    });

    const builtIn = (): boolean => providerById(form.templateId).apiType === "builtin";
    const builtInResult = h("div", { className: "result", role: "status", "aria-live": "polite", "data-hb": "builtin-result" });
    const download = h(
      "button",
      { type: "button", className: "btn", hidden: true, "data-hb": "builtin-download" },
      L("下载模型", "Download model"),
    );
    // Next waits while the model downloads; the card's own text says how far it is.
    const paint = (): void => {
      const { state, percent } = builtin;
      syncNext();
      if (!state) return;
      builtInResult.textContent = builtInMessage(lang, state, percent);
      builtInResult.dataset.state = state === "available" ? "ok" : state === "downloading" || state === "downloadable" ? "busy" : "error";
      builtInResult.toggleAttribute("data-spin", state === "downloading");
      // Chrome may be downloading since before this page opened: joining that download shows how far it is.
      download.hidden = state !== "downloadable" && (state !== "downloading" || builtin.downloading);
      download.disabled = builtin.downloading;
    };
    builtin.paint = paint;
    const showBuiltIn = (state: BuiltInState, percent?: number): void => {
      builtin.state = state;
      builtin.percent = percent;
      builtin.paint();
    };
    download.addEventListener("click", async () => {
      builtin.downloading = true;
      clear();
      showBuiltIn("downloading", 0);
      // Chrome only starts a download from a click, so it runs here.
      const after = await downloadBuiltIn((fraction) => showBuiltIn("downloading", fraction));
      builtin.downloading = false;
      showBuiltIn(after);
    });
    const builtInPanel = h(
      "div",
      { className: "builtin", "data-hb": "builtin-panel" },
      h(
        "p",
        { className: "hint" },
        L(
          "在这台电脑上运行，不需要地址和 API key。英语、西班牙语、日语效果最好。",
          "Runs on this computer, with no address or API key. Works best in English, Spanish and Japanese.",
        ),
      ),
      h(
        "p",
        { className: "hint", "data-hb": "builtin-slow" },
        L(
          "这是一个运行在本机的小模型：比云端模型慢，第一次请求尤其慢，回答也更简单。适合简短的解释；长内容请用云端或 Ollama 模型。",
          "This is a small model running on your computer: expect it to be slower than a cloud model, especially on the first request, and its answers to be simpler. It suits short explanations; use a cloud or Ollama model for longer ones.",
        ),
      ),
      builtInResult,
      download,
    );
    const remoteFields = h(
      "div",
      { "data-hb": "remote-fields" },
      h("label", { className: "field" }, h("span", {}, L("地址", "Address")), baseUrl),
      h(
        "label",
        { className: "field" },
        h("span", {}, "API key"),
        secretInput(apiKey, { show: L("显示", "Show"), hide: L("隐藏", "Hide") }),
        h(
          "small",
          {},
          L(
            "未加密保存在本机浏览器扩展存储中，只发送到上面的模型地址；建议使用有额度限制的 key。本机模型可留空。",
            "Stored unencrypted in this browser's extension storage and only sent to the address above; prefer a key with a spending limit. Leave empty for local models.",
          ),
        ),
      ),
      h(
        "div",
        { className: "row" },
        h("label", { className: "field" }, h("span", {}, L("模型名称", "Model name")), model),
        modelList,
        test,
      ),
    );
    const sync = (): void => {
      remoteFields.hidden = builtIn();
      builtInPanel.hidden = !builtIn();
      // A download under way already knows more than Chrome's one-word answer.
      if (builtIn() && !builtin.downloading) void builtInState().then((state) => showBuiltIn(state));
      paint();
    };

    /** Saves the chosen model; says what is missing and gives false when it cannot be used yet. */
    const save = async (): Promise<boolean> => {
      if (!consent.checked) {
        show(L("请先阅读并同意上面的说明。", "Please read and accept the notes above."), "error");
        return false;
      }
      let chosen: { baseUrl: string; apiKey: string; model: string };
      if (builtIn()) {
        if (builtin.state !== "available") {
          show(
            L("先让 Chrome 的内置模型可用，或选择其他服务。", "Get Chrome's built-in model ready first, or pick another service."),
            "error",
          );
          return false;
        }
        chosen = { baseUrl: BUILTIN_URL, apiKey: "", model: BUILTIN_MODEL };
      } else {
        const pattern = originPattern(baseUrl.value.trim());
        if (!pattern || modelUrlError(baseUrl.value) || !model.value.trim()) {
          show(L("请填写有效的模型地址与模型名称。", "Enter a valid model address and model name."), "error");
          return false;
        }
        if (!(await requestOrigins([pattern]))) {
          show(L("需要允许访问模型地址。", "Access to the model address is required."), "error");
          return false;
        }
        chosen = { baseUrl: baseUrl.value, apiKey: apiKey.value, model: model.value };
      }
      // Read again: a site rule may have been saved from a page since this page opened.
      const current = withDefaults((await browser.storage.local.get("settings")).settings);
      const settings = onboardingSettings(
        current,
        { language: lang, label: providerById(form.templateId).label, provider: form.templateId, ...chosen },
        new Date(),
        () => ulid(),
        added,
      );
      await browser.storage.local.set({ settings });
      const id = settings.defaultModelId!;
      if (id !== added?.id) {
        const isNew = !current.models.some((m) => m.id === id);
        const localBefore = added && current.localModelId === added.id ? added.localModelId : current.localModelId;
        added = isNew ? { id, localModelId: localBefore } : undefined;
      }
      await request({ type: "settings-changed" });
      return true;
    };

    const titles = [L("欢迎", "Welcome"), L("隐私", "Privacy"), L("模型", "Model"), L("试一试", "Try it")];
    const stepper = h(
      "ol",
      { className: "stepper", "aria-label": L("设置进度", "Setup progress"), "data-hb": "stepper" },
      ...titles.map((title, i) => {
        const dot = h("span", { className: "dot" }, i < step ? "✓" : String(i + 1));
        const label = h("span", { className: "label" }, title);
        const state = i < step ? "done" : i === step ? "current" : "todo";
        // A step already passed can be revisited; one ahead is reached with Next.
        const body =
          i < step
            ? h("button", { type: "button", className: "stepper-link", "data-hb": `step-${i}` }, dot, label)
            : h("span", { className: "stepper-link" }, dot, label);
        if (i < step) body.addEventListener("click", () => go(i));
        return h("li", { className: state, ...(i === step ? { "aria-current": "step" } : {}) }, body);
      }),
    );

    const welcome = h(
      "section",
      { className: "panel", "data-hb": "panel-welcome" },
      h("h1", {}, L("开始使用 Harkback", "Set up Harkback")),
      h(
        "p",
        { className: "lede" },
        L(
          "看看它能做什么，了解你的文字如何被处理，连接一个模型，然后解释一句真实的话。解释会用上面选择的语言。",
          "See what it does and how your text is handled, connect a model, then explain a real sentence. Explanations use the language chosen above.",
        ),
      ),
      specimen(),
      sample(),
    );
    const privacy = h(
      "section",
      { className: "panel", "data-hb": "panel-privacy" },
      h("h2", {}, L("你的文字去向", "Where your text goes")),
      h("p", { className: "hint" }, L("请在继续之前读完。", "Read these before you continue.")),
      h("ul", { className: "notes" }, ...privacyNotes(lang).map((line) => h("li", {}, line))),
      h("label", { className: "check" }, consent, L("我已阅读并同意", "I have read and agree")),
    );
    const connect = h(
      "section",
      { className: "panel", "data-hb": "panel-model" },
      h("h2", {}, L("连接模型", "Connect a model")),
      h(
        "p",
        { className: "hint" },
        L(
          "Ollama 和 Chrome 内置模型不会把文字发出这台电脑；云端服务需要 API key。",
          "Ollama and Chrome's built-in model keep text on this computer; cloud services need an API key.",
        ),
      ),
      providers,
      builtInPanel,
      remoteFields,
      h(
        "p",
        { className: "hint more-in-settings", "data-hb": "more-in-settings" },
        L("更多模型和选项可以之后在设置中添加。", "You can add more models and change options later in Settings."),
      ),
    );

    const back = h("button", { type: "button", className: "btn", "data-hb": "back" }, L("上一步", "Back"));
    back.addEventListener("click", () => go(step - 1));
    const next = h("button", { type: "button", className: "btn primary", "data-hb": "next" }, L("下一步", "Next"));
    // Next stays disabled on the privacy step until the notes are accepted, and while the model downloads or is being saved.
    let saving = false;
    const syncNext = (): void => {
      next.disabled =
        (step === PRIVACY_STEP && !consent.checked) || (step === MODEL_STEP && (saving || (builtIn() && builtin.downloading)));
    };
    consent.addEventListener("change", syncNext);
    next.addEventListener("click", async () => {
      if (step === MODEL_STEP) {
        saving = true;
        syncNext();
        const saved = await save().finally(() => {
          saving = false;
          syncNext();
        });
        // Back may have been pressed while the browser asked for access.
        if (!saved || step !== MODEL_STEP) return;
      }
      go(step + 1);
    });
    back.hidden = step === 0;
    next.hidden = step === TRY_STEP;
    // Setup ends in the history, where the look-up just made is.
    const done = h("button", { type: "button", className: "btn primary", "data-hb": "done", hidden: step !== TRY_STEP }, L("完成", "Done"));
    done.addEventListener("click", () => location.assign(browser.runtime.getURL("/library.html")));

    root.replaceChildren(
      h("header", { className: "top" }, h("span", { className: "brand" }, "Harkback"), step === TRY_STEP ? "" : language),
      stepper,
      step === TRY_STEP ? tryPanel() : [welcome, privacy, connect][step]!,
      h("div", { className: "finish" }, back, next, done, result),
    );
    sync();
  };

  const specimen = (): HTMLElement =>
    h(
      "figure",
      { className: "specimen", "aria-label": L("重逢提示示例", "Example of a reunion hint") },
      h(
        "blockquote",
        { lang: "en" },
        "QLoRA backpropagates gradients through a frozen, 4-bit quantized pretrained language model into ",
        h("span", { className: "term" }, "Low Rank Adapters"),
        " (LoRA).",
        h("cite", {}, "arXiv 2305.14314"),
      ),
      h(
        "figcaption",
        { className: "margin-note" },
        h("strong", {}, L("你见过这个词", "You've met this term")),
        L(
          "三周前在 2106.09685 中读到过。Harkback 会在新论文里把它标出来，并带回你当时的理解。",
          "You read about it in 2106.09685 three weeks ago. Harkback marks it in new papers and brings back what you understood then.",
        ),
      ),
    );

  /** A canned explanation, so the first look at the card does not wait for a model; nothing is sent anywhere. */
  const sample = (): HTMLElement => {
    const toggle = h(
      "button",
      { type: "button", className: "term sample-term", "data-hb": "sample-term", "aria-expanded": String(sampleOpen) },
      "low-rank adapter",
    );
    const card = h(
      "div",
      { className: "sample-card", "data-hb": "sample-card", role: "status", hidden: !sampleOpen },
      h("div", { className: "sample-meta" }, L("示例，没有调用任何模型", "Example only: no model was called")),
      h(
        "p",
        {},
        L(
          "低秩适配器（LoRA）冻结预训练权重，只在旁边训练两个小矩阵，所以只有极小一部分参数会改变。",
          "A low-rank adapter (LoRA) freezes the pretrained weights and trains two small matrices beside them, so only a tiny fraction of the parameters changes.",
        ),
      ),
      h(
        "p",
        { className: "sample-next" },
        L("连接模型后，你读到的任何术语都能得到这样的解释。", "Connect a model to get explanations like this for anything you read."),
      ),
    );
    toggle.addEventListener("click", () => {
      sampleOpen = !sampleOpen;
      card.hidden = !sampleOpen;
      toggle.setAttribute("aria-expanded", String(sampleOpen));
    });
    return h(
      "section",
      { className: "sample", "data-hb": "sample", "aria-label": L("先试一试", "Try it first") },
      h("h2", {}, L("先试一试", "Try it first")),
      h(
        "p",
        { className: "sample-text", lang: "en" },
        "To fine-tune a large model cheaply, you can add a ",
        toggle,
        " to each layer instead of updating every weight.",
      ),
      h(
        "p",
        { className: "hint" },
        L("点击带下划线的词，看看解释是什么样子。", "Click the underlined term to see what an explanation looks like."),
      ),
      card,
    );
  };

  // The sentence of the last step while it is shown. It is explained by the same card, model and records as text on a web page.
  let sentence: HTMLElement | undefined;
  let app: ContentApp | undefined;
  /** Settled once the card knows the language and models just saved. */
  let appReady: Promise<void> = Promise.resolve();
  const startApp = (): void => {
    if (!app) {
      app = new ContentApp(browserRpc, import.meta.env.MODE === "e2e" ? "open" : "closed", {
        url: SETUP_SOURCE.ids.url,
        detect: () => SETUP_SOURCE,
        root: () => sentence,
        covers: (range) => sentence?.contains(range.startContainer) === true,
      });
      listenForTabMessages(app, () => step === TRY_STEP);
    }
    appReady = app.activate().catch(() => undefined);
  };

  const tryPanel = (): HTMLElement => {
    const term = h("span", { className: "term" }, SETUP_SENTENCE.term);
    sentence = h("blockquote", { lang: "en", dir: "ltr", "data-hb": "try-sentence" }, SETUP_SENTENCE.before, term, SETUP_SENTENCE.after);
    const explain = h(
      "button",
      { type: "button", className: "btn primary", "data-hb": "try-explain" },
      L("解释“{term}”", "Explain “{term}”", { term: SETUP_SENTENCE.term }),
    );
    explain.addEventListener("click", async () => {
      await appReady;
      if (!term.isConnected) return;
      const range = document.createRange();
      range.selectNodeContents(term);
      app?.explain(range, { mode: "explain" });
    });
    return h(
      "section",
      { className: "panel", "data-hb": "panel-try" },
      h("h2", {}, L("解释一句真实的话", "Explain a real sentence")),
      h(
        "p",
        { className: "hint" },
        L(
          "由你刚连接的模型回答。也可以选中句中的其他词，再点「解释」。",
          "The model you just connected answers. You can also select any other words in it and click Explain.",
        ),
      ),
      h(
        "figure",
        { className: "try" },
        sentence,
        h("cite", { dir: "ltr" }, `${SETUP_SOURCE.title}, arXiv ${SETUP_SOURCE.ids.arxiv}`),
        explain,
      ),
      h("h2", {}, L("在你自己的页面上", "On your own pages")),
      h(
        "ul",
        { className: "notes" },
        h(
          "li",
          {},
          L(
            "arXiv 论文自动可用；你解释过的术语，几天后再次出现时会加下划线。试试：",
            "arXiv papers work by themselves, and a term you have explained is underlined when it comes up again a few days later. Try: ",
          ),
          h("a", { href: "https://arxiv.org/abs/2004.05150", target: "_blank", rel: "noopener" }, "Longformer"),
        ),
        h("li", {}, L("在其他网页上，先点工具栏中的 Harkback 按钮。", "On any other page, click the Harkback toolbar button first.")),
        h(
          "li",
          {},
          L("解释选中内容的快捷键：", "Shortcut to explain a selection: "),
          h("kbd", {}, "Alt"),
          " + ",
          h("kbd", {}, "Shift"),
          " + ",
          h("kbd", {}, "E"),
        ),
        h(
          "li",
          {},
          L(
            "PDF 也可以读：在 PDF 页面点工具栏按钮，arXiv 的论文会打开 HTML 版本，其他 PDF 会在 Harkback 的阅读页中打开。本地 PDF 需要两步授权：先在 chrome://extensions 中为 Harkback 开启「允许访问文件网址」，再在阅读页点「允许读取本地文件」。",
            'PDFs work too: click the toolbar button on a PDF. An arXiv paper opens its HTML version; any other PDF opens in Harkback\'s reader. A PDF on your computer needs two approvals: turn on "Allow access to file URLs" for Harkback in chrome://extensions, then click "Allow local files" on the reader page.',
          ),
        ),
      ),
      h("p", {}, h("a", { href: browser.runtime.getURL("/options.html") }, L("打开设置", "Open settings"))),
    );
  };

  render();
  // The built-in model is offered to someone who has no model yet, and never moves the choices once they have been seen.
  if (settings.models.length === 0) {
    const state = await builtInState();
    if (!modelStepSeen) {
      offered = setupProviders(state);
      form.templateId = offered[0]!.id;
    }
  }
}

void main();
