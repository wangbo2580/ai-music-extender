import {Fragment} from 'react';
import {HeroTool,Section,Points,Faq,Closing} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {uiStringsFor} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import Editor from './Editor';
export default function HomePage({config,route,content}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 const cta = content.ctas?.[0];
 const backLink = <a href={cta?.href ?? '#editor'} className="ss-primary">{cta?.label ?? t.back}</a>;
 const mdLink=/^\[([^\]]+)\]\(([^)]+)\)$/;
 const mdLinks=(body:string)=>body.split(/(\[[^\]]+\]\([^)]+\))/g).map((v,i)=>{const m=v.match(mdLink);return m?<a key={i} href={m[2]}>{m[1]}</a>:v});
 const hasMdLink=(body:string)=>/\[[^\]]+\]\([^)]+\)/.test(body);
 const chapters = content.sections.map(s=>s.id==='next'?<Fragment key={s.id}><Section title={t.faq}><Faq items={content.faq||[]}/></Section><Closing id={s.id} title={s.title} line={s.body} action={backLink}/></Fragment>:<Section key={s.id} id={s.id} title={s.title} lead={hasMdLink(s.body)?undefined:s.body} band={!!s.steps}>{hasMdLink(s.body)&&<p data-shipsite-example-credit="">{mdLinks(s.body)}</p>}{s.id==='audio-example'&&<img src="/images/cut.png" width={800} height={180} alt="The added ending occupies the last fifth of the cut." style={{blockSize:'auto'}}/>}{s.steps&&<Points items={s.steps.map(x=>({...x,text:x.body}))} ordered/>}{s.items&&<Points items={s.items.map(x=>({...x,text:x.body}))}/> }{s.table&&<div className="ss-scroll" tabIndex={0} role="region" aria-label={s.title}><table className="compare"><caption>{s.table.caption}</caption><thead><tr>{s.table.columns.map((c,i)=><th key={i} scope="col">{c}</th>)}</tr></thead><tbody>{s.table.rows.map(r=><tr key={r.cells[0]}>{r.cells.map((c,i)=>i?<td key={i}>{c}</td>:<th key={i} scope="row">{c}</th>)}</tr>)}</tbody></table></div>}</Section>);
 return <><SiteHeader config={config} route={route}/><main id="main">
 <HeroTool title={content.h1} id="editor" lead={content.heroText}><Editor t={t} lang={config.language}/></HeroTool>
 {chapters}
 </main><SiteFooter config={config}/></>
}
