import test from 'node:test';
import assert from 'node:assert/strict';
import {openLocalDatabase} from '../scripts/local-db.mjs';
import {getIndex,refreshBoard,workerFetch} from '../dist/server/index.js';

const origin='https://jobs.example';
const endpoint=origin+'/api/jobs/refresh';
const headers={origin,'X-ShieldRoles':'listings'};
const request=(extra={})=>new Request(endpoint,{method:'POST',headers:{...headers,...extra}});
const snapshot=async env=>(await workerFetch(new Request(origin+'/?company=CloudSEK'),env)).text();
async function setup(t) {
  const DB=openLocalDatabase(':memory:');
  t.after(()=>DB.close());
  const {sources}=await getIndex();
  const recent=Date.now()-5000;
  for(const source of sources.filter(s=>s.market||s.key)) {
    await DB.prepare("INSERT INTO feeds(source_id,attempted_at,state) VALUES(?,?,'ok')")
      .bind(source.id,recent).run();
  }
  await DB.prepare("UPDATE feeds SET attempted_at=? WHERE source_id='gh-cloudsek' OR source_id='search-jooble'")
    .bind(Date.now()-120000).run();
  return {DB,JOOBLE_IN_API_KEY:'sample-test-key'};
}
function example(id,title) {
  return {id,title,location:{name:'Bengaluru, India'},first_published:new Date().toISOString()};
}
test('a reload checks recent employer feeds, reflects additions and closures and protects market quotas',async t=>{
  const env=await setup(t);
  let listing=example(1001,'First SOC Analyst');
  const calls=[];
  const api=async url=>{
    calls.push(url);
    assert.ok(url.includes('/boards/cloudsek/'));
    return Response.json(url.includes('/jobs/')?listing:{jobs:[listing]});
  };
  const first=await refreshBoard(request(),env,api);
  assert.equal(first.headers.get('cache-control'),'no-store');
  const result=await first.json();
  assert.equal(result.succeeded,1);
  assert.equal(result.remaining,0);
  assert.match(await snapshot(env),/First SOC Analyst/);
  const count=calls.length;
  const same=await (await refreshBoard(request({'X-Board-Start':String(Date.now()+1000000)}),env,api)).json();
  assert.equal(same.checked,0);
  assert.equal(calls.length,count);
  await env.DB.prepare("UPDATE feeds SET attempted_at=? WHERE source_id='gh-cloudsek'").bind(Date.now()-65000).run();
  listing=example(1002,'Second SOC Analyst');
  assert.equal((await (await refreshBoard(request(),env,api)).json()).succeeded,1);
  const updated=await snapshot(env);
  assert.match(updated,/Second SOC Analyst/);
  assert.doesNotMatch(updated,/First SOC Analyst/);
  assert.match(updated,/Last feed check .* IST/);
  assert.match(updated,/id="check-jobs"/);
  assert.match(updated,/id="job-results"/);
});
test('sharing a running check and network failures leave listings intact',async t=>{
  const env=await setup(t);
  const initial=await snapshot(env);
  const blocked=await refreshBoard(request(),env,async()=>{
    throw new TypeError('network',{cause:{code:'EACCES'}});
  });
  assert.equal((await blocked.json()).status,'unavailable');
  assert.equal(await snapshot(env),initial);
  let release;
  const wait=new Promise(resolve=>{release=resolve;});
  const first=refreshBoard(request(),env,async()=>{await wait;return new Response('',{status:503});});
  await new Promise(resolve=>setImmediate(resolve));
  const other=await refreshBoard(request(),env,async()=>assert.fail('Concurrent request repeated the feed'));
  assert.equal((await other.json()).status,'busy');
  release();
  assert.equal((await (await first).json()).failed,1);
  assert.equal(await snapshot(env),initial);
  const retry=await refreshBoard(request(),env,async()=>assert.fail('Failed provider was called too soon'));
  assert.equal((await retry.json()).checked,0);
});
test('refresh endpoint requires a same-origin browser action and supports offline previews',async t=>{
  const env=await setup(t);
  assert.equal((await workerFetch(new Request(endpoint),env)).status,405);
  assert.equal((await workerFetch(request({origin:'https://elsewhere.example'}),env)).status,403);
  assert.equal((await workerFetch(request({'X-ShieldRoles':'wrong'}),env)).status,403);
  assert.equal((await workerFetch(request({'X-Board-Start':'abc'}),env)).status,400);
  assert.equal((await (await workerFetch(request(),{...env,OFFLINE:true})).json()).status,'unavailable');
});
test('a visitor walks all eligible batches once under a single time cutoff',async t=>{
  const env=await setup(t);
  const before=Date.now()-300000;
  await env.DB.prepare("UPDATE feeds SET attempted_at=? WHERE source_id LIKE 'gh-%'").bind(before).run();
  const sources=(await getIndex(env)).sources.filter(s=>s.platform==='Greenhouse');
  const calls=new Set();
  let result,total=0;
  do {
    const req=request(result?{'X-Board-Start':String(result.startedAt)}:{});
    result=await (await refreshBoard(req,env,async url=>{
      assert.ok(!calls.has(url));
      calls.add(url);
      return Response.json({jobs:[]});
    })).json();
    assert.ok(result.checked<=4);
    total+=result.checked;
    assert.equal(result.remaining,sources.length-total);
  } while(result.remaining);
  assert.equal(total,sources.length);
  assert.equal(calls.size,sources.length);
});
