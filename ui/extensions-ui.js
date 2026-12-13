(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const slot = document.createElement("div");
  slot.className = "ext-slot";
  slot.innerHTML = `
    <button id="extensions-button" class="secondary image-picker-button" type="button"
      title="对话扩展" aria-label="对话扩展" aria-expanded="false" aria-controls="extensions-panel">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
        <path d="M4 7h7m4 0h5M4 17h3m4 0h9"/>
        <circle cx="13" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>
      </svg>
    </button>
    <div id="extensions-panel" class="image-picker-menu ext-panel" role="region" aria-label="对话扩展">
      <section class="ext-group">
        <h3>联网搜索</h3>
        <div class="ext-options" role="group" aria-label="联网搜索">
          <button type="button" data-search="">不使用</button>
          <button type="button" data-search="native" title="使用 OpenRouter 模型时可选">OpenRouter</button>
          <button type="button" data-search="external">Tavily</button>
        </div>
        <input class="ext-query" type="search" placeholder="输入搜索关键词" aria-label="Tavily 搜索关键词" hidden>
      </section>
      <section class="ext-group">
        <h3>引用字幕</h3>
        <div class="ext-options" role="group" aria-label="引用字幕">
          <button type="button" data-subtitle-reference="none">不引用</button>
          <button type="button" data-subtitle-reference="follow">跟随视频</button>
          <button type="button" data-subtitle-reference="selected" hidden>已选片段</button>
          <button type="button" data-subtitle-reference="preview">浏览…</button>
        </div>
        <p class="ext-subtitle-file" hidden></p>
      </section>
      <section class="ext-group">
        <h3>CoT 与工具调用</h3>
        <div class="ext-options" role="group" aria-label="CoT 与工具调用">
          <button type="button" data-display="none">不显示</button>
          <button type="button" data-display="reasoning">仅显示 CoT</button>
          <button type="button" data-display="all">全部显示</button>
        </div>
      </section>
      <section class="ext-group">
        <h3>模型推理</h3>
        <div class="ext-options" role="group" aria-label="模型推理">
          <button type="button" data-reasoning-mode="auto">自动</button>
          <button type="button" data-reasoning-mode="on" disabled>强制开启</button>
          <button type="button" data-reasoning-mode="off" disabled>关闭</button>
        </div>
      </section>
      <details class="ext-group ext-fold">
        <summary>MCP</summary>
        <div class="ext-servers"></div>
      </details>
      <details class="ext-group ext-fold">
        <summary>Skill</summary>
        <div class="ext-skills"></div>
      </details>
    </div>`;
  byId("image-picker-button").parentElement.after(slot);

  const button = slot.firstElementChild;
  const panel = slot.lastElementChild;
  const query = panel.querySelector(".ext-query");
  const subtitleFile = panel.querySelector(".ext-subtitle-file");
  const searchOptions = panel.querySelectorAll("[data-search]");
  const subtitleOptions = panel.querySelectorAll("[data-subtitle-reference]");
  const displayOptions = panel.querySelectorAll("[data-display]");
  const reasoningOptions = panel.querySelectorAll("[data-reasoning-mode]");
  const [mcp, skills] = panel.querySelectorAll(".ext-fold");
  const provider = byId("provider");
  const model = byId("model");
  const customModel = byId("custom-model");
  const waiting = new Map();
  let search = "", epoch = 0, sequence = 0, isImage = false;
  let subtitle = {mode:"follow"};
  let display = "none";
  let reasoningMode = "auto";
  let capability = null;
  let capabilityKey = "";
  let capabilityRequest = null;
  let pendingSubtitle = null;

  function catalog(kind, server) {
    const id = "list-" + (++sequence);
    return new Promise((resolve, reject) => {
      waiting.set(id, {resolve, reject});
      iina.postMessage("extension-catalog", {id, kind, server});
    });
  }

  iina.onMessage("extension-catalog-result", data => {
    const item = waiting.get(data.id);
    if (!item) return;
    waiting.delete(data.id);
    if (data.error) item.reject(Error(data.error));
    else item.resolve(data.result);
  });

  function check(parent, name, kind, value, server) {
    const row = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.dataset.kind = kind;
    input.value = value;
    if (server) input.dataset.server = server;
    row.className = "ext-check";
    row.append(input, document.createTextNode(name));
    parent.append(row);
  }

  function lazy(details, container, loader, draw, empty) {
    details.addEventListener("toggle", async () => {
      if (!details.open || details.dataset.loaded) return;
      const initial = epoch;
      details.dataset.loaded = "loading";
      container.textContent = "读取中…";
      try {
        const list = await loader();
        if (initial !== epoch) return;
        container.textContent = list.length ? "" : empty;
        list.forEach(item => draw(container, item));
        details.dataset.loaded = "yes";
      } catch (error) {
        if (initial !== epoch) return;
        container.textContent = error.message;
        delete details.dataset.loaded;
      }
    });
  }

  lazy(mcp, mcp.lastElementChild, () => catalog("servers"), (parent, server) => {
    const detail = document.createElement("details");
    const title = document.createElement("summary");
    const list = document.createElement("div");
    title.textContent = server;
    detail.append(title, list);
    parent.append(detail);
    lazy(detail, list, () => catalog("tools", server),
      (box, name) => check(box, name, "mcp", name, server), "此服务没有工具。");
  }, "请在 Smart Caption 插件设置的「对话扩展 → MCP 配置」中添加服务。");
  lazy(skills, skills.lastElementChild, () => catalog("skills"),
    (parent, item) => check(parent, item.name, "skill", item.id), "请先在插件设置中填写 Skill 目录。");

  function selection() {
    const data = {mcp:Object.create(null), skills:[], search, query:query.value.trim()};
    for (const item of panel.querySelectorAll("input:checked")) {
      if (item.dataset.kind === "mcp") {
        const server = item.dataset.server;
        (data.mcp[server] || (data.mcp[server] = [])).push(item.value);
      } else {
        data.skills.push(item.value);
      }
    }
    return data.search || data.skills.length || Object.keys(data.mcp).length ? data : undefined;
  }

  function render() {
    const native = panel.querySelector('[data-search="native"]');
    native.disabled = provider.value !== "openrouter";
    if (native.disabled && search === "native") search = "";
    query.hidden = search !== "external";
    for (const option of searchOptions) option.setAttribute("aria-pressed", String(option.dataset.search === search));
    const scoped=!!window.smartSegments?.getScope();
    for(const option of subtitleOptions){
      const selected=option.dataset.subtitleReference==="selected";
      if(selected)option.hidden=!scoped;
      option.setAttribute("aria-pressed",String(scoped?selected:option.dataset.subtitleReference===subtitle.mode));
    }
    for (const option of displayOptions) option.setAttribute("aria-pressed", String(option.dataset.display === display));
    const effectiveReasoning = capability && capability[reasoningMode] ? reasoningMode : "auto";
    for (const option of reasoningOptions) {
      const mode = option.dataset.reasoningMode;
      option.disabled = mode !== "auto" && !(capability && capability[mode]);
      option.title = option.disabled ? (capability
        ? (mode === "off" && capability.on ? "此模型无法在当前服务上关闭推理。" : "当前服务未确认支持此推理选项。")
        : "正在确认当前模型支持的推理选项。") : "";
      option.setAttribute("aria-pressed", String(mode === effectiveReasoning));
    }
    subtitleFile.hidden = scoped || subtitle.mode !== "preview";
    subtitleFile.title = subtitleFile.textContent = subtitle.name || "";
    button.classList.toggle("active", Boolean(selection()) || subtitle.mode !== "follow" || display !== "none" || effectiveReasoning !== "auto");
    window.__smartCaptionSubtitleReference = subtitle;
  }

  function refreshReasoningCapability() {
    const name = model.value === "__custom__" ? customModel.value.trim() : model.value;
    const key = JSON.stringify([provider.value, name]);
    if (key !== capabilityKey) {
      capabilityKey = key;
      capability = null;
      capabilityRequest = null;
    }
    if (name && panel.classList.contains("show")) {
      capabilityRequest = "reasoning-" + (++sequence);
      iina.postMessage("chat-reasoning-capability", {id: capabilityRequest, provider: provider.value, model: name});
    }
    render();
  }

  iina.onMessage("chat-reasoning-capability", data => {
    if (!data || data.id !== capabilityRequest) return;
    capability = {on: data.on === true, off: data.off === true};
    render();
  });

  function position() {
    const rect = button.getBoundingClientRect();
    panel.style.left = Math.min(0, window.innerWidth - rect.left - panel.offsetWidth - 10) + "px";
    panel.style.maxHeight = Math.max(48, rect.top - 16) + "px";
  }

  function setOpen(open) {
    panel.classList.toggle("show", open);
    button.setAttribute("aria-expanded", String(open));
    if (open) {
      refreshReasoningCapability();
      position();
    }
  }

  for (const option of searchOptions) option.onclick = () => {
    search = option.dataset.search;
    render();
    if (search === "external") query.focus();
  };
  for (const option of subtitleOptions) option.onclick = () => {
    const mode = option.dataset.subtitleReference;
    pendingSubtitle = null;
    if (mode === "preview") {
      pendingSubtitle = "subtitle-" + (++sequence);
      setOpen(false);
      iina.postMessage("chat-subtitle-reference-select", {mode, id:pendingSubtitle});
      return;
    }
    if(mode==="selected")return;
    window.smartSegments?.removeSubtitle();
    subtitle = {mode};
    render();
  };
  for (const option of displayOptions) option.onclick = () => {
    display = option.dataset.display;
    render();
  };
  for (const option of reasoningOptions) option.onclick = () => {
    reasoningMode = option.dataset.reasoningMode;
    render();
  };
  iina.onMessage("chat-subtitle-reference-selected", data => {
    if (!data || data.id !== pendingSubtitle || !data.path) return;
    pendingSubtitle = null;
    window.smartSegments?.removeSubtitle();
    subtitle = {mode:"preview", path:data.path, name:data.name};
    setOpen(true);
    panel.querySelector('[data-subtitle-reference="preview"]').focus();
  });
  iina.onMessage("chat-subtitle-reference-error", data => {
    if (!data || data.id !== pendingSubtitle) return;
    pendingSubtitle = null;
    const modal = byId("image-save-error-modal");
    if (modal) {
      modal.querySelector("p").textContent = data.message || "无法选择参考字幕。";
      modal.classList.add("show");
    }
  });

  function reset() {
    epoch++;
    pendingSubtitle = null;
    for (const [id, item] of waiting) {
      item.reject(Error("对话已重置"));
      iina.postMessage("request-cancel", {clientId:"catalog-" + id});
    }
    waiting.clear();
    for (const detail of [mcp, skills]) {
      detail.open = false;
      delete detail.dataset.loaded;
      detail.lastElementChild.replaceChildren();
    }
    subtitle = {mode:"follow"};
    search = query.value = "";
    setOpen(false);
    render();
  }

  function media(data) {
    const changed = data.isImage && !isImage;
    isImage = Boolean(data.isImage);
    document.body.classList.toggle("static-picture", isImage);
    document.querySelectorAll('#gallery-shot,#note-capture,option[value="moment"]').forEach(el => el.disabled = !data.hasVideo);
    const frame = document.querySelector('[data-image-source="frame"]');
    frame.disabled = !(data.hasVideo || isImage);
    if (changed && byId("mode-caption-view").classList.contains("active")) byId("mode-chat").click();
  }

  button.onclick = () => setOpen(!panel.classList.contains("show"));
  document.addEventListener("click", event => {
    if (!slot.contains(event.target)) setOpen(false);
    const link = event.target.closest("#chat a[href]");
    if (link && /^https?:\/\//i.test(link.href)) {
      event.preventDefault();
      iina.postMessage("chat-open-web-link", {url:link.href});
    }
  });
  slot.addEventListener("keydown", event => {
    if (event.key === "Escape" && panel.classList.contains("show")) {
      event.stopPropagation();
      setOpen(false);
      button.focus();
    }
  });
  window.addEventListener("resize", () => { if (panel.classList.contains("show")) position(); });
  panel.addEventListener("change", render);
  provider.addEventListener("change", refreshReasoningCapability);
  model.addEventListener("change", refreshReasoningCapability);
  customModel.addEventListener("change", refreshReasoningCapability);
  iina.onMessage("chat-media-reset", () => {
    reset();
    window.smartCaptionChatAttachments.clear();
    if (window.smartCaptionAnswerSave) window.smartCaptionAnswerSave.reset();
    window.__smartCaptionFollowup = null;
  });
  window.chatExtensions = {render, selection, reset, media, refreshReasoningCapability,
    display:() => display, reasoningMode:() => reasoningMode, valid:() => search !== "external" || Boolean(query.value.trim())};
  if (window.smartMediaCaps) media(window.smartMediaCaps);
  render();
})();
