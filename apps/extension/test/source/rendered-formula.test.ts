// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contextForRange, extractPage } from "../../src/lib/source/extract";
import { definitionsFor, formulaSelection, isFormula, mathHost, texOfMathml } from "../../src/lib/source/formula";

const parsed = new DOMParser().parseFromString(readFileSync("apps/extension/fixtures/rendered-math.html", "utf8"), "text/html");
document.documentElement.remove();
document.appendChild(document.importNode(parsed.documentElement, true));
const $ = (sel: string) => document.querySelector(sel)!;

const ATTENTION = "\\mathrm{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V";

function textNodes(el: Node, shownOnly = true): Text[] {
  const out: Text[] = [];
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode())
    if (!shownOnly || !n.parentElement?.closest(".katex-mathml, mjx-assistive-mml, script")) out.push(n as Text);
  return out;
}
/** A range over the shown text from the start of `from` to the end of `to`. */
function span(from: Node, to: Node = from): Range {
  const a = textNodes(from)[0]!;
  const z = textNodes(to).at(-1)!;
  const r = document.createRange();
  r.setStart(a, 0);
  r.setEnd(z, z.data.length);
  return r;
}
/** A range over one shown character of `el`'s text. */
function letter(el: Element, ch: string): Range {
  const t = textNodes(el).find((n) => n.data === ch)!;
  const r = document.createRange();
  r.selectNodeContents(t);
  return r;
}

describe("KaTeX", () => {
  const eq = $("#k-eq .katex");

  it("reads a formula from the TeX KaTeX keeps beside its drawing, with its MathML for the card", () => {
    const sel = formulaSelection(span(eq.querySelector(".katex-html")!));
    expect(sel).toMatchObject({ tex: ATTENTION, element: eq });
    expect(sel?.symbol).toBeUndefined();
    expect(sel?.mathml?.localName).toBe("math");
    expect(mathHost(eq)?.display).toBe(true);
    expect(mathHost($("#k-before .katex"))?.display).toBe(false);
  });

  it("reads a drawn letter as the symbol it is the base of", () => {
    expect(formulaSelection(letter(eq, "d"))).toMatchObject({ tex: ATTENTION, symbol: "d_k" });
    expect(formulaSelection(letter(eq, "Q"))?.symbol).toBe("Q");
  });

  it("reads a letter with its subscript as that symbol", () => {
    const d = textNodes(eq).find((n) => n.data === "d")!;
    const k = textNodes(eq).find((n) => n.data === "k")!;
    const r = document.createRange();
    r.setStart(d, 0);
    r.setEnd(k, 1);
    expect(formulaSelection(r)?.symbol).toBe("d_k");
  });

  it("reads styled letters and Greek letters as their symbols", () => {
    const bold = $("#k-bold .katex");
    expect(formulaSelection(letter(bold, "W"))?.symbol).toBe("\\mathbf{W}");
    expect(formulaSelection(letter(bold, "α"))?.symbol).toBe("\\alpha_i");
  });

  it("reads an inline formula that is one symbol as that symbol", () => {
    expect(formulaSelection(span($("#k-let .katex-html")))).toMatchObject({ tex: "d_k", symbol: "d_k" });
  });

  it("reads a selection that is mostly one formula as it, and prose around it as a term", () => {
    const p = $("#k-before");
    const r = document.createRange();
    r.setStart(p.firstChild!, 0);
    r.setEnd(p.lastChild!, (p.lastChild as Text).data.length);
    expect(formulaSelection(r)).toBeNull();
    expect(formulaSelection(span($("#k-before .katex")))?.tex).toBe(ATTENTION);
  });

  it("does not read a formula KaTeX drew without its MathML", () => {
    const p = document.createElement("p");
    p.innerHTML = '<span class="katex"><span class="katex-html"><span class="mord mathnormal">x</span></span></span>';
    document.body.append(p);
    expect(formulaSelection(span(p))).toBeNull();
    p.remove();
  });
});

describe("MathJax 3", () => {
  const inline = $("#m-before mjx-container");

  it("reads the formula from its screen-reader MathML, which holds the only text it has", () => {
    expect(textNodes(inline)).toHaveLength(0);
    const r = document.createRange();
    r.selectNode(inline);
    expect(formulaSelection(r)?.tex).toBe("L=-\\sum_{i}\\log p(x_{i})");
  });

  it("counts a formula drawn without text by its MathML, so a selection of it and a little prose is the formula", () => {
    const r = document.createRange();
    r.setStartBefore(inline);
    const after = inline.nextSibling as Text;
    r.setEnd(after, after.data.indexOf("here"));
    expect(formulaSelection(r)?.tex).toBe("L=-\\sum_{i}\\log p(x_{i})");
    const prose = document.createRange();
    prose.setStart($("#m-before").firstChild!, 0);
    prose.setEnd(after, after.data.length);
    expect(formulaSelection(prose)).toBeNull();
  });

  it("writes MathJax's MathML as LaTeX, styled letters included", () => {
    const m = new DOMParser().parseFromString(
      '<math><mi mathvariant="bold">W</mi><mo>&#x2061;</mo><mi mathvariant="double-struck">R</mi></math>',
      "text/html",
    );
    expect(texOfMathml(m.querySelector("math")!)).toBe("\\mathbf{W}\\mathbb{R}");
  });

  it("prefers the LaTeX MathJax 4 keeps", () => {
    const c = document.createElement("mjx-container");
    c.innerHTML = '<mjx-assistive-mml><math data-latex="x^2"><msup><mi>x</mi><mn>2</mn></msup></math></mjx-assistive-mml>';
    expect(mathHost(c)?.tex).toBe("x^2");
  });
});

describe("MathJax 2 and Wikipedia", () => {
  document.body.insertAdjacentHTML(
    "beforeend",
    `<p id="mj2">so <span class="MathJax_Preview"></span><span class="MathJax" id="MathJax-Element-7-Frame"><span class="math"><span class="mi">𝐸</span><span class="mo">=</span><span class="mi">𝑚</span><span class="msup"><span class="mi">𝑐</span><span class="mn">2</span></span></span><span class="MJX_Assistive_MathML"><math><mi>E</mi><mo>=</mo><mi>m</mi><msup><mi>c</mi><mn>2</mn></msup></math></span></span><script type="math/tex; mode=display" id="MathJax-Element-7">E = mc^2</script></p>
     <p id="wiki">as <span class="mwe-math-element"><span class="mwe-math-mathml-inline mwe-math-mathml-a11y" style="display: none;"><math alttext="{\\displaystyle \\nabla \\cdot \\mathbf {E} }"><mi>x</mi></math></span><img class="mwe-math-fallback-image-inline" alt="{\\displaystyle \\nabla \\cdot \\mathbf {E} }"></span> says</p>`,
  );

  it("reads MathJax 2's TeX from the script after its frame", () => {
    const frame = $("#MathJax-Element-7-Frame");
    expect(formulaSelection(span(frame.querySelector(".math")!))).toMatchObject({ tex: "E = mc^2", element: frame });
    // MathJax 2 draws letters from Unicode's math alphabets.
    expect(formulaSelection(letter(frame, "𝑐"))?.symbol).toBe("c");
    expect(mathHost(frame)?.display).toBe(true);
  });

  it("reads Wikipedia's TeX without the display style it wraps it in", () => {
    expect(mathHost($("#wiki .mwe-math-element"))?.tex).toBe("\\nabla \\cdot \\mathbf {E}");
  });
});

describe("Wikipedia drawn by MathJax", () => {
  // Wikipedia's reading view: a <math> for screen readers, its LaTeX in data-mw, then MathJax's SVG drawing, whose groups
  // carry the <math>'s classes.
  const SOFTMAX = "\\sigma(\\mathbf{z})_i = \\frac{e^{z_i}}{\\sum_{j=1}^K e^{z_j}}";
  const copy = (id: string, display: boolean) =>
    `<span class="mwe-math-mathml-a11y" style="clip: rect(1px, 1px, 1px, 1px); position: absolute;"><math id="${id}-math" class="mwe-math-element mwe-math-element-${display ? "block" : "inline"} mathjax_ignore"${display ? ' display="block"' : ""}><mi>σ</mi><mo>(</mo><mi>z</mi><msub><mo>)</mo><mi>i</mi></msub><mo>=</mo><mi>e</mi></math></span>`;
  const drawing = (display: boolean) =>
    `<mjx-container class="MathJax" jax="SVG"${display ? ' display="true"' : ""}><svg><g class="mwe-math-element"><g><use></use></g></g></svg></mjx-container>`;
  document.body.insertAdjacentHTML(
    "beforeend",
    `<p id="wmj">with ${copy("wmj", true)}${drawing(true)}.</p>
     <p id="wmj-prose">the softmax of the input vector ${copy("wmj-inline", false)}${drawing(false)} sums to one</p>`,
  );
  for (const id of ["wmj-math", "wmj-inline-math"])
    $(`#${id}`).setAttribute("data-mw", JSON.stringify({ name: "math", attrs: {}, body: { extsrc: `{\\displaystyle ${SOFTMAX}}` } }));
  const container = $("#wmj mjx-container");

  it("reads the LaTeX from the screen-reader copy before the drawing", () => {
    const host = mathHost(container);
    expect(host?.tex).toBe(SOFTMAX);
    expect(host?.display).toBe(true);
    expect(host?.mathml).toBe($("#wmj-math"));
  });

  it("reads the drawing as the formula, and the copy and the drawing's groups as no formula of their own", () => {
    expect(isFormula(container)).toBe(true);
    expect(isFormula($("#wmj-math"))).toBe(false);
    expect(isFormula(container.querySelector("g")!)).toBe(false);
  });

  it("takes the drawing selected alone, or with the one word before it, as the formula", () => {
    const alone = document.createRange();
    alone.selectNode(container);
    expect(formulaSelection(alone)).toMatchObject({ tex: SOFTMAX, element: container });
    const withWord = document.createRange();
    withWord.setStart($("#wmj").firstChild!, 0);
    withWord.setEnd($("#wmj").lastChild!, 1);
    expect(formulaSelection(withWord)).toMatchObject({ tex: SOFTMAX, element: container });
  });

  it("leaves a sentence with a small formula in it as prose", () => {
    const r = document.createRange();
    r.selectNodeContents($("#wmj-prose"));
    expect(formulaSelection(r)).toBeNull();
  });

  it('leaves one word with inline math as prose on other pages too: KaTeX\'s "Let d_k" and LaTeXML\'s "where x"', () => {
    const k = $("#k-let");
    const r = document.createRange();
    r.setStart(k.firstChild!, 0);
    r.setEndAfter(k.querySelector(".katex")!);
    expect(formulaSelection(r)).toBeNull();
    const host = document.createElement("p");
    host.innerHTML = 'where <math alttext="x"><mi>x</mi></math> is the input';
    document.body.append(host);
    const w = document.createRange();
    w.setStart(host.firstChild!, 0);
    w.setEndAfter(host.querySelector("math")!);
    expect(formulaSelection(w)).toBeNull();
    // A display equation with the word before it is the equation.
    const eq = document.createElement("p");
    eq.innerHTML = 'where <math alttext="x=1" display="block"><mi>x</mi><mo>=</mo><mn>1</mn></math>';
    document.body.append(eq);
    const d = document.createRange();
    d.setStart(eq.firstChild!, 0);
    d.setEndAfter(eq.querySelector("math")!);
    expect(formulaSelection(d)).toMatchObject({ tex: "x=1" });
    host.remove();
    eq.remove();
  });

  it("leaves one word with inline math as prose", () => {
    const p = $("#wmj-prose");
    const before = p.firstChild as Text;
    const r = document.createRange();
    r.setStart(before, before.data.indexOf("vector"));
    r.setEndAfter(p.querySelector("mjx-container")!);
    expect(formulaSelection(r)).toBeNull();
  });

  it("reads the page with the formula's LaTeX once, not the copy's letters", () => {
    const page = extractPage(document, "https://en.wikipedia.org/wiki/Softmax_function");
    expect(page.text.split(SOFTMAX).length - 1).toBe(2);
    expect(page.text).not.toContain("σ(zi)");
  });
});

describe("a page of rendered formulas", () => {
  const page = extractPage(document, "https://example.com/attention");

  it("reads each formula as its LaTeX, once, without the glyphs and screen-reader copies", () => {
    expect(page.text).toContain("Let d_k denote the dimension");
    expect(page.text).toContain(`We compute ${ATTENTION} for every query.`);
    expect(page.text).toContain("The loss is L=-\\sum_{i}\\log p(x_{i}) here.");
    expect(page.text).not.toContain("annotation");
    expect(page.text).not.toMatch(/QKTdk/);
  });

  it("maps a selection inside a drawing to the formula's place in the page text", () => {
    const ctx = contextForRange(page, letter($("#k-eq .katex"), "V"));
    expect(ctx?.paragraph).toBe(ATTENTION);
    expect(ctx?.locator.prefix).toMatch(/for every query\.$/);
    expect(ctx?.locator.suffix).toMatch(/^where Q, K and V/);
  });

  it("gives prose selected around a drawn formula with the formula written once, as its LaTeX", () => {
    const p = $("#k-let");
    const r = document.createRange();
    r.setStart(p.firstChild!, 0);
    const after = p.lastChild as Text;
    r.setEnd(after, after.data.indexOf(" the dimension"));
    expect(contextForRange(page, r)?.selection).toBe("Let d_k denote");
  });

  it("finds the sentences that define the symbols, the where-sentence after a display equation among them", () => {
    const texts = definitionsFor(page, ATTENTION, $("#k-eq .katex")).map((d) => d.text);
    expect(texts.some((t) => t.startsWith("Let d_k denote"))).toBe(true);
    expect(texts.some((t) => t.startsWith("where Q, K and V are the matrices"))).toBe(true);
  });
});

describe("review fixes", () => {
  const katex = (html: string) => {
    const host = document.createElement("p");
    host.innerHTML = html;
    document.body.append(host);
    return host;
  };

  it("finds ℓ and other letterlike symbols selected in a drawn formula", () => {
    const p = katex(
      '<span class="katex"><span class="katex-mathml"><math><semantics><mrow><msub><mi>X</mi><mi mathvariant="normal">ℓ</mi></msub><mi>W</mi></mrow><annotation encoding="application/x-tex">X_\\ell W</annotation></semantics></math></span><span class="katex-html" aria-hidden="true"><span class="mord"><span class="mord mathnormal">X</span><span class="msupsub"><span class="mord mtight">ℓ</span></span></span><span class="mord mathnormal">W</span></span></span>',
    );
    const xl = p.querySelector(".katex-html .mord")!;
    const r = document.createRange();
    r.selectNodeContents(xl);
    expect(formulaSelection(r)?.symbol).toBe("X_\\ell");
    p.remove();
  });

  it("gives a whole KaTeX formula selected from inside as its LaTeX once, and letters inside one as shown", () => {
    const page = extractPage(document, "https://example.com/attention");
    const r = document.createRange();
    r.selectNodeContents($("#k-before .katex"));
    expect(contextForRange(page, r)?.selection).toBe(ATTENTION);
    expect(contextForRange(page, letter($("#k-eq .katex"), "V"))?.selection).toBe("V");
  });

  it("does not style a letter twice", () => {
    const m = new DOMParser().parseFromString('<math><mi mathvariant="bold">𝐖</mi></math>', "text/html");
    expect(texOfMathml(m.querySelector("math")!)).toBe("\\mathbf{W}");
  });

  it("typesets an aligned row from its joined LaTeX rather than showing one cell", () => {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<table class="ltx_equation"><tr><td><math id="c1" alttext="a"><mi>a</mi></math></td><td><math id="c2" alttext="=b+c"><mo>=</mo><mi>b</mi><mo>+</mo><mi>c</mi></math></td></tr></table>',
    );
    const r = document.createRange();
    r.selectNodeContents($("#c2"));
    const sel = formulaSelection(r);
    expect(sel?.tex).toBe("a=b+c");
    expect(sel?.mathml).toBeUndefined();
  });
});
