# Changelog

All notable changes to Harkback. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## 1.0.15 - 2026-12-28

### Added

- **Setup ends with a real explanation.** A fourth step, _Try it_, shows a sentence from a paper. Click _Explain_, or select any words in it, and the model you just connected explains it in the same card as on a web page. The look-up is saved in your history. If the model fails, _Back_ takes you to the choice of model. _Done_ ends setup and opens your history.

### Changed

- **Chrome's built-in model comes first in setup** when your device can run it and you have no model yet. Elsewhere setup starts with Ollama, as before.
- **The name says what Harkback does.** The store and the browser's list of extensions now show "Harkback: Explain Terms in Papers and Docs", with the name and summary in ten languages.

### Fixed

- A download of Chrome's built-in model that was already under way when setup opened stayed at 0%; press _Download model_ to follow it.
- On a formula's card, a symbol's row no longer closes when the page scrolls under a still pointer, which took _Show on page_ away, and the card no longer jumps as its buttons appear.
- In setup, a message such as "Get Chrome's built-in model ready first" goes away once you pick another service, change the address or key, or start the download.
- Testing a connection that offers a single model says "1 model", not "1 models".
- Picking _Custom_ in setup after Chrome's built-in model no longer fills in an address that cannot be used.

## 1.0.14 - 2026-12-11

### Added

- **Explain a figure.** Right-click a page and choose _Harkback: Explain a figure_, press `Alt+Shift+F`, or click _Explain a figure_ in the PDF reader's bar or in the page preview, then drag a box over a chart, a diagram or a table. Harkback reads the text in the box on your computer, finds the figure's caption and up to three sentences of the page that refer to it, and the card shows the figure, its caption, what it shows and how to read it, and the text that was read. In the PDF reader the PDF's own text is used, and OCR only when there is too little of it. Only that text is sent to your model, never the picture. Nothing about a figure is recorded, follow-up questions included. When the box has no text and no caption, nothing is sent and the card says so. Esc cancels the box.

## 1.0.13 - 2026-12-11

### Added

- **Docs, Wikipedia and forums in one click.** A new _+ Docs, Wikipedia and forums_ button on the Sites tab adds MDN, the Python and PyTorch documentation, Read the Docs, Wikipedia, Stack Overflow and the Stack Exchange sites, Hacker News and a few public Discourse forums, scanned automatically once you save and grant access.
- **Names in code are matched as written.** A term you look up by selecting it inside code, inline or in a code sample, is recorded as a name in code and underlined only where it is written the same way: `Promise` no longer underlines the verb "promise", and `no_grad` no longer underlines "no grad" or "no-grad", while both still underline in `Promise.all` and `torch.no_grad`. Names that only code writes, with an underscore, as a `::` path or a dotted path of three names (`torch.nn.functional`), with call parentheses or in lower camel case, are matched this way even when looked up in prose; product names such as `Node.js` are not. Comments in code samples count as prose. Names in code are not matched by their plural or other forms, nor inside a longer identifier, nor loosely in automatic captions.

### Changed

- **Site switches show only "on" as ticked.** Each switch of a site rule on the Sites tab (_Auto-scan_, _Sensitive_, _Disabled_) is now an empty box when not set, a filled box with a tick when on, and a box with a cross when off for sure. Before, "not set" was drawn as a dash that was easy to read as ticked. A click still goes not set, on, off and back, and pointing at a switch says which state it is in. Screen readers announce a switch that is not set as partly checked (mixed), so it is told apart from one that is off.

### Fixed

- **"Saved." goes away.** After _Save changes_, the "Saved." message now disappears after a few seconds, and the note left by a suggestion button such as _+ Video captions_ is cleared once you save. Warnings stay until the next action.
- **No duplicate "Try with" buttons.** When a model fails, the card no longer offers that same model again among the other models to try, and two models with the same name are told apart by number.
- **Formulas on Wikipedia are explained again.** Wikipedia now draws its formulas with MathJax, and _Explain_ on one of them explained a nearby word instead. A formula on Wikipedia is read again from the LaTeX the page keeps beside its drawing. When a display formula is selected together with the one word before or after it, as happens when dragging across a drawing that cannot itself be selected, the selection is explained as the formula, and the word is no longer recorded as a term. A word selected with inline math is still prose.
- **No prompt tags in explanations.** A small model, such as Chrome's built-in model, sometimes wrote the prompt's markup back around the term (`<selected>Promise</selected>`). Those tags are now removed, both while the explanation is written and once it is done.

## 1.0.12 - 2026-12-03

### Added

- **Captions of lecture videos on any site.** On Coursera, edX, Panopto and any other site you add, a video's standard caption track (WebVTT) is read like YouTube's captions once you turn them on: terms you have looked up before are underlined in the caption line, and you can pause, select a term and explain it with the captions you have watched as context. The lookup is recorded with its playback position. Harkback draws the caption line itself, over the video, in place of the browser's or the player's, so that it can be underlined and selected; in full screen the captions go back to the player. With captions off the page is read as any page. The _+ YouTube captions_ button is now _+ Video captions_ and adds Coursera, edX and Panopto as well.

## 1.0.11 - 2026-11-28

### Added

- **Explain formulas on blogs, Q&A sites and Wikipedia.** _Explain a formula_ now works wherever a page draws its formulas with KaTeX, MathJax (versions 2, 3 and 4) or Wikipedia's math, not only on arXiv: Stack Exchange, Distill, course notes and most technical blogs. The formula is read from the TeX or MathML the page keeps beside what it draws, so the card shows the exact formula, and the sentences that define its symbols are found as on arXiv. Select a letter of a KaTeX or MathJax 2 formula, such as the _d_ of _d<sub>k</sub>_, to get the card of that symbol. A MathJax 3 formula has no text to select, but selecting it now brings up the _Explain_ button.

### Fixed

- **Prose around a formula reads as you see it.** Selecting a sentence with a KaTeX formula in it sent the formula three times (its glyphs and two hidden copies) to the model; it is now sent once, as its TeX.
- **Aligned equations show whole.** The card of one row of an aligned equation on arXiv drew only the cell you selected, while its symbol rows covered the whole row; it now shows the whole row.
- **Cards stay on screen.** A card opened near the right edge of the window could run 12 pixels past it, cutting off its close button.

## 1.0.10 - 2026-11-23

### Added

- **Explain a formula.** Select a formula, or one symbol of it, on an arXiv HTML page and press _Explain_. The card says in plain words what the formula says and gives each symbol a row saying what it means in this paper. The rows come after the plain-words part, and until they do the card says _Explaining each symbol…_. Pointing at a row lights the symbol up in the formula and, when the paper defines the symbol, shows the sentence it is defined in; _Show on page_ scrolls to it. _Ask a question_ and _Explain again_ work as for terms. A selected symbol gets a card of its own, with _Explain the whole formula_. The sentences that define the symbols are looked for on the whole page, in a notation section, before the formula and in the "where …" sentence after it, and a definition is only shown as the paper's when its quote is found on the page. In the PDF reader, a formula of an arXiv paper is read from the paper's HTML version on arxiv.org when it has one, by its equation number or its characters; otherwise the card is built from the PDF's characters and says _Read from the PDF; symbols may be inexact_. Formula explanations are not saved, and they go to the same model under the same privacy rules as terms: a sensitive page only to a local model, and nothing on a site you turned off, which includes not asking arxiv.org for the HTML version when arxiv.org is turned off. Prose with a little math in it is still explained as a term.

### Fixed

- **Replies from Chrome's built-in model.** A small on-device model sometimes leaves out the tags around its answer, or writes the term's details as a JSON code block. The card now shows only its explanation, the details are still read and saved, and a reply with no explanation at all is an error you can retry instead of a card full of JSON.
- **One card at a time in the PDF reader.** Selecting something new closes the open card at once, rather than after the selection has been looked up; selecting the same text again keeps its card and asks nothing more. _Stop_ on a card that is still looking a formula up now closes it.
- **Errors stay still.** An error that arrives before any text no longer pulses like a card that is still loading.
- **The Explain button gets out of the way.** Opening a card with the shortcut or the menu removes the button, which used to stay on top of the card.

## 1.0.9 - 2026-11-11

### Changed

- **No addresses of scripts hosted elsewhere in the package.** Reading scanned PDFs always ran from the files inside the extension, but the OCR library kept CDN addresses as fallbacks it never used, and Chrome Web Store review counts those as remotely hosted code. They are now taken out when the extension is built, and the build fails if one comes back. Reading scanned pages works as before, with no network.

## 1.0.8 - 2026-11-09

### Added

- **See whether reunion hints are on for a site, and turn them on there.** The panel the toolbar button opens now says _Reunion hints on this site: On_ or _Off_. Hints appear by themselves only on arXiv and on sites you turned on; elsewhere Harkback waits for a click, which was easy to mistake for "no terms I know here". With _Off_, **Turn on** opens a page for the site in a tab next to yours: press **Allow**, allow access when the browser asks, and the hints appear on the open page at once and on every visit after. It adds the same _Auto-scan_ rule as the settings page does.

### Changed

- **Code samples are left alone.** On blogs and other pages with code, a term you have looked up is no longer underlined inside a block of code, where it is a name in the code; the first place it appears in the text is underlined instead. Code written inline in a sentence is still underlined. Selecting a name in a code sample and explaining it works as before.
- The page preview leaves code samples out of what it sends to the model, so a page full of code does not use up the 16,000 characters a scan reads.

## 1.0.7 - 2026-11-01

### Added

- **The digest counts your reunions.** A new _Reunion hints_ figure says how many reunion hints you were shown that week and how many of them you used: _I remember_, _Explain again_ or _Compare usages_. Each hint shown is recorded once a day for each term and page; showing one does not count as a look-up, so it does not change when the term is next shown or due for review. Weeks before this version count only the hints you used.
- Backups made with this version contain a new event type, `reunion.shown`; an older version skips it.

### Changed

- **A clearer graph.** Concepts are placed so that every two are as far apart as the relations between them: relations come out an even length, branches spread out instead of trailing in a long line, and a concept with many relations has room around it for its neighbours' names. A larger library now usually fits the window when the graph opens. Labels are also tried at the corners of a circle, so more of them fit, and pointing at a concept places its neighbours' names again so none of them land on each other.
- **Each level of understanding has its own colour** on the graph, in the digest and on the concept page: green understood, amber shaky, red confused, blue new. Shaky and confused were two shades of one yellow, and new concepts and prerequisite arrows were the same blue; prerequisite arrows are now grey.
- The digest's figures sit in two even rows of four where there is room, instead of five and two.
- **The graph takes the width of a wide window**, instead of the narrow column of the other pages, so more of a larger library's names fit when it opens.
- A long chain of relations curls up to fit the window instead of running off it in a straight line.
- Arrowheads keep their size on screen at any zoom, like the lines; zoomed in, they used to grow large.
- Pointing at a concept hides the names of the faded concepts, so its neighbours' names stand clear of them, and a name now keeps a little clear of every other circle, so it is not read as that circle's name.
- The "New" mark in the digest is blue, like a new concept on the graph, instead of the amber that now means shaky.
- The graph's zoom buttons sit below the map, beside the key, instead of over its top corner, where they hid the concepts and names under them.
- Pointing at a concept shows the names of all its neighbours, even where there is no free place for one, and keeps them off the faded circles where it can.

### Fixed

- **A backup from a newer version restores without errors.** An event of a type this version does not know is set aside and ignored, as the data format guide says, instead of being reported as an invalid line.
- The digest said "1 look-ups"; it now says "1 look-up" (and the singular in French, Spanish and Portuguese).
- In a week with more than 30 terms, the digest's list stopped at 30 without saying so; it now says how many more there were.

## 1.0.6 - 2026-10-20

### Added

- **See the passage an explanation quotes.** When an explanation is _Defined in source_, the card has _Show it on the page_: the page scrolls to the passage the model quoted and marks it for a few seconds. In History, the _Defined in source_ label of such an entry opens its page at that passage (a text fragment, which Chrome and Edge highlight).
- **Explain the terms imported from Zotero.** History says how many look-ups from Zotero are not explained yet and offers _Explain them with my model_. Each is explained in turn from its name and its paper's title, with the model your settings choose for that paper: a term from a sensitive file only goes to a local model. The run waits when the rate limit is reached, goes on past a term it cannot explain, and can be stopped. The explanation is recorded on the imported look-up, which then counts for review like any other, due a day after it was explained.
- **Zotero group libraries.** _Find highlights_ also reads the group libraries the key may read, and shows the group next to each term. A highlight another member made is marked with their name and left unticked. Each library keeps its own progress.
- **Your comment on a Zotero highlight is kept as your note** on the look-up. History shows notes and searches them, and the Markdown and notes exports include them.
- Backups made with this version contain two new event types, `encounter.noted` and `encounter.explained`; an older version skips them.

### Changed

- **The graph opens whole and stays readable at any zoom.** Labels and lines keep their size on screen as you zoom, and labels are placed again for the zoom: zoomed out, fewer fit; zoomed in, all of them. Labels avoid crossing lines where they can, and circles grow a little when zoomed out so they can still be pointed at. Pointing at a concept, or moving to it with Tab, brings forward its relations and neighbours. The map has + / − / whole-map buttons, and the legend shows the colours and lines it describes. A concept not explained yet is no longer a link that goes nowhere. The map is laid out again when the window changes size.
- **History reads your records less often.** It read every record again after each term explained from Zotero and on every return to the tab; it now reads them once a run ends, and at most about once a second while other tabs record, and leaves the page as it is when nothing changed (a panned graph or a half-typed review answer stays).
- The History and Settings pages are split into smaller parts (the graph, review, model and site rows each have their own file), with no change in what they do.

### Fixed

- **The passage marked by _Show it on the page_ stays on its text** in a panel that scrolls on its own: the marks follow the text as anything scrolls, and are cut off at the panel's edge. They are removed when you move to another page.
- **Stop ends a wait for the rate limit at once** while explaining terms imported from Zotero, instead of after up to two minutes.
- **Deleting a model a site rule used no longer blocks Save.** The site goes back to the default model.
- **The explanation card no longer offers Stop after an error** that cannot be retried.
- **Site rules apply to papers recorded without a web address.** A paper imported from Zotero, or a local PDF recognised by its arXiv stamp, is named by its arXiv id or DOI but has no address, so a rule for `arxiv.org` or `doi.org` (turned off, sensitive, or a model of its own) did not apply to it. Such a rule now applies as it would on the paper's arXiv or DOI page: when explaining imported terms, in backups without sensitive sources, and in contributions.
- **A contribution leaves out terms only highlighted in Zotero.** They were counted as look-ups once the paper's open licence was known.
- **One highlight with an over-long arXiv id or DOI no longer stops a Zotero import.** The paper is named by its other id, or recorded as a Zotero file, and a highlight that still cannot be recorded is skipped instead of failing the whole import.
- **Comparing with an earlier explanation that is only a Zotero highlight** asks for a plain explanation instead of comparing with nothing.
- **Check my answer** in review sent an empty explanation when the term's latest look-up was imported from Zotero; it uses the latest explained one.

## 1.0.5 - 2026-10-20

### Added

- **Import the terms you highlighted in Zotero.** Settings → Data and privacy → _Zotero_: paste a Zotero API key that can read your library and press _Find highlights_. Harkback lists each short highlight (at most five words, no sentence inside) with its paper; untick any you do not want and import the rest. Each becomes a look-up of the term in its paper, named by its arXiv id or DOI, so the term is underlined and brings a reunion hint when you meet it again. A file that is not a published paper is recorded as a sensitive source. Imported look-ups have no explanation: History and reunion hints say so, a reunion hint offers _Explain it here_, and review and Anki exports leave such a term out until you explain it. Only highlights changed since the last import are asked for, and none you imported or unticked is offered again. Only your personal library is read, and nothing is written to Zotero. The browser asks for access to `api.zotero.org` the first time. The privacy notes say what is sent.

- **Hide the concepts you have not explained yet** from the graph: untick _Show concepts not explained yet_ above it. They are shown by default, as smaller rings with grey names.

### Changed

- **The graph is easier to read.** Each group of connected concepts is laid out on its own and the groups are packed side by side, so groups with no relation between them no longer drift to the corners and shrink to a knot. Labels are placed above, below or beside their circle where they cover no other label or circle; a label with no free place appears when you point at its circle. Long names are shortened, labels stay inside the map, and arrows end at the edge of the circle they point to. A map too large to read whole opens on its best-connected concept; scroll to zoom out.

### Fixed

- **The graph is laid out for the size it is shown at.** It was laid out for a wider, flatter box than the page gives it, so a map of a few dozen concepts opened at half size with small labels and empty bands above and below. Zooming out now stops at the whole map instead of shrinking it to a speck.
- **Automatic captions are judged line by line.** One caption line with a capital (`I think that works`) stopped the line beside it (`so we use lora here`) from being read without case, so lower-case names were missed whenever two lines were on screen.
- **Splitting off a merged concept keeps the ones merged through it.** When _B_ had been merged into _A_ and _C_ into _B_, moving _B_'s name to a new concept left _C_ on its own, belonging to neither.
- **A contribution leaves out relations found on sensitive pages.** A relation you confirmed was included whenever both its terms were, even when it was found only on a sensitive page or in a paper outside the contribution. It is now included only when it was found in a look-up the file contains, and never on a sensitive page.
- **A backup without sensitive sources keeps a name split off on its own.** The new concept, which has no look-up, was left out of such a backup, and the name was lost from both concepts when it was restored. It now stays on the concept it came from.
- **Related concepts are named in English, whatever language you explain in.** The variants, broader concepts and prerequisites the model suggests were written in the explanation language (`参考译文` next to `reference translation`), so each became a concept of its own that never joined the one you had. Concepts recorded this way before stay as they are; they are never explained, so unticking _Show concepts not explained yet_ hides them from the graph.

## 1.0.4 - 2026-10-17

### Added

- **Confirm a relation the model was unsure about.** A concept page lists weak relations under _Possible relations_, with ✓ to confirm and × to remove. A confirmed relation is used for the review order, reunion hints, the digest and the graph, like a strong one.
- **Split a concept.** A concept page has _Split…_: tick the look-ups and names that belong to another concept and name it, and they move there with the relations and suggested names found while explaining them. Moving a merged concept's own name undoes the merge, so a merge can now be taken back. A split that would join the two again at once, because they still share a name, is refused. Backups made with this version contain three new event types (`concept.unmerged`, `concept.alias_removed`, `encounter.moved`); an older version skips them.
- **Terms in automatic YouTube captions are recognised.** Caption lines without capitals match short acronyms in lower case (`lora` for LoRA, but never a name written like a word, such as `Loss`, or a common word such as `SET`), letters spelled out are read as one word (`r l h f`), longer names may differ by a letter or two (`quantisation`, `finetuning`), and a short name may be heard as a word that sounds the same (`laura` for LoRA). Pages are matched as before.
- **Review and History from the toolbar.** Right-click the toolbar icon for _Review_ (the queue the badge counts) and _History_.
- **Contribute to the data commons.** History → _Contribute_ builds an anonymous file from your look-ups in openly licensed arXiv and DOI papers: the paper id, licence, term, field, section, how well you understood it and the month, plus the relations you confirmed. It has no quotes, explanations, addresses or exact times, sensitive sources are never included, and the whole file is shown before you save it. Nothing is uploaded. Saving records a `contribution.consent` event, which a backup without sensitive sources leaves out when it names one.
- **The licence of a page is recorded.** A source's `license` is read from arXiv's licence link, a `rel="license"` link, or Dublin Core and citation metadata, as a short code such as `cc-by-4.0`. A later record that cannot see the licence (the PDF of the same paper) keeps the one seen before.
- **Settings says when setup was not finished**, with a link back to it, and the Privacy card shows when you agreed to the privacy notes.

### Fixed

- **The lock on a sensitive page marks it normal again.** Pressing it used to do nothing: the request was refused because it came from a web page's tab.
- **Saving Settings no longer drops a site rule saved from a page meanwhile.** A rule made with _Remember for this site_ while the Settings page was open was removed by the next Save, so a site you had called private could be sent to a remote model again. Settings now shows such a rule at once, and Save merges it with your edits; a site made sensitive elsewhere stays sensitive. Two tabs remembering a site at the same moment both keep their rule.
- **A paper marked normal under one id is normal under the other.** Marking the DOI page of a paper normal, when its arXiv id had been marked sensitive, said it worked but changed nothing.
- **_Local only_ on a page beats a rule that calls its whole site fine.**
- **Site rules match an address written with a trailing dot** (`https://mail.example.com./`).
- **Importing a backup clears the text of deleted entries**, whether they were deleted here or in the backup. It used to wait for the next deletion.
- **A PDF that was never opened in the reader is removed after 10 minutes,** even when no other PDF is opened.

### Changed

- Settings → Backup says that a backup without sensitive sources does not remember which sources were sensitive, and that site rules are not in backups. The user guide and privacy notes say what deleting an entry leaves in the log: the term's name and the source's title and address.

## 1.0.3 - 2026-10-12

### Added

- **Arabic README, getting-started guide and website.** `README.ar.md`, `guide/ar/getting-started.md` and the home, privacy and terms pages under `site/ar/`, which read right to left. Every page links to the Arabic version in its language switcher. The Arabic text is machine-written and has not been reviewed by a native speaker; the privacy policy and terms say that the English version applies if they differ.
- **Language packs for scanned PDFs download from jsDelivr's other hosts when its main one cannot be reached.** If `cdn.jsdelivr.net` is blocked or slow (as it can be in some countries), the same pack is asked for from `fastly.jsdelivr.net` and then `gcore.jsdelivr.net`. A pack is kept only when its checksum matches, whichever host served it. The privacy notes now name `jsdelivr.net`.
- **Regional research sites.** Settings → Sites has a _Regional research sites_ button that adds auto-scan rules for CNKI, J-STAGE, CiNii, KCI, SciELO, Redalyc and HAL, in the same way as the suggested sites: sites that already have a rule are skipped, and the browser asks for access once when you save. Articles at J-STAGE, SciELO, KCI, Redalyc and CiNii were opened in a real browser and can be explained and recorded.
- **DeepSeek, Qwen, Moonshot (Kimi), Zhipu GLM and Mistral** are in the provider list. Picking one fills in its address and an example model; a model saved without a provider is recognised by its address, including the address of the service's other region.
- **The interface is available in Arabic**, and reads right to left. Every page, the explain card, reunion hints and the page preview follow the language: the layout is mirrored, back arrows point the other way, and a term, title or quote in another script is kept apart from the Arabic around it so its punctuation does not move. Counts such as "3 days ago" use Arabic plural forms; digits stay Western. The Arabic text is machine-written and has not been reviewed by a native speaker, so wording may be off in places. Exported Markdown and notes still use English headings.
- **Arabic names are matched as Arabic.** Vowel marks, the stretching line and the alef, ya and ta marbuta spellings are ignored, so one word written two ways is one term, and digits written in Arabic-Indic or Persian form match ASCII digits. A name is underlined with the one-letter and article prefixes (`و`, `ب`, `ل`, `ك`, `ف`, `ال`, `بال`, `وال`) and the common plural and pronoun endings, and not inside a longer word, which it used to be.
- **Two-character Chinese and Japanese names can be underlined.** A name of two Han characters (`模型`, `梯度`, `損失`) is underlined where the browser's word dictionary sees it as a word of its own, and not across the boundary of two words (`合并` in `数据集合并`). Names of three or more characters are matched as before; a browser without `Intl.Segmenter` keeps the old rule.
- **The model suggests your language's name for a term, and you accept it.** When you look a term up, the model may offer its name in your explanation language (`低秩适配` for `LoRA`). The name appears under _Suggested names_ on the concept page and matches nothing on pages until you accept it; a rejected name is not suggested again. Accepting is refused when the name already belongs to another concept. Names the model used to save as aliases without asking are unchanged; only translations are now suggested. Backups made with this version contain three new event types (`concept.alias_proposed`, `concept.alias_confirmed`, `concept.alias_rejected`); an older version skips them.
- **Simplified and Traditional spellings are one term** for the common technical characters (`神經網絡` and `神经网络`). What you see on a page and in your records is unchanged.

### Changed

- Names are compared in their folded form. The comparison is made when records are replayed, so your records are unchanged and nothing needs migrating.

## 1.0.2 - 2026-10-09

### Added

- **GitHub, Notion and Google Docs.** Add the site under Settings → Sites and its pages are read by their own layout: a repository's README, the conversation of an issue or pull request, a Notion page (including a database row opened in a peek), a Google document in its published or mobile view. Each is one source however its address is written (`github:owner/repo#12`, `notion:<page id>`, `gdoc:<document id>`), and only the document's text is read, not the navigation around it. Where a layout is not recognised, the page is read as before. The Google Docs editor draws its text and cannot be read; the toolbar button says so and points to the published or mobile view.
- **A page that looks private is asked about before anything is sent.** A private GitHub repository, or a page on Notion or Google Docs that is not published, is not sent to any model until you choose _Local only_ or _Send anyway_, in the card or in a small lock at the corner of the page. The choice is recorded as your own, can be remembered for the site, and in a private window holds for that page only. A sensitive page shows the lock too, and pressing it marks the page normal again (unless a site rule makes it sensitive, which the lock only reports).
- **YouTube captions.** Add YouTube under Settings → Sites (_+ YouTube captions_) and, with captions (CC) on, terms you have looked up before are underlined in the caption line of a watch page. Hover an underline to see what you understood last time; pause the video and select a term to explain it, and the explanation uses the captions you have already watched as its context. A lookup on a video is recorded like any other, with the playback position: concept pages, review cards, reunion hints and exports show it as `12:34`, and History and Review open the video at that moment. Nothing is downloaded: Harkback reads only the captions the player is showing, and it does nothing on YouTube until you add the site. A video is one source (`youtube:<id>`) however you reached it. The event format gains an optional `locator.t` (whole seconds); logs without it replay as before.
- **Suggested research sites.** Settings → Sites has a _Suggested research sites_ button that adds auto-scan rules for bioRxiv, medRxiv, PubMed (abstracts only), SSRN, OpenReview and ACL Anthology in one step. It skips sites that already have a rule and never changes one you edited. Saving asks the browser for site access once for all of them.

### Changed

- **An issue or pull request is as sensitive as its repository.** Marking a repository sensitive covers its issues and pull requests, recorded or not. Saying that one issue is fine overrides this for that issue, unless you mark the repository again afterwards.
- **A site-wide "not sensitive" rule no longer hides a page that says it is private.** On a private-looking page you are asked once, and the answer is kept for that source.
- **The card does not offer to mark a source sensitive when it already is.**
- **The three states of a site switch are explained on the Sites tab,** with an example of a site rule and a more specific rule that overrides it. The user guide has the same example.
- **The Google Docs editor offers a way out.** Where the editor cannot be read, the toolbar button and `Alt+Shift+E` now say so and offer _Open readable view_, which opens the mobile view of the same document in a new tab. Selecting text in the editor itself still does nothing, because the editor's text is not on the page.
- **Testing a connection shows that it is working.** A spinner and "Connecting…" appear in Settings and in setup while the test runs, and the button is off until it ends.
- **The description under a Settings heading uses the full width of its card.** It used to wrap early.
- **More abbreviations are treated as ambiguous.** Common medical and machine-learning abbreviations (MS, CAD, PE, RA, CT, AD, PD, ER, CI, GAN, RNN, SVM) and any short key shared by two concepts, even in the same field, now underline only when another term from that field is also on the page.
- **A paper seen under its arXiv id and its DOI counts as one source.** A reunion no longer calls a term new to a paper when you met it in the same paper under its other id. Existing records are unchanged.

### Fixed

- **YouTube captions can be selected while the video is paused.** YouTube makes its captions unselectable and a drag moved the caption window instead, so a term could not be selected to explain it. Paused, the captions now select normally, and clicking them does not resume the video. While the video plays nothing changes.
- "Check my answer", comparing with an earlier look-up, and backups and exports that leave out sensitive sources now treat a paper as sensitive under either of its ids, and an issue as sensitive when its repository is. They used to look only at the id a source was recorded under.
- A term selected in another language no longer creates a second concept. When the model's card gives the English name of a concept you already have (as its name or one of its aliases, in the same field), the lookup joins that concept and adds the selected text as an alias, so the next page matches either language. Names shared by several concepts, or by concepts in another field, still stay separate.

## 1.0.1 - 2026-10-09

### Changed

- **Onboarding is a three-step stepper**: Welcome, Privacy and Model, with a progress bar (finished steps can be clicked to go back). _Next_ is disabled on the Privacy step until the consent box is ticked, and the done screen lists what Settings offers.
- **Chrome's built-in model is a card on the Model step**, with its status, a _Download model_ button and a note that it is a small model that can be slow. _Finish_ waits while it downloads, and the progress keeps showing when you move between steps.
- **Settings → Limits and hints is split** into _Rate limits_ and _Reunion hints_ (General tab), each with an explanation; _Model timeouts_ moved to the Models tab.
- **"For sensitive sources" is now "Sensitive provider"** on a model row.
- **History and review link back to the source.** A source title opens the page it came from (its address, or its arXiv or DOI page) in a new tab.
- All pages share one set of design tokens, so light and dark look the same everywhere.

### Added

- **Review with a memory model.** Terms are scheduled with FSRS-7, the newest version of the memory model, which keeps a fast and a slow trace of each memory, and a wait is never longer than a year: answer _Again_, _Hard_, _Good_ or _Easy_, and each button shows when the term comes back. This replaces the fixed 1, 3, 7, 14, 30 and 60 day ladder. Older _Got it_ and _Still confused_ marks count as Good and Again. Settings → Review sets the target recall (90% by default).
- **Prerequisites decide the review order.** When a term and one it builds on are both due, the prerequisite comes first, even when it is reached through a concept that is not due. The card says which due terms build on it. Rejected or unlikely relations are ignored, and terms in a cycle keep the usual order.
- **Start with the prerequisites.** On a concept page, and under the explanation in review, a term you are confused or shaky about names the prerequisites that may be what is missing: ones that are confused, shaky or never explained, followed down through weak ones to the weakest foundation. The page shows three and counts the rest.
- **Preview a page before you read it.** The toolbar button, `Alt+Shift+P` or the right-click menu offers to scan the page, naming the model and whether it is remote; nothing is sent until you press _Scan_. One model call lists the page's key terms, and your own records sort them into _Still confused_, _Rusty_ (shaky or due for review), _New to you_ and _Known_. _Preview_ shows your earlier explanation for a term you know, or a short model-written one for a new term; nothing is recorded. The model only sees the page text, never your concept list, and sensitive pages only use a local model. A scan reads the first 16,000 characters of a page, and says so when a longer page was cut.
- **Chrome's built-in model (Gemini Nano) as a model choice.** Pick _Chrome built-in (Gemini Nano)_ under Settings → Models: it runs on your computer, needs no address or API key, and counts as a local model, so sensitive sources can use it. It is downloaded from settings (Chrome only starts a download from a click), and until it is ready a request says so instead of failing. It works best in English, Spanish and Japanese, and its small window means a prompt that does not fit is reported, not cut.
- **A _Shaky_ understanding level** for terms last answered _Hard_. It shows in the badge, the graph and its filter, and the digest counts _Hard_ answers apart from _Good_ and _Easy_. Review brings confused terms first, then shaky ones.
- **Type your answer in review**, and an optional **Check my answer** button that asks your model how close you were. It says which model receives the answer and whether it is remote, suggests a grade without choosing it, follows the sensitive-source rules, and can be turned off in settings.
- **Keyboard-only review.** `Space` shows the explanation, `1`–`4` grade, `S` skips.
- **Weekly digest.** History → Digest summarizes a week from your records, with no model call.
- **Graph filters** by field, understanding and when a term was last looked up.
- **"Why underlined"** line on a reunion hint, naming the text that matched.
- **Timeout settings** for how long a model may stay quiet, and how long to wait for its first text.
- **Try it first** on the onboarding page: a built-in example explanation that calls no model.
- Four new event actions: `review_again`, `review_hard`, `review_good`, `review_easy` (the JSON schema is regenerated). An older Harkback importing a backup that contains them may skip those events.

### Fixed

- Chrome's built-in model: requests now name their language, so Chrome no longer warns about a missing output language. Languages it does not handle fall back to English.
- Drop-down arrows had no room on the right; they are drawn with space around them on every page.
- Running onboarding again no longer adds a second copy of the same model; it updates the one you have.
- Settings: after pressing _Save_, a later edit to a model row was lost, because the row still pointed at the settings from before the save.
- A failed request gives back its own rate-limit slot, not the latest one.
- Two backups can no longer run at once.
- Chat history keeps who said what for the Anthropic and Gemini formats.
- Loopback addresses (`127.0.0.0/8`, `*.localhost`) count as this computer.
- Markdown links keep parentheses in their address.
- "Check my answer" keeps one answer from landing on the next card when you skip or grade while the model is still replying, and a grade key pressed twice records one answer.
- A reply that "Check my answer" cannot read gives the rate-limit slot back.
- A mark on the explain card made right after a look-up is no longer counted as a review answer, so the first review is still due the next day. Older review marks, made a day or more later, still count.
- Review answers accept only the four grades; the older marks are only read from existing records.
- A PDF over 64MB is downloaded by the reader instead of being copied through a message.

## 0.2.0 - 2026-10-02

### Added

- **Scanned PDFs.** Pages that are only pictures are read with OCR on your computer, as they come near the screen, and then behave like text: select, explain, record. English is built in; other languages (Chinese first) are installed from a list, each downloaded once from `cdn.jsdelivr.net` and checked against a checksum. The languages are chosen per document, and what was read is kept.
- **Concept graph.** History → Graph draws concepts and their relations as a map, coloured by how well each is understood. Drag, zoom, filter by name, click to open a concept.
- **Import JSONL.** Restore records from a backup; records already present are skipped, so importing is safe to repeat.
- **Anki export.** One card per concept as tab-separated text.
- **Leave sensitive sources out of backups and exports** (settings → Backup).
- **Mark a sensitive source as normal again** from its history entry.
- **Stop** an explanation or follow-up while it is written.
- **Try with another model** after a failed explanation, when several models are configured.
- **Right-click menu** entry _Explain_ for selected text (new `contextMenus` permission). The _Explain_ button also appears for keyboard and touch selections.
- **Rescans** of pages that load more text or move to another page without reloading.
- **Models on your own network** (`192.168.x.x`, `10.x.x.x`, `*.local`, Tailscale, …) may use plain `http`. They count as remote, so sensitive sources never go to them.
- **Per-setting site rule overrides.** The most specific matching rule decides each of auto-scan, sensitive and disabled, and a rule can switch a setting off as well as on.
- **Markdown tables and nested lists** in explanations.
- Documentation in `guide/`.

### Changed

- The interface and the settings default to **English** (was Simplified Chinese).
- Notes exported to a folder keep what you wrote below the `<!-- harkback:end … -->` line when exported again.
- A URL-prefix site rule now matches only at a path boundary: `…/docs` no longer matches `…/docs-private`.
- Sensitive sources stay sensitive in replay unless the reader changes them (`by_user` on `source.seen`).
- A request that fails before an answer arrives no longer counts against the rate limit, and configuration errors do not consume it.

### Fixed

- Backups and exports that leave out sensitive sources now also leave out sources that a sensitive site rule covers, as explanation requests already did.
- Exporting notes no longer overwrites a file in the notes folder that has text but not Harkback's marker line; it is skipped and reported.
- The setup page gave the shortcut as Alt+E; it is Alt+Shift+E.
- A failed database read in the background was remembered until the worker restarted; the next request now tries again.
- A malformed `#concept=` address no longer breaks the History page.
- Import stopped treating every database error as a duplicate: only duplicates are skipped, and a full disk now fails the import.
- A follow-up answer in text of four-byte characters could exceed the size limit of an event and be rejected when restoring a backup.
- A model at an IPv6 address (such as `http://[::1]:8080`) failed with an internal error, because the permission check cannot name such an address; the request is now sent and decides for itself.
- Anki export: a card whose text begins with a double quote was read by Anki as a quoted field and lost its text; quotes are now escaped.
- A page that changed while its tab was in the background was not scanned again when the tab came back.
- Hand-edited rate and reunion limits of zero or a fraction are replaced by the defaults, instead of blocking every request.
- Absurdly nested formulas no longer break the explanation card.
- A PDF page that scrolled away while it was being drawn kept its picture in memory.
- Snake_case identifiers such as `max_tokens` were rendered as italic text, and dollar amounts such as `$5 … $10` as a formula.
- A long paragraph was cut from its start, so the selected term could be missing from what the model saw. The paragraph is now centred on the selection.
- Non-streamed Gemini replies included the model's internal "thought" text.
- The previous backup was deleted before the new download had finished; it is now kept until the new file is complete, and a failed backup is reported.
- A follow-up answered before the explanation was recorded was shown but never saved.
- Mathematical bold letters and other characters outside the Basic Multilingual Plane were not matched.
- The toolbar badge no longer replays the whole log after every individual write.
- The page matcher is no longer rebuilt on every rescan.
