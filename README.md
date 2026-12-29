<p align="center">
  <img src="assets/logo.png" alt="Harkback" width="96">
</p>

<h1 align="center">Harkback</h1>

<h3 align="center">
Explain terms while you read. Remember what you understood.<br>Get it back when you meet the term again.
</h3>

<p align="center">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
  <a href="CHANGELOG.md"><img alt="Version" src="https://img.shields.io/github/package-json/v/zestworks-io/harkback?filename=apps%2Fextension%2Fpackage.json&label=version&color=informational"></a>
  <img alt="Chrome MV3" src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white">
  <img alt="Node 22+" src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
  <img alt="Local first" src="https://img.shields.io/badge/data-local--first-success">
  <a href="https://github.com/zestworks-io/harkback/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/zestworks-io/harkback?style=flat"></a>
  <a href="https://github.com/zestworks-io/harkback/commits/main"><img alt="Last commit" src="https://img.shields.io/github/last-commit/zestworks-io/harkback"></a>
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg"></a>
</p>

<p align="center">
| <a href="#quick-start"><b>Quick start</b></a> | <a href="#features"><b>Features</b></a> | <a href="guide/README.md"><b>Docs</b></a> | <a href="#privacy"><b>Privacy</b></a> | <a href="CHANGELOG.md"><b>Changelog</b></a> | <a href="CONTRIBUTING.md"><b>Contributing</b></a> |
</p>

<p align="center"><b>English</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.ar.md">العربية</a></p>

Harkback is a Chrome extension for people who read papers and technical documents. Select a term and it explains the term in context. Every explanation is kept in a local, append-only log. When the same term shows up on a later page, even under another spelling, Harkback underlines it and shows what you understood last time.

> "harken back": to return to an earlier point.

<p align="center">
  <a href="assets/demo.mp4"><img src="assets/demo.gif" alt="Demo" width="720"></a>
  <br><sub>Select a term in a PDF, ask a follow-up, and the whole conversation is kept. Click the animation for the full-quality video.</sub>
</p>

## Quick start

```sh
git clone https://github.com/zestworks-io/harkback.git && cd harkback
pnpm install && pnpm --filter @harkback/extension build
```

Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select `apps/extension/.output/chrome-mv3`. Then pick a model:

<details open>
<summary><b>Local model (free)</b></summary>

Install [Ollama](https://ollama.com), pull a model, and in the onboarding page choose **Ollama**. Use _Test connection_ to get the one command that allows the extension. Nothing leaves your computer.

</details>

<details>
<summary><b>Hosted model (your own API key)</b></summary>

Choose OpenAI, Anthropic, Google Gemini, xAI Grok, DeepSeek, Qwen, Moonshot (Kimi), Zhipu GLM, Mistral, OpenRouter or a custom OpenAI-compatible address and paste your key. The provider bills you directly; Harkback has no server in between.

</details>

Then select a term on any page and press `Alt+Shift+E`. See [Install](#install) and [Connect a model](#connect-a-model) for details.

<details>
<summary><b>Contents</b></summary>

- [Why not just ask ChatGPT?](#why-not-just-ask-chatgpt)
- [Features](#features)
- [Your knowledge graph](#your-knowledge-graph)
- [How it works](#how-it-works)
- [Install](#install)
- [Connect a model](#connect-a-model)
- [Using Harkback](#using-harkback)
- [Documentation](#documentation)
- [Privacy](#privacy)
- [Your data](#your-data)
- [Limitations](#limitations)
- [Repository layout](#repository-layout)
- [Development](#development)
- [Contributing](#contributing)
- [License](#license)

</details>

## Why not just ask ChatGPT?

You can paste a term into a chatbot and get a good answer. Harkback does not try to give a better answer. It adds the part a chat window lacks: **memory**. Every term you look up becomes a record tied to the page, the quote and the date, and the records are connected into a knowledge graph that belongs to you.

|                    | Asking a chatbot                                 | Harkback                                                                                         |
| ------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| **Context**        | Copy the term and some text, switch tabs         | Select the term on the page; its paragraph and section go with it, and the quote is verified     |
| **Next time**      | A new chat starts empty, or you forget you asked | The term is underlined on later pages, with what you understood last time                        |
| **Structure**      | A pile of transcripts                            | Concepts with aliases, prerequisites, variants and related terms                                 |
| **Retention**      | None                                             | A review queue scheduled by a memory model: each term comes back just before you would forget it |
| **Your records**   | Live in the provider's account                   | Stay in your browser; export Markdown, Obsidian notes or JSONL                                   |
| **Model and cost** | One service, one plan                            | Any of the supported models: local Ollama costs nothing, or use your own API key                 |

Harkback is free and open source (Apache-2.0), has no server and no subscription. It does need a model to write the explanations: a local model is free, and a hosted one is billed by its provider to your own key.

## Features

- **Explain in context.** Select a term, click _Explain_ or press `Alt+Shift+E`. The answer streams in from the model you configured and is marked _defined in source_ (the page defines the term, and the quote is verified against the page text) or _external knowledge_.
- **See the quoted passage.** When an explanation is _Defined in source_, _Show it on the page_ scrolls to the passage the model quoted and marks it; in History the label opens the page at that passage.
- **Explain a figure.** Right-click a page and choose _Harkback: Explain a figure_, press `Alt+Shift+F`, or use _Explain a figure_ in the PDF reader or the page preview, then drag a box over a chart, a diagram or a table. Harkback reads the text in it on your computer (the PDF's own text where there is some, OCR otherwise), finds its caption and the sentences that refer to it, and explains what it shows and how to read it. Only that text is sent to your model, never the picture, and figures are not recorded.
- **Remember.** Each explanation, follow-up question and "got it / still confused" mark is stored as an event in IndexedDB. Nothing leaves your browser except the model request you trigger.
- **Follow-up conversations.** Ask more on the card; each question stays above its answer, and the conversation is saved with the explanation. History shows it in full, and search finds it. Formulas are typeset.
- **Reunions.** On later pages, terms you have looked up are underlined. Hover to see when and where you met the term and what you understood, and a line saying which text on the page matched, then mark it remembered, explain it again, compare the two usages, or mute it.
- **One concept, many spellings.** `LLM`, `LLMs`, `the LLM`, `large language model` and `Large-Language Models` are the same concept. So are `β-VAE` and `beta-VAE`, and `fine-tuning` and `ﬁne-tuning` with a ligature. Near matches are put to you as "is this the term you looked up 3 days ago?".
- **Related terms.** If a model says `QLoRA` is a variant of `LoRA`, a page that only mentions `QLoRA` reminds you of what you understood about `LoRA`.
- **Concept pages.** Open any term in History to see how well you understood it, the names the model suggests in your language (which you accept or reject), what it builds on (prerequisites), its variants and related terms, and every time you met it. Relations the model was unsure about wait under _Possible relations_ until you confirm or remove them. You can add an alias, merge two concepts that are the same, split one that joined two different terms (which also undoes a merge), remove a wrong relation, or mute a term.
- **Review.** History shows a _Review_ button with the number of terms due. Each term is scheduled with [FSRS-7](https://github.com/open-spaced-repetition/fsrs4anki), a memory model: grade an answer _Again_, _Hard_, _Good_ or _Easy_ and the term comes back just before you would forget it, so easy terms space out quickly and hard ones return soon. Every button shows when the term will come back. You can type what you remember before revealing the explanation, and an optional **Check my answer** button asks your model how close you were (it only suggests a grade; you choose, and you can turn it off in settings). The whole review works from the keyboard: `Space` shows the explanation, `1`–`4` grade, `S` skips. Terms that build on others come after their prerequisites when both are due, and a term you are struggling with points to the prerequisites that may be missing. Remembering a term on a reunion hint counts as a light review. A setting chooses how likely you want to be to remember a term when it comes due (90% by default). The toolbar icon shows the number due; right-click it for _Review_ or _History_.
- **Weekly digest.** History → _Digest_ shows what you met in a week: new and revisited terms, answers, the terms you are still confused about, where you read, and new connections between concepts. It is built on your computer from your records and calls no model.
- **Builds on what you know.** When a term you look up is close to one you already understand, the model is told so and can explain the difference instead of starting over.
- **Private by design.** Automatic scanning is limited to arxiv.org until you add sites; one button in settings adds the common research sites. Sensitive sites can be forced onto a local model, and private windows never record or scan.
- **Portable records.** Export everything as Markdown, as Anki cards, as a folder of linked notes (one file per concept with `[[links]]`, ready for Obsidian; what you write below the marker line survives the next export), or as a versioned JSONL event log with a published JSON schema. A weekly JSONL backup is written to `Downloads/harkback`, and **Import JSONL** in History restores it (records you already have are skipped). A setting can leave sensitive sources out of backups and exports.
- **Import from Zotero.** Settings → Data and privacy → _Zotero_ reads the terms you highlighted in Zotero (with an API key that can read your library, and the group libraries it may read) and records each one as a look-up in its paper, so it is underlined when you meet it again. The comment on a highlight is kept as your note. Long passages are left out, and nothing is written to Zotero. History then offers _Explain them with my model_ for the imported terms.
- **Contribute to the data commons.** History → _Contribute_ builds an anonymous file from your look-ups in openly licensed arXiv and DOI papers: the paper id, licence, term, field, section, how well you understood it and the month, plus the relations you confirmed. No quotes, explanations, addresses or exact times, and never a sensitive source. You see the whole file before you save it, and nothing is uploaded.
- **Stop, retry, switch models.** A _Stop_ button ends an answer while it is written. After a failure the card offers _Try again_ and, with several models configured, _Try with…_ for each of the others.
- **Preview a page before you read it.** Click the toolbar button, press `Alt+Shift+P` or use the right-click menu, and Harkback offers to scan the page, naming the model and whether it is remote; nothing is sent until you agree. One model call picks out the page's key terms, and your own records sort them into _still confused_, _rusty_, _new to you_ and _known_. _Preview_ shows your earlier explanation for a term you know, or a short model-written one for a new term, and records nothing. The model sees only the page text, never your concept list, and a sensitive page only uses a local model. A scan reads the first 16,000 characters of a page and tells you when a longer page was cut.
- **YouTube captions.** Add YouTube in settings (_+ Video captions_) and, with captions on, terms you have looked up before are underlined in the caption line. Pause and select a term to explain it from the captions you have watched. Automatic captions written by speech recognition are matched more loosely: `lora` for LoRA, `r l h f` for RLHF, a name off by a letter or two, or heard as a word that sounds the same. The lookup is recorded with its playback position (`12:34`), and History, Review and exports link back to that moment. Off until you add the site; nothing is downloaded, only the caption line on screen is read.
- **Lecture video captions.** On Coursera, edX, Panopto and any other site you add, a video's standard caption track is read the same way once you turn captions on: Harkback draws the caption line itself so that terms can be underlined and selected, and the lookup is recorded with its playback position. With captions off, the page is read as usual.
- **Docs, Wikipedia and forums.** One button in settings (_+ Docs, Wikipedia and forums_) adds MDN, the Python and PyTorch docs, Read the Docs, Wikipedia, Stack Overflow and Stack Exchange, Hacker News and a few Discourse forums. A name you look up by selecting it in code (`Promise`, `no_grad`) is underlined only where it is written the same way, so the word "promise" in a sentence is left alone.
- **GitHub, Notion and Google Docs.** Add the site in settings and its pages are read by their own layout: a repository's README, the conversation of an issue or pull request, a Notion page, a Google document's published or mobile view. A document is one source however you reached it, and only its own text is read, not the menus around it.
- **Asks before sending a private page.** A page that looks private, such as a private GitHub repository or a Notion or Google Docs page that is not published, is not sent to any model until you choose _Local only_ or _Send anyway_. A lock at the corner of the page shows and changes the state; your choice is recorded and can be remembered for the site.
- **Several ways to start.** Select text and click _Explain_ (mouse, keyboard or touch selections), press `Alt+Shift+E`, or use _Explain_ in the right-click menu. Pages that load more text or move to another page without reloading are rescanned.
- **Your choice of model.** Chrome's built-in Gemini Nano (on your computer, nothing to configure), Ollama, OpenAI, Anthropic, Google Gemini, xAI Grok, DeepSeek, Qwen, Moonshot (Kimi), Zhipu GLM, Mistral, OpenRouter, or any OpenAI-compatible server. Anthropic and Gemini use their native APIs.

## Your knowledge graph

Each look-up adds to a graph of what you have read, built from your own reading rather than from a general-purpose model's memory.

- **Concepts are the nodes.** `LoRA` is one node, whatever spelling a page uses (`LoRA`, `low-rank adaptation`), and whatever language you met it in. It keeps its aliases, its field and how well you understood it.
- **Relations are the edges.** A model proposes `variant_of`, `prerequisite` and `related` links when you look a term up, for example `QLoRA` is a variant of `LoRA`. A link the model was unsure about is listed under _Possible relations_ and used only once you confirm it. You can remove a wrong one, merge two concepts that are the same, split a concept that joined two different terms, or add an alias.
- **Everything points back to evidence.** A concept lists every encounter: the page, the quote, the date, your explanation and the follow-up conversation.
- **The graph does work.** A page that only mentions `QLoRA` reminds you of `LoRA`, the model is told what you already know so it can explain the difference, and review is scheduled per concept.
- **It is yours.** Export a folder of linked notes (`[[links]]`, one file per concept) and open it in Obsidian to see the graph there, or export the full event log as JSONL.

Open **Graph** in History to see it as a map: concepts coloured by how well you understood them (understood, shaky, confused or new), with arrows for prerequisites and variants. Filter by field, understanding, or when you last looked a term up. Drag to move, scroll to zoom, click a concept to open it. You can also browse it through concept pages, and through Obsidian after exporting.

## How it works

```
 read                explain                 remember                 recall
 ────                ───────                 ────────                 ──────
 content script  →   background worker   →   append-only event log →  matcher scans the next page
 extracts page       routes to a model       (IndexedDB), replayed      for known names, picks the
 text, tracks        by site sensitivity,    into concepts, aliases     concepts worth showing, and
 your selection      streams the answer,     and encounters             draws the underline + card
                     resolves the concept
```

1. **Read.** A content script extracts the readable text of the page (LaTeXML structure on arXiv, Readability elsewhere) and keeps a map from text offsets back to DOM nodes.
2. **Explain.** The background worker checks the site rules, picks a model, applies a local rate limit, and sends the term with its paragraph. The prompt lists known concepts as candidates so the model can say "this is the same concept as c1". The reply is parsed defensively: truncated cards, trailing commas and decorated labels are tolerated.
3. **Remember.** The result becomes events (`concept.created`, `encounter.created`, `edge.proposed`, ...). Concepts, aliases and merges are derived by replaying the log, never stored, so a better matching rule improves old records too.
4. **Recall.** On each page an Aho-Corasick matcher scans the text for every known name and abbreviation. Reunion selection then applies the rules that keep it useful: not on the page where you looked the term up, not within a minimum gap, muted concepts stay muted, and an ambiguous abbreviation needs a second term from the same field on the page.

## Install

Install Harkback from the [Chrome Web Store](https://chromewebstore.google.com/detail/joancadfahbgmadnjldekohffbffmodo). The onboarding page opens on install.

To run it from source instead, you need Node 22 or newer and [pnpm](https://pnpm.io):

```sh
# from the repository root
pnpm install
pnpm --filter @harkback/extension build
```

Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `apps/extension/.output/chrome-mv3`. The onboarding page opens on install.

**Microsoft Edge.** Run `pnpm build -b edge` in `apps/extension` (or `pnpm zip:edge`), open `edge://extensions`, turn on **Developer mode**, choose **Load unpacked** and select `apps/extension/.output/edge-mv3`. Edge may not offer Chrome's built-in model; choose another model in setup.

## Connect a model

Onboarding is four steps: **Welcome** (an example reunion hint and a built-in example explanation you can try without calling any model), **Privacy** (where your text goes; you must tick the consent box before _Next_ is enabled), **Model** (pick a provider; Chrome's built-in model is preselected where your device can run it) and **Try it** (explain a real sentence with the model you just connected). Running onboarding again updates the model you already have instead of adding a copy. If you leave setup before the end, the settings page says so and links back to it. You can add more models and change options later on the settings page, which also sets rate limits, reunion hints and how long a model may stay quiet before a request is given up.

![The settings page with one model: name, model, address, API key and a Test connection button](assets/settings.png)

| Provider                      | Base URL                                            | Notes                                                                                                                                            |
| ----------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ollama                        | `http://127.0.0.1:11434/v1`                         | Local, no key. See below.                                                                                                                        |
| Chrome built-in (Gemini Nano) | none                                                | On this computer, no key. Download it in setup or settings. A small model: slower than a cloud model, and best in English, Spanish and Japanese. |
| OpenAI                        | `https://api.openai.com/v1`                         | Needs an API key.                                                                                                                                |
| Anthropic                     | `https://api.anthropic.com/v1`                      | Needs an API key.                                                                                                                                |
| Google Gemini                 | `https://generativelanguage.googleapis.com/v1beta`  | Needs an API key.                                                                                                                                |
| xAI Grok                      | `https://api.x.ai/v1`                               | Needs an API key.                                                                                                                                |
| DeepSeek                      | `https://api.deepseek.com`                          | Needs an API key.                                                                                                                                |
| Qwen (Alibaba Cloud)          | `https://dashscope.aliyuncs.com/compatible-mode/v1` | Needs an API key. A key works only in the region it was created in; edit the address for the other region.                                       |
| Moonshot (Kimi)               | `https://api.moonshot.ai/v1`                        | Needs an API key. A key works only in the region it was created in; edit the address for the other region.                                       |
| Zhipu GLM                     | `https://open.bigmodel.cn/api/paas/v4`              | Needs an API key.                                                                                                                                |
| Mistral                       | `https://api.mistral.ai/v1`                         | Needs an API key.                                                                                                                                |
| OpenRouter                    | `https://openrouter.ai/api/v1`                      | Needs an API key.                                                                                                                                |
| Custom                        | any address                                         | `https`, except this computer and your own network (`192.168.x.x`, `10.x.x.x`, `name.local`, Tailscale).                                         |

Each provider speaks its own format: Anthropic and Google Gemini use their native APIs, and everything else, including Ollama, Grok, DeepSeek, Qwen, Moonshot, Zhipu, Mistral, OpenRouter and any custom address such as a company proxy, uses the OpenAI-compatible format. Picking a provider fills in its address, which you can still edit. Choose **Custom** for any other OpenAI-compatible service.

Chrome asks you to allow access to the model's address the first time you test or save it. If you decline, the explain card says so instead of failing with a network error.

**Ollama** rejects requests from browser extensions unless the extension's origin is allowed. The _Test connection_ button shows the exact command for your system, for example on macOS:

```sh
launchctl setenv OLLAMA_ORIGINS "chrome-extension://<your-extension-id>"
```

then restart Ollama.

## Using Harkback

| You want to                             | Do this                                                                                                                                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Explain a term                          | Select it and click **Explain**, or press `Alt+Shift+E`.                                                                                                                                                |
| Ask more                                | Use **Ask more** on the card. The question and answer are saved with the explanation.                                                                                                                   |
| Scan a page that is not on arXiv        | Click the toolbar button, or allow the site under _Sites_ in settings for automatic scans.                                                                                                              |
| Read a PDF                              | Click the toolbar button on the PDF: arXiv papers open as HTML, other PDFs open in the reader.                                                                                                          |
| See what you have looked up             | Open the history page from the settings page or the onboarding page, or right-click the toolbar icon → **History**. It updates live, and each entry's source title links back to the page it came from. |
| Review the terms that are due           | History page → **Review**, or right-click the toolbar icon → **Review**.                                                                                                                                |
| Fix a term joined to the wrong concept  | Concept page → **Split…**: tick the look-ups and names that belong elsewhere and name the new concept.                                                                                                  |
| Contribute to the data commons          | History page → **Contribute**: check the file, then **Save contribution file**. Nothing is uploaded.                                                                                                    |
| Bring in what you highlighted in Zotero | Settings → **Data and privacy** → **Zotero**: paste an API key, **Find highlights**, then **Import ticked terms**.                                                                                      |
| Keep your records                       | History page → **Export Markdown**, **Export Anki cards** or **Back up JSONL now**.                                                                                                                     |
| Restore from a backup                   | History page → **Import JSONL**.                                                                                                                                                                        |
| See how concepts connect                | History page → **Graph**.                                                                                                                                                                               |
| Stop a term from being underlined       | Hover the underline → **Don't show again**.                                                                                                                                                             |
| Keep a source off remote models         | Card → **Mark source as sensitive**, or add a sensitive rule for the site in settings.                                                                                                                  |
| Settle a page that looks private        | The lock at the corner of the page, or the question on your first explanation: **Local only** or **Send anyway**.                                                                                       |

## Documentation

The [`guide/`](guide/README.md) folder has the details:

- [Getting started](guide/getting-started.md), the [user guide](guide/user-guide.md), [models and providers](guide/models.md) and [troubleshooting](guide/troubleshooting.md).
- [Privacy and sensitive sources](guide/privacy.md): what is sent, what never is, and how that is enforced.
- [Architecture](guide/architecture.md) and the [data format](guide/data-format.md), for contributors and for building on your records.
- The [changelog](CHANGELOG.md).

## Privacy

- When you ask for an explanation, the selected text, its paragraph, the section and the page title go to the model service you configured, under that provider's terms.
- In review, the optional **Check my answer** button sends the term, your typed answer and its stored explanation to your model, only when you press it. Turn it off in settings and the button never appears. It follows the same model and sensitive-source rules as an explanation.
- Records stay in this browser. Backups contain records only, never settings or API keys.
- Pages are scanned automatically only on arxiv.org. Anywhere else you must click the button, press `Alt+Shift+E`, or allow the site.
- Content from a sensitive source is never sent to a non-local model, including as context for later comparisons. A server on your own network counts as non-local. A source stays sensitive until you mark it normal on its History entry.
- A page that looks private (a private GitHub repository; a Notion or Google Docs page that is not published) is not sent to any model until you choose. Pages the site does not mark either way are asked about on Notion and Google Docs, and not on GitHub. What a page suggests about itself is only a hint, so mark a site sensitive when it matters.
- A setting leaves sensitive sources out of backups and exports. Such a backup does not remember which sources were sensitive, and site rules are never in backups.
- **Find highlights** under Settings → Zotero sends your Zotero API key to `api.zotero.org` and reads your highlights, only when you press it. Nothing is written to Zotero; files that are not published papers are recorded as sensitive.
- **Contribute** in History saves an anonymous file on your computer, from openly licensed papers only and never from a sensitive source. Nothing is uploaded; whether you submit it anywhere is up to you.
- Private windows explain but never record, scan or show reunions.
- Reunion underlines live in the page, so the page's own scripts may infer which terms you have records for.
- Deleting an explanation removes it in the app and clears its text from the log; the term's name and the source's title and address stay. Traces may remain on disk and exported backups cannot be recalled.
- API keys (model and Zotero) are stored **unencrypted** in the extension's storage.

The notes shown in the extension are the source of truth: [`apps/extension/src/lib/pages/privacy.ts`](apps/extension/src/lib/pages/privacy.ts).

## Your data

Everything is an event in an append-only log. The format is public:

- Event types and payloads: [`packages/spec`](packages/spec), with the generated [JSON schema](packages/spec/schema/event.schema.json).
- Replay, matching and export: [`packages/core`](packages/core), which has no browser dependencies and can be used on its own.

Because concepts and aliases are derived from the log, your JSONL backup is a complete, portable copy of what you know.

## Limitations

- Chrome and Microsoft Edge (Manifest V3). Firefox and Safari are not supported. Chrome's built-in model is not available in every browser; Edge needs another model.
- Explanations depend on the model you choose; small local models may produce weaker concept cards, which lowers recall quality but never breaks recording.
- Text in a browser's built-in PDF viewer cannot be read, so Harkback opens the PDF in its own reader page (arXiv papers go to the HTML version instead). Scanned PDFs are read with OCR on your computer (English is built in; other languages are one download each from `jsdelivr.net`), which is slower and less exact than real text and does not recover handwriting, formulas or tables, and paragraph detection on complicated layouts (tables, figures with text, three or more columns) is approximate. A PDF on your computer needs two approvals: turn on "Allow access to file URLs" for Harkback in `chrome://extensions`, then click "Allow local files" on the reader page the first time.
- Automatic abbreviation matching needs at least three words in the full name (`LLM` from `Large Language Model`). Two abbreviations that map to different full names in the same field (for example two different "GNN"s) are kept as separate concepts.
- Chinese names, and Japanese names written only in kanji, of three or more characters are underlined wherever they appear. A name of two Han characters is underlined only where the browser's dictionary sees it as a word of its own on the page, which needs a browser with `Intl.Segmenter`; a one-character name never is. Names with kana or Hangul need two characters. Simplified and Traditional spellings of the common technical characters count as one term. Half-width katakana with a separate voicing mark is not matched.
- YouTube: only `www.youtube.com/watch` pages with captions (CC) turned on are read, and only the caption lines the player has shown since the page opened are available as context. Automatic captions are matched more loosely than pages, but a term misheard as something quite different (`lower` for LoRA) does not match your records. Shorts, embedded players on other sites and full-screen mode (the player hides Harkback's hints; use theater mode) are not supported, and YouTube changing its page can stop captions being read until Harkback is updated.
- Other videos: only a `<video>` in the page itself with a caption track turned on is read, not one in an embedded frame (such as Khan Academy's YouTube videos) or a player that draws captions without a track. In full screen the captions go back to the player without hints, and the source link opens the page, not the moment.
- GitHub, Notion and Google Docs: only repository home pages, issues and pull requests (not code files), Notion pages, and Google documents in their published or mobile view are read. Notion shows only the blocks it has drawn, so a long page may be read in part. The Google Docs editor draws its text and cannot be read, and the preview view has not been checked. These sites change their layout without notice; when Harkback no longer recognises one, it reads the page as it would any other until it is updated.
- Accents are ignored when matching ("résumé" and "resume" are one term), but there is no stemming for languages other than English, so inflected forms such as German plurals are separate terms. In Arabic, vowel marks, the stretching line and the alef, ya and ta marbuta spellings are ignored, and a name is also underlined with the one-letter and article prefixes (`و`, `ب`, `ل`, `ك`, `ف`, `ال`, `بال`, `وال`) and the common plural and pronoun endings; other inflection is not recognised.
- The interface is in English by default and is also available in Simplified and Traditional Chinese, Japanese, Korean, Spanish, French, German, Brazilian Portuguese and Arabic (right to left; machine-written, not yet reviewed by a native speaker). Explanations can be written in 16 languages, chosen separately in settings. Exported notes and Markdown use English or Chinese labels only.

## Repository layout

| Path             | What it is                                                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `packages/spec`  | The event format: constants, zod schemas, and the generated JSON schema.                                                         |
| `packages/core`  | Pure logic: replay, name normalization, concept matching, reunion selection, prompts, output parsing, JSONL and Markdown export. |
| `apps/extension` | The Chrome extension, built with [WXT](https://wxt.dev): content script, background worker, history, settings and onboarding.    |
| `tools/lint`     | ESLint setup.                                                                                                                    |
| `tools/eval`     | `pnpm eval`: measures explanation quality against a labelled set of passages, with a real model.                                 |
| `guide`          | The documentation: user guide, models, privacy, architecture, data format.                                                       |

## Development

```sh
pnpm install
pnpm --filter @harkback/extension dev     # live reload
```

Before opening a pull request:

```sh
pnpm typecheck     # all packages
pnpm lint          # ESLint
pnpm test          # unit tests
pnpm check:build   # production build: manifest permissions and content-script size (under 130 KB)
pnpm e2e           # end-to-end tests in Chromium (run `pnpm exec playwright install chromium` once)
pnpm format:check  # formatting
```

To package a release for Microsoft Edge Add-ons, run `pnpm zip:edge` (see `store/edge/README.md`). To package a release for the Chrome Web Store, bump `version` in `apps/extension/package.json`, then run `pnpm release`. It runs the checks, builds the production extension, verifies the package and writes `releases/harkback-<version>-chrome.zip`. Use `tools/package.sh --skip-checks` to only build the zip.

The end-to-end tests load the built extension into Chromium, serve arXiv pages from `apps/extension/fixtures`, and talk to a local stub model server. They cover the whole loop: reading a paper, explaining, recording, the history page, and reunions on other papers. See `apps/extension/e2e`.

When you change the prompt, the reply parser or the matcher, `pnpm eval` measures explanation quality with a real model and checks the release gates. See [CONTRIBUTING.md](CONTRIBUTING.md#measuring-explanation-quality).

## Contributing

Bug reports and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. To report a security problem, see [SECURITY.md](SECURITY.md).

## License

[Apache-2.0](LICENSE)
