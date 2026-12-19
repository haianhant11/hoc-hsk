/* ===== Chuỗi ngày học (streak): module riêng, dùng chung mọi trang =====
   Ngày tính theo lịch Asia/Ho_Chi_Minh. Một ngày được tính ngay khi người học tham gia
   bất kỳ hoạt động học tập nào: nghe bài khóa / nghe từ vựng / học từng từ / tập viết chữ Hán /
   xem thứ tự nét, làm câu trắc nghiệm bài khóa, luyện tập (Flashcard, Nghe chép, Điền từ),
   chơi trò chơi (Từ rơi, Cá chép, Pháo đài Pinyin, Thanh điệu, Karaoke), hoặc ôn tập SRS.
   Hỗ trợ khôi phục chuỗi tối đa 3 lần mỗi tháng dương lịch.
   Dữ liệu lưu trên trình duyệt (localStorage), đồng bộ giữa các tab qua sự kiện storage. */
(function () {
  'use strict';
  var KEY = 'hoc-hsk-streak-v1';
  var DAY = 86400000;
  var MAX_RECOVER_PER_MONTH = 3;
  var FLAME = '<svg class="streak-flame" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.4c.7 3.4-.9 5-2.1 6.7C9 10.4 8.6 11.4 8.6 12.6a3.4 3.4 0 0 0 6.8 0c0-1-.4-1.9-1-2.7 2 1.5 3.6 3.6 3.6 6.3a6 6 0 1 1-12 0c0-3.8 2.4-5.9 3.7-7.9.9-1.4 1.7-3.2 2.3-5.9z"/></svg>';
  var WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  var data = null;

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
  function monthKey(dayK) { return (dayK || todayKey()).slice(0, 7); }
  function dayMs(key) { var p = key.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function dayDiff(a, b) { return Math.round((dayMs(a) - dayMs(b)) / DAY); }
  function addDays(key, n) {
    var t = new Date(dayMs(key) + n * DAY);
    return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
  }
  function weekdayLabel(key) { return WD[new Date(dayMs(key)).getUTCDay()]; }
  function shortDate(key) { return (+key.slice(8)) + '/' + (+key.slice(5, 7)); }

  function blank() { return { v: 1, days: [], recovered: [], recoverUses: {}, progress: { date: '', srsWords: [] } }; }
  function load() {
    if (data) return data;
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && p.v === 1 && Array.isArray(p.days)) {
          data = p;
          if (!Array.isArray(data.recovered)) data.recovered = [];
          if (!data.recoverUses || typeof data.recoverUses !== 'object') data.recoverUses = {};
          if (!data.progress || !Array.isArray(data.progress.srsWords)) data.progress = { date: '', srsWords: [] };
          return data;
        }
      }
    } catch (e) {}
    data = blank();
    return data;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
  }
  function emitChange() {
    try { window.dispatchEvent(new CustomEvent('hy-streak-change')); } catch (e) {}
  }
  function daySet() {
    var s = {};
    load().days.forEach(function (d) { s[d] = 1; });
    return s;
  }
  function recoveredSet() {
    var s = {};
    load().recovered.forEach(function (d) { s[d] = 1; });
    return s;
  }
  function monthRecoveryUsed(mKey) {
    var d = load(), mk = mKey || monthKey();
    var arr = d.recoverUses && Array.isArray(d.recoverUses[mk]) ? d.recoverUses[mk] : [];
    return arr.length;
  }
  function monthRecoveryLeft(mKey) {
    return Math.max(0, MAX_RECOVER_PER_MONTH - monthRecoveryUsed(mKey));
  }

  function currentStreak() {
    var s = daySet(), t = todayKey(), anchor = null;
    if (s[t]) anchor = t;
    else if (s[addDays(t, -1)]) anchor = addDays(t, -1);
    if (!anchor) return 0;
    var n = 0, k = anchor;
    while (s[k]) { n++; k = addDays(k, -1); }
    return n;
  }
  function longest() {
    var days = load().days.slice().sort(), best = 0, run = 0, prev = null;
    days.forEach(function (d) {
      if (prev === d) return;
      run = (prev && addDays(prev, 1) === d) ? run + 1 : 1;
      if (run > best) best = run;
      prev = d;
    });
    return best;
  }

  /* Tìm khoảng ngày bị gián đoạn gần nhất (tối đa 3 ngày, nằm trong 6 ngày gần đây)
     có thể khôi phục để nối lại chuỗi trước đó. */
  function recoveryInfo() {
    var t = todayKey(), s = daySet();
    var used = monthRecoveryUsed(monthKey(t));
    var left = Math.max(0, MAX_RECOVER_PER_MONTH - used);
    var cur = currentStreak();

    // Xác định ngày bắt đầu lùi để tìm khoảng trống ngay trước chuỗi hiện tại
    var cursor;
    if (s[t]) {
      cursor = t;
      while (s[cursor]) cursor = addDays(cursor, -1);
    } else if (s[addDays(t, -1)]) {
      cursor = addDays(t, -1);
      while (s[cursor]) cursor = addDays(cursor, -1);
    } else {
      cursor = addDays(t, -1);
    }

    // Gom tối đa MAX_RECOVER_PER_MONTH ngày bị bỏ lỡ liên tiếp (nằm trong 6 ngày gần nhất)
    var gap = [];
    var k = cursor;
    while (!s[k] && gap.length <= MAX_RECOVER_PER_MONTH && dayDiff(t, k) <= 6) {
      gap.push(k);
      k = addDays(k, -1);
    }

    // Chỉ khôi phục nếu có ít nhất 1 ngày bị bỏ lỡ, <= 3 ngày, và ngay trước đó có chuỗi thực sự
    if (gap.length < 1 || gap.length > MAX_RECOVER_PER_MONTH || !s[k]) {
      return {
        canRecover: false,
        hasGap: false,
        gap: [],
        needed: 0,
        used: used,
        left: left,
        max: MAX_RECOVER_PER_MONTH,
        restoredStreak: cur
      };
    }

    // Đếm chuỗi trước khoảng gián đoạn
    var prior = 0, pk = k;
    while (s[pk]) { prior++; pk = addDays(pk, -1); }
    gap.sort();
    var restored = cur + gap.length + prior;

    return {
      canRecover: gap.length <= left,
      hasGap: true,
      gap: gap,
      needed: gap.length,
      used: used,
      left: left,
      max: MAX_RECOVER_PER_MONTH,
      restoredStreak: restored
    };
  }

  function recoverStreak() {
    var info = recoveryInfo();
    if (!info.canRecover || !info.gap.length) {
      return { ok: false, reason: info.hasGap ? 'no-quota' : 'no-gap', info: info };
    }
    var d = load(), mk = monthKey(todayKey());
    if (!Array.isArray(d.recoverUses[mk])) d.recoverUses[mk] = [];
    info.gap.forEach(function (dayKey) {
      if (d.days.indexOf(dayKey) < 0) d.days.push(dayKey);
      if (d.recovered.indexOf(dayKey) < 0) d.recovered.push(dayKey);
      d.recoverUses[mk].push(dayKey);
    });
    save();
    paint(true);
    emitChange();
    var st = state();
    toast('Đã khôi phục chuỗi! Chuỗi hiện tại: ' + st.count + ' ngày.');
    return { ok: true, recovered: info.gap.slice(), count: st.count, left: st.recovery.left };
  }

  function state() {
    var t = todayKey(), s = daySet(), r = recoveredSet(), last7 = [];
    for (var i = 6; i >= 0; i--) {
      var k = addDays(t, -i);
      last7.push({ key: k, label: weekdayLabel(k), done: !!s[k], recovered: !!r[k], today: i === 0 });
    }
    return {
      count: currentStreak(),
      longest: longest(),
      todayDone: !!s[t],
      today: t,
      last7: last7,
      recovery: recoveryInfo()
    };
  }

  /* Đánh dấu hôm nay đã học đủ điều kiện. Trả về true nếu hôm nay mới được tính lần đầu. */
  function qualify() {
    var d = load(), t = todayKey();
    if (d.days.indexOf(t) >= 0) return false;
    d.days.push(t);
    save();
    paint(true);
    emitChange();
    toast('Bạn đã giữ lửa hôm nay!');
    return true;
  }
  function progressToday() {
    var d = load(), t = todayKey();
    if (d.progress.date !== t) d.progress = { date: t, srsWords: [] };
    return d.progress;
  }
  function noteSrsWord(id) {
    if (!id) return;
    var p = progressToday();
    if (p.srsWords.indexOf(id) < 0) {
      p.srsWords.push(id);
      save();
    }
    qualify();
  }
  function noteSrsQueueCleared(n) { if (n >= 1) qualify(); }
  function notePractice(answered) { if (answered === undefined || answered >= 1) qualify(); }
  function noteGame(correctDistinct) { if (correctDistinct === undefined || correctDistinct >= 1) qualify(); }
  function noteStudy() { qualify(); }

  /* ---------- Widget + popover + toast ---------- */
  function statusText(st) {
    if (st.todayDone) return 'Hôm nay bạn đã giữ lửa rồi.';
    if (st.count > 0) return 'Học hôm nay để giữ chuỗi.';
    if (st.recovery && st.recovery.hasGap) return 'Chuỗi vừa bị gián đoạn — bạn có thể khôi phục bên dưới.';
    return 'Học hôm nay để bắt đầu chuỗi mới.';
  }
  function recoveryHTML(st) {
    var rec = st.recovery;
    if (!rec) return '';
    var quotaTxt = 'Còn <strong>' + rec.left + '/' + rec.max + '</strong> lượt tháng này';
    if (rec.hasGap && rec.canRecover) {
      var dateList = rec.gap.map(shortDate).join(', ');
      var desc = rec.needed === 1
        ? ('Bỏ lỡ ngày <strong>' + dateList + '</strong> — khôi phục để nối lại chuỗi thành <strong>' + rec.restoredStreak + ' ngày</strong>.')
        : ('Bỏ lỡ ' + rec.needed + ' ngày (<strong>' + dateList + '</strong>) — dùng ' + rec.needed + ' lượt để nối lại chuỗi thành <strong>' + rec.restoredStreak + ' ngày</strong>.');
      return '<div class="streak-recover">' +
        '<div class="streak-recover-head"><span>Khôi phục chuỗi</span><span class="streak-recover-quota">' + quotaTxt + '</span></div>' +
        '<p class="streak-recover-desc">' + desc + '</p>' +
        '<button type="button" class="streak-recover-btn" data-streak-recover>Khôi phục chuỗi (dùng ' + rec.needed + ' lượt)</button>' +
      '</div>';
    }
    if (rec.hasGap && !rec.canRecover) {
      var dateList2 = rec.gap.map(shortDate).join(', ');
      return '<div class="streak-recover is-exhausted">' +
        '<div class="streak-recover-head"><span>Khôi phục chuỗi</span><span class="streak-recover-quota">' + quotaTxt + '</span></div>' +
        '<p class="streak-recover-desc">Bỏ lỡ ' + rec.needed + ' ngày (' + dateList2 + '), cần ' + rec.needed + ' lượt nhưng tháng này bạn không đủ lượt khôi phục.</p>' +
      '</div>';
    }
    return '<div class="streak-recover-foot">Khôi phục chuỗi: ' + quotaTxt + '</div>';
  }
  function popHTML(st) {
    var cells = st.last7.map(function (d) {
      var cls = 'streak-day' + (d.done ? ' done' : '') + (d.recovered ? ' recovered' : '') + (d.today ? ' today' : '');
      var title = d.recovered ? ' title="Ngày đã khôi phục"' : '';
      return '<div class="' + cls + '"' + title + '><span class="streak-day-wd">' + d.label + '</span><span class="streak-day-dot"></span><span class="streak-day-d">' + (+d.key.slice(8)) + '</span></div>';
    }).join('');
    return '<h3 class="streak-pop-title">Chuỗi ' + st.count + ' ngày</h3>' +
      '<p class="streak-pop-status">' + statusText(st) + '</p>' +
      '<div class="streak-week">' + cells + '</div>' +
      '<p class="streak-pop-record">Kỷ lục chuỗi dài nhất: <strong>' + st.longest + ' ngày</strong></p>' +
      recoveryHTML(st);
  }
  function buildWidget(slot) {
    slot.innerHTML = '<button class="streak-btn" type="button" data-streak-btn aria-haspopup="dialog" aria-expanded="false" aria-label="Chuỗi ngày học">' + FLAME + '<span class="streak-num">0</span></button>' +
      '<div class="streak-pop" role="dialog" aria-label="Chi tiết chuỗi ngày học" hidden></div>';
    var btn = slot.querySelector('[data-streak-btn]');
    var pop = slot.querySelector('.streak-pop');
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      paint(false);
      var open = !pop.hidden;
      closeAllPops();
      if (!open) {
        pop.innerHTML = popHTML(state());
        pop.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
      }
    });
    pop.addEventListener('click', function (e) {
      e.stopPropagation();
      var rBtn = e.target.closest ? e.target.closest('[data-streak-recover]') : null;
      if (rBtn) recoverStreak();
    });
  }
  function closeAllPops() {
    var pops = document.querySelectorAll('.streak-pop');
    for (var i = 0; i < pops.length; i++) pops[i].hidden = true;
    var btns = document.querySelectorAll('[data-streak-btn]');
    for (var j = 0; j < btns.length; j++) btns[j].setAttribute('aria-expanded', 'false');
  }
  function paint(justDone) {
    if (typeof document === 'undefined') return;
    var st = state();
    var slots = document.querySelectorAll('[data-streak-slot]');
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      if (!slot.querySelector('[data-streak-btn]')) buildWidget(slot);
      var btn = slot.querySelector('[data-streak-btn]');
      btn.classList.toggle('is-done', st.todayDone);
      btn.classList.toggle('is-pending', !st.todayDone && st.count > 0);
      btn.classList.toggle('is-none', !st.todayDone && st.count === 0);
      btn.querySelector('.streak-num').textContent = st.count;
      btn.setAttribute('aria-label', 'Chuỗi ngày học: ' + st.count + ' ngày' + (st.todayDone ? ', hôm nay đã giữ lửa' : ''));
      if (justDone) {
        btn.classList.remove('just-done');
        void btn.offsetWidth;
        btn.classList.add('just-done');
        setTimeout(function (b) { return function () { b.classList.remove('just-done'); }; }(btn), 1800);
      }
      var pop = slot.querySelector('.streak-pop');
      if (pop && !pop.hidden) pop.innerHTML = popHTML(st);
    }
  }
  function toast(msg) {
    if (typeof document === 'undefined' || !document.body) return;
    var old = document.querySelector('.streak-toast');
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'streak-toast';
    el.setAttribute('role', 'status');
    el.textContent = msg || 'Bạn đã giữ lửa hôm nay!';
    document.body.appendChild(el);
    setTimeout(function () { el.classList.add('show'); }, 20);
    setTimeout(function () {
      el.classList.remove('show');
      setTimeout(function () { el.remove(); }, 350);
    }, 3400);
  }

  window.Streak = {
    state: state, todayKey: todayKey, qualify: qualify,
    recover: recoverStreak, recoveryInfo: recoveryInfo,
    noteSrsWord: noteSrsWord, noteSrsQueueCleared: noteSrsQueueCleared,
    notePractice: notePractice, noteGame: noteGame, noteStudy: noteStudy, paint: paint,
    exportData: function () {
      var d = load();
      return {
        days: d.days.slice(),
        recovered: d.recovered.slice(),
        recoverUses: JSON.parse(JSON.stringify(d.recoverUses || {}))
      };
    },
    importData: function (payload) {
      var days = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.days) ? payload.days : null);
      if (!days) return;
      var d = load(), have = daySet(), changed = false;
      days.forEach(function (k) {
        if (typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && !have[k]) { d.days.push(k); have[k] = 1; changed = true; }
      });
      if (payload && !Array.isArray(payload)) {
        if (Array.isArray(payload.recovered)) {
          payload.recovered.forEach(function (k) {
            if (typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && d.recovered.indexOf(k) < 0) { d.recovered.push(k); changed = true; }
          });
        }
        if (payload.recoverUses && typeof payload.recoverUses === 'object') {
          Object.keys(payload.recoverUses).forEach(function (mk) {
            if (!/^\d{4}-\d{2}$/.test(mk) || !Array.isArray(payload.recoverUses[mk])) return;
            if (!Array.isArray(d.recoverUses[mk])) d.recoverUses[mk] = [];
            payload.recoverUses[mk].forEach(function (k) {
              if (typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && d.recoverUses[mk].indexOf(k) < 0) {
                d.recoverUses[mk].push(k);
                changed = true;
              }
            });
          });
        }
      }
      if (changed) { save(); paint(false); emitChange(); }
    }
  };

  load();
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { paint(false); });
    else paint(false);
    document.addEventListener('click', function () { closeAllPops(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var openBtn = document.querySelector('[data-streak-btn][aria-expanded="true"]');
        closeAllPops();
        if (openBtn) openBtn.focus();
      }
    });
    /* Đồng bộ giữa các tab: tab khác học đủ điều kiện -> tab này cập nhật ngay */
    window.addEventListener('storage', function (e) {
      if (e.key === KEY) { data = null; load(); paint(false); }
    });
    /* Qua nửa đêm: tính lại trạng thái khi người dùng quay lại tab (không dùng timer chạy mãi) */
    window.addEventListener('focus', function () { paint(false); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) paint(false); });
  }
})();
