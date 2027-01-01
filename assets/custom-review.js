/* ==========================================================================
   ÔN TẬP TỰ CHỌN · LUYỆN ĐỀ TỔNG HỢP NGẪU NHIÊN (assets/custom-review.js)
   - Hỗ trợ 2 chế độ trên trang /on-tap:
     1) Ôn tập Tự chọn (Luyện đề chuẩn random từ khóa học hoặc nhóm >= 2 bài)
     2) Ôn tập SRS (Lặp lại ngắt quãng hiện có)
   - 3 cấp độ (chọn ở màn hình thiết lập, cùng logic sinh đề, chỉ tăng số câu):
     + HSK 3, HSK 4: 简单 20 câu · 100 điểm, 中等 30 câu · 150 điểm, 困难 45 câu · 225 điểm
     + Riêng HSK 1, HSK 2 (chỉ chọn bài của hai khóa này): 简单 15 câu · 75 điểm,
       中等 20 câu · 100 điểm, 困难 30 câu · 150 điểm, vừa sức người mới,
       không ép đủ số câu như khóa trên.
   - Mỗi câu 5 điểm; xếp hạng theo tỉ lệ đúng (90% / 75% / 55%).
   ========================================================================== */
(function () {
  'use strict';

  var STORAGE_KEY = 'hsk.customReview.v1';
  var EXAM_KEY = 'hsk.customReview.exam.v1';
  var EXAM_VERSION = 1;
  var EXAM_TTL_MS = 24 * 60 * 60 * 1000;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function shuffle(arr) {
    var a = (arr || []).slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function normalizeChinese(s) {
    return String(s || '')
      .replace(/[\s\u3000，。！？、；：“”‘’（）()《》【】…—,.!?;:'"\-]/g, '')
      .trim();
  }

  function speakZh(text, rate) {
    if (!('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(String(text));
      u.lang = 'zh-CN';
      u.rate = rate || 0.82;
      // Khong set u.voice: de trinh duyet chon giong mac dinh zh-CN.
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  /* ---------- Bộ sinh biến thể Pinyin / Thanh điệu ---------- */
  /* TONES/MARKED moved to assets/tone-tools.js (FIX 1): sylTone/setSylTone delegate to ToneTools. */
  function sylTone(syl) {
    for (var i = 0; i < syl.length; i++) {
      var t = ToneTools.toneNumber(syl[i]);
      if (t) return t;
    }
    return 0;
  }

  function setSylTone(syl, tone) { return ToneTools.applyTone(syl, tone); }

  function makePinyinOptions(correctPy, poolPinyins) {
    var clean = String(correctPy || '').trim();
    var syls = clean.split(/\s+/).filter(Boolean);
    var out = [];
    var seen = {};
    var normKey = function (s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ''); };
    seen[normKey(clean)] = true;

    function addOpt(cand) {
      var k = normKey(cand);
      if (cand && !seen[k]) {
        seen[k] = true;
        out.push(cand);
      }
    }

    if (syls.length) {
      for (var i = 0; i < syls.length && out.length < 3; i++) {
        var t = sylTone(syls[i]);
        for (var dt = 1; dt <= 3 && out.length < 3; dt++) {
          var nextTone = ((t === 0 ? 1 : t - 1) + dt) % 4 + 1;
          if (nextTone !== t) {
            var copy = syls.slice();
            copy[i] = setSylTone(syls[i], nextTone);
            addOpt(copy.join(' '));
          }
        }
      }
      if (out.length < 3 && syls.length >= 2) {
        var multi = syls.map(function (s, idx) {
          var t = sylTone(s);
          return setSylTone(s, ((t + idx) % 4) + 1);
        });
        addOpt(multi.join(' '));
      }
    }

    var shuffledPool = shuffle(poolPinyins || []);
    for (var p = 0; p < shuffledPool.length && out.length < 3; p++) {
      addOpt(shuffledPool[p]);
    }

    var finalOpts = shuffle(out.slice(0, 3).concat([clean]));
    return {
      options: finalOpts,
      answer: finalOpts.indexOf(clean)
    };
  }

  /* ---------- Ruby Pinyin trên từng chữ Hán cho câu đáp án ---------- */
  function isHanChar(ch) {
    var code = ch.charCodeAt(0);
    return (code >= 0x4E00 && code <= 0x9FFF) || (code >= 0x3400 && code <= 0x4DBF);
  }

  function renderRubySentence(hanSentence, pyArr) {
    if (!Array.isArray(pyArr) || !pyArr.length) return esc(hanSentence);
    var idx = 0;
    var html = '';
    for (var i = 0; i < hanSentence.length; i++) {
      var ch = hanSentence[i];
      if (isHanChar(ch) && idx < pyArr.length) {
        html += '<ruby>' + esc(ch) + '<rt>' + esc(pyArr[idx++]) + '</rt></ruby>';
      } else {
        html += esc(ch);
      }
    }
    return html;
  }

  /* ---------- Gom toàn bộ kho dữ liệu 5 khóa học (68 bài) ---------- */
  var COURSE_META = [
    {
      id: 'hsk1',
      title: 'HSK 1 · Trọn khóa',
      shortTitle: 'HSK 1',
      badge: 'Bài 1 – Bài 15',
      desc: 'Trọn bộ 15 bài HSK 1: chào hỏi, gia đình, thời gian, mua sắm, thời tiết và sinh hoạt hằng ngày.',
      lessonRange: '15 bài (Bài 1–15)',
      courseSlug: 'hsk1'
    },
    {
      id: 'hsk2',
      title: 'HSK 2 · Trọn khóa',
      shortTitle: 'HSK 2',
      badge: 'Bài 1 – Bài 15',
      desc: 'Trọn bộ 15 bài HSK 2: ăn uống, đi lại, du lịch, so sánh, sở thích và kế hoạch.',
      lessonRange: '15 bài (Bài 1–15)',
      courseSlug: 'hsk2'
    },
    {
      id: 'hsk3',
      title: 'HSK 3 · Trọn khóa',
      shortTitle: 'HSK 3',
      badge: 'Bài 1 – Bài 18',
      desc: 'Trọn bộ 18 bài HSK 3: bổ ngữ kết quả, xu hướng, khả năng, câu chữ 把, câu bị động 被, sinh hoạt & du lịch.',
      lessonRange: '18 bài (Bài 1–18)',
      courseSlug: 'hsk3'
    },
    {
      id: 'hsk4-thuong',
      title: 'HSK 4 Thượng · 10 bài đầu',
      shortTitle: 'HSK 4 Thượng',
      badge: 'Bài 1 – Bài 10',
      desc: '10 bài đầu HSK 4: đời sống du học, thuê nhà, thanh toán số, ẩm thực, khám bệnh & công việc.',
      lessonRange: '10 bài (Bài 1–10)',
      courseSlug: 'hsk4-thuong'
    },
    {
      id: 'hsk4-ha',
      title: 'HSK 4 Hạ · 10 bài sau',
      shortTitle: 'HSK 4 Hạ',
      badge: 'Bài 11 – Bài 20',
      desc: '10 bài sau HSK 4: học tập suốt đời, gia đình, truyền thống, tuyển dụng, thể thao & nghệ thuật.',
      lessonRange: '10 bài (Bài 11–20)',
      courseSlug: 'hsk4-ha'
    }
  ];

  function buildCatalog() {
    var byKey = {};
    var byCourse = { 'hsk1': [], 'hsk2': [], 'hsk3': [], 'hsk4-thuong': [], 'hsk4-ha': [] };
    var allLessons = [];

    function registerLesson(courseId, courseShort, rawLesson, fillObj, dictArr, dictPyArr) {
      if (!rawLesson) return;
      var numStr = String(rawLesson.num);
      var key = courseId + ':' + numStr;
      var fillItems = (fillObj && Array.isArray(fillObj.items)) ? fillObj.items : [];
      var fillBank = (fillObj && Array.isArray(fillObj.bank)) ? fillObj.bank : [];
      var dicts = [];
      if (Array.isArray(dictArr)) {
        dictArr.forEach(function (d, dIdx) {
          if (Array.isArray(d) && d[0]) {
            dicts.push({
              zh: d[0],
              vi: d[1] || '',
              focus: d[2] || '',
              pyArr: (Array.isArray(dictPyArr) && Array.isArray(dictPyArr[dIdx])) ? dictPyArr[dIdx] : null
            });
          }
        });
      }

      var entry = {
        key: key,
        courseId: courseId,
        courseShort: courseShort,
        num: rawLesson.num,
        label: courseShort + ' · Bài ' + rawLesson.num,
        shortLabel: 'Bài ' + rawLesson.num,
        emoji: rawLesson.emoji || '📘',
        han: rawLesson.han || '',
        pinyin: rawLesson.pinyin || '',
        translation: rawLesson.translation || '',
        theme: rawLesson.theme || rawLesson.translation || '',
        vocab: Array.isArray(rawLesson.vocab) ? rawLesson.vocab : [],
        grammar: Array.isArray(rawLesson.grammar) ? rawLesson.grammar : [],
        fillBank: fillBank,
        fillItems: fillItems,
        dictations: dicts
      };
      byKey[key] = entry;
      byCourse[courseId].push(entry);
      allLessons.push(entry);
    }

    var h1 = window.lessonsHSK1 || [];
    var f1 = window.fillData1 || {};
    var d1 = window.dictations1 || {};
    var dp1 = (typeof dictPy1 !== 'undefined' && dictPy1) ? dictPy1 : (window.dictPy1 || {});
    h1.forEach(function (l) {
      var n = String(l.num);
      registerLesson('hsk1', 'HSK 1', l, f1[n], d1[n], dp1[n]);
    });

    var h2 = window.lessonsHSK2 || [];
    var f2 = window.fillData2 || {};
    var d2 = window.dictations2 || {};
    var dp2 = (typeof dictPy2 !== 'undefined' && dictPy2) ? dictPy2 : (window.dictPy2 || {});
    h2.forEach(function (l) {
      var n = String(l.num);
      registerLesson('hsk2', 'HSK 2', l, f2[n], d2[n], dp2[n]);
    });

    var h3 = window.lessonsHSK3 || [];
    var f3 = window.fillData3 || {};
    var d3 = window.dictations || {};
    var dp3 = (typeof dictPy3 !== 'undefined' && dictPy3) ? dictPy3 : (window.dictPy3 || {});
    h3.forEach(function (l) {
      var n = String(l.num);
      registerLesson('hsk3', 'HSK 3', l, f3[n], d3[n], dp3[n]);
    });

    var h4s = window.lessons4 || [];
    var d4s = window.dictations4 || {};
    var dp4s = window.dictPy4 || {};
    h4s.forEach(function (l) {
      var n = String(l.num);
      registerLesson('hsk4-thuong', 'HSK 4 Thượng', l, l.fill, d4s[n], dp4s[n]);
    });

    var h4x = window.lessons4xia || [];
    var d4x = window.dictationsX || {};
    var dp4x = window.dictPyX || {};
    h4x.forEach(function (l) {
      var n = String(l.num);
      registerLesson('hsk4-ha', 'HSK 4 Hạ', l, l.fill, d4x[n], dp4x[n]);
    });

    return {
      byKey: byKey,
      byCourse: byCourse,
      all: allLessons
    };
  }

  var CATALOG = buildCatalog();

  /* ---------- Lưu / đọc trạng thái lựa chọn bài ôn ---------- */
  function loadSavedPrefs() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (e) {}
  }

  /* ---------- Lưu / khôi phục bài thi đang làm dở (FIX 2) ----------
     Snapshot riêng dưới key 'hsk.customReview.exam.v1', tách khỏi key prefs
     nên lựa chọn bài + cấp độ vẫn giữ nguyên. Chỉ lưu trường vô hướng
     (scalar / mảng scalar); vocabRef KHÔNG được lưu (đó là tham chiếu tới
     object từ vựng trong CATALOG) mà chỉ lưu vocabWord (chữ Hán của từ),
     khi khôi phục sẽ tra lại bằng lessonKey + vocabWord. Nếu tra không thấy
     (dữ liệu đổi giữa các phiên bản), dựng object tối thiểu từ các trường
     prompt đã lưu để hiển thị và chấm SRS vẫn chạy được. */
  var EXAM_FIELDS = ['num', 'sectionId', 'sectionTitle', 'kind', 'subKind', 'typeBadge', 'lessonKey', 'lessonLabel', 'courseId', 'lessonNum', 'promptTag', 'hanPrompt', 'pyPrompt', 'posPrompt', 'contextZh', 'contextPy', 'contextVi', 'viPrompt', 'audioText', 'options', 'answer', 'userChoice', 'userText', 'checked', 'isCorrect', 'explain', 'sentence', 'hintVi', 'fullSentence', 'fullPinyin', 'optionPinyins', 'isHanOptions', 'correctWord', 'grammarPoint', 'required', 'minLength', 'model', 'modelPinyin', 'inputMode', 'feedbackMsg', 'targetZh', 'targetVi', 'focusPoints', 'pyArr', 'tiles', 'usedTileIds', 'showViHint'];

  function copyScalarArray(arr) {
    if (!Array.isArray(arr)) return arr;
    return arr.map(function (v) {
      if (v && typeof v === 'object') {
        var o = {};
        Object.keys(v).forEach(function (k) { o[k] = v[k]; });
        return o;
      }
      return v;
    });
  }

  function serializeQuestion(q) {
    var out = {};
    EXAM_FIELDS.forEach(function (f) {
      if (Object.prototype.hasOwnProperty.call(q, f) && q[f] !== undefined) {
        out[f] = Array.isArray(q[f]) ? copyScalarArray(q[f]) : q[f];
      }
    });
    out.vocabWord = (q.vocabRef && q.vocabRef.word) ? q.vocabRef.word : null;
    return out;
  }

  function lookupVocab(lessonKey, vocabWord) {
    var lesson = CATALOG.byKey[lessonKey];
    if (!lesson || !vocabWord) return null;
    var found = (lesson.vocab || []).filter(function (v) { return v.word === vocabWord; });
    return found.length ? found[0] : null;
  }

  function deserializeQuestion(sq) {
    var q = {};
    EXAM_FIELDS.forEach(function (f) {
      if (Object.prototype.hasOwnProperty.call(sq, f) && sq[f] !== undefined) {
        q[f] = Array.isArray(sq[f]) ? copyScalarArray(sq[f]) : sq[f];
      }
    });
    if (q.userChoice === undefined) q.userChoice = null;
    if (q.userText === undefined) q.userText = '';
    if (q.checked === undefined) q.checked = false;
    if (q.isCorrect === undefined) q.isCorrect = false;
    if (q.kind === 'fill_grammar' && q.inputMode === undefined) q.inputMode = 'choice';
    if (q.kind === 'dictation') {
      if (!Array.isArray(q.tiles)) q.tiles = [];
      if (!Array.isArray(q.usedTileIds)) q.usedTileIds = [];
      if (q.showViHint === undefined) q.showViHint = false;
    }
    var vocabWord = sq.vocabWord || null;
    if (vocabWord) {
      q.vocabRef = lookupVocab(q.lessonKey, vocabWord) || {
        word: vocabWord,
        pinyin: q.pyPrompt || '',
        meaning: q.viPrompt || '',
        pos: q.posPrompt || '',
        example: q.contextZh || '',
        examplePinyin: q.contextPy || '',
        exampleVi: q.contextVi || ''
      };
    } else {
      q.vocabRef = null;
    }
    return q;
  }

  function snapshotExam() {
    if (!state || state.screen !== 'exam' || state.submitted || !state.questions.length) return null;
    return {
      version: EXAM_VERSION,
      level: state.level,
      selectedKeys: (state.selectedKeys || []).slice(),
      scopeTitle: state.activeScopeTitle || '',
      startedAt: state.startedAt,
      elapsedSec: state.elapsedSec,
      currentIndex: state.currentIndex,
      examLayout: state.examLayout,
      questions: state.questions.map(serializeQuestion)
    };
  }

  function saveExamSnapshot() {
    try {
      var snap = snapshotExam();
      if (!snap) return;
      localStorage.setItem(EXAM_KEY, JSON.stringify(snap));
    } catch (e) {}
  }

  function clearExamSnapshot() {
    try { localStorage.removeItem(EXAM_KEY); } catch (e) {}
  }

  function isValidExamSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return false;
    if (snap.version !== EXAM_VERSION) return false;
    if (!LEVELS[snap.level]) return false;
    if (!Array.isArray(snap.selectedKeys) || !snap.selectedKeys.length) return false;
    for (var s = 0; s < snap.selectedKeys.length; s++) {
      if (typeof snap.selectedKeys[s] !== 'string' || !CATALOG.byKey[snap.selectedKeys[s]]) return false;
    }
    if (!Array.isArray(snap.questions) || !snap.questions.length) return false;
    if (typeof snap.startedAt !== 'number' || !isFinite(snap.startedAt)) return false;
    if (typeof snap.elapsedSec !== 'number' || !isFinite(snap.elapsedSec) || snap.elapsedSec < 0) return false;
    if (typeof snap.currentIndex !== 'number' || !isFinite(snap.currentIndex)) return false;
    var age = Date.now() - snap.startedAt;
    if (age > EXAM_TTL_MS || age < -60 * 1000) return false;
    for (var i = 0; i < snap.questions.length; i++) {
      var q = snap.questions[i];
      if (!q || typeof q !== 'object') return false;
      if (typeof q.num !== 'number' || typeof q.kind !== 'string' || !q.kind) return false;
      if (typeof q.lessonKey !== 'string' || !CATALOG.byKey[q.lessonKey]) return false;
    }
    return true;
  }

  /* Đọc snapshot, bỏ lặng nếu hết hạn (quá 24h) hoặc dữ liệu đã đổi
     (lessonKey không còn trong CATALOG): xóa key và trả null để về màn
     hình thiết lập bình thường, không báo lỗi. */
  function loadValidExamSnapshot() {
    var raw = null;
    try { raw = localStorage.getItem(EXAM_KEY); } catch (e) { return null; }
    if (!raw) return null;
    var snap = null;
    try { snap = JSON.parse(raw); } catch (e) { snap = null; }
    if (!isValidExamSnapshot(snap)) {
      clearExamSnapshot();
      return null;
    }
    return snap;
  }

  function formatResumeElapsed(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    return (h < 10 ? '0' + h : String(h)) + ':' + (m < 10 ? '0' + m : String(m));
  }

  function resumeAnsweredCount(snap) {
    return (snap.questions || []).filter(function (q) { return !!q.checked; }).length;
  }

  /* ---------- Thuật toán lấy mẫu phân tầng (Stratified Sampling) ----------
     Đảm bảo mỗi bài học trong nhóm được chọn đều có số câu hỏi phân bổ đều nhau. */
  function pickStratified(lessonsList, count, extractorFn, dedupeFn) {
    var seenKeys = {};
    var buckets = lessonsList.map(function (lesson) {
      var rawItems = extractorFn(lesson) || [];
      return {
        lesson: lesson,
        items: shuffle(rawItems.slice())
      };
    }).filter(function (b) { return b.items.length > 0; });

    if (!buckets.length) return [];
    buckets = shuffle(buckets);

    var picked = [];
    var ptrs = buckets.map(function () { return 0; });
    var safety = 0;

    while (picked.length < count && safety < 500) {
      safety++;
      var addedInPass = false;
      for (var b = 0; b < buckets.length && picked.length < count; b++) {
        var bucket = buckets[b];
        while (ptrs[b] < bucket.items.length) {
          var cand = bucket.items[ptrs[b]];
          ptrs[b]++;
          if (dedupeFn) {
            var dk = dedupeFn(cand);
            if (dk && seenKeys[dk]) continue;
            if (dk) seenKeys[dk] = true;
          }
          picked.push({ lesson: bucket.lesson, data: cand });
          addedInPass = true;
          break;
        }
      }
      if (!addedInPass) break;
    }
    return shuffle(picked);
  }

  /* ---------- Kiểm tra câu tự viết ngữ pháp (tương thích engine.js) ---------- */
  function checkGrammarAnswer(item, userRaw) {
    var clean = normalizeChinese(userRaw);
    if (!clean) {
      return { ok: false, msg: 'Bạn hãy chọn phương án đúng hoặc gõ câu tiếng Trung vào ô trả lời nhé.' };
    }
    if (clean === normalizeChinese(item.model)) {
      return { ok: true, msg: 'Chính xác! Câu trả lời khớp hoàn toàn với đáp án chuẩn.' };
    }
    var reqs = item.required || [];
    for (var i = 0; i < reqs.length; i++) {
      var rClean = normalizeChinese(reqs[i]);
      if (rClean && clean.indexOf(rClean) === -1) {
        return { ok: false, msg: 'Câu cần sử dụng điểm ngữ pháp bắt buộc: “' + reqs[i] + '”.' };
      }
    }
    if (item.minLength && clean.length < item.minLength) {
      return { ok: false, msg: 'Câu trả lời hơi ngắn (cần ít nhất ' + item.minLength + ' chữ Hán để trọn ý).' };
    }
    return { ok: true, msg: 'Hợp lệ! Bạn đã vận dụng đúng cấu trúc “' + (item.grammarPoint || '') + '”.' };
  }

  /* ---------- Chọn phương án nhiễu cùng loại, cân độ dài, không trùng nghĩa ---------- */
  function pickDistractors(pool, correct, keyFn, scoreFn) {
    var seen = {};
    seen[String(correct)] = true;
    var cands = [];
    shuffle(pool || []).forEach(function (item) {
      var k = keyFn(item);
      if (!k || seen[k]) return;
      seen[k] = true;
      cands.push({ item: item, key: k, score: scoreFn ? scoreFn(item) : 0 });
    });
    cands.sort(function (a, b) { return a.score - b.score; });
    return cands.slice(0, 3).map(function (c) { return c.key; });
  }

  /* Xếp đáp án đúng vào vị trí xoay vòng để phân bố A, B, C, D đều nhau. */
  function placeOptions(wrongOpts, correct, seedIdx) {
    var opts = (wrongOpts || []).slice(0, 3);
    var pos = ((seedIdx % 4) + 4) % 4;
    if (pos > opts.length) pos = opts.length;
    opts.splice(pos, 0, correct);
    return { options: opts, answer: opts.indexOf(correct) };
  }

  /* ---------- Tạo 4 phương án cho câu Ngữ pháp (để vừa chọn trắc nghiệm vừa gõ được) ---------- */
  function buildGrammarOptions(item, lesson, allSelectedLessons, seedIdx) {
    var correct = String(item.model || '').trim();
    var distractors = [];
    var seen = {};
    seen[normalizeChinese(correct)] = true;

    function addCand(str) {
      var s = String(str || '').trim();
      var k = normalizeChinese(s);
      if (s && k && !seen[k]) {
        seen[k] = true;
        distractors.push(s);
      }
    }

    // Tạo phương án nhiễu ngữ pháp hợp lý (đảo trật tự hoặc thay từ khóa sai thường gặp)
    var reqRaw = (item.required && item.required[0]) ? item.required[0] : '';
    var req = Array.isArray(reqRaw) ? String(reqRaw[0] || '') : String(reqRaw || '');
    if (correct.length <= 5) {
      // Câu điền từ ngữ pháp ngắn: nhiễu lấy từ chính các bài đã chọn (đúng trình độ,
      // không mượn từ khóa trên), ưu tiên cùng độ dài với đáp án để không lộ đáp án.
      var shortPool = [];
      allSelectedLessons.forEach(function (l) {
        (l.fillBank || []).forEach(function (b) { if (b.w) shortPool.push(b.w); });
        (l.vocab || []).forEach(function (v) { if (v.word) shortPool.push(v.word); });
        (l.fillItems || []).forEach(function (fi) {
          if (fi.type === 'grammar' && fi.model && String(fi.model).length <= 5) shortPool.push(String(fi.model));
        });
      });
      pickDistractors(shortPool, correct, function (w) { return w; }, function (w) {
        return Math.abs(String(w).length - correct.length) * 10 + Math.random();
      }).forEach(addCand);
    } else {
      // Câu hoàn chỉnh vế ngữ pháp: lấy model của các câu ngữ pháp khác cùng bài / nhóm bài và tạo biến thể sai ngữ pháp
      if (req && correct.indexOf(req) >= 0) {
        var stripped = correct.replace(req, '');
        if (stripped.length >= 3) {
          addCand(stripped + req);
        }
      }
      if (correct.indexOf('也') >= 0) addCand(correct.replace('也', '但是'));
      if (correct.indexOf('就') >= 0) addCand(correct.replace('就', '才'));
      if (correct.indexOf('才') >= 0) addCand(correct.replace('才', '就'));
      if (correct.indexOf('把') >= 0) {
        var baSwap = correct.replace(/把([^，。]{1,4})([看写做洗放拿改读学完好]+)/, '$2把$1');
        if (baSwap !== correct) addCand(baSwap);
      }

      var otherGrammarModels = [];
      allSelectedLessons.forEach(function (l) {
        (l.fillItems || []).forEach(function (fi) {
          if (fi.type === 'grammar' && fi.model && fi.model.length > 4) {
            otherGrammarModels.push(fi.model);
          }
        });
      });
      pickDistractors(otherGrammarModels, correct, function (m) { return m; }, function (m) {
        return Math.abs(String(m).length - correct.length) + Math.random();
      }).forEach(function (m) {
        if (distractors.length < 3) addCand(m);
      });
    }

    return placeOptions(distractors.slice(0, 3), correct, seedIdx || 0);
  }

  /* ---------- Tách câu chữ Hán thành các mảnh ghép từ (Word Bank) cho Phần III Nghe chép ---------- */
  function buildDictationTiles(hanSentence, lessonVocab, allVocabPool) {
    var cleanSent = String(hanSentence || '').replace(/[，。！？、；：“”‘’（）()《》【】…—,.!?;:'"\s]/g, '');
    if (!cleanSent) return [];

    // Ưu tiên tách theo từ vựng có trong bài (2-4 chữ), phần còn lại tách cụm 1-2 chữ
    var knownWords = (lessonVocab || [])
      .map(function (v) { return String(v.word || '').trim(); })
      .filter(function (w) { return w.length >= 2 && w.length <= 4; })
      .sort(function (a, b) { return b.length - a.length; });

    var segments = [];
    var i = 0;
    while (i < cleanSent.length) {
      var matched = '';
      for (var k = 0; k < knownWords.length; k++) {
        var kw = knownWords[k];
        if (cleanSent.slice(i, i + kw.length) === kw) {
          matched = kw;
          break;
        }
      }
      if (matched) {
        segments.push(matched);
        i += matched.length;
      } else {
        var step = (cleanSent.length - i >= 2 && segments.length < 9) ? 2 : 1;
        segments.push(cleanSent.slice(i, i + step));
        i += step;
      }
    }

    // Thêm 2 mảnh gây nhiễu nhẹ từ từ vựng trong nhóm bài
    var distractors = [];
    var shuffledVocab = shuffle(allVocabPool || []);
    for (var v = 0; v < shuffledVocab.length && distractors.length < 2; v++) {
      var w = String(shuffledVocab[v].word || '').trim();
      if (w && cleanSent.indexOf(w) === -1 && w.length <= 2) {
        distractors.push(w);
      }
    }

    return shuffle(segments.concat(distractors)).map(function (txt, idx) {
      return { id: 'tile_' + idx, text: txt };
    });
  }

  /* ---------- 3 cấp độ đề (cùng logic sinh đề, chỉ tăng số câu) ----------
     hanToVi/viToHan/hanToPy: số câu Phần I theo từng dạng;
     bank/grammar: số câu Phần II; dict: số câu Phần III. */
  var LEVELS = {
    jiandan:  { id: 'jiandan',  label: '简单', py: 'jiǎndān',  total: 20, hanToVi: 3, viToHan: 3, hanToPy: 3, bank: 5,  grammar: 3, dict: 3 },
    zhongdeng:{ id: 'zhongdeng',label: '中等', py: 'zhōngděng', total: 30, hanToVi: 5, viToHan: 5, hanToPy: 4, bank: 7,  grammar: 5, dict: 4 },
    kunnan:   { id: 'kunnan',   label: '困难', py: 'kùnnán',   total: 45, hanToVi: 7, viToHan: 7, hanToPy: 6, bank: 11, grammar: 7, dict: 7 }
  };
  /* Riêng HSK 1, HSK 2: đề ngắn hơn, vừa sức người mới, vẫn đủ 3 phần. */
  var LEVELS_BEGINNER = {
    jiandan:  { id: 'jiandan',  label: '简单', py: 'jiǎndān',  total: 15, hanToVi: 2, viToHan: 2, hanToPy: 2, bank: 4, grammar: 2, dict: 3 },
    zhongdeng:{ id: 'zhongdeng',label: '中等', py: 'zhōngděng', total: 20, hanToVi: 3, viToHan: 3, hanToPy: 3, bank: 5, grammar: 3, dict: 3 },
    kunnan:   { id: 'kunnan',   label: '困难', py: 'kùnnán',   total: 30, hanToVi: 4, viToHan: 4, hanToPy: 4, bank: 7, grammar: 5, dict: 6 }
  };
  function isBeginnerOnly(lessons) {
    return !!lessons && lessons.length > 0 && lessons.every(function (l) {
      return l.courseId === 'hsk1' || l.courseId === 'hsk2';
    });
  }
  function levelConfig(id, lessons) {
    var table = isBeginnerOnly(lessons) ? LEVELS_BEGINNER : LEVELS;
    return table[id] || table.jiandan;
  }

  /* ==========================================================================
     SINH ĐỀ ÔN TẬP TỔNG HỢP THEO CẤP ĐỘ (5 điểm/câu)
     ========================================================================== */
  function generateExam(selectedLessons, levelId) {
    var cfg = levelConfig(levelId, selectedLessons);
    var allVocab = [];
    selectedLessons.forEach(function (l) {
      (l.vocab || []).forEach(function (v) {
        allVocab.push({ lesson: l, vocab: v });
      });
    });

    var allMeanings = allVocab.map(function (x) { return x.vocab.meaning; }).filter(Boolean);
    var allWords = allVocab.map(function (x) { return x.vocab.word; }).filter(Boolean);
    var allPinyins = allVocab.map(function (x) { return x.vocab.pinyin; }).filter(Boolean);

    var questions = [];
    var qNumber = 1;

    /* ----- PHẦN I: TỪ VỰNG & PHIÊN ÂM ----- */
    var vocabPicks = pickStratified(selectedLessons, cfg.hanToVi + cfg.viToHan + cfg.hanToPy, function (l) { return l.vocab || []; },
      function (v) { return v.word; });

    vocabPicks.forEach(function (pick, idx) {
      var l = pick.lesson;
      var v = pick.data;
      var subType = idx < cfg.hanToVi ? 'han_to_vi' : (idx < cfg.hanToVi + cfg.viToHan ? 'vi_to_han' : 'han_to_py');

      if (subType === 'han_to_vi') {
        var wrongVi = pickDistractors(allVocab, v.meaning,
          function (x) { return x.vocab.meaning; },
          function (x) {
            return (x.vocab.pos === v.pos ? 0 : 100) +
              Math.abs(String(x.vocab.meaning).length - String(v.meaning).length) + Math.random();
          });
        var packVi = placeOptions(wrongVi, v.meaning, qNumber);
        var optsVi = packVi.options;
        questions.push({
          num: qNumber++,
          sectionId: 'part1',
          sectionTitle: 'Phần I · Từ vựng & Phiên âm',
          kind: 'mcq',
          subKind: 'han_to_vi',
          typeBadge: 'Từ vựng · Nghĩa tiếng Việt',
          lessonKey: l.key,
          lessonLabel: l.label,
          courseId: l.courseId,
          lessonNum: l.num,
          vocabRef: v,
          promptTag: 'Chọn nghĩa tiếng Việt đúng của từ trong ngữ cảnh:',
          hanPrompt: v.word,
          pyPrompt: v.pinyin,
          posPrompt: v.pos || '',
          contextZh: v.example || '',
          contextPy: v.examplePinyin || '',
          contextVi: v.exampleVi || '',
          audioText: v.word,
          options: optsVi,
          answer: packVi.answer,
          userChoice: null,
          checked: false,
          isCorrect: false,
          explain: '“' + v.word + '” (' + v.pinyin + (v.pos ? ' · ' + v.pos : '') + ') nghĩa là: ' + v.meaning + '.' +
                   (v.example ? ' Ví dụ: ' + v.example + ' (' + v.exampleVi + ')' : '')
        });
      } else if (subType === 'vi_to_han') {
        var wrongHanItems = pickDistractors(allVocab, v.word,
          function (x) { return x.vocab.word; },
          function (x) {
            return (x.vocab.pos === v.pos ? 0 : 100) +
              Math.abs(String(x.vocab.word).length - String(v.word).length) * 10 + Math.random();
          });
        var packHan = placeOptions(wrongHanItems, v.word, qNumber);
        var optsHan = packHan.options;
        var pyByWord = {};
        allVocab.forEach(function (x) { if (!pyByWord[x.vocab.word]) pyByWord[x.vocab.word] = x.vocab.pinyin || ''; });
        var maskedEx = v.example && v.example.indexOf(v.word) >= 0
          ? v.example.replace(v.word, '＿＿')
          : '';
        questions.push({
          num: qNumber++,
          sectionId: 'part1',
          sectionTitle: 'Phần I · Từ vựng & Phiên âm',
          kind: 'mcq',
          subKind: 'vi_to_han',
          typeBadge: 'Từ vựng · Nhận diện chữ Hán',
          lessonKey: l.key,
          lessonLabel: l.label,
          courseId: l.courseId,
          lessonNum: l.num,
          vocabRef: v,
          promptTag: 'Chọn từ chữ Hán khớp với nghĩa và câu ví dụ sau:',
          viPrompt: v.meaning,
          posPrompt: v.pos || '',
          contextZh: maskedEx,
          contextVi: v.exampleVi || '',
          audioText: v.word,
          options: optsHan,
          optionPinyins: optsHan.map(function (w) { return pyByWord[w] || ''; }),
          isHanOptions: true,
          answer: packHan.answer,
          userChoice: null,
          checked: false,
          isCorrect: false,
          explain: 'Đáp án đúng là “' + v.word + '” (' + v.pinyin + ') — ' + v.meaning + '.' +
                   (v.example ? ' Câu hoàn chỉnh: ' + v.example : '')
        });
      } else {
        var pyPack = makePinyinOptions(v.pinyin, allPinyins);
        var pyWrong = pyPack.options.filter(function (o) { return o !== v.pinyin; });
        pyPack = placeOptions(pyWrong, v.pinyin, qNumber);
        questions.push({
          num: qNumber++,
          sectionId: 'part1',
          sectionTitle: 'Phần I · Từ vựng & Phiên âm',
          kind: 'mcq',
          subKind: 'han_to_py',
          typeBadge: 'Ngữ âm · Chuẩn Pinyin & Thanh điệu',
          lessonKey: l.key,
          lessonLabel: l.label,
          courseId: l.courseId,
          lessonNum: l.num,
          vocabRef: v,
          promptTag: 'Chọn phiên âm Pinyin đúng dấu thanh cho từ sau:',
          hanPrompt: v.word,
          viPrompt: v.meaning,
          posPrompt: v.pos || '',
          audioText: v.word,
          options: pyPack.options,
          answer: pyPack.answer,
          userChoice: null,
          checked: false,
          isCorrect: false,
          explain: '“' + v.word + '” đọc chuẩn là “' + v.pinyin + '” (' + v.meaning + ').'
        });
      }
    });

    /* ----- PHẦN II: ĐIỀN TỪ & NGỮ PHÁP TRỌNG TÂM ----- */
    // Câu Điền từ vào chỗ trống (type === 'bank')
    var bankPicks = pickStratified(selectedLessons, cfg.bank, function (l) {
      return (l.fillItems || []).filter(function (it) { return it.type === 'bank'; });
    }, function (it) { return it.sentence; });

    bankPicks.forEach(function (pick) {
      var l = pick.lesson;
      var item = pick.data;
      var bankWords = (l.fillBank || []).map(function (b) { return b.w; }).filter(Boolean);
      var wrongWords = pickDistractors(bankWords.concat(allWords), item.answer,
        function (w) { return w; },
        function (w) {
          return (bankWords.indexOf(w) >= 0 ? 0 : 100) +
            Math.abs(String(w).length - String(item.answer).length) * 10 + Math.random();
        });
      var packBank = placeOptions(wrongWords, item.answer, qNumber);
      var opts = packBank.options;
      var pyLookup = {};
      (l.fillBank || []).forEach(function (b) { pyLookup[b.w] = b.py; });
      allVocab.forEach(function (x) { if (!pyLookup[x.vocab.word]) pyLookup[x.vocab.word] = x.vocab.pinyin || ''; });

      var matchedVocab = (l.vocab || []).find(function (v) { return v.word === item.answer; }) || null;

      questions.push({
        num: qNumber++,
        sectionId: 'part2',
        sectionTitle: 'Phần II · Điền từ & Ngữ pháp trọng tâm',
        kind: 'fill_bank',
        typeBadge: 'Điền từ vào chỗ trống',
        lessonKey: l.key,
        lessonLabel: l.label,
        courseId: l.courseId,
        lessonNum: l.num,
        vocabRef: matchedVocab,
        promptTag: 'Chọn từ thích hợp điền vào chỗ trống (＿＿):',
        sentence: item.sentence,
        hintVi: item.hintVi || '',
        fullSentence: item.fullSentence || item.sentence.replace('＿＿', item.answer),
        fullPinyin: item.fullPinyin || '',
        audioText: item.fullSentence || item.sentence.replace('＿＿', item.answer),
        options: opts,
        optionPinyins: opts.map(function (w) { return pyLookup[w] || ''; }),
        isHanOptions: true,
        answer: packBank.answer,
        correctWord: item.answer,
        userChoice: null,
        checked: false,
        isCorrect: false,
        explain: 'Câu hoàn chỉnh: “' + (item.fullSentence || '') + '” (' + (item.fullPinyin || '') + ') — ' + (item.hintVi || '')
      });
    });

    // Câu Hoàn thành câu Ngữ pháp (type === 'grammar')
    var grammarPicks = pickStratified(selectedLessons, cfg.grammar, function (l) {
      return (l.fillItems || []).filter(function (it) { return it.type === 'grammar'; });
    }, function (it) { return it.sentence; });

    grammarPicks.forEach(function (pick) {
      var l = pick.lesson;
      var item = pick.data;
      var gPack = buildGrammarOptions(item, l, selectedLessons, qNumber);
      var fullSample = String(item.sentence || '').replace('＿＿', item.model || '');

      questions.push({
        num: qNumber++,
        sectionId: 'part2',
        sectionTitle: 'Phần II · Điền từ & Ngữ pháp trọng tâm',
        kind: 'fill_grammar',
        typeBadge: 'Ngữ pháp · ' + (item.grammarPoint || 'Vận dụng cấu trúc'),
        lessonKey: l.key,
        lessonLabel: l.label,
        courseId: l.courseId,
        lessonNum: l.num,
        promptTag: 'Hoàn thành chỗ trống theo điểm ngữ pháp yêu cầu (chọn phương án đúng hoặc tự gõ):',
        grammarPoint: item.grammarPoint || '',
        sentence: item.sentence,
        hintVi: item.hintVi || '',
        required: item.required || [],
        minLength: item.minLength || 2,
        model: item.model || '',
        modelPinyin: item.modelPinyin || '',
        fullSentence: fullSample,
        audioText: fullSample,
        options: gPack.options,
        optionPinyins: gPack.options.map(function (w) {
          if (w === item.model) return item.modelPinyin || '';
          var hit = null;
          allVocab.forEach(function (x) { if (!hit && x.vocab.word === w) hit = x.vocab; });
          return hit ? (hit.pinyin || '') : '';
        }),
        isHanOptions: true,
        answer: gPack.answer,
        inputMode: 'choice', // 'choice' | 'type'
        userChoice: null,
        userText: '',
        checked: false,
        isCorrect: false,
        feedbackMsg: '',
        explain: 'Đáp án chuẩn: “' + (item.model || '') + '” (' + (item.modelPinyin || '') + '). Câu đầy đủ: ' + fullSample
      });
    });

    /* ----- PHẦN III: NGHE CHÉP CÂU HÁN TỰ ----- */
    var dictPicks = pickStratified(selectedLessons, cfg.dict, function (l) { return l.dictations || []; },
      function (d) { return d.zh; });

    dictPicks.forEach(function (pick) {
      var l = pick.lesson;
      var dData = pick.data;
      var vocabPool = allVocab.map(function (x) { return x.vocab; });
      var tiles = buildDictationTiles(dData.zh, l.vocab, vocabPool);

      questions.push({
        num: qNumber++,
        sectionId: 'part3',
        sectionTitle: 'Phần III · Nghe chép câu Hán tự',
        kind: 'dictation',
        typeBadge: 'Nghe chép câu · 听写句子',
        lessonKey: l.key,
        lessonLabel: l.label,
        courseId: l.courseId,
        lessonNum: l.num,
        promptTag: 'Nghe câu tiếng Trung và gõ lại câu chữ Hán (hoặc bấm ghép các từ bên dưới):',
        targetZh: dData.zh,
        targetVi: dData.vi || '',
        focusPoints: dData.focus || '',
        pyArr: dData.pyArr || null,
        audioText: dData.zh,
        tiles: tiles,
        usedTileIds: [],
        userText: '',
        showViHint: false,
        checked: false,
        isCorrect: false,
        explain: dData.vi || ''
      });
    });

    return questions;
  }

  /* ==========================================================================
     STATE & GIAO DIỆN CHÍNH CỦA TRANG ÔN TẬP TỰ CHỌN
     ========================================================================== */
  var saved = loadSavedPrefs();
  var defaultSelectedKeys = (saved && Array.isArray(saved.selectedKeys) && saved.selectedKeys.length >= 2)
    ? saved.selectedKeys.filter(function (k) { return !!CATALOG.byKey[k]; })
    : ['hsk3:12', 'hsk3:13', 'hsk3:14'];
  if (defaultSelectedKeys.length < 2) {
    defaultSelectedKeys = ['hsk3:12', 'hsk3:13', 'hsk3:14'];
  }
  var defaultLevel = (saved && LEVELS[saved.level]) ? saved.level : 'jiandan';

  var state = {
    topMode: 'custom',            // 'custom' | 'srs'
    screen: 'setup',              // 'setup' | 'exam' | 'result'
    courseFilter: String(defaultSelectedKeys[0] || 'hsk3').split(':')[0] || 'hsk3', // 'hsk3' | 'hsk4-thuong' | 'hsk4-ha' | 'all'
    selectedKeys: defaultSelectedKeys,
    level: defaultLevel,          // 'jiandan' | 'zhongdeng' | 'kunnan'
    activeScopeTitle: '',
    examLayout: 'single',         // 'single' (Từng câu) | 'sheet' (Toàn bộ đề)
    questions: [],
    currentIndex: 0,
    startedAt: 0,
    elapsedSec: 0,
    timerId: null,
    submitted: false,
    awardedExam: false,
    showPinyin: true,
    pendingResume: null           // snapshot bài thi dở (FIX 2), null khi không có
  };

  function persistSelected() {
    savePrefs({
      selectedKeys: state.selectedKeys,
      level: state.level
    });
  }

  function getSelectedLessons() {
    return state.selectedKeys
      .map(function (k) { return CATALOG.byKey[k]; })
      .filter(Boolean);
  }

  function formatDuration(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' + m : String(m)) + ':' + (r < 10 ? '0' + r : String(r));
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startTimer() {
    startTimerWith(Date.now(), 0);
  }

  function startTimerWith(startedAt, elapsedSec) {
    stopTimer();
    state.startedAt = startedAt;
    state.elapsedSec = elapsedSec;
    state.timerId = setInterval(function () {
      if (state.screen !== 'exam' || state.submitted) return;
      state.elapsedSec = Math.floor((Date.now() - state.startedAt) / 1000);
      var el = $('#crTimerVal');
      if (el) el.textContent = formatDuration(state.elapsedSec);
    }, 1000);
  }

  /* ---------- Chuyển đổi giữa 2 tab lớn: Ôn tập Tự chọn & Ôn tập SRS ---------- */
  function setTopMode(mode, skipHash) {
    state.topMode = (mode === 'srs') ? 'srs' : 'custom';
    var btnCustom = $('#modeCustomBtn');
    var btnSrs = $('#modeSrsBtn');
    var viewCustom = $('#customReviewView');
    var viewSrs = $('#srsView');
    var sub = $('#reviewModeSub');

    if (btnCustom && btnSrs && viewCustom && viewSrs) {
      var isCustom = state.topMode === 'custom';
      btnCustom.classList.toggle('active', isCustom);
      btnCustom.setAttribute('aria-selected', isCustom ? 'true' : 'false');
      btnSrs.classList.toggle('active', !isCustom);
      btnSrs.setAttribute('aria-selected', !isCustom ? 'true' : 'false');
      viewCustom.hidden = !isCustom;
      viewSrs.hidden = isCustom;

      if (sub) {
        sub.textContent = isCustom
          ? 'Chọn ôn trọn khóa học (HSK 1, HSK 2, HSK 3, HSK 4 Thượng, HSK 4 Hạ) hoặc tự gom nhóm ít nhất 2 bài bất kỳ, rồi chọn cấp độ, hệ thống sẽ random một đề tổng hợp theo ngân hàng đề.'
          : 'Ôn lại đúng những từ và kỹ năng bạn còn yếu. Lịch ôn đơn giản: nhớ đúng thì giãn dần 1 → 3 → 7 → 14 → 30 ngày, chưa nhớ thì gặp lại sau khoảng 10 phút.';
      }
      if (!skipHash && window.history && window.history.replaceState) {
        var newHash = isCustom ? '#tu-chon' : '#srs';
        window.history.replaceState(null, '', window.location.pathname + window.location.search + newHash);
      }
    }
  }

  /* ---------- Mô tả phạm vi đề hiện tại ---------- */
  function computeScopeSummary(lessons) {
    if (!lessons.length) return 'Chưa chọn bài';
    var keys = lessons.map(function (l) { return l.key; });
    for (var c = 0; c < COURSE_META.length; c++) {
      var cm = COURSE_META[c];
      var courseLessons = CATALOG.byCourse[cm.id] || [];
      if (courseLessons.length === keys.length && courseLessons.every(function (cl) { return keys.indexOf(cl.key) >= 0; })) {
        return cm.title + ' (' + courseLessons.length + ' bài)';
      }
    }
    // Nhóm theo khóa
    var groups = {};
    lessons.forEach(function (l) {
      if (!groups[l.courseShort]) groups[l.courseShort] = [];
      groups[l.courseShort].push(l.num);
    });
    var parts = Object.keys(groups).map(function (cName) {
      return cName + ' · Bài ' + groups[cName].join(', ');
    });
    return parts.join(' + ') + ' (' + lessons.length + ' bài)';
  }

  /* ---------- Bắt đầu 1 đề mới ---------- */
  function startNewExam(customScopeTitle) {
    var selected = getSelectedLessons();
    if (selected.length < 2) return;
    clearExamSnapshot();
    state.pendingResume = null;
    persistSelected();
    state.activeScopeTitle = customScopeTitle || computeScopeSummary(selected);
    state.showPinyin = isBeginnerOnly(selected);
    state.questions = generateExam(selected, state.level);
    state.currentIndex = 0;
    state.submitted = false;
    state.awardedExam = false;
    state.screen = 'exam';
    startTimer();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- Tiếp tục bài thi đang làm dở từ snapshot (FIX 2) ----------
     Khôi phục đúng đề đã sinh (không random lại), vị trí, đáp án và trạng
     thái đã chấm; đồng hồ chạy tiếp từ startedAt gốc nên thời gian đã trôi
     trong lúc rời trang vẫn được tính. */
  function resumeExam(snap) {
    state.level = snap.level;
    state.selectedKeys = snap.selectedKeys.slice();
    state.activeScopeTitle = snap.scopeTitle || computeScopeSummary(getSelectedLessons());
    state.examLayout = (snap.examLayout === 'sheet') ? 'sheet' : 'single';
    state.showPinyin = isBeginnerOnly(getSelectedLessons());
    state.questions = snap.questions.map(deserializeQuestion);
    state.currentIndex = Math.min(Math.max(0, Math.floor(snap.currentIndex) || 0), state.questions.length - 1);
    state.submitted = false;
    state.awardedExam = false;
    state.screen = 'exam';
    state.pendingResume = null;
    var elapsed = Math.max(Math.floor((Date.now() - snap.startedAt) / 1000), snap.elapsedSec || 0, 0);
    startTimerWith(Date.now() - elapsed * 1000, elapsed);
    persistSelected();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- Chấm 1 câu hỏi ---------- */
  function evaluateQuestion(q) {
    if (!q) return false;
    if (q.kind === 'mcq' || q.kind === 'fill_bank') {
      if (q.userChoice == null) return false;
      q.checked = true;
      q.isCorrect = (q.userChoice === q.answer);
    } else if (q.kind === 'fill_grammar') {
      if (q.inputMode === 'type') {
        var check = checkGrammarAnswer(q, q.userText);
        if (!normalizeChinese(q.userText)) return false;
        q.checked = true;
        q.isCorrect = check.ok;
        q.feedbackMsg = check.msg;
      } else {
        if (q.userChoice == null) return false;
        q.checked = true;
        q.isCorrect = (q.userChoice === q.answer);
        q.feedbackMsg = q.isCorrect
          ? 'Chính xác! Bạn đã chọn đúng cấu trúc ngữ pháp chuẩn.'
          : 'Chưa chính xác. Hãy xem đáp án mẫu và điểm ngữ pháp bên dưới nhé.';
      }
    } else if (q.kind === 'dictation') {
      var uClean = normalizeChinese(q.userText);
      if (!uClean) return false;
      var tClean = normalizeChinese(q.targetZh);
      q.checked = true;
      q.isCorrect = (uClean === tClean);
    }

    // Nếu sai và câu có gắn từ vựng, tự động ghi vào SRS để ôn lại
    if (q.checked && !q.isCorrect && q.vocabRef && window.SRS && typeof window.SRS.recordWrong === 'function') {
      var skill = (q.subKind === 'han_to_py') ? 'tone' : (q.subKind === 'vi_to_han' ? 'hanzi' : 'meaning');
      try {
        window.SRS.recordWrong({
          word: q.vocabRef.word,
          pinyin: q.vocabRef.pinyin,
          meaning: q.vocabRef.meaning,
          pos: q.vocabRef.pos || '',
          example: q.vocabRef.example || '',
          examplePinyin: q.vocabRef.examplePinyin || '',
          exampleVi: q.vocabRef.exampleVi || '',
          course: q.courseId,
          lesson: q.lessonNum
        }, skill);
      } catch (e) {}
    }

    saveExamSnapshot();
    return true;
  }

  /* ---------- Nộp bài & Chấm toàn bộ đề ---------- */
  function submitFullExam() {
    stopTimer();
    state.questions.forEach(function (q) {
      if (!q.checked) {
        if (q.kind === 'mcq' || q.kind === 'fill_bank') {
          if (q.userChoice != null) {
            evaluateQuestion(q);
          } else {
            q.checked = true;
            q.isCorrect = false;
          }
        } else if (q.kind === 'fill_grammar') {
          if ((q.inputMode === 'type' && normalizeChinese(q.userText)) || (q.inputMode !== 'type' && q.userChoice != null)) {
            evaluateQuestion(q);
          } else {
            q.checked = true;
            q.isCorrect = false;
            q.feedbackMsg = 'Bạn đã bỏ trống câu này.';
          }
        } else if (q.kind === 'dictation') {
          if (normalizeChinese(q.userText)) {
            evaluateQuestion(q);
          } else {
            q.checked = true;
            q.isCorrect = false;
          }
        }
      }
    });

    state.submitted = true;
    state.screen = 'result';
    state.pendingResume = null;
    clearExamSnapshot();

    // Cộng điểm Bảng xếp hạng & Streak nếu có câu đúng
    var correctCount = state.questions.filter(function (q) { return q.isCorrect; }).length;
    if (!state.awardedExam && correctCount > 0) {
      state.awardedExam = true;
      if (window.Streak && typeof window.Streak.qualify === 'function') {
        try { window.Streak.qualify(); } catch (e) {}
      }
      if (window.LB && typeof window.LB.award === 'function') {
        var totalQ = state.questions.length || 1;
        var dayKey = typeof window.LB.todayKey === 'function' ? window.LB.todayKey() : 'today';
        var courseIds = {};
        state.questions.forEach(function (q) { if (q.courseId) courseIds[q.courseId] = true; });
        var courseList = Object.keys(courseIds);
        var courseKey = courseList.length === 1 ? courseList[0] : 'mixed';
        try { window.LB.award('srs', 'custom-review:' + courseKey + ':' + state.level + ':' + dayKey, correctCount, totalQ); } catch (e) {}
      }
    }

    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ==========================================================================
     RENDER MÀN HÌNH 1: THIẾT LẬP & GOM NHÓM BÀI ÔN TẬP (#crSetup)
     ========================================================================== */
  function renderSetupScreen() {
    var selectedLessons = getSelectedLessons();
    var selectedSet = {};
    state.selectedKeys.forEach(function (k) { selectedSet[k] = true; });

    var curFilter = state.courseFilter || 'hsk3';
    var visibleLessons = curFilter === 'all'
      ? CATALOG.all
      : (CATALOG.byCourse[curFilter] || []);

    // Presets thông minh theo khóa học đang xem
    var presetsHtml = '';
    if (curFilter === 'hsk1' || curFilter === 'hsk2') {
      presetsHtml =
        '<button type="button" class="cr-preset-btn" data-preset="' + curFilter + ':1,' + curFilter + ':2,' + curFilter + ':3,' + curFilter + ':4,' + curFilter + ':5">Bài 1–5</button>' +
        '<button type="button" class="cr-preset-btn" data-preset="' + curFilter + ':6,' + curFilter + ':7,' + curFilter + ':8,' + curFilter + ':9,' + curFilter + ':10">Bài 6–10</button>' +
        '<button type="button" class="cr-preset-btn" data-preset="' + curFilter + ':11,' + curFilter + ':12,' + curFilter + ':13,' + curFilter + ':14,' + curFilter + ':15">Bài 11–15</button>';
    } else if (curFilter === 'hsk3') {
      presetsHtml =
        '<button type="button" class="cr-preset-btn" data-preset="hsk3:1,hsk3:2,hsk3:3,hsk3:4,hsk3:5">Bài 1–5</button>' +
        '<button type="button" class="cr-preset-btn" data-preset="hsk3:6,hsk3:7,hsk3:8,hsk3:9,hsk3:10">Bài 6–10</button>' +
        '<button type="button" class="cr-preset-btn" data-preset="hsk3:11,hsk3:12,hsk3:13,hsk3:14,hsk3:15">Bài 11–15</button>' +
        '<button type="button" class="cr-preset-btn" data-preset="hsk3:16,hsk3:17,hsk3:18">Bài 16–18</button>';
    } else if (curFilter === 'hsk4-thuong') {
      presetsHtml =
        '<button type="button" class="cr-preset-btn" data-preset="hsk4-thuong:1,hsk4-thuong:2,hsk4-thuong:3,hsk4-thuong:4,hsk4-thuong:5">Bài 1–5</button>' +
        '<button type="button" class="cr-preset-btn" data-preset="hsk4-thuong:6,hsk4-thuong:7,hsk4-thuong:8,hsk4-thuong:9,hsk4-thuong:10">Bài 6–10</button>';
    } else if (curFilter === 'hsk4-ha') {
      presetsHtml =
        '<button type="button" class="cr-preset-btn" data-preset="hsk4-ha:11,hsk4-ha:12,hsk4-ha:13,hsk4-ha:14,hsk4-ha:15">Bài 11–15</button>' +
        '<button type="button" class="cr-preset-btn" data-preset="hsk4-ha:16,hsk4-ha:17,hsk4-ha:18,hsk4-ha:19,hsk4-ha:20">Bài 16–20</button>';
    }

    // Grid danh sách bài học dạng compact pill siêu gọn
    var lessonsGridHtml = visibleLessons.map(function (l) {
      var isSel = !!selectedSet[l.key];
      return (
        '<button type="button" class="cr-lesson-pill' + (isSel ? ' is-selected' : '') + '" data-toggle-lesson="' + esc(l.key) + '" aria-pressed="' + (isSel ? 'true' : 'false') + '" title="' + esc(l.label + ': ' + l.theme) + '">' +
          '<span class="cr-lp-check" aria-hidden="true">' + (isSel ? '✓' : '+') + '</span>' +
          '<span class="cr-lp-num">' + esc(l.shortLabel) + '</span>' +
          '<span class="cr-lp-han han">' + esc(l.han) + '</span>' +
        '</button>'
      );
    }).join('');

    // Chip các bài đang chọn
    var selectedChipsHtml = selectedLessons.length
      ? selectedLessons.map(function (l) {
          return (
            '<span class="cr-sel-chip">' +
              '<strong>' + esc(l.shortLabel) + '</strong> <small>' + esc(l.courseShort) + '</small>' +
              '<button type="button" class="cr-sel-remove" data-remove-lesson="' + esc(l.key) + '" aria-label="Bỏ chọn ' + esc(l.label) + '">×</button>' +
            '</span>'
          );
        }).join('')
      : '<span class="cr-sel-empty">Chưa chọn bài nào. Bấm chọn ít nhất 2 bài bên trên để tạo đề.</span>';

    var canStart = selectedLessons.length >= 2;
    var curLevel = levelConfig(state.level, selectedLessons);
    var levelTable = isBeginnerOnly(selectedLessons) ? LEVELS_BEGINNER : LEVELS;
    var levelSelectHtml = Object.keys(levelTable).map(function (lid) {
      var lv = levelTable[lid];
      return '<option value="' + lid + '"' + (state.level === lid ? ' selected' : '') + '>' + esc(lv.label) + ' · ' + lv.total + ' câu · ' + (lv.total * 5) + ' điểm</option>';
    }).join('');

    // Nút làm nhanh cả khóa đang xem
    var curCourseMeta = COURSE_META.find(function (m) { return m.id === curFilter; });
    var quickCourseBtnHtml = curCourseMeta
      ? '<button class="cr-btn-ghost cr-quick-course-btn" type="button" data-quick-course="' + esc(curCourseMeta.id) + '">⚡ Thi cả ' + esc(curCourseMeta.shortTitle) + '</button>'
      : '';

    // Banner tiếp tục bài thi đang làm dở (FIX 2): chỉ hiện khi có snapshot chưa nộp
    var resumeHtml = '';
    if (state.pendingResume) {
      var rs = state.pendingResume;
      var rsAnswered = resumeAnsweredCount(rs);
      var rsTotal = (rs.questions || []).length;
      var rsElapsed = formatResumeElapsed(Math.max(Math.floor((Date.now() - rs.startedAt) / 1000), rs.elapsedSec || 0));
      resumeHtml =
        '<section class="srs-block srs-panel cr-panel cr-resume-box" role="status">' +
          '<p class="cr-resume-text">Bạn có bài thi đang làm dở (' + rsAnswered + '/' + rsTotal + ' câu, ' + rsElapsed + '), Tiếp tục / Bỏ bài</p>' +
          '<div class="cr-resume-actions">' +
            '<button type="button" class="cr-btn-primary" data-resume-exam>Tiếp tục</button>' +
            '<button type="button" class="cr-btn-ghost" data-discard-exam>Bỏ bài</button>' +
          '</div>' +
        '</section>';
    }

    return (
      '<div class="cr-setup">' +
        resumeHtml +
        '<section class="srs-block srs-panel cr-panel" id="crCustomGroupSection">' +
          '<div class="cr-setup-head">' +
            '<div>' +
              '<h2 class="cr-setup-title">Chọn bài ôn tập</h2>' +
              '<p class="srs-note">Chọn khóa học hoặc bấm chọn nhanh các bài bạn muốn luyện đề tổng hợp, rồi chọn cấp độ bên dưới.</p>' +
            '</div>' +
          '</div>' +

          '<div class="cr-filter-bar">' +
            '<div class="cr-course-tabs" role="tablist" aria-label="Lọc bài học theo khóa">' +
              '<button type="button" class="cr-filter-tab' + (curFilter === 'hsk1' ? ' active' : '') + '" data-course-filter="hsk1">HSK 1 (15 bài)</button>' +
              '<button type="button" class="cr-filter-tab' + (curFilter === 'hsk2' ? ' active' : '') + '" data-course-filter="hsk2">HSK 2 (15 bài)</button>' +
              '<button type="button" class="cr-filter-tab' + (curFilter === 'hsk3' ? ' active' : '') + '" data-course-filter="hsk3">HSK 3 (18 bài)</button>' +
              '<button type="button" class="cr-filter-tab' + (curFilter === 'hsk4-thuong' ? ' active' : '') + '" data-course-filter="hsk4-thuong">HSK 4 Thượng (10 bài)</button>' +
              '<button type="button" class="cr-filter-tab' + (curFilter === 'hsk4-ha' ? ' active' : '') + '" data-course-filter="hsk4-ha">HSK 4 Hạ (10 bài)</button>' +
              '<button type="button" class="cr-filter-tab' + (curFilter === 'all' ? ' active' : '') + '" data-course-filter="all">Tất cả (68 bài)</button>' +
            '</div>' +
            '<div class="cr-toolbar-sub">' +
              '<div class="cr-quick-actions">' +
                '<button type="button" class="cr-preset-btn" data-select-visible="1">Chọn cả khóa này</button>' +
                '<button type="button" class="cr-preset-btn is-clear" data-clear-all="1">Bỏ chọn hết</button>' +
              '</div>' +
              (presetsHtml ? '<div class="cr-quick-presets">' + presetsHtml + '</div>' : '') +
            '</div>' +
          '</div>' +

          '<div class="cr-lesson-pill-grid">' + lessonsGridHtml + '</div>' +

          '<div class="cr-launch-box' + (canStart ? ' is-ready' : ' is-warn') + '">' +
            '<div class="cr-launch-info">' +
              '<div class="cr-launch-title">' +
                '<strong>Đã chọn: ' + selectedLessons.length + ' bài</strong>' +
                (canStart
                  ? '<span class="cr-level-select-wrap">' +
                      '<label for="crLevelSelect">Cấp độ đề:</label>' +
                      '<select id="crLevelSelect" class="cr-level-select">' + levelSelectHtml + '</select>' +
                    '</span>'
                  : '<span class="cr-warn-badge">⚠️ Chọn ít nhất 2 bài để bắt đầu</span>') +
              '</div>' +
              '<div class="cr-sel-chips">' + selectedChipsHtml + '</div>' +
            '</div>' +
            '<div class="cr-launch-cta">' +
              quickCourseBtnHtml +
              '<button type="button" class="cr-btn-start" id="crStartExamBtn"' + (canStart ? '' : ' disabled') + '>' +
                '🎲 Bắt đầu làm đề (' + curLevel.total + ' câu)' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</section>' +
      '</div>'
    );
  }

  /* ==========================================================================
     RENDER CÂU HỎI TRONG ĐỀ (DÙNG CHUNG CHO CHẾ ĐỘ TỪNG CÂU & TOÀN BỘ ĐỀ)
     ========================================================================== */
  function renderQuestionCard(q, idx, isSheetMode) {
    var letterLabels = ['A', 'B', 'C', 'D', 'E'];
    var totalQ = state.questions.length || 20;
    var bodyHtml = '';

    /* --- 1. Câu trắc nghiệm Từ vựng / Phiên âm (Phần I) --- */
    if (q.kind === 'mcq') {
      var promptBox = '';
      if (q.subKind === 'han_to_vi') {
        promptBox =
          '<div class="cr-q-focus">' +
            '<div class="cr-q-han-row">' +
              '<span class="cr-q-big-han han">' + esc(q.hanPrompt) + '</span>' +
              (state.showPinyin && q.pyPrompt ? '<span class="cr-q-py">' + esc(q.pyPrompt) + '</span>' : '') +
              (q.posPrompt ? '<span class="cr-q-pos">' + esc(q.posPrompt) + '</span>' : '') +
              '<button type="button" class="cr-audio-btn" data-speak="' + esc(q.audioText) + '" title="Nghe phát âm">🔊 Nghe</button>' +
            '</div>' +
            (q.contextZh
              ? '<div class="cr-q-context"><span>Ngữ cảnh trong bài:</span> <strong class="han">' + esc(q.contextZh) + '</strong>' +
                (state.showPinyin && q.contextPy ? ' <span class="cr-q-py">' + esc(q.contextPy) + '</span>' : '') + '</div>'
              : '') +
          '</div>';
      } else if (q.subKind === 'vi_to_han') {
        promptBox =
          '<div class="cr-q-focus">' +
            '<div class="cr-q-vi-main">' +
              '<span class="cr-q-vi-text">“' + esc(q.viPrompt) + '”</span>' +
              (q.posPrompt ? '<span class="cr-q-pos">' + esc(q.posPrompt) + '</span>' : '') +
            '</div>' +
            (q.contextZh
              ? '<div class="cr-q-context"><span>Điền vào câu:</span> <strong class="han">' + esc(q.contextZh) + '</strong>' +
                (q.contextVi ? ' <em>(' + esc(q.contextVi) + ')</em>' : '') + '</div>'
              : '') +
          '</div>';
      } else {
        promptBox =
          '<div class="cr-q-focus">' +
            '<div class="cr-q-han-row">' +
              '<span class="cr-q-big-han han">' + esc(q.hanPrompt) + '</span>' +
              '<span class="cr-q-vi-inline">— ' + esc(q.viPrompt) + '</span>' +
              '<button type="button" class="cr-audio-btn" data-speak="' + esc(q.audioText) + '" title="Nghe phát âm">🔊 Nghe từ</button>' +
            '</div>' +
          '</div>';
      }

      var optsHtml = q.options.map(function (opt, oIdx) {
        var cls = 'cr-opt-btn' + (q.isHanOptions ? ' is-han' : '');
        if (q.userChoice === oIdx) cls += ' is-chosen';
        if (q.checked) {
          if (oIdx === q.answer) cls += ' is-right';
          else if (q.userChoice === oIdx) cls += ' is-wrong';
        }
        var optPy = (q.optionPinyins && q.optionPinyins[oIdx]) ? q.optionPinyins[oIdx] : '';
        return (
          '<button type="button" class="' + cls + '" data-q-idx="' + idx + '" data-opt-idx="' + oIdx + '"' + (q.checked ? ' disabled' : '') + '>' +
            '<span class="cr-opt-letter">' + letterLabels[oIdx] + '</span>' +
            '<span class="cr-opt-stack">' +
              '<span class="cr-opt-text' + (q.isHanOptions ? ' han' : '') + '">' + esc(opt) + '</span>' +
              (state.showPinyin && optPy ? '<small class="cr-opt-py">' + esc(optPy) + '</small>' : '') +
            '</span>' +
          '</button>'
        );
      }).join('');

      bodyHtml = promptBox + '<div class="cr-opts-grid">' + optsHtml + '</div>';
    }

    /* --- 2. Câu Điền từ vào chỗ trống (Phần II - fill_bank) --- */
    else if (q.kind === 'fill_bank') {
      var filledPreview = esc(q.sentence).replace(
        '＿＿',
        q.checked
          ? '<span class="cr-blank is-filled ' + (q.isCorrect ? 'ok' : 'bad') + ' han">' + esc(q.correctWord) + '</span>'
          : (q.userChoice != null
              ? '<span class="cr-blank is-picked han">' + esc(q.options[q.userChoice]) + '</span>'
              : '<span class="cr-blank">＿＿</span>')
      );

      var bankOptsHtml = q.options.map(function (opt, oIdx) {
        var cls = 'cr-opt-btn is-han';
        if (q.userChoice === oIdx) cls += ' is-chosen';
        if (q.checked) {
          if (oIdx === q.answer) cls += ' is-right';
          else if (q.userChoice === oIdx) cls += ' is-wrong';
        }
        var py = (q.optionPinyins && q.optionPinyins[oIdx]) ? q.optionPinyins[oIdx] : '';
        return (
          '<button type="button" class="' + cls + '" data-q-idx="' + idx + '" data-opt-idx="' + oIdx + '"' + (q.checked ? ' disabled' : '') + '>' +
            '<span class="cr-opt-letter">' + letterLabels[oIdx] + '</span>' +
            '<span class="cr-opt-stack">' +
              '<span class="cr-opt-text han">' + esc(opt) + '</span>' +
              (state.showPinyin && py ? '<small class="cr-opt-py">' + esc(py) + '</small>' : '') +
            '</span>' +
          '</button>'
        );
      }).join('');

      bodyHtml =
        '<div class="cr-q-focus">' +
          '<div class="cr-q-sentence han">' + filledPreview + '</div>' +
          (q.hintVi ? '<div class="cr-q-hintvi">💡 Nghĩa câu: ' + esc(q.hintVi) + '</div>' : '') +
        '</div>' +
        '<div class="cr-opts-grid">' + bankOptsHtml + '</div>';
    }

    /* --- 3. Câu Hoàn thành Ngữ pháp (Phần II - fill_grammar) --- */
    else if (q.kind === 'fill_grammar') {
      var gPreview = esc(q.sentence).replace(/\n/g, '<br>').replace(
        '＿＿',
        q.checked
          ? '<span class="cr-blank is-filled ' + (q.isCorrect ? 'ok' : 'bad') + ' han">' + esc(q.model) + '</span>'
          : '<span class="cr-blank">＿＿</span>'
      );

      var modeSwitchHtml =
        '<div class="cr-gmode-bar">' +
          '<span class="cr-greq-pill">Trọng tâm: <strong>' + esc(q.grammarPoint) + '</strong>' +
            (q.required && q.required.length ? ' (Bắt buộc có: ' + esc(q.required.join(' … ')) + ')' : '') +
          '</span>' +
          (!q.checked
            ? '<div class="cr-gmode-toggle">' +
                '<button type="button" class="cr-gmode-btn' + (q.inputMode !== 'type' ? ' active' : '') + '" data-gmode="choice" data-q-idx="' + idx + '">Chọn phương án</button>' +
                '<button type="button" class="cr-gmode-btn' + (q.inputMode === 'type' ? ' active' : '') + '" data-gmode="type" data-q-idx="' + idx + '">Tự gõ câu</button>' +
              '</div>'
            : '') +
        '</div>';

      var gInputArea = '';
      if (q.inputMode === 'type') {
        gInputArea =
          '<div class="cr-type-box">' +
            '<input type="text" class="cr-text-input han" data-grammar-input="' + idx + '" value="' + esc(q.userText) + '" placeholder="Gõ phần tiếng Trung điền vào chỗ trống (có chứa ' + esc((q.required || []).join(', ')) + ')..."' + (q.checked ? ' disabled' : '') + '>' +
          '</div>';
      } else {
        var gOptsHtml = q.options.map(function (opt, oIdx) {
          var cls = 'cr-opt-btn is-han is-fullwidth';
          if (q.userChoice === oIdx) cls += ' is-chosen';
          if (q.checked) {
            if (oIdx === q.answer) cls += ' is-right';
            else if (q.userChoice === oIdx) cls += ' is-wrong';
          }
          var gPy = (q.optionPinyins && q.optionPinyins[oIdx]) ? q.optionPinyins[oIdx] : '';
          return (
            '<button type="button" class="' + cls + '" data-q-idx="' + idx + '" data-opt-idx="' + oIdx + '"' + (q.checked ? ' disabled' : '') + '>' +
              '<span class="cr-opt-letter">' + letterLabels[oIdx] + '</span>' +
              '<span class="cr-opt-stack">' +
                '<span class="cr-opt-text han">' + esc(opt) + '</span>' +
                (state.showPinyin && gPy && String(opt).length <= 5 ? '<small class="cr-opt-py">' + esc(gPy) + '</small>' : '') +
              '</span>' +
            '</button>'
          );
        }).join('');
        gInputArea = '<div class="cr-opts-grid is-single-col">' + gOptsHtml + '</div>';
      }

      bodyHtml =
        '<div class="cr-q-focus">' +
          modeSwitchHtml +
          '<div class="cr-q-sentence han">' + gPreview + '</div>' +
          (q.hintVi ? '<div class="cr-q-hintvi">💡 Gợi ý nghĩa: ' + esc(q.hintVi) + '</div>' : '') +
        '</div>' +
        gInputArea;
    }

    /* --- 4. Câu Nghe chép câu Hán tự (Phần III - dictation) --- */
    else if (q.kind === 'dictation') {
      var tilesHtml = (q.tiles || []).map(function (tile) {
        var isUsed = (q.usedTileIds || []).indexOf(tile.id) >= 0;
        return (
          '<button type="button" class="cr-word-tile han' + (isUsed ? ' is-used' : '') + '" data-dict-tile="' + esc(tile.id) + '" data-q-idx="' + idx + '"' + (q.checked ? ' disabled' : '') + '>' +
            esc(tile.text) +
          '</button>'
        );
      }).join('');

      bodyHtml =
        '<div class="cr-q-focus">' +
          '<div class="cr-dict-audio-row">' +
            '<button type="button" class="cr-audio-btn is-primary" data-speak="' + esc(q.audioText) + '">🔊 Nghe câu chuẩn</button>' +
            '<button type="button" class="cr-audio-btn" data-speak="' + esc(q.audioText) + '" data-rate="0.62">🐢 Nghe chậm (0.65×)</button>' +
            '<button type="button" class="cr-hint-toggle" data-toggle-vihint="' + idx + '">' +
              (q.showViHint ? 'Ẩn gợi ý nghĩa' : '💡 Xem gợi ý nghĩa tiếng Việt') +
            '</button>' +
          '</div>' +
          (q.focusPoints ? '<div class="cr-dict-focus">Trọng tâm: <strong class="han">' + esc(q.focusPoints) + '</strong></div>' : '') +
          (q.showViHint ? '<div class="cr-q-hintvi">🇻🇳 Nghĩa câu: “' + esc(q.targetVi) + '”</div>' : '') +
        '</div>' +
        '<div class="cr-dict-input-wrap">' +
          '<div class="cr-dict-input-row">' +
            '<input type="text" class="cr-text-input han" data-dict-input="' + idx + '" value="' + esc(q.userText) + '" placeholder="Gõ câu tiếng Trung nghe được hoặc bấm chọn các từ bên dưới..."' + (q.checked ? ' disabled' : '') + '>' +
            (!q.checked && q.userText
              ? '<button type="button" class="cr-clear-input" data-dict-clear="' + idx + '" title="Xóa nội dung">Xóa</button>'
              : '') +
          '</div>' +
          '<div class="cr-dict-tiles-wrap">' +
            '<span class="cr-tiles-label">Ghép nhanh bằng từ gợi ý:</span>' +
            '<div class="cr-dict-tiles">' + tilesHtml + '</div>' +
          '</div>' +
        '</div>';
    }

    /* --- Khối Giải thích / Đáp án sau khi kiểm tra --- */
    var feedbackHtml = '';
    if (q.checked) {
      var statusBanner = q.isCorrect
        ? '<div class="cr-fb-status ok">✓ Chính xác (+5 điểm)</div>'
        : '<div class="cr-fb-status bad">✗ Chưa chính xác</div>';

      var detailHtml = '';
      if (q.kind === 'dictation') {
        detailHtml =
          '<div class="cr-fb-dict">' +
            '<div class="cr-fb-ruby answer-line han">' + renderRubySentence(q.targetZh, q.pyArr) + '</div>' +
            '<div class="cr-fb-vi"><strong>Nghĩa:</strong> ' + esc(q.targetVi) + '</div>' +
            (!q.isCorrect && q.userText ? '<div class="cr-fb-user">Bạn đã viết: <span class="han">' + esc(q.userText) + '</span></div>' : '') +
          '</div>';
      } else {
        detailHtml =
          (q.feedbackMsg ? '<div class="cr-fb-msg">' + esc(q.feedbackMsg) + '</div>' : '') +
          '<div class="cr-fb-explain">' + esc(q.explain) + '</div>';
      }

      feedbackHtml =
        '<div class="cr-feedback-box ' + (q.isCorrect ? 'is-ok' : 'is-bad') + '">' +
          '<div class="cr-fb-head">' +
            statusBanner +
            '<button type="button" class="cr-audio-btn is-sm" data-speak="' + esc(q.audioText) + '">🔊 Nghe lại</button>' +
          '</div>' +
          detailHtml +
        '</div>';
    }

    /* --- Thanh nút kiểm tra câu (ở chế độ từng câu hoặc chưa chấm) --- */
    var actionRowHtml = '';
    if (!q.checked) {
      var needManualCheckBtn = true;
      if (needManualCheckBtn) {
        actionRowHtml =
          '<div class="cr-q-card-actions">' +
            '<button type="button" class="cr-btn-check" data-check-q="' + idx + '">Kiểm tra câu này</button>' +
          '</div>';
      }
    }

    return (
      '<article class="cr-q-card' + (q.checked ? (q.isCorrect ? ' is-card-ok' : ' is-card-bad') : '') + '" id="crQuestion_' + idx + '">' +
        '<div class="cr-q-card-head">' +
          '<span class="cr-q-num">Câu ' + q.num + '/' + totalQ + '</span>' +
          '<span class="cr-q-type">' + esc(q.typeBadge) + '</span>' +
          '<span class="cr-q-source">' + esc(q.lessonLabel) + '</span>' +
        '</div>' +
        '<p class="cr-q-prompt-tag">' + esc(q.promptTag) + '</p>' +
        bodyHtml +
        actionRowHtml +
        feedbackHtml +
      '</article>'
    );
  }

  /* ==========================================================================
     RENDER MÀN HÌNH 2: LÀM ĐỀ ÔN TẬP (#crExam)
     ========================================================================== */
  function renderExamScreen() {
    var qs = state.questions;
    var totalQ = qs.length || 20;
    var maxScore = totalQ * 5;
    var curLevel = levelConfig(state.level, getSelectedLessons());
    var answeredCount = qs.filter(function (q) { return q.checked; }).length;
    var correctCount = qs.filter(function (q) { return q.checked && q.isCorrect; }).length;

    // Nhóm câu hỏi theo 3 phần trên bản đồ câu hỏi (phạm vi tính từ đề thật)
    var sectionsMeta = [];
    ['part1', 'part2', 'part3'].forEach(function (sid) {
      var idxs = [];
      qs.forEach(function (q, i) { if (q.sectionId === sid) idxs.push(i); });
      if (!idxs.length) return;
      var lo = qs[idxs[0]].num, hi = qs[idxs[idxs.length - 1]].num;
      var label = sid === 'part1' ? 'Phần I · Từ vựng' : (sid === 'part2' ? 'Phần II · Điền từ & Ngữ pháp' : 'Phần III · Nghe chép');
      sectionsMeta.push({ id: sid, short: label + ' (' + lo + '–' + hi + ')', range: [idxs[0], idxs[idxs.length - 1]] });
    });

    var qmapHtml = sectionsMeta.map(function (sec) {
      var dots = '';
      for (var i = sec.range[0]; i <= sec.range[1] && i < qs.length; i++) {
        var q = qs[i];
        var cls = 'cr-qdot';
        if (state.examLayout === 'single' && i === state.currentIndex) cls += ' is-current';
        if (q.checked) cls += q.isCorrect ? ' is-ok' : ' is-bad';
        dots += '<button type="button" class="' + cls + '" data-jump-q="' + i + '" title="Câu ' + q.num + ' (' + esc(q.lessonLabel) + ')">' + q.num + '</button>';
      }
      return (
        '<div class="cr-qmap-group">' +
          '<span class="cr-qmap-label">' + esc(sec.short) + '</span>' +
          '<div class="cr-qmap-dots">' + dots + '</div>' +
        '</div>'
      );
    }).join('');

    var mainContentHtml = '';
    if (state.examLayout === 'single') {
      var curQ = qs[state.currentIndex];
      mainContentHtml =
        '<div class="cr-single-stage">' +
          '<div class="cr-section-banner">' +
            '<strong>' + esc(curQ.sectionTitle) + '</strong>' +
            '<span>5 điểm / câu</span>' +
          '</div>' +
          renderQuestionCard(curQ, state.currentIndex, false) +
          '<div class="cr-single-nav">' +
            '<button type="button" class="cr-btn-ghost" id="crPrevQBtn"' + (state.currentIndex === 0 ? ' disabled' : '') + '>← Câu trước</button>' +
            '<span class="cr-single-pos">Câu <strong>' + (state.currentIndex + 1) + '</strong> / ' + qs.length + '</span>' +
            (state.currentIndex < qs.length - 1
              ? '<button type="button" class="cr-btn-primary" id="crNextQBtn">Câu tiếp theo →</button>'
              : '<button type="button" class="cr-btn-submit" id="crFinishBtnBottom">Nộp bài &amp; Xem điểm ✓</button>') +
          '</div>' +
        '</div>';
    } else {
      // Chế độ hiển thị toàn bộ tờ đề chia 3 phần
      var lastSec = '';
      var allCardsHtml = qs.map(function (q, idx) {
        var headerBanner = '';
        if (q.sectionId !== lastSec) {
          lastSec = q.sectionId;
          headerBanner =
            '<div class="cr-section-banner is-sheet-banner">' +
              '<strong>' + esc(q.sectionTitle) + '</strong>' +
              '<span>5 điểm / câu</span>' +
            '</div>';
        }
        return headerBanner + renderQuestionCard(q, idx, true);
      }).join('');

      mainContentHtml =
        '<div class="cr-sheet-stage">' +
          allCardsHtml +
          '<div class="cr-sheet-footer">' +
            '<button type="button" class="cr-btn-submit is-lg" id="crFinishBtnSheet">Nộp bài &amp; Xem bảng điểm tổng kết (' + totalQ + ' câu)</button>' +
          '</div>' +
        '</div>';
    }

    return (
      '<div class="cr-exam-wrap">' +
        /* Thanh Header Đề Thi */
        '<div class="srs-panel cr-exam-topbar">' +
          '<div class="cr-exam-info">' +
            '<span class="cr-scope-pill">Đề ngẫu nhiên chuẩn · ' + esc(curLevel.label) + ' ' + totalQ + ' câu</span>' +
            '<h2 class="cr-exam-scope-title">' + esc(state.activeScopeTitle) + '</h2>' +
          '</div>' +
          '<div class="cr-exam-metrics">' +
            '<div class="cr-metric-chip"><span>⏱ Thời gian</span><strong id="crTimerVal">' + formatDuration(state.elapsedSec) + '</strong></div>' +
            '<div class="cr-metric-chip"><span>Đã làm</span><strong>' + answeredCount + '/' + totalQ + '</strong></div>' +
            '<div class="cr-metric-chip is-score"><span>Điểm hiện tại</span><strong>' + (correctCount * 5) + '/' + maxScore + '</strong></div>' +
          '</div>' +
          '<div class="cr-exam-actions">' +
            '<div class="cr-layout-switch" role="group" aria-label="Chế độ xem đề">' +
              '<button type="button" class="cr-layout-btn' + (state.examLayout === 'single' ? ' active' : '') + '" data-exam-layout="single">Từng câu</button>' +
              '<button type="button" class="cr-layout-btn' + (state.examLayout === 'sheet' ? ' active' : '') + '" data-exam-layout="sheet">Toàn bộ đề</button>' +
            '</div>' +
            '<button type="button" class="cr-btn-ghost" data-toggle-pinyin title="Ấn P để ẩn hoặc hiện pinyin">Pinyin · ' + (state.showPinyin ? 'Ẩn' : 'Hiện') + '</button>' +
            '<button type="button" class="cr-btn-ghost" id="crRerollBtn" title="Random một đề ' + totalQ + ' câu mới từ cùng các bài đã chọn">🎲 Đổi đề mới</button>' +
            '<button type="button" class="cr-btn-ghost" id="crBackSetupBtn">Đổi bài ôn</button>' +
            '<button type="button" class="cr-btn-submit" id="crSubmitExamBtn">Nộp bài</button>' +
          '</div>' +
        '</div>' +

        /* Bản đồ câu hỏi theo 3 phần */
        '<div class="srs-panel cr-qmap-panel">' + qmapHtml + '</div>' +

        /* Nội dung câu hỏi */
        mainContentHtml +
      '</div>'
    );
  }

  /* ==========================================================================
     RENDER MÀN HÌNH 3: KẾT QUẢ & XEM LẠI CHI TIẾT ĐỀ (#crResult)
     ========================================================================== */
  function renderResultScreen() {
    var qs = state.questions;
    var total = qs.length || 20;
    var correct = qs.filter(function (q) { return q.isCorrect; }).length;
    var score = correct * 5;
    var maxScore = total * 5;
    var pct = total ? correct / total : 0;

    var rankTitle = 'Cần củng cố thêm';
    var rankComment = 'Bạn hãy xem lại lời giải chi tiết các câu sai bên dưới và bấm “Làm đề ngẫu nhiên mới” để luyện lại nhóm bài này nhé!';
    if (pct >= 0.9) {
      rankTitle = 'Xuất sắc · Nắm rất chắc bài!';
      rankComment = 'Tuyệt vời! Bạn đã làm chủ cả từ vựng, ngữ pháp, bài khóa và nghe chép của nhóm bài này.';
    } else if (pct >= 0.75) {
      rankTitle = 'Khá giỏi · Nền tảng vững vàng';
      rankComment = 'Kết quả rất khả quan! Chỉ còn một vài chi tiết nhỏ cần lưu ý thêm.';
    } else if (pct >= 0.55) {
      rankTitle = 'Đạt yêu cầu · Tiếp tục rèn luyện';
      rankComment = 'Bạn đã nắm được ý chính của các bài, hãy thử random thêm một đề nữa để đạt trên 80% số câu đúng nhé.';
    }

    // Thống kê theo 3 Phần
    var partDefs = [
      { id: 'part1', name: 'Phần I · Từ vựng & Phiên âm' },
      { id: 'part2', name: 'Phần II · Điền từ & Ngữ pháp' },
      { id: 'part3', name: 'Phần III · Nghe chép câu' }
    ];
    var partStatsHtml = partDefs.map(function (pd) {
      var pQs = qs.filter(function (q) { return q.sectionId === pd.id; });
      var pOk = pQs.filter(function (q) { return q.isCorrect; }).length;
      var pct = pQs.length ? Math.round((pOk / pQs.length) * 100) : 0;
      return (
        '<div class="cr-stat-row">' +
          '<div class="cr-stat-row-top">' +
            '<strong>' + esc(pd.name) + '</strong>' +
            '<span>' + pOk + '/' + pQs.length + ' câu (' + pct + '%)</span>' +
          '</div>' +
          '<div class="cr-progress-track"><div class="cr-progress-fill" style="width:' + pct + '%"></div></div>' +
        '</div>'
      );
    }).join('');

    // Thống kê theo từng Bài học đã chọn
    var lessonStatsMap = {};
    qs.forEach(function (q) {
      if (!lessonStatsMap[q.lessonKey]) {
        lessonStatsMap[q.lessonKey] = { label: q.lessonLabel, total: 0, ok: 0 };
      }
      lessonStatsMap[q.lessonKey].total++;
      if (q.isCorrect) lessonStatsMap[q.lessonKey].ok++;
    });

    var lessonBadgesHtml = Object.keys(lessonStatsMap).map(function (k) {
      var st = lessonStatsMap[k];
      var pct = st.total ? Math.round((st.ok / st.total) * 100) : 0;
      return (
        '<div class="cr-lesson-stat-chip' + (pct >= 80 ? ' is-good' : (pct < 50 ? ' is-low' : '')) + '">' +
          '<strong>' + esc(st.label) + '</strong>' +
          '<span>Đúng ' + st.ok + '/' + st.total + ' câu</span>' +
        '</div>'
      );
    }).join('');

    // Toàn bộ câu kèm đáp án & lời giải để đối chiếu
    var reviewCardsHtml = qs.map(function (q, idx) {
      return renderQuestionCard(q, idx, true);
    }).join('');

    return (
      '<div class="cr-result-wrap">' +
        '<section class="srs-block srs-panel cr-summary-card">' +
          '<div class="cr-summary-hero">' +
            '<div class="cr-score-circle">' +
              '<span class="cr-score-num">' + score + '</span>' +
              '<span class="cr-score-den">/ ' + maxScore + ' điểm</span>' +
            '</div>' +
            '<div class="cr-summary-text">' +
              '<span class="cr-scope-pill">' + esc(state.activeScopeTitle) + '</span>' +
              '<h2>' + esc(rankTitle) + '</h2>' +
              '<p class="srs-note">' + esc(rankComment) + '</p>' +
              '<div class="cr-summary-pills">' +
                '<span>✓ Đúng: <strong>' + correct + '/' + total + ' câu</strong></span>' +
                '<span>⏱ Thời gian: <strong>' + formatDuration(state.elapsedSec) + '</strong></span>' +
                '<span>📌 Các từ làm sai đã được lưu vào Sổ từ SRS</span>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="cr-summary-breakdown">' +
            '<div class="cr-breakdown-col">' +
              '<h3>Kết quả theo 4 Phần kỹ năng</h3>' +
              partStatsHtml +
            '</div>' +
            '<div class="cr-breakdown-col">' +
              '<h3>Độ vững theo từng Bài học trong đề</h3>' +
              '<div class="cr-lesson-stat-grid">' + lessonBadgesHtml + '</div>' +
            '</div>' +
          '</div>' +

          '<div class="cr-summary-actions">' +
            '<button type="button" class="cr-btn-start" id="crNewRandomExamBtn">🎲 Làm đề ngẫu nhiên mới (Cùng nhóm bài)</button>' +
            '<button type="button" class="cr-btn-ghost" id="crChangeScopeBtn">📚 Chọn lại bài ôn tập</button>' +
          '</div>' +
        '</section>' +

        '<section class="srs-block">' +
          '<h2 class="cr-review-heading">Chi tiết đáp án &amp; lời giải ' + total + ' câu</h2>' +
          '<div class="cr-sheet-stage">' + reviewCardsHtml + '</div>' +
        '</section>' +
      '</div>'
    );
  }

  /* ==========================================================================
     HÀM RENDER TỔNG & GẮN SỰ KIỆN
     ========================================================================== */
  function render() {
    var root = $('#customReviewView');
    if (!root) return;

    if (state.screen === 'setup') {
      root.innerHTML = renderSetupScreen();
    } else if (state.screen === 'exam') {
      root.innerHTML = renderExamScreen();
    } else {
      root.innerHTML = renderResultScreen();
    }
  }

  function bindEvents() {
    // 1. Chuyển tab trên cùng: Ôn tập Tự chọn vs Ôn tập SRS
    var btnCustom = $('#modeCustomBtn');
    var btnSrs = $('#modeSrsBtn');
    if (btnCustom) {
      btnCustom.addEventListener('click', function () { setTopMode('custom'); });
    }
    if (btnSrs) {
      btnSrs.addEventListener('click', function () { setTopMode('srs'); });
    }

    // 2. Event delegation trong #customReviewView
    var view = $('#customReviewView');
    if (!view) return;

    view.addEventListener('click', function (e) {
      var target = e.target;

      // Phát âm thanh tiếng Trung
      var spkBtn = target.closest('[data-speak]');
      if (spkBtn) {
        var txt = spkBtn.getAttribute('data-speak');
        var rate = parseFloat(spkBtn.getAttribute('data-rate') || '0.82');
        speakZh(txt, rate);
        return;
      }

      // [SETUP] Tiếp tục / Bỏ bài thi đang làm dở (FIX 2)
      var resumeBtn = target.closest('[data-resume-exam]');
      if (resumeBtn) {
        if (state.pendingResume) resumeExam(state.pendingResume);
        return;
      }
      var discardBtn = target.closest('[data-discard-exam]');
      if (discardBtn) {
        clearExamSnapshot();
        state.pendingResume = null;
        render();
        return;
      }

      // [SETUP] Bấm "Làm đề khóa này" (1 chạm tạo đề ngay cho cả khóa)
      var quickCourseBtn = target.closest('[data-quick-course]');
      if (quickCourseBtn) {
        var cId = quickCourseBtn.getAttribute('data-quick-course');
        var cLessons = CATALOG.byCourse[cId] || [];
        if (cLessons.length >= 2) {
          state.selectedKeys = cLessons.map(function (l) { return l.key; });
          var cm = COURSE_META.find(function (m) { return m.id === cId; });
          startNewExam(cm ? cm.title + ' (' + cLessons.length + ' bài)' : '');
        }
        return;
      }

      // [SETUP] Bấm "Chọn X bài này" trên thẻ khóa học
      var selCourseBtn = target.closest('[data-select-course]');
      if (selCourseBtn) {
        var scId = selCourseBtn.getAttribute('data-select-course');
        var scLessons = CATALOG.byCourse[scId] || [];
        state.selectedKeys = scLessons.map(function (l) { return l.key; });
        state.courseFilter = scId;
        persistSelected();
        render();
        var groupSec = $('#crCustomGroupSection');
        if (groupSec) groupSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }

      // [SETUP] Lọc hiển thị bài học theo khóa
      var filterBtn = target.closest('[data-course-filter]');
      if (filterBtn) {
        state.courseFilter = filterBtn.getAttribute('data-course-filter') || 'all';
        render();
        return;
      }

      // [SETUP] Chọn mẫu preset nhanh (VD: Bài 12, 13, 14)
      var presetBtn = target.closest('[data-preset]');
      if (presetBtn) {
        var keys = (presetBtn.getAttribute('data-preset') || '').split(',').filter(function (k) { return !!CATALOG.byKey[k]; });
        if (keys.length >= 2) {
          state.selectedKeys = keys;
          persistSelected();
          render();
        }
        return;
      }

      // [SETUP] Chọn tất cả bài đang hiển thị
      if (target.closest('[data-select-visible]')) {
        var vis = state.courseFilter === 'all' ? CATALOG.all : (CATALOG.byCourse[state.courseFilter] || []);
        var setMap = {};
        state.selectedKeys.forEach(function (k) { setMap[k] = true; });
        vis.forEach(function (l) { setMap[l.key] = true; });
        state.selectedKeys = CATALOG.all.map(function (l) { return l.key; }).filter(function (k) { return !!setMap[k]; });
        persistSelected();
        render();
        return;
      }

      // [SETUP] Bỏ chọn tất cả
      if (target.closest('[data-clear-all]')) {
        state.selectedKeys = [];
        persistSelected();
        render();
        return;
      }

      // [SETUP] Bật/tắt chọn 1 bài học
      var lessonCard = target.closest('[data-toggle-lesson]');
      if (lessonCard) {
        var lKey = lessonCard.getAttribute('data-toggle-lesson');
        var idxInSel = state.selectedKeys.indexOf(lKey);
        if (idxInSel >= 0) {
          state.selectedKeys.splice(idxInSel, 1);
        } else {
          state.selectedKeys.push(lKey);
          // Giữ thứ tự chuẩn theo danh mục
          var orderMap = {};
          state.selectedKeys.forEach(function (k) { orderMap[k] = true; });
          state.selectedKeys = CATALOG.all.map(function (l) { return l.key; }).filter(function (k) { return !!orderMap[k]; });
        }
        persistSelected();
        render();
        return;
      }

      // [SETUP] Gỡ 1 bài khỏi thanh chip
      var removeChipBtn = target.closest('[data-remove-lesson]');
      if (removeChipBtn) {
        var rKey = removeChipBtn.getAttribute('data-remove-lesson');
        state.selectedKeys = state.selectedKeys.filter(function (k) { return k !== rKey; });
        persistSelected();
        render();
        return;
      }

      // [SETUP] Bấm nút chính "Tạo đề ngẫu nhiên"
      if (target.closest('#crStartExamBtn')) {
        startNewExam();
        return;
      }

      // [EXAM] Đổi chế độ hiển thị Từng câu / Toàn bộ đề
      var layoutBtn = target.closest('[data-exam-layout]');
      if (layoutBtn) {
        state.examLayout = layoutBtn.getAttribute('data-exam-layout') || 'single';
        saveExamSnapshot();
        render();
        return;
      }

      // [EXAM] Nhảy tới câu bất kỳ trên thanh bản đồ câu hỏi
      var jumpBtn = target.closest('[data-jump-q]');
      if (jumpBtn) {
        var qIdx = parseInt(jumpBtn.getAttribute('data-jump-q'), 10);
        if (!isNaN(qIdx) && qIdx >= 0 && qIdx < state.questions.length) {
          state.currentIndex = qIdx;
          saveExamSnapshot();
          if (state.examLayout === 'single') {
            render();
          } else {
            var cardEl = $('#crQuestion_' + qIdx);
            if (cardEl) cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
        return;
      }

      if (target.closest('[data-toggle-pinyin]')) {
        state.showPinyin = !state.showPinyin;
        render();
        return;
      }

      // [EXAM] Chọn đáp án trắc nghiệm (Phần I, II, III): đổi lại được,
      // bấm lại đáp án đang chọn thì bỏ chọn, chỉ chấm khi bấm Kiểm tra câu này.
      var optBtn = target.closest('[data-opt-idx]');
      if (optBtn) {
        var qi = parseInt(optBtn.getAttribute('data-q-idx'), 10);
        var oi = parseInt(optBtn.getAttribute('data-opt-idx'), 10);
        var qObj = state.questions[qi];
        if (qObj && !qObj.checked) {
          qObj.userChoice = (qObj.userChoice === oi) ? null : oi;
          saveExamSnapshot();
          render();
        }
        return;
      }

      // [EXAM] Đổi phương thức trả lời câu Ngữ pháp (Chọn phương án vs Tự gõ)
      var gModeBtn = target.closest('[data-gmode]');
      if (gModeBtn) {
        var gQi = parseInt(gModeBtn.getAttribute('data-q-idx'), 10);
        var gMode = gModeBtn.getAttribute('data-gmode');
        if (state.questions[gQi] && !state.questions[gQi].checked) {
          state.questions[gQi].inputMode = gMode;
          saveExamSnapshot();
          render();
        }
        return;
      }

      // [EXAM] Bật/tắt gợi ý nghĩa tiếng Việt ở câu Nghe chép
      var viHintBtn = target.closest('[data-toggle-vihint]');
      if (viHintBtn) {
        var hQi = parseInt(viHintBtn.getAttribute('data-toggle-vihint'), 10);
        if (state.questions[hQi]) {
          state.questions[hQi].showViHint = !state.questions[hQi].showViHint;
          render();
        }
        return;
      }

      // [EXAM] Bấm vào mảnh ghép từ (Word Bank) ở Phần III Nghe chép
      var tileBtn = target.closest('[data-dict-tile]');
      if (tileBtn) {
        var tQi = parseInt(tileBtn.getAttribute('data-q-idx'), 10);
        var tileId = tileBtn.getAttribute('data-dict-tile');
        var dQ = state.questions[tQi];
        if (dQ && !dQ.checked) {
          var tileObj = (dQ.tiles || []).find(function (t) { return t.id === tileId; });
          if (tileObj) {
            var usedPos = dQ.usedTileIds.indexOf(tileId);
            if (usedPos >= 0) {
              dQ.usedTileIds.splice(usedPos, 1);
              dQ.userText = dQ.userText.replace(tileObj.text, '');
            } else {
              dQ.usedTileIds.push(tileId);
              dQ.userText = (dQ.userText || '') + tileObj.text;
            }
            saveExamSnapshot();
            render();
          }
        }
        return;
      }

      // [EXAM] Xóa nhanh ô nhập Nghe chép
      var clearDictBtn = target.closest('[data-dict-clear]');
      if (clearDictBtn) {
        var cQi = parseInt(clearDictBtn.getAttribute('data-dict-clear'), 10);
        if (state.questions[cQi] && !state.questions[cQi].checked) {
          state.questions[cQi].userText = '';
          state.questions[cQi].usedTileIds = [];
          saveExamSnapshot();
          render();
        }
        return;
      }

      // [EXAM] Bấm nút "Kiểm tra câu này" (cho câu tự gõ ngữ pháp & nghe chép)
      var checkQBtn = target.closest('[data-check-q]');
      if (checkQBtn) {
        var ckIdx = parseInt(checkQBtn.getAttribute('data-check-q'), 10);
        var ckQ = state.questions[ckIdx];
        if (ckQ && !ckQ.checked) {
          evaluateQuestion(ckQ);
          render();
        }
        return;
      }

      // [EXAM] Điều hướng Câu trước / Câu tiếp theo
      if (target.closest('#crPrevQBtn')) {
        if (state.currentIndex > 0) {
          state.currentIndex--;
          saveExamSnapshot();
          render();
        }
        return;
      }
      if (target.closest('#crNextQBtn')) {
        if (state.currentIndex < state.questions.length - 1) {
          state.currentIndex++;
          saveExamSnapshot();
          render();
        }
        return;
      }

      // [EXAM] Đổi đề ngẫu nhiên mới (cùng phạm vi bài)
      if (target.closest('#crRerollBtn') || target.closest('#crNewRandomExamBtn')) {
        startNewExam(state.activeScopeTitle);
        return;
      }

      // [EXAM / RESULT] Quay về màn hình chọn bài
      if (target.closest('#crBackSetupBtn') || target.closest('#crChangeScopeBtn')) {
        stopTimer();
        state.screen = 'setup';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // [EXAM] Nộp bài & Xem bảng điểm
      if (target.closest('#crSubmitExamBtn') || target.closest('#crFinishBtnBottom') || target.closest('#crFinishBtnSheet')) {
        submitFullExam();
        return;
      }
    });

    // Đổi cấp độ đề qua dropdown (简单 / 中等 / 困难)
    view.addEventListener('change', function (e) {
      var t = e.target;
      if (t && t.id === 'crLevelSelect') {
        var lvId = t.value;
        if (LEVELS[lvId]) {
          state.level = lvId;
          persistSelected();
          render();
        }
      }
    });

    // Cập nhật nội dung khi người dùng gõ vào ô input Ngữ pháp / Nghe chép
    view.addEventListener('input', function (e) {
      var t = e.target;
      if (t.matches('[data-grammar-input]')) {
        var gi = parseInt(t.getAttribute('data-grammar-input'), 10);
        if (state.questions[gi]) state.questions[gi].userText = t.value;
      } else if (t.matches('[data-dict-input]')) {
        var di = parseInt(t.getAttribute('data-dict-input'), 10);
        if (state.questions[di]) state.questions[di].userText = t.value;
      }
      saveExamSnapshot();
    });

    // Nhấn Enter trong ô input để kiểm tra ngay câu đó
    view.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var t = e.target;
      if (t.matches('[data-grammar-input]')) {
        e.preventDefault();
        var gi = parseInt(t.getAttribute('data-grammar-input'), 10);
        if (state.questions[gi] && !state.questions[gi].checked) {
          evaluateQuestion(state.questions[gi]);
          render();
        }
      } else if (t.matches('[data-dict-input]')) {
        e.preventDefault();
        var di = parseInt(t.getAttribute('data-dict-input'), 10);
        if (state.questions[di] && !state.questions[di].checked) {
          evaluateQuestion(state.questions[di]);
          render();
        }
      }
    });
  }

  document.addEventListener('keydown', function (e) {
    if (state.screen !== 'exam' && state.screen !== 'result') return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (e.key === 'p' || e.key === 'P') {
      state.showPinyin = !state.showPinyin;
      render();
    }
  });

  /* ---------- Khởi tạo ---------- */
  function init() {
    state.pendingResume = loadValidExamSnapshot();
    bindEvents();
    var hash = (window.location.hash || '').toLowerCase();
    var search = (window.location.search || '').toLowerCase();
    if (hash === '#srs' || search.indexOf('mode=srs') >= 0) {
      setTopMode('srs', true);
    } else {
      setTopMode('custom', true);
    }
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

