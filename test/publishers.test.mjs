import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getIndex,collectSource,refreshFeeds,officialLink,normalized,workerFetch,filteredJobs,queryState} from '../dist/server/index.js';
import {openLocalDatabase} from '../scripts/local-db.mjs';
const index=await getIndex();
const find=id=>index.sources.find(s=>s.id===id);
const page=(path,env={})=>workerFetch(new Request('https://example.com'+path),env);
const current=new Date().toISOString();
const key='sample-provider-key';
const links={
  linkedin:'https://in.linkedin.com/jobs/view/security-analyst-1234567',
  indeed:'https://in.indeed.com/viewjob?jk=2d50aed10000',
  naukri:'https://www.naukri.com/job-listings-security-analyst-bengaluru-150127000123',
  wellfound:'https://wellfound.com/jobs/123456-security-engineer',
  yc:'https://www.ycombinator.com/companies/sample/jobs/abc-security-engineer',
  instahyre:'https://www.instahyre.com/job-1234-security-engineer/',
  hiringcafe:'https://hiring.cafe/viewjob/a0bc123',
  flexjobs:'https://www.flexjobs.com/gjw/sample/security-analyst/123456'
};
test('all eight third-party boards stay external until access is configured per publisher',async()=>{
  const html=await (await page('/')).text();
  const sources=index.sources.filter(s=>s.publisher);
  assert.equal(sources.length,8);
  for(const source of sources) {
    assert.equal(source.state,'key');
    assert.ok(html.includes(source.company));
    const blocked=()=>assert.fail('Unapproved provider request');
    await assert.rejects(collectSource(source,{JSEARCH_API_KEY:key},blocked),/not enabled/);
    await assert.rejects(collectSource(source,{JSEARCH_PUBLISHERS:source.publisher},blocked),/not enabled/);
    assert.equal(officialLink(source,source.url),null);
    assert.equal(officialLink(source,links[source.publisher]),links[source.publisher]);
    assert.equal(officialLink(source,'https://example.com/jobs/123'),null);
  }
});
test('authorized discovery only keeps the selected publisher’s India cybersecurity positions',async()=>{
  const source=find('board-linkedin');
  const env={JSEARCH_API_KEY:key,JSEARCH_PUBLISHERS:'linkedin, wellfound'};
  const row={job_title:'SOC Analyst',employer_name:'Example Company',job_country:'IN',job_city:'Chennai',
    job_posted_at_datetime_utc:current,job_apply_link:links.indeed,apply_options:[{publisher:'LinkedIn',apply_link:links.linkedin}]};
  const fetcher=async(address,options)=>{
    const url=new URL(address);
    assert.equal(url.origin,'https://api.openwebninja.com');
    assert.equal(url.searchParams.get('country'),'in');
    assert.match(url.searchParams.get('query'),/India via LinkedIn/);
    assert.equal(options.headers['x-api-key'],key);
    assert.equal(options.redirect,'error');
    assert.ok(!address.includes(key));
    return Response.json({status:'OK',data:{jobs:[row,row,{...row,job_country:'US'},
      {...row,job_title:'Software Engineer'},{...row,job_title:'Security Guard'},
      {...row,job_title:'Hotel Security Officer'},{...row,apply_options:[]},
      {...row,job_city:'Dallas',job_country:'US',job_apply_link:links.linkedin+'9'}]}});
  };
  const results=await collectSource(source,env,fetcher);
  assert.equal(results.length,1);
  assert.equal(results[0].url,links.linkedin);
  assert.equal(results[0].company,row.employer_name);
  assert.equal(results[0].category,'SOC & incident response');
  assert.equal(results[0].postedAt,current);
  const db=openLocalDatabase(':memory:');
  try {
    await db.prepare('INSERT INTO feeds(source_id,attempted_at,checked_at,payload,state) VALUES(?,?,?,?,?)')
      .bind(source.id,Date.now(),Date.now(),JSON.stringify(results),'ok').run();
    const html=await (await page('/?platform=LinkedIn+Jobs',{DB:db,...env})).text();
    assert.ok(html.includes(links.linkedin));
    assert.ok(!html.includes(key));
    assert.ok(!(await (await page('/feed.xml',{DB:db,...env})).text()).includes(results[0].id));
    assert.ok(!(await (await page('/',{DB:db})).text()).includes(links.linkedin));
    assert.ok(!(await getIndex({DB:db})).jobs.some(j=>j.source===source.id));
  } finally {db.close();}
});
test('Remotive keeps worldwide and India roles, drops other regions and non-cyber work, credits original link',async()=>{
  const source=find('search-remotive');
  const sample={company_name:'Example Company',title:'Application Security Engineer',url:'https://remotive.com/remote-jobs/software-development/appsec-1234',
    publication_date:'2026-01-01T12:00:00',candidate_required_location:'Worldwide'};
  const result=await collectSource(source,{},async address=>{
    assert.equal(address,'https://remotive.com/api/remote-jobs');
    return Response.json({jobs:[sample,
      {...sample,title:'GRC Analyst',candidate_required_location:'India',url:sample.url+'1'},
      {...sample,candidate_required_location:'USA',url:sample.url+'2'},
      {...sample,candidate_required_location:'Worldwide except India',url:sample.url+'3'},
      {...sample,title:'Technical Account Manager',url:sample.url+'4'},
      {...sample,title:'Sales Executive - Cybersecurity',url:sample.url+'5'}]});
  });
  assert.equal(result.length,2);
  assert.equal(result[0].workplace,'Remote');
  assert.equal(result[0].postedAt,'2026-01-01T12:00:00.000Z');
  assert.equal(result[0].url,sample.url);
  assert.equal(officialLink(source,'https://remotive.com/remote-jobs'),null);
});
test('the check interval respects Remotive and opt-in publisher request budgets',async t=>{
  const db=openLocalDatabase(':memory:');
  t.after(()=>db.close());
  const env={DB:db,JSEARCH_API_KEY:key,JSEARCH_PUBLISHERS:'indeed'};
  for(const s of index.sources) await db.prepare("INSERT INTO feeds(source_id,attempted_at,state) VALUES(?,?,'ok')").bind(s.id,Date.now()).run();
  const age=(id,hours)=>db.prepare('UPDATE feeds SET attempted_at=? WHERE source_id=?').bind(Date.now()-hours*3600000,id).run();
  await age('search-remotive',5);
  await age('board-indeed',11);
  const calls=[];
  const fetcher=async url=>{calls.push(url);return Response.json({data:{jobs:[]},jobs:[]});};
  assert.equal((await refreshFeeds(env,4,fetcher,Date.now())).checked,0);
  await age('search-remotive',6.1);
  await age('board-indeed',12.1);
  assert.equal((await refreshFeeds(env,4,fetcher,Date.now())).succeeded,2);
  assert.equal(calls.length,2);
});
test('YC filter uses the employer registry and works with existing search and location filters',async()=>{
  const query=queryState(new URL('https://example.com/?group=yc&city=Bengaluru'));
  const found=filteredJobs(index.jobs,query);
  assert.ok(found.length>0);
  assert.ok(found.every(j=>j.city==='Bengaluru'&&find(j.source).yc));
  assert.ok(found.some(j=>j.company==='Emergent Labs'));
  const html=await (await page('/?group=yc')).text();
  assert.ok(html.includes('YC-backed'));
  assert.ok(html.includes('emergentlabsinc/jobs/4403175009'));
  assert.ok(!html.includes('gh_jid=8505874'));
  const asset=await page('/skyline.svg');
  assert.match(asset.headers.get('content-type'),/image\/svg/);
  assert.ok(!(await asset.text()).includes('<script'));
});
test('exclude non-cyber uses of security and retain specialised titles',()=>{
  const source=find('gh-okta');
  const role=title=>normalized(source,{title,location:'India',url:'https://job-boards.greenhouse.io/okta/jobs/1234'},current);
  for(const title of ['Security Officer','Airport Security Manager','Campus Security Coordinator','Cockpit Domain (Safety & Security)','Cybersecurity Presales','Security Marketing Manager','Social Security Executive']) assert.equal(role(title),null);
  for(const title of ['Cyber Ark transformation lead','Information Security Officer','AI Security Engineer','Security Operations Manager','Application Security Analyst','Senior SOC Analyst']) assert.ok(role(title));
});
