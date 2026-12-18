/* ===== HSK iBT Mock Exam Engine (Dynamic, Schema-driven) =====
   Đọc danh mục đề từ data/exams/index.json và nạp đề động theo exam_meta.id.
   Hỗ trợ chuẩn HSK 3.0 (Đọc hiểu 1-32, Viết 33-38, Nghe hiểu 39-70 active hoặc pending_audio).
   Lưu bài làm tự động vào localStorage theo từng exam_meta.id. */
(function () {
  'use strict';

  var MANIFEST_URL = 'data/exams/index.json';
  var STORE_PREFIX = 'hoc-hsk-exam-v1:';

  var manifest = null;
  var activeCourseId = null;
  var activeExam = null;      // Loaded JSON object
  var activeExamMeta = null;  // Manifest entry
  var state = null;           // Runtime exam state
  var timerHandle = 0;

  var rootEl = null;
  var hubEl = null;

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function countCJK(str) {
    var m = String(str || '').match(/[\u3400-\u9FFF\uF900-\uFAFF]/g);
    return m ? m.length : 0;
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function fmtDurationVi(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    if (m <= 0) return s + ' giây';
    return m + ' phút ' + (s < 10 ? '0' : '') + s + ' giây';
  }
  function candidateName() {
    try {
      var p = JSON.parse(localStorage.getItem((window.LB && window.LB.KEY) || 'hoc-hsk-lb-v1') || 'null');
      if (p && p.name) return String(p.name).trim();
    } catch (e) {}
    return 'Thí sinh tự do';
  }
  function resolveImgPath(p) {
    if (!p) return '';
    if (/^https?:\/\//i.test(p)) return p;
    return p.replace(/^\/+/, '');
  }

  /* ---------- Persistence ---------- */
  function loadSaved(examId) {
    try {
      var raw = localStorage.getItem(STORE_PREFIX + examId);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function saveCurrent() {
    if (!activeExam || !state) return;
    try {
      localStorage.setItem(STORE_PREFIX + activeExam.exam_meta.id, JSON.stringify({
        phase: state.phase,
        activeSection: state.activeSection,
        answers: state.answers,
        flags: state.flags,
        remaining: state.remaining,
        elapsedSec: state.elapsedSec,
        submittedAt: state.submittedAt || null,
        summary: state.summary || null,
        updatedAt: Date.now()
      }));
    } catch (e) {}
  }
  function clearSaved(examId) {
    try { localStorage.removeItem(STORE_PREFIX + examId); } catch (e) {}
  }

  /* ---------- Data Helpers (Schema-driven) ---------- */
  function getOverview(exam) {
    return (exam && exam.exam_meta && Array.isArray(exam.exam_meta.sections_overview))
      ? exam.exam_meta.sections_overview.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); })
      : [];
  }
  function isSectionActive(exam, secId) {
    var ov = getOverview(exam).find(function (s) { return s.id === secId; });
    var secObj = exam && exam.sections && exam.sections[secId];
    if (ov && ov.status && ov.status !== 'active') return false;
    if (secObj && secObj.status && secObj.status !== 'active') return false;
    return !!secObj;
  }

  /* Flatten all scorable (auto-graded MCQ) questions across active sections (reading + active listening) */
  function collectAutoQuestions(exam) {
    var list = [];
    if (!exam || !exam.sections) return list;

    // Reading
    if (isSectionActive(exam, 'reading')) {
      var r = exam.sections.reading;
      (r.parts || []).forEach(function (part) {
        (part.groups || []).forEach(function (g) {
          (g.questions || []).forEach(function (q) {
            list.push({
              number: q.number,
              section: 'reading',
              part: part.part_number,
              answer: q.answer,
              explanation_vi: q.explanation_vi || '',
              explanation_zh: q.explanation_zh || '',
              source_lessons: q.source_lessons || []
            });
          });
          (g.passages || []).forEach(function (p) {
            (p.questions || []).forEach(function (q) {
              list.push({
                number: q.number,
                section: 'reading',
                part: part.part_number,
                answer: q.answer,
                explanation_vi: q.explanation_vi || '',
                explanation_zh: q.explanation_zh || '',
                source_lessons: q.source_lessons || p.source_lessons || []
              });
            });
          });
        });
        (part.passages || []).forEach(function (p) {
          (p.questions || []).forEach(function (q) {
            list.push({
              number: q.number,
              section: 'reading',
              part: part.part_number,
              answer: q.answer,
              explanation_vi: q.explanation_vi || '',
              explanation_zh: q.explanation_zh || '',
              source_lessons: q.source_lessons || p.source_lessons || []
            });
          });
        });
      });
    }

    // Listening (future-proof: automatically included when status === 'active')
    if (isSectionActive(exam, 'listening')) {
      var li = exam.sections.listening;
      (li.parts || []).forEach(function (part) {
        (part.questions || []).forEach(function (q) {
          list.push({
            number: q.number,
            section: 'listening',
            part: part.part_number,
            answer: q.answer,
            explanation_vi: q.explanation_vi || '',
            explanation_zh: q.explanation_zh || '',
            source_lessons: q.source_lessons || []
          });
        });
      });
    }

    list.sort(function (a, b) { return a.number - b.number; });
    return list;
  }

  function collectWritingQuestions(exam) {
    var list = [];
    if (!exam || !isSectionActive(exam, 'writing')) return list;
    var w = exam.sections.writing;
    (w.parts || []).forEach(function (part) {
      (part.questions || []).forEach(function (q) {
        list.push({ number: q.number, section: 'writing', part: part.part_number, data: q });
      });
    });
    list.sort(function (a, b) { return a.number - b.number; });
    return list;
  }

  function countAnswered(exam, answers) {
    var autoQs = collectAutoQuestions(exam);
    var writeQs = collectWritingQuestions(exam);
    var doneAuto = 0, doneWrite = 0;
    autoQs.forEach(function (q) { if (answers[q.number]) doneAuto++; });
    writeQs.forEach(function (q) { if (answers[q.number] && String(answers[q.number]).trim()) doneWrite++; });
    return {
      doneAuto: doneAuto,
      totalAuto: autoQs.length,
      doneWrite: doneWrite,
      totalWrite: writeQs.length,
      doneAll: doneAuto + doneWrite,
      totalAll: autoQs.length + writeQs.length
    };
  }

  /* ---------- Timer ---------- */
  function stopTimer() {
    if (timerHandle) { clearInterval(timerHandle); timerHandle = 0; }
  }
  function startTimer() {
    stopTimer();
    if (!state || state.phase !== 'taking' || state.paused) return;
    timerHandle = setInterval(function () {
      if (!state || state.phase !== 'taking' || state.paused) return;
      var secId = state.activeSection;
      if (!isSectionActive(activeExam, secId)) return;
      state.elapsedSec = (state.elapsedSec || 0) + 1;
      if (typeof state.remaining[secId] === 'number' && state.remaining[secId] > 0) {
        state.remaining[secId]--;
        updateTimerDOM();
        if (state.remaining[secId] % 15 === 0) saveCurrent();
        if (state.remaining[secId] === 0) {
          saveCurrent();
          onSectionTimeUp(secId);
        }
      }
    }, 1000);
  }
  function updateTimerDOM() {
    var el = $('#ibtTimerVal');
    var box = $('#ibtTimerBox');
    if (!el || !state) return;
    var secId = state.activeSection;
    if (!isSectionActive(activeExam, secId)) {
      el.textContent = '--:--';
      if (box) box.classList.remove('is-warn');
      return;
    }
    var rem = state.remaining[secId] || 0;
    el.textContent = fmtTime(rem);
    if (box) box.classList.toggle('is-warn', rem > 0 && rem <= 300);
  }
  function onSectionTimeUp(secId) {
    // Nếu hết giờ phần Đọc và còn thời gian phần Viết -> chuyển sang phần Viết; ngược lại tự nộp bài
    var ov = getOverview(activeExam).filter(function (s) { return isSectionActive(activeExam, s.id); });
    var nextSec = ov.find(function (s) { return s.id !== secId && (state.remaining[s.id] || 0) > 0; });
    if (nextSec) {
      state.activeSection = nextSec.id;
      saveCurrent();
      renderExamView();
      showToast('Hết giờ phần vừa rồi — đã chuyển sang ' + nextSec.name_zh + ' (' + nextSec.name_vi + ').');
    } else {
      submitExam(true);
      showToast('Đã hết thời gian làm bài — hệ thống tự động nộp bài.');
    }
  }
  function showToast(msg) {
    var old = $('.ibt-toast');
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'ibt-toast';
    el.setAttribute('role', 'status');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { el.classList.add('show'); }, 20);
    setTimeout(function () {
      el.classList.remove('show');
      setTimeout(function () { el.remove(); }, 300);
    }, 3600);
  }

  /* ---------- Routing ---------- */
  function setQuery(params, replace) {
    var url = new URL(location.href);
    url.searchParams.delete('course');
    url.searchParams.delete('exam');
    if (params.course) url.searchParams.set('course', params.course);
    if (params.exam) url.searchParams.set('exam', params.exam);
    var next = url.pathname + (url.search || '');
    if (replace) history.replaceState(null, '', next);
    else history.pushState(null, '', next);
  }

  function showHubView() {
    stopTimer();
    activeCourseId = null;
    activeExam = null;
    activeExamMeta = null;
    state = null;
    document.body.classList.remove('exam-focus-mode');
    if (hubEl) hubEl.hidden = false;
    if (rootEl) { rootEl.hidden = true; rootEl.innerHTML = ''; }
    window.scrollTo({ top: 0 });
  }

  function openCourseList(courseId, pushUrl) {
    stopTimer();
    activeExam = null;
    activeExamMeta = null;
    state = null;
    activeCourseId = courseId;
    document.body.classList.remove('exam-focus-mode');
    if (pushUrl) setQuery({ course: courseId }, false);
    ensureManifest(function (m) {
      var course = m && m.courses && m.courses[courseId];
      if (!course) { showHubView(); return; }
      renderCourseList(course);
    });
  }

  function openExamById(examId, pushUrl) {
    stopTimer();
    ensureManifest(function (m) {
      var found = null, courseId = null;
      if (m && m.courses) {
        Object.keys(m.courses).forEach(function (cid) {
          var list = m.courses[cid].exams || [];
          list.forEach(function (ex) {
            if (ex.id === examId) { found = ex; courseId = cid; }
          });
        });
      }
      if (!found || found.status !== 'active' || !found.file) {
        if (courseId) openCourseList(courseId, false);
        else showHubView();
        return;
      }
      activeCourseId = courseId;
      activeExamMeta = found;
      if (pushUrl) setQuery({ course: courseId, exam: examId }, false);
      if (hubEl) hubEl.hidden = true;
      if (rootEl) {
        rootEl.hidden = false;
        rootEl.innerHTML = '<div class="ibt-loading">Đang tải đề thi…</div>';
      }
      fetch(found.file + '?v=20261218a')
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (json) {
          activeExam = json;
          initExamState(json);
          renderExamView();
          window.scrollTo({ top: 0 });
        })
        .catch(function (err) {
          if (rootEl) {
            rootEl.innerHTML = '<div class="ibt-error"><h3>Không tải được đề thi</h3><p>' + esc(err.message) + '</p><button class="level-enter" type="button" data-ibt-back-list>Quay lại danh sách đề</button></div>';
          }
        });
    });
  }

  function ensureManifest(cb) {
    if (manifest) { cb(manifest); return; }
    fetch(MANIFEST_URL + '?v=20261218a')
      .then(function (r) { return r.json(); })
      .then(function (j) { manifest = j; cb(manifest); })
      .catch(function () { cb(null); });
  }

  /* ---------- Render Course Exam List (5 đề) ---------- */
  function renderCourseList(course) {
    if (hubEl) hubEl.hidden = true;
    if (!rootEl) return;
    rootEl.hidden = false;
    var activeCnt = (course.exams || []).filter(function (e) { return e.status === 'active'; }).length;
    var totalCnt = (course.exams || []).length;

    var cards = (course.exams || []).map(function (ex) {
      var isReady = ex.status === 'active';
      var saved = isReady ? loadSaved(ex.id) : null;
      var statusPill = isReady
        ? '<span class="ibt-pill is-ready">Sẵn sàng</span>'
        : '<span class="ibt-pill is-soon">Sắp ra mắt</span>';
      var progressNote = '';
      var btnLabel = isReady ? 'Vào phòng thi' : 'Chưa mở';
      if (saved && saved.phase === 'review' && saved.summary) {
        progressNote = '<div class="ibt-ex-saved is-done">Lần gần nhất: Đọc hiểu <strong>' + saved.summary.correct + '/' + saved.summary.total + '</strong> (' + saved.summary.pct + '%) · Viết ' + saved.summary.writeDone + '/' + saved.summary.writeTotal + '</div>';
        btnLabel = 'Xem lại / Thi lại';
      } else if (saved && saved.phase === 'taking') {
        var ansCount = Object.keys(saved.answers || {}).filter(function (k) { return String(saved.answers[k] || '').trim(); }).length;
        progressNote = '<div class="ibt-ex-saved">Đang làm dở · Đã trả lời <strong>' + ansCount + '/' + (ex.active_questions || 38) + '</strong> câu</div>';
        btnLabel = 'Tiếp tục làm bài';
      }

      return '<article class="ibt-exam-card' + (isReady ? '' : ' is-soon') + '">' +
        '<div class="ibt-exam-card-top">' +
          '<span class="ibt-exam-ord">' + esc(ex.label || ('Đề ' + ex.order)) + ' · HSK ' + esc(course.hsk_version || '3.0') + '</span>' +
          statusPill +
        '</div>' +
        '<h3 class="ibt-exam-title">' + esc(ex.title_vi) + '</h3>' +
        '<p class="ibt-exam-zh">' + esc(ex.title_zh) + '</p>' +
        '<div class="ibt-exam-meta">' +
          '<span>' + (isReady ? (ex.active_questions + '/' + ex.total_questions + ' câu sẵn sàng') : (ex.total_questions + ' câu · Chuẩn HSK 3.0')) + '</span>' +
          '<span>·</span>' +
          '<span>' + (isReady ? (ex.active_duration_minutes + ' phút') : 'Đang biên soạn') + '</span>' +
        '</div>' +
        progressNote +
        (isReady
          ? '<button class="level-enter ibt-enter-btn" type="button" data-ibt-open-exam="' + esc(ex.id) + '">' + btnLabel + '</button>'
          : '<button class="level-enter ibt-enter-btn" type="button" disabled>Chưa mở</button>') +
      '</article>';
    }).join('');

    rootEl.innerHTML =
      '<div class="ibt-list-view">' +
        '<div class="ibt-list-head">' +
          '<button class="ibt-back-link" type="button" data-ibt-back-hub>← Tất cả các kỳ thi</button>' +
          '<div class="ibt-list-title-row">' +
            '<div>' +
              '<h1>' + esc(course.title_vi) + '</h1>' +
              '<p class="exam-sub">' + esc(course.subtitle_vi) + '</p>' +
            '</div>' +
            '<span class="exam-pc-tag">Đã mở ' + activeCnt + '/' + totalCnt + ' đề</span>' +
          '</div>' +
        '</div>' +
        '<div class="ibt-exam-grid">' + cards + '</div>' +
      '</div>';
    window.scrollTo({ top: 0 });
  }

  /* ---------- Exam State Init ---------- */
  function freshRemaining(exam) {
    var rem = {};
    getOverview(exam).forEach(function (s) {
      rem[s.id] = (s.duration_minutes || 0) * 60;
    });
    return rem;
  }

  function initExamState(exam) {
    var saved = loadSaved(exam.exam_meta.id);
    var firstActive = (getOverview(exam).find(function (s) { return isSectionActive(exam, s.id); }) || { id: 'reading' }).id;
    if (saved && (saved.phase === 'taking' || saved.phase === 'review')) {
      state = {
        phase: saved.phase === 'review' ? 'review' : 'intro',
        hasDraft: saved.phase === 'taking',
        activeSection: saved.activeSection || firstActive,
        answers: saved.answers || {},
        flags: saved.flags || {},
        remaining: Object.assign(freshRemaining(exam), saved.remaining || {}),
        elapsedSec: saved.elapsedSec || 0,
        submittedAt: saved.submittedAt || null,
        summary: saved.summary || null,
        paused: false,
        reviewFilter: 'all',
        showPinyin: {},
        showPromptVi: {},
        showWordBankPy: false
      };
    } else {
      state = {
        phase: 'intro',
        hasDraft: false,
        activeSection: firstActive,
        answers: {},
        flags: {},
        remaining: freshRemaining(exam),
        elapsedSec: 0,
        submittedAt: null,
        summary: null,
        paused: false,
        reviewFilter: 'all',
        showPinyin: {},
        showPromptVi: {},
        showWordBankPy: false
      };
    }
  }

  function resetExamAndStart() {
    if (!activeExam) return;
    clearSaved(activeExam.exam_meta.id);
    var firstActive = (getOverview(activeExam).find(function (s) { return isSectionActive(activeExam, s.id); }) || { id: 'reading' }).id;
    state = {
      phase: 'taking',
      hasDraft: false,
      activeSection: firstActive,
      answers: {},
      flags: {},
      remaining: freshRemaining(activeExam),
      elapsedSec: 0,
      submittedAt: null,
      summary: null,
      paused: false,
      reviewFilter: 'all',
      showPinyin: {},
      showPromptVi: {},
      showWordBankPy: false
    };
    saveCurrent();
    renderExamView();
    startTimer();
    window.scrollTo({ top: 0 });
  }

  function beginOrResumeExam() {
    if (!state) return;
    state.phase = 'taking';
    state.paused = false;
    saveCurrent();
    renderExamView();
    startTimer();
    window.scrollTo({ top: 0 });
  }

  /* ---------- Render Exam View (Intro / Taking / Review) ---------- */
  function renderExamView() {
    if (!activeExam || !state || !rootEl) return;
    if (state.phase === 'intro') {
      document.body.classList.remove('exam-focus-mode');
      stopTimer();
      renderIntroScreen();
      return;
    }
    document.body.classList.add('exam-focus-mode');
    if (state.phase === 'taking') startTimer();
    else stopTimer();
    renderRoomScreen();
  }

  function renderIntroScreen() {
    var meta = activeExam.exam_meta;
    var ov = getOverview(activeExam);
    var rows = ov.map(function (s) {
      var active = isSectionActive(activeExam, s.id);
      return '<tr>' +
        '<td><strong>' + esc(s.name_zh) + '</strong><span class="ibt-tbl-sub">' + esc(s.name_vi) + '</span></td>' +
        '<td>Câu ' + s.question_range[0] + '–' + s.question_range[1] + '</td>' +
        '<td>' + s.question_count + ' câu</td>' +
        '<td>' + s.duration_minutes + ' phút</td>' +
        '<td>' + (active ? '<span class="ibt-pill is-ready">Sẵn sàng</span>' : '<span class="ibt-pill is-pending">Chờ cập nhật audio</span>') + '</td>' +
      '</tr>';
    }).join('');

    var draftHtml = '';
    if (state.hasDraft) {
      var c = countAnswered(activeExam, state.answers);
      draftHtml = '<div class="ibt-intro-draft">Bạn đang có bài làm dở (<strong>' + c.doneAll + '/' + c.totalAll + '</strong> câu đã trả lời). Bạn có thể làm tiếp hoặc bắt đầu lại từ đầu.</div>';
    }

    rootEl.innerHTML =
      '<div class="ibt-intro">' +
        '<button class="ibt-back-link" type="button" data-ibt-back-list>← Quay lại danh sách đề</button>' +
        '<div class="ibt-intro-card">' +
          '<div class="ibt-intro-top">' +
            '<span class="ibt-pill is-ready">HSK ' + esc(meta.hsk_version) + ' · Phòng thi máy tính iBT</span>' +
            '<span class="ibt-intro-cand">Thí sinh: <strong>' + esc(candidateName()) + '</strong></span>' +
          '</div>' +
          '<h1 class="ibt-intro-zh">' + esc(meta.title) + '</h1>' +
          '<p class="ibt-intro-vi">' + esc(meta.title_vi) + '</p>' +
          '<div class="ibt-intro-stats">' +
            '<div class="ibt-istat"><strong>' + meta.active_questions + '/' + meta.total_questions + '</strong><span>Câu sẵn sàng</span></div>' +
            '<div class="ibt-istat"><strong>' + meta.active_duration_minutes + ' phút</strong><span>Thời gian làm bài</span></div>' +
            '<div class="ibt-istat"><strong>' + esc(meta.scope) + '</strong><span>Phạm vi kiến thức</span></div>' +
          '</div>' +
          '<div class="ibt-tbl-wrap">' +
            '<table class="ibt-tbl">' +
              '<thead><tr><th>Phần thi</th><th>Phạm vi</th><th>Số câu</th><th>Thời gian</th><th>Trạng thái</th></tr></thead>' +
              '<tbody>' + rows + '</tbody>' +
            '</table>' +
          '</div>' +
          (meta.section_order_note ? '<p class="ibt-intro-note">' + esc(meta.section_order_note) + '</p>' : '') +
          draftHtml +
          '<div class="ibt-intro-actions">' +
            (state.hasDraft
              ? '<button class="ibt-btn-primary" type="button" id="ibtResumeBtn">Tiếp tục làm bài</button><button class="ibt-btn-secondary" type="button" id="ibtFreshBtn">Làm lại từ đầu</button>'
              : '<button class="ibt-btn-primary" type="button" id="ibtStartBtn">Bắt đầu làm bài</button>') +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* ---------- Room Screen (Taking & Review) ---------- */
  function renderRoomScreen() {
    var meta = activeExam.exam_meta;
    var ov = getOverview(activeExam);
    var isReview = state.phase === 'review';
    var counts = countAnswered(activeExam, state.answers);

    var tabsHtml = ov.map(function (s) {
      var active = state.activeSection === s.id;
      var pending = !isSectionActive(activeExam, s.id);
      return '<button type="button" class="ibt-sec-tab' + (active ? ' active' : '') + (pending ? ' is-pending' : '') + '" data-ibt-sec="' + esc(s.id) + '">' +
        '<span class="ibt-sec-zh">' + esc(s.name_zh) + '</span>' +
        '<span class="ibt-sec-meta">' + (pending ? 'Chờ audio' : ('Câu ' + s.question_range[0] + '–' + s.question_range[1])) + '</span>' +
      '</button>';
    }).join('');

    var rightControls = isReview
      ? '<span class="ibt-prog-pill">Chế độ xem lại</span>' +
        '<button type="button" class="ibt-btn-secondary ibt-btn-sm" id="ibtRetakeBtn">Làm lại đề</button>'
      : '<div class="ibt-timer" id="ibtTimerBox" title="Thời gian còn lại của phần hiện tại">' +
          '<span class="ibt-timer-lbl">Còn lại</span>' +
          '<strong class="ibt-timer-val" id="ibtTimerVal">' + (isSectionActive(activeExam, state.activeSection) ? fmtTime(state.remaining[state.activeSection]) : '--:--') + '</strong>' +
        '</div>' +
        '<button type="button" class="ibt-btn-ghost ibt-btn-sm" id="ibtPauseBtn">' + (state.paused ? 'Tiếp tục' : 'Tạm dừng') + '</button>' +
        '<span class="ibt-prog-pill" id="ibtProgPill">' + counts.doneAll + '/' + counts.totalAll + ' câu</span>' +
        '<button type="button" class="ibt-btn-submit ibt-btn-sm" id="ibtSubmitBtn">Nộp bài</button>';

    var resultBanner = isReview ? renderResultBanner() : '';
    var mainBody = '';
    if (state.activeSection === 'reading') mainBody = renderReadingSection();
    else if (state.activeSection === 'writing') mainBody = renderWritingSection();
    else if (state.activeSection === 'listening') mainBody = renderListeningSection();

    var pauseVeil = (!isReview && state.paused)
      ? '<div class="ibt-pause-veil"><div class="ibt-pause-box"><h3>Đã tạm dừng bài thi</h3><p>Đồng hồ đếm ngược đã tạm dừng và nội dung đề thi được ẩn tạm thời.</p><button type="button" class="ibt-btn-primary" id="ibtResumePauseBtn">Tiếp tục làm bài</button></div></div>'
      : '';

    rootEl.innerHTML =
      '<div class="ibt-room">' +
        '<div class="ibt-topbar">' +
          '<div class="ibt-topbar-left">' +
            '<button type="button" class="ibt-exit-btn" id="ibtExitBtn">← Danh sách đề</button>' +
            '<div class="ibt-topbar-title">' +
              '<strong>' + esc(activeExamMeta ? (activeExamMeta.label + ' · ' + meta.scope) : meta.title_vi) + '</strong>' +
              '<span>Thí sinh: ' + esc(candidateName()) + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="ibt-sec-tabs" role="tablist" aria-label="Các phần thi">' + tabsHtml + '</div>' +
          '<div class="ibt-topbar-right">' + rightControls + '</div>' +
        '</div>' +
        resultBanner +
        '<div class="ibt-shell">' +
          '<div class="ibt-main">' + mainBody + '</div>' +
          '<aside class="ibt-sidebar" aria-label="Phiếu trả lời">' + renderAnswerSheet() + '</aside>' +
        '</div>' +
        pauseVeil +
        '<div class="ibt-modal-backdrop" id="ibtConfirmModal" hidden></div>' +
      '</div>';

    updateTimerDOM();
  }

  /* ---------- Result Summary Banner ---------- */
  function renderResultBanner() {
    var sum = state.summary;
    if (!sum) return '';
    var wrongCnt = sum.total - sum.correct;
    var readingScale = sum.total ? Math.round((sum.correct / sum.total) * 100) : 0;
    var filterBar = state.activeSection === 'reading'
      ? '<div class="ibt-filter-bar" role="group" aria-label="Lọc câu hỏi">' +
          '<button type="button" class="ibt-filter-btn' + (state.reviewFilter === 'all' ? ' active' : '') + '" data-ibt-filter="all">Tất cả (' + sum.total + ')</button>' +
          '<button type="button" class="ibt-filter-btn' + (state.reviewFilter === 'wrong' ? ' active' : '') + '" data-ibt-filter="wrong">Chỉ câu sai (' + wrongCnt + ')</button>' +
          '<button type="button" class="ibt-filter-btn' + (state.reviewFilter === 'correct' ? ' active' : '') + '" data-ibt-filter="correct">Câu đúng (' + sum.correct + ')</button>' +
        '</div>'
      : '';

    return '<section class="ibt-result">' +
      '<div class="ibt-result-head">' +
        '<div>' +
          '<span class="ibt-pill is-ready">Đã nộp bài · Tự động chấm điểm Đọc hiểu</span>' +
          '<h2>Kết quả bài thi mô phỏng</h2>' +
        '</div>' +
        '<div class="ibt-result-actions">' +
          '<button type="button" class="ibt-btn-secondary ibt-btn-sm" data-ibt-sec="writing">Đối chiếu phần Viết (33–38)</button>' +
          '<button type="button" class="ibt-btn-primary ibt-btn-sm" id="ibtRetakeBtn2">Làm lại đề này</button>' +
        '</div>' +
      '</div>' +
      '<div class="ibt-result-grid">' +
        '<div class="ibt-rstat is-highlight"><strong>' + sum.correct + '/' + sum.total + '</strong><span>Đọc hiểu đúng (' + sum.pct + '%)</span></div>' +
        '<div class="ibt-rstat"><strong>' + readingScale + '/100</strong><span>Quy đổi thang 100 Đọc hiểu</span></div>' +
        '<div class="ibt-rstat"><strong>' + sum.writeDone + '/' + sum.writeTotal + '</strong><span>Phần Viết (tự đối chiếu mẫu)</span></div>' +
        '<div class="ibt-rstat"><strong>' + fmtDurationVi(state.elapsedSec) + '</strong><span>Thời gian làm bài</span></div>' +
      '</div>' +
      filterBar +
    '</section>';
  }

  /* ---------- Answer Sheet Sidebar (答题卡) ---------- */
  function renderAnswerSheet() {
    var ov = getOverview(activeExam);
    var isReview = state.phase === 'review';
    var autoMap = {};
    collectAutoQuestions(activeExam).forEach(function (q) { autoMap[q.number] = q; });

    var sectionsHtml = ov.map(function (s) {
      var active = isSectionActive(activeExam, s.id);
      if (!active) {
        return '<div class="ibt-sheet-sec is-pending">' +
          '<div class="ibt-sheet-sec-head"><strong>' + esc(s.name_zh) + '</strong><span>Câu ' + s.question_range[0] + '–' + s.question_range[1] + '</span></div>' +
          '<p class="ibt-sheet-pending-note">Sắp cập nhật audio · Không tính vào tổng điểm hiện tại.</p>' +
        '</div>';
      }
      var cells = [];
      for (var n = s.question_range[0]; n <= s.question_range[1]; n++) {
        var ans = state.answers[n];
        var hasAns = ans !== undefined && String(ans).trim() !== '';
        var flagged = !!state.flags[n];
        var cls = 'ibt-cell';
        if (isReview) {
          if (autoMap[n]) {
            cls += (ans === autoMap[n].answer) ? ' is-right' : ' is-wrong';
          } else {
            cls += hasAns ? ' is-self' : ' is-empty';
          }
        } else {
          if (hasAns) cls += ' is-done';
          if (flagged) cls += ' is-flagged';
        }
        cells.push('<button type="button" class="' + cls + '" data-ibt-jump="' + n + '" data-ibt-jump-sec="' + esc(s.id) + '" title="Câu ' + n + '">' + n + '</button>');
      }
      return '<div class="ibt-sheet-sec">' +
        '<div class="ibt-sheet-sec-head"><strong>' + esc(s.name_zh) + '</strong><span>' + s.question_range[0] + '–' + s.question_range[1] + '</span></div>' +
        '<div class="ibt-sheet-grid">' + cells.join('') + '</div>' +
      '</div>';
    }).join('');

    var legend = isReview
      ? '<div class="ibt-legend"><span><i class="dot is-right"></i>Đúng</span><span><i class="dot is-wrong"></i>Sai</span><span><i class="dot is-self"></i>Tự đối chiếu</span></div>'
      : '<div class="ibt-legend"><span><i class="dot"></i>Chưa làm</span><span><i class="dot is-done"></i>Đã làm</span><span><i class="dot is-flagged"></i>Đánh dấu</span></div>';

    return '<div class="ibt-sheet">' +
      '<div class="ibt-sheet-title">Phiếu trả lời · 答题卡</div>' +
      legend +
      sectionsHtml +
      (!isReview ? '<button type="button" class="ibt-btn-submit ibt-sheet-submit" id="ibtSubmitBtnSide">Nộp bài thi</button>' : '') +
    '</div>';
  }

  /* ---------- Helpers for Reading Review ---------- */
  function shouldShowReviewItem(qNum, correctAns) {
    if (state.phase !== 'review' || state.reviewFilter === 'all') return true;
    var ok = state.answers[qNum] === correctAns;
    if (state.reviewFilter === 'wrong') return !ok;
    if (state.reviewFilter === 'correct') return ok;
    return true;
  }

  function renderLessonsBadges(lessonsArr) {
    if (!lessonsArr || !lessonsArr.length) return '';
    return '<div class="ibt-badges">' + lessonsArr.map(function (b) {
      return '<span class="ibt-lesson-badge">' + esc(b) + '</span>';
    }).join('') + '</div>';
  }

  function renderReviewExplain(qNum, correctAns, expVi, expZh, lessonsArr) {
    if (state.phase !== 'review') return '';
    var userAns = state.answers[qNum];
    var ok = userAns === correctAns;
    var statusText = ok
      ? '<span class="ibt-rev-ok">Chính xác · Đáp án ' + esc(correctAns) + '</span>'
      : '<span class="ibt-rev-bad">' + (userAns ? ('Bạn chọn ' + esc(userAns) + ' · ') : 'Chưa trả lời · ') + 'Đáp án đúng: <strong>' + esc(correctAns) + '</strong></span>';

    return '<div class="ibt-explain ' + (ok ? 'is-ok' : 'is-bad') + '">' +
      '<div class="ibt-explain-head">' + statusText + renderLessonsBadges(lessonsArr) + '</div>' +
      (expVi ? '<p class="ibt-explain-vi">' + esc(expVi) + '</p>' : '') +
      (expZh ? '<p class="ibt-explain-zh">' + esc(expZh) + '</p>' : '') +
    '</div>';
  }

  function renderFlagBtn(qNum) {
    if (state.phase === 'review') return '';
    var on = !!state.flags[qNum];
    return '<button type="button" class="ibt-flag-btn' + (on ? ' active' : '') + '" data-ibt-flag="' + qNum + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + (on ? 'Đã đánh dấu' : 'Đánh dấu') + '</button>';
  }

  /* ---------- Render Section 1: Reading (1–32) ---------- */
  function renderReadingSection() {
    var sec = activeExam.sections.reading;
    if (!sec) return '';
    var isReview = state.phase === 'review';
    var html = '<div class="ibt-sec-banner"><h2>' + esc(sec.title_zh) + '</h2><p>' + esc(sec.title_vi) + '</p></div>';
    var visibleCount = 0;

    (sec.parts || []).forEach(function (part) {
      var partBody = '';

      if (part.part_number === 1) {
        // Part 1: Word bank groups (1–5 sentence, 6–10 dialogue)
        (part.groups || []).forEach(function (g) {
          var usedKeys = {};
          (g.questions || []).forEach(function (q) {
            if (state.answers[q.number]) usedKeys[state.answers[q.number]] = true;
          });
          var wordMap = {};
          (g.word_bank || []).forEach(function (w) { wordMap[w.key] = w; });

          var qsHtml = (g.questions || []).map(function (q) {
            if (!shouldShowReviewItem(q.number, q.answer)) return '';
            visibleCount++;
            var picked = state.answers[q.number] || '';
            var fillTag = picked
              ? '<span class="ibt-blank-filled' + (isReview ? (picked === q.answer ? ' is-ok' : ' is-bad') : '') + '">（ ' + esc(picked) + (wordMap[picked] ? ' · ' + esc(wordMap[picked].word) : '') + ' ）</span>'
              : '<span class="ibt-blank-slot">（　　）</span>';

            var stemHtml = '';
            if (q.dialogue && q.dialogue.length) {
              stemHtml = '<div class="ibt-dlg">' + q.dialogue.map(function (ln) {
                var txt = esc(ln.text).replace(/（\s+）/g, fillTag);
                return '<div class="ibt-dlg-line"><span class="ibt-dlg-spk">' + esc(ln.speaker) + '：</span><span>' + txt + '</span></div>';
              }).join('') + '</div>';
            } else {
              stemHtml = '<p class="ibt-q-zh">' + esc(q.prompt).replace(/（\s+）/g, fillTag) + '</p>';
            }

            var pills = (g.word_bank || []).map(function (w) {
              var cls = 'ibt-key-btn';
              if (isReview) {
                if (w.key === q.answer) cls += ' is-right';
                else if (w.key === picked && picked !== q.answer) cls += ' is-wrong';
              } else if (w.key === picked) {
                cls += ' active';
              }
              return '<button type="button" class="' + cls + '" data-ibt-ans="' + q.number + ':' + esc(w.key) + '"' + (isReview ? ' disabled' : '') + '>' + esc(w.key) + '</button>';
            }).join('');

            return '<div class="ibt-qcard" id="ibt-q-' + q.number + '">' +
              '<div class="ibt-qcard-head"><span class="ibt-qnum">Câu ' + q.number + '</span>' + renderFlagBtn(q.number) + '</div>' +
              stemHtml +
              '<div class="ibt-key-row">' + pills + '</div>' +
              renderReviewExplain(q.number, q.answer, q.explanation_vi, q.explanation_zh, q.source_lessons) +
            '</div>';
          }).join('');

          if (!qsHtml) return;

          var wbItems = (g.word_bank || []).map(function (w) {
            var isUsed = !isReview && !!usedKeys[w.key];
            return '<div class="ibt-wb-chip' + (isUsed ? ' is-used' : '') + '">' +
              '<span class="ibt-wb-key">' + esc(w.key) + '</span>' +
              '<span class="ibt-wb-word">' + esc(w.word) + '</span>' +
              (state.showWordBankPy ? '<span class="ibt-wb-py">' + esc(w.pinyin) + '</span>' : '') +
            '</div>';
          }).join('');

          var exHtml = '';
          if (g.example) {
            if (g.example.dialogue) {
              exHtml = '<div class="ibt-ex-box"><span class="ibt-ex-lbl">例如</span><div class="ibt-ex-body">' +
                g.example.dialogue.map(function (ln) { return '<div><strong>' + esc(ln.speaker) + '：</strong>' + esc(ln.text) + '</div>'; }).join('') +
              '</div></div>';
            } else if (g.example.prompt) {
              exHtml = '<div class="ibt-ex-box"><span class="ibt-ex-lbl">例如</span><div class="ibt-ex-body">' + esc(g.example.prompt) + '</div></div>';
            }
          }

          partBody += '<div class="ibt-group">' +
            '<div class="ibt-wb-sticky">' +
              '<div class="ibt-wb-head">' +
                '<strong>' + esc(g.instruction_zh) + '</strong>' +
                '<button type="button" class="ibt-mini-toggle" data-ibt-wb-py>' + (state.showWordBankPy ? 'Ẩn Pinyin gợi ý' : 'Hiện Pinyin gợi ý') + '</button>' +
              '</div>' +
              '<div class="ibt-wb-grid">' + wbItems + '</div>' +
              exHtml +
            '</div>' +
            '<div class="ibt-qlist">' + qsHtml + '</div>' +
          '</div>';
        });
      } else if (part.part_number === 2) {
        // Part 2: Single passages (11–18) & Multi-question passages (19–25)
        (part.groups || []).forEach(function (g) {
          var groupHtml = '';
          if (g.questions && g.questions.length) {
            groupHtml += g.questions.map(function (q) {
              if (!shouldShowReviewItem(q.number, q.answer)) return '';
              visibleCount++;
              return renderMcqCard(q, q.passage, q.source_lessons);
            }).join('');
          }
          if (g.passages && g.passages.length) {
            groupHtml += g.passages.map(function (p) {
              var subQs = (p.questions || []).map(function (q) {
                if (!shouldShowReviewItem(q.number, q.answer)) return '';
                visibleCount++;
                return renderMcqCard(q, null, q.source_lessons || p.source_lessons, true);
              }).join('');
              if (!subQs) return '';
              return '<div class="ibt-multi-card">' +
                '<div class="ibt-multi-head"><span>Đoạn văn · Câu ' + p.question_range[0] + '–' + p.question_range[1] + '</span>' + (isReview ? renderLessonsBadges(p.source_lessons) : '') + '</div>' +
                '<p class="ibt-passage">' + esc(p.passage) + '</p>' +
                '<div class="ibt-multi-qs">' + subQs + '</div>' +
              '</div>';
            }).join('');
          }
          if (groupHtml) {
            partBody += '<div class="ibt-group"><div class="ibt-group-subhead">' + esc(g.instruction_zh) + '</div><div class="ibt-qlist">' + groupHtml + '</div></div>';
          }
        });
      } else if (part.part_number === 3) {
        // Part 3: Sentence insertion (26–32)
        (part.passages || []).forEach(function (p) {
          var subRows = (p.questions || []).map(function (q) {
            if (!shouldShowReviewItem(q.number, q.answer)) return '';
            visibleCount++;
            var picked = state.answers[q.number] || '';
            var btns = (p.options || []).map(function (opt) {
              var cls = 'ibt-key-btn';
              if (isReview) {
                if (opt.key === q.answer) cls += ' is-right';
                else if (opt.key === picked && picked !== q.answer) cls += ' is-wrong';
              } else if (opt.key === picked) {
                cls += ' active';
              }
              return '<button type="button" class="' + cls + '" data-ibt-ans="' + q.number + ':' + esc(opt.key) + '"' + (isReview ? ' disabled' : '') + '>' + esc(opt.key) + '</button>';
            }).join('');
            return '<div class="ibt-ins-row" id="ibt-q-' + q.number + '">' +
              '<div class="ibt-ins-top">' +
                '<span class="ibt-qnum">Chỗ trống (' + q.number + ')</span>' +
                '<div class="ibt-key-row">' + btns + '</div>' +
                renderFlagBtn(q.number) +
              '</div>' +
              renderReviewExplain(q.number, q.answer, q.explanation_vi, q.explanation_zh, q.source_lessons || p.source_lessons) +
            '</div>';
          }).join('');

          if (!subRows) return;

          // Highlight __(26)__ blanks in passage
          var qAnsMap = {};
          (p.questions || []).forEach(function (q) { qAnsMap[q.number] = q.answer; });
          var passageHtml = esc(p.passage_with_blanks).replace(/__\((\d+)\)__/g, function (_, numStr) {
            var num = +numStr;
            var picked = state.answers[num] || '';
            var cls = 'ibt-p3-blank';
            if (isReview) cls += (picked === qAnsMap[num]) ? ' is-ok' : ' is-bad';
            else if (picked) cls += ' is-filled';
            return '<button type="button" class="' + cls + '" data-ibt-jump="' + num + '" data-ibt-jump-sec="reading">' + num + (picked ? (' · ' + esc(picked)) : '') + '</button>';
          });

          var usedInP = {};
          (p.questions || []).forEach(function (q) { if (state.answers[q.number]) usedInP[state.answers[q.number]] = true; });
          var optsPool = (p.options || []).map(function (opt) {
            return '<div class="ibt-p3-opt' + (!isReview && usedInP[opt.key] ? ' is-used' : '') + '"><span class="ibt-opt-key">' + esc(opt.key) + '</span><span>' + esc(opt.text) + '</span></div>';
          }).join('');

          partBody += '<div class="ibt-multi-card">' +
            '<div class="ibt-multi-head"><span>' + esc(p.instruction_zh) + '</span>' + (isReview ? renderLessonsBadges(p.source_lessons) : '') + '</div>' +
            '<p class="ibt-passage ibt-passage-p3">' + passageHtml + '</p>' +
            '<div class="ibt-p3-pool">' + optsPool + '</div>' +
            '<div class="ibt-ins-list">' + subRows + '</div>' +
          '</div>';
        });
      }

      if (partBody) {
        html += '<section class="ibt-part">' +
          '<div class="ibt-part-head"><h3>' + esc(part.title_zh) + '</h3><p>' + esc(part.instruction_zh) + ' · ' + esc(part.instruction_vi) + '</p></div>' +
          partBody +
        '</section>';
      }
    });

    if (isReview && visibleCount === 0) {
      html += '<div class="ibt-empty-filter">Không có câu hỏi nào khớp bộ lọc hiện tại.</div>';
    }

    if (!isReview && isSectionActive(activeExam, 'writing')) {
      html += '<div class="ibt-sec-foot"><button type="button" class="ibt-btn-primary" data-ibt-sec="writing">Chuyển sang Phần II: Viết (Câu 33–38) →</button></div>';
    }
    return html;
  }

  function renderMcqCard(q, passage, lessonsArr, isNested) {
    var isReview = state.phase === 'review';
    var picked = state.answers[q.number] || '';
    var optsHtml = (q.options || []).map(function (opt) {
      var cls = 'ibt-opt';
      if (isReview) {
        if (opt.key === q.answer) cls += ' is-right';
        else if (opt.key === picked && picked !== q.answer) cls += ' is-wrong';
      } else if (opt.key === picked) {
        cls += ' active';
      }
      return '<button type="button" class="' + cls + '" data-ibt-ans="' + q.number + ':' + esc(opt.key) + '"' + (isReview ? ' disabled' : '') + '>' +
        '<span class="ibt-opt-key">' + esc(opt.key) + '</span>' +
        '<span class="ibt-opt-txt">' + esc(opt.text) + '</span>' +
      '</button>';
    }).join('');

    return '<div class="ibt-qcard' + (isNested ? ' is-nested' : '') + '" id="ibt-q-' + q.number + '">' +
      '<div class="ibt-qcard-head"><span class="ibt-qnum">Câu ' + q.number + '</span>' + renderFlagBtn(q.number) + '</div>' +
      (passage ? '<p class="ibt-passage">' + esc(passage) + '</p>' : '') +
      '<p class="ibt-qstem"><span class="ibt-star">★</span> ' + esc(q.question) + '</p>' +
      '<div class="ibt-opts">' + optsHtml + '</div>' +
      renderReviewExplain(q.number, q.answer, q.explanation_vi, q.explanation_zh, lessonsArr) +
    '</div>';
  }

  /* ---------- Render Section 2: Writing (33–38) ---------- */
  function renderWritingSection() {
    var sec = activeExam.sections.writing;
    if (!sec) return '';
    var isReview = state.phase === 'review';
    var html = '<div class="ibt-sec-banner"><h2>' + esc(sec.title_zh) + '</h2><p>' + esc(sec.title_vi) + '</p></div>';

    (sec.parts || []).forEach(function (part) {
      var body = '';
      (part.questions || []).forEach(function (q) {
        var val = state.answers[q.number] || '';
        if (q.type === 'picture_sentence') {
          var showPy = isReview || !!state.showPinyin[q.number];
          var samplesHtml = isReview
            ? '<div class="ibt-sample-box">' +
                '<div class="ibt-sample-head"><span>Câu mẫu tham khảo</span>' + renderLessonsBadges(q.source_lessons) + '</div>' +
                '<ul class="ibt-sample-list">' + (q.sample_answers || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' +
              '</div>'
            : '';
          body += '<div class="ibt-qcard ibt-write-pic" id="ibt-q-' + q.number + '">' +
            '<div class="ibt-qcard-head"><span class="ibt-qnum">Câu ' + q.number + '</span>' + renderFlagBtn(q.number) + '</div>' +
            '<div class="ibt-wp-grid">' +
              '<div class="ibt-wp-media"><img src="' + esc(resolveImgPath(q.image_path)) + '" alt="' + esc(q.image_description || ('Tranh câu ' + q.number)) + '" loading="lazy"></div>' +
              '<div class="ibt-wp-body">' +
                '<div class="ibt-wp-word-row">' +
                  '<strong class="ibt-wp-word">' + esc(q.word) + '</strong>' +
                  (!isReview ? '<button type="button" class="ibt-mini-toggle" data-ibt-py="' + q.number + '">' + (showPy ? 'Ẩn gợi ý' : 'Gợi ý Pinyin') + '</button>' : '') +
                '</div>' +
                (showPy ? '<div class="ibt-wp-hint">' + esc(q.pinyin) + (q.meaning_vi ? ' · ' + esc(q.meaning_vi) : '') + '</div>' : '') +
                '<textarea class="ibt-textarea" data-ibt-write="' + q.number + '" rows="3" placeholder="Viết 1 câu tiếng Trung hoàn chỉnh có chứa từ “' + esc(q.word) + '”..."' + (isReview ? ' readonly' : '') + '>' + esc(val) + '</textarea>' +
                '<div class="ibt-char-row"><span>Số chữ Hán: <strong data-ibt-cnt="' + q.number + '">' + countCJK(val) + '</strong></span></div>' +
              '</div>' +
            '</div>' +
            samplesHtml +
          '</div>';
        } else if (q.type === 'short_essay') {
          var minC = q.min_characters || 80;
          var cnt = countCJK(val);
          var reached = cnt >= minC;
          var showVi = isReview || !!state.showPromptVi[q.number];
          var essaySample = isReview
            ? '<div class="ibt-sample-box">' +
                '<div class="ibt-sample-head"><span>Dàn ý &amp; Bài văn mẫu tham khảo</span>' + renderLessonsBadges(q.source_lessons) + '</div>' +
                (q.outline_vi && q.outline_vi.length ? '<div class="ibt-outline"><strong>Dàn ý gợi ý:</strong><ul>' + q.outline_vi.map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ul></div>' : '') +
                (q.sample_essay_title ? '<div class="ibt-essay-title">' + esc(q.sample_essay_title) + '</div>' : '') +
                (q.sample_essay ? '<p class="ibt-essay-zh">' + esc(q.sample_essay) + '</p>' : '') +
                (q.sample_essay_vi ? '<p class="ibt-essay-vi">' + esc(q.sample_essay_vi) + '</p>' : '') +
              '</div>'
            : '';

          body += '<div class="ibt-qcard ibt-write-essay" id="ibt-q-' + q.number + '">' +
            '<div class="ibt-qcard-head"><span class="ibt-qnum">Câu ' + q.number + ' · Đoạn văn ngắn (≥ ' + minC + ' chữ Hán)</span>' + renderFlagBtn(q.number) + '</div>' +
            '<div class="ibt-essay-prompt">' +
              '<p class="ibt-q-zh">' + esc(q.prompt_zh) + '</p>' +
              (!isReview && q.prompt_vi ? '<button type="button" class="ibt-mini-toggle" data-ibt-pvi="' + q.number + '">' + (showVi ? 'Ẩn dịch đề' : 'Xem dịch đề') + '</button>' : '') +
              (showVi && q.prompt_vi ? '<p class="ibt-essay-pvi">' + esc(q.prompt_vi) + '</p>' : '') +
            '</div>' +
            '<textarea class="ibt-textarea ibt-textarea-essay" data-ibt-write="' + q.number + '" data-ibt-min="' + minC + '" rows="7" placeholder="Viết đoạn văn tiếng Trung của bạn tại đây (tối thiểu ' + minC + ' chữ Hán)..."' + (isReview ? ' readonly' : '') + '>' + esc(val) + '</textarea>' +
            '<div class="ibt-char-row">' +
              '<span class="ibt-char-meter' + (reached ? ' is-reached' : '') + '" data-ibt-meter="' + q.number + '">' +
                'Số chữ Hán: <strong data-ibt-cnt="' + q.number + '">' + cnt + '</strong> / ' + minC +
                (reached ? ' · Đạt yêu cầu độ dài' : ' · Còn thiếu ' + (minC - cnt) + ' chữ') +
              '</span>' +
            '</div>' +
            essaySample +
          '</div>';
        }
      });

      html += '<section class="ibt-part">' +
        '<div class="ibt-part-head"><h3>' + esc(part.title_zh) + '</h3><p>' + esc(part.instruction_zh) + ' · ' + esc(part.instruction_vi) + '</p></div>' +
        '<div class="ibt-qlist">' + body + '</div>' +
      '</section>';
    });

    if (!isReview) {
      html += '<div class="ibt-sec-foot"><button type="button" class="ibt-btn-secondary" data-ibt-sec="reading">← Quay lại Phần I: Đọc hiểu</button><button type="button" class="ibt-btn-submit" id="ibtSubmitBtnFoot">Hoàn thành &amp; Nộp bài</button></div>';
    }
    return html;
  }

  /* ---------- Render Section 3: Listening (39–70, Pending or Future Active) ---------- */
  function renderListeningSection() {
    var sec = activeExam.sections.listening;
    if (!sec) return '';
    var html = '<div class="ibt-sec-banner"><h2>' + esc(sec.title_zh) + '</h2><p>' + esc(sec.title_vi) + '</p></div>';

    if (!isSectionActive(activeExam, 'listening')) {
      var partsPreview = (sec.parts || []).map(function (part) {
        var subs = (part.subgroups || []).map(function (sg) {
          return '<li><strong>Câu ' + sg.question_range[0] + '–' + sg.question_range[1] + '</strong> (' + sg.count + ' câu): ' + esc(sg.label) + '</li>';
        }).join('');
        return '<div class="ibt-pend-part"><h4>' + esc(part.title_zh) + ' · Câu ' + part.question_range[0] + '–' + part.question_range[1] + '</h4><ul>' + subs + '</ul></div>';
      }).join('');

      html += '<div class="ibt-pending-card">' +
        '<span class="ibt-pill is-pending">Sắp cập nhật audio</span>' +
        '<h3>Phần Nghe hiểu (Câu ' + sec.question_range[0] + '–' + sec.question_range[1] + ') đang chờ bổ sung file âm thanh</h3>' +
        '<p>Phần này không tính vào tổng điểm hiện tại và không chặn nộp bài. Bạn có thể hoàn thành Phần I (Đọc hiểu) và Phần II (Viết) rồi bấm <strong>Nộp bài</strong> để chấm điểm ngay.</p>' +
        '<div class="ibt-pend-grid">' + partsPreview + '</div>' +
        '<div class="ibt-sec-foot"><button type="button" class="ibt-btn-secondary" data-ibt-sec="reading">← Về Phần I: Đọc hiểu</button><button type="button" class="ibt-btn-secondary" data-ibt-sec="writing">Về Phần II: Viết</button></div>' +
      '</div>';
      return html;
    }

    // Future-proof active listening renderer (auto-activates once JSON has status: "active", audio_url, and questions[])
    if (sec.audio_url) {
      html += '<div class="orig-audio-box ibt-listen-audio"><div class="orig-audio-label">Audio phần Nghe hiểu · ' + esc(sec.title_zh) + '</div><audio class="orig-audio" controls preload="metadata" src="' + esc(resolveImgPath(sec.audio_url)) + '"></audio></div>';
    }
    (sec.parts || []).forEach(function (part) {
      var qsHtml = (part.questions || []).map(function (q) {
        if (!shouldShowReviewItem(q.number, q.answer)) return '';
        return renderMcqCard(q, q.script && state.phase === 'review' ? q.script : null, q.source_lessons);
      }).join('');
      if (qsHtml) {
        html += '<section class="ibt-part"><div class="ibt-part-head"><h3>' + esc(part.title_zh) + '</h3><p>Câu ' + part.question_range[0] + '–' + part.question_range[1] + '</p></div><div class="ibt-qlist">' + qsHtml + '</div></section>';
      }
    });
    return html;
  }

  /* ---------- Submit & Confirm Modal ---------- */
  function openSubmitModal() {
    var modal = $('#ibtConfirmModal');
    if (!modal || !activeExam || !state) return;
    var c = countAnswered(activeExam, state.answers);
    var unAuto = c.totalAuto - c.doneAuto;
    var unWrite = c.totalWrite - c.doneWrite;

    modal.innerHTML =
      '<div class="ibt-modal" role="dialog" aria-modal="true" aria-label="Xác nhận nộp bài">' +
        '<h3>Xác nhận nộp bài thi?</h3>' +
        '<p class="ibt-modal-sub">Sau khi nộp bài, hệ thống sẽ tự động chấm điểm phần Đọc hiểu và mở đáp án giải thích chi tiết cùng bài mẫu phần Viết.</p>' +
        '<div class="ibt-modal-stats">' +
          '<div><span>Đọc hiểu (Câu 1–32):</span><strong>' + c.doneAuto + '/' + c.totalAuto + ' câu' + (unAuto > 0 ? (' (còn ' + unAuto + ' câu trống)') : ' (đã đủ)') + '</strong></div>' +
          '<div><span>Viết (Câu 33–38):</span><strong>' + c.doneWrite + '/' + c.totalWrite + ' câu' + (unWrite > 0 ? (' (còn ' + unWrite + ' câu trống)') : ' (đã đủ)') + '</strong></div>' +
        '</div>' +
        '<div class="ibt-modal-actions">' +
          '<button type="button" class="ibt-btn-secondary" id="ibtCancelSubmit">Quay lại kiểm tra</button>' +
          '<button type="button" class="ibt-btn-submit" id="ibtConfirmSubmit">Nộp bài ngay</button>' +
        '</div>' +
      '</div>';
    modal.hidden = false;
  }

  function closeSubmitModal() {
    var modal = $('#ibtConfirmModal');
    if (modal) { modal.hidden = true; modal.innerHTML = ''; }
  }

  function submitExam(isAuto) {
    if (!activeExam || !state || state.phase === 'review') return;
    stopTimer();
    closeSubmitModal();
    var autoQs = collectAutoQuestions(activeExam);
    var writeQs = collectWritingQuestions(activeExam);
    var correct = 0;
    autoQs.forEach(function (q) {
      if (state.answers[q.number] === q.answer) correct++;
    });
    var writeDone = 0;
    writeQs.forEach(function (q) {
      if (state.answers[q.number] && String(state.answers[q.number]).trim()) writeDone++;
    });
    state.phase = 'review';
    state.paused = false;
    state.submittedAt = Date.now();
    state.reviewFilter = 'all';
    state.activeSection = 'reading';
    state.summary = {
      correct: correct,
      total: autoQs.length,
      pct: autoQs.length ? Math.round((correct / autoQs.length) * 100) : 0,
      writeDone: writeDone,
      writeTotal: writeQs.length
    };
    saveCurrent();
    if (window.Streak && typeof window.Streak.qualify === 'function') {
      try { window.Streak.qualify(); } catch (e) {}
    }
    renderExamView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (!isAuto) showToast('Đã nộp bài! Đọc hiểu đúng ' + correct + '/' + autoQs.length + ' câu (' + state.summary.pct + '%).');
  }

  /* ---------- Event Delegation ---------- */
  function bindEvents() {
    document.addEventListener('click', function (e) {
      var openCourseBtn = e.target.closest('[data-ibt-course]');
      if (openCourseBtn) {
        openCourseList(openCourseBtn.getAttribute('data-ibt-course'), true);
        return;
      }
      if (e.target.closest('[data-ibt-back-hub]')) {
        setQuery({}, false);
        showHubView();
        return;
      }
      if (e.target.closest('[data-ibt-back-list]') || e.target.id === 'ibtExitBtn') {
        if (state && state.phase === 'taking') saveCurrent();
        if (activeCourseId) openCourseList(activeCourseId, true);
        else { setQuery({}, false); showHubView(); }
        return;
      }
      var openEx = e.target.closest('[data-ibt-open-exam]');
      if (openEx) {
        openExamById(openEx.getAttribute('data-ibt-open-exam'), true);
        return;
      }
      if (e.target.id === 'ibtStartBtn' || e.target.id === 'ibtResumeBtn') {
        beginOrResumeExam();
        return;
      }
      if (e.target.id === 'ibtFreshBtn' || e.target.id === 'ibtRetakeBtn' || e.target.id === 'ibtRetakeBtn2') {
        resetExamAndStart();
        return;
      }
      if (e.target.id === 'ibtPauseBtn' || e.target.id === 'ibtResumePauseBtn') {
        if (!state || state.phase !== 'taking') return;
        state.paused = !state.paused;
        renderRoomScreen();
        if (state.paused) stopTimer();
        else startTimer();
        return;
      }
      if (e.target.id === 'ibtSubmitBtn' || e.target.id === 'ibtSubmitBtnSide' || e.target.id === 'ibtSubmitBtnFoot') {
        openSubmitModal();
        return;
      }
      if (e.target.id === 'ibtCancelSubmit' || e.target.id === 'ibtConfirmModal') {
        closeSubmitModal();
        return;
      }
      if (e.target.id === 'ibtConfirmSubmit') {
        submitExam(false);
        return;
      }
      var secBtn = e.target.closest('[data-ibt-sec]');
      if (secBtn && state) {
        var nextSec = secBtn.getAttribute('data-ibt-sec');
        if (nextSec !== state.activeSection) {
          state.activeSection = nextSec;
          saveCurrent();
          renderRoomScreen();
          window.scrollTo({ top: 0 });
        }
        return;
      }
      var filterBtn = e.target.closest('[data-ibt-filter]');
      if (filterBtn && state && state.phase === 'review') {
        state.reviewFilter = filterBtn.getAttribute('data-ibt-filter');
        renderRoomScreen();
        return;
      }
      var ansBtn = e.target.closest('[data-ibt-ans]');
      if (ansBtn && state && state.phase === 'taking') {
        var parts = ansBtn.getAttribute('data-ibt-ans').split(':');
        var qn = +parts[0], val = parts[1];
        if (state.answers[qn] === val) delete state.answers[qn];
        else state.answers[qn] = val;
        saveCurrent();
        var scrollY = window.scrollY;
        renderRoomScreen();
        window.scrollTo(0, scrollY);
        return;
      }
      var flagBtn = e.target.closest('[data-ibt-flag]');
      if (flagBtn && state && state.phase === 'taking') {
        var fq = +flagBtn.getAttribute('data-ibt-flag');
        if (state.flags[fq]) delete state.flags[fq];
        else state.flags[fq] = true;
        saveCurrent();
        var sy = window.scrollY;
        renderRoomScreen();
        window.scrollTo(0, sy);
        return;
      }
      var jumpBtn = e.target.closest('[data-ibt-jump]');
      if (jumpBtn && state) {
        var jNum = +jumpBtn.getAttribute('data-ibt-jump');
        var jSec = jumpBtn.getAttribute('data-ibt-jump-sec');
        if (jSec && jSec !== state.activeSection) {
          state.activeSection = jSec;
          if (state.phase === 'review') state.reviewFilter = 'all';
          renderRoomScreen();
        } else if (state.phase === 'review' && !$('#ibt-q-' + jNum)) {
          state.reviewFilter = 'all';
          renderRoomScreen();
        }
        var target = $('#ibt-q-' + jNum);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (e.target.closest('[data-ibt-wb-py]') && state) {
        state.showWordBankPy = !state.showWordBankPy;
        var sy2 = window.scrollY;
        renderRoomScreen();
        window.scrollTo(0, sy2);
        return;
      }
      var pyBtn = e.target.closest('[data-ibt-py]');
      if (pyBtn && state) {
        var pq = +pyBtn.getAttribute('data-ibt-py');
        state.showPinyin[pq] = !state.showPinyin[pq];
        var sy3 = window.scrollY;
        renderRoomScreen();
        window.scrollTo(0, sy3);
        return;
      }
      var pviBtn = e.target.closest('[data-ibt-pvi]');
      if (pviBtn && state) {
        var vq = +pviBtn.getAttribute('data-ibt-pvi');
        state.showPromptVi[vq] = !state.showPromptVi[vq];
        var sy4 = window.scrollY;
        renderRoomScreen();
        window.scrollTo(0, sy4);
        return;
      }
    });

    document.addEventListener('input', function (e) {
      var ta = e.target;
      if (!ta || !ta.hasAttribute || !ta.hasAttribute('data-ibt-write') || !state || state.phase !== 'taking') return;
      var qn = +ta.getAttribute('data-ibt-write');
      var val = ta.value;
      if (val.trim()) state.answers[qn] = val;
      else delete state.answers[qn];
      saveCurrent();

      var cnt = countCJK(val);
      var cntEl = $('[data-ibt-cnt="' + qn + '"]');
      if (cntEl) cntEl.textContent = cnt;

      var minAttr = ta.getAttribute('data-ibt-min');
      if (minAttr) {
        var minC = +minAttr;
        var reached = cnt >= minC;
        var meter = $('[data-ibt-meter="' + qn + '"]');
        if (meter) {
          meter.classList.toggle('is-reached', reached);
          meter.innerHTML = 'Số chữ Hán: <strong data-ibt-cnt="' + qn + '">' + cnt + '</strong> / ' + minC +
            (reached ? ' · Đạt yêu cầu độ dài' : ' · Còn thiếu ' + (minC - cnt) + ' chữ');
        }
      }

      // Update sidebar cell & top progress pill live without re-rendering textarea
      var cell = $('[data-ibt-jump="' + qn + '"]');
      if (cell) cell.classList.toggle('is-done', !!val.trim());
      var pill = $('#ibtProgPill');
      if (pill && activeExam) {
        var c = countAnswered(activeExam, state.answers);
        pill.textContent = c.doneAll + '/' + c.totalAll + ' câu';
      }
    });

    window.addEventListener('popstate', routeFromLocation);
    window.addEventListener('beforeunload', function () {
      if (state && state.phase === 'taking') saveCurrent();
    });
  }

  function routeFromLocation() {
    var url = new URL(location.href);
    var examId = url.searchParams.get('exam');
    var courseId = url.searchParams.get('course');
    if (examId) openExamById(examId, false);
    else if (courseId) openCourseList(courseId, false);
    else showHubView();
  }

  function boot() {
    rootEl = $('#examAppRoot');
    hubEl = $('#examHubView');
    if (!rootEl) return;
    bindEvents();
    routeFromLocation();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
