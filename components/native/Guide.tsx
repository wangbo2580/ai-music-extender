import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome';
import {Points} from '@/components/Layout';
import type {NativeRouteProps} from './registry';
function links(value:string){return value.split(/(\[[^\]]+\]\([^)]+\))/g).map((v,i)=>{const m=v.match(/^\[([^\]]+)\]\(([^)]+)\)$/);return m?<a key={i} href={m[2]}>{m[1]}</a>:v})}
export default function Guide({config,route,content}:NativeRouteProps){
 return <><SiteHeader config={config} route={route}/><main id="main" className="inner"><div className="innerHead"><h1>{content.h1}</h1><p>{links(content.heroText||'')}</p></div>
 <article className="guide">
 {content.sections.map(s=><section key={s.id} id={s.id}><h2>{s.title}</h2><p>{links(s.body||'')}</p>
 {s.items&&<Points items={s.items.map(x=>({...x,text:x.body}))}/>}
 {s.id==='keep-original-ending'&&<figure className="splice"><figcaption>30-second edit</figcaption><div><b>Original</b>{" "}<b>Added</b>{" "}<b>Ending</b></div><div><span>0:00</span><span>0:12</span><span>0:18</span><span>0:30</span></div></figure>}
 {s.id==='intro-timeline'&&<figure className="splice"><figcaption>30-second edit</figcaption><div><b>Added</b>{" "}<b>Original</b></div><div><span>0:00</span><span>0:06</span><span>0:30</span></div></figure>}
 </section>)}
 </article></main><SiteFooter config={config}/></>
}
