import {HeroTool,Section,Points,Faq,Closing} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {uiStringsFor} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import Editor from './Editor';
export default function HomePage({config,route,content}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 return <><SiteHeader config={config} route={route}/><main id="main">
 <HeroTool title={content.h1} intro={content.heroText} id="editor"><Editor t={t}/></HeroTool>
 {content.sections.map(s=>s.id==='closing'?<div key={s.id}><Section title={t.faq}><Faq items={content.faq||[]}/></Section><Closing id={s.id} title={s.title} line={s.body} action={<a href="#editor" className="ss-primary">{t.back}</a>}/></div>:<Section key={s.id} id={s.id} title={s.title} lead={s.body} band={!!s.steps}>{s.steps&&<Points items={s.steps} ordered/>}</Section>)}
 </main><SiteFooter config={config}/></>
}
