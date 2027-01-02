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

  /* ===== Bài khóa: audio + ruby pinyin + dịch ===== */
  function renderAnalysis(l) {
    var panel = $('#analysisPanel');
    if (!l.text || !l.text.length) { panel.innerHTML = ''; return; }
    var audio = l.audio ? '<div class="orig-audio-box"><div class="orig-audio-label">' + esc(l.audioLabel || ('Nghe bài khóa · Bài ' + l.num)) + '</div><audio class="orig-audio" controls preload="metadata" src="' + esc(l.audio) + '"></audio></div>' : '';
    /* Như khóa thường: thẻ fulltext-card (font KaiTi) chỉ chứa chữ Hán;
       bản dịch tiếng Việt nằm ngoài thẻ đó, dùng class scene-vi với font UI. */
    var viParas = l.text.filter(function (p) { return p.vi; });
    panel.innerHTML = '<div class="stack">' + audio +
      '<article class="info-card fulltext-card fulltext-page"><div class="fulltext-scene fulltext-has-ruby"><div class="fulltext-scene-head">课文</div>' +
      l.text.map(function (p) {
        return '<p class="fulltext-para fulltext-ruby">' + rubyHTML(p.zh, p.py) + '</p>';
      }).join('') + '</div></article>' +
      (viParas.length ? '<article class="info-card"><h3>Bản dịch tiếng Việt</h3>' +
        viParas.map(function (p) { return '<p class="scene-vi">' + esc(p.vi) + '</p>'; }).join('') +
        '</article>' : '') +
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


  /* ===== Trò chơi ===== */
  function gameCardsHTML(l) {
    if (!hasVocab(l)) return '';
    function card(cn, title, desc, id) {
      return '<article class="gz-card"><div class="gz-cn">' + cn + '</div><h4>' + title + '</h4><p class="gz-desc">' + desc + '</p><button class="action gz-play" data-game="' + id + '">Chơi ngay</button></article>';
    }
    return '<div class="dictation-shell"><div class="gz-head"><span class="level-badge">Khu trò chơi</span><h3 class="game-title">Trò chơi · Bài ' + l.num + '</h3><p class="gz-sub">Chọn một game để chơi. Điểm chỉ tính trong ván này, tải lại trang là chơi lại từ đầu.</p></div><div class="gz-grid">' +
      card('炮火拼音', 'Pháo đài Pinyin', 'Gõ đúng pinyin để pháo bắn hạ hết từ trong bài.', 'cannon') +
      card('词语雨', 'Từ rơi', 'Từ rơi từ trên xuống, chạm đúng nghĩa tiếng Việt trước khi chạm đất.', 'fall') +
      '</div></div>';
  }
  function renderGames(l) { if (!game) $('#guessPanel').innerHTML = gameCardsHTML(l); }
  function stripTones(s) {
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ü/g, 'v').replace(/[^a-z]/gi, '').toLowerCase();
  }
  function stopGame() { if (gameTimer) { clearInterval(gameTimer); gameTimer = 0; } game = null; }
  function gameShell(title, inner) {
    $('#guessPanel').innerHTML = '<button class="back-to-zone" data-game-back>← Tất cả trò chơi</button><div class="dictation-shell">' +
      '<div class="gz-head"><span class="level-badge">Trò chơi</span><h3 class="game-title">' + title + '</h3></div>' + inner + '</div>';
  }
  function startFall() {
    var l = lesson();
    game = { type: 'fall', score: 0, lives: 3, deck: shuffle(l.vocab.map(function (_, i) { return i; })), di: 0, cur: null, y: 0 };
    nextFall();
  }
  function nextFall() {
    var l = lesson();
    if (!game || game.lives <= 0 || game.di >= game.deck.length) { fallOver(); return; }
    var idx = game.deck[game.di++], v = l.vocab[idx];
    var opts = shuffle([idx].concat(shuffle(l.vocab.map(function (_, i) { return i; }).filter(function (i) { return i !== idx; })).slice(0, 3)));
    game.cur = { idx: idx, opts: opts }; game.y = 0;
    gameShell('Từ Rơi Bắt Nghĩa',
      '<p class="count">Điểm ' + game.score + ' · Mạng ' + game.lives + ' · Từ ' + game.di + '/' + game.deck.length + '</p>' +
      '<div class="listen-stage" style="position:relative;min-height:180px;overflow:hidden"><div id="fallWord" style="position:absolute;left:50%;transform:translateX(-50%);top:0;font-size:44px" class="han">' + esc(v.word) + '</div></div>' +
      '<div class="mcq-opts">' + opts.map(function (oi) {
        return '<button type="button" class="mcq-opt" data-fall="' + oi + '">' + esc(l.vocab[oi].meaning) + '</button>';
      }).join('') + '</div><p class="mcq-feedback" id="fallFb"></p>');
    if (gameTimer) clearInterval(gameTimer);
    gameTimer = setInterval(function () {
      if (!game || game.type !== 'fall') return;
      game.y += 2;
      var el = $('#fallWord'); if (el) el.style.top = game.y + 'px';
      if (game.y > 130) { game.lives--; nextFall(); }
    }, 60);
  }
  function fallOver() {
    var score = game ? game.score : 0;
    stopGame();
    gameShell('Từ Rơi Bắt Nghĩa', '<div class="score-card"><span class="level-badge">Kết thúc ván</span><h3>Điểm của bạn</h3><div class="score">' + score + '</div><button class="action" data-game="fall">Chơi lại</button></div>');
    game = null;
  }
  function startCannon() {
    var l = lesson();
    game = { type: 'cannon', score: 0, lives: 3, deck: shuffle(l.vocab.map(function (_, i) { return i; })), di: 0, cur: null, y: 0 };
    nextCannon();
  }
  function nextCannon() {
    var l = lesson();
    if (!game || game.lives <= 0 || game.di >= game.deck.length) { cannonOver(); return; }
    var idx = game.deck[game.di++];
    game.cur = idx; game.y = 0;
    var v = l.vocab[idx];
    gameShell('Pháo Đài Pinyin',
      '<p class="count">Điểm ' + game.score + ' · Mạng ' + game.lives + ' · Từ ' + game.di + '/' + game.deck.length + '</p>' +
      '<div class="listen-stage" style="position:relative;min-height:180px;overflow:hidden"><div id="cannonWord" style="position:absolute;left:50%;transform:translateX(-50%);top:0;font-size:44px" class="han">' + esc(v.word) + '</div></div>' +
      '<div class="dictation-form"><label for="cannonInput"><strong>Gõ pinyin không dấu thanh rồi Enter</strong></label>' +
      '<input id="cannonInput" class="dictation-input" autocomplete="off" placeholder="pinyin…"></div><p class="mcq-feedback" id="cannonFb"></p>');
    var inp = $('#cannonInput'); if (inp) inp.focus();
    if (gameTimer) clearInterval(gameTimer);
    gameTimer = setInterval(function () {
      if (!game || game.type !== 'cannon') return;
      game.y += 1.4;
      var el = $('#cannonWord'); if (el) el.style.top = game.y + 'px';
      if (game.y > 130) { game.lives--; nextCannon(); }
    }, 60);
  }
  function cannonOver() {
    var score = game ? game.score : 0;
    stopGame();
    gameShell('Pháo Đài Pinyin', '<div class="score-card"><span class="level-badge">Kết thúc ván</span><h3>Điểm của bạn</h3><div class="score">' + score + '</div><button class="action" data-game="cannon">Chơi lại</button></div>');
    game = null;
  }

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
    if (tab !== 'games') stopGame();
    activeTab = tab;
    render();
    window.scrollTo({ top: 0 });
  }
  function resetLessonState() {
    vFocus = -1; vGroup = 0; dictIdx = 0; dictResults = {}; dictAttempts = {};
    fillIdx = 0; fillResults = {}; tone = null; stopGame(); wbState = null; clozeSel = []; clozeChecked = false; picIndex = 0; picResults = {}; picShow = {}; taskShow = {};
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
    var gb = e.target.closest('[data-game]');
    if (gb) {
      var g = gb.getAttribute('data-game');
      activeTab = 'games';
      Object.keys(PANELS).forEach(function (tab) { document.getElementById(PANELS[tab]).hidden = tab !== 'games'; });
      document.querySelectorAll('.maintab').forEach(function (t) { t.classList.toggle('active', t.dataset.main === 'games'); });
      if (g === 'fall') startFall(); else startCannon();
      return;
    }
    if (e.target.closest('[data-game-back]')) { stopGame(); activeTab = 'games'; render(); return; }
    var tb = e.target.closest('[data-main]');
    if (tb) { setTab(tb.getAttribute('data-main')); return; }
    var vg = e.target.closest('[data-vgroup]');
    if (vg) { vGroup = Number(vg.getAttribute('data-vgroup')); vFocus = -1; render(); return; }
    var wb = e.target.closest('[data-vword]');
    if (wb) { vFocus = Number(wb.getAttribute('data-vword')); render(); window.scrollTo({ top: 0 }); return; }
    var sp = e.target.closest('[data-speak]');
    if (sp) { var v = lesson().vocab[Number(sp.getAttribute('data-speak'))]; if (v) speak(v.word + '。' + (v.example || '')); return; }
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
    var fa = e.target.closest('[data-fall]');
    if (fa && game && game.type === 'fall' && game.cur) {
      if (Number(fa.getAttribute('data-fall')) === game.cur.idx) game.score += 10; else game.lives--;
      nextFall(); return;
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
    if (e.key === 'Enter' && e.target.id === 'cannonInput' && game && game.type === 'cannon') {
      e.preventDefault();
      var v = lesson().vocab[game.cur];
      if (stripTones(e.target.value) === stripTones(v.pinyin)) game.score += 10; else game.lives--;
      nextCannon(); return;
    }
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
