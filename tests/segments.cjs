// Run from the project root with node tests/segments.cjs. No model or network access.
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
const C=require('../ui/segment-core.js');
const cues=Array.from({length:1200},(_,i)=>({start:i*6,end:i*6+5,text:'第'+(i+1)+'段，我们接下来继续讨论这个问题，先看看上一个季度各项指标的变化。'}));
const query="管理层为什么说毛利率下滑？";
cues[1199].text="管理层补充说明，毛利率下滑主要是因为新厂投产后折旧增加。";
assert.equal(C.search(C.index(cues),query,false)[0].i,1199);
assert.equal(C.search(C.index(cues),"不存在的关键词",true).length,0);
assert.equal(C.search(C.index([{text:"Cap",end:1},{text:"Ex",start:1}]),"CapEx",true)[0].end,1);
assert.equal(C.range([{start:1,end:9},{start:2,end:6}],1,0).end,9);
assert.equal(C.references("[S2] [F1] [23:04]",{F1:"[12:01.500]"}),"（未定位） [12:01.500] （未定位）");
const rows=[{start:.9,end:2.5,text:"A"},{start:3.7,end:5.1,text:"B"},{start:4.76,end:5.9,text:"OUTSIDE"}];
assert.deepEqual(C.slice(rows,1.24,4.76,true).map(x=>[x.start,x.end].map(n=>Math.round(n*1000))),[[0,1260],[2460,3520]]);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"iina-segment-"));
let src=path.join(tmp,'测试 视频.mp4');
const resolve=p=>p.replace(/^@(?:data|tmp)/,tmp);
const file={exists:p=>fs.existsSync(resolve(p)),read:p=>fs.readFileSync(resolve(p),"utf8"),
  write:(p,s)=>fs.writeFileSync(resolve(p),s),delete:p=>fs.unlinkSync(resolve(p)),
  list:p=>fs.readdirSync(p).map(filename=>({filename})),handle:p=>({readToEnd:()=>fs.readFileSync(p),close(){}})};
const messages=[],listeners={},props={path:src,duration:6,'time-pos':5,'sub-delay':0};
const stub={get(){},set(){},sync(){},on(){},loadFile(){},setProperty(){},addItem(){},item(){},log(){},warn(){},error:console.error};
const iina={preferences:stub,event:stub,menu:stub,console:stub,standaloneWindow:{...stub,onMessage:(key,f)=>listeners[key]=f,postMessage:(k,d)=>messages.push([k,d])},
  file,core:{status:{url:src},subtitle:{id:1,secondID:0}},
  mpv:{getString:k=>props[k],getNumber:k=>props[k],getNative:()=>[],command:(cmd,[k,v])=>{if(cmd==='set')props[k]=v;else if(cmd==='run' && k==='/bin/bash' && v.startsWith(tmp+'/smart-caption-file-op-'))execFileSync(k,[v]);}},
  utils:{resolvePath:resolve,exec:async(cmd,args)=>{
    if(cmd==="/usr/bin/plutil")return {status:1};
    assert.ok(!args.includes("/usr/bin/curl"));
    const result=require("node:child_process").spawnSync(cmd,args,{encoding:"utf8"});
    if(result.error)throw result.error;
    return result;
  }}};
const context=vm.createContext({iina,require:require('node:module').createRequire(path.resolve("main.js")),setTimeout,clearTimeout,setInterval:(...args)=>setInterval(...args).unref(),clearInterval,rows,cues,query});
const run=s=>vm.runInContext(s,context);
async function test() {
  // IINA creates a new message bridge on loadFile. Earlier handlers are lost.
  iina.standaloneWindow.loadFile=()=>{
    for(const name of Object.keys(listeners))delete listeners[name];
  };
  run(fs.readFileSync("main.js","utf8"));
  for(const name of ["chapter-load","chapter-generate","chapter-cancel","film-folder-pick","reference-check","chat-reasoning-capability"]){
    assert.equal(typeof listeners[name],"function",name+" must be registered after loadFile");
  }
  assert(run("relevantContext(cues,query,60000)").includes("新厂投产"));
  run('readCurrentSubtitle=()=>({cues:rows});const testScope={key:segmentKey(),start:.9,end:2.5,first:0,last:0}');
  const req=run('prepareModelRequest("question","说明",{provider:"omlx",model:"Qwen-VL",segment:testScope})');
  assert(req.body.messages[1].content.includes("[S1] A"));
  assert(!JSON.stringify(req).includes("OUTSIDE"));
  const samples=C.index(["利润增长，营收下降","只有利润","折旧上升","AI model"].map((text,i)=>({text,start:i,end:i+1})));
  assert.deepEqual(C.literal(samples,"利润 and 营收 OR 折旧").map(x=>x.i),[0,2]);
  assert.deepEqual(C.literal(samples,'"ai model"').map(x=>x.i),[3]);
  assert.deepEqual(C.literal(samples,"利率"),[]);
  assert.deepEqual(C.literal(samples,"利润 OR 营收").map(x=>x.i),[0,1]);
  const visited=new Set();
  context.retrieve=async(provider,system,payload)=>{
    const {subtitles,query:q}=JSON.parse(payload);
    assert.equal(q,"利润率降低的原因");
    assert.equal(provider.model,"local");
    const hits=[];
    for(const [id,text] of subtitles){
      visited.add(id);
      if(id===1200){assert(text.includes("折旧"));hits.push({start:id,end:id,score:97});}
      if(id===1)hits.push({start:1,end:2,score:72},{start:2,end:2,score:61});
    }
    hits.push({start:0,end:1,score:100},{start:1,end:99999,score:99});
    return JSON.stringify({hits});
  };
  run('const originalRead=readCurrentSubtitle,originalRequest=requestProviderText;readCurrentSubtitle=()=>({cues});requestProviderText=retrieve;');
  await run('handleSegment({key:segmentKey(),id:"sem",action:"retrieve",provider:"omlx",model:"local",query:"利润率降低的原因"})');
  const ranked=messages.at(-1)[1];
  assert(!ranked.error,ranked.error);
  assert.equal(visited.size,1200);
  assert.deepEqual(Array.from(ranked.hits,h=>h.i),[1199,0]);
  assert(messages.filter(m=>m[0]==="segment-search-progress").length>1);
  run('readCurrentSubtitle=originalRead;requestProviderText=originalRequest;const savedExtension=extensionTask;let extPayload;extensionTask=async p=>{extPayload=p;return {answer:"观点[S1]",sources:[]}}');
  listeners.request({provider:"omlx",model:"local",question:"说明",clientId:"ext191",segment:run('testScope'),extensions:{mcp:{},skills:["test"],search:""}});
  await new Promise(resolve=>setImmediate(resolve));
  assert(run('extPayload.selected.skills[0]==="test" && extPayload.prepared.body.messages[1].content.includes("[S1] A")'));
  assert(messages.at(-1)[1].response.answer.includes("00:00.900"));
  run("extensionTask=savedExtension");
  console.log("PASS literal AND/OR, multi-batch AI input, ranking, invalid hits, overlaps, scoped extension and citations");
  props['sub-delay']=.4;
  assert.throws(()=>run("validateSegment(testScope)"),/重新选择/);
  props['sub-delay']=0;
  run("beginSegmentLoop(testScope);endSegmentLoop()");
  assert.equal(props["ab-loop-b"],"no");
  for (const file of fs.readdirSync("ui").filter(f=>f.endsWith('.js'))) new vm.Script(fs.readFileSync('ui/'+file,'utf8'));
  for (const script of fs.readFileSync("ui/window.html","utf8").matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(script[1]);
  console.log("PASS search, range, references, player initialization, scoped request, loop restoration, UI syntax");
  if(process.argv.includes("--media")){
    const ff=process.env.FFMPEG||execFileSync("/usr/bin/which",["ffmpeg"],{encoding:"utf8"}).trim();
    context.ff=ff;
    run("mergeTool=name=>name==='ffmpeg'?ff:ff.replace(/ffmpeg$/, 'ffprobe')");
    execFileSync(ff,['-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=25:duration=6','-f','lavfi','-i','sine=frequency=500:sample_rate=48000:duration=6','-c:v','libx264','-g','125','-sc_threshold','0','-c:a','aac',src]);
    await run('handleSegment({id:"frames-test",key:segmentKey(),scope:testScope,count:4,action:"frames"})');
    const response=messages.at(-1)[1];
    assert(!response.error,response.error);
    assert(response.images?.length>0 && response.images.every(im=>im.preview.startsWith("data:image/jpeg;base64,")));
    context.token=response.images[0].token;
    const vision=run('prepareModelRequest("question","画面",{provider:"omlx",model:"Qwen-VL",segment:testScope,imageTokens:[token]})');
    assert(vision.refs.F1 && vision.refs.S1);
    assert(!JSON.stringify(vision.body).includes('OUTSIDE'));
    console.log("PASS actual media bridge and model payload");
    run('const splitScope={key:segmentKey(),...segments.selected(rows,new Set([0,2]))}');
    await run('handleSegment({id:"v",key:segmentKey(),scope:splitScope,action:"video"})');
    const reply=messages.at(-1)[1];
    assert(!reply.error,reply.error);
    assert.equal(reply.video.strip.length,4);
    assert.equal(reply.video.length.toFixed(2),"2.74");
    context.v=reply.video.token;
    await run('handleSegment({id:"p",action:"preview",key:segmentKey(),token:v})');
    const preview=messages.at(-1)[1].src;
    assert(preview.startsWith("data:video/mp4;base64,"));
    const movie=path.join(tmp,"preview.mp4");
    fs.writeFileSync(movie,Buffer.from(preview.split(',')[1],"base64"));
    const actual=JSON.parse(execFileSync(ff.replace(/ffmpeg$/,"ffprobe"),['-v','error','-of','json','-show_streams',movie]));
    assert.deepEqual(actual.streams.map(stream=>stream.codec_type),["video"]);
    for(const stream of actual.streams)assert(Math.abs(Number(stream.duration)-2.74)<.13,stream.duration);
    assert.throws(()=>run('prepareModelRequest("question","说明",{provider:"omlx",model:"Qwen-VL",videoToken:v})'),/不支持视频输入/);
    const mixed=run('scopedRequest({id:"openrouter",model:"gemini"},"说明",{videoToken:v,segment:splitScope},[])');
    assert.equal(mixed.body.messages[1].content.at(-1).video_url.url,preview);
    assert(!mixed.body.messages[1].content[0].text.includes("[S2] B"));
    assert(mixed.body.messages[1].content[0].text.includes("[S2] OUTSIDE"));
    const native=run('scopedRequest({id:"gemini",protocol:"gemini",endpoint:"https://example.invalid",model:"gemini-2.5-pro"},"说明",{videoToken:v},[])');
    assert.equal(native.body.contents[0].parts[1].inlineData.mimeType,"video/mp4");
    assert.equal(native.body.contents[0].parts[1].inlineData.data,preview.split(",")[1]);
    await run('handleSegment({id:"c",action:"convert",key:segmentKey(),token:v,count:7})');
    const conv=messages.at(-1)[1];
    assert(!conv.error,conv.error);
    assert.equal(conv.images.length,7);
    context.tokens=conv.images.map(i=>i.token);
    assert(run('tokens.every(t=>{const time=chatImageAttachments[t].videoTime;return time<2.5||time>=4.76})'));
    assert.throws(()=>run('prepareModelRequest("question","说明",{provider:"omlx",model:"llava",imageTokens:tokens})'),/不支持多图/);
    assert.throws(()=>run('prepareModelRequest("question","说明",{provider:"omlx",model:"text-only",imageTokens:tokens})'),/不支持图片/);
    assert.equal(run('prepareModelRequest("question","说明",{provider:"omlx",model:"Qwen-VL",imageTokens:tokens,segment:splitScope}).body.messages[1].content.length'),8);
    await run('handleSegment({id:"export-split",action:"export",key:segmentKey(),scope:splitScope,start:.9,end:5.9,audio:1,subtitle:true})');
    const exported=messages.at(-1)[1];
    assert(!exported.error,exported.error);
    const combined=file.read(exported.value[1]);
    assert(combined.includes("00:00:01,600 --> 00:00:02,740"),combined);
    assert(!combined.includes("\nB\n"));
    assert(run('chatMediaCaps({provider:"openrouter",model:"~google/gemini-hydrogen-latest"}).video'));
    run('openRouterReasoningCatalog.set("sample/alias",{architecture:{input_modalities:["text","image"]}})');
    assert(!run('chatMediaCaps({provider:"openrouter",model:"sample/alias"}).video'));
    assert(run('chatMediaCaps({provider:"openrouter",model:"sample/alias"}).image'));
    console.log("PASS non-contiguous video and subtitles, preview, 7-frame conversion, capabilities, OpenRouter/Gemini payloads");
    const media=require('../helpers/segment-media.js').create({file,exec:async(j,name,args)=>{
      const r=require('node:child_process').spawnSync(ff.replace(/ffmpeg$/,name),args,{encoding:'utf8'});
      assert.equal(r.status,0,r.stderr);return r;
    },check:()=>{},run:iina.utils.exec,media:()=>src,tmp:()=>tmp,probeTime:()=>6,tracks:()=>[],
      remove:p=>fs.unlinkSync(p),join:path.join,resolve:(dir,item)=>path.join(dir,item.filename),base:p=>p.slice(0,-4),
      directory:path.dirname,slices:(_,a,b)=>C.slice(rows,a,b,true),srt:cs=>context.srtText(cs,[],"standalone"),
      readFrame:f=>{assert(fs.statSync(f.path).size);return f.time;}});
    const range={start:1.24,end:4.76};
    const frames=await media.run({},range,{action:'frames',count:4});
    console.log("frames",frames);
    assert(frames.length>1 && frames.length<=4 && frames.every(t=>t>=1.24 && t<4.76));
    const data={action:"export",...range,subtitle:true,audio:1};
    const [mp4,srt]=await media.run({},range,data);
    const [copy]=await media.run({},range,data);
    assert.notEqual(mp4,copy);
    assert(file.read(srt).includes("00:00:02,460 --> 00:00:03,520"));
    assert(!file.read(srt).includes("OUTSIDE"));
    const check=JSON.parse(execFileSync(ff.replace(/ffmpeg$/,"ffprobe"),['-v','error','-of','json','-show_streams',mp4]));
    assert.equal(check.streams.length,2);
    for(const stream of check.streams)assert(Math.abs(Number(stream.duration)-3.52)<=.04);
    assert(!fs.readdirSync(tmp).some(s=>s.startsWith('.smart-caption')));
    console.log("PASS FFmpeg frames, clip, audio, SRT, conflict handling and cleanup");
    src=path.join(tmp,"silent.mp4");
    execFileSync(ff,["-v","error","-f","lavfi","-i","color=black:s=160x90:r=25:d=6","-c:v","libx264",src]);
    const still=await media.run({},range,{action:"frames",count:8});
    assert.equal(still.length,1);
    const [silent]=await media.run({},range,{...data,audio:-1,subtitle:false});
    assert(file.exists(silent));
    const original=src;
    src=path.join(tmp,"variable.mkv");
    execFileSync(ff,["-v","error","-i",original,"-f","lavfi","-i","sine=frequency=500:duration=6",
      "-f","lavfi","-i","sine=frequency=700:duration=6","-map","0:v","-map","1:a","-map","2:a",
      "-vf","select='lt(t,3)+not(mod(n,2))'","-fps_mode","vfr","-c:v","libx264","-c:a","aac",src]);
    const probe=await media.run({},range,{action:"probe"});
    assert.equal(probe.selected,-1);assert.equal(probe.audio.length,2);
    const [vfr]=await media.run({},range,{...data,audio:2,subtitle:false});
    assert(file.exists(vfr));
    await assert.rejects(media.run({},range,{...data,audio:3}),/音轨/);
    await assert.rejects(media.run({},{start:0,end:125},{action:"frames"}),/120/);
    assert(!fs.readdirSync(tmp).some(s=>s.startsWith(".smart-caption")));
    console.log("PASS static frame deduplication, silent export, VFR, multiple audio streams, range limits and error cleanup");
  }
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
