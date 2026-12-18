// Pure caption helpers shared by content.js (loaded before it as a content script) and the Node tests

// Common abbreviations that end with a period but don't end a sentence
const ABBREVIATION_REGEX = /(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Mt|vs|e\.g|i\.e|U\.S|U\.K|a\.m|p\.m)\.$/i;
// Scripts written without spaces between words
const NO_SPACE_SCRIPT_REGEX = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}　-〿＀-￯]/u;

// ">>" (or ">>>") marks a change of speaker in YouTube captions
const SPEAKER_CHANGE_REGEX = />{2,}/g;

// Limits to avoid merging forever on captions without punctuation (e.g. auto-generated)
const MAX_SENTENCE_LENGTH = 200;
const MAX_CAPTION_GAP = 2; // seconds

// Join two caption texts, without a space for scripts like Chinese/Japanese
function joinCaptionText(left, right) {
  if (!left) return right;
  if (!right) return left;
  const noSpace = NO_SPACE_SCRIPT_REGEX.test(left.slice(-1)) || NO_SPACE_SCRIPT_REGEX.test(right[0]);
  return noSpace ? left + right : `${left} ${right}`;
}

// Split text at speaker change markers, returning the character range of each part
function splitOnSpeakerChange(text) {
  const parts = [];
  let from = 0;
  let speakerChange = false;
  for (const match of text.matchAll(SPEAKER_CHANGE_REGEX)) {
    parts.push({ from, to: match.index, speakerChange });
    from = match.index + match[0].length;
    speakerChange = true;
  }
  parts.push({ from, to: text.length, speakerChange });
  return parts;
}

// Character offsets where a new sentence starts in the text
function findSentenceStarts(text, lang) {
  const starts = new Set();

  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    let segmenter;
    try {
      segmenter = new Intl.Segmenter(lang || undefined, { granularity: 'sentence' });
    } catch (error) {
      segmenter = new Intl.Segmenter(undefined, { granularity: 'sentence' });
    }

    let previous = '';
    for (const { segment, index } of segmenter.segment(text)) {
      // Don't break after abbreviations like "Mr." or "e.g."
      if (index > 0 && !ABBREVIATION_REGEX.test(previous.trimEnd())) {
        starts.add(index);
      }
      previous = ABBREVIATION_REGEX.test(previous.trimEnd()) ? previous + segment : segment;
    }
  } else {
    // Fallback: break after sentence ending punctuation (optionally closing quotes/brackets)
    const regex = /[.!?…。！？]["'”’)\]」』]*\s*/gu;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const end = match.index + match[0].length;
      if (end < text.length && !ABBREVIATION_REGEX.test(text.slice(0, match.index + 1))) {
        starts.add(end);
      }
    }
  }

  return starts;
}

// Caption chunks from YouTube's json3 caption format. Auto-generated captions have a time for each word
// (tOffsetMs), which gives exact sentence starts: each timed word becomes its own chunk.
// Events without word times become one chunk per event.
function parseJson3Captions(data) {
  const chunks = [];
  (data?.events || []).forEach(event => {
    const segs = (event.segs || []).filter(seg => seg.utf8 && seg.utf8.trim());
    if (!segs.length) {
      return;
    }

    const eventStart = Number(event.tStartMs) || 0;
    const eventEnd = eventStart + (Number(event.dDurationMs) || 0);
    const hasWordTimes = segs.slice(1).some(seg => seg.tOffsetMs !== undefined);

    if (!hasWordTimes) {
      const text = event.segs.map(seg => seg.utf8 || '').join('');
      chunks.push({ text, start: eventStart / 1000, dur: Math.max(0, eventEnd - eventStart) / 1000 });
      return;
    }

    segs.forEach((seg, i) => {
      const start = eventStart + (Number(seg.tOffsetMs) || 0);
      const next = segs[i + 1];
      const end = next ? eventStart + (Number(next.tOffsetMs) || 0) : eventEnd;
      chunks.push({ text: seg.utf8, start: start / 1000, dur: Math.max(0, end - start) / 1000 });
    });
  });
  return chunks;
}

// Merge caption chunks into full sentences so each one is translated as a whole.
// A chunk containing the end of one sentence and the start of the next is split,
// with timings interpolated by character position.
function mergeCaptionsIntoSentences(captions, options = {}) {
  const {
    lang,
    maxLength = MAX_SENTENCE_LENGTH,
    maxGap = MAX_CAPTION_GAP
  } = options;

  const parsed = captions.map(caption => ({
    rawText: String(caption.text ?? '').replace(/\s+/g, ' '),
    start: parseFloat(caption.start) || 0,
    duration: parseFloat(caption.dur) || 0
  }));

  // A caption shown until after the next one starts (e.g. auto-generated captions, shown two lines
  // at a time) is spoken only until then: limit its duration so timings interpolated inside it are not late
  let nextStart = Infinity;
  for (let i = parsed.length - 1; i >= 0; i--) {
    const caption = parsed[i];
    if (!caption.rawText.trim()) {
      continue;
    }
    if (nextStart > caption.start) {
      caption.duration = Math.min(caption.duration, nextStart - caption.start);
    }
    nextStart = Math.min(nextStart, caption.start);
  }

  // Normalize chunks and build the full transcript with each chunk's offset.
  // Chunks are split at speaker change markers, which are dropped and always start a new sentence.
  const chunks = [];
  let text = '';
  let pendingSpeakerChange = false;
  parsed.forEach(({ rawText, start, duration }) => {
    // Markers (and the spaces around them) are not spoken: interpolate timings over the text without them,
    // so a part after a marker (e.g. ">> Yes," with word times) starts when its first word starts
    const parts = splitOnSpeakerChange(rawText)
      .map(part => ({ ...part, text: rawText.slice(part.from, part.to).trim() }));
    let spokenText = '';
    parts.forEach(part => {
      if (part.text) {
        spokenText = joinCaptionText(spokenText, part.text);
        part.spokenFrom = spokenText.length - part.text.length;
      }
    });
    const spokenLength = spokenText.length;

    parts.forEach(part => {
      pendingSpeakerChange = pendingSpeakerChange || part.speakerChange;
      const chunkText = part.text;
      if (!chunkText) {
        return;
      }

      const joined = joinCaptionText(text, chunkText);
      const offset = joined.length - chunkText.length;
      text = joined;
      chunks.push({
        text: chunkText,
        start: start + duration * part.spokenFrom / spokenLength,
        end: start + duration * (part.spokenFrom + chunkText.length) / spokenLength,
        // Interpolated inside the caption, not given by it
        estimatedStart: part.spokenFrom > 0,
        offset,
        speakerChange: pendingSpeakerChange
      });
      pendingSpeakerChange = false;
    });
  });

  if (!chunks.length) {
    return [];
  }

  // Split chunks into pieces at sentence boundaries
  const sentenceStarts = findSentenceStarts(text, lang);
  const pieces = [];
  chunks.forEach(chunk => {
    const cuts = [0];
    for (let i = 1; i < chunk.text.length; i++) {
      if (sentenceStarts.has(chunk.offset + i)) {
        cuts.push(i);
      }
    }
    cuts.push(chunk.text.length);

    const duration = chunk.end - chunk.start;
    for (let i = 0; i < cuts.length - 1; i++) {
      const pieceText = chunk.text.slice(cuts[i], cuts[i + 1]).trim();
      if (!pieceText) {
        continue;
      }
      pieces.push({
        text: pieceText,
        start: chunk.start + duration * cuts[i] / chunk.text.length,
        end: chunk.start + duration * cuts[i + 1] / chunk.text.length,
        estimatedStart: cuts[i] > 0 || chunk.estimatedStart,
        startsSentence: sentenceStarts.has(chunk.offset + cuts[i]) || (i === 0 && chunk.speakerChange)
      });
    }
  });

  // Group pieces into sentences, also breaking on long pauses and overly long text
  const sentences = [];
  let current = null;

  const flush = () => {
    if (current) {
      const sentence = {
        text: current.text,
        start: current.start.toFixed(3),
        dur: (current.end - current.start).toFixed(3)
      };
      // The start was interpolated by character position (no word time), so it may be off
      if (current.estimatedStart) {
        sentence.estimatedStart = true;
      }
      sentence.words = current.words;
      sentences.push(sentence);
      current = null;
    }
  };

  pieces.forEach(piece => {
    if (current) {
      const tooLong = joinCaptionText(current.text, piece.text).length > maxLength;
      const longPause = piece.start - current.end > maxGap;
      if (piece.startsSentence || tooLong || longPause) {
        flush();
      }
    }

    if (current) {
      current.text = joinCaptionText(current.text, piece.text);
      current.end = Math.max(current.end, piece.end);
    } else {
      current = { text: piece.text, start: piece.start, end: piece.end, estimatedStart: piece.estimatedStart, words: [] };
    }

    // Words of the piece, for highlighting them as they are spoken. A piece is one word when captions
    // have word times; otherwise word starts are interpolated by character position.
    const offset = current.text.length - piece.text.length;
    const duration = piece.end - piece.start;
    for (const match of piece.text.matchAll(/\S+/g)) {
      current.words.push({
        from: offset + match.index,
        to: offset + match.index + match[0].length,
        start: Number((piece.start + duration * match.index / piece.text.length).toFixed(3))
      });
    }
  });

  flush();
  return sentences;
}

// Index of the last caption starting at or before targetTime, or -1 if none
function binarySearch(captions, targetTime) {
  let low = 0;
  let high = captions.length - 1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (parseFloat(captions[mid].start) <= targetTime) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return high;
}

// Small margin for seek precision: the video may report a time slightly before the one it was set to
const SEEK_EPSILON = 0.05; // seconds
// Sentence jumps land this long before the caption start, so its first word is heard in full.
// Captions are also shown this early, so the caption matches the sentence being jumped to.
// Kept short: in quick dialogue the previous sentence's last word is often still being spoken just before.
const SENTENCE_LEAD = 0.15; // seconds
// Lead for sentences whose start was interpolated by character position, which can be a few tenths late
const ESTIMATED_SENTENCE_LEAD = 0.4; // seconds
// Going back replays the current sentence once playback is this far past its start. Before that
// (its caption is shown slightly early) it goes to the previous sentence, the one just heard.
const REPLAY_AFTER = 0.1; // seconds
// Going back again within this long of a sentence jump goes to the previous sentence instead of
// replaying the one jumped to, so repeated presses keep going back
const RESTART_THRESHOLD = 0.5; // seconds
// A looped sentence keeps playing this long after its caption ends, so its last word is not cut off
const LOOP_TAIL = 0.25; // seconds

// Lead of a caption: options.lead when given, otherwise longer for an interpolated start
function leadOf(caption, options = {}) {
  if (options.lead !== undefined) {
    return options.lead;
  }
  return caption.estimatedStart ? ESTIMATED_SENTENCE_LEAD : SENTENCE_LEAD;
}

// Time caption index is shown from: its start, its lead earlier
function captionShowTime(captions, index, options = {}) {
  return (parseFloat(captions[index].start) || 0) - leadOf(captions[index], options);
}

// Index of the caption shown at currentTime, tolerant of seek precision
function captionIndexAt(captions, currentTime, options = {}) {
  const time = currentTime + SEEK_EPSILON;
  const maxLead = options.lead !== undefined ? options.lead : Math.max(SENTENCE_LEAD, ESTIMATED_SENTENCE_LEAD);
  let index = binarySearch(captions, time + maxLead);
  while (index >= 0 && captionShowTime(captions, index, options) > time) {
    index--;
  }
  return index;
}

// Time the caption shown changes next after currentTime, or null if it doesn't
function nextCaptionChangeTime(captions, currentTime, options = {}) {
  for (let next = captionIndexAt(captions, currentTime, options) + 1; next < captions.length; next++) {
    const time = captionShowTime(captions, next, options) - SEEK_EPSILON;
    if (time > currentTime) {
      return time;
    }
  }
  return null;
}

// Time to seek to for the previous (direction < 0) or next (direction > 0) sentence, or null if there is none.
// Going back replays the current sentence from its start once playback is replayAfter seconds into it,
// otherwise (or within restartThreshold seconds after a jump to options.jumpTime) it goes to the previous one.
// Sentence starts are moved their lead earlier. options.index sets the current sentence
// (e.g. one played in a loop) instead of the one at currentTime.
function findSentenceSeekTime(captions, currentTime, direction, options = {}) {
  const { restartThreshold = RESTART_THRESHOLD, replayAfter = REPLAY_AFTER, jumpTime } = options;
  if (!captions.length) {
    return null;
  }

  const startOf = i => parseFloat(captions[i].start) || 0;
  const seekTimeOf = i => Math.max(0, captionShowTime(captions, i, options));
  const index = options.index ?? captionIndexAt(captions, currentTime, options);

  if (direction < 0) {
    if (index < 0) {
      return 0;
    }
    const sinceJump = jumpTime === undefined ? Infinity : currentTime - jumpTime;
    const justJumped = sinceJump > -SEEK_EPSILON && sinceJump <= restartThreshold;
    if (!justJumped && currentTime - startOf(index) > replayAfter) {
      return seekTimeOf(index);
    }
    // Skip sentences starting at (almost) the same time, which would not move the video
    let previous = index - 1;
    while (previous >= 0 && startOf(previous) > startOf(index) - SEEK_EPSILON) {
      previous--;
    }
    return seekTimeOf(previous >= 0 ? previous : index);
  }

  // Skip sentences starting before the current point, which would not move forward
  const skip = options.index === undefined
    ? i => seekTimeOf(i) <= currentTime + SEEK_EPSILON
    : i => startOf(i) <= startOf(index) + SEEK_EPSILON;
  let next = index + 1;
  while (next < captions.length && skip(next)) {
    next++;
  }
  return next < captions.length ? seekTimeOf(next) : null;
}

// Time to seek to for replaying sentence index: its start, its lead earlier
function sentenceStartTime(captions, index, options = {}) {
  return Math.max(0, captionShowTime(captions, index, options));
}

// Time sentence index ends, for looping it: the end of its caption plus tail seconds,
// but never past the start of the next sentence. Infinity when it has no duration and is the last one.
function sentenceEndTime(captions, index, options = {}) {
  const { tail = LOOP_TAIL } = options;
  const startOf = i => parseFloat(captions[i].start) || 0;
  const start = startOf(index);
  const duration = parseFloat(captions[index].dur);
  let end = duration > 0 ? start + duration + tail : Infinity;
  for (let next = index + 1; next < captions.length; next++) {
    if (startOf(next) > start + SEEK_EPSILON) {
      end = Math.min(end, startOf(next));
      break;
    }
  }
  return end;
}

// Index of the word of a sentence spoken at time: the last one started, or -1 before the first
function wordIndexAt(words, time) {
  return binarySearch(words || [], time);
}

// Caption language code from a YouTube vssId, e.g. ".en" or "a.en" (auto-generated) -> "en"
function langFromVssId(vssId) {
  return String(vssId || '').replace(/^a?\./, '') || undefined;
}

// Caption tracks listed in a watch page's HTML (in its player response), or [] when it lists none.
// Takes the JSON array after "captionTracks" by matching brackets, so it works whatever fields the tracks have.
function extractCaptionTracks(html) {
  const key = '"captionTracks":';
  const keyAt = html.indexOf(key);
  if (keyAt < 0) {
    return [];
  }
  const start = keyAt + key.length;
  if (html[start] !== '[') {
    return [];
  }
  let depth = 0;
  let inString = false;
  for (let i = start; i < html.length; i++) {
    const char = html[i];
    if (inString) {
      if (char === '\\') {
        i++;
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
    } else if (char === '[' || char === '{') {
      depth++;
    } else if (char === ']' || char === '}') {
      depth--;
      if (depth === 0) {
        return JSON.parse(html.slice(start, i + 1));
      }
    }
  }
  return [];
}

// Display name of a caption track: YouTube gives it as simpleText or as text runs
function captionTrackName(track) {
  const name = track?.name;
  return name?.simpleText ?? name?.runs?.map(run => run.text).join('') ?? track?.languageCode ?? '';
}

// PO tokens seen for each video. add() tells whether a token is new: tokens of requests already seen come back
// again (getPoToken rescans every caption request, and the extension's own requests carry the token they used),
// and reacting to those again would reload the captions over and over.
function createPoTokenStore() {
  const latest = new Map();
  const seen = new Set();
  return {
    add(videoId, token) {
      const key = `${videoId}|${token}`;
      if (!videoId || !token || seen.has(key)) {
        return false;
      }
      seen.add(key);
      latest.set(videoId, token);
      return true;
    },
    // The newest token seen for videoId
    get(videoId) {
      return latest.get(videoId);
    }
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    joinCaptionText,
    findSentenceStarts,
    parseJson3Captions,
    mergeCaptionsIntoSentences,
    binarySearch,
    captionIndexAt,
    nextCaptionChangeTime,
    findSentenceSeekTime,
    sentenceStartTime,
    sentenceEndTime,
    wordIndexAt,
    langFromVssId,
    extractCaptionTracks,
    captionTrackName,
    createPoTokenStore
  };
}
