# User guide

## Contents

- [Explaining](#explaining)
- [Preview a page before reading](#preview-a-page-before-reading)
- [Follow-up questions](#follow-up-questions)
- [Reunions](#reunions)
- [Concepts and spellings](#concepts-and-spellings)
- [Review](#review)
- [Weekly digest](#weekly-digest)
- [Graph](#graph)
- [History](#history)
- [Export, backup and restore](#export-backup-and-restore)
- [Contributing to the data commons](#contributing-to-the-data-commons)
- [Importing from Zotero](#importing-from-zotero)
- [Site rules](#site-rules)
- [YouTube captions](#youtube-captions)
- [Lecture video captions](#lecture-video-captions)
- [GitHub, Notion and Google Docs](#github-notion-and-google-docs)
- [Pages that look private](#pages-that-look-private)
- [Keyboard and shortcuts](#keyboard-and-shortcuts)

## Explaining

Select up to 200 characters, then use any of these:

| Way                                 | Notes                                                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| The **Explain** button              | Appears next to a selection made with the mouse, the keyboard or touch.                                                       |
| `Alt+Shift+E`                       | Works on the current selection. You can rebind it at `chrome://extensions/shortcuts` (`edge://extensions/shortcuts` in Edge). |
| Right-click → **Harkback: Explain** | The same as the shortcut.                                                                                                     |

The card shows the answer as it is written. While it is being written, **Stop** ends it. If the request fails, the card offers **Try again** and, when you have several models configured, **Try with…** for each of the others. The model that just failed is not offered again, and two models with the same name are told apart by a number.

Each answer carries a tag:

- **Defined in source** – the page defines the term, and the quote the model gave was found in the page text. **Show it on the page** next to the label scrolls to that passage and marks it for a few seconds, so you can check it.
- **External knowledge** – the model explained it from what it knows.

Explanations are written in the language you choose in settings (16 languages, or "follow the interface"). Technical terms keep their original form. Formulas are typeset, and tables and nested lists are shown.

If the term is close to one you already looked up, the model is told so and can explain the difference instead of starting over. If it is very close, Harkback asks "Is this the term you looked up 3 days ago?" and records your answer.

## Preview a page before reading

Click the toolbar button, press `Alt+Shift+P`, or choose **Harkback: Preview this page** in the right-click menu, and a panel offers to scan the page. It names the model that would read the page and says whether it is local or remote. Nothing is sent until you press **Scan**. The page text then goes to your model once, which lists the page's key terms. Your own records sort them, on your computer:

| Group              | Meaning                                                                         |
| ------------------ | ------------------------------------------------------------------------------- |
| **Still confused** | You looked it up and last answered that you were confused.                      |
| **Rusty**          | You were unsure of it, or it is due for review.                                 |
| **New to you**     | You have never looked it up (or only saw it named as a prerequisite).           |
| **Known**          | Understood and not yet due. Collapsed, because it is not what to look at first. |

**Preview** beside a term shows the explanation you were given earlier, with no model call. For a new term the model writes a short explanation. Nothing from a preview is recorded; to keep a term, select it on the page and explain it as usual. The model sees only the page text, never your concept list, and a sensitive page only uses a local model. Code samples are left out of a scan, so a page full of code does not use up the limit. A scan reads the first 16,000 characters of a page; for a longer page the panel says how much was left out, so terms further down are not listed. In a private window every term counts as new, because your records are not read there.

## Follow-up questions

**Ask more** opens a question box under the explanation. Each question stays above its answer, and the whole conversation is saved with the explanation. While an answer is written, the Send button becomes **Stop**. A follow-up answered before the explanation has been recorded (for example while the "same term?" question is open) is saved as soon as the explanation is.

## Reunions

When a page contains a term you have looked up before, Harkback underlines the first occurrence. Hover to open the card.

**Where hints appear by themselves.** On arXiv, and on sites you have turned on, hints appear as soon as a page loads. On any other site Harkback runs only after you click it (the toolbar button, the shortcut or the right-click menu), so the hints for a page appear then. The panel the toolbar button opens says which it is, _Reunion hints on this site: On_ or _Off_. With _Off_, **Turn on** opens a page for that site in a tab next to the one you are reading; press **Allow**, then allow access when the browser asks (it asks for the site and its subdomains). The tab then closes and you are back on your page. The site is added under [Site rules](#site-rules) with _Auto-scan_ ticked, the hints appear on the open page at once, and from then on with no click. Finding the terms happens on your computer: no page text is sent anywhere unless you press Explain or Scan. In a private window, on a disabled site, and on pages that are not web pages, the panel says nothing about it.

A reunion is shown only if:

- it is not the page where you looked the term up;
- at least _reunion gap_ days have passed since you last touched it (default 3);
- the term is not muted;
- if the term is an ambiguous abbreviation (`SAM`, `RL`, `MoE`, `GP`, or one that two concepts share), the page also contains another term from the same field;
- the page has not already used up its limit (default 3 per page). Terms you were confused about come first.

A page that only mentions a _variant_ of something you understood (for example `QLoRA`, when you understood `LoRA`) reminds you of the concept it varies.

Card buttons: **I remember**, **Explain again** (from another angle), **Compare usages** (the model contrasts the two contexts), **Don't show again**.

Each reunion hint shown is recorded, at most once a day for each term on each page, so the [weekly digest](#weekly-digest) can say how often you meet your terms again. Showing a hint is not a look-up: it does not move when the term is next shown or due for review.

Pages that load more text, or a single-page app that moves to another page without reloading, are rescanned on their own.

Code samples (blocks of code set apart from the text) are left alone: a term that appears there is a name in the code, so it is not underlined, and the first place it appears in the text around the code is used instead. Code written inline in a sentence is part of the text and is underlined as usual. You can still select a name in a code sample and explain it.

## Concepts and spellings

`LLM`, `LLMs`, `the LLM`, `large language model` and `Large-Language Models` are one concept; so are `β-VAE` and `beta-VAE`, `fine-tuning` and `ﬁne-tuning` (with a ligature), and `résumé` and `resume`. Rules:

- Accents on Latin letters are ignored; there is no stemming except for English plurals.
- An abbreviation matches its full name when the name has at least three words. Two different full names for the same abbreviation in one field stay separate concepts.
- Chinese names, and Japanese names written only in kanji, of three or more characters are underlined wherever they appear. A two-character name is underlined only where it is a word of its own on the page; a one-character name never is. Names with kana or Hangul need two characters. Simplified and Traditional spellings of the common technical characters are one term (`神經網絡` and `神经网络`).
- A name you look up by selecting it inside code, in a sentence's inline code or in a code sample, is a name in code: it is underlined only where it is written exactly the same way, with the same capitals and separators. `Promise` is then not underlined in "I promise", and `no_grad` is not underlined in "no grad" or "no-grad"; both are still underlined in `Promise.all` and `torch.no_grad`. A name in code matches no plural or other form, nothing inside a longer identifier (`PromiseLike`), and nothing misheard in automatic captions. Names that only code writes are treated the same way even when looked up in prose: names with an underscore (`__init__`), a `::` path, a dotted path of three names (`torch.nn.functional`), call parentheses (`map()`) or lower camel case (`useState`). Product names with one dot, such as `Node.js`, are ordinary names. A word selected in a code comment counts as prose.
- In Arabic, vowel marks, the stretching line and the alef, ya and ta marbuta spellings are ignored, and Arabic-Indic and Persian digits match ASCII digits. A name is underlined with the one-letter and article prefixes (`و`, `ب`, `ل`, `ك`, `ف`, `ال`, `بال`, `وال`) and the common plural and pronoun endings, but not inside a longer word.

A term you select in another language joins the concept you already have when the model's card names it, so "注意力机制" and "attention mechanism" end up as one concept. When the model knows the term's name in your explanation language, it appears under **Suggested names** on the concept page. It is only recognised on pages once you **Accept** it, and a name you **Reject** is not suggested again. On a concept page you can also **add an alias**, **merge** two concepts that are the same, **remove** a wrong relation, or **mute** the concept. Relations the model was unsure about are listed apart under **Possible relations**: they are not used until you confirm one with ✓, and × removes it. Adding an alias that already belongs to another concept is refused; merge instead. **Split…** fixes a look-up that joined the wrong concept: tick the look-ups and names that belong elsewhere and name the new concept, and they move there, with the relations and suggested names found while explaining them. A merge is undone the same way, by moving the merged concept's own name. If the two would still share a name the split is refused, because they would join again at once; if the new name already belongs to another concept, they join that one.

## Review

**Review (n)** on the History page opens the queue of concepts that are due. The toolbar icon shows the same number; right-click the icon and choose **Review** to open the queue, or **History** for the History page.

For each concept you see its name first. Try to remember it; you can type what you remember in the box. Then press **Show explanation** and grade yourself:

| Grade     | Meaning                           |
| --------- | --------------------------------- |
| **Again** | You did not remember it.          |
| **Hard**  | You remembered it, with effort.   |
| **Good**  | You remembered it.                |
| **Easy**  | You remembered it without trying. |
| **Skip**  | Nothing changes; it stays due.    |

Each button shows how long until the term returns if you pick it. The wait comes from [FSRS-7](https://github.com/open-spaced-repetition/fsrs4anki), a model of memory: every term has two stabilities (how long it takes you to forget it, for a fast and a slow trace of the memory) and a difficulty, and each answer updates all three. A term you remember easily is spaced out quickly; one you forget comes back soon. A wait is never longer than a year. A term you looked up but never graded returns after 1 day; _Understood_ or _Confused_ on the explain card, pressed right after a look-up, does not count as a review. Marks made in an earlier version's review, a day or more after the look-up, count as **Good** (_Got it_, _Remembered_, a recalled reunion) and **Again** (_Still confused_). Muted concepts are never due.

**Order.** Confused terms come first, then shaky ones (last answered _Hard_), then the most overdue. A term that builds on another (its prerequisite, see the graph) comes after that prerequisite when both are due, and the card says which due terms build on it. Rejected relations are ignored.

**Where to start.** When a term is confused or shaky, its concept page and the review card (after you show the explanation) suggest the prerequisites to learn first (three are shown, with a count of the rest): ones you are confused or shaky about, or have never had explained, followed down through weak ones to the weakest foundation. A prerequisite you understand ends the search there. Muted terms and rejected relations are ignored.

**Reunions count.** Pressing _Remembered_ on a reunion hint on another page counts as a Good answer, so the next review of that term moves out.

**Target recall** in settings (Review) is how likely you want to be to remember a term when it comes due; the default is 90%. A higher number means more reviews.

**Keyboard.** `Space` shows the explanation, `1`–`4` grade (Again to Easy), `S` skips. These keys are ignored while you are typing in the answer box.

### Check my answer

If you typed an answer, **Check my answer** asks your model whether it matches the stored explanation. It shows a short verdict and highlights a suggested grade; it never grades for you, and it never suggests _Easy_. The button names the model and says whether it is on this computer or a remote service. It sends the term, your answer and the stored explanation, only when you press it, and it follows the same rules as an explanation: a concept from a sensitive source only goes to your local model. Each check counts against your rate limit. Nothing from the check is saved; only the grade you pick afterwards.

To turn it off, clear **Offer "Check my answer" in review** under Review in settings. The button then never appears and nothing is sent.

## Weekly digest

**Digest** on the History page shows one week, Monday to Sunday: how many terms you met (new and revisited, compared with the week before), how many answers were remembered, hard or forgotten, the days you were active, how many reunion hints you were shown and how many of them you used (_I remember_, _Explain again_ or _Compare usages_), the terms you met (the first 30, and how many more), the terms you are still confused about, where you read most, and the connections between concepts that appeared that week. Use _Previous week_ and _Next week_ to move. It is built on your computer from your records and calls no model.

## Graph

**Graph** on the History page draws your concepts as a map. Colour shows how well you understood a concept: a filled circle is a clear answer (green understood, red confused), a ring is not settled yet (amber shaky, blue new), and a dashed grey ring marks a concept that something points to but you have not explained yet. Grey arrows run from a concept to its prerequisites, purple arrows from a variant to what it varies, and dashed lines join related concepts.

Drag to move, scroll or use the + and − buttons to zoom, and ⤢ to see the whole map again; click a concept to open it. Pointing at a concept (or moving to it with Tab) brings forward its relations and the concepts at their other ends, and fades the rest. Each group of connected concepts is drawn on its own, with every two concepts as far apart as the relations between them, so branches spread out instead of folding over each other; the groups sit side by side. The map opens whole unless that would make it too small to point at; then it opens on its best-connected concept. Labels keep their size at any zoom and are placed where they cover no other label or circle, and cross as few lines as they can; zoomed out, fewer fit, and a label with no free place appears when you point at its circle. Pointing at a concept also hides the other names and places its neighbours' names again among themselves, so they can all be read. On a wide window the graph takes the whole width of the page. The search box filters the graph to matching concepts and their neighbours, and _Show concepts not explained yet_ hides the dashed rings when you untick it. Only the 150 best-connected concepts are drawn, and weak or rejected relations are left out until you confirm them on the concept page.

## History

Everything is grouped by concept, newest first, and updates live while other tabs record. Search covers names, quotes, explanations, notes and follow-up conversations. On an entry whose explanation is _Defined in source_, that label opens the page at the passage the model quoted, highlighted by the browser. **Select** lets you delete several entries at once. Each entry names its source; when the source has a web address (its page, or its arXiv or DOI page) the title is a link that opens it in a new tab, and the same link appears on the review card. A source you marked sensitive shows a badge with **Mark as normal** (two clicks, because it allows its content to go to remote models again).

Deleting an entry removes it from the app and clears its text (the quote, the explanation and any follow-up) from the stored log; the term's name and the source's title and address stay. Importing a backup clears the text of entries deleted on either side. Exported backups cannot be recalled.

## Export, backup and restore

| Button              | What you get                                                                                                                                                                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Export Markdown     | One file with every concept and encounter.                                                                                                                                                                                                                        |
| Export Anki cards   | A tab-separated text file: one card per concept. In Anki use File → Import.                                                                                                                                                                                       |
| Export notes folder | One Markdown note per concept with `[[links]]`, written to `Harkback/` in a folder you pick. Open that folder in Obsidian to see the graph there. Exporting again updates the notes but keeps whatever you wrote below the marker line `<!-- harkback:end … -->`. |
| Back up JSONL now   | The full event log, written to `Downloads/harkback/`. A backup also runs weekly; the last four are kept. Older ones are removed only after the new file is safely written.                                                                                        |
| Import JSONL        | Restores events from a backup. Events you already have are skipped, so importing twice changes nothing.                                                                                                                                                           |

Backups and exports never contain settings or API keys, so site rules are not in them either. In settings, **Leave sensitive sources out of backups and exports** removes everything that came from sensitive sources, and concepts known only from them. Such a backup does not remember which sources were sensitive either, so mark them again after restoring it.

The file format is documented in [Data format](data-format.md).

## Contributing to the data commons

The data commons is a shared, openly licensed dataset of the terms readers get stuck on in papers. **Contribute** on the History page prepares your part of it as a file, on your computer.

- **What can be contributed.** Only papers with an arXiv id or a DOI whose page states an open licence: Creative Commons or public domain. Harkback reads the licence from the page (on arXiv, the licence link on the abstract page) and records it with the source; a page that states none counts as unknown. Sensitive sources, and sources a site rule makes sensitive, are never included.
- **What the file holds.** For each look-up: the paper's id, its licence, the term, its field and section, how well you understood it (confused, shaky, understood or not rated) and the month. Relations between those terms are included only when you confirmed them on a concept page. There are no quotes, explanations, addresses, device ids or exact times.
- **You see every line.** Pick every paper or one paper, and the page shows the whole file before you save it.
- **Nothing is uploaded.** _Save contribution file_ downloads `harkback-commons-YYYY-MM.json`; whether and where you submit it is up to you. Saving records what you agreed to contribute (a `contribution.consent` event), so the History page can say when you last did.

## Importing from Zotero

If you highlight terms in Zotero's PDF reader, Harkback can take them in, so they are underlined and bring a reunion hint when you meet them again on the web.

1. On zotero.org, open [Settings → Security → Create new private key](https://www.zotero.org/settings/keys/new). Tick only **Allow library access** and save the key.
2. In Harkback, open **Settings → Data and privacy → Zotero**, paste the key and press **Find highlights**. The browser asks once for access to `api.zotero.org`.
3. Harkback lists the terms it found, each with its paper. Untick any you do not want and press **Import ticked terms**. Press **Save changes** to keep the key for next time.

- **What counts as a term.** A highlight or underline of at most five words (or twelve characters in Chinese or Japanese) with no sentence punctuation inside. Longer passages, notes, images and ink drawings are left out and counted.
- **How it is recorded.** Each highlight becomes a look-up of the term in its paper, dated the day you import it. A term that already names one of your concepts is added to it; otherwise it becomes a new concept. The paper is named by its arXiv id or DOI, as when you read it on the web. A file that is not a published paper (no arXiv id or DOI) may be a private document, so it is recorded as a sensitive source.
- **Not explained yet.** Imported look-ups have no explanation: History and reunion hints say _Highlighted in Zotero; not explained yet_, a reunion hint offers **Explain it here**, and review leaves such a term out until it is explained. Anki exports skip it.
- **Explain them all.** History shows how many look-ups from Zotero are not explained yet, with **Explain them with my model**. Each term is explained from its name and its paper's title (nothing else is sent), by the model your settings choose for that paper; a term from a sensitive file only goes to a local model. When the rate limit is reached the run waits, a term that cannot be explained is skipped and counted, and **Stop** ends it. The explanation is recorded on the imported look-up.
- **Your notes.** The comment you wrote on a highlight in Zotero becomes your note on the look-up. History shows it under the quote and finds it when you search, and the Markdown and notes exports include it.
- **Group libraries.** Every group library the key may read is searched too, and its name is shown next to each term. To include groups, give the key access to them on zotero.org.
- **Next time.** Harkback asks Zotero only for highlights changed since the last import, separately for each library, and never offers one you imported or unticked before. Nothing is written to Zotero.

## Site rules

Under _Sites_ in settings, each rule has a pattern and three switches, plus an optional model:

- **Pattern** – a domain (`example.com`, which covers subdomains) or a URL prefix (`https://example.com/docs`, which matches that path and below).
- **Auto-scan**, **Sensitive**, **Disabled** – each has three states. Click a box (or press Space on it) to cycle: an empty box (not set: follow a broader rule, or off when no rule sets it), a tick (on), a cross (off for sure, even if a broader rule turns it on). Only a tick means on. Pointing at a box says which state it is in, and screen readers announce a box that is not set as partly checked.
- **Model** – use this model on matching pages instead of the default.

When several rules match a page, each setting comes from the **most specific** rule that sets it: a URL prefix beats a domain, and a longer pattern beats a shorter one. So you can mark a whole site sensitive and switch that off for one public path, or the other way round.

For example, with these two rules:

| Pattern                      | Sensitive              |
| ---------------------------- | ---------------------- |
| `example.com`                | ticked                 |
| `https://example.com/public` | cross (explicitly off) |

every page on `example.com` is sensitive except those under `/public`. If the second rule's box is left empty instead, it does not say anything about sensitivity, so `/public` follows the site and is sensitive too. An empty box with no broader rule behind it means off, the same result as a cross; the difference only shows when another rule also matches. A rule that says a site is _not_ sensitive settles it for the pages of that site, except a page that says it is private (see [Pages that look private](#pages-that-look-private)): that one still asks you once. A page you answered with _Local only_ stays sensitive under such a rule.

A rule saved with _Remember for this site_ while the settings page is open appears in the list at once, and _Save changes_ keeps it along with your edits.

**Suggested research sites.** The _Suggested research sites_ button under the rules adds auto-scan rules for bioRxiv, medRxiv, PubMed, SSRN, OpenReview and ACL Anthology. It skips sites you already have a rule for and leaves those rules unchanged. Press _Save changes_ and the browser asks for site access once for all of them. PubMed pages hold abstracts, not full text, so there is little to scan there beyond the abstract. If you deny the access prompt, the rules are still saved but automatic scanning does not run.

**Regional research sites.** The _Regional research sites_ button works the same way for CNKI, J-STAGE, CiNii, KCI, SciELO, Redalyc and HAL. It was tried on articles at J-STAGE, SciELO, KCI, Redalyc and CiNii, where terms can be selected and explained and the lookup is recorded; a page with a DOI is one source by that DOI, and the others by their address. CNKI articles are mostly behind a login and HAL asks the browser to pass a check first, so those pages work only once you are through them.

**Docs, Wikipedia and forums.** The _+ Docs, Wikipedia and forums_ button works the same way for MDN, the Python and PyTorch documentation, Read the Docs, Wikipedia, Stack Overflow and the other Stack Exchange sites (including MathOverflow, Super User, Server Fault and Ask Ubuntu), Hacker News, and the Discourse forums of Discourse, Python and Hugging Face. On these pages a name looked up inside code is matched as written (see [Concepts and spellings](#concepts-and-spellings)).

## YouTube captions

Add YouTube under _Sites_ with the _+ Video captions_ button (it also adds Coursera, edX and Panopto), press _Save changes_ and allow site access when the browser asks. Nothing runs on YouTube before that. Then open a video and turn on captions (CC).

- **Hints.** A term you have looked up before is underlined in the caption line, and hovering the underline shows what you understood and where. The captions move on after a few seconds, so a hint is only there while its line is.
- **Explain.** Pause the video (the caption stays), select the term in the caption with the mouse (double-click a word, or drag across several) and press _Explain_ or `Alt+Shift+E`. The explanation uses the captions you have already watched as its context, so a definition the speaker gave earlier can be quoted ("defined in source"). Text from before you opened the page, or after the point you have reached, is not available.
- **Selecting.** YouTube normally makes captions impossible to select, and a drag moves them. While the video is paused Harkback lets you select them, and a click or double click on the captions no longer resumes the video or switches to full screen. While it plays, nothing changes.
- **Records.** The lookup is a normal record with the playback position. In History, Review and the exports the position shows as `12:34`, and the source link opens the video at that moment. A video is one source however you reached it (`watch`, `youtu.be`, a playlist or a start-time link).
- **Privacy.** Only the caption line on screen is read; no caption file is downloaded. The underlines are drawn by Harkback, not in YouTube's page. A _Sensitive_ rule for `youtube.com` makes explanations use a local model, as on any site. The _Preview_ button is not offered on video pages.
- **Automatic captions.** Captions written by speech recognition have no capitals, spell acronyms out and mishear names, so caption lines are matched more loosely than pages. On a line without capitals a short acronym matches in lower case (`lora` for LoRA, `gpt` for GPT), but not a name written like a word (`Loss`) or a common word (`SET`); letters spelled out are read as one word (`r l h f`, `g.p.t.`); a name of six letters or more may differ by one letter, and one of twelve or more by two (`quantisation`, `finetuning`); and a short name may be heard as a word that sounds the same and is close in spelling (`laura` for LoRA). The hint names the text it matched.
- **Limits.** A name misheard as something quite different (`lower` for LoRA) is not matched. Only `youtube.com/watch` is supported; in full-screen mode the player hides Harkback's hints (use theater mode).

## Lecture video captions

On any other site you add, a video with standard captions (a WebVTT `<track>`, as Coursera, edX, Panopto and most conference and course sites use) works like YouTube once you turn its captions on. The _+ Video captions_ button adds Coursera, edX and Panopto; add any other site with _+ Add site_.

- **The caption line.** Harkback draws the captions itself, in a line over the bottom of the video, so that they can be underlined and selected; the browser's or the player's own caption line is hidden while it does. Turn captions off and the line goes away.
- **Hints and explain.** As on YouTube: a term you have looked up before is underlined in the line, and you pause the video, select the term and press _Explain_. The captions you have watched are the context.
- **The page.** While captions are on, only they are read; the rest of the page is not scanned. With captions off the page is read as any page, so an article with a video in it is unaffected until you turn the video's captions on.
- **Records.** The lookup is recorded with the page and the playback position (`12:34`). The source link opens the page; it cannot jump to the moment, as it does for YouTube.
- **Limits.** Only a video in the page itself is read, not one in an embedded frame (Khan Academy's YouTube videos, Panopto inside a course site). A player that shows captions without a caption track is not read. In full screen the captions go back to the browser or the player, without Harkback's hints, until you leave full screen.

## GitHub, Notion and Google Docs

Add the site under _Sites_ and press _Save changes_, as for any site; allow site access when the browser asks. Nothing runs there before that. These pages are then read by their own layout, so only the document's text is scanned, not the menus around it, and a document is one source however you reached it.

| Site        | What is read                                                                                     | Source id                                      |
| ----------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| GitHub      | A repository's home page (its README), an issue's or pull request's conversation (any tab of it) | `github:owner/repo`, `github:owner/repo#12`    |
| Notion      | A page, including a database row opened in a peek (the row is the source, not the database)      | `notion:<page id>`                             |
| Google Docs | A document in its published (`/pub`) or mobile (`/mobilebasic`) view                             | `gdoc:<document id>`, `gdoc:e/<publishing id>` |

- **Not covered.** Code files and other GitHub pages, Notion database views, and the Google Docs editor. The editor draws its text instead of writing it, so there is nothing to read: the toolbar button (or `Alt+Shift+E`) says so and offers **Open readable view**, which opens the mobile view (`/mobilebasic`) of the same document in a new tab, in the same Google account. Select text there. Both views are read-only, so to write you go back to the editor tab. The published (`/pub`) and mobile views also work if you open them yourself. The Docs _preview_ view has not been checked.
- **Long Notion pages.** Notion only draws the blocks near the screen, so a very long page may be read in part.
- **When a site changes.** Harkback finds the text by the site's current layout. If it no longer recognises the layout, the page is read as any other page would be until Harkback is updated.

## Pages that look private

Many pages on these sites are private. Harkback cannot see who may open a page, so it goes by what the page suggests, and asks when it is not sure. Before anything is sent to a model:

- **A private GitHub repository** (the page says so) and **a Notion or Google Docs page that is not published** are held back. On Notion and Google Docs, a published page (`*.notion.site`, a Google document opened through its published link) is treated as public and is not held back.
- **You are asked once**, in the card when you first explain something there, or in the small lock at the corner of the page. _Local only_ marks the source sensitive, so explanations use your local model and fail if you have none. _Send anyway_ goes to your usual model. Tick _Remember for this site_ to make the answer a rule for the whole site.
- **The answer is yours and is kept.** It is recorded with the source, so you are not asked again about it (nor about the issues of a repository you chose for). In a private window nothing is recorded, and the answer holds until you close or reload the page.
- **The lock.** A page that is sensitive, or would be asked about, shows a small lock. On a sensitive page, press it to mark the page normal again; on a page that would be asked about, press it to answer before you select anything. If a site rule is what makes the page sensitive, the lock says so and cannot change it: edit the rule under _Sites_. A page that is fine shows nothing.
- **The page preview** (the toolbar button) shows the same question instead of offering to scan, and scans only after you have answered. Underlining terms you know needs no model and never asks.
- **A repository's issues** are as sensitive as the repository. If you mark an issue itself as fine, that overrides it for that issue, unless you mark the repository sensitive again afterwards.

What a page suggests about itself is only a hint. If a page must never leave your computer, mark its site or path sensitive under _Sites_; that is always followed.

## Keyboard and shortcuts

| Key            | Action                                       |
| -------------- | -------------------------------------------- |
| `Alt+Shift+E`  | Explain the selection                        |
| `Alt+Shift+P`  | Offer to preview this page                   |
| `Esc`          | Close the card                               |
| `Enter`        | Send a follow-up question                    |
| Shift + arrows | Select with the keyboard; the button appears |
