/** The paper the sentence on the last setup step is quoted from. A look-up made there is recorded as one from this paper. */
export const SETUP_SOURCE = {
  source_id: "arxiv:1706.03762",
  ids: { url: "https://arxiv.org/abs/1706.03762", arxiv: "1706.03762" },
  title: "Attention Is All You Need",
  license: "unknown",
};

/** From the paper's abstract, word for word; `term` is the part setup offers to explain. */
export const SETUP_SENTENCE = {
  before: "We propose a new simple network architecture, the Transformer, based solely on ",
  term: "attention mechanisms",
  after: ", dispensing with recurrence and convolutions entirely.",
};
