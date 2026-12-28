import test from 'node:test';
import assert from 'node:assert/strict';
import {workerFetch,trackerRoute} from '../dist/server/index.js';
import {openLocalDatabase} from '../scripts/local-db.mjs';

const origin='https://board.example';
const request=(path,options={})=>new Request(origin+path,options);
const testEnv=db=>({DB:db,APP_ORIGIN:origin,GOOGLE_CLIENT_ID:'test.apps.googleusercontent.com',GOOGLE_CLIENT_SECRET:'test-secret'});
const sample={id:'gh-test-123',title:'Security Analyst',category:'GRC',company:'Company',location:'India',stage:'Applied'};
const read=async(env,cookie)=> (await workerFetch(request('/api/tracker',{headers:{cookie}}),env)).json();
function write(env,cookie,body,path='/api/tracker',requestOrigin=origin) {
  return workerFetch(request(path,{method:'POST',headers:{origin:requestOrigin,cookie,'content-type':'application/json','x-shieldroles':'tracker'},body:JSON.stringify(body)}),env);
}
async function login(env,sub) {
  const init=await workerFetch(request('/auth/google'),env);
  assert.equal(init.status,303);
  const auth=new URL(init.headers.get('location'));
  assert.equal(auth.origin,'https://accounts.google.com');
  assert.equal(auth.searchParams.get('redirect_uri'),origin+'/auth/google/callback');
  assert.equal(auth.searchParams.get('code_challenge_method'),'S256');
  const cookie=init.headers.get('set-cookie').split(';')[0];
  assert.match(cookie,/^__Host-shieldroles-login=/);
  const callback=request('/auth/google/callback?code=fixture&state='+auth.searchParams.get('state'),{headers:{cookie}});
  const calls=[];
  const result=await trackerRoute(callback,env,async(url,options)=>{
    calls.push(url);
    if(url==='https://oauth2.googleapis.com/token') {
      assert.equal(options.body.get('code_verifier'),cookie.split('=')[1]);
      assert.equal(options.body.get('client_secret'),env.GOOGLE_CLIENT_SECRET);
      return Response.json({access_token:'sample-access',token_type:'Bearer'});
    }
    assert.equal(options.headers.Authorization,'Bearer sample-access');
    return Response.json({sub});
  });
  assert.deepEqual(calls,['https://oauth2.googleapis.com/token','https://openidconnect.googleapis.com/v1/userinfo']);
  assert.equal(result.headers.get('location'),'/tracker');
  const session=result.headers.getSetCookie().find(value=>value.startsWith('__Host-shieldroles-session='));
  assert.match(session,/HttpOnly; SameSite=Lax; Secure/);
  return session.split(';')[0];
}
test('public browsing and guest mode work without Google credentials',async()=>{
  assert.deepEqual(await read({},''),{enabled:false,signedIn:false});
  assert.equal((await workerFetch(request('/auth/google'),{})).status,404);
  assert.equal((await workerFetch(request('/tracker'),{})).status,200);
  const db=openLocalDatabase(':memory:');
  try {
    const env=testEnv(db);
    assert.deepEqual(await read(env,''),{enabled:true,signedIn:false});
    assert.equal((await write(env,'',{})).status,401);
    assert.equal((await workerFetch(request('/auth/google'),{...env,APP_ORIGIN:'https://different.example'})).status,404);
    const result=await trackerRoute(request('/auth/google/callback?code=cancelled'),env,async()=>{throw new Error('Unexpected request');});
    assert.equal(result.headers.get('location'),'/tracker?login=failed');
  } finally {db.close();}
});
test('optional Google sync shares records across devices for one account and isolates other accounts',async()=>{
  const db=openLocalDatabase(':memory:');
  try {
    const env=testEnv(db);
    const one=await login(env,'alice');
    const two=await login(env,'alice');
    const other=await login(env,'bob');
    const start=await read(env,one);
    assert.deepEqual(start.records,[]);
    assert.ok(!JSON.stringify(start).includes('alice'));
    const stale=await read(env,two);
    const payload={...start,records:[{...sample,url:'unneeded'}]};
    assert.equal((await write(env,one,payload)).status,200);
    assert.deepEqual((await read(env,two)).records,[sample]);
    assert.deepEqual((await read(env,other)).records,[]);
    assert.equal((await write(env,other,payload)).status,409);
    assert.equal((await write(env,two,stale)).status,409);
    const fresh=await read(env,two);
    assert.equal((await write(env,two,{...fresh,records:[]})).status,200);
    assert.deepEqual((await read(env,one)).records,[]);
    assert.equal((await write(env,one,{},'/auth/logout')).status,200);
    assert.equal((await read(env,one)).signedIn,false);
    assert.equal((await read(env,two)).signedIn,true);
    await db.prepare('UPDATE tracker_sessions SET expires_at=0').run();
    assert.equal((await read(env,two)).signedIn,false);
  } finally {db.close();}
});
test('tracker updates require the configured origin, allowed fields, stages and size bounds',async()=>{
  const db=openLocalDatabase(':memory:');
  try {
    const env=testEnv(db);
    const cookie=await login(env,'alice');
    const state=await read(env,cookie);
    assert.equal((await write(env,cookie,state,'/api/tracker','https://different.example')).status,403);
    for(const records of [[{...sample,stage:'Unknown'}],[sample,sample],[{...sample,title:'x'.repeat(530000)}]]) {
      assert.equal((await write(env,cookie,{...state,records})).status,400);
    }
    assert.deepEqual((await read(env,cookie)).records,[]);
  } finally {db.close();}
});
