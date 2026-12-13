// One filmstrip follows the active row. Keep editable values in seconds at millisecond precision.
window.createClipEditor = function({duration, ranges, load, onChange}) {
  const $ = id => document.getElementById(id);
  const rows = $("sc-rows"), bar = $("sc-bar"), images = $("sc-tiles");
  const handles = [$("sc-in"), $("sc-out")];
  const fields = [], numbers = [];
  const round = n => Math.round(n * 1000) / 1000;
  const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
  const clock = n => window.segmentCore.timestamp(n).replace(/\.000$/,"");
  let active = 0, left = 0, right = duration, whole = false, dragging = null;
  const bounds = i => ({start:fields[i][0].valueAsNumber, end:fields[i][1].valueAsNumber});
  const percent = t => clamp(100 * (t-left)/(right-left),0,100) + "%";
  function paint() {
    const {start,end}=bounds(active);
    if(!(start>=0 && end>start && end<=duration+.001))return;
    bar.style.setProperty("--in",percent(start));
    bar.style.setProperty("--out",percent(end));
    handles.forEach((node,k)=>{
      const t=k?end:start;
      node.setAttribute("aria-valuenow",t);
      node.setAttribute("aria-valuetext",clock(t));
      node.setAttribute("aria-valuemin",k?start:0);
      node.setAttribute("aria-valuemax",k?duration:end);
      node.title=clock(t);
    });
  }
  function show(i,force=false) {
    const {start,end}=bounds(i);
    if(!(start>=0 && end>start && end<=duration+.001))return;
    numbers[active]?.setAttribute("aria-pressed","false");
    active=i;
    numbers[i]?.setAttribute("aria-pressed","true");
    const span=Math.max(end-start,0.1);
    const zoom=Math.min(duration,Math.max(5,span*2));
    const size=whole?duration:zoom;
    const from=clamp((start+end-size)/2,0,duration-size);
    $("sc-zoom").hidden=zoom>=duration && !whole;
    $("sc-zoom").textContent=whole?"放大选区":"查看全片";
    if(force || Math.abs(left-from)>.001 || Math.abs(right-from-size)>.001){
      left=from;right=from+size;
      $("sc-from").textContent=clock(left);
      $("sc-to").textContent=clock(right);
      images.replaceChildren();
      images.textContent="正在生成预览…";
      load({start:left,end:right});
    }
    paint();
  }
  function move(k,value){
    const r=bounds(active);
    const min=k?r.start+.001:(active?bounds(active-1).end:0);
    const max=k?(active+1<fields.length?bounds(active+1).start:duration):r.end-.001;
    if(!(min<=max))return;
    fields[active][k].value=clamp(value,min,max).toFixed(3);
    onChange();
    paint();
  }
  handles.forEach((node,k)=>{
    node.onpointerdown=e=>{
      if(e.button!==0 || dragging || $("sc-clip-options").disabled)return;
      e.preventDefault();
      node.setPointerCapture(e.pointerId);
      dragging={id:e.pointerId,x:e.clientX,t:fields[active][k].valueAsNumber};
    };
    node.onpointermove=e=>{
      if(dragging?.id!==e.pointerId)return;
      const t=dragging.t+(e.clientX-dragging.x)*(right-left)/bar.getBoundingClientRect().width;
      move(k,clamp(t,left,right));
    };
    node.onlostpointercapture=node.onpointercancel=node.onpointerup=()=>{dragging=null;};
    node.onkeydown=e=>{
      if(!["ArrowLeft","ArrowRight"].includes(e.key))return;
      e.preventDefault();
      move(k,fields[active][k].valueAsNumber+(e.key==="ArrowRight"?1:-1)*(e.shiftKey?1:.04));
      const r=bounds(active);
      if(r.start<left || r.end>right)show(active);
    };
  });
  $("sc-zoom").onclick=()=>{whole=!whole;show(active);};
  rows.replaceChildren();
  ranges.forEach((range,i)=>{
    const row=document.createElement("div");
    row.className="sc-row";
    if ($("sc-dialog").dataset.mode === "export") {
      const number = document.createElement("button");
      number.type = "button";
      number.className = "sc-index";
      number.textContent = String(i + 1);
      number.setAttribute("aria-label", "选择第" + (i + 1) + "段");
      number.setAttribute("aria-pressed", "false");
      number.setAttribute("aria-controls", "sc-bar");
      numbers.push(number);
      row.append(number);
    }
    const pair=[];
    for(const [k,name] of ["开始","结束"].entries()){
      const label=document.createElement("label"),input=document.createElement("input");
      input.type="number";input.min="0";input.step="0.001";input.max=round(duration);
      input.value=Math.min(duration,k?range.end:range.start).toFixed(3);
      input.setAttribute("aria-label","第"+(i+1)+"段"+name+"（秒）");
      input.onfocus=()=>{if(i!==active)show(i);};
      input.oninput=()=>{onChange();if(i!==active)show(i);else paint();};
      input.onchange=()=>{
        const r=bounds(i);
        if(i!==active || r.start<left || r.end>right)show(i);
      };
      label.append(name,input);row.append(label);pair.push(input);
    }
    row.onclick=()=>{if(active!==i)show(i);};
    fields.push(pair);rows.append(row);
  });
  rows.scrollTop=0;
  show(0,true);
  return {
    render(data){
      images.replaceChildren();
      if(data.error || !data.value?.length){images.textContent="预览不可用，可直接调整时间";return;}
      for(const src of data.value){
        const img=document.createElement("img");
        img.src=src;img.alt="";img.draggable=false;images.append(img);
      }
    },
    read(){
      const edited=fields.map((_,i)=>bounds(i));
      for(const [i,r] of edited.entries()){
        if(!(r.start>=0 && r.end>r.start && r.end<=duration+.001))throw Error("请检查第"+(i+1)+"段的起止时间。");
        if(i && r.start<edited[i-1].end)throw Error("第"+(i+1)+"段不能与前一段重叠。");
        r.start=round(r.start);r.end=round(r.end);
        if(r.start>=r.end)throw Error("片段时长至少为1毫秒。");
      }
      const changed=edited.some((r,i)=>r.start!==round(ranges[i].start)||r.end!==round(ranges[i].end));
      return {ranges:edited,start:edited[0].start,end:edited[edited.length-1].end,changed};
    }
  };
};
