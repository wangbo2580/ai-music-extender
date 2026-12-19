'use client';
import {useEffect,useState} from 'react';

type Limits={plan:string;continuation_seconds_per_edit:number;variants_per_edit:number;advanced_edits_left:number;continuation_edits_left:number};
const NAME:Record<string,string>={free:'Free',single:'Single-Track Advanced Edit',credits:'AI Continuation Credits'};
const plural=(v:number,word:string)=>`${v} ${word}${v===1?'':'s'}`;

/** The visitor's own plan allowances, read from GET /api/pay/plan — the same
 * limits the Worker enforces (free included, signed-out visitors too). */
export default function PlanAllowances(){
 const [limits,setLimits]=useState<Limits|null>(null);
 useEffect(()=>{let on=true;fetch('/api/pay/plan',{headers:{Accept:'application/json'}}).then(r=>r.ok?r.json():null).then((d:{limits?:Limits}|null)=>{if(on&&d?.limits)setLimits(d.limits)}).catch(()=>{});return()=>{on=false}},[]);
 if(!limits)return null;
 const n=NAME[limits.plan]??limits.plan;
 return <p className="planNote">Your plan: {n} — AI Continuation up to {limits.continuation_seconds_per_edit} s per edit · {limits.variants_per_edit} takes per edit · {plural(limits.advanced_edits_left,'advanced edit')} left · {plural(limits.continuation_edits_left,'continuation credit')} left.</p>;
}
