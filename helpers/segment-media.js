// Decode independently of mpv. All media paths and stream indexes come from the host.
function create(host) {
  const {exec, file, check, remove, join, base, directory, probeTime, readFrame, slices, srt, tracks} = host;
  async function probe(job) {
    const r = await exec(job,"ffprobe",["-v","error","-show_streams","-show_format","-of","json",job.path]);
    check(job);
    const {streams,format}=JSON.parse(r.stdout);
    const active=job.source?[]:tracks();
    function selected(type) {
      const track=active.find(t=>t.type===type && t.selected && !t.external);
      return track && Number.isInteger(track["ff-index"]) ? track["ff-index"] : -1;
    }
    const videos=streams.filter(v=>v.codec_type==="video" && !v.disposition?.attached_pic);
    const video=videos.find(v=>v.index===selected("video")) || videos[0];
    if (!video && !job.audioOnly) throw Error("当前文件没有可用的视频轨。");
    const audio=streams.filter(a=>a.codec_type==="audio").map(a=>({
      index:a.index, title:[a.tags?.language,a.tags?.title,a.codec_name].filter(Boolean).join(" · ")
    }));
    const current=audio.find(a=>a.index===selected("audio"));
    if(job.audioOnly && !audio.length)throw Error("当前文件没有可用音轨。");
    return {video:video?.index,audio,selected:current?current.index:audio.length===1?audio[0].index:-1,
      duration:Number(format.duration)||(job.source?0:probeTime("duration"))};
  }

  async function frames(job, scope, count) {
    const duration=scope.end-scope.start;
    if (duration>120.001) throw Error("一次最多分析120秒，请缩短选区。");
    const {video}=await probe(job);
    const step=Math.max(0.04,duration/(count*2));
    const limit=count*4+2;
    const pattern=join(job.temp,"frame-%02d.jpg");
    // Preserve decoded timestamps. The gap bound also caps the number of scene candidates.
    const filter=["select='isnan(prev_selected_t)+gte(t-prev_selected_t,"+step+")+gt(scene,0.18)*gte(t-prev_selected_t,"+(step/2)+")'",
      "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      "mpdecimate","showinfo"].join(",");
    const r=await exec(job,"ffmpeg",["-nostdin","-hide_banner","-nostats","-ss",String(scope.start),"-t",String(duration),"-i",job.path,
      "-map","0:"+video,"-an","-sn","-vf",filter,"-fps_mode","vfr",
      "-frames:v",String(limit),"-q:v","3",pattern]);
    check(job);
    const entries=[];
    const re=/\bn:\s*(\d+)\s+pts:\s*-?\d+\s+pts_time:\s*([+\d.e-]+)/g;
    let match;
    while ((match=re.exec(r.stderr||""))) {
      const time=scope.start+Number(match[2]);
      const path=join(job.temp,"frame-"+String(Number(match[1])+1).padStart(2,"0")+".jpg");
      if (time>=scope.start && time<scope.end && file.exists(path)) entries.push({time,path});
    }
    if (!entries.length) throw Error("未提取到区间内的画面，请调整起止时间。");
    const n=Math.min(count,entries.length), images=[];
    for (let i=0;i<n;i++) {
      const frame=entries[Math.round(i*(entries.length-1)/Math.max(1,n-1))];
      images.push(readFrame(frame,scope,job.path));
    }
    return images;
  }

  // Encode each selected span independently to avoid decoding the intervening video.
  async function encode(job,ranges,video,stream,compact) {
    const part=join(job.temp,"clip.mp4"),names=[];
    for(const {start,end} of ranges) {
      check(job);
      const name="part"+names.length+".mp4";
      const filter=compact?"scale='min(960,iw)':'min(960,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,fps=15:round=up":"pad=ceil(iw/2)*2:ceil(ih/2)*2";
      const args=["-nostdin","-v","error","-ss",String(start),"-i",job.path,"-t",String(end-start),
        "-map","0:"+video,"-vf",filter,"-c:v","libx264","-preset","veryfast","-crf",compact?"25":"18","-pix_fmt","yuv420p"];
      if(compact)args.push("-maxrate","680k","-bufsize","1200k","-map_metadata","-1");
      if(stream)args.push("-map","0:"+stream.index,"-c:a","aac","-b:a",compact?"64k":"192k");
      else args.push("-an");
      await exec(job,"ffmpeg",args.concat(["-movflags","+faststart",ranges.length===1?part:join(job.temp,name)]));
      names.push("file "+name+"\nduration "+(end-start));
    }
    if(names.length>1) {
      const list=join(job.temp,"parts.txt");
      file.write(list,names.join("\n")+"\n");
      await exec(job,"ffmpeg",["-v","error","-nostdin","-f","concat","-safe","1","-i",list,"-c","copy","-movflags","+faststart",part]);
    }
    return part;
  }

  async function sample(job,scope,path,count,thumb) {
    if(!Number.isInteger(count)||count<1||count>24)throw Error("请输入1至24之间的整数。");
    const spans=scope.ranges||[scope],duration=spans.reduce((n,r)=>n+r.end-r.start,0);
    const filter="tpad=stop_mode=clone:stop_duration=0.25,fps="+(count/duration).toFixed(8)+":round=near:start_time=0"+(thumb?",scale=144:108:force_original_aspect_ratio=increase,crop=144:108":"");
    await exec(job,"ffmpeg",["-nostdin","-v","error","-i",path,"-an","-vf",filter,"-frames:v",String(count),"-q:v",thumb?"5":"2",join(job.temp,"sample-%02d.jpg")]);
    const result=[];
    for(let i=0;i<count;i++) {
      let offset=(i+.5)*duration/count,time=scope.start;
      for(const r of spans) {
        if(offset<r.end-r.start){time=r.start+offset;break;}
        offset-=r.end-r.start;
      }
      const frame=join(job.temp,"sample-"+String(i+1).padStart(2,"0")+".jpg");
      if(!file.exists(frame))throw Error("片段画面不足，请减少切分数量。");
      const item=readFrame({time,path:frame},scope,job.path);
      result.push(thumb?"data:image/jpeg;base64,"+item.base64:item);
    }
    return result;
  }

  async function videoReference(job,scope) {
    const spans=scope.ranges||[scope], length=spans.reduce((n,r)=>n+r.end-r.start,0);
    if(length>120.001)throw Error("单次视频引用最多120秒，请缩短片段。");
    const info=await probe(job);
    if(scope.end>info.duration+.01)throw Error("所选时间超出了视频时长。");
    // Chat never sends the soundtrack implicitly. Audio has its own reference.
    const path=await encode(job,spans,info.video,null,true);
    const strip=await sample(job,scope,path,4,true);
    const r=await host.run("/usr/bin/base64",["-i",path]);
    check(job);
    const base64=(r.stdout||"").replace(/\s/g,"");
    if(r.status!==0 || !base64)throw Error("无法读取视频片段。");
    if(base64.length>16*1024*1024)throw Error("视频超过12 MB，请缩短片段。");
    return {base64,strip,length};
  }
  // Seek directly to each thumbnail. A full-length movie must not be decoded end to end.
  async function timeline(job,scope) {
    const info=await probe(job);
    const end=Math.min(info.duration,scope.end),span=end-scope.start;
    if(!(span>0))throw Error("时间范围超出媒体长度。");
    if(info.video==null){
      const path=join(job.temp,"wave.png");
      await exec(job,"ffmpeg",["-nostdin","-v","error","-ss",String(scope.start),"-t",String(span),"-i",job.path,
        "-filter_complex","[0:a:0]aresample=1000,showwavespic=s=960x100:colors=0x92c8ff:split_channels=0","-frames:v","1",path]);
      return ["data:image/png;base64,"+readFrame({path,time:scope.start},scope,job.path).base64];
    }
    const frames=[];
    for(let i=0;i<12;i++){
      check(job);
      const time=scope.start+span*(i+.5)/12;
      const path=join(job.temp,"tile-"+i+".jpg");
      await exec(job,"ffmpeg",["-nostdin","-v","error","-ss",String(time),"-i",job.path,
        "-map","0:"+info.video,"-an","-sn","-vf","scale=104:116:force_original_aspect_ratio=increase,crop=104:116",
        "-frames:v","1","-q:v","6",path]);
      if(file.exists(path))frames.push("data:image/jpeg;base64,"+readFrame({path,time},scope,job.path).base64);
      else if(frames.length)frames.push(frames[frames.length-1]);
    }
    if(!frames.length)throw Error("无法生成缩略图，仍可直接输入时间。");
    return frames;
  }

  async function audioReference(job,scope){
    const length=scope.end-scope.start;
    if(!(length>0 && length<=120.001))throw Error("单次音频引用最多120秒。");
    const info=await probe(job);
    const stream=info.audio.find(a=>a.index===info.selected)||info.audio[0];
    if(!stream)throw Error("当前文件没有可用音轨。");
    if(scope.end>info.duration+.01)throw Error("音频范围超出了媒体时长。");
    const path=join(job.temp,"audio.wav");
    await exec(job,"ffmpeg",["-nostdin","-v","error","-ss",String(scope.start),"-i",job.path,
      "-t",String(length),"-map","0:"+stream.index,"-vn","-sn","-ac","1","-ar","16000",
      "-map_metadata","-1","-c:a","pcm_s16le",path]);
    const r=await host.run("/usr/bin/base64",["-i",path]);
    check(job);
    const base64=String(r.stdout||"").replace(/\s/g,"");
    if(r.status!==0 || base64.length<128)throw Error("未读到音频，请调整起止时间。");
    return {base64,length};
  }

  async function exportClip(job,scope,data) {
    const info=await probe(job);
    const start=Number(data.start),end=Number(data.end);
    const spans=scope.ranges?.length>1?scope.ranges:[{start,end}];
    if(spans.some(r=>!(r.start>=0 && r.end>r.start && r.end<=info.duration+.001)))throw Error("请检查片段起止时间。");
    const stream=data.audio===undefined
      ? info.audio.find(a=>a.index===info.selected)||info.audio[0]
      : info.audio.find(a=>a.index===data.audio);
    if(data.audio!==undefined && data.audio!==-1 && !stream)throw Error("请选择有效的音轨。");
    const published=[];
    try {
      const groups=data.stitch===false?spans.map(r=>[r]):[spans];
      for(const group of groups){
        check(job);
        const files=[".mp4"];
        if(data.subtitle){
          let offset=0;
          const cues=[];
          for(const r of group){
            for(const c of slices(scope,r.start,r.end))cues.push({...c,start:c.start+offset,end:c.end+offset});
            offset+=r.end-r.start;
          }
          if(!cues.length)throw Error("所选区间没有字幕，请调整时间或关闭字幕导出。");
          file.write(join(job.temp,"clip.srt"),srt(cues));
          files.push(".srt");
        }
        const part=await encode(job,group,info.video,stream,false);
        check(job);
        const result=await exec(job,"ffprobe",["-v","error","-show_entries","format=duration","-of","json",part]);
        if(!(Number(JSON.parse(result.stdout).format.duration)>0))throw Error("导出文件无有效时长。");
        const stem=base(job.path)+".clip-"+Math.round(group[0].start*1000)+"-"+Math.round(group[group.length-1].end*1000);
        let dest=stem, seq=0;
        while([".mp4",".srt"].some(ext=>file.exists(dest+ext)))dest=stem+"-"+(++seq);
        for(const ext of files){
          check(job);
          const from=join(job.temp,"clip"+ext), to=dest+ext;
          const r=await host.run("/bin/mv",["-n",from,to]);
          if(r.status!==0 || file.exists(from) || !file.exists(to))throw Error("发布失败，目标文件可能已存在。");
          published.push(to);
          check(job);
        }
      }
      return published;
    }catch(error){
      for(const path of published)await remove(path);
      throw error;
    }
  }

  async function run(job,scope,data) {
    job.path=job.source||host.media();
    job.audioOnly=data.kind==="audio" || data.action==="audio";
    if(data.action==="probe") return probe(job);
    const root=data.action==="export"?directory(job.path):host.tmp();
    const r=await host.run("/usr/bin/mktemp",["-d",join(root,".smart-caption-clip-XXXXXXXX")]);
    if (r.status!==0) throw Error("无法建立临时目录，请检查写入权限。");
    job.temp=r.stdout.trimEnd();
    try {
      check(job);
      if(data.action==="timeline")return await timeline(job,scope);
      if(data.action==="audio")return await audioReference(job,scope);
      if(data.action==="video")return await videoReference(job,scope);
      if(data.action==="convert"){
        const clip=join(job.temp,"clip.mp4");
        await host.writeClip(clip,job.clip);
        check(job);
        return await sample(job,scope,clip,data.count,false);
      }
      if (data.action==="frames") return await frames(job,scope,data.count===8?8:4);
      return await exportClip(job,scope,data);
    } finally {
      for(const item of file.list(job.temp,{includeSubDir:false})) {
        if(!item.isDir) await remove(host.resolve(job.temp,item));
      }
      await host.run("/bin/rmdir",[job.temp]);
    }
  }
  return {run};
}
module.exports={create};
