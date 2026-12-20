import {Fragment} from 'react';
import {HeroTool,Section,Points,Faq,Closing} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {uiStringsFor} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import Editor from './Editor';
export default function HomePage({config,route,content}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 const backLink = <a href="#editor" className="ss-primary">{t.back}</a>;
 const chapters = content.sections.map(s=>s.id==='extend'?<Fragment key={s.id}><Section title={t.faq}><Faq items={content.faq||[]}/></Section><Closing id={s.id} title={s.title} line={s.body} action={backLink}/></Fragment>:<Section key={s.id} id={s.id} title={s.title} lead={s.id==='audio-example'?undefined:s.body} band={!!s.steps}>{s.id==='audio-example'&&<p data-shipsite-example-credit="">{s.body.split(/(\[[^\]]+\]\([^)]+\))/g).map((v,i)=>{const m=v.match(/^\[([^\]]+)\]\(([^)]+)\)$/);return m?<a key={i} href={m[2]}>{m[1]}</a>:v})}</p>}{s.id==='keep-original-ending'&&<figure className="splice"><figcaption>30-second edit</figcaption><div><b>Original</b>{" "}<b>Added</b>{" "}<b>Ending</b></div><div><span>0:00</span><span>0:12</span><span>0:18</span><span>0:30</span></div></figure>}{s.id==='intro-at-zero'&&<figure className="splice"><figcaption>30-second edit</figcaption><div><b>Added</b>{" "}<b>Original</b></div><div><span>0:00</span><span>0:06</span><span>0:30</span></div></figure>}{s.steps&&<Points items={s.steps.map(x=>({...x,text:x.body}))} ordered/>}{s.items&&<Points items={s.items.map(x=>({...x,text:x.body}))}/> }</Section>);
 return <><SiteHeader config={config} route={route}/><main id="main">
 <HeroTool title={content.h1} id="editor" lead={content.heroText}><Editor t={t} lang={config.language}/></HeroTool>
 {chapters}
 </main><SiteFooter config={config}/></>
}
