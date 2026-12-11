// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { selectionInCode } from "../../src/lib/source/extract";

const html = `
<article>
  <p id="prose">A <code id="inline">Promise</code> resolves once; see <a href="#">the guide</a>.</p>
  <pre><code id="sample">await Promise.all(ps);</code></pre>
  <pre class="highlight"><span id="pygments">with torch.no_grad():</span></pre>
  <pre class="highlight"><code><span class="c1" id="py-comment"># keep the gradient off</span>
<span class="n" id="py-name">no_grad</span></code></pre>
  <pre><code class="hljs"><span class="hljs-comment" id="js-comment">// wait for every promise</span></code></pre>
  <pre id="plain">A plain text file.</pre>
  <div class="cm-editor"><div class="cm-content"><div class="cm-line" id="cm">const x = useState(0);</div></div></div>
  <div class="monaco"><div class="view-line"><span><span id="monaco">no_grad</span></span></div></div>
</article>`;

function rangeOver(startNode: Node, start: number, endNode: Node, end: number): Range {
  const r = document.createRange();
  r.setStart(startNode, start);
  r.setEnd(endNode, end);
  return r;
}
const text = (id: string): Text => document.getElementById(id)!.firstChild as Text;
const word = (id: string, w: string): Range => {
  const t = [...document.getElementById(id)!.childNodes].find((n): n is Text => n instanceof Text && n.data.includes(w))!;
  const at = t.data.indexOf(w);
  return rangeOver(t, at, t, at + w.length);
};

describe("selectionInCode", () => {
  document.body.innerHTML = html;

  it("is true for inline code in a sentence", () => {
    expect(selectionInCode(word("inline", "Promise"))).toBe(true);
  });

  it("is true for a code sample", () => {
    expect(selectionInCode(word("sample", "Promise"))).toBe(true);
    expect(selectionInCode(word("pygments", "no_grad"))).toBe(true);
  });

  it("is true for the lines of a code editor", () => {
    expect(selectionInCode(word("cm", "useState"))).toBe(true);
    expect(selectionInCode(word("monaco", "no_grad"))).toBe(true);
  });

  it("is true when the range covers the code element itself", () => {
    const code = document.getElementById("inline")!;
    const r = document.createRange();
    r.selectNodeContents(code);
    expect(selectionInCode(r)).toBe(true);
  });

  it("is false for a comment in a code sample, and true for the code next to it", () => {
    expect(selectionInCode(word("py-comment", "gradient"))).toBe(false);
    expect(selectionInCode(word("js-comment", "promise"))).toBe(false);
    expect(selectionInCode(word("py-name", "no_grad"))).toBe(true);
  });

  it("is false for prose, a plain text pre, and a selection of prose and code together", () => {
    expect(selectionInCode(word("prose", "resolves"))).toBe(false);
    expect(selectionInCode(word("plain", "plain"))).toBe(false);
    const prose = document.getElementById("prose")!.firstChild as Text;
    expect(selectionInCode(rangeOver(prose, 0, text("inline"), 7))).toBe(false);
  });
});
