/* Khóa Bổ trợ HSK4: khóa bằng mật khẩu (chỉ lưu SHA-256), bài học bổ sung dần. */
(function () {
  'use strict';
  var BT_LOCK_HASH = '71be8726ee2e5dc940f26b2566dfbc0b434f7ef7a9eb81dad088b52cb3183525';
  var BT_UNLOCK_KEY = 'btHsk4Unlock';
  var lessons = window.boTroHSK4Lessons || [];
  var activeNum = 1;
  var activeTab = 'vocab';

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

  function renderLessons() {
    $('#btLessons').innerHTML = lessons.map(function (l) {
      var soon = l.ready ? '' : '<span class="bt-soon">Sắp có</span>';
      return '<button type="button" class="bt-lesson' + (l.num === activeNum ? ' active' : '') + '"' +
        (l.ready ? '' : ' disabled') + ' data-bt-lesson="' + l.num + '">' +
        '<span class="bt-num">Bài ' + l.num + '</span>' +
        '<span class="bt-han han">' + esc(l.han) + '</span>' +
        '<span class="bt-vi">' + esc(l.translation) + '</span>' + soon + '</button>';
    }).join('');
  }

  function renderHead(l) {
    $('#btHead').innerHTML =
      '<div class="lesson-kicker"><span class="seal-mini">课</span> Bổ trợ HSK4 · Bài ' + l.num + '</div>' +
      '<h2 class="han">' + esc(l.han) + '</h2>' +
      '<div class="lesson-pinyin pinyin">' + esc(l.pinyin) + '</div>' +
      '<p>' + esc(l.translation) + ' · ' + l.vocab.length + ' từ vựng</p>';
  }

  function renderPanel(l) {
    var panel = $('#btPanel');
    if (activeTab === 'vocab') {
      panel.innerHTML = '<div class="bt-vocab">' + l.vocab.map(function (v) {
        return '<article class="bt-word">' +
          '<span class="bt-w han">' + esc(v.word) + '</span>' +
          '<span class="bt-py">' + esc(v.pinyin) + '</span>' +
          '<span class="bt-pos">' + esc(v.pos) + '</span>' +
          '<p class="bt-mean">' + esc(v.meaning) + '</p>' +
          '<p class="bt-ex han">' + esc(v.example) + '</p>' +
          '<p class="bt-expy">' + esc(v.examplePinyin) + '</p>' +
          '<p class="bt-exvi">' + esc(v.exampleVi) + '</p></article>';
      }).join('') + '</div>';
    } else if (activeTab === 'text') {
      panel.innerHTML = l.text.length ? l.text.map(function (p) {
        return '<div class="bt-para"><p class="bt-zh han">' + esc(p.zh) + '</p>' +
          '<p class="bt-tr">' + esc(p.vi) + '</p></div>';
      }).join('') : '<p class="bt-empty">Bài khóa sẽ bổ sung sau.</p>';
    } else {
      panel.innerHTML = (l.grammar && l.grammar.length)
        ? l.grammar.map(function (g) { return '<p>' + esc(g) + '</p>'; }).join('')
        : '<p class="bt-empty">Ngữ pháp sẽ bổ sung sau.</p>';
    }
  }

  function render() {
    var l = lessonByNum(activeNum);
    renderLessons();
    renderHead(l);
    renderPanel(l);
    document.querySelectorAll('[data-bt-tab]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-bt-tab') === activeTab);
    });
  }

  function showContent() {
    $('#btLock').hidden = true;
    $('#btContent').hidden = false;
    render();
  }

  document.addEventListener('click', function (e) {
    var lb = e.target.closest('[data-bt-lesson]');
    if (lb && !lb.disabled) { activeNum = Number(lb.getAttribute('data-bt-lesson')); render(); return; }
    var tb = e.target.closest('[data-bt-tab]');
    if (tb) { activeTab = tb.getAttribute('data-bt-tab'); render(); }
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'p' || e.key === 'P') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      document.body.classList.toggle('bt-nopy');
    }
  });

  if (unlocked()) {
    showContent();
  } else {
    $('#btLock').hidden = false;
    $('#btLockForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var pass = $('#btLockPass').value;
      sha256Hex(pass).then(function (hex) {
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
