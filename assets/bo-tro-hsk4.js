/* Khóa Bổ trợ HSK4: khóa bằng mật khẩu (chỉ lưu SHA-256), bài học bổ sung dần.
   Giao diện dùng chung class/component với các khóa HSK khác (theme.css). */
(function () {
  'use strict';
  var BT_LOCK_HASH = '71be8726ee2e5dc940f26b2566dfbc0b434f7ef7a9eb81dad088b52cb3183525';
  var BT_UNLOCK_KEY = 'btHsk4Unlock';
  var lessons = window.boTroHSK4Lessons || [];
  var activeNum = 1;
  var activeTab = 'vocab';
  var pinyinVisible = true;
  var openWord = -1;

  function $(s) { return document.querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function unlocked() {
    try { return sessionStorage.getItem(BT_UNLOCK_KEY) === '1'; } catch (e) { return false; }
  }
  function sha256Hex(text) {
    var data = new TextEncoder().encode(text);
    return crypto.subtle.digest('SHA-256', data).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    });
  }
  function lessonByNum(n) {
    for (var i = 0; i < lessons.length; i++) if (lessons[i].num === n) return lessons[i];
    return lessons[0];
  }

  function renderNav() {
    $('#lessonNav').innerHTML = lessons.map(function (l) {
      return '<button class="lesson-btn ' + (l.num === activeNum ? 'active' : '') + '" data-lesson="' + l.num + '"><span class="n">' + l.num + '</span><span>' + esc(l.han) + '</span></button>';
    }).join('');
  }
  function renderHead(l) {
    $('#lessonHead').innerHTML = '<div class="lesson-kicker"><span class="seal-mini">课</span> Bài ' + l.num + '</div><h2>' + esc(l.han) + '</h2><div class="lesson-pinyin pinyin">' + esc(l.pinyin) + '</div><p>' + esc(l.translation) + '</p>';
    var cr = $('#studyCrumb');
    if (cr) cr.textContent = 'Bổ trợ HSK4 · Bài ' + l.num;
  }
  function exampleHTML(v) {
    if (!v.example) return '';
    return '<details class="example" open><summary>Xem câu ví dụ</summary>' +
      '<div class="ex-item"><p class="han">' + esc(v.example) + '</p>' +
      '<p class="example-pinyin pinyin">' + esc(v.examplePinyin) + '</p>' +
      '<p class="vi">' + esc(v.exampleVi) + '</p></div></details>';
  }
  function renderVocab(l) {
    var panel = $('#vocabPanel');
    if (!l.vocab || !l.vocab.length) { panel.innerHTML = ''; return; }
    panel.innerHTML = '<div class="section-intro"><h3>Từ vựng trọng tâm</h3><span class="count">' + l.vocab.length + ' từ</span></div>' +
      '<div class="vocab-group"><div class="v-table">' +
      l.vocab.map(function (v, i) {
        return '<button class="v-row" data-vword="' + i + '"><span class="v-num">' + (i + 1) + '</span><span class="v-han">' + esc(v.word) + '</span><span class="pinyin">' + esc(v.pinyin) + '</span><span class="pos">' + esc(v.pos) + '</span><span class="v-vi">' + esc(v.meaning) + '</span></button>' +
          (i === openWord ? exampleHTML(v) : '');
      }).join('') + '</div></div>';
  }
  function renderGrammar(l) {
    var panel = $('#grammarPanel');
    if (!l.grammar || !l.grammar.length) { panel.innerHTML = ''; return; }
    panel.innerHTML = '<div class="section-intro"><h3>Ngữ pháp dễ hiểu</h3><span class="count">' + l.grammar.length + ' chủ điểm</span></div>' +
      '<div class="grammar-grid">' + l.grammar.map(function (g, i) {
        return '<article class="grammar-card"><div class="grammar-title"><span class="g-num">' + (i + 1) + '.</span> ' + esc(g.title || g) + '</div>' +
          (g.explain ? '<div class="grammar-body"><p>' + esc(g.explain) + '</p></div>' : '') + '</article>';
      }).join('') + '</div>';
  }
  function renderAnalysis(l) {
    var panel = $('#analysisPanel');
    if (!l.text || !l.text.length) { panel.innerHTML = ''; return; }
    panel.innerHTML = '<div class="stack"><article class="info-card fulltext-card fulltext-page">' +
      l.text.map(function (p) {
        return '<p class="fulltext-para">' + esc(p.zh) + '</p>' +
          (p.vi ? '<p class="scene-vi">' + esc(p.vi) + '</p>' : '');
      }).join('') + '</article></div>';
  }
  function syncPinyinUI() {
    document.body.classList.toggle('hide-pinyin', !pinyinVisible);
    var t = $('#pinyinToggle');
    if (t) t.textContent = pinyinVisible ? 'Pinyin · Ẩn' : 'Pinyin · Hiện';
  }
  function render() {
    var l = lessonByNum(activeNum);
    renderNav();
    renderHead(l);
    renderVocab(l);
    renderGrammar(l);
    renderAnalysis(l);
    ['vocab', 'grammar', 'analysis'].forEach(function (tab) {
      document.getElementById(tab + 'Panel').hidden = tab !== activeTab;
    });
    document.querySelectorAll('.maintab').forEach(function (t) {
      t.classList.toggle('active', t.dataset.main === activeTab);
    });
    document.querySelectorAll('.bottom-nav button').forEach(function (t) {
      t.classList.toggle('active', t.dataset.main === activeTab);
    });
    syncPinyinUI();
  }
  function showContent() {
    $('#btLockMain').hidden = true;
    $('#btLayout').hidden = false;
    $('#btBottomNav').hidden = false;
    render();
  }

  document.addEventListener('click', function (e) {
    var lb = e.target.closest('[data-lesson]');
    if (lb) { activeNum = Number(lb.getAttribute('data-lesson')); openWord = -1; render(); return; }
    var tb = e.target.closest('[data-main]');
    if (tb) { activeTab = tb.getAttribute('data-main'); render(); return; }
    var wb = e.target.closest('[data-vword]');
    if (wb) {
      var i = Number(wb.getAttribute('data-vword'));
      openWord = openWord === i ? -1 : i;
      render();
      return;
    }
    if (e.target.id === 'pinyinToggle') { pinyinVisible = !pinyinVisible; syncPinyinUI(); }
    if (e.target.id === 'backTop') window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'p' || e.key === 'P') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      pinyinVisible = !pinyinVisible;
      syncPinyinUI();
    }
  });
  window.addEventListener('scroll', function () {
    var b = $('#backTop');
    if (b) b.classList.toggle('show', window.scrollY > 600);
  });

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
