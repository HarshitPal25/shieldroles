const HOUR = 3_600_000;
const REFRESH_INTERVAL = 2 * HOUR;
const GREENHOUSE_DETAIL_LIMIT = 4;
const INDEXED_AT = '2026-12-22';
const MAX_JOBS_PER_FEED = 500;
const CATEGORIES = [
  'Application security', 'SOC & incident response', 'Cloud security', 'GRC',
  'Identity & access', 'Red team & pentesting', 'Threat intelligence',
  'Vulnerability management', 'Security engineering'
];
const LEVELS = ['Internship', 'Junior', 'Mid-level', 'Senior', 'Unspecified'];
const CERTIFICATIONS = ['Security+', 'OSCP', 'CPENT', 'CEH', 'CISSP', 'CISM', 'CISA',
  'CCSP', 'GIAC', 'GCIH', 'GCIA', 'GSEC', 'CRTP', 'CRTO', 'CC', 'ISO 27001', 'AZ-500'];
const CITY_PATTERNS = [
  ['Bengaluru', /\b(bengaluru|bangalore)\b/i], ['Hyderabad', /\bhyderabad\b/i],
  ['Mumbai', /\b(mumbai|bombay|navi mumbai|thane)\b/i], ['Pune', /\bpune\b/i],
  ['Delhi NCR', /\b(delhi|gurgaon|gurugram|noida|faridabad|ghaziabad)\b/i],
  ['Chennai', /\bchennai\b/i], ['Kolkata', /\bkolkata\b/i],
  ['Ahmedabad', /\b(gandhinagar|ahmedabad)\b/i], ['Kochi', /\b(kochi|cochin)\b/i],
  ['Coimbatore', /\bcoimbatore\b/i], ['Thiruvananthapuram', /\b(trivandrum|thiruvananthapuram)\b/i], ['Chandigarh', /\b(chandigarh|mohali|panchkula)\b/i]
];
const SOURCE_BY_ID = new Map(SOURCES.map(source => [source.id, source]));
const safeText = (value, limit = 300) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, limit)
  : '';
const plainText = value => safeText(typeof value === 'string'
  ? value.slice(0, 80_000).replace(/<[^>]*>/g, ' ').replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g, ' ')
  : '', 24_000);
const slug = value => safeText(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const sourceCity = location => CITY_PATTERNS.find(([, pattern]) => pattern.test(location))?.[0]
  || (/\bremote\b/i.test(location) ? 'Remote / India' : 'Other / India');
function inIndia(location, country = '') {
  if (country && !/^(in|ind|india)$/i.test(country.trim()) && !/\bindia\b/i.test(location)) return false;
  if (/\b(indiana|indianapolis|fort wayne|bloomington|south bend)\b/i.test(location) && !/\bindia\b/i.test(location)) return false;
  return /^(in|ind|india)$/i.test(country.trim()) || /\b(india|karnataka|telangana|maharashtra|tamil nadu|kerala|gujarat|haryana|uttar pradesh)\b/i.test(location)
    || /(?:,|;| -)\s*(?:IN|IND)(?:\s*[;,]|$)/.test(location)
    || CITY_PATTERNS.some(([, pattern]) => pattern.test(location));
}
function isSecurityRole(title) {
  if (/\b(physical security|physical access|airport security|campus security|mall security|event security|plant security|hotel security|building security|corporate security officer|security shift|security executive|security administrator - facilities|asset protection|security desk|security incharge|security in-charge|surveillance operator|fire safety|safety and security|safety & security|security and safety|security & safety|security manager - hotel|security coordinator|security warden|guarding|security services sales|sales|presales|pre-sales|security guard|security staff|security supervisor|security personnel|security clearance|armed security|premises security|industrial security|food security|facilities security|fire and security|security officer - hotel|social security|security deposit|national security sales|security presales|loss prevention|securities|security sales|sales engineer|account executive|account manager|recruiter|recruitment|sales development|marketing|market research|business development|gtm enablement)\b/i.test(title)) return false;
  if (/\bsecurity (?:officer|manager|head|director|chief|inspector|assistant|specialist)\b/i.test(title) &&
      !/\b(?:information|cyber|application|IT|infosec|systems?|network|platform|enterprise|digital|data|cloud|detection|engineering|SAP|product|infrastructure|AI|operations|IAM|GRC|SOC|privacy|technology|identity|software|AWS|security operations|CISO)\b/i.test(title)) return false;
  // Require a security job title. Descriptions often mention security incidentally.
  return /\b(cyber[ -]?security|cyber defence|cyber defense|infosec|information security|security|appsec|devsecops|secops|vulnerability engineer|soc 2 (?:type 2 )?auditor|soc (?:l[123] |ii?i? )?(?:analyst|engineer|lead|manager)|edr analyst|vapt|siem|sailpoint|cyber ?ark|ping identity|microsoft identity|secure web gateway|privileged access|pci dss|data loss prevention|vulnerability assessment|detection and response|cyber risk|penetration test(?:er|ing)?|pentest(?:er|ing)?|red team|threat hunt(?:er|ing)?|threat intel(?:ligence)?|threat research(?:er)?|incident response|threat hunting|cloud threat|purple team|vulnerability management|iam|identity and access|identity & access|digital forensics|malware|security operations|privacy engineer|technology risk|it risk|it auditor|grc)\b/i.test(title);
}
function classify(title, description = '') {
  const rules = [
    ['Application security', /\b(appsec|application security|product security|devsecops|secure development|software security)\b/i],
    ['Red team & pentesting', /\b(pentest(?:er|ing)?|penetration test(?:er|ing)?|red team|offensive security|adversary emulation|vapt)\b/i],
    ['Identity & access', /\b(iam|identity and access|identity & access|identity security|privileged access|pam|sailpoint|cyber ?ark|ping identity|microsoft identity)\b/i],
    ['Cloud security', /\b(cloud security|aws security|azure security|container security)\b/i],
    ['GRC', /\b(grc|soc 2|pci dss|cyber risk|governance|compliance|technology risk|it risk|it audit|security risk|privacy engineer)\b/i],
    ['Threat intelligence', /\b(threat intel(?:ligence)?|threat research(?:er)?|malware|security research(?:er)?)\b/i],
    ['Vulnerability management', /\b(vulnerability management|vulnerability assessment|vulnerability engineer)\b/i],
    ['SOC & incident response', /\b(soc|siem|edr|incident response|detection|response|security operations|threat hunt|forensics)\b/i]
  ];
  return rules.find(([, pattern]) => pattern.test(title))?.[0]
    || rules.find(([, pattern]) => pattern.test(description))?.[0] || 'Security engineering';
}
function experience(title, description = '') {
  if (/\b(intern(ship)?|apprentice|trainee)\b/i.test(title)) return 'Internship';
  if (/\b(senior|sr\.?|staff|principal|lead|manager|director|head|architect|iv)\b/i.test(title)) return 'Senior';
  if (/\b(junior|jr\.?|entry[- ]level|graduate|fresher|associate|analyst i|l1)\b/i.test(title)) return 'Junior';
  if (/\b(ii|iii|l2|l3)\b/i.test(title)) return 'Mid-level';
  const match = description.match(/(?:minimum|at least|experience of|requires?)?\s*(\d{1,2})\s*(?:\+|[-–]\s*\d{1,2})?\s*years?\s+(?:of\s+)?(?:relevant |professional |hands-on |work )?experience\b/i);
  if (!match) return 'Unspecified';
  const years = Number(match[1]);
  return years <= 2 ? 'Junior' : years < 6 ? 'Mid-level' : 'Senior';
}
function certificationTags(description) {
  return CERTIFICATIONS.filter(cert => {
    if (cert === 'CC') return /certified in cybersecurity/i.test(description);
    const literal = cert.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(?:^|[^A-Za-z0-9])' + literal + '(?:$|[^A-Za-z0-9])', 'i').test(description);
  });
}
function validDate(value) {
  if (!value) return null;
  const time = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(time) && time > Date.UTC(2000, 0, 1) && time <= Date.now() + HOUR
    ? new Date(time).toISOString() : null;
}
function greenhouseApplyUrl(source, id) {
  if (!/^\d{1,20}$/.test(String(id))) return null;
  if (source.jobUrlTemplate) return source.jobUrlTemplate.replaceAll('{id}', String(id));
  return 'https://job-boards.greenhouse.io/' + source.key + '/jobs/' + id;
}
function greenhouseJobId(source, url) {
  const parts = url.pathname.split('/').filter(Boolean);
  if (['boards.greenhouse.io','job-boards.greenhouse.io','boards.eu.greenhouse.io','job-boards.eu.greenhouse.io'].includes(url.hostname)
      && parts[0]?.toLowerCase()===source.key?.toLowerCase() && parts[1]==='jobs'
      && /^\d{1,20}$/.test(parts[2]||'') && parts.length===3) return parts[2];
  if (source.jobUrlTemplate) {
    const ids=url.searchParams.getAll('gh_jid');
    if (ids.length!==1 || !/^\d{1,20}$/.test(ids[0])) return null;
    const expected=new URL(greenhouseApplyUrl(source,ids[0]));
    if (url.origin===expected.origin && url.pathname===expected.pathname) return ids[0];
  }
  return null;
}
function officialLink(source, value) {
  try {
    if(typeof value!=='string' || value.length>1600) return null;
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return null;
    if (source.market) return marketLink(source,url,value);
    const key = source.key?.toLowerCase();
    const parts = url.pathname.split('/').filter(Boolean);
    const host = url.hostname.toLowerCase();
    if (source.platform === 'Greenhouse') {
      const id=greenhouseJobId(source,url);
      return id?greenhouseApplyUrl(source,id):null;
    }
    if (source.platform === 'Lever' && ['jobs.lever.co', 'jobs.eu.lever.co'].includes(host)
      && parts[0]?.toLowerCase() === key && /^[0-9a-f-]{36}$/i.test(parts[1] || '')) {
      return url.origin + '/' + parts.slice(0, 2).join('/');
    }
    if (source.platform === 'Ashby' && host === 'jobs.ashbyhq.com'
      && parts[0]?.toLowerCase() === key && /^[0-9a-f-]{36}$/i.test(parts[1] || '')) {
      return url.origin + '/' + parts.slice(0, 2).join('/');
    }
    if (source.platform === 'SmartRecruiters' && host === 'jobs.smartrecruiters.com'
      && parts[0]?.toLowerCase() === key && /^\d+(?:-[a-z0-9-]+)?$/i.test(parts[1] || '')) {
      return url.origin + '/' + parts.slice(0, 2).join('/');
    }
    if (['Workday','Oracle Recruiting'].includes(source.platform) && host === new URL(source.url).hostname && url.pathname.startsWith(new URL(source.url).pathname+'/job/')) {
      return url.origin + url.pathname.replace(/\/$/,'');
    }
    if (source.platform === 'Employer website' && host === new URL(source.url).hostname) {
      return url.href.slice(0, 1600);
    }
    return null;
  } catch { return null; }
}
function roleId(source, url) {
  const parsed = new URL(url);
  const lastPart = parsed.pathname.split('/').filter(Boolean).at(-1)?.toLowerCase() || 'role';
  const part = source.platform === 'Greenhouse' ? greenhouseJobId(source,parsed) : source.platform === 'SmartRecruiters' ? lastPart.split('-')[0] : lastPart.replace(/[^a-z0-9-]/g, '');
  const identity = source.key ? source.id + ':' + part : url.toLowerCase();
  let hash = 2166136261;
  for (const char of identity) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return source.id + '-' + part.slice(0, 32) + '-' + (hash >>> 0).toString(36);
}
function normalized(source, row, checkedAt) {
  const title = safeText(row.title, 180).replace(/\s+/g,' ');
  const location = safeText(row.location, 200);
  const url = officialLink(source, row.url);
  if (!url || !isSecurityRole(title) || !inIndia(location, safeText(row.country))) return null;
  const company = source.market ? safeText(row.company,120) : source.company;
  if (!company || (source.market && row.expiresAt!=null && row.expiresAt!=='' && !(row.expiresAt>Date.now()))) return null;
  const description = plainText(row.description);
  const workplace = ['Remote', 'Hybrid', 'On-site'].includes(row.workplace)
    ? row.workplace : /\bremote\b/i.test(location) ? 'Remote' : 'Unspecified';
  return {
    id: roleId(source, url), source: source.id, company, platform: source.platform,
    ...(source.market ? {market:true,expiresAt:row.expiresAt || null} : {}),
    title, location, city: sourceCity(location), url, workplace,
    category: CATEGORIES.includes(row.category) ? row.category : classify(title, description),
    level: LEVELS.includes(row.level) ? row.level : experience(title, description),
    certs: Array.isArray(row.certs) ? row.certs.filter(cert => CERTIFICATIONS.includes(cert)) : certificationTags(description),
    postedAt: validDate(row.postedAt), dateKind: validDate(row.postedAt) && ['First published','Latest publication','Released','Employer posted date','Board published'].includes(row.dateKind) ? row.dateKind : 'Unknown',
    ...(row.dateOnly && row.postedAt ? {dateOnly:true} : {}),
    checkedAt: validDate(checkedAt), indexedAt: INDEXED_AT,
    sourceUpdatedAt: validDate(row.sourceUpdatedAt),
    detailCheckedAt: validDate(row.detailCheckedAt),
    detailAttemptedAt: validDate(row.detailAttemptedAt),
    summary: safeText(row.summary, 360) || '',
  };
}
const SEED_JOBS = SEED.map(row => normalized(SOURCE_BY_ID.get(row.source), row, row.checkedAt)).filter(Boolean);

function feedUrl(source, offset = 0) {
  if (!source.key || !/^[a-zA-Z0-9._-]{1,80}$/.test(source.key)) throw new Error('Invalid source configuration');
  const key = encodeURIComponent(source.key);
  switch (source.platform) {
    case 'Greenhouse': return 'https://boards-api.greenhouse.io/v1/boards/' + key + '/jobs?content=false';
    case 'Lever': return 'https://api.lever.co/v0/postings/' + key + '?mode=json';
    case 'Ashby': return 'https://api.ashbyhq.com/posting-api/job-board/' + key;
    case 'SmartRecruiters': return 'https://api.smartrecruiters.com/v1/companies/' + key + '/postings?country=in&limit=100&offset=' + offset;
    default: throw new Error('Source has no automatic feed');
  }
}
async function readFeedJson(url, headers, fetcher = fetch, options = {}) {
  const response = await fetcher(url, {
    method: 'GET', headers, ...options, redirect: 'error',
    signal: options.signal || AbortSignal.timeout(12_000)
  });
  if (!response.ok) throw new Error('Feed returned HTTP ' + response.status);
  if (!/^application\/(?:[a-z0-9.+-]*\+)?json\b/i.test(response.headers.get('content-type') || '')) throw new Error('Unexpected feed format');
  const limit = 8 * 1024 * 1024;
  if (Number(response.headers.get('content-length')) > limit || !response.body) throw new Error('Feed size exceeds limit');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) throw new Error('Feed size exceeds limit');
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
  }
  return JSON.parse(chunks.join(''));
}
function extractRows(source, body) {
  let rows;
  if (source.platform === 'Greenhouse' && Array.isArray(body?.jobs)) {
    rows = body.jobs.map(r => greenhouseRow(source,r));
  } else if (source.platform === 'Lever' && Array.isArray(body)) {
    rows = body.map(r => ({
      title:r.text, location:(Array.isArray(r.categories?.allLocations)?r.categories.allLocations.join(', '):'') || r.categories?.location,
      country:r.country, url:r.hostedUrl, description:r.descriptionPlain || r.description,
      workplace:({'remote':'Remote','hybrid':'Hybrid','on-site':'On-site','onsite':'On-site'})[r.workplaceType],
    }));
  } else if (source.platform === 'Ashby' && Array.isArray(body?.jobs)) {
    rows = body.jobs.filter(r => r.isListed !== false).map(r => ({
      title:r.title, location:[r.location, ...(Array.isArray(r.secondaryLocations) ? r.secondaryLocations.map(l => l.location) : [])].filter(Boolean).join(', '),
      url:r.jobUrl, description:r.descriptionPlain || r.descriptionHtml,
      workplace:r.isRemote ? 'Remote' : r.workplaceType, postedAt:r.publishedAt, dateKind:'Latest publication'
    }));
  } else if (source.platform === 'SmartRecruiters' && Array.isArray(body?.content)) {
    rows = body.content.map(r => ({
      title:r.name, location:[r.location?.city,r.location?.region,r.location?.country].filter(Boolean).join(', '),
      country:r.location?.country, url:'https://jobs.smartrecruiters.com/' + source.key + '/' + r.id,
      workplace:r.location?.remote ? 'Remote' : undefined, postedAt:r.releasedDate, dateKind:'Released'
    }));
  } else throw new Error('Unrecognized feed shape');
  return rows;
}
function greenhouseRow(source,r) {
  const id=/^\d{1,20}$/.test(String(r.id))?String(r.id):null;
  const supplied=officialLink(source,r.absolute_url);
  const url=supplied && greenhouseJobId(source,new URL(supplied))===id ? supplied : greenhouseApplyUrl(source,id);
  return {
    providerId:id, title:r.title, location:[r.location?.name,...(Array.isArray(r.offices)?r.offices.map(o=>o.location || o.name):[])].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(', '), url, description:r.content,
    postedAt:r.first_published, dateKind:'First published', sourceUpdatedAt:r.updated_at
  };
}
async function enrichGreenhouse(source, rows, previous, headers, fetcher, now) {
  const priorById=new Map(previous.map(job=>[job.id,job]));
  const candidates=rows.map(row=>{
    const job=normalized(source,row,now);
    if(!job) return null;
    const prior=priorById.get(job.id);
    if(prior) {
      if(!validDate(row.postedAt) && prior.dateKind==='First published') row.postedAt=prior.postedAt;
      const changed=!!validDate(row.sourceUpdatedAt) && Date.parse(row.sourceUpdatedAt)>(Date.parse(prior.sourceUpdatedAt)||0);
      row.detailCheckedAt=changed?null:prior.detailCheckedAt;
      row.detailAttemptedAt=changed?null:prior.detailAttemptedAt;
      if(prior.detailCheckedAt && !row.description) {
        row.category=prior.category;
        row.level=prior.level;
        row.certs=prior.certs;
      }
    }
    return row;
  }).filter(Boolean);
  // Every list scan retains all roles. Detail requests focus on missing dates
  // and jobs that have never been enriched, with a bounded subrequest budget.
  const needsDetail=candidates.filter(row=>{
    const lastAttempt=Date.parse(row.detailAttemptedAt)||0;
    const elapsed=Date.now()-lastAttempt;
    return (!row.detailCheckedAt && elapsed>=REFRESH_INTERVAL)
      || (!validDate(row.postedAt) && elapsed>=24*HOUR);
  });
  needsDetail.sort((a,b)=>Number(!!validDate(a.postedAt))-Number(!!validDate(b.postedAt))
    || (Date.parse(a.detailAttemptedAt)||0)-(Date.parse(b.detailAttemptedAt)||0)
    || (Date.parse(b.postedAt)||Date.parse(b.sourceUpdatedAt)||0)-(Date.parse(a.postedAt)||Date.parse(a.sourceUpdatedAt)||0));
  await Promise.all(needsDetail.slice(0,GREENHOUSE_DETAIL_LIMIT).map(async row=>{
    row.detailAttemptedAt=now;
    try {
      const path='https://boards-api.greenhouse.io/v1/boards/'+encodeURIComponent(source.key)+'/jobs/'+row.providerId;
      const detail=await readFeedJson(path,headers,fetcher);
      if(String(detail?.id)!==row.providerId) return;
      if(validDate(detail.first_published)) row.postedAt=detail.first_published;
      if(detail.content) {
        row.description=detail.content;
        delete row.category;
        delete row.level;
        delete row.certs;
      }
      const detailLink=officialLink(source,detail.absolute_url);
      if(detailLink && greenhouseJobId(source,new URL(detailLink))===row.providerId) row.url=detailLink;
      row.detailCheckedAt=now;
    } catch {
      // List publication data remains valid if optional detail enrichment fails.
      console.warn('greenhouse_detail_unavailable',source.id);
    }
  }));
  return candidates;
}
async function collectSource(source, env = {}, fetcher = fetch, previous = []) {
  if (source.market) return collectMarket(source,env,fetcher);
  const headers = { Accept: 'application/json' };
  if (source.platform === 'SmartRecruiters' && env.SMARTRECRUITERS_API_KEY) {
    headers['X-SmartToken'] = env.SMARTRECRUITERS_API_KEY;
  }
  let body = await readFeedJson(feedUrl(source), headers, fetcher);
  let rows = extractRows(source, body);
  if (source.platform === 'SmartRecruiters') {
    const total = Number(body.totalFound ?? rows.length);
    if (!Number.isSafeInteger(total) || total > 800) throw new Error('Feed exceeds supported pagination limit');
    for (let offset = 100; offset < total; offset += 100) {
      body = await readFeedJson(feedUrl(source, offset), headers, fetcher);
      rows.push(...extractRows(source, body));
    }
  }
  const time = new Date().toISOString();
  if(source.platform==='Greenhouse') rows=await enrichGreenhouse(source,rows,previous,headers,fetcher,time);
  const jobs = rows.map(row => normalized(source, row, time)).filter(Boolean);
  if (jobs.length > MAX_JOBS_PER_FEED) throw new Error('Security job count exceeds source limit');
  return dedupe(jobs);
}
function dedupe(jobs) {
  const seen = new Set();
  const fingerprints = new Map();
  const employerRole=j=>[slug(j.company).replace(/^check-point-software(?:-technologies)?$/,'check-point'),slug(j.title)].join('|');
  const direct = new Set(jobs.filter(j=>!j.market).map(j=>employerRole(j)+'|'+j.city));
  const directTitles = new Set(jobs.filter(j=>!j.market && isFreshlyChecked(j)).map(employerRole));
  // Keep distinct requisitions from a single employer feed. Across two sources,
  // prefer a direct posting over a matching search board result.
  return [...jobs].sort((a,b)=>Number(!!a.market)-Number(!!b.market)||(Date.parse(b.checkedAt)||0)-(Date.parse(a.checkedAt)||0)).filter(job => {
    if (job.market && (direct.has(employerRole(job)+'|'+job.city) ||
      (job.city==='Remote / India' && directTitles.has(employerRole(job))))) return false;
    const fingerprint = [job.company,job.title,job.location].map(value=>value.toLowerCase().replace(/\s+/g,' ').trim()).join('|');
    const priorSource = fingerprints.get(fingerprint);
    if (seen.has(job.id) || priorSource && priorSource !== job.source) return false;
    seen.add(job.id);
    fingerprints.set(fingerprint,job.source);
    return true;
  });
}
function compareObservations(jobs, previous) {
  const byId = new Map(previous.map(job=>[job.id,job]));
  return jobs.map(job=>{
    const prior = byId.get(job.id);
    const previousDate = Date.parse(prior?.postedAt);
    const newDate = Date.parse(job.postedAt);
    return {...job, firstSeenAt:prior?.firstSeenAt || prior?.checkedAt || job.checkedAt,
      possibleRepost:!!prior?.possibleRepost || !!(previousDate && newDate && newDate>previousDate)};
  });
}
const VISIT_INTERVAL = 60_000;
async function refreshOne(source,env,fetcher,now) {
  try {
    let previous = SEED_JOBS.filter(job=>job.source===source.id);
    const prior = (await env.DB.prepare('SELECT payload FROM feeds WHERE source_id=?').bind(source.id).all()).results[0];
    if(prior) {
      try {
        const parsed = JSON.parse(prior.payload);
        if(Array.isArray(parsed) && parsed.length) previous = parsed;
      } catch { console.warn('previous_cache_invalid', source.id); }
    }
    const jobs = compareObservations(await collectSource(source, env, fetcher,previous),previous);
    const checked=Date.now();
    await env.DB.prepare(
      "INSERT INTO feeds(source_id,attempted_at,checked_at,payload,state) VALUES(?,?,?,?,'ok') ON CONFLICT(source_id) DO UPDATE SET attempted_at=excluded.attempted_at,checked_at=excluded.checked_at,payload=excluded.payload,state='ok' WHERE feeds.attempted_at<=excluded.attempted_at"
    ).bind(source.id,now,checked,JSON.stringify(jobs)).run();
    return true;
  } catch (error) {
    // A blocked local network is not a provider failure. Don't suppress checks
    // by another server that shares the same preview database.
    if (error?.cause?.code==='EACCES' || error?.code==='EACCES') return null;
    console.warn('feed_refresh_failed', source.id);
    await env.DB.prepare(
      "INSERT INTO feeds(source_id,attempted_at,state) VALUES(?,?,'failed') ON CONFLICT(source_id) DO UPDATE SET attempted_at=excluded.attempted_at,state='failed' WHERE feeds.attempted_at<=excluded.attempted_at"
    ).bind(source.id,now).run();
    return false;
  }
}
async function refreshFeeds(env, maxSources = 4, fetcher = fetch, visitStarted = null, selected = null) {
  if (!env.DB || env.OFFLINE) return {status:'unavailable', checked:0};
  const now=Date.now();
  // A fixed cutoff lets even a slow browser finish its sweep. A client can
  // narrow the window but never move it into the future to bypass source limits.
  const visiting=visitStarted!==null;
  const cutoff=visiting ? Math.min(now,visitStarted) : now;
  const leaseExpiry=now+420_000;
  const lease=await env.DB.prepare(
    'INSERT INTO refresh_lock(id, expires_at) VALUES(1, ?) ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at WHERE refresh_lock.expires_at <= ?'
  ).bind(leaseExpiry,now).run();
  if(!lease.meta?.changes) return {status:'busy',checked:0};
  try {
    const result=await env.DB.prepare('SELECT source_id, attempted_at, state FROM feeds').all();
    const previous=new Map(result.results.map(row=>[row.source_id,row]));
    const attempted=source=>previous.get(source.id)?.attempted_at || 0;
    const due=SOURCES.filter(source=>{
      if((selected && !selected.includes(source.id)) || !canRefresh(source,env)) return false;
      // Keep the original quota and backoff for search boards and failures.
      const interval=source.publisher?12*HOUR:source.id==='search-remotive'?6*HOUR:
        visiting && source.key && previous.get(source.id)?.state!=='failed' ? VISIT_INTERVAL : REFRESH_INTERVAL;
      return attempted(source)<=cutoff-interval;
    // A newly enabled paid board should appear in the first refresh on a new install.
    }).sort((a,b)=>attempted(a)-attempted(b) ||
      Number(searchApiEnabled(b,env))-Number(searchApiEnabled(a,env)));
    const batch=due.slice(0,maxSources);
    const outcomes=[];
    // Two at once bounds large responses and detail requests per Worker.
    for(let i=0;i<batch.length;i+=2) {
      const pair=await Promise.all(batch.slice(i,i+2).map(source=>refreshOne(source,env,fetcher,now)));
      outcomes.push(...pair);
      if(pair.includes(null)) break;
    }
    const succeeded=outcomes.filter(value=>value===true).length;
    const failed=outcomes.filter(value=>value===false).length;
    return {status:outcomes.includes(null)?'unavailable':'complete',checked:succeeded+failed,
      succeeded,failed,remaining:due.length-succeeded-failed};
  } finally {
    await env.DB.prepare('UPDATE refresh_lock SET expires_at=? WHERE id=1 AND expires_at=?')
      .bind(Date.now(),leaseExpiry).run();
  }
}
async function getIndex(env = {}) {
  let rows = [];
  let storage = 'snapshot';
  if (env.DB) {
    try {
      rows = (await env.DB.prepare('SELECT source_id, checked_at, payload, state, attempted_at FROM feeds').all()).results;
      storage = 'connected';
    } catch { console.warn('index_storage_unavailable'); }
  }
  const feedRows = new Map(rows.filter(row => SOURCE_BY_ID.has(row.source_id)).map(row => [row.source_id, row]));
  const jobs = [];
  for (const source of SOURCES) {
    if(source.publisher && !canRefresh(source,env)) continue;
    const row = feedRows.get(source.id);
    let cached;
    if (row?.checked_at) {
      try {
        const parsed = JSON.parse(row.payload);
        if (Array.isArray(parsed)) cached = parsed.slice(0, MAX_JOBS_PER_FEED).map(job=>{
          if(!isSecurityRole(safeText(job.title))) return null;
          const url=officialLink(source,job.url);
          if(source.market && ((job.expiresAt && job.expiresAt<=Date.now()) ||
             Date.now()-row.checked_at> (source.id==='search-jobsforce'?3:24)*HOUR)) return null;
          return url?{...job,url}:null;
        }).filter(Boolean);
      } catch { console.warn('index_cache_invalid', source.id); }
    }
    const sourceSeed=SEED_JOBS.filter(job=>job.source===source.id);
    if (cached) {
      jobs.push(...cached);
      // A newly prepared, directly verified API snapshot can be newer than an
      // older local database. Keep those confirmed observations visible until
      // the next successful live refresh replaces the complete source snapshot.
      jobs.push(...sourceSeed.filter(job=>job.checkedAt && Date.parse(job.checkedAt)>row.checked_at));
    } else if(!source.market) jobs.push(...sourceSeed);
  }
  return { jobs:dedupe(jobs).map(job=>({...job,yc:!!SOURCE_BY_ID.get(job.source)?.yc})), sources:SOURCES.map(source => {
    const row = canRefresh(source,env)?feedRows.get(source.id):null;
    const observed=SEED_JOBS.filter(job=>job.source===source.id).map(job=>job.checkedAt).filter(Boolean).sort().at(-1)||null;
    const stored=row?.checked_at?new Date(row.checked_at).toISOString():null;
    const latest=[stored,observed].filter(Boolean).sort().at(-1)||null;
    return {...source, provider:boardProvider(source,env), state:canRefresh(source,env) ? row?.state || (observed?'snapshot':'pending') : source.market?'key':'manual', checkedAt:latest};
  }), storage };
}
function isFreshlyChecked(job, now = Date.now()) {
  return !!job.checkedAt && now - Date.parse(job.checkedAt) <= 48 * HOUR;
}
function isLongOpen(job, now = Date.now()) {
  return !!job.postedAt && now - Date.parse(job.postedAt) >= 60 * 24 * HOUR;
}
export {INDIA_BOARD_IDS, normalized, classify, experience, certificationTags, collectSource, officialLink, feedUrl, getIndex, isLongOpen, isFreshlyChecked, compareObservations, dedupe, readFeedJson};
