// Optional Google authorization-code flow for a separately configured deployment.
// Only the Google subject is used. Access tokens are discarded after UserInfo.
const SESSION_SECONDS = 30*24*60*60;
const LOGIN_SECONDS = 600;
const TRACKER_BYTES = 512*1024;
const trackerStages = ['Saved','Applied','Interview','Offer','Closed'];
function trackingConfig(request,env) {
  const {APP_ORIGIN,GOOGLE_CLIENT_ID,GOOGLE_CLIENT_SECRET,DB}=env;
  if(!DB || !GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !APP_ORIGIN) return null;
  const url=new URL(request.url);
  if(url.origin!==APP_ORIGIN) return null;
  const secure=url.protocol==='https:';
  if(!secure && !(url.protocol==='http:' && ['127.0.0.1','localhost'].includes(url.hostname))) return null;
  const prefix=(secure?'__Host-':'')+'shieldroles-';
  return {origin:APP_ORIGIN,secure,session:prefix+'session',login:prefix+'login',callback:APP_ORIGIN+'/auth/google/callback'};
}
function encodeRandom(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
const randomToken=()=>encodeRandom(crypto.getRandomValues(new Uint8Array(32)));
async function digestToken(value) {
  return encodeRandom(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))));
}
function getCookie(request,key) {
  const value=(request.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(key+'='))?.slice(key.length+1);
  return /^[a-zA-Z0-9_-]{43}$/.test(value||'')?value:null;
}
function setCookie(res,cfg,key,value,age) {
  res.headers.append('Set-Cookie',key+'='+value+'; Path=/; Max-Age='+age+'; HttpOnly; SameSite=Lax'+(cfg.secure?'; Secure':''));
  return res;
}
function authRedirect(target) {
  return plain('',303,{'Location':target,'Referrer-Policy':'no-referrer'});
}
async function googleLogin(request,env,cfg,fetcher) {
  const url=new URL(request.url);
  if(url.pathname==='/auth/google') {
    const verifier=randomToken();
    const params=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:cfg.callback,
      response_type:'code',scope:'openid',prompt:'select_account',state:await digestToken('state:'+verifier),
      code_challenge:await digestToken(verifier),code_challenge_method:'S256'});
    return setCookie(authRedirect('https://accounts.google.com/o/oauth2/v2/auth?'+params),cfg,cfg.login,verifier,LOGIN_SECONDS);
  }
  const failed=()=>setCookie(authRedirect('/tracker?login=failed'),cfg,cfg.login,'',0);
  const verifier=getCookie(request,cfg.login);
  const code=url.searchParams.get('code');
  if(!verifier || !code || url.searchParams.has('error') ||
     url.searchParams.get('state')!==await digestToken('state:'+verifier)) return failed();
  try {
    const response=await fetcher('https://oauth2.googleapis.com/token',{
      method:'POST',signal:AbortSignal.timeout(10000),redirect:'error',
      body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,
        code,code_verifier:verifier,redirect_uri:cfg.callback,grant_type:'authorization_code'})
    });
    if(!response.ok) return failed();
    const token=await response.json();
    if(!token.access_token || token.token_type?.toLowerCase()!=='bearer') return failed();
    const profile=await fetcher('https://openidconnect.googleapis.com/v1/userinfo',{
      headers:{Authorization:'Bearer '+token.access_token},signal:AbortSignal.timeout(10000),redirect:'error'
    });
    if(!profile.ok) return failed();
    const {sub}=await profile.json();
    if(typeof sub!=='string' || !/^[\x21-\x7e]{1,255}$/.test(sub)) return failed();
    const owner=await digestToken('google:'+env.GOOGLE_CLIENT_ID+':'+sub);
    const session=randomToken();
    const oldSession=getCookie(request,cfg.session);
    const db=env.DB;
    await db.prepare('DELETE FROM tracker_sessions WHERE expires_at<=?').bind(Date.now()).run();
    if(oldSession) await db.prepare('DELETE FROM tracker_sessions WHERE session_hash=?').bind(await digestToken(oldSession)).run();
    await db.prepare('INSERT OR IGNORE INTO tracker_accounts(owner) VALUES(?)').bind(owner).run();
    await db.prepare('INSERT INTO tracker_sessions(session_hash,owner,expires_at) VALUES(?,?,?)')
      .bind(await digestToken(session),owner,Date.now()+SESSION_SECONDS*1000).run();
    const result=setCookie(authRedirect('/tracker'),cfg,cfg.login,'',0);
    return setCookie(result,cfg,cfg.session,session,SESSION_SECONDS);
  } catch { return failed(); }
}
async function readTrackerBody(request) {
  if(!request.body || Number(request.headers.get('content-length'))>TRACKER_BYTES) return null;
  const reader=request.body.getReader();
  let count=0;
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let data='';
  try {
    while(true) {
      const {value,done}=await reader.read();
      if(done) break;
      if((count+=value.byteLength)>TRACKER_BYTES) return null;
      data+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(data+decoder.decode());
  } catch {return null;}
  finally {await reader.cancel().catch(()=>{});}
}
function cleanTracker(records) {
  if(!Array.isArray(records) || records.length>250) return null;
  const saved=[];
  const ids=new Set();
  for(const item of records) {
    if(!item || typeof item.id!=='string' || !/^[a-z0-9-]{1,130}$/.test(item.id) ||
       ids.has(item.id) || !trackerStages.includes(item.stage)) return null;
    const clean={id:item.id,stage:item.stage};
    ids.add(item.id);
    for(const key of ['title','company','category','location']) {
      if(typeof item[key]!=='string' || !item[key].trim() || item[key].length>300) return null;
      clean[key]=safeText(item[key]);
    }
    saved.push(clean);
  }
  return saved;
}
async function trackerRoute(request,env,fetcher=fetch) {
  const path=new URL(request.url).pathname;
  const cfg=trackingConfig(request,env);
  const read=request.method==='GET';
  if(path==='/api/tracker' && read && !cfg) return json({enabled:false,signedIn:false});
  if(!cfg) return json({error:'Sync unavailable'},404);
  if(path==='/auth/google' || path==='/auth/google/callback') {
    if(!read) return plain('Method not allowed',405,{Allow:'GET'});
    return googleLogin(request,env,cfg,fetcher);
  }
  if(path!=='/api/tracker' && path!=='/auth/logout') return plain('Unavailable',404);
  if(!(path==='/api/tracker' && read)) {
    if(request.method!=='POST') return plain('Method not allowed',405,{Allow:path==='/api/tracker'?'GET, POST':'POST'});
    if(request.headers.get('origin')!==cfg.origin || request.headers.get('x-shieldroles')!=='tracker' ||
       !/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||'')) return json({error:'Invalid request'},403);
  }
  const token=getCookie(request,cfg.session);
  const sessionHash=token && await digestToken(token);
  const db=env.DB;
  if(path==='/auth/logout') {
    if(sessionHash) await db.prepare('DELETE FROM tracker_sessions WHERE session_hash=?').bind(sessionHash).run();
    return setCookie(json({signedIn:false}),cfg,cfg.session,'',0);
  }
  const user=sessionHash && (await db.prepare(
    'SELECT a.owner,a.version,a.payload FROM tracker_sessions s JOIN tracker_accounts a ON a.owner=s.owner WHERE s.session_hash=? AND s.expires_at>?'
  ).bind(sessionHash,Date.now()).all()).results[0];
  if(!user) return read?json({enabled:true,signedIn:false}):json({error:'Sign in again'},401);
  // The tag binds an edit to the same browser session that loaded the records.
  const tag=await digestToken('tracker:'+token);
  if(read) return json({enabled:true,signedIn:true,tag,records:JSON.parse(user.payload),version:user.version});
  const data=await readTrackerBody(request);
  if(!data || !Number.isSafeInteger(data.version)) return json({error:'Invalid tracker data'},400);
  if(data.tag!==tag || user.version!==data.version) return json({error:'Reload tracker'},409);
  const records=cleanTracker(data.records);
  if(!records) return json({error:'Invalid records'},400);
  const result=await db.prepare('UPDATE tracker_accounts SET payload=?,version=version+1 WHERE owner=? AND version=? AND EXISTS (SELECT 1 FROM tracker_sessions WHERE session_hash=? AND expires_at>? AND owner=?)')
    .bind(JSON.stringify(records),user.owner,user.version,sessionHash,Date.now(),user.owner).run();
  return result.meta?.changes===1 ? json({version:user.version+1}) : json({error:'Reload tracker'},409);
}
export { trackerRoute };
