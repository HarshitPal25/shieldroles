import test from 'node:test';
import assert from 'node:assert/strict';
import {getIndex,feedUrl,collectSource,normalized,dedupe,workerFetch,officialLink} from '../dist/server/index.js';
import {openLocalDatabase} from '../scripts/local-db.mjs';
import {refreshDue} from '../scripts/local-refresh.mjs';
const {sources}=await getIndex();
const source=id=>sources.find(s=>s.id===id);
const reply=data=>Response.json(data);
const current=new Date().toISOString();
const future=Date.now()+86400000;
const him=source('search-himalayas');
const himRow={title:'Senior Product Security Engineer',companyName:'Employer',locationRestrictions:['India'],
  applicationLink:'https://himalayas.app/companies/employer/jobs/security-engineer?utm_source=api',
  pubDate:Math.floor(Date.now()/1000),expiryDate:Math.floor(future/1000)};
test('job search providers preserve attribution, filter location and expiry, and distinguish an update',async()=>{
  const rows=await collectSource(him,{},async url=>{
    assert.equal(new URL(url).searchParams.get('country'),'IN');
    return reply({jobs:[himRow,himRow,{...himRow,applicationLink:himRow.applicationLink+'2',expiryDate:1},
      {...himRow,applicationLink:himRow.applicationLink+'3',locationRestrictions:['US']},
      {...himRow,applicationLink:'https://example.org/jobs/invalid'}]});
  });
  assert.equal(rows.length,1);
  assert.equal(rows[0].postedAt,null);
  assert.ok(rows[0].sourceUpdatedAt);
  assert.equal(rows[0].company,himRow.companyName);
  assert.equal(rows[0].url,himRow.applicationLink);
  assert.equal(officialLink(him,'https://himalayas.app/?redirect=a'),null);
  const db=openLocalDatabase(':memory:');
  try {
    await db.prepare('INSERT INTO feeds(source_id,attempted_at,checked_at,payload,state) VALUES(?,?,?,?,?)')
      .bind(him.id,Date.now(),Date.now(),JSON.stringify(rows),'ok').run();
    const text=async path=>(await workerFetch(new Request('https://example.org'+path),{DB:db})).text();
    const page=await text('/?platform=Himalayas');
    assert.match(page,/Via <a href="https:\/\/himalayas.app\/"/);
    assert.ok(page.includes(himRow.applicationLink));
    assert.ok((await text('/company/employer')).includes(himRow.title));
    for(const path of ['/sitemap.xml','/feed.xml']) assert.ok(!(await text(path)).includes(rows[0].id));
    await db.prepare('UPDATE feeds SET checked_at=?').bind(Date.now()-26*3600000).run();
    assert.ok(!(await getIndex({DB:db})).jobs.some(j=>j.market));
  } finally {db.close();}
});
test('Jobicy reads the next cursor and skips jobs with no explicit India eligibility',async()=>{
  let requests=0;
  const row={jobTitle:'SOC L3 Analyst',url:'https://jobicy.com/jobs/1234-soc',companyName:'Security Co',jobGeo:'India',pubDate:current};
  const found=await collectSource(source('search-jobicy'),{},async url=>{
    if(++requests===1) return reply({jobs:[{...row,jobGeo:'APAC'}],hasMore:true,nextCursor:'a+b'});
    assert.equal(new URL(url).searchParams.get('cursor'),'a+b');
    return reply({jobs:[row]});
  });
  assert.equal(found.length,1);
  assert.equal(found[0].postedAt,current);
  assert.equal(found[0].category,'SOC & incident response');
});
test('JobsForce agency results stay confidential and deduplicate across queries',async()=>{
  const results=[{hiring:{type:'agency',name:'Recruiter'},location:{city:'Delhi',country:'India'},
    title:'VAPT intern',url:'https://jobsforceindia.com/jobs/vapt-intern',posted_date:'2026-01-02',valid_through:'2099-01-02'}];
  const found=await collectSource(source('search-jobsforce'),{},async()=>reply({results}));
  assert.equal(found.length,1);
  assert.equal(found[0].company,'Confidential employer via JobsForce India');
  assert.equal(found[0].level,'Internship');
});
test('Jooble stays inactive without its secret and uses bounded India searches with one',async()=>{
  const jooble=source('search-jooble');
  assert.equal(jooble.state,'key');
  let calls=0;
  const fetcher=async(url,options)=>{
    calls++;
    assert.equal(new URL(url).hostname,'jooble.org');
    assert.equal(options.method,'POST');
    assert.equal(JSON.parse(options.body).location,'India');
    return reply({jobs:[{title:'SailPoint Architect',link:'https://in.jooble.org/jdp/123',company:'Test',location:'Pune',updated:current}]});
  };
  await assert.rejects(collectSource(jooble,{},fetcher));
  assert.equal(calls,0);
  const found=await collectSource(jooble,{JOOBLE_IN_API_KEY:'fixture-key'},fetcher);
  assert.equal(calls,6);
  assert.equal(found.length,1);
  assert.equal(found[0].postedAt,null);
  assert.equal(found[0].category,'Identity & access');
  assert.ok(!JSON.stringify(found).includes('fixture-key'));
});
test('SmartRecruiters scopes to India, employer links win across matching city names',()=>{
  assert.equal(new URL(feedUrl(source('sr-experian'))).searchParams.get('country'),'in');
  const direct=normalized(source('gh-okta'),{title:'Security Analyst',location:'Bengaluru',url:'https://job-boards.greenhouse.io/okta/jobs/123'},current);
  const market=normalized(him,{title:'Security Analyst',company:'Okta',location:'Bangalore, India',url:himRow.applicationLink},current);
  assert.deepEqual(dedupe([market,direct]),[direct]);
  assert.equal(normalized(source('gh-okta'),{...direct,location:'Indianapolis, IN'},current),null);
});
test('a local refresh drains eligible sources and respects the next two-hour interval',async()=>{
  const db=openLocalDatabase(':memory:');
  const fake=async url=>{
    if(url.includes('lever.co')) return reply([]);
    if(url.includes('smartrecruiters.com')) return reply({content:[]});
    return reply({jobs:[],results:[]});
  };
  try {
    const result=await refreshDue({DB:db},fake);
    assert.equal(result.checked,sources.filter(s=>s.key || (s.market && s.state!=='key')).length);
    assert.equal(result.failed,0);
    assert.equal((await refreshDue({DB:db},fake)).checked,0);
  } finally {db.close();}
});
