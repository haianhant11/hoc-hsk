/* ===== Bảng xếp hạng HSK: Bục Vinh Danh 3D Xoay Vòng (Top 3 三甲) + Header User Widget + SWR Cache =====
   Điểm chính thức do server (/api/score) tính và xác nhận.
   Khi chạy local (python -m http.server không có /api/*), tự động dùng kho điểm local dự phòng
   để người dùng trải nghiệm đầy đủ Bục 3D Xoay Vòng và tính năng cộng điểm ngay trên localhost. */
(function () {
  'use strict';
  var KEY = 'hoc-hsk-lb-v1';
  var LOCAL_DB_KEY = 'hoc-hsk-lb-local-db-v1';
  var CACHE_TOP = 'hoc-hsk-lb-cache-top';
  var CACHE_ME = 'hoc-hsk-lb-cache-me';
  var FONT_KEY = 'hoc-hsk-font-size';
  var WRITE_OUTLINE_KEY = 'hoc-hsk-write-outline';

  function getFontSize() {
    try {
      var v = localStorage.getItem(FONT_KEY);
      if (v === 'large' || v === 'xlarge') return v;
    } catch (e) {}
    return 'normal';
  }

  function applyFontSize(size) {
    var val = (size === 'large' || size === 'xlarge') ? size : 'normal';
    try { localStorage.setItem(FONT_KEY, val); } catch (e) {}
    if (typeof document !== 'undefined' && document.documentElement) {
      if (val === 'normal') document.documentElement.removeAttribute('data-font-size');
      else document.documentElement.setAttribute('data-font-size', val);
    }
    var btns = document.querySelectorAll('[data-font-size-opt]');
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].getAttribute('data-font-size-opt') === val;
      btns[i].classList.toggle('active', active);
      btns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    return val;
  }

  function getWriteOutline() {
    try {
      var v = localStorage.getItem(WRITE_OUTLINE_KEY);
      if (v === 'hide') return 'hide';
    } catch (e) {}
    return 'show';
  }

  function applyWriteOutline(mode) {
    var val = (mode === 'hide') ? 'hide' : 'show';
    try { localStorage.setItem(WRITE_OUTLINE_KEY, val); } catch (e) {}
    if (typeof document !== 'undefined' && document.documentElement) {
      if (val === 'show') document.documentElement.removeAttribute('data-write-outline');
      else document.documentElement.setAttribute('data-write-outline', 'hide');
    }
    var btns = document.querySelectorAll('[data-write-outline-opt]');
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].getAttribute('data-write-outline-opt') === val;
      btns[i].classList.toggle('active', active);
      btns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    try {
      window.dispatchEvent(new CustomEvent('hy-write-outline-change', { detail: { mode: val, show: val !== 'hide' } }));
    } catch (e) {}
    return val;
  }

  function renderFontSettingHtml() {
    var cur = getFontSize();
    var wo = getWriteOutline();
    return (
      '<div class="user-settings">' +
        '<div class="user-settings-head">Cài đặt hiển thị</div>' +
        '<div class="user-set-row">' +
          '<span class="user-set-lbl">Cỡ chữ</span>' +
          '<div class="user-set-seg" role="group" aria-label="Chọn cỡ chữ">' +
            '<button type="button" class="user-set-btn' + (cur === 'normal' ? ' active' : '') + '" data-font-size-opt="normal" aria-pressed="' + (cur === 'normal' ? 'true' : 'false') + '">Bình thường</button>' +
            '<button type="button" class="user-set-btn' + (cur === 'large' ? ' active' : '') + '" data-font-size-opt="large" aria-pressed="' + (cur === 'large' ? 'true' : 'false') + '">To</button>' +
            '<button type="button" class="user-set-btn' + (cur === 'xlarge' ? ' active' : '') + '" data-font-size-opt="xlarge" aria-pressed="' + (cur === 'xlarge' ? 'true' : 'false') + '">Rất to</button>' +
          '</div>' +
        '</div>' +
        '<div class="user-set-row">' +
          '<span class="user-set-lbl">Tập viết chữ Hán</span>' +
          '<div class="user-set-seg cols-2" role="group" aria-label="Chế độ nét mờ khi tập viết">' +
            '<button type="button" class="user-set-btn' + (wo === 'show' ? ' active' : '') + '" data-write-outline-opt="show" aria-pressed="' + (wo === 'show' ? 'true' : 'false') + '">Hiện nét mờ</button>' +
            '<button type="button" class="user-set-btn' + (wo === 'hide' ? ' active' : '') + '" data-write-outline-opt="hide" aria-pressed="' + (wo === 'hide' ? 'true' : 'false') + '">Ẩn nét mờ</button>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function bindFontSetting(slot) {
    var btns = slot.querySelectorAll('[data-font-size-opt]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        applyFontSize(this.getAttribute('data-font-size-opt'));
      });
    }
    var wBtns = slot.querySelectorAll('[data-write-outline-opt]');
    for (var j = 0; j < wBtns.length; j++) {
      wBtns[j].addEventListener('click', function () {
        applyWriteOutline(this.getAttribute('data-write-outline-opt'));
      });
    }
  }


  /* Lịch sử cộng điểm: chỉ trong panel cài đặt, mục dưới cùng.
     Ấn tên trong panel hoặc nút ở mục dưới cùng đều mở cùng danh sách. */
  function courseLabel(c) {
    if (c === 'hsk1') return 'HSK1';
    if (c === 'hsk2') return 'HSK2';
    if (c === 'hsk3') return 'HSK3';
    if (c === 'hsk4-thuong') return 'HSK4 Thượng';
    if (c === 'hsk4-ha') return 'HSK4 Hạ';
    return c;
  }
  function activityLabel(type, id) {
    var s = String(id || '');
    var m;
    if (s === 'welcome' || type === 'welcome') return 'Điểm chào mừng';
    m = s.match(/^workbook:(hsk1|hsk4-thuong|hsk4-ha):(\d+)$/);
    if (m) return 'Sách bài tập ' + courseLabel(m[1]) + ' Bài ' + m[2];
    m = s.match(/^exam:hsk4-v3-thuong-mock-0(\d)$/);
    if (m) return 'Đề kiểm tra HSK4 Thượng Đề ' + m[1];
    m = s.match(/^exam:hsk1-v3-mock-0(\d)$/);
    if (m) return 'Đề kiểm tra HSK1 Đề ' + m[1];
    m = s.match(/^(dictation|fill|cloze):(hsk1|hsk2|hsk3|hsk4-thuong|hsk4-ha):(\d+)$/);
    if (m) {
      var kind = m[1] === 'dictation' ? 'Nghe chép' : (m[1] === 'fill' ? 'Điền từ' : 'Hoàn thành đoạn văn');
      return kind + ' ' + courseLabel(m[2]) + ' Bài ' + m[3];
    }
    m = s.match(/^write:(hsk1|hsk2|hsk3|hsk4-thuong|hsk4-ha):(\d+):\d+$/);
    if (m) return 'Tập viết chữ Hán ' + courseLabel(m[1]) + ' Bài ' + m[2];
    m = s.match(/^quiz:(hsk1|hsk2|hsk3|hsk4-thuong|hsk4-ha):(\d+)$/);
    if (m) return 'Trắc nghiệm ' + courseLabel(m[1]) + ' Bài ' + m[2];
    m = s.match(/^grammar:(hsk1|hsk2|hsk3|hsk4-thuong|hsk4-ha):(\d+):\d+:\d$/);
    if (m) return 'Ngữ pháp ' + courseLabel(m[1]) + ' Bài ' + m[2];
    m = s.match(/^srs:(\d{4}-\d{2}-\d{2})$/);
    if (m) return 'Ôn tập SRS ngày ' + m[1].split('-').reverse().join('/');
    m = s.match(/^custom-review:(hsk1|hsk2|hsk3|hsk4-thuong|hsk4-ha|mixed):(jiandan|zhongdeng|kunnan):(\d{4}-\d{2}-\d{2})$/);
    if (m) {
      var lvName = m[2] === 'jiandan' ? '简单' : (m[2] === 'zhongdeng' ? '中等' : '困难');
      var courseName = m[1] === 'mixed' ? 'nhiều khóa' : courseLabel(m[1]);
      return 'Ôn tập tự chọn ' + courseName + ' ' + lvName + ' ngày ' + m[3].split('-').reverse().join('/');
    }
    m = s.match(/^custom-review:(\d{4}-\d{2}-\d{2})$/);
    if (m) return 'Ôn tập tự chọn ngày ' + m[1].split('-').reverse().join('/');
    var games = {
      'game-fall': 'Trò chơi Từ rơi',
      'game-tower': 'Trò chơi Pháo đài pinyin',
      'game-cannon': 'Trò chơi Cá chép hóa rồng',
      'game-tone': 'Trò chơi thanh điệu',
      'game-karaoke': 'Trò chơi Karaoke đọc đuổi'
    };
    if (games[s]) return games[s];
    return s || String(type || 'Hoạt động');
  }
  function historyTime(iso) {
    try {
      return new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: false
      }).format(new Date(iso));
    } catch (e) { return String(iso || ''); }
  }
  function renderScoreHistoryHtml() {
    return (
      '<div class="user-history">' +
        '<div class="user-settings-head">Lịch sử cộng điểm</div>' +
        '<button type="button" class="user-history-toggle" data-score-history-toggle aria-expanded="false">Xem lịch sử cộng điểm</button>' +
        '<div class="user-history-panel" data-score-history-panel hidden></div>' +
      '</div>'
    );
  }
  function bindScoreHistory(slot) {
    var toggle = slot.querySelector('[data-score-history-toggle]');
    var panel = slot.querySelector('[data-score-history-panel]');
    var nameBtn = slot.querySelector('[data-score-history-name]');
    if (!toggle || !panel) return;
    var loadedAt = 0;
    function setOpen(open) {
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.textContent = open ? 'Thu gọn lịch sử cộng điểm' : 'Xem lịch sử cộng điểm';
      if (nameBtn) nameBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        load();
        setTimeout(function () {
          try { panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
        }, 60);
      }
    }
    function load() {
      if (Date.now() - loadedAt < 30000 && panel.innerHTML) return;
      var p = profile();
      if (!p) {
        panel.innerHTML = '<p class="user-history-state">Bạn chưa ghi danh nên chưa có lịch sử cộng điểm.</p>';
        return;
      }
      panel.innerHTML = '<p class="user-history-state">Đang tải lịch sử cộng điểm…</p>';
      fetch('/api/score-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: p.id, token: p.token, limit: 100 })
      }).then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      }).then(function (data) {
        loadedAt = Date.now();
        var events = (data && data.events) || [];
        if (!events.length) {
          panel.innerHTML = '<p class="user-history-state">Chưa có lượt cộng điểm nào. Làm bài luyện tập là điểm sẽ hiện ở đây.</p>';
          return;
        }
        var html = '<p class="user-history-sum">Tổng điểm hiện tại: <strong>' + esc(data.totalPoints) + ' điểm</strong>';
        if (typeof data.historySum === 'number' && data.historySum !== data.totalPoints) {
          html += '<br>Tổng các lượt trong lịch sử: ' + esc(data.historySum) + ' điểm';
        }
        html += '</p><ul class="user-history-list">';
        events.forEach(function (ev) {
          var pts = Number(ev.points) || 0;
          html += '<li class="user-history-row">' +
            '<div class="user-history-main">' +
              '<span class="user-history-act">' + esc(activityLabel(ev.activityType, ev.activityId)) + '</span>' +
              '<span class="user-history-time">' + esc(historyTime(ev.createdAt)) + '</span>' +
              (pts === 0 ? '<span class="user-history-zero">Không cộng thêm vì chưa vượt kỷ lục của bài này</span>' : '') +
            '</div>' +
            '<strong class="user-history-pts' + (pts === 0 ? ' is-zero' : '') + '">' + (pts > 0 ? '+' : '') + pts + 'đ</strong>' +
          '</li>';
        });
        html += '</ul>';
        if (data.hasMore) html += '<p class="user-history-state">Đang hiện 100 lượt gần nhất.</p>';
        panel.innerHTML = html;
      }).catch(function () {
        loadedAt = 0;
        panel.innerHTML = '<p class="user-history-state">Chưa tải được lịch sử cộng điểm. Bạn đóng panel rồi mở lại giúp mình nhé.</p>';
      });
    }
    toggle.addEventListener('click', function () { setOpen(panel.hidden); });
    if (nameBtn) nameBtn.addEventListener('click', function () { setOpen(panel.hidden); });
  }

  applyFontSize(getFontSize());
  applyWriteOutline(getWriteOutline());
  window.HYSettings = {
    getFontSize: getFontSize,
    applyFontSize: applyFontSize,
    getWriteOutline: getWriteOutline,
    applyWriteOutline: applyWriteOutline
  };

  /* Điểm tối đa theo loại hoạt động: nguồn duy nhất, khớp server api/_policy.js
     (không còn rule 'write': điểm tập viết đi qua 'practice', xem engine.js). */
  var POLICY = {
    practice: { max: 30, mode: 'best' },
    quiz: { max: 30, mode: 'best' },
    srs: { max: 30, mode: 'best' },
    grammar: { max: 20, mode: 'best', dbType: 'practice' },
    workbook: { mode: 'once', dbType: 'practice' },
    exam: { mode: 'best', raw: true, dbType: 'practice' },
    game: { max: 20, mode: 'capped', dailyCap: 200 }
  };

  var SEED_PLAYERS = [
    { id: 'seed-1', name: 'Lâm Minh Châu', points: 380 },
    { id: 'seed-2', name: 'Trần Hoàng Nam', points: 345 },
    { id: 'seed-3', name: 'Nguyễn Phương Thảo', points: 310 },
    { id: 'seed-4', name: 'Phạm Gia Huy', points: 275 },
    { id: 'seed-5', name: 'Vũ Ngọc Ánh', points: 240 },
    { id: 'seed-6', name: 'Đặng Quốc Khánh', points: 215 },
    { id: 'seed-7', name: 'Bùi Thanh Hà', points: 190 },
    { id: 'seed-8', name: 'Hoàng Tuấn Kiệt', points: 165 },
    { id: 'seed-9', name: 'Đỗ Khánh Linh', points: 140 },
    { id: 'seed-10', name: 'Lê Bảo Ngọc', points: 115 }
  ];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayKey() {
    try {
      var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
      var m = {};
      for (var i = 0; i < parts.length; i++) m[parts[i].type] = parts[i].value;
      if (m.year && m.month && m.day) return m.year + '-' + m.month + '-' + m.day;
    } catch (e) {}
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function profile() {
    try {
      var p = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (p && typeof p.id === 'string' && typeof p.name === 'string') return p;
    } catch (e) {}
    return null;
  }

  /* Lưu hồ sơ vào localStorage. Token (FIX 3) chỉ ghi khi có giá trị thật:
     join trả token: null cho hồ sơ đã có (claim-by-name) theo thiết kế, nên
     KHÔNG được ghi đè token đã lưu bằng null; chỉ giữ token cũ khi id khớp
     (tránh gắn token của người chơi A sang hồ sơ B). */
  function saveProfile(p) {
    try {
      if (p) {
        var toStore = { id: p.id, name: p.name };
        if (typeof p.token === 'string' && p.token) {
          toStore.token = p.token;
        } else {
          var prev = null;
          try { prev = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e2) {}
          if (prev && prev.id === p.id && typeof prev.token === 'string' && prev.token) {
            toStore.token = prev.token;
          }
        }
        localStorage.setItem(KEY, JSON.stringify(toStore));
      } else localStorage.removeItem(KEY);
    } catch (e) {}
  }

  function loadLocalDB() {
    try {
      var db = JSON.parse(localStorage.getItem(LOCAL_DB_KEY) || 'null');
      if (db && Array.isArray(db.players) && db.best && db.daily) return db;
    } catch (e) {}
    return {
      players: SEED_PLAYERS.map(function (x) { return { id: x.id, name: x.name, points: x.points }; }),
      best: {},
      daily: {}
    };
  }

  function saveLocalDB(db) {
    try { localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db)); } catch (e) {}
  }

  function localJoin(name) {
    var db = loadLocalDB();
    var norm = name.toLowerCase();
    var found = null;
    for (var i = 0; i < db.players.length; i++) {
      if (db.players[i].name.toLowerCase() === norm) {
        found = db.players[i];
        break;
      }
    }
    if (!found) {
      found = {
        id: 'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
        name: name,
        points: 20
      };
      db.players.push(found);
      saveLocalDB(db);
    }
    saveProfile({ id: found.id, name: found.name });
    return localRankInfo(found.id);
  }

  function syncNameInTopCache(id, newName) {
    if (!id || !newName) return;
    try {
      var top = JSON.parse(localStorage.getItem(CACHE_TOP) || 'null');
      if (Array.isArray(top)) {
        var changed = false;
        for (var i = 0; i < top.length; i++) {
          if (top[i] && top[i].id === id && top[i].name !== newName) {
            top[i].name = newName;
            changed = true;
          }
        }
        if (changed) localStorage.setItem(CACHE_TOP, JSON.stringify(top));
      }
    } catch (e) {}
  }

  function localRename(playerId, name) {
    var db = loadLocalDB();
    var norm = name.toLowerCase();
    var target = null;
    for (var i = 0; i < db.players.length; i++) {
      if (db.players[i].id === playerId) {
        target = db.players[i];
      } else if (db.players[i].name.toLowerCase() === norm) {
        return { error: 'Tên này đã có người dùng, hãy chọn tên khác nhé!' };
      }
    }
    if (!target) {
      target = { id: playerId, name: name, points: 20 };
      db.players.push(target);
    } else {
      target.name = name;
    }
    saveLocalDB(db);
    saveProfile({ id: target.id, name: target.name });
    syncNameInTopCache(target.id, target.name);
    return localRankInfo(target.id);
  }

  function localAward(activityType, activityId, correct, total) {
    var p = profile();
    if (!p) return;
    var rule = POLICY[activityType];
    if (!rule || total < 1 || correct < 0 || correct > total) return;
    /* workbook và exam: điểm thô bằng đúng số câu đúng (44/45 → 44), không quy đổi. */
    var pts = (rule.mode === 'once' || rule.raw) ? correct : Math.round(rule.max * correct / total);
    if (pts <= 0) return;

    var db = loadLocalDB();
    var player = null;
    for (var i = 0; i < db.players.length; i++) {
      if (db.players[i].id === p.id) { player = db.players[i]; break; }
    }
    if (!player) {
      player = { id: p.id, name: p.name, points: 20 };
      db.players.push(player);
    }

    var delta = 0;
    if (activityType === 'game') {
      var dKey = p.id + ':' + activityId + ':' + todayKey();
      var used = db.daily[dKey] || 0;
      delta = Math.max(0, Math.min(pts, POLICY.game.dailyCap - used));
      db.daily[dKey] = used + delta;
    } else {
      var bKey = p.id + ':' + activityId;
      if (rule.mode === 'once') {
        /* Chỉ cộng lần đầu: đã có kỷ lục là không cộng nữa, kể cả làm lại cao hơn. */
        if (!db.best[bKey] && pts > 0) {
          delta = pts;
          db.best[bKey] = pts;
        }
      } else {
        var prev = db.best[bKey] || 0;
        if (pts > prev) {
          delta = pts - prev;
          db.best[bKey] = pts;
        }
      }
    }
    if (delta > 0) {
      player.points += delta;
      saveLocalDB(db);
    }
    return delta;
  }

  function localSortedPlayers() {
    var db = loadLocalDB();
    var p = profile();
    if (p) {
      var exists = db.players.some(function (x) { return x.id === p.id; });
      if (!exists) {
        db.players.push({ id: p.id, name: p.name, points: 20 });
        saveLocalDB(db);
      }
    }
    return db.players.slice().sort(function (a, b) {
      return b.points - a.points || a.name.localeCompare(b.name);
    }).map(function (item, idx) {
      return { rank: idx + 1, id: item.id, name: item.name, points: item.points };
    });
  }

  function localRankInfo(playerId) {
    var all = localSortedPlayers();
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === playerId) {
        return {
          id: all[i].id,
          name: all[i].name,
          points: all[i].points,
          rank: all[i].rank,
          totalPlayers: all.length,
          inTop10: all[i].rank <= 10
        };
      }
    }
    return null;
  }

  function eventId() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function cleanName(v) { return String(v || '').replace(/\s+/g, ' ').trim(); }

  function api(path, opts) {
    return fetch(path, opts).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }

  /* Đã từng được cộng điểm cho hoạt động này chưa (kỷ lục ở kho local,
     theo trình duyệt này). Dùng để chặn loại 'once' (sách bài tập). */
  function onceAwarded(activityId) {
    var p = profile();
    if (!p) return false;
    var db = loadLocalDB();
    return !!db.best[p.id + ':' + activityId];
  }

  /* Kỷ lục điểm của một hoạt động trong kho local (0 nếu chưa có). */
  function bestPoints(activityId) {
    var p = profile();
    if (!p) return 0;
    var db = loadLocalDB();
    return db.best[p.id + ':' + activityId] || 0;
  }

  /* Gửi một lượt hoàn thành lên server + cập nhật kho local dự phòng */
  function award(activityType, activityId, correct, total) {
    if (typeof correct !== 'number' || typeof total !== 'number' || total < 1 || correct < 0 || correct > total) return;
    var isOnce = POLICY[activityType] && POLICY[activityType].mode === 'once';
    /* Loại 'once' (sách bài tập): đã cộng lần đầu thì không gửi nữa — chặn cả
       cộng local lẫn gọi server, kể cả khi làm lại được cao hơn. */
    if (isOnce && onceAwarded(activityId)) return;
    var p = profile();
    if (!p || typeof fetch !== 'function') {
      /* Không có hồ sơ/mạng: loại thường vẫn ghi kho local dự phòng; loại
         'once' thì KHÔNG ghi kỷ lục local, để lần sau có mạng còn gửi được. */
      if (!isOnce) return localAward(activityType, activityId, correct, total);
      return;
    }
    /* Loại thường: cộng local lạc quan như cũ. Loại 'once': chỉ ghi kỷ lục
       local SAU KHI server xác nhận (r.ok), để một lần gửi lỗi/bị từ chối
       không chặn vĩnh viễn việc cộng điểm khi học sinh làm lại. */
    var delta = 0;
    if (!isOnce) delta = localAward(activityType, activityId, correct, total);
    fetch('/api/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: p.id,
        eventId: eventId(),
        activityType: activityType,
        activityId: activityId,
        correct: correct,
        total: total,
        token: p.token
      })
    }).then(function (r) {
      if (r.ok) {
        if (isOnce) localAward(activityType, activityId, correct, total);
        refreshMe();
      }
    }).catch(function () {});
    /* Loại thường: trả về số điểm thực cộng ở lượt này (0 nếu đã đạt kỷ lục),
       để chỗ gọi hiển thị đúng. Loại 'once' trả về undefined vì điểm local
       chỉ ghi sau khi server xác nhận. */
    if (!isOnce) return delta;
  }

  /* Đồng bộ chuỗi ngày học lên database và nhập bản đã gộp từ server.
     Người khác chỉ có chuỗi trên máy của họ trước đây, nên lịch sử chỉ lên
     server khi chính họ vào web bản mới và còn dữ liệu local, hoặc khi họ
     học tiếp. Lỗi 503 lúc chưa chạy SQL được bỏ qua lặng lẽ. */
  var streakSyncing = false;
  var streakLastSent = '';
  function syncStreak() {
    var p = profile();
    if (!p || String(p.id).indexOf('local-') === 0 || typeof fetch !== 'function') return;
    if (!window.Streak || !window.Streak.exportData) return;
    var data = window.Streak.exportData();
    var payload = JSON.stringify({ playerId: p.id, token: p.token, data: data });
    if (streakSyncing || payload === streakLastSent) return;
    streakSyncing = true;
    streakLastSent = payload;
    fetch('/api/streak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload
    }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (r) {
      if (r && r.data && window.Streak.importData) window.Streak.importData(r.data);
    }).catch(function () {
      streakLastSent = '';
    }).then(function () { streakSyncing = false; });
  }

  /* Cache người chơi hiện tại */
  function getCachedMe() {
    try { return JSON.parse(localStorage.getItem(CACHE_ME) || 'null'); } catch (e) { return null; }
  }
  function setCachedMe(data) {
    try {
      if (data) localStorage.setItem(CACHE_ME, JSON.stringify(data));
      else localStorage.removeItem(CACHE_ME);
    } catch (e) {}
  }

  function refreshMe(cb) {
    var p = profile();
    if (!p) {
      setCachedMe(null);
      renderUserSlots();
      if (typeof cb === 'function') cb(null, null);
      return;
    }
    api('/api/me?id=' + encodeURIComponent(p.id)).then(function (r) {
      var meData = {
        id: r.id || p.id,
        name: r.name || p.name,
        points: typeof r.points === 'number' ? r.points : 20,
        rank: r.rank || null,
        totalPlayers: r.totalPlayers || null,
        inTop10: !!r.inTop10
      };
      if (r.name && r.name !== p.name) saveProfile({ id: meData.id, name: meData.name });
      setCachedMe(meData);
      syncNameInTopCache(meData.id, meData.name);
      renderUserSlots();
      window.dispatchEvent(new CustomEvent('hoc-hsk:user-updated', { detail: meData }));
      if (typeof cb === 'function') cb(null, meData);
    }).catch(function (err) {
      if (err && err.message === 'http 404') {
        // Người chơi đã bị xóa khỏi máy chủ (chủ web xóa hồ sơ): quên hồ sơ
        // cũ còn lưu trong trình duyệt để hiện lại form ghi danh, bạn đó chỉ
        // cần nhập lại tên là xong (tên đã trống, nhận lại 20đ chào mừng).
        saveProfile(null);
        setCachedMe(null);
        renderUserSlots();
        if (typeof cb === 'function') cb(null, null);
        return;
      }
      var localInfo = localRankInfo(p.id) || { id: p.id, name: p.name, points: 20, rank: null };
      setCachedMe(localInfo);
      renderUserSlots();
      window.dispatchEvent(new CustomEvent('hoc-hsk:user-updated', { detail: localInfo }));
      if (typeof cb === 'function') cb(null, localInfo);
    });
  }

  function joinUser(name, cb) {
    var clean = cleanName(name);
    if (clean.length < 2) return;
    api('/api/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: clean })
    }).then(function (r) {
      saveProfile({ id: r.id, name: r.name, token: r.token });
      var meData = { id: r.id, name: r.name, points: r.points, rank: r.rank, totalPlayers: r.totalPlayers };
      setCachedMe(meData);
      syncNameInTopCache(meData.id, meData.name);
      renderUserSlots();
      syncStreak();
      window.dispatchEvent(new CustomEvent('hoc-hsk:user-updated', { detail: meData }));
      if (typeof cb === 'function') cb(null, meData);
    }).catch(function () {
      var localInfo = localJoin(clean);
      setCachedMe(localInfo);
      syncNameInTopCache(localInfo.id, localInfo.name);
      renderUserSlots();
      window.dispatchEvent(new CustomEvent('hoc-hsk:user-updated', { detail: localInfo }));
      if (typeof cb === 'function') cb(null, localInfo);
    });
  }

  function renameUser(name, cb) {
    var clean = cleanName(name);
    if (clean.length < 2) return;
    var p = profile();
    if (!p || !p.id) { joinUser(clean, cb); return; }

    function applySuccess(data) {
      saveProfile({ id: data.id, name: data.name });
      var meData = {
        id: data.id,
        name: data.name,
        points: typeof data.points === 'number' ? data.points : 20,
        rank: data.rank || null,
        totalPlayers: data.totalPlayers || null,
        inTop10: data.rank ? data.rank <= 10 : false
      };
      setCachedMe(meData);
      syncNameInTopCache(meData.id, meData.name);
      renderUserSlots();
      window.dispatchEvent(new CustomEvent('hoc-hsk:user-updated', { detail: meData }));
      if (typeof cb === 'function') cb(null, meData);
    }

    function applyLocalFallback() {
      var res = localRename(p.id, clean);
      if (res && res.error) {
        if (typeof cb === 'function') cb(new Error(res.error));
        return;
      }
      applySuccess(res);
    }

    if (String(p.id).indexOf('local-') === 0) {
      applyLocalFallback();
      return;
    }

    fetch('/api/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: p.id, name: clean, token: p.token })
    }).then(function (r) {
      if (r.status === 409) throw new Error('Tên này đã có người dùng, hãy chọn tên khác nhé!');
      if (r.status === 400) throw new Error('Tên không hợp lệ (2–40 ký tự).');
      if (r.status === 404) {
        joinUser(clean, cb);
        return null;
      }
      if (r.status === 503) {
        applyLocalFallback();
        return null;
      }
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (data) {
      if (data) applySuccess(data);
    }).catch(function (err) {
      if (err && (err.message.indexOf('Tên ') === 0)) {
        if (typeof cb === 'function') cb(err);
        return;
      }
      applyLocalFallback();
    });
  }

  /* ===== HEADER USER SLOT WIDGET (Hiển thị tên & nút Đặt tên cạnh ngọn lửa) ===== */
  function closeAllUserPops() {
    var pops = document.querySelectorAll('.user-pop');
    for (var i = 0; i < pops.length; i++) pops[i].hidden = true;
    var btns = document.querySelectorAll('[data-user-btn]');
    for (var j = 0; j < btns.length; j++) btns[j].setAttribute('aria-expanded', 'false');
  }

  function renderUserSlots() {
    var slots = document.querySelectorAll('[data-user-slot]');
    if (!slots.length) return;
    var p = profile();
    var cached = getCachedMe();
    var pts = (cached && typeof cached.points === 'number') ? cached.points : (p ? 20 : 0);
    var rankText = (cached && cached.rank) ? ('Hạng #' + cached.rank) : 'Đang tính…';

    slots.forEach(function (slot) {
      if (!p) {
        // Chưa đăng ký
        slot.innerHTML =
          '<button class="user-btn user-unjoined" type="button" data-user-btn aria-haspopup="dialog" aria-expanded="false" aria-label="Ghi danh Bảng vàng nhận 20 điểm">' +
            '<span class="user-btn-txt">Nhập tên <strong class="user-bonus">+20đ</strong></span>' +
          '</button>' +
          '<div class="user-pop" role="dialog" aria-label="Ghi danh Bảng vàng HSK" hidden>' +
            '<div class="user-pop-card">' +
              '<div class="user-pop-head">' +
                '<h4 class="user-pop-title">Ghi danh Bảng vàng HSK</h4>' +
                '<p class="user-pop-sub">Nhập tên để thi đua và nhận ngay <strong>+20 điểm</strong> chào mừng!</p>' +
              '</div>' +
              '<form class="user-pop-form" data-user-join-form novalidate>' +
                '<div class="user-pop-field">' +
                  '<label class="user-pop-lbl" for="userJoinInput">Tên hiển thị của bạn</label>' +
                  '<input id="userJoinInput" class="user-pop-input" type="text" maxlength="40" placeholder="Ví dụ: Hải Anh, Minh Châu..." autocomplete="name" required>' +
                '</div>' +
                '<div class="user-pop-actions">' +
                  '<button class="user-pop-submit" type="submit" disabled>Tham gia (+20đ)</button>' +
                '</div>' +
                '<p class="user-pop-err" hidden></p>' +
                '<p class="user-pop-note">Điểm được cộng tự động khi làm bài luyện tập (tối đa 30đ), trắc nghiệm (30đ), trò chơi (20đ) và <strong>tập viết chữ Hán chuẩn nét</strong> (+1 đến +3đ/từ).</p>' +
              '</form>' +
              renderFontSettingHtml() +
            '</div>' +
          '</div>';

        bindFontSetting(slot);

        var btn = slot.querySelector('[data-user-btn]');
        var pop = slot.querySelector('.user-pop');
        var form = slot.querySelector('[data-user-join-form]');
        var input = slot.querySelector('.user-pop-input');
        var submitBtn = slot.querySelector('.user-pop-submit');
        var errEl = slot.querySelector('.user-pop-err');

        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var open = !pop.hidden;
          closeAllUserPops();
          if (typeof window.Streak !== 'undefined') {
            var sPops = document.querySelectorAll('.streak-pop');
            for (var k = 0; k < sPops.length; k++) sPops[k].hidden = true;
          }
          if (!open) {
            pop.hidden = false;
            btn.setAttribute('aria-expanded', 'true');
            setTimeout(function () { input.focus(); }, 60);
          }
        });
        pop.addEventListener('click', function (e) { e.stopPropagation(); });

        input.addEventListener('input', function () {
          var val = cleanName(input.value);
          submitBtn.disabled = val.length < 2;
        });

        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var name = cleanName(input.value);
          if (name.length < 2) return;
          submitBtn.disabled = true;
          submitBtn.textContent = 'Đang lưu…';
          joinUser(name, function (err, res) {
            submitBtn.textContent = 'Tham gia (+20đ)';
            submitBtn.disabled = false;
            closeAllUserPops();
            if (window.HaiYing3D && typeof HaiYing3D.say === 'function') {
              HaiYing3D.say('Chúc mừng!', 'Chào mừng <strong>' + esc(name) + '</strong>! Bạn đã nhận <strong>20 điểm</strong> chào mừng! Tên của bạn đã hiện ở góc trên rồi nhé!', 'cheer', 9000);
            }
          });
        });
      } else {
        // Đã đăng ký
        slot.innerHTML =
          '<button class="user-btn user-joined" type="button" data-user-btn aria-haspopup="dialog" aria-expanded="false" title="' + esc(p.name) + '" aria-label="Hồ sơ: ' + esc(p.name) + '">' +
            '<span class="user-name">' + esc(p.name) + '</span>' +
            '<span class="user-pts">' + pts + 'đ</span>' +
          '</button>' +
          '<div class="user-pop" role="dialog" aria-label="Hồ sơ học viên" hidden>' +
            '<div class="user-pop-card">' +
              '<div class="user-prof-head">' +
                '<div class="user-prof-info">' +
                  '<h4 class="user-prof-name"><button type="button" class="user-prof-name-btn" data-score-history-name aria-expanded="false" title="Xem lịch sử cộng điểm">' + esc(p.name) + '</button></h4>' +
                  '<p class="user-prof-rank">' + rankText + '</p>' +
                '</div>' +
              '</div>' +
              '<div class="user-prof-stats">' +
                '<div class="user-stat-card">' +
                  '<strong class="user-stat-val">' + pts + '</strong>' +
                  '<span class="user-stat-lbl">Điểm tích lũy</span>' +
                '</div>' +
                '<div class="user-stat-card">' +
                  '<strong class="user-stat-val">' + ((cached && cached.rank) ? ('#' + cached.rank) : '—') + '</strong>' +
                  '<span class="user-stat-lbl">Hạng bảng vàng</span>' +
                '</div>' +
              '</div>' +
              '<div class="user-prof-actions">' +
                '<a class="user-prof-link primary" href="bang-xep-hang">Xem Bảng xếp hạng</a>' +
                '<button class="user-prof-link secondary" type="button" data-user-rename-toggle>Đổi tên</button>' +
              '</div>' +
              '<div class="user-rename-panel" data-user-rename-panel hidden>' +
                '<label class="user-pop-lbl" for="userRenameInput">Nhập tên mới:</label>' +
                '<div class="user-rename-row">' +
                  '<input id="userRenameInput" class="user-pop-input" type="text" maxlength="40" value="' + esc(p.name) + '">' +
                  '<button class="user-rename-save" type="button" data-user-rename-save>Lưu</button>' +
                  '<button class="user-rename-cancel" type="button" data-user-rename-cancel>Hủy</button>' +
                '</div>' +
                '<p class="user-pop-err" hidden></p>' +
              '</div>' +
              renderFontSettingHtml() + renderScoreHistoryHtml() +
            '</div>' +
          '</div>';

        bindFontSetting(slot); bindScoreHistory(slot);

        var jBtn = slot.querySelector('[data-user-btn]');
        var jPop = slot.querySelector('.user-pop');
        var renameToggle = slot.querySelector('[data-user-rename-toggle]');
        var renamePanel = slot.querySelector('[data-user-rename-panel]');
        var renameInput = slot.querySelector('#userRenameInput');
        var renameSave = slot.querySelector('[data-user-rename-save]');
        var renameCancel = slot.querySelector('[data-user-rename-cancel]');

        jBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          var open = !jPop.hidden;
          closeAllUserPops();
          if (typeof window.Streak !== 'undefined') {
            var sPops2 = document.querySelectorAll('.streak-pop');
            for (var m = 0; m < sPops2.length; m++) sPops2[m].hidden = true;
          }
          if (!open) {
            jPop.hidden = false;
            jBtn.setAttribute('aria-expanded', 'true');
            if (renamePanel) renamePanel.hidden = true;
          }
        });
        jPop.addEventListener('click', function (e) { e.stopPropagation(); });

        if (renameToggle && renamePanel) {
          renameToggle.addEventListener('click', function () {
            renamePanel.hidden = !renamePanel.hidden;
            if (!renamePanel.hidden && renameInput) renameInput.focus();
          });
          renameCancel.addEventListener('click', function () {
            renamePanel.hidden = true;
          });
          renameSave.addEventListener('click', function () {
            var newName = cleanName(renameInput.value);
            if (newName.length < 2) return;
            renameSave.disabled = true;
            renameSave.textContent = 'Đang lưu…';
            renameUser(newName, function (err, res) {
              renameSave.disabled = false;
              renameSave.textContent = 'Lưu';
              if (err) {
                if (window.HaiYing3D && typeof HaiYing3D.say === 'function') {
                  HaiYing3D.say('Không đổi được tên', esc(err.message), 'warn', 6000);
                } else {
                  alert(err.message);
                }
                return;
              }
              closeAllUserPops();
              if (window.HaiYing3D && typeof HaiYing3D.say === 'function') {
                HaiYing3D.say('Đổi tên thành công!', 'Tên của bạn đã được cập nhật thành <strong>' + esc(res ? res.name : newName) + '</strong>!', 'cheer', 6000);
              }
            });
          });
        }
      }
    });
  }

  function initHeaderGuidance() {
    // Nếu người dùng chưa tham gia, hiển thị lời mời thân thiện từ Hải Anh 3D trên trang chủ (trừ màn hình điện thoại)
    if (window.matchMedia && window.matchMedia('(max-width: 760px)').matches) return;
    var loc = (typeof window !== 'undefined' && window.location && window.location.pathname) ? window.location.pathname : '';
    var isHome = loc.endsWith('/') || loc.endsWith('index.html') || loc === '';
    if (isHome && !profile()) {
      var welcomed = false;
      try { welcomed = !!sessionStorage.getItem('hy-welcomed-name-prompt'); } catch (e) {}
      if (!welcomed) {
        setTimeout(function () {
          if (window.HaiYing3D && typeof HaiYing3D.say === 'function' && !profile()) {
            HaiYing3D.say(
              'Chào bạn mới!',
              'Hãy bấm nút <strong>[Nhập tên +20đ]</strong> ở góc trên cạnh ngọn lửa để nhận 20 điểm khởi đầu và ghi danh Bảng vàng nhé!',
              'cheer',
              12000
            );
            try { sessionStorage.setItem('hy-welcomed-name-prompt', '1'); } catch (e) {}
          }
        }, 1200);
      }
    }
  }

  window.LB = {
    KEY: KEY,
    POLICY: POLICY,
    profile: profile,
    award: award,
    onceAwarded: onceAwarded,
    bestPoints: bestPoints,
    todayKey: todayKey,
    localTop: function () { return localSortedPlayers().slice(0, 10); },
    localMe: function () { var p = profile(); return p ? localRankInfo(p.id) : null; },
    join: joinUser,
    rename: renameUser,
    refreshMe: refreshMe,
    renderUserSlots: renderUserSlots
  };

  /* ===== BỤC VINH DANH 3D XOAY VÒNG (TOP 3 三甲) ===== */
  var podiumAnim = {
    raf: 0,
    theta: 0,
    targetTheta: null,
    autoSpin: true,
    dragging: false,
    dragStartX: 0,
    dragStartTheta: 0,
    lastTime: 0,
    mounted: false
  };

  var PODIUM_META = [
    { rank: 1, han: '状', hanFull: '状元', title: 'Trạng nguyên', img: 'assets/podium-top1.png', cls: 'rank-1' },
    { rank: 2, han: '榜', hanFull: '榜眼', title: 'Bảng nhãn', img: 'assets/podium-top2.png', cls: 'rank-2' },
    { rank: 3, han: '探', hanFull: '探花', title: 'Thám hoa', img: 'assets/podium-top3.png', cls: 'rank-3' }
  ];

  function renderPodium3D(topPlayers, meProfile) {
    var sec = document.getElementById('lbPodiumSection');
    if (!sec) return;
    var top3 = [0, 1, 2].map(function (i) {
      return (topPlayers && topPlayers[i]) || {
        rank: i + 1,
        id: 'empty-' + i,
        name: 'Đang chờ vinh danh',
        points: 0
      };
    });

    if (!podiumAnim.mounted) {
      sec.innerHTML =
        '<div class="lb3d-card">' +
          '<div class="lb3d-header">' +
            '<div class="lb3d-title-wrap">' +
              '<span class="seal-stamp">三甲金榜</span>' +
              '<h3 class="lb3d-heading">Điện Vinh Danh Top 3</h3>' +
            '</div>' +
            '<div class="lb3d-controls" role="group" aria-label="Chọn ngôi vị">' +
              '<button class="lb3d-ctrl active" data-lb3d="spin" type="button">⟳ Tự xoay</button>' +
              '<button class="lb3d-ctrl" data-lb3d="0" type="button"><span class="han">状</span> Hạng 1</button>' +
              '<button class="lb3d-ctrl" data-lb3d="1" type="button"><span class="han">榜</span> Hạng 2</button>' +
              '<button class="lb3d-ctrl" data-lb3d="2" type="button"><span class="han">探</span> Hạng 3</button>' +
            '</div>' +
          '</div>' +
          '<div class="lb3d-arena" id="lb3dArena">' +
            '<div class="lb3d-celestial-bg" aria-hidden="true"></div>' +
            '<div class="lb3d-cloud-layer lb3d-cloud-back" aria-hidden="true"></div>' +
            '<div class="lb3d-units" id="lb3dUnits">' +
              PODIUM_META.map(function (m, idx) {
                return (
                  '<div class="lb3d-unit ' + m.cls + '" data-unit-idx="' + idx + '" tabindex="0" role="button" aria-label="Hạng ' + m.rank + ' ' + m.title + '">' +
                    '<div class="lb3d-crown lb3d-crown-' + m.rank + '">' +
                      '<span class="han">' + m.hanFull + '</span> · Hạng ' + m.rank +
                    '</div>' +
                    '<div class="lb3d-char-wrap">' +
                      '<div class="lb3d-char-halo"></div>' +
                      '<img class="lb3d-char-img" src="' + m.img + '" alt="' + m.title + '">' +
                    '</div>' +
                    '<div class="lb3d-pillar lb3d-pillar-' + m.rank + '">' +
                      '<div class="lb3d-pillar-top"></div>' +
                      '<div class="lb3d-pillar-side left"></div>' +
                      '<div class="lb3d-pillar-side right"></div>' +
                      '<div class="lb3d-pillar-front">' +
                        '<span class="lb-medal lb-medal-' + m.rank + ' lb3d-seal"><span class="han">' + m.han + '</span></span>' +
                        '<div class="lb3d-pname" data-lb3d-name="' + idx + '"></div>' +
                        '<div class="lb3d-ptitle">' + m.title + '</div>' +
                        '<div class="lb3d-ppoints" data-lb3d-pts="' + idx + '"></div>' +
                      '</div>' +
                    '</div>' +
                    '<div class="lb3d-floor-shadow"></div>' +
                  '</div>'
                );
              }).join('') +
            '</div>' +
            '<div class="lb3d-cloud-layer lb3d-cloud-front" aria-hidden="true"></div>' +
          '</div>' +
        '</div>';

      podiumAnim.mounted = true;
      wirePodium3DInteractions(sec);
      startPodium3DLoop();
    }

    // Cập nhật tên & điểm số của Top 3
    for (var i = 0; i < 3; i++) {
      var p = top3[i];
      var isMe = meProfile && meProfile.name && p.name && meProfile.name.trim().toLowerCase() === p.name.trim().toLowerCase();
      var nameEl = sec.querySelector('[data-lb3d-name="' + i + '"]');
      var ptsEl = sec.querySelector('[data-lb3d-pts="' + i + '"]');
      if (nameEl) {
        nameEl.innerHTML = esc(p.name) + (isMe ? ' <span class="lb3d-you">Bạn</span>' : '');
      }
      if (ptsEl) {
        ptsEl.innerHTML = '<strong>' + p.points + '</strong> <small>điểm</small>';
      }
    }
  }

  function wirePodium3DInteractions(sec) {
    var arena = document.getElementById('lb3dArena');
    var ctrls = sec.querySelectorAll('[data-lb3d]');

    function setActiveCtrl(val) {
      ctrls.forEach(function (c) {
        c.classList.toggle('active', c.getAttribute('data-lb3d') === String(val));
      });
    }

    function focusUnit(idx) {
      podiumAnim.autoSpin = false;
      var step = (Math.PI * 2) / 3;
      var desired = -idx * step;
      var diff = ((desired - podiumAnim.theta) % (Math.PI * 2));
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      podiumAnim.targetTheta = podiumAnim.theta + diff;
      setActiveCtrl(idx);
    }

    ctrls.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-lb3d');
        if (mode === 'spin') {
          podiumAnim.autoSpin = true;
          podiumAnim.targetTheta = null;
          setActiveCtrl('spin');
        } else {
          focusUnit(Number(mode));
        }
      });
    });

    sec.querySelectorAll('.lb3d-unit').forEach(function (u) {
      u.addEventListener('click', function () {
        var idx = Number(u.getAttribute('data-unit-idx'));
        focusUnit(idx);
      });
    });

    if (!arena) return;
    function onDown(clientX) {
      podiumAnim.dragging = true;
      podiumAnim.dragStartX = clientX;
      podiumAnim.dragStartTheta = podiumAnim.theta;
      podiumAnim.targetTheta = null;
    }
    function onMove(clientX) {
      if (!podiumAnim.dragging) return;
      var dx = clientX - podiumAnim.dragStartX;
      podiumAnim.theta = podiumAnim.dragStartTheta + dx * 0.0085;
    }
    function onUp() {
      podiumAnim.dragging = false;
    }

    arena.addEventListener('mousedown', function (e) { onDown(e.clientX); });
    window.addEventListener('mousemove', function (e) { onMove(e.clientX); }, { passive: true });
    window.addEventListener('mouseup', onUp);

    arena.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches[0]) onDown(e.touches[0].clientX);
    }, { passive: true });
    arena.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches[0]) onMove(e.touches[0].clientX);
    }, { passive: true });
    arena.addEventListener('touchend', onUp);
  }

  function startPodium3DLoop() {
    if (podiumAnim.raf) cancelAnimationFrame(podiumAnim.raf);
    podiumAnim.lastTime = performance.now();

    function tick(now) {
      podiumAnim.raf = requestAnimationFrame(tick);
      var dt = Math.min(0.05, (now - podiumAnim.lastTime) / 1000);
      podiumAnim.lastTime = now;

      var arena = document.getElementById('lb3dArena');
      if (!arena) return;

      if (!podiumAnim.dragging) {
        if (podiumAnim.targetTheta !== null) {
          var delta = podiumAnim.targetTheta - podiumAnim.theta;
          podiumAnim.theta += delta * Math.min(1, dt * 6.5);
          if (Math.abs(delta) < 0.004) {
            podiumAnim.theta = podiumAnim.targetTheta;
            podiumAnim.targetTheta = null;
          }
        } else if (podiumAnim.autoSpin) {
          podiumAnim.theta += dt * 0.55;
        }
      }

      var w = arena.clientWidth || 720;
      var rx = Math.min(230, Math.max(96, w * 0.285));
      var rz = Math.min(115, Math.max(60, w * 0.14));
      var step = (Math.PI * 2) / 3;
      var units = arena.querySelectorAll('.lb3d-unit');

      for (var i = 0; i < units.length; i++) {
        var u = units[i];
        var angle = podiumAnim.theta + i * step;
        var sinA = Math.sin(angle);
        var cosA = Math.cos(angle);

        var x = sinA * rx;
        var z = cosA * rz;
        var y = -(1 - cosA) * 8;
        var scale = 0.84 + (cosA + 1) * 0.12;
        var pillarYaw = sinA * 18;
        var zIdx = Math.round(25 + cosA * 15);

        u.style.transform =
          'translate3d(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px, ' + z.toFixed(1) + 'px) scale(' + scale.toFixed(3) + ')';
        u.style.zIndex = String(zIdx);
        u.classList.toggle('is-front', cosA > 0.45);
        u.classList.toggle('is-back', cosA < -0.35);

        var pillar = u.querySelector('.lb3d-pillar');
        if (pillar) {
          pillar.style.transform = 'rotateY(' + pillarYaw.toFixed(1) + 'deg)';
        }
      }
    }

    podiumAnim.raf = requestAnimationFrame(tick);
  }

  /* ===== TRANG BẢNG XẾP HẠNG (bang-xep-hang.html) ===== */
  function initLeaderboardPage() {
    var listEl = document.getElementById('lbList');
    if (!listEl) return;
    var meEl = document.getElementById('lbMe');
    var state = { top: null, me: null };

    // SWR Cache: Hiển thị ngay lập tức (0ms) dữ liệu đã cache từ trước
    try {
      var cachedTop = JSON.parse(localStorage.getItem(CACHE_TOP) || 'null');
      if (Array.isArray(cachedTop) && cachedTop.length) {
        state.top = cachedTop;
      }
      var cachedMe = getCachedMe();
      if (cachedMe) {
        state.me = cachedMe;
      }
    } catch (e) {}

    if (window.HaiYing3D && typeof HaiYing3D.say === 'function') {
      setTimeout(function () {
        HaiYing3D.say(
          'Bảng xếp hạng',
          'Chào mừng bạn tới <strong>Điện Vinh Danh 三甲</strong>! Mọi hoạt động đều tích điểm: bài luyện tập, trắc nghiệm, trò chơi, sách bài tập và tập viết chữ Hán. Càng làm nhiều loại bài, điểm càng tăng nhanh nhé!',
          'cheer',
          12000
        );
      }, 250);
    }

    function renderTop() {
      if (!state.top) {
        listEl.innerHTML = '<li class="lb-state">Đang tải bảng xếp hạng…</li>';
        return;
      }
      if (!state.top.length) {
        listEl.innerHTML = '<li class="lb-state">Chưa có dữ liệu bảng xếp hạng.</li>';
        return;
      }
      var me = profile();
      renderPodium3D(state.top, me);

      var MEDALS = { 1: { han: '状', title: 'Trạng nguyên' }, 2: { han: '榜', title: 'Bảng nhãn' }, 3: { han: '探', title: 'Thám hoa' } };
      var head = state.top.length >= 3 ? '<li class="lb-top3-head"><span class="han">金榜</span> · Bảng tổng sắp Top 10 Học Sĩ</li>' : '';
      listEl.innerHTML = head + state.top.map(function (p) {
        var mine = me && me.name && p.name && me.name.trim().toLowerCase() === p.name.trim().toLowerCase();
        var medal = MEDALS[p.rank];
        var badge = medal
          ? '<span class="lb-rank lb-medal lb-medal-' + p.rank + '" role="img" aria-label="Hạng ' + p.rank + '" title="Hạng ' + p.rank + ' · ' + medal.title + '">' + medal.han + '</span>'
          : '<span class="lb-rank">' + p.rank + '</span>';
        var titleTag = medal ? ' <span class="lb-title lb-title-' + p.rank + '">' + medal.title + '</span>' : '';
        return '<li class="lb-row lb-top' + p.rank + (mine ? ' is-me' : '') + '">' +
          badge +
          '<span class="lb-name">' + esc(p.name) + titleTag + (mine ? ' <span class="lb-you">Bạn</span>' : '') + '</span>' +
          '<span class="lb-points">' + p.points + ' <small>điểm</small></span></li>';
      }).join('');
    }

    function rankText(me) {
      if (!me || !me.rank) return 'Đang tính…';
      if (me.rank <= 10) return 'Hạng #' + me.rank;
      return '#' + me.rank + ' · Ngoài Top 10';
    }

    function gapText() {
      var me = state.me, top = state.top;
      if (!me || !me.rank || !top || !top.length) return '';
      if (me.rank === 1) return 'Bạn đang dẫn đầu bảng xếp hạng — giữ vững ngôi Trạng nguyên nhé!';
      if (me.rank <= 10) {
        var above = top[me.rank - 2];
        if (above && above.points > me.points) return 'Kém hạng ' + (me.rank - 1) + ' đúng ' + (above.points - me.points) + ' điểm. Tập viết từ mới và làm bài để bứt phá nhé!';
        return '';
      }
      var tenth = top[top.length - 1];
      if (tenth && tenth.points >= me.points) return 'Cần thêm ' + (tenth.points - me.points + 1) + ' điểm nữa để vào Top 10.';
      return '';
    }

    function renderMe() {
      if (!meEl) return;
      var p = profile();
      if (!p) {
        meEl.innerHTML =
          '<h2>Thứ hạng của bạn</h2>' +
          '<p class="lb-me-note">Bạn chưa ghi danh. Nhập tên ngay để nhận <strong>+20 điểm</strong> chào mừng và leo bảng vàng! (Hoặc có thể bấm vào nút <strong>[Nhập tên +20đ]</strong> ở góc trên cùng)</p>' +
          '<form class="lb-join" id="lbJoinForm" novalidate>' +
            '<label for="lbName">Tên hiển thị của bạn</label>' +
            '<div class="lb-join-row">' +
              '<input id="lbName" type="text" maxlength="40" autocomplete="name" placeholder="Ví dụ: Nguyễn Văn A">' +
              '<button class="pw-go lb-join-btn" id="lbJoinBtn" type="submit" disabled>Tham gia (+20đ)</button>' +
            '</div>' +
            '<p class="lb-join-preview" id="lbPreview" hidden>Tên sẽ hiển thị trên bảng: <strong></strong></p>' +
            '<p class="lb-err" id="lbErr" hidden></p>' +
            '<p class="lb-me-note lb-join-note">Người mới được tặng 20 điểm chào mừng. Điểm cộng khi hoàn thành luyện tập (tối đa 30đ), trắc nghiệm bài khóa (30đ), trò chơi (20đ), sách bài tập (cộng đúng số câu đúng, chỉ lần đầu) và tập viết chữ Hán chuẩn nét (+1 đến +3đ mỗi từ).</p>' +
          '</form>';
        wireJoinForm();
        return;
      }
      var me = state.me;
      var gap = gapText();
      meEl.innerHTML =
        '<div class="lb-me-head-row">' +
          '<h2>Thứ hạng của bạn</h2>' +
        '</div>' +
        '<div class="lb-me-row">' +
          '<span class="lb-me-name">' + esc(state.me && state.me.name ? state.me.name : p.name) + '</span>' +
          '<span class="lb-me-points">' + (me && typeof me.points === 'number' ? me.points : '…') + ' điểm</span>' +
          '<span class="lb-me-rank">' + rankText(me) + '</span>' +
        '</div>' +
        (gap ? '<p class="lb-me-gap">' + esc(gap) + '</p>' : '') +
        '<p class="lb-me-note">Mọi hoạt động đều được cộng điểm tự động: bài luyện tập và trắc nghiệm tối đa 30 điểm/bài, mỗi ván game tối đa 20 điểm, sách bài tập cộng đúng số câu đúng, tập viết chữ Hán ít nét sai cộng thêm 1 đến 3 điểm/từ. Làm càng nhiều loại bài, điểm càng tăng nhanh.</p>';

    }

    function wireJoinForm() {
      var form = document.getElementById('lbJoinForm');
      if (!form) return;
      var input = document.getElementById('lbName');
      var btn = document.getElementById('lbJoinBtn');
      var preview = document.getElementById('lbPreview');
      var err = document.getElementById('lbErr');
      function sync() {
        var name = cleanName(input.value);
        btn.disabled = name.length < 2;
        if (name) {
          preview.hidden = false;
          preview.querySelector('strong').textContent = name;
        } else preview.hidden = true;
      }
      input.addEventListener('input', sync);
      sync();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var name = cleanName(input.value);
        if (name.length < 2) return;
        btn.disabled = true;
        btn.textContent = 'Đang tham gia…';
        err.hidden = true;
        joinUser(name, function (error, r) {
          state.me = r;
          renderMe();
          renderTop();
          refresh();
        });
      });
    }

    function refresh() {
      api('/api/leaderboard').then(function (r) {
        state.top = r.players || r.top || [];
        try { localStorage.setItem(CACHE_TOP, JSON.stringify(state.top)); } catch (e) {}
        renderTop();
        if (profile() && state.me) renderMe();
      }).catch(function () {
        state.top = window.LB.localTop();
        renderTop();
        if (profile()) {
          state.me = window.LB.localMe();
          renderMe();
        }
      });
      var p = profile();
      if (p) {
        api('/api/me?id=' + encodeURIComponent(p.id)).then(function (r) {
          if (r && r.id && r.name) {
            saveProfile({ id: r.id, name: r.name });
            syncNameInTopCache(r.id, r.name);
          }
          state.me = r;
          setCachedMe(r);
          renderMe();
          renderUserSlots();
        }).catch(function (err) {
          if (err && err.message === 'http 404') {
            saveProfile(null);
            setCachedMe(null);
            state.me = null;
            renderMe();
            renderUserSlots();
            return;
          }
          if (!state.me) {
            state.me = window.LB.localMe();
            setCachedMe(state.me);
            renderMe();
          }
        });
      }
    }

    // Render ngay từ cache (0ms)
    renderMe();
    renderTop();
    // Sau đó refresh ngầm từ server
    refresh();

    document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
    setInterval(function () { if (!document.hidden) refresh(); }, 45000);

    window.addEventListener('hoc-hsk:user-updated', function (e) {
      if (e.detail) {
        var oldName = state.me && state.me.name;
        state.me = e.detail;
        if (e.detail.name && oldName && Array.isArray(state.top)) {
          for (var i = 0; i < state.top.length; i++) {
            if (state.top[i] && state.top[i].name && state.top[i].name.trim().toLowerCase() === String(oldName).trim().toLowerCase()) {
              state.top[i].name = e.detail.name;
            }
          }
        }
      }
      renderMe();
      renderTop();
    });
  }

  /* Yêu cầu nhập tên trước khi bấm "Vào học →" hoặc khi mở trực tiếp trang khóa học nếu chưa có tên */
  function initEntryNameGate() {
    var pendingHref = '';
    var modal = null;
    var forced = false;

    function isCoursePage() {
      var p = (typeof window !== 'undefined' && window.location && window.location.pathname) ? window.location.pathname : '';
      return /\/(hsk1|hsk2|hsk3|hsk4-thuong|hsk4-ha)(\/|\.html|$)/i.test(p) || !!document.getElementById('vocabPanel');
    }

    function closeGate() {
      if (forced) return;
      if (modal) modal.hidden = true;
    }

    function openGate(href, lock) {
      pendingHref = href || '';
      forced = !!lock;
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'lbGateModal';
        modal.className = 'lb-gate-backdrop';
        modal.hidden = true;
        modal.innerHTML =
          '<div class="lb-gate-card" role="dialog" aria-modal="true" aria-labelledby="lbGateTitle">' +
            '<button type="button" class="lb-gate-close" id="lbGateClose" aria-label="Đóng">✕</button>' +
            '<div class="lb-gate-badge">✨ +20 điểm khởi đầu</div>' +
            '<h3 id="lbGateTitle" class="lb-gate-title">Nhập tên để bắt đầu học</h3>' +
            '<p class="lb-gate-sub">Tên của bạn dùng để lưu điểm luyện tập, đặt câu và xếp hạng cùng bạn bè.</p>' +
            '<form id="lbGateForm" class="lb-gate-form">' +
              '<input id="lbGateInput" class="lb-gate-input" type="text" maxlength="40" autocomplete="nickname" placeholder="Nhập tên của bạn (2–40 ký tự)…">' +
              '<p id="lbGateErr" class="lb-gate-err" hidden></p>' +
              '<button id="lbGateSubmit" class="lb-gate-btn" type="submit" disabled>Lưu tên &amp; Vào học →</button>' +
            '</form>' +
          '</div>';
        document.body.appendChild(modal);

        var closeBtn = document.getElementById('lbGateClose');
        var form = document.getElementById('lbGateForm');
        var input = document.getElementById('lbGateInput');
        var submitBtn = document.getElementById('lbGateSubmit');
        var errEl = document.getElementById('lbGateErr');

        closeBtn.addEventListener('click', closeGate);
        modal.addEventListener('click', function (ev) {
          if (ev.target === modal) closeGate();
        });
        document.addEventListener('keydown', function (ev) {
          if (ev.key === 'Escape' && modal && !modal.hidden) closeGate();
        });

        input.addEventListener('input', function () {
          var v = cleanName(input.value);
          submitBtn.disabled = v.length < 2;
          if (errEl) errEl.hidden = true;
        });

        form.addEventListener('submit', function (ev) {
          ev.preventDefault();
          var v = cleanName(input.value);
          if (v.length < 2) {
            if (errEl) { errEl.textContent = 'Tên cần ít nhất 2 ký tự.'; errEl.hidden = false; }
            input.focus();
            return;
          }
          submitBtn.disabled = true;
          submitBtn.textContent = 'Đang lưu…';
          joinUser(v, function () {
            if (pendingHref) {
              window.location.href = pendingHref;
            } else {
              forced = false;
              submitBtn.disabled = false;
              submitBtn.textContent = 'Lưu tên & Vào học →';
              if (modal) modal.hidden = true;
            }
          });
        });
      }

      var cb = document.getElementById('lbGateClose');
      if (cb) cb.hidden = forced;
      modal.hidden = false;
      var inp = document.getElementById('lbGateInput');
      var btn = document.getElementById('lbGateSubmit');
      if (btn) {
        btn.disabled = !inp || cleanName(inp.value).length < 2;
        btn.textContent = 'Lưu tên & Vào học →';
      }
      if (inp) setTimeout(function () { inp.focus(); }, 40);
    }

    if (!profile() && isCoursePage()) {
      openGate('', true);
    }

    document.addEventListener('click', function (e) {
      var link = e.target.closest ? e.target.closest('a.level-enter') : null;
      if (!link) return;
      if (profile()) return; // Đã nhập tên rồi → cho vào thẳng, không cản trở
      e.preventDefault();
      openGate(link.getAttribute('href') || link.href, false);
    });
  }

  /* Khởi chạy chung cho tất cả các trang */
  function initAll() {
    renderUserSlots();
    syncStreak();
    refreshMe();
    initHeaderGuidance();
    initEntryNameGate();
    initLeaderboardPage();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAll);
    else initAll();

    document.addEventListener('click', function () { closeAllUserPops(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAllUserPops();
    });

    window.addEventListener('storage', function (e) {
      if (e.key === KEY || e.key === CACHE_ME) {
        renderUserSlots();
      }
    });
    window.addEventListener('hy-streak-change', function () { syncStreak(); });
  }
})();
