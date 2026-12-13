(function () {
  "use strict";
  const $=id=>document.getElementById(id), C=window.segmentCore;
  const scroll=$("caption-scroll"), question=$("question"), images=window.smartCaptionChatAttachments;
  const time=t=>C.timestamp(t).replace(/\.000$/,"");
  const label=r=>time(r.start)+" – "+time(r.end);
  const post=(name,data)=>iina.postMessage(name,data);
  const provider=()=>({provider:$("provider").value,model:$("model").value,customModel:$("custom-model").value});
  function modelName(){const p=provider();return p.model==="__custom__"?p.customModel:p.model;}
  function hasVideo(){return window.smartMediaCaps?.hasVideo!==false;}
  let source={}, rows=[], cues=[], indexed=[], selection=null, scope=null, anchor=null, cursor=0;
  let redraw, results=[], highlighted=-1, pending=null, loop=false, serial=0, debounce, noticeTimer;
  const batchSize=40;
  $("caption-forward").insertAdjacentHTML("afterend",'<button id="sc-find" aria-label="搜索字幕" title="搜索字幕 ⌘F"><svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg></button>');
  scroll.insertAdjacentHTML("beforebegin",[
    '<section id="sc-search" hidden>',
    '<div class="sc-bar"><label class="sc-field"><svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg><input type="search" id="sc-query" aria-label="搜索字幕" maxlength="500" autocomplete="off"></label>',
    '<select id="sc-track" aria-label="检索字幕轨道" hidden><option>主</option><option>副</option></select>',
    '<div class="sc-tabs"><button id="sc-local">搜索</button><button id="sc-ai">AI 检索</button></div><button id="sc-close" aria-label="关闭搜索">×</button></div>',
    '<div id="sc-config" hidden><div class="sc-llm"><select id="sc-provider" aria-label="检索服务商"></select><select id="sc-model" aria-label="检索模型"></select><button id="sc-submit">开始检索</button></div>',
    '<div id="sc-hint" role="status"></div></div></section>',
    '<div id="sc-results" hidden></div>'
  ].join(""));
  scroll.insertAdjacentHTML("afterend",[
    '<section id="sc-tools" class="sc-panel" hidden>',
    '<div class="sc-line"><strong id="sc-range"></strong><button id="sc-clear" class="secondary" aria-label="清除选区">×</button></div>',
    '<div class="sc-line"><button id="sc-loop" class="secondary">循环播放</button><button id="sc-ask" class="secondary">提问字幕</button><button id="sc-see">引用片段</button><button class="secondary" id="sc-export">导出片段</button></div></section>'
  ].join(""));
  document.body.insertAdjacentHTML("beforeend",[
    '<div id="sc-notice" role="status" hidden></div>',
    '<dialog id="sc-dialog" class="sc-panel"><strong id="sc-title"></strong>',
    '<video id="sc-player" controls playsinline hidden></video>',
    '<label id="sc-last">过去（秒）<input id="sc-seconds" type="number" min="0.1" max="120" value="10" step="0.1"></label>',
    '<fieldset id="sc-frame-options"><label>图片数量<input id="sc-count" type="number" min="1" max="24" step="1"></label></fieldset>',
    '<fieldset id="sc-clip-options"><label>开始（秒）<input id="sc-a" type="number" step="0.001" min="0"></label><label>结束（秒）<input id="sc-b" type="number" step="0.001" min="0"></label>',
    '<div id="sc-export-options"><label>音轨<select id="sc-audio"></select></label><label>附带独立SRT<input id="sc-srt" type="checkbox" checked></label>',
    '<button class="secondary" id="sc-preview-range">循环预览</button></div></fieldset>',
    '<p id="sc-detail"></p><div class="sc-line"><button class="secondary" id="sc-cancel">取消</button><button id="sc-run">确定</button></div></dialog>'
  ].join(""));
  const panel=$("sc-search"), input=$("sc-query"), track=$("sc-track"), list=$("sc-results");
  const dialog=$("sc-dialog"), run=$("sc-run"), detail=$("sc-detail");
  function notice(message) {
    const node=$("sc-notice");
    node.textContent=message;node.hidden=false;
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>node.hidden=true,4200);
  }
  function task(action,extra={}) {
    const id="range-"+ ++serial;
    if(action!=="loop" && action!=="stop") {
      if(pending){notice("请等待当前操作完成或取消。");return;}
      pending={id,action};
      run.disabled=true;
    }
    post("segment-action",{id,action,key:source.key,...extra});
  }
  function resetJob(cancel) {
    if(cancel && pending)post("segment-cancel",{id:pending.id});
    pending=null;run.disabled=false;
  }
  function stopLoop() {
    if(loop)task("stop");
    loop=false;loopButton();
  }
  function loopButton(){
    $("sc-loop").classList.toggle("active",loop);
    $("sc-loop").textContent=loop?"停止循环":"循环播放";
    $("sc-preview-range").textContent=loop?"停止预览":"循环预览";
  }
  iina.onMessage("segment-loop-state",data=>{loop=data.active;loopButton();});
  const picked=new Set();
  let selecting=false,drag=null,video=null;
  const menu=$("image-picker-menu");
  for(const [id,text] of Object.entries({refresh:"刷新",caption:"识别",translate:"翻译",optimize:"优化",transcript:"文稿"}))$(id).textContent=text;
  $("transcript").insertAdjacentHTML("beforebegin",'<button id="sc-select" type="button" hidden>选择</button>');
  function markRow(row,i){
    const on=picked.has(i);
    row.classList.toggle("sc-selected",on);
    if(selecting)row.setAttribute("aria-pressed",String(on));
    else row.removeAttribute("aria-pressed");
  }
  function paint() {
    $("sc-select").hidden=$("transcript").hidden=!cues.length;
    $("sc-select").textContent=selecting?"取消":"选择";
    $("sc-select").setAttribute("aria-pressed",String(selecting));
    scroll.classList.toggle("sc-selecting",selecting);
    $("sc-tools").hidden=!selecting || !panel.hidden;
    $("sc-clear").hidden=!selection;
    $("sc-ask").disabled=$("sc-loop").disabled=!selection;
    $("sc-see").disabled=$("sc-export").disabled=!selection || !hasVideo();
    const multi=selection?.ranges.length>1;
    $("sc-range").textContent=selection?picked.size+" 句 · "+(multi?selection.ranges.length+" 段":label(selection))+" · "+C.duration(selection).toFixed(1)+" 秒"+(selection.second?" · 副字幕":""):"点击或拖动选择字幕 · ⇧ 连选 · ⌘A 全选";
  }
  function changed() {
    stopLoop();
    selection=picked.size?{key:source.key,second:!!track.selectedIndex,...C.selected(cues,picked)}:null;
    paint();
  }
  function clear(stay=false) {
    drag=null;selecting=!!stay;anchor=null;
    picked.clear();rows.forEach(markRow);changed();
  }
  function fill(a,b,on) {
    for(let i=Math.min(a,b);i<=Math.max(a,b);i++){
      if(!rows[i])continue;
      if(on)picked.add(i);else picked.delete(i);
      markRow(rows[i],i);
    }
    cursor=b;changed();
  }
  function choose(a,b){
    clear(true);anchor=a;fill(a,b,true);
  }
  $("sc-select").onclick=()=>{
    if(!panel.hidden)toggleSearch(false);
    clear(!selecting);
  };
  $("sc-clear").onclick=()=>clear(true);
  $("sc-loop").onclick=()=>loop?stopLoop():task("loop",{scope:selection});
  function restore(value,clip=null){
    if([value,clip?.scope].some(r=>r && r.key!==source.key)){notice("媒体或字幕已变化，请重新选择。");return false;}
    window.__smartCaptionFollowup=null;
    if(video && video!==clip && !video.sent)post("reference-drop",{token:video.token});
    scope=value||null;video=clip||null;
    $("summary").title=scope||video?"请先移除片段，再总结全片":"";
    window.chatExtensions?.render();
    images.render();
    $("image-preview-bar").scrollLeft=0;
    return true;
  }
  function chat(){stopLoop();$("mode-chat").click();question.focus();}
  $("sc-ask").onclick=()=>{restore(selection);chat();};
  $("summary").addEventListener("click",e=>{if(scope||video){e.stopImmediatePropagation();notice("请先移除输入框中的片段，再总结全片。");}},true);
  function button(title,css,fn) {
    const el=document.createElement("button");
    el.type="button";el.title=title;el.className=css;el.setAttribute("aria-label",title);el.onclick=fn;
    return el;
  }
  function removeButton(title,fn) {
    const el=button(title,"sc-remove",fn);el.textContent="×";return el;
  }
  function cards(sub=scope,clip=video,sent=false) {
    const result=[];
    if(clip){
      const card=document.createElement("div");card.className="sc-film";
      const play=button("预览视频 · "+label(clip.scope),"sc-play",()=>preview(clip,!sent));
      for(const url of clip.strip){
        const cell=document.createElement("span");cell.style.backgroundImage='url("'+url+'")';play.append(cell);
      }
      const badge=document.createElement("b");
      badge.textContent="▶  "+(clip.length<10?clip.length.toFixed(1)+" 秒":time(Math.round(clip.length)));
      play.append(badge);card.append(play);
      if(!sent){
        const swap=button("切换为图片帧","sc-swap",()=>convert());
        swap.innerHTML='<svg viewBox="0 0 24 24"><path d="M3 8h17l-5-5m6 13H4l5 5"/></svg>';
        card.append(swap,removeButton("移除视频",()=>restore(scope)));
      }
      result.push(card);
    }
    if(sub){
      const card=document.createElement("div");card.className="sc-quote";
      card.innerHTML='<strong></strong><small></small>';
      card.querySelector("strong").textContent=(sub.second?"副字幕":"字幕")+" · "+sub.indices.length+" 句";
      card.querySelector("small").textContent=sub.ranges.length>1?sub.ranges.length+" 段 · "+C.duration(sub).toFixed(1)+" 秒":label(sub).replace(/\.\d+/g,"");
      card.title=sub.ranges.map(label).join("\n");
      if(!sent)card.append(removeButton("移除字幕",()=>restore(null,video)));
      result.push(card);
    }
    return result;
  }
  function addSent(box) {
    if(!box.segment&&!box.video)return;
    if(box.video)box.video.sent=true;
    let strip=box.querySelector(".user-attachment");
    if(!strip){
      strip=document.createElement("div");strip.className="user-attachment";
      box.insertBefore(strip,box.querySelector(".bubble"));
    }
    strip.prepend(...cards(box.segment,box.video,true));
  }
  function toggleSearch(open, focus) {
    panel.hidden=list.hidden=!open;
    scroll.hidden=open;paint();
    $("sc-find").setAttribute("aria-pressed",String(open));
    if(open){switchSearch(semantic);input.focus();input.select();}
    else {
      cancelSearch();
      if(focus!=null && rows[focus]) {
        rows[focus].focus({preventScroll:true});
        rows[focus].scrollIntoView({block:"center"});
      } else if(!selection)$("caption-recenter").click();
    }
  }
  $("sc-find").onclick=()=>toggleSearch(panel.hidden);
  $("sc-close").onclick=()=>toggleSearch(false);
  track.onchange=()=>{cancelSearch();display([]);clear();redraw(source);};
  function highlight(node,text,terms) {
    if(!terms.length){node.textContent=text;return;}
    const pattern=new RegExp("("+terms.map(t=>t.replace(/[.*+?^$()|[\]\\]/g,"\\$&")).join("|")+")","ig");
    text.split(pattern).forEach((part,i)=>{
      if(i%2){const mark=document.createElement("mark");mark.textContent=part;node.append(mark);}
      else node.append(part);
    });
  }
  function jump(hit) {
    post("jump",{time:cues[hit.i].start});
    toggleSearch(false,hit.i);
  }
  function renderResults(offset) {
    const terms=(semantic?[]:C.phrases(input.value).flat()).sort((a,b)=>b.length-a.length);
    const fragment=document.createDocumentFragment();
    results.slice(offset,offset+batchSize).forEach((hit,k)=>{
      const item=document.createElement("div");
      item.className="sc-hit";
      item.innerHTML='<button class="sc-text"><small></small><b></b></button><button class="secondary">选取</button>';
      item.querySelector("small").textContent=time(cues[hit.i].start)+(hit.end>hit.i?" – "+time(cues[hit.end].end):"")+(semantic?"  ·  相关度 "+hit.score:"");
      highlight(item.querySelector("b"),cues.slice(hit.i,hit.end+1).map(c=>c.text).join(" "),terms);
      item.firstChild.onclick=()=>jump(hit);
      item.lastChild.onclick=()=>{choose(hit.i,hit.end);toggleSearch(false,hit.i);};
      fragment.append(item);
    });
    list.append(fragment);
  }
  function mark(i) {
    list.children[highlighted]?.classList.remove("sc-current");
    highlighted=i;
    if(i>=list.children.length && i<results.length)renderResults(list.children.length);
    const item=list.children[i];
    if(item){item.classList.add("sc-current");item.scrollIntoView({block:"nearest"});}
  }
  list.onscroll=()=>{
    if(list.scrollHeight-list.scrollTop-list.clientHeight<120 && list.children.length<results.length)renderResults(list.children.length);
  };
  const aiProvider=$("sc-provider"),aiModel=$("sc-model");
  let providers=[],semantic=false;
  function fillModels(){
    const chosen=providers.find(p=>p.id===aiProvider.value);
    const old=aiModel.value||modelName();
    aiModel.replaceChildren();
    for(const name of chosen?.models||[])aiModel.add(new Option(name,name));
    if(chosen?.models.includes(old))aiModel.value=old;
  }
  aiProvider.onchange=fillModels;
  iina.onMessage("search-provider-config",data=>{
    providers=data.providers||[];
    const old=aiProvider.value||$("provider").value;
    aiProvider.replaceChildren();
    for(const p of providers)aiProvider.add(new Option(p.name,p.id));
    if(providers.some(p=>p.id===old))aiProvider.value=old;
    fillModels();
    if(!pending)searchState(false);
  });
  function searchState(busy,message){
    $("sc-submit").textContent=busy?"停止":"开始检索";
    aiProvider.disabled=aiModel.disabled=busy;
    $("sc-submit").disabled=!providers.length;
    $("sc-hint").textContent=message||(!providers.length?"请先在插件设置中配置模型。":"开始后，将问题和当前轨道的字幕发送给所选模型。");
  }
  function cancelSearch(){
    clearTimeout(debounce);debounce=null;
    if(pending?.action==="retrieve")resetJob(true);
    searchState(false);
  }
  function display(hits,empty=""){
    results=hits;highlighted=-1;
    list.replaceChildren();list.scrollTop=0;
    if(!hits.length){
      if(empty){
        const node=document.createElement("div");
        node.className="sc-empty";node.textContent=empty;list.append(node);
      }
      return;
    }
    renderResults(0);mark(0);
  }
  function search(){
    clearTimeout(debounce);debounce=null;
    if(semantic)return;
    display(C.literal(indexed,input.value),!cues.length?"请先载入字幕":input.value.trim()?"未找到匹配字幕":"");
  }
  function switchSearch(ai){
    cancelSearch();semantic=ai;
    $("sc-local").setAttribute("aria-pressed",String(!ai));
    $("sc-ai").setAttribute("aria-pressed",String(ai));
    $("sc-config").hidden=!ai;
    input.placeholder=ai?"输入问题或关键词":"搜索字幕，支持 AND / OR";
    if(ai){display([]);if(!providers.length)post("provider-config-request",{});}else search();
  }
  $("sc-local").onclick=()=>{switchSearch(false);input.focus();};
  $("sc-ai").onclick=()=>{switchSearch(true);input.focus();};
  $("sc-submit").onclick=()=>{
    if(pending?.action==="retrieve"){cancelSearch();return;}
    if(!input.value.trim()){input.focus();return;}
    if(!cues.length)return searchState(false,"请先载入字幕。");
    if(pending || !aiProvider.value || !aiModel.value)return;
    display([]);searchState(true,"正在读取字幕…");
    task("retrieve",{provider:aiProvider.value,model:aiModel.value,second:!!track.selectedIndex,query:input.value.trim()});
  };
  iina.onMessage("segment-search-progress",data=>{
    if(pending?.id===data.id)searchState(true,"正在检索字幕 · "+data.step+" / "+data.total);
  });
  input.oninput=()=>{
    cancelSearch();display([]);
    if(!semantic)debounce=setTimeout(search,65);
  };
  input.onkeydown=e=>{
    if(e.isComposing||!["Enter","ArrowUp","ArrowDown"].includes(e.key))return;
    e.preventDefault();
    if(debounce)search();
    if(e.key==="Enter" && semantic && !results.length){
      if(!pending)$("sc-submit").click();
      return;
    }
    if(!results.length)return;
    if(e.key==="Enter")jump(results[highlighted]);
    else mark(Math.min(results.length-1,Math.max(0,highlighted+(e.key==="ArrowDown"?1:-1))));
  };
  function toggle(i,shift) {
    const on=!picked.has(i);
    if(!shift || anchor==null)anchor=i;
    fill(anchor,i,on);
    return on;
  }
  scroll.addEventListener("pointerdown",e=>{
    const row=e.target.closest(".caption-entry");
    if(!selecting || !row || e.button!==0)return;
    e.preventDefault();e.stopPropagation();
    const i=Number(row.dataset.row);
    drag={id:e.pointerId,last:i,on:toggle(i,e.shiftKey),x:e.clientX,y:e.clientY};
    row.focus({preventScroll:true});
    scroll.setPointerCapture(e.pointerId);
    const current=drag;
    requestAnimationFrame(()=>sweep(current));
  },true);
  function sweep(current){
    if(!current || drag!==current)return;
    const rect=scroll.getBoundingClientRect();
    const y=Math.max(rect.top+3,Math.min(rect.bottom-3,drag.y));
    if(y<rect.top+15)scroll.scrollTop-=7;
    if(y>rect.bottom-15)scroll.scrollTop+=7;
    dragTo(Math.max(rect.left+10,Math.min(rect.right-15,drag.x)),y);
    if(drag)requestAnimationFrame(()=>sweep(current));
  }
  function dragTo(x,y) {
    const row=document.elementFromPoint(x,y)?.closest(".caption-entry");
    if(row && row!==rows[drag.last]){
      const i=Number(row.dataset.row);
      fill(drag.last,i,drag.on);drag.last=i;
    }
  }
  scroll.addEventListener("pointermove",e=>{
    if(drag && drag.id===e.pointerId){
      drag.x=e.clientX;drag.y=e.clientY;
      dragTo(drag.x,drag.y);
    }
  });
  for(const key of ["pointerup","pointercancel","lostpointercapture"])scroll.addEventListener(key,()=>{drag=null;});
  scroll.addEventListener("click",e=>{
    const row=e.target.closest(".caption-entry");
    if(!selecting || !row)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.detail===0)toggle(Number(row.dataset.row),e.shiftKey);
  },true);
  scroll.addEventListener("keydown",e=>{
    const row=e.target.closest(".caption-entry");
    if(!selecting || !row)return;
    const i=Number(row.dataset.row);
    if(["Enter"," ","ArrowDown","ArrowUp"].includes(e.key)){
      e.preventDefault();e.stopImmediatePropagation();
      if(e.key===" " || e.key==="Enter"){if(!e.repeat)toggle(i,e.shiftKey);return;}
      const next=Math.max(0,Math.min(rows.length-1,i+(e.key==="ArrowDown"?1:-1)));
      if(e.shiftKey)toggle(next,true);
      rows[next].focus();
    }
  },true);
  document.addEventListener("keydown",e=>{
    if(dialog.open)return;
    if(e.key==="Escape")menu.classList.remove("show");
    if(!$("mode-caption-view").classList.contains("active"))return;
    if(e.metaKey && e.key.toLowerCase()==="f"){e.preventDefault();toggleSearch(true);}
    if(selecting && panel.hidden && (e.metaKey||e.ctrlKey) && e.key.toLowerCase()==="a" && !e.target.closest("input,textarea,[contenteditable]")){
      e.preventDefault();e.stopImmediatePropagation();anchor=0;fill(0,rows.length-1,!e.shiftKey);
    }
    if(e.key==="Escape"){
      if(loop)stopLoop();
      else if(!panel.hidden)toggleSearch(false);
      else clear();
    }
  },true);
  let mode="",fileId="",duration=0,linked=null;
  const player=$("sc-player"),clipOptions=$("sc-clip-options");
  function closeDialog(){
    if(pending && pending.action!=="retrieve")resetJob(true);
    if(mode==="export")stopLoop();
    if(player.src){player.pause();player.removeAttribute("src");player.load();}
    dialog.close();
  }
  dialog.oncancel=e=>{e.preventDefault();closeDialog();};
  $("sc-cancel").onclick=closeDialog;
  function openDialog(next,title,action,description){
    menu.classList.remove("show");
    mode=next;
    $("sc-title").textContent=title;
    $("sc-last").hidden=mode!=="recent";
    $("sc-frame-options").hidden=mode!=="convert";
    clipOptions.hidden=!["bounds","browse","export"].includes(mode);
    $("sc-export-options").hidden=mode!=="export";
    player.hidden=mode!=="preview";
    run.hidden=!action;run.textContent=action;
    run.disabled=false;detail.textContent=description;
    $("sc-cancel").textContent=mode==="preview"?"关闭":"取消";
    if(!dialog.open)dialog.showModal();
  }
  function preview(clip,editable) {
    if(pending)return notice("请等待当前操作完成。");
    openDialog("preview","预览视频",editable?"切换为图片帧":"","正在载入视频…");
    task("preview",{token:clip.token});
  }
  function convert() {
    if(pending || !video)return;
    if(dialog.open)closeDialog();
    openDialog("convert","切换为图片帧","切换","沿片段均匀取帧，替换视频并保留已引用的字幕和图片。");
    $("sc-count").value=C.frameCount(video.length);
    $("sc-count").select();
  }
  $("image-picker-button").addEventListener("click",()=>{
    $("sc-recent").disabled=$("sc-picked").disabled=!hasVideo();
    $("sc-no-image").setAttribute("aria-pressed",String(!images.items.length));
    for(const [id,origin] of [["sc-recent","recent"],["sc-picked","bounds"],["sc-browse","browse"]]){
      $(id).setAttribute("aria-pressed",String(video?.origin===origin || (video?.origin==="video" && origin==="bounds")));
    }
    $("sc-no-video").setAttribute("aria-pressed",String(!video));
  });
  $("sc-no-video").onclick=()=>{menu.classList.remove("show");restore(scope);};
  $("sc-no-image").onclick=()=>{
    menu.classList.remove("show");
    for(const item of images.items)post("chat-image-clear",{token:item.token});
    images.clear();
  };
  $("sc-recent").onclick=()=>{
    if(pending)return;
    openDialog("recent","引用过去的视频","引用","从当前播放位置向前截取，最长120秒。");
    $("sc-seconds").value=10;$("sc-seconds").select();
  };
  function editRange(next){
    if(pending)return;
    fileId="";duration=0;
    const exporting=next==="export";
    openDialog(next,exporting?"导出片段":"选择视频片段",exporting?"导出":"引用","正在读取视频…");
    clipOptions.disabled=true;
    if(exporting)stopLoop();
    task(exporting?"probe":next,exporting?{scope:selection}:{});
  }
  $("sc-picked").onclick=()=>editRange("bounds");
  $("sc-browse").onclick=()=>editRange("browse");
  $("sc-export").onclick=()=>editRange("export");
  function bounds(){
    const start=$("sc-a").valueAsNumber,end=$("sc-b").valueAsNumber;
    if(!(start>=0 && end>start && end<=duration+.001))throw Error("请检查起止时间。");
    return {start,end};
  }
  function makeVideo(args){
    linked=args.scope?.indices?args.scope:null;
    if(!dialog.open)openDialog("video","引用片段","","正在本机生成视频…");
    detail.textContent="正在本机生成视频…";
    clipOptions.disabled=true;
    task("video",args);
  }
  $("sc-see").onclick=()=>{
    if(pending)return;
    if(C.duration(selection)>120.001)return notice("单次视频引用最多120秒，请缩短选区。");
    stopLoop();
    makeVideo({scope:selection});
  };
  $("sc-preview-range").onclick=()=>{
    try { if(loop)stopLoop();else task("loop",{scope:selection.ranges.length>1?selection:{key:source.key,...bounds()}}); }
    catch(error){detail.textContent=error.message;}
  };
  run.onclick=()=>{
    if(pending)return;
    try {
      if(mode==="preview")return convert();
      if(mode==="convert"){
        const count=$("sc-count").valueAsNumber;
        if(!Number.isInteger(count)||count<1||count>24)throw Error("请输入1至24之间的整数。");
        task("convert",{token:video.token,count});
        detail.textContent="正在提取画面…";
      } else if(mode==="export"){
        stopLoop();
        const audio=$("sc-audio").value;
        if(!audio)throw Error("请选择音轨。");
        task("export",{scope:selection,...bounds(),audio:Number(audio),subtitle:$("sc-srt").checked});
        clipOptions.disabled=true;
        detail.textContent="正在导出片段…";
      } else if(mode==="recent"){
        const recent=$("sc-seconds").valueAsNumber;
        if(!(recent>0 && recent<=120))throw Error("请输入大于0且不超过120的秒数。");
        makeVideo({recent});
      } else {
        const range=bounds();
        if(range.end-range.start>120.001)throw Error("引用片段最长120秒，请缩短选区。");
        makeVideo({scope:{...range,key:source.key,external:!!fileId},fileId});
      }
    } catch(error){detail.textContent=error.message;}
  };
  iina.onMessage("segment-result",data=>{
    if(data.action==="loop"){if(data.error)notice(data.error);return;}
    if(!pending || pending.id!==data.id){
      if(data.video)post("reference-drop",{token:data.video.token});
      for(const item of data.images||[])post("chat-image-clear",{token:item.token});
      return;
    }
    resetJob(false);
    if(data.cancelled){closeDialog();return;}
    clipOptions.disabled=false;
    if(data.error){
      if(data.action==="retrieve")return searchState(false,data.error);
      if(["probe","browse","bounds"].includes(data.action)){run.disabled=true;clipOptions.disabled=true;}
      if(dialog.open)detail.textContent=data.error;else notice(data.error);
      return;
    }
    if(data.action==="retrieve"){
      searchState(false,data.hits.length?"找到 "+data.hits.length+" 个相关片段":"未找到相关片段");
      display(data.hits);
    } else if(data.action==="preview"){
      player.onerror=()=>{if(player.src)detail.textContent="当前窗口无法播放这段视频。";};
      player.src=data.src;detail.textContent="";
      player.play().catch(()=>{if(player.src)detail.textContent="点击播放预览。";});
    } else if(data.action==="probe"){
      const el=$("sc-audio");
      el.replaceChildren(new Option("选择音轨…",""));
      for(const a of data.value.audio)el.add(new Option((a.index+1)+" · "+a.title,String(a.index)));
      el.add(new Option("无音轨","-1"));
      el.value=data.value.audio.length && data.value.selected<0?"":String(data.value.selected);
      duration=data.value.duration;
      $("sc-a").value=data.scope.start.toFixed(3);
      $("sc-b").value=data.scope.end.toFixed(3);
      const split=data.scope.ranges.length>1;
      $("sc-a").disabled=$("sc-b").disabled=split;
      detail.textContent=(split?"按选中顺序拼接 "+data.scope.ranges.length+" 段 · ":"")+"MP4 · 保存至原视频目录，同名自动编号";
    } else if(data.action==="bounds"||data.action==="browse"){
      duration=data.duration;
      fileId=data.action==="browse"?data.id:"";
      const previous=!fileId && selection?.ranges.length===1?selection:null;
      const start=fileId?0:previous?previous.start:Math.max(0,Math.min(data.position,duration-10));
      $("sc-a").disabled=$("sc-b").disabled=false;
      $("sc-a").value=start.toFixed(3);
      $("sc-b").value=Math.min(duration,previous?previous.end:start+(fileId?120:10)).toFixed(3);
      detail.textContent=(data.name?data.name+" · ":"")+time(duration)+" · 最长引用120秒";
    } else if(data.action==="export"){
      closeDialog();notice("已导出 "+data.value.join("、"));
    } else if(data.action==="video"){
      data.video.origin=mode;
      closeDialog();restore(linked||scope,data.video);chat();
    } else if(data.action==="convert"){
      closeDialog();restore(scope);images.appendBatch(data.images);question.focus();
    }
  });
  let check=null;
  function signature(){
    return JSON.stringify([provider(),source.key,question.value,video?.token,scope,images.items.map(x=>x.token),window.__smartCaptionPresetId]);
  }
  function ready(send) {
    if(pending&&pending.action!=="retrieve"){notice("请等待片段处理完成。");return false;}
    if(!video && !images.items.length)return true;
    if(!modelName()){notice("请先选择模型。");return false;}
    const key=signature(),id=++serial;
    if(check?.key===key){notice("正在检查模型的输入能力…");return false;}
    check={key,id,send};
    setTimeout(()=>{if(check?.id===id)notice("正在检查模型的输入能力…");},600);
    setTimeout(()=>{if(check?.id===id){check=null;notice("模型检查超时，请重试。");}},15000);
    post("reference-check",{id,...provider()});
    return false;
  }
  iina.onMessage("reference-check",data=>{
    if(data.id!==check?.id)return;
    const {key,send}=check;check=null;
    $("sc-notice").hidden=true;
    if(key!==signature())return;
    const error=C.inputError(data.caps,video,images.items.length);
    if(error)notice(error);else send(key);
  });
  function reset(){
    clearTimeout(debounce);
    $("sc-find").setAttribute("aria-pressed","false");
    if(dialog.open)closeDialog();
    resetJob(true);
    check=null;linked=null;
    if(source.key)images.removeSegment();
    restore(null);
    track.selectedIndex=0;
    input.value="";semantic=false;results=[];
    panel.hidden=list.hidden=true;scroll.hidden=false;
    list.replaceChildren();source={};rows=[];indexed=[];cues=[];
    clear();
  }
  iina.onMessage("segment-reset",reset);
  window.smartSegments={
    prepare(data,render){
      if(source.key!==data.key)reset();
      source=data;redraw=render;
      track.hidden=track.disabled=!data.secondary?.length;
      if(track.disabled)track.selectedIndex=0;
      return track.selectedIndex?{...data,primary:data.secondary,secondary:data.primary}:data;
    },
    rendered(all,lines){
      rows=all;cues=lines;indexed=C.index(cues);
      if(!rows.length)clear();
      else {rows.forEach(markRow);paint();}
      if(!panel.hidden)search();
      else if(selection)rows[cursor]?.scrollIntoView({block:"center"});
    },
    hold:()=>!panel.hidden||selecting,
    removeSubtitle(){if(scope)restore(null,video);},
    getScope:()=>scope,getVideo:()=>video,cards,addSent,restore,ready,
    matches:key=>key===signature(),
    sent(){restore(null);},
    refresh(){check=null;if(dialog.open)closeDialog();restore(null);}
  };
  paint();
}());
