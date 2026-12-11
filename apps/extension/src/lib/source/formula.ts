import { symbolMatcher, texKey, type FormulaDefinition } from "@harkback/core";
import { SYMBOLS } from "../ui/math";
import type { ExtractedPage } from "./extract";

/** A selected formula, or one symbol of it, with the formula's LaTeX as the page gives it. */
export interface FormulaSelection {
  tex: string;
  /** Set when one symbol was selected: that symbol, as LaTeX. */
  symbol?: string;
  /** The formula on the page: a `<math>`, or the element a renderer (KaTeX, MathJax) draws it in. */
  element: Element;
  /** The formula's MathML, shown on the card as the page draws it; without it the LaTeX is typeset. */
  mathml?: Element;
  /** The equation number printed beside a display equation, without brackets. */
  number?: string;
}

const GREEK = new Set([
  ...Object.entries(SYMBOLS)
    .filter(([, v]) => /^\p{Script=Greek}$/u.test(v))
    .map(([k]) => k),
  "vartheta",
  "varrho",
  "varsigma",
  "varpi",
  "upsilon",
  "Upsilon",
]);
/** Unicode → LaTeX command, the first name listed winning (`epsilon` over `varepsilon`). */
const COMMAND_OF = new Map<string, string>();
for (const [name, ch] of Object.entries(SYMBOLS))
  if (/^[A-Za-z]+$/.test(name) && ch.trim() && !COMMAND_OF.has(ch)) COMMAND_OF.set(ch, name);
// LaTeX draws \phi as ϕ and \varphi as φ, \epsilon as ϵ and \varepsilon as ε; MathML keeps the drawn letter.
for (const [ch, name] of [
  ["ϕ", "phi"],
  ["φ", "varphi"],
  ["ϵ", "epsilon"],
  ["ε", "varepsilon"],
  ["ϑ", "vartheta"],
  ["ϱ", "varrho"],
  ["ς", "varsigma"],
  ["ϖ", "varpi"],
  ["υ", "upsilon"],
] as const)
  COMMAND_OF.set(ch, name);
/** Accents MathML draws over a letter, by the LaTeX command that makes them. */
const ACCENTS: Record<string, string> = {
  "^": "hat",
  ˆ: "hat",
  "̂": "hat",
  "~": "tilde",
  "˜": "tilde",
  "¯": "bar",
  "‾": "bar",
  "→": "vec",
  "˙": "dot",
  "¨": "ddot",
};
/** Commands that style or accent one letter, which with it is a symbol of its own (\mathbf{X}, \hat{r}). */
const STYLED = new Set(
  "mathbf bm boldsymbol mathcal mathbb mathit mathsf mathfrak mathscr mathtt hat widehat tilde widetilde bar overline vec dot ddot check breve".split(
    " ",
  ),
);
/** Commands whose argument is a word, not symbols. */
const WORDS = new Set("mathrm text textrm textit textbf operatorname mbox".split(" "));
/** Words LaTeX has a command for; any other word is written upright with `\mathrm`. */
const LATEX_OPERATORS = new Set("log ln exp sin cos tan max min arg lim sup inf det Pr dim ker".split(" "));
export const SCRIPTED = new Set("msub msup msubsup munder mover munderover".split(" "));

/** Joins LaTeX pieces, keeping a command apart from a letter after it (`\sigma x`, not `\sigmax`). */
export function join(parts: string[]): string {
  let out = "";
  for (const p of parts) out += /\\[A-Za-z]+$/.test(out) && /^[A-Za-z]/.test(p) ? ` ${p}` : p;
  return out;
}

/** A letter of Unicode's mathematical alphabets: bold as \mathbf, bold italic as \bm, any other style as the plain letter. */
function mathLetter(ch: string): string | null {
  const cp = ch.codePointAt(0) ?? 0;
  const letterlike = LETTERLIKE[ch];
  if (letterlike) return letterlike;
  if (cp < 0x1d400 || cp > 0x1d7ff) return null;
  // Each Greek alphabet ends in the variant letters ∂ ϵ ϑ ϰ ϕ ϱ ϖ, which NFKC would fold into ∂ ε θ κ φ ρ π.
  const greek = cp >= 0x1d6a8 && cp <= 0x1d7c9 ? (cp - 0x1d6a8) % 58 : -1;
  const plain = greek >= 51 ? "∂ϵϑϰϕϱϖ"[greek - 51]! : ch.normalize("NFKC");
  const letter = COMMAND_OF.has(plain) ? `\\${COMMAND_OF.get(plain)}` : plain;
  const style = ALPHABETS.find(([from, to]) => cp >= from && cp <= to)?.[2];
  return style ? `\\${style}{${letter}}` : letter;
}

/** Unicode's mathematical alphabets and the LaTeX command of each; italic and plain letters need none. */
const ALPHABETS: readonly (readonly [number, number, string])[] = [
  [0x1d400, 0x1d433, "mathbf"],
  [0x1d468, 0x1d49b, "bm"],
  [0x1d49c, 0x1d503, "mathcal"],
  [0x1d504, 0x1d537, "mathfrak"],
  [0x1d538, 0x1d56b, "mathbb"],
  [0x1d56c, 0x1d59f, "mathfrak"],
  [0x1d5a0, 0x1d66f, "mathsf"],
  [0x1d670, 0x1d6a3, "mathtt"],
  [0x1d6a8, 0x1d6e1, "mathbf"],
  [0x1d71c, 0x1d755, "bm"],
  [0x1d756, 0x1d7c9, "mathsf"],
  [0x1d7ce, 0x1d7d7, "mathbf"],
  [0x1d7d8, 0x1d7e1, "mathbb"],
  [0x1d7e2, 0x1d7f5, "mathsf"],
  [0x1d7f6, 0x1d7ff, "mathtt"],
];
/** Letters of those alphabets that Unicode keeps in the Letterlike Symbols block instead. */
const LETTERLIKE: Record<string, string> = Object.fromEntries(
  (
    [
      ["ℬℰℱℋℐℒℳℛℯℊℴ", "mathcal"],
      ["ℂℍℕℙℚℝℤ", "mathbb"],
      ["ℭℌℑℜℨ", "mathfrak"],
    ] as const
  ).flatMap(([letters, style]) => [...letters].map((c) => [c, `\\${style}{${c.normalize("NFKC")}}`])),
);

/** MathML's `mathvariant` values and the LaTeX command of each; italic and normal need none. */
const VARIANTS: Record<string, string> = {
  bold: "mathbf",
  "bold-italic": "bm",
  "double-struck": "mathbb",
  script: "mathcal",
  "bold-script": "mathcal",
  fraktur: "mathfrak",
  "bold-fraktur": "mathfrak",
  "sans-serif": "mathsf",
  monospace: "mathtt",
};

function token(text: string): string {
  // Function application and invisible times are not drawn, so not written.
  const s = text
    .trim()
    .replace(/−/g, "-")
    .replace(/[\u2061-\u2064]/g, "");
  if ([...s].length === 1) {
    const styled = mathLetter(s);
    if (styled) return styled;
    const cmd = COMMAND_OF.get(s);
    return cmd ? `\\${cmd}` : s;
  }
  return s;
}

/** LaTeX for a MathML subtree, for the forms LaTeXML writes. */
export function texOfMathml(el: Element): string {
  const kids = [...el.children];
  const arg = (i: number): string => (kids[i] ? texOfMathml(kids[i]) : "");
  switch (el.localName) {
    case "semantics":
      return kids[0] ? texOfMathml(kids[0]) : "";
    case "annotation":
    case "annotation-xml":
      return "";
    case "mi": {
      const s = (el.textContent ?? "").trim();
      // KaTeX and MathJax style a plain letter with an attribute (<mi mathvariant="bold">W</mi>) rather than Unicode's alphabets.
      const variant = VARIANTS[el.getAttribute("mathvariant") ?? ""];
      if (variant && [...s].length === 1 && mathLetter(s) === null) return `\\${variant}{${token(s)}}`;
      if ([...s].length <= 1) return token(s);
      // LaTeXML runs styled letters together (𝐖𝐗 for \mathbf{W}\mathbf{X}): each is a symbol of its own.
      if ([...s].every((c) => mathLetter(c) !== null)) return join([...s].map(token));
      return LATEX_OPERATORS.has(s) ? `\\${s}` : `\\mathrm{${s}}`;
    }
    case "mn":
    case "mo":
    case "mtext":
      return token(el.textContent ?? "");
    case "msub":
    case "munder":
      return `${arg(0)}_{${arg(1)}}`;
    case "mover": {
      const accent = ACCENTS[(kids[1]?.textContent ?? "").trim()];
      if (accent && (el.getAttribute("accent") === "true" || kids[1]?.localName === "mo")) return `\\${accent}{${arg(0)}}`;
      return `${arg(0)}^{${arg(1)}}`;
    }
    case "msup":
      return `${arg(0)}^{${arg(1)}}`;
    case "msubsup":
    case "munderover":
      return `${arg(0)}_{${arg(1)}}^{${arg(2)}}`;
    case "mfrac":
      return `\\frac{${arg(0)}}{${arg(1)}}`;
    case "msqrt":
      return `\\sqrt{${join(kids.map(texOfMathml))}}`;
    case "mroot":
      return `\\sqrt[${arg(1)}]{${arg(0)}}`;
    default:
      return join(kids.map(texOfMathml));
  }
}

/** The end of a `{…}` group starting at `i`, or of one token. */
function groupEnd(tex: string, i: number): number {
  if (tex[i] === "{") {
    for (let depth = 0, j = i; j < tex.length; j++) {
      if (tex[j] === "{") depth++;
      else if (tex[j] === "}" && --depth === 0) return j + 1;
    }
    return tex.length;
  }
  if (tex[i] === "\\") {
    const m = /^\\[A-Za-z]+/.exec(tex.slice(i));
    return i + (m ? m[0].length : 2);
  }
  return Math.min(tex.length, i + 1);
}

/** Identifiers of a formula with their sub- and superscripts, in order of first appearance: `["Q", "K^T", "d_k", "V"]`. */
export function symbolsOf(tex: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < tex.length;) {
    let end = -1;
    if (tex[i] === "\\") {
      const name = /^\\([A-Za-z]+)/.exec(tex.slice(i))?.[1];
      if (!name) {
        i += 2;
        continue;
      }
      i += name.length + 1;
      if (WORDS.has(name)) {
        while (tex[i] === " ") i++;
        if (tex[i] === "{") i = groupEnd(tex, i);
        continue;
      }
      if (STYLED.has(name)) {
        let j = i;
        while (tex[j] === " ") j++;
        if (tex[j] !== "{") continue;
        end = groupEnd(tex, j);
        i -= name.length + 1;
      } else {
        if (!GREEK.has(name)) continue;
        end = i;
        i -= name.length + 1;
      }
    } else if (/[A-Za-z]/.test(tex[i]!)) {
      end = i + 1;
    } else {
      i++;
      continue;
    }
    while (tex[end] === "_" || tex[end] === "^" || tex[end] === "'") end = tex[end] === "'" ? end + 1 : groupEnd(tex, end + 1);
    // Powers and inverses are operations on the symbol, not part of its name: H_F^{-1} is H_F.
    const symbol = tex.slice(i, end).replace(/\^(?:\{\s*-?\d+\s*\}|\d)/g, "");
    if (!seen.has(texKey(symbol))) {
      seen.add(texKey(symbol));
      out.push(symbol);
    }
    i = end;
  }
  return out;
}

/**
 * Elements a math renderer draws a formula in: KaTeX, MathJax 3 and 4, MathJax 2 (whose TeX is in the script after the
 * frame), and Wikipedia's image fallback. A bare `<math>`, as arXiv's LaTeXML writes it, is a formula too. Wikipedia now
 * also draws with MathJax: its `<math>` (class mwe-math-element) is hidden for screen readers before an `mjx-container`, and
 * MathJax copies the class onto groups of the drawing, so only the old wrapping `span` counts here.
 */
const RENDERED = '.katex, mjx-container, [id^="MathJax-Element-"][id$="-Frame"], span.mwe-math-element';
/** Text a renderer keeps for screen readers, copying or its source, which the reader does not see. */
const UNSEEN =
  "annotation, annotation-xml, .katex-mathml, mjx-assistive-mml, .MJX_Assistive_MathML, .MathJax_Preview, .mwe-math-mathml-a11y, script, style";

/** A formula drawn on the page: its LaTeX, its MathML when the page has it, and whether it is shown on a line of its own. */
export interface MathHost {
  tex: string;
  mathml?: Element;
  display: boolean;
}

/** LaTeX as a renderer keeps it, without the display style and the braces Wikipedia wraps around it. */
function cleanTex(tex: string): string {
  let t = tex.trim();
  const wrapped = /^\{\\(?:displaystyle|textstyle)\s*([\s\S]*)\}$/.exec(t);
  if (wrapped && groupEnd(t, 0) === t.length) t = wrapped[1]!;
  return t.replace(/\\displaystyle\s*/g, "").trim();
}

/** Whether `el` is a formula of its own: a renderer's drawing, or a `<math>` outside one. */
export function isFormula(el: Element): boolean {
  return el.localName === "math" ? !el.parentElement?.closest(RENDERED) && !drawnElsewhere(el) : el.matches(RENDERED);
}

/** Wikipedia's hidden `<math>` copy whose drawing is the `mjx-container` right after it; the drawing is the formula. */
function drawnElsewhere(math: Element): boolean {
  const copy = math.parentElement?.closest(".mwe-math-mathml-a11y");
  return !!copy && isScreenReaderCopy(copy);
}

/** Wikipedia's screen-reader copy of a formula that MathJax draws right after it; the page is read from the drawing. */
export function isScreenReaderCopy(el: Element): boolean {
  return el.matches(".mwe-math-mathml-a11y") && el.nextElementSibling?.localName === "mjx-container";
}

/** The `<math>` Wikipedia keeps for screen readers just before its MathJax drawing. */
function wikipediaCopy(container: Element): Element | null {
  const prev = container.previousElementSibling;
  return prev?.matches(".mwe-math-mathml-a11y") ? prev.querySelector("math") : null;
}

/** The LaTeX Wikipedia keeps on its `<math>`: in `alttext`, or in the source of the page (data-mw's body.extsrc). */
function wikipediaTex(math: Element | null | undefined): string | null {
  if (!math) return null;
  const alt = math.getAttribute("alttext");
  if (alt) return alt;
  try {
    const src = (JSON.parse(math.getAttribute("data-mw") ?? "null") as { body?: { extsrc?: unknown } } | null)?.body?.extsrc;
    return typeof src === "string" ? src : null;
  } catch {
    return null;
  }
}

/** The formula `el` is in: the element a renderer draws it in, or the page's `<math>`; null outside any formula. */
export function formulaElement(el: Element | null): Element | null {
  return el?.closest(RENDERED) ?? el?.closest("math") ?? null;
}

/** Whether a formula is shown on a line of its own. */
export function isDisplay(el: Element): boolean {
  return el.localName === "math" ? el.getAttribute("display") === "block" : (mathHost(el)?.display ?? false);
}

/** What a formula element holds; null when the page keeps neither its LaTeX nor its MathML (KaTeX set to draw HTML only). */
export function mathHost(el: Element): MathHost | null {
  const withMathml = (tex: string | null | undefined, mathml: Element | null | undefined, display: boolean): MathHost | null => {
    const t = cleanTex(tex || (mathml ? texOfMathml(mathml) : ""));
    return t ? { tex: t, ...(mathml ? { mathml } : {}), display } : null;
  };
  if (el.localName === "math") return withMathml(el.getAttribute("alttext"), el, el.getAttribute("display") === "block");
  if (el.matches(".katex")) {
    const mathml = el.querySelector(".katex-mathml math");
    const tex = mathml?.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
    return withMathml(tex, mathml, !!el.closest(".katex-display") || mathml?.getAttribute("display") === "block");
  }
  if (el.localName === "mjx-container") {
    // MathJax 4 can keep the LaTeX on the MathML; MathJax 3 keeps only the MathML, for screen readers. Wikipedia keeps its
    // MathML, with the LaTeX, just before the drawing.
    const wiki = wikipediaCopy(el);
    const mathml = el.querySelector("mjx-assistive-mml math") ?? wiki;
    const tex = el.getAttribute("data-latex") ?? mathml?.getAttribute("data-latex") ?? wikipediaTex(wiki);
    return withMathml(tex, mathml, el.getAttribute("display") === "true" || mathml?.getAttribute("display") === "block");
  }
  if (el.matches(".mwe-math-element")) {
    const mathml = el.querySelector("math");
    const tex = mathml?.getAttribute("alttext") ?? el.querySelector("img")?.getAttribute("alt");
    return withMathml(tex, mathml, mathml?.getAttribute("display") === "block" || !!el.querySelector(".mwe-math-fallback-image-display"));
  }
  // MathJax 2: the frame, then <script type="math/tex" id="MathJax-Element-N">.
  const script = el.ownerDocument.getElementById(el.id.replace(/-Frame$/, ""));
  const type = script?.localName === "script" ? (script.getAttribute("type") ?? "") : "";
  const mathml = el.querySelector(".MJX_Assistive_MathML math");
  return withMathml(type.startsWith("math/tex") ? script!.textContent : null, mathml, /mode\s*=\s*display/.test(type));
}

function nonSpace(s: string): number {
  return s.replace(/\s/g, "").length;
}

function unseen(n: Node): boolean {
  return !!n.parentElement?.closest(UNSEEN);
}

/** The pieces of text under `node` the reader sees, cut to `range` when one is given, each with whether it is in `formula`. */
function* shownPieces(node: Node, range?: Range): Generator<{ text: string; node: Text }> {
  const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let n = node.nodeType === Node.TEXT_NODE ? node : walk.nextNode(); n; n = walk.nextNode()) {
    const textNode = n as Text;
    if (unseen(textNode) || (range && !range.intersectsNode(textNode))) continue;
    const from = range && textNode === range.startContainer ? range.startOffset : 0;
    const to = range && textNode === range.endContainer ? range.endOffset : textNode.data.length;
    yield { text: textNode.data.slice(from, to), node: textNode };
    if (node.nodeType === Node.TEXT_NODE) break;
  }
}

/** The text of a node as the reader sees it, or of the part of it in `range`. */
export function shownText(node: Node, range?: Range): string {
  let out = "";
  for (const piece of shownPieces(node, range)) out += piece.text;
  return out;
}

/**
 * Characters of a range as the reader sees them: the TeX and MathML a renderer keeps for its source or for screen readers
 * are not shown, so not counted. A formula drawn without text (MathJax 3's glyphs are CSS, its SVG paths) counts as many
 * characters as its MathML has.
 */
function shownCharacters(range: Range, formula: Element): { total: number; inMath: number } {
  let total = 0;
  let inMath = 0;
  for (const piece of shownPieces(range.commonAncestorContainer, range)) {
    const count = nonSpace(piece.text);
    total += count;
    if (formula.contains(piece.node)) inMath += count;
  }
  if (inMath === 0 && formula.localName !== "math" && nonSpace(shownText(formula)) === 0) {
    const drawn = nonSpace(mathHost(formula)?.mathml?.textContent ?? "");
    total += drawn;
    inMath += drawn;
  }
  return { total, inMath };
}

/** How many words with letters or digits a piece of text holds. */
function wordsIn(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

function asElement(n: Node): Element | null {
  return n.nodeType === Node.ELEMENT_NODE ? (n as Element) : n.parentElement;
}

/** The share of a range's text a formula must hold for the selection to be read as that formula. */
const MATH_SHARE = 0.6;

/** Where LaTeXML prints an equation's number: one equation, or a group of rows under one number. */
export const TAGS = ".ltx_tag_equation, .ltx_tag_equationgroup";
/** A display equation's row; LaTeXML splits an aligned row into one <math> per cell. */
const ROW = "table.ltx_equation tr, table.ltx_equationgroup tr";

/** The number a tag prints, without brackets. */
export function tagNumber(tag: Element | null | undefined): string | undefined {
  return /^\(?\s*(.+?)\s*\)?$/.exec(tag?.textContent?.trim() ?? "")?.[1];
}

/** The number printed beside the display equation `el` is in. */
function numberOf(el: Element): string | undefined {
  return tagNumber(el.closest("tr")?.querySelector(TAGS) ?? el.closest("table.ltx_equation, table.ltx_equationgroup")?.querySelector(TAGS));
}

/** A <math>'s LaTeX as the page gives it, without the display style LaTeXML adds to aligned cells. */
export function texOfCell(math: Element): string {
  return cleanTex(math.getAttribute("alttext")?.trim() || texOfMathml(math));
}

/** A row of an aligned equation, read as one formula: its cells' LaTeX joined. */
function rowSelection(row: Element, maths: Element[]): FormulaSelection | null {
  const tex = join(maths.map(texOfCell));
  if (!tex) return null;
  const number = numberOf(row);
  // The card typesets the joined LaTeX: one cell's MathML is part of the row only.
  return { tex, element: maths[0]!, ...(number ? { number } : {}) };
}

/**
 * Letters as they are compared: MathJax 2 draws them from Unicode's math alphabets (𝑑 for d), accents are drawn as
 * characters of their own (r̂, KaTeX's ˆ), and KaTeX pads with zero-width spaces.
 */
function fold(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[\s\u200b{}_^ˆ˜¯‾→˙¨′']/g, "");
}

/** A symbol's letters as a renderer draws them: \alpha_{i} is αi, \mathbf{W} is W. */
function glyphsOf(tex: string): string {
  return fold(tex.replace(/\\([A-Za-z]+)/g, (_, name: string) => (STYLED.has(name) ? "" : (SYMBOLS[name] ?? ""))));
}

/** A symbol without its scripts: c for c^{FP32}, X for X_ℓ. */
function baseOf(symbol: string): string {
  return symbol.replace(/[_^](\{(?:[^{}]|\{[^{}]*\})*\}|\\[A-Za-z]+|.)/g, "");
}

/**
 * The symbol of `tex` that letters selected in a drawn formula are: the symbol drawn with exactly those letters (dk for
 * d_k), or else the one symbol whose base letter they are (d for d_k).
 */
function symbolOfGlyphs(tex: string, selected: string): string | undefined {
  const text = fold(selected);
  if (!text) return undefined;
  const symbols = symbolsOf(tex);
  for (const test of [(s: string) => glyphsOf(s), (s: string) => glyphsOf(baseOf(s))]) {
    const found = symbols.filter((s) => test(s) === text);
    if (found.length === 1) return found[0];
    if (found.length > 1) return undefined;
  }
  return undefined;
}

/** The formula a selection inside a renderer's drawing is, or the symbol of it the selected letters are. */
function renderedSelection(range: Range, formula: Element, host: MathHost): FormulaSelection {
  const sel: FormulaSelection = { tex: host.tex, element: formula, ...(host.mathml ? { mathml: host.mathml } : {}) };
  const only = symbolsOf(host.tex);
  if (only.length === 1 && texKey(only[0]!) === texKey(host.tex)) return { ...sel, symbol: host.tex };
  const selected = shownText(range.commonAncestorContainer, range);
  if (nonSpace(selected) === nonSpace(shownText(formula))) return sel;
  const symbol = symbolOfGlyphs(host.tex, selected);
  return symbol ? { ...sel, symbol } : sel;
}

/** The formulas a range touches, each once: a renderer's `<math>` copy is part of its drawing, not a formula of its own. */
function formulasIn(common: Element, range: Range): Element[] {
  return [...common.querySelectorAll(`${RENDERED}, math`)].filter(
    (m) => range.intersectsNode(m) && formulaElement(m.parentElement) === null && !(m.localName === "math" && drawnElsewhere(m)),
  );
}

/**
 * The formula a selection is, or the symbol of one; null when the selection is prose, even prose with a little math in it.
 * Reads LaTeXML's markup (`<math alttext>`, display equations in `table.ltx_equation` with their number beside them), and
 * formulas drawn by KaTeX, MathJax and Wikipedia, whose LaTeX or MathML the page keeps beside the drawing.
 */
export function formulaSelection(range: Range): FormulaSelection | null {
  const common = asElement(range.commonAncestorContainer);
  if (!common) return null;
  const inside = formulaElement(common);
  let math: Element;
  if (inside && inside.localName !== "math") {
    const host = mathHost(inside);
    return host ? renderedSelection(range, inside, host) : null;
  }
  if (inside) {
    math = inside;
  } else {
    const hits = formulasIn(common, range);
    const row = hits[0]?.closest(ROW);
    // A whole aligned equation: one row of a display equation, which LaTeXML splits into a <math> per cell.
    if (hits.length > 1 && row && hits.every((m) => m.localName === "math" && m.closest("tr") === row)) return rowSelection(row, hits);
    if (hits.length !== 1) return null;
    const shown = shownCharacters(range, hits[0]!);
    // A display formula and the one word before or after it ("with σ(z) = …", dragged across because the drawing selects
    // nothing) is the formula: the word alone is no term. Inline math is not: "temperature τ" or "Let d_k" is prose.
    const prose = wordsIn(shownText(common, range));
    const oneWord = shown.inMath > 0 && isDisplay(hits[0]!) && prose - wordsIn(shownText(hits[0]!, range)) <= 1;
    if (shown.total === 0 || (shown.inMath / shown.total < MATH_SHARE && !oneWord)) return null;
    if (hits[0]!.localName !== "math") {
      const host = mathHost(hits[0]!);
      return host ? { tex: host.tex, element: hits[0]!, ...(host.mathml ? { mathml: host.mathml } : {}) } : null;
    }
    math = hits[0]!;
  }
  const cell = texOfCell(math);
  if (!cell) return null;
  // A cell of an aligned row is half an equation: the formula is the whole row.
  const cells = [...(math.closest(ROW)?.querySelectorAll("math") ?? [])];
  const tex = cells.length > 1 ? join(cells.map(texOfCell)) : cell;
  const number = numberOf(math);
  const sel: FormulaSelection = { tex, element: math, ...(cells.length > 1 ? {} : { mathml: math }), ...(number ? { number } : {}) };
  if (!inside) return sel;

  // One identifier selected, or a letter of one: climb to the identifier with its scripts.
  let node: Element | null = common;
  // Climbs from a letter to its symbol with scripts (d of d_k, or its k), but not out of the limits of max or sum.
  const LIMITS = new Set(["munder", "mover", "munderover"]);
  while (node && node !== math && node.parentElement && SCRIPTED.has(node.parentElement.localName)) {
    const parent: Element = node.parentElement;
    if (parent.firstElementChild !== node) {
      // A script of max, sum or a word such as argmin is an expression of its own, not part of that operator's name.
      const base = parent.firstElementChild;
      const word = !!base && (base.localName === "mtext" || base.localName === "mo" || [...(base.textContent ?? "").trim()].length > 1);
      if (LIMITS.has(parent.localName) || word) break;
    }
    node = parent;
  }
  if (!node || node === math || !(node.localName === "mi" || SCRIPTED.has(node.localName))) {
    // The whole of a formula that is one symbol, such as an inline d_k.
    const only = symbolsOf(cell);
    return only.length === 1 && texKey(only[0]!) === texKey(cell) ? { ...sel, symbol: cell } : sel;
  }
  // Part of a run of letters in one element (the 𝐖 of 𝐖𝐗): the selected letters are the symbol.
  if (
    node.localName === "mi" &&
    range.startContainer === range.endContainer &&
    range.startContainer.nodeType === Node.TEXT_NODE &&
    range.toString().trim() !== (node.textContent ?? "").trim()
  ) {
    const part = token(range.toString());
    const one = symbolsOf(part);
    if (one.length === 1 && texKey(one[0]!) === texKey(part)) return { ...sel, symbol: part };
  }
  const symbol = texOfMathml(node);
  const found = symbolsOf(symbol);
  // symbolsOf leaves powers out of a name (H^{-1} is H): one symbol found in the selection is the symbol selected.
  const bare = symbol.replace(/\^(?:\{\s*-?\d+\s*\}|\d)/g, "");
  return found.length === 1 && texKey(found[0]!) === texKey(bare) ? { ...sel, symbol: found[0]! } : sel;
}

const CUE = /\b(where|denotes?|let|is the|are the|be the|we write|notation|stands? for|represents?)\b/i;
const NOTATION_SECTION = /notation|preliminar|background|problem (setup|setting|formulation)|definitions?/i;
const PER_SYMBOL = 3;
const MAX_CHARS = 4000;
const MAX_SENTENCE = 600;

/**
 * Sentences of the page that may define the symbols of `tex`, best first: those with a defining cue ("let", "denote",
 * "where"), in a notation section, before the formula, and the "where …" sentence right after a display equation.
 * `at` is the formula's element on the page.
 */
export function definitionsFor(page: ExtractedPage, tex: string, at?: Element): FormulaDefinition[] {
  const symbols = symbolsOf(tex);
  if (symbols.length === 0) return [];
  const atIndex = at ? page.blocks.findIndex((b) => b.el === at || b.el.contains(at)) : -1;
  const display = !!at && isDisplay(at);
  type Candidate = { text: string; score: number; order: number };
  const sentences: Candidate[] = [];
  page.blocks.forEach((b, i) => {
    if (b.code || i === atIndex) return;
    const text = page.text.slice(b.start, b.end).replace(/\s+/g, " ").trim();
    if (!text) return;
    // The first prose after a display equation, past its number.
    const afterEquation =
      display &&
      i > atIndex &&
      atIndex >= 0 &&
      page.blocks.slice(atIndex + 1, i).every((x) => /^\(?[\w.]+\)?$/.test(page.text.slice(x.start, x.end).trim()));
    text.split(/(?<=[.!?;:])\s+(?=[A-Z\\(]|where\b)/).forEach((s, k) => {
      const sentence = s.slice(0, MAX_SENTENCE);
      let score = 0;
      if (CUE.test(sentence)) score += 2;
      if (NOTATION_SECTION.test(b.section)) score += 2;
      if (atIndex >= 0 && i < atIndex) score += 1;
      if (afterEquation && k === 0 && /^where\b/i.test(sentence)) score += 3;
      sentences.push({ text: sentence, score, order: sentences.length });
    });
  });
  const picked = new Set<Candidate>();
  // The page often names a symbol without the scripts the formula gives it, or with others: c for c^{FP32}, X_ℓ for X.
  for (const symbol of symbols) {
    const find = (test: (text: string) => boolean) =>
      sentences
        .filter((s) => s.score > 0 && test(s.text))
        .sort((a, b) => b.score - a.score || a.order - b.order)
        .slice(0, PER_SYMBOL);
    let best = find(symbolMatcher(symbol));
    if (best.length === 0) best = find(symbolMatcher(baseOf(symbol), { scripted: true }));
    for (const s of best) picked.add(s);
  }
  const out: FormulaDefinition[] = [];
  let chars = 0;
  for (const s of [...picked].sort((a, b) => b.score - a.score || a.order - b.order)) {
    if (chars + s.text.length > MAX_CHARS) continue;
    if (out.some((d) => d.text === s.text)) continue;
    chars += s.text.length;
    out.push({ id: `d${out.length + 1}`, text: s.text });
  }
  return out;
}
