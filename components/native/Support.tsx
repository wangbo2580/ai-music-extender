'use client';
import {useState} from 'react';
import type {uiStringsFor} from '@/lib/ui-strings';
export default function Support({t}:{t:ReturnType<typeof uiStringsFor>}){
 const [busy,setBusy]=useState(false),[message,set]=useState('');
 return <form className="support" data-shipsite-contact="" onSubmit={async e=>{
 e.preventDefault(); if(busy)return;const form=e.currentTarget;setBusy(true);set('');
 try{const r=await fetch('/api/_site/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});if(!r.ok||!(await r.json()).ok)throw Error();set(t.sentNote);form.reset()}catch{set(t.retryNote)}finally{setBusy(false)}
 }}><label>{t.feedbackEmail}<input name="email" type="email" required maxLength={254} autoComplete="email"/></label><label>{t.note}<textarea name="message" required rows={5} maxLength={5000}/></label><button className="ss-primary" type="submit" disabled={busy} aria-busy={busy}>{busy?t.sendingNote:t.sendNote}</button><p role="status" aria-live="polite" data-shipsite-status="">{message}</p></form>
}
