// Shared by the player's JavaScriptCore, the web view and the regression tests.
(function () {
  "use strict";
  const normalize = s => String(s || "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  const stop = new Set("这个 那个 视频 字幕 什么 怎么 为什么 可以 进行 关于 如何 时候 么说 对于 the and with from why how what does that this".split(" "));
  function terms(q) {
    const out = new Set();
    for (const word of normalize(q).match(/[\u3400-\u9fff]+|[a-z0-9]+(?:[.%-][a-z0-9]+)*/g) || []) {
      if (stop.has(word)) continue;
      if (/^[a-z0-9]/.test(word) || word.length < 4) out.add(word);
      if (word.length >= 3 && !/^[a-z0-9]/.test(word)) {
        for (const n of [2,3]) for (let i=0;i+n<=word.length;i++) {
          const t=word.slice(i,i+n);
          if (!stop.has(t)) out.add(t);
        }
      }
    }
    return Array.from(out).slice(0,96);
  }
  function index(cues) {
    return cues.map((c,i) => {
      const s=normalize(c.text), next=cues[i+1];
      const tail=next && next.start-c.end<=2 ? normalize(next.text) : "";
      return {s, joined:tail ? s+" "+tail : "", compact:tail ? s+tail : ""};
    });
  }
  function search(rows, query, exact) {
    const q=normalize(query).replace(/^["“「](.*)["”」]$/, "$1").trim();
    if (!q) return [];
    const words=exact ? [] : terms(q);
    const parts=words.map(word=>{
      let count=0;
      for (const row of rows) if(row.s.includes(word)) count++;
      return {word, weight:word.length*Math.log(1+(rows.length+1)/(count+1))};
    });
    const hits=[];
    rows.forEach((row,i)=>{
      const direct=row.s.includes(q);
      const across=!direct && [row.joined,row.compact].some(s=>{
        const p=s.indexOf(q);
        return p>=0 && p<row.s.length && p+q.length>row.s.length;
      });
      let score=direct||across ? 10000 : 0;
      for (const p of parts) if(row.s.includes(p.word)) score+=p.weight;
      if (score) hits.push({i,end:i+Number(across),score});
    });
    return hits.sort((a,b)=>b.score-a.score || a.i-b.i);
  }
  function range(cues,a,b) {
    const first=Math.min(a,b),last=Math.max(a,b);
    return {first,last,start:cues[first].start,end:cues.slice(first,last+1).reduce((v,c)=>Math.max(v,c.end),0)};
  }
  function slice(cues,start,end,rebase) {
    const t=rebase?start:0;
    return cues.filter(c=>c.start<end && c.end>start).map(c=>({
      start:Math.max(c.start,start)-t,end:Math.min(c.end,end)-t,text:c.text
    })).filter(c=>c.end>c.start);
  }
  function timestamp(seconds) {
    const ms=Math.max(0,Math.round(seconds*1000));
    const h=Math.floor(ms/3600000), m=Math.floor(ms/60000)%60, s=Math.floor(ms/1000)%60;
    return (h?h+":":"")+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0")+"."+String(ms%1000).padStart(3,"0");
  }
  function references(text,refs) {
    // Do not let a free-form timestamp become an unverified player link.
    return text.replace(/\[\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?\]/g,"（未定位）")
      .replace(/\[\s*([SF])\s*(\d+)\s*\]/gi,(_,k,n)=>refs[k.toUpperCase()+Number(n)] || "（未定位）");
  }
  function selected(cues,picks) {
    const indices=Array.from(picks).filter(i=>cues[i]).sort((a,b)=>a-b);
    if(!indices.length)return null;
    const ranges=[];
    let previous=-2;
    for(const i of indices){
      const {start,end}=cues[i], last=ranges[ranges.length-1];
      if(last && (previous+1===i || start<=last.end))last.end=Math.max(end,last.end);
      else ranges.push({start,end});
      previous=i;
    }
    return {indices,ranges,first:indices[0],last:previous,start:ranges[0].start,end:ranges[ranges.length-1].end};
  }
  function duration(scope) {
    return (scope.ranges||[scope]).reduce((sum,r)=>sum+r.end-r.start,0);
  }
  function frameCount(seconds) {
    return Math.max(2,Math.min(16,Math.round(Math.sqrt(seconds)*1.6)));
  }
  function inputError(caps,video,count,audio) {
    if(audio && !caps.audio)return "当前模型或 Agent 不支持音频，请切换服务或移除音频";
    if(video && !caps.video)return "当前模型不支持视频输入，请更换模型或点击视频切换为图片帧";
    if(count && !caps.image)return "当前模型不支持图片输入，请切换模型或删除图片";
    if(count>1 && !caps.multi)return "当前模型不支持多图输入，请更换模型或保留一张图片";
    return "";
  }
  // OR separates alternatives. Each alternative requires all its AND phrases.
  function phrases(query){
    const groups=[[]];
    const pattern=/"([^"]*)"|“([^”]*)”|\b(AND|OR)\b|(\||&){1,2}|([^\s"“”|&]+)/gi;
    for(const match of String(query).matchAll(pattern)){
      const op=(match[3]||match[4]||"").toLowerCase();
      if(op==="or"||op==="|")groups.push([]);
      else if(!op){
        const term=normalize(match[1]||match[2]||match[5]);
        if(term)groups[groups.length-1].push(term);
      }
    }
    return groups.filter(g=>g.length);
  }
  function literal(rows,query){
    const groups=phrases(query),hits=[];
    if(!groups.length)return hits;
    rows.forEach(({s,joined,compact},i)=>{
      const match=text=>groups.some(group=>group.every(t=>text.includes(t)));
      if(match(s))hits.push({i,end:i});
      else if(joined && groups.some(g=>g.length===1 && !rows[i+1].s.includes(g[0]) &&
        (joined.includes(g[0]) || compact.includes(g[0]))))hits.push({i,end:i+1});
    });
    return hits;
  }
  const api={literal,phrases,selected,duration,frameCount,inputError,terms,index,search,range,slice,timestamp,references};
  if(typeof module!=="undefined") module.exports=api;
  else window.segmentCore=api;
}());
