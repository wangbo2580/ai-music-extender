'use client';
import type {ReactNode} from 'react';
import {siteTrack} from '@/lib/site-track';

/** A checkout link that reports cta_click to the site's own record (POST /api/_site/events)
 * at the moment it is pressed, keeping the platform funnel marks untouched. */
export default function CheckoutLink({href,className,rel,plan,moment,marks,children}:{href:string;className?:string;rel?:string;plan?:string;moment?:string;marks?:Record<string,string|undefined>;children:ReactNode}){
 return <a href={href} className={className} rel={rel} {...marks} onClick={()=>siteTrack('cta_click',{...(plan?{plan}:{}) , ...(moment?{moment}:{})})}>{children}</a>;
}
