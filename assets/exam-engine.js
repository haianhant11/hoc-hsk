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
  var listenAudioEl = null;
  var listenAudioExamId = null;
  var listenAutoQ = null;
  var lastSavedListenT = 0; // Câu băng đang phát mà màn hình đang bám theo; thí sinh tự nhảy câu khác thì thôi bám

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
  function fmtMinutes(v) {
    var n = Number(v);
    if (!isFinite(n)) return String(v == null ? '' : v);
    return String(Math.round(n * 10) / 10).replace('.', ',');
  }
  function candidateName() {
    try {
      var p = JSON.parse(localStorage.getItem((window.LB && window.LB.KEY) || 'hoc-hsk-lb-v1') || 'null');
      if (p && p.name) return String(p.name).trim();
    } catch (e) {}
    return '考生';
  }
  function resolveImgPath(p) {
    if (!p) return '';
    if (/^https?:\/\//i.test(p)) return p;
    return p.replace(/^\/+/, '');
  }

  function levelZh() {
    return (activeExam && activeExam.exam_meta && activeExam.exam_meta.level_zh) || '四级';
  }
  function showPy() {
    return !!(activeExam && activeExam.exam_meta && activeExam.exam_meta.show_pinyin);
  }
/* Pinyin HSK1: ruby nam ngay tren dau tung chu Han, can giua tren chu tuong ung,
     nhu bai khoa tren web va de giay HSK1. HSK4 khong co show_pinyin nen khong doi. */
  var PY_BASE_SYL = "ba pa ma fa da ta na la ga ka ha zha cha sha za ca sa a bo po mo fo o me de te ne le ge ke he zhe che she re ze ce se e bi pi mi di ti ni li ji qi xi zhi chi shi ri zi ci si yi bu pu mu fu du tu nu lu gu ku hu zhu chu shu ru zu cu su wu nü lü ju qu xu yu bai pai mai dai tai nai lai gai kai hai zhai chai shai zai cai sai ai bei pei mei fei dei nei lei gei hei zhei shei zei ei bao pao mao dao tao nao lao gao kao hao zhao chao shao rao zao cao sao ao pou mou fou dou tou lou gou kou hou zhou chou shou rou zou cou sou ou ban pan man fan dan tan nan lan gan kan han zhan chan shan ran zan can san an ben pen men fen nen gen ken hen zhen chen shen ren zen cen sen en bang pang mang fang dang tang nang lang gang kang hang zhang chang shang rang zang cang sang ang beng peng meng feng deng teng neng leng geng keng heng zheng cheng sheng reng zeng ceng seng weng dong tong nong long gong kong hong zhong chong rong zong cong song lia jia qia xia ya bie pie mie die tie nie lie jie qie xie ye biao piao miao diao tiao niao liao jiao qiao xiao yao miu diu niu liu jiu qiu xiu you bian pian mian dian tian nian lian jian qian xian yan bin pin min nin lin jin qin xin yin niang liang jiang qiang xiang yang bing ping ming ding ting ning ling jing qing xing ying jiong qiong xiong yong gua kua hua zhua shua wa duo tuo nuo luo guo kuo huo zhuo chuo shuo ruo zuo cuo suo wo guai kuai huai zhuai chuai shuai wai dui tui gui kui hui zhui chui shui rui zui cui sui wei duan tuan nuan luan guan kuan huan zhuan chuan shuan ruan zuan cuan suan wan juan quan xuan yuan dun tun lun gun kun hun zhun chun shun run zun cun sun wen jun qun xun yun guang kuang huang zhuang chuang shuang wang nüe lüe jue que xue yue er";
  var _pySylSet = null;
  function pySylSet() {
    if (_pySylSet) return _pySylSet;
    var TM = { a: ['ā','á','ǎ','à'], o: ['ō','ó','ǒ','ò'], e: ['ē','é','ě','è'], i: ['ī','í','ǐ','ì'], u: ['ū','ú','ǔ','ù'], 'ü': ['ǖ','ǘ','ǚ','ǜ'] };
    var set = {};
    function add(x) { set[x] = 1; set[x.replace(/[üǖǘǚǜ]/g, 'v')] = 1; }
    add('r');
    PY_BASE_SYL.split(' ').forEach(function (b) {
      add(b);
      for (var t = 1; t <= 4; t++) {
        var idx = -1, vv = '';
        if (b.indexOf('a') >= 0) { idx = b.indexOf('a'); vv = 'a'; }
        else if (b.indexOf('o') >= 0) { idx = b.indexOf('o'); vv = 'o'; }
        else if (b.indexOf('e') >= 0) { idx = b.indexOf('e'); vv = 'e'; }
        else if (b.indexOf('iu') >= 0) { idx = b.indexOf('u'); vv = 'u'; }
        else if (b.indexOf('ui') >= 0) { idx = b.indexOf('i'); vv = 'i'; }
        else {
          for (var k = 0; k < b.length; k++) { if ('iuü'.indexOf(b[k]) >= 0) { idx = k; vv = b[k]; break; } }
          if (idx < 0 && b === 'er') { idx = 1; vv = 'e'; }
        }
        if (idx >= 0) add(b.slice(0, idx) + TM[vv][t - 1] + b.slice(idx + 1));
      }
    });
    _pySylSet = set;
    return set;
  }
  function pySplitToken(tok) {
    var set = pySylSet(), memo = {};
    function vowelInit(c) { return /^[aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i.test(c); }
    function rec(i) {
      if (i === tok.length) return { cost: 0, arr: [] };
      if (memo[i] !== undefined) return memo[i];
      var best = null;
      for (var len = Math.min(6, tok.length - i); len >= 1; len--) {
        var cand = tok.slice(i, i + len);
        var key = cand.toLowerCase().replace(/[üǖǘǚǜ]/g, 'v');
        if (set[key]) {
          var rest = rec(i + len);
          if (rest !== null) {
            var cost = rest.cost + ((i > 0 && vowelInit(cand)) ? 1 : 0);
            if (best === null || cost < best.cost) best = { cost: cost, arr: [cand].concat(rest.arr) };
          }
        }
      }
      memo[i] = best;
      return best;
    }
    var r = rec(0);
    return r ? r.arr : null;
  }
  function pyItems(py) {
    var out = [];
    var toks = String(py || '').split(/\s+/).filter(Boolean);
    for (var ti = 0; ti < toks.length; ti++) {
      var raw = toks[ti].replace(/^[，。、；：？！,.!?;:·…""''“”‘’《》]+|[，。、；：？！,.!?;:·…""''“”‘’《》]+$/g, '');
      if (!raw) continue;
      if (/^[0-9]+([-–—][0-9]+)?$/.test(raw) || /^[A-Za-z]$/.test(raw)) { out.push({ raw: raw }); continue; }
      var parts = raw.split(/['’\-–—()（）]+/).filter(Boolean);
      for (var pi = 0; pi < parts.length; pi++) {
        if (/^[0-9]+$/.test(parts[pi]) || /^[A-Za-z]$/.test(parts[pi])) { out.push({ raw: parts[pi] }); continue; }
        var syl = pySplitToken(parts[pi]);
        if (!syl) return null;
        for (var si = 0; si < syl.length; si++) out.push({ syl: syl[si] });
      }
    }
    return out;
  }
  function rubyZh(zh, py, force) {
    zh = String(zh == null ? '' : zh);
    if ((!showPy() && !force) || !py) return esc(zh).replace(/\n/g, '<br>');
    var items = pyItems(py);
    if (!items) return esc(zh).replace(/\n/g, '<br>');
    var chars = Array.from(zh);
    var i = 0, rawLeft = '', out = '';
    for (var ci = 0; ci < chars.length; ci++) {
      var ch = chars[ci];
      if (/[\u3400-\u9FFF\uF900-\uFAFF]/.test(ch)) {
        if (rawLeft || i >= items.length || !items[i].syl) return esc(zh).replace(/\n/g, '<br>');
        out += '<ruby class="ibt-ruby">' + esc(ch) + '<rt>' + esc(items[i].syl) + '</rt></ruby>';
        i++;
      } else if (/[0-9]/.test(ch) && !rawLeft && i < items.length && items[i].syl) {
        out += '<ruby class="ibt-ruby">' + esc(ch) + '<rt>' + esc(items[i].syl) + '</rt></ruby>';
        i++;
      } else if (/[0-9A-Za-z]/.test(ch)) {
        if (!rawLeft) {
          if (i < items.length && items[i].raw) { rawLeft = items[i].raw; i++; }
          else if (/[A-Za-z]/.test(ch)) { out += esc(ch); continue; }
          else return esc(zh).replace(/\n/g, '<br>');
        }
        if (rawLeft.charAt(0) !== ch) return esc(zh).replace(/\n/g, '<br>');
        rawLeft = rawLeft.slice(1);
        out += esc(ch);
      } else if (ch === '\n') {
        out += '<br>';
      } else {
        if (rawLeft && rawLeft.charAt(0) === ch) rawLeft = rawLeft.slice(1);
        out += esc(ch);
      }
    }
    if (rawLeft || i !== items.length) return esc(zh).replace(/\n/g, '<br>');
    return out;
  }
  /* Giai thich chua bai: chu Han kem pinyin viet lien sau, doi thanh ruby tren dau chu. */
  function rubyExplain(text) {
    text = String(text == null ? '' : text);
    if (!showPy()) return esc(text);
    var re = /([\u3400-\u9FFF]{1,8})\s+((?:[A-Za-züÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ']+\s*){1,8})/g;
    var out = '', last = 0, m;
    while ((m = re.exec(text)) !== null) {
      var han = m[1], pyPart = m[2].trim();
      var items = pyItems(pyPart);
      var sylCount = items ? items.filter(function (x) { return x.syl; }).length : -1;
      if (!items || sylCount !== Array.from(han).length || items.some(function (x) { return x.raw; })) continue;
      out += esc(text.slice(last, m.index));
      out += rubyZh(han, pyPart);
      last = m.index + m[0].length;
      re.lastIndex = last;
    }
    out += esc(text.slice(last));
    return out;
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
    if (listenAudioEl && listenAudioExamId === activeExam.exam_meta.id && state.phase === 'taking' && state.activeSection === 'listening') {
      if (listenAudioEl.currentTime > 0) state.listenTime = Math.max(state.listenTime || 0, listenAudioEl.currentTime);
      if (listenAudioEl.ended) state.listenEnded = true;
    }
    try {
      localStorage.setItem(STORE_PREFIX + activeExam.exam_meta.id, JSON.stringify({
        phase: state.phase,
        activeSection: state.activeSection,
        answers: state.answers,
        flags: state.flags,
        currentQ: state.currentQ || null,
        locked: state.locked || {},
        remaining: state.remaining,
        elapsedSec: state.elapsedSec,
        listenTime: state.listenTime || 0,
        listenEnded: !!state.listenEnded,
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
  /* Thứ tự mặc định chung: Đọc, Viết, Nghe cuối cùng (audio mô phỏng là AI tạo).
     Mọi luật phòng thi khác giữ như thi thật. */
  var SECTION_RANK = { reading: 0, writing: 1, listening: 2 };
  function getOverview(exam) {
    if (exam && exam.exam_meta && exam.exam_meta.section_order === 'as_listed' && Array.isArray(exam.exam_meta.sections_overview)) {
      return exam.exam_meta.sections_overview.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    }
    return (exam && exam.exam_meta && Array.isArray(exam.exam_meta.sections_overview))
      ? exam.exam_meta.sections_overview.slice().sort(function (a, b) {
          var ra = SECTION_RANK[a.id], rb = SECTION_RANK[b.id];
          if (ra !== undefined && rb !== undefined && ra !== rb) return ra - rb;
          return (a.order || 0) - (b.order || 0);
        })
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
  function nextSectionAfter(secId) {
    var ov = getOverview(activeExam).filter(function (x) { return isSectionActive(activeExam, x.id); });
    var idx = ov.findIndex(function (x) { return x.id === secId; });
    for (var i = idx + 1; i < ov.length; i++) {
      if (!(state.locked && state.locked[ov[i].id])) return ov[i];
    }
    return null;
  }
  function onSectionTimeUp(secId) {
    var nextSec = nextSectionAfter(secId);
    if (nextSec) {
      state.locked = state.locked || {};
      state.locked[secId] = true;
      state.activeSection = nextSec.id;
      state.currentQ = null;
      saveCurrent();
      renderExamView();
      showToast('本部分考试时间已到，系统已自动进入下一部分：' + nextSec.name_zh + '。');
    } else {
      submitExam(true);
      showToast('考试时间已到，系统已自动提交试卷。');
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
    if (state && state.phase === 'taking') saveCurrent();
    activeCourseId = null;
    activeExam = null;
    activeExamMeta = null;
    state = null;
    resetListeningAudio();
    document.body.classList.remove('exam-focus-mode');
    if (hubEl) hubEl.hidden = false;
    if (rootEl) { rootEl.hidden = true; rootEl.innerHTML = ''; }
    window.scrollTo({ top: 0 });
  }

  function openCourseList(courseId, pushUrl) {
    stopTimer();
    if (state && state.phase === 'taking') saveCurrent();
    activeExam = null;
    activeExamMeta = null;
    state = null;
    resetListeningAudio();
    activeCourseId = courseId;
    document.body.classList.add('exam-focus-mode');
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
        rootEl.innerHTML = '<div class="ibt-loading">正在加载试卷…</div>';
      }
      fetch(found.file + '?v=20261219wb12')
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
            rootEl.innerHTML = '<div class="ibt-error"><h3>试卷加载失败</h3><button class="ibt-btn-primary" type="button" data-ibt-back-list>返回试卷列表</button></div>';
          }
        });
    });
  }

  function ensureManifest(cb) {
    if (manifest) { cb(manifest); return; }
    fetch(MANIFEST_URL + '?v=20261219wb12')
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

    var isWbCourse = course.unit_vi === 'bài';
    var cards = (course.exams || []).map(function (ex) {
      var isReady = ex.status === 'active';
      var saved = isReady ? loadSaved(ex.id) : null;
      var statusPill = isReady
        ? '<span class="ibt-pill is-ready">Sẵn sàng</span>'
        : '<span class="ibt-pill is-soon">Sắp ra mắt</span>';
      var progressNote = '';
      var btnLabel = isReady ? (isWbCourse ? 'Vào làm bài' : 'Vào phòng thi') : 'Chưa mở';
      if (saved && saved.phase === 'review' && saved.summary) {
        progressNote = '<div class="ibt-ex-saved is-done">Lần gần nhất: Trắc nghiệm <strong>' + saved.summary.correct + '/' + saved.summary.total + '</strong> (' + saved.summary.pct + '%) · Viết ' + saved.summary.writeDone + '/' + saved.summary.writeTotal + '</div>';
        btnLabel = isWbCourse ? 'Xem lại / Làm lại' : 'Xem lại / Thi lại';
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
          '<span>' + (isReady ? (fmtMinutes(ex.active_duration_minutes) + ' phút') : 'Đang biên soạn') + '</span>' +
        '</div>' +
        progressNote +
        (isReady
          ? '<button class="ibt-btn-primary ibt-enter-btn" type="button" data-ibt-open-exam="' + esc(ex.id) + '">' + btnLabel + '</button>'
          : '<button class="ibt-btn-secondary ibt-enter-btn" type="button" disabled>Chưa mở</button>') +
      '</article>';
    }).join('');

    rootEl.innerHTML =
      '<div class="ibt-list-view">' +
        '<div class="ibt-topbar">' +
          '<div class="ibt-topbar-left"><span class="ibt-sys-title">汉语网络考试（HSK' + esc(course.level_zh || '四级') + '）</span><span class="ibt-sys-sub">Hệ thống thi máy HSK · Mô phỏng</span></div>' +
          '<div class="ibt-topbar-right"><span class="ibt-cand-chip">考生：' + esc(candidateName()) + '</span></div>' +
        '</div>' +
        '<div class="ibt-list-head">' +
          '<button class="ibt-back-link" type="button" data-ibt-back-hub>← Tất cả các kỳ thi</button>' +
          '<div class="ibt-list-title-row">' +
            '<div>' +
              '<h1>' + esc(course.title_vi) + '</h1>' +
              '<p class="ibt-list-sub">' + esc(course.subtitle_vi) + '</p>' +
              '<p class="ibt-list-ibt-line">Giao diện mô phỏng phòng thi máy tính HSK iBT thật.</p>' +
            '</div>' +
            '<span class="ibt-pill is-ready">Đã mở ' + activeCnt + '/' + totalCnt + ' ' + esc(course.unit_vi || 'đề') + '</span>' +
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
      /* Khôi phục bài dở: vào phần chưa khóa đầu tiên theo thứ tự hiện tại,
         giữ nguyên đáp án, cờ đánh dấu, phần đã khóa và thời gian còn lại. */
      var firstUnlocked = (getOverview(exam).find(function (s) {
        return isSectionActive(exam, s.id) && !(saved.locked && saved.locked[s.id]);
      }) || {}).id;
      state = {
        phase: saved.phase === 'review' ? 'review' : 'intro',
        hasDraft: saved.phase === 'taking',
        activeSection: (saved.phase === 'taking' && firstUnlocked) ? firstUnlocked : (saved.activeSection || firstActive),
        answers: saved.answers || {},
        flags: saved.flags || {},
        currentQ: saved.currentQ || null,
        locked: saved.locked || {},
        remaining: Object.assign(freshRemaining(exam), saved.remaining || {}),
        elapsedSec: saved.elapsedSec || 0,
        listenTime: typeof saved.listenTime === 'number' ? saved.listenTime : 0,
        listenEnded: !!saved.listenEnded,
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
        listenTime: 0,
        listenEnded: false,
        submittedAt: null,
        summary: null,
        paused: false,
        currentQ: null,
        locked: {},
        reviewFilter: 'all',
        showPinyin: {},
        showPromptVi: {},
        showWordBankPy: false
      };
    }
  }

  function resetListeningAudio() {
    /* Lượt thi mới phải có băng mới: phần tử audio cũ sau khi phát hết giữ
       trạng thái ended và currentTime ở cuối băng, setupListeningAudio thấy
       ended nên không phát lại, làm lại đề vào Nghe sẽ im lặng. Bỏ hẳn phần
       tử cũ để lượt mới tạo audio mới, phát từ đầu một lần như thi thật. */
    if (listenAudioEl) {
      try { listenAudioEl.pause(); } catch (e) {}
      if (listenAudioEl.parentNode) listenAudioEl.parentNode.removeChild(listenAudioEl);
    }
    listenAudioEl = null;
    listenAudioExamId = null;
    listenAutoQ = null;
  }

  function resetExamAndStart() {
    if (!activeExam) return;
    clearSaved(activeExam.exam_meta.id);
    resetListeningAudio();
    var firstActive = (getOverview(activeExam).find(function (s) { return isSectionActive(activeExam, s.id); }) || { id: 'reading' }).id;
    state = {
      phase: 'taking',
      hasDraft: false,
      activeSection: firstActive,
      answers: {},
      flags: {},
      remaining: freshRemaining(activeExam),
      elapsedSec: 0,
      listenTime: 0,
      listenEnded: false,
      submittedAt: null,
      summary: null,
      paused: false,
      currentQ: null,
      locked: {},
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
      document.body.classList.add('exam-focus-mode');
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
        '<td><strong>' + esc(s.name_zh) + '</strong></td>' +
        '<td>第' + s.question_range[0] + '-' + s.question_range[1] + '题</td>' +
        '<td>' + s.question_count + '题</td>' +
        '<td>' + fmtMinutes(s.duration_minutes) + '分钟</td>' +
        '<td>' + (active ? '<span class="ibt-pill is-ready">准备就绪</span>' : '<span class="ibt-pill is-pending">等待音频</span>') + '</td>' +
      '</tr>';
    }).join('');

    var draftHtml = '';
    if (state.hasDraft) {
      var c = countAnswered(activeExam, state.answers);
      draftHtml = '<div class="ibt-intro-draft">您有一份未完成的试卷（已答 <strong>' + c.doneAll + '/' + c.totalAll + '</strong> 题）。您可以继续作答，或重新开始。</div>';
    }

    rootEl.innerHTML =
      '<div class="ibt-topbar">' +
        '<div class="ibt-topbar-left"><span class="ibt-sys-title">汉语网络考试（HSK' + levelZh() + '）</span></div>' +
        '<div class="ibt-topbar-right"><span class="ibt-cand-chip">考生：' + esc(candidateName()) + '</span></div>' +
      '</div>' +
      '<div class="ibt-intro">' +
        '<button class="ibt-back-link" type="button" data-ibt-back-list>← 返回试卷列表</button>' +
        '<div class="ibt-intro-card">' +
          '<div class="ibt-cand-box">' +
            '<div class="ibt-cand-head">考生信息</div>' +
            '<div class="ibt-cand-grid">' +
              '<div><span>姓名</span><strong>' + esc(candidateName()) + '</strong></div>' +
              '<div><span>准考证号</span><strong>未填写</strong></div>' +
              '<div><span>考试级别</span><strong>HSK' + esc(meta.level_zh || '四级') + '</strong></div>' +
              '<div><span>考试形式</span><strong>网络考试</strong></div>' +
            '</div>' +
          '</div>' +
          '<h1 class="ibt-intro-zh">' + esc(meta.title) + '</h1>' +
          '<div class="ibt-intro-stats">' +
            '<div class="ibt-istat"><strong>' + meta.active_questions + '/' + meta.total_questions + '</strong><span>题目总数</span></div>' +
            '<div class="ibt-istat"><strong>' + fmtMinutes(meta.active_duration_minutes) + '分钟</strong><span>考试时间</span></div>' +
            '<div class="ibt-istat"><strong>' + esc(meta.scope_zh || '第1-10课') + '</strong><span>考试范围</span></div>' +
          '</div>' +
          '<div class="ibt-tbl-wrap">' +
            '<table class="ibt-tbl">' +
              '<thead><tr><th>考试部分</th><th>题号范围</th><th>题量</th><th>时间</th><th>状态</th></tr></thead>' +
              '<tbody>' + rows + '</tbody>' +
            '</table>' +
          '</div>' +
          '<p class="ibt-intro-note">' + esc(meta.section_order_note_zh || '考试顺序：阅读、写作，最后听力（第39-70题）。听力录音只播放一次，不能倒回。') + '</p>' +
          '<div class="ibt-rules">' +
            '<div class="ibt-cand-head">考场须知</div>' +
            '<ol>' +
              '<li>考试计时由系统控制，剩余时间显示在屏幕上方。</li>' +
              '<li>每部分考试结束后，系统自动进入下一部分，不能返回上一部分。</li>' +
              '<li>点击右上角“交卷”按钮，考试结束，无法继续作答。</li>' +
              '<li>不确定的题目可点击星号标记，稍后再回来检查。</li>' +
              '<li>听力录音只播放一次，不能暂停、倒回或快进。</li>' +
              '<li>点击底部“答题卡”可查看作答进度。</li>' +
            '</ol>' +
          '</div>' +
          draftHtml +
          '<div class="ibt-intro-actions">' +
            (state.hasDraft
              ? '<button class="ibt-btn-primary" type="button" id="ibtResumeBtn">继续考试</button><button class="ibt-btn-secondary" type="button" id="ibtFreshBtn">重新开始</button>'
              : '<button class="ibt-btn-primary" type="button" id="ibtStartBtn">进入考试</button>') +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* ---------- Exam shell helpers (real iBT layout) ---------- */
  function sectionQuestions(secId) {
    var ov = getOverview(activeExam).find(function (x) { return x.id === secId; });
    if (!ov || !isSectionActive(activeExam, secId)) return [];
    var out = [];
    for (var n = ov.question_range[0]; n <= ov.question_range[1]; n++) out.push(n);
    return out;
  }
  function ensureCurrentQ() {
    var qs = sectionQuestions(state.activeSection);
    if (!qs.length) { state.currentQ = null; return; }
    if (!state.currentQ || qs.indexOf(state.currentQ) < 0) state.currentQ = qs[0];
  }
  function renderToc() {
    var ov = getOverview(activeExam);
    var html = '<div class="ibt-toc"><div class="ibt-toc-head">题目列表</div>';
    ov.forEach(function (sec) {
      var active = isSectionActive(activeExam, sec.id);
      var locked = !!(state.locked && state.locked[sec.id]);
      var isCur = state.activeSection === sec.id;
      html += '<div class="ibt-toc-sec' + (isCur ? ' is-cur' : '') + (locked ? ' is-locked' : '') + '">' +
        '<div class="ibt-toc-sec-head"><span>' + esc(sec.name_zh) + '</span><span class="ibt-toc-range">' + sec.question_range[0] + '-' + sec.question_range[1] + '</span></div>';
      if (!active) {
        html += '<div class="ibt-toc-pending">等待音频</div>';
      } else {
        html += '<div class="ibt-toc-grid">';
        for (var n = sec.question_range[0]; n <= sec.question_range[1]; n++) {
          var done = state.answers[n] !== undefined && String(state.answers[n]).trim() !== '';
          var flagged = !!state.flags[n];
          var cls = 'ibt-toc-cell' + (done ? ' is-done' : '') + (flagged ? ' is-flagged' : '') + (isCur && state.currentQ === n ? ' is-current' : '');
          html += '<button type="button" class="' + cls + '" data-ibt-jump="' + n + '" data-ibt-jump-sec="' + esc(sec.id) + '"' + (locked || !isCur ? ' disabled' : '') + ' title="第' + n + '题">' +
            '<span class="ibt-toc-num">' + n + '</span>' +
            (done ? '<span class="ibt-toc-pen" aria-hidden="true">✎</span>' : '') +
            (flagged ? '<span class="ibt-toc-star" aria-hidden="true">★</span>' : '') +
          '</button>';
        }
        html += '</div>';
      }
      html += '</div>';
    });
    html += '<div class="ibt-toc-legend"><span><i class="ibt-toc-pen">✎</i> 已答</span><span><i class="ibt-toc-star">★</i> 标记</span></div></div>';
    return html;
  }
  function applyExamPaging() {
    if (!state || state.phase !== 'taking') return;
    ensureCurrentQ();
    var cur = state.currentQ;
    $$('.ibt-qcard, .ibt-ins-row').forEach(function (el) {
      el.style.display = (el.id === 'ibt-q-' + cur) ? '' : 'none';
    });
    $$('.ibt-group, .ibt-part, .ibt-multi-card').forEach(function (el) {
      el.style.display = el.querySelector('#ibt-q-' + cur) ? '' : 'none';
    });
    $$('.ibt-sec-foot').forEach(function (el) { el.style.display = 'none'; });
    $$('[data-ibt-example-first]').forEach(function (el) {
      el.style.display = (String(cur) === el.getAttribute('data-ibt-example-first')) ? '' : 'none';
    });
    var main = $('.ibt-main');
    if (main) main.scrollTop = 0;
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
        '<span class="ibt-sec-meta">' + (pending ? '等待音频' : ('第' + s.question_range[0] + '-' + s.question_range[1] + '题')) + '</span>' +
      '</button>';
    }).join('');

    ensureCurrentQ();
    var curSec = ov.find(function (x) { return x.id === state.activeSection; }) || {};
    var rightControls = isReview
      ? '<span class="ibt-prog-pill">Chế độ xem lại</span>' +
        '<button type="button" class="ibt-exit-btn" id="ibtExitBtn" data-ibt-back-list>Thoát · Về danh sách bài</button>' +
        '<button type="button" class="ibt-btn-secondary ibt-btn-sm" id="ibtRetakeBtn">Làm lại đề</button>'
      : '<div class="ibt-timer" id="ibtTimerBox" title="剩余时间">' +
          '<span class="ibt-timer-lbl">剩余时间</span>' +
          '<strong class="ibt-timer-val" id="ibtTimerVal">' + (isSectionActive(activeExam, state.activeSection) ? fmtTime(state.remaining[state.activeSection]) : '--:--') + '</strong>' +
        '</div>' +
        '<button type="button" class="ibt-btn-submit ibt-btn-sm" id="ibtSubmitBtn">交卷</button>';

    var resultBanner = isReview ? renderResultBanner() : '';
    var mainBody = '';
    if (state.activeSection === 'reading') mainBody = renderReadingSection();
    else if (state.activeSection === 'writing') mainBody = renderWritingSection();
    else if (state.activeSection === 'listening') mainBody = renderListeningSection();

    var pauseVeil = '';
    var secQs = sectionQuestions(state.activeSection);
    var qIdx = secQs.indexOf(state.currentQ);
    var isLastQ = qIdx >= 0 && qIdx === secQs.length - 1;
    var nextSecObj = nextSectionAfter(state.activeSection);
    var bottomBar = isReview ? '' :
      '<div class="ibt-bottombar">' +
        '<button type="button" class="ibt-nav-btn" id="ibtSheetBtn">答题卡</button>' +
        '<span class="ibt-bottom-pos">第 ' + (state.currentQ || '-') + ' 题 / 共 ' + counts.totalAll + ' 题</span>' +
        '<button type="button" class="ibt-nav-btn ibt-flag-nav' + (state.flags[state.currentQ] ? ' active' : '') + '" data-ibt-flag="' + state.currentQ + '">' + (state.flags[state.currentQ] ? '★ 已标记' : '☆ 标记') + '</button>' +
        '<button type="button" class="ibt-nav-btn" id="ibtPrevBtn"' + (qIdx <= 0 ? ' disabled' : '') + '>上一题</button>' +
        (isLastQ && nextSecObj
          ? '<button type="button" class="ibt-nav-btn is-next-sec" id="ibtNextSecBtn" data-next-sec="' + esc(nextSecObj.id) + '">进入下一部分</button>'
          : '<button type="button" class="ibt-nav-btn" id="ibtNextBtn"' + (isLastQ ? ' disabled' : '') + '>下一题</button>') +
      '</div>' +
      '<div class="ibt-sheet-overlay" id="ibtSheetOverlay" hidden><div class="ibt-sheet-pop">' +
        '<div class="ibt-sheet-pop-head"><span>答题卡</span><button type="button" class="ibt-nav-btn" id="ibtSheetClose">关闭</button></div>' +
        renderAnswerSheet() +
      '</div></div>';

    var keepAudio = listenAudioEl;
    if (keepAudio && keepAudio.parentNode) keepAudio.parentNode.removeChild(keepAudio);
    rootEl.innerHTML =
      '<div class="ibt-room">' +
        '<div class="ibt-topbar">' +
          '<div class="ibt-topbar-left">' +
            '<span class="ibt-sys-title">汉语网络考试（HSK' + levelZh() + '）</span>' +
            '<span class="ibt-sys-sub">' + esc(curSec.name_zh || '') + '</span>' +
          '</div>' +
          '<div class="ibt-topbar-right">' +
            '<span class="ibt-cand-chip">考生：' + esc(candidateName()) + '</span>' +
            rightControls +
          '</div>' +
        '</div>' +
        resultBanner +
        (isReview
          ? '<div class="ibt-shell">' +
              '<div class="ibt-main">' + mainBody + '</div>' +
              '<aside class="ibt-sidebar" aria-label="Phiếu trả lời">' + renderAnswerSheet() + '</aside>' +
            '</div>'
          : '<div class="ibt-shell is-taking">' +
              '<aside class="ibt-toc-wrap" aria-label="题目列表">' + renderToc() + '</aside>' +
              '<div class="ibt-main">' + mainBody + '</div>' +
            '</div>' + bottomBar) +
        pauseVeil +
        '<div class="ibt-modal-backdrop" id="ibtConfirmModal" hidden></div>' +
      '</div>';

    updateTimerDOM();
    applyExamPaging();
    setupListeningAudio();
  }

  /* ---------- Listening audio: play once, no seek/pause, auto-advance ---------- */
  function listeningQuestions() {
    var sec = activeExam && activeExam.sections && activeExam.sections.listening;
    var out = [];
    if (!sec) return out;
    (sec.parts || []).forEach(function (part) {
      (part.questions || []).forEach(function (q) { out.push(q); });
    });
    return out.sort(function (a, b) { return a.number - b.number; });
  }
  function setupListeningAudio() {
    var slot = $('#ibtListenSlot');
    if (!slot || !activeExam) return;
    var src = slot.getAttribute('data-src') || '';
    var isReview = state.phase === 'review';
    if (!listenAudioEl || listenAudioExamId !== activeExam.exam_meta.id) {
      listenAutoQ = null;
      listenAudioEl = document.createElement('audio');
      listenAudioEl.preload = 'auto';
      listenAudioExamId = activeExam.exam_meta.id;
      listenAudioEl.addEventListener('timeupdate', onListenTimeUpdate);
      listenAudioEl.addEventListener('pause', function () {
        if (state && state.phase === 'taking' && state.activeSection === 'listening' && !listenAudioEl.ended) {
          var p = listenAudioEl.play(); if (p && p.catch) p.catch(function () {});
        }
      });
      listenAudioEl.addEventListener('ended', function () {
        if (state && state.phase === 'taking' && state.activeSection === 'listening') {
          state.listenEnded = true;
          if (listenAudioEl && listenAudioEl.duration) state.listenTime = listenAudioEl.duration;
          saveCurrent();
        }
        var lbl = $('#ibtListenState');
        if (lbl) lbl.textContent = '听力录音播放完毕，请在本部分剩余时间内检查答案。';
      });
    }
    if (listenAudioEl.getAttribute('src') !== src) listenAudioEl.src = src;
    listenAudioEl.controls = isReview;
    listenAudioEl.className = 'ibt-listen-audio-el';
    slot.appendChild(listenAudioEl);
    updateListenProgress();
    if (!isReview && state.phase === 'taking' && state.activeSection === 'listening') {
      if (state.listenEnded || listenAudioEl.ended) {
        var lblDone = $('#ibtListenState');
        if (lblDone) lblDone.textContent = '听力录音播放完毕，请在本部分剩余时间内检查答案。';
        var barDone = $('#ibtListenBarFill');
        if (barDone) barDone.style.width = '100%';
      } else {
        var resumeT = (typeof state.listenTime === 'number' && state.listenTime > 0.5) ? state.listenTime : 0;
        var doPlay = function () {
          if (!listenAudioEl || !state || state.phase !== 'taking' || state.activeSection !== 'listening') return;
          if (resumeT > 0.5 && listenAudioEl.currentTime < resumeT - 0.5) {
            try {
              var cap = listenAudioEl.duration ? Math.max(0, listenAudioEl.duration - 0.2) : resumeT;
              listenAudioEl.currentTime = Math.min(resumeT, cap);
            } catch (e) {}
            updateListenProgress();
          }
          var pr = listenAudioEl.play();
          if (pr && pr.catch) pr.catch(function () {
            var lbl = $('#ibtListenState');
            if (lbl) lbl.textContent = '录音即将播放，请点击页面开始播放。';
          });
        };
        if (resumeT > 0.5 && listenAudioEl.readyState < 1) {
          listenAudioEl.addEventListener('loadedmetadata', doPlay, { once: true });
          try { listenAudioEl.load(); } catch (e) {}
        } else {
          doPlay();
        }
      }
    }
  }
  function updateListenProgress() {
    var bar = $('#ibtListenBarFill');
    if (bar && listenAudioEl && listenAudioEl.duration) {
      bar.style.width = Math.min(100, (listenAudioEl.currentTime / listenAudioEl.duration) * 100) + '%';
    }
  }
  function currentListenTarget() {
    if (!listenAudioEl) return null;
    var t = listenAudioEl.currentTime;
    var target = null;
    listeningQuestions().forEach(function (q) {
      if (typeof q.audio_start_sec === 'number' && q.audio_start_sec <= t) {
        if (!target || q.audio_start_sec > target.audio_start_sec) target = q;
      }
    });
    return target;
  }
  function syncListenFollow() {
    // Thí sinh tự nhảy câu: nhảy đúng câu băng đang phát thì bám lại để tự
    // chuyển tiếp kể cả qua cụm; nhảy câu khác thì thôi bám, màn hình ở yên.
    if (!state || state.activeSection !== 'listening') return;
    var target = currentListenTarget();
    if (!target) { listenAutoQ = null; return; }
    listenAutoQ = (state.currentQ === target.number) ? target.number : -1;
  }
  function onListenTimeUpdate() {
    updateListenProgress();
    if (!state || state.phase !== 'taking' || state.activeSection !== 'listening' || !listenAudioEl) return;
    if (listenAudioEl.currentTime > 0) {
      state.listenTime = Math.max(state.listenTime || 0, listenAudioEl.currentTime);
      if (Math.abs(state.listenTime - lastSavedListenT) >= 3) {
        lastSavedListenT = state.listenTime;
        saveCurrent();
      }
    }
    var target = currentListenTarget();
    if (!target || !state.currentQ) return;
    if (target.number === state.currentQ) { listenAutoQ = target.number; return; }
    // Chỉ tự chuyển câu khi thí sinh đang bám theo băng. Nếu thí sinh tự ấn
    // về câu cũ để chọn lại, băng vẫn phát tiếp nhưng màn hình ở yên câu đó,
    // không giật về câu băng đang phát, đúng như thi thật.
    var following = listenAutoQ === null || state.currentQ === listenAutoQ;
    if (following && target.number > state.currentQ) {
      listenAutoQ = target.number;
      state.currentQ = target.number;
      saveCurrent();
      renderRoomScreen();
    }
  }

  /* ---------- Result Summary Banner ---------- */
  function renderResultBanner() {
    var sum = state.summary;
    if (!sum) return '';
    var wrongCnt = sum.total - sum.correct;
    var readingScale = sum.total ? Math.round((sum.correct / sum.total) * 100) : 0;
    var filterBar = (state.activeSection === 'reading' || state.activeSection === 'listening')
      ? '<div class="ibt-filter-bar" role="group" aria-label="Lọc câu hỏi">' +
          '<button type="button" class="ibt-filter-btn' + (state.reviewFilter === 'all' ? ' active' : '') + '" data-ibt-filter="all">Tất cả (' + sum.total + ')</button>' +
          '<button type="button" class="ibt-filter-btn' + (state.reviewFilter === 'wrong' ? ' active' : '') + '" data-ibt-filter="wrong">Chỉ câu sai (' + wrongCnt + ')</button>' +
          '<button type="button" class="ibt-filter-btn' + (state.reviewFilter === 'correct' ? ' active' : '') + '" data-ibt-filter="correct">Câu đúng (' + sum.correct + ')</button>' +
        '</div>'
      : '';

    return '<section class="ibt-result">' +
      '<div class="ibt-result-head">' +
        '<div>' +
          '<span class="ibt-pill is-ready">Đã nộp bài · Tự động chấm điểm Nghe và Đọc</span>' +
          '<h2>Kết quả bài thi mô phỏng</h2>' +
        '</div>' +
        '<div class="ibt-result-actions">' +
          (sum.writeTotal ? '<button type="button" class="ibt-btn-secondary ibt-btn-sm" data-ibt-sec="writing">Đối chiếu phần Viết</button>' : '') +
          '<button type="button" class="ibt-btn-secondary ibt-btn-sm" data-ibt-back-list>Thoát · Về danh sách bài</button>' +
          '<button type="button" class="ibt-btn-primary ibt-btn-sm" id="ibtRetakeBtn2">Làm lại đề này</button>' +
        '</div>' +
      '</div>' +
      '<div class="ibt-result-grid">' +
        '<div class="ibt-rstat is-highlight"><strong>' + sum.correct + '/' + sum.total + '</strong><span>Nghe và Đọc đúng (' + sum.pct + '%)</span></div>' +
        '<div class="ibt-rstat"><strong>' + readingScale + '/100</strong><span>Quy đổi thang 100 Nghe và Đọc</span></div>' +
        (sum.writeTotal ? '<div class="ibt-rstat"><strong>' + sum.writeDone + '/' + sum.writeTotal + '</strong><span>Phần Viết (tự đối chiếu mẫu)</span></div>' : '') +
        '<div class="ibt-rstat"><strong>' + fmtDurationVi(state.elapsedSec) + '</strong><span>Thời gian làm bài</span></div>' +
        ((activeExam.exam_meta.lb)
          ? (sum.lbPoints === -1
            ? '<div class="ibt-rstat"><strong>' + sum.correct + ' điểm</strong><span>Đăng nhập để nhận điểm bảng xếp hạng</span></div>'
            : '<div class="ibt-rstat is-highlight"><strong>+' + sum.lbPoints + ' điểm</strong><span>Bảng xếp hạng theo số câu đúng, chỉ cộng phần vượt kỷ lục của bài này</span></div>')
          : (sum.lbPoints === -1
            ? '<div class="ibt-rstat"><strong>' + sum.correct + ' điểm</strong><span>Đăng nhập để nhận điểm bảng xếp hạng</span></div>'
            : '<div class="ibt-rstat is-highlight"><strong>+' + sum.lbPoints + ' điểm</strong><span>Bảng xếp hạng theo số câu đúng, kỷ lục đề này ' + (sum.lbBest || sum.correct) + ' điểm, chỉ cộng phần vượt kỷ lục</span></div>')) +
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
          '<div class="ibt-sheet-sec-head"><strong>' + esc(s.name_zh) + '</strong><span>第' + s.question_range[0] + '-' + s.question_range[1] + '题</span></div>' +
          '<p class="ibt-sheet-pending-note">等待音频</p>' +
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
        var jumpable = isReview || s.id === state.activeSection;
        cells.push('<button type="button" class="' + cls + '" data-ibt-jump="' + n + '" data-ibt-jump-sec="' + esc(s.id) + '"' + (jumpable ? '' : ' disabled') + ' title="第' + n + '题">' + n + '</button>');
      }
      return '<div class="ibt-sheet-sec">' +
        '<div class="ibt-sheet-sec-head"><strong>' + esc(s.name_zh) + '</strong><span>' + s.question_range[0] + '–' + s.question_range[1] + '</span></div>' +
        '<div class="ibt-sheet-grid">' + cells.join('') + '</div>' +
      '</div>';
    }).join('');

    var legend = isReview
      ? '<div class="ibt-legend"><span><i class="dot is-right"></i>Đúng</span><span><i class="dot is-wrong"></i>Sai</span><span><i class="dot is-self"></i>Tự đối chiếu</span></div>'
      : '<div class="ibt-legend"><span><i class="dot"></i>未答</span><span><i class="dot is-done"></i>已答</span><span><i class="dot is-flagged"></i>标记</span></div>';

    return '<div class="ibt-sheet">' +
      '<div class="ibt-sheet-title">' + (isReview ? 'Phiếu trả lời · 答题卡' : '答题卡') + '</div>' +
      legend +
      sectionsHtml +
      (!isReview ? '<button type="button" class="ibt-btn-submit ibt-sheet-submit" id="ibtSubmitBtnSide">交卷</button>' : '') +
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
      (expVi ? '<p class="ibt-explain-vi">' + rubyExplain(expVi) + '</p>' : '') +
      (expZh ? '<p class="ibt-explain-zh">' + rubyExplain(expZh) + '</p>' : '') +
    '</div>';
  }

  function renderFlagBtn(qNum) {
    if (state.phase === 'review') return '';
    var on = !!state.flags[qNum];
    return '<button type="button" class="ibt-flag-btn' + (on ? ' active' : '') + '" data-ibt-flag="' + qNum + '" aria-pressed="' + (on ? 'true' : 'false') + '" title="标记">' + (on ? '★ 已标记' : '☆ 标记') + '</button>';
  }

  /* ---------- Render Section 1: Reading (1–32) ---------- */
  function renderReadingSection() {
    var sec = activeExam.sections.reading;
    if (!sec) return '';
    var isReview = state.phase === 'review';
    var html = '<div class="ibt-sec-banner"><h2>' + esc(sec.title_zh) + '</h2>' + (state.phase === 'review' ? '<p>' + esc(sec.title_vi) + '</p>' : '') + '</div>';
    var visibleCount = 0;

    (sec.parts || []).forEach(function (part) {
      var partBody = '';

      if ((part.groups || []).some(function (g) { return g.word_bank; })) {
        // Part 1: Word bank groups (1–5 sentence, 6–10 dialogue)
        (part.groups || []).forEach(function (g) {
          var usedKeys = {};
          var usedByQ = {};
          (g.questions || []).forEach(function (q) {
            if (state.answers[q.number]) {
              usedKeys[state.answers[q.number]] = true;
              if (!usedByQ[state.answers[q.number]]) usedByQ[state.answers[q.number]] = q.number;
            }
          });
          var wordMap = {};
          (g.word_bank || []).forEach(function (w) { wordMap[w.key] = w; });
          var isImgBank = (g.word_bank || []).some(function (w) { return w.image_path; });
          var isClozePassage = !isImgBank && (g.questions || []).some(function (q) { return q.prompt && q.prompt.indexOf('＿＿') >= 0; });
          var groupQNums = (g.questions || []).map(function (q) { return q.number; });
          var exKey = exampleKeyOf(g.example, g.questions || [], (g.word_bank || []).map(function (w) { return w.key; }));
          if (exKey) (g.questions || []).forEach(function (q) { if (state.answers[q.number] === exKey) delete state.answers[q.number]; });

          var qsHtml = (g.questions || []).map(function (q) {
            if (!shouldShowReviewItem(q.number, q.answer)) return '';
            visibleCount++;
            var picked = state.answers[q.number] || '';
            var fillTag = isClozePassage
              ? (picked
                ? '<span class="ibt-cloze-cur is-filled' + (isReview ? (picked === q.answer ? ' is-ok' : ' is-bad') : '') + '">' + q.number + ' · ' + esc(picked) + '</span>'
                : '<span class="ibt-cloze-cur">第' + q.number + '题</span>')
              : (picked
                ? '<span class="ibt-blank-filled' + (isReview ? (picked === q.answer ? ' is-ok' : ' is-bad') : '') + '">（ ' + esc(picked) + (wordMap[picked] ? ' · ' + esc(wordMap[picked].word) : '') + ' ）</span>'
                : '<span class="ibt-blank-slot">（　　）</span>');

            var stemHtml = '';
            if (q.dialogue && q.dialogue.length) {
              stemHtml = '<div class="ibt-dlg">' + q.dialogue.map(function (ln) {
                var txt = esc(ln.text).replace(/（\s+）/g, fillTag);
                return '<div class="ibt-dlg-line"><span class="ibt-dlg-spk">' + esc(ln.speaker) + '：</span><span>' + txt + '</span></div>';
              }).join('') + '</div>';
            } else if (isClozePassage) {
              var pHtml = rubyZh(q.prompt, q.prompt_py);
              if (exKey && wordMap[exKey] && wordMap[exKey].word) {
                var exEsc = esc(wordMap[exKey].word);
                pHtml = pHtml.replace(exEsc, '<span class="ibt-cloze-ex"><span class="ibt-cloze-ex-tag">例如 ' + esc(exKey) + '</span>' + exEsc + '</span>');
              }
              var blankIdx = 0;
              pHtml = pHtml.replace(/(（\s+）|＿＿)/g, function (tok) {
                var slotNum = groupQNums[blankIdx++];
                if (tok.charAt(0) === '（') return fillTag;
                if (!slotNum) return '<span class="ibt-cloze-other">＿＿</span>';
                var oPicked = state.answers[slotNum] || '';
                return '<button type="button" class="ibt-cloze-other' + (oPicked ? ' is-filled' : '') + '" data-ibt-jump="' + slotNum + '" data-ibt-jump-sec="reading">' + slotNum + (oPicked ? (' · ' + esc(oPicked)) : '') + '</button>';
              });
              stemHtml = '<p class="ibt-q-zh ibt-cloze-passage">' + pHtml + '</p>';
            } else {
              stemHtml = '<p class="ibt-q-zh' + (isImgBank ? ' is-pic-stem' : '') + '">' + rubyZh(q.prompt, q.prompt_py).replace(/（\s+）/g, fillTag) + '</p>';
            }

            var optsHtml;
            if (isImgBank) {
              optsHtml = '<div class="ibt-pic-opts">' + (g.word_bank || []).map(function (w) {
                var cls = 'ibt-pic-opt' + (w.key === exKey ? ' is-example' : '');
                if (isReview) {
                  if (w.key === q.answer) cls += ' is-right';
                  else if (w.key === picked && picked !== q.answer) cls += ' is-wrong';
                } else if (w.key === picked) {
                  cls += ' active';
                }
                return '<button type="button" class="' + cls + '"' + (w.key === exKey ? ' disabled aria-disabled="true" title="例如"' : ' data-ibt-ans="' + q.number + ':' + esc(w.key) + '"') + (isReview ? ' disabled' : '') + ' aria-label="' + esc(w.key) + (w.key === exKey ? ' 例如' : '') + '">' +
                  '<span class="ibt-pic-key">' + esc(w.key) + '</span>' + (w.key === exKey ? '<span class="ibt-ex-tag">例如</span>' : '') +
                  '<img class="ibt-pic-img" src="' + esc(resolveImgPath(w.image_path)) + '" alt="' + esc(w.key) + '" loading="lazy">' +
                '</button>';
              }).join('') + '</div>';
            } else {
              optsHtml = '<div class="ibt-key-row">' + (g.word_bank || []).map(function (w) {
                var cls = 'ibt-key-btn' + (w.key === exKey ? ' is-example' : '');
                if (isReview) {
                  if (w.key === q.answer) cls += ' is-right';
                  else if (w.key === picked && picked !== q.answer) cls += ' is-wrong';
                } else if (w.key === picked) {
                  cls += ' active';
                }
                return '<button type="button" class="' + cls + '"' + (w.key === exKey ? ' disabled aria-disabled="true" title="例如"' : ' data-ibt-ans="' + q.number + ':' + esc(w.key) + '"') + (isReview ? ' disabled' : '') + '>' + esc(w.key) + (w.key === exKey ? '<span class="ibt-ex-tag">例如</span>' : '') + '</button>';
              }).join('') + '</div>';
            }

            return '<div class="ibt-qcard" id="ibt-q-' + q.number + '">' +
              '<div class="ibt-qcard-head"><span class="ibt-qnum">' + (isReview ? ('Câu ' + q.number) : ('第' + q.number + '题')) + '</span>' + renderFlagBtn(q.number) + '</div>' +
              stemHtml +
              optsHtml +
              renderReviewExplain(q.number, q.answer, q.explanation_vi, q.explanation_zh, q.source_lessons) +
            '</div>';
          }).join('');

          if (!qsHtml) return;

          var wbItems = (g.word_bank || []).map(function (w) {
            var isUsed = !isReview && !!usedKeys[w.key];
            if (w.image_path) {
              return '<div class="ibt-wb-chip is-img' + (isUsed ? ' is-used' : '') + (w.key === exKey ? ' is-example' : '') + '">' +
                '<span class="ibt-wb-key">' + esc(w.key) + '</span>' +
                '<img class="ibt-wb-img" src="' + esc(resolveImgPath(w.image_path)) + '" alt="' + esc(w.key) + '" loading="lazy">' +
              '</div>';
            }
            return '<div class="ibt-wb-chip' + (isUsed ? ' is-used' : '') + (w.key === exKey ? ' is-example' : '') + '">' +
              '<span class="ibt-wb-key">' + esc(w.key) + '</span>' +
              '<span class="ibt-wb-word">' + rubyZh(w.word, w.pinyin, state.showWordBankPy) + '</span>' +
              (w.key === exKey ? '<span class="ibt-ex-tag">例如</span>' : (isClozePassage && isUsed && usedByQ[w.key] ? '<span class="ibt-wb-used-tag">第' + usedByQ[w.key] + '题</span>' : '')) +
            '</div>';
          }).join('');

          var exHtml = '';
          var exAttr = (isImgBank && (g.questions || []).length) ? ' data-ibt-example-first="' + g.questions[0].number + '"' : '';
          if (g.example) {
            if (g.example.dialogue) {
              exHtml = '<div class="ibt-ex-box"><span class="ibt-ex-lbl">例如</span><div class="ibt-ex-body">' +
                g.example.dialogue.map(function (ln) { return '<div><strong>' + esc(ln.speaker) + '：</strong>' + esc(ln.text) + '</div>'; }).join('') +
              '</div></div>';
            } else if (g.example.prompt) {
              exHtml = '<div class="ibt-ex-box"' + exAttr + '><span class="ibt-ex-lbl">例如</span><div class="ibt-ex-body">' + rubyZh(String(g.example.prompt).replace(/^例如[：:]\s*/, ''), String(g.example.prompt_py || '').replace(/^Lìrú[：:]\s*/i, '')) + '</div></div>';
            }
          }

          if (isImgBank) {
            partBody += '<div class="ibt-group">' + exHtml + '<div class="ibt-qlist">' + qsHtml + '</div></div>';
            return;
          }
          partBody += '<div class="ibt-group">' +
            '<div class="ibt-wb-sticky">' +
              '<div class="ibt-wb-head">' +
                '<strong>' + rubyZh(g.instruction_zh, g.instruction_py) + '</strong>' +
                (isReview ? '<button type="button" class="ibt-mini-toggle" data-ibt-wb-py>' + (state.showWordBankPy ? 'Ẩn Pinyin gợi ý' : 'Hiện Pinyin gợi ý') + '</button>' : '') +
              '</div>' +
              '<div class="ibt-wb-grid' + (isClozePassage && (g.word_bank || []).length === 4 ? ' is-cloze-4' : '') + '">' + wbItems + '</div>' +
              exHtml +
            '</div>' +
            '<div class="ibt-qlist">' + qsHtml + '</div>' +
          '</div>';
        });
      } else if ((part.groups || []).length) {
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
                '<div class="ibt-multi-head"><span>' + (isReview ? ('Đoạn văn · Câu ' + p.question_range[0] + '–' + p.question_range[1]) : ('第' + p.question_range[0] + '-' + p.question_range[1] + '题')) + '</span>' + (isReview ? renderLessonsBadges(p.source_lessons) : '') + '</div>' +
                '<p class="ibt-passage">' + esc(p.passage) + '</p>' +
                '<div class="ibt-multi-qs">' + subQs + '</div>' +
              '</div>';
            }).join('');
          }
          if (groupHtml) {
            partBody += '<div class="ibt-group"><div class="ibt-group-subhead">' + rubyZh(g.instruction_zh, g.instruction_py) + '</div><div class="ibt-qlist">' + groupHtml + '</div></div>';
          }
        });
      } else if ((part.passages || []).length) {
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
                '<span class="ibt-qnum">' + (isReview ? ('Chỗ trống (' + q.number + ')') : ('第' + q.number + '题')) + '</span>' +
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
          '<div class="ibt-part-head"><h3>' + esc(part.title_zh) + '</h3>' + '<p>' + rubyZh(part.instruction_zh, part.instruction_py) + (isReview && part.instruction_vi ? ' · ' + esc(part.instruction_vi) : '') + '</p></div>' +
          partBody +
        '</section>';
      }
    });

    if (isReview && visibleCount === 0) {
      html += '<div class="ibt-empty-filter">Không có câu hỏi nào khớp bộ lọc hiện tại.</div>';
    }

    if (!isReview) {
      var nextSec = nextSectionAfter('reading');
      if (nextSec) {
        html += '<div class="ibt-sec-foot"><button type="button" class="ibt-btn-primary" data-ibt-sec="' + esc(nextSec.id) + '">进入下一部分（第' + nextSec.question_range[0] + '-' + nextSec.question_range[1] + '题）→</button></div>';
      }
    }
    return html;
  }


  /* Phương án ví dụ 例如 trong ngân hàng chung A-F (6 phương án, 5 câu thật):
     ví dụ đã dùng mất một phương án, phương án đó chỉ để xem, không chọn được.
     Chỉ áp khi số phương án bằng số câu cộng 1 và không câu thật nào có đáp án đó,
     nên ví dụ phần Nghe chọn A-C từng câu riêng không bị khóa nhầm. */
  function exampleKeyOf(example, questions, keys) {
    if (!example || !questions || !keys) return '';
    if (keys.length !== questions.length + 1) return '';
    var cand = example.answer || '';
    if (!cand && example.prompt) {
      var m = String(example.prompt).match(/[（(]\s*([A-F])\s*[）)]/) ||
              String(example.prompt).match(/[？?。！!]\s*([A-F])(?:\s|$)/) ||
              String(example.prompt).match(/\b([A-F])\s*$/);
      if (m) cand = m[1];
    }
    if (!cand || keys.indexOf(cand) < 0) return '';
    for (var i = 0; i < questions.length; i++) {
      if (questions[i].answer === cand) return '';
    }
    return cand;
  }

  function renderMcqCard(q, passage, lessonsArr, isNested, exKey) {
    var isReview = state.phase === 'review';
    var picked = state.answers[q.number] || '';
    if (exKey && state.answers[q.number] === exKey) delete state.answers[q.number];
    picked = state.answers[q.number] || '';
    var optsHtml = (q.options || []).map(function (opt) {
      var cls = 'ibt-opt' + (opt.key === exKey ? ' is-example' : '');
      if (isReview) {
        if (opt.key === q.answer) cls += ' is-right';
        else if (opt.key === picked && picked !== q.answer) cls += ' is-wrong';
      } else if (opt.key === picked) {
        cls += ' active';
      }
      return '<button type="button" class="' + cls + (opt.image_path ? ' is-img' : '') + '"' + (opt.key === exKey ? ' disabled aria-disabled="true" title="例如"' : ' data-ibt-ans="' + q.number + ':' + esc(opt.key) + '"') + (isReview ? ' disabled' : '') + '>' +
        '<span class="ibt-opt-key">' + esc(opt.key) + '</span>' + (opt.key === exKey ? '<span class="ibt-ex-tag">例如</span>' : '') +
        (opt.image_path
          ? '<img class="ibt-opt-img" src="' + esc(resolveImgPath(opt.image_path)) + '" alt="' + esc(opt.key) + '" loading="lazy">'
          : '<span class="ibt-opt-txt">' + rubyZh(opt.text, opt.pinyin) + '</span>') +
      '</button>';
    }).join('');

    var passageHtml = passage ? rubyZh(passage, q.passage_py, isReview) : '';
    var isPosInsert = passageHtml && (q.options || []).length === 3 && (q.options || []).every(function (o) { return /^[ABC]\s*处$/.test(String(o.text || '').trim()); });
    if (isPosInsert) {
      passageHtml = passageHtml.replace(/([\s\u3000]+)([ABC])([\s\u3000]+)/g, ' <span class="ibt-pos-blank">$2</span> ');
    }

    return '<div class="ibt-qcard' + (isNested ? ' is-nested' : '') + '" id="ibt-q-' + q.number + '">' +
      '<div class="ibt-qcard-head"><span class="ibt-qnum">' + (isReview ? ('Câu ' + q.number) : ('第' + q.number + '题')) + '</span>' + renderFlagBtn(q.number) + '</div>' +
      (passageHtml ? '<p class="ibt-passage">' + passageHtml + '</p>' : '') +
      (q.question ? '<p class="ibt-qstem"><span class="ibt-star">★</span> ' + rubyZh(q.question, q.question_py) + '</p>' : '') +
      '<div class="ibt-opts">' + optsHtml + '</div>' +
      renderReviewExplain(q.number, q.answer, q.explanation_vi, q.explanation_zh, lessonsArr) +
    '</div>';
  }

  /* ---------- Render Section 2: Writing (33–38) ---------- */
  function renderWritingSection() {
    var sec = activeExam.sections.writing;
    if (!sec) return '';
    var isReview = state.phase === 'review';
    var html = '<div class="ibt-sec-banner"><h2>' + esc(sec.title_zh) + '</h2>' + (state.phase === 'review' ? '<p>' + esc(sec.title_vi) + '</p>' : '') + '</div>';

    (sec.parts || []).forEach(function (part) {
      var body = '';
      (part.questions || []).forEach(function (q) {
        var val = state.answers[q.number] || '';
        if (q.type === 'translation_sentence') {
          var transSample = isReview
            ? '<div class="ibt-sample-box">' +
                '<div class="ibt-sample-head"><span>Đáp án tham khảo</span>' + renderLessonsBadges(q.source_lessons) + '</div>' +
                '<ul class="ibt-sample-list"><li>' + esc(q.reference || '') + '</li></ul>' +
                '<p class="ibt-essay-pvi">Câu dịch có nhiều cách diễn đạt đúng. Ant chấm trong sheet theo nghĩa, cấu trúc trọng tâm, ngữ pháp và độ tự nhiên, không bắt khớp đáp án mẫu.</p>' +
              '</div>'
            : '';
          body += '<div class="ibt-qcard ibt-write-trans" id="ibt-q-' + q.number + '">' +
            '<div class="ibt-qcard-head"><span class="ibt-qnum">' + (isReview ? ('Câu ' + q.number + ' · Dịch Việt sang Trung') : ('第' + q.number + '题')) + '</span>' + renderFlagBtn(q.number) + '</div>' +
            '<p class="ibt-qstem">' + esc(q.prompt_vi || '') + '</p>' +
            (isReview && q.focus ? '<div class="ibt-wp-hint">Trọng tâm: ' + esc(q.focus) + '</div>' : '') +
            '<textarea class="ibt-textarea" data-ibt-write="' + q.number + '" rows="3" placeholder="请把上面的句子翻译成中文。"' + (isReview ? ' readonly' : '') + '>' + esc(val) + '</textarea>' +
            '<div class="ibt-char-row"><span>' + (isReview ? 'Số chữ Hán' : '汉字数') + '：<strong data-ibt-cnt="' + q.number + '">' + countCJK(val) + '</strong></span></div>' +
            transSample +
          '</div>';
        } else if (q.type === 'picture_sentence') {
          var showPy = isReview;
          var samplesHtml = isReview
            ? '<div class="ibt-sample-box">' +
                '<div class="ibt-sample-head"><span>Câu mẫu tham khảo</span>' + renderLessonsBadges(q.source_lessons) + '</div>' +
                '<ul class="ibt-sample-list">' + (q.sample_answers || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' +
              '</div>'
            : '';
          body += '<div class="ibt-qcard ibt-write-pic" id="ibt-q-' + q.number + '">' +
            '<div class="ibt-qcard-head"><span class="ibt-qnum">' + (isReview ? ('Câu ' + q.number) : ('第' + q.number + '题')) + '</span>' + renderFlagBtn(q.number) + '</div>' +
            '<div class="ibt-wp-grid">' +
              '<div class="ibt-wp-media"><img src="' + esc(resolveImgPath(q.image_path)) + '" alt="' + esc(isReview ? (q.image_description || ('Tranh câu ' + q.number)) : ('第' + q.number + '题图片')) + '" loading="lazy"></div>' +
              '<div class="ibt-wp-body">' +
                '<div class="ibt-wp-word-row">' +
                  '<strong class="ibt-wp-word">' + esc(q.word) + '</strong>' +
                  '' +
                '</div>' +
                (showPy ? '<div class="ibt-wp-hint">' + esc(q.pinyin) + (q.meaning_vi ? ' · ' + esc(q.meaning_vi) : '') + '</div>' : '') +
                '<textarea class="ibt-textarea" data-ibt-write="' + q.number + '" rows="3" placeholder="请用“' + esc(q.word) + '”写一个完整的句子。"' + (isReview ? ' readonly' : '') + '>' + esc(val) + '</textarea>' +
                '<div class="ibt-char-row"><span>' + (isReview ? 'Số chữ Hán' : '汉字数') + '：<strong data-ibt-cnt="' + q.number + '">' + countCJK(val) + '</strong></span></div>' +
              '</div>' +
            '</div>' +
            samplesHtml +
          '</div>';
        } else if (q.type === 'short_essay') {
          var minC = q.min_characters || 80;
          var cnt = countCJK(val);
          var reached = cnt >= minC;
          var showVi = isReview;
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
            '<div class="ibt-qcard-head"><span class="ibt-qnum">' + (isReview ? ('Câu ' + q.number + ' · Đoạn văn ngắn (≥ ' + minC + ' chữ Hán)') : ('第' + q.number + '题 · 短文（不少于' + minC + '个汉字）')) + '</span>' + renderFlagBtn(q.number) + '</div>' +
            '<div class="ibt-essay-prompt">' +
              '<p class="ibt-q-zh">' + esc(q.prompt_zh) + '</p>' +
              '' +
              (showVi && q.prompt_vi ? '<p class="ibt-essay-pvi">' + esc(q.prompt_vi) + '</p>' : '') +
            '</div>' +
            '<textarea class="ibt-textarea ibt-textarea-essay" data-ibt-write="' + q.number + '" data-ibt-min="' + minC + '" rows="7" placeholder="请在此处写短文（不少于' + minC + '个汉字）。"' + (isReview ? ' readonly' : '') + '>' + esc(val) + '</textarea>' +
            '<div class="ibt-char-row">' +
              '<span class="ibt-char-meter' + (reached ? ' is-reached' : '') + '" data-ibt-meter="' + q.number + '">' +
                (isReview ? 'Số chữ Hán' : '汉字数') + '：<strong data-ibt-cnt="' + q.number + '">' + cnt + '</strong> / ' + minC +
                (reached ? (isReview ? ' · Đạt yêu cầu độ dài' : ' · 已达到字数要求') : (isReview ? (' · Còn thiếu ' + (minC - cnt) + ' chữ') : (' · 还差' + (minC - cnt) + '个汉字'))) +
              '</span>' +
            '</div>' +
            essaySample +
          '</div>';
        }
      });

      html += '<section class="ibt-part">' +
        '<div class="ibt-part-head"><h3>' + esc(part.title_zh) + '</h3>' + '<p>' + rubyZh(part.instruction_zh, part.instruction_py) + (isReview && part.instruction_vi ? ' · ' + esc(part.instruction_vi) : '') + '</p></div>' +
        '<div class="ibt-qlist">' + body + '</div>' +
      '</section>';
    });

    if (!isReview) {
      html += '<div class="ibt-sec-foot"><button type="button" class="ibt-btn-submit" id="ibtSubmitBtnFoot">交卷</button></div>';
    }
    return html;
  }

  /* ---------- Render Section 3: Listening (39–70, Pending or Future Active) ---------- */
  function renderListeningSection() {
    var sec = activeExam.sections.listening;
    if (!sec) return '';
    var html = '<div class="ibt-sec-banner"><h2>' + esc(sec.title_zh) + '</h2>' + (state.phase === 'review' ? '<p>' + esc(sec.title_vi) + '</p>' : '') + '</div>';

    if (!isSectionActive(activeExam, 'listening')) {
      var partsPreview = (sec.parts || []).map(function (part) {
        var subs = (part.subgroups || []).map(function (sg) {
          return '<li><strong>第' + sg.question_range[0] + '-' + sg.question_range[1] + '题</strong>（' + sg.count + '题）</li>';
        }).join('');
        return '<div class="ibt-pend-part"><h4>' + esc(part.title_zh) + ' · 第' + part.question_range[0] + '-' + part.question_range[1] + '题</h4><ul>' + subs + '</ul></div>';
      }).join('');

      html += '<div class="ibt-pending-card">' +
        '<span class="ibt-pill is-pending">等待音频</span>' +
        '<h3>听力（第' + sec.question_range[0] + '-' + sec.question_range[1] + '题）等待音频</h3>' +
        '<p>本部分暂无录音。</p>' +
        '<div class="ibt-pend-grid">' + partsPreview + '</div>' +
        '' +
      '</div>';
      return html;
    }

    var isReview = state.phase === 'review';
    if (sec.audio_url) {
      html += '<div class="ibt-listen-box">' +
        '<div class="ibt-listen-head"><strong>听力录音</strong><span id="ibtListenState">' +
        (isReview ? 'Chữa bài: nghe lại tự do, transcript ở từng câu bên dưới.' : '正在播放 · 只播放一次，不能暂停或倒回。') +
        '</span></div>' +
        '<div id="ibtListenSlot" data-src="' + esc(resolveImgPath(sec.audio_url)) + '"></div>' +
        (isReview ? '' : '<div class="ibt-listen-bar"><div id="ibtListenBarFill"></div></div>') +
        '</div>';
    }
    (sec.parts || []).forEach(function (part) {
      var firstOpts = (part.questions && part.questions[0] && Array.isArray(part.questions[0].options)) ? part.questions[0].options : [];
      var partExKey = exampleKeyOf(part.example, part.questions || [], firstOpts.map(function (o) { return o.key; }));
      var qsHtml = (part.questions || []).map(function (q) {
        if (!shouldShowReviewItem(q.number, q.answer)) return '';
        var opts = Array.isArray(q.options) ? q.options : Object.keys(q.options || {}).sort().map(function (k) {
          return { key: k, text: q.options[k] };
        });
        var nq = {
          number: q.number,
          question: q.question_zh || q.question || '',
          question_py: q.question_py || '',
          passage_py: q.transcript_py || '',
          options: opts,
          answer: q.answer,
          explanation_vi: q.explanation_vi || '',
          explanation_zh: q.explanation_zh || ''
        };
        return renderMcqCard(nq, isReview ? (q.transcript || q.script || null) : null, q.source_lessons || (q.lesson_tag ? [q.lesson_tag] : []), false, partExKey);
      }).join('');
      if (qsHtml) {
        var exHtml = (!isReview && part.example && part.example.prompt)
          ? '<div class="ibt-ex-box"><span class="ibt-ex-lbl">例如</span><div class="ibt-ex-body">' + rubyZh(String(part.example.prompt).replace(/^例如[：:]\s*/, ''), String(part.example.prompt_py || '').replace(/^Lìrú[：:]\s*/i, '')) + '</div></div>' : '';
        html += '<section class="ibt-part"><div class="ibt-part-head"><h3>' + esc(part.title_zh) + '</h3>' + '<p>' + (part.instruction_zh ? rubyZh(part.instruction_zh, part.instruction_py) : esc('第 ' + part.question_range[0] + '–' + part.question_range[1] + ' 题')) + (isReview && part.instruction_vi ? ' · ' + esc(part.instruction_vi) : '') + '</p></div>' + exHtml + '<div class="ibt-qlist">' + qsHtml + '</div></section>';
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
      '<div class="ibt-modal" role="dialog" aria-modal="true" aria-label="确认提交试卷">' +
        '<h3>确认提交试卷？</h3>' +
        '<p class="ibt-modal-sub">提交后无法继续作答，也不能修改答案。</p>' +
        '<div class="ibt-modal-stats">' +
          '<div><span>听力与阅读（选择题）：</span><strong>' + c.doneAuto + '/' + c.totalAuto + '题' + (unAuto > 0 ? ('（还有' + unAuto + '题未答）') : '（已全部作答）') + '</strong></div>' +
          (c.totalWrite ? '<div><span>写作：</span><strong>' + c.doneWrite + '/' + c.totalWrite + '题' + (unWrite > 0 ? ('（还有' + unWrite + '题未答）') : '（已全部作答）') + '</strong></div>' : '') +
        '</div>' +
        '<div class="ibt-modal-actions">' +
          '<button type="button" class="ibt-btn-secondary" id="ibtCancelSubmit">取消</button>' +
          '<button type="button" class="ibt-btn-submit" id="ibtConfirmSubmit">确认提交</button>' +
        '</div>' +
      '</div>';
    modal.hidden = false;
  }

  function closeSubmitModal() {
    var modal = $('#ibtConfirmModal');
    if (modal) { modal.hidden = true; modal.innerHTML = ''; }
  }

  /* Gửi phần Viết của mục Kiểm tra sang sheet riêng để giáo viên chấm.
     Gửi ngầm, lỗi mạng không chặn nộp bài và không đổi giao diện phòng thi. */
  var EXAM_WRITE_SUBMIT_URL = 'https://script.google.com/macros/s/AKfycbxzlnGx2Vn8FSw4YMF9zt9kick_-pLQzY2JxXUYz5hyzoxtedXkhpp7fUPINXpb6GDn/exec';
  function sendWritingToSheet(writeQs) {
    try {
      var rows = [];
      writeQs.forEach(function (item) {
        var q = item.data || {};
        var answer = String(state.answers[item.number] || '').trim();
        if (!answer) return;
        var isPic = q.type === 'picture_sentence';
        var isTrans = q.type === 'translation_sentence';
        rows.push({
          question: item.number,
          type: isTrans ? 'Dịch Việt sang Trung' : (isPic ? 'Đặt câu nhìn tranh' : 'Viết đoạn văn'),
          prompt: isTrans
            ? ('Đề dịch: ' + String(q.prompt_vi || '') + (q.focus ? ' | Trọng tâm: ' + q.focus : '') + (q.reference ? ' | Đáp án tham khảo: ' + q.reference : ''))
            : (isPic
            ? (String(q.word || '') + (q.pinyin ? ' ' + q.pinyin : '') + (q.meaning_vi ? ' · ' + q.meaning_vi : ''))
            : (String(q.prompt_zh || '') + (q.min_characters ? ' (tối thiểu ' + q.min_characters + ' chữ Hán)' : ''))),
          image: q.image_path ? ('https://hoc-hsk.vercel.app/' + resolveImgPath(q.image_path)) : '',
          answer: answer,
          hanziCount: countCJK(answer)
        });
      });
      if (!rows.length) return;
      var course = (manifest && manifest.courses && activeCourseId) ? manifest.courses[activeCourseId] : null;
      var examLabel = ((course && course.title_vi) || 'Kiểm tra') +
        (activeExamMeta && activeExamMeta.label ? ' · ' + activeExamMeta.label : '') +
        (activeExamMeta && activeExamMeta.scope ? ' (' + activeExamMeta.scope + ')' : '');
      var name = candidateName();
      fetch(EXAM_WRITE_SUBMIT_URL, {
        method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({
          kind: 'exam-writing',
          submissionId: activeExam.exam_meta.id + ':' + state.submittedAt + ':' + name,
          name: name,
          exam: examLabel,
          rows: rows
        })
      }).catch(function () {});
    } catch (e) {}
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
    state.activeSection = (getOverview(activeExam)[0] || {}).id || 'reading';
    /* Điểm bảng xếp hạng: mọi đề Kiểm tra cộng điểm bằng số câu trắc
       nghiệm đúng, chỉ cộng phần vượt kỷ lục của chính đề đó (luật
       31/12/2026, bỏ cộng cố định 100 điểm lần nộp đầu). Phần Viết không
       tính vào điểm này vì chấm tay riêng. Sách bài tập (meta.lb) giữ
       nguyên cơ chế cũ. */
    var lbCfg = activeExam.exam_meta.lb || null;
    var lbActivityId = lbCfg ? lbCfg.activity_id : ('exam:' + activeExam.exam_meta.id);
    var lbPoints = 0;
    if (window.LB && typeof window.LB.award === 'function' && window.LB.profile && window.LB.profile()) {
      if (lbCfg) {
        window.LB.award(lbCfg.type || 'workbook', lbActivityId, correct, autoQs.length);
        lbPoints = correct;
      } else {
        lbPoints = window.LB.award('exam', lbActivityId, correct, autoQs.length) || 0;
      }
    } else {
      lbPoints = -1;
    }
    state.summary = {
      correct: correct,
      total: autoQs.length,
      pct: autoQs.length ? Math.round((correct / autoQs.length) * 100) : 0,
      writeDone: writeDone,
      writeTotal: writeQs.length,
      lbPoints: lbPoints,
      lbBest: (window.LB && typeof window.LB.bestPoints === 'function') ? window.LB.bestPoints(lbActivityId) : correct
    };
    saveCurrent();
    sendWritingToSheet(writeQs);
    if (window.Streak && typeof window.Streak.qualify === 'function') {
      try { window.Streak.qualify(); } catch (e) {}
    }
    renderExamView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (!isAuto) showToast('Đã nộp bài! Nghe và Đọc đúng ' + correct + '/' + autoQs.length + ' câu (' + state.summary.pct + '%).');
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
      if (e.target.id === 'ibtPrevBtn' || e.target.id === 'ibtNextBtn') {
        if (!state || state.phase !== 'taking') return;
        var qsNav = sectionQuestions(state.activeSection);
        var idxNav = qsNav.indexOf(state.currentQ);
        var nextIdx = e.target.id === 'ibtPrevBtn' ? idxNav - 1 : idxNav + 1;
        if (nextIdx >= 0 && nextIdx < qsNav.length) {
          state.currentQ = qsNav[nextIdx];
          syncListenFollow();
          saveCurrent();
          renderRoomScreen();
        }
        return;
      }
      if (e.target.id === 'ibtNextSecBtn') {
        if (!state || state.phase !== 'taking') return;
        var targetSec = e.target.getAttribute('data-next-sec');
        var modal2 = $('#ibtConfirmModal');
        if (modal2) {
          modal2.innerHTML =
            '<div class="ibt-modal" role="dialog" aria-modal="true" aria-label="进入下一部分">' +
              '<h3>进入下一部分？</h3>' +
              '<p class="ibt-modal-sub">进入下一部分后，不能返回上一部分。请确认您已检查完毕。</p>' +
              '<div class="ibt-modal-actions">' +
                '<button type="button" class="ibt-btn-secondary" id="ibtCancelSubmit">取消</button>' +
                '<button type="button" class="ibt-btn-primary" id="ibtConfirmNextSec" data-next-sec="' + esc(targetSec) + '">确认</button>' +
              '</div>' +
            '</div>';
          modal2.hidden = false;
        }
        return;
      }
      if (e.target.id === 'ibtConfirmNextSec') {
        if (!state || state.phase !== 'taking') return;
        state.locked = state.locked || {};
        state.locked[state.activeSection] = true;
        state.activeSection = e.target.getAttribute('data-next-sec');
        state.currentQ = null;
        closeSubmitModal();
        saveCurrent();
        renderRoomScreen();
        window.scrollTo({ top: 0 });
        return;
      }
      if (e.target.id === 'ibtSheetBtn') {
        var ov2 = $('#ibtSheetOverlay');
        if (ov2) ov2.hidden = false;
        return;
      }
      if (e.target.id === 'ibtSheetClose' || e.target.id === 'ibtSheetOverlay') {
        var ov3 = $('#ibtSheetOverlay');
        if (ov3) ov3.hidden = true;
        return;
      }
      var secBtn = e.target.closest('[data-ibt-sec]');
      if (secBtn && state) {
        var nextSec = secBtn.getAttribute('data-ibt-sec');
        if (state.phase === 'taking' && nextSec !== state.activeSection) return;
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
      if (ansBtn && ansBtn.disabled) return;
      if (ansBtn && state && state.phase === 'taking') {
        var parts = ansBtn.getAttribute('data-ibt-ans').split(':');
        var qn = +parts[0], val = parts[1];
        if (state.answers[qn] === val) delete state.answers[qn];
        else state.answers[qn] = val;
        saveCurrent();
        renderRoomScreen();
        return;
      }
      var flagBtn = e.target.closest('[data-ibt-flag]');
      if (flagBtn && state && state.phase === 'taking') {
        var fq = +flagBtn.getAttribute('data-ibt-flag');
        if (state.flags[fq]) delete state.flags[fq];
        else state.flags[fq] = true;
        saveCurrent();
        renderRoomScreen();
        return;
      }
      var jumpBtn = e.target.closest('[data-ibt-jump]');
      if (jumpBtn && state) {
        var jNum = +jumpBtn.getAttribute('data-ibt-jump');
        var jSec = jumpBtn.getAttribute('data-ibt-jump-sec');
        if (state.phase === 'taking') {
          if (jSec && jSec !== state.activeSection) return;
          state.currentQ = jNum;
          syncListenFollow();
          saveCurrent();
          renderRoomScreen();
          return;
        }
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
          meter.innerHTML = '汉字数：<strong data-ibt-cnt="' + qn + '">' + cnt + '</strong> / ' + minC +
            (reached ? ' · 已达到字数要求' : ' · 还差' + (minC - cnt) + '个汉字');
        }
      }

      // Update sidebar cell & top progress pill live without re-rendering textarea
      var cell = $('[data-ibt-jump="' + qn + '"]');
      if (cell) cell.classList.toggle('is-done', !!val.trim());
      var pill = $('#ibtProgPill');
      if (pill && activeExam) {
        var c = countAnswered(activeExam, state.answers);
        pill.textContent = c.doneAll + '/' + c.totalAll + '题';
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
