const pipWindowState = {
  windowId: 0,
  tabId: 0,
  icon: '',
  window: null
};

const video = document.querySelector('video');

let currentCaptionIndex = -1;
let captionsData = [];
let captionsJson = [];
// vssId of the caption track shown
let captionsTrackVssId = '';
let poToken = '';
// PO token used by the last caption load, and an id to ignore loads that were superseded
let captionsLoadToken = null;
let captionsLoadId = 0;
let poTokenWaiters = [];
// Index in captionsJson of the sentence played in a loop, or -1 when looping is off
let loopSentenceIndex = -1;
let loopTimer = 0;

// Toggling subtitles makes the player request captions, which lets background.js catch its PO token
function toggleSubtitles() {
  const subtitleButton = document.querySelector('.ytp-subtitles-button-icon');
  subtitleButton?.click();
  subtitleButton?.click();
}

// Resolves with the next PO token found, or the current one after the timeout
function waitForPoToken(timeoutMs = 5000) {
  return new Promise(resolve => {
    const waiter = token => {
      clearTimeout(timer);
      resolve(token);
    };
    const timer = setTimeout(() => {
      poTokenWaiters = poTokenWaiters.filter(w => w !== waiter);
      resolve(poToken);
    }, timeoutMs);
    poTokenWaiters.push(waiter);
  });
}

if (!video) {
  console.error('Video element not found.');
}

function decodeHTMLEntities(text) {
  var doc = new DOMParser().parseFromString(text, "text/html");
  return doc.documentElement.textContent;
}

async function fetchTranslation(caption, translateLang) {
  const baseUrl = `https://translate.googleapis.com/translate_a/t?client=gtx&sl=auto&dt=t&q=${encodeURIComponent(caption)}&tl=${translateLang}`;
  return fetch(baseUrl)
    .then(response => {
      if (!response.ok) {
        throw new Error('Translation request failed.');
      }
      return response.json();
    })
    .then(data => {
      const translate = data[0][0];
      return translate;
    })
    .catch(error => {
      throw error;
    });
}

// Translation requests, keyed by target language and caption text
const translationCache = new Map();

function getTranslation(caption, translateLang) {
  const key = `${translateLang}|${caption}`;
  if (!translationCache.has(key)) {
    const request = fetchTranslation(caption, translateLang).then(decodeHTMLEntities);
    // Don't keep failed requests so they can be retried
    request.catch(() => translationCache.delete(key));
    translationCache.set(key, request);
  }
  return translationCache.get(key);
}

async function updatePopup(captions) {
  if (!pipWindowState.window) {
    return;
  }
  updateTimeDisplay();
  if (!captions.length) {
    return;
  }

  const currentTime = video.currentTime;
  // Keep showing the looped sentence, also in the moment before it jumps back
  const closestIndex = loopSentenceIndex >= 0 ? loopSentenceIndex : captionIndexAt(captions, currentTime);
  if (closestIndex === currentCaptionIndex) {
    return;
  }
  currentCaptionIndex = closestIndex;

  const caption = captions[closestIndex]?.text;
  if (!caption) {
    return;
  }

  const translateLang = pipWindowState.window.document.getElementById('translate-lang').value;
  try {
    const translatedCaption = await getTranslation(caption, translateLang);
    // Skip translations that arrive after the caption (or caption track) already changed
    if (captions === captionsJson && closestIndex === currentCaptionIndex) {
      updateCaption(caption, translatedCaption);
    }
  } catch (error) {
    console.error('Error fetching translation:', error);
  }
}

// Seek from the PiP controls. While looping, the sentence at the new time is looped instead.
function seekTo(time) {
  if (loopSentenceIndex >= 0) {
    setSentenceLoop(Math.max(0, captionIndexAt(captionsJson, time)));
  }
  video.currentTime = time;
}

function seekBy(seconds) {
  seekTo(Math.min(video.duration, Math.max(0, video.currentTime + seconds)));
}

// Jump to the start of the previous (direction < 0) or next (direction > 0) sentence,
// falling back to 5 seconds when captions are not loaded
function seekSentence(direction) {
  if (!captionsJson.length) {
    seekBy(direction * 5);
    return;
  }
  // While looping, move from the looped sentence, even when playback is already near the next one
  const options = loopSentenceIndex >= 0 ? { index: loopSentenceIndex } : {};
  const time = findSentenceSeekTime(captionsJson, video.currentTime, direction, options);
  if (time !== null) {
    seekTo(time);
  }
}

// Loop sentence index of captionsJson, or turn looping off with -1
function setSentenceLoop(index) {
  clearTimeout(loopTimer);
  const changed = index !== loopSentenceIndex;
  loopSentenceIndex = captionsJson[index] ? index : -1;
  renderLoopState(loopSentenceIndex >= 0);
  if (changed) {
    currentCaptionIndex = -1;
    updatePopup(captionsJson);
  }
}

function toggleSentenceLoop() {
  if (loopSentenceIndex >= 0) {
    setSentenceLoop(-1);
    showToast('Loop off');
    return;
  }
  const index = captionIndexAt(captionsJson, video.currentTime);
  if (index < 0) {
    showToast('No sentence to loop');
    return;
  }
  setSentenceLoop(index);
  showToast('Looping sentence');
}

// Jump back to the start of the looped sentence once playback reaches its end.
// timeupdate only fires a few times a second, so the jump near the end is timed precisely with a timer.
function checkSentenceLoop() {
  clearTimeout(loopTimer);
  if (loopSentenceIndex < 0) {
    return;
  }
  const time = video.currentTime;
  const start = sentenceStartTime(captionsJson, loopSentenceIndex);
  const end = Math.min(sentenceEndTime(captionsJson, loopSentenceIndex), video.duration || Infinity);
  const overshoot = 1; // seconds playback may run past the end before a check happens

  if (time < start - SEEK_EPSILON || time > end + overshoot) {
    // Seeked away (e.g. with YouTube's own controls): loop the sentence there instead
    const index = captionIndexAt(captionsJson, time);
    setSentenceLoop(index);
    if (index < 0) {
      showToast('Loop off');
    }
    return;
  }
  if (time >= end - SEEK_EPSILON) {
    video.currentTime = start;
    if (video.ended) {
      video.play();
    }
    return;
  }
  const remaining = (end - time) / (video.playbackRate || 1);
  if (!video.paused && remaining < 0.5) {
    loopTimer = setTimeout(checkSentenceLoop, remaining * 1000);
  }
}

async function updateTimeListener() {
  checkSentenceLoop();
  await updatePopup(captionsJson);
}

async function getCaptionList(youtubeUrl) {
  var CAPTIONABLE_REGEX = /(\[{"baseUrl":.*"trackName":"(.*?)"}\])/;
  return fetch(youtubeUrl)
    .then(response => response.text())
    .then(youtubeHtml => {
      const matchData = youtubeHtml.match(CAPTIONABLE_REGEX);

      if (matchData && matchData.length > 1) {
        return JSON.parse(matchData[1]);
      } else {
        throw new Error("No captions data found.");
      }
    })
    .catch(error => {
      console.error('Error fetching or parsing YouTube HTML:', error);
      throw error;
    });
}

// Download a caption track and merge it into sentences.
// Prefer the json3 format, which has word times for auto-generated captions, falling back to XML.
async function getCaptionJson(baseUrl, lang) {
  try {
    const url = new URL(baseUrl);
    url.searchParams.set('fmt', 'json3');
    const body = await (await fetch(url)).text();
    const chunks = body ? parseJson3Captions(JSON.parse(body)) : [];
    if (chunks.length) {
      return mergeCaptionsIntoSentences(chunks, { lang });
    }
  } catch (error) {
    console.warn('Could not load json3 captions, falling back to XML:', error);
  }

  return fetch(baseUrl)
    .then(response => response.text())
    .then(xmlString => {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(xmlString, 'text/xml');
      const textNodes = xmlDoc.getElementsByTagName('text');

      const captionsJson = [];

      for (let i = 0; i < textNodes.length; i++) {
        const textNode = textNodes[i];
        // Decode before merging so entities like &#39; don't affect sentence detection
        const text = decodeHTMLEntities(textNode.textContent).trim();
        const start = textNode.getAttribute('start');
        const dur = textNode.getAttribute('dur');

        captionsJson.push({ text: text, start: start, dur: dur });
      }

      return mergeCaptionsIntoSentences(captionsJson, { lang });
    })
    .catch(error => {
      console.error('Error fetching XML:', error);
      throw error;
    });
}

// Load the caption tracks of the page. YouTube returns empty captions without a PO token,
// so get one from the player first (always when fresh, e.g. after an empty result).
async function loadCaptionJson(youtubeUrl, { fresh = false } = {}) {
  const loadId = ++captionsLoadId;
  console.log('Loading caption JSON...');

  try {
    if (!poToken || fresh) {
      const tokenFound = waitForPoToken();
      toggleSubtitles();
      await tokenFound;
    }

    const token = poToken;
    // Set before fetching: our own caption request reports this token again
    captionsLoadToken = token;
    const captionList = await getCaptionList(youtubeUrl);
    const tracks = captionList.map(caption => {
      return {
        baseUrl: `${caption['baseUrl']}&pot=${token}&c=WEB`,
        name: caption['name']['simpleText'],
        vssId: caption['vssId']
      };
    });

    const defaultCaption = tracks[1] || tracks[0];
    const captions = defaultCaption
      ? await getCaptionJson(defaultCaption.baseUrl, langFromVssId(defaultCaption.vssId))
      : [];

    // A newer load (new video, new token) started meanwhile
    if (loadId !== captionsLoadId) {
      return;
    }
    captionsData = tracks;
    captionsJson = captions;
    captionsTrackVssId = defaultCaption?.vssId || '';
    currentCaptionIndex = -1;
    setSentenceLoop(-1);
    console.log(`Caption JSON loaded: ${captions.length} sentences.`);
    // Captions may arrive after the PiP window already showed "No captions found" (e.g. a reload with a new PO token)
    if (captions.length) {
      showCaptionsLoadResult();
      updateTimeListener();
    }
  } catch (error) {
    console.error('Error loading captions:', error);
  }
}

// load caption json
let captionsLoading = loadCaptionJson(window.location.href);

// Wait for the latest caption load, also one started while waiting (a superseded load sets no captions)
async function waitForCaptions() {
  let loading;
  do {
    loading = captionsLoading;
    await loading;
  } while (loading !== captionsLoading);
}

async function getStoredUrl() {
  try {
    const result = await chrome.storage.local.get(['lastUrl']);
    return result.lastUrl;
  } catch (error) {
    console.error('Error getting stored URL:', error);
    return null;
  }
}

// Fallback button shown when Chrome refuses to open the Pip window without a fresh user click
function showPipLauncher() {
  if (document.getElementById('yt-caption-pip-launcher')) {
    return;
  }

  const button = document.createElement('button');
  button.id = 'yt-caption-pip-launcher';
  button.textContent = '🎬 Open YouTube Caption';
  Object.assign(button.style, {
    position: 'fixed',
    top: '72px',
    right: '24px',
    zIndex: '10000',
    padding: '10px 16px',
    fontSize: '14px',
    border: 'none',
    borderRadius: '8px',
    background: '#cc0000',
    color: '#fff',
    cursor: 'pointer',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)'
  });
  button.addEventListener('click', () => {
    button.remove();
    togglePictureInPicture();
  });
  document.body.appendChild(button);
}

async function togglePictureInPicture() {
  try {
    const pipWindow = await window.documentPictureInPicture?.requestWindow({
      width: 480,
      height: 270
    });

    if (!pipWindow) {
      console.error("Could not create Picture-in-Picture window");
      return;
    }

    pipWindowState.window = pipWindow;
    pipWindowState.windowId = chrome.windows?.WINDOW_ID_CURRENT || 0;
    pipWindowState.tabId = chrome.tabs?.TAB_ID_NONE || 0;
    pipWindowState.icon = document.querySelector('link[rel="icon"]')?.href || '';

    console.log('Pip window created successfully');

    // Handle window close
    pipWindow.addEventListener('pagehide', (event) => {
      console.log('Pip window closed');
      if (window.documentPictureInPicture.window) {
        window.documentPictureInPicture.window.close();
      }
      // Reset Pip window state
      setSentenceLoop(-1);
      pipWindowState.window = null;
      pipWindowState.windowId = 0;
      pipWindowState.tabId = 0;
      pipWindowState.icon = '';
    });
    setupPipWindowStyles(pipWindow);
    await createContent(pipWindow);
    video.addEventListener('timeupdate', updateTimeListener);

    // Captions may still be loading (e.g. content script was just injected)
    setCaptionStatus('Loading captions…', { loading: true });
    await waitForCaptions();
    if (!captionsJson.length) {
      // Probably loaded without a valid PO token, try again with a fresh one
      captionsLoading = loadCaptionJson(window.location.href, { fresh: true });
      await waitForCaptions();
    }
    showCaptionsLoadResult();
    updateTimeListener();
  } catch (error) {
    if (error.name === 'NotAllowedError') {
      // Requires user activation, ask the user to click inside the page
      console.warn('Pip window requires user activation, showing launcher button.');
      showPipLauncher();
    } else {
      console.error(`Failed to enter Picture-in-Picture mode: ${error.name}: ${error.message}`);
    }
    // Reset Pip window state on error
    pipWindowState.window = null;
    pipWindowState.windowId = 0;
    pipWindowState.tabId = 0;
    pipWindowState.icon = '';
  }
}

// Listen for messages from the background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'openPip') {
    togglePictureInPicture();
    sendResponse({ received: true });
  } else if (request.type === "POT_FOUND" && request.poToken) {
    poToken = request.poToken;
    const waiters = poTokenWaiters;
    poTokenWaiters = [];
    waiters.forEach(resolve => resolve(poToken));

    // Captions came back empty with another token: reload them with this one
    if (!captionsJson.length && captionsLoadToken !== null && captionsLoadToken !== poToken) {
      captionsLoading = loadCaptionJson(window.location.href);
    }
  }
  // return true; // Keep the message channel open for the async response
});

document.addEventListener('yt-page-data-updated', async () => {
  // console.log(window.ytInitialPlayerResponse);
  // console.log('Page updated');
  // Pip window may not be open (or already closed) when navigating
  updateCaption('', '');
  setCaptionStatus('Loading captions…', { loading: true });
  currentCaptionIndex = -1;
  captionsData = [];
  captionsJson = [];
  setSentenceLoop(-1);
  translationCache.clear();
  captionsLoadToken = null;
  captionsLoading = loadCaptionJson(window.location.href, { fresh: true });
  await waitForCaptions();
  showCaptionsLoadResult();
});
