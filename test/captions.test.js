const test = require('node:test');
const assert = require('node:assert/strict');
const {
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
} = require('../captions.js');

const chunk = (text, start, dur) => ({ text, start: String(start), dur: String(dur) });
const texts = sentences => sentences.map(sentence => sentence.text);
const withoutWords = sentences => sentences.map(({ words, ...sentence }) => sentence);
// Each word of a sentence with its start time
const wordTimes = sentence => sentence.words.map(word => [sentence.text.slice(word.from, word.to), word.start]);

test('joinCaptionText', async (t) => {
  await t.test('joins latin text with a space', () => {
    assert.equal(joinCaptionText('Hello', 'world'), 'Hello world');
  });

  await t.test('joins Chinese and Japanese text without a space', () => {
    assert.equal(joinCaptionText('你好', '世界。'), '你好世界。');
    assert.equal(joinCaptionText('こんにちは', 'カタカナ'), 'こんにちはカタカナ');
    assert.equal(joinCaptionText('今日は。', 'OK'), '今日は。OK');
  });

  await t.test('keeps spaces for Korean, which separates words', () => {
    assert.equal(joinCaptionText('안녕하세요', '여러분'), '안녕하세요 여러분');
  });

  await t.test('handles empty sides', () => {
    assert.equal(joinCaptionText('', 'a'), 'a');
    assert.equal(joinCaptionText('a', ''), 'a');
  });
});

test('findSentenceStarts', async (t) => {
  await t.test('finds the start of each sentence', () => {
    assert.deepEqual([...findSentenceStarts('One. Two? Three!')], [5, 10]);
  });

  await t.test('does not break after abbreviations', () => {
    assert.deepEqual([...findSentenceStarts('Hello Mr. Smith. How are you?')], [17]);
    assert.deepEqual([...findSentenceStarts('Ask Dr. Who and Prof. X. Then go.')], [25]);
  });

  await t.test('does not break on decimals or an ellipsis followed by lowercase', () => {
    assert.deepEqual([...findSentenceStarts('It costs 3.5 dollars.')], []);
    assert.deepEqual([...findSentenceStarts('I am fine... thanks')], []);
  });
});

test('mergeCaptionsIntoSentences', async (t) => {
  await t.test('returns an empty list for no captions', () => {
    assert.deepEqual(mergeCaptionsIntoSentences([]), []);
    assert.deepEqual(mergeCaptionsIntoSentences([chunk('  ', 0, 1), chunk('\n', 1, 1)]), []);
  });

  await t.test('merges chunks into one sentence spanning their time range', () => {
    const result = mergeCaptionsIntoSentences([
      chunk('Hello everyone, today', 0.5, 2),
      chunk('we will talk about\nJavaScript.', 2.5, 2.5),
      chunk('Is it hard?', 5, 1.5)
    ]);

    assert.deepEqual(withoutWords(result), [
      { text: 'Hello everyone, today we will talk about JavaScript.', start: '0.500', dur: '4.500' },
      { text: 'Is it hard?', start: '5.000', dur: '1.500' }
    ]);
  });

  await t.test('splits a chunk that holds the end of one sentence and the start of the next', () => {
    const result = mergeCaptionsIntoSentences([
      chunk('so that part is', 0, 2),
      chunk('done. Next we', 2, 2.6),
      chunk('look at tests.', 4.6, 2)
    ]);

    assert.deepEqual(texts(result), ['so that part is done.', 'Next we look at tests.']);
    // "Next we" starts 6 of 13 characters into the chunk starting at 2s and lasting 2.6s
    assert.deepEqual(result.map(({ start, dur }) => [start, dur]), [['0.000', '3.200'], ['3.200', '3.400']]);
  });

  await t.test('keeps abbreviations, decimals and quotes inside the sentence', () => {
    const result = mergeCaptionsIntoSentences([
      chunk('Mr.', 0, 0.5),
      chunk('Smith paid 3.5 dollars', 0.5, 2),
      chunk('and said "thank you."', 2.5, 2),
      chunk('Then he left.', 4.5, 1)
    ]);

    assert.deepEqual(texts(result), [
      'Mr. Smith paid 3.5 dollars and said "thank you."',
      'Then he left.'
    ]);
  });

  await t.test('merges Chinese chunks without spaces and splits at full stops', () => {
    const result = mergeCaptionsIntoSentences([
      chunk('你好', 0, 1),
      chunk('世界。今天', 1, 1),
      chunk('天气很好！', 2, 1)
    ], { lang: 'zh' });

    assert.deepEqual(texts(result), ['你好世界。', '今天天气很好！']);
  });

  await t.test('starts a new sentence after a long pause even without punctuation', () => {
    const result = mergeCaptionsIntoSentences([
      chunk('first part', 0, 1),
      chunk('still first', 1.5, 1),
      chunk('after a pause', 6, 1)
    ]);

    assert.deepEqual(texts(result), ['first part still first', 'after a pause']);
  });

  await t.test('caps sentence length for captions without punctuation', () => {
    const captions = Array.from({ length: 30 }, (_, i) => chunk(`auto generated words ${i}`, i * 2, 2));
    const result = mergeCaptionsIntoSentences(captions, { maxLength: 80 });

    assert.ok(result.length > 1);
    result.forEach(sentence => assert.ok(sentence.text.length <= 80, sentence.text));
    // No text is lost or duplicated
    assert.equal(result.map(s => s.text).join(' '), captions.map(c => c.text).join(' '));
  });

  await t.test('keeps a single chunk that is longer than the cap', () => {
    const long = 'word '.repeat(60).trim();
    const result = mergeCaptionsIntoSentences([chunk(long, 0, 10), chunk('next', 10, 1)], { maxLength: 50 });

    assert.deepEqual(texts(result), [long, 'next']);
  });

  await t.test('treats a missing duration as zero', () => {
    const result = mergeCaptionsIntoSentences([{ text: 'No duration.', start: '3' }]);

    assert.deepEqual(withoutWords(result), [{ text: 'No duration.', start: '3.000', dur: '0.000' }]);
  });

  await t.test('returns sentences in order without overlapping times', () => {
    const result = mergeCaptionsIntoSentences([
      chunk('One. Two', 0, 2),
      chunk('three. Four', 2, 2),
      chunk('five six.', 4, 2)
    ]);

    assert.deepEqual(texts(result), ['One.', 'Two three.', 'Four five six.']);
    for (let i = 1; i < result.length; i++) {
      const previousEnd = parseFloat(result[i - 1].start) + parseFloat(result[i - 1].dur);
      assert.ok(parseFloat(result[i].start) >= previousEnd - 1e-9);
    }
  });

  await t.test('starts a new sentence at speaker changes and drops the ">>" markers', () => {
    const result = mergeCaptionsIntoSentences([
      chunk(">> We know you're working late", 0, 2),
      chunk("and you don't like takeouts.", 2, 2),
      chunk('>> home-cooked definition: made at home,', 4, 2),
      chunk('not from a restaurant', 6, 2),
      chunk('>> Nothing like a home-cooked meal, honey.', 8, 2)
    ]);

    assert.deepEqual(texts(result), [
      "We know you're working late and you don't like takeouts.",
      'home-cooked definition: made at home, not from a restaurant',
      'Nothing like a home-cooked meal, honey.'
    ]);
  });

  await t.test('splits at a speaker change in the middle of a chunk', () => {
    const result = mergeCaptionsIntoSentences([
      chunk('Hi there >> hello', 0, 1.7),
      chunk('back.', 1.7, 1)
    ]);

    assert.deepEqual(texts(result), ['Hi there', 'hello back.']);
    // The marker takes no time: the second part starts 9 of the 14 spoken characters ("Hi there hello") in
    assert.equal(result[1].start, '1.093');
  });

  await t.test('a part after a speaker change marker starts with the chunk, e.g. a timed word', () => {
    // Auto-generated captions: ">> Yes," is the first timed word of a new speaker
    const result = mergeCaptionsIntoSentences([
      chunk('live alone.', 46.56, 1.64),
      chunk('>> Yes,', 48.2, 1.12),
      chunk('and?', 49.32, 1.32)
    ]);

    assert.deepEqual(texts(result), ['live alone.', 'Yes, and?']);
    assert.equal(result[1].start, '48.200');
    assert.equal(result[0].dur, '1.640');
  });

  await t.test('marks sentences whose start was interpolated inside a caption', () => {
    const result = mergeCaptionsIntoSentences([
      chunk('First one. Second', 0, 2),
      chunk('one. Third one.', 2, 2),
      chunk('Hi there >> hello.', 4, 1.8)
    ]);

    assert.deepEqual(texts(result), ['First one.', 'Second one.', 'Third one.', 'Hi there', 'hello.']);
    assert.deepEqual(result.map(sentence => Boolean(sentence.estimatedStart)), [false, true, true, false, true]);
  });

  await t.test('does not mark sentences starting with a caption', () => {
    const result = mergeCaptionsIntoSentences([chunk('>> One.', 0, 1), chunk('Two.', 1, 1)]);
    assert.ok(result.every(sentence => !sentence.estimatedStart));
  });

  await t.test('gives each word its own time from word-timed captions', () => {
    const result = mergeCaptionsIntoSentences(parseJson3Captions({
      events: [{
        tStartMs: 1000,
        dDurationMs: 3000,
        segs: [{ utf8: '>> Hello' }, { utf8: ' world.', tOffsetMs: 400 }, { utf8: ' Next', tOffsetMs: 1500 }, { utf8: ' one.', tOffsetMs: 1800 }]
      }]
    }));

    assert.deepEqual(result.map(wordTimes), [
      [['Hello', 1], ['world.', 1.4]],
      [['Next', 2.5], ['one.', 2.8]]
    ]);
  });

  await t.test('interpolates word times inside captions without word times', () => {
    const result = mergeCaptionsIntoSentences([
      chunk('one two', 0, 1.4),
      chunk('three. Four five.', 1.4, 1.7)
    ]);

    assert.deepEqual(result.map(wordTimes), [
      [['one', 0], ['two', 0.8], ['three.', 1.4]],
      [['Four', 2.1], ['five.', 2.6]]
    ]);
  });

  await t.test('word ranges cover the sentence text in Chinese and Japanese', () => {
    const result = mergeCaptionsIntoSentences([chunk('你好', 0, 1), chunk('世界。', 1, 1)], { lang: 'zh' });
    assert.deepEqual(result.map(wordTimes), [[['你好', 0], ['世界。', 1]]]);
  });

  await t.test('interpolates around a speaker change without a space in Chinese and Japanese', () => {
    const result = mergeCaptionsIntoSentences([chunk('你好>>世界', 0, 1)], { lang: 'zh' });
    assert.deepEqual(texts(result), ['你好', '世界']);
    // "你好世界": the second part starts 2 of 4 characters in
    assert.equal(result[1].start, '0.500');
  });

  await t.test('applies a speaker change marker alone in a chunk to the next chunk', () => {
    const result = mergeCaptionsIntoSentences([
      chunk('first speaker talking', 0, 1),
      chunk('>>', 1, 0.5),
      chunk('>>> second speaker', 1.5, 1)
    ]);

    assert.deepEqual(texts(result), ['first speaker talking', 'second speaker']);
  });

  await t.test('limits a caption that overlaps the next one to when the next one starts', () => {
    // Auto-generated captions stay on screen while the next line is spoken
    const result = mergeCaptionsIntoSentences([
      chunk('so that part is done.', 0, 4),
      chunk('Next we look', 2, 4),
      chunk('at tests.', 4, 2)
    ]);
    assert.deepEqual(texts(result), ['so that part is done.', 'Next we look at tests.']);
    assert.deepEqual(result.map(({ start, dur }) => [start, dur]), [['0.000', '2.000'], ['2.000', '4.000']]);
  });

  await t.test('interpolates a sentence start inside an overlapping caption from its spoken part', () => {
    // "Next" starts 14 of 26 characters in: interpolated over the 2s before the next caption (1.077s),
    // not over the 6s the caption is shown (3.231s)
    const result = mergeCaptionsIntoSentences([
      chunk('That is done. Next we look', 0, 6),
      chunk('at tests.', 2, 2)
    ]);
    assert.deepEqual(texts(result), ['That is done.', 'Next we look at tests.']);
    assert.equal(result[1].start, '1.077');
  });

  await t.test('falls back to punctuation rules without Intl.Segmenter', (t) => {
    const segmenter = Intl.Segmenter;
    Intl.Segmenter = undefined;
    t.after(() => { Intl.Segmenter = segmenter; });

    const result = mergeCaptionsIntoSentences([
      chunk('Hello Mr. Smith.', 0, 2),
      chunk('Done. Next', 2, 2),
      chunk('one.', 4, 1)
    ]);

    assert.deepEqual(texts(result), ['Hello Mr. Smith.', 'Done.', 'Next one.']);
  });
});

test('parseJson3Captions', async (t) => {
  await t.test('returns no chunks for missing or empty data', () => {
    assert.deepEqual(parseJson3Captions(undefined), []);
    assert.deepEqual(parseJson3Captions({}), []);
    assert.deepEqual(parseJson3Captions({ events: [{ tStartMs: 0, dDurationMs: 1000 }] }), []);
  });

  await t.test('makes one chunk per timed word of auto-generated captions', () => {
    const chunks = parseJson3Captions({
      events: [
        { tStartMs: 0, dDurationMs: 5000, id: 1, wpWinPosId: 1, wsWinStyleId: 1 },
        {
          tStartMs: 1000, dDurationMs: 4000, wWinId: 1,
          segs: [{ utf8: 'so', acAsrConf: 0 }, { utf8: ' done.', tOffsetMs: 400 }, { utf8: ' Next', tOffsetMs: 1500 }]
        },
        { tStartMs: 2900, dDurationMs: 2100, wWinId: 1, aAppend: 1, segs: [{ utf8: '\n' }] },
        { tStartMs: 3000, dDurationMs: 3000, wWinId: 1, segs: [{ utf8: 'we' }, { utf8: ' go.', tOffsetMs: 300 }] }
      ]
    });

    assert.deepEqual(chunks.map(c => [c.text, c.start, c.dur]), [
      ['so', 1, 0.4],
      [' done.', 1.4, 1.1],
      [' Next', 2.5, 2.5],
      ['we', 3, 0.3],
      [' go.', 3.3, 2.7]
    ]);
  });

  await t.test('makes one chunk per event without word times', () => {
    const chunks = parseJson3Captions({
      events: [
        { tStartMs: 500, dDurationMs: 2000, segs: [{ utf8: 'Hello\nthere, ' }, { utf8: 'friend.' }] },
        { tStartMs: 3000, dDurationMs: 1000, segs: [{ utf8: 'Bye.' }] }
      ]
    });

    assert.deepEqual(chunks, [
      { text: 'Hello\nthere, friend.', start: 0.5, dur: 2 },
      { text: 'Bye.', start: 3, dur: 1 }
    ]);
  });

  await t.test('gives a sentence starting mid-line the exact time of its first word', () => {
    const chunks = parseJson3Captions({
      events: [
        { tStartMs: 1000, dDurationMs: 6000, segs: [{ utf8: 'that is' }, { utf8: ' done.', tOffsetMs: 300 }, { utf8: ' Next', tOffsetMs: 2700 }, { utf8: ' we', tOffsetMs: 2900 }] },
        { tStartMs: 4200, dDurationMs: 3000, segs: [{ utf8: 'look' }, { utf8: ' at it.', tOffsetMs: 200 }] }
      ]
    });
    const result = mergeCaptionsIntoSentences(chunks);

    assert.deepEqual(texts(result), ['that is done.', 'Next we look at it.']);
    assert.equal(result[1].start, '3.700');
  });
});

test('binarySearch', async (t) => {
  const captions = [{ start: '0.5' }, { start: '2' }, { start: '4' }, { start: '6' }];

  await t.test('returns -1 for no captions or a time before the first one', () => {
    assert.equal(binarySearch([], 1), -1);
    assert.equal(binarySearch(captions, 0.2), -1);
  });

  await t.test('returns the caption starting exactly at the time', () => {
    assert.equal(binarySearch(captions, 2), 1);
  });

  await t.test('returns the last caption starting before the time', () => {
    assert.equal(binarySearch(captions, 3), 1);
    assert.equal(binarySearch(captions, 5.9), 2);
  });

  await t.test('returns the last caption after it starts', () => {
    assert.equal(binarySearch(captions, 7), 3);
    assert.equal(binarySearch([{ start: '0' }, { start: '2' }], 2.5), 1);
  });
});

test('captionIndexAt', async (t) => {
  const captions = [{ start: '0' }, { start: '3.2' }];

  await t.test('tolerates a video time just before the caption start', () => {
    assert.equal(captionIndexAt(captions, 3.19999, { lead: 0 }), 1);
    assert.equal(captionIndexAt(captions, 3.0, { lead: 0 }), 0);
  });

  await t.test('shows a caption from the lead time before it starts', () => {
    assert.equal(captionIndexAt(captions, 3.05), 1);
    assert.equal(captionIndexAt(captions, 2.9), 0);
  });

  await t.test('shows a caption with an interpolated start earlier', () => {
    const estimated = [{ start: '0' }, { start: '3.2', estimatedStart: true }];
    assert.equal(captionIndexAt(estimated, 2.8), 1);
    assert.equal(captionIndexAt(estimated, 2.7), 0);
  });
});

test('nextCaptionChangeTime', async (t) => {
  const captions = [{ start: '0' }, { start: '3.2' }, { start: '5', estimatedStart: true }];
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

  await t.test('returns when the next caption is shown', () => {
    near(nextCaptionChangeTime(captions, 1), 3.0);
    near(nextCaptionChangeTime(captions, 3.1), 4.55);
  });

  await t.test('returns null after the last caption is shown', () => {
    assert.equal(nextCaptionChangeTime(captions, 4.6), null);
  });

  await t.test('makes captionIndexAt move to the next caption', () => {
    const time = nextCaptionChangeTime(captions, 1);
    assert.equal(captionIndexAt(captions, time + 1e-6), 1);
  });
});

test('findSentenceSeekTime', async (t) => {
  const captions = [{ start: '1' }, { start: '4' }, { start: '9' }, { start: '15' }];
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

  await t.test('returns null without captions', () => {
    assert.equal(findSentenceSeekTime([], 5, -1), null);
    assert.equal(findSentenceSeekTime([], 5, 1), null);
  });

  await t.test('lands the lead time before the sentence start', () => {
    near(findSentenceSeekTime(captions, 12, -1), 8.85);
    near(findSentenceSeekTime(captions, 4.5, 1), 8.85);
  });

  await t.test('lands earlier for a sentence with an interpolated start', () => {
    const estimated = [{ start: '1' }, { start: '4', estimatedStart: true }];
    near(findSentenceSeekTime(estimated, 2, 1), 3.6);
    near(findSentenceSeekTime(estimated, 6, -1), 3.6);
  });

  await t.test('lands exactly on the sentence start without a lead', () => {
    const options = { lead: 0 };
    assert.equal(findSentenceSeekTime(captions, 12, -1, options), 9);
    assert.equal(findSentenceSeekTime(captions, 9.05, -1, options), 4);
    assert.equal(findSentenceSeekTime(captions, 4, 1, options), 9);
  });

  await t.test('going back replays the current sentence, even shortly after it started', () => {
    near(findSentenceSeekTime(captions, 9.5, -1), 8.85);
    near(findSentenceSeekTime(captions, 9.15, -1), 8.85);
  });

  await t.test('going back at the start of a sentence goes to the previous one', () => {
    // Its caption is already shown, but the previous sentence is the one just heard
    near(findSentenceSeekTime(captions, 8.85, -1), 3.85);
    near(findSentenceSeekTime(captions, 9.05, -1), 3.85);
  });

  await t.test('going back right after a jump keeps going back', () => {
    near(findSentenceSeekTime(captions, 3.85, -1, { jumpTime: 3.85 }), 0.85);
    near(findSentenceSeekTime(captions, 3.84999, -1, { jumpTime: 3.85 }), 0.85);
    // Pressed again 0.4s later, now inside the sentence
    near(findSentenceSeekTime(captions, 4.25, -1, { jumpTime: 3.85 }), 0.85);
    // Long after the jump it replays the sentence
    near(findSentenceSeekTime(captions, 4.5, -1, { jumpTime: 3.85 }), 3.85);
    // A jump elsewhere does not count
    near(findSentenceSeekTime(captions, 4.25, -1, { jumpTime: 12 }), 3.85);
  });

  await t.test('going back in the first sentence or before captions', () => {
    near(findSentenceSeekTime(captions, 0.9, -1), 0.85);
    assert.equal(findSentenceSeekTime(captions, 0.7, -1), 0);
  });

  await t.test('never seeks before the start of the video', () => {
    assert.equal(findSentenceSeekTime([{ start: '0.1' }, { start: '5' }], 3, -1), 0);
  });

  await t.test('honours a custom restart threshold and replay point', () => {
    near(findSentenceSeekTime(captions, 12, -1, { jumpTime: 8.85, restartThreshold: 5 }), 3.85);
    near(findSentenceSeekTime(captions, 9.5, -1, { replayAfter: 1 }), 3.85);
  });

  await t.test('skips sentences starting at the same time when going back', () => {
    const sameStart = [{ start: '1' }, { start: '4' }, { start: '4' }];
    near(findSentenceSeekTime(sameStart, 3.85, -1), 0.85);
  });

  await t.test('going forward goes to the next sentence', () => {
    near(findSentenceSeekTime(captions, 0, 1), 0.85);
    // Right after jumping to a sentence, pressing again moves on
    near(findSentenceSeekTime(captions, 3.85, 1), 8.85);
    near(findSentenceSeekTime(captions, 3.84999, 1), 8.85);
    near(findSentenceSeekTime(captions, 10, 1), 14.85);
  });

  await t.test('going forward from the last sentence returns null', () => {
    assert.equal(findSentenceSeekTime(captions, 16, 1), null);
  });

  await t.test('moves from a given sentence, e.g. one played in a loop', () => {
    // At 8.9 the sentence at 9 is already shown, but sentence 1 (at 4) is the current one
    near(findSentenceSeekTime(captions, 8.9, 1, { index: 1 }), 8.85);
    near(findSentenceSeekTime(captions, 8.9, -1, { index: 1 }), 3.85);
    near(findSentenceSeekTime(captions, 3.85, -1, { index: 1 }), 0.85);
    assert.equal(findSentenceSeekTime(captions, 15.5, 1, { index: 3 }), null);
  });
});

test('sentenceStartTime', async (t) => {
  const captions = [chunk('A.', 0.2, 1), chunk('B.', 3, 1)];

  await t.test('starts lead seconds before the sentence', () => {
    assert.equal(sentenceStartTime(captions, 1), 2.85);
    assert.equal(sentenceStartTime(captions, 1, { lead: 1 }), 2);
  });

  await t.test('starts earlier for a sentence with an interpolated start', () => {
    assert.equal(sentenceStartTime([chunk('A.', 0.2, 1), { ...chunk('B.', 3, 1), estimatedStart: true }], 1), 2.6);
  });

  await t.test('never goes before the video start', () => {
    assert.equal(sentenceStartTime(captions, 0, { lead: 0.4 }), 0);
  });
});

test('sentenceEndTime', async (t) => {
  await t.test('ends a short tail after the caption when there is a pause', () => {
    const captions = [chunk('A.', 1, 2), chunk('B.', 5, 1)];
    assert.equal(sentenceEndTime(captions, 0), 3.25);
    assert.equal(sentenceEndTime(captions, 0, { tail: 0 }), 3);
  });

  await t.test('never runs into the next sentence', () => {
    const captions = [chunk('A.', 1, 2), chunk('B.', 3.1, 1)];
    assert.equal(sentenceEndTime(captions, 0), 3.1);
  });

  await t.test('skips sentences starting at the same time', () => {
    const captions = [chunk('A.', 1, 2), chunk('B.', 1, 1), chunk('C.', 3.1, 1)];
    assert.equal(sentenceEndTime(captions, 0), 3.1);
  });

  await t.test('last sentence ends after its own caption', () => {
    assert.equal(sentenceEndTime([chunk('A.', 1, 2)], 0), 3.25);
  });

  await t.test('is open-ended without a duration', () => {
    assert.equal(sentenceEndTime([chunk('A.', 1, 0)], 0), Infinity);
    assert.equal(sentenceEndTime([chunk('A.', 1, 0), chunk('B.', 4, 1)], 0), 4);
  });
});

test('wordIndexAt', () => {
  const words = [{ from: 0, to: 3, start: 1 }, { from: 4, to: 7, start: 1.5 }];
  assert.equal(wordIndexAt(words, 0.9), -1);
  assert.equal(wordIndexAt(words, 1), 0);
  assert.equal(wordIndexAt(words, 1.49), 0);
  assert.equal(wordIndexAt(words, 9), 1);
  assert.equal(wordIndexAt(undefined, 1), -1);
});

test('langFromVssId', () => {
  assert.equal(langFromVssId('.en'), 'en');
  assert.equal(langFromVssId('a.en'), 'en');
  assert.equal(langFromVssId('.pt-BR'), 'pt-BR');
  assert.equal(langFromVssId(undefined), undefined);
});

test('extractCaptionTracks', async (t) => {
  const track = (vssId, extra = '') =>
    `{"baseUrl":"https://www.youtube.com/api/timedtext?v=x\\u0026lang=${vssId}","name":{"simpleText":"Track ${vssId}"},"vssId":"${vssId}","trackName":""${extra}}`;
  const page = tracks => `<script>var ytInitialPlayerResponse = {"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[${tracks.join(',')}],"audioTracks":[{"captionTrackIndices":[0]}]}},"storyboards":{}};</script>`;

  await t.test('reads the caption tracks of a watch page', () => {
    const tracks = extractCaptionTracks(page([track('.vi'), track('a.vi', ',"kind":"asr"')]));
    assert.deepEqual(tracks.map(t => t.vssId), ['.vi', 'a.vi']);
    assert.equal(tracks[0].baseUrl, 'https://www.youtube.com/api/timedtext?v=x&lang=.vi');
  });

  await t.test('reads tracks whose last field is not trackName', () => {
    const tracks = extractCaptionTracks(page([track('.en', ',"isDefault":true')]));
    assert.deepEqual(tracks.map(t => t.vssId), ['.en']);
  });

  await t.test('ignores brackets and quotes inside strings', () => {
    const html = '{"captionTracks":[{"name":{"simpleText":"a ] \\"b\\" [ c"},"vssId":".en"}],"x":[1]}';
    assert.deepEqual(extractCaptionTracks(html), [{ name: { simpleText: 'a ] "b" [ c' }, vssId: '.en' }]);
  });

  await t.test('is empty for a page without caption tracks', () => {
    assert.deepEqual(extractCaptionTracks('<html>{"playabilityStatus":{"status":"OK"}}</html>'), []);
    assert.deepEqual(extractCaptionTracks(''), []);
  });

  await t.test('is empty for a cut-off list', () => {
    assert.deepEqual(extractCaptionTracks('{"captionTracks":[{"vssId":".en"'), []);
  });
});

test('captionTrackName', () => {
  assert.equal(captionTrackName({ name: { simpleText: 'English' } }), 'English');
  assert.equal(captionTrackName({ name: { runs: [{ text: 'English ' }, { text: '(auto)' }] } }), 'English (auto)');
  assert.equal(captionTrackName({ languageCode: 'en' }), 'en');
  assert.equal(captionTrackName({}), '');
});

test('createPoTokenStore', async (t) => {
  await t.test('a token is new only the first time it is seen for a video', () => {
    const store = createPoTokenStore();
    assert.equal(store.add('v1', 'A'), true);
    assert.equal(store.add('v1', 'A'), false);
    assert.equal(store.add('v2', 'A'), true);
    assert.equal(store.get('v1'), 'A');
  });

  await t.test('an old token seen again does not replace the latest one', () => {
    const store = createPoTokenStore();
    store.add('v1', 'A');
    store.add('v1', 'B');
    assert.equal(store.add('v1', 'A'), false);
    assert.equal(store.get('v1'), 'B');
  });

  await t.test('ignores a missing video id or token', () => {
    const store = createPoTokenStore();
    assert.equal(store.add('', 'A'), false);
    assert.equal(store.add('v1', null), false);
    assert.equal(store.get('v1'), undefined);
  });
});
