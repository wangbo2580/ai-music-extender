'use client';
import {useState,useRef,useMemo,useEffect} from 'react';
import {Dropzone,ToolFrame,PrimaryAction} from '@/components/Layout';
import {compose,insert,wave,type Song} from '@/lib/composer';
import {siteTrack} from '@/lib/site-track';
import {allowanceCopy,pricingContract} from '@/lib/ui-strings';
import CheckoutLink from './CheckoutLink';

import type {UiStrings} from '@/lib/ui-strings';
type Source={sample:boolean;song:Song;name:string;duration:number};
type Take={song:Song;url:string;part:string};
const fmt=(v:number)=>Number(v.toFixed(3))+' s';
function Waveform({song,point,take,time,keep}:{song:Song;point:number;take?:Take;time:number;keep:boolean}){
 const bars=useMemo(()=>{
 const a=song.channels[0],b=take?.song.channels[0],cut=Math.max(0,Math.min(a.length,Math.round(point*song.rate))),n=b?(keep?a.length:cut)+b.length:a.length;
 const levels=Array.from({length:230},(_,i)=>{let peak=0;for(let j=Math.floor(i*n/230);j<(i+1)*n/230;j+=Math.max(1,Math.floor(n/230/320))){const v=!b||j<cut?a[j]:j<cut+b.length?b[j-cut]:a[j-b.length];peak=Math.max(peak,Math.abs(v||0))}return peak});
 return {levels,scale:110/Math.max(.01,...levels),n,x:920*cut/n,end:920*(cut+(b?.length||0))/n};
 },[song,take,point,keep]);
 return <svg className="wave" aria-hidden="true" viewBox="0 0 920 128" preserveAspectRatio="none">{take&&<rect x={bars.x} width={bars.end-bars.x} height={128} fill="#21483e"/>}{bars.levels.map((p,i)=>{const h=Math.max(4,p*bars.scale);return <rect key={i} x={4*i} y={64-h/2} width={2.9} height={h} rx={1.4} fill={4*i<bars.x?'#dae5e2':take&&4*i<bars.end?'#78f1be':keep?'#dae5e2':'#838e8a'}/>})}<path d={`M${bars.x} 0v128`} stroke="#da0055" strokeWidth="4"/>{time>0&&<path d={`M${920*time*song.rate/bars.n} 0v128`} stroke="white" strokeWidth="5"/>}</svg>
}
export default function Editor({t,lang}:{t:UiStrings;lang?:string}){
 const file=useRef<HTMLInputElement>(null),job=useRef(0),variation=useRef(0);
 const [joining,setJoin]=useState(false),[saving,save]=useState(false),[saved,setSaved]=useState(false),[hint,showHint]=useState(false);
 const allowance=allowanceCopy(t,lang||'en');
 const [over,drag]=useState(false),[source,setSource]=useState<Source>(),[takes,setTakes]=useState<Take[]>([]),[index,pick]=useState(0),[startText,setPoint]=useState(''),[total,setTotal]=useState(''),[mode,setMode]=useState('new'),[error,fail]=useState<''|'bad'|'quiet'|'fail'|'playback'|'range'|'longer'|'limit'>(''),[progress,mark]=useState(0),[reading,read]=useState(false),[playing,play]=useState(false),[time,seek]=useState(0);
 const take=takes[index],keep=mode==='insert',point=Number(startText),busy=progress>0,rate=source?.song.rate||44100,cut=Math.round(point*rate),frames=Math.round(Number(total)*rate)-(keep?source?.song.channels[0].length||0:cut),duration=take?Number(total):source?.duration||0;
 const invalid=!startText||point<0||cut>(source?.song.channels[0].length||0)||(!keep&&cut<1)?'range':frames<1?'longer':!keep&&frames>15*rate?'limit':'';
 const contextRef=useRef<AudioContext|null>(null);
 const current=useRef<{node:AudioBufferSourceNode;zero:number;clock:number}|null>(null);
 const cached=useRef<{key:Song;buffer:AudioBuffer}|null>(null);
 useEffect(()=>{cached.current=null},[source,take]);
 useEffect(()=>()=>{halt();void contextRef.current?.close()},[]);
 useEffect(()=>()=>{for(const x of takes){URL.revokeObjectURL(x.url);URL.revokeObjectURL(x.part)}},[takes]);
 useEffect(()=>{const el=file.current;if(!el)return;const onCancel=()=>showHint(true);el.addEventListener('cancel',onCancel);return()=>el.removeEventListener('cancel',onCancel)},[source]);
 function halt(){
   const active=current.current;
   if(!active)return;
   current.current=null;
   cancelAnimationFrame(active.clock);
   active.node.onended=null;
   active.node.stop();active.node.disconnect();
 }
 function stop(){halt();play(false);seek(0)}
 function reset(){stop();fail('');save(false);setSaved(false);setTakes([]);pick(0);mark(0);job.current++}
 async function load(f?:File,sample=false){if((!f&&!sample)||busy||reading)return;reset();const id=job.current;setSource(undefined);read(true);
 try{if(sample)f=new File([await (await fetch('/carefree.wav')).blob()],t.sampleTitle,{type:'audio/wav'});if(!f||!(/\.(mp3|wav)$/i.test(f.name)))throw Error();const context=new OfflineAudioContext(2,1,44100);const bytes=await f.arrayBuffer();
 const decoded=await context.decodeAudioData(bytes);if(id!==job.current)return;
 const song={rate:decoded.sampleRate,channels:Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i))};setPoint(prev=>sample?String(+decoded.duration.toFixed(6)):prev||String(+decoded.duration.toFixed(6)));setTotal(prev=>sample?String(+(decoded.duration+6).toFixed(6)):prev||String(+(decoded.duration+6).toFixed(6)));setSource({sample,name:f.name,duration:decoded.duration,song});variation.current=0;
 }catch{if(id===job.current)fail('bad')}finally{if(id===job.current)read(false)}}
 async function start(){if(busy||reading)return;if(!source){file.current?.click();return}if(invalid){fail(invalid);return}reset();const id=job.current;mark(1);const results:Take[]=[];
 try{await new Promise(r=>setTimeout(r,40));for(let i=0;i<2;i++){
 const update=(p:number)=>{if(job.current!==id)throw Error('cancel');mark(Math.min(99,Math.max(1,Math.floor((100*i+p)/2))))};
 const song=keep?await insert(source.song,cut,frames,i,update):(await compose(source.song,cut,frames/rate,i?'resolve':'match',variation.current++,update)).tail;
 const blob=await wave(source.song,cut,song,update,keep);update(100);

 results.push({song,url:URL.createObjectURL(blob.full),part:URL.createObjectURL(blob.extension)});
 }setTakes(results);mark(0);
 }catch(e){for(const x of results){URL.revokeObjectURL(x.url);URL.revokeObjectURL(x.part)}if(id===job.current){fail(e instanceof Error&&e.message==='silent'?'quiet':'fail');mark(0)}}}
 // Audition the same PCM segments as the WAV writer, without re-decoding
 // temporary media URLs on every take change or seek.
 function previewBuffer(ctx:AudioContext,original:Song){
   const key=take?.song||original;
   if(cached.current?.key===key)return cached.current.buffer;
   const added=take?.song.channels[0].length||0;
   const frames=(take&&!keep?cut:original.channels[0].length)+added;
   const buffer=ctx.createBuffer(key.channels.length,frames,rate);
   original.channels.forEach((channel,i)=>{
     const out=buffer.getChannelData(i);
     if(!take){out.set(channel);return}
     out.set(channel.subarray(0,cut));out.set(take.song.channels[i],cut);
     if(keep)out.set(channel.subarray(cut),cut+added);
   });
   cached.current={key,buffer};return buffer;
 }
 function listen(offset:number,join:boolean){
   if(!source)return;
   halt();
   try{
     const ctx=contextRef.current??=new AudioContext();
     const node=ctx.createBufferSource();
     const resumed=ctx.resume();
     node.buffer=previewBuffer(ctx,source.song);node.connect(ctx.destination);
     const active={node,zero:ctx.currentTime-offset,clock:0};
     current.current=active;
     const tick=()=>{
       if(current.current!==active)return;
       seek(Math.min(duration,ctx.currentTime-active.zero));
       active.clock=requestAnimationFrame(tick);
     };
     node.onended=()=>{if(current.current===active)stop()};
     node.start(0,offset);setJoin(join);fail('');play(true);tick();
     void resumed.catch(()=>{if(current.current===active){stop();fail('playback')}});
   }catch{stop();fail('playback')}
 }
 function exportWav(){
   if(!take||!source||saving)return;
   save(true);
   siteTrack('export',{format:'wav'});
   const a=document.createElement('a');
   a.href=take.url;
   a.download=source.name.replace(/\.[^.]+$/,'')+'-extended.wav';
   document.body.appendChild(a);a.click();a.remove();
   window.setTimeout(()=>{save(false);setSaved(true)},1200);
 }
 function toggle(join=false){
   const active=current.current;
   if(active&&(!join||joining)){
     seek(Math.min(duration,active.node.context.currentTime-active.zero));halt();play(false);return;
   }
   listen(join?Math.max(0,point-3):time>=duration-.01?0:time,join);
 }
 const stage=progress%50>=43?t.writing:progress<14?t.analyze:progress<50?t.first:t.second;
 const change=()=>file.current?.click(),state=busy?'working':error?'error':take?'success':'idle';
 const settings=<><div className="timings"><label>{t.mode}<select disabled={busy} data-tool-input="mode" value={mode} onChange={e=>{setMode(e.target.value);fail('')}}><option value="new">{t.fresh}</option><option value="insert">{t.insert}</option></select></label>
 <label>{t.from}<input disabled={busy} type="number" step="any" data-tool-input="point" value={startText} onChange={e=>{setPoint(e.target.value);fail('')}}/></label>
 <label>{t.total}<input disabled={busy} type="number" step="any" data-tool-input="total" value={total} onChange={e=>{setTotal(e.target.value);fail('')}}/></label></div>
 <p className="on-device"><small>{t.onDevice}</small></p></>;
 return <div data-capability="extend" data-shipsite-manual-tasks="" data-shipsite-sample={source?.sample ? "" : undefined} data-operation="extend" data-state={state} data-error={error||undefined} data-tool-id="extend">
 <ToolFrame id="extend" label={t.generate} state={state} error={error||undefined} input={<div className="studio">
 <input ref={file} id="track-file" type="file" data-tool-input="source" aria-label={t.choose} hidden accept="audio/wav,audio/mpeg,.wav,.mp3" onChange={e=>{void load(e.target.files?.[0]);e.target.value=''}}/>
 {!source?<><div onDragOver={e=>{e.preventDefault();drag(true)}} onDragLeave={()=>drag(false)} onDrop={e=>{e.preventDefault();drag(false);void load(e.dataTransfer.files[0])}} onClick={change}><Dropzone className="empty" over={over}><div className="score w-full max-w-content" aria-hidden="true"><div className="ss-repel"><span>Original</span><span>+ Extension</span></div><svg className="w-full" viewBox="0 0 900 106" preserveAspectRatio="none">{Array.from({length:180},(_,i)=>{const h=5+(48+36*Math.sin(i*.137)**2)*(.24+.76*Math.cos(i*1.21)**2)*(.3+.7*Math.sin(i*.072)**2);return <rect key={i} x={5*i} y={53-h/2} width="3" height={h} rx="1.5" fill={i<120?'#40142b':'#da0055'}/>})}<path d="M599 0v106" stroke="#da0055" strokeDasharray="3 3"/></svg></div><label htmlFor="track-file" onClick={e=>e.stopPropagation()}><strong>{t.drop}</strong></label><div className="pickers"><button type="button" className="ss-primary" aria-controls="track-file" data-primary-upload="" disabled={reading} onClick={e=>{e.stopPropagation();change()}}><Glyph type="upload"/>{reading?t.reading:error?t.another:t.choose}</button><button data-shipsite-example="" className="ss-secondary sample" disabled={reading} onClick={e=>{e.stopPropagation();load(undefined,true)}}><Glyph type="music"/>{t.sample}</button></div></Dropzone></div>
 {hint&&<p role="status"><small>{t.cancelHint} <button type="button" className="link" onClick={()=>showHint(false)}>{t.dismiss}</button></small></p>}
 <p><small>{allowance.line} {allowance.paid} <CheckoutLink href={pricingContract.checkoutPath} plan={pricingContract.entry.id} moment="page" rel="nofollow" marks={{"data-shipsite-checkout":"","data-shipsite-cta":"","data-shipsite-moment":"page","data-shipsite-offer":pricingContract.entry.id,"data-product":pricingContract.entry.id}}>{allowance.link}</CheckoutLink></small></p>
 <details className="setup"><summary>{t.options}</summary>{settings}</details></>:<>
 <div className="ss-repel"><b>{source.sample && "Example · "}{source.name}</b><button className="link" disabled={busy} onClick={()=>{reset();setPoint('');setTotal('');setSource(undefined)}}>{t.clear}</button></div>
 {!take&&settings}
 {!take&&<div className="ss-repel"><span>{keep?t.keep:t.replace}</span>{!invalid&&<strong>{t.added} +{fmt(frames/rate)}</strong>}</div>}
 <div className="studio" data-tool-output={take?'':undefined}>
 {take&&<div className="transport"><button className="ss-secondary" aria-current={index===0} onClick={()=>{stop();pick(0)}}>{t.a}</button><button className="ss-secondary" aria-current={index===1} onClick={()=>{stop();pick(1)}}>{t.b}</button><output>{index?t.b:t.a} {t.selected} ({index?t.a:t.b} {t.available})</output></div>}
 <Waveform song={source.song} point={point} take={take} time={time} keep={keep}/>

 {take&&<div className="ss-repel"><span>{t.original} {fmt(keep?source.duration:point)}</span><strong className="added">{t.added} +{fmt(frames/rate)}</strong></div>}
 {!busy&&<><div className="transport"><button className="ss-secondary" aria-pressed={playing} data-playing={playing} onClick={()=>toggle()}><Glyph type={playing?"pause":"play"}/>{playing?t.pause:take?t.resume:t.play}</button>{take&&<button className="ss-secondary" onClick={()=>toggle(true)}>{joining&&playing?t.pauseJoin:t.join}</button>}<output>{fmt(time)} / {fmt(duration)}</output></div>
 <input type="range" min={0} max={duration} step="any" aria-label={t.seek} value={time} onChange={e=>{const v=Number(e.target.value);seek(v);if(current.current)listen(v,joining)}}/></>}
 {take&&<><div className="save"><button type="button" className="ss-primary" data-shipsite-export="wav" aria-busy={saving||undefined} disabled={!take||saving} onClick={exportWav}><Glyph type="download"/>{saving?t.exporting:t.save}</button><a href={take.part} data-shipsite-export="part" download="added.wav" onClick={()=>siteTrack('export',{format:'wav'})}>{t.section}</a></div>{saved&&!saving&&<p role="status"><small>{t.savedNote}</small></p>}<button className="link" onClick={reset}>{t.edit}</button> <small><a href="/contact/">Share feedback</a> (optional). We won’t publish it without your explicit permission.</small></>}
 </div></>}
 {error&&<p role="alert">{t[error]}</p>}
 {busy&&<><div className="ss-repel" role="status">{stage} {progress}%<button className="link" onClick={reset}>{t.cancel}</button></div><progress aria-label={stage} max={100} value={progress}/></>}
 {source&&!take&&<PrimaryAction data-jtbd-action="" data-tool-primary="" data-tool-run="" aria-disabled={!source||busy||!!invalid} onClick={start}>{busy?t.work:!source?t.add:invalid?t.fix:error?t.retry:t.generate}</PrimaryAction>}
 </div>}/></div>
}

function Glyph({type}:{type:'upload'|'download'|'music'|'play'|'pause'}){
 const paths={upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',download:'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4',music:'M8 17V6l12-3v11M8 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0',play:'M6 3v18l14-9Z',pause:'M8 4v16M16 4v16'};
 return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={paths[type]}/></svg>
}
