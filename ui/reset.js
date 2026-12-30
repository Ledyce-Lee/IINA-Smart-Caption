(function () {
  "use strict";

  // The settings WebView can run without a player. Mirror Info.json defaults by
  // reset scope. The saved-note index is user data, not a setting.
  const defaults = {
    "asr": {
      "asr_config_provider": "openrouter",
      "asr_openrouter_api_key": "",
      "asr_openrouter_endpoint": "",
      "asr_openrouter_models": "",
      "asr_openrouter_protocol": "chat",
      "asr_siliconflow_api_key": "",
      "asr_siliconflow_endpoint": "",
      "asr_siliconflow_models": "",
      "asr_siliconflow_protocol": "transcription",
      "asr_openai_api_key": "",
      "asr_openai_endpoint": "",
      "asr_openai_models": "",
      "asr_openai_protocol": "transcription",
      "asr_volcengine_api_key": "",
      "asr_groq_api_key": "",
      "asr_custom_api_key": "",
      "asr_custom_endpoint": "",
      "asr_custom_models": "",
      "asr_custom_protocol": "transcription"
    },
    "llm": {
      "llm_config_provider": "openrouter",
      "openrouter_enabled": "auto",
      "openrouter_api_key": "",
      "openrouter_endpoint": "",
      "openrouter_models": "~z-ai/glm-flash-latest, ~google/gemini-flash-latest, openai/gpt-chat-latest",
      "siliconflow_enabled": "auto",
      "siliconflow_api_key": "",
      "siliconflow_endpoint": "",
      "siliconflow_models": "",
      "openai_enabled": "auto",
      "openai_api_key": "",
      "openai_endpoint": "",
      "openai_models": "",
      "claude_enabled": "auto",
      "claude_api_key": "",
      "claude_endpoint": "",
      "claude_models": "",
      "gemini_enabled": "auto",
      "gemini_api_key": "",
      "gemini_endpoint": "",
      "gemini_models": "",
      "zhipu_enabled": "auto",
      "zhipu_api_key": "",
      "zhipu_endpoint": "",
      "zhipu_models": "",
      "deepseek_enabled": "auto",
      "deepseek_api_key": "",
      "deepseek_endpoint": "",
      "deepseek_models": "",
      "omlx_enabled": "auto",
      "omlx_api_key": "",
      "omlx_endpoint": "",
      "omlx_models": "",
      "llamacpp_enabled": "auto",
      "llamacpp_api_key": "",
      "llamacpp_endpoint": "",
      "llamacpp_models": "",
      "llamacpp_detect_request": "",
      "llamacpp_detect_result": "",
      "ollama_enabled": "auto",
      "ollama_api_key": "",
      "ollama_endpoint": "",
      "ollama_models": "",
      "custom_enabled": "auto",
      "custom_api_key": "",
      "custom_endpoint": "",
      "custom_models": ""
    },
    "agent": {
      "chat_agents_v1": "",
      "agent_detect_request": "",
      "agent_detect_result": ""
    },
    "deepl": {
      "deepl_api_key": "",
      "deepl_endpoint": ""
    },
    "search": {
      "ext_search_key": "",
      "ext_search_url": "https://api.tavily.com/search"
    },
    "mcp": {
      "ext_mcp_config": "{}"
    },
    "skill": {
      "ext_skill_roots": ""
    },
    "general": {
      "ui_language": "zh-Hans",
      "max_context_chars": 51200,
      "chat_presets": "[]",
      "chat_presets_store_v1": "",
      "chat_enter_behavior": "send",
      "screenshot_format": "jpg",
      "caption_font_size": 22,
      "note_read_extra_paths": "[]",
      "note_read_extra_paths_store_v2": "",
      "note_read_default_attachment": true,
      "note_storage_location": "video",
      "appearance_themes": "[]",
      "appearance_themes_backup_v1": "[]",
      "appearance_themes_store_v2": "[]",
      "appearance_selected_theme": "",
      "appearance_selected_theme_store_v2": "",
      "appearance_glass_tint": "#f4f8ff",
      "appearance_background": "#ffffff",
      "appearance_danger": "#b42318",
      "appearance_accent_text": "#ffffff",
      "appearance_accent": "#0a84ff",
      "appearance_fg": "#1d1d1f",
      "appearance_toast": "#1d1d1f",
      "appearance_line": "#dedee3",
      "appearance_panel": "#f2f2f4",
      "appearance_selection": "#dcecff",
      "appearance_caption_panel": "#f7f7f8",
      "appearance_notice": "#eef5ff",
      "appearance_surface": "#ffffff",
      "appearance_muted": "#6e6e73",
      "appearance_toast_text": "#ffffff",
      "appearance_code": "#ececef",
      "appearance_user": "#dcecff",
      "appearance_selection_text": "#0a5fd1",
      "asr_videocaptioner_path": "",
      "asr_videocaptioner_engines": "jianying,bijian",
      "asr_ffmpeg_path": "",
      "asr_apple_helper_path": "",
      "asr_apple_locale": "zh-Hans",
      "asr_detect_request": "",
      "asr_detect_result": "",
      "merge_autoplay": true,
      "merge_quality": "best",
      "merge_performance": "normal",
      "merge_scaling": "fit",
      "merge_volume_mode": "unity",
      "merge_volume_custom": 100,
      "merge_subtitles": true
    }
  };

  const prefs = iina.preferences;
  const byId = id => document.getElementById(id);
  const mode = byId("reset-mode");
  const group = byId("reset-group");
  const action = byId("reset-action");
  const review = byId("reset-review");
  const status = byId("reset-status");
  const confirm = byId("reset-confirm");
  const messages = {
    cache: "只清除字幕、检索结果、文稿和模型目录的临时缓存，不修改设置或文件。",
    general: "保留 ASR 模型、LLM、Agent、DeepL、联网搜索、MCP 和 Skill。其余设置、主题和提示词将还原。",
    specific: "仅还原所选配置，已保存的密钥和自定义内容将被清除。",
    all: "清除所有配置、密钥、主题和提示词。已保存的字幕、笔记和图片不受影响。"
  };

  byId("context-restore").onclick = () => {
    const field = byId("context-limit");
    field.value = defaults.general.max_context_chars;
    prefs.set(field.dataset.prefKey, field.valueAsNumber);
    prefs.sync?.();
  };

  function showOptions() {
    group.hidden = mode.value !== "specific";
    action.textContent = mode.value === "cache" ? "清除" : "还原";
    action.hidden = false;
    review.hidden = true;
    status.textContent = "";
    const resetSkill = mode.value === "specific" && group.value === "skill";
    byId("reset-message").textContent = resetSkill
      ? "仅清空 Skill 目录列表，保留磁盘上的文件。"
      : messages[mode.value];
  }

  function apply(scope) {
    const values = scope === "all" ? Object.assign({}, ...Object.values(defaults)) : defaults[scope];
    if (!values && scope !== "cache") return;
    try {
      if (values) {
        for (const [key, value] of Object.entries(values)) prefs.set(key, value);
      }
      // Publish after all writes, so live players only see the completed change.
      prefs.set("maintenance_request", scope + ":" + Date.now());
      prefs.sync?.();
      if (scope === "cache") {
        status.textContent = "已发送清除请求。";
        return;
      }
      confirm.disabled = true;
      mode.disabled = group.disabled = true;
      byId("reset-cancel").disabled = true;
      status.textContent = "已还原，正在重新载入设置…";
      // Rebuild native bindings and in-memory editors from the saved preferences.
      setTimeout(() => location.reload(), 450);
    } catch (_) {
      status.textContent = "操作未完成，请重新打开设置后检查。";
    }
  }

  mode.onchange = group.onchange = showOptions;
  action.onclick = () => {
    if (mode.value === "cache") return apply("cache");
    action.hidden = true;
    review.hidden = false;
    byId("reset-cancel").focus();
  };
  byId("reset-cancel").onclick = showOptions;
  confirm.onclick = () => {
    if (review.hidden || confirm.disabled) return;
    apply(mode.value === "specific" ? group.value : mode.value);
  };
  showOptions();
}());
