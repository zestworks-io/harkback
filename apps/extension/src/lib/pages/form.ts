import { h } from "../ui/dom";

export function input(value: string, onInput: (v: string) => void, attrs: Record<string, unknown> = {}): HTMLInputElement {
  const el = h("input", { type: "text", value, ...attrs });
  el.addEventListener("input", () => onInput(el.value));
  return el;
}

export function numberInput(value: number, onInput: (v: number) => void, attrs: Record<string, unknown> = {}): HTMLInputElement {
  const el = h("input", { type: "number", value: String(value), ...attrs });
  el.addEventListener("input", () => onInput(Number(el.value)));
  return el;
}

export function checkbox(checked: boolean, onChange: (v: boolean) => void, attrs: Record<string, unknown> = {}): HTMLInputElement {
  const el = h("input", { type: "checkbox", checked, ...attrs });
  el.addEventListener("change", () => onChange(el.checked));
  return el;
}

/**
 * A checkbox with a third state: left alone (inherits from a broader rule), on, or explicitly off. Only "on" looks ticked: left
 * alone is an empty box, and explicitly off is a box with a cross, so a setting that is not on never looks as if it were.
 */
export function triState(
  value: boolean | undefined,
  onChange: (v: boolean | undefined) => void,
  titles: { unset: string; on: string; off: string },
  attrs: Record<string, unknown> = {},
) {
  let current = value;
  const el = h("input", { type: "checkbox", ...attrs });
  el.dataset.tri = "";
  const paint = () => {
    const state = current === undefined ? "unset" : current ? "on" : "off";
    el.checked = current === true;
    // Drawn by the CSS from data-state, so this shows nothing; it makes screen readers say "mixed" for not set, apart from off.
    el.indeterminate = current === undefined;
    el.dataset.state = state;
    el.title = titles[state];
  };
  paint();
  el.addEventListener("click", () => {
    current = current === undefined ? true : current === true ? false : undefined;
    onChange(current);
    paint();
  });
  return el;
}

export const field = (label: string, control: HTMLElement, cls = ""): HTMLElement =>
  h("label", { className: `field ${cls}`.trim() }, h("span", {}, label), control);

export const choice = (control: HTMLElement, label: string): HTMLElement => h("label", { className: "choice" }, control, label);

/** A settings card: a title, an optional description, its controls and an optional footer of buttons. */
export const card = (title: string, desc: string | null, body: (Node | null)[], foot: Node[] = []): HTMLElement =>
  h(
    "section",
    { className: "card" },
    h("div", { className: "card-head" }, h("h2", {}, title), desc ? h("p", {}, desc) : null),
    h("div", { className: "card-body" }, ...body),
    foot.length > 0 ? h("div", { className: "card-foot" }, ...foot) : null,
  );
