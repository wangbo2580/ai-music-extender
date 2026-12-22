import { chromium, webkit } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const url=process.env.SHIPSITE_URL, chrome=process.env.SHIPSITE_BROWSER==='chromium';
const report={controls:[],downloads:[],overflow:[],consoleErrors:[],failedRequests:[],realInput:[]};
const ok=(name,detail)=>report.controls.push({name,ok:true,detail});
// Production measurement: analyticsTags.gtm=GTM-N776TWH8 stays in static code
// (site-config.json analyticsTags.gtm or the Analytics.tsx production fallback)
// so the loaders never depend on a settings API, and the live home route loads
// gtm.js?id=GTM-N776TWH8 plus the Clarity tag. Tags are injected only by the
// production build (NEXT_PUBLIC_BUILD_ENV), so the route assertion is enforced
// when SHIPSITE_URL is the production host, or force it with SHIPSITE_EXPECT_TAGS=1.
const GTM_ID='GTM-N776TWH8',PROD_HOST='aimusicextender.tools';
const expectTags=process.env.SHIPSITE_EXPECT_TAGS==='1'||!!url&&new URL(url).hostname===PROD_HOST;
const tagRequests=[];
const tagLoaded=match=>tagRequests.some(u=>u.includes(match));
function assertStaticTags(){
 const config=JSON.parse(fs.readFileSync('lib/site-config.json','utf8'));
 const source=fs.readFileSync('components/Analytics.tsx','utf8');
 const gtmId=(config.analyticsTags&&config.analyticsTags.gtm)||/['"](GTM-[A-Z0-9]+)['"]/.exec(source)?.[1];
 assert.equal(gtmId,GTM_ID,'analyticsTags.gtm='+GTM_ID+' must be present in static code (site-config.json analyticsTags.gtm or the Analytics.tsx fallback), got '+(gtmId||'none'));
 const clarityId=config.analyticsTags&&config.analyticsTags.clarity;
 assert(clarityId&&source.includes('clarity.ms/tag/'),'static code must load Clarity from analyticsTags.clarity');
 ok('analyticsTags.gtm static code','gtm='+gtmId+' clarity='+clarityId+' from '+(config.analyticsTags.gtm?'site-config.json':'Analytics.tsx fallback'));
 return {gtmId,clarityId};
}
const {gtmId,clarityId}=assertStaticTags();
const browser=await (chrome?chromium:webkit).launch();
async function run(phone){
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:900},isMobile:phone,hasTouch:phone,acceptDownloads:true});
 if(phone)await page.addInitScript(()=>{delete Navigator.prototype.gpu});
 page.on('pageerror',e=>report.consoleErrors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&!/report.only/i.test(m.text()))report.consoleErrors.push(m.text())});
 // SiteEvents defers reports for 1200 ms to deduplicate. Don't navigate
 // or close the page while WebKit is still dispatching its beacons.
 const inflight=new Set();
 page.on('request',r=>{if(new URL(r.url()).pathname==='/api/_site/events')inflight.add(r)});
 for(const event of ['requestfinished','requestfailed'])page.on(event,r=>inflight.delete(r));
 page.on('request',r=>{const u=r.url();if(/googletagmanager\.com\/gtm\.js\?|clarity\.ms\/tag\//.test(u))tagRequests.push(u)});
 async function settleEvents(){
  await page.waitForTimeout(1500);
  for(let tries=0;inflight.size&&tries<100;tries++)await page.waitForTimeout(100);
  assert.equal(inflight.size,0,'event request still pending');
 }
 const own=u=>new URL(u).origin===new URL(url).origin;
 page.on('requestfailed',r=>{if(own(r.url()))report.failedRequests.push([r.url(),r.failure()])});
 page.on('response',r=>{if(own(r.url())&&r.status()>=400)report.failedRequests.push([r.url(),r.status()])});
 const l=s=>page.locator(s), button=name=>page.getByRole('button',{name,exact:true});
 const overflow=async()=>{if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))report.overflow.push(page.url())};
 async function view(s){await overflow();for(const y of await l(s).evaluateAll(list=>list.map(e=>e.getBoundingClientRect().bottom)))assert(y<=(phone?844:900),s+' bottom '+y)}
 await page.addInitScript(()=>{
   const proto=AudioBufferSourceNode.prototype,{start,stop}=proto;
   proto.start=function(...args){const result=start.apply(this,args);this.offset=args[1]||0;window.lastSound=this;return result};
   proto.stop=function(...args){const result=stop.apply(this,args);this.stopped=true;return result};
 });
 async function listen(label){
  await button(label).click();
  const slider=l('[type=range]');
  await page.waitForFunction(()=>window.lastSound?.context.state==='running'&&!window.lastSound.stopped&&window.lastSound.buffer.length>0);
  const start=await page.evaluate(()=>[window.lastSound.context.currentTime,Number(document.querySelector('[type=range]').value)]);
  await page.waitForFunction(([t,pos])=>window.lastSound.context.currentTime>t+.07&&Number(document.querySelector('[type=range]').value)>pos+.07,start);
  await button(label==='Play join'?'Pause join':'Pause').click();await button(label).waitFor();
  assert(await page.evaluate(()=>window.lastSound.stopped));
  await slider.click();await page.waitForFunction(()=>{let a=document.querySelector('[type=range]');return Math.abs(a.value/a.max-.5)<.05});
  await button(label==='Play join'?'Play':label).click();
  await page.waitForFunction(()=>!window.lastSound.stopped&&Math.abs(window.lastSound.offset/window.lastSound.buffer.duration-.5)<.05);
  await button('Pause').click();assert(await page.evaluate(()=>window.lastSound.stopped));ok(label,'advanced, paused, resumed at middle');
 }
 async function download(i,expected){
  const [d]=await Promise.all([page.waitForEvent('download'),l('a[download]').nth(i).click()]);const f=fs.readFileSync(await d.path());
  assert.equal(f.toString('ascii',0,4),'RIFF');assert.equal(f.toString('ascii',8,12),'WAVE');assert.equal(f.length-44,f.readUInt32LE(40));
  const length=(f.length-44)/f.readUInt32LE(28);assert(Math.abs(length-expected)<.005,`${length} vs ${expected}`);
  report.downloads.push({name:d.suggestedFilename(),type:'RIFF/WAVE',bytes:f.length,ok:true});return f;
 }
 await page.goto(url);await page.waitForLoadState('networkidle');
 if(expectTags){
  for(const match of ['googletagmanager.com/gtm.js?id='+gtmId,'clarity.ms/tag/'+clarityId])
   if(!tagLoaded(match))await page.waitForRequest(r=>r.url().includes(match),{timeout:15000}).catch(()=>{});
  assert(tagLoaded('googletagmanager.com/gtm.js?id='+gtmId),'home route must load gtm.js?id='+gtmId);
  assert(tagLoaded('clarity.ms/tag/'+clarityId),'home route must load Clarity tag '+clarityId);
  ok('home route analytics','loaded gtm.js?id='+gtmId+' and Clarity '+clarityId);
 }
 await view('[data-primary-upload],[data-tool-run]');
 const point=l('[data-tool-input=point]'),total=l('[data-tool-input=total]'),mode=l('select[data-tool-input=mode]');
 const start=Date.now(), real=chrome&&!phone;
 let truth;
 if(real){const manifest=JSON.parse(fs.readFileSync(process.env.SHIPSITE_FIXTURES,'utf8')),fixture=manifest.fixtures['instrumental-i-dunno'];truth=fixture.truth;await page.setInputFiles('#track-file',path.join(process.cwd(),manifest.dir,fixture.file))}
 else await button('Use sample audio').click();
 await button('Generate two edits').waitFor();await view('select,input[type=number],[data-tool-run]');
 const original=Number(await point.inputValue()),target=Number(await total.inputValue());
 assert(Math.abs(original-(real?Number(truth.seconds):24))<1,`${original} vs ${JSON.stringify(truth)}`);assert(target>original);
 await button('Generate two edits').click();await l('[data-tool-output]').waitFor({timeout:480000});
 if(!phone)await view('[data-tool-output],a[download]');else await overflow();
 const elapsed=(Date.now()-start)/1000;
 await download(0,target);const a=await download(1,target-original);
 if(real)report.realInput.push({tool:'extend',fixtures:['instrumental-i-dunno'],ok:true,finished:true,seconds:elapsed,detail:`${original} s to ${target} s WAV`});
 ok('Generate two edits',`${phone?'mobile':'desktop'} ${original} to ${target} seconds`);
 await listen('Play');await listen('Play join');await button('Play').click();await button('Pause').waitFor();await button('Take B').click();assert(await page.evaluate(()=>window.lastSound.stopped));await listen('Play');const b=await download(1,target-original);assert(!a.equals(b));await button('Take A').click();ok('A/B','distinct WAVs');
 await button('Edit extension').click();await listen('Play original');
 await button('Generate two edits').click();await button('Cancel').click();await button('Generate two edits').waitFor();assert.equal(await l('[data-tool-output]').count(),0);ok('Cancel','returned to settings without result');
 await mode.selectOption({label:'Original Track Extension'});await point.fill('5');await total.fill(String(original+4));await button('Generate two edits').click();await l('[data-tool-output]').waitFor();await download(0,original+4);await download(1,4);ok('Original Track Extension','inserted 4s at 5s');
 await button('Clear source').click();await l('details.setup summary').click();await point.waitFor();await l('details.setup summary').click();
 const chooser=page.waitForEvent('filechooser');await button('Choose file').click();await (await chooser).setFiles('public/carefree.wav');await button('Generate two edits').waitFor();await listen('Play original');ok('Choose file','loaded and played Carefree');
 await settleEvents();
 const names=await page.evaluate(()=>window.__shipsiteEvents.map(e=>e.name));
 assert(names.includes('task_start')&&names.includes('task_complete'),JSON.stringify(names));
 for(const route of ['pricing','terms','privacy','cookies','refund','contact']){await page.goto(new URL('/'+route+'/',url).href);await page.waitForLoadState('networkidle');await overflow();await settleEvents()}
 await l('[name=email]').fill('qa@example.org');await l('[name=message]').fill('Automated editor support form verification. No reply needed.');await button('Send message').click();await page.getByText('Message saved. Thank you.').waitFor();ok('Send message','storage confirmed');await settleEvents();await page.close();
}
try{await run(false);if(chrome)await run(true)}catch(e){console.error(e);report.controls.push({name:'editor flow',ok:false,detail:String(e).slice(0,200)});process.exitCode=1}finally{await browser.close()}
if(report.overflow.length||report.consoleErrors.length||report.failedRequests.length)process.exitCode=1;
console.log('VERIFY_LIVE '+JSON.stringify(report));
