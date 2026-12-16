import {Fragment} from 'react';
import {HeroTool,Section,Points,Faq,Closing} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {uiStringsFor} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import Editor from './Editor';
export default function HomePage({config,route,content}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 const backLink = <a href="#editor" className="ss-primary">{t.back}</a>;
 const chapters = content.sections.map(s=>s.id==='extend'?<Fragment key={s.id}><Section title={t.faq}><Faq items={content.faq||[]}/></Section><Closing id={s.id} title={s.title} line={s.body} action={backLink}/></Fragment>:<Section key={s.id} id={s.id} title={s.title} lead={s.body} band={!!s.steps}>{s.steps&&<Points items={s.steps} ordered/>}{s.items&&<Points items={s.items}/> }</Section>);
 return <><SiteHeader config={config} route={route}/><main id="main">
 <HeroTool title={content.h1} id="editor"><Editor t={t}/></HeroTool>
 {chapters}
 </main><SiteFooter config={config}/></>
}
