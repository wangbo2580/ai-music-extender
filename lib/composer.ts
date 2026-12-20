// Local phrase model. Use the lead-in to the cut, never the discarded tail.
const tau = Math.PI * 2;
const pause = () => new Promise<void>(resolve => setTimeout(resolve, 0));
type Progress = (percent:number) => void;
export type Song = {rate:number; channels:Float32Array[]};
export function inspect(song:Song, end:number) {
  const {rate,channels} = song;
  const n = Math.min(rate * 8, end);
  const mono = new Float32Array(n);
  // Prefer the louder channel for antiphase sources.
  let best = 0;
  for (const channel of channels) {
    let energy=0;
    for(let i=end-n;i<end;i++) energy+=channel[i]**2;
    if(energy>best){mono.set(channel.subarray(end-n,end));best=energy;}
  }
  if (!best) throw new Error('silent');
  const hop=Math.round(rate/100), flux:number[]=[];
  let last=0, total=0, bright=0;
  for(let i=0;i<n;i+=hop){
    let e=0,h=0;
    for(let k=i;k<Math.min(i+hop,n);k++){
      e+=mono[k]**2; h+=(mono[k]-(mono[k-1]||0))**2;
    }
    const power=Math.sqrt(e)+Math.sqrt(h);
    flux.push(Math.max(0,power-last)); last=power; total+=e; bright+=h;
  }
  const sum=flux.reduce((a,b)=>a+b,0), norm=flux.reduce((a,b)=>a+b*b,0);
  // Normalised onset correlation with a half-beat and a two-beat vote.
  function ac(lag:number){
    let score=0;
    for(let k=lag;k<flux.length;k++) score+=flux[k]*flux[k-lag];
    return score/(norm||1);
  }
  let period=50, confidence=0;
  for(let k=33;k<=94;k++){
    const score=(ac(k)+0.25*ac(2*k)+0.2*ac(Math.round(k/2)))*(1-0.004*Math.abs(k-52));
    if(score>confidence){period=k;confidence=score;}
  }
  let phase=0,strongest=-1;
  for(let p=0;p<period;p++){
    let score=0;
    for(let j=flux.length-1-p;j>=0;j-=period)score+=flux[j]+.5*((flux[j-1]||0)+(flux[j+1]||0));
    if(score>strongest){strongest=score;phase=p;}
  }
  const beat=period*hop/rate;
  // Hann-windowed note bank over the last eight beats, folding octaves to chroma.
  const chroma=Array(12).fill(0) as number[], phrase:number[]=[];
  const stride=Math.max(1,Math.floor(rate/5000));
  const width=Math.min(Math.floor(.32*rate/stride),Math.ceil(n/stride));
  const window=new Float32Array(width);
  for(let b=7;b>=0;b--){
    const stop=n-b*period*hop;
    if(stop<=0)continue;
    for(let j=0;j<width;j++)window[j]=(mono[stop-1-j*stride]||0)*(.5-.5*Math.cos(tau*j/width));
    let top=-1, note=0;
    for(let midi=36;midi<=83;midi++){
      const c=2*Math.cos(tau*440*2**((midi-69)/12)*stride/rate);
      let a=0,d=0;
      for(const sample of window){const s=sample+c*a-d;d=a;a=s;}
      const level=Math.sqrt(Math.max(0,a*a+d*d-c*a*d));
      chroma[midi%12]+=level*(1-b*.07);
      if(level>top){top=level;note=midi%12;}
    }
    phrase.push(note);
  }
  let root=0, third=4, high=-1;
  for(let i=0;i<12;i++)for(const t of [3,4]){
    const score=chroma[i]+.78*chroma[(i+t)%12]+.83*chroma[(i+7)%12]+.2*chroma[(i+5)%12]+(phrase.at(-1)===i?.2*chroma[i]:0);
    if(score>high){high=score;root=i;third=t;}
  }
  return {beat, offset:((period-phase)%period)*hop/rate, root, third, phrase,
    uncertain:confidence<.24||n<rate*3, punch:Math.min(1,Math.sqrt(norm*flux.length)/(sum||1)/4),
    brightness:Math.min(.85,Math.sqrt(bright/total)),rms:Math.sqrt(total/n)};
}
export type Analysis=ReturnType<typeof inspect>;
export async function compose(song:Song,end:number,seconds:number,style:string,variation:number,progress:Progress){
  const {rate,channels}=song;
  progress(6); await pause();
  const analysis=inspect(song,end);
  const {beat,offset,root,third,phrase,punch,brightness,rms}=analysis;
  const length=Math.round(seconds*rate), parts=channels.map(()=>new Float32Array(length));
  let seed=(root+variation+1)*87643+Math.round(1000*rms);
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const build=style==='build', resolve=style==='resolve';
  const scale=third===3?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];
  const pitch=(k:number)=>48+root+scale[(k+70)%7]+Math.floor(k/7)*12;
  function add(t:number,duration:number,volume:number,midi:number,kind:'bass'|'keys'|'pad'|'kick'|'snare'|'hat',pan=0){
    const start=Math.round(t*rate), count=Math.round(rate*duration), omega=tau*440*2**((midi-69)/12);
    let previous=0;
    for(let j=0;j<count&&start+j<length;j++){
      const s=j/rate, a=omega*s;
      let v=0;
      if(kind==='kick')v=Math.sin(tau*(50*s+2.8*(1-Math.exp(-45*s))))*Math.exp(-14*s);
      else if(kind==='snare'||kind==='hat'){
        const noise=random()*2-1;
        v=kind==='hat'?(noise-previous)*Math.exp(-52*s):(noise+.32*Math.sin(1150*s))*Math.exp(-23*s); previous=noise;
      }else{
        const pad=kind==='pad';
        const attack=Math.min(1,s/(pad?.085:.008));
        const timbre=Math.sin(a)+brightness*.64*Math.sin(2*a)+.12*Math.sin(3*a);
        v=attack*(pad?.6*timbre+.4*Math.sin(a*1.003):timbre)*Math.exp(-s*(pad?.42:kind==='bass'?1.9:4.4));
      }
      v*=volume*Math.min(1,(count-j)/(rate*.048));
      for(let i=0;i<parts.length;i++)parts[i][start+j]+=v*(parts.length===1?1:1+(i%2?pan:-pan));
    }
  }
  const beats=Math.ceil(seconds/beat);
  const progression=resolve?[0,3,4,0]:build?[0,5,3,4]:[0,3,5,4];
  for(let b=0;b<beats;b++){
    const t=b*beat+offset, frac=t/seconds;
    const cadence=resolve&&beats-b<=3;
    const chord=cadence?0:progression[Math.floor(b/4)%4];
    const strength=build?.65+.8*frac:resolve?1-.45*frac:1;
    if(b%4===0||resolve&&beats-b===3){
      const time=b===0?0:t;
      for(const [i,k] of [0,2,4].entries())add(time,Math.min(4.35*beat,seconds-time),.23*strength,pitch(chord+k),'pad',(i-1)*.25);
    }
    add(t,beat*1.02,.45*strength,pitch(chord-7+(b%4===3&&!cadence?4:0)),'bass');
    const motif=phrase[(b+variation)%phrase.length];
    const step=cadence?0:chord+[0,2,4,7][(motif+variation+b)%4];
    if(!cadence||beats-b===3)add(t,1.6*beat,.36*strength,pitch(step+7),'keys',-.2);
    if(!cadence){
      if(random()<(build?frac:.32))add(t+.5*beat,beat,.24,pitch(step+9),'keys',.24);
      add(t,.33,punch*strength*(b%2?.45:.84),0,b%2?'snare':'kick');
      add(t+.5*beat,.1,.21*punch*strength,0,'hat',.35);
      if(build&&frac>.48)add(t+.75*beat,.09,.14*punch,0,'hat',-.32);
    }
    if(b%4===0)progress(20+Math.floor(60*b/beats));
    await pause();
  }
  let energy=0;
  for(const part of parts)for(const s of part)energy+=s*s;
  const gain=Math.min(.26,rms)*Math.sqrt(length*parts.length/Math.max(1e-12,energy));
  for(const [i,part] of parts.entries()){
    const last=channels[i][end-1];
    for(let j=0;j<length;j++){
      const envelope=Math.min(1,(length-1-j)/(rate*(resolve?.65:.14)));
      const transition=Math.exp(-j/(rate*.003));
      part[j]=(transition*last+(1-transition)*.97*Math.tanh(part[j]*gain/.97))*envelope;
    }
  }
  progress(86);await pause();
  return {analysis,tail:{rate,channels:parts}};
}
// Interleave in blocks so even long stereo exports yield to transport and cancel.
export async function wave(prefix:Song,end:number,tail:Song,progress:Progress,keepSuffix=false){
  const {rate,channels}=tail, count=channels.length, width=4*count;
  const header=new ArrayBuffer(44), view=new DataView(header);
  const text=(i:number,s:string)=>Array.from(s).forEach((c,j)=>view.setUint8(i+j,c.charCodeAt(0)));
  function fileHead(frames:number){
    text(0,'RIFF'); view.setUint32(4,36+frames*width,true);text(8,'WAVEfmt ');
    view.setUint32(16,16,true);view.setUint16(20,3,true);view.setUint16(22,count,true);
    view.setUint32(24,rate,true);view.setUint32(28,rate*width,true);view.setUint16(32,width,true);view.setUint16(34,32,true);
    text(36,'data');view.setUint32(40,frames*width,true); return header.slice(0);
  }
  const chunks:Blob[]=[];
  const suffix=keepSuffix?prefix.channels[0].length-end:0;
  for(const [song,frames,offset] of [[prefix,end,0],[tail,channels[0].length,0],[prefix,suffix,end]] as const){
    const blocks:Blob[]=[];
    for(let j=0;j<frames;j+=524288){
      const size=Math.min(524288,frames-j), data=new Float32Array(size*count);
      for(let c=0;c<count;c++)for(let i=0;i<size;i++)data[i*count+c]=song.channels[c][offset+j+i];
      blocks.push(new Blob([data.buffer]));
      if(song===prefix)progress(86+Math.floor(13*(offset+j)/(end+suffix))); await pause();
    }
    chunks.push(new Blob(blocks));
  }
  const options={type:'audio/wav'};
  return {full:new Blob([fileHead(end+suffix+channels[0].length),...chunks],options),extension:new Blob([fileHead(channels[0].length),chunks[1]],options)};
}

// Select a phrase near the join, loop on beat multiples and smooth only
// samples inside the insert. The original to either side is never faded.
export async function insert(song:Song,cut:number,frames:number,variant:number,progress:Progress){
 const {rate,channels}=song, n=channels[0].length;
 const focus=Math.min(n,Math.max(cut,Math.min(n,rate*6)));
 let beat=rate/2;
 await pause();
 try{beat=inspect(song,focus).beat*rate}catch{/* silent passage: keep the timing */}
 const span=Math.min(n, Math.max(1,Math.round(beat*(variant%2?8:16))));
 const start=variant%2?Math.min(n-span,Math.max(0,cut-Math.floor(span/2))):Math.max(0,cut-span);
 const fade=Math.min(Math.floor(span/5),Math.round(rate*.012),Math.floor(frames/2));
 const out=channels.map(()=>new Float32Array(frames));
 const shift=variant%2?Math.floor(span/2):0;
 for(let k=0;k<frames;k+=131072){
  progress(10+Math.round(73*k/frames));await pause();
  for(const [i,a] of channels.entries()){
   for(let j=k;j<Math.min(frames,k+131072);j++){
    const p=(j+shift)%span;
    let v=a[start+p];
    if(p<fade && j>=fade)v=v*(p/fade)+a[start+span-1-p]*(1-p/fade);
    if(j<fade)v=v*(j/fade)+(a[cut-1]||0)*(1-j/fade);
    const left=frames-j-1;
    if(left<fade)v=v*(left/fade)+(a[cut]||0)*(1-left/fade);
    out[i][j]=v;
   }
  }
 }
 return {rate,channels:out};
}
