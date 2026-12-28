// Keep search services separate from employer boards. Never fetch a URL supplied by a listing.
// Only job-detail links from a specifically enabled publisher can be imported.
// Search shortcuts are available independently of the optional licensed feed.
const BOARDS={
  linkedin:{name:'LinkedIn Jobs',via:'LinkedIn',hosts:['www.linkedin.com','in.linkedin.com','linkedin.com'],path:/^\/jobs\/view\/(?:[^/]+-)?\d+\/?$/i},
  indeed:{name:'Indeed India',via:'Indeed',hosts:['in.indeed.com','www.indeed.com','indeed.com'],path:/^\/(?:viewjob|m\/viewjob|job\/[^/]+)\/?$/i},
  naukri:{name:'Naukri',hosts:['www.naukri.com','naukri.com'],path:/^\/job-listings-[\w-]+\d+\/?$/i},
  wellfound:{name:'Wellfound',hosts:['wellfound.com','www.wellfound.com'],path:/^\/jobs\/\d+(?:-[^/]+)?\/?$/i},
  yc:{name:'Y Combinator',hosts:['www.ycombinator.com','ycombinator.com','www.workatastartup.com','workatastartup.com'],path:/^\/(?:companies\/[\w-]+\/)?jobs\/[\w-]+\/?$/i},
  instahyre:{name:'Instahyre',hosts:['www.instahyre.com','instahyre.com'],path:/^\/job-\d+-[^/]+\/?$/i},
  hiringcafe:{name:'HiringCafe',hosts:['hiring.cafe','www.hiring.cafe','hiringcafe.com','www.hiringcafe.com'],path:/^\/(?:job|jobs|viewjob)\/[\w-]+\/?$/i},
  flexjobs:{name:'FlexJobs',hosts:['www.flexjobs.com','flexjobs.com'],path:/^\/(?:gjw\/[^/]+\/[^/]+\/[^/]+|publicjobs\/[^/]+)\/?$/i}
};
const licensedBoard=(source,env)=>Boolean(env.JSEARCH_API_KEY &&
  String(env.JSEARCH_PUBLISHERS || '').split(',').map(value=>value.trim().toLowerCase()).includes(source.publisher));
function boardRow(source,r) {
  const board=BOARDS[source.publisher];
  if(!board || !r || typeof r!=='object') return null;
  if(r.job_country && !/^(in|ind|india)$/i.test(r.job_country)) return null;
  const candidates=[r.job_apply_link,...(Array.isArray(r.apply_options)?r.apply_options.map(v=>v?.apply_link):[])];
  const url=candidates.find(link=>typeof link==='string' && officialLink(source,link));
  const location=[r.job_city || r.job_location,r.job_state,/^(in|ind|india)$/i.test(r.job_country)?'India':''].filter(Boolean).join(', ');
  if(!url || !inIndia(location,safeText(r.job_country))) return null;
  return {url,title:r.job_title,company:r.employer_name,location:r.job_is_remote?'Remote, '+location:location,
    country:r.job_country,description:r.job_description,workplace:r.job_is_remote?'Remote':undefined,
    postedAt:r.job_posted_at_datetime_utc || Number(r.job_posted_at_timestamp)*1000,dateKind:'Board published',
    expiresAt:r.job_offer_expiration_datetime_utc && Date.parse(r.job_offer_expiration_datetime_utc)};
}
async function publisherJobs(source,env,fetcher) {
  const board=BOARDS[source.publisher];
  if(!board || !licensedBoard(source,env)) throw new Error('Publisher not enabled');
  const params=new URLSearchParams({query:'cyber security jobs in India via '+(board.via||board.name),
    country:'in',num_pages:'1',date_posted:'month'});
  const body=await readFeedJson('https://api.openwebninja.com/jsearch/search-v2?'+params,
    {Accept:'application/json','x-api-key':env.JSEARCH_API_KEY},fetcher,{signal:AbortSignal.timeout(40000)});
  const rows=Array.isArray(body?.data)?body.data:body?.data?.jobs;
  if(!Array.isArray(rows) || (body.status && body.status!=='OK')) throw new Error('Publisher results unavailable');
  return rows.map(row=>boardRow(source,row)).filter(Boolean);
}
function remotiveRow(r) {
  const region=safeText(r.candidate_required_location,200);
  const worldwide=/^(worldwide|anywhere|global|worldwide \(anywhere\))$/i.test(region);
  if(!worldwide && (!inIndia(region) || /\b(excluding|except|exclude|not|outside)\b/i.test(region))) return null;
  const published=safeText(r.publication_date,64);
  return {title:r.title,company:r.company_name,location:worldwide?'Remote, India · Worldwide':'Remote, India',
    url:r.url,workplace:'Remote',description:r.description,level:r.job_type==='internship'?'Internship':undefined,
    postedAt:/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(published)?published+'Z':published,dateKind:'Board published'};
}
const SEARCH_HOSTS = {
  ...Object.fromEntries(Object.entries(BOARDS).map(([key,board])=>['board-'+key,board.hosts])),
  'search-remotive':['remotive.com','www.remotive.com'],
  'search-himalayas': ['himalayas.app'],
  'search-jobicy': ['jobicy.com'],
  'search-jobsforce': ['jobsforceindia.com'],
  'search-jooble': ['in.jooble.org','jooble.org']
};
function marketLink(source,url,value) {
  if (!SEARCH_HOSTS[source.id]?.includes(url.hostname) || value.length>1500 ||
      /[\s\\]/.test(value) || !value.startsWith('https://'+url.hostname+'/')) return null;
  if (source.publisher) {
    if (!BOARDS[source.publisher]?.path.test(url.pathname)) return null;
    if(source.publisher==='indeed' && /viewjob/.test(url.pathname) && !/^[a-zA-Z0-9_-]+$/.test(url.searchParams.get('jk')||'')) return null;
  }
  if (source.id==='search-remotive' && !/^\/remote-jobs\/[\w-]+\/[\w-]+-\d+\/?$/i.test(url.pathname)) return null;
  if (source.id==='search-himalayas' && !/^\/(?:companies\/[^/]+\/)?jobs\/[^/]+/.test(url.pathname)) return null;
  if (source.id==='search-jobicy' && !/^\/jobs\/[^/]+/.test(url.pathname)) return null;
  if (url.pathname.length<3) return null;
  return value;
}
function canRefresh(source,env) {
  if(source.publisher) return !!boardProvider(source,env);
  return source.id==='search-jooble' ? !!env.JOOBLE_IN_API_KEY : !!(source.key || source.market);
}
function searchRow(source,r) {
  if(source.publisher) return r;
  switch(source.id) {
    case 'search-remotive':return remotiveRow(r);
    case 'search-himalayas': {
      if(!Array.isArray(r.locationRestrictions) || !r.locationRestrictions.some(c=>/^(in|india)$/i.test(c))) return null;
      if(Array.isArray(r.timezoneRestrictions) && r.timezoneRestrictions.length &&
        !r.timezoneRestrictions.some(offset=>Number(offset)===5.5)) return null;
      const seniority=Array.isArray(r.seniority) && r.seniority.length===1?r.seniority[0]:null;
      const level=r.employmentType==='Intern'?'Internship':
        seniority==='Entry-level'?'Junior':['Mid-level','Senior'].includes(seniority)?seniority:undefined;
      return {title:r.title,company:r.companyName,location:'Remote, India',url:r.applicationLink,level,
        description:r.description || r.excerpt,workplace:'Remote',sourceUpdatedAt:Number(r.pubDate)*1000,
        expiresAt:r.expiryDate && Number(r.expiryDate)*1000};
    }
    case 'search-jobicy':
      return {title:r.jobTitle,company:r.companyName,location:r.jobGeo,url:r.url,workplace:'Remote',
        description:r.jobDescription || r.jobExcerpt,postedAt:r.pubDate,dateKind:'Board published',
        expiresAt:r.expiryDate && Date.parse(r.expiryDate)};
    case 'search-jobsforce': {
      const agency=r.hiring?.type==='agency';
      return {title:r.title,company:agency?'Confidential employer via JobsForce India':r.hiring?.employer || r.hiring?.name || r.hiring?.display,
        location:[r.location?.city,r.location?.state,r.location?.country || 'India'].filter(Boolean).join(', '),
        country:r.location?.country,url:r.url,description:r.summary,
        workplace:({remote:'Remote',hybrid:'Hybrid',onsite:'On-site'})[r.work_mode],
        level:r.job_type==='internship'?'Internship':undefined,
        postedAt:r.posted_date,dateKind:'Board published',
        expiresAt:r.valid_through && Date.parse(r.valid_through+'T23:59:59+05:30')};
    }
    case 'search-jooble':
      return {title:r.title,company:r.company,location:r.location,url:r.link,
        description:r.snippet,sourceUpdatedAt:r.updated};
  }
}
async function collectMarket(source,env,fetcher) {
  const headers={Accept:'application/json'};
  const read=(address,options)=>readFeedJson(address,headers,fetcher,options);
  const results=[];
  const append=rows=>{
    if (!Array.isArray(rows)) throw new Error('Unrecognized search response');
    results.push(...rows.filter(row=>row && typeof row==='object'));
  };
  if(searchApiEnabled(source,env)) append(await searchApiJobs(source,env,fetcher));
  else if(source.publisher) append(await publisherJobs(source,env,fetcher));
  else switch(source.id) {
    case 'search-remotive': {
      // The unfiltered public feed also includes IAM, GRC and SOC roles.
      const data=await read('https://remotive.com/api/remote-jobs');
      append(data.jobs);
      break;
    }
    case 'search-himalayas': {
      const apiKey=env.HIMALAYAS_API_KEY?.trim();
      const auth=apiKey?{...headers,Authorization:'Bearer '+apiKey}:headers;
      const seen=new Set();
      for(let page=1;page<=8;page++) {
        const params=new URLSearchParams({country:'IN',exclude_worldwide:'true',q:'security',sort:'recent',page:String(page)});
        const data=await readFeedJson('https://himalayas.app/jobs/api/search?'+params,auth,fetcher);
        if(data?.error || !Array.isArray(data?.jobs)) throw new Error('Himalayas search unavailable');
        if(!data.jobs.length) break;
        // The API's totalCount is approximate. Pages can be short or overlap.
        // Keep the first credited link for each guid until an empty page or our cap.
        if(!data.jobs.some(job=>job?.applicationLink && job?.companyName && job?.title))
          throw new Error('Unrecognized Himalayas job format');
        for(const job of data.jobs) {
          if(!job?.applicationLink || !job.companyName || !job.title) continue;
          const id=safeText(job.guid,500) || job.applicationLink;
          if(seen.has(id)) continue;
          seen.add(id);
          results.push(job);
        }
      }
      break;
    }
    case 'search-jobicy': {
      let cursor='';
      for(let page=1;page<=4;page++) {
        const data=await read('https://jobicy.com/api/jobs?count=100&geo=india&tag=security'+cursor);
        if(data.success===false) throw new Error('Jobicy search unavailable');
        append(data.jobs);
        if(!data.hasMore || !data.nextCursor) break;
        cursor='&cursor='+encodeURIComponent(safeText(data.nextCursor,500));
      }
      break;
    }
    case 'search-jobsforce':
      for(const q of ['cybersecurity','information security','security analyst','network security']) {
        for(let page=1;page<=2;page++) {
          const data=await read('https://jobsforceindia.com/api/public/v1/jobs?q='+encodeURIComponent(q)+'&per_page=20&page='+page);
          append(data.results);
          if(!data.has_more) break;
        }
      }
      break;
    case 'search-jooble': {
      const key=env.JOOBLE_IN_API_KEY;
      if(!key || !/^[A-Za-z0-9_-]{8,200}$/.test(key)) throw new Error('Jooble India key required');
      for(const keywords of ['cyber security','security engineer','SOC analyst','IAM','GRC','VAPT']) {
        const data=await read('https://jooble.org/api/'+key,{
          method:'POST',headers:{...headers,'Content-Type':'application/json'},
          body:JSON.stringify({keywords,location:'India',page:1,ResultOnPage:40})
        });
        append(data.jobs);
      }
      break;
    }
    default:throw new Error('Unsupported search service');
  }
  const time=new Date().toISOString();
  return dedupe(results.map(row=>searchRow(source,row)).filter(Boolean)
    .map(row=>normalized(source,row,time)).filter(Boolean)).slice(0,MAX_JOBS_PER_FEED);
}
