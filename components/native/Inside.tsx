import {Faq,Points} from '@/components/Layout';
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {uiStringsFor} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import Support from './Support';
import PlanAllowances from './PlanAllowances';
import CheckoutLink from './CheckoutLink';
function links(value:string){return value.split(/(\[[^\]]+\]\([^)]+\))/g).map((v,i)=>{const m=v.match(/^\[([^\]]+)\]\(([^)]+)\)$/);return m?<a key={i} href={m[2]}>{m[1]}</a>:v})}
function Inside({config,route,content,kind}:NativeRouteProps & {kind:string}){
 const t=uiStringsFor(config.language);
 return <><SiteHeader config={config} route={route}/><main id="main" className="inner"><div className="innerHead"><h1>{content.h1}</h1><p>{links(content.heroText||'')}</p></div>
 {kind==='offers'&&<PlanAllowances/>}
 <article className={kind}>{kind==='contact'&&<Support t={t}/>}
 {content.sections.map(s=><section key={s.id} id={s.id}><h2>{s.title}</h2><p>{links(s.body||'')}</p>
 {s.items&&(kind==='offers'?<div className="plansGrid">{s.items.map((item,i)=>{const [price,...body]=item.body.split('. ');return <div key={item.title} data-shipsite-paywall={i===1?"plans":undefined}><h3>{item.title}</h3><b>{price}</b><p>{body.join('. ')}</p>{i===0?<a className="ss-primary" href="/">{content.ctas?.[0]?.label}</a>:item.tierId?<CheckoutLink className="ss-primary" href={`/api/pay/checkout?plan=${item.tierId}`} plan={item.tierId} moment="page" marks={{"data-shipsite-checkout":"","data-product":item.tierId,"data-shipsite-cta":"","data-shipsite-moment":"page","data-shipsite-offer":item.tierId}} rel="nofollow">{item.ctaLabel||item.title}</CheckoutLink>:<span>{t.unavailable}</span>}</div>})}</div>:<Points items={s.items.map(x=>({...x,text:x.body}))}/>)}
 {s.steps&&<Points items={s.steps.map(x=>({...x,text:x.body}))} ordered/>}
 {s.table&&<div className="ss-scroll" role="region" aria-label={s.title} tabIndex={0}><table><caption>{s.table.caption}</caption><thead><tr>{s.table.columns.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{s.table.rows.map(r=><tr key={r.cells[0]}>{r.cells.map((c,i)=>i?<td key={i}>{c}</td>:<th key={i} scope="row">{c}</th>)}</tr>)}</tbody></table></div>}
 {s.id==='faq'&&<Faq items={content.faq||[]}/>}</section>)}
 </article>
 {kind==='contact'&&content.next&&<section className="nextStep" id="next-step"><h2>{content.next.title}</h2><p>{content.next.body}</p><a className="ss-primary" href={content.next.ctaHref}>{content.next.ctaLabel}</a></section>}
 </main><SiteFooter config={config}/></>
}
export function Pricing(p:NativeRouteProps){return <Inside {...p} kind="offers"/>}
export function Contact(p:NativeRouteProps){return <Inside {...p} kind="contact"/>}
export function Refund(p:NativeRouteProps){return <Inside {...p} kind="refund"/>}
export function Terms(p:NativeRouteProps){return <Inside {...p} kind="terms"/>}
export function Privacy(p:NativeRouteProps){return <Inside {...p} kind="privacy"/>}
export function Cookies(p:NativeRouteProps){return <Inside {...p} kind="cookies"/>}
export function AcceptableUse(p:NativeRouteProps){return <Inside {...p} kind="terms"/>}
