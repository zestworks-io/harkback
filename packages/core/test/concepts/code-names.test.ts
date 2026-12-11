import { describe, expect, it } from "vitest";
import type { EncounterFlag } from "@harkback/spec";
import { codePattern, isCodeName, looksLikeCode, Matcher, matcherEntriesFromState, replay, type MatcherEntry } from "../../src";
import { concept, ev, id } from "../helpers";

function selected(n: number, conceptN: number, selection: string, flags: EncounterFlag[] = ["selected_in_code"]) {
  return ev("encounter.created", {
    encounter_id: id(n),
    concept_id: id(conceptN),
    source_id: "url:https://developer.mozilla.org/x",
    locator: { exact: selection, prefix: "", suffix: "" },
    selection,
    explanation: { text: "e", tier: "external_knowledge", evidence_span: null, model: "test" },
    flags,
  });
}

const exact = (pattern: string, key = pattern.toLowerCase()): MatcherEntry => ({
  pattern,
  key,
  script: "latin",
  caseKey: null,
  exact: true,
});
const texts = (m: Matcher, raw: string, speech = false) => m.scan(raw, { speech }).map((h) => h.text);

describe("looksLikeCode", () => {
  it.each([
    "no_grad",
    "_private",
    "__init__",
    "torch.no_grad",
    "torch.nn.functional",
    "std::vector",
    "Array.prototype.map()",
    "map()",
    "useState",
    "getElementById",
    "useHTTPClient",
    "a->b",
    "Foo#bar",
  ])("takes %s for code", (name) => expect(looksLikeCode(name)).toBe(true));

  it.each([
    "Promise",
    "PyTorch",
    "promise",
    "attention",
    "mRNA",
    "siRNA",
    "pKa",
    "iPhone",
    "eLife",
    "macOS",
    "nanoGPT",
    "no grad",
    "C++",
    "U.S.",
    "Node.js",
    "ASP.NET",
    "Promise.all",
    "LoRA",
    "_",
    "123",
  ])("takes %s for an ordinary name", (name) => expect(looksLikeCode(name)).toBe(false));

  it("knows one identifier or a path of them", () => {
    expect(isCodeName("Promise")).toBe(true);
    expect(isCodeName(" torch.no_grad() ")).toBe(true);
    expect(isCodeName("no grad")).toBe(false);
    expect(isCodeName("Promise;")).toBe(false);
  });

  it("drops call parentheses from the pattern", () => {
    expect(codePattern(" map() ")).toBe("map");
    expect(codePattern("no_grad")).toBe("no_grad");
  });
});

describe("Matcher with names in code", () => {
  const m = new Matcher([exact("Promise"), exact("no_grad", "nograd")]);

  it("matches a name in code only as written", () => {
    expect(texts(m, "A Promise resolves.")).toEqual(["Promise"]);
    expect(texts(m, "I promise to call.")).toEqual([]);
    expect(texts(m, "PROMISE")).toEqual([]);
    expect(texts(m, "use no_grad here")).toEqual(["no_grad"]);
    expect(texts(m, "no grad, no gain")).toEqual([]);
    expect(texts(m, "a no-grad context")).toEqual([]);
    expect(texts(m, "No_Grad")).toEqual([]);
  });

  it("matches the name in a path", () => {
    expect(texts(m, "await Promise.all(xs)")).toEqual(["Promise"]);
    expect(texts(m, "with torch.no_grad():")).toEqual(["no_grad"]);
    expect(texts(m, "torch::no_grad")).toEqual(["no_grad"]);
  });

  it("matches no plural or other form, and no part of a longer identifier", () => {
    expect(texts(m, "Promises resolve.")).toEqual([]);
    expect(texts(m, "PromiseLike")).toEqual([]);
    expect(texts(m, "MyPromise")).toEqual([]);
    expect(texts(m, "_Promise")).toEqual([]);
    expect(texts(m, "$Promise")).toEqual([]);
    expect(texts(m, "Promise2")).toEqual([]);
    expect(texts(m, "enable_no_grad")).toEqual([]);
    expect(texts(m, "no_grad_")).toEqual([]);
  });

  it("matches a name that starts or ends with underscores, and underlines all of it", () => {
    const u = new Matcher([exact("__init__", "init"), exact("_private", "private"), exact("lambda_", "lambda")]);
    expect(u.scan("def __init__(self):").map((h) => h.text)).toEqual(["__init__"]);
    expect(texts(u, "self._private = 1; lambda_ = 2")).toEqual(["_private", "lambda_"]);
    expect(texts(u, "init the _init_ or ___init__ or __init___ list")).toEqual([]);
  });

  it("matches a name in code written right next to Chinese or Japanese", () => {
    expect(texts(m, "调用Promise.all方法")).toEqual(["Promise"]);
    expect(texts(m, "でno_gradを使う")).toEqual(["no_grad"]);
  });

  it("matches the name in a code sample on the page", () => {
    const code = "const ps = urls.map(fetch);\nawait Promise.all(ps);\nwith torch.no_grad():\n    y = model(x)";
    expect(texts(m, code)).toEqual(["Promise", "no_grad"]);
  });

  it("is never heard in captions", () => {
    expect(texts(m, "and then you promise the caller", true)).toEqual([]);
    expect(texts(m, "we wrap it in no grad", true)).toEqual([]);
    expect(texts(m, "we wrap it in no grade", true)).toEqual([]);
    expect(texts(m, "the promis is resolved", true)).toEqual([]);
  });

  it("still lets an ordinary name match its forms", () => {
    const both = new Matcher([exact("Promise"), { pattern: "promise", key: "other", script: "latin", caseKey: null }]);
    expect(both.scan("two promises").map((h) => h.key)).toEqual(["other"]);
  });
});

describe("matcherEntriesFromState with names selected in code", () => {
  const entry = (events: Parameters<typeof replay>[0], key: string) => matcherEntriesFromState(replay(events)).find((e) => e.key === key);

  it("makes a name selected in code exact, as it was written there", () => {
    const e = entry([concept(1, "Promise", "systems"), selected(10, 1, "Promise")], "promise");
    expect(e).toMatchObject({ pattern: "Promise", exact: true, caseKey: null });
    const m = new Matcher(matcherEntriesFromState(replay([concept(1, "Promise", "systems"), selected(10, 1, "Promise")])));
    expect(texts(m, "I promise. Promise.all")).toEqual(["Promise"]);
  });

  it("keeps a name selected in prose ordinary", () => {
    const e = entry([concept(1, "Promise", "systems"), selected(10, 1, "Promise", [])], "promise");
    expect(e?.exact).toBeUndefined();
  });

  it("makes a name that looks like code exact without any selection", () => {
    expect(entry([concept(1, "no_grad", "ml")], "nograd")).toMatchObject({ pattern: "no_grad", exact: true });
    expect(entry([concept(1, "Array.prototype.map()", "systems")], "arrayprototypemap")).toMatchObject({
      pattern: "Array.prototype.map",
      exact: true,
    });
  });

  it("uses the spelling selected in code over the concept's own", () => {
    const e = entry([concept(1, "no grad", "ml"), selected(10, 1, "no_grad")], "nograd");
    expect(e).toMatchObject({ pattern: "no_grad", exact: true });
  });

  it("drops call parentheses from a selection", () => {
    expect(entry([concept(1, "no_grad", "ml"), selected(10, 1, "no_grad()")], "nograd")).toMatchObject({ pattern: "no_grad" });
  });

  it("ignores a selection in code that is not one name, or is another form of the name", () => {
    expect(entry([concept(1, "Promise", "systems"), selected(10, 1, "new Promise")], "promise")?.exact).toBeUndefined();
    expect(entry([concept(1, "Promise", "systems"), selected(10, 1, "Promise;")], "promise")?.exact).toBeUndefined();
    // A variable named "promises" says nothing about how "Promise" is written.
    expect(entry([concept(1, "Promise", "systems"), selected(10, 1, "promises")], "promise")?.exact).toBeUndefined();
  });

  it("prefers the spelling of the alias, then the latest spelling selected in code", () => {
    const c = concept(1, "Promise", "systems");
    expect(entry([c, selected(10, 1, "PROMISE"), selected(11, 1, "Promise"), selected(12, 1, "promise")], "promise")?.pattern).toBe(
      "Promise",
    );
    expect(entry([c, selected(10, 1, "PROMISE"), selected(11, 1, "promise")], "promise")?.pattern).toBe("promise");
    // Another form selected first does not keep the name from being exact.
    expect(entry([c, selected(10, 1, "promises"), selected(11, 1, "Promise")], "promise")).toMatchObject({
      pattern: "Promise",
      exact: true,
    });
  });

  it("leaves a product name with one dot ordinary unless it was selected in code", () => {
    expect(entry([concept(1, "Node.js", "systems")], "nodejs")?.exact).toBeUndefined();
    expect(entry([concept(1, "Node.js", "systems"), selected(10, 1, "Node.js")], "nodejs")).toMatchObject({
      pattern: "Node.js",
      exact: true,
    });
  });

  it("leaves names in other scripts alone", () => {
    expect(entry([concept(1, "微调", "ml"), selected(10, 1, "微调")], "微调")?.exact).toBeUndefined();
  });
});
