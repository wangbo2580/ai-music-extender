const limits = new Map();
function key(prefix){return prefix + crypto.randomUUID().replaceAll('-','').slice(0,16)}
const reply = (status=200)=>Response.json({ok:status===200},{status});
import { authRoute, currentUser } from "./auth.mjs";
import { payRoute } from "./pay.mjs";
const signOrPay=(p)=>/^\/api\/(auth|pay)\//.test(p);
export async function api(request,env,ctx){
 const url0=new URL(request.url);
 if(signOrPay(url0.pathname)){
  const headers=new Headers({'Cache-Control':'private, no-store'});
  if(url0.pathname==='/api/pay/webhook'&&request.method==='POST'){try{return await payRoute(request,env,ctx,url0.pathname,url0,(status=200,body={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}}),async()=>null);}catch(error){console.error('api_error',url0.pathname,error?.message||error);return Response.json({error:'internal_error'},{status:500});}}
  const json=(status=200,body={})=>new Response(JSON.stringify(body),{status,headers:new Headers([...headers,['Content-Type','application/json']])});
  const allowed=request.method==='GET'||request.method==='POST'||request.method==='HEAD';
  if(!allowed)return json(405,{error:'method_not_allowed'});
  if(request.method==='POST'&&request.headers.has('Origin')&&request.headers.get('Origin')!==url0.origin&&url0.pathname!=='/api/pay/webhook')return json(403,{error:'forbidden_origin'});
  try{
   if(url0.pathname.startsWith('/api/auth/'))return await authRoute(request,env,ctx,url0.pathname,url0,json);
   return await payRoute(request,env,ctx,url0.pathname,url0,json,()=>currentUser(request,env));
  }catch(error){console.error('api_error',url0.pathname,error?.message||error);return json(500,{error:'internal_error'});}
 }
 const url=new URL(request.url), contact=url.pathname==='/api/_site/contact';
 if (!contact && url.pathname!=='/api/_site/events')return reply(404);
 if(request.method!=='POST')return reply(405);
 const headers=request.headers;
 if(headers.has('Origin')&&headers.get('Origin')!==url.origin)return reply(403);
 const bucket=(contact?'c':'e')+(headers.get('cf-connecting-ip')||'anon');
 const now=Date.now();
 if(limits.size>5000)for(const [id,x] of limits)if(x.until<now)limits.delete(id);
 if(!limits.has(bucket)||limits.get(bucket).until<now)limits.set(bucket,{count:0,until:now+60000});
 if(++limits.get(bucket).count>(contact?6:180))return reply(429);
 if(+headers.get('Content-Length')>32000)return reply(413);
 const data=await request.json().catch(()=>null);
 if(!data||typeof data!=='object')return reply(400);
 const path=typeof data.path==='string'&&/^\/[a-z0-9\/-]{0,100}$/.test(data.path)?data.path:'/';
 const date=new Date(now).toISOString();
 if(contact){
 const {name='',email,message}=data;
 if(typeof name!=='string'||name.length>120||typeof message!=='string'||!message.trim()||message.length>5000||typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email))return reply(400);
 await env.DB.prepare('INSERT INTO shipsite_contact_messages(id,path,payload,created_at) VALUES (?,?,?,?)').bind(key('msg_'),'/contact/',JSON.stringify({name,email,message}),date).run();
 }else{
 const {name}=data;
 if(typeof name!=='string'||!/^[a-z][a-z0-9_]{1,39}$/.test(name)||['purchase','refund','checkout_started','checkout_completed','checkout_error'].includes(name))return reply(400);
 const props={};
 if(name==='page_view' && data.props?.entrance===true)props.entrance=true;
 for(const [k,v] of Object.entries(data.props||{}))if(/^(tool|tool_id|operation|capability|reason|retry|probe|format|duration_ms|duration|ms|seconds|plan|product|tier|moment|offer|where|variant|experiment|source|placement|cta|error|utm_source|utm_medium|utm_campaign|utm_content)$/.test(k)&&(['boolean','number'].includes(typeof v)||typeof v==='string'&&/^[a-z0-9_.:/ -]{1,80}$/i.test(v)))props[k]=v;
 if(headers.get('x-shipsite-probe')==='1'||headers.has('x-shipsite-qa-visit'))props.probe=1;
 await env.DB.prepare('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,?)').bind(key('evt_'),name,path,JSON.stringify(props),date,'').run();
 }
 return reply();
}
