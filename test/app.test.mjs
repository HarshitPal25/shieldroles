import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  workerFetch, getIndex, normalized, officialLink, classify, experience, certificationTags,
  collectSource, feedUrl, isFreshlyChecked, isLongOpen, filteredJobs, queryState, statsCsv,
  authorizedRefresh, escapeHtml, refreshFeeds, compareObservations, dedupe, relativePublished
} from '../dist/server/index.js';
import {openLocalDatabase} from '../scripts/local-db.mjs';

const registry=JSON.parse(readFileSync(new URL('../data/sources.json',import.meta.url),'utf8'));
const source=id=>registry.find(row=>row.id===id);
const index=await getIndex();
const greenhouse=source('gh-cloudsek');
const lever=source('lv-fam');
const ashby=source('as-menlo');
const smart=source('sr-experian');
const current=new Date().toISOString();
function mockFeed(body) {
  return async()=>new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
}
function request(path,options) {return new Request('https://shieldroles.example'+path,options);}
function page(path) {return workerFetch(request(path));}

test('initial index distinguishes direct API observations from unconfirmed referrals',()=>{
  assert.ok(index.jobs.length>=20);
  assert.equal(new Set(index.jobs.map(job=>job.id)).size,index.jobs.length);
  assert.ok(index.jobs.some(job=>job.checkedAt===null));
  assert.ok(index.jobs.some(job=>job.checkedAt&&job.dateKind==='First published'));
  assert.ok(index.jobs.filter(job=>job.checkedAt).every(job=>job.postedAt?['First published','Latest publication','Released'].includes(job.dateKind):job.dateKind==='Unknown'));
  assert.ok(index.jobs.every(job=>officialLink(source(job.source),job.url)===job.url));
  assert.ok(new Set(index.jobs.map(job=>job.platform)).size>=7);
});
test('classification recognizes application security, SOC and IAM',()=>{
  assert.equal(classify('Product Security Engineer'),'Application security');
  assert.equal(classify('SOC Analyst'),'SOC & incident response');
  assert.equal(classify('IAM Engineer'),'Identity & access');
  assert.equal(experience('Security Engineer Intern'),'Internship');
  assert.equal(experience('Security Engineer','2 years of experience'),'Junior');
  assert.equal(experience('Security Engineer'),'Unspecified');
});
test('certification matching uses word boundaries and named certification CC',()=>{
  assert.deepEqual(certificationTags('Experience with OSCP, Security+ and CISSP. Certified in Cybersecurity (CC).'),['Security+','OSCP','CISSP','CC']);
  assert.deepEqual(certificationTags('corporate account and accessibility'),[]);
});
test('only security roles in India qualify',()=>{
  const base={title:'Security Engineer',location:'Bengaluru, India',url:'https://job-boards.greenhouse.io/cloudsek/jobs/123'};
  assert.ok(normalized(greenhouse,base,current));
  assert.equal(normalized(greenhouse,{...base,title:'Sales Engineer'},current),null);
  assert.equal(normalized(greenhouse,{...base,title:'Physical Security Officer'},current),null);
  assert.equal(normalized(greenhouse,{...base,location:'London, UK'},current),null);
  assert.equal(normalized(greenhouse,{...base,location:'Remote'},current),null);
});
test('official employer links are restricted to HTTPS and source-owned paths',()=>{
  const good='https://job-boards.greenhouse.io/cloudsek/jobs/123';
  assert.equal(officialLink(greenhouse,good+'?utm_source=test'),good);
  assert.equal(officialLink(greenhouse,'http://job-boards.greenhouse.io/cloudsek/jobs/123'),null);
  assert.equal(officialLink(greenhouse,'https://example.org/cloudsek/jobs/123'),null);
  assert.equal(officialLink(greenhouse,'https://job-boards.greenhouse.io/other/jobs/123'),null);
});
test('Okta and Rubrik retain direct employer job links and validate their posting IDs',()=>{
  const okta=source('gh-okta');
  const oktaLink='https://www.okta.com/company/careers/job-listing/?gh_jid=8505874';
  assert.equal(officialLink(okta,oktaLink),oktaLink);
  assert.equal(officialLink(okta,'https://job-boards.greenhouse.io/okta/jobs/8505874'),oktaLink);
  assert.equal(officialLink(okta,oktaLink+'&utm_source=example'),oktaLink);
  assert.equal(officialLink(okta,'https://www.okta.com/company/careers/job-listing/?gh_jid=8505874&gh_jid=8505863'),null);
  assert.equal(officialLink(okta,'https://www.okta.com/another-page?gh_jid=8505874'),null);
  assert.equal(officialLink(source('gh-rubrik'),'https://www.rubrik.com/company/careers/departments/job.8370650?gh_jid=8370650'),'https://www.rubrik.com/company/careers/departments/job.8370650?gh_jid=8370650');
  assert.equal(officialLink(source('gh-rubrik'),'https://www.rubrik.com/company/careers/departments/job.8370650?gh_jid=7956918'),null);
  const oldId=normalized(okta,{title:'Security Engineer',location:'Bengaluru',url:'https://job-boards.greenhouse.io/okta/jobs/8505874'},current).id;
  assert.equal(oldId,normalized(okta,{title:'Security Engineer',location:'Bengaluru',url:oktaLink},current).id);
});
test('feed requests use fixed provider URLs',()=>{
  assert.equal(new URL(feedUrl(greenhouse)).hostname,'boards-api.greenhouse.io');
  assert.equal(new URL(feedUrl(lever)).hostname,'api.lever.co');
  assert.equal(new URL(feedUrl(ashby)).hostname,'api.ashbyhq.com');
  assert.equal(new URL(feedUrl(smart)).hostname,'api.smartrecruiters.com');
  assert.throws(()=>feedUrl({...greenhouse,key:'invalid key'}));
});
test('Greenhouse adapter distinguishes publish date from update date',async()=>{
  const jobs=await collectSource(greenhouse,{},mockFeed({jobs:[
    {id:123,title:'Application Security Engineer',location:{name:'Mumbai, India'},first_published:'2025-01-01T00:00:00Z',updated_at:current,content:'Certification OSCP'},
    {id:124,title:'SOC Analyst',location:{name:'Pune, India'},updated_at:current},
    {id:125,title:'Network Engineer',location:{name:'Mumbai, India'}},
  ]}));
  assert.equal(jobs.length,2);
  assert.equal(jobs[0].postedAt,'2025-01-01T00:00:00.000Z');
  assert.equal(jobs[1].postedAt,null);
  assert.ok(jobs[0].certs.includes('OSCP'));
});
test('Greenhouse detail lookup retrieves first publication when list omits it',async()=>{
  const okta=source('gh-okta');
  const employerUrl='https://www.okta.com/company/careers/job-listing/?gh_jid=8505874';
  const first='2026-12-21T04:38:22-05:00';
  const calls=[];
  const jobs=await collectSource(okta,{},async url=>{
    calls.push(url);
    if(url.endsWith('/8505874')) return mockFeed({id:8505874,first_published:first,updated_at:current,absolute_url:employerUrl,content:'Application security. CISSP preferred.'})();
    return mockFeed({jobs:[{id:8505874,title:'Staff Software Engineer, Security Engineering',location:{name:'Bengaluru'},absolute_url:employerUrl,updated_at:current}]})();
  });
  assert.equal(calls.length,2);
  assert.equal(jobs[0].postedAt,'2026-12-21T09:38:22.000Z');
  assert.equal(jobs[0].url,employerUrl);
  assert.ok(jobs[0].certs.includes('CISSP'));
  assert.ok(jobs[0].detailCheckedAt);
});
test('Greenhouse enrichment has a fixed detail request budget and preserves all listings',async()=>{
  const entries=Array.from({length:9},(_,i)=>({id:900+i,title:'Security Engineer',location:{name:'Pune, India'},updated_at:current}));
  const calls=[];
  const result=await collectSource(greenhouse,{},async url=>{
    calls.push(url);
    if(url.includes('?content=false')) return mockFeed({jobs:entries})();
    return mockFeed({id:Number(url.split('/').at(-1)),first_published:current})();
  });
  assert.equal(calls.length,5);
  assert.equal(result.length,9);
  assert.equal(result.filter(job=>job.postedAt).length,4);
});
test('Lever adapter normalizes hosted URL and handles missing dates',async()=>{
  const jobs=await collectSource(lever,{},mockFeed([{text:'Security Engineer Intern',categories:{location:'Bengaluru'},hostedUrl:'https://jobs.lever.co/fampay/bbbbbfd2-1855-4991-82d5-84ef57607c24',workplaceType:'on-site',descriptionPlain:'Application security'}]));
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].level,'Internship');
  assert.equal(jobs[0].workplace,'On-site');
  assert.equal(jobs[0].postedAt,null);
});
test('Ashby adapter drops unlisted jobs and retains publication timestamp',async()=>{
  const base={title:'Senior Security Engineer',location:'India',jobUrl:'https://jobs.ashbyhq.com/menlosecurity/08dabbda-d7ea-4bbb-a734-dc77f7e5b9dd',publishedAt:current,isRemote:true};
  const jobs=await collectSource(ashby,{},mockFeed({jobs:[{...base,isListed:false},{...base,isListed:true}]}));
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].postedAt,current);
  assert.equal(jobs[0].workplace,'Remote');
});
test('SmartRecruiters adapter uses country and handles duplicate posting IDs',async()=>{
  const row={name:'Information Security Analyst',id:'744000165690719',location:{city:'Hyderabad',country:'in'},releasedDate:current};
  const jobs=await collectSource(smart,{},mockFeed({content:[row,row],totalFound:2}));
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].city,'Hyderabad');
  assert.equal(jobs[0].id,index.jobs.find(job=>job.source===smart.id).id);
});
test('unexpected HTTP or JSON feed failures reject without silently producing empty results',async()=>{
  await assert.rejects(collectSource(greenhouse,{},async()=>new Response('Unavailable',{status:503})));
  await assert.rejects(collectSource(greenhouse,{},mockFeed({unexpected:[]})));
  await assert.rejects(collectSource(greenhouse,{},async()=>new Response('not JSON',{headers:{'Content-Type':'text/html'}})));
});
test('all filters combine and missing publish dates do not count as recent',()=>{
  const matches=filteredJobs(index.jobs,queryState(new URL('https://example.com/?level=Internship&city=Bengaluru&category=Application+security')));
  assert.equal(matches.length,1);
  assert.equal(matches[0].company,'Fam');
  const recent=filteredJobs(index.jobs,queryState(new URL('https://example.com/?date=week')));
  assert.ok(recent.every(job=>job.postedAt && Date.parse(job.postedAt)>=Date.now()-7*24*3600000));
});
test('newest listings use true publish date and place unknown dates after known dates',()=>{
  const jobs=filteredJobs(index.jobs,queryState(new URL('https://example.com/')));
  const known=jobs.filter(job=>job.postedAt);
  for(let i=1;i<known.length;i++) assert.ok(Date.parse(known[i-1].postedAt)>=Date.parse(known[i].postedAt));
  assert.ok(jobs.slice(known.length).every(job=>job.postedAt===null));
  const okta=jobs.find(job=>job.url.endsWith('gh_jid=8505874'));
  assert.equal(okta.postedAt,'2026-12-21T09:38:22.000Z');
  assert.equal(relativePublished(okta.postedAt,Date.parse(okta.postedAt)+7*3600000),'7h ago');
});
test('job title navigates directly to the employer and a separate details page remains available',async()=>{
  const result=await page('/?company=Okta');
  const body=await result.text();
  assert.match(body,/<h3><a href="https:\/\/www\.okta\.com\/company\/careers\/job-listing\/\?gh_jid=8505874" target="_blank" rel="noopener noreferrer">Staff Software Engineer, Security Engineering/);
  assert.match(body,/class="details-link" href="\/jobs\/gh-okta-/);
});
test('stale and fresh labels rely on observed timestamps',()=>{
  assert.equal(isLongOpen({postedAt:null}),false);
  assert.equal(isLongOpen({postedAt:'2020-01-01T00:00:00Z'}),true);
  assert.equal(isFreshlyChecked({checkedAt:current}),true);
  assert.equal(isFreshlyChecked({checkedAt:'2020-01-01T00:00:00Z'}),false);
});
test('main pages and every unique job and company detail route resolve',async()=>{
  for(const path of ['/','/jobs','/insights','/sources','/tracker','/privacy','/feed.xml','/sitemap.xml','/api/stats','/stats.csv','/robots.txt','/app.js','/style.css',...index.jobs.map(j=>'/jobs/'+j.id)]) {
    const result=await page(path);
    assert.equal(result.status,200,path);
    assert.ok((await result.text()).length>0,path);
  }
  for(const company of new Set(index.jobs.map(j=>j.company))) {
    const key=company.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    assert.equal((await page('/company/'+key)).status,200);
  }
});
test('invalid job paths and unsupported methods have correct status',async()=>{
  assert.equal((await page('/jobs/nonexistent')).status,404);
  assert.equal((await workerFetch(request('/',{method:'POST'}))).status,405);
  assert.equal((await workerFetch(request('/internal/refresh',{method:'GET'}))).status,405);
  assert.equal((await workerFetch(request('/internal/refresh',{method:'POST'}))).status,401);
  assert.equal((await page('/?q='+ 'a'.repeat(2100))).status,414);
});
test('security headers are consistent on successful and error responses',async()=>{
  for(const path of ['/','/app.js','/api/stats','/nonexistent']) {
    const result=await page(path);
    assert.match(result.headers.get('content-security-policy'),/frame-ancestors 'none'/);
    assert.match(result.headers.get('content-security-policy'),/script-src 'self'/);
    assert.equal(result.headers.get('x-content-type-options'),'nosniff');
    assert.equal(result.headers.get('x-frame-options'),'DENY');
    assert.ok(result.headers.get('strict-transport-security'));
    assert.equal(result.headers.get('access-control-allow-origin'),null);
  }
});
test('HTML output encodes punctuation in search and job titles',async()=>{
  assert.equal(escapeHtml('A & B "quoted" <tag>'),'A &amp; B &quot;quoted&quot; &lt;tag&gt;');
  const result=await page('/?q='+encodeURIComponent('Research "A & B"'));
  assert.match(await result.text(),/Research &quot;A &amp; B&quot;/);
});
test('refresh secret is required, and valid secrets are accepted without appearing in output',async()=>{
  const secret='test-only-credential-00000000000000000000';
  const req=request('/internal/refresh',{method:'POST',headers:{authorization:'Bearer '+secret}});
  assert.equal(await authorizedRefresh(req,{REFRESH_SECRET:secret}),true);
  assert.equal(await authorizedRefresh(req,{REFRESH_SECRET:'another-test-credential-0000000000000000'}),false);
  assert.equal(await authorizedRefresh(req,{}),false);
  const result=await workerFetch(req,{REFRESH_SECRET:secret});
  assert.equal(result.status,200);
  assert.equal((await result.json()).status,'unavailable');
});
test('CSV aggregate output quotes text cells and formula-like prefixes',()=>{
  const csv=statsCsv({...index,jobs:[{...index.jobs[0],company:'=example'}]});
  assert.match(csv,/"'=example"/);
});
test('durable cache replaces a successful source snapshot and retains a failed source snapshot',async()=>{
  const db=openLocalDatabase(':memory:');
  try {
    const job=normalized(greenhouse,{title:'Security Engineer',location:'Mumbai, India',url:'https://job-boards.greenhouse.io/cloudsek/jobs/123'},current);
    await db.prepare('INSERT INTO feeds(source_id,attempted_at,checked_at,payload,state) VALUES(?,?,?,?,?)').bind(greenhouse.id,Date.now(),Date.now(),JSON.stringify([job]),'failed').run();
    const updated=await getIndex({DB:db});
    assert.equal(updated.jobs.find(j=>j.source===greenhouse.id).id,job.id);
    assert.equal(updated.sources.find(s=>s.id===greenhouse.id).state,'failed');
    await db.prepare('INSERT INTO refresh_lock(id,expires_at) VALUES(1,?)').bind(Date.now()+60_000).run();
    assert.equal((await refreshFeeds({DB:db})).status,'busy');
  } finally { db.close(); }
});
test('a newly verified API snapshot is visible above an older local cache',async()=>{
  const db=openLocalDatabase(':memory:');
  try {
    const okta=source('gh-okta');
    const old=normalized(okta,{title:'Security Engineer',location:'Bengaluru',url:'https://job-boards.greenhouse.io/okta/jobs/123'},'2026-12-20T00:00:00Z');
    await db.prepare('INSERT INTO feeds(source_id,attempted_at,checked_at,payload,state) VALUES(?,?,?,?,?)').bind(okta.id,Date.parse(old.checkedAt),Date.parse(old.checkedAt),JSON.stringify([old]),'ok').run();
    const updated=await getIndex({DB:db});
    assert.ok(updated.jobs.some(job=>job.url.endsWith('gh_jid=8505874')));
    assert.ok(updated.jobs.some(job=>job.url.endsWith('gh_jid=123')));
    assert.ok(Date.parse(updated.sources.find(row=>row.id===okta.id).checkedAt)>Date.parse(old.checkedAt));
  } finally {db.close();}
});
test('HEAD returns headers without content',async()=>{
  const result=await workerFetch(request('/',{method:'HEAD'}));
  assert.equal(result.status,200);
  assert.equal(await result.text(),'');
});
test('repeated observations preserve first seen time and identify a changed publish date',()=>{
  const before={...index.jobs[0],postedAt:'2026-04-01T00:00:00Z',checkedAt:'2026-04-02T00:00:00Z'};
  const after={...before,postedAt:'2026-05-01T00:00:00Z',checkedAt:current};
  const [result]=compareObservations([after],[before]);
  assert.equal(result.firstSeenAt,before.checkedAt);
  assert.equal(result.possibleRepost,true);
  assert.equal(compareObservations([before],[before])[0].possibleRepost,false);
  assert.equal(compareObservations([result],[result])[0].possibleRepost,true);
});
test('deduplication chooses confirmed cross-source duplicate and retains distinct requisitions',()=>{
  const job=index.jobs[0];
  const newer={...job,id:'other-source-id',source:'different-source',checkedAt:current};
  assert.deepEqual(dedupe([job,newer]),[newer]);
  assert.equal(dedupe([job,{...job,id:'distinct-requisition'}]).length,2);
});
test('refresh batch writes live observations and reports individual feed failures',async()=>{
  const db=openLocalDatabase(':memory:');
  try {
    const result=await refreshFeeds({DB:db},2,async url=>{
      if(url.includes('/cloudsek/')) return mockFeed({jobs:[{id:123,title:'Security Engineer',location:{name:'Pune, India'}}]})();
      return new Response('Unavailable',{status:503});
    });
    assert.equal(result.checked,2);
    assert.equal(result.succeeded,1);
    assert.equal(result.failed,1);
    const updated=await getIndex({DB:db});
    assert.equal(updated.jobs.filter(job=>job.source===greenhouse.id).length,1);
    assert.equal(updated.jobs.find(job=>job.source===greenhouse.id).city,'Pune');
    assert.equal(updated.sources.find(row=>row.id==='gh-imc').state,'failed');
  } finally {db.close();}
});
