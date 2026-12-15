'use strict';
(function(){
const $=id=>document.getElementById(id), dialog=$('login'), offline=location.protocol==='chrome-extension:';
let auth;
if(offline){const el=$('account');if(el)el.hidden=true}
else $('account')?.addEventListener('click',()=>dialog.showModal());
$('a-close')?.addEventListener('click',()=>dialog.close());
function msg(s){if($('auth-state'))$('auth-state').textContent=s}
const cfg=window.MAKEKIT_AUTH||{};
if(!offline&&/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(cfg.url||'')&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(cfg.publishableKey||'')&&location.protocol!=='file:'&&globalThis.supabase){
  auth=globalThis.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{flowType:'pkce',storage:sessionStorage,autoRefreshToken:true,detectSessionInUrl:true,persistSession:true}}).auth;
  auth.onAuthStateChange((_,session)=>{const signed=!!session;if($('account'))$('account').textContent=signed?'Account':'Sign in';if($('signout'))$('signout').hidden=!signed;['google','github'].forEach(x=>{if($(x))$(x).hidden=signed});msg(signed?'Signed in. The app does not sync your tool inputs or files.':'Use Google or GitHub to create a free account or sign in. Only downloadable tools and extensions require an account.');});
  ['google','github'].forEach(p=>{if(!$(p))return;$(p).disabled=false;$(p).addEventListener('click',async()=>{try{const {error}=await auth.signInWithOAuth({provider:p,options:{redirectTo:location.origin+location.pathname}});if(error)throw error;}catch{msg('Could not start sign-in. Check provider and return URL setup.');}});});
  $('signout')?.addEventListener('click',async()=>{try{const {error}=await auth.signOut({scope:'local'});if(error)throw error;}catch{msg('Could not sign out. Close this tab to clear the local session.');}});
}else msg('Google and GitHub sign-in are not configured. You can use the tools and builders without an account, but official tool downloads are unavailable.');
window.MakeKitExport=async payload=>{
  if(offline)throw Error('This utility is already installed as an extension.');
  if(!auth){if(!dialog?.open){dialog?.showModal();}throw Error('Downloads are unavailable until sign-in is configured.');}
  const {data:{session}}=await auth.getSession();
  if(!session){if(!dialog?.open){dialog?.showModal();}throw Error('Sign in for a free account, then try the download again.');}
  const res=await fetch(new URL('./api/export',location.href),{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token},body:JSON.stringify(payload)});
  if(!res.ok)throw Error(res.headers.get('Content-Type')?.startsWith('text/plain')?await res.text():'Download could not be generated.');
  const file=res.headers.get('Content-Disposition')?.match(/filename="([a-z0-9.-]+)"/i)?.[1]||'makekit-download';
  const href=URL.createObjectURL(await res.blob()),a=document.createElement('a');a.href=href;a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(href),30000);
};
})();
