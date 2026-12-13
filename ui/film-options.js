(function () {
  "use strict";
  const $ = id => document.getElementById("film-"+id);
  const panel = $("panel"), launch = document.getElementById("gallery-film");
  const provider = $("provider"), model = $("model"), access = $("access");
  const directory = $("directory"), focus = $("focus"), vision = $("vision");
  const chapters = $("chapters"), length = $("length"), images = $("images");
  const start = $("start"), cancel = $("cancel"), status = $("status");
  const stop = $("stop"), elapsed = $("elapsed"), progress = $("progress");
  let clock;
  const formats = {
    auto:["生成解读","希望重点讲清什么？"],
    teaching:["生成讲义","例如，保留推导过程，用课上的例子解释公式。"],
    narrative:["生成详解","例如，串起人物关系，留意反复出现的线索。"]
  };
  let services = [], identity, style = "auto", clientId = "", result = null, picker = "";
  let hasSubtitle = false;
  const agent = () => provider.value.startsWith("agent-");
  function update() {
    const scoped = agent() && access.value !== "isolated";
    $("permission").hidden = !agent();
    $("folder").hidden = !scoped;
    $("help").textContent = access.value === "write" ? "可读取目录资料和视频帧，并在此新建文稿。" : "可读取目录资料和视频帧，文稿保存到 Note。";
    const supportsImages = services.find(item => item.id === provider.value)?.images;
    $("vision-row").hidden = images.value === "none" || (agent() && (!scoped || !supportsImages));
    if ($("vision-row").hidden) vision.checked = false;
    focus.placeholder = formats[style][1];
    for (const button of $("style").children) button.setAttribute("aria-pressed",String(button.dataset.style === style));
    $("form").hidden = !!clientId || !!result;
    $("result").hidden = !$("form").hidden;
    $("footer").hidden = !!clientId;
    stop.hidden = elapsed.hidden = progress.hidden = !clientId;
    cancel.textContent = result ? "重设" : "取消";
    start.textContent = result ? "打开笔记" : formats[style][0];
    if (result || clientId) return;
    start.disabled = !provider.value || !model.value || !hasSubtitle || !!picker;
    status.textContent = !hasSubtitle ? "请先在 Caption 中载入文字字幕。" :
      !model.value ? "请先在设置中配置模型。" : "";
  }
  function isolate() {
    picker = "";
    $("pick").disabled = false;
    access.value = "isolated";
    directory.value = "";
    vision.checked = false;
    update();
  }
  function models() {
    const names = services.find(item => item.id === provider.value)?.models || [];
    const old = model.value;
    model.replaceChildren(...names.map(name => new Option(name,name)));
    if (names.includes(old)) model.value = old;
    if (!names.length) model.add(new Option("暂无模型",""));
    provider.disabled = model.disabled = !names.length;
  }
  function show(open) {
    panel.hidden = !open;
    launch.setAttribute("aria-expanded",String(open));
    if (!open) isolate();
    else {
      update();
      iina.postMessage("subtitle-status-request");
      iina.postMessage("provider-config-request");
    }
  }
  launch.onclick = () => show(panel.hidden);
  for (const id of ["gallery-merge","gallery-shot","gallery-reveal-folder"]) {
    document.getElementById(id).addEventListener("click",()=>{if (!panel.hidden) show(false);});
  }
  $("style").onclick = event => {
    const choice = event.target.closest("button");
    if (choice) {style = choice.dataset.style;update();}
  };
  provider.onchange = () => {models();isolate();};
  model.onchange = isolate;
  access.onchange = () => access.value === "isolated" ? isolate() : update();
  for (const field of [chapters,length,images]) field.onchange = update;
  $("pick").onclick = () => {
    picker = "folder-"+Date.now();
    $("pick").disabled = true;
    update();
    iina.postMessage("film-folder-pick",{id:picker});
  };
  iina.onMessage("film-folder-result",data => {
    if (picker !== data.id) return;
    picker = "";
    $("pick").disabled = false;
    if (data.path) directory.value = data.path;
    update();
    if (data.error) status.textContent = data.error;
  });
  iina.onMessage("film-provider-config",data => {
    const before = [provider.value,model.value].join("/");
    const old = provider.value;
    services = data.providers || [];
    provider.replaceChildren(...services.map(item => new Option(item.name,item.id)));
    if (services.some(item => item.id === old)) provider.value = old;
    models();
    if ([provider.value,model.value].join("/") !== before) isolate();
    else update();
  });
  iina.onMessage("film-subtitle-status",data => {
    launch.disabled = data.canFilm === false;
    hasSubtitle = !!data.ok;
    if (launch.disabled) show(false);
    update();
  });
  window.filmOptions = {
    media(next) {
      if (next === identity) return;
      identity = next;
      result = null;
      focus.value = "";
      isolate();
    }
  };
  function stage(title, detail, done = 0, total = 0, unit = "") {
    $("stage").textContent = title;
    $("detail").textContent = detail;
    if (total) {
      $("count").textContent = done ? `已完成 ${done} / ${total}${unit}` : `共 ${total}${unit}`;
      progress.setAttribute("aria-valuemax", total);
      progress.setAttribute("aria-valuenow", done);
      progress.style.setProperty("--completed", (100 * done / total) + "%");
    } else {
      $("count").textContent = "";
      progress.removeAttribute("aria-valuenow");
      progress.removeAttribute("aria-valuemax");
      progress.style.removeProperty("--completed");
    }
  }
  function startClock() {
    const started = Date.now();
    function tick() {
      const seconds = Math.floor((Date.now() - started) / 1000);
      const minutes = Math.floor(seconds / 60);
      elapsed.textContent = String(minutes).padStart(2,"0") + ":" + String(seconds % 60).padStart(2,"0");
    }
    tick();
    clock = setInterval(tick, 1000);
  }
  start.onclick = () => {
    if (clientId || start.disabled) return;
    if (result) {
      document.getElementById("mode-note").click();
      iina.postMessage("note-read",{path:result.outputPath});
      return;
    }
    const path = directory.value.trim();
    const mode = agent() ? access.value : "isolated";
    const filmAccess = mode === "isolated" ? {mode} : {mode,media:!path,directory:path};
    clientId = "film-"+Date.now();
    status.textContent = "";
    stage("准备字幕","读取视频信息和字幕时间轴");
    startClock();
    update();
    iina.postMessage("gallery-film",{
      clientId,style,provider:provider.value,model:model.value,media:identity,filmAccess,
      focus:focus.value.trim(),vision:vision.checked,
      chapterDensity:chapters.value,autoChapterDensity:chapters.value==="auto",
      textDensity:length.value,autoTextDensity:false,
      density:images.value,autoDensity:images.value==="auto"
    });
  };
  stop.onclick = () => {
    if (!clientId || stop.disabled) return;
    stop.disabled = true;
    iina.postMessage("gallery-film-cancel",{clientId});
  };
  cancel.onclick = () => {
    if (result) {
      result = null;
      update();
    } else show(false);
  };
  iina.onMessage("film-status",data => {
    if (clientId && clientId === data.id) stage(data.stage,data.detail,data.done,data.total,data.unit);
  });
  function finish(data, success) {
    if (!clientId || data.id !== clientId) return;
    clientId = "";
    clearInterval(clock);
    stop.disabled = false;
    result = success ? data : null;
    isolate();
    if (success) {
      start.disabled = false;
      status.textContent = data.warning || "";
      stage(data.title,data.chapters+"章 · "+data.count+"张插图\n"+data.outputPath.split("/").pop());
      iina.postMessage("gallery-list");
    } else status.textContent = data.message || "已停止生成。";
  }
  iina.onMessage("film-complete",data => finish(data,true));
  iina.onMessage("film-error",data => finish(data,false));
  iina.onMessage("film-cancelled",data => finish(data,false));
  update();
  iina.postMessage("subtitle-status-request");
  iina.postMessage("provider-config-request");
}());

(function () {
  "use strict";
  const slot = document.getElementById("gallery-extension-slot");
  const toggle = document.getElementById("gallery-extension");
  const menu = document.getElementById("gallery-extensions");
  const merge = document.getElementById("merge-panel");
  function close(restoreFocus) {
    if (menu.hidden) return;
    menu.hidden = true;
    toggle.setAttribute("aria-expanded","false");
    if (restoreFocus) toggle.focus();
  }
  function open() {
    menu.hidden = false;
    toggle.setAttribute("aria-expanded","true");
    menu.style.left = "0px";
    const right = menu.getBoundingClientRect().right;
    menu.style.left = Math.min(0,window.innerWidth-right-12)+"px";
    menu.querySelector("button:enabled")?.focus({preventScroll:true});
  }
  toggle.onclick = () => menu.hidden ? open() : close(true);
  menu.addEventListener("click",event => {
    const item = event.target.closest("button");
    if (!item || item.disabled) return;
    close(true);
  });
  document.getElementById("gallery-film").addEventListener("click",() => {
    merge.classList.remove("open");
  });
  slot.addEventListener("keydown",event => {
    if (event.key === "Escape") {close(true);return;}
    if (!["ArrowUp","ArrowDown","Home","End"].includes(event.key)) return;
    event.preventDefault();
    if (menu.hidden) return open();
    const items = Array.from(menu.querySelectorAll("button:enabled"));
    const index = items.indexOf(document.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length-1 :
      (index+(event.key === "ArrowUp" ? -1 : 1)+items.length)%items.length;
    items[next]?.focus();
  });
  for (const name of ["pointerdown","focusin"]) {
    document.addEventListener(name,event => {if (!slot.contains(event.target)) close(false);},true);
  }
  window.addEventListener("blur",()=>close(false));
  window.addEventListener("resize",()=>close(false));
}());
