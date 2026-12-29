# Chrome Web Store listing: English

**Name:** Harkback: Explain Terms in Papers and Docs

**Summary** (limit 132 characters):
Explain terms, formulas and figures in papers, docs and lecture captions. Meet a term again and see what you understood last time.

**Category:** Productivity

**Language:** English

## Description

Harkback is for people who read papers and technical documents. Select a term and it explains the term in the context of the paragraph you are reading. Every explanation is saved in your browser. When the same term turns up on a later page, even spelled differently, Harkback underlines it and shows what you understood last time.

It does not try to be a better chatbot. It adds what a chat window lacks: memory.

WHAT IT CAN EXPLAIN
• Terms: any word or phrase you select, in the context of its paragraph.
• Formulas: select a formula, or one symbol of it, on arXiv, Wikipedia, Stack Exchange and most technical blogs. The card says in plain words what the formula says and what each symbol means.
• Figures, charts and tables: press Alt+Shift+F and drag a box over one. Harkback reads the text in the box on your computer and explains what the figure shows and how to read it.
• Lecture captions: on YouTube, Coursera, edX and Panopto, turn on captions, pause and select a term in the caption line.
• Docs sites and forums: add MDN, the Python and PyTorch documentation, Read the Docs, Wikipedia, Stack Overflow and Hacker News with one button.

HOW IT WORKS
• Select a term, then click Explain, use the right-click menu, or press Alt+Shift+E. The explanation uses the paragraph and section around the term, and quotes the page when the page defines it.
• Review the terms you are unsure about. Harkback schedules them with the FSRS-7 memory model: grade yourself Again, Hard, Good or Easy and each term comes back just before you would forget it. Terms that build on others are reviewed in the right order, and a confused term points to the prerequisites you may be missing. Right-click the toolbar icon to open Review or History.
• Preview a page before you read it: see which of its key terms are new to you and which you already know.
• On later pages, terms you have looked up are underlined. Hover to see the earlier explanation, where you met it, and how well you understood it. Abbreviations match their full names ("LLM" and "Large Language Model").
• Ask follow-up questions on any card. The conversation is saved with the explanation. Stop an answer midway, or retry with another model if one fails.
• Your records form a knowledge graph of concepts, aliases, prerequisites, variants and related terms. Confirm a relation the model was unsure about, and split a concept that joined two different terms (this also undoes a merge). Search it, review it, see it as a map, export it as Markdown notes (with [[links]] for Obsidian), as Anki cards, or as a JSONL backup that you can import again.
• Contribute to the data commons: Harkback builds an anonymous file from your look-ups in openly licensed arXiv and DOI papers (paper id, term, field, how well you understood it, the month), shows you all of it, and saves it on your computer.

PDFs AND PAPERS
arXiv papers work automatically. Other PDFs open in Harkback's own reader, with formulas typeset. Scanned PDFs are read with OCR on your computer as you scroll, then behave like text. English is built in; other languages are downloaded once from a list. Other websites are scanned only when you click the toolbar button or allow the site. Under Settings → Sites you can also add GitHub (READMEs, issues and pull requests), Notion, Google Docs (published or mobile view) and YouTube captions, or add common research sites such as bioRxiv, PubMed and OpenReview with one button. In YouTube's automatic captions, terms are recognised even when speech recognition writes them in lower case, spells them out letter by letter, or mishears them slightly.

YOU CHOOSE THE MODEL
Harkback has no server and no account. You connect your own model: either one that runs on your computer, so your text never leaves it, or a hosted service that you use with your own API key. Models on your own network work too. Chrome's built-in model (Gemini Nano) runs on your computer with nothing to set up. It is a small model, so it is slower than a cloud model and best for short explanations.

PRIVACY
• Your records stay in your browser. The developer receives nothing.
• Only what you trigger is sent to the model you configured: for an explanation, the selected text, its paragraph, the section and the page title; for a page preview, the page text; for "Check my answer", the term and your answer.
• Mark a source as sensitive and its content is sent only to a local model, never to a remote one. A page that looks private (a private GitHub repository, an unpublished Notion or Google Docs page) is not sent to any model until you choose Local only or Send anyway.
• Private windows explain but record nothing.
• Explain a figure reads the figure's picture on your computer: only its text, its caption and the sentences that refer to it are sent to your model, and nothing about it is recorded.
• On YouTube, Harkback reads only the captions the player is showing, and only after you add the site.
• The data commons file has no quotes, explanations, addresses or exact times, and never includes a sensitive source. Nothing is uploaded: you decide whether to submit it anywhere.
• Harkback itself downloads only optional OCR language data, once, checked against a checksum. If you choose Chrome's built-in model, Chrome downloads that model when you click Download.
• No analytics, no ads, no tracking. Open source under Apache-2.0.
• API keys are stored unencrypted in the extension's storage; use a key with a spending limit.

LANGUAGES
The interface is available in ten languages, and explanations can be written in 16.

Source code, privacy policy and support: see the links on this page.
