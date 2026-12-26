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
      <section class="ext-group" id="agent-panel" hidden>
        <h3>权限模式</h3>
        <div class="ext-options" role="group" aria-label="权限模式">
          <button type="button" data-access="isolated">隔离</button>
          <button type="button" data-access="read">只读</button>
          <button type="button" data-access="write">读写</button>
        </div>
        <div id="session-folders" hidden>
          <h3>工作目录</h3>
          <label class="agent-folder"><input type="checkbox" id="session-media">视频所在文件夹</label>
          <div id="session-media-path"></div>
          <div id="session-roots"></div>
          <div class="session-row">
            <input type="text" id="session-directory" placeholder="临时授权文件夹路径" aria-label="临时授权文件夹路径" spellcheck="false">
            <button id="session-add" type="button" aria-label="添加临时授权文件夹" title="添加临时授权文件夹">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M8 3v10"/></svg>
            </button>
          </div>
          <div id="session-error" role="status"></div>
        </div>
        <div id="agent-session" hidden>
          <label>审批方式<select id="agent-policy"></select></label>
          <p>读写允许 Agent 执行命令和修改文件。已有授权可能直接生效。</p>
          <div class="ext-options agent-session-actions">
            <button type="button" id="agent-new">新建会话</button>
            <button type="button" id="agent-reset-folders">重置目录</button>
          </div>
        </div>
      </section>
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
  let capabilityTimer;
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

  const useAgent = () => provider.value.startsWith("agent-");
  const agentPanel = byId("agent-panel");
  const normalGroups = Array.from(panel.querySelectorAll(".ext-group")).filter(
    group => group !== agentPanel && !group.contains(subtitleFile));
  const effort = byId("chat-effort");
  const folderInput = byId("session-directory");
  const folderError = byId("session-error");
  let agents = [], accessKey = "", accessMode = "isolated", temporary = [];

  const useMedia = byId("session-media");
  const policy = byId("agent-policy");
  let savedPaths = [];
  const modes = {
    "agent-codex":[["review","Approve for Me"]],
    "agent-claude":[["edits","Accept Edits"],["auto","Auto"],["plan","Plan"]],
    "agent-opencode":[["plan","Plan"]]
  };
  function resetLive() {
    iina.postMessage("agent-reset",{});
    policy.replaceChildren(new Option("Ask for Approval","ask"));
    for (const [value,label] of modes[provider.value] || []) policy.add(new Option(label,value));
  }
  useMedia.onchange = () => {
    resetLive();
    render();
    position();
  };
  iina.onMessage("agent-location", data => {
    byId("session-media-path").textContent = data.cwd || "当前没有本地媒体";
  });
  for (const control of [policy,model,effort]) {
    control.addEventListener("change",()=>{
      if (accessMode === "write") iina.postMessage("agent-reset",{});
    });
  }
  byId("agent-new").onclick = () => {
    iina.postMessage("agent-reset",{});
    window.__smartCaptionFollowup = null;
    setOpen(false);
    byId("question").focus();
  };
  byId("agent-reset-folders").onclick = () => {
    const workspace = agents.find(item => item.id === provider.value)?.workspace;
    restoreFolders(workspace, true);
    render();
    position();
    folderInput.focus();
  };
  function agentAccess() {
    if (!useAgent()) return undefined;
    if (accessMode === "isolated") return {mode:accessMode};
    return {mode:accessMode, media:useMedia.checked, paths:temporary.slice(),
      approval:accessMode === "write" ? policy.value : undefined};
  }

  function showFolders() {
    const rows = byId("session-roots");
    rows.replaceChildren();
    for (const folder of savedPaths.concat(temporary)) {
      const row = document.createElement("div");
      row.className = "session-row";
      const name = document.createElement("span");
      name.title = name.textContent = folder;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.title = "移除临时授权";
      remove.setAttribute("aria-label","移除临时授权 "+folder);
      remove.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10"/></svg>';
      remove.onclick = () => {
        resetLive();
        temporary = temporary.filter(item => item !== folder);
        showFolders();
        render();
      };
      row.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 4a1 1 0 0 1 1-1H6l1.5 1.8h6a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1Z"/></svg>';
      row.append(name);
      if (temporary.includes(folder)) row.append(remove);
      rows.append(row);
    }
  }
  function restoreFolders(workspace, manual = false) {
    savedPaths = workspace?.paths || [];
    const includeMedia = !!workspace?.media || !savedPaths.length;
    if (!manual || temporary.length || useMedia.checked !== includeMedia) resetLive();
    useMedia.checked = includeMedia;
    temporary = [];
    folderInput.value = folderError.textContent = "";
    showFolders();
    byId("session-media-path").textContent = "";
    if (useAgent()) iina.postMessage("agent-location",{});
  }
  function renderAccess() {
    const workspace = agents.find(item => item.id === provider.value)?.workspace;
    const key = JSON.stringify([provider.value, workspace]);
    if (key !== accessKey) {
      accessKey = key;
      accessMode = workspace?.mode || "isolated";
      restoreFolders(workspace);
    }
    for (const option of agentPanel.querySelectorAll("[data-access]")) {
      option.setAttribute("aria-pressed",String(option.dataset.access === accessMode));
    }
    byId("session-media-path").hidden = !useMedia.checked;
    byId("agent-session").hidden = accessMode !== "write";
    byId("session-folders").hidden = accessMode === "isolated";
    return useAgent() && (accessMode === "write" || temporary.length || accessMode !== (workspace?.mode || "isolated"));
  }
  for (const option of agentPanel.querySelectorAll("[data-access]")) {
    option.onclick = () => {
      if (accessMode === option.dataset.access) return;
      resetLive();
      accessMode = option.dataset.access;
      if (accessMode === "isolated") {
        temporary = [];
        folderInput.value = folderError.textContent = "";
        showFolders();
      }
      render();
      position();
    };
  }
  byId("session-add").onclick = () => {
    const path = folderInput.value.trim().replace(/\/+$/,"");
    if (!(path.startsWith("/") || path.startsWith("~/")) || path.split("/").includes("..")) {
      folderError.textContent = "请填写完整文件夹路径。";
      return;
    }
    if (!savedPaths.includes(path) && !temporary.includes(path)) {
      resetLive();
      temporary.push(path);
    }
    folderInput.value = folderError.textContent = "";
    showFolders();
    render();
    position();
  };
  folderInput.onkeydown = e => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      byId("session-add").click();
    }
  };

  function selection() {
    if (useAgent()) return undefined;
    const data = {mcp:Object.create(null), skills:[], search, query:query.value.trim()};
    for (const item of panel.querySelectorAll("input:checked")) {
      if (item.dataset.kind === "mcp") {
        const server = item.dataset.server;
        (data.mcp[server] || (data.mcp[server] = [])).push(item.value);
      } else if (item.dataset.kind === "skill") {
        data.skills.push(item.value);
      }
    }
    return data.search || data.skills.length || Object.keys(data.mcp).length ? data : undefined;
  }

  function render() {
    agentPanel.hidden = !useAgent();
    for (const group of normalGroups) group.hidden = useAgent();
    const changedAccess = renderAccess();
    const native = panel.querySelector('[data-search="native"]');
    native.disabled = provider.value !== "openrouter";
    if (!useAgent() && native.disabled && search === "native") search = "";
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
    button.classList.toggle("active", Boolean(selection()) || Boolean(changedAccess) || subtitle.mode !== "follow" || (!useAgent() && (display !== "none" || effectiveReasoning !== "auto")));
    window.__smartCaptionSubtitleReference = subtitle;
  }

  // Verified ACP options for cold starts. Live session options take precedence.
  const openCodeLevels = new Map([
    ["opencode/hy4-flash-free", ["none", "high"]],
    ["opencode/deepseek-v4.1-flash-free", ["low", "high", "max"]],
    ["siliconflow-cn/deepseek-ai/DeepSeek-V4.1-Flash", ["high", "max"]],
    ["siliconflow-cn/zai-org/GLM-5.3-Flash", ["low", "high", "max"]],
    ["openrouter/minimax/minimax-m4", ["low", "medium", "high", "xhigh", "max"]]
  ]);
  let initialEffort = "";
  let effortChanged = false;

  function setEffortLevels(levels, current) {
    const selected = effort.value;
    const known = levels.includes(current);
    initialEffort = known ? current : "";
    if (!known && provider.value === "agent-opencode") {
      initialEffort = ["medium", "high", ...levels].find(level => levels.includes(level)) || "";
    }
    effort.replaceChildren();
    for (const level of levels) effort.add(new Option(level === "none" ? "关闭" : level, level));
    if (!initialEffort) {
      const label = new Option(levels.length ? "推理" : "—", "");
      label.hidden = true;
      label.disabled = true;
      effort.add(label);
    }
    effortChanged = effortChanged && levels.includes(selected);
    effort.value = effortChanged ? selected : initialEffort;
    effort.disabled = !levels.length || (levels.length === 1 && !!initialEffort);
    effort.title = levels.length ? "推理等级" : "未提供可选推理等级";
    if (!known && initialEffort) effort.title = "推理等级 · 插件预选 " + initialEffort;
  }

  function refreshReasoningCapability() {
    const name = model.value === "__custom__" ? customModel.value.trim() : model.value;
    const key = JSON.stringify([provider.value, name]);
    if (key !== capabilityKey) {
      reasoningMode = "auto";
      capabilityKey = key;
      capability = null;
      if (capabilityRequest) iina.postMessage("request-cancel",{clientId:capabilityRequest});
      clearTimeout(capabilityTimer);
      capabilityRequest = null;
      effortChanged = false;
      let levels = [];
      if (provider.value === "agent-opencode") levels = openCodeLevels.get(name) || [];
      if (provider.value === "agent-codex" && name === "gpt-6.3-astra") {
        levels = ["low", "medium", "high", "xhigh", "max", "ultra"];
      }
      setEffortLevels(levels, provider.value === "agent-codex" ? "high" : null);
    }
    if (name && provider.value && !capabilityRequest) {
      const requestId = "reasoning-" + (++sequence);
      capabilityRequest = requestId;
      if (useAgent() && !initialEffort) {
        effort.title = "正在读取可选推理等级";
        capabilityTimer = setTimeout(() => {
          if (requestId === capabilityRequest) showCapabilityError("读取较慢，可重新读取");
        }, 12000);
      }
      iina.postMessage("chat-reasoning-capability", {id: requestId, provider: provider.value, model: name});
    }
    render();
  }

  function showCapabilityError(message) {
    if (!initialEffort) {
      effort.replaceChildren(new Option("—", ""), new Option("重新读取…", "retry"));
      effort.disabled = false;
    }
    effort.title = message;
    render();
  }

  iina.onMessage("chat-reasoning-capability", data => {
    if (!data || data.id !== capabilityRequest) return;
    clearTimeout(capabilityTimer);
    if (data.error) return showCapabilityError(data.error);
    capability = {on: data.on === true, off: data.off === true};
    const levels = data.levels || [];
    if (provider.value === "agent-opencode") openCodeLevels.set(model.value, levels);
    setEffortLevels(levels, data.current);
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
      if (useAgent()) iina.postMessage("agent-location",{});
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
  effort.onchange = () => {
    if (effort.value === "retry") {
      capabilityKey = "";
      refreshReasoningCapability();
      return;
    }
    effortChanged = true;
    reasoningMode = "auto";
    render();
  };
  for (const option of reasoningOptions) option.onclick = () => {
    effortChanged = false;
    effort.value = initialEffort;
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
    accessKey = "";
    effortChanged = false;
    effort.value = initialEffort;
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
    if (!event.composedPath().includes(slot)) setOpen(false);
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
    setAgents(items){ agents = items; render(); },
    effort() {
      if (reasoningMode === "off" || effort.value === "retry") return "";
      // Keep automatic API settings and Codex startup configuration untouched.
      if (!effortChanged && provider.value !== "agent-opencode") return "";
      return effort.value;
    },
    agentAccess,
    display:() => useAgent() ? "none" : display, reasoningMode:() => useAgent() ? "auto" : reasoningMode, valid:() => useAgent() || search !== "external" || Boolean(query.value.trim())};
  if (window.smartMediaCaps) media(window.smartMediaCaps);
  render();
})();
