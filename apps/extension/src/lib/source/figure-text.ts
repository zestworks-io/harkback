// How figures are named in text: captions, their labels and the sentences that refer to them. No DOM here, so the
// background can use it too.

/** Captions and references are cut to these lengths, and at most this many sentences refer to a figure. */
export const CAPTION_CHARS = 800;
const SENTENCE_CHARS = 600;
const MAX_REFERENCES = 3;

const FIGURE_WORDS = String.raw`Figures?|Figs?\.?|Figuras?|Abbildung(?:en)?|Abb\.|Рисунок|Рис\.?|Şekil|图|圖|図|그림|شكل`;
const TABLE_WORDS = String.raw`Tables?|Tabs?\.|Tablas?|Tabelas?|Tabellen?|Tableaux?|Tableau|Таблица|Tablo|表|표|جدول`;
const OTHER_WORDS = String.raw`Charts?|Graphs?|Plots?|Diagrams?|Exhibits?|Schemes?|Gráficos?|Graphiques?|Grafiken?`;
const NUMBER = String.raw`(?:[A-Z]?[0-9]+(?:[.\-–][0-9]+)*[a-z]?|[IVXLC]+)`;

/** A caption starts with what it is and its number: "Figure 3", "Fig. 3", "Table II", "图 3", "Abbildung 2". */
const CAPTION = new RegExp(String.raw`^\s*(${FIGURE_WORDS}|${TABLE_WORDS}|${OTHER_WORDS})\s*(${NUMBER})(?=[\s.:：。,，|)\-–—]|$)`, "iu");

/** The same, as a pattern to pass to a script run in a page; compiled with the flags "iu". */
export const CAPTION_PATTERN = CAPTION.source;

export const collapse = (s: string): string => s.replace(/\s+/g, " ").trim();

/** Whether a text starts like a caption. */
export const captionLike = (text: string): boolean => CAPTION.test(text);

/** How the document names the figure its caption is of ("Figure 3", "Table II"); null when the caption does not say. */
export function figureLabel(caption: string): string | null {
  const m = CAPTION.exec(caption);
  return m ? `${m[1]!}${/^[\p{Script=Han}\p{Script=Hangul}]/u.test(m[1]!) ? "" : " "}${m[2]!.replace(/[.\-–]$/, "")}` : null;
}

/** The words a document may use for the kind of figure a label names, as a pattern: "Fig. 3" and "Figures 2 and 3" both mean Figure 3. */
function wordsFor(kind: string): string {
  const k = kind.toLowerCase();
  if (new RegExp(`^(?:${FIGURE_WORDS})$`, "iu").test(k)) return FIGURE_WORDS;
  if (new RegExp(`^(?:${TABLE_WORDS})$`, "iu").test(k)) return TABLE_WORDS;
  return `${kind.replace(/s$/i, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?`;
}

/** Sentences end at . ! ? before a capital or a number, but not after "Fig." or "e.g."; and at 。！？ and line ends. */
const SENTENCE_END =
  /(?<!\b(?:Figs?|Tabs?|Eqs?|Secs?|Refs?|e\.g|i\.e|cf|al|vs|Abb|No|Nr|approx|resp)\.)(?<=[.!?])\s+(?=[\p{Lu}\p{N}(“"])|(?<=[。！？])|\n+/u;

/**
 * Up to three sentences of the page that mention the figure by its label, as "Figure 3", "Fig. 3", "Fig 3" or "Figures 2
 * and 3"; never the caption itself.
 */
export function referringSentences(text: string, label: string | null, caption: string): string[] {
  const m = label ? /^(\S+?)\s*(\S+)$/u.exec(label) : null;
  if (!m) return [];
  const number = m[2]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const and = String.raw`(?:,|and|&|or|to|und|y|et|e|和|与|及|、|–|-)`;
  // A word for it ("Figure") starts a word of its own; a Chinese or Korean one ("图") may follow other characters ("如图3").
  const start = /^[\p{Script=Han}\p{Script=Hangul}]/u.test(m[1]!) ? "" : String.raw`(?<![\p{L}])`;
  const mention = new RegExp(String.raw`${start}(?:${wordsFor(m[1]!)})\s*(?:${NUMBER}\s*${and}\s*)*${number}(?![0-9]|[.\-–][0-9])`, "iu");
  const own = collapse(caption).slice(0, 60);
  const out: string[] = [];
  for (const raw of text.split(SENTENCE_END)) {
    const s = collapse(raw ?? "");
    if (!s || !mention.test(s)) continue;
    // The caption, or a sentence of it, is not a sentence about the figure.
    if (own && (s.startsWith(own) || collapse(caption).includes(s))) continue;
    if (out.includes(s)) continue;
    out.push(s.slice(0, SENTENCE_CHARS));
    if (out.length >= MAX_REFERENCES) break;
  }
  return out;
}
