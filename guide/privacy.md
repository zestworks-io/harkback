# Privacy and sensitive sources

The policy itself is [PRIVACY.md](../PRIVACY.md). This page explains the rules and how the code enforces them.

## What leaves your computer

Only the request you trigger: when you ask for an explanation or a follow-up, the model service you configured receives

- the selected text (at most 200 characters),
- its paragraph (at most 2,000 characters, centred on the selection),
- the section heading and the page title,
- the first sentence of the abstract,
- the names of up to three of your earlier concepts that look like the term, and whether you understood them,
- for _Compare_: the earlier quote, source title and explanation,
- for a follow-up: your question and the earlier explanation,
- for **Explain a figure**: the text read from the figure (at most 1,500 characters), its caption, the section and page title, and up to three sentences of the page that refer to it. The figure's picture is read on your computer and is never sent, and nothing about the figure is recorded,
- for **Check my answer** in review (only when you press it, and it can be turned off in settings): the term, what you typed, and the stored explanation. The same model and sensitive-source rules apply, and each check counts against your rate limit. The check itself is not saved; only the grade you pick afterwards is.

Nothing else is sent: not the rest of the page, not your history, not your other settings. There is no analytics and no developer server.

**Importing from Zotero** is the one request to another service, and it happens only when you press _Find highlights_ in Settings → Data and privacy → Zotero. Your Zotero API key goes to `api.zotero.org` (and nowhere else), and Harkback reads your highlights and the papers and files they hang from. Nothing from your records is sent to Zotero, and nothing is written there. A file that is not a published paper is recorded as a sensitive source. **Explain them with my model** in History then sends each imported term and its paper's title, and nothing else, to your model, under the same sensitive-source rules as an explanation.

Page text and earlier explanations are placed inside delimiters, and the model is told not to follow instructions found in them. The reply is parsed defensively and shown as text or through a restricted Markdown renderer; it is never inserted as HTML.

## Sensitive sources

Mark a source sensitive when its content must not leave your computer.

- On the explain card: **Mark source as sensitive**.
- In settings: tick **Sensitive** on a site rule.

For sensitive material:

- the request goes only to the model ticked **Sensitive provider**, which must be local (`127.0.0.1`, `localhost`, `[::1]`). A server on your own network does not qualify. With no such model, the explanation fails with a message instead of falling back to a remote one;
- earlier concepts known only from sensitive sources are not listed to a remote model, even for a different, normal page;
- **Compare** refuses to send a sensitive earlier record to a remote model;
- records are still kept in your browser, and the history shows a **Sensitive source** badge.

Sensitivity is **sticky**. Once a source is sensitive, only your own choice (**Mark as normal** on its history entry, or the lock at the corner of the page) makes it normal again: an automatic record from elsewhere, such as a backup restored from a device that never knew, cannot undo it.

A site rule that matches a source applies even to records made before the rule existed. Rules can be switched off for a more specific path; see [Site rules](user-guide.md#site-rules).

## Pages that look private

Most pages on GitHub, Notion and Google Docs are private, and a page looks the same to Harkback whether or not you may share it. So it goes by hints and asks when it is unsure, **before anything is sent**:

- a GitHub page that says its repository is private, and a Notion or Google Docs page that is not published, are held back until you choose _Local only_ (the source becomes sensitive) or _Send anyway_ (the usual model);
- a published page (`*.notion.site`, a Google document's published link) is not held back;
- your choice is recorded as your own and can be remembered for the whole site as a rule; a rule for a site never silently hides a page that says it is private, and a page you answered with _Local only_ stays sensitive even when a rule calls its whole site fine;
- in a private window the choice is not recorded and holds until you close or reload the page;
- the check happens in the background worker, in the same place that picks the model, so the page cannot skip it. The toolbar's page preview shows the same question before it offers to scan; underlining terms you know uses no model and never asks.

A hint can be wrong or missing, for example after a site changes its layout. Mark a site or path **Sensitive** when the content must never leave your computer; that is always followed and needs no hint.

An issue or pull request is as sensitive as its repository. Saying that one issue is fine overrides that for it alone, unless the repository is marked sensitive again afterwards.

## Private windows

Incognito windows must be allowed for the extension in Chrome. In them Harkback explains but never records, scans or shows reunions, and every write request is refused.

## Where your data is

| What                                     | Where                                                                                                | Leaves the browser?                                                           |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Records (event log)                      | IndexedDB, in this browser profile                                                                   | Only in backups and exports you make or enable                                |
| Settings and API keys (model and Zotero) | `chrome.storage.local`, unencrypted                                                                  | Never in backups or exports                                                   |
| Weekly backup                            | `Downloads/harkback/` as JSONL                                                                       | It is a plain file; protect it like any other                                 |
| Scanned PDF text and language packs      | IndexedDB `harkback-ocr`, in this browser profile; the text is cached per page so a PDF is read once | Never; not in backups or exports; language packs are downloaded, not uploaded |
| PDF being opened                         | A temporary IndexedDB entry, deleted when the reader takes it, or once it is 10 minutes old          | No                                                                            |

**Leave sensitive sources out of backups and exports** (settings → Backup) removes everything that came from sensitive sources, and concepts known only from them, from backups, Markdown, notes and Anki files. Such a backup does not record which sources were sensitive either, so mark them again after restoring it. Site rules are settings and are never in backups.

**Contributing to the data commons** (History → Contribute) builds a file on your computer from openly licensed papers only, without quotes, explanations, addresses or exact times, and shows all of it before you save it. A sensitive source, or one a site rule makes sensitive, is never included. Harkback never uploads it. The licence it relies on is read from the page you already opened (arXiv's licence link, or the page's licence metadata), with no extra request.

## Limits to know about

- **Reunion underlines live in the page**, so the page's own scripts may infer which terms you have records for.
- **Deletion** removes an entry in the app and clears its text (the quote, the explanation and any follow-up) from the stored log. The name of the term and the title and address of the source stay in the log, because other entries and backups may refer to them. Traces may remain on disk, and exported backups cannot be recalled. Use full-disk encryption.
- **Keys are unencrypted** in extension storage.
- **The model service's terms apply** to what you send it. A local model keeps even that on your computer.
