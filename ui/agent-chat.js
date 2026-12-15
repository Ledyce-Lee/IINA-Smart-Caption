(() => {
  "use strict";
  const labels = {accept:"允许一次",acceptForSession:"本次会话允许",decline:"拒绝",cancel:"取消",
    inProgress:"执行中",completed:"完成",failed:"失败",in_progress:"执行中",pending:"等待中"};
  function element(tag, text) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    return node;
  }
  function render(box, event) {
    const bubble = box.querySelector(".bubble");
    if (event.dismiss) {
      box.querySelectorAll(".agent-ask").forEach(card=>{
        if (card.dataset.token === event.dismiss) card.remove();
      });
      return;
    }
    if (event.tool) {
      box.tools ||= new Map();
      let row = box.tools.get(event.tool);
      if (!row) {
        row = element("details");
        row.className = "agent-tool";
        row.append(element("summary"),element("pre"));
        box.tools.set(event.tool,row);
        bubble.before(row);
      }
      row.titleText = event.title || row.titleText || "工具调用";
      row.firstChild.textContent = [labels[event.status] || event.status,row.titleText].filter(Boolean).join(" · ");
      row.lastChild.textContent = JSON.stringify(event.detail,null,2).slice(0,24000);
      return;
    }
    if (!event.ask) return;
    const card = element("div");
    card.className = "agent-ask";
    card.dataset.token = event.ask;
    bubble.after(card);
    function button(label, action) {
      const control = element("button",label);
      control.type = "button";
      control.onclick = action;
      card.append(control);
    }
    function submit(payload,label) {
      iina.postMessage("agent-input",{id:event.id,reply:event.ask,...payload});
      card.replaceChildren(element("span",label));
      card.className = "agent-replied";
    }
    if (event.questions.length) {
      const read = event.questions.map(q=>{
        const field = element("fieldset");
        field.append(element("legend",q.question));
        for (const option of q.options || []) {
          const label = element("label");
          const input = element("input");
          input.type = q.multiSelect ? "checkbox" : "radio";
          input.name = event.ask + q.question;
          input.value = option.label;
          label.append(input,document.createTextNode([option.label,option.description].filter(Boolean).join(" — ")));
          field.append(label);
        }
        const custom = element("input");
        custom.type = q.isSecret ? "password" : "text";
        custom.placeholder = "输入回复";
        field.append(custom);
        card.append(field);
        return () => {
          const answers = Array.from(field.querySelectorAll("input:checked"),x=>x.value);
          if (custom.value.trim()) return [...(q.multiSelect ? answers : []),custom.value.trim()];
          return answers;
        };
      });
      const warning = element("p");
      card.append(warning);
      button("提交回复",()=>{
        const answers = read.map(fn=>fn());
        if (answers.some(a=>!a.length)) {warning.textContent="请回答每个问题。";return;}
        submit({answers},"已提交回复");
      });
    } else {
      const detail = event.detail || {};
      card.append(element("strong","请求审批"));
      if (detail.reason) card.append(element("p",detail.reason));
      if (detail.cwd) card.append(element("div","工作目录  " + detail.cwd));
      if (detail.command || detail.tool_name || detail.title) {
        card.append(element("pre",detail.command || detail.tool_name || detail.title));
        if (detail.input) card.append(element("pre",JSON.stringify(detail.input,null,2)));
        const full = element("details");
        full.append(element("summary","完整请求"),element("pre",JSON.stringify(detail,null,2)));
        card.append(full);
      } else card.append(element("pre",JSON.stringify(detail,null,2)));
      event.choices.forEach((name,index)=>{
        const label = labels[name] || name;
        button(label,()=>submit({index},label));
      });
    }
  }
  function clear() {
    document.querySelectorAll(".agent-ask").forEach(node=>node.remove());
  }
  window.agentChat = {render,clear};
})();
