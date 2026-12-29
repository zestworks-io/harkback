import type { Tier } from "@harkback/spec";
import { choiceBox } from "./choice";
import { h } from "./dom";
import { dirOf, htmlLang } from "./languages";
import { renderMarkdown } from "./markdown";
import type { ErrorCode } from "../messaging/messages";
import type { Choice } from "../source/privacy-gate";
import { errorText, t, type Lang, type StringKey } from "./strings";
import { formulaBody, type FormulaView } from "./formula-view";
import { figureBody, figureHead, type FigureView } from "./figure-view";
import type { FigureResult, FormulaResult } from "@harkback/core";

export type { FigureView, FormulaView };

export type CardAction = "marked_understood" | "marked_confused";

export interface ExplainCardHandlers {
  onAnswer(sameConcept: boolean): void;
  onAction(action: CardAction): void;
  onFollowUp(question: string): void;
  onMarkSensitive(): void;
  /** The reader answered the question about a page that looks private; `remember` makes the answer a rule for the whole site. */
  onChoose(choice: Choice, remember: boolean): void;
  onRetry(): void;
  /** Explain again with another of the configured models. */
  onRetryWith(modelId: string): void;
  /** Stop the explanation or follow-up that is being written. */
  onCancel(): void;
  onClose(): void;
  /** A formula's card: explain it again, from another angle. */
  onReexplain?(): void;
}

export interface CardModel {
  id: string;
  label: string;
}

/**
 * The models to offer after one failed: every model but that one. Two models with the same label (two "Chrome built-in" entries)
 * are told apart by their place in the settings, so no two buttons read the same.
 */
export function otherModels(models: readonly { id: string; label: string }[], failed: string | undefined): { id: string; label: string }[] {
  const count = new Map<string, number>();
  for (const m of models) count.set(m.label, (count.get(m.label) ?? 0) + 1);
  return models.flatMap((m, i) =>
    m.id === failed ? [] : [{ id: m.id, label: (count.get(m.label) ?? 0) > 1 ? `${m.label} (${i + 1})` : m.label }],
  );
}

/** Failures where trying again can help; a partial explanation stays visible. */
const RETRYABLE = new Set<ErrorCode>(["timeout", "network", "http", "rate_limited", "internal", "aborted"]);
/** Failures that another model may not have: worth offering the other models. */
const MODEL_SPECIFIC = new Set<ErrorCode>([
  "timeout",
  "network",
  "http",
  "rate_limited",
  "auth",
  "aborted",
  "internal",
  "no_permission",
  "unavailable",
]);

// Buttons live in the extension's closed shadow root, which page scripts cannot reach,
// so their clicks come from the user; the page-level trigger checks isTrusted itself.
export class ExplainCard {
  readonly el: HTMLElement;
  private readonly meta = h("div", { className: "hb-meta" });
  private readonly body = h("div", { className: "hb-body", "data-hb": "explanation", dir: "auto" });
  private readonly note = h("div", { className: "hb-note", "data-hb": "note" });
  private readonly footer = h("div", { className: "hb-footer" });
  /** Earlier follow-up questions and their answers; scrolls with the card. */
  private readonly thread = h("div", { className: "hb-thread" });
  /** The question box and Send button stay pinned below the scrolling part of the card. */
  private readonly compose = h("div", { className: "hb-compose" });
  private answer: HTMLElement | null = null;
  private input: HTMLInputElement | null = null;
  private sendButton: HTMLButtonElement | null = null;
  private asking = false;
  private hasText = false;
  private closed = false;
  private formula: FormulaView | null = null;
  private figure: FigureView | null = null;
  /** Under a formula's streamed gist: its symbol rows come only with the whole reply, so the card says they are on the way. */
  private symbolsPending: HTMLElement | null = null;

  constructor(
    private readonly lang: Lang,
    private readonly handlers: ExplainCardHandlers,
    private readonly models: readonly CardModel[] = [],
  ) {
    this.body.textContent = t(lang, "loading");
    this.body.classList.add("hb-loading");
    const close = h(
      "button",
      { className: "hb-close", type: "button", "data-hb": "close", "aria-label": t(lang, "close"), onclick: () => this.close() },
      "×",
    );
    this.el = h(
      "div",
      { className: "hb-card", "data-hb": "card", role: "dialog", dir: dirOf(lang), lang: htmlLang(lang) },
      close,
      // The tier and the Got it / Still confused buttons stay pinned above the explanation.
      h("div", { className: "hb-head" }, this.meta, this.footer),
      h("div", { className: "hb-scroll" }, this.body, this.note, this.thread),
      this.compose,
    );
    document.addEventListener("keydown", this.onKeyDown, true);
    this.footer.replaceChildren(
      h("button", { type: "button", className: "hb-quiet", "data-hb": "stop", onclick: () => this.handlers.onCancel() }, t(lang, "stop")),
    );
  }

  setStreaming(text: string): void {
    if (!text) return;
    this.hasText = true;
    this.body.classList.remove("hb-loading");
    this.render(this.body, text);
  }

  setFormulaStreaming(gist: string): void {
    this.setStreaming(gist);
    if (!this.hasText || this.symbolsPending) return;
    this.symbolsPending = h("p", { className: "hb-pending", "data-hb": "symbols-pending" }, t(this.lang, "formulaSymbolsPending"));
    this.body.after(this.symbolsPending);
  }

  private endSymbolsPending(): void {
    this.symbolsPending?.remove();
    this.symbolsPending = null;
  }

  /** A formula's explanation, which replaces whatever was streamed. */
  setFormula(view: FormulaView, result: FormulaResult): void {
    this.formula = view;
    this.endSymbolsPending();
    this.meta.replaceChildren();
    this.written(formulaBody(this.lang, view, result));
  }

  /**
   * The whole of a formula's or a figure's explanation, in place of what was streamed. Stop stays until `formulaDone` puts the
   * card's actions in its place, a moment later: without it the bar would close and open again, and the text jump.
   */
  private written(body: HTMLElement[]): void {
    this.hasText = true;
    this.body.classList.remove("hb-loading");
    this.body.replaceChildren(...body);
  }

  /**
   * A formula's or a figure's card once it is written: nothing was recorded, so it offers only what it can do here. A figure's
   * card also says that its picture stayed on this device.
   */
  formulaDone(sensitiveSource: boolean): void {
    const figure = this.figure;
    const notes: StringKey[] = [
      ...(sensitiveSource ? (["sensitiveSource"] as const) : []),
      ...(figure ? (["figureLocal", "figureNotRecorded"] as const) : (["formulaNotRecorded"] as const)),
    ];
    this.note.textContent = notes.map((k) => t(this.lang, k)).join(" ");
    const button = (hb: string, label: string, onclick: () => void, className = "hb-quiet") =>
      h("button", { type: "button", className, "data-hb": hb, onclick }, label);
    const whole = this.formula?.onExplainWhole;
    // A figure's three actions share one row, as compact as Ask more.
    this.footer.classList.toggle("hb-fig-acts", !!figure);
    this.footer.replaceChildren(
      ...(figure ? [this.pickAnother()] : whole ? [button("explain-whole", t(this.lang, "formulaExplainWhole"), whole, "hb-primary")] : []),
      h("span", { className: "hb-spacer" }),
      ...(this.compose.childElementCount > 0 ? [] : [button("followup-open", t(this.lang, "followUp"), () => this.openFollowUp())]),
      button("reexplain", t(this.lang, "reexplain"), () => this.handlers.onReexplain?.()),
    );
  }

  /** A figure's card: the figure and its caption show at once, above what is written about it. */
  showFigure(view: FigureView): void {
    this.figure = view;
    this.body.before(figureHead(this.lang, view));
  }

  /** What is going on before anything is written, such as the figure being read. */
  status(key: StringKey): void {
    this.body.textContent = t(this.lang, key);
  }

  /** A figure's explanation, which replaces whatever was streamed. */
  setFigure(result: FigureResult): void {
    if (this.figure) this.written(figureBody(this.lang, this.figure, result));
  }

  /** A figure that could not be explained: nothing readable in the box, or no way to read it. Nothing was sent. */
  figureProblem(key: StringKey): void {
    this.body.classList.remove("hb-loading");
    this.body.replaceChildren(h("div", { "data-hb": "figure-problem" }, t(this.lang, key)));
    this.footer.replaceChildren(this.pickAnother());
  }

  private pickAnother(): HTMLButtonElement {
    const pick = () => this.figure?.onPickAnother();
    return h(
      "button",
      { type: "button", className: "hb-primary", "data-hb": "figure-again", onclick: pick },
      t(this.lang, "figurePickAnother"),
    );
  }

  /** `showEvidence`: shows where the page says it, when the explanation was found there. */
  setExplained(text: string, tier: Tier, showEvidence?: () => void): void {
    this.hasText = true;
    this.footer.querySelector('[data-hb="stop"]')?.remove();
    this.body.classList.remove("hb-loading");
    this.render(this.body, text);
    const label = t(this.lang, tier === "defined_in_source" ? "tierDefined" : "tierExternal");
    this.meta.replaceChildren(
      h("span", { className: `hb-tier hb-${tier}`, "data-hb": "tier" }, label),
      ...(showEvidence
        ? [
            " ",
            h(
              "button",
              { type: "button", className: "hb-link", "data-hb": "show-evidence", onclick: () => showEvidence() },
              t(this.lang, "showEvidence"),
            ),
          ]
        : []),
    );
  }

  ask(name: string, daysAgo: number): void {
    this.asking = true;
    const reply = (same: boolean) => {
      if (!this.asking) return;
      this.asking = false;
      this.footer.replaceChildren();
      this.handlers.onAnswer(same);
    };
    this.footer.replaceChildren(
      h(
        "div",
        { className: "hb-ask", "data-hb": "ask" },
        h("span", {}, t(this.lang, "askSame", { name, days: daysAgo })),
        h("button", { type: "button", className: "hb-primary", "data-hb": "ask-yes", onclick: () => reply(true) }, t(this.lang, "yes")),
        h("button", { type: "button", "data-hb": "ask-no", onclick: () => reply(false) }, t(this.lang, "no")),
      ),
    );
  }

  /** `sensitive`: the source was already sensitive, so there is nothing to mark. */
  done(recorded: boolean, sensitiveSource = false): void {
    if (!recorded) this.note.textContent = t(this.lang, "notRecorded");
    else if (sensitiveSource) this.note.textContent = t(this.lang, "sensitiveSource");
    const choice = (hb: string, action: CardAction, key: "understood" | "confused") => {
      const button = h("button", { type: "button", "data-hb": hb, "data-choice": true, disabled: !recorded }, t(this.lang, key));
      button.addEventListener("click", () => {
        for (const b of this.footer.querySelectorAll<HTMLButtonElement>("button[data-choice]")) b.disabled = true;
        button.classList.add("hb-chosen");
        this.handlers.onAction(action);
      });
      return button;
    };
    const sensitive = h(
      "button",
      { type: "button", className: "hb-quiet", "data-hb": "mark-sensitive", disabled: !recorded },
      t(this.lang, "markSensitive"),
    );
    sensitive.addEventListener("click", () => {
      sensitive.disabled = true;
      this.note.textContent = t(this.lang, "markedSensitive");
      this.handlers.onMarkSensitive();
    });
    const askMore = h(
      "button",
      { type: "button", className: "hb-quiet", "data-hb": "followup-open", onclick: () => this.openFollowUp() },
      t(this.lang, "followUp"),
    );
    this.footer.replaceChildren(
      choice("understood", "marked_understood", "understood"),
      choice("confused", "marked_confused", "confused"),
      h("span", { className: "hb-spacer" }),
      ...(this.compose.childElementCount > 0 ? [] : [askMore]),
      ...(sensitiveSource ? [] : [sensitive]),
    );
  }

  /** The page looks private: nothing has been sent, and nothing is until the reader answers. */
  choose(): void {
    this.asking = false;
    this.footer.replaceChildren();
    this.meta.replaceChildren();
    this.body.classList.remove("hb-loading");
    this.body.replaceChildren(choiceBox(this.lang, (choice, remember) => this.handlers.onChoose(choice, remember)));
  }

  /** `failedModel`: the model that failed, left out of the other models offered. */
  error(code: ErrorCode, retryAfterMs?: number, failedModel?: string): void {
    this.asking = false;
    this.endSymbolsPending();
    this.body.classList.remove("hb-loading");
    const box = h("div", { className: "hb-error", "data-hb": "error" }, errorText(this.lang, code, retryAfterMs));
    if (this.hasText) this.note.replaceChildren(box);
    else this.body.replaceChildren(box);
    // Nothing is under way any more, whatever the footer offers next.
    this.footer.querySelector('[data-hb="stop"]')?.remove();
    const others = MODEL_SPECIFIC.has(code) && this.models.length > 1 ? otherModels(this.models, failedModel) : [];
    if (RETRYABLE.has(code) || others.length > 0) {
      this.footer.replaceChildren(
        ...(RETRYABLE.has(code)
          ? [
              h(
                "button",
                { type: "button", className: "hb-primary", "data-hb": "retry", onclick: () => this.handlers.onRetry() },
                t(this.lang, "retry"),
              ),
            ]
          : []),
        ...others.map((m) =>
          h(
            "button",
            { type: "button", "data-hb": "retry-model", "data-model": m.id, onclick: () => this.handlers.onRetryWith(m.id) },
            t(this.lang, "tryModel", { model: m.label }),
          ),
        ),
      );
    }
  }

  followUpDelta(text: string): void {
    const stick = this.nearBottom();
    this.render(this.currentAnswer(), text);
    if (stick) this.scrollToEnd();
  }

  followUpDone(answer: string): void {
    this.render(this.currentAnswer(), answer);
    this.setPending(false);
  }

  /** A failed follow-up only affects its answer; the recorded explanation keeps its actions. */
  followUpError(code: ErrorCode, retryAfterMs?: number): void {
    this.currentAnswer().replaceChildren(h("div", { className: "hb-error", "data-hb": "error" }, errorText(this.lang, code, retryAfterMs)));
    this.setPending(false);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    document.removeEventListener("keydown", this.onKeyDown, true);
    if (this.asking) {
      this.asking = false;
      this.handlers.onAnswer(false);
    }
    this.el.remove();
    this.handlers.onClose();
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && e.isTrusted) this.close();
  };

  private openFollowUp(): void {
    if (this.compose.childElementCount > 0) return;
    const input = h("input", {
      type: "text",
      "data-hb": "followup-input",
      maxlength: "2000",
      placeholder: t(this.lang, "followUpPlaceholder"),
    });
    const send = () => {
      if (this.pending) return this.handlers.onCancel();
      const question = input.value.trim();
      if (!question) return;
      input.value = "";
      this.thread.append(h("div", { className: "hb-question", "data-hb": "followup-question", dir: "auto" }, question));
      this.startAnswer().textContent = t(this.lang, "loading");
      this.setPending(true);
      this.scrollToEnd();
      this.handlers.onFollowUp(question);
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing && !this.pending) send();
    });
    const button = h(
      "button",
      { type: "button", className: "hb-primary", "data-hb": "followup-send", onclick: send },
      t(this.lang, "send"),
    );
    this.input = input;
    this.sendButton = button;
    // The question box is open, so the button that opened it is no longer needed.
    this.footer.querySelector('[data-hb="followup-open"]')?.remove();
    this.compose.replaceChildren(h("div", { className: "hb-row" }, input, button));
    input.focus();
  }

  private pending = false;

  /** One question at a time: the service handles a single follow-up, so a second one would be dropped and the old answer would stay. */
  private setPending(pending: boolean): void {
    this.pending = pending;
    // While an answer is being written, the Send button stops it.
    if (this.sendButton) this.sendButton.textContent = t(this.lang, pending ? "stop" : "send");
    if (this.input) {
      this.input.readOnly = pending;
      if (!pending) this.input.focus();
    }
  }

  /** A new answer block below its question; only the latest one carries the `followup-answer` hook. */
  private startAnswer(): HTMLElement {
    this.answer?.removeAttribute("data-hb");
    this.answer = h("div", { className: "hb-body hb-answer", "data-hb": "followup-answer", dir: "auto" });
    this.thread.append(this.answer);
    return this.answer;
  }

  private currentAnswer(): HTMLElement {
    return this.answer ?? this.startAnswer();
  }

  private scroller(): HTMLElement | null {
    return this.el.querySelector<HTMLElement>(".hb-scroll");
  }

  private nearBottom(): boolean {
    const s = this.scroller();
    return !s || s.scrollHeight - s.scrollTop - s.clientHeight < 48;
  }

  private scrollToEnd(): void {
    const s = this.scroller();
    if (s) s.scrollTop = s.scrollHeight;
  }

  private render(target: HTMLElement, text: string): void {
    target.replaceChildren(renderMarkdown(text));
    for (const link of target.querySelectorAll<HTMLElement>(".hb-link")) {
      const open = () => this.confirmLink(link.dataset.url ?? "");
      link.addEventListener("click", open);
      link.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
    }
  }

  private confirmLink(url: string): void {
    if (!url) return;
    this.note.replaceChildren(
      h("span", { "data-hb": "link-confirm" }, t(this.lang, "openLink", { url })),
      " ",
      h(
        "button",
        { type: "button", "data-hb": "link-open", onclick: () => window.open(url, "_blank", "noopener,noreferrer") },
        t(this.lang, "openConfirm"),
      ),
    );
  }
}
