/* Hướng dẫn thi: hoạt cảnh zoom từng vùng của giao diện phòng thi iBT.
   Mở từ thẻ Hướng dẫn thi trên trang Kiểm tra. Không đụng logic thi. */
(function () {
  'use strict';

  var STEPS = [
    { id: 'overview', chip: 'Toàn cảnh', focus: null,
      title: 'Toàn cảnh phòng thi',
      body: 'Đây là giao diện lúc làm bài, toàn tiếng Trung như đi thi thật. Thứ tự thi: Đọc hiểu 30 phút, Viết 25 phút, Nghe hiểu 20 phút ở cuối vì audio nghe là giọng AI. Tổng 70 câu, 75 phút.' },
    { id: 'topbar', chip: 'Thanh trên', focus: '.gd-clock', zoomCap: 3.4, pad: 14,
      title: 'Thanh trên và đồng hồ 剩余时间',
      body: 'Góc phải trên là tên thí sinh và 剩余时间, số đỏ là thời gian còn lại của phần đang làm. Hết giờ, hệ thống tự chuyển sang phần tiếp theo.' },
    { id: 'submit', chip: 'Nộp bài 交卷', focus: '.gd-dialog', layer: 'dialog', pad: 16,
      title: 'Nút đỏ 交卷 là nộp bài',
      body: 'Ấn 交卷 sẽ hiện hộp thoại 确认提交试卷 hỏi xác nhận, kèm số câu chưa làm. Ấn 确认提交 là nộp thật, nộp rồi không sửa được nữa. Chưa chắc thì ấn 取消 để quay lại làm tiếp.' },
    { id: 'toc', chip: 'Mục lục câu', focus: '.gd-toc',
      title: 'Mục lục 题目列表 bên trái',
      body: 'Ấn số câu để nhảy tới câu đó trong phần đang làm, kể cả câu đã làm để chọn lại đáp án, đổi thoải mái trước khi hết phần. Bút đỏ ở góc ô số là câu đã làm, sao vàng là câu đã đánh dấu. Phần chưa tới hoặc đã khóa sẽ mờ và không ấn được.' },
    { id: 'question', chip: 'Chọn đáp án', focus: '.gd-qcard',
      title: 'Khung câu hỏi và chọn đáp án',
      body: 'Mỗi màn hình một câu. Dạng chọn từ có ngân hàng từ A đến F phía trên, ấn nút chữ cái dưới câu để chọn, đáp án đã chọn hiện ngay trong chỗ trống của câu. Đổi ý thì ấn chữ cái khác.' },
    { id: 'mark', chip: 'Đánh dấu sao', focus: '.gd-markbtn',
      title: 'Nút ☆ 标记 đánh dấu câu chưa chắc',
      body: 'Gặp câu khó, ấn ☆ 标记 để gắn sao vàng, làm tiếp câu khác rồi quay lại sau. Sao hiện cả trong mục lục bên trái và trên phiếu trả lời.' },
    { id: 'sheet', chip: 'Phiếu trả lời', focus: '.gd-sheetpop', layer: 'sheet',
      title: '答题卡 mở phiếu trả lời',
      body: 'Ấn 答题卡 ở thanh dưới để xem tiến độ cả bài: vòng tròn xanh lá đặc là câu đã làm, vòng tròn đỏ rỗng là câu chưa làm, sao là câu đã đánh dấu. Ấn vào vòng tròn để nhảy tới câu đó.' },
    { id: 'nav', chip: 'Câu trước, câu sau', focus: '.gd-bottom',
      title: '上一题 và 下一题',
      body: 'Thanh dưới cố định suốt lúc thi: 答题卡, vị trí câu hiện tại, ☆ 标记, 上一题 là câu trước, 下一题 là câu sau. Câu cuối của phần sẽ hiện nút chuyển sang phần tiếp theo.' },
    { id: 'lock', chip: 'Khóa phần', focus: '.gd-toc-lock',
      title: 'Khóa phần, không quay lại được',
      body: 'Mỗi phần tính giờ riêng. Phần đang làm thì mở, phần đã qua bị khóa mờ không quay lại sửa được, phần sắp tới cũng mờ vì chưa mở, như hai phần Viết và Nghe trong hình. Hết giờ hệ thống tự chuyển phần, vì vậy hãy soát phiếu trả lời trước khi chuyển.' },
    { id: 'listening', chip: 'Phần Nghe', focus: '.gd-listen', layer: 'listen',
      title: 'Phần Nghe phát một lần',
      body: 'Vào phần Nghe, băng tự phát một lần duy nhất, không tua, không tạm dừng, màn hình tự chuyển câu theo băng. Ấn về câu cũ để chọn lại đáp án vẫn được, băng cứ phát tiếp và màn hình ở yên câu đang xem, không bị giật về câu băng đang phát.' },
    { id: 'review', chip: 'Chữa bài', focus: '.gd-review', layer: 'review',
      title: 'Nộp xong mới có chữa bài',
      body: 'Đáp án đúng, giải thích, transcript phần Nghe và bài mẫu phần Viết chỉ hiện ở màn hình chữa bài sau khi nộp. Lúc đang thi không có gợi ý pinyin hay dịch đề.' },
    { id: 'done', chip: 'Sẵn sàng', focus: null,
      title: 'Sẵn sàng vào phòng thi',
      body: 'Nhớ ba nút quan trọng nhất: 交卷 nộp bài, ☆ 标记 đánh dấu sao, 答题卡 xem câu nào chưa làm. Đóng hướng dẫn này rồi chọn đề để bắt đầu.' }
  ];

  function tocCells(from, to, cls) {
    var h = '';
    for (var n = from; n <= to; n++) {
      var extra = '';
      if (n === 1) extra = '<i class="gd-pen"></i>';
      if (n === 2) extra = '<i class="gd-star">★</i>';
      h += '<span class="gd-cell' + (n === 1 ? ' is-cur' : '') + '">' + n + extra + '</span>';
    }
    return '<div class="gd-toc-grid ' + (cls || '') + '">' + h + '</div>';
  }

  function sheetCells() {
    var h = '';
    for (var n = 1; n <= 32; n++) {
      var c = 'gd-dot';
      if (n === 1 || n === 3 || n === 4) c += ' is-done';
      if (n === 2) c += ' is-flag';
      h += '<span class="' + c + '">' + n + (n === 2 ? '<i>★</i>' : '') + '</span>';
    }
    return h;
  }

  function mockHTML() {
    return '' +
    '<div class="gd-mock" aria-hidden="true">' +
      '<div class="gd-top">' +
        '<span class="gd-top-title">汉语网络考试（HSK四级）</span>' +
        '<span class="gd-top-sec">一、阅读</span>' +
        '<span class="gd-top-right">' +
          '<span class="gd-candidate">考生：Hải Anh Ant</span>' +
          '<span class="gd-clock">剩余时间 <b>28:57</b></span>' +
          '<span class="gd-submit">交卷</span>' +
        '</span>' +
      '</div>' +
      '<div class="gd-body">' +
        '<div class="gd-toc">' +
          '<div class="gd-toc-head">题目列表</div>' +
          '<div class="gd-toc-sec"><span>一、阅读</span><small>1-32</small></div>' + tocCells(1, 32) +
          '<div class="gd-toc-lock">' +
            '<div class="gd-toc-sec"><span>二、写作</span><small>33-38</small></div>' + tocCells(33, 38, 'is-locked') +
            '<div class="gd-toc-sec"><span>三、听力</span><small>39-70</small></div>' + tocCells(39, 50, 'is-locked') +
          '</div>' +
        '</div>' +
        '<div class="gd-main">' +
          '<div class="gd-banner">一、阅读</div>' +
          '<div class="gd-part">第一部分</div>' +
          '<div class="gd-part-sub">第1-10题：选词填空。</div>' +
          '<div class="gd-bank">' +
            '<div class="gd-bank-title">第1-5题：选词填空。</div>' +
            '<div class="gd-bank-grid">' +
              '<span class="is-used"><b>A</b> 适应</span><span><b>B</b> 顺便</span><span><b>C</b> 耐心</span>' +
              '<span><b>D</b> 寄</span><span><b>E</b> 积累</span><span><b>F</b> 引起</span>' +
            '</div>' +
            '<div class="gd-example"><b>例如</b> 你去超市买东西的时候，能不能（ B ）帮我买一瓶牛奶？</div>' +
          '</div>' +
          '<div class="gd-qcard">' +
            '<div class="gd-qhead"><span>第1题</span><span class="gd-qmark">☆ 标记</span></div>' +
            '<p class="gd-qtext">刚到新城市生活时，他花了一个月才慢慢<span class="gd-blank">（ A · 适应 ）</span>这里的气候和饮食。</p>' +
            '<div class="gd-keys"><span class="is-on">A</span><span>B</span><span>C</span><span>D</span><span>E</span><span>F</span></div>' +
          '</div>' +
          '<div class="gd-listen" data-layer="listen" hidden>' +
            '<div class="gd-listen-bar"><span class="gd-listen-ico">▶</span><span class="gd-listen-track"><i></i></span><span>听力录音只播放一次</span></div>' +
             '<p>第39题：请听对话，回答问题。</p>' +
            '<div class="gd-listen-opts"><span>A. 先在手机上挂失</span><span>B. 马上去二楼找老师</span><span>C. 回宿舍再找一找</span><span>D. 先去银行取现金</span></div>' +
          '</div>' +
          '<div class="gd-review" data-layer="review" hidden>' +
            '<div class="gd-review-head">答题结果 · 成绩报告</div>' +
            '<p><b>第1题</b> 正确答案：<span class="gd-ok">A</span> · 你的答案：<span class="gd-ok">A</span></p>' +
            '<p class="gd-review-note">Giải thích đáp án, transcript phần Nghe và bài mẫu phần Viết hiện ở đây sau khi nộp.</p>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="gd-bottom">' +
        '<span class="gd-sheetbtn">答题卡</span>' +
        '<span class="gd-pos">第 1 题 / 共 70 题</span>' +
        '<span class="gd-markbtn">☆ 标记</span>' +
        '<span class="gd-prev is-off">上一题</span>' +
        '<span class="gd-next">下一题</span>' +
      '</div>' +
      '<div class="gd-sheetpop" data-layer="sheet" hidden>' +
        '<div class="gd-sheetpop-head"><span>答题卡</span><span>关闭</span></div>' +
        '<div class="gd-sheetpop-sec">一、阅读 <small>已答 3 / 32</small></div>' +
        '<div class="gd-sheetpop-grid">' + sheetCells() + '</div>' +
         '<div class="gd-legend"><span><i class="gd-dot"></i>未答</span><span><i class="gd-dot is-done"></i>已答</span><span><i class="gd-dot is-flag"></i>标记</span></div>' +
      '</div>' +
      '<div class="gd-dialog" data-layer="dialog" hidden>' +
        '<div class="gd-dialog-title">确认提交试卷？</div>' +
        '<p>提交后不能再修改答案。</p>' +
        '<p class="gd-dialog-stat">听力与阅读：未答 29 题<br>写作：未答 6 题</p>' +
        '<div class="gd-dialog-btns"><span>取消</span><span class="is-primary">确认提交</span></div>' +
      '</div>' +
      '<div class="gd-ring" hidden></div>' +
    '</div>';
  }

  var overlay = null, stepIdx = 0, timer = null, playing = false;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function build() {
    overlay = document.createElement('div');
    overlay.className = 'gd-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Hướng dẫn thi');
    overlay.innerHTML =
      '<div class="gd-panel">' +
        '<div class="gd-head"><h2>Hướng dẫn thi</h2><span class="gd-head-sub">Hoạt cảnh giao diện phòng thi HSK iBT</span>' +
        '<button type="button" class="gd-close" aria-label="Đóng hướng dẫn">✕ Đóng</button></div>' +
        '<div class="gd-stage"><div class="gd-viewport">' + mockHTML() + '</div></div>' +
        '<div class="gd-caption"><div class="gd-stepno"></div><h3 class="gd-cap-title"></h3><p class="gd-cap-body"></p></div>' +
        '<div class="gd-progress"><i></i></div>' +
        '<div class="gd-controls">' +
          '<button type="button" class="gd-btn gd-prev-btn">← Bước trước</button>' +
          '<button type="button" class="gd-btn gd-play-btn">Tạm dừng</button>' +
          '<button type="button" class="gd-btn gd-next-btn">Bước sau →</button>' +
        '</div>' +
        '<div class="gd-chips" role="tablist" aria-label="Danh sách bước hướng dẫn"></div>' +
      '</div>';
    document.body.appendChild(overlay);

    var chips = overlay.querySelector('.gd-chips');
    STEPS.forEach(function (s, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'gd-chip';
      b.textContent = (i + 1) + '. ' + s.chip;
      b.addEventListener('click', function () { go(i); restart(); });
      chips.appendChild(b);
    });

    overlay.querySelector('.gd-close').addEventListener('click', close);
    overlay.querySelector('.gd-prev-btn').addEventListener('click', function () { go(stepIdx - 1); restart(); });
    overlay.querySelector('.gd-next-btn').addEventListener('click', function () { go(stepIdx + 1); restart(); });
    overlay.querySelector('.gd-play-btn').addEventListener('click', function () {
      if (playing) stop(); else { start(); }
      syncPlay();
    });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', function () { if (overlay && !overlay.hidden) applyZoom(false); });
  }

  function onKey(e) {
    if (!overlay || overlay.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') { go(stepIdx + 1); restart(); }
    else if (e.key === 'ArrowLeft') { go(stepIdx - 1); restart(); }
  }

  function open() {
    if (!overlay) build();
    overlay.hidden = false;
    document.body.classList.add('gd-open');
    document.body.style.overflow = 'hidden';
    go(0);
    if (!reduced) start(); else stop();
    syncPlay();
    var c = overlay.querySelector('.gd-close');
    if (c) c.focus();
  }

  function close() {
    stop();
    if (overlay) overlay.hidden = true;
    document.body.classList.remove('gd-open');
    document.body.style.overflow = '';
  }

  function start() {
    stop();
    playing = true;
    timer = setInterval(function () {
      if (stepIdx >= STEPS.length - 1) { stop(); syncPlay(); return; }
      go(stepIdx + 1);
    }, 5200);
  }
  function stop() { playing = false; if (timer) { clearInterval(timer); timer = null; } }
  function restart() { if (playing) start(); }
  function syncPlay() {
    var b = overlay && overlay.querySelector('.gd-play-btn');
    if (b) b.textContent = playing ? 'Tạm dừng' : 'Tự chạy';
  }

  function go(i) {
    stepIdx = Math.max(0, Math.min(STEPS.length - 1, i));
    var s = STEPS[stepIdx];
    overlay.querySelector('.gd-stepno').textContent = 'Bước ' + (stepIdx + 1) + ' / ' + STEPS.length;
    overlay.querySelector('.gd-cap-title').textContent = s.title;
    overlay.querySelector('.gd-cap-body').textContent = s.body;
    overlay.querySelector('.gd-progress i').style.width = ((stepIdx + 1) / STEPS.length * 100) + '%';
    overlay.querySelector('.gd-prev-btn').disabled = stepIdx === 0;
    overlay.querySelector('.gd-next-btn').disabled = stepIdx === STEPS.length - 1;
    var chips = overlay.querySelectorAll('.gd-chip');
    chips.forEach(function (c, j) {
      c.classList.toggle('is-on', j === stepIdx);
      if (j === stepIdx) c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    overlay.querySelectorAll('[data-layer]').forEach(function (el) {
      el.hidden = el.getAttribute('data-layer') !== s.layer;
    });
    var listening = s.id === 'listening';
    var mock = overlay.querySelector('.gd-mock');
    mock.classList.toggle('is-listening', listening);
    overlay.querySelector('.gd-pos').textContent = listening ? '第 39 题 / 共 70 题' : '第 1 题 / 共 70 题';
    overlay.querySelector('.gd-top-sec').textContent = listening ? '三、听力' : '一、阅读';
    overlay.querySelector('.gd-banner').textContent = listening ? '三、听力' : '一、阅读';
    overlay.querySelector('.gd-clock').innerHTML = listening ? '剩余时间 <b>19:42</b>' : '剩余时间 <b>28:57</b>';
    applyZoom(true);
  }

  function applyZoom(animate) {
    var vp = overlay.querySelector('.gd-viewport');
    var mock = overlay.querySelector('.gd-mock');
    var ring = overlay.querySelector('.gd-ring');
    var s = STEPS[stepIdx];
    var W = 1100, H = 640;
    var vw = vp.clientWidth, vh = vp.clientHeight;
    if (!vw || !vh) return;
    var base = Math.min(vw / W, vh / H);
    var scale = base, tx = (vw - W * base) / 2, ty = (vh - H * base) / 2;
    ring.hidden = true;
    if (s.focus) {
      var el = mock.querySelector(s.focus);
      if (el) {
        /* đo vị trí trong hệ tọa độ mô hình, không phụ thuộc transform hiện tại */
        var x = 0, y = 0, node = el;
        while (node && node !== mock) { x += node.offsetLeft; y += node.offsetTop; node = node.offsetParent; }
        var w = el.offsetWidth, h = el.offsetHeight;
        var pad = s.pad || 26;
        scale = Math.min(vw / (w + pad * 2), vh / (h + pad * 2), base * (s.zoomCap || 2.6));
        scale = Math.max(scale, base);
        tx = vw / 2 - (x + w / 2) * scale;
        ty = vh / 2 - (y + h / 2) * scale;
        tx = Math.min(0, Math.max(vw - W * scale, tx));
        ty = Math.min(0, Math.max(vh - H * scale, ty));
        if (W * scale <= vw) tx = (vw - W * scale) / 2;
        if (H * scale <= vh) ty = (vh - H * scale) / 2;
        /* bảo đảm vùng nổi hiện trọn trong khung, kể cả hộp thoại sát mép */
        if (w * scale <= vw - 16) {
          if (x * scale + tx < 8) tx = 8 - x * scale;
          if ((x + w) * scale + tx > vw - 8) tx = vw - 8 - (x + w) * scale;
        }
        if (h * scale <= vh - 16) {
          if (y * scale + ty < 8) ty = 8 - y * scale;
          if ((y + h) * scale + ty > vh - 8) ty = vh - 8 - (y + h) * scale;
        }
        ring.hidden = false;
        ring.style.left = (x - 6) + 'px';
        ring.style.top = (y - 6) + 'px';
        ring.style.width = (w + 12) + 'px';
        ring.style.height = (h + 12) + 'px';
      }
    }
    mock.style.transition = (animate && !reduced) ? 'transform .85s cubic-bezier(.22,.8,.26,1)' : 'none';
    mock.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
  }

  function init() {
    var card = document.querySelector('.exam-guide-card');
    if (!card) return;
    card.style.cursor = 'pointer';
    card.addEventListener('click', function (e) { e.preventDefault(); open(); });
    if (window.location.hash === '#huong-dan-thi') open();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
