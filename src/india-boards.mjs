// The dedicated India searches use SearchApi. Treat each board independently:
// an error on one must not clear the other board's cache or spend a second quota.
const INDIA_ENGINES=new Map([['indeed','indeed_jobs'],['naukri','naukri_jobs']]);
const INDIA_BOARD_IDS=['board-indeed','board-naukri','search-himalayas'];
function searchApiEnabled(source,env) {
  if(!INDIA_ENGINES.has(source.publisher) || !env.SEARCHAPI_KEY?.trim()) return false;
  const enabled=env.SEARCHAPI_PUBLISHERS ?? 'indeed,naukri';
  return enabled.split(',').some(value=>value.trim().toLowerCase()===source.publisher);
}
function boardProvider(source,env) {
  if(source.id==='search-himalayas') return 'Himalayas API';
  if(searchApiEnabled(source,env)) return 'SearchApi';
  if(source.publisher && licensedBoard(source,env)) return 'JSearch';
  return null;
}
function searchApiDate(value) {
  // Avoid deriving a publication date from relative text like "3 days ago".
  if(typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const midnight=validDate(value+'T00:00:00+05:30');
  return midnight && new Date(Date.parse(midnight)+19800000).toISOString().slice(0,10)===value ? midnight : null;
}
function searchApiRow(source,raw) {
  if(!raw || typeof raw!=='object') return null;
  const indeed=source.publisher==='indeed';
  const country=safeText(raw.country,40);
  if(country && !/^(in|ind|india)$/i.test(country)) return null;
  const location=safeText(raw.location,200) || [raw.city,raw.state].filter(v=>typeof v==='string').join(', ');
  // Naukri often supplies a list of Indian cities with no country field.
  const remote=raw.is_remote===true || /^remote$/i.test(location);
  if(!inIndia(location,country) && !(remote && !indeed && /^(?:remote|work from home)$/i.test(location))) return null;
  const link=[raw.link,raw.apply_link].find(candidate=>officialLink(source,candidate));
  if(!link || !safeText(raw.title) || !safeText(raw.company_name)) return null;
  const parsed=new URL(link);
  const id=typeof raw.job_id==='string'?raw.job_id.trim():'';
  let url=link;
  if(indeed && /viewjob\/?$/.test(parsed.pathname)) {
    const keys=parsed.searchParams.getAll('jk');
    if(keys.length!==1 || (id && keys[0]!==id)) return null;
    // Keep a stable listing identity when tracking parameters change.
    url=parsed.origin+'/viewjob?jk='+encodeURIComponent(keys[0]);
  } else if(!indeed && id && /^\d+$/.test(id) && !parsed.pathname.replace(/\/$/,'').endsWith('-'+id)) return null;
  const min=raw.experience?.min;
  const level=Array.isArray(raw.job_types) && raw.job_types.some(type=>/^internship$/i.test(type))?'Internship':
    Number.isInteger(min) && min>=0 && min<=50 && experience(raw.title)==='Unspecified'
      ? min<=2?'Junior':min<6?'Mid-level':'Senior' : undefined;
  const skills=Array.isArray(raw.skills)?raw.skills.filter(v=>typeof v==='string').slice(0,50).join(' '):'';
  return {title:raw.title,company:raw.company_name,url,
    location:!location || /^(?:remote|work from home)$/i.test(location)?(remote?'Remote, India':'India'):location,
    country:'IN',workplace:remote?'Remote':raw.is_hybrid===true?'Hybrid':undefined,level,
    postedAt:searchApiDate(raw.date),dateKind:'Board published',dateOnly:true,
    description:skills+' '+safeText(raw.description,12000)};
}
async function searchApiJobs(source,env,fetcher) {
  if(!searchApiEnabled(source,env)) throw new Error('SearchApi is not enabled for this board');
  const engine=INDIA_ENGINES.get(source.publisher);
  const options=source.publisher==='indeed'?{gl:'in'}:{sort_by:'date',time_period:'last_month',page:'1'};
  const params=new URLSearchParams({engine,q:'cyber security',...options});
  const data=await readFeedJson('https://www.searchapi.io/api/v1/search?'+params,
    {Accept:'application/json',Authorization:'Bearer '+env.SEARCHAPI_KEY.trim()},fetcher,
    {signal:AbortSignal.timeout(30000)});
  if(data?.error || !Array.isArray(data?.jobs) ||
     (data.search_metadata?.status && data.search_metadata.status!=='Success') ||
     (data.search_parameters?.engine && data.search_parameters.engine!==engine) ||
     (source.publisher==='indeed' && data.search_parameters?.gl && !/^in$/i.test(data.search_parameters.gl))) {
    throw new Error('Unexpected SearchApi response');
  }
  const rows=data.jobs.map(row=>searchApiRow(source,row)).filter(Boolean);
  if(data.jobs.length && !rows.length && data.jobs.every(row=>!row?.title || !row?.company_name || !(row.link || row.apply_link))) {
    throw new Error('Unrecognized SearchApi job format');
  }
  return rows;
}
