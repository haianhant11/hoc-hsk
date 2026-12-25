/* Từ điển HSK 1-4 (assets/tu-dien.js)
   Tổng hợp toàn bộ từ vựng từ 5 khóa học (HSK 1, HSK 2, HSK 3, HSK 4 Thượng, HSK 4 Hạ)
   và hỗ trợ tra cứu tức thì bằng chữ Hán, Pinyin (có dấu/không dấu/số thanh) hoặc tiếng Việt. */
(function () {
  'use strict';

  var COURSES = [
    { id: 'hsk1', label: 'HSK 1', global: 'lessonsHSK1', photoSub: 'hsk1' },
    { id: 'hsk2', label: 'HSK 2', global: 'lessonsHSK2', photoSub: 'hsk2' },
    { id: 'hsk3', label: 'HSK 3', global: 'lessonsHSK3', photoSub: 'hsk3' },
    { id: 'hsk4-thuong', label: 'HSK 4 Thượng', global: 'lessons4', photoSub: 'hsk4-1' },
    { id: 'hsk4-ha', label: 'HSK 4 Hạ', global: 'lessons4xia', photoSub: 'hsk4-2' }
  ];

  var DEFAULT_SUGGESTIONS = ['你好', 'yǐwéi', 'thời tiết', 'du học', '签证', 'lǎoshī'];
  var RECENT_KEY = 'hoc-hsk-dict-recent';
  var PAGE_SIZE = 40;

  /* ---------- Normalizers ---------- */
  function stripVi(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, function (m) { return m === 'Đ' ? 'D' : 'd'; })
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normPySpaced(s) {
    var str = String(s || '');
    if (typeof window !== 'undefined' && window.ToneTools && window.ToneTools.stripMarks) {
      str = window.ToneTools.stripMarks(str);
    }
    return str
      .toLowerCase()
      .replace(/[üǖǘǚǜ]/g, 'u')
      .replace(/ê/g, 'e')
      .replace(/v/g, 'u')
      .replace(/([a-z])[1-5]/g, '$1')
      .replace(/['’·\-_/.,!?;:()（）“”"]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normPyCompact(s) {
    return normPySpaced(s).replace(/\s+/g, '');
  }

  function splitMeaningTokens(s) {
    return stripVi(s)
      .split(/[;,/()（）]+/)
      .map(function (t) { return t.trim(); })
      .filter(Boolean);
  }

  /* ---------- Build Index ---------- */
  var memoObj = (typeof window !== 'undefined' && window.HSK34_MEMO) || {};
  var memoChars = memoObj.chars || {};
  var memoWords = memoObj.words || {};
  var ENTRIES = [];
  var BY_ID = Object.create(null);
  var BY_WORD = Object.create(null);
  var LESSONS_BY_COURSE = Object.create(null);

  COURSES.forEach(function (c, cOrder) {
    var lessons = (typeof window !== 'undefined' && window[c.global]) || [];
    LESSONS_BY_COURSE[c.id] = [];
    for (var li = 0; li < lessons.length; li++) {
      var l = lessons[li];
      LESSONS_BY_COURSE[c.id].push({ num: l.num, han: l.han || '' });
      var pfx = l.photoPrefix || ('l' + l.num);
      var vocab = l.vocab || [];
      for (var vi = 0; vi < vocab.length; vi++) {
        var v = vocab[vi];
        var id = c.id + ':' + l.num + ':' + vi;
        var chars = [];
        var hvParts = [];
        var charArr = Array.from(String(v.word || ''));
        for (var ci = 0; ci < charArr.length; ci++) {
          var ch = charArr[ci];
          var m = memoChars[ch];
          if (m) {
            chars.push({ ch: ch, hv: m.hv || '', story: m.s || '', type: m.t || '', etym: m.e || '', parts: m.p || [] });
            if (m.hv) hvParts.push(m.hv);
          }
        }
        var wm = memoWords[v.word];
        var hanViet = (wm && wm.hv) || hvParts.join(' ');
        var meaningRaw = String(v.meaning || '');
        var pinyinRaw = String(v.pinyin || '');
        var exampleRaw = String(v.example || '');
        var examplePyRaw = String(v.examplePinyin || '');
        var exampleViRaw = String(v.exampleVi || '');
        var examplesArr = [];
        if (v.example) examplesArr.push({ han: exampleRaw, py: examplePyRaw, vi: exampleViRaw });
        if (v.example2) examplesArr.push({ han: String(v.example2), py: String(v.examplePinyin2 || ''), vi: String(v.exampleVi2 || '') });
        if (v.example3) examplesArr.push({ han: String(v.example3), py: String(v.examplePinyin3 || ''), vi: String(v.exampleVi3 || '') });

        var entry = {
          id: id,
          courseId: c.id,
          courseLabel: c.label,
          courseOrder: cOrder,
          lessonNum: l.num,
          lessonHan: l.han || '',
          vocabIndex: vi,
          word: String(v.word || ''),
          wordLower: String(v.word || '').toLowerCase(),
          pinyin: pinyinRaw,
          pinyinLower: pinyinRaw.toLowerCase(),
          pySpaced: normPySpaced(pinyinRaw),
          pyCompact: normPyCompact(pinyinRaw),
          pos: String(v.pos || ''),
          meaning: meaningRaw,
          meaningLower: meaningRaw.toLowerCase(),
          meaningNorm: stripVi(meaningRaw),
          meaningTokens: splitMeaningTokens(meaningRaw),
          example: exampleRaw,
          examplePinyin: examplePyRaw,
          examplePySpaced: normPySpaced(examplePyRaw),
          examplePyCompact: normPyCompact(examplePyRaw),
          exampleVi: exampleViRaw,
          exampleViNorm: stripVi(exampleViRaw),
          examples: examplesArr,
          examplesNorm: examplesArr.map(function (x) { return { han: x.han, pySpaced: normPySpaced(x.py), pyCompact: normPyCompact(x.py), viNorm: stripVi(x.vi) }; }),
          hanViet: hanViet,
          hanVietNorm: stripVi(hanViet),
          wordStory: (wm && wm.s) || '',
          memoChars: chars,
          photo: 'assets/vocab-photos/' + c.photoSub + '/' + pfx + '-' + String(vi).padStart(2, '0') + '.jpg',
          lessonUrl: '/' + c.id + '/' + l.num + '/tu-vung'
        };
        ENTRIES.push(entry);
        BY_ID[id] = entry;
        if (!BY_WORD[entry.word]) BY_WORD[entry.word] = [];
        BY_WORD[entry.word].push(entry);
      }
    }
  });

  /* ---------- Search & Ranking ---------- */
  function prepareQuery(raw) {
    var trimmed = String(raw || '').trim();
    if (!trimmed) return null;
    var vi = stripVi(trimmed);
    var pySpaced = normPySpaced(trimmed);
    var pyCompact = pySpaced.replace(/\s+/g, '');
    var viWords = vi.split(' ').filter(Boolean);
    return {
      raw: trimmed,
      lower: trimmed.toLowerCase(),
      vi: vi,
      viWords: viWords,
      pySpaced: pySpaced,
      pyCompact: pyCompact,
      hasHan: /[\u4e00-\u9fff]/.test(trimmed),
      hasToneMarks: /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(trimmed.toLowerCase())
    };
  }

  function hasWholeWord(haystack, needle) {
    if (!needle || !haystack) return false;
    var padded = ' ' + haystack.replace(/[;,/()（）.!?"'“”\-]+/g, ' ') + ' ';
    return padded.indexOf(' ' + needle + ' ') !== -1;
  }

  function allWordsMatch(haystack, words) {
    if (!words.length) return false;
    for (var i = 0; i < words.length; i++) {
      if (haystack.indexOf(words[i]) === -1) return false;
    }
    return true;
  }

  function scoreEntry(entry, q) {
    if (!q) return { score: 1, matchIn: null };

    var score = 0;
    var matchIn = null;

    /* 1. Hanzi matching */
    if (entry.word === q.raw) return { score: 1100, matchIn: 'word' };
    if (q.hasHan) {
      if (entry.word.indexOf(q.raw) === 0) return { score: 860 - entry.word.length, matchIn: 'word' };
      if (entry.word.indexOf(q.raw) !== -1) return { score: 620 - entry.word.length, matchIn: 'word' };
      for (var xi = 0; xi < entry.examplesNorm.length; xi++) {
        if (entry.examplesNorm[xi].han.indexOf(q.raw) !== -1) return { score: 260, matchIn: 'example', exIndex: xi };
      }
      return null;
    }

    /* 2. Pinyin matching (marked + unmarked + tone digits + spaced/compact) */
    if (q.hasToneMarks && entry.pinyinLower === q.lower) {
      return { score: 1080, matchIn: 'pinyin' };
    }
    if (q.pyCompact && entry.pyCompact === q.pyCompact) {
      score = Math.max(score, 1020);
      matchIn = 'pinyin';
    } else if (q.pySpaced && hasWholeWord(entry.pySpaced, q.pySpaced)) {
      score = Math.max(score, 840);
      matchIn = 'pinyin';
    } else if (q.pyCompact && entry.pyCompact.indexOf(q.pyCompact) === 0) {
      score = Math.max(score, 780 - entry.pyCompact.length);
      matchIn = 'pinyin';
    } else if (q.pySpaced && entry.pySpaced.indexOf(' ' + q.pySpaced) !== -1) {
      score = Math.max(score, 710);
      matchIn = 'pinyin';
    } else if (q.pyCompact && q.pyCompact.length >= 2 && entry.pyCompact.indexOf(q.pyCompact) !== -1) {
      score = Math.max(score, 520 - entry.pyCompact.length);
      matchIn = 'pinyin';
    }

    /* 3. Vietnamese meaning matching (exact -> whole phrase -> prefix -> substring -> multi-word) */
    if (q.vi) {
      var exactAccented = false;
      var exactUnaccented = false;
      for (var ti = 0; ti < entry.meaningTokens.length; ti++) {
        if (entry.meaningTokens[ti] === q.vi) { exactUnaccented = true; break; }
      }
      if (entry.meaningLower === q.lower) exactAccented = true;

      if (exactAccented) {
        score = Math.max(score, 1050);
        matchIn = 'meaning';
      } else if (exactUnaccented) {
        score = Math.max(score, 980);
        matchIn = 'meaning';
      } else if (hasWholeWord(entry.meaningLower, q.lower)) {
        score = Math.max(score, 820);
        matchIn = 'meaning';
      } else if (hasWholeWord(entry.meaningNorm, q.vi)) {
        score = Math.max(score, 770);
        matchIn = 'meaning';
      } else if (q.viWords.length >= 2 && allWordsMatch(entry.meaningNorm, q.viWords)) {
        score = Math.max(score, 660);
        matchIn = 'meaning';
      } else if (entry.meaningLower.indexOf(q.lower) !== -1) {
        score = Math.max(score, 590);
        matchIn = 'meaning';
      } else if (entry.meaningNorm.indexOf(q.vi) !== -1) {
        score = Math.max(score, 540);
        matchIn = 'meaning';
      }
    }

    /* 4. Han-Viet matching */
    if (score === 0 && q.vi && q.vi.length >= 2 && entry.hanVietNorm) {
      if (entry.hanVietNorm === q.vi || hasWholeWord(entry.hanVietNorm, q.vi)) {
        score = 480;
        matchIn = 'hanviet';
      } else if (entry.hanVietNorm.indexOf(q.vi) !== -1) {
        score = 420;
        matchIn = 'hanviet';
      }
    }

    /* 5. Example sentence fallback */
    if (score === 0) {
      var exIdx = -1;
      for (var xj = 0; xj < entry.examplesNorm.length; xj++) {
        var en = entry.examplesNorm[xj];
        if (q.vi && (en.viNorm.indexOf(q.vi) !== -1 || (q.viWords.length >= 2 && allWordsMatch(en.viNorm, q.viWords)))) { exIdx = xj; score = 240; break; }
        if (q.pyCompact && q.pyCompact.length >= 2 && (en.pySpaced.indexOf(q.pySpaced) !== -1 || en.pyCompact.indexOf(q.pyCompact) !== -1)) { exIdx = xj; score = 210; break; }
      }
      if (exIdx >= 0) { matchIn = 'example'; return { score: score, matchIn: matchIn, exIndex: exIdx }; }
    }

    if (!score) return null;
    return { score: score, matchIn: matchIn };
  }

  function searchEntries(rawQuery, courseFilter, lessonFilter) {
    var q = prepareQuery(rawQuery);
    var counts = { all: 0, hsk1: 0, hsk2: 0, hsk3: 0, 'hsk4-thuong': 0, 'hsk4-ha': 0 };
    var matched = [];

    for (var i = 0; i < ENTRIES.length; i++) {
      var e = ENTRIES[i];
      var res = scoreEntry(e, q);
      if (!res) continue;
      counts.all++;
      counts[e.courseId]++;
      if (courseFilter && courseFilter !== 'all' && e.courseId !== courseFilter) continue;
      if (lessonFilter && Number(lessonFilter) !== e.lessonNum) continue;
      matched.push({ entry: e, score: res.score, matchIn: res.matchIn, exIndex: res.exIndex || 0 });
    }

    if (q) {
      matched.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        if (a.entry.courseOrder !== b.entry.courseOrder) return a.entry.courseOrder - b.entry.courseOrder;
        if (a.entry.lessonNum !== b.entry.lessonNum) return a.entry.lessonNum - b.entry.lessonNum;
        return a.entry.vocabIndex - b.entry.vocabIndex;
      });
    }

    return { items: matched, counts: counts, query: q };
  }

  if (typeof window !== 'undefined') {
    window.DictApp = {
      COURSES: COURSES,
      entries: ENTRIES,
      byWord: BY_WORD,
      stripVi: stripVi,
      normPySpaced: normPySpaced,
      normPyCompact: normPyCompact,
      scoreEntry: function (entry, qStr) { return scoreEntry(entry, prepareQuery(qStr)); },
      search: searchEntries
    };
  }

  /* ---------- Safe HTML & Highlight Helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function highlightSimple(text, rawQuery, foldMode) {
    var str = String(text || '');
    var q = String(rawQuery || '').trim();
    if (!str || !q) return esc(str);

    /* Direct case-insensitive match first */
    var idx = str.toLowerCase().indexOf(q.toLowerCase());
    if (idx !== -1) {
      return esc(str.slice(0, idx)) +
        '<mark class="dict-hl">' + esc(str.slice(idx, idx + q.length)) + '</mark>' +
        esc(str.slice(idx + q.length));
    }

    if (!foldMode) return esc(str);

    /* Normalized character-index map for accented Vietnamese or tone-marked Pinyin */
    var normChars = [];
    var origStarts = [];
    var origEnds = [];
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      var mapped = foldMode === 'py' ? normPySpaced(ch) : stripVi(ch);
      if (!mapped) {
        if (foldMode === 'vi' && /\s/.test(ch) && normChars.length && normChars[normChars.length - 1] !== ' ') {
          normChars.push(' ');
          origStarts.push(i);
          origEnds.push(i + 1);
        }
        continue;
      }
      for (var k = 0; k < mapped.length; k++) {
        normChars.push(mapped[k]);
        origStarts.push(i);
        origEnds.push(i + 1);
      }
    }

    var foldedStr = normChars.join('');
    var needle = foldMode === 'py' ? normPyCompact(q) : stripVi(q);
    if (!needle) return esc(str);

    var nIdx = foldedStr.indexOf(needle);
    if (nIdx === -1) return esc(str);
    var startOrig = origStarts[nIdx];
    var endOrig = origEnds[nIdx + needle.length - 1];
    return esc(str.slice(0, startOrig)) +
      '<mark class="dict-hl">' + esc(str.slice(startOrig, endOrig)) + '</mark>' +
      esc(str.slice(endOrig));
  }

  /* ---------- DOM Application ---------- */
  if (typeof document === 'undefined') return;
  var gridEl = document.getElementById('dictGrid');
  if (!gridEl) return;

  var inputEl = document.getElementById('dictInput');
  var clearEl = document.getElementById('dictClear');
  var quickEl = document.getElementById('dictQuickRow');
  var tabsEl = document.getElementById('dictCourseTabs');
  var statusEl = document.getElementById('dictStatus');
  var lessonSelectEl = document.getElementById('dictLessonSelect');
  var moreWrapEl = document.getElementById('dictMoreWrap');
  var moreBtnEl = document.getElementById('dictMoreBtn');
  var emptyEl = document.getElementById('dictEmpty');
  var resetBtnEl = document.getElementById('dictResetBtn');
  var modalEl = document.getElementById('dictModal');
  var modalBodyEl = document.getElementById('dictModalBody');
  var modalCloseEl = document.getElementById('dictModalClose');

  var state = {
    query: '',
    course: 'all',
    lesson: '',
    limit: PAGE_SIZE,
    lastFocus: null,
    activeSpeechBtn: null
  };

  function getRecent() {
    try {
      var arr = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(arr) ? arr.slice(0, 6) : [];
    } catch (e) {
      return [];
    }
  }

  function saveRecent(q) {
    var t = String(q || '').trim();
    if (!t || t.length > 40) return;
    try {
      var cur = getRecent().filter(function (x) { return x.toLowerCase() !== t.toLowerCase(); });
      cur.unshift(t);
      localStorage.setItem(RECENT_KEY, JSON.stringify(cur.slice(0, 6)));
      renderQuickRow();
    } catch (e) { }
  }

  function clearRecent() {
    try { localStorage.removeItem(RECENT_KEY); } catch (e) { }
    renderQuickRow();
  }

  function speakText(text, rate, btn) {
    if (!('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      if (state.activeSpeechBtn && state.activeSpeechBtn !== btn) {
        state.activeSpeechBtn.classList.remove('playing');
      }
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = rate || 0.85;
      if (btn) {
        state.activeSpeechBtn = btn;
        btn.classList.add('playing');
        u.onend = u.onerror = function () {
          btn.classList.remove('playing');
          if (state.activeSpeechBtn === btn) state.activeSpeechBtn = null;
        };
      }
      window.speechSynthesis.speak(u);
    } catch (e) { }
  }

  function syncUrl() {
    if (!window.history || !window.history.replaceState) return;
    var params = new URLSearchParams();
    if (state.query.trim()) params.set('q', state.query.trim());
    if (state.course !== 'all') params.set('course', state.course);
    if (state.lesson) params.set('lesson', state.lesson);
    var qs = params.toString();
    var target = window.location.pathname + (qs ? '?' + qs : '');
    try { window.history.replaceState(null, '', target); } catch (e) { }
  }

  function readInitialUrl() {
    var params = new URLSearchParams(window.location.search || '');
    var q = params.get('q') || '';
    var c = params.get('course') || 'all';
    var l = params.get('lesson') || '';
    var validCourses = { all: 1, hsk1: 1, hsk2: 1, hsk3: 1, 'hsk4-thuong': 1, 'hsk4-ha': 1 };
    state.query = q;
    state.course = validCourses[c] ? c : 'all';
    state.lesson = state.course !== 'all' ? l : '';
    inputEl.value = q;
  }

  function renderQuickRow() {
    var recent = getRecent();
    if (recent.length) {
      quickEl.innerHTML =
        '<span class="dict-quick-label">Gần đây:</span>' +
        recent.map(function (t) {
          return '<button class="dict-chip dict-chip-recent" type="button" data-quick="' + esc(t) + '">' + esc(t) + '</button>';
        }).join('') +
        '<button class="dict-chip-clear" type="button" data-clear-recent="1">Xóa lịch sử</button>';
      return;
    }
    quickEl.innerHTML =
      '<span class="dict-quick-label">Gợi ý:</span>' +
      DEFAULT_SUGGESTIONS.map(function (t) {
        return '<button class="dict-chip" type="button" data-quick="' + esc(t) + '">' + esc(t) + '</button>';
      }).join('');
  }

  function renderTabs(counts) {
    var defs = [{ id: 'all', label: 'Tất cả' }].concat(COURSES);
    tabsEl.innerHTML = defs.map(function (d) {
      var active = state.course === d.id;
      var cnt = counts[d.id] || 0;
      return '<button class="dict-filter' + (active ? ' active' : '') + '" type="button" role="tab" aria-selected="' + active + '" data-course="' + esc(d.id) + '">' +
        '<span>' + esc(d.label) + '</span>' +
        '<span class="dict-filter-cnt">' + cnt + '</span>' +
        '</button>';
    }).join('');
  }

  function renderLessonSelect() {
    if (state.course === 'all') {
      lessonSelectEl.hidden = true;
      lessonSelectEl.innerHTML = '';
      return;
    }
    var ls = LESSONS_BY_COURSE[state.course] || [];
    lessonSelectEl.hidden = false;
    lessonSelectEl.innerHTML =
      '<option value="">Tất cả các bài (' + ls.length + ')</option>' +
      ls.map(function (l) {
        var sel = String(l.num) === String(state.lesson) ? ' selected' : '';
        return '<option value="' + l.num + '"' + sel + '>Bài ' + l.num + (l.han ? ' · ' + esc(l.han) : '') + '</option>';
      }).join('');
  }

  function cardHTML(item, q) {
    var e = item.entry;
    var qRaw = q ? q.raw : '';
    var wordHtml = highlightSimple(e.word, qRaw, null);
    var pyHtml = highlightSimple(e.pinyin, qRaw, 'py');
    var meaningHtml = highlightSimple(e.meaning, qRaw, 'vi');
    var cardEx = (e.examples && e.examples.length) ? e.examples[Math.min(item.exIndex || 0, e.examples.length - 1)] : { han: e.example, vi: e.exampleVi };
    var exHanHtml = item.matchIn === 'example' ? highlightSimple(cardEx.han, qRaw, null) : esc(cardEx.han);
    var exViHtml = item.matchIn === 'example' ? highlightSimple(cardEx.vi, qRaw, 'vi') : esc(cardEx.vi);

    var matchBadge = '';
    if (item.matchIn === 'example') {
      matchBadge = '<span class="dict-match-tag">Khớp câu ví dụ</span>';
    } else if (item.matchIn === 'hanviet') {
      matchBadge = '<span class="dict-match-tag">Hán-Việt: ' + esc(e.hanViet) + '</span>';
    }

    return '<article class="dict-card" tabindex="0" role="button" data-entry-id="' + esc(e.id) + '" aria-label="Xem chi tiết từ ' + esc(e.word) + '">' +
      '<div class="dict-card-top">' +
        '<div class="dict-word-wrap">' +
          '<span class="dict-word">' + wordHtml + '</span>' +
          '<span class="dict-py">' + pyHtml + '</span>' +
        '</div>' +
        '<div class="dict-card-badges">' +
          '<span class="dict-badge c-' + esc(e.courseId) + '">' + esc(e.courseLabel) + ' · Bài ' + e.lessonNum + '</span>' +
          '<button class="dict-spk" type="button" data-speak="' + esc(e.word) + '" aria-label="Nghe phát âm ' + esc(e.word) + '">Nghe</button>' +
        '</div>' +
      '</div>' +
      '<div class="dict-card-mid">' +
        (e.pos ? '<span class="dict-pos">' + esc(e.pos) + '</span>' : '') +
        '<span class="dict-meaning">' + meaningHtml + '</span>' +
      '</div>' +
      (cardEx.han ? (
        '<div class="dict-card-ex">' +
          '<div class="dict-ex-han">' + exHanHtml + '</div>' +
          (cardEx.vi ? '<div class="dict-ex-vi">' + exViHtml + '</div>' : '') +
        '</div>'
      ) : '') +
      '<div class="dict-card-foot">' +
        matchBadge +
        '<span class="dict-open-hint">Xem chi tiết →</span>' +
      '</div>' +
    '</article>';
  }

  function render() {
    clearEl.hidden = !state.query;
    var res = searchEntries(state.query, state.course, state.lesson);
    renderTabs(res.counts);
    renderLessonSelect();

    var total = res.items.length;
    var courseObj = COURSES.find(function (c) { return c.id === state.course; });
    var scopeText = courseObj ? courseObj.label : 'tất cả khóa học';
    if (state.lesson) scopeText += ' · Bài ' + state.lesson;

    if (res.query) {
      statusEl.innerHTML = 'Tìm thấy <strong>' + total + '</strong> kết quả cho “<strong>' + esc(res.query.raw) + '</strong>” trong ' + esc(scopeText);
    } else {
      statusEl.innerHTML = 'Đang hiển thị <strong>' + total + '</strong> mục từ trong ' + esc(scopeText);
    }

    if (total === 0) {
      gridEl.innerHTML = '';
      moreWrapEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    var visible = res.items.slice(0, state.limit);
    gridEl.innerHTML = visible.map(function (item) { return cardHTML(item, res.query); }).join('');

    if (total > state.limit) {
      moreWrapEl.hidden = false;
      var rem = total - state.limit;
      moreBtnEl.textContent = 'Xem thêm ' + Math.min(PAGE_SIZE, rem) + ' kết quả (còn ' + rem + ')';
    } else {
      moreWrapEl.hidden = true;
    }
  }

  function openDetail(id) {
    var e = BY_ID[id];
    if (!e) return;
    state.lastFocus = document.activeElement;

    var charBoxes = Array.from(e.word).map(function (ch) {
      return '<span class="dict-char-box">' + esc(ch) + '</span>';
    }).join('');

    var alsoList = (BY_WORD[e.word] || []).filter(function (x) { return x.id !== e.id; });
    var wordMemoText = e.wordStory || (e.memoChars.length === 1 ? e.memoChars[0].story : '');
    var hasCharBreakdown = e.memoChars.length && (e.wordStory || e.memoChars.length > 1 || e.memoChars[0].parts.length);
    var memoHtml = (wordMemoText || hasCharBreakdown) ? (
      '<div class="dict-detail-box">' +
        '<div class="dict-detail-box-head"><span class="dict-detail-box-title">Chiết tự &amp; Hán-Việt</span></div>' +
        (wordMemoText ? '<p class="dict-memo-lead">' + esc(wordMemoText) + '</p>' : '') +
        (e.memoChars.length ? (
          '<div class="dict-memo-list">' +
            e.memoChars.map(function (mc) {
              var tCls = mc.type === 'Hình thanh' ? 'is-ht' : mc.type === 'Hội ý' ? 'is-hy' : mc.type === 'Tượng hình' ? 'is-th' : mc.type === 'Chỉ sự' ? 'is-cs' : 'is-gt';
              var desc = mc.etym || (mc.story && mc.story !== wordMemoText ? mc.story : '');
              return '<div class="dict-memo-item">' +
                '<div class="dict-memo-head"><span class="dict-memo-ch">' + esc(mc.ch) + '</span>' +
                (mc.hv ? '<span class="dict-memo-hv">' + esc(mc.hv) + '</span>' : '') +
                (mc.type ? '<span class="dict-memo-type ' + tCls + '">' + esc(mc.type) + '</span>' : '') + '</div>' +
                (desc ? '<p class="dict-memo-story">' + esc(desc) + '</p>' : '') +
              '</div>';
            }).join('') +
          '</div>'
        ) : '') +
      '</div>'
    ) : '';

    var alsoHtml = alsoList.length ? (
      '<div class="dict-detail-box">' +
        '<div class="dict-detail-box-head"><span class="dict-detail-box-title">Cũng xuất hiện trong giáo trình</span></div>' +
        '<div class="dict-also-list">' +
          alsoList.map(function (x) {
            return '<button class="dict-also-btn" type="button" data-entry-id="' + esc(x.id) + '">' +
              esc(x.courseLabel) + ' · Bài ' + x.lessonNum + ' (' + esc(x.meaning) + ')' +
            '</button>';
          }).join('') +
        '</div>' +
      '</div>'
    ) : '';

    var metaParts = [esc(e.courseLabel) + ' · Bài ' + e.lessonNum + (e.lessonHan ? ' (' + esc(e.lessonHan) + ')' : '')];
    if (e.pos) metaParts.push(esc(e.pos));
    if (e.hanViet) metaParts.push('Hán-Việt: ' + esc(e.hanViet));

    modalBodyEl.innerHTML =
      '<div class="dict-detail-head" id="dictModalTitle">' +
        '<div class="dict-chars-row" aria-label="Từ tiếng Trung ' + esc(e.word) + '">' + charBoxes + '</div>' +
        '<div class="dict-detail-py">' + esc(e.pinyin) + '</div>' +
        '<p class="dict-detail-meaning">' + esc(e.meaning) + '</p>' +
        '<p class="dict-detail-meta">' + metaParts.join(' · ') + '</p>' +
      '</div>' +
      '<div class="dict-detail-actions">' +
        '<button class="dict-act-btn" type="button" data-speak="' + esc(e.word) + '" data-rate="0.85">Nghe</button>' +
        '<button class="dict-act-btn" type="button" data-speak="' + esc(e.word) + '" data-rate="0.55">Nghe chậm</button>' +
        '<button class="dict-act-btn" type="button" id="dictCopyBtn" data-copy="' + esc(e.word) + '">Sao chép</button>' +
        '<a class="dict-act-link primary" href="' + esc(e.lessonUrl) + '">Vào bài học →</a>' +
      '</div>' +
      '<div class="dict-detail-photo-wrap">' +
        '<img class="dict-detail-photo" src="' + esc(e.photo) + '" alt="Minh họa từ ' + esc(e.word) + '" loading="lazy" onerror="this.parentElement.hidden=true">' +
      '</div>' +
      ((e.examples && e.examples.length) ? (
        '<div class="dict-detail-box">' +
          '<div class="dict-detail-box-head">' +
            '<span class="dict-detail-box-title">Câu ví dụ</span>' +
          '</div>' +
          e.examples.map(function (x, xi) {
            return '<div class="dict-ex-item">' +
              '<div class="dict-ex-main-han">' + (e.examples.length > 1 ? '<span class="dict-ex-num">' + (xi + 1) + '.</span> ' : '') + esc(x.han) + ' <button class="dict-spk" type="button" data-speak="' + esc(x.han) + '" data-rate="0.82" aria-label="Nghe câu ví dụ ' + (xi + 1) + '">Nghe câu</button></div>' +
              (x.py ? '<div class="dict-ex-main-py">' + esc(x.py) + '</div>' : '') +
              (x.vi ? '<div class="dict-ex-main-vi">' + esc(x.vi) + '</div>' : '') +
            '</div>';
          }).join('') +
        '</div>'
      ) : '') +
      memoHtml +
      alsoHtml;

    modalEl.hidden = false;
    document.body.style.overflow = 'hidden';
    modalCloseEl.focus();
  }

  function closeDetail() {
    if (modalEl.hidden) return;
    modalEl.hidden = true;
    document.body.style.overflow = '';
    if (state.lastFocus && typeof state.lastFocus.focus === 'function') {
      state.lastFocus.focus();
    }
  }

  /* ---------- Event Listeners ---------- */
  var searchTimer = null;
  var recentTimer = null;
  inputEl.addEventListener('input', function () {
    state.query = inputEl.value;
    state.limit = PAGE_SIZE;
    clearTimeout(searchTimer);
    clearTimeout(recentTimer);
    searchTimer = setTimeout(function () {
      render();
      syncUrl();
    }, 80);
    if (state.query.trim().length >= 2) {
      recentTimer = setTimeout(function () {
        saveRecent(state.query.trim());
      }, 1200);
    }
  });

  inputEl.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') {
      clearTimeout(searchTimer);
      clearTimeout(recentTimer);
      render();
      syncUrl();
      if (state.query.trim()) saveRecent(state.query.trim());
    } else if (ev.key === 'Escape' && state.query) {
      ev.preventDefault();
      state.query = '';
      inputEl.value = '';
      state.limit = PAGE_SIZE;
      render();
      syncUrl();
    }
  });

  clearEl.addEventListener('click', function () {
    state.query = '';
    inputEl.value = '';
    state.limit = PAGE_SIZE;
    render();
    syncUrl();
    inputEl.focus();
  });

  quickEl.addEventListener('click', function (ev) {
    var clearBtn = ev.target.closest('[data-clear-recent]');
    if (clearBtn) { clearRecent(); return; }
    var btn = ev.target.closest('[data-quick]');
    if (!btn) return;
    state.query = btn.getAttribute('data-quick') || '';
    inputEl.value = state.query;
    state.limit = PAGE_SIZE;
    render();
    syncUrl();
    inputEl.focus();
  });

  tabsEl.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-course]');
    if (!btn) return;
    var next = btn.getAttribute('data-course') || 'all';
    if (next === state.course) return;
    state.course = next;
    state.lesson = '';
    state.limit = PAGE_SIZE;
    render();
    syncUrl();
  });

  lessonSelectEl.addEventListener('change', function () {
    state.lesson = lessonSelectEl.value;
    state.limit = PAGE_SIZE;
    render();
    syncUrl();
  });

  moreBtnEl.addEventListener('click', function () {
    state.limit += PAGE_SIZE;
    render();
  });

  resetBtnEl.addEventListener('click', function () {
    state.query = '';
    state.course = 'all';
    state.lesson = '';
    state.limit = PAGE_SIZE;
    inputEl.value = '';
    render();
    syncUrl();
    inputEl.focus();
  });

  gridEl.addEventListener('click', function (ev) {
    var spk = ev.target.closest('[data-speak]');
    if (spk) {
      ev.stopPropagation();
      speakText(spk.getAttribute('data-speak'), parseFloat(spk.getAttribute('data-rate')) || 0.85, spk);
      return;
    }
    var card = ev.target.closest('[data-entry-id]');
    if (card) openDetail(card.getAttribute('data-entry-id'));
  });

  gridEl.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    if (ev.target.closest('button')) return;
    var card = ev.target.closest('[data-entry-id]');
    if (card) {
      ev.preventDefault();
      openDetail(card.getAttribute('data-entry-id'));
    }
  });

  modalBodyEl.addEventListener('click', function (ev) {
    var spk = ev.target.closest('[data-speak]');
    if (spk) {
      speakText(spk.getAttribute('data-speak'), parseFloat(spk.getAttribute('data-rate')) || 0.85, spk);
      return;
    }
    var cp = ev.target.closest('[data-copy]');
    if (cp) {
      var val = cp.getAttribute('data-copy') || '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).then(function () {
          cp.textContent = 'Đã chép';
          setTimeout(function () { cp.textContent = 'Sao chép'; }, 1400);
        }).catch(function () { });
      }
      return;
    }
    var other = ev.target.closest('[data-entry-id]');
    if (other) {
      openDetail(other.getAttribute('data-entry-id'));
    }
  });

  modalCloseEl.addEventListener('click', closeDetail);
  modalEl.addEventListener('click', function (ev) {
    if (ev.target === modalEl) closeDetail();
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !modalEl.hidden) {
      closeDetail();
      return;
    }
    if (ev.key === '/' && modalEl.hidden && document.activeElement !== inputEl && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) {
      ev.preventDefault();
      inputEl.focus();
      inputEl.select();
    }
  });

  /* ---------- Init ---------- */
  readInitialUrl();
  renderQuickRow();
  render();
})();
