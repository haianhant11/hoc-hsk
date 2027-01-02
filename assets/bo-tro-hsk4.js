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
  function practiceCardsHTML(l) {
    if (!hasVocab(l)) return '';
    function card(cn, title, desc, tab) {
      return '<article class="gz-card"><div class="gz-cn">' + cn + '</div><h4>' + title + '</h4><p class="gz-desc">' + desc + '</p><button class="action gz-play" data-practice="' + tab + '">Luyện ngay</button></article>';
    }
    return '<div class="dictation-shell"><div class="gz-head"><span class="level-badge">Luyện tập</span><h3 class="game-title">Luyện tập · Bài ' + l.num + '</h3><p class="gz-sub">Chọn một dạng để luyện từ vựng và câu của bài.</p></div><div class="gz-grid">' +
      card('闪卡', 'Flashcard', 'Lật thẻ để nhớ chữ Hán, pinyin và nghĩa của từ.', 'flashcard') +
      card('听写', 'Nghe chép', 'Nghe câu rồi chép lại đúng chữ Hán.', 'quiz') +
      card('填空', 'Điền từ', 'Điền từ đúng vào chỗ trống trong câu.', 'fill') +
      card('声调', 'Luyện thanh điệu', 'Nghe từ rồi chọn đúng pinyin có dấu thanh. 10 câu một ván.', 'tone') +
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
  function renderTone(l) {
    var panel = $('#tonePanel');
    if (!hasVocab(l)) { panel.innerHTML = ''; return; }
    if (!tone) tone = { answered: 0, correct: 0, total: 10, round: null, over: false };
    if (tone.over || tone.answered >= tone.total) {
      panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell"><div class="score-card"><span class="level-badge">Hoàn thành ' + tone.total + ' câu</span><h3>Kết quả luyện thanh điệu</h3><div class="score">' + tone.correct + '/' + tone.total + '</div><button class="action" id="toneRedo">Luyện lại</button></div></div>';
      return;
    }
    if (!tone.round) {
      var pool = l.vocab.map(function (v, i) { return i; }).filter(function (i) { return /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(l.vocab[i].pinyin); });
      var idx = pool[Math.floor(Math.random() * pool.length)];
      var v = l.vocab[idx];
      tone.round = { idx: idx, opts: shuffle([v.pinyin].concat(toneVariants(v.pinyin, 3))), done: false, picked: -1 };
    }
    var r = tone.round, word = l.vocab[r.idx];
    panel.innerHTML = '<button class="back-to-zone" data-main="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell">' +
      '<div class="dictation-intro"><div><h3>Nghe từ rồi chọn đúng pinyin</h3><p class="count">Câu ' + (tone.answered + 1) + '/' + tone.total + ' · Đúng ' + tone.correct + '</p></div><span class="level-badge">Thanh điệu</span></div>' +
      '<div class="quiz-progress"><i style="width:' + (tone.answered / tone.total * 100) + '%"></i></div>' +
      '<div class="listen-stage"><button class="listen-button" id="toneListen" aria-label="Nghe từ">▶</button><p class="listen-hint">Bấm để nghe từ</p>' +
      '<div class="mcq-opts">' + r.opts.map(function (o, i) {
        var cls = r.done ? (o === word.pinyin ? ' correct' : (i === r.picked ? ' wrong' : '')) : '';
        return '<button type="button" class="mcq-opt' + cls + '" data-tone="' + i + '" ' + (r.done ? 'disabled' : '') + '><span class="mcq-letter">' + 'ABCD'[i] + '</span> ' + esc(o) + '</button>';
      }).join('') + '</div>' +
      (r.done ? '<p class="mcq-feedback ' + (r.opts[r.picked] === word.pinyin ? 'ok' : 'bad') + '">' + (r.opts[r.picked] === word.pinyin ? '✓ Đúng rồi.' : '✗ Chưa đúng — đáp án là ' + esc(word.pinyin) + '.') + ' ' + esc(word.word) + ' · ' + esc(word.meaning) + '</p><div class="toolbar"><button class="primary" id="toneNext">Câu tiếp →</button></div>' : '') +
      '</div></div>';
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
  var PANELS = { vocab: 'vocabPanel', grammar: 'grammarPanel', analysis: 'analysisPanel', practice: 'practicePanel', quiz: 'quizPanel', fill: 'fillPanel', tone: 'tonePanel', games: 'guessPanel' };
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
    renderPractice(l); renderDictation(l); renderFill(l); renderTone(l); renderGames(l);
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
    fillIdx = 0; fillResults = {}; tone = null; stopGame();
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
    var tn = e.target.closest('[data-tone]');
    if (tn && tone && tone.round && !tone.round.done) {
      tone.round.done = true; tone.round.picked = Number(tn.getAttribute('data-tone'));
      if (tone.round.opts[tone.round.picked] === lesson().vocab[tone.round.idx].pinyin) tone.correct++;
      renderTone(lesson()); return;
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
    else if (id === 'toneListen') speak(lesson().vocab[tone.round.idx].word, 0.82);
    else if (id === 'toneNext') { tone.answered++; tone.round = null; renderTone(lesson()); }
    else if (id === 'toneRedo') { tone = null; renderTone(lesson()); }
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
