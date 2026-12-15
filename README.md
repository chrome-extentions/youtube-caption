# YouTube Caption

A Chrome extension that shows YouTube captions, with a translation underneath, in a small floating window that stays on top of your other windows (Document Picture-in-Picture). It is made for language learning: read along, replay a sentence, jump between sentences, and keep watching while you work in another app.

## Features

- **Bilingual captions**: the original caption and its translation, one full sentence at a time.
- **Whole sentences**: caption fragments are merged into complete sentences before they are translated, so translations keep their context. Abbreviations like "Mr." or "e.g.", decimal numbers, Chinese and Japanese text, and speaker changes (`>>`) are handled.
- **Word highlighting**: the word being spoken is highlighted as the sentence plays, karaoke style. Auto-generated captions have a time for each word; for other captions the times are estimated from character position.
- **Sentence navigation**: go back to the start of the sentence or jump to the next one, instead of skipping a fixed 5 seconds.
- **Floating player controls**: play/pause, previous/next sentence, back/forward 5 seconds, sentence and video loop, and a seek bar.
- **Loop the video**: press `L` or the repeat button to play the whole video again from the start when it ends. It stays in step with YouTube's own Loop option.
- **Loop a sentence**: press `R` or the loop button to replay the current sentence over and over, for shadowing or hard-to-hear parts. Jumping to another sentence keeps looping, now that sentence.
- **Copy a sentence**: press `C` to copy the sentence on screen, for example to save it to your notes or flashcards.
- **Settings with live preview**: caption track, translation language, color, font size, and show/hide for each line. Settings are saved with your Chrome profile.
- **Follows YouTube navigation**: captions reload when you open another video in the same tab.
- **Retry**: when no captions are found (YouTube sometimes returns empty captions), the Retry button loads them again with a fresh token.

## Installation

The extension is not on the Chrome Web Store, so you load it unpacked:

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the repository folder.

You need Chrome 116 or later (for Document Picture-in-Picture).

## Usage

1. Open a YouTube video that has captions (`youtube.com/watch?...`).
2. Click the **YouTube Caption** icon in the Chrome toolbar. The caption window opens.
   - If Chrome blocks the window, a red **🎬 Open YouTube Caption** button appears on the page. Click it.
3. Open settings (⚙) to pick the caption track and the translation language.

### Keyboard shortcuts

Click the caption window first so it has focus.

| Key | Action |
| --- | --- |
| `Space` | Play / pause |
| `←` | Replay the current sentence from its start. Press again right away to go to the previous sentence |
| `→` | Next sentence |
| `Shift` + `←` / `→` | Back / forward 5 seconds |
| `R` | Loop the current sentence on / off |
| `L` | Loop the whole video on / off |
| `C` | Copy the current sentence to the clipboard |
| `Esc` | Close settings |

### Translation languages

Vietnamese, English, Chinese, Indonesian, Spanish, French, German, Japanese, Korean, Russian, and Portuguese.

## How it works

- `content.js` reads the video's caption tracks from the watch page and downloads the selected track. YouTube returns empty captions without a PO token issued for that video. The token is picked up from the player's own caption requests, both from the page's resource timing and by `background.js`, and kept per video. When no token is known yet, the content script toggles subtitles so the player requests captions, and waits for its token.
- Captions are downloaded in YouTube's `json3` format, which has a time for each word in auto-generated captions, so a sentence starting mid-line gets the exact time of its first word. Captions without word times fall back to an estimate based on character position. If `json3` fails, the XML format is used.
- `captions.js` merges caption fragments into sentences and finds the caption for the current time. It has no browser dependencies, so it is unit tested with Node.
- Sentence jumps land 0.15 seconds before the sentence starts, so its first word is heard in full without the end of the previous one. Sentences whose start is estimated from character position (no word times) get 0.4 seconds, as the estimate can be late.
- `pip-ui.js` builds the floating window: captions, controls, and settings.
- Translations come from Google Translate's public endpoint (`translate.googleapis.com`). Each sentence is translated once and then cached.

## Development

The extension has no build step. Edit the files, then click the reload button on the extension card in `chrome://extensions` and reload the YouTube tab.

Run the unit tests (Node 18 or later):

```bash
npm test
```

### Project structure

```
manifest.json          Extension manifest (MV3)
background.js          Toolbar button, context menu, PO token capture
captions.js            Sentence merging and caption lookup (pure functions)
content.js             Caption loading, translation, video control
pip-ui.js              Picture-in-Picture window UI and settings
test/captions.test.js  Unit tests for captions.js
images/                Extension icons
```

## Issues and suggestions

Report bugs or ideas on [GitHub Issues](https://github.com/chrome-extentions/youtube-caption/issues). You can also right-click the extension icon and choose **Issues and Suggestions**.
