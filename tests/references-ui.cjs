const vm=require("vm"),assert=require("assert"),fs=require("fs");
const elements={},events={},out=[],window={segmentCore:require(process.cwd()+"/ui/segment-core.js")};
class Element{
  constructor(key){
    this.style={};this.key=key;this.hidden=false;this.value="";this.selectedIndex=0;this.children=[];
    this.dataset={};this.classList={add(){},remove(){},toggle(){},contains:()=>true};this.handlers={};
  }
  get firstChild(){return this.children[0]}
  get lastChild(){return this.children.at(-1)}
  get firstElementChild(){return this.children[0]}
  addEventListener(k,fn){this.handlers[k]=fn}
  prepend(...cs){this.children.unshift(...cs)}
  append(...cs){for(const c of cs){if(c?.fragment)this.append(...c.children);else this.children.push(c);}}
  replaceChildren(...cs){this.children=cs;}
  insertAdjacentHTML(where,html){for(const m of html.matchAll(/<[^>]*id="([^"]+)"[^>]*>/g)){
    const e=new Element(m[1]);elements[m[1]]=e;e.hidden=m[0].includes('hidden');e.parentElement=this;
  }}
  set innerHTML(html){if(html.startsWith('<button class="sc-text"'))this.children=[new Element(),new Element()];}
  querySelector(k){return this[k]||(this[k]=new Element())}
  querySelectorAll(){return [new Element(),new Element()]}
  focus(){}
  select(){}
  click(){this.onclick?.({});}
  add(){}
  setAttribute(){}
  removeAttribute(){}
  setPointerCapture(){}
  get valueAsNumber(){return Number(this.value)}
  scrollIntoView(){}
  showModal(){this.open=true}
  close(){this.open=false}
}
for(const m of fs.readFileSync("ui/window.html","utf8").matchAll(/ id="([\w-]+)"/g))elements[m[1]]=new Element(m[1]);
for(const id of ["transcript","optimize"])elements[id]=new Element(id);
const document={getElementById:id=>{assert(elements[id],id);return elements[id]},body:new Element(),createElement:()=>new Element(),
  createDocumentFragment:()=>Object.assign(new Element(),{fragment:true}),querySelector:()=>new Element(),addEventListener(k,fn){this[k]=fn}};
window.smartCaptionChatAttachments={items:[],render(){},clear(){this.items=[]},appendBatch(batch){this.items.push(...batch)},removeSegment(){this.items=[]}};
const $=document.getElementById;
const iina={onMessage:(k,f)=>events[k]=f,postMessage:(k,v)=>out.push({k,v})};
vm.runInNewContext(fs.readFileSync('ui/segments-ui.js','utf8'),{window,document,iina,requestAnimationFrame(){},MutationObserver:class{observe(){}},Option:class{},setTimeout:()=>0,clearTimeout(){}});
const S=window.smartSegments;
let lines;
const d={key:"a",ok:true,primary:Array.from({length:5000},(_,i)=>({start:i*2,end:i*2+1.3,text:i===4999?"新厂投产折旧增加导致毛利率下滑":"无关内容"})),secondary:[{start:5,end:6,text:"interest"}]};
function render(d){const {primary}=S.prepare(d,render);lines=primary.map((_,row)=>Object.assign(new Element(),{dataset:{row}}));S.rendered(lines,primary)}
render(d);$("sc-query").value="折旧 AND 毛利率 OR 营收";$("sc-find").click();
assert.equal($("sc-results").children.length,1);
events["search-provider-config"]({providers:[{id:"omlx",models:["local"]}]});
$("sc-provider").value="omlx";$("sc-model").value="local";
$("sc-ai").click();$("sc-query").value="为什么利润下降？";$("sc-submit").click();
const ai=out.at(-1).v;assert.equal(ai.action,"retrieve");assert.equal(ai.model,"local");
events["segment-result"]({...ai,hits:[{i:4999,end:4999,score:98}]});
assert.equal($("sc-results").children.length,1);$("sc-results").firstChild.lastChild.click();
$("sc-loop").click();assert.equal(out.at(-1).v.scope.first,4999);
$("sc-ask").click();assert.equal(S.getScope().start,9998);
$("sc-export").click();let req=out.at(-1).v;
events["segment-result"]({...req,value:{audio:[],selected:-1}});
assert($("sc-dialog").open);$("sc-cancel").click();
$("sc-see").click();req=out.at(-1).v;assert.equal(req.action,"video");
events["segment-result"]({...req,video:{token:"movie",scope:req.scope,length:1.3,strip:["a","b","c","d"]}});
assert.equal(S.getVideo().token,"movie");
const cards=S.cards();assert.equal(cards.length,2);
const sent=new Element();sent.video=S.getVideo();sent.segment=S.getScope();S.addSent(sent);
assert.equal(sent.querySelector(".user-attachment").children.length,2);
$("model").value="text-only";$("question").value="说明";
let sends=0;
assert(!S.ready(()=>sends++));
events["reference-check"]({...out.at(-1).v,caps:{video:false}});
assert.equal(sends,0);assert.equal(S.getVideo().token,"movie");assert.equal($("question").value,"说明");
assert($("sc-notice").textContent.includes("不支持视频"));
cards[0].children[1].click();
assert.equal($("sc-count").value,2);
$("sc-count").value=5;$("sc-run").click();
req=out.at(-1).v;assert.equal(req.count,5);
events["segment-result"]({...req,images:[{token:"abc"},{token:"def"}]});
assert.equal(S.getVideo(),null);
assert.equal(window.smartCaptionChatAttachments.items.length,2);
assert(S.getScope().indices.includes(4999));
assert(!S.ready(()=>sends++));events["reference-check"]({...out.at(-1).v,caps:{image:false}});
assert($("sc-notice").textContent.includes("不支持图片"));
assert(!S.ready(()=>sends++));events["reference-check"]({...out.at(-1).v,caps:{image:true,multi:false}});
assert($("sc-notice").textContent.includes("不支持多图"));
assert(!S.ready(()=>sends++));events["reference-check"]({...out.at(-1).v,caps:{image:true,multi:true}});
assert.equal(sends,1);
$("sc-no-image").click();
assert.equal(window.smartCaptionChatAttachments.items.length,0);
assert(S.getScope());
$("sc-clear").click();
const h=$("caption-scroll").handlers;
function click(index,shift=false){
  const target={closest:()=>lines[index]};
  h.pointerdown({target,button:0,pointerId:1,shiftKey:shift,preventDefault(){},stopPropagation(){}});
  h.pointerup({});
  let intercepted=false;
  h.click({target,detail:1,preventDefault(){},stopImmediatePropagation(){intercepted=true}});
  assert(intercepted);
}
function selected(){ $("sc-ask").click();return Array.from(S.getScope().indices); }
function drag(from,to){
  const target={closest:()=>lines[from]};
  h.pointerdown({target,button:0,pointerId:2,preventDefault(){},stopPropagation(){}});
  document.elementFromPoint=()=>({closest:()=>lines[to]});
  h.pointermove({pointerId:2,clientX:55,clientY:40});
  h.pointerup({});
}
drag(1,5);assert.deepEqual(selected(),[1,2,3,4,5]);
drag(5,2);assert.deepEqual(selected(),[1]);
$("sc-clear").click();
click(1);click(4);assert.deepEqual(selected(),[1,4]);
click(6,true);assert.deepEqual(selected(),[1,4,5,6]);
click(5,true);assert.deepEqual(selected(),[1,6]);
click(6);assert.deepEqual(selected(),[1]);
document.keydown({key:'a',target:{closest:()=>null},metaKey:true,preventDefault(){},stopImmediatePropagation(){}});
assert.equal(selected().length,5000);
$("sc-select").click();
assert($("sc-tools").hidden);
$("sc-find").click();$("sc-local").click();$("sc-track").selectedIndex=1;$("sc-query").value="interest";$("sc-track").onchange();
$("sc-results").firstChild.lastChild.click();$("sc-ask").click();
assert.equal(S.getScope().second,true);
events["segment-reset"]({});assert.equal(S.getScope(),null);
render({key:"b",primary:[],secondary:[]});
assert($("sc-select").hidden && $("transcript").hidden);
$("sc-recent").click();assert.equal($("sc-seconds").value,10);
$("sc-seconds").value="30";$("sc-run").click();
assert.equal(out.at(-1).v.recent,30);
$("sc-cancel").click();assert.equal(out.at(-1).k,"segment-cancel");
console.log("PASS simulated UI events: caption search, multiple selection, drag, Shift toggle, Cmd+A, subtitle references, preview cards, model checks, frame conversion and cancel");
