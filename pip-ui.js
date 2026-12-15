// Picture-in-Picture window UI: markup, styles and settings.
// Loaded before content.js, whose globals (video, captionsData, captionsJson, ...) it uses at call time.

const CAPTION_COLORS = ['#ffffff', '#ffd54f', '#80deea', '#a5d6a7', '#f48fb1', '#ffab91'];
const CAPTION_SIZE_MIN = 12;
const CAPTION_SIZE_MAX = 40;
const CAPTION_KINDS = {
  source: { label: 'Original', sample: 'Original caption', color: '#ffffff', size: 20 },
  translate: { label: 'Translation', sample: 'Translated caption', color: '#ffd54f', size: 18 }
};

const ICONS = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  prevSentence: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="6" width="2.2" height="12" rx="1"/><path d="M18 6.9v10.2a1 1 0 0 1-1.55.83L9.3 12.83a1 1 0 0 1 0-1.66l7.15-5.1A1 1 0 0 1 18 6.9z"/></svg>',
  nextSentence: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="16.8" y="6" width="2.2" height="12" rx="1"/><path d="M6 6.9v10.2a1 1 0 0 0 1.55.83l7.15-5.1a1 1 0 0 0 0-1.66L7.55 6.07A1 1 0 0 0 6 6.9z"/></svg>',
  back5: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/><text x="12" y="16.3" text-anchor="middle">5</text></svg>',
  forward5: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2l5 4-5 4V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z"/><text x="12" y="16.3" text-anchor="middle">5</text></svg>',
  loop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/><path d="M13 15V9h-1l-2 1v1h1.5v4H13z"/></svg>',
  loopVideo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>',
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.47.47 0 0 0-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.47.47 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.48.48 0 0 0-.12-.61l-2.01-1.58zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.3 5.71a1 1 0 0 0-1.41 0L12 10.59 7.11 5.7A1 1 0 0 0 5.7 7.11L10.59 12 5.7 16.89a1 1 0 1 0 1.41 1.41L12 13.41l4.89 4.89a1 1 0 0 0 1.41-1.41L13.41 12l4.89-4.89a1 1 0 0 0 0-1.4z"/></svg>'
};

const TRANSLATE_LANGUAGES = [
  ['vi', 'Vietnamese'], ['en', 'English'], ['zh', 'Chinese'], ['id', 'Indonesian'], ['es', 'Spanish'],
  ['fr', 'French'], ['de', 'German'], ['ja', 'Japanese'], ['ko', 'Korean'], ['ru', 'Russian'], ['pt', 'Portuguese']
];

const pipStyles = `
  :root {
    color-scheme: dark;
    --bg: #0f0f11;
    --panel: #17171a;
    --field: #24242a;
    --line: rgba(255, 255, 255, 0.09);
    --text: #f2f2f4;
    --muted: #9b9ba5;
    --accent: #ff4e45;
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body {
    background: var(--bg);
    color: var(--text);
    font: 14px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    overflow: hidden;
  }
  button { font: inherit; color: inherit; }

  #app { display: flex; flex-direction: column; height: 100%; }

  /* Captions */
  #stage {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    padding: 14px 20px 6px;
    scrollbar-width: thin;
  }
  .captions {
    margin: auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
    text-align: center;
    max-width: 760px;
  }
  .captions p { margin: 0; line-height: 1.35; text-wrap: balance; overflow-wrap: anywhere; }
  #source-caption { font-weight: 600; }
  /* Words highlighted as they are spoken */
  .word { border-radius: 4px; transition: opacity 0.12s, background-color 0.12s, box-shadow 0.12s; }
  .word.upcoming { opacity: 0.55; }
  .word.active { background: rgba(255, 78, 69, 0.32); box-shadow: 0 0 0 2px rgba(255, 78, 69, 0.32); }
  #source-caption:empty, #translate-caption:empty { display: none; }
  #status { color: var(--muted); font-size: 13px; }
  #status:empty { display: none; }
  .retry-btn {
    margin-left: 8px;
    padding: 2px 12px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--field);
    color: var(--text);
    font-size: 12px;
    cursor: pointer;
    transition: background 0.12s;
  }
  .retry-btn:hover { background: #2f2f37; }
  .retry-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  #status.loading::before {
    content: "";
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 8px;
    border: 2px solid currentColor;
    border-right-color: transparent;
    border-radius: 50%;
    vertical-align: -1px;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }

  /* Short notice, e.g. after copying the sentence */
  #toast {
    position: fixed;
    top: 10px;
    left: 50%;
    transform: translate(-50%, -6px);
    padding: 5px 12px;
    border-radius: 999px;
    background: var(--field);
    color: var(--text);
    font-size: 12px;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.15s, transform 0.15s;
    z-index: 10;
  }
  #toast.show { opacity: 1; transform: translate(-50%, 0); }

  /* Controls */
  #controls { flex: none; padding: 0 10px 6px; user-select: none; }
  #progress { height: 14px; display: flex; align-items: center; cursor: pointer; }
  .track {
    position: relative;
    width: 100%;
    height: 3px;
    border-radius: 2px;
    background: rgba(255, 255, 255, 0.16);
    transition: height 0.12s;
  }
  #progress:hover .track { height: 5px; }
  #progress-fill {
    position: absolute;
    inset: 0 auto 0 0;
    width: 0;
    border-radius: inherit;
    background: var(--accent);
  }
  .bar { display: flex; align-items: center; }
  .bar-side { flex: 1 1 0; display: flex; align-items: center; min-width: 0; }
  .bar-side.right { justify-content: flex-end; }
  #time { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .buttons { display: flex; align-items: center; gap: 2px; }

  .icon-btn {
    appearance: none;
    border: 0;
    background: transparent;
    width: 32px;
    height: 32px;
    padding: 0;
    border-radius: 50%;
    display: grid;
    place-items: center;
    cursor: pointer;
    color: #d9d9de;
    transition: background 0.12s, color 0.12s;
  }
  .icon-btn:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }
  .icon-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .icon-btn svg { width: 20px; height: 20px; fill: currentColor; }
  .icon-btn svg text { font: 700 7.5px system-ui, sans-serif; fill: currentColor; }
  .icon-btn[aria-pressed="true"] { color: var(--accent); background: rgba(255, 78, 69, 0.14); }
  .icon-btn.primary { width: 38px; height: 38px; margin: 0 4px; background: #fff; color: #111; }
  .icon-btn.primary:hover { background: #e4e4e8; color: #111; }
  .icon-btn.primary svg { width: 22px; height: 22px; }

  /* Settings */
  #settings {
    position: absolute;
    inset: 0;
    display: none;
    flex-direction: column;
    background: var(--panel);
  }
  #settings.open { display: flex; }
  .settings-head {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 6px 6px 14px;
    border-bottom: 1px solid var(--line);
    font-weight: 600;
  }
  .preview {
    flex: none;
    padding: 10px 14px;
    text-align: center;
    background: var(--bg);
    border-bottom: 1px solid var(--line);
    max-height: 38%;
    overflow: hidden;
  }
  .preview p { margin: 0; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #preview-source { font-weight: 600; }
  .settings-body { flex: 1; overflow-y: auto; padding: 4px 14px 10px; scrollbar-width: thin; }
  .group { padding: 10px 0; border-bottom: 1px solid var(--line); }
  .group-head { display: flex; align-items: center; justify-content: space-between; font-weight: 600; font-size: 13px; }
  .group-fields { display: grid; grid-template-columns: 56px 1fr; align-items: center; gap: 8px 10px; margin-top: 10px; }
  .group.off .group-fields { opacity: 0.4; }
  .group-fields label { font-size: 12px; color: var(--muted); }
  select {
    width: 100%;
    padding: 5px 8px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--field);
    color: var(--text);
    font: inherit;
    font-size: 12px;
  }
  select:disabled { opacity: 0.5; }
  .swatches { display: flex; gap: 8px; }
  .swatch {
    appearance: none;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    cursor: pointer;
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25);
  }
  .swatch[aria-checked="true"] { outline: 2px solid #fff; outline-offset: 2px; }
  .size { display: flex; align-items: center; gap: 10px; }
  .size input { flex: 1; margin: 0; accent-color: var(--accent); }
  .size output { width: 36px; text-align: right; font-size: 12px; font-variant-numeric: tabular-nums; }
  .switch {
    appearance: none;
    position: relative;
    width: 32px;
    height: 18px;
    margin: 0;
    border-radius: 9px;
    background: #4a4a52;
    cursor: pointer;
    transition: background 0.15s;
  }
  .switch::after {
    content: "";
    position: absolute;
    top: 2px;
    left: 2px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.15s;
  }
  .switch:checked { background: var(--accent); }
  .switch:checked::after { transform: translateX(14px); }
  .switch:focus-visible, select:focus-visible, .swatch:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .shortcuts { margin: 10px 0 0; display: grid; grid-template-columns: auto 1fr; gap: 4px 10px; font-size: 12px; color: var(--muted); }
  .shortcuts dd { margin: 0; }
  kbd {
    display: inline-block;
    min-width: 18px;
    padding: 0 5px;
    border: 1px solid var(--line);
    border-bottom-width: 2px;
    border-radius: 4px;
    background: var(--field);
    color: var(--text);
    font: 11px/16px system-ui, sans-serif;
    text-align: center;
  }
`;

function setupPipWindowStyles(pipWindow) {
  const style = pipWindow.document.createElement('style');
  style.textContent = pipStyles;
  pipWindow.document.head.appendChild(style);
}

function pipTemplate() {
  const groups = Object.entries(CAPTION_KINDS).map(([kind, { label }]) => `
    <section class="group" id="${kind}-group">
      <div class="group-head">
        <span>${label}</span>
        <input type="checkbox" class="switch" role="switch" id="${kind}-show" aria-label="Show ${label.toLowerCase()}" checked>
      </div>
      <div class="group-fields">
        <label for="${kind}-lang">Language</label>
        <select id="${kind}-lang">
          ${kind === 'translate' ? TRANSLATE_LANGUAGES.map(([value, name]) => `<option value="${value}">${name}</option>`).join('') : ''}
        </select>
        <label>Color</label>
        <div class="swatches" role="radiogroup" aria-label="${label} color" id="${kind}-color">
          ${CAPTION_COLORS.map(color => `<button type="button" class="swatch" role="radio" data-color="${color}" style="background: ${color}" aria-label="${color}"></button>`).join('')}
        </div>
        <label for="${kind}-size">Size</label>
        <div class="size">
          <input type="range" id="${kind}-size" min="${CAPTION_SIZE_MIN}" max="${CAPTION_SIZE_MAX}" step="1">
          <output id="${kind}-size-value"></output>
        </div>
      </div>
    </section>
  `).join('');

  return `
    <div id="app">
      <main id="stage">
        <div class="captions">
          <p id="status"></p>
          <p id="source-caption"></p>
          <p id="translate-caption"></p>
        </div>
      </main>
      <div id="toast" role="status" aria-live="polite"></div>
      <footer id="controls">
        <div id="progress" title="Seek"><div class="track"><div id="progress-fill"></div></div></div>
        <div class="bar">
          <div class="bar-side"><span id="time">0:00 / 0:00</span></div>
          <div class="buttons">
            <button type="button" class="icon-btn" id="prevSentenceButton" title="Replay sentence, press again for previous (←)" aria-label="Replay sentence">${ICONS.prevSentence}</button>
            <button type="button" class="icon-btn" id="prev5sButton" title="Back 5 seconds (Shift + ←)" aria-label="Back 5 seconds">${ICONS.back5}</button>
            <button type="button" class="icon-btn primary" id="playPauseButton"></button>
            <button type="button" class="icon-btn" id="next5sButton" title="Forward 5 seconds (Shift + →)" aria-label="Forward 5 seconds">${ICONS.forward5}</button>
            <button type="button" class="icon-btn" id="nextSentenceButton" title="Next sentence (→)" aria-label="Next sentence">${ICONS.nextSentence}</button>
          </div>
          <div class="bar-side right">
            <button type="button" class="icon-btn" id="loopVideoButton" title="Loop video (L)" aria-label="Loop video" aria-pressed="false">${ICONS.loopVideo}</button>
            <button type="button" class="icon-btn" id="loopButton" title="Loop sentence (R)" aria-label="Loop sentence" aria-pressed="false">${ICONS.loop}</button>
            <button type="button" class="icon-btn" id="settingsButton" title="Settings" aria-label="Settings" aria-expanded="false">${ICONS.settings}</button>
          </div>
        </div>
      </footer>
      <div id="settings" role="dialog" aria-label="Settings">
        <div class="settings-head">
          <span>Settings</span>
          <button type="button" class="icon-btn" id="settingsClose" title="Close (Esc)" aria-label="Close settings">${ICONS.close}</button>
        </div>
        <div class="preview">
          <p id="preview-source"></p>
          <p id="preview-translate"></p>
        </div>
        <div class="settings-body">
          ${groups}
          <dl class="shortcuts">
            <dt><kbd>Space</kbd></dt><dd>Play / pause</dd>
            <dt><kbd>←</kbd></dt><dd>Replay sentence (twice: previous)</dd>
            <dt><kbd>→</kbd></dt><dd>Next sentence</dd>
            <dt><kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd></dt><dd>Back / forward 5 seconds</dd>
            <dt><kbd>R</kbd></dt><dd>Loop sentence on / off</dd>
            <dt><kbd>L</kbd></dt><dd>Loop video on / off</dd>
            <dt><kbd>C</kbd></dt><dd>Copy sentence</dd>
            <dt><kbd>Esc</kbd></dt><dd>Close settings</dd>
          </dl>
        </div>
      </div>
    </div>
  `;
}

function pipElement(id) {
  return pipWindowState.window?.document.getElementById(id) || null;
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`;
}

function updateTimeDisplay() {
  const timeElement = pipElement('time');
  const progressFill = pipElement('progress-fill');
  if (!timeElement || !progressFill) {
    return;
  }
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  timeElement.textContent = `${formatTime(video.currentTime)} / ${formatTime(duration)}`;
  progressFill.style.width = duration ? `${Math.min(100, video.currentTime / duration * 100)}%` : '0';
}

// Words of the source caption shown, with their elements, for highlighting the one spoken
const shownWords = { words: [], elements: [], index: null };

// Show the source caption with each word in its own element (words: ranges of caption with start times)
function renderSourceCaption(element, caption, words = []) {
  const doc = element.ownerDocument;
  const nodes = [];
  const elements = [];
  let position = 0;
  words.forEach(word => {
    if (word.from > position) {
      nodes.push(doc.createTextNode(caption.slice(position, word.from)));
    }
    const span = doc.createElement('span');
    span.className = 'word';
    span.textContent = caption.slice(word.from, word.to);
    nodes.push(span);
    elements.push(span);
    position = word.to;
  });
  if (position < caption.length) {
    nodes.push(doc.createTextNode(caption.slice(position)));
  }
  element.replaceChildren(...nodes);
  shownWords.words = words;
  shownWords.elements = elements;
  shownWords.index = null;
  highlightSpokenWord();
}

// Highlight the word of the source caption spoken now: earlier words are spoken, later ones upcoming
function highlightSpokenWord() {
  const { words, elements } = shownWords;
  if (!elements.length) {
    return;
  }
  const index = wordIndexAt(words, video.currentTime);
  if (index === shownWords.index) {
    return;
  }
  shownWords.index = index;
  elements.forEach((element, i) => {
    element.classList.toggle('active', i === index);
    element.classList.toggle('upcoming', i > index);
  });
}

function updateCaption(caption, translateCaption, words = []) {
  const sourceCaptionElement = pipElement('source-caption');
  const translateCaptionElement = pipElement('translate-caption');
  if (!sourceCaptionElement || !translateCaptionElement) {
    return;
  }
  renderSourceCaption(sourceCaptionElement, caption, words);
  translateCaptionElement.innerText = translateCaption;
  pipElement('preview-source').innerText = caption || CAPTION_KINDS.source.sample;
  pipElement('preview-translate').innerText = translateCaption || CAPTION_KINDS.translate.sample;
}

// Message shown in place of captions, e.g. while loading. Empty to hide it.
// With retry, a Retry button after the message calls it.
function setCaptionStatus(text, { loading = false, retry = null } = {}) {
  const status = pipElement('status');
  if (!status) {
    return;
  }
  status.textContent = text;
  status.classList.toggle('loading', loading && !!text);
  if (retry && text) {
    const button = status.ownerDocument.createElement('button');
    button.type = 'button';
    button.className = 'retry-btn';
    button.textContent = 'Retry';
    // Keep keyboard focus on the window, for shortcuts
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', retry, { once: true });
    status.append(' ', button);
  }
}

// Fill the source language list from the loaded caption tracks
function populateSourceLangs() {
  const select = pipElement('source-lang');
  if (!select) {
    return;
  }
  select.replaceChildren(...captionsData.map(track => {
    const option = select.ownerDocument.createElement('option');
    option.value = track.vssId;
    option.text = track.name;
    return option;
  }));
  select.disabled = !captionsData.length;
  if (captionsTrackVssId) {
    select.value = captionsTrackVssId;
  }
}

// Show whether the current sentence is played in a loop
function renderLoopState(looping) {
  pipElement('loopButton')?.setAttribute('aria-pressed', String(looping));
}

// Show whether the whole video is played in a loop
function renderVideoLoopState() {
  pipElement('loopVideoButton')?.setAttribute('aria-pressed', String(videoLoop));
}

// Briefly show a short notice at the top of the PiP window
function showToast(text) {
  const toast = pipElement('toast');
  if (!toast) {
    return;
  }
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 1200);
}

// Copy the sentence currently shown in the PiP window to the clipboard
async function copyCurrentSentence() {
  const text = captionsJson[currentCaptionIndex]?.text?.trim();
  if (!text) {
    showToast('No sentence to copy');
    return;
  }
  const doc = pipWindowState.window?.document;
  try {
    await pipWindowState.window.navigator.clipboard.writeText(text);
  } catch (error) {
    // Fallback when the async clipboard API is not allowed
    const textarea = doc.createElement('textarea');
    textarea.value = text;
    textarea.style.cssText = 'position: fixed; opacity: 0;';
    doc.body.append(textarea);
    textarea.select();
    const copied = doc.execCommand('copy');
    textarea.remove();
    doc.body.focus();
    if (!copied) {
      console.error('Could not copy sentence:', error);
      showToast('Could not copy');
      return;
    }
  }
  showToast('Copied');
}

function showCaptionsLoadResult() {
  populateSourceLangs();
  setCaptionStatus(captionsJson.length ? '' : 'No captions found for this video.', { retry: retryCaptions });
}

async function createContent(pipWindow) {
  const doc = pipWindow.document;
  doc.title = 'YouTube Caption';
  doc.body.innerHTML = pipTemplate();
  const $ = id => doc.getElementById(id);

  // Listeners on the page's video are removed when the Pip window closes
  const listeners = new AbortController();
  pipWindow.addEventListener('pagehide', () => listeners.abort(), { once: true });

  // Keep keyboard focus on the window (for shortcuts) when clicking buttons
  doc.querySelectorAll('button').forEach(button => {
    button.addEventListener('mousedown', event => event.preventDefault());
  });

  // Playback
  const playPauseButton = $('playPauseButton');
  const renderPlayState = () => {
    const label = video.paused ? 'Play (Space)' : 'Pause (Space)';
    playPauseButton.innerHTML = video.paused ? ICONS.play : ICONS.pause;
    playPauseButton.title = label;
    playPauseButton.setAttribute('aria-label', label.replace(' (Space)', ''));
  };
  const togglePlay = () => (video.paused ? video.play() : video.pause());
  renderPlayState();
  video.addEventListener('play', renderPlayState, { signal: listeners.signal });
  video.addEventListener('pause', renderPlayState, { signal: listeners.signal });

  playPauseButton.addEventListener('click', togglePlay);
  $('prevSentenceButton').addEventListener('click', () => seekSentence(-1));
  $('nextSentenceButton').addEventListener('click', () => seekSentence(1));
  $('prev5sButton').addEventListener('click', () => seekBy(-5));
  $('next5sButton').addEventListener('click', () => seekBy(5));
  $('loopButton').addEventListener('click', toggleSentenceLoop);
  renderLoopState(loopSentenceIndex >= 0);
  $('loopVideoButton').addEventListener('click', toggleVideoLoop);
  renderVideoLoopState();

  // Follow the spoken word every frame: timeupdate only fires a few times a second. The Pip window's
  // own frames keep running while the YouTube tab is in the background.
  const followSpokenWord = () => {
    if (listeners.signal.aborted) {
      return;
    }
    highlightSpokenWord();
    pipWindow.requestAnimationFrame(followSpokenWord);
  };
  pipWindow.requestAnimationFrame(followSpokenWord);

  $('progress').addEventListener('click', event => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (Number.isFinite(video.duration) && rect.width) {
      seekTo(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)) * video.duration);
    }
  });
  updateTimeDisplay();

  // Settings panel
  const settings = $('settings');
  const settingsButton = $('settingsButton');
  const setSettingsOpen = open => {
    settings.classList.toggle('open', open);
    settingsButton.setAttribute('aria-expanded', String(open));
    if (!open) {
      doc.body.focus();
    }
  };
  settingsButton.addEventListener('click', () => setSettingsOpen(!settings.classList.contains('open')));
  $('settingsClose').addEventListener('click', () => setSettingsOpen(false));

  // Caption appearance, applied live to the captions and the preview
  const applyColor = (kind, color) => {
    $(`${kind}-caption`).style.color = color;
    $(`preview-${kind}`).style.color = color;
    $(`${kind}-color`).querySelectorAll('.swatch').forEach(swatch => {
      swatch.setAttribute('aria-checked', String(swatch.dataset.color === color));
    });
  };
  const applySize = (kind, size) => {
    $(`${kind}-caption`).style.fontSize = `${size}px`;
    $(`preview-${kind}`).style.fontSize = `${size}px`;
    $(`${kind}-size`).value = size;
    $(`${kind}-size-value`).textContent = `${size}px`;
  };
  const applyShow = (kind, show) => {
    $(`${kind}-caption`).hidden = !show;
    $(`preview-${kind}`).hidden = !show;
    $(`${kind}-show`).checked = show;
    $(`${kind}-group`).classList.toggle('off', !show);
  };

  Object.entries(CAPTION_KINDS).forEach(([kind, defaults]) => {
    applyColor(kind, defaults.color);
    applySize(kind, defaults.size);
    applyShow(kind, true);
    $(`preview-${kind}`).innerText = defaults.sample;

    $(`${kind}-color`).addEventListener('click', event => {
      const color = event.target.closest('.swatch')?.dataset.color;
      if (color) {
        applyColor(kind, color);
        chrome.storage.sync.set({ [`${kind}Color`]: color });
      }
    });
    $(`${kind}-size`).addEventListener('input', event => applySize(kind, Number(event.target.value)));
    $(`${kind}-size`).addEventListener('change', event => {
      chrome.storage.sync.set({ [`${kind}Size`]: event.target.value });
    });
    $(`${kind}-show`).addEventListener('change', event => {
      applyShow(kind, event.target.checked);
      chrome.storage.sync.set({ [`${kind}Show`]: event.target.checked });
    });
  });

  const storageKeys = Object.keys(CAPTION_KINDS).flatMap(kind => [`${kind}Color`, `${kind}Size`, `${kind}Show`]);
  chrome.storage.sync.get([...storageKeys, 'translateLang'], data => {
    Object.keys(CAPTION_KINDS).forEach(kind => {
      // Colors from the old palette (e.g. black) don't fit the dark theme, keep the default for those
      if (CAPTION_COLORS.includes(data[`${kind}Color`])) {
        applyColor(kind, data[`${kind}Color`]);
      }
      const size = Number(data[`${kind}Size`]);
      if (size) {
        applySize(kind, Math.min(CAPTION_SIZE_MAX, Math.max(CAPTION_SIZE_MIN, size)));
      }
      if (typeof data[`${kind}Show`] === 'boolean') {
        applyShow(kind, data[`${kind}Show`]);
      }
    });
    if (data.translateLang) {
      $('translate-lang').value = data.translateLang;
    }
  });

  // Languages
  populateSourceLangs();
  $('source-lang').addEventListener('change', async function () {
    const selectedCaption = captionsData.find(caption => caption.vssId === this.value);
    if (!selectedCaption) {
      return;
    }
    captionsTrackVssId = selectedCaption.vssId;
    setCaptionStatus('Loading captions…', { loading: true });
    try {
      captionsJson = await getCaptionJson(selectedCaption.baseUrl, langFromVssId(selectedCaption.vssId));
    } catch (error) {
      console.error('Error loading captions for this language:', error);
      captionsJson = [];
    }
    setCaptionStatus(captionsJson.length ? '' : 'No captions found for this language.', { retry: retryCaptions });
    // Show the caption at the current time again from the new track
    currentCaptionIndex = -1;
    updateTimeListener();
  });

  $('translate-lang').addEventListener('change', function () {
    chrome.storage.sync.set({ translateLang: this.value });
    // Translate the current caption again into the new language
    currentCaptionIndex = -1;
    updateTimeListener();
  });

  // Keyboard shortcuts
  doc.body.setAttribute('tabindex', '-1');
  doc.body.focus();

  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && settings.classList.contains('open')) {
      event.preventDefault();
      setSettingsOpen(false);
      return;
    }
    // Leave keys to the settings controls
    if (event.target.closest?.('input, select')) {
      return;
    }

    const isSpace = event.code === 'Space' || event.key === ' ';
    const isArrowLeft = event.key === 'ArrowLeft';
    const isArrowRight = event.key === 'ArrowRight';
    const isLetter = letter => event.key.toLowerCase() === letter && !event.ctrlKey && !event.metaKey && !event.altKey;

    if (isLetter('c')) {
      event.preventDefault();
      copyCurrentSentence();
    } else if (isLetter('r')) {
      event.preventDefault();
      toggleSentenceLoop();
    } else if (isLetter('l')) {
      event.preventDefault();
      toggleVideoLoop();
    } else if (isSpace) {
      event.preventDefault();
      togglePlay();
    } else if (isArrowLeft || isArrowRight) {
      event.preventDefault();
      const direction = isArrowLeft ? -1 : 1;
      if (event.shiftKey) {
        seekBy(direction * 5);
      } else {
        seekSentence(direction);
      }
    }
  });
}
