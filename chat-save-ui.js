(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const imageModal = byId("image-save-modal");
  const pathModal = byId("answer-save-modal");
  const errorModal = byId("image-save-error-modal");
  const pathText = byId("answer-save-path");
  const saving = new Map();
  let pending = null;
  let sequence = 0;

  function closeDialogs() {
    imageModal.classList.remove("show");
    pathModal.hidden = true;
  }

  function restore(job, message) {
    job.button.disabled = false;
    job.button.textContent = message || job.buttonText;
  }

  function dismiss() {
    if (!pending) return;
    const job = pending;
    pending = null;
    clearTimeout(job.previewTimer);
    closeDialogs();
    restore(job);
    job.button.focus();
  }

  function showPath(job, data) {
    clearTimeout(job.previewTimer);
    job.path = data.outputPath;
    job.mediaPath = data.mediaPath;
    pathText.textContent = job.path;
    pathModal.hidden = false;
    byId("answer-save-confirm").focus();
  }

  function submit(job, includeImage, saveAs) {
    pending = null;
    closeDialogs();
    saving.set(job.id, job);
    job.button.textContent = "保存中…";
    try {
      iina.postMessage("save-answer", {
        ...job.payload,
        clientId: job.id,
        includeImage,
        saveAs,
        expectedPath: saveAs ? undefined : job.path,
        mediaPath: job.mediaPath
      });
    } catch (_) {
      complete({id: job.id, message: "无法连接插件主进程，请重新打开 Smart Caption。"}, "error");
    }
  }

  function open(payload, button, saveAs, hasImages, toast) {
    if (pending || button.disabled) return;
    const job = {id: "save-" + Date.now() + "-" + (++sequence), payload, button, buttonText: button.textContent, saveAs, toast};
    pending = job;
    button.disabled = true;
    if (hasImages) {
      imageModal.classList.add("show");
      byId("image-save-yes").focus();
    } else if (saveAs) {
      submit(job, false, true);
    } else {
      button.textContent = "读取中…";
      job.previewTimer = setTimeout(() => complete({id: job.id, message: "读取保存位置超时。"}, "error"), 4000);
      try {
        iina.postMessage("save-answer-preview", {clientId: job.id, mode: payload.mode});
      } catch (_) {
        complete({id: job.id, message: "无法连接插件主进程，请重新打开 Smart Caption。"}, "error");
      }
    }
  }

  function complete(data, outcome) {
    if (!data) return;
    const job = saving.get(data.id) || (pending && pending.id === data.id ? pending : null);
    if (!job) return;
    saving.delete(job.id);
    if (pending === job) {
      pending = null;
      clearTimeout(job.previewTimer);
      closeDialogs();
    }
    restore(job, outcome === "complete" ? "已保存" : "");
    if (outcome === "complete") job.toast("已保存至：" + data.outputPath);
    if (outcome === "error") {
      const message = data.message || "保存失败";
      if (message.trim() === "无法插入图片，图片已被移动或删除。") {
        errorModal.querySelector("p").textContent = message;
        errorModal.classList.add("show");
      } else {
        job.toast(message);
      }
    }
  }

  iina.onMessage("save-answer-preview", data => {
    if (pending && data && pending.id === data.id) showPath(pending, data);
  });
  iina.onMessage("save-path-changed", data => {
    const job = data && saving.get(data.id);
    if (!job) return;
    saving.delete(job.id);
    if (pending) {
      restore(job);
      job.toast("保存位置已变化，请重新点击保存。");
      return;
    }
    pending = job;
    showPath(job, data);
  });
  iina.onMessage("save-complete", data => complete(data, "complete"));
  iina.onMessage("save-cancelled", data => complete(data, "cancelled"));
  iina.onMessage("save-error", data => complete(data, "error"));

  byId("image-save-yes").onclick = () => { if (pending) submit(pending, true, pending.saveAs); };
  byId("image-save-no").onclick = () => { if (pending) submit(pending, false, pending.saveAs); };
  byId("image-save-cancel").onclick = dismiss;
  byId("answer-save-cancel").onclick = dismiss;
  byId("answer-save-confirm").onclick = () => { if (pending) submit(pending, false, false); };
  byId("answer-save-other").onclick = () => { if (pending) submit(pending, false, true); };
  byId("image-save-error-ok").onclick = () => errorModal.classList.remove("show");
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && pending && (imageModal.classList.contains("show") || !pathModal.hidden)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      dismiss();
    }
  }, true);

  window.smartCaptionAnswerSave = {open, reset: dismiss};
})();
