(function () {
  "use strict";

  const bar = document.getElementById("image-preview-bar");
  const composer = document.getElementById("composer");
  const question = document.getElementById("question");
  const mode = document.getElementById("mode-chat");
  const button = document.getElementById("image-picker-button");
  const sourceOptions = document.querySelectorAll("#image-picker-menu [data-image-source]");
  const dialogSelector = '[role="dialog"], #sc-preview, .sc-dialog-overlay, #refresh-chat-modal, #confirm-modal, #image-save-modal, #image-save-error-modal';
  const imageLimit = 64 * 1024 * 1024;
  const mimeTypes = {
    heif:"image/heif", heic:"image/heic", avif:"image/avif", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
    webp: "image/webp", bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff"
  };
  const dragType = "application/x-smart-caption-attachment";
  const items = [];
  let dragToken = "";
  let dropMarker = null;
  let epoch = 0;
  let sequence = 0;
  let importQueue = Promise.resolve();
  let pendingBatches = 0;
  let pendingImport = null;

  const attachments = window.smartCaptionChatAttachments = {
    items: items, render,
    appendBatch(batch){batch.forEach(item=>appendImage(item,true));render();bar.scrollLeft=bar.scrollWidth;},
    removeSegment(){
      for(const item of items.slice()) if(item.segment){
        items.splice(items.indexOf(item),1);
        iina.postMessage("chat-image-clear",{token:item.token});
      }
      render();
    },
    clear: function () {
      epoch++;
      if (pendingImport) pendingImport.finish({});
      pendingBatches = 0;
      importQueue = Promise.resolve();
      items.length = 0;
      endDrag();
      render();
    },
    isImporting: function () { return pendingBatches > 0; },
    report: function () {}
  };

  function render() {
    const refs=window.smartSegments?.cards()||[];
    composer.classList.toggle("has-image", items.length + refs.length > 0);
    button.classList.toggle("active", items.length + refs.length > 0);
    for (const option of sourceOptions) {
      const attached = items.some(item => item.source === option.dataset.imageSource);
      option.dataset.attached = String(attached);
    }
    const cards = items.map(function (item, index) {
      const card = document.createElement("div");
      card.className = "image-preview-card";
      card.dataset.token = item.token;
      card.draggable = true;
      card.title = "点击预览，拖动调整顺序";

      const image = document.createElement("img");
      image.src = item.preview;
      image.alt = "图片 " + (index + 1) + "：" + item.name;
      image.draggable = false;

      const order = document.createElement("span");
      order.className = "image-preview-order";
      order.textContent = String(index + 1);
      order.setAttribute("aria-hidden", "true");

      const remove = document.createElement("button");
      remove.type = "button";
      remove.title = "移除图片";
      remove.setAttribute("aria-label", "移除图片 " + (index + 1));
      remove.textContent = "×";
      remove.onclick = function () {
        const position = items.indexOf(item);
        if (position < 0) return;
        items.splice(position, 1);
        iina.postMessage("chat-image-clear", { token: item.token });
        render();
      };

      card.append(image, order, remove);
      if(item.segment){
        const stamp=document.createElement("span");
        stamp.className="sc-frame-label";
        stamp.textContent=item.name.replace(/\.\d+$/,"");
        card.title=item.name+" · 点击预览";
        image.alt=item.name;
        card.appendChild(stamp);
      }
      return card;
    });
    bar.replaceChildren(...refs,...cards);
  }

  function appendImage(data,batch) {
    if (!data || !data.token || !data.preview || items.some(item => item.token === data.token)) return;
    items.push({ segment:data.segment,token: data.token, name: data.name || "附图", preview: data.preview,
      source: data.source === "current" ? "frame" : data.source });
    if(batch===true)return;
    render();
    bar.scrollLeft = bar.scrollWidth;
  }

  iina.onMessage("chat-image-selected", appendImage);
  iina.onMessage("chat-image-error", data => attachments.report(data && data.message || "无法添加图片。"));

  function clearDropMarker() {
    if (dropMarker) dropMarker.classList.remove("drop-before", "drop-after");
    dropMarker = null;
  }

  function endDrag() {
    clearDropMarker();
    if (dragToken) {
      const source = Array.from(bar.children).find(card => card.dataset.token === dragToken);
      if (source) source.classList.remove("dragging");
    }
    dragToken = "";
  }

  function dropPosition(event) {
    const target = event.target.closest(".image-preview-card");
    if (!target) return { target: null, after: true };
    const rect = target.getBoundingClientRect();
    return { target: target, after: event.clientX >= rect.left + rect.width / 2 };
  }

  bar.addEventListener("dragstart", function (event) {
    const card = event.target.closest(".image-preview-card");
    if (!card || !event.dataTransfer || event.target.closest("button")) {
      event.preventDefault();
      return;
    }
    dragToken = card.dataset.token;
    event.dataTransfer.setData(dragType, dragToken);
    event.dataTransfer.effectAllowed = "move";
    card.classList.add("dragging");
  });
  bar.addEventListener("dragend", endDrag);
  bar.addEventListener("dragleave", function (event) {
    if (!bar.contains(event.relatedTarget)) clearDropMarker();
  });
  bar.addEventListener("dragover", function (event) {
    if (!dragToken || !event.dataTransfer) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const rect = bar.getBoundingClientRect();
    if (event.clientX < rect.left + 18) bar.scrollLeft -= 10;
    if (event.clientX > rect.right - 18) bar.scrollLeft += 10;
    const position = dropPosition(event);
    clearDropMarker();
    dropMarker = position.target;
    if (dropMarker && dropMarker.dataset.token !== dragToken) {
      dropMarker.classList.add(position.after ? "drop-after" : "drop-before");
    }
  });
  bar.addEventListener("drop", function (event) {
    if (!dragToken || !event.dataTransfer || event.dataTransfer.getData(dragType) !== dragToken) return;
    event.preventDefault();
    const position = dropPosition(event);
    const from = items.findIndex(item => item.token === dragToken);
    const to = position.target ? items.findIndex(item => item.token === position.target.dataset.token) : items.length;
    endDrag();
    if (from < 0 || to < 0 || from === to) return;
    const insertion = to + (position.target && position.after ? 1 : 0);
    const image = items.splice(from, 1)[0];
    items.splice(insertion - (from < insertion ? 1 : 0), 0, image);
    render();
  });

  function readImage(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = () => reject(new Error("无法读取所选图片。"));
      reader.readAsDataURL(file);
    });
  }

  function registerImage(data) {
    return new Promise(function (resolve, reject) {
      const finish = function (result) {
        clearTimeout(timer);
        pendingImport = null;
        if (result.error) reject(new Error(result.error));
        else resolve(result);
      };
      const timer = setTimeout(function () { finish({ error: "图片导入超时，请重试。" }); }, 60000);
      pendingImport = { id: data.id, finish: finish };
      try { iina.postMessage("chat-image-import", data); }
      catch (_) { finish({ error: "无法添加图片，请重新打开 Smart Caption 后重试。" }); }
    });
  }

  iina.onMessage("chat-image-import-result", function (data) {
    if (!data) return;
    if (pendingImport && pendingImport.id === data.id) pendingImport.finish(data);
    else if (data.token) iina.postMessage("chat-image-clear", { token: data.token });
  });

  function importFiles(files) {
    const batchEpoch = epoch;
    pendingBatches++;
    importQueue = importQueue.then(async function () {
      for (const file of files) {
        if (batchEpoch !== epoch) return;
        try {
          const mimeType = Object.values(mimeTypes).includes(file.type)
            ? file.type
            : mimeTypes[file.name.split(".").pop().toLowerCase()];
          if (!mimeType) throw new Error("请选择 PNG、JPEG、HEIC、HEIF、AVIF、GIF、WebP、BMP 或 TIFF 图片。");
          if (file.size > imageLimit) throw new Error("拖入图片限64 MB，更大的原图请使用“浏览”。");
          const base64 = await readImage(file);
          if (batchEpoch !== epoch) return;
          const imported = await registerImage({
            id: "chat-import-" + (++sequence),
            name: file.name,
            mimeType: mimeType,
            base64: base64,
            hasAttachments: items.length > 0,
            provider: document.getElementById("provider").value,
            model: document.getElementById("model").value,
            customModel: document.getElementById("custom-model").value
          });
          if (batchEpoch !== epoch) return;
          if (imported.token) appendImage({ token: imported.token, name: file.name, preview: imported.preview });
        } catch (error) {
          if (batchEpoch === epoch) attachments.report(error.message);
        }
      }
    }).finally(function () {
      if (batchEpoch === epoch) pendingBatches--;
    });
  }

  function isChatTarget(event) {
    return mode.classList.contains("active") && !event.target.closest(dialogSelector);
  }

  function transferredFiles(transfer) {
    const files = Array.from(transfer.files || []);
    return files.length ? files : Array.from(transfer.items || [])
      .filter(item => item.kind === "file").map(item => item.getAsFile()).filter(Boolean);
  }

  function isFileDrop(event) {
    const transfer = event.dataTransfer;
    return !dragToken && transfer && isChatTarget(event) && (
      Array.from(transfer.types || []).includes("Files") ||
      Array.from(transfer.items || []).some(item => item.kind === "file")
    );
  }

  document.addEventListener("dragover", function (event) {
    if (!isFileDrop(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });

  document.addEventListener("drop", function (event) {
    if (!isFileDrop(event)) return;
    event.preventDefault();
    const files = transferredFiles(event.dataTransfer);
    if (files.length) importFiles(files);
  });

  document.addEventListener("paste", function (event) {
    if (!event.clipboardData || !isChatTarget(event)) return;
    if (event.target !== question && event.target.closest("input, select, textarea, [contenteditable]")) return;
    const files = transferredFiles(event.clipboardData).filter(file => file.type.startsWith("image/") ||
      Object.hasOwn(mimeTypes, file.name.split(".").pop().toLowerCase()));
    if (!files.length) return;
    event.preventDefault();
    importFiles(files);
  });
}());
