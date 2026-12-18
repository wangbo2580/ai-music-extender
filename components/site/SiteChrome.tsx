"use client";
import {usePathname} from "next/navigation";
import {Header,Footer} from '@/components/Layout';
import {AccountArea} from '@/components/AccountArea';
import type {Route,SiteConfig} from '@/lib/site-config';
import {uiStringsFor} from '@/lib/ui-strings';
export function SiteHeader({config,currentPath}:{config:SiteConfig,route?:Route,currentPath?:string}){
 const pathname=usePathname();
 const path=currentPath??pathname;
 const t=uiStringsFor(config.language);
 return <><a className="skip" href="#main">{t.skip}</a><Header brand={<a href="/">{config.brandLogo&&<img className="brand-logo" src={config.brandLogo} width={38} height={38} alt=""/>}{config.brandName}</a>} links={config.nav.map(link=><a key={link.href} href={link.href} aria-current={path===link.href?'page':undefined}>{link.label}</a>)} menuLabel={t.menu} actions={<AccountArea layout="menu" planName={(id)=>id==='single'?'Single-Track Advanced Edit':id==='credits'?'AI Continuation Credits':'Free'}/>}/></>
}
export function SiteFooter({config}:{config:SiteConfig}){
 return <Footer smallprint={config.footerNote}>{(config.footerGroups??[]).map(group=><div key={group.title}><strong>{group.title}</strong>{group.links.map(link=><a key={link.href} href={link.href}>{link.label}</a>)}</div>)}</Footer>
}
