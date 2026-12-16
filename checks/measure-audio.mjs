import {chromium} from 'playwright';
const browser=await chromium.launch();
try{
 const page=await browser.newPage();await page.goto(process.env.SHIPSITE_URL);await page.waitForLoadState('networkidle');await page.locator('.sample').click();
 for(const label of ['AI Continuation','Original Track Extension']){
  await page.getByRole('button',{name:'Generate two edits'}).waitFor();await page.locator('select[data-tool-input=mode]').selectOption({label});
  await page.locator('[data-tool-input=point]').fill('21');await page.locator('[data-tool-input=total]').fill('30');await page.locator('[data-tool-run]').click();
  for(const take of ['Take A','Take B']){
   await page.getByRole('button',{name:take,exact:true}).click();
   const values=await page.evaluate(async()=>{
    const ctx=new AudioContext(),read=async url=>ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
    const [full,part,source]=await Promise.all([...Array.from(document.querySelectorAll('a[download]'),a=>a.href),'/carefree.wav'].map(read));
    let peak=0,sum=0,diff=0;
    for(let i=0;i<part.numberOfChannels;i++){
     const a=part.getChannelData(i),f=full.getChannelData(i),s=source.getChannelData(i);
     for(let j=0;j<a.length;j++){peak=Math.max(peak,Math.abs(a[j]));sum+=a[j]**2}
     for(let j=0;j<f.length;j++){const k=j-21*full.sampleRate;diff=Math.max(diff,Math.abs(f[j]-(k<0?s[j]:k<a.length?a[k]:s[j-a.length])))}
    }
    await ctx.close();return {peak,rms:Math.sqrt(sum/part.length/part.numberOfChannels),diff,duration:full.duration};
   });
   for(const [metric,value] of Object.entries(values)){
    const [min,max]={peak:[.01,1],rms:[.002,.6],diff:[0,.0001],duration:[29.999,30.001]}[metric],ok=value>=min&&value<=max;
    console.log('MEASURE '+JSON.stringify({name:`${label} ${take} ${metric}`,ok,value,unit:metric==='duration'?'s':'amplitude',detail:`bounds ${min}..${max}`}));if(!ok)process.exitCode=1;
   }
  }
  await page.getByRole('button',{name:'Edit extension'}).click();
 }
}finally{await browser.close()}
