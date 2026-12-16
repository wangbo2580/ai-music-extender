'use client';
import {useState,useRef,useMemo,useEffect} from 'react';
import {Dropzone,ToolFrame,PrimaryAction} from '@/components/Layout';
import {compose,wave,type Song} from '@/lib/composer';
import type {uiStringsFor} from '@/lib/ui-strings';
type Text=ReturnType<typeof uiStringsFor>;
type Source={song:Song;name:string;url:string;duration:number};
type Take={song:Song;url:string};
const fmt=(v:number)=>Number(v.toFixed(2))+' s';
function Waveform({song,point,take,time}:{song:Song;point:number;take?:Take;time:number}){
 const bars=useMemo(()=>{
 const a=song.channels[0], b=take?.song.channels[0], cut=Math.round(point*song.rate), n=b?cut+b.length:a.length;
 const levels=Array.from({length:184},(_,i)=>{let peak=0;for(let j=Math.floor(i*n/184);j<(i+1)*n/184;j+=Math.max(1,Math.floor(n/184/320)))peak=Math.max(peak,Math.abs(b&&j>=cut?b[j-cut]:a[j]||0));return peak});
 const scale=118/Math.max(.01,...levels);return {levels,scale,n,x:920*cut/n};
 },[song,take,point]);
 return <svg className="wave" aria-hidden="true" viewBox="0 0 920 128" preserveAspectRatio="none">{bars.levels.map((p,i)=>{const h=Math.max(4,p*bars.scale);return <rect key={i} x={5*i} y={64-h/2} width={3.6} height={h} rx={1.8} fill={5*i<bars.x?'#450d29':take?'#ad114e':'#a67b8d'}/>})}<path d={`M${bars.x} 0v128`} stroke="#30091e" strokeWidth="4"/>{time>0&&<path d={`M${920*time*song.rate/bars.n} 0v128`} stroke="white" strokeWidth="5"/>}</svg>
}
export default function Editor({t}:{t:Text}){
 const file=useRef<HTMLInputElement>(null), audio=useRef<HTMLAudioElement>(null), job=useRef(0), variation=useRef(0);
 const [over,drag]=useState(false),[source,setSource]=useState<Source>(),[take,setTake]=useState<Take>(),[point,setPoint]=useState(0),[length,setLength]=useState('8'),[direction,setDirection]=useState('match'),[error,fail]=useState<''|'bad'|'quiet'|'invalid'|'fail'|'playback'>(''),[progress,mark]=useState(0),[reading,read]=useState(false),[playing,play]=useState(false),[time,seek]=useState(0);
 useEffect(()=>()=>{if(source) URL.revokeObjectURL(source.url)},[source]);
 useEffect(()=>()=>{if(take) URL.revokeObjectURL(take.url)},[take]);
 const busy=progress>0, duration=take?point+Number(length):source?.duration||0;
 function reset(){audio.current?.pause();play(false);seek(0);fail('');setTake(undefined);mark(0);job.current++}
 async function load(f?:File){if(!f||busy)return; reset();const id=job.current;setSource(undefined);read(true);
 try{if(!/\.(mp3|wav)$/i.test(f.name))throw Error();const context=new OfflineAudioContext(2,1,44100);const decoded=await context.decodeAudioData(await f.arrayBuffer()); if(id!==job.current)return;
 const song={rate:decoded.sampleRate,channels:Array.from({length:Math.min(2,decoded.numberOfChannels)},(_,i)=>decoded.getChannelData(i))};setPoint(decoded.duration);setSource({name:f.name,duration:decoded.duration,song,url:URL.createObjectURL(f)});variation.current=0;
 }catch{if(id===job.current)fail('bad')}finally{if(id===job.current)read(false)}}
 async function start(){if(busy||reading)return;if(!source){file.current?.click();return}if(!(Number(length)>=1&&Number(length)<=15)){fail('invalid');return}reset();const id=job.current;mark(1);
 const update=(p:number)=>{if(job.current!==id)throw Error('cancel');mark(Math.max(1,p))};
 try{await new Promise(r=>setTimeout(r,50));const result=await compose(source.song,point,Number(length),direction,variation.current++,update);const song=result.tail;const blob=await wave(source.song,point,song,update);if(id!==job.current)return;setTake({song,url:URL.createObjectURL(blob.full)});seek(Math.max(0,point-3));mark(0)}catch(e){if(id===job.current){fail(e instanceof Error&&e.message==='silent'?'quiet':'fail');mark(0)}}}
 async function toggle(){const a=audio.current;if(!a)return;if(!a.paused){a.pause();return}try{fail('');a.currentTime=time>=duration-.01?(take?Math.max(0,point-3):0):time;await a.play()}catch{fail('playback')}}
 const stage=progress<30?t.analyze:progress<86?t.composing:t.writing;
 const change=()=>file.current?.click();
 return <div data-capability="extend" data-operation="extend" data-state={busy?'working':error?'error':take?'success':source?'ready':'empty'} data-error={error||undefined} data-tool-id="extend">
 <ToolFrame id="extend" label={t.start} state={busy?'working':error?'error':take?'success':'idle'} error={error||undefined} input={<div className="studio">
 <input ref={file} type="file" data-tool-input="source" aria-label={t.choose} hidden accept="audio/wav,audio/mpeg,.wav,.mp3" onChange={e=>{void load(e.target.files?.[0]);e.target.value=''}}/>
 {!source?<div onDragOver={e=>{e.preventDefault();drag(true)}} onDragLeave={()=>drag(false)} onDrop={e=>{e.preventDefault();drag(false);void load(e.dataTransfer.files[0])}} onClick={change}><Dropzone className="empty" over={over}><svg width="80" height="64" viewBox="0 0 80 64" stroke="#450d29" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true"><path d="M8 30v12m10-22v24m10-16v8M40 42V6L29 17M40 6l11 11M10 52v5h60v-5"/><path stroke="#ad114e" d="M52 28v8m10-16v24m10-14v12"/></svg><strong className="text-heading">{t.drop}</strong><button type="button" data-primary-upload="" disabled={reading} onClick={e=>{e.stopPropagation();change()}}>{reading?t.reading:t.choose}</button></Dropzone></div>:<div className="loaded studio">
 <div className="ss-repel"><b>{source.name}</b><button className="link" disabled={busy} onClick={change}>{t.change}</button></div>
 <Waveform song={source.song} point={point} take={take} time={time}/>
 <audio ref={audio} src={take?.url||source.url} onPlay={()=>play(true)} onPause={()=>play(false)} onTimeUpdate={e=>{if(!e.currentTarget.paused)seek(e.currentTarget.currentTime)}} onEnded={()=>{play(false);seek(take?Math.max(0,point-3):0)}}/>
 {!busy&&<><div className="ss-repel"><button className="ss-secondary" data-playing={playing} onClick={toggle}>{playing?t.pause:take?time===Math.max(0,point-3)?t.preview:t.resume:t.play}</button><output>{fmt(time)} / {fmt(duration)}</output></div>
 <input type="range" min={0} max={duration} step="any" aria-label={t.seek} value={time} onChange={e=>{const v=Number(e.target.value);seek(v);if(audio.current)audio.current.currentTime=v}}/>
 {take?<div data-tool-output="" className="studio"><div className="ss-repel"><span>{t.original} {fmt(point)}</span><strong>{t.extension} +{fmt(Number(length))}</strong></div><a className="ss-primary" href={take.url} download={source.name.replace(/\.[^.]+$/,'')+'-extended.wav'}>{t.full}</a><button className="link" onClick={reset}>{t.edit}</button></div>:<><label className="ss-repel" htmlFor="point">{t.point}<output>{fmt(point)}</output></label><input id="point" data-tool-input="point" type="range" min={Math.min(.1,source.duration)} max={source.duration} step="any" value={point} onChange={e=>{fail('');setPoint(Number(e.target.value))}}/><label className="ss-repel">{t.length}<input data-tool-input="length" type="number" min={1} max={15} step="any" value={length} onChange={e=>{setLength(e.target.value);fail('')}}/></label><details><summary>{t.options}</summary><label className="ss-repel">{t.direction}<select data-tool-input="direction" value={direction} onChange={e=>setDirection(e.target.value)}><option value="match">{t.match}</option><option value="resolve">{t.resolve}</option><option value="build">{t.build}</option></select></label></details></>}
 </>}
 </div>}
 {error&&<p role="alert">{t[error]}</p>}
 {busy&&<><div className="ss-repel" role="status">{stage} {progress}%<button className="link" onClick={reset}>{t.cancel}</button></div><progress aria-label={stage} max={100} value={progress}/></>}
 {!take&&<PrimaryAction data-tool-run="" aria-disabled={!source||busy} onClick={start}>{busy?t.work:source?t.start:t.add}</PrimaryAction>}
 </div>}/></div>
}
