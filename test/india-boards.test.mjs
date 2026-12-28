import test from 'node:test';
import assert from 'node:assert/strict';
import {collectSource,getIndex,refreshFeeds,INDIA_BOARD_IDS,workerFetch} from '../dist/server/index.js';
import {openLocalDatabase} from '../scripts/local-db.mjs';

const {sources}=await getIndex();
const [indeed,naukri,himalayas]=INDIA_BOARD_IDS.map(id=>sources.find(s=>s.id===id));
const credentials={SEARCHAPI_KEY:'test-search-key'};
const one={job_id:'ab123456789abcde',title:'SOC Analyst',company_name:'Sample Labs',country:'IN',
  location:'Hyderabad, Telangana',job_types:['Internship'],date:'2026-01-21',posted_at:'Today',
  apply_link:'https://www.indeed.com/applystart?jk=ab123456789abcde',
  link:'https://in.indeed.com/viewjob?jk=ab123456789abcde'};
const two={job_id:'170626000123',title:'Security Engineer',company_name:'Sample Technologies',
  location:'Hyderabad, Pune, Bengaluru',experience:{min:2,max:4},skills:['Cloud security','CISSP'],
  is_hybrid:true,date:'2026-01-20',link:'https://www.naukri.com/job-listings-security-engineer-170626000123'};
const third={title:'Application Security Engineer',companyName:'Remote Example',locationRestrictions:['India'],
  timezoneRestrictions:[5,5.5,6],guid:'sample-job',applicationLink:'https://himalayas.app/companies/example/jobs/security-engineer?utm_source=api',
  pubDate:Math.floor(Date.now()/1000)-60,expiryDate:Math.floor(Date.now()/1000)+3600,seniority:['Entry-level']};
const results=(engine,jobs)=>Response.json({search_metadata:{status:'Success'},search_parameters:{engine},jobs});

test('Indeed India uses a server header, exact dates and the stable job link',async()=>{
  const jobs=await collectSource(indeed,credentials,async(address,options)=>{
    const url=new URL(address);
    assert.equal(url.origin+url.pathname,'https://www.searchapi.io/api/v1/search');
    assert.equal(url.searchParams.get('engine'),'indeed_jobs');
    assert.equal(url.searchParams.get('gl'),'in');
    assert.equal(url.searchParams.get('q'),'cyber security');
    assert.equal(options.headers.Authorization,'Bearer test-search-key');
    assert.equal(options.redirect,'error');
    assert.ok(!address.includes(credentials.SEARCHAPI_KEY));
    return results('indeed_jobs',[{...one,link:one.link+'&from=search'},one,
      {...one,job_id:'another',link:one.link+'2'},
      {...one,job_id:'us',link:'https://www.indeed.com/viewjob?jk=us',country:'US'},
      {...one,job_id:'guard',link:'https://in.indeed.com/viewjob?jk=guard',title:'Security Guard'},
      {...one,job_id:'unknown',link:'https://in.indeed.com/viewjob?jk=unknown',date:'2026-02-30',title:'IAM Analyst'},
      {...one,job_id:'unrelated',link:'https://example.org/job/unrelated'}]);
  });
  assert.equal(jobs.length,2);
  const job=jobs.find(j=>j.url===one.link);
  assert.equal(job.category,'SOC & incident response');
  assert.equal(job.level,'Internship');
  assert.equal(job.postedAt,'2026-01-20T18:30:00.000Z');
  assert.equal(jobs.find(j=>j.title==='IAM Analyst').postedAt,null);
});

test('Naukri uses newest first, retains skills and checks the posting ID and region',async()=>{
  const jobs=await collectSource(naukri,credentials,async(address,options)=>{
    const params=new URL(address).searchParams;
    assert.equal(params.get('engine'),'naukri_jobs');
    assert.equal(params.get('sort_by'),'date');
    assert.equal(params.get('time_period'),'last_month');
    assert.equal(params.get('page'),'1');
    assert.equal(options.headers.Authorization,'Bearer test-search-key');
    return results('naukri_jobs',[two,{...two,link:two.link+'2'},
      {...two,link:'https://example.org/jobs/123'},
      {...two,job_id:'123',link:'https://www.naukri.com/job-listings-cloud-security-123',location:'Dubai'},
      {...two,title:'Data Engineer',job_id:'456',link:'https://www.naukri.com/job-listings-data-456'}]);
  });
  assert.equal(jobs.length,1);
  const [job]=jobs;
  assert.equal(job.url,two.link);
  assert.equal(job.location,two.location);
  assert.equal(job.workplace,'Hybrid');
  assert.equal(job.level,'Junior');
  assert.equal(job.category,'Cloud security');
  assert.deepEqual(job.certs,['CISSP']);
  assert.equal(job.dateKind,'Board published');
});

test('each board uses exactly one configured provider, even on a failure',async()=>{
  const env={...credentials,SEARCHAPI_PUBLISHERS:' Indeed ',JSEARCH_API_KEY:'test-alt-key',JSEARCH_PUBLISHERS:'indeed,naukri'};
  const calls=[];
  const fetcher=async(address,opts)=>{
    const {hostname}=new URL(address);
    calls.push(hostname);
    if(hostname==='www.searchapi.io') return Response.json({error:'Quota'});
    assert.equal(opts.headers['x-api-key'],env.JSEARCH_API_KEY);
    assert.equal(opts.headers.Authorization,undefined);
    return Response.json({data:[]});
  };
  await assert.rejects(collectSource(indeed,env,fetcher),/Unexpected SearchApi/);
  await collectSource(naukri,env,fetcher);
  await assert.rejects(collectSource(naukri,{...credentials,SEARCHAPI_PUBLISHERS:''},fetcher),/not enabled/);
  assert.deepEqual(calls,['www.searchapi.io','api.openwebninja.com']);
  await assert.rejects(collectSource(indeed,env,()=>results('naukri_jobs',[two])),/Unexpected SearchApi/);
  await assert.rejects(collectSource(indeed,env,()=>results('indeed_jobs',[{job_id:'1'}])),/Unrecognized/);
});

test('Himalayas reads past short and overlapping pages, ignores estimated totals and preserves attribution',async()=>{
  const pages=[[third],[{...third,applicationLink:third.applicationLink+'2'}],
    [{...third,guid:'2',title:'IAM Analyst',applicationLink:third.applicationLink+'3',employmentType:'Intern'},
     {...third,guid:'3',applicationLink:third.applicationLink+'4',timezoneRestrictions:[-5]},
     {...third,guid:'4',applicationLink:third.applicationLink+'5',expiryDate:1},
     {...third,guid:'5',applicationLink:third.applicationLink+'6',locationRestrictions:['US']}],[]];
  let page=0;
  const jobs=await collectSource(himalayas,credentials,async(address,options)=>{
    assert.equal(options.headers.Authorization,undefined);
    const url=new URL(address);
    assert.equal(url.origin+url.pathname,'https://himalayas.app/jobs/api/search');
    assert.equal(url.searchParams.get('page'),String(page+1));
    assert.equal(url.searchParams.get('country'),'IN');
    assert.equal(url.searchParams.get('sort'),'recent');
    return Response.json({jobs:pages[page++],totalCount:1});
  });
  assert.equal(page,4);
  assert.equal(jobs.length,2);
  const job=jobs.find(j=>j.url===third.applicationLink);
  assert.equal(job.postedAt,null);
  assert.equal(job.sourceUpdatedAt,new Date(third.pubDate*1000).toISOString());
  assert.equal(job.level,'Junior');
  assert.equal(jobs.find(j=>j.title==='IAM Analyst').level,'Internship');
  await collectSource(himalayas,{...credentials,HIMALAYAS_API_KEY:'test-remote-key'},async(address,options)=>{
    assert.equal(options.headers.Authorization,'Bearer test-remote-key');
    assert.ok(!address.includes('test-remote-key'));
    return Response.json({jobs:[]});
  });
});

test('a targeted refresh populates all three public filters, respects cooldowns and preserves cached jobs on failure',async t=>{
  const db=openLocalDatabase(':memory:');
  t.after(()=>db.close());
  const env={...credentials,DB:db};
  const html=async path=>(await workerFetch(new Request('https://example.org'+path),env)).text();
  const calls=[];
  const fetcher=async address=>{
    const url=new URL(address);
    calls.push(url.hostname);
    if(url.hostname==='himalayas.app') return Response.json({jobs:url.searchParams.get('page')==='1'?[third]:[]});
    const engine=url.searchParams.get('engine');
    return results(engine,[engine==='indeed_jobs'?one:two]);
  };
  const run=fn=>refreshFeeds(env,3,fn,null,INDIA_BOARD_IDS);
  assert.equal((await run(fetcher)).succeeded,3);
  assert.deepEqual(calls.slice(0,2),['www.searchapi.io','www.searchapi.io']);
  assert.equal((await run(fetcher)).checked,0);
  assert.equal(calls.length,4);
  const directory=await html('/sources');
  assert.match(directory,/India job board feeds/);
  assert.match(directory,/Himalayas API/);
  assert.match(directory,/SearchApi/);
  assert.ok(!directory.includes(credentials.SEARCHAPI_KEY));
  for(const [source,url] of [[indeed,one.link],[naukri,two.link],[himalayas,third.applicationLink]]) {
    const board=await html('/?platform='+encodeURIComponent(source.platform));
    assert.ok(board.includes(url));
    if(source===indeed) assert.match(board,/>21 Jan 2026<\/span>/);
    assert.ok(!board.includes(credentials.SEARCHAPI_KEY));
  }
  const cached=(await getIndex(env)).jobs.find(job=>job.url===one.link);
  await db.prepare('UPDATE feeds SET attempted_at=0 WHERE source_id=?').bind(indeed.id).run();
  assert.equal((await run(async()=>Response.json({error:'quota'},{status:429}))).failed,1);
  const after=await getIndex(env);
  assert.equal(after.jobs.find(job=>job.url===one.link).checkedAt,cached.checkedAt);
  assert.equal(after.sources.find(s=>s.id===indeed.id).state,'failed');
  assert.equal(after.sources.find(s=>s.id===naukri.id).state,'ok');
  assert.match(await html('/sources'),/Refresh failed/);
  assert.ok(!(await getIndex({DB:db})).jobs.some(job=>job.source===indeed.id || job.source===naukri.id));
});
