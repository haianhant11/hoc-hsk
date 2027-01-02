/* Khóa Bổ trợ HSK4: khóa bằng mật khẩu (chỉ lưu SHA-256), bài học bổ sung dần.
   Giao diện/component dùng chung với các khóa HSK khác (theme.css + games.css):
   danh sách từ + màn học từng từ, bài khóa ruby + audio, luyện tập, trò chơi. */
(function () {
  'use strict';
  var BT_LOCK_HASH = '71be8726ee2e5dc940f26b2566dfbc0b434f7ef7a9eb81dad088b52cb3183525';
  var BT_UNLOCK_KEY = 'btHsk4Unlock';
  var lessons = window.boTroHSK4Lessons || [];
  var activeNum = 1, activeTab = 'vocab', pinyinVisible = true;
  var vFocus = -1; // -1 = danh sách từ; >=0 = vị trí trong nhóm đang học từng từ
  var vGroup = 0;
  var vStrokeRun = 0, vQuiz = null;
  var flashDeck = [], flashIndex = 0;
  var dictIdx = 0, dictResults = {}, dictAttempts = {};
  var fillIdx = 0, fillResults = {};
  var tone = null, game = null, gameTimer = 0;
  var wbState = null, clozeSel = [], clozeActive = 0, clozeChecked = false;
  var picIndex = 0, picResults = {}, picShow = {}, taskShow = {};
  var btScene = { scene: 0, step: 0 }, btMcqAnswers = null, btMcqNum = 0;
  var lbDoneActs = {};
  function progSave(kind, num, data) { try { localStorage.setItem('bo-tro-hsk4:' + kind + ':' + num, JSON.stringify(data)); } catch (e) {} }
  function progLoad(kind, num) { try { var raw = localStorage.getItem('bo-tro-hsk4:' + kind + ':' + num); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  function lbAwardOnce(type, id, c, t) { if (!window.LB) return; var k = type + ':' + id; if (lbDoneActs[k]) return; lbDoneActs[k] = 1; LB.award(type, id, c, t); }
  function heartsHTML(n) { var svg = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M11 19.2C6.4 15.7 3 12.7 3 9.4 3 7 4.9 5.2 7.1 5.2c1.4 0 2.9.8 3.9 2.1 1-1.3 2.5-2.1 3.9-2.1 2.2 0 4.1 1.8 4.1 4.2 0 3.3-3.4 6.3-8 9.8z"/></svg>'; var h = ''; for (var i = 0; i < 3; i++) h += '<span class="heart' + (i < n ? ' on' : '') + '">' + svg + '</span>'; return h; }

  function $(s) { return document.querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function lesson() {
    for (var i = 0; i < lessons.length; i++) if (lessons[i].num === activeNum) return lessons[i];
    return lessons[0];
  }
  function hasVocab(l) { return !!(l.vocab && l.vocab.length); }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function speak(text, rate) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN'; u.rate = rate || 0.78;
    speechSynthesis.speak(u);
  }
  function rubyHTML(text, syl) {
    if (!syl || !syl.length) return esc(text);
    var chars = Array.from(String(text || '')), i = 0, out = '';
    for (var ci = 0; ci < chars.length; ci++) {
      var ch = chars[ci];
      if (/[\u3400-\u9fff]/.test(ch) && i < syl.length) {
        out += '<ruby>' + esc(ch) + '<rt><span class="rt-syl">' + esc(syl[i]) + '</span></rt></ruby>';
        i++;
      } else if (/[0-9]/.test(ch) && i < syl.length) {
        out += '<ruby>' + esc(ch) + '<rt><span class="rt-syl">' + esc(syl[i]) + '</span></rt></ruby>';
        i++;
      } else out += esc(ch);
    }
    return out;
  }
  var V_ICON_VOL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  var V_ICON_BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>';
  var V_ICON_CHEV = '<svg class="ex-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  var V_ICON_LIST = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 6h11"/><path d="M10 12h11"/><path d="M10 18h11"/><path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/></svg>';
  var V_ICON_PENCIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>';
  function writeOutlineEnabled() { try { return localStorage.getItem('hoc-hsk-write-outline') !== 'hide'; } catch (e) { return true; } }
  function syncWriteOutlineUI(show) {
    var b = $('#vOutlineToggle');
    if (b) { b.textContent = show ? 'Nét mờ: Hiện' : 'Nét mờ: Ẩn'; b.classList.toggle('is-off', !show); b.setAttribute('aria-pressed', show ? 'true' : 'false'); }
    if (vQuiz && vQuiz.writers) vQuiz.writers.forEach(function (w) { try { if (show && w.showOutline) w.showOutline(); else if (!show && w.hideOutline) w.hideOutline(); } catch (e) {} });
  }
  function setWriteMode(id) { ['vWriteBtn', 'vQuizBtn'].forEach(function (x) { var b = $('#' + x); if (b) { var on = x === id; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } }); }
  function cancelFocusWriting() { vStrokeRun++; if (vQuiz) { vQuiz.writers.forEach(function (w) { try { if (w.cancelQuiz) w.cancelQuiz(); } catch (e) {} }); vQuiz = null; } ['vWriteBtn', 'vQuizBtn'].forEach(function (id) { var b = $('#' + id); if (b) b.disabled = false; }); }
  function markStreak() { try { if (window.Streak && Streak.qualify) Streak.qualify(); } catch (e) {} }
  function examplesOf(v) {
    var out = [];
    if (v.example) out.push({ zh: v.example, py: v.examplePinyin || '', vi: v.exampleVi || '' });
    if (v.example2) out.push({ zh: v.example2, py: v.examplePinyin2 || '', vi: v.exampleVi2 || '' });
    if (v.example3) out.push({ zh: v.example3, py: v.examplePinyin3 || '', vi: v.exampleVi3 || '' });
    return out;
  }
  function exampleRubyHTML(v, ex, py) {
    var syl = String(py || '').replace(/[，。、；：？！,.!?;:]/g, ' ').split(/\s+/).filter(Boolean);
    var chars = Array.from(String(ex || ''));
    var hanCount = chars.filter(function (c) { return /[\u3400-\u9fff]/.test(c); }).length;
    if (!syl.length || syl.length !== hanCount) return null;
    var ranges = [], p0 = ex.indexOf(v.word);
    while (v.word && p0 >= 0) { ranges.push([p0, p0 + v.word.length]); p0 = ex.indexOf(v.word, p0 + v.word.length); }
    var i = 0, out = '', inWord = false;
    chars.forEach(function (ch, ci) {
      var isTarget = ranges.some(function (r) { return ci >= r[0] && ci < r[1]; });
      if (isTarget && !inWord) { out += '<span class="ex-word">'; inWord = true; }
      if (!isTarget && inWord) { out += '</span>'; inWord = false; }
      if (/[\u3400-\u9fff]/.test(ch)) { out += '<ruby>' + esc(ch) + '<rt><span class="rt-syl">' + esc(syl[i++]) + '</span></rt></ruby>'; }
      else out += esc(ch);
    });
    if (inWord) out += '</span>';
    return out;
  }
  function exampleBlockHTML(v, it, idx, total) {
    var num = total > 1 ? '<span class="ex-num">' + (idx + 1) + '.</span> ' : '';
    var rb = exampleRubyHTML(v, it.zh, it.py);
    if (rb) return '<div class="ex-item"><p class="han ex-ruby">' + num + rb + '</p><p class="vi">' + esc(it.vi) + '</p></div>';
    return '<div class="ex-item"><p class="han">' + num + esc(it.zh) + '</p><p class="example-pinyin pinyin">' + esc(it.py) + '</p><p class="vi">' + esc(it.vi) + '</p></div>';
  }
  function exampleHTML(v, open) {
    var items = examplesOf(v);
    if (!items.length) return '';
    var summary = open ? V_ICON_BOOK + '<span class="lbl-show">Xem câu ví dụ</span><span class="lbl-hide">Thu gọn ví dụ</span>' + V_ICON_CHEV : 'Xem câu ví dụ';
    return '<details class="example"' + (open ? ' open' : '') + '><summary>' + summary + '</summary>' +
      items.map(function (it, i) { return exampleBlockHTML(v, it, i, items.length); }).join('') + '</details>';
  }

  /* ===== Khung bài học ===== */
  function renderNav() {
    $('#lessonNav').innerHTML = lessons.map(function (l) {
      return '<button class="lesson-btn ' + (l.num === activeNum ? 'active' : '') + '" data-lesson="' + l.num + '"><span class="n">' + l.num + '</span><span>' + esc(l.han) + '</span></button>';
    }).join('');
  }
  function renderHead(l) {
    $('#lessonHead').innerHTML = '<div class="lesson-kicker"><span class="seal-mini">课</span> Bài ' + l.num + '</div><h2>' + esc(l.han) + '</h2><div class="lesson-pinyin pinyin">' + esc(l.pinyin) + '</div><p>' + esc(l.translation) + '</p><p class="source-line">Bổ trợ thêm từ vựng cho trình độ HSK4, bổ sung dần từng bài.</p>';
    var cr = $('#studyCrumb');
    if (cr) cr.textContent = 'Bổ trợ HSK4 · Bài ' + l.num;
  }

  /* ===== Từ vựng: danh sách + học từng từ (như khóa thường) ===== */
  function vocabPhoto(v, i) {
    return v.photo || ('assets/vocab-photos/bo-tro/bai' + String(activeNum).padStart(2, '0') + '-' + String(i).padStart(2, '0') + '.jpg');
  }
  function vocabCard(v, i) {
    return '<article class="vocab-card"><div class="vocab-media"><img class="vocab-photo" src="' + esc(vocabPhoto(v, i)) + '" alt="Ảnh minh họa ' + esc(v.word) + ' — ' + esc(v.meaning) + '" loading="lazy" decoding="async" onerror="this.classList.add(\'broken\');this.parentElement.classList.add(\'no-photo\')"><span class="vocab-photo-fallback" aria-hidden="true">' + esc(v.word.charAt(0)) + '</span></div>' +
      '<div class="vocab-body"><div class="vocab-top"><div><div class="word">' + esc(v.word) + '</div><div class="pinyin">' + esc(v.pinyin) + '</div><span class="pos">' + esc(v.pos) + '</span></div>' +
      '<button class="speak" data-speak="' + i + '" aria-label="Nghe ' + esc(v.word) + '">▶</button></div>' +
      '<p class="meaning">' + esc(v.meaning) + '</p></div>' + exampleHTML(v, true) + '</article>';
  }

  function highlightMemoText(t) {
    return esc(t).replace(/([\u2E80-\u2EFF\u2F00-\u2FDF\u3400-\u4DBF\u4E00-\u9FFF]+)/g, '<span class="v-memo-han">$1</span>');
  }
  function lucThuCls(t) {
    if (t === 'Hình thanh') return 'is-ht';
    if (t === 'Hội ý') return 'is-hy';
    if (t === 'Tượng hình') return 'is-th';
    if (t === 'Chỉ sự') return 'is-cs';
    return 'is-gt';
  }
  function vocabMemoHTML(v) {
    if (!v || !v.memo) return '';
    var wm = v.memo;
    var hanChars = [];
    Array.from(v.word).forEach(function (ch) { if (/[\u4e00-\u9fff]/.test(ch) && hanChars.indexOf(ch) < 0) hanChars.push(ch); });
    var cList = hanChars.map(function (ch) { return { ch: ch, d: wm.chars && wm.chars[ch] }; }).filter(function (x) { return x.d; });
    if (!wm.s && !cList.length) return '';
    var rowsHTML = cList.map(function (x) {
      var d = x.d;
      var partsHTML = (d.p || []).map(function (pr) { return '<span class="v-memo-part"><span class="v-memo-comp">' + esc(pr[0]) + '</span><span class="v-memo-cdesc">' + esc(pr[1]) + '</span></span>'; }).join('<span class="v-memo-plus">+</span>');
      var typeTag = d.t ? '<span class="v-memo-type ' + lucThuCls(d.t) + '">' + esc(d.t) + '</span>' : '';
      var cDescHTML = d.e ? '<p class="v-memo-cstory">' + typeTag + highlightMemoText(d.e) + '</p>' : (typeTag ? '<p class="v-memo-cstory">' + typeTag + '</p>' : '');
      return '<div class="v-memo-row"><div class="v-memo-glyph"><span class="v-memo-big">' + esc(x.ch) + '</span>' + (d.hv ? '<span class="v-memo-chv">' + esc(d.hv) + '</span>' : '') + '</div><div class="v-memo-detail"><div class="v-memo-parts">' + partsHTML + '</div>' + cDescHTML + '</div></div>';
    }).join('');
    return '<section class="v-memo" aria-label="Phân tích và mẹo nhớ chữ Hán"><div class="v-memo-head"><div class="v-memo-title"><span class="v-memo-ico" aria-hidden="true">拆</span><span>Phân tích &amp; Mẹo nhớ</span></div>' + (wm.hv ? '<span class="v-memo-hv">Hán-Việt: <strong>' + esc(wm.hv) + '</strong></span>' : '') + '</div>' + (wm.s ? '<div class="v-memo-story"><span class="v-memo-lbl">Mẹo nhớ nhanh</span><p>' + highlightMemoText(wm.s) + '</p></div>' : '') + '<div class="v-memo-chars">' + rowsHTML + '</div></section>';
  }
  function vocabGroups(l) {
    // Chia nhóm như khóa thường (mỗi nhóm ~8-9 từ); nhóm 1 = 9 từ đầu.
    var sizes = [9, 9, 9, 8, 8, 8], groups = [], at = 0;
    sizes.forEach(function (n) { if (at < l.vocab.length) { groups.push(l.vocab.slice(at, at + n).map(function (_, k) { return at + k; })); at += n; } });
    if (at < l.vocab.length) groups.push(l.vocab.slice(at).map(function (_, k) { return at + k; }));
    return groups;
  }
  function renderVocab(l) {
    var panel = $('#vocabPanel');
    if (!hasVocab(l)) { panel.innerHTML = ''; return; }
    if (vFocus >= 0) { renderVocabFocus(l); return; }
    var groups = vocabGroups(l);
    var g = Math.min(groups.length - 1, Math.max(0, vGroup)); vGroup = g;
    var idxs = groups[g], multi = groups.length > 1;
    panel.innerHTML = '<div class="section-intro"><h3>Từ vựng trọng tâm</h3><span class="count">' + l.vocab.length + ' từ' + (multi ? ' · ' + groups.length + ' nhóm' : '') + '</span></div>' +
      (multi ? '<div class="scene-tabs" role="group" aria-label="Chọn nhóm từ">' + groups.map(function (_, k) { return '<button class="scene-tab' + (k === g ? ' active' : '') + '" data-vgroup="' + k + '">Nhóm ' + (k + 1) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="vocab-group">' + (multi ? '<div class="group-head"><div class="group-title">Nhóm ' + (g + 1) + '</div><div class="group-sub">' + idxs.length + ' từ · Từ vựng của Bài ' + l.num + '</div></div>' : '') +
      '<div class="v-start-row"><button class="action" id="vStart">Bắt đầu học từng từ</button></div>' +
      '<div class="v-table">' + idxs.map(function (vi, w) {
        var v = l.vocab[vi];
        return '<button class="v-row" data-vword="' + w + '"><span class="v-num">' + (w + 1) + '</span><span class="v-han">' + esc(v.word) + '</span><span class="pinyin">' + esc(v.pinyin) + '</span><span class="pos">' + esc(v.pos) + '</span><span class="v-vi">' + esc(v.meaning) + '</span></button>';
      }).join('') + '</div></div>';
  }
  function srsHas(v) { return typeof SRS !== 'undefined' && SRS.has(v); }
  function renderVocabFocus(l) {
    var panel = $('#vocabPanel');
    var groups = vocabGroups(l);
    var g = Math.min(groups.length - 1, Math.max(0, vGroup)); vGroup = g;
    var idxs = groups[g];
    var w = Math.min(idxs.length - 1, Math.max(0, vFocus)); vFocus = w;
    var vi = idxs[w], v = l.vocab[vi], last = w === idxs.length - 1;
    var chars = Array.from(v.word);
    var card = vocabCard(v, vi).replace('▶', V_ICON_VOL);
    panel.innerHTML = '<div class="v-focus-wrap"><button class="action" id="vBack">← Danh sách từ</button>' +
      '<div class="v-focus-head"><span class="group-title">' + (groups.length > 1 ? 'Nhóm ' + (g + 1) + ' · ' : '') + 'Bài ' + l.num + '</span><span class="count">Từ ' + (w + 1) + '/' + idxs.length + '</span></div>' +
      '<div class="cn-track v-progress"><div class="cn-fill" style="width:' + ((w + 1) / idxs.length * 100) + '%"></div></div>' +
      (typeof SRS !== 'undefined' ? '<div class="v-srs-row"><button class="v-srs' + (srsHas(v) ? ' added' : '') + '" id="vSrsBtn" type="button"' + (srsHas(v) ? ' disabled' : '') + '>' + (srsHas(v) ? 'Đã thêm vào Ôn tập' : 'Thêm vào ôn tập') + '</button></div>' : '') +
      card +
      '<div class="v-write"><div class="v-write-head"><div class="group-title">Luyện viết chữ Hán</div>' +
      '<button type="button" class="v-outline-pill' + (writeOutlineEnabled() ? '' : ' is-off') + '" id="vOutlineToggle" aria-pressed="' + (writeOutlineEnabled() ? 'true' : 'false') + '" title="Bật hoặc tắt nét mờ hướng dẫn khi tập viết">' + (writeOutlineEnabled() ? 'Nét mờ: Hiện' : 'Nét mờ: Ẩn') + '</button></div>' +
      '<div class="v-seg" role="group" aria-label="Chế độ luyện viết"><button class="v-seg-btn" id="vWriteBtn" aria-pressed="false">' + V_ICON_LIST + '<span>Thứ tự nét</span></button><button class="v-seg-btn" id="vQuizBtn" aria-pressed="false">' + V_ICON_PENCIL + '<span>Tập viết</span></button></div>' +
      '<div class="v-write-stage" id="vWriteStage">' + chars.map(function (ch) { return '<span class="v-char">' + esc(ch) + '</span>'; }).join('') + '</div>' +
      '<p class="game-note" id="vWriteStatus">Chọn “Thứ tự nét” để xem nét bút mẫu, hoặc “Tập viết” để tự vẽ từng nét nhé!</p></div>' +
      '<div class="v-nav"><button class="game-other" id="vPrev" ' + (w === 0 ? 'disabled' : '') + '>← Từ trước</button>' +
      (last ? '' : '<button class="action" id="vNext">Từ tiếp theo →</button>') + '</div>' + vocabMemoHTML(v) +
      (last ? '<div class="score-card v-end"><span class="level-badge">' + (groups.length > 1 ? 'Hoàn thành nhóm ' + (g + 1) : 'Hoàn thành bài ' + l.num) + '</span><h3>Bạn đã học hết ' + idxs.length + ' từ của ' + (groups.length > 1 ? 'nhóm ' + (g + 1) : 'bài ' + l.num) + '</h3><div class="v-end-actions"><button class="action" id="vAgain">' + (groups.length > 1 ? 'Học lại nhóm này' : 'Học lại bài này') + '</button>' + (g < groups.length - 1 ? '<button class="action" id="vNextGroup">Sang nhóm ' + (g + 2) + ' →</button>' : '') + '<button class="game-other" id="vList">Danh sách từ</button></div></div>' : '') +
      '</div>';
  }
  function animateStrokes() {
    var stage = $('#vWriteStage'); if (!stage) return;
    var l0 = lesson(); var v = l0.vocab[vocabGroups(l0)[vGroup][vFocus]]; if (!v) return;
    markStreak(); cancelFocusWriting(); var run = vStrokeRun; setWriteMode('vWriteBtn');
    var btn = $('#vWriteBtn'); if (btn) btn.disabled = true;
    var chars = Array.from(v.word);
    var size = chars.length === 1 ? 150 : chars.length === 2 ? 120 : 96;
    stage.innerHTML = '';
    if (typeof HanziWriter === 'undefined') {
      stage.innerHTML = chars.map(function (ch) { return '<span class="v-char">' + esc(ch) + '</span>'; }).join('');
      var st = $('#vWriteStatus'); if (st) st.textContent = 'Không tải được thư viện nét — kiểm tra mạng rồi thử lại nhé.';
      if (btn) btn.disabled = false;
      return;
    }
    var chain = Promise.resolve();
    chars.forEach(function (ch) {
      chain = chain.then(function () {
        if (run !== vStrokeRun) return;
        var el = document.createElement('div'); el.className = 'v-hw-cell'; stage.appendChild(el);
        var w = HanziWriter.create(el, ch, { width: size, height: size, padding: 6, strokeColor: '#15334d', outlineColor: 'rgba(21,51,77,.18)', delayBetweenStrokes: 200, strokeAnimationSpeed: 0.8 });
        return w.animateCharacter();
      });
    });
    chain.then(function () { if (run === vStrokeRun) { var b = $('#vWriteBtn'); if (b) b.disabled = false; } });
  }
  function startFocusQuiz() {
    var stage = $('#vWriteStage'); if (!stage) return;
    var l0 = lesson(); var vi = vocabGroups(l0)[vGroup][vFocus]; var v = l0.vocab[vi]; if (!v) return;
    markStreak(); cancelFocusWriting(); var run = vStrokeRun; setWriteMode('vQuizBtn');
    function setStatus(t) { var el = $('#vWriteStatus'); if (el) el.textContent = t; }
    var chars = Array.from(v.word);
    var size = chars.length === 1 ? 200 : chars.length === 2 ? 150 : 110;
    stage.innerHTML = '';
    if (typeof HanziWriter === 'undefined') {
      stage.innerHTML = chars.map(function (ch) { return '<span class="v-char">' + esc(ch) + '</span>'; }).join('');
      setStatus('Không tải được thư viện nét — kiểm tra mạng rồi thử lại nhé.');
      return;
    }
    vQuiz = { run: run, writers: [] };
    var totalMistakes = 0, ci = 0;
    function nextChar() {
      if (run !== vStrokeRun) return;
      if (ci >= chars.length) {
        vQuiz = null; markStreak();
        var writePts = totalMistakes === 0 ? 3 : totalMistakes <= 2 ? 2 : totalMistakes === 3 ? 1 : 0;
        if (writePts > 0 && window.LB) LB.award('practice', 'write:bo-tro-hsk4:' + l0.num + ':' + vi, writePts, 30);
        var stEl = $('#vWriteStatus');
        if (writePts > 0) {
          var badge = ' <span class="v-write-bonus">+' + writePts + ' điểm BXH ⭐</span> · <a class="v-write-lblink" href="bang-xep-hang">Xem Bảng xếp hạng →</a>';
          if (stEl) stEl.innerHTML = (totalMistakes === 0
            ? 'Xuất sắc — bạn viết đúng hết “' + esc(v.word) + '”, không sai nét nào!'
            : 'Giỏi lắm! Bạn viết xong “' + esc(v.word) + '” chỉ với ' + totalMistakes + ' nét sai.') + badge;
        } else {
          setStatus('Hoàn thành! Bạn đã viết xong “' + v.word + '” với ' + totalMistakes + ' nét sai. Bấm “Tập viết” luyện lại (≤ 3 nét sai) để được cộng điểm Bảng xếp hạng nhé!');
        }
        return;
      }
      var ch = chars[ci];
      var el = document.createElement('div'); el.className = 'v-hw-cell'; stage.appendChild(el);
      var w;
      try {
        w = HanziWriter.create(el, ch, { width: size, height: size, padding: 6, strokeColor: '#15334d', outlineColor: 'rgba(21,51,77,.18)', showOutline: writeOutlineEnabled(), drawingColor: '#A54432', drawingWidth: 6 });
      } catch (e) {
        el.innerHTML = '<span class="v-char">' + esc(ch) + '</span>'; ci++; nextChar(); return;
      }
      vQuiz.writers.push(w);
      setStatus(writeOutlineEnabled()
        ? 'Tập viết chữ ' + (ci + 1) + '/' + chars.length + ' “' + ch + '” — bạn cứ đưa nét theo đúng thứ tự nhé.'
        : 'Tập viết tự nhớ chữ ' + (ci + 1) + '/' + chars.length + ' “' + ch + '” — viết đúng nét thì nét sẽ hiện ra nhé.');
      w.quiz({
        showHintAfterMisses: 3,
        highlightOnComplete: true,
        onMistake: function () { totalMistakes++; setStatus('Nét này hơi lệch một chút — thử lại nhé! (đã sai ' + totalMistakes + ' nét)'); },
        onCorrectStroke: function (data) { markStreak(); setStatus('Chuẩn luôn! Đúng nét ' + data.strokeNum + '/' + data.totalStrokes + ' của chữ “' + ch + '”.'); },
        onComplete: function () { ci++; nextChar(); }
      });
    }
    nextChar();
  }

  /* ===== Ngữ pháp ===== */
  function renderGrammar(l) {
    var panel = $('#grammarPanel');
    if (!l.grammar || !l.grammar.length) { panel.innerHTML = ''; return; }
    panel.innerHTML = '<div class="section-intro"><h3>Ngữ pháp dễ hiểu</h3><span class="count">' + l.grammar.length + ' chủ điểm</span></div>' +
      '<div class="grammar-grid">' + l.grammar.map(function (g, i) {
        return '<article class="grammar-card"><div class="grammar-title"><span class="g-num">' + (i + 1) + '.</span> ' + esc(g.title || g) + '</div>' +
          (g.explain ? '<div class="grammar-body"><p>' + esc(g.explain) + '</p></div>' : '') + '</article>';
      }).join('') + '</div>';
  }

  /* ===== Bài khóa: như khóa thường (engine.js renderAnalysis) — hoạt cảnh
     đọc từng câu (bài kể chuyện: 1 người kể 我, mỗi đoạn = 1 cảnh), trắc
     nghiệm bài khóa, fulltext ruby, cấu trúc hay, ghi chú tự nhiên, bản dịch.
     Dữ liệu: l.analysis {scenes, quiz, structures, natural}; bài chưa có
     analysis thì giữ bố cục cũ (audio + fulltext + dịch). ===== */
  function btScenes(l) { return (l.analysis && l.analysis.scenes) || []; }
  function btQuiz(l) { return (l.analysis && l.analysis.quiz) || []; }
  function btMcqLoad(l) {
    if (btMcqNum !== l.num) {
      btMcqNum = l.num;
      var sv = progLoad('textquiz', l.num);
      btMcqAnswers = (sv && sv.answers) || {};
      var sc = progLoad('scene', l.num);
      btScene = { scene: (sc && sc.scene) || 0, step: (sc && sc.step) || 0 };
    }
    var scenes = btScenes(l);
    if (btScene.scene >= scenes.length) btScene.scene = Math.max(0, scenes.length - 1);
    var lines = scenes.length ? scenes[btScene.scene].lines : [];
    if (btScene.step >= lines.length) btScene.step = Math.max(0, lines.length - 1);
  }
  function btSceneStepHTML(l) {
    var sc = btScenes(l)[btScene.scene];
    if (!sc) return '';
    var line = sc.lines[btScene.step], total = sc.lines.length;
    return '<div class="scene-head"><span class="scene-context">Bối cảnh: ' + esc(sc.context) + ' (' + esc(sc.contextZh) + ')</span><span class="scene-step">Bước ' + (btScene.step + 1) + ' / ' + total + '</span></div>' +
      '<div class="scene-stage mono"><div class="scene-side center"><div class="scene-ava active"><div class="face" role="img" aria-label="我 — người kể">我</div><div class="sname">我</div><div class="spy">wǒ · người kể</div></div></div>' +
      '<div class="scene-card"><div class="scene-speaker">Đoạn ' + (btScene.scene + 1) + ' · ' + esc(sc.label) + '</div>' +
      '<div class="scene-zh scene-zh-ruby">' + rubyHTML(line[1], line[2]) + '</div>' +
      '<div class="scene-vi">' + esc(line[3]) + '</div>' +
      '<div class="scene-actions"><button class="scene-listen" data-bt-read="' + esc(line[1]) + '">Nghe câu này</button>' +
      (line[4] ? '<span class="scene-tip">' + esc(line[4]) + '</span>' : '') + '</div></div></div>' +
      '<div class="scene-controls"><button class="scene-navbtn" id="btScenePrev"' + (btScene.step === 0 ? ' disabled' : '') + '>‹ Câu trước</button>' +
      '<button class="scene-navbtn next" id="btSceneNext"' + (btScene.step === total - 1 ? ' disabled' : '') + '>Câu tiếp ›</button></div>';
  }
  function btScenePlayerHTML(l, audio) {
    var scenes = btScenes(l);
    if (!scenes.length) return '';
    return '<article class="scene-wrap" id="btSceneBox"><div class="scene-head"><h3>Hoạt cảnh bài khóa · Bài ' + l.num + '</h3><span class="scene-source">Bài khóa kể chuyện · đọc từng câu</span></div>' +
      '<div class="scene-tabs">' + scenes.map(function (s, i) {
        return '<button class="scene-tab' + (i === btScene.scene ? ' active' : '') + '" data-bt-scene-tab="' + i + '" title="' + esc(s.label) + '">' + l.num + '-' + (i + 1) + '. Đoạn ' + (i + 1) + '</button>';
      }).join('') + '</div>' + audio +
      '<div id="btSceneStep">' + btSceneStepHTML(l) + '</div></article>';
  }
  function btMcqQuestionHTML(si, qi, q) {
    var key = si + '-' + qi, sel = btMcqAnswers[key];
    return '<div class="mcq-q"><div class="mcq-qtext"><strong>' + (qi + 1) + '. ' + esc(q.q) + '</strong>' +
      (q.py ? '<div class="pinyin">' + esc(q.py) + '</div>' : '') + '</div><div class="mcq-opts">' +
      q.options.map(function (o, i) {
        return '<button type="button" class="mcq-opt' + (sel === i ? (i === q.answer ? ' correct' : ' wrong') : '') + (sel !== undefined && i === q.answer ? ' answer' : '') + '" data-bt-mcq="' + key + '" data-opt="' + i + '"><span class="mcq-letter">' + 'ABCD'[i] + '</span> ' + esc(o) + '</button>';
      }).join('') + '</div>' +
      (sel !== undefined ? '<p class="mcq-feedback ' + (sel === q.answer ? 'ok' : 'bad') + '">' + (sel === q.answer ? '✓ Đúng rồi.' : '✗ Chưa đúng — đáp án đúng là ' + 'ABCD'[q.answer] + '.') + ' ' + esc(q.explain || '') + '</p>' : '') + '</div>';
  }
  function btMcqHTML(l) {
    var data = btQuiz(l);
    if (!data.length) return '';
    var si = Math.min(btScene.scene, data.length - 1), scene = data[si];
    if (!scene.qs || !scene.qs.length) return '';
    var total = 0, correct = 0, sceneCorrect = 0;
    data.forEach(function (s, k) { s.qs.forEach(function (q, qi) { total++; if (btMcqAnswers[k + '-' + qi] === q.answer) correct++; }); });
    scene.qs.forEach(function (q, qi) { if (btMcqAnswers[si + '-' + qi] === q.answer) sceneCorrect++; });
    return '<article class="info-card mcq-card"><h3>Trắc nghiệm bài khóa · Đọc bài khóa rồi chọn đáp án đúng</h3>' +
      '<div class="mcq-score">Đoạn này: <strong>' + sceneCorrect + '/' + scene.qs.length + '</strong> · Cả bài: <strong>' + correct + '/' + total + '</strong></div>' +
      '<div class="mcq-scene"><h4>' + esc(scene.title) + '</h4>' +
      scene.qs.map(function (q, qi) { return btMcqQuestionHTML(si, qi, q); }).join('') + '</div></article>';
  }
  function btMcqAwardCheck(l) {
    var data = btQuiz(l), total = 0, correct = 0, answered = 0;
    data.forEach(function (s, k) { s.qs.forEach(function (q, qi) { total++; var a = btMcqAnswers[k + '-' + qi]; if (a !== undefined) { answered++; if (a === q.answer) correct++; } }); });
    if (total > 0 && answered >= total) lbAwardOnce('quiz', 'textquiz:bo-tro-hsk4:' + l.num, correct, total);
  }
  function btUpdateSceneStep() {
    var st = document.getElementById('btSceneStep');
    if (st) st.innerHTML = btSceneStepHTML(lesson());
    var wrap = document.getElementById('btMcqWrap');
    if (wrap) wrap.innerHTML = btMcqHTML(lesson());
    document.querySelectorAll('[data-bt-scene-tab]').forEach(function (t) {
      t.classList.toggle('active', Number(t.getAttribute('data-bt-scene-tab')) === btScene.scene);
    });
  }
  function renderAnalysis(l) {
    var panel = $('#analysisPanel');
    if (!l.text || !l.text.length) { panel.innerHTML = ''; return; }
    btMcqLoad(l);
    var audio = l.audio ? '<div class="orig-audio-box"><div class="orig-audio-label">' + esc(l.audioLabel || ('Nghe bài khóa · Bài ' + l.num)) + '</div><audio class="orig-audio" controls preload="metadata" src="' + esc(l.audio) + '"></audio></div>' : '';
    var scenes = btScenes(l), d = l.analysis || {};
    /* Như khóa thường: thẻ fulltext-card (font KaiTi) chỉ chứa chữ Hán;
       bản dịch tiếng Việt nằm ngoài thẻ đó, dùng class scene-vi với font UI. */
    var viParas = l.text.filter(function (p) { return p.vi; });
    panel.innerHTML = '<div class="stack">' +
      (scenes.length ? btScenePlayerHTML(l, audio) : audio) +
      '<div id="btMcqWrap">' + btMcqHTML(l) + '</div>' +
      '<article class="info-card fulltext-card fulltext-page"><div class="fulltext-scene fulltext-has-ruby"><div class="fulltext-scene-head">课文</div>' +
      l.text.map(function (p) {
        return '<p class="fulltext-para fulltext-ruby">' + rubyHTML(p.zh, p.py) + '</p>';
      }).join('') + '</div></article>' +
      (viParas.length ? '<article class="info-card"><h3>Bản dịch tiếng Việt</h3>' +
        viParas.map(function (p) { return '<p class="scene-vi">' + esc(p.vi) + '</p>'; }).join('') +
        '</article>' : '') +
      (d.structures && d.structures.length ? '<article class="info-card"><h3>Cấu trúc hay nên nhớ</h3><div class="structure-list">' +
        d.structures.map(function (s) {
          return '<div class="structure"><div class="han">' + esc(s.han) + '</div><div class="pinyin">' + esc(s.pinyin) + '</div><strong>' + esc(s.meaning) + '</strong>' + (s.note ? '<div class="note">' + esc(s.note) + '</div>' : '') + '</div>';
        }).join('') + '</div></article>' : '') +
      (d.natural && d.natural.length ? '<article class="info-card"><h3>Người Trung Quốc có nói vậy không?</h3><ul class="natural-list">' +
        d.natural.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></article>' : '') +
      '</div>';
  }

  /* ===== Luyện tập ===== */
  var ART_WORKBOOK = '<svg viewBox="0 0 120 84" role="img" aria-label="Sách bài tập"><rect width="120" height="84" fill="#f3ead8"/><rect x="30" y="12" width="60" height="60" rx="4" fill="#ffffff" stroke="#173f63" stroke-width="2"/><rect x="30" y="12" width="9" height="60" fill="#d9a441"/><rect x="46" y="22" width="34" height="4" rx="2" fill="#173f63"/><rect x="46" y="32" width="34" height="4" rx="2" fill="#9aa8b5"/><rect x="46" y="42" width="22" height="4" rx="2" fill="#9aa8b5"/><rect x="46" y="54" width="28" height="4" rx="2" fill="#c8452c"/></svg>';
  var ART_FLASH = '<svg viewBox="0 0 120 84" role="img" aria-label="Flashcard"><rect width="120" height="84" fill="#e9eff6"/><rect x="38" y="10" width="52" height="58" rx="6" fill="#d9a441" transform="rotate(6 60 40)"/><rect x="28" y="14" width="52" height="58" rx="6" fill="#ffffff" stroke="#173f63" stroke-width="2"/><text x="54" y="48" text-anchor="middle" font-size="26" fill="#173f63" font-family="\'Noto Sans SC\',sans-serif">学</text><text x="54" y="63" text-anchor="middle" font-size="10" fill="#c8452c" font-family="\'Noto Sans SC\',sans-serif">xué</text></svg>';
  var ART_DICT = '<svg viewBox="0 0 120 84" role="img" aria-label="Nghe chép"><rect width="120" height="84" fill="#e2f0ec"/><path d="M36 58 V44 a24 24 0 0 1 48 0 V58" fill="none" stroke="#2e7d6b" stroke-width="5" stroke-linecap="round"/><rect x="30" y="54" width="12" height="16" rx="5" fill="#2e7d6b"/><rect x="78" y="54" width="12" height="16" rx="5" fill="#2e7d6b"/><rect x="52" y="64" width="16" height="5" rx="2.5" fill="#d9a441"/></svg>';
  var ART_FILL = '<svg viewBox="0 0 120 84" role="img" aria-label="Điền từ"><rect width="120" height="84" fill="#fbe9e4"/><rect x="18" y="38" width="24" height="6" rx="3" fill="#173f63"/><rect x="48" y="32" width="28" height="14" rx="3" fill="#ffffff" stroke="#c8452c" stroke-width="2" stroke-dasharray="4 3"/><rect x="82" y="38" width="20" height="6" rx="3" fill="#173f63"/><rect x="52" y="54" width="40" height="5" rx="2.5" fill="#9aa8b5"/></svg>';
  var ART_CLOZE = '<svg viewBox="0 0 120 84" role="img" aria-label="Đoạn văn"><rect width="120" height="84" fill="#e6f0e4"/><rect x="24" y="12" width="72" height="60" rx="4" fill="#ffffff" stroke="#4d7c4d" stroke-width="2"/><rect x="32" y="22" width="40" height="5" rx="2.5" fill="#4d7c4d"/><rect x="32" y="33" width="56" height="5" rx="2.5" fill="#b9cdb4"/><rect x="32" y="44" width="26" height="8" rx="2" fill="#ffffff" stroke="#c8452c" stroke-width="2" stroke-dasharray="3 2"/><rect x="62" y="45" width="26" height="5" rx="2.5" fill="#b9cdb4"/><rect x="32" y="58" width="48" height="5" rx="2.5" fill="#b9cdb4"/></svg>';
  var ART_PIC = '<svg viewBox="0 0 120 84" role="img" aria-label="Nhìn tranh"><rect width="120" height="84" fill="#e9eff6"/><rect x="18" y="14" width="84" height="56" rx="4" fill="#ffffff" stroke="#173f63" stroke-width="2"/><circle cx="42" cy="34" r="8" fill="#d9a441"/><path d="M24 64 L52 40 L70 54 L84 44 L96 64 Z" fill="#2e7d6b"/></svg>';
  var ART_TASK = '<svg viewBox="0 0 120 84" role="img" aria-label="Nhiệm vụ"><rect width="120" height="84" fill="#f3ecdd"/><rect x="30" y="10" width="60" height="64" rx="4" fill="#ffffff" stroke="#8a6d3b" stroke-width="2"/><rect x="50" y="6" width="20" height="10" rx="3" fill="#d9a441"/><path d="M40 28 l5 5 l9 -10" stroke="#2e7d6b" stroke-width="3" fill="none"/><rect x="58" y="27" width="24" height="5" rx="2.5" fill="#cbbfa3"/><path d="M40 44 l5 5 l9 -10" stroke="#2e7d6b" stroke-width="3" fill="none"/><rect x="58" y="43" width="24" height="5" rx="2.5" fill="#cbbfa3"/><rect x="40" y="60" width="42" height="5" rx="2.5" fill="#cbbfa3"/></svg>';
  var ART_TONE = '<svg viewBox="0 0 120 84" role="img" aria-label="Luyện thanh điệu"><rect width="120" height="84" fill="#F7EFE0"/><circle cx="60" cy="42" r="32" fill="#FFFDF7" stroke="#E7CB6E" stroke-width="1.5"/><g stroke-width="2.8" stroke-linecap="round" fill="none"><path d="M16 26 H38" stroke="#A54432"/><path d="M16 46 L38 32" stroke="#B98A2F"/><path d="M82 32 L90 42 L104 28" stroke="#2E7D6B"/><path d="M82 50 L104 64" stroke="#193B39"/></g><text x="60" y="49" text-anchor="middle" font-size="22" font-weight="800" fill="#193B39">音</text></svg>';
  function bookExCardsHTML(l) {
    var d = l.bookEx; if (!d) return '';
    var h = '';
    function card(art, cn, title, desc, tab) {
      return '<article class="gz-card"><div class="gz-art">' + art + '</div><div class="gz-cn">' + cn + '</div><h4>' + title + '</h4><p class="gz-desc">' + desc + '</p><button class="action gz-play" data-practice="' + tab + '">Luyện ngay</button></article>';
    }
    if (d.cloze) h += card(ART_CLOZE, '短文填空', 'Hoàn thành đoạn văn', 'Chọn nội dung phù hợp điền vào đoạn văn của bài.', 'cloze');
    if (d.pic && d.pic.length) h += card(ART_PIC, '看图造句', 'Nhìn tranh đặt câu', 'Nhìn tranh, dùng từ cho sẵn viết câu.', 'pic');
    if (d.tasks) h += card(ART_TASK, '任务活动', 'Nhiệm vụ', 'Hoạt động nói và viết theo bài, kèm bài mẫu.', 'task');
    return h;
  }
  function practiceCardsHTML(l) {
    if (!hasVocab(l)) return '';
    function card(art, cn, title, desc, tab) {
      return '<article class="gz-card"><div class="gz-art">' + art + '</div><div class="gz-cn">' + cn + '</div><h4>' + title + '</h4><p class="gz-desc">' + desc + '</p><button class="action gz-play" data-practice="' + tab + '">Luyện ngay</button></article>';
    }
    var wb = l.workbook
      ? card(ART_WORKBOOK, '练习册', 'Sách bài tập', 'Làm bài tập nghe, đọc, viết của bài rồi kiểm tra đáp án.', 'workbook')
      : '<article class="gz-card"><div class="gz-art">' + ART_WORKBOOK + '</div><div class="gz-cn">练习册</div><h4>Sách bài tập</h4><p class="gz-desc">Bài tập nghe, đọc trong sách bài tập, đang được biên soạn.</p><button class="action gz-play" disabled>Sắp ra mắt</button></article>';
    return '<div class="dictation-shell"><div class="gz-head"><span class="level-badge">Luyện tập</span><h3 class="game-title">Luyện tập · Bài ' + l.num + '</h3><p class="gz-sub">Chọn một dạng để luyện từ vựng và câu của bài.</p></div><div class="gz-grid">' +
      wb +
      card(ART_FLASH, '闪卡', 'Flashcard', 'Lật thẻ để nhớ chữ Hán, pinyin và nghĩa của từ.', 'flashcard') +
      card(ART_DICT, '听写', 'Nghe chép', 'Nghe câu rồi chép lại đúng chữ Hán.', 'quiz') +
      card(ART_FILL, '填空', 'Điền từ', 'Điền từ đúng vào chỗ trống trong câu.', 'fill') +
      bookExCardsHTML(l) +
      card(ART_TONE, '声调', 'Luyện thanh điệu', 'Nghe từ rồi chọn đúng pinyin có dấu thanh. 10 câu một ván.', 'tone') +
      '</div></div>';
  }
  function renderPractice(l) { $('#practicePanel').innerHTML = practiceCardsHTML(l); }

  /* Nghe chép */
  function dictItems(l) { return l.dictation || []; }
  function normalizeZh(t) { return String(t).normalize('NFKC').replace(/[\s，。！？、；：,.!?;:'"“”‘’（）()\-—]/g, '').toLowerCase(); }
  function dictFold(t) { return normalizeZh(t).replace(/她/g, '他'); }
  function renderDictation(l) {
    var panel = $('#quizPanel'), items = dictItems(l);
    if (!items.length) { panel.innerHTML = ''; return; }
    if (dictIdx >= items.length) {
      var score = Object.keys(dictResults).filter(function (k) { return dictResults[k].correct; }).length;
      if (Object.keys(dictResults).length >= items.length) lbAwardOnce('practice', 'dictation:bo-tro-hsk4:' + l.num, score, items.length);
      panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell"><div class="score-card"><span class="level-badge">Hoàn thành ' + items.length + ' câu</span><h3>Kết quả nghe chép</h3><div class="score">' + score + '/' + items.length + '</div><button class="action" id="dictationRedo">Làm lại ' + items.length + ' câu</button></div></div>';
      return;
    }
    var item = items[dictIdx], done = dictResults[dictIdx];
    panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell">' +
      '<div class="dictation-intro"><div><h3>Nghe và gõ lại câu tiếng Trung</h3><p class="count">Câu ' + (dictIdx + 1) + '/' + items.length + ' · Có thể nghe nhiều lần trước khi kiểm tra.</p></div><span class="level-badge">Nghe chép</span></div>' +
      '<div class="quiz-progress"><i style="width:' + (dictIdx / items.length * 100) + '%"></i></div>' +
      '<div class="listen-stage"><button class="listen-button" id="listenSentence" aria-label="Nghe câu ' + (dictIdx + 1) + '">▶</button><p class="listen-hint">Bấm để nghe tốc độ thường</p></div>' +
      '<div class="dictation-form"><label for="dictationInput"><strong>Gõ lại câu bạn nghe được</strong></label>' +
      '<input id="dictationInput" class="dictation-input" lang="zh-CN" autocomplete="off" placeholder="在这里输入中文…" value="' + (done ? esc(done.typed) : '') + '" ' + (done ? 'disabled' : '') + '>' +
      '<div class="dictation-actions"><button id="listenSlow">Nghe chậm</button><button id="showAnswer">Xem đáp án</button><button class="check" id="checkDictation" ' + (done ? 'disabled' : '') + '>Kiểm tra</button></div></div>' +
      '<div id="dictationFeedback">' + (done ? dictFeedback(l, done) : '') + '</div>' +
      '<div class="dictation-nav"><button id="dictationPrev" ' + (dictIdx === 0 ? 'disabled' : '') + '>← Câu trước</button>' +
      '<div class="dictation-dots">' + items.map(function (_, i) { return '<i class="dictation-dot ' + (dictResults[i] ? 'done' : '') + ' ' + (i === dictIdx ? 'current' : '') + '"></i>'; }).join('') + '</div>' +
      '<button id="dictationNext">' + (dictIdx === items.length - 1 ? 'Xem kết quả' : 'Câu sau →') + '</button></div></div>';
  }
  function dictFeedback(l, r) {
    var item = dictItems(l)[dictIdx];
    var py = (l.dictationPy || [])[dictIdx];
    return '<div class="dictation-result ' + (r.correct ? 'correct' : 'wrong') + '"><strong>' + (r.correct ? 'Chính xác!' : 'Chưa khớp hoàn toàn.') + '</strong>' +
      '<div class="answer-line">' + rubyHTML(item[0], py) + '</div><div class="answer-meta">' + esc(item[1]) + '</div>' +
      '<div class="focus-words">Trọng tâm ngữ pháp &amp; từ vựng: ' + esc(item[2]) + '</div>' +
      (!r.correct && r.typed ? '<div class="answer-meta">Bạn đã gõ: ' + esc(r.typed) + '</div>' : '') + '</div>';
  }
  function checkDictation(reveal) {
    var l = lesson(), item = dictItems(l)[dictIdx], input = $('#dictationInput');
    if (!input || !item) return;
    var typed = input.value.trim();
    if (!typed && !reveal) { input.focus(); return; }
    var correct = !reveal && dictFold(typed) === dictFold(item[0]);
    if (!reveal && !correct) {
      dictAttempts[dictIdx] = (dictAttempts[dictIdx] || 0) + 1;
      $('#dictationFeedback').innerHTML = '<div class="dictation-result wrong"><strong>Chưa khớp' + (dictAttempts[dictIdx] > 1 ? ' — lần thử ' + dictAttempts[dictIdx] : '') + '.</strong><div class="answer-meta">Nghe lại, sửa câu rồi bấm Kiểm tra lần nữa nhé.</div></div>';
      input.focus(); return;
    }
    dictResults[dictIdx] = { typed: typed, correct: correct, revealed: reveal };
    renderDictation(l);
  }

  /* Điền từ */
  function fillItems(l) { return (l.fill && l.fill.items) || []; }
  function renderFill(l) {
    var panel = $('#fillPanel'), items = fillItems(l);
    if (!items.length) { panel.innerHTML = ''; return; }
    if (fillIdx >= items.length) {
      var score = Object.keys(fillResults).filter(function (k) { return fillResults[k].correct; }).length;
      if (Object.keys(fillResults).length >= items.length) lbAwardOnce('practice', 'fill:bo-tro-hsk4:' + l.num, score, items.length);
      panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell"><div class="score-card"><span class="level-badge">Hoàn thành ' + items.length + ' câu</span><h3>Kết quả điền từ</h3><div class="score">' + score + '/' + items.length + '</div><button class="action" id="fillRedo">Làm lại</button></div></div>';
      return;
    }
    var it = items[fillIdx], done = fillResults[fillIdx];
    var used = {};
    items.forEach(function (x, i) { if (fillResults[i] && fillResults[i].correct) used[x.answer] = true; });
    var bank = shuffle(l.fill.bank).map(function (b) {
      return '<button type="button" class="bank-chip' + (used[b.w] ? ' used' : '') + '" data-fill-chip="' + esc(b.w) + '" ' + (used[b.w] ? 'disabled' : '') + '>' + esc(b.w) + '<span class="chip-py">' + esc(b.py) + '</span></button>';
    }).join('');
    panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell">' +
      '<div class="dictation-intro"><div><h3>Điền từ còn thiếu vào câu</h3><p class="count">Câu ' + (fillIdx + 1) + '/' + items.length + ' · Đọc gợi ý tiếng Việt, chọn từ trong ngân hàng từ rồi gõ vào chỗ trống.</p></div><span class="level-badge">Điền từ</span></div>' +
      '<div class="quiz-progress"><i style="width:' + (fillIdx / items.length * 100) + '%"></i></div>' +
      '<div class="listen-stage"><div class="bank-chips" aria-label="Ngân hàng từ của bài">' + bank + '</div>' +
      '<p class="blank-sentence">' + esc(it.sentence) + '</p><p class="blank-vi">' + esc(it.hintVi) + '</p>' +
      '<button class="listen-button" id="fillListen" aria-label="Nghe câu">▶</button><p class="listen-hint">Nghe cả câu (sẽ đọc cả đáp án — chỉ nghe khi thật bí)</p></div>' +
      '<div class="dictation-form"><label for="fillInput"><strong>Gõ từ còn thiếu (chữ Hán)</strong></label>' +
      '<input id="fillInput" class="dictation-input" lang="zh-CN" autocomplete="off" placeholder="输入缺少的词…" value="' + (done ? esc(done.typed) : '') + '" ' + (done ? 'disabled' : '') + '>' +
      '<div class="dictation-actions"><button id="fillShow">Xem đáp án</button><button class="check" id="fillCheck" ' + (done ? 'disabled' : '') + '>Kiểm tra</button></div></div>' +
      '<div id="fillFeedback">' + (done ? fillFeedback(it, done) : '') + '</div>' +
      '<div class="dictation-nav"><button id="fillPrev" ' + (fillIdx === 0 ? 'disabled' : '') + '>← Câu trước</button>' +
      '<div class="dictation-dots">' + items.map(function (_, i) { return '<i class="dictation-dot ' + (fillResults[i] ? 'done' : '') + ' ' + (i === fillIdx ? 'current' : '') + '"></i>'; }).join('') + '</div>' +
      '<button id="fillNext">' + (fillIdx === items.length - 1 ? 'Xem kết quả' : 'Câu sau →') + '</button></div></div>';
  }
  function fillFeedback(it, r) {
    if (r.correct) return '<div class="dictation-result correct"><strong>Đúng rồi!</strong><div class="answer-line">' + esc(it.fullSentence) + '</div><div class="answer-meta">' + esc(it.fullPinyin) + '</div><div class="answer-meta">' + esc(it.hintVi) + '</div></div>';
    return '<div class="dictation-result wrong"><strong>Đáp án đúng là:</strong><div class="answer-line">' + esc(it.fullSentence) + '</div><div class="answer-meta">' + esc(it.fullPinyin) + '</div><div class="answer-meta">' + esc(it.hintVi) + '</div></div>';
  }
  function checkFill(reveal) {
    var l = lesson(), it = fillItems(l)[fillIdx], input = $('#fillInput');
    if (!input || !it) return;
    var typed = input.value.trim();
    if (!typed && !reveal) { input.focus(); return; }
    var correct = !reveal && normalizeZh(typed) === normalizeZh(it.answer);
    if (!reveal && !correct) {
      $('#fillFeedback').innerHTML = '<div class="dictation-result wrong"><strong>Chưa khớp.</strong><div class="answer-meta">Thử lại nhé, hoặc bấm Xem đáp án.</div></div>';
      input.focus(); return;
    }
    fillResults[fillIdx] = { typed: typed, correct: correct };
    renderFill(l);
  }

  /* Luyện thanh điệu */
  var TONE_MAP = { 'ā': ['a', 1], 'á': ['a', 2], 'ǎ': ['a', 3], 'à': ['a', 4], 'ē': ['e', 1], 'é': ['e', 2], 'ě': ['e', 3], 'è': ['e', 4], 'ī': ['i', 1], 'í': ['i', 2], 'ǐ': ['i', 3], 'ì': ['i', 4], 'ō': ['o', 1], 'ó': ['o', 2], 'ǒ': ['o', 3], 'ò': ['o', 4], 'ū': ['u', 1], 'ú': ['u', 2], 'ǔ': ['u', 3], 'ù': ['u', 4], 'ǖ': ['ü', 1], 'ǘ': ['ü', 2], 'ǚ': ['ü', 3], 'ǜ': ['ü', 4] };
  var TONES = { a: ['a', 'ā', 'á', 'ǎ', 'à'], e: ['e', 'ē', 'é', 'ě', 'è'], i: ['i', 'ī', 'í', 'ǐ', 'ì'], o: ['o', 'ō', 'ó', 'ǒ', 'ò'], u: ['u', 'ū', 'ú', 'ǔ', 'ù'], 'ü': ['ü', 'ǖ', 'ǘ', 'ǚ', 'ǜ'] };
  function toneVariants(pinyin, count) {
    var chars = Array.from(pinyin), out = [];
    chars.forEach(function (ch, idx) {
      var t = TONE_MAP[ch]; if (!t) return;
      for (var ti = 1; ti <= 4; ti++) {
        if (ti === t[1]) continue;
        var v = chars.slice(); v[idx] = TONES[t[0]][ti]; out.push(v.join(''));
      }
    });
    return shuffle(Array.from(new Set(out)).filter(function (x) { return x !== pinyin; })).slice(0, count);
  }
  function stripMarksPy(py) {
    var map = { 'ā': 'a', 'á': 'a', 'ǎ': 'a', 'à': 'a', 'ē': 'e', 'é': 'e', 'ě': 'e', 'è': 'e', 'ī': 'i', 'í': 'i', 'ǐ': 'i', 'ì': 'i', 'ō': 'o', 'ó': 'o', 'ǒ': 'o', 'ò': 'o', 'ū': 'u', 'ú': 'u', 'ǔ': 'u', 'ù': 'u', 'ǖ': 'ü', 'ǘ': 'ü', 'ǚ': 'ü', 'ǜ': 'ü' };
    return Array.from(String(py || '')).map(function (c) { return map[c] || c; }).join('');
  }
  function toneNewRound(l) {
    var pool = l.vocab.map(function (v, i) { return i; }).filter(function (i) { return /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(l.vocab[i].pinyin); });
    if (!pool.length) return null;
    var idx = pool[Math.floor(Math.random() * pool.length)];
    var v = l.vocab[idx];
    return { idx: idx, opts: shuffle([v.pinyin].concat(toneVariants(v.pinyin, 3))), done: false, picked: -1 };
  }
  function renderTone(l) {
    var panel = $('#tonePanel');
    if (!panel) return;
    if (!hasVocab(l)) { panel.innerHTML = ''; return; }
    if (!tone) tone = { score: 0, lives: 3, streak: 0, correct: 0, missed: [], correctSet: {}, round: null, over: false, total: 10, answered: 0 };
    if (tone.over) {
      var missedHtml = tone.missed.length ? '<div class="game-missed"><h4>Từ bạn đã chọn sai thanh, ôn lại ngay nhé</h4><div class="game-missed-list">' + tone.missed.map(function (i) { var v = l.vocab[i]; return '<div class="game-missed-item"><img src="' + esc(vocabPhoto(v, i)) + '" alt=""><div><div class="han">' + esc(v.word) + '</div><div class="pinyin">' + esc(v.pinyin) + '</div><div>' + esc(v.meaning) + '</div></div></div>'; }).join('') + '</div></div>' : '<p class="game-perfect">Ván này bạn không sai thanh nào, tai nghe chuẩn quá!</p>';
      panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell"><div class="score-card"><span class="level-badge">Kết thúc ván</span><h3>Luyện Thanh Điệu · Bài ' + l.num + '</h3><div class="score">' + tone.score + ' điểm</div><p>Chọn đúng: <strong>' + tone.correct + '/' + tone.total + ' từ</strong></p>' + missedHtml + '<button class="action game-play" id="tnRestart">Luyện lại</button><button class="game-other" data-main="practice">Chọn dạng luyện tập khác</button></div></div>';
      return;
    }
    if (!tone.round) tone.round = toneNewRound(l);
    var r = tone.round;
    if (!r) { panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell"><p class="game-note">Bài này chưa có từ phù hợp để luyện thanh điệu.</p></div>'; return; }
    var v = l.vocab[r.idx];
    var msg = '';
    if (r.done) {
      var ok = r.opts[r.picked] === v.pinyin;
      msg = ok ? 'Đúng rồi! <strong>' + esc(v.pinyin) + '</strong> · ' + esc(v.meaning) : 'Chưa đúng. Đáp án là <strong>' + esc(v.pinyin) + '</strong> · ' + esc(v.meaning);
    }
    panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell">' +
      '<div class="cn-bar"><div class="cn-top"><div class="cn-stats">' +
      '<div class="cn-stat"><span class="cn-stat-label">Điểm</span><strong class="cn-stat-value" id="tnScore">' + tone.score + '</strong></div>' +
      '<div class="cn-stat"><span class="cn-stat-label">Câu</span><strong class="cn-stat-value" id="tnProgress">' + Math.min(tone.answered + 1, tone.total) + '/' + tone.total + '</strong></div>' +
      '<div class="cn-stat"><span class="cn-stat-label">Mạng</span><span class="cn-stat-value" id="tnLives" aria-label="Số mạng còn lại">' + heartsHTML(tone.lives) + '</span></div>' +
      '</div><div class="cn-actions"><button class="cn-btn cn-btn-icon" id="tnRestart" aria-label="Luyện lại">↻</button></div></div>' +
      '<div class="cn-track"><div class="cn-fill" id="tnFill" style="width:' + (tone.answered / tone.total * 100) + '%"></div></div></div>' +
      '<div id="tnBox"><div class="tn-card"><span class="level-badge">Nghe và chọn thanh điệu</span>' +
      '<div class="tn-guide-pills" aria-hidden="true"><span>ˉ Thanh 1</span><span>ˊ Thanh 2</span><span>ˇ Thanh 3</span><span>ˋ Thanh 4</span></div>' +
      '<div class="tn-medallion"><div class="tn-han">' + esc(v.word) + '</div><div class="tn-base">' + esc(stripMarksPy(v.pinyin)) + '</div></div>' +
      '<button class="tn-listen" id="tnListen">🔊 Nghe lại phát âm</button>' +
      '<div class="tn-opts">' + r.opts.map(function (o, k) {
        var cls = r.done ? (o === v.pinyin ? ' right' : (k === r.picked ? ' wrong' : '')) : '';
        return '<button class="tn-opt' + cls + '" data-tone-answer="' + k + '"' + (r.done ? ' disabled' : '') + '><span class="ans-num">' + (k + 1) + '</span><span>' + esc(o) + '</span></button>';
      }).join('') + '</div><p class="tn-msg" id="tnMsg">' + msg + '</p></div></div></div>';
  }
  function toneAnswer(k) {
    var l = lesson();
    if (!tone || !tone.round || tone.round.done || tone.over) return;
    markStreak();
    var r = tone.round, v = l.vocab[r.idx];
    r.done = true; r.picked = k;
    var ok = r.opts[k] === v.pinyin;
    tone.answered++;
    if (ok) { tone.correctSet[r.idx] = 1; tone.score += 10; tone.streak++; tone.correct++; }
    else { tone.lives--; tone.streak = 0; if (tone.missed.indexOf(r.idx) < 0) tone.missed.push(r.idx); }
    renderTone(l);
    var g = tone;
    setTimeout(function () {
      if (tone !== g || g.over) return;
      if (g.lives <= 0 || g.answered >= g.total) {
        g.over = true;
        var cs = Object.keys(g.correctSet).length;
        if (window.LB && cs) LB.award('game', 'game-tone:bo-tro-hsk4:' + l.num, cs, cs + g.missed.length);
        if (typeof Streak !== 'undefined' && Streak.noteGame && cs) Streak.noteGame(cs);
      } else g.round = null;
      renderTone(lesson());
    }, ok ? 900 : 1500);
  }

  /* ===== Sách bài tập (bài tập gốc theo từ vựng/bài khóa, chấm điểm như khóa thường) ===== */
  function wbItems(l) {
    var d = l.workbook; if (!d) return [];
    var out = [];
    (d.listening || []).forEach(function (it, i) { out.push({ key: 'lis-' + (i + 1), it: it }); });
    (d.picListen || []).forEach(function (it, i) { out.push({ key: 'pic-' + (i + 1), it: it }); });
    ((d.reading && d.reading.items) || []).forEach(function (it, i) { out.push({ key: 'read-' + (i + 1), it: it }); });
    (d.judge || []).forEach(function (it, i) { out.push({ key: 'judge-' + (i + 1), it: it }); });
    return out;
  }
  function wbFind(l, key) {
    var f = wbItems(l).filter(function (x) { return x.key === key; })[0];
    return f ? f.it : null;
  }
  function wbAnswerText(it) {
    if (it.options) return 'ABCD'[it.answer] + ' · ' + it.options[it.answer];
    return it.answer === 0 ? '对' : '错';
  }
  function wbSave(l) { if (wbState) progSave('workbook', l.num, { answers: wbState.answers, extra: wbState.extra, checked: wbState.checked }); }
  function wbEnsure(l) {
    if (!wbState || wbState.lesson !== l.num) {
      var sv = progLoad('workbook', l.num);
      wbState = sv ? { lesson: l.num, answers: sv.answers || {}, extra: sv.extra || {}, checked: !!sv.checked }
                   : { lesson: l.num, answers: {}, extra: {}, checked: false };
    }
    return wbState;
  }
  function wbCounts(l) {
    var items = wbItems(l), answered = 0, correct = 0;
    items.forEach(function (x) { var a = wbState.answers[x.key]; if (a) { answered++; if (a.correct) correct++; } });
    return { total: items.length, answered: answered, correct: correct };
  }
  function wbOptClass(ans, val) {
    if (!ans || ans.given !== val) return '';
    if (!wbState.checked) return ' wb-chosen';
    return ans.correct ? ' wb-chosen-ok' : ' wb-chosen-bad';
  }
  function wbFeedback(ans, it) {
    if (!(ans && wbState.checked)) return '';
    var h = ans.correct ? '<span class="wb-ok">✓ Đúng rồi!</span>' : '<span class="wb-bad">✗ Chưa đúng. Đáp án: <strong>' + esc(wbAnswerText(it)) + '</strong></span>';
    if (it.explainVi) h += ' <span class="wb-note">' + esc(it.explainVi) + '</span>';
    if (it.listen) h += '<p class="wb-passage">' + esc(it.listen) + '</p>';
    return h;
  }
  function wbOptsHTML(key, ans, options) {
    var row = options.length >= 2 && options.every(function (o) { return Array.from(String(o)).length <= 8 && !/[。？！；]/.test(o); });
    return '<div class="wb-opts' + (row ? ' wb-opts-row' : '') + '"' + (row ? ' data-count="' + options.length + '"' : '') + '>' + options.map(function (o, i) {
      return '<button class="wb-opt' + wbOptClass(ans, o) + '" data-wb-opt="' + key + '" data-val="' + esc(o) + '"' + (wbState.checked ? ' disabled' : '') + '><span class="ans-num">' + 'ABCD'[i] + '</span><span>' + esc(o) + '</span></button>';
    }).join('') + '</div>';
  }
  function wbItemHTML(key, no, it, inner) {
    var ans = wbState.answers[key];
    return '<div class="wb-item" data-wb-item="' + key + '"><div class="wb-item-head"><span class="wb-item-no">' + no + '.</span></div>' + inner +
      '<div class="wb-feedback">' + wbFeedback(ans, it) + '</div></div>';
  }
  function renderWorkbook(l) {
    var panel = $('#workbookPanel');
    if (!panel) return;
    var d = l.workbook;
    if (!d) {
      panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell"><div class="score-card"><span class="level-badge">Sắp ra mắt</span><h3>Sách bài tập · Bài ' + l.num + '</h3><p>Phần này đang được biên soạn, sẽ ra mắt sau nhé.</p><button class="action" data-main="practice">Chọn dạng luyện tập khác</button></div></div>';
      return;
    }
    wbEnsure(l);
    var c = wbCounts(l);
    var h = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell">';
    h += '<div class="gz-head"><span class="level-badge">Sách bài tập</span><h3 class="game-title">Sách bài tập · Bài ' + l.num + '</h3><p class="gz-sub">' + esc(d.section) + ' · ' + esc(d.sectionVi) + ' · ' + c.total + ' câu chấm điểm</p></div>';
    h += '<div class="wb-score"><span id="wbScore">' + (wbState.checked ? 'Đúng ' + c.correct + '/' + c.total + ' câu' : 'Đã làm ' + c.answered + '/' + c.total + ' câu') + '</span><div class="quiz-progress"><i id="wbScoreBar" style="width:' + (c.total ? Math.round((wbState.checked ? c.correct : c.answered) / c.total * 100) : 0) + '%"></i></div></div>';
    if (l.audio) h += '<div class="orig-audio-box"><div class="orig-audio-label">' + esc(l.audioLabel || ('Nghe bài khóa · Bài ' + l.num)) + '</div><audio class="orig-audio" controls preload="metadata" src="' + esc(l.audio) + '"></audio></div>';
    // Phần 1: Nghe
    h += '<article class="grammar-card wb-ex"><div class="grammar-title">第一部分 · 听力</div><div class="grammar-body">';
    h += '<div class="wb-part"><div class="wb-part-head"><div class="wb-part-ord">第一部分 · Phần 1</div><div class="wb-part-title">听录音，选择正确答案</div><p class="wb-note">Nghe rồi chọn đáp án đúng. Bấm nút nghe ở mỗi câu, có thể nghe nhiều lần.</p></div>';
    (d.listening || []).forEach(function (it, i) {
      var key = 'lis-' + (i + 1);
      h += wbItemHTML(key, i + 1, it,
        '<button class="py-mixer-listen is-primary" data-wb-listen="' + key + '">▶ Nghe câu ' + (i + 1) + '</button>' +
        '<p class="wb-question">' + esc(it.question) + '</p>' + wbOptsHTML(key, wbState.answers[key], it.options));
    });
    h += '</div><div class="wb-part"><div class="wb-part-head"><div class="wb-part-ord">第二部分 · Phần 2</div><div class="wb-part-title">听录音，选择正确的图片</div><p class="wb-note">Nghe câu rồi chọn hình đúng.</p></div>';
    (d.picListen || []).forEach(function (it, i) {
      var key = 'pic-' + (i + 1), ans = wbState.answers[key];
      h += wbItemHTML(key, i + 1, it,
        '<button class="py-mixer-listen is-primary" data-wb-listen="' + key + '">▶ Nghe câu ' + (i + 1) + '</button>' +
        '<div class="wb-grid wb-grid-pic" data-cols="' + it.pictures.length + '">' + it.pictures.map(function (src, pi) {
          return '<button class="wb-opt wb-pic-opt' + wbOptClass(ans, it.options[pi]) + '" data-wb-opt="' + key + '" data-val="' + esc(it.options[pi]) + '"' + (wbState.checked ? ' disabled' : '') + '><img src="' + esc(src) + '" alt="Hình ' + 'ABCD'[pi] + '" loading="lazy"><span class="ans-num">' + 'ABCD'[pi] + '</span></button>';
        }).join('') + '</div>');
    });
    h += '</div></div></article>';
    // Phần đọc
    if (d.reading) {
      h += '<article class="grammar-card wb-ex"><div class="grammar-title">阅读 · Đọc hiểu</div><div class="grammar-body">';
      h += '<div class="wb-part"><div class="wb-part-head"><div class="wb-part-ord">第三部分 · Phần 3</div><div class="wb-part-title">读短文，选择正确答案</div><p class="wb-note">Đọc đoạn văn rồi chọn đáp án đúng.</p></div>';
      h += '<p class="wb-passage">' + esc(d.reading.passage) + '</p>';
      d.reading.items.forEach(function (it, i) {
        var key = 'read-' + (i + 1);
        h += wbItemHTML(key, i + 1, it, '<p class="wb-question">' + esc(it.question) + '</p>' + wbOptsHTML(key, wbState.answers[key], it.options));
      });
      h += '</div>';
      if (d.judge && d.judge.length) {
        h += '<div class="wb-part"><div class="wb-part-head"><div class="wb-part-ord">第四部分 · Phần 4</div><div class="wb-part-title">根据课文判断对错</div><p class="wb-note">Dựa vào bài khóa, phán đoán đúng （对） hay sai （错）.</p></div>';
        d.judge.forEach(function (it, i) {
          var key = 'judge-' + (i + 1);
          h += wbItemHTML(key, i + 1, it, '<p class="wb-question">' + esc(it.statement) + '</p>' + wbOptsHTML(key, wbState.answers[key], ['对', '错']));
        });
        h += '</div>';
      }
      h += '</div></article>';
    }
    // Viết: dịch câu (không chấm tự động)
    if (d.translate && d.translate.length) {
      h += '<article class="grammar-card wb-ex wb-extra"><div class="wb-extra-head"><div class="grammar-title">写作 · Viết</div><span class="wb-extra-badge">Không chấm điểm tự động</span></div><div class="grammar-body">';
      h += '<p class="wb-extra-lead">Phần này không chấm điểm tự động. Bài viết của bạn được lưu tự động trên máy này; viết xong bấm Xem câu mẫu để tự đối chiếu.</p>';
      h += '<section class="wb-extra-sec"><div class="wb-extra-sec-head"><span class="wb-extra-tag">Dịch câu</span><h4 class="wb-extra-sec-title">Dịch câu từ tiếng Việt sang tiếng Trung</h4></div><div class="wb-extra-list">';
      d.translate.forEach(function (t, i) {
        h += '<div class="wb-extra-card"><label class="wb-extra-qrow" for="wb-extra-t' + i + '"><span class="wb-extra-idx">' + (i + 1) + '</span><span class="wb-extra-q">' + esc(t.vi) + '</span></label>' +
          '<textarea class="wb-extra-input" id="wb-extra-t' + i + '" rows="2" placeholder="Nhập câu tiếng Trung của bạn…">' + esc(wbState.extra[i] || '') + '</textarea>' +
          '<div class="dictation-actions"><button data-wb-sample="' + i + '">Xem câu mẫu</button></div>' +
          '<div class="pic-sample" id="wbSample-' + i + '" hidden><strong>Câu mẫu:</strong><div class="han-sans">' + esc(t.sample) + '</div></div></div>';
      });
      h += '</div></section></div></article>';
    }
    // Kiểm tra / làm lại
    h += '<article class="grammar-card wb-submit"><div class="grammar-title">Kiểm tra đáp án</div><div class="grammar-body">' +
      '<p id="wbScoreLine">' + (wbState.checked ? 'Điểm của bạn: <strong>' + c.correct + '/' + c.total + '</strong>' : 'Đã làm <strong>' + c.answered + '/' + c.total + '</strong> câu. Bấm Kiểm tra đáp án để xem điểm nhé.') + '</p>' +
      '<div class="wb-submit-row"><button class="py-mixer-listen is-primary" id="wbCheck"' + (wbState.checked ? ' disabled' : '') + '>Kiểm tra đáp án</button><button class="py-mixer-listen" id="wbRetry">Làm lại</button></div>' +
      '<p id="wbSubmitMsg">' + (wbState.checked ? 'Bạn làm đúng ' + c.correct + '/' + c.total + ' câu!' : '') + '</p></div></article>';
    h += '</div>';
    panel.innerHTML = h;
  }
  function wbUpdateScore(l) {
    var c = wbCounts(l);
    var el = document.getElementById('wbScore');
    if (el) el.textContent = wbState.checked ? 'Đúng ' + c.correct + '/' + c.total + ' câu' : 'Đã làm ' + c.answered + '/' + c.total + ' câu';
    var bar = document.getElementById('wbScoreBar');
    if (bar) bar.style.width = (c.total ? Math.round((wbState.checked ? c.correct : c.answered) / c.total * 100) : 0) + '%';
    var sub = document.getElementById('wbScoreLine');
    if (sub) sub.innerHTML = wbState.checked ? 'Điểm của bạn: <strong>' + c.correct + '/' + c.total + '</strong>' : 'Đã làm <strong>' + c.answered + '/' + c.total + '</strong> câu. Bấm Kiểm tra đáp án để xem điểm nhé.';
  }
  function wbAnswer(key, val) {
    var l = lesson();
    if (!wbState || wbState.checked) return;
    var it = wbFind(l, key); if (!it) return;
    var correctVal = it.options ? it.options[it.answer] : (it.answer === 0 ? '对' : '错');
    wbState.answers[key] = { given: val, correct: val === correctVal };
    wbSave(l);
    var box = document.querySelector('[data-wb-item="' + key + '"]');
    if (box) box.querySelectorAll('button[data-wb-opt]').forEach(function (b) { b.classList.toggle('wb-chosen', b.getAttribute('data-val') === val); });
    wbUpdateScore(l);
  }
  function wbCheckAll(l) {
    if (!wbState || wbState.checked) return;
    wbItems(l).forEach(function (x) { if (!wbState.answers[x.key]) wbState.answers[x.key] = { given: '', correct: false }; });
    wbState.checked = true;
    wbSave(l); markStreak();
    var c = wbCounts(l);
    if (window.LB) LB.award('workbook', 'workbook:bo-tro-hsk4:' + l.num, c.correct, c.total);
    renderWorkbook(l);
  }
  function wbReset(l) {
    wbState = { lesson: l.num, answers: {}, extra: {}, checked: false };
    wbSave(l);
    renderWorkbook(l);
  }

  /* ===== Bài tập cuối bài: đoạn văn / nhìn tranh / nhiệm vụ (như khóa thường) ===== */
  function clozeSave(l) { progSave('cloze', l.num, { sel: clozeSel, checked: clozeChecked }); }
  function clozeScore(l) {
    var d = l.bookEx; if (!d) return 0;
    var c = 0; d.cloze.answers.forEach(function (a, i) { if (clozeSel[i] === a) c++; }); return c;
  }
  function renderCloze(l) {
    var panel = $('#clozePanel'); if (!panel) return;
    var d = l.bookEx;
    if (!d || !d.cloze) { panel.innerHTML = '<div class="empty">Bài này chưa có bài hoàn thành đoạn văn.</div>'; return; }
    var sv = progLoad('cloze', l.num);
    clozeSel = (sv && Array.isArray(sv.sel)) ? sv.sel : [];
    clozeChecked = !!(sv && sv.checked); clozeActive = 0;
    renderClozeBody(l);
  }
  function renderClozeBody(l) {
    var panel = $('#clozePanel'); if (!panel) return;
    var d = l.bookEx; if (!d || !d.cloze) return;
    var cz = d.cloze, total = cz.answers.length, passage = '';
    cz.parts.forEach(function (p, i) {
      passage += esc(p);
      if (i < total) {
        var sel = clozeSel[i];
        var label = (sel !== undefined && sel !== null) ? esc(cz.options[sel].zh) : '＿＿';
        var cls = 'cloze-blank' + (i === clozeActive ? ' active' : '');
        if (clozeChecked) cls += sel === cz.answers[i] ? ' ok' : ' bad';
        passage += '<button type="button" class="' + cls + '" data-cloze-blank="' + i + '"><span class="cloze-num">' + (i + 1) + '</span>' + label + '</button>';
      }
    });
    var opts = cz.options.map(function (o, i) {
      return '<button type="button" class="cloze-opt' + (clozeSel.indexOf(i) >= 0 ? ' used' : '') + '" data-cloze-opt="' + i + '"><strong>' + 'ABCD'[i] + '</strong> ' + esc(o.zh) + '</button>';
    }).join('');
    var foot;
    if (clozeChecked) {
      var c = clozeScore(l);
      foot = '<div class="score-card"><span class="level-badge">Hoàn thành ' + total + ' chỗ trống</span><h3>Kết quả đoạn văn</h3><div class="score">' + c + '/' + total + '</div><p>' + (c === total ? 'Đoạn văn hoàn chỉnh rồi, bạn nắm mạch ý rất chắc!' : 'Đọc lại đoạn văn hoàn chỉnh bên dưới để nhớ cách nối ý nhé.') + '</p><div class="cloze-full-vi">' + esc(cz.passageVi) + '</div><button class="action" id="clozeRedo">Làm lại</button></div>';
    } else {
      foot = '<div class="dictation-actions"><button class="check" id="clozeCheck">Kiểm tra</button></div><p class="listen-hint">Chạm vào chỗ trống rồi chọn đáp án bên dưới. Mỗi đáp án chỉ dùng một lần.</p>';
    }
    panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell"><div class="dictation-intro"><div><h3>Hoàn thành đoạn văn</h3><p class="count">Chọn nội dung phù hợp điền vào ' + total + ' chỗ trống （选择合适的内容完成短文）.</p></div><span class="level-badge">Đoạn văn</span></div><div class="cloze-passage">' + passage + '</div><div class="cloze-opts">' + opts + '</div>' + foot + '</div>';
  }
  function picSave(l) { progSave('pic', l.num, { index: picIndex, results: picResults, show: picShow }); }
  function renderPic(l) {
    var panel = $('#picPanel'); if (!panel) return;
    var d = l.bookEx;
    if (!d || !Array.isArray(d.pic) || !d.pic.length) { panel.innerHTML = '<div class="empty">Bài này chưa có bài nhìn tranh đặt câu.</div>'; return; }
    var sv = progLoad('pic', l.num);
    picIndex = (sv && sv.index) || 0; picResults = (sv && sv.results) || {}; picShow = (sv && sv.show) || {};
    renderPicBody(l);
  }
  function renderPicBody(l) {
    var panel = $('#picPanel'); if (!panel) return;
    var d = l.bookEx; if (!d || !d.pic) return;
    var total = d.pic.length;
    if (picIndex >= total) {
      var done = Object.keys(picResults).filter(function (k) { return picResults[k] && picResults[k].ok; }).length;
      panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell"><div class="score-card"><span class="level-badge">Hoàn thành ' + total + ' tranh</span><h3>Kết quả đặt câu</h3><div class="score">' + done + '/' + total + '</div><p>Đặt câu theo tranh giúp bạn dùng từ mới trong ngữ cảnh thật. Đọc lại các câu mẫu để nhớ cách diễn đạt tự nhiên nhé.</p><button class="action" id="picRedo">Làm lại</button></div></div>';
      return;
    }
    var it = d.pic[picIndex], res = picResults[picIndex], show = picShow[picIndex];
    var r = exampleRubyHTML({ word: it.word }, it.sample, it.samplePinyin);
    var sampleHtml = ((res && res.ok) || show) ? '<div class="pic-sample"><strong>Câu mẫu:</strong>' + (r ? '<div class="ex-ruby">' + r + '</div>' : '<div class="han-sans">' + esc(it.sample) + '</div>') + '<div class="xy-ex-vi">' + esc(it.sampleVi) + '</div></div>' : '';
    var fb = res ? (res.ok
      ? '<div class="dictation-result correct"><strong>Đúng rồi!</strong><div class="answer-meta">Câu của bạn đã dùng đúng từ ' + esc(it.word) + '.</div></div>'
      : '<div class="dictation-result wrong"><strong>Chưa đạt.</strong><div class="answer-meta">Câu cần có từ ' + esc(it.word) + ' (' + esc(it.wordPinyin) + ': ' + esc(it.wordVi) + '). Thử viết lại nhé.</div></div>') : '';
    panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell"><div class="dictation-intro"><div><h3>Nhìn tranh đặt câu</h3><p class="count">Tranh ' + (picIndex + 1) + '/' + total + ' · Dùng từ cho sẵn viết một câu về tranh （看图，用词语造句）.</p></div><span class="level-badge">Đặt câu</span></div>' +
      '<div class="quiz-progress"><i style="width:' + (picIndex / total * 100) + '%"></i></div>' +
      '<img class="pic-img" src="' + esc(it.img) + '" alt="Tranh luyện đặt câu với từ ' + esc(it.word) + '">' +
      '<div class="pic-word"><span class="han-sans">' + esc(it.word) + '</span><span class="pic-word-py">' + esc(it.wordPinyin) + '</span><span class="pic-word-vi">' + esc(it.wordVi) + '</span></div>' +
      '<div class="dictation-form"><label for="picInput"><strong>Viết câu của bạn (chữ Hán)</strong></label><textarea id="picInput" class="dictation-input pic-input" lang="zh-CN" rows="2" placeholder="用这个词写一句话…">' + (res ? esc(res.typed) : '') + '</textarea>' +
      '<div class="dictation-actions"><button id="picShowBtn">Xem câu mẫu</button><button class="check" id="picCheck">Kiểm tra</button></div></div>' +
      '<div id="picFeedback">' + fb + sampleHtml + '</div>' +
      '<div class="dictation-nav"><button id="picPrev" ' + (picIndex === 0 ? 'disabled' : '') + '>← Tranh trước</button><div class="dictation-dots">' + d.pic.map(function (_, i) { return '<i class="dictation-dot ' + (picResults[i] && picResults[i].ok ? 'done' : '') + ' ' + (i === picIndex ? 'current' : '') + '"></i>'; }).join('') + '</div><button id="picNext">' + (picIndex === total - 1 ? 'Xem kết quả' : 'Tranh sau →') + '</button></div></div>';
  }
  function taskSave(l) {
    var ta = document.getElementById('taskWrite');
    var sv = progLoad('task', l.num) || {};
    progSave('task', l.num, { show: taskShow, writeText: ta ? ta.value : (sv.writeText || '') });
  }
  function renderTask(l) {
    var panel = $('#taskPanel'); if (!panel) return;
    var d = l.bookEx;
    if (!d || !d.tasks) { panel.innerHTML = '<div class="empty">Bài này chưa có nhiệm vụ.</div>'; return; }
    var sv = progLoad('task', l.num);
    taskShow = (sv && sv.show) || taskShow || {};
    var writeText = (sv && sv.writeText) || '';
    var t = d.tasks;
    var hanCount = (writeText.match(/[\u4e00-\u9fff]/g) || []).length;
    panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell"><div class="dictation-intro"><div><h3>Nhiệm vụ của bài</h3><p class="count">Hoạt động nói và viết theo bài （任务活动）.</p></div><span class="level-badge">Nhiệm vụ</span></div>' +
      '<article class="info-card"><h3>' + esc(t.speakTypeZh) + ' · ' + esc(t.speakTypeVi) + '</h3><p class="han-sans task-zh">' + esc(t.speakZh) + '</p><p>' + esc(t.speakVi) + '</p><div class="dictation-actions"><button id="taskSpeakShow">' + (taskShow.speak ? 'Ẩn bài mẫu' : 'Xem bài mẫu') + '</button></div>' +
      (taskShow.speak ? '<div class="pic-sample"><strong>Bài mẫu:</strong><p class="han-sans task-zh">' + esc(t.speakSample) + '</p><p>' + esc(t.speakSampleVi) + '</p></div>' : '') + '</article>' +
      '<article class="info-card"><h3>写作 · Viết đoạn văn</h3><p class="han-sans task-zh">' + esc(t.writeZh) + '</p><p>' + esc(t.writeVi) + '</p>' +
      '<div class="dictation-form"><label for="taskWrite"><strong>Bài viết của bạn</strong> <span id="taskCount" class="pic-word-py">' + hanCount + '/' + t.minChars + ' chữ Hán</span></label><textarea id="taskWrite" class="dictation-input pic-input" lang="zh-CN" rows="6" placeholder="在这里写你的作文…">' + esc(writeText) + '</textarea>' +
      '<div class="dictation-actions"><button id="taskWriteShow">' + (taskShow.write ? 'Ẩn bài mẫu' : 'Xem bài mẫu') + '</button></div></div>' +
      (taskShow.write ? '<div class="pic-sample"><strong>Bài mẫu:</strong><p class="han-sans task-zh">' + esc(t.writeSample) + '</p><p>' + esc(t.writeSampleVi) + '</p></div>' : '') + '</article></div>';
  }


  /* ===== Trò chơi (parity khóa HSK4 thường: code game chép từ engine.js live,
     chỉ thay nguồn dữ liệu sang Bài bổ trợ qua các shim ngay dưới) ===== */
  var guessPanel = document.getElementById('guessPanel');
  var gameRaf = 0, tower = null, towerRaf = 0, towerTimer = 0, cannon = null, cannonRaf = 0, currentGame = null;
  function stopTone() {}
  function stopAllOrigAudio() { document.querySelectorAll('audio.orig-audio').forEach(function (a) { try { a.pause(); } catch (e) {} }); }
  function normalizeChinese(t) { return normalizeZh(t); }
  function vocabPhoto(i) { var v = lesson().vocab[i]; return (v && v.photo) || ''; }
  function srsRecord(vi, skill, outcome, holder) {
    if (typeof SRS === 'undefined' || !SRS.record) return false;
    var l = lesson(), groups = vocabGroups(l), g = 0, w = vi;
    for (var k = 0; k < groups.length; k++) { var p = groups[k].indexOf(vi); if (p >= 0) { g = k; w = p; break; } }
    var tid = null; if (holder && SRS.turnId) tid = holder._tid || (holder._tid = SRS.turnId('srs'));
    return SRS.record({ snap: SRS.snapshotOf(l.vocab[vi]), course: 'bo-tro-hsk4', lesson: l.num, g: g, w: w, skill: skill, outcome: outcome, turnId: tid });
  }
  function srsCtaHTML() {
    if (typeof SRS === 'undefined' || !SRS.dueCount) return '';
    var n = SRS.dueCount();
    return n ? '<div class="srs-cta"><span>Hiện có <strong>' + n + '</strong> từ cần ôn</span><a class="action" href="/on-tap">Ôn các từ này</a></div>' : '';
  }
  /* Karaoke: đoạn = từng đoạn bài khóa, dòng = từng câu; pinyin cắt theo
     mảng py từng chữ của bài khóa, nghĩa Việt cắt theo câu tương ứng. */
  function kkScenes(l) {
    return (l.text || []).map(function (p, pi) {
      var zhS = String(p.zh || '').match(/[^。！？]+[。！？][”"]?/g) || [p.zh];
      var viS = String(p.vi || '').match(/[^.!?]+[.!?][”"]?/g) || [];
      var py = p.py || [], at = 0;
      var lines = zhS.map(function (s, si) {
        var n = (s.match(/[\u3400-\u9fff0-9]/g) || []).length;
        var syl = py.slice(at, at + n); at += n;
        return ['', s, syl.join(' '), viS.length === zhS.length ? viS[si].trim() : ''];
      });
      return { label: 'Bài khóa ' + (pi + 1), lines: lines };
    });
  }
  function curSceneData() { var o = {}; o[lesson().num] = kkScenes(lesson()); return o; }
  function sceneTabLabel(num, i) { return num + '-' + (i + 1) + '. Bài khóa ' + (i + 1); }
  function kkSampleSrc(num, sceneIdx) { return sceneIdx === 0 ? (lesson().audio || null) : null; }
  function renderGuess() {
    stopGame(); stopTower(); stopCannon(); stopKaraoke(); currentGame = null;
    guessPanel.innerHTML = hasVocab(lesson()) ? gameCardsHTML() : '';
  }
  function renderGames(l) { if (!currentGame) renderGuess(); }
  function stopAllGames() { stopGame(); stopTower(); stopCannon(); stopKaraoke(); currentGame = null; }
function stopGame(){if(gameRaf)cancelAnimationFrame(gameRaf);gameRaf=0;if(gameTimer)clearTimeout(gameTimer);gameTimer=0;game=null}
function shuffleArr(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));const t=a[i];a[i]=a[j];a[j]=t}return a}
function comboMult(s){return s>=10?5:s>=6?3:s>=3?2:1}
let sfxCtx=null,sfxMuted=false;
function sfx(kind){if(sfxMuted)return;try{if(!sfxCtx)sfxCtx=new (window.AudioContext||window.webkitAudioContext)();if(sfxCtx.state==='suspended')sfxCtx.resume();const t=sfxCtx.currentTime;const tone=(f0,f1,dur,type,vol,delay)=>{const o=sfxCtx.createOscillator(),g=sfxCtx.createGain();o.type=type;o.connect(g);g.connect(sfxCtx.destination);const s=t+(delay||0);o.frequency.setValueAtTime(f0,s);if(f1&&f1!==f0)o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),s+dur);g.gain.setValueAtTime(vol,s);g.gain.exponentialRampToValueAtTime(0.001,s+dur);o.start(s);o.stop(s+dur+0.02)};if(kind==='tick')tone(880,880,0.07,'square',0.05);else if(kind==='go')tone(660,990,0.14,'sine',0.09);else if(kind==='shoot')tone(900,280,0.12,'triangle',0.07);else if(kind==='pop')tone(320,70,0.18,'sine',0.12);else if(kind==='ding')tone(1320,1320,0.16,'sine',0.09);else if(kind==='buzz')tone(150,110,0.2,'sawtooth',0.05);else if(kind==='win'){tone(523,523,0.14,'sine',0.09,0);tone(659,659,0.14,'sine',0.09,0.1);tone(784,784,0.22,'sine',0.09,0.2)}else if(kind==='lose'){tone(392,392,0.16,'sine',0.08,0);tone(262,262,0.26,'sine',0.08,0.16)}}catch(e){}}
function sfxBtnLabel(){return sfxMuted?'Bật tiếng':'Tắt tiếng'}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-sfx-toggle]');if(!b)return;sfxMuted=!sfxMuted;document.querySelectorAll('[data-sfx-toggle]').forEach(x=>{const on=x.querySelector('.sfx-on'),off=x.querySelector('.sfx-off');if(on&&off){on.hidden=sfxMuted;off.hidden=!sfxMuted;x.classList.toggle('muted',sfxMuted)}else x.textContent=sfxBtnLabel();x.setAttribute('aria-label',sfxMuted?'Bật tiếng':'Tắt tiếng')});if(!sfxMuted)sfx('ding')});
const ICON_PAUSE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><rect x="9" y="8.5" width="2" height="7" rx="1" fill="currentColor" stroke="none"/><rect x="13" y="8.5" width="2" height="7" rx="1" fill="currentColor" stroke="none"/></svg>';
const ICON_RESTART='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3v4h-4"/></svg>';
const ICON_SPK_ON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6.5 9H3v6h3.5L11 19V5z" fill="currentColor" stroke="none"/><path d="M15 9a4.5 4.5 0 0 1 0 6"/><path d="M17.5 6.5a8.5 8.5 0 0 1 0 11"/></svg>';
const ICON_SPK_OFF='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6.5 9H3v6h3.5L11 19V5z" fill="currentColor" stroke="none"/><path d="M16 9l5 6M21 9l-5 6"/></svg>';
const ICON_GRID='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="8" cy="8" r="2"/><circle cx="16" cy="8" r="2"/><circle cx="8" cy="16" r="2"/><circle cx="16" cy="16" r="2"/></svg>';
function spkBtnHTML(){return `<button class="cn-btn cn-btn-icon" data-sfx-toggle aria-label="${sfxMuted?'Bật tiếng':'Tắt tiếng'}"><span class="sfx-on" ${sfxMuted?'hidden':''}>${ICON_SPK_ON}</span><span class="sfx-off" ${sfxMuted?'':'hidden'}>${ICON_SPK_OFF}</span></button>`;}
function fallSceneryHTML(){
  return `<div class="fall-scenery" aria-hidden="true"><svg class="fall-bg-svg" viewBox="0 0 800 360" preserveAspectRatio="none"><defs><linearGradient id="fallSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#E5F0EC"/><stop offset="60%" stop-color="#F3EFE4"/><stop offset="100%" stop-color="#EDE4CE"/></linearGradient></defs><rect width="800" height="360" fill="url(#fallSky)"/><circle cx="680" cy="64" r="36" fill="#F7DC94" opacity=".65"/><path d="M0 290 Q120 220 250 275 T520 250 T800 280 L800 360 L0 360 Z" fill="#C9DDD5" opacity=".5"/><path d="M0 315 Q180 265 360 305 T700 285 T800 310 L800 360 L0 360 Z" fill="#A9C8BE" opacity=".55"/><g class="cloud-drift-1" fill="#FFFDF7" opacity=".82"><path d="M90 65 Q105 50 122 60 Q140 48 156 64 Q170 66 168 78 L80 78 Q76 66 90 65 Z"/></g><g class="cloud-drift-2" fill="#FFFDF7" opacity=".75"><path d="M520 95 Q538 78 558 90 Q578 76 595 94 Q612 96 608 110 L508 110 Q504 96 520 95 Z"/></g></svg></div>`;
}
let fallSpeed='normal';
const FALL_SPEEDS={
  slow:{label:'Chậm',base:9000,min:3800,desc:'Thẻ rơi chậm, thư thả đọc nghĩa'},
  normal:{label:'Bình thường',base:6000,min:2200,desc:'Nhịp độ chuẩn như mặc định'},
  fast:{label:'Nhanh',base:4000,min:1500,desc:'Thẻ rơi nhanh, thử thách phản xạ'}
};
function startGame(){const l=lesson();stopGame();stopCannon();stopTone();const spd=FALL_SPEEDS[fallSpeed]?fallSpeed:'normal';game={speed:spd,score:0,lives:3,streak:0,bestStreak:0,correct:0,missed:[],deck:shuffleArr(l.vocab.map((_,i)=>i)),di:0,over:false,paused:false,round:null};guessPanel.innerHTML=`<div class="dictation-shell"><div class="cn-bar"><div class="cn-top"><div class="cn-stats"><div class="cn-stat"><span class="cn-stat-label">Điểm</span><strong class="cn-stat-value" id="gameScore">0</strong></div><div class="cn-stat"><span class="cn-stat-label">Combo</span><strong class="cn-stat-value" id="gameCombo">×1</strong></div><div class="cn-stat"><span class="cn-stat-label">Chuỗi</span><strong class="cn-stat-value" id="gameStreak">0</strong></div><div class="cn-stat"><span class="cn-stat-label">Từ</span><strong class="cn-stat-value" id="gameProgress">0/${game.deck.length}</strong></div><div class="cn-stat"><span class="cn-stat-label">Mạng</span><span class="cn-stat-value" id="gameLives" aria-label="Số mạng còn lại">${heartsHTML(3)}</span></div></div><div class="cn-actions"><button class="cn-btn cn-btn-pause" id="gamePause">${ICON_PAUSE}<span>Tạm dừng</span></button><button class="cn-btn cn-btn-icon" id="gameRestart" aria-label="Chơi lại">${ICON_RESTART}</button>${spkBtnHTML()}<button class="cn-btn cn-btn-icon" data-gallery-back aria-label="Chọn game">${ICON_GRID}</button></div></div><div class="cn-track"><div class="cn-fill" id="gameFill" style="width:0%"></div></div></div><div class="game-field" id="gameField">${fallSceneryHTML()}<div class="fall-card" id="fallCard"></div><div class="game-ground"></div><div class="game-veil" id="gameVeil" hidden><p>Đã tạm dừng</p><button class="action" id="gameResume">Chơi tiếp</button><button class="game-quit" id="gameQuit">Dừng hẳn</button></div></div><div class="game-answers" id="gameAnswers"></div></div>`;nextFall()}
function fallDuration(){const c=FALL_SPEEDS[game&&game.speed]||FALL_SPEEDS.normal;return Math.max(c.min,Math.round(c.base*Math.pow(.92,Math.floor(game.correct/5))))}
function pickNextIdx(){if(game.di>=game.deck.length)return null;return{idx:game.deck[game.di++]}}
function nextFall(){if(!game||game.over)return;const l=lesson(),pick=pickNextIdx();if(!pick){gameOver(true);return}const v=l.vocab[pick.idx],gold=!!v.star;const others=shuffleArr(l.vocab.map((_,i)=>i).filter(i=>i!==pick.idx&&l.vocab[i].meaning!==v.meaning));const opts=shuffleArr([pick.idx,...others.slice(0,3)]);game.round={idx:pick.idx,gold:gold,wronged:false,done:false,elapsed:0,dur:fallDuration(),last:0};const card=$('#fallCard');if(!card)return;card.className='fall-card'+(gold?' gold':'');card.style.transform='translate(-50%,0px)';card.innerHTML=`<div class="fall-knot" aria-hidden="true"></div><div class="fall-inner">${gold?'<div class="gold-tag">★ NGỌC BỘI VÀNG ×3</div>':''}<img class="fall-photo" src="${vocabPhoto(pick.idx)}" alt="" loading="lazy" decoding="async"><div class="fall-word">${esc(v.word)}</div></div>`;$('#gameAnswers').innerHTML=opts.map((oi,k)=>`<button class="game-answer" data-game-answer="${oi}"><span class="ans-num">${k+1}</span><span>${esc(l.vocab[oi].meaning)}</span></button>`).join('');updateHud();gameTick()}
function gameTick(){if(gameRaf)cancelAnimationFrame(gameRaf);if(!game||!game.round)return;game.round.last=performance.now();const step=now=>{if(!game||game.over||!game.round||game.round.done)return;const dt=now-game.round.last;game.round.last=now;if(!game.paused){game.round.elapsed+=dt;const field=$('#gameField'),card=$('#fallCard');if(!field||!card){gameRaf=0;return}const maxY=Math.max(0,field.clientHeight-card.offsetHeight-16);const p=Math.min(1,game.round.elapsed/game.round.dur);card.style.transform=`translate(-50%,${(p*maxY).toFixed(1)}px)`;if(p>=1){roundGround();return}}gameRaf=requestAnimationFrame(step)};gameRaf=requestAnimationFrame(step)}
function finishRound(delay){if(gameRaf)cancelAnimationFrame(gameRaf);gameRaf=0;const g=game;if(gameTimer)clearTimeout(gameTimer);gameTimer=setTimeout(()=>{if(!game||game!==g||g.over)return;if(g.lives<=0)gameOver();else nextFall()},delay)}
function addMissed(i){if(game&&!game.missed.includes(i))game.missed.push(i)}
function updateHud(){if(!game)return;const s=$('#gameScore'),c=$('#gameCombo'),st=$('#gameStreak'),lv=$('#gameLives');if(s)s.textContent=game.score;if(c)c.textContent='×'+comboMult(game.streak);if(st)st.textContent=game.streak;if(lv)lv.innerHTML=heartsHTML(game.lives);const pg=$('#gameProgress');if(pg&&game.deck)pg.textContent=Math.min(game.di,game.deck.length)+'/'+game.deck.length;const fl=$('#gameFill');if(fl&&game.deck)fl.style.width=(Math.min(game.di,game.deck.length)/game.deck.length*100)+'%'}
function floatScore(txt,gold){const f=$('#gameField'),card=$('#fallCard');if(!f||!card)return;const fr=f.getBoundingClientRect(),cr=card.getBoundingClientRect();const el=document.createElement('div');el.className='game-float'+(gold?' gold':'');el.textContent=txt;el.style.left=(cr.left-fr.left+cr.width/2)+'px';el.style.top=Math.max(0,cr.top-fr.top-6)+'px';f.appendChild(el);setTimeout(()=>el.remove(),950)}
function shakeCard(){const inner=document.querySelector('#fallCard .fall-inner');if(!inner)return;inner.classList.remove('shake');void inner.offsetWidth;inner.classList.add('shake')}
function gameAnswer(idx){if(!game||game.over||game.paused||!game.round||game.round.done)return;markStreak();const r=game.round,btn=document.querySelector(`[data-game-answer="${idx}"]`);if(idx===r.idx){r.done=true;(game.correctSet=game.correctSet||new Set()).add(r.idx);sfx('ding');if(btn)btn.classList.add('right');document.querySelectorAll('[data-game-answer]').forEach(b=>b.disabled=true);if(!r.wronged){game.streak++;game.bestStreak=Math.max(game.bestStreak,game.streak);game.correct++;const pts=10*comboMult(game.streak)*(r.gold?3:1);game.score+=pts;floatScore('+'+pts,r.gold);const inner=document.querySelector('#fallCard .fall-inner');if(inner)inner.classList.add('pop')}updateHud();finishRound(480)}else{if(btn){btn.classList.add('wrong');btn.disabled=true}shakeCard();if(!r.wronged){r.wronged=true;sfx('buzz');game.lives--;game.streak=0;addMissed(r.idx);srsRecord(r.idx,'meaning','wrong',r);updateHud();if(game.lives<=0){r.done=true;finishRound(500)}}}}
function roundGround(){if(!game||!game.round||game.round.done)return;const r=game.round;r.done=true;if(!r.wronged){game.lives--;addMissed(r.idx);srsRecord(r.idx,'meaning','missed',r)}game.streak=0;updateHud();const card=$('#fallCard');if(card)card.classList.add('thud');sfx('pop');document.querySelectorAll('[data-game-answer]').forEach(b=>b.disabled=true);finishRound(520)}
function gameOver(win){if(!game)return;if(typeof Streak!=="undefined"&&game.correctSet)Streak.noteGame(game.correctSet.size);if(window.LB&&game.correctSet)LB.award('game','game-fall:bo-tro-hsk4:'+lesson().num,game.correctSet.size,game.correctSet.size+(game.missed?game.missed.length:0));sfx(win?'win':'lose');game.over=true;if(gameRaf)cancelAnimationFrame(gameRaf);gameRaf=0;const l=lesson(),spdLbl=(FALL_SPEEDS[game.speed]||FALL_SPEEDS.normal).label;const missedHtml=game.missed.length?`<div class="game-missed"><h4>Từ bạn đã bắt trượt — ôn lại ngay nhé</h4><div class="game-missed-list">${game.missed.map(i=>{const v=l.vocab[i];return `<div class="game-missed-item"><img src="${vocabPhoto(i)}" alt=""><div><div class="han">${esc(v.word)}${v.star?' <span class="vocab-beyond">Vượt cấp</span>':''}</div><div class="pinyin">${esc(v.pinyin)}</div><div>${esc(v.meaning)}</div></div></div>`}).join('')}</div></div>`:'<p class="game-perfect">Ván này bạn không bắt trượt từ nào — bắt gọn cả bài!</p>';guessPanel.innerHTML=`<div class="dictation-shell"><div class="score-card"><span class="level-badge">${win?'Thắng rồi — bắt hết cả bài!':'Kết thúc ván'} · ${spdLbl}</span><h3>Từ Rơi Bắt Nghĩa · Bài ${l.num}</h3><div class="score">${game.score} điểm</div><p>Chuỗi đúng dài nhất: <strong>${game.bestStreak} từ</strong> · Bắt đúng: <strong>${game.correct} từ</strong></p>${missedHtml}${srsCtaHTML()}<button class="action game-play" id="gamePlay">Chơi lại</button><button class="game-other" id="fallChangeSpeed">Đổi chế độ tốc độ</button><button class="game-other" data-gallery-back>Chọn game khác</button></div></div>`}
document.addEventListener('click',e=>{const _b=e.target.closest?e.target.closest('button'):null;const _id=_b?_b.id:e.target.id;if(_id==='gamePlay'){startGame();return}if(_id==='fallChangeSpeed'){renderFallIntro();return}if(_id==='gamePause'&&game&&!game.over){game.paused=true;const veil=$('#gameVeil');if(veil)veil.hidden=false;return}if(_id==='gameResume'&&game){game.paused=false;const veil=$('#gameVeil');if(veil)veil.hidden=true;return}if(_id==='gameRestart'){startGame();return}if(_id==='gameQuit'){renderGuess();return}const ab=e.target.closest('[data-game-answer]');if(ab&&!ab.disabled)gameAnswer(+ab.dataset.gameAnswer)});
document.addEventListener('keydown',e=>{if(!game||game.over||game.paused||activeTab!=='games')return;if(e.target.closest&&e.target.closest('input,textarea'))return;const map={'1':0,'2':1,'3':2,'4':3};if(e.key in map){const btns=document.querySelectorAll('[data-game-answer]');const b=btns[map[e.key]];if(b&&!b.disabled)gameAnswer(+b.dataset.gameAnswer)}});
function stopTower(){if(towerRaf)cancelAnimationFrame(towerRaf);towerRaf=0;if(towerTimer)clearTimeout(towerTimer);towerTimer=0;tower=null}
function cpLongMenSVG(){return `<svg viewBox="0 0 180 42" role="img" aria-label="Cổng Long Môn"><path d="M12 16 Q90 2 168 16 L160 22 Q90 9 20 22 Z" fill="#D4A238" stroke="#193B39" stroke-width="1.3"/><path d="M28 22 H152 V27 H28 Z" fill="#193B39"/><rect x="36" y="26" width="7" height="15" rx="2" fill="#2E7D6B" stroke="#193B39" stroke-width="1"/><rect x="137" y="26" width="7" height="15" rx="2" fill="#2E7D6B" stroke="#193B39" stroke-width="1"/><rect x="64" y="10" width="52" height="21" rx="6" fill="#FFFFFF" stroke="#D4A238" stroke-width="2"/><text x="90" y="24.5" text-anchor="middle" font-size="12" font-weight="900" fill="#193B39" font-family="serif">龙门</text></svg>`}
function cpCarpSVG(stage){
  const tier=stage>=8?' is-high':stage>=4?' is-mid':'';
  return `<span class="cp-carp-ripple" aria-hidden="true"></span><img class="cp-carp-img${tier}" src="assets/cp-carp.png" alt="Cá chép vàng" decoding="async">`;
}
function cpDragonSVG(){
  return `<img class="cp-dragon-img" src="assets/cp-dragon.png" alt="Thần Long Hóa Rồng" decoding="async">`;
}
let towerSpeed='normal',cannonSpeed='normal';
const TOWER_SPEEDS={
  slow:{label:'Chậm',base:16500,step:520,min:10500,desc:'Ngọc trôi chậm, nhiều thời gian đọc'},
  normal:{label:'Bình thường',base:11200,step:420,min:6800,desc:'Nhịp độ chuẩn, cân bằng'},
  fast:{label:'Nhanh',base:7600,step:320,min:4400,desc:'Dòng thác nhanh, luyện phản xạ'}
};
const CANNON_SPEEDS={
  slow:{label:'Chậm',mult:0.65,spawnMs:3400,maxWords:2,desc:'Từ rơi chậm, thư thả gõ từng chữ'},
  normal:{label:'Bình thường',mult:1.0,spawnMs:2400,maxWords:3,desc:'Nhịp độ chuẩn như mặc định'},
  fast:{label:'Nhanh',mult:1.4,spawnMs:1750,maxWords:4,desc:'Rơi nhanh, thử thách gõ Pinyin'}
};
function gameSpeedPickerHTML(gameId,cur,cfgMap){
  return `<div class="gm-speed-box"><div class="gm-speed-head">Chọn chế độ tốc độ</div><div class="gm-speed-grid" role="radiogroup" aria-label="Chọn chế độ tốc độ">${['slow','normal','fast'].map(k=>{const c=cfgMap[k],on=cur===k;return `<button type="button" class="gm-speed-card${on?' active':''}" data-gm-speed="${gameId}:${k}" role="radio" aria-checked="${on?'true':'false'}"><strong class="gm-speed-name">${c.label}</strong><span class="gm-speed-desc">${c.desc}</span></button>`}).join('')}</div></div>`;
}
function renderTowerStart(){stopGame();stopCannon();stopTone();stopTower();guessPanel.innerHTML=`<div class="dictation-shell"><div class="game-start"><span class="level-badge">Game vượt thác 4 làn</span><h3 class="game-title">Cá Chép Vượt Vũ Môn</h3><div class="game-rules"><p><strong>Cách chơi:</strong> Bốn viên ngọc đáp án trôi theo dòng thác qua 4 làn nước. Lái chú Cá Chép chạm vào đúng viên ngọc khớp với từ mục tiêu để vượt <strong>10 ghềnh thác</strong> tới Long Môn hóa rồng!</p><p><strong>Điều khiển cực mượt:</strong> Chạm trực tiếp vào viên ngọc trên thác (hoặc bấm phím <code>1–4</code>) để cá phóng tới ăn ngay; hoặc dùng phím mũi tên <code>←</code> <code>→</code> lái cá vào đúng làn.</p><p><strong>Tiến hóa &amp; Combo:</strong> Trả lời đúng liên tiếp để tăng Combo (×2, ×3) và nâng cấp vây vàng — vảy rồng cho cá chép. Hóa rồng ở ghềnh 10 thưởng lớn <strong>+50 điểm</strong>!</p></div>${gameSpeedPickerHTML('carp',towerSpeed,TOWER_SPEEDS)}<button class="action game-play" id="towerPlay">Xuất phát vượt thác</button><button class="game-other" data-gallery-back>Chọn game khác</button></div></div>`}
function towerField(type){return type==='vi2han'?'word':type==='han2vi'?'meaning':'pinyin'}
function startTower(){
  const l=lesson();stopGame();stopCannon();stopTone();stopTower();
  const spd=TOWER_SPEEDS[towerSpeed]?towerSpeed:'normal';
  tower={speed:spd,score:0,stage:0,maxStage:10,bestStage:0,lives:3,streak:0,bestStreak:0,falls:0,correctCount:0,won:false,over:false,paused:false,lane:1,deck:shuffleArr(l.vocab.map((_,i)=>i)),di:0,lastIdx:-1,qCount:0,missed:[],correctSet:new Set(),round:null};
  guessPanel.innerHTML=`<div class="dictation-shell"><div class="cn-bar"><div class="cn-top"><div class="cn-stats"><div class="cn-stat"><span class="cn-stat-label">Điểm</span><strong class="cn-stat-value" id="cpScore">0</strong></div><div class="cn-stat"><span class="cn-stat-label">Combo</span><strong class="cn-stat-value" id="cpCombo">×1</strong></div><div class="cn-stat"><span class="cn-stat-label">Ghềnh</span><strong class="cn-stat-value" id="cpStage">0/10</strong></div><div class="cn-stat"><span class="cn-stat-label">Mạng</span><span class="cn-stat-value" id="cpLives" aria-label="Số mạng còn lại">${heartsHTML(3)}</span></div></div><div class="cn-actions"><button class="cn-btn cn-btn-pause" id="cpPause">${ICON_PAUSE}<span>Tạm dừng</span></button><button class="cn-btn cn-btn-icon" id="cpRestart" aria-label="Chơi lại">${ICON_RESTART}</button>${spkBtnHTML()}<button class="cn-btn cn-btn-icon" data-gallery-back aria-label="Chọn game">${ICON_GRID}</button></div></div><div class="cn-track"><div class="cn-fill" id="cpFill" style="width:0%"></div></div></div><div class="cp-stage" id="cpStageBox"><div class="cp-water-streams" aria-hidden="true"><span></span><span></span><span></span><span></span></div><div class="cp-top-gate" id="cpGateWrap">${cpLongMenSVG()}<div class="cp-prompt-banner" id="cpPromptBanner"></div></div><div class="cp-lanes" id="cpLanes"></div><div class="cp-carp-hero" id="cpCarpHero">${cpCarpSVG(0)}</div><div class="cp-dragon-win" id="cpDragonWin" hidden>${cpDragonSVG()}<div class="cp-dragon-txt">HÓA RỒNG! +50đ</div></div><div class="game-veil" id="cpVeil" hidden><p>Đã tạm dừng</p><button class="action" id="cpResume">Chơi tiếp</button><button class="game-quit" data-gallery-back>Dừng hẳn</button></div></div><p class="game-note">Chạm vào viên ngọc đáp án (hoặc bấm 1–4 / ← → + Space) để cá phóng lên ăn ngọc.</p></div>`;
  updateCpCarpPos();
  nextTowerQ();
}
function updateTowerHud(){
  if(!tower)return;
  const s=$('#cpScore'),cb=$('#cpCombo'),st=$('#cpStage'),lv=$('#cpLives'),fl=$('#cpFill'),gw=$('#cpGateWrap');
  const mult=tower.streak>=6?3:tower.streak>=3?2:1;
  if(s)s.textContent=tower.score;
  if(cb)cb.textContent='×'+mult;
  if(st)st.textContent=tower.stage+'/'+tower.maxStage;
  if(lv)lv.innerHTML=heartsHTML(tower.lives);
  if(fl)fl.style.width=(tower.stage/tower.maxStage*100)+'%';
  if(gw)gw.style.setProperty('--cp-glow',(0.2+tower.stage/tower.maxStage*0.8).toFixed(2));
}
function updateCpCarpPos(){
  if(!tower)return;
  const hero=$('#cpCarpHero');if(!hero)return;
  hero.style.left=(tower.lane*25+12.5)+'%';
  const lanes=document.querySelectorAll('.cp-lane-col');
  lanes.forEach((el,i)=>el.classList.toggle('is-active',i===tower.lane));
}
function nextTowerQ(){
  if(!tower||tower.over)return;
  const hv=$('#homeView');if(hv&&!hv.hidden){stopTower();return}
  const l=lesson();
  if(tower.di>=tower.deck.length){
    tower.deck=shuffleArr(l.vocab.map((_,i)=>i));tower.di=0;
    if(tower.deck.length>1&&tower.deck[0]===tower.lastIdx)tower.deck.push(tower.deck.shift());
  }
  const idx=tower.deck[tower.di++];tower.lastIdx=idx;
  const types=['vi2han','han2vi','han2py'];const type=types[tower.qCount%3];tower.qCount++;
  const f=towerField(type);
  const others=shuffleArr(l.vocab.map((_,i)=>i).filter(i=>i!==idx&&l.vocab[i][f]!==l.vocab[idx][f]));
  const opts=shuffleArr([idx,...others.slice(0,3)]);
  const scfg=TOWER_SPEEDS[tower.speed]||TOWER_SPEEDS.normal;
  const dur=Math.max(scfg.min,scfg.base-tower.stage*scfg.step);
  tower.round={idx,type,opts,elapsed:0,dur,last:0,done:false};

  const v=l.vocab[idx];
  const typeLabel=type==='vi2han'?'Chọn chữ Hán':type==='han2vi'?'Chọn nghĩa Việt':'Chọn Pinyin';
  const promptText=type==='vi2han'?esc(v.meaning):esc(v.word);
  const banner=$('#cpPromptBanner');
  if(banner){
    banner.innerHTML=`<span class="cp-qtype">${typeLabel}</span><strong class="cp-qword${type==='vi2han'?'':' han'}">${promptText}</strong><button type="button" class="cp-spk-btn" id="cpSpeak" aria-label="Nghe phát âm">🔊</button>`;
  }
  const lanesEl=$('#cpLanes');
  if(lanesEl){
    lanesEl.innerHTML=[0,1,2,3].map(k=>{
      const oi=opts[k];
      const txt=oi==null?'':(type==='vi2han'?`<span class="cp-han-ans">${esc(l.vocab[oi].word)}</span>`:type==='han2vi'?esc(l.vocab[oi].meaning):esc(l.vocab[oi].pinyin));
      return `<div class="cp-lane-col${k===tower.lane?' is-active':''}" data-cp-lane-hit="${k}"><div class="cp-stone" data-cp-stone="${k}"><span class="cp-key-num">${k+1}</span><div class="cp-stone-txt">${txt}</div></div></div>`;
    }).join('');
  }
  const hero=$('#cpCarpHero');
  if(hero){hero.classList.remove('is-lunging','is-hurt');hero.innerHTML=cpCarpSVG(tower.stage)}
  updateCpCarpPos();
  updateTowerHud();
  if(!sfxMuted&&type!=='vi2han')speak(v.word);
  towerTick();
}
function towerTick(){
  if(towerRaf)cancelAnimationFrame(towerRaf);
  if(!tower||!tower.round||tower.round.done)return;
  tower.round.last=performance.now();
  const step=now=>{
    if(!tower||tower.over||!tower.round||tower.round.done)return;
    const hv=$('#homeView');if(hv&&!hv.hidden){stopTower();return}
    const dt=Math.min(60,now-tower.round.last);tower.round.last=now;
    if(!tower.paused){
      tower.round.elapsed+=dt;
      const lanesEl=$('#cpLanes');if(!lanesEl){towerRaf=0;return}
      const stones=lanesEl.querySelectorAll('.cp-stone');
      const firstH=stones[0]?stones[0].offsetHeight:64;
      const maxY=Math.max(40,lanesEl.clientHeight-firstH-82);
      const p=Math.min(1,tower.round.elapsed/tower.round.dur);
      const y=p*maxY;
      for(let i=0;i<stones.length;i++)stones[i].style.transform=`translate3d(0,${y.toFixed(1)}px,0)`;
      if(p>=1){towerAnswerLane(tower.lane,true);return}
    }
    towerRaf=requestAnimationFrame(step);
  };
  towerRaf=requestAnimationFrame(step);
}
function spawnCpBubbles(laneIdx,txt,good){
  const stageBox=$('#cpStageBox');if(!stageBox)return;
  const stones=document.querySelectorAll('.cp-stone');
  const st=stones[laneIdx];
  const sr=stageBox.getBoundingClientRect();
  const r=st?st.getBoundingClientRect():null;
  const cx=r?(r.left-sr.left+r.width/2):((laneIdx*0.25+0.125)*sr.width);
  const cy=r?(r.top-sr.top+r.height/2):(sr.height*0.6);
  const fl=document.createElement('div');
  fl.className='cp-float'+(good?' good':' bad');fl.textContent=txt;
  fl.style.left=cx+'px';fl.style.top=Math.max(84,cy-12)+'px';
  stageBox.appendChild(fl);setTimeout(()=>fl.remove(),900);
  if(good){
    for(let i=0;i<10;i++){
      const b=document.createElement('span');b.className='cp-bubble';
      const ang=Math.random()*Math.PI*2,dist=18+Math.random()*36;
      b.style.left=cx+'px';b.style.top=cy+'px';
      b.style.setProperty('--bx',(Math.cos(ang)*dist).toFixed(1)+'px');
      b.style.setProperty('--by',(Math.sin(ang)*dist-16).toFixed(1)+'px');
      stageBox.appendChild(b);setTimeout(()=>b.remove(),650);
    }
  }
}
function towerAnswerLane(laneIdx,fromDrift){
  if(!tower||tower.over||tower.paused||!tower.round||tower.round.done)return;
  markStreak();
  const t=tower,r=t.round;r.done=true;
  if(towerRaf){cancelAnimationFrame(towerRaf);towerRaf=0}
  t.lane=laneIdx;updateCpCarpPos();
  const hero=$('#cpCarpHero'),stageBox=$('#cpStageBox');
  const stones=document.querySelectorAll('.cp-stone');
  const chosen=r.opts[laneIdx];
  const ok=chosen===r.idx;
  const chosenStone=stones[laneIdx];

  if(ok){
    if(hero){hero.classList.remove('is-lunging');void hero.offsetWidth;hero.classList.add('is-lunging')}
    if(chosenStone)chosenStone.classList.add('is-correct');
    (t.correctSet=t.correctSet||new Set()).add(r.idx);
    t.streak++;t.bestStreak=Math.max(t.bestStreak,t.streak);
    const mult=t.streak>=6?3:t.streak>=3?2:1;
    const pts=10*mult;
    t.score+=pts;t.stage++;t.correctCount++;t.bestStage=Math.max(t.bestStage,t.stage);
    sfx('ding');
    spawnCpBubbles(laneIdx,'+'+pts+(mult>1?' ×'+mult:''),true);
    updateTowerHud();
    if(t.stage>=t.maxStage){
      t.won=true;t.score+=50;updateTowerHud();
      const dw=$('#cpDragonWin');if(dw)dw.hidden=false;
      if(hero)hero.style.opacity='0';
      sfx('win');
      towerTimer=setTimeout(()=>{if(tower===t&&!t.over)towerEnd(true)},1750);
    }else{
      towerTimer=setTimeout(()=>{if(tower===t&&!t.over)nextTowerQ()},540);
    }
  }else{
    if(chosenStone)chosenStone.classList.add('is-wrong');
    const rightLane=r.opts.indexOf(r.idx);
    if(rightLane>=0&&stones[rightLane])stones[rightLane].classList.add('is-reveal');
    if(hero){hero.classList.remove('is-hurt');void hero.offsetWidth;hero.classList.add('is-hurt')}
    if(stageBox){stageBox.classList.remove('shake');void stageBox.offsetWidth;stageBox.classList.add('shake')}
    sfx('buzz');
    t.lives--;t.falls++;t.streak=0;
    if(!t.missed.includes(r.idx))t.missed.push(r.idx);
    srsRecord(r.idx,r.type==='vi2han'?'hanzi':r.type==='han2py'?'pinyin':'meaning','wrong',r);
    spawnCpBubbles(laneIdx,fromDrift?'Trôi qua!':'Sai rồi!',false);
    updateTowerHud();
    towerTimer=setTimeout(()=>{
      if(tower!==t||t.over)return;
      if(t.lives<=0)towerEnd(false);else nextTowerQ();
    },950);
  }
}
function towerEnd(win){
  if(!tower)return;
  if(typeof Streak!=="undefined"&&tower.correctSet)Streak.noteGame(tower.correctSet.size);
  if(window.LB&&tower.correctSet)LB.award('game','game-tower:bo-tro-hsk4:'+lesson().num,tower.correctSet.size,tower.correctSet.size+(tower.missed?tower.missed.length:0));
  if(!win)sfx('lose');
  tower.over=true;
  if(towerRaf){cancelAnimationFrame(towerRaf);towerRaf=0}
  if(towerTimer){clearTimeout(towerTimer);towerTimer=0}
  const t=tower,l=lesson();
  const missedHtml=t.missed.length?`<div class="game-missed"><h4>Từ cần ôn lại sau chuyến vượt thác</h4><div class="game-missed-list">${t.missed.map(i=>{const v=l.vocab[i];return `<div class="game-missed-item"><img src="${vocabPhoto(i)}" alt=""><div><div class="han">${esc(v.word)}${v.star?' <span class="vocab-beyond">Vượt cấp</span>':''}</div><div class="pinyin">${esc(v.pinyin)}</div><div>${esc(v.meaning)}</div></div></div>`}).join('')}</div></div>`:'<p class="game-perfect">Không trượt một ghềnh nào — Thần Long giáng thế!</p>';
  const spdLbl=(TOWER_SPEEDS[t.speed]||TOWER_SPEEDS.normal).label;
  guessPanel.innerHTML=`<div class="dictation-shell"><div class="score-card"><span class="level-badge">${win?'Cá chép hóa rồng!':'Kết thúc ván'} · ${spdLbl}</span><h3>Cá Chép Vượt Vũ Môn · Bài ${l.num}</h3><div class="score">${t.score} điểm</div><p>${win?'Bạn đã vượt <strong>Long Môn</strong> — Cá chép chính thức hóa Rồng Ngọc!':'Ghềnh đã vượt: <strong>'+t.bestStage+'/'+t.maxStage+'</strong>'} · Chuỗi cao nhất: <strong>${t.bestStreak}</strong>${win?' (gồm +50đ thưởng Hóa Rồng)':''}</p>${missedHtml}${srsCtaHTML()}<button class="action game-play" id="towerPlay">Vượt thác lại</button><button class="game-other" id="cpChangeSpeed">Đổi chế độ tốc độ</button><button class="game-other" data-gallery-back>Chọn game khác</button></div></div>`;
  tower=null;
}
document.addEventListener('click',e=>{
  const _b=e.target.closest?e.target.closest('button'):null;const _id=_b?_b.id:e.target.id;
  if(_id==='towerPlay'||_id==='cpRestart'){startTower();return}
  if(_id==='cpChangeSpeed'){renderTowerStart();return}
  if(_id==='cpPause'&&tower&&!tower.over){tower.paused=true;const v=$('#cpVeil');if(v)v.hidden=false;return}
  if(_id==='cpResume'&&tower){tower.paused=false;const v=$('#cpVeil');if(v)v.hidden=true;return}
  if(_id==='cpSpeak'&&tower&&tower.round){const v=lesson().vocab[tower.round.idx];if(v)speak(v.word);return}
  if(_id==='towerQuit'){stopTower();renderGuess();return}
  const st=e.target.closest('[data-cp-stone]');
  if(st&&tower&&!tower.over&&!tower.paused){towerAnswerLane(+st.dataset.cpStone,false);return}
  const lh=e.target.closest('[data-cp-lane-hit]');
  if(lh&&tower&&!tower.over&&!tower.paused){
    const k=+lh.dataset.cpLaneHit;
    if(tower.lane===k)towerAnswerLane(k,false);
    else{tower.lane=k;updateCpCarpPos();}
  }
});
document.addEventListener('keydown',e=>{
  if(!tower||tower.over||tower.paused||activeTab!=='games')return;
  if(e.target.closest&&e.target.closest('input,textarea'))return;
  if(e.key==='ArrowLeft'||e.key==='a'||e.key==='A'){e.preventDefault();tower.lane=Math.max(0,tower.lane-1);updateCpCarpPos();return}
  if(e.key==='ArrowRight'||e.key==='d'||e.key==='D'){e.preventDefault();tower.lane=Math.min(3,tower.lane+1);updateCpCarpPos();return}
  if(e.key===' '||e.key==='ArrowUp'||e.key==='Enter'){e.preventDefault();towerAnswerLane(tower.lane,false);return}
  const map={'1':0,'2':1,'3':2,'4':3};
  if(e.key in map){e.preventDefault();towerAnswerLane(map[e.key],false);}
});
function cannonArtSVG(){return `<svg viewBox="0 0 120 84" role="img" aria-label="Pháo đài Pinyin"><rect width="120" height="84" fill="#EEF4F1"/><circle cx="96" cy="20" r="10" fill="#D5E5DF" opacity=".8"/><path d="M0 72 L120 72 L120 84 L0 84 Z" fill="#D5E3DE"/><g><rect x="14" y="12" width="36" height="28" rx="7" fill="#FFFFFF" stroke="#2E7D6B" stroke-width="1.5"/><text x="32" y="31" text-anchor="middle" font-size="16" font-weight="800" fill="#193B39">学</text></g><g><path d="M44 68 L76 68 L70 52 L50 52 Z" fill="#7B5C43" stroke="#2F3E44" stroke-width="1.2"/><g transform="rotate(20 60 54)"><rect x="54" y="24" width="12" height="32" rx="6" fill="#2F3E44" stroke="#78909C" stroke-width="1.4"/><rect x="52" y="21" width="16" height="6" rx="3" fill="#B88A36" stroke="#2F3E44" stroke-width="1"/></g><circle cx="48" cy="66" r="6" fill="#7B5C43" stroke="#2F3E44" stroke-width="1.6"/><circle cx="72" cy="66" r="6" fill="#7B5C43" stroke="#2F3E44" stroke-width="1.6"/></g><circle cx="75" cy="32" r="3" fill="#2F3E44"/><circle cx="84" cy="23" r="2.2" fill="#B88A36"/></svg>`}
function rainArtSVG(){return `<svg viewBox="0 0 120 84" role="img" aria-label="Từ rơi"><rect width="120" height="84" fill="#EEF4F1"/><path d="M0 72 Q60 62 120 72 L120 84 L0 84 Z" fill="#A54432" opacity=".85"/><rect x="8" y="69" width="104" height="4" rx="2" fill="#E7CB6E"/><g><line x1="29" y1="0" x2="29" y2="10" stroke="#A54432" stroke-width="1.5"/><rect x="14" y="8" width="30" height="30" rx="8" fill="#FFFDF4" stroke="#2E7D6B" stroke-width="1.5"/><text x="29" y="29" text-anchor="middle" font-size="16" font-weight="800" fill="#193B39">词</text></g><g><line x1="63" y1="0" x2="63" y2="24" stroke="#B98A2F" stroke-width="1.5"/><rect x="48" y="22" width="30" height="30" rx="8" fill="#FFF8E1" stroke="#B98A2F" stroke-width="1.8"/><text x="63" y="43" text-anchor="middle" font-size="16" font-weight="800" fill="#A54432">语</text></g><g><line x1="95" y1="0" x2="95" y2="12" stroke="#A54432" stroke-width="1.5"/><rect x="80" y="10" width="30" height="30" rx="8" fill="#FFFDF4" stroke="#2E7D6B" stroke-width="1.5"/><text x="95" y="31" text-anchor="middle" font-size="16" font-weight="800" fill="#193B39">雨</text></g></svg>`}
function carpArtSVG(){return `<svg viewBox="0 0 120 84" role="img" aria-label="Cá chép hóa rồng"><rect width="120" height="84" fill="#E3F4FA"/><rect x="44" y="20" width="32" height="54" rx="8" fill="#A6DAEE" opacity=".75"/><path d="M30 16 Q60 4 90 16 L85 21 Q60 11 35 21 Z" fill="#D4A238" stroke="#193B39" stroke-width="1"/><rect x="38" y="20" width="5" height="15" fill="#2E7D6B"/><rect x="77" y="20" width="5" height="15" fill="#2E7D6B"/><rect x="49" y="14" width="22" height="11" rx="3" fill="#FFFFFF" stroke="#D4A238" stroke-width="1.2"/><text x="60" y="22.5" text-anchor="middle" font-size="7.5" font-weight="800" fill="#193B39">龙门</text><path d="M60 33 C68 41 70 50 65 58 C62 62 60 66 60 70 C60 66 58 62 55 58 C50 50 52 41 60 33Z" fill="#F2B42C" stroke="#C67C13" stroke-width="1.2"/><circle cx="60" cy="41" r="2" fill="#193B39"/><path d="M44 66 q16 -8 32 0 M38 74 q22 -8 44 0" stroke="#3B93B3" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`}
function karaokeArtSVG(){return `<svg viewBox="0 0 120 84" role="img" aria-label="Karaoke đọc đuổi"><rect width="120" height="84" fill="#EEF4F1"/><rect x="14" y="14" width="92" height="40" rx="8" fill="#FFFFFF" stroke="#2E7D6B" stroke-width="1.5"/><text x="34" y="39" text-anchor="middle" font-size="15" font-weight="800" fill="#2E7D6B">你</text><text x="54" y="39" text-anchor="middle" font-size="15" font-weight="800" fill="#2E7D6B">好</text><text x="76" y="39" text-anchor="middle" font-size="15" font-weight="800" fill="#9AA8B5">吗</text><rect x="24" y="45" width="40" height="3.5" rx="1.75" fill="#2E7D6B"/><rect x="64" y="45" width="24" height="3.5" rx="1.75" fill="#D5E3DE"/><circle cx="60" cy="68" r="10" fill="#A54432"/><rect x="57.5" y="62" width="5" height="8" rx="2.5" fill="#FFFFFF"/><path d="M55 68 a5 5 0 0 0 10 0 M60 73 v3" stroke="#FFFFFF" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>`}
function gameCardsHTML(){const l=lesson();return `<div class="dictation-shell"><div class="gz-head"><span class="level-badge">Khu trò chơi</span><h3 class="game-title">Trò chơi · Bài ${l.num}</h3><p class="gz-sub">Chọn một game để chơi. Điểm chỉ tính trong ván này, tải lại trang là chơi lại từ đầu.</p></div><div class="gz-grid"><article class="gz-card"><div class="gz-art">${cannonArtSVG()}</div><div class="gz-cn">炮火拼音</div><h4>Pháo đài Pinyin</h4><p class="gz-desc">Gõ đúng pinyin để pháo bắn hạ hết từ trong bài.</p><button class="action gz-play" data-game="cannon">Chơi ngay</button></article><article class="gz-card"><div class="gz-art">${karaokeArtSVG()}</div><div class="gz-cn">课文跟读</div><h4>Karaoke đọc đuổi</h4><p class="gz-desc">Đọc đuổi theo từng câu hội thoại bài khóa bằng micro với 3 mức tốc độ.</p><button class="action gz-play" data-game="karaoke">Chơi ngay</button></article><article class="gz-card"><div class="gz-art">${rainArtSVG()}</div><div class="gz-cn">词语雨</div><h4>Từ rơi</h4><p class="gz-desc">Từ rơi từ trên xuống, chạm đúng nghĩa tiếng Việt trước khi chạm đất.</p><button class="action gz-play" data-game="fall">Chơi ngay</button></article><article class="gz-card"><div class="gz-art">${carpArtSVG()}</div><div class="gz-cn">鲤鱼跃龙门</div><h4>Cá chép hóa rồng</h4><p class="gz-desc">Lái cá chép bơi vượt 10 ghềnh thác, chọn đúng đá ngọc để hóa rồng.</p><button class="action gz-play" data-game="carp">Chơi ngay</button></article></div></div>`}
function renderFallIntro(){stopGame();stopTower();stopCannon();stopKaraoke();guessPanel.innerHTML=`<div class="dictation-shell"><div class="game-start"><span class="level-badge">Game từ rơi</span><h3 class="game-title">Từ Rơi Bắt Nghĩa</h3><div class="game-rules"><p><strong>Cách chơi:</strong> từ vựng của bài sẽ rơi từ trên xuống — chạm <strong>đúng nghĩa tiếng Việt</strong> trong 4 đáp án trước khi từ chạm đất. Mỗi từ trong bài rơi đúng 1 lần — bắt hết cả bài mà còn mạng là thắng.</p><p><strong>Mạng:</strong> chọn sai hoặc để từ rơi mất sẽ mất 1 mạng — bạn có 3 mạng. Chọn sai vẫn được chọn lại cho tới khi từ chạm đất, nhưng lượt đó không còn điểm.</p><p><strong>Combo:</strong> đúng liên tiếp để nhân điểm ×2 (chuỗi 3) · ×3 (chuỗi 6) · ×5 (chuỗi 10). Từ vàng ★ xuất hiện bất ngờ cho gấp 3 điểm!</p></div>${gameSpeedPickerHTML('fall',fallSpeed,FALL_SPEEDS)}<button class="action game-play" id="gamePlay">Chơi ngay</button><button class="game-other" data-gallery-back>Chọn game khác</button><p class="game-note">Chơi trên máy tính: bấm phím 1–4 để chọn đáp án cho nhanh.</p></div></div>`}
function cannonSVG(){return `<svg viewBox="0 0 88 76" role="img" aria-label="Thần công"><ellipse cx="44" cy="70" rx="32" ry="4.5" fill="rgba(47,62,68,.16)"/><path d="M18 62 L70 62 L60 45 L28 45 Z" fill="#7B5C43" stroke="#2F3E44" stroke-width="1.8"/><g id="cnBarrel"><rect x="36" y="8" width="16" height="46" rx="7" fill="#2F3E44" stroke="#546E7A" stroke-width="1.5"/><rect x="33" y="6" width="22" height="8" rx="4" fill="#B88A36" stroke="#2F3E44" stroke-width="1.4"/><path d="M40 20 H48 M39 30 H49" stroke="#B88A36" stroke-width="2" stroke-linecap="round"/><circle cx="44" cy="52" r="10" fill="#546E7A" stroke="#2F3E44" stroke-width="2"/><circle cx="44" cy="52" r="4" fill="#E7CB6E"/></g><circle cx="24" cy="62" r="8" fill="#7B5C43" stroke="#2F3E44" stroke-width="2.2"/><circle cx="24" cy="62" r="3" fill="#D4A238"/><circle cx="64" cy="62" r="8" fill="#7B5C43" stroke="#2F3E44" stroke-width="2.2"/><circle cx="64" cy="62" r="3" fill="#D4A238"/></svg>`}
function cnSceneryHTML(){
  return `<div class="cn-scenery" aria-hidden="true"><div class="cn-lantern left"><i></i><span>灯</span></div><div class="cn-lantern right"><i></i><span>福</span></div><div class="cn-wall"></div></div>`;
}
function stopCannon(){if(cannonRaf)cancelAnimationFrame(cannonRaf);cannonRaf=0;cannon=null}
function updateCannonHud(){if(!cannon)return;const s=$('#cnScore'),lv=$('#cnLives');if(s)s.textContent=cannon.score;if(lv)lv.innerHTML=heartsHTML(cannon.lives);const pg=$('#cnProgress');if(pg)pg.textContent=(cannon.completed+cannon.missed.length)+'/'+cannon.deck.length;const fl=$('#cnFill');if(fl)fl.style.width=(cannon.deck.length?((cannon.completed+cannon.missed.length)/cannon.deck.length*100):0)+'%'}
function unlockCannon(){cannon.locked=null;cannon.typed='';document.querySelectorAll('#cnField .cn-slot.cur').forEach(s=>s.classList.remove('cur'));const b=$('#cnBarrel');if(b)b.setAttribute('transform','rotate(0 44 52)')}
function shakeCannonField(){const f=$('#cnField');if(!f)return;f.classList.remove('shake');void f.offsetWidth;f.classList.add('shake')}
function shakeCannonWord(w){if(!w||!w.node)return;const inner=w.node.querySelector('.cn-inner');if(!inner)return;inner.classList.remove('shake');void inner.offsetWidth;inner.classList.add('shake')}
function spawnCannonWord(W){const l=lesson();if(cannon.di>=cannon.deck.length)return true;const idx=cannon.deck[cannon.di];const v=l.vocab[idx],py=ToneTools.stripMarksLoose(v.pinyin);if(!py){cannon.di++;return true}const f=$('#cnField');if(!f)return false;const node=document.createElement('div');node.className='cn-word';node.innerHTML=`<div class="cn-inner"><div class="cn-han">${esc(v.word)}</div><div class="cn-slots">${[...py].map(()=>'<span class="cn-slot"></span>').join('')}</div></div>`;f.appendChild(node);const tw=node.offsetWidth,minX=8,maxX=Math.max(minX,W-tw-8);let bx=minX,clean=false;for(let t=0;t<14;t++){const x=minX+Math.random()*Math.max(0,maxX-minX);let ok=true;for(const o of cannon.words){const ow=o.w||0;if(x<o.x+ow+10&&o.x<x+tw+10){ok=false;break}}if(ok){bx=x;clean=true;break}}if(!clean){node.remove();return false}cannon.di++;const w={idx,word:v.word,py,x:bx,w:tw,y:-84,node,slotNodes:node.querySelectorAll('.cn-slot'),done:false};if(w.slotNodes[0])w.slotNodes[0].classList.add('cur');cannon.words.push(w);return true}
function fireCannonBullet(w){const f=$('#cnField');if(!f)return;sfx('shoot');const fr=f.getBoundingClientRect(),cr=w.node.getBoundingClientRect();const tx=cr.left-fr.left+cr.width/2,ty=cr.top-fr.top+cr.height/2;const px=fr.width/2,py=fr.height-38;const dx=tx-px,dy=ty-py,d=Math.hypot(dx,dy)||1;const mx=px+dx/d*54,my=py+dy/d*54;const node=document.createElement('div');node.className='cn-bullet';node.style.transform=`translate(${mx}px,${my}px)`;f.appendChild(node);cannon.bullets.push({x:mx,y:my,target:w,node})}
function burstCannon(x,y,big){const f=$('#cnField');if(!f)return;const cols=['#D4A238','#2E7D6B','#546E7A','#8CC5BA','#B88A36'];const n=big?18:4;for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,sp=big?60+Math.random()*150:40+Math.random()*60;const node=document.createElement('div');node.className='cn-part';node.style.background=cols[i%cols.length];node.style.transform=`translate(${x}px,${y}px)`;f.appendChild(node);cannon.parts.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-40,life:big?650+Math.random()*250:300,node})}}
function floatCannon(x,y,txt){const f=$('#cnField');if(!f)return;const el=document.createElement('div');el.className='cn-float';el.textContent=txt;el.style.left=x+'px';el.style.top=y+'px';f.appendChild(el);setTimeout(()=>el.remove(),950)}
function explodeCannonWord(w){const f=$('#cnField');if(!f)return;markStreak();if((w.errs||0)>=2)srsRecord(w.idx,'pinyin','wrong',w);(cannon.correctSet=cannon.correctSet||new Set()).add(w.idx);sfx('pop');const fr=f.getBoundingClientRect(),cr=w.node.getBoundingClientRect();const cx=cr.left-fr.left+cr.width/2,cy=cr.top-fr.top+cr.height/2;burstCannon(cx,cy,true);floatCannon(cx,Math.max(8,cy-10),'+10');cannon.score+=10;cannon.completed++;cannon.words.splice(cannon.words.indexOf(w),1);cannon.bullets.filter(b=>b.target===w).forEach(b=>b.node.remove());cannon.bullets=cannon.bullets.filter(b=>b.target!==w);w.node.remove();if(cannon.locked===w)unlockCannon();updateCannonHud();checkCannonWin()}
function loseCannonWord(w){const f=$('#cnField');sfx('buzz');cannon.words.splice(cannon.words.indexOf(w),1);cannon.bullets.filter(b=>b.target===w).forEach(b=>b.node.remove());cannon.bullets=cannon.bullets.filter(b=>b.target!==w);if(w.node)w.node.remove();if(cannon.locked===w)unlockCannon();if(cannon.dying||cannon.over)return;const v=lesson().vocab[w.idx];if(!cannon.missed.includes(w.idx))cannon.missed.push(w.idx);if(!w.usrCancel)srsRecord(w.idx,'pinyin','missed',w);cannon.lives--;updateCannonHud();const fl=$('#cnFlash');if(fl){fl.innerHTML=`<div class="cn-flash-han">${esc(v.word)}</div><div class="cn-flash-py">${esc(v.pinyin)}</div><div class="cn-flash-vi">${esc(v.meaning)}</div>`;fl.hidden=false;cannon.flashT=1700}if(cannon.lives<=0){cannon.dying=true;const g=cannon;setTimeout(()=>{if(cannon===g)cannonOver(false)},1750)}checkCannonWin()}
function checkCannonWin(){if(!cannon||cannon.dying||cannon.over)return;if(cannon.di>=cannon.deck.length&&cannon.words.length===0&&cannon.lives>0)cannonOver(true)}
function cannonOver(win){if(!cannon)return;if(typeof Streak!=="undefined"&&cannon.correctSet)Streak.noteGame(cannon.correctSet.size);if(window.LB&&cannon.correctSet)LB.award('game','game-cannon:bo-tro-hsk4:'+lesson().num,cannon.correctSet.size,cannon.correctSet.size+(cannon.missed?cannon.missed.length:0));sfx(win?'win':'lose');cannon.over=true;if(cannonRaf)cancelAnimationFrame(cannonRaf);cannonRaf=0;const g=cannon,l=lesson(),spdLbl=(CANNON_SPEEDS[g.speed]||CANNON_SPEEDS.normal).label;const missedHtml=g.missed.length?`<div class="game-missed"><h4>Từ bạn đã để rơi mất — ôn lại ngay nhé</h4><div class="game-missed-list">${g.missed.map(i=>{const v=l.vocab[i];return `<div class="game-missed-item"><img src="${vocabPhoto(i)}" alt=""><div><div class="han">${esc(v.word)}</div><div class="pinyin">${esc(v.pinyin)}</div><div>${esc(v.meaning)}</div></div></div>`}).join('')}</div></div>`:'<p class="game-perfect">'+(win?'Bắn hạ toàn bộ từ của bài — pháo bắn quá chuẩn!':'Ván này bạn không để rơi mất từ nào — pháo bắn quá chuẩn!')+'</p>';guessPanel.innerHTML=`<div class="dictation-shell"><div class="score-card"><span class="level-badge">${win?'Thắng rồi — bắn hết cả bài!':'Kết thúc ván'} · ${spdLbl}</span><h3>Pháo Đài Pinyin · Bài ${l.num}</h3><div class="score">${g.score} điểm</div><p>Bắn hạ: <strong>${win?g.completed+'/'+g.deck.length:g.completed} từ</strong></p>${missedHtml}${srsCtaHTML()}<button class="action game-play" id="cnRestart">Chơi lại</button><button class="game-other" id="cnChangeSpeed">Đổi chế độ tốc độ</button><button class="game-other" data-gallery-back>Chọn game khác</button></div></div>`;cannon=null}
function updateCannonAim(){if(!cannon||!cannon.locked)return;const f=$('#cnField'),b=$('#cnBarrel');if(!f||!b)return;const fr=f.getBoundingClientRect(),cr=cannon.locked.node.getBoundingClientRect();const tx=cr.left-fr.left+cr.width/2,ty=cr.top-fr.top+cr.height/2;const px=fr.width/2,py=fr.height-38;let deg=Math.atan2(tx-px,-(ty-py))*180/Math.PI;deg=Math.max(-72,Math.min(72,deg));b.setAttribute('transform',`rotate(${deg.toFixed(1)} 44 52)`)}
function cannonInput(ch){if(!cannon||cannon.over||cannon.paused||cannon.dying||cannon.counting)return;if(cannon.locked&&cannon.locked.done){unlockCannon()}if(!cannon.locked){const cands=cannon.words.filter(w=>!w.done&&w.py[0]===ch);if(!cands.length){shakeCannonField();return}cands.sort((a,b)=>b.y-a.y);cannon.locked=cands[0];cannon.typed=''}const w=cannon.locked,exp=w.py[cannon.typed.length];if(ch!==exp){w.errs=(w.errs||0)+1;shakeCannonWord(w);return}cannon.typed+=ch;const sn=w.slotNodes[cannon.typed.length-1];if(sn){sn.textContent=ch;sn.classList.add('done')}document.querySelectorAll('#cnField .cn-slot.cur').forEach(s=>s.classList.remove('cur'));const nx=w.slotNodes[cannon.typed.length];if(nx)nx.classList.add('cur');if(cannon.typed.length===w.py.length)w.done=true;fireCannonBullet(w)}
function cannonLoop(now){if(!cannon)return;cannonRaf=requestAnimationFrame(cannonLoop);const dt=Math.min(60,now-(cannon.last||now));cannon.last=now;if(cannon.paused)return;if(cannon.counting)return;const f=$('#cnField');if(!f)return;const W=f.clientWidth,H=f.clientHeight;const ccfg=CANNON_SPEEDS[cannon.speed]||CANNON_SPEEDS.normal;if(!cannon.over&&!cannon.dying){cannon.spawnT-=dt;if(cannon.spawnT<=0&&cannon.words.length<ccfg.maxWords&&cannon.di<cannon.deck.length){cannon.spawnT=spawnCannonWord(W)?ccfg.spawnMs:600}const speed=(H/15)*ccfg.mult*(1+Math.min(0.4,0.02*cannon.completed));for(const w of [...cannon.words]){w.y+=speed*dt/1000;w.node.style.transform=`translate(${w.x}px,${w.y}px)`;if(w.y>H-8)loseCannonWord(w)}for(const b of [...cannon.bullets]){if(!cannon)break;const t=b.target;if(!t||!cannon.words.includes(t)){b.node.remove();const bi=cannon.bullets.indexOf(b);if(bi>=0)cannon.bullets.splice(bi,1);continue}const fr=f.getBoundingClientRect(),cr=t.node.getBoundingClientRect();const tx=cr.left-fr.left+cr.width/2,ty=cr.top-fr.top+cr.height/2;const dx=tx-b.x,dy=ty-b.y,d=Math.hypot(dx,dy);const step=760*dt/1000;if(d<=Math.max(step,20)){b.node.remove();const bi=cannon.bullets.indexOf(b);if(bi>=0)cannon.bullets.splice(bi,1);if(t.done)explodeCannonWord(t);else burstCannon(tx,ty,false)}else{b.x+=dx/d*step;b.y+=dy/d*step;b.node.style.transform=`translate(${b.x}px,${b.y}px)`}}}if(!cannon)return;for(const p of [...cannon.parts]){p.life-=dt;p.x+=p.vx*dt/1000;p.y+=p.vy*dt/1000;p.vy+=320*dt/1000;if(p.life<=0){p.node.remove();cannon.parts.splice(cannon.parts.indexOf(p),1)}else{p.node.style.transform=`translate(${p.x}px,${p.y}px)`;p.node.style.opacity=Math.max(0,p.life/700)}}if(cannon.flashT>0){cannon.flashT-=dt;if(cannon.flashT<=0){const fl=$('#cnFlash');if(fl)fl.hidden=true}}updateCannonAim()}
function renderCannonStart(){stopGame();stopTower();stopTone();stopCannon();guessPanel.innerHTML=`<div class="dictation-shell"><div class="game-start"><span class="level-badge">Game gõ Pinyin phòng thủ</span><h3 class="game-title">Pháo Đài Pinyin</h3><div class="game-rules"><p><strong>Cách chơi:</strong> Chữ Hán rơi từ trên xuống. Gõ đúng phiên âm Pinyin không dấu (dùng bàn phím máy tính hoặc bàn phím ảo bên dưới) để khóa mục tiêu và bắn hạ trước khi chạm đất!</p><p><strong>Mẹo nhanh:</strong> Gõ đúng chữ cái đầu tiên để tự động khóa thẻ thấp nhất; bấm <code>Esc</code> hoặc nút <strong>Hủy khóa</strong> để đổi sang mục tiêu khác. Bắn hạ toàn bộ từ của bài để chiến thắng!</p></div>${gameSpeedPickerHTML('cannon',cannonSpeed,CANNON_SPEEDS)}<button class="action game-play" id="cannonPlay">Bắt đầu khai hỏa</button><button class="game-other" data-gallery-back>Chọn game khác</button></div></div>`}
function startCannon(){stopGame();stopTower();stopTone();stopCannon();const l=lesson();const spd=CANNON_SPEEDS[cannonSpeed]?cannonSpeed:'normal';const ccfg=CANNON_SPEEDS[spd];cannon={speed:spd,score:0,lives:3,words:[],bullets:[],parts:[],locked:null,typed:'',spawnT:500,last:0,paused:false,over:false,dying:false,completed:0,missed:[],deck:shuffleArr(l.vocab.map((_,i)=>i).filter(i=>ToneTools.stripMarksLoose(l.vocab[i].pinyin))),di:0,flashT:0,counting:true};const rows=[['q','w','e','r','t','y','u','i','o','p'],['a','s','d','f','g','h','j','k','l'],['z','x','c','v','b','n','m']];guessPanel.innerHTML=`<div class="dictation-shell"><div class="cn-bar"><div class="cn-top"><div class="cn-stats"><div class="cn-stat"><span class="cn-stat-label">Điểm</span><strong class="cn-stat-value" id="cnScore">0</strong></div><div class="cn-stat"><span class="cn-stat-label">Từ</span><strong class="cn-stat-value" id="cnProgress">0/${cannon.deck.length}</strong></div><div class="cn-stat"><span class="cn-stat-label">Mạng</span><span class="cn-stat-value" id="cnLives" aria-label="Số mạng còn lại">${heartsHTML(3)}</span></div></div><div class="cn-actions"><button class="cn-btn cn-btn-pause" id="cnPause">${ICON_PAUSE}<span>Tạm dừng</span></button><button class="cn-btn cn-btn-icon" id="cnRestart" aria-label="Chơi lại">${ICON_RESTART}</button>${spkBtnHTML()}<button class="cn-btn cn-btn-icon" data-gallery-back aria-label="Chọn game">${ICON_GRID}</button></div></div><div class="cn-track"><div class="cn-fill" id="cnFill" style="width:0%"></div></div></div><div class="cn-field" id="cnField">${cnSceneryHTML()}<div class="cn-flash" id="cnFlash" hidden></div><div class="cn-count" id="cnCount" hidden></div><div class="cn-cannon">${cannonSVG()}</div><div class="game-veil" id="cnVeil" hidden><p>Đã tạm dừng</p><button class="action" id="cnResume">Chơi tiếp</button><button class="game-quit" data-gallery-back>Dừng hẳn</button></div></div><div class="cn-keys">${rows.map(r=>`<div class="cn-row">${r.map(k=>`<button class="cn-key" data-cn-key="${k}">${k}</button>`).join('')}</div>`).join('')}<div class="cn-row"><button class="cn-key cn-key-wide" id="cnCancel">Hủy khóa</button></div></div><p class="game-note">Gõ phím chữ (máy tính) hoặc chạm phím bên dưới (điện thoại) để bắn · Esc / Hủy khóa: bỏ khóa mục tiêu.</p></div>`;cannonRaf=requestAnimationFrame(cannonLoop);const g=cannon;const setCount=n=>{const el=$('#cnCount');if(!el||cannon!==g)return;el.hidden=false;el.textContent=n;el.classList.remove('pop');void el.offsetWidth;el.classList.add('pop')};setCount('3');sfx('tick');setTimeout(()=>{setCount('2');sfx('tick')},300);setTimeout(()=>{const el=$('#cnCount');if(!el||cannon!==g)return;setCount('1');sfx('go');const f=$('#cnField');if(f)spawnCannonWord(f.clientWidth);g.spawnT=ccfg.spawnMs;g.counting=false},600);setTimeout(()=>{const el=$('#cnCount');if(el)el.hidden=true},900)}
let karaoke=null;
const KK_SYLS=(()=>{const ini=['zh','ch','sh','b','p','m','f','d','t','n','l','g','k','h','j','q','x','r','z','c','s','y','w',''];const fin=['uang','iong','iang','ueng','iao','ian','uan','üan','ang','eng','ing','ong','uai','uei','ai','ei','ao','ou','an','en','in','un','ün','er','ia','ie','ua','uo','üe','iu','ui','ve','ue','a','o','e','i','u','ü','v'];const s=new Set(['hm','m','n','ng','r']);for(const a of ini)for(const b of fin)s.add(a+b);return s})();
function kkBasePy(s){return ToneTools.stripMarks(String(s||'')).toLowerCase()}
function kkDpSplit(p){const n=p.length,memo={};function solve(i){if(i===n)return[];if(i in memo)return memo[i];for(let len=Math.min(7,n-i);len>=1;len--){const sub=p.slice(i,i+len),b=kkBasePy(sub);if(b.length>2&&b.endsWith('er'))continue;if(KK_SYLS.has(b)){const rest=solve(i+len);if(rest!==null)return(memo[i]=[sub,...rest])}}return(memo[i]=null)}return solve(0)||[p]}
function kkSplitLinePy(py){const words=String(py||'').trim().split(/\s+/),out=[];for(const w of words){const cl=w.replace(/[^a-zA-Z0-9āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüÜĀÁǍÀĒÉĚÈĪÍǏÌŌÓǑÒŪÚǓÙǹńǸŃêÊ']/g,'');if(!cl)continue;for(const pt of cl.split("'").filter(Boolean))out.push(...kkDpSplit(pt))}return out}
function stopKaraoke(){if(!karaoke)return;if(karaoke.raf)cancelAnimationFrame(karaoke.raf);karaoke.raf=0;if(karaoke.rec){try{karaoke.rec.onend=null;karaoke.rec.onresult=null;karaoke.rec.onerror=null;karaoke.rec.stop()}catch(e){}}const a=document.getElementById('kkSampleAudio');if(a){try{a.pause();a.currentTime=0}catch(e){}}karaoke=null}
function kkNumReadings(digits){const D={0:['ling'],1:['yi','yao'],2:['er','liang'],3:['san'],4:['si'],5:['wu'],6:['liu'],7:['qi'],8:['ba'],9:['jiu']};const byDigit=digits.split('').map(d=>D[+d]);const out=[byDigit];const n=+digits;if(n>=1&&n<=9999){const seq=[[Math.floor(n/1000),'qian'],[Math.floor(n%1000/100),'bai'],[Math.floor(n%100/10),'shi'],[n%10,'']];const pv=[];let seen=false,pend=false;for(const [d,pl] of seq){if(d===0){if(seen)pend=true;continue;}if(pend){pv.push(['ling']);pend=false;}pv.push(d===1?['yi','yao']:d===2?['er','liang']:D[d]);if(pl)pv.push([pl]);seen=true;}if(pv.length>=2&&pv[0].includes('yi')&&pv[1][0]==='shi')pv.shift();if(pv.length)out.push(pv);}return out}
function kkSkipRunTokens(syls,si,run){const low=run.toLowerCase();let acc='',i=si;while(i<syls.length&&acc.length<low.length){acc+=kkBasePy(syls[i]);i++;}if(acc===low)return i;if(/^\d+$/.test(run)){for(const cand of kkNumReadings(run)){let ok=true;for(let k=0;k<cand.length;k++){const tok=syls[si+k];if(!tok||!cand[k].includes(kkBasePy(tok))){ok=false;break;}}if(ok)return si+cand.length;}}return si;}
function kkBuildState(sceneIdx,speed){const l=lesson(),scenes=(curSceneData()&&curSceneData()[l.num])||[];const sIdx=Math.max(0,Math.min(scenes.length-1,sceneIdx||0)),sc=scenes[sIdx];const spd=speed||'normal';const msPerChar=spd==='slow'?540:spd==='fast'?250:370;const minLineMs=spd==='slow'?2800:spd==='fast'?1600:2100;const chars=[],lineMeta=[];if(sc&&sc.lines){sc.lines.forEach((ln,li)=>{const han=String(ln[1]||''),syls=kkSplitLinePy(ln[2]||'');let si=0,cStart=chars.length;for(let hi=0;hi<han.length;){const ch=han[hi];if(/[\u3400-\u9FFF]/.test(ch)){chars.push({ch,norm:normalizeChinese(ch),lineIdx:li,py:syls[si++]||'',done:false});hi++}else if(/[A-Za-z0-9]/.test(ch)){let hj=hi;while(hj<han.length&&/[A-Za-z0-9]/.test(han[hj]))hj++;si=kkSkipRunTokens(syls,si,han.slice(hi,hj));hi=hj}else hi++}const cEnd=chars.length,cnt=Math.max(1,cEnd-cStart);lineMeta.push({speaker:ln[0],han,py:ln[2]||'',vi:ln[3]||'',cStart,cEnd,dur:Math.max(minLineMs,cnt*msPerChar)})})}return{sceneIdx:sIdx,scenes,sc,speed:spd,running:false,paused:false,over:false,lineIdx:0,lineCursor:lineMeta[0]?lineMeta[0].cStart:0,consumedFinal:0,readPos:0,lastSpeechAt:0,endGraceStart:0,lineElapsed:0,lastTick:0,startTime:0,elapsedMs:0,curY:null,chars,lineMeta,matchedCount:0,finalText:'',interimText:'',rec:null,raf:0}}
function kkLineRubyHTML(li){if(!karaoke||!karaoke.lineMeta[li])return '';const m=karaoke.lineMeta[li];let ci=m.cStart,out='';for(const ch of m.han){if(/[\u3400-\u9FFF]/.test(ch)&&ci<m.cEnd){const cObj=karaoke.chars[ci];out+=`<ruby class="kk-char${cObj&&cObj.done?' done':''}" data-kk-char="${ci}">${esc(ch)}<rt><span class="rt-syl">${esc(cObj?cObj.py:'')}</span></rt></ruby>`;ci++}else out+=`<span class="kk-punct">${esc(ch)}</span>`}return out}
function startKaraoke(sceneIdx,speed){stopGame();stopTower();stopCannon();stopTone();const prevSpd=speed||(karaoke&&karaoke.speed)||'normal';const prevSc=(typeof sceneIdx==='number')?sceneIdx:((karaoke&&karaoke.sceneIdx)||0);stopKaraoke();karaoke=kkBuildState(prevSc,prevSpd);kkRenderView()}
function kkLineDistClass(idx,activeIdx){const d=Math.abs(idx-activeIdx);if(d===0)return ' active';if(d===1)return ' near';if(d===2)return ' mid';return ' far'}
function kkRenderView(){if(!karaoke)return;const l=lesson(),k=karaoke,sampleSrc=kkSampleSrc(l.num,k.sceneIdx);const totalC=k.chars.length,totalL=k.lineMeta.length;guessPanel.innerHTML=`<div class="dictation-shell kk-shell"><div class="cn-bar"><div class="cn-top"><div class="cn-stats"><div class="cn-stat"><span class="cn-stat-label">Đã khớp</span><strong class="cn-stat-value" id="kkMatched">${k.matchedCount}/${totalC}</strong></div><div class="cn-stat"><span class="cn-stat-label">Câu</span><strong class="cn-stat-value" id="kkLineProg">${totalL?1:0}/${totalL}</strong></div><div class="cn-stat"><span class="cn-stat-label">Tỉ lệ</span><strong class="cn-stat-value" id="kkPct">0%</strong></div></div><div class="cn-actions"><button class="cn-btn cn-btn-icon" id="kkRestart" aria-label="Đọc lại">${ICON_RESTART}</button>${spkBtnHTML()}<button class="cn-btn cn-btn-icon" data-gallery-back aria-label="Chọn game">${ICON_GRID}</button></div></div><div class="cn-track"><div class="cn-fill" id="kkFill" style="width:0%"></div></div></div><div class="kk-controls"><div class="scene-tabs kk-scene-tabs" role="tablist" aria-label="Chọn đoạn hội thoại">${k.scenes.map((s,idx)=>`<button type="button" class="scene-tab${idx===k.sceneIdx?' active':''}" data-kk-scene="${idx}" title="${esc(s.label)}">${esc(sceneTabLabel(l.num,idx))}</button>`).join('')}</div><div class="kk-bar-row"><div class="kk-speeds" role="group" aria-label="Tốc độ chạy chữ"><span class="kk-speed-lbl">Tốc độ:</span>${[['slow','Chậm'],['normal','Vừa'],['fast','Nhanh']].map(([id,lbl])=>`<button type="button" class="kk-speed-btn${k.speed===id?' active':''}" data-kk-speed="${id}">${lbl}</button>`).join('')}</div><div class="kk-main-btns">${sampleSrc?`<button type="button" class="kk-sample-btn" id="kkSampleBtn">Nghe mẫu</button><audio class="orig-audio" id="kkSampleAudio" preload="metadata" src="${sampleSrc}" hidden></audio>`:''}<button type="button" class="kk-pause-btn" id="kkPauseBtn" hidden>Tạm dừng</button><button type="button" class="action kk-start-btn" id="kkStartBtn">Bắt đầu đọc</button></div></div></div><p class="kk-notice" id="kkNotice" hidden></p><div class="kk-calc" id="kkCalc" hidden><span class="kk-calc-spin" aria-hidden="true"></span>Đang tính điểm…</div><div class="kk-stage" id="kkStage"><div class="kk-read-band" aria-hidden="true"><span class="kk-band-tag">VẠCH ĐỌC</span><div class="kk-band-progress"><i id="kkBandFill" style="width:0%"></i></div></div><div class="kk-track" id="kkTrack">${k.lineMeta.map((m,li)=>`<div class="kk-line${kkLineDistClass(li,0)}" data-kk-line="${li}"><div class="kk-speaker">${esc(m.speaker)}</div><div class="kk-han">${kkLineRubyHTML(li)}</div><div class="kk-vi">${esc(m.vi)}</div></div>`).join('')}</div></div></div>`;const aud=document.getElementById('kkSampleAudio');if(aud){aud.addEventListener('ended',()=>{const b=document.getElementById('kkSampleBtn');if(b)b.textContent='Nghe mẫu'})}requestAnimationFrame(()=>kkPositionTrack(true))}
function kkToggleSample(){const aud=document.getElementById('kkSampleAudio'),btn=document.getElementById('kkSampleBtn');if(!aud||!btn)return;if(aud.paused){stopAllOrigAudio(false);aud.play().then(()=>{btn.textContent='Dừng nghe mẫu'}).catch(()=>{})}else{aud.pause();btn.textContent='Nghe mẫu'}}
function kkPositionTrack(instant){if(!karaoke)return;const stage=document.getElementById('kkStage'),track=document.getElementById('kkTrack');if(!stage||!track)return;const k=karaoke,activeEl=track.querySelector(`.kk-line[data-kk-line="${k.lineIdx}"]`);if(!activeEl)return;const stageCenter=stage.clientHeight*0.5;const curCenter=activeEl.offsetTop+activeEl.offsetHeight*0.5;let targetCenter=curCenter;const curM=k.lineMeta[k.lineIdx];if(curM&&k.lineIdx<k.lineMeta.length-1){const nextEl=track.querySelector(`.kk-line[data-kk-line="${k.lineIdx+1}"]`);if(nextEl){const nextCenter=nextEl.offsetTop+nextEl.offsetHeight*0.5;const p=Math.max(0,Math.min(1,k.lineElapsed/curM.dur));const glide=p<0.72?(p/0.72)*0.18:0.18+0.82*(0.5-0.5*Math.cos(Math.PI*((p-0.72)/0.28)));targetCenter=curCenter+(nextCenter-curCenter)*glide}}const targetY=stageCenter-targetCenter;if(instant||k.curY===null)k.curY=targetY;else k.curY+=(targetY-k.curY)*0.28;track.style.transform=`translate3d(0,${k.curY.toFixed(1)}px,0)`}
function kkUpdateHud(){if(!karaoke)return;const k=karaoke,totalC=k.chars.length,totalL=k.lineMeta.length;const mEl=$('#kkMatched'),lEl=$('#kkLineProg'),pEl=$('#kkPct'),fEl=$('#kkFill'),bEl=$('#kkBandFill');if(mEl)mEl.textContent=k.matchedCount+'/'+totalC;if(lEl)lEl.textContent=Math.min(k.lineIdx+1,totalL)+'/'+totalL;const pct=totalC?Math.round(k.matchedCount/totalC*100):0;if(pEl)pEl.textContent=pct+'%';const curM=k.lineMeta[k.lineIdx];const frac=curM?Math.min(1,k.lineElapsed/curM.dur):0;if(bEl)bEl.style.width=(frac*100).toFixed(1)+'%';if(fEl){const overall=totalL?Math.min(100,((k.lineIdx+frac)/totalL)*100):0;fEl.style.width=overall.toFixed(1)+'%'}}
function kkMarkChar(k,ci){if(!k.chars[ci]||k.chars[ci].done)return;k.chars[ci].done=true;k.matchedCount++;const node=document.querySelector(`[data-kk-char="${ci}"]`);if(node){node.classList.add('done');node.classList.remove('missed')}}
function kkMarkMissedLine(k,li){const m=k.lineMeta[li];if(!m)return;for(let ci=m.cStart;ci<m.cEnd;ci++){const c=k.chars[ci];if(c&&c.lineIdx===li&&!c.done){const node=document.querySelector(`[data-kk-char="${ci}"]`);if(node)node.classList.add('missed')}}}
function kkClearPreview(k){if(k.previewSet){k.previewSet.forEach(ci=>{const node=document.querySelector(`[data-kk-char="${ci}"]`);if(node)node.classList.remove('preview')});k.previewSet.clear()}}
function kkScanFrom(k,spoken,fromIdx,mark){const idxs=[];for(let ci=fromIdx;ci<k.chars.length;ci++){if(!k.chars[ci].done)idxs.push(ci)}let p=0;const raw=[];for(let si=0;si<spoken.length&&p<idxs.length;si++){const sch=spoken[si];if(!/[\u3400-\u9FFF]/.test(sch))continue;for(let w=0;w<=8&&p+w<idxs.length;w++){const ci=idxs[p+w];if(k.chars[ci].norm===sch){raw.push({si,ci});p=p+w+1;break}}}const kept=[];let seg=[];const flush=()=>{if(seg.length>=2)kept.push(...seg);seg=[]};for(const m of raw){if(seg.length&&(m.si-seg[seg.length-1].si>4||m.ci-seg[seg.length-1].ci>4))flush();seg.push(m)}flush();const indices=kept.map(m=>m.ci);if(mark)indices.forEach(ci=>kkMarkChar(k,ci));const lastUsed=kept.length?kept[kept.length-1].si:-1;const endPos=indices.length?indices[indices.length-1]+1:fromIdx;return{matched:indices.length,lastUsed,indices,endPos}}
function kkAcceptMatch(k,r){if(!r||r.matched<=0)return;if(typeof k.readPos!=='number')k.readPos=0;k.readPos=Math.max(k.readPos,r.endPos);const lastCi=r.indices[r.indices.length-1];const lastLine=k.chars[lastCi]?k.chars[lastCi].lineIdx:k.lineIdx;if(lastLine>k.lineIdx){const from=k.lineIdx;k.lineIdx=lastLine;k.lineElapsed=0;for(let li=from;li<lastLine;li++)kkMarkMissedLine(k,li);kkHighlightLine(k.lineIdx)}}
function kkBestLineProbe(k,spoken,base){let best=null;for(let li=0;li<=k.lineIdx;li++){const m=k.lineMeta[li];if(!m||m.cEnd<=k.readPos)continue;const r=kkScanFrom(k,spoken,m.cStart,false);if(r.matched>=3&&(!best||r.matched>best.r.matched))best={r,li}}return best&&best.r.matched>(base?base.matched:0)?best:null}
function kkPreviewSpeech(k,interim){kkClearPreview(k);if(!k||k.over||!k.running)return;const spoken=normalizeChinese(interim||'');if(!spoken)return;if(typeof k.readPos!=='number')k.readPos=0;const r=kkScanFrom(k,spoken,k.readPos,false);let indices=r.indices;if(r.matched<3){const best=kkBestLineProbe(k,spoken,r);if(best)indices=best.r.indices}if(!k.previewSet)k.previewSet=new Set();indices.forEach(ci=>{const c=k.chars[ci];if(c&&!c.done){k.previewSet.add(ci);const node=document.querySelector('[data-kk-char="'+ci+'"]');if(node)node.classList.add('preview')}})}
function kkProcessSpeech(newFinal){if(!karaoke||karaoke.over)return;const k=karaoke;const spoken=normalizeChinese(newFinal);if(!spoken)return;kkClearPreview(k);if(typeof k.readPos!=='number')k.readPos=0;const probe1=kkScanFrom(k,spoken,k.readPos,false);const best=probe1.matched<3?kkBestLineProbe(k,spoken,probe1):null;if(best){const r2=kkScanFrom(k,spoken,k.lineMeta[best.li].cStart,true);kkAcceptMatch(k,r2)}else{const r1=kkScanFrom(k,spoken,k.readPos,true);kkAcceptMatch(k,r1)}kkUpdateHud();if(k.matchedCount>=k.chars.length&&k.chars.length>0){setTimeout(()=>{if(karaoke===k&&!k.over)finishKaraoke()},350)}}function kkHighlightLine(li){document.querySelectorAll('.kk-line').forEach((el,idx)=>{el.className='kk-line'+kkLineDistClass(idx,li)+(idx<li?' passed':'')});kkPositionTrack(false)}
function kkLoop(now){if(!karaoke||!karaoke.running||karaoke.over)return;const k=karaoke;const dt=Math.min(80,now-(k.lastTick||now));k.lastTick=now;if(!k.paused){k.elapsedMs+=dt;const curM=k.lineMeta[k.lineIdx];if(!curM){finishKaraoke();return}k.lineElapsed+=dt;if(k.lineElapsed>=curM.dur){if(k.lineIdx<k.lineMeta.length-1){kkMarkMissedLine(k,k.lineIdx);kkClearPreview(k);k.lineIdx++;k.lineElapsed=0;k.lineCursor=k.lineMeta[k.lineIdx].cStart;kkHighlightLine(k.lineIdx)}else{if(!k.endGraceStart)k.endGraceStart=now;if(!k.lastSpeechAt||now-k.lastSpeechAt>=2500||now-k.endGraceStart>=6000){kkUpdateHud();finishKaraoke();return}const cEl=$('#kkCalc');if(cEl)cEl.hidden=false}}}kkPositionTrack(false);kkUpdateHud();k.raf=requestAnimationFrame(kkLoop)}
function kkTogglePause(){if(!karaoke||!karaoke.running||karaoke.over)return;karaoke.paused=!karaoke.paused;karaoke.lastTick=performance.now();const pb=document.getElementById('kkPauseBtn');if(pb){pb.textContent=karaoke.paused?'Tiếp tục':'Tạm dừng';pb.classList.toggle('paused',karaoke.paused)}}
function kkBeginReading(){if(!karaoke||karaoke.over)return;const k=karaoke;if(k.running){finishKaraoke();return}const SR=window.SpeechRecognition||window.webkitSpeechRecognition;const notice=document.getElementById('kkNotice');if(!SR){if(notice){notice.textContent='Trình duyệt này chưa hỗ trợ nhận dạng giọng nói, hãy mở bằng Chrome hoặc Edge.';notice.hidden=false}return}if(notice)notice.hidden=true;const aud=document.getElementById('kkSampleAudio');if(aud&&!aud.paused){try{aud.pause()}catch(e){};const sb=document.getElementById('kkSampleBtn');if(sb)sb.textContent='Nghe mẫu'}const rec=new SR();rec.lang='zh-CN';rec.continuous=true;rec.interimResults=true;rec.onresult=ev=>{if(!karaoke||karaoke!==k||k.over)return;let fin='',inter='';for(let i=0;i<ev.results.length;i++){const tr=ev.results[i][0].transcript;if(ev.results[i].isFinal)fin+=tr;else inter+=tr}k.finalText=fin;k.interimText=inter;k.lastSpeechAt=performance.now();kkPreviewSpeech(k,inter);if(fin.length<k.consumedFinal)k.consumedFinal=0;const newFinal=fin.slice(k.consumedFinal);k.consumedFinal=fin.length;if(newFinal)kkProcessSpeech(newFinal)};rec.onerror=ev=>{if(!karaoke||karaoke!==k||k.over)return;if(ev&&ev.error==='not-allowed'){if(notice){notice.textContent='Vui lòng cấp quyền micro cho trình duyệt để bắt đầu đọc.';notice.hidden=false}k.running=false;k.paused=false;if(k.raf)cancelAnimationFrame(k.raf);const btn=document.getElementById('kkStartBtn'),pb=document.getElementById('kkPauseBtn');if(btn)btn.textContent='Bắt đầu đọc';if(pb)pb.hidden=true}};rec.onend=()=>{if(karaoke===k&&k.running&&!k.over){k.consumedFinal=0;try{rec.start()}catch(e){}}};try{rec.start()}catch(e){if(notice){notice.textContent='Không thể khởi động micro, vui lòng thử lại.';notice.hidden=false}return}k.rec=rec;k.running=true;k.paused=false;k.startTime=performance.now();k.lastTick=k.startTime;k.elapsedMs=0;k.lineIdx=0;k.lineElapsed=0;k.lineCursor=k.lineMeta[0]?k.lineMeta[0].cStart:0;k.consumedFinal=0;const btn=document.getElementById('kkStartBtn'),pb=document.getElementById('kkPauseBtn');if(btn)btn.textContent='Hoàn thành đọc';if(pb){pb.hidden=false;pb.textContent='Tạm dừng';pb.classList.remove('paused')}kkHighlightLine(0);kkPositionTrack(true);const shell=document.querySelector('.kk-shell');if(shell&&shell.scrollIntoView){try{shell.scrollIntoView({behavior:'smooth',block:'start'})}catch(e){}}k.raf=requestAnimationFrame(kkLoop)}
function finishKaraoke(){if(!karaoke||karaoke.over)return;const k=karaoke;k.over=true;k.running=false;k.paused=false;if(k.raf)cancelAnimationFrame(k.raf);k.raf=0;if(k.rec){try{k.rec.onend=null;k.rec.stop()}catch(e){}}const totalC=k.chars.length,matched=k.matchedCount,missed=Math.max(0,totalC-matched);const pct=totalC?Math.round(matched/totalC*100):0;const sec=Math.max(1,Math.round((k.elapsedMs||1000)/1000));const missedChars=k.lineMeta.map((m,li)=>k.chars.filter(c=>c.lineIdx===li&&!c.done).map(c=>c.ch).join('')).filter(Boolean).join(' / ');if(typeof Streak!=="undefined"&&matched>0)Streak.noteGame(matched);if(window.LB&&totalC>0&&matched>0)LB.award('game','game-karaoke:bo-tro-hsk4:'+lesson().num,matched,totalC);sfx(pct>=60?'win':'ding');const l=lesson(),nextScene=(k.sceneIdx+1)%Math.max(1,k.scenes.length);guessPanel.innerHTML=`<div class="dictation-shell"><div class="score-card"><span class="level-badge">Hoàn thành đoạn hội thoại</span><h3>Karaoke Đọc Đuổi · Bài ${l.num}</h3><div class="score">${pct}%</div><p>Số chữ đọc đúng: <strong>${matched}/${totalC} chữ (${pct}%)</strong> · Số chữ còn sót: <strong>${missed} chữ</strong> · Thời gian đã dùng: <strong>${sec} giây</strong></p>${missed>0?`<p class="kk-missed-list">Chữ còn sót: <strong>${esc(missedChars.slice(0,120))}</strong></p>`:''}${k.finalText?`<p class="kk-missed-list">Máy nghe được: <strong>${esc(k.finalText.slice(0,200))}</strong></p>`:''}<div class="kk-end-actions"><button class="action game-play" id="kkRetryBtn" data-kk-retry="${k.sceneIdx}">Đọc lại</button><button class="action game-play kk-next-btn" id="kkNextSceneBtn" data-kk-next="${nextScene}">Đoạn tiếp theo</button></div><button class="game-other" data-gallery-back>Chọn game khác</button></div></div>`}

  document.addEventListener('click', function (e) {
    var _b = e.target.closest ? e.target.closest('button') : null;
    var _id = _b ? _b.id : e.target.id;
    var g = e.target.closest('[data-game]');
    if (g) {
      var id = g.dataset.game; currentGame = id; activeTab = 'games';
      Object.keys(PANELS).forEach(function (tab) { document.getElementById(PANELS[tab]).hidden = tab !== 'games'; });
      document.querySelectorAll('.maintab').forEach(function (t) { t.classList.toggle('active', t.dataset.main === 'games'); });
      document.querySelectorAll('.bottom-nav button').forEach(function (t) { t.classList.toggle('active', t.dataset.main === 'games'); });
      if (id === 'cannon') renderCannonStart(); else if (id === 'karaoke') startKaraoke();
      else if (id === 'fall') renderFallIntro(); else if (id === 'carp') renderTowerStart();
      return;
    }
    var gsp = e.target.closest('[data-gm-speed]');
    if (gsp) {
      var sp = gsp.dataset.gmSpeed.split(':'), gid = sp[0], spd = sp[1];
      if (gid === 'carp' && TOWER_SPEEDS[spd]) towerSpeed = spd;
      else if (gid === 'cannon' && CANNON_SPEEDS[spd]) cannonSpeed = spd;
      else if (gid === 'fall' && FALL_SPEEDS[spd]) fallSpeed = spd;
      var box = gsp.closest('.gm-speed-grid');
      if (box) box.querySelectorAll('[data-gm-speed]').forEach(function (btn) { var on = btn === gsp; btn.classList.toggle('active', on); btn.setAttribute('aria-checked', on ? 'true' : 'false'); });
      return;
    }
    if (_id === 'cannonPlay') { startCannon(); return; }
    if (_id === 'cnChangeSpeed') { renderCannonStart(); return; }
    if (e.target.closest('[data-gallery-back]') || _id === 'gameToGallery') { renderGuess(); return; }
    var ksc = e.target.closest('[data-kk-scene]');
    if (ksc && karaoke) { startKaraoke(+ksc.dataset.kkScene, karaoke.speed); return; }
    var ksp = e.target.closest('[data-kk-speed]');
    if (ksp && karaoke) { if (!karaoke.running) { karaoke.speed = ksp.dataset.kkSpeed; startKaraoke(karaoke.sceneIdx, karaoke.speed); } return; }
    if (_id === 'kkSampleBtn') { kkToggleSample(); return; }
    if (_id === 'kkPauseBtn') { kkTogglePause(); return; }
    if (_id === 'kkStartBtn') { kkBeginReading(); return; }
    if (_id === 'kkRestart' && karaoke) { startKaraoke(karaoke.sceneIdx, karaoke.speed); return; }
    var krt = e.target.closest('[data-kk-retry]');
    if (krt) { startKaraoke(+krt.dataset.kkRetry, karaoke ? karaoke.speed : 'normal'); return; }
    var knx = e.target.closest('[data-kk-next]');
    if (knx) { startKaraoke(+knx.dataset.kkNext, karaoke ? karaoke.speed : 'normal'); return; }
    if (_id === 'cnPause' && cannon && !cannon.over) { cannon.paused = true; var veil = $('#cnVeil'); if (veil) veil.hidden = false; return; }
    if (_id === 'cnResume' && cannon) { cannon.paused = false; var veil2 = $('#cnVeil'); if (veil2) veil2.hidden = true; return; }
    if (_id === 'cnRestart') { startCannon(); return; }
    if (_id === 'cnCancel') { if (cannon && cannon.locked) cannon.locked.usrCancel = true; unlockCannon(); return; }
    var ck = e.target.closest('[data-cn-key]');
    if (ck) { cannonInput(ck.dataset.cnKey); return; }
  });
  document.addEventListener('keydown', function (e) {
    if (e.target.closest && e.target.closest('input,textarea')) return;
    if (activeTab !== 'games') return;
    if (cannon && !cannon.over && !cannon.paused && !cannon.dying) {
      if (e.key === 'Escape') { if (cannon.locked) cannon.locked.usrCancel = true; unlockCannon(); return; }
      var ch = e.key.toLowerCase();
      if (/^[a-z]$/.test(ch)) cannonInput(ch);
    }
  });

  /* ===== Flashcard ===== */
  function renderFlash() {
    var l = lesson(), v = flashDeck[flashIndex];
    if (!v) return;
    $('#flashTitle').textContent = 'Bài ' + l.num + ' · Chạm thẻ để lật';
    $('#flashCount').textContent = (flashIndex + 1) + ' / ' + flashDeck.length;
    var card = $('#flashCard');
    card.classList.remove('flipped');
    card.innerHTML = '<div class="flash-front"><div class="word">' + esc(v.word) + '</div></div>' +
      '<div class="flash-back"><div class="word">' + esc(v.word) + '</div><div class="pinyin">' + esc(v.pinyin) + '</div><p class="meaning">' + esc(v.meaning) + '</p>' + exampleHTML(v, true) + '</div>';
  }
  function openFlash() {
    var l = lesson();
    if (!hasVocab(l)) return;
    flashDeck = l.vocab.slice(); flashIndex = 0;
    renderFlash();
    $('#flashOverlay').classList.add('open');
  }

  /* ===== Render tổng ===== */
  var PANELS = { vocab: 'vocabPanel', grammar: 'grammarPanel', analysis: 'analysisPanel', practice: 'practicePanel', quiz: 'quizPanel', fill: 'fillPanel', tone: 'tonePanel', games: 'guessPanel', workbook: 'workbookPanel', cloze: 'clozePanel', pic: 'picPanel', task: 'taskPanel' };
  function mainTabOf(tab) {
    if (tab === 'games') return 'games';
    if (['vocab', 'grammar', 'analysis'].indexOf(tab) >= 0) return tab;
    return 'practice';
  }
  function syncPinyinUI() {
    document.body.classList.toggle('hide-pinyin', !pinyinVisible);
    var t = $('#pinyinToggle');
    if (t) t.textContent = pinyinVisible ? 'Pinyin · Ẩn' : 'Pinyin · Hiện';
  }
  function render() {
    var l = lesson();
    renderNav(); renderHead(l);
    renderVocab(l); renderGrammar(l); renderAnalysis(l);
    renderPractice(l); renderDictation(l); renderFill(l); renderTone(l); renderGames(l); renderWorkbook(l); renderCloze(l); renderPic(l); renderTask(l);
    Object.keys(PANELS).forEach(function (tab) {
      document.getElementById(PANELS[tab]).hidden = tab !== activeTab;
    });
    var mt = mainTabOf(activeTab);
    document.querySelectorAll('.maintab').forEach(function (t) { t.classList.toggle('active', t.dataset.main === mt); });
    document.querySelectorAll('.bottom-nav button').forEach(function (t) { t.classList.toggle('active', t.dataset.main === mt); });
    syncPinyinUI();
  }
  function setTab(tab) {
    if (tab !== 'games') stopAllGames();
    activeTab = tab;
    render();
    window.scrollTo({ top: 0 });
  }
  function resetLessonState() {
    vFocus = -1; vGroup = 0; dictIdx = 0; dictResults = {}; dictAttempts = {};
    fillIdx = 0; fillResults = {}; tone = null; stopAllGames(); wbState = null; clozeSel = []; clozeChecked = false; picIndex = 0; picResults = {}; picShow = {}; taskShow = {};
    btMcqNum = 0; btMcqAnswers = null; btScene = { scene: 0, step: 0 };
  }

  document.addEventListener('click', function (e) {
    var lb = e.target.closest('[data-lesson]');
    if (lb) { activeNum = Number(lb.getAttribute('data-lesson')); resetLessonState(); render(); return; }
    var pr = e.target.closest('[data-practice]');
    if (pr) {
      var p = pr.getAttribute('data-practice');
      if (p === 'flashcard') { openFlash(); return; }
      setTab(p); return;
    }
    var tb = e.target.closest('[data-main]');
    if (tb) { setTab(tb.getAttribute('data-main')); return; }
    var vg = e.target.closest('[data-vgroup]');
    if (vg) { vGroup = Number(vg.getAttribute('data-vgroup')); vFocus = -1; render(); return; }
    var wb = e.target.closest('[data-vword]');
    if (wb) { vFocus = Number(wb.getAttribute('data-vword')); render(); window.scrollTo({ top: 0 }); return; }
    var sp = e.target.closest('[data-speak]');
    if (sp) { var v = lesson().vocab[Number(sp.getAttribute('data-speak'))]; if (v) speak(v.word + '。' + (v.example || '')); return; }
    var bst = e.target.closest('[data-bt-scene-tab]');
    if (bst) { btScene.scene = Number(bst.getAttribute('data-bt-scene-tab')); btScene.step = 0; progSave('scene', lesson().num, btScene); btUpdateSceneStep(); return; }
    var brd = e.target.closest('[data-bt-read]');
    if (brd) { speak(brd.getAttribute('data-bt-read'), 0.82); return; }
    var bmq = e.target.closest('[data-bt-mcq]');
    if (bmq) {
      var lmq = lesson(); btMcqLoad(lmq);
      var key = bmq.getAttribute('data-bt-mcq'), opt = Number(bmq.getAttribute('data-opt'));
      if (btMcqAnswers[key] === opt) delete btMcqAnswers[key]; else btMcqAnswers[key] = opt;
      progSave('textquiz', lmq.num, { answers: btMcqAnswers });
      markStreak(); btMcqAwardCheck(lmq);
      var mwrap = document.getElementById('btMcqWrap');
      if (mwrap) mwrap.innerHTML = btMcqHTML(lmq);
      return;
    }
    var fc = e.target.closest('[data-fill-chip]');
    if (fc) { var inp = $('#fillInput'); if (inp && !inp.disabled) { inp.value = fc.getAttribute('data-fill-chip'); inp.focus(); } return; }
    var ta = e.target.closest('[data-tone-answer]');
    if (ta && !ta.disabled) { toneAnswer(Number(ta.getAttribute('data-tone-answer'))); return; }
    var wo = e.target.closest('[data-wb-opt]');
    if (wo && !wo.disabled) { wbAnswer(wo.getAttribute('data-wb-opt'), wo.getAttribute('data-val')); return; }
    var wl = e.target.closest('[data-wb-listen]');
    if (wl) { var wi = wbFind(lesson(), wl.getAttribute('data-wb-listen')); if (wi && wi.listen) speak(wi.listen, 0.82); return; }
    var ws2 = e.target.closest('[data-wb-sample]');
    if (ws2) { var sb = document.getElementById('wbSample-' + ws2.getAttribute('data-wb-sample')); if (sb) sb.hidden = !sb.hidden; return; }
    var cb = e.target.closest('[data-cloze-blank]');
    if (cb) { clozeActive = Number(cb.getAttribute('data-cloze-blank')); renderClozeBody(lesson()); return; }
    var co = e.target.closest('[data-cloze-opt]');
    if (co && !clozeChecked) {
      var oi = Number(co.getAttribute('data-cloze-opt'));
      var usedBy = clozeSel.indexOf(oi);
      if (usedBy >= 0 && usedBy !== clozeActive) clozeSel[usedBy] = undefined;
      clozeSel[clozeActive] = oi;
      var d0 = lesson().bookEx;
      if (d0) { var nxt = -1; for (var qi = 0; qi < d0.cloze.answers.length; qi++) if (clozeSel[qi] === undefined || clozeSel[qi] === null) { nxt = qi; break; } if (nxt >= 0) clozeActive = nxt; }
      clozeSave(lesson()); renderClozeBody(lesson()); return;
    }
    var _btn = e.target.closest ? e.target.closest('button') : null;
    var id = (_btn && _btn.id) || e.target.id;
    if (id === 'pinyinToggle') { pinyinVisible = !pinyinVisible; syncPinyinUI(); }
    else if (id === 'backTop') window.scrollTo({ top: 0, behavior: 'smooth' });
    else if (id === 'vStart') { vFocus = 0; render(); window.scrollTo({ top: 0 }); }
    else if (id === 'vBack') { vFocus = -1; render(); }
    else if (id === 'vPrev' && vFocus > 0) { vFocus--; render(); }
    else if (id === 'vNext') { vFocus++; render(); }
    else if (id === 'vAgain') { vFocus = 0; render(); }
    else if (id === 'vNextGroup') { vGroup++; vFocus = 0; render(); window.scrollTo({ top: 0 }); }
    else if (id === 'vList') { vFocus = -1; render(); }
    else if (id === 'vSrsBtn') { var l1 = lesson(); var vi1 = vocabGroups(l1)[vGroup][vFocus]; if (typeof SRS !== 'undefined') { SRS.addManual(SRS.snapshotOf(l1.vocab[vi1]), { course: 'bo-tro-hsk4', lesson: l1.num, g: vGroup, w: vFocus }); var b1 = $('#vSrsBtn'); if (b1) { b1.textContent = 'Đã thêm vào Ôn tập'; b1.classList.add('added'); b1.disabled = true; } } }
    else if (id === 'vWriteBtn') animateStrokes();
    else if (id === 'vQuizBtn') startFocusQuiz();
    else if (id === 'vOutlineToggle') { var show = !writeOutlineEnabled(); try { localStorage.setItem('hoc-hsk-write-outline', show ? 'show' : 'hide'); } catch (err) {} syncWriteOutlineUI(show); }
    else if (id === 'flashClose') $('#flashOverlay').classList.remove('open');
    else if (id === 'flashCard') $('#flashCard').classList.toggle('flipped');
    else if (id === 'flashPrev') { flashIndex = (flashIndex - 1 + flashDeck.length) % flashDeck.length; renderFlash(); }
    else if (id === 'flashNext') { flashIndex = (flashIndex + 1) % flashDeck.length; renderFlash(); }
    else if (id === 'flashShuffle') { flashDeck = shuffle(flashDeck); flashIndex = 0; renderFlash(); }
    else if (id === 'flashSpeak') { var fv = flashDeck[flashIndex]; if (fv) speak(fv.word + '。' + (fv.example || '')); }
    else if (id === 'listenSentence') speak(dictItems(lesson())[dictIdx][0], 0.82);
    else if (id === 'listenSlow') speak(dictItems(lesson())[dictIdx][0], 0.62);
    else if (id === 'checkDictation') checkDictation(false);
    else if (id === 'showAnswer') checkDictation(true);
    else if (id === 'dictationPrev' && dictIdx > 0) { dictIdx--; renderDictation(lesson()); }
    else if (id === 'dictationNext') { dictIdx++; renderDictation(lesson()); }
    else if (id === 'dictationRedo') { dictIdx = 0; dictResults = {}; dictAttempts = {}; renderDictation(lesson()); }
    else if (id === 'fillListen') speak(fillItems(lesson())[fillIdx].fullSentence, 0.82);
    else if (id === 'fillCheck') checkFill(false);
    else if (id === 'fillShow') checkFill(true);
    else if (id === 'fillPrev' && fillIdx > 0) { fillIdx--; renderFill(lesson()); }
    else if (id === 'fillNext') { fillIdx++; renderFill(lesson()); }
    else if (id === 'fillRedo') { fillIdx = 0; fillResults = {}; renderFill(lesson()); }
    else if (id === 'tnListen' && tone && tone.round) speak(lesson().vocab[tone.round.idx].word, 0.82);
    else if (id === 'tnRestart') { tone = null; renderTone(lesson()); }
    else if (id === 'wbCheck') wbCheckAll(lesson());
    else if (id === 'wbRetry') wbReset(lesson());
    else if (id === 'clozeCheck') {
      var d1 = lesson().bookEx;
      if (d1 && clozeSel.filter(function (x) { return x !== undefined && x !== null; }).length >= d1.cloze.answers.length) {
        clozeChecked = true; clozeSave(lesson()); markStreak();
        lbAwardOnce('practice', 'cloze:bo-tro-hsk4:' + lesson().num, clozeScore(lesson()), d1.cloze.answers.length);
        renderClozeBody(lesson());
      }
    }
    else if (id === 'clozeRedo') { clozeSel = []; clozeChecked = false; clozeActive = 0; clozeSave(lesson()); renderClozeBody(lesson()); }
    else if (id === 'picCheck') {
      var d2 = lesson().bookEx, inp2 = $('#picInput');
      if (d2 && inp2) {
        var typed2 = inp2.value.trim();
        if (!typed2) { inp2.focus(); return; }
        var ok2 = normalizeZh(typed2).indexOf(normalizeZh(d2.pic[picIndex].word)) >= 0;
        picResults[picIndex] = { typed: typed2, ok: ok2 };
        if (ok2) markStreak();
        picSave(lesson()); renderPicBody(lesson());
      }
    }
    else if (id === 'picShowBtn') { picShow[picIndex] = true; picSave(lesson()); renderPicBody(lesson()); }
    else if (id === 'picPrev' && picIndex > 0) { picIndex--; picSave(lesson()); renderPicBody(lesson()); }
    else if (id === 'picNext') { picIndex++; picSave(lesson()); renderPicBody(lesson()); }
    else if (id === 'picRedo') { picIndex = 0; picResults = {}; picShow = {}; picSave(lesson()); renderPicBody(lesson()); }
    else if (id === 'btScenePrev' && btScene.step > 0) { btScene.step--; progSave('scene', lesson().num, btScene); btUpdateSceneStep(); }
    else if (id === 'btSceneNext') { var bsc = btScenes(lesson())[btScene.scene]; if (bsc && btScene.step < bsc.lines.length - 1) { btScene.step++; progSave('scene', lesson().num, btScene); btUpdateSceneStep(); } }
    else if (id === 'taskSpeakShow') { taskShow.speak = !taskShow.speak; taskSave(lesson()); renderTask(lesson()); }
    else if (id === 'taskWriteShow') { taskShow.write = !taskShow.write; taskSave(lesson()); renderTask(lesson()); }
  });
  document.addEventListener('input', function (e) {
    var inp = e.target;
    if (inp && inp.id && inp.id.indexOf('wb-extra-t') === 0 && wbState) { wbState.extra[inp.id.slice(10)] = inp.value; wbSave(lesson()); return; }
    if (inp && inp.id === 'taskWrite') {
      taskSave(lesson());
      var c = $('#taskCount'), d = lesson().bookEx;
      if (c && d) c.textContent = ((inp.value.match(/[\u4e00-\u9fff]/g) || []).length) + '/' + d.tasks.minChars + ' chữ Hán';
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id === 'dictationInput') { e.preventDefault(); checkDictation(false); return; }
    if (e.key === 'Enter' && e.target.id === 'fillInput') { e.preventDefault(); checkFill(false); return; }
    if ((e.key === 'p' || e.key === 'P') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      pinyinVisible = !pinyinVisible; syncPinyinUI();
    }
  });
  window.addEventListener('scroll', function () {
    var b = $('#backTop');
    if (b) b.classList.toggle('show', window.scrollY > 600);
  });

  /* ===== Cổng mật khẩu ===== */
  function unlocked() {
    try { return sessionStorage.getItem(BT_UNLOCK_KEY) === '1'; } catch (e) { return false; }
  }
  function sha256Hex(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    });
  }
  function showContent() {
    $('#btLockMain').hidden = true;
    $('#btLayout').hidden = false;
    $('#btBottomNav').hidden = false;
    render();
  }
  if (unlocked()) {
    showContent();
  } else {
    $('#btLockMain').hidden = false;
    $('#btLockForm').addEventListener('submit', function (e) {
      e.preventDefault();
      sha256Hex($('#btLockPass').value).then(function (hex) {
        if (hex === BT_LOCK_HASH) {
          try { sessionStorage.setItem(BT_UNLOCK_KEY, '1'); } catch (err) {}
          showContent();
        } else {
          $('#btLockErr').textContent = 'Mật khẩu chưa đúng, thử lại nhé.';
        }
      }).catch(function () {
        $('#btLockErr').textContent = 'Trình duyệt không hỗ trợ mở khóa, thử trình duyệt khác nhé.';
      });
    });
  }
})();
