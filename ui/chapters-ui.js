(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const workbench = $("caption-workbench");
  const scroll = $("caption-scroll");
  const toggle = $("chapter-toggle");
  const list = $("chapter-list");
  const panel = $("chapter-panel");
  const provider = $("chapter-provider");
  const model = $("chapter-model");
  const progress = $("chapter-progress");
  const confirm = $("chapter-confirm");
  const density = $("chapter-density");
  let loadTimer;
  let services = [], source = {}, chapters = [], pending = "", lastTime = 0, active = -1;

  function models() {
    const old = model.value;
    const names = services.find(item => item.id === provider.value)?.models || [];
    model.replaceChildren(...names.map(name => new Option(name,name)));
    if (names.includes(old)) model.value = old;
    model.disabled = !!pending || !names.length;
    confirm.disabled = !!pending || !names.length || !source.primary?.length;
    if (!names.length) model.add(new Option("请先在设置中配置模型",""));
  }

  iina.onMessage("chapter-provider-config", data => {
    const old = provider.value;
    services = data.providers || [];
    provider.replaceChildren(...services.map(item => new Option(item.name,item.id)));
    if (services.some(p => p.id === old)) provider.value = old;
    provider.disabled = !!pending || !services.length;
    models();
  });
  provider.onchange = models;

  function busy(id) {
    clearTimeout(loadTimer);
    pending = id;
    toggle.disabled = !!id;
    provider.disabled = !!id || !services.length;
    density.disabled = !!id;
    models();
  }

  function configure(open, message) {
    if (open && workbench.dataset.action && workbench.dataset.action !== "chapters") return;
    if (open || workbench.dataset.action === "chapters") workbench.dataset.action = open ? "chapters" : "";
    panel.classList.toggle("open",open);
    toggle.setAttribute("aria-expanded",String(open));
    progress.textContent = message || "";
    if (open) iina.postMessage("provider-config-request");
  }

  function follow(time, force) {
    lastTime = time;
    if (list.hidden) return;
    let index = chapters.length-1;
    while (index >= 0 && chapters[index].start > time) index--;
    if (index === active && !force) return;
    list.children[active]?.removeAttribute("aria-current");
    active = index;
    const row = list.children[index];
    if (!row) return;
    row.setAttribute("aria-current","true");
    if (force || !row.open) row.querySelector("summary").scrollIntoView({block:"nearest"});
  }

  function leave() {
    if (list.hidden) return;
    list.hidden = true;
    $("chapter-tools").hidden = true;
    scroll.hidden = false;
    toggle.setAttribute("aria-pressed","false");
    toggle.title = "智能章节";
    toggle.setAttribute("aria-label",toggle.title);
    $("caption-recenter").click();
  }

  function show() {
    list.replaceChildren();
    const cues = source.primary.slice().sort((a,b) => a.start-b.start);
    const time = value => window.segmentCore.timestamp(value).split(".")[0];
    for (const [i,chapter] of chapters.entries()) {
      const row = document.createElement("details");
      const head = document.createElement("summary");
      const jump = document.createElement("button");
      const expand = document.createElement("span");
      expand.className = "chapter-expand";
      expand.title = "展开或收起本章字幕";
      expand.textContent = "›";
      jump.className = "chapter-jump";
      const title = document.createElement("strong");
      const stamp = document.createElement("time");
      const description = document.createElement("span");
      title.textContent = chapter.title;
      stamp.textContent = time(chapter.start);
      description.textContent = chapter.summary;
      jump.append(title,stamp,description);
      jump.onclick = e => {
        e.preventDefault();
        iina.postMessage("jump",{time:chapter.start});
        follow(chapter.start,true);
      };
      head.append(expand,jump);
      row.append(head);
      row.ontoggle = () => {
        if (!row.open || row.children.length > 1) return;
        const end = (chapters[i+1]?.line ?? cues.length+1)-1;
        for (const cue of cues.slice(chapter.line-1,end)) {
          const entry = document.createElement("button");
          entry.className = "chapter-cue";
          entry.textContent = cue.text;
          const timestamp = document.createElement("time");
          timestamp.textContent = time(cue.start);
          entry.append(timestamp);
          entry.onclick = () => iina.postMessage("jump",{time:cue.start});
          row.append(entry);
        }
      };
      list.append(row);
    }
    $("chapter-count").textContent = chapters.length + "个章节";
    $("chapter-tools").hidden = false;
    list.hidden = false;
    scroll.hidden = true;
    toggle.setAttribute("aria-pressed","true");
    toggle.title = "返回普通字幕";
    toggle.setAttribute("aria-label",toggle.title);
    follow(lastTime,true);
  }

  function cancel() {
    if (pending) iina.postMessage("chapter-cancel",{id:pending});
    busy("");
    configure(false);
  }
  function request(generate) {
    busy("chapter-" + Date.now());
    if (generate) {
      progress.textContent = "正在梳理主字幕的章节和时间点…";
    } else {
      configure(true,"正在检查已保存的章节…");
      // A missing reply must not leave Generate locked indefinitely.
      loadTimer = setTimeout(() => {
        busy("");
        progress.textContent = "读取已有章节超时，可重新生成。";
      }, 3000);
    }
    iina.postMessage(generate ? "chapter-generate" : "chapter-load",{
      id:pending,key:source.key,density:density.value,provider:provider.value,model:model.value
    });
  }
  toggle.onclick = () => {
    if (panel.classList.contains("open")) return cancel();
    if (!list.hidden) return leave();
    if (workbench.dataset.action) return;
    if (!$("sc-search").hidden) $("sc-close").click();
    if (!source.primary?.length) return configure(true,"请先载入文字字幕。");
    request(false);
  };
  $("chapter-redo").onclick = () => configure(true);
  $("chapter-cancel").onclick = cancel;
  confirm.onclick = () => request(true);
  iina.onMessage("chapter-result",data => {
    if (!pending || data.id !== pending || data.key !== source.key) return;
    busy("");
    if (data.error || !data.chapters?.length) {
      progress.textContent = data.error || "";
      return;
    }
    chapters = data.chapters;
    configure(false);
    show();
  });
  function reset() {
    leave();
    source = {};
    chapters = [];
    list.replaceChildren();
    cancel();
  }
  window.smartChapters = {
    receive(data) {
      if (source.key !== data.key || (!data.ok && source.ok)) reset();
      source = data;
      toggle.disabled = !!pending;
    },
    follow, reset,
    subtitles() {
      if (pending || panel.classList.contains("open")) cancel();
      leave();
    }
  };
  iina.postMessage("provider-config-request");
}());
