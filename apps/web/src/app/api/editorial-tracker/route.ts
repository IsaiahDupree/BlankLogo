// Public ingest credential only, kept in BlankLogo's existing analytics project.
export const dynamic = 'force-dynamic';
export async function GET() {
 const key = process.env.NEXT_PUBLIC_POSTHOG_KEY || '';
 const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';
 if (!/^phc_[A-Za-z0-9]+$/.test(key) || host !== 'https://us.i.posthog.com') return new Response('', {status:503});
 const config=JSON.stringify({key,host}).replace(/</g,'\\u003c');
 const code=`(function(c){'use strict';if(navigator.globalPrivacyControl||navigator.doNotTrack==='1'||!location.pathname.startsWith('/learn'))return;var id;try{id=sessionStorage.getItem('blanklogo.editorial.session');if(!id){id=crypto.randomUUID();sessionStorage.setItem('blanklogo.editorial.session',id)}}catch(_){return}var q=new URLSearchParams(location.search),qa=(q.get('analytics_qa')||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80);function emit(e,p){var uid=crypto.randomUUID(),body=JSON.stringify({api_key:c.key,uuid:uid,event:e,properties:Object.assign({distinct_id:'blanklogo:editorial:'+id,$session_id:id,$current_url:location.origin+location.pathname,$pathname:location.pathname,$host:location.hostname,$process_person_profile:false,$geoip_disable:true,is_qa:!!qa,qa_run:qa||undefined,source:'editorial_guides',environment:qa?'test':'production'},p||{})});fetch(c.host+'/capture/',{method:'POST',body:body,headers:{'Content-Type':'text/plain'},credentials:'omit',keepalive:true}).catch(function(){})}emit('$pageview');setTimeout(function(){if(!document.hidden)emit('engaged_session',{seconds:30})},30000);document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a');if(a)emit('cta_click',{destination:new URL(a.href).origin+new URL(a.href).pathname})});})(`+config+`);`;
 return new Response(code,{headers:{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
}
