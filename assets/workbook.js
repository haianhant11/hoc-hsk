/* ===== SÁCH BÀI TẬP (workbook) — HSK1 听读练 + 模拟测练 ===== */
const WB_SUBMIT_URL='https://script.google.com/macros/s/AKfycbxzlnGx2Vn8FSw4YMF9zt9kick_-pLQzY2JxXUYz5hyzoxtedXkhpp7fUPINXpb6GDn/exec';
let wbState=null;
var WB_TONE_MARKS=['','ā','á','ǎ','à'];
function wbToneSVG(t){
  const paths={1:'<line x1="4" y1="12" x2="20" y2="12"/>',2:'<line x1="5" y1="18" x2="19" y2="6"/>',3:'<path d="M4 7 L12 18 L20 7"/>',4:'<line x1="5" y1="6" x2="19" y2="18"/>'};
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">'+paths[t]+'</svg>';
}
function wbLessonData(){try{if(typeof workbook1==='undefined')return null;return workbook1[String(lessons[activeLesson].num)]||null;}catch(e){return null;}}
function wbHasData(){return !!wbLessonData();}
function wbAudioSrc(){const d=wbLessonData();return d?('assets/audio/h1/'+d.audio):'';}
function wbMoniAudioSrc(d){return 'assets/audio/h1/'+((d.listening&&d.listening.audio)||d.audio);}
function wbWorkbookAudios(){try{var p=document.getElementById('workbookPanel');return p?Array.prototype.slice.call(p.querySelectorAll('audio.orig-audio')):[];}catch(e){return[];}}
function wbTopAudio(){var list=wbWorkbookAudios();return list.length?list[0]:null;}
function wbAudioForSrc(src){var list=wbWorkbookAudios();for(var i=0;i<list.length;i++){if(list[i].getAttribute('src')===src)return list[i];}return null;}
function wbWireWorkbookAudios(){
  wbWorkbookAudios().forEach(function(a){
    if(a._wbWired)return;
    a._wbWired=true;
    a._wbStop=null;
    a._wbArmed=false;
    a._wbPlayToken=0;
    a.addEventListener('timeupdate',function(){
      if(a._wbStop!==null&&a.currentTime>=a._wbStop){a._wbStop=null;try{a.pause();}catch(e){}}
    });
    a.addEventListener('seeking',function(){
      if(a._wbArmed){a._wbArmed=false;return;}
      a._wbStop=null;
    });
  });
}
function wbWireTopAudio(){wbWireWorkbookAudios();}
function wbExerciseRange(d,ex){
  const start=(ex.instructionRange||ex.audioRange)[0];
  if(ex.audioRange)return [start,ex.audioRange[1]];
  let end=null;
  d.exercises.forEach(function(e){
    if(e.instructionRange&&e.instructionRange[0]>start&&(end===null||e.instructionRange[0]<end))end=e.instructionRange[0];
    if(e.audioRange&&e.audioRange[0]>start&&(end===null||e.audioRange[0]<end))end=e.audioRange[0];
  });
  return [start,end];
}
function wbPlaySegment(src,start,end){
  try{
    var a=wbAudioForSrc(src)||wbTopAudio();
    if(!a)return;
    wbWireWorkbookAudios();
    wbWorkbookAudios().forEach(function(o){
      if(o!==a){
        o._wbPlayToken=(o._wbPlayToken||0)+1;
        o._wbStop=null;
        if(!o.paused){try{o.pause();}catch(e){}}
      }
    });
    var token=(a._wbPlayToken=(a._wbPlayToken||0)+1);
    a._wbStop=(end===null||end===undefined||isNaN(end))?null:end+0.10;
    var playFrom=function(){
      if(a._wbPlayToken!==token)return;
      if(a.getAttribute('src')!==src)return;
      try{a.currentTime=Math.max(0,start-0.05);}catch(e){}
      a._wbArmed=true;
      var pr=null;
      try{pr=a.play();}catch(e){}
      if(pr&&pr.catch)pr.catch(function(){});
    };
    if(a.getAttribute('src')!==src){
      a.src=src;
      var lbl=a.parentElement?a.parentElement.querySelector('.orig-audio-label'):null;
      if(lbl)lbl.textContent='Nghe toàn bài · '+src.split('/').pop();
      a.addEventListener('loadedmetadata',playFrom,{once:true});
      try{a.load();}catch(e){}
    }else if(a.readyState<1){
      a.addEventListener('loadedmetadata',playFrom,{once:true});
      try{a.load();}catch(e){}
    }else{playFrom();}
  }catch(e){}
}
/* WB_TONE_MAP moved to assets/tone-tools.js (FIX 1). */
function wbParsePinyin(s){
  s=String(s||'').trim().toLowerCase().replace(/v/g,'ü');
  if(!s)return{base:'',tone:0};
  const m=s.match(/^([a-zü]+)([1-4])$/);
  if(m)return{base:m[1],tone:+m[2]};
  let base='',tone=0;
  for(const ch of s){
    const tn=ToneTools.toneNumber(ch);
    if(tn){base+=ToneTools.stripMarks(ch);tone=tn;}
    else base+=ch;
  }
  return{base:base,tone:tone};
}
function wbPinyinEqual(a,b){
  const x=wbParsePinyin(a),y=wbParsePinyin(b);
  return x.base===y.base&&x.tone===y.tone;
}
function wbScorableItems(d){
  const items=[];
  if(d.exercises){
    d.exercises.forEach(function(ex){
      if(['fill-initial','fill-final','fill-tone','choose-syllable','choose-word','picture-mcq'].indexOf(ex.type)>=0){
        ex.items.forEach(function(it){items.push({key:'ex'+ex.no+'-'+it.no,ex:ex,it:it});});
      }
    });
  }
  if(d.listening)d.listening.items.forEach(function(it){items.push({key:'lis-'+it.no,ex:null,it:it,part:'listening'});});
  if(d.reading)d.reading.items.forEach(function(it){items.push({key:'read-'+it.no,ex:null,it:it,part:'reading'});});
  return items;
}
function wbTotal(d){return wbScorableItems(d).length;}
function wbCorrect(d){return wbScorableItems(d).filter(function(x){const a=wbState&&wbState.answers[x.key];return a&&a.correct;}).length;}
function wbFindItem(d,key){
  if(key.indexOf('ex')===0){
    const m=key.match(/^ex(\d+)-(\d+)$/);
    if(!m)return null;
    const ex=(d.exercises||[]).find(function(e){return e.no===+m[1];});
    if(!ex)return null;
    const it=ex.items.find(function(x){return x.no===+m[2];});
    if(!it)return null;
    if(ex.type==='fill-tone')return{answer:it.answer,display:'thanh '+it.answer,type:ex.type};
    if(ex.type==='fill-initial'||ex.type==='fill-final')return{answer:it.answer,display:it.full||it.answer,type:ex.type,toneOptional:!!ex.toneOptional};
    if(ex.type==='picture-mcq'){
      const dlg=(ex.dialogues||[])[+it.answer-1]||'';
      return{answer:String(it.answer),display:dlg,type:ex.type};
    }
    if(it.options&&/^[A-D]$/.test(String(it.answer))){
      const idx='ABCD'.indexOf(it.answer);
      return{answer:it.options[idx],display:it.options[idx],type:ex.type};
    }
    return{answer:it.answer,display:it.answer,type:ex.type};
  }
  if(key.indexOf('lis-')===0){
    const it=(d.listening?d.listening.items:[]).find(function(x){return x.no===+key.slice(4);});
    if(!it)return null;
    const idx='ABCD'.indexOf(it.answer);
    return{answer:it.options[idx],display:it.answer+' · '+it.options[idx],type:'moni'};
  }
  if(key.indexOf('read-')===0){
    const it=(d.reading?d.reading.items:[]).find(function(x){return x.no===+key.slice(5);});
    if(!it)return null;
    const idx='ABCD'.indexOf(it.answer);
    return{answer:it.options[idx],display:it.answer+' · '+it.options[idx],type:'moni'};
  }
  return null;
}
function wbNick(){
  try{
    var p=JSON.parse(localStorage.getItem((window.LB&&window.LB.KEY)||'hoc-hsk-lb-v1')||'null');
    if(p&&p.name)return String(p.name).trim();
  }catch(e){}
  return '';
}
function wbAnswered(d){return wbScorableItems(d).filter(function(x){return wbState&&wbState.answers[x.key];}).length;}
function wbOptClass(ans,v){
  if(!ans||ans.given!==v)return '';
  if(!wbState.checked)return ' wb-chosen';
  return ans.correct?' wb-chosen-ok':' wb-chosen-bad';
}
function wbUpdateScore(){
  const el=document.getElementById('wbScore');
  if(!el||!wbState)return;
  const d=wbLessonData();
  if(!d)return;
  const total=wbTotal(d),correct=wbCorrect(d),answered=wbAnswered(d);
  el.textContent=wbState.checked?('Đúng '+correct+'/'+total+' câu'):('Đã làm '+answered+'/'+total+' câu');
  const bar=document.getElementById('wbScoreBar');
  if(bar)bar.style.width=(total?Math.round((wbState.checked?correct:answered)/total*100):0)+'%';
  const sub=document.getElementById('wbScoreLine');
  if(sub)sub.innerHTML=wbState.checked?('Điểm của bạn: <strong>'+correct+'/'+total+'</strong>'):('Đã làm <strong>'+answered+'/'+total+'</strong> câu. Bấm Kiểm tra đáp án để xem điểm nhé.');
}
function wbMarkAnswered(btn,key){
  const box=document.querySelector('[data-wb-item="'+key+'"]');
  if(box){
    box.querySelectorAll('button[data-wb-opt],button[data-wb-tone]').forEach(function(b){b.classList.remove('wb-chosen');});
  }
  if(btn)btn.classList.add('wb-chosen');
}
function wbMarkItem(btn,key,correct,correctAnswer){
  const box=document.querySelector('[data-wb-item="'+key+'"]');
  if(box){
    box.classList.add(correct?'wb-correct':'wb-wrong');
    const fb=box.querySelector('.wb-feedback');
    if(fb)fb.innerHTML=correct?'<span class="wb-ok">✓ Đúng rồi!</span>':'<span class="wb-bad">✗ Chưa đúng. Đáp án: <strong>'+esc(correctAnswer)+'</strong></span>';
    box.querySelectorAll('button[data-wb-opt],button[data-wb-tone],button[data-wb-check]').forEach(function(b){b.disabled=true;});
    const inp=box.querySelector('input.wb-input');if(inp)inp.disabled=true;
  }
  if(btn)btn.classList.add(correct?'wb-chosen-ok':'wb-chosen-bad');
}
function wbSave(){if(!wbState)return;progSave('workbook',wbState.lesson,{answers:wbState.answers,extra:wbState.extra||{},checked:wbState.checked,submitted:wbState.submitted,submitMsg:wbState.submitMsg,elapsedMs:Date.now()-wbState.startTs})}
function wbAnswerOpt(btn,key,val){
  if(!wbState||wbState.checked)return;
  const d=wbLessonData();if(!d)return;
  const found=wbFindItem(d,key);if(!found)return;
  const correct=val===found.answer;
  wbState.answers[key]={given:val,correct:correct,correctAnswer:found.display};wbSave();
  wbMarkAnswered(btn,key);
  wbUpdateScore();
}
function wbAnswerTone(btn,key,val){
  if(!wbState||wbState.checked)return;
  const d=wbLessonData();if(!d)return;
  const found=wbFindItem(d,key);if(!found)return;
  const correct=String(val)===String(found.answer);
  wbState.answers[key]={given:WB_TONE_MARKS[val],correct:correct,correctAnswer:'thanh '+found.answer};wbSave();
  wbMarkAnswered(btn,key);
  wbUpdateScore();
}
function wbCheckFill(key){
  if(!wbState||wbState.checked)return;
  const d=wbLessonData();if(!d)return;
  const found=wbFindItem(d,key);if(!found)return;
  const inp=document.getElementById('wb-in-'+key);
  const val=inp?inp.value.trim():'';
  if(!val){if(wbState.answers[key]){delete wbState.answers[key];wbSave();wbUpdateScore();}return;}
  let correct=false;
  if(found.type==='fill-initial'){correct=val.toLowerCase()===String(found.answer).toLowerCase();}
  else if(found.toneOptional){correct=wbParsePinyin(val).base===wbParsePinyin(found.answer).base;}
  else{correct=wbPinyinEqual(val,found.answer);}
  wbState.answers[key]={given:val,correct:correct,correctAnswer:found.display};wbSave();
  wbUpdateScore();
}
function wbCheckAll(){
  if(!wbState||wbState.checked)return;
  const d=wbLessonData();if(!d)return;
  document.querySelectorAll('input.wb-input').forEach(function(inp){if(inp.id&&inp.id.indexOf('wb-in-')===0)wbCheckFill(inp.id.slice(6));});
  wbScorableItems(d).forEach(function(x){
    if(!wbState.answers[x.key]){
      const found=wbFindItem(d,x.key);
      wbState.answers[x.key]={given:'',correct:false,correctAnswer:found?found.display:''};
    }
  });
  wbState.checked=true;
  wbScorableItems(d).forEach(function(x){
    const a=wbState.answers[x.key];
    wbMarkItem(null,x.key,a.correct,a.correctAnswer);
  });
  wbUpdateScore();
  /* Sách bài tập cộng điểm xếp hạng bằng đúng số câu đúng (44/45 → +44),
     không quy đổi thang 30 như luyện tập, và CHỈ CỘNG LẦN ĐẦU — làm lại bài
     đó không cộng nữa, kể cả cao hơn (LB.award tự chặn, xem leaderboard.js).
     Gọi LB.award trực tiếp (không qua lbAwardOnce) vì wbCheckAll đã chặn
     chấm 2 lần trong 1 lượt làm. */
  wbSave();if(window.LB)LB.award('workbook','workbook:'+lbCourseKey()+':'+wbState.lesson,wbCorrect(d),wbTotal(d));
  const b=document.getElementById('wbCheck');if(b)b.disabled=true;
  const msg=document.getElementById('wbSubmitMsg');
  if(msg)msg.textContent='Bạn làm đúng '+wbCorrect(d)+'/'+wbTotal(d)+' câu!';
}
function wbSubmit(){
  const msgEl=document.getElementById('wbSubmitMsg');
  const nick=wbNick();
  if(!nick){if(msgEl)msgEl.innerHTML='Bạn chưa có tên nick. Vào <a href="/bang-xep-hang">Bảng xếp hạng</a> để đặt tên nick rồi quay lại nộp nhé.';return;}
  const d=wbLessonData();if(!d)return;
  const total=wbTotal(d),correct=wbCorrect(d);
  const secs=Math.max(1,Math.round((Date.now()-wbState.startTs)/1000));
  const score=correct+'/'+total;
  if(msgEl)msgEl.textContent='Đang gửi…';
  fetch(WB_SUBMIT_URL,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({name:nick,lesson:'Bài '+wbState.lesson,time:secs+' giây',score:score,extra:wbExtraCols(d)})})
  .then(function(){wbState.submitted=true;wbState.submitMsg='Đã gửi kết quả cho giáo viên. Cảm ơn bạn!';wbSave();if(msgEl)msgEl.textContent=wbState.submitMsg;const b=document.getElementById('wbSubmit');if(b)b.disabled=true;})
  .catch(function(){if(msgEl)msgEl.textContent='Gửi chưa được, kiểm tra mạng rồi bấm gửi lại nhé.';});
}
function wbReset(){
  if(!wbState)return;
  progClear('workbook',wbState.lesson);
  wbState.answers={};wbState.extra={};wbState.startTs=Date.now();wbState.submitted=false;wbState.submitMsg='';wbState.checked=false;
  renderWorkbook();
}
function wbStripPartPrefix(s){
  return String(s||'').replace(/^第[^：]+：/,'');
}
function wbCols(ex,fallback){
  return ex.cols||fallback;
}
var WB_PART_ORD=['第一部分','第二部分','第三部分','第四部分'];
function wbPartOrd(n){
  return WB_PART_ORD[n-1]+' · Phần '+n;
}
function wbExampleHTML(ex,pics,alts){
  if(!ex)return '';
  let h='<div class="wb-example"><div class="wb-example-q">例如：'+esc(ex.question)+'</div>';
  if(ex.pinyin)h+='<div class="wb-example-py">'+esc(ex.pinyin)+'</div>';
  if(pics&&pics.length===ex.options.length){
    h+='<div class="wb-example-pics" data-count="'+pics.length+'">'+pics.map(function(src,i){
      const L='ABCD'[i];
      const isAns=ex.answer===L;
      return '<figure class="wb-example-pic'+(isAns?' is-answer':'')+'"><img src="'+esc(src)+'" alt="'+esc((alts&&alts[i])||ex.options[i])+'" loading="lazy">'+(isAns?'<span class="wb-example-tick">✓</span>':'')+'<figcaption>'+L+(isAns?' ✓':'')+'</figcaption></figure>';
    }).join('')+'</div></div>';
    return h;
  }
  h+='<div class="wb-example-opts">'+ex.options.map(function(o,i){
    const L='ABCD'[i];
    return '<span class="wb-example-opt"><span class="ans-num">'+L+'.</span> '+esc(o)+(ex.answer===L?'<span class="wb-ok"> ✓</span>':'')+'</span>';
  }).join('')+'</div></div>';
  return h;
}
function wbFeedbackHTML(ans){
  if(!(ans&&wbState.checked))return '';
  return ans.correct?'<span class="wb-ok">✓ Đúng rồi!</span>':'<span class="wb-bad">✗ Chưa đúng. Đáp án: <strong>'+esc(ans.correctAnswer)+'</strong></span>';
}
function wbOptsHTML(key,ans,options,optPy){
  const row=options.length>=2&&options.every(function(o){return [...String(o)].length<=8&&!/[。？！；]/.test(o);});
  return '<div class="wb-opts'+(row?' wb-opts-row':'')+'"'+(row?' data-count="'+options.length+'"':'')+'>'+options.map(function(o,i){return '<button class="wb-opt'+wbOptClass(ans,o)+'" data-wb-opt="'+key+'" data-val="'+esc(o)+'"'+(wbState.checked?' disabled':'')+'><span class="ans-num">'+String.fromCharCode(65+i)+'</span><span>'+(optPy&&optPy[i]?rubyLine(o,optPy[i]):esc(o))+'</span></button>';}).join('')+'</div>';
}
var WB_NUM_MARKS=['①','②','③','④'];
function wbDialoguesHTML(ex){
  if(!ex.dialogues||!ex.dialogues.length)return '';
  return '<div>'+ex.dialogues.map(function(dg,i){return '<p class="wb-passage">'+(ex.dlgPy&&ex.dlgPy[i]?rubyLine(dg,ex.dlgPy[i]):esc(dg))+'</p>';}).join('')+'</div>';
}
function wbPicOptsHTML(key,ans,it){
  return '<div class="wb-grid wb-grid-pic" data-cols="'+it.pictures.length+'">'+it.pictures.map(function(src,i){
    const L='ABCD'[i];
    return '<button class="wb-opt wb-pic-opt'+wbOptClass(ans,it.options[i])+'" data-wb-opt="'+key+'" data-val="'+esc(it.options[i])+'"'+(wbState.checked?' disabled':'')+'><img src="'+src+'" alt="'+esc(((it.picAlts||[])[i])||('Hình '+L))+'" loading="lazy"><span class="ans-num">'+L+'</span></button>';
  }).join('')+'</div>';
}
function wbLetterOptsHTML(key,ans,it){
  return '<div class="wb-tone-row">'+it.options.map(function(o,i){
    const L='ABCD'[i];
    return '<button class="wb-opt'+wbOptClass(ans,o)+'" data-wb-opt="'+key+'" data-val="'+esc(o)+'"'+(wbState.checked?' disabled':'')+'><span class="ans-num">'+L+'</span></button>';
  }).join('')+'</div>';
}
function wbNumPickerHTML(key,ans,n){
  return '<div class="wb-tone-row">'+WB_NUM_MARKS.slice(0,n).map(function(c,i){return '<button class="wb-opt'+wbOptClass(ans,String(i+1))+'" data-wb-opt="'+key+'" data-val="'+(i+1)+'" title="Hội thoại '+(i+1)+'"'+(wbState.checked?' disabled':'')+'><span>'+c+'</span></button>';}).join('')+'</div>';
}
function wbItemHTML(d,ex,it,row){
  const key='ex'+ex.no+'-'+it.no;
  const ans=wbState.answers[key];
  if(ex.type==='read-aloud'){
    return '<div class="wb-cell"><span class="wb-item-no">'+it.no+'.</span> <span class="wb-text">'+esc(it.text)+'</span></div>';
  }
  if(ex.type==='distinguish'){
    return '<div class="wb-cell"><span class="wb-item-no">'+it.no+'.</span> <span class="wb-text">'+esc(it.pair[0])+' / '+esc(it.pair[1])+'</span></div>';
  }
  let head='<div class="wb-item-head"><span class="wb-item-no">'+it.no+'.</span>';
  let body='';
  if(ex.type==='fill-initial'||ex.type==='fill-final'){
    head+='<span class="wb-printed">'+esc(it.printed)+'</span></div>';
    body='<div class="wb-fill-row"><input id="wb-in-'+key+'" class="wb-input" placeholder="'+(ex.type==='fill-initial'?'thanh mẫu':'vận mẫu')+'" autocomplete="off"'+(ans?' value="'+esc(ans.given)+'"':'')+(wbState.checked?' disabled':'')+'></div>';
  }else if(ex.type==='fill-tone'){
    head+='<span class="wb-printed">'+esc(it.printed)+'</span></div>';
    body='<div class="wb-tone-row">'+[1,2,3,4].map(function(t){return '<button class="wb-tone-btn'+wbOptClass(ans,WB_TONE_MARKS[t])+'" data-wb-tone="'+key+'" data-val="'+t+'" title="Thanh '+t+'"'+(wbState.checked?' disabled':'')+'>'+wbToneSVG(t)+'</button>';}).join('')+'</div>';
  }else if(ex.type==='choose-syllable'||ex.type==='choose-word'){
    head+='</div>';
    body=wbOptsHTML(key,ans,it.options);
  }else if(ex.type==='picture-mcq'){
    head+='</div>';
    const pic='assets/workbook-photos/wb-l'+wbState.lesson+'-'+ex.no+'-'+it.no+'.jpg';
    body='<div class="wb-pic"><img src="'+pic+'" alt="Hình minh họa câu '+it.no+'" loading="lazy"></div>'+wbNumPickerHTML(key,ans,(ex.dialogues||[]).length);
  }else{
    head+='</div>';
  }
  const wrap=row?'wb-item':'wb-cell wb-item';
  return '<div class="'+wrap+'" data-wb-item="'+key+'">'+head+body+'<div class="wb-feedback">'+wbFeedbackHTML(ans)+'</div></div>';
}
function wbExerciseItemsHTML(d,ex){
  const items=ex.items||[];
  if(ex.layout==='list'){
    return '<div class="wb-list" data-layout="list">'+items.map(function(it){return '<div class="wb-list-item"><span class="wb-item-no">('+it.no+')</span> <span class="wb-text">'+esc(it.text)+'</span></div>';}).join('')+'</div>';
  }
  if(ex.type==='read-aloud'){
    const cols=wbCols(ex,4);
    if(items.length>16){
      let h='';
      for(let i=0;i<items.length;i+=16){
        h+='<div class="wb-box"><div class="wb-grid wb-grid-read" data-cols="'+cols+'">'+items.slice(i,i+16).map(function(it){return wbItemHTML(d,ex,it);}).join('')+'</div></div>';
      }
      return h;
    }
    return '<div class="wb-grid wb-grid-read" data-cols="'+cols+'">'+items.map(function(it){return wbItemHTML(d,ex,it);}).join('')+'</div>';
  }
  if(ex.type==='distinguish'){
    const notes=items.filter(function(it){return it.note;});
    return '<div class="wb-grid wb-grid-dist" data-cols="'+wbCols(ex,2)+'">'+items.map(function(it){return wbItemHTML(d,ex,it);}).join('')+'</div>'+(notes.length?'<div>'+notes.map(function(it){return '<p class="wb-note">'+it.no+'. '+esc(it.note)+'</p>';}).join('')+'</div>':'');
  }
  if(ex.type==='fill-initial'||ex.type==='fill-final'){
    return '<div class="wb-grid wb-grid-fill" data-cols="'+wbCols(ex,5)+'">'+items.map(function(it){return wbItemHTML(d,ex,it);}).join('')+'</div>';
  }
  if(ex.type==='fill-tone'){
    return '<div class="wb-grid wb-grid-tone" data-cols="'+wbCols(ex,4)+'">'+items.map(function(it){return wbItemHTML(d,ex,it);}).join('')+'</div>';
  }
  if(ex.type==='choose-syllable'||ex.type==='choose-word'){
    return '<div class="wb-grid wb-grid-choose" data-cols="'+wbCols(ex,2)+'">'+items.map(function(it){return wbItemHTML(d,ex,it);}).join('')+'</div>';
  }
  if(ex.type==='picture-mcq'){
    const dlg=wbDialoguesHTML(ex);
    if(ex.layout==='picture-row'){
      return dlg+'<div class="wb-grid wb-grid-picrow" data-cols="'+wbCols(ex,3)+'" data-layout="picture-row">'+items.map(function(it){return wbItemHTML(d,ex,it);}).join('')+'</div>';
    }
    return dlg+items.map(function(it){return wbItemHTML(d,ex,it,true);}).join('');
  }
  return items.map(function(it){return wbItemHTML(d,ex,it,true);}).join('');
}
function wbMoniListenHTML(d,it,ownPics){
  const key='lis-'+it.no;
  const ans=wbState.answers[key];
  let h='<div class="wb-item" data-wb-item="'+key+'">';
  h+='<div class="wb-item-head"><span class="wb-item-no">'+it.no+'.</span></div>';
  if(it.pictures){
    h+=ownPics?wbPicOptsHTML(key,ans,it):wbLetterOptsHTML(key,ans,it);
  }else{
    if(ownPics&&it.pictureDesc)h+='<p class="wb-picdesc">'+esc(it.pictureDesc)+'</p>';
    h+=wbOptsHTML(key,ans,it.options,it.optPy);
  }
  h+='<div class="wb-feedback">'+wbFeedbackHTML(ans)+'</div>';
  h+='</div>';
  return h;
}
function wbMoniReadHTML(d,it,groupBody,ownPics){
  const key='read-'+it.no;
  const ans=wbState.answers[key];
  let h='<div class="wb-item" data-wb-item="'+key+'">';
  h+='<div class="wb-item-head"><span class="wb-item-no">'+it.no+'.</span></div>';
  if(it.passage)h+='<p class="wb-passage">'+(it.py?rubyLine(it.passage,it.py):esc(it.passage))+'</p>';
  if(it.question&&it.question!==groupBody)h+='<p class="wb-question">'+(it.qpy?rubyLine(it.question,it.qpy):esc(it.question))+'</p>';
  if(it.pictures){
    h+=ownPics?wbPicOptsHTML(key,ans,it):wbLetterOptsHTML(key,ans,it);
  }else{
    if(ownPics&&it.optionsDesc)h+='<p class="wb-picdesc">'+esc(it.optionsDesc)+'</p>';
    h+=wbOptsHTML(key,ans,it.options,it.optPy);
  }
  h+='<div class="wb-feedback">'+wbFeedbackHTML(ans)+'</div>';
  h+='</div>';
  return h;
}

function wbExtraCols(d){
  const cols=['','','','','',''];
  if(!d||!d.extra||!wbState||!wbState.extra)return cols;
  (d.extra.translate||[]).forEach(function(t,i){if(i<3)cols[i]=(wbState.extra['t'+i]||'').trim();});
  (d.extra.pics||[]).forEach(function(p,i){if(i<3)cols[3+i]=(wbState.extra['p'+i]||'').trim();});
  return cols;
}
function wbExtraHTML(d){
  if(!d||!d.extra)return '';
  const ex=wbState.extra||{};
  const trList=d.extra.translate||[];
  const picList=d.extra.pics||[];
  let h='<article class="grammar-card wb-ex wb-extra">';
  h+='<div class="wb-extra-head"><div class="grammar-title">Bài tập làm thêm</div><span class="wb-extra-badge">Không bắt buộc · Gửi kèm giáo viên</span></div>';
  h+='<div class="grammar-body">';
  h+='<p class="wb-extra-lead">Phần này không chấm điểm tự động. Bài viết của bạn được lưu tự động và gửi kèm cho giáo viên khi bấm <strong>Nộp cho giáo viên</strong>.</p>';
  if(trList.length){
    h+='<section class="wb-extra-sec"><div class="wb-extra-sec-head"><span class="wb-extra-tag">Phần 1</span><h4 class="wb-extra-sec-title">Dịch câu từ tiếng Việt sang tiếng Trung</h4></div><div class="wb-extra-list">';
    trList.forEach(function(t,i){
      h+='<div class="wb-extra-card">'
        +'<label class="wb-extra-qrow" for="wb-extra-t'+i+'"><span class="wb-extra-idx">'+(i+1)+'</span><span class="wb-extra-q">'+esc(t.vi)+'</span></label>'
        +'<textarea class="wb-extra-input" id="wb-extra-t'+i+'" rows="2" placeholder="Nhập câu tiếng Trung của bạn…">'+esc(ex['t'+i]||'')+'</textarea>'
        +'</div>';
    });
    h+='</div></section>';
  }
  if(picList.length){
    h+='<section class="wb-extra-sec"><div class="wb-extra-sec-head"><span class="wb-extra-tag">Phần 2</span><h4 class="wb-extra-sec-title">Nhìn tranh đặt câu</h4></div><div class="wb-extra-list">';
    picList.forEach(function(p,i){
      h+='<div class="wb-extra-card wb-extra-pic-card">'
        +'<div class="wb-extra-pic-media"><img class="wb-extra-img" src="'+esc(p.img)+'" alt="Tranh '+(i+1)+'" loading="lazy"></div>'
        +'<div class="wb-extra-pic-body">'
          +'<label class="wb-extra-pic-lbl" for="wb-extra-p'+i+'"><span class="wb-extra-idx">'+(i+1)+'</span><span>Đặt câu mô tả tranh '+(i+1)+'</span></label>'
          +'<textarea class="wb-extra-input" id="wb-extra-p'+i+'" rows="3" placeholder="Viết câu tiếng Trung theo nội dung tranh…">'+esc(ex['p'+i]||'')+'</textarea>'
        +'</div>'
        +'</div>';
    });
    h+='</div></section>';
  }
  h+='</div></article>';
  return h;
}
function wbSubmitHTML(l,d){
  const total=wbTotal(d),correct=wbCorrect(d),answered=wbAnswered(d);
  const nick=wbNick();
  const line=wbState.checked?('Điểm của bạn: <strong>'+correct+'/'+total+'</strong>'):('Đã làm <strong>'+answered+'/'+total+'</strong> câu. Bấm Kiểm tra đáp án để xem điểm nhé.');
  const nickLine=nick?('Tên nick sẽ nộp: <strong>'+esc(nick)+'</strong>'):('Chưa có tên nick. Vào <a href="/bang-xep-hang">Bảng xếp hạng</a> để đặt tên nick trước khi nộp nhé.');
  return '<article class="grammar-card wb-submit"><div class="grammar-title">Kiểm tra và nộp bài</div><div class="grammar-body">'
  +'<p id="wbScoreLine">'+line+'</p>'
  +'<p class="wb-note">'+nickLine+'</p>'
  +'<div class="wb-submit-row"><button class="py-mixer-listen is-primary" id="wbCheck"'+(wbState.checked?' disabled':'')+'>Kiểm tra đáp án</button><button class="py-mixer-listen" id="wbSubmit"'+(wbState.submitted?' disabled':'')+'>Nộp cho giáo viên</button><button class="py-mixer-listen" id="wbRetry">Làm lại</button></div>'
  +'<p id="wbSubmitMsg">'+esc(wbState.submitMsg||'')+'</p>'
  +'</div></article>';
}
function wbPanelHTML(l,d){
  const total=wbTotal(d),correct=wbCorrect(d);
  let h='<button class="back-to-zone" data-tab="practice">← Tất cả dạng luyện tập</button>';
  h+='<div class="dictation-shell">';
  h+='<div class="gz-head"><span class="level-badge">Sách bài tập</span><h3 class="game-title">Sách bài tập · Bài '+l.num+'</h3><p class="gz-sub">'+esc(d.section)+' · '+esc(d.sectionVi)+(d.track?' · ♪ '+esc(d.track):'')+' · '+total+' câu chấm điểm</p></div>';
  const answered=wbAnswered(d);
  h+='<div class="wb-score"><span id="wbScore">'+(wbState.checked?('Đúng '+correct+'/'+total+' câu'):('Đã làm '+answered+'/'+total+' câu'))+'</span><div class="quiz-progress"><i id="wbScoreBar" style="width:'+(total?Math.round((wbState.checked?correct:answered)/total*100):0)+'%"></i></div></div>';
  const wbMainSrc=wbAudioSrc();
  const wbMoniSrc=d.listening?wbMoniAudioSrc(d):'';
  const wbHasTwoAudio=!!(d.exercises&&d.listening&&wbMoniSrc&&wbMoniSrc!==wbMainSrc);
  h+=origAudioHTML(wbMainSrc,wbHasTwoAudio?('Nghe 听读练 · '+d.audio):('Nghe toàn bài · '+d.audio));
  if(d.exercises){
    d.exercises.forEach(function(ex){
      h+='<article class="grammar-card wb-ex"><div class="grammar-title"><span class="g-num">'+ex.no+'.</span> '+esc(ex.title)+'</div><div class="grammar-body">';
      h+='<p>'+esc(ex.titleVi)+'</p>';
      if(ex.type==='read-aloud'||ex.type==='distinguish'){
        h+='<p class="wb-note">Nghe rồi đọc to theo, không tính điểm.</p>';
      }
      const rng=wbExerciseRange(d,ex);
      h+='<button class="py-mixer-listen is-primary" data-wb-play data-src="'+wbAudioSrc()+'" data-start="'+rng[0]+'">▶ Nghe toàn bài tập</button>';
      h+=wbExerciseItemsHTML(d,ex);
      h+='</div></article>';
    });
  }
  if(d.listening){
    if(d.exercises)h+='<div class="wb-part"><div class="wb-part-title">模拟测练 · Luyện tập mô phỏng</div></div>';
    if(wbHasTwoAudio)h+=origAudioHTML(wbMoniSrc,'Nghe mô phỏng · '+((d.listening&&d.listening.audio)||d.audio));
    h+='<article class="grammar-card wb-ex"><div class="grammar-title">'+esc(d.listening.part)+' <span style="font-weight:600;color:var(--muted);font-size:.95rem">('+esc(d.listening.partVi)+')</span>'+(d.listening.track?' <span style="font-weight:600;color:var(--muted);font-size:.95rem">♪ '+esc(d.listening.track)+'</span>':'')+'</div><div class="grammar-body">';
    d.listening.parts.forEach(function(part){
      const items=d.listening.items.filter(function(it){return it.partNo===part.partNo;});
      const nos=items.map(function(it){return it.no;});
      const lo=Math.min.apply(null,nos),hi=Math.max.apply(null,nos);
      const sharedPic=items.length>0&&items.every(function(it){return it.pictureDesc&&it.pictureDesc===items[0].pictureDesc;});
      const sharedPics=items.length>0&&items.every(function(it){return it.pictures&&items[0].pictures&&it.pictures.join('|')===items[0].pictures.join('|');});
      h+='<div class="wb-part"><div class="wb-part-head"><div class="wb-part-ord">'+esc(wbPartOrd(part.partNo))+'</div><div class="wb-part-title">'+esc(part.instruction)+'</div><p class="wb-note">'+esc(part.instructionVi)+'</p>';
      if(!sharedPics&&sharedPic)h+='<p class="wb-picdesc">'+esc(items[0].pictureDesc)+'</p>';
      h+='<button class="py-mixer-listen is-primary" data-wb-play data-src="'+wbMoniAudioSrc(d)+'" data-start="'+part.audioRange[0]+'">▶ Nghe (Câu '+lo+'-'+hi+')</button></div>';
      h+=wbExampleHTML(part.example,part.example.pictures||(sharedPics?items[0].pictures:null),part.example.picAlts||(sharedPics?items[0].picAlts:null));
      items.forEach(function(it){h+=wbMoniListenHTML(d,it,!sharedPic);});
      h+='</div>';
    });
    h+='</div></article>';
  }
  if(d.reading){
    h+='<article class="grammar-card wb-ex"><div class="grammar-title">'+esc(d.reading.part)+' <span style="font-weight:600;color:var(--muted);font-size:.95rem">('+esc(d.reading.partVi)+')</span></div><div class="grammar-body">';
    d.reading.parts.forEach(function(part){
      const items=d.reading.items.filter(function(it){return it.partNo===part.partNo;});
      const groupBody=wbStripPartPrefix(part.instruction);
      const sharedDesc=items.length>0&&items.every(function(it){return it.optionsDesc&&it.optionsDesc===items[0].optionsDesc;});
      const sharedPics=items.length>0&&items.every(function(it){return it.pictures&&items[0].pictures&&it.pictures.join('|')===items[0].pictures.join('|');});
      h+='<div class="wb-part"><div class="wb-part-head"><div class="wb-part-ord">'+esc(wbPartOrd(part.partNo))+'</div><div class="wb-part-title">'+esc(part.instruction)+'</div><p class="wb-note">'+esc(part.instructionVi)+'</p>';
      if(!sharedPics&&sharedDesc)h+='<p class="wb-picdesc">'+esc(items[0].optionsDesc)+'</p>';
      h+='</div>';
      h+=wbExampleHTML(part.example,part.example.pictures||(sharedPics?items[0].pictures:null),part.example.picAlts||(sharedPics?items[0].picAlts:null));
      items.forEach(function(it){h+=wbMoniReadHTML(d,it,groupBody,!sharedDesc);});
      h+='</div>';
    });
    h+='</div></article>';
  }
  h+=wbExtraHTML(d);
  h+=wbSubmitHTML(l,d);
  h+='</div>';
  return h;
}
function renderWorkbook(){
  const panel=document.getElementById('workbookPanel');
  if(!panel)return;
  if(activeTab!=='workbook')return;
  const l=lessons[activeLesson];
  const d=wbLessonData();
  if(!d){
    panel.innerHTML='<button class="back-to-zone" data-tab="practice">← Tất cả dạng luyện tập</button><div class="dictation-shell"><div class="score-card"><span class="level-badge">Sắp ra mắt</span><h3>Sách bài tập · Bài '+l.num+'</h3><p>Phần này đang được biên soạn, sẽ ra mắt sau nhé.</p><button class="action" data-tab="practice">Chọn dạng luyện tập khác</button></div></div>';
    return;
  }
  if(!wbState||wbState.lesson!==l.num){
    const _sv=progLoad('workbook',l.num);
    wbState=_sv?{lesson:l.num,startTs:Date.now()-(_sv.elapsedMs||0),answers:_sv.answers||{},extra:_sv.extra||{},submitted:!!_sv.submitted,submitMsg:_sv.submitMsg||'',checked:!!_sv.checked}:{lesson:l.num,startTs:Date.now(),answers:{},extra:{},submitted:false,submitMsg:'',checked:false};
  }
  panel.innerHTML=wbPanelHTML(l,d);
  wbWireTopAudio();
}

document.addEventListener('visibilitychange',()=>{if(document.hidden)wbSave()});
window.addEventListener('pagehide',()=>{wbSave()});
document.addEventListener('click',e=>{
  const pl=e.target.closest('[data-wb-play]');
  if(pl){wbPlaySegment(pl.dataset.src,+pl.dataset.start,pl.dataset.end?+pl.dataset.end:null);return;}
  const opt=e.target.closest('[data-wb-opt]');
  if(opt&&!opt.disabled){wbAnswerOpt(opt,opt.dataset.wbOpt,opt.dataset.val);return;}
  const tn=e.target.closest('[data-wb-tone]');
  if(tn&&!tn.disabled){wbAnswerTone(tn,tn.dataset.wbTone,tn.dataset.val);return;}
  if(e.target.id==='wbCheck'){wbCheckAll();return;}
  if(e.target.id==='wbSubmit'){wbSubmit();return;}
  if(e.target.id==='wbRetry'){wbReset();return;}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.id&&e.target.id.indexOf('wb-in-')===0){e.preventDefault();wbCheckFill(e.target.id.slice(6));}
});
document.addEventListener('input',e=>{
  const inp=e.target;
  if(inp&&inp.id&&inp.id.indexOf('wb-in-')===0){wbCheckFill(inp.id.slice(6));}
  if(inp&&inp.id&&inp.id.indexOf('wb-extra-')===0&&wbState){wbState.extra=wbState.extra||{};wbState.extra[inp.id.slice(9)]=inp.value;wbSave();}
});
