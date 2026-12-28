const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);
const h = escapeHtml;
const prettyDate = value => value ? new Intl.DateTimeFormat('en-IN', {day:'numeric', month:'short', year:'numeric', timeZone:'Asia/Kolkata'}).format(new Date(value)) : 'Unknown';
function relativePublished(value,now=Date.now()) {
  if(!value || !validDate(value)) return 'Publish date unavailable';
  const minutes=Math.max(0,Math.floor((now-Date.parse(value))/60_000));
  if(minutes<60) return minutes===0?'Just published':minutes+'m ago';
  const hours=Math.floor(minutes/60);
  if(hours<24) return hours+'h ago';
  return Math.floor(hours/24)+'d ago';
}
const categoryTone = category => ({
  'Application security':'violet', 'SOC & incident response':'blue', 'Cloud security':'cyan',
  'GRC':'gold', 'Identity & access':'pink', 'Red team & pentesting':'rose',
  'Threat intelligence':'lime', 'Vulnerability management':'orange'
})[category] || 'slate';
const initials = company => company.split(/\s+/).map(word => word[0]).join('').slice(0,2).toUpperCase();
function svg(name) {
  const paths = {
    monitor:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4 0v-4"/>',
    verified:'<path d="M8 4 12 2l4 2 4 1 1 4 1 3-2 4-1 3-4 1-3 2-4-2-4-1-1-4-1-3 2-4 1-3Z" fill="currentColor"/><path d="m8 12 3 3 5-6" stroke="#0f2030" stroke-width="2.5"/>',
    refresh:'<path d="M4 11a8 8 0 0 1 14-4l2 2m0-6v6h-6M20 13a8 8 0 0 1-14 4l-2-2m0 6v-6h6"/>',
    rss:'<circle cx="5" cy="19" r="1" fill="currentColor"/><path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"/>',
    shield:'<path d="M12 3 3.5 6v5.5c0 4.6 3.2 7.6 8.5 10 5.3-2.4 8.5-5.4 8.5-10V6L12 3Z"/><path d="m8.5 12 2.3 2.3 4.7-4.7"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
    bookmark:'<path d="M6 4h12v17l-6-4-6 4V4Z"/>',
    location:'<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
    briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 13h18M10 13v2h4v-2"/>',
    layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
    activity:'<path d="M3 12h5l3-8 4 16 3-8h3"/>',
    filter:'<path d="M4 7h16M7 12h10M10 17h4"/><circle cx="8" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    chart:'<path d="M3 3v18h18M7 17v-4m5 4V8m5 9V4"/>',
    external:'<path d="M14 3h7v7M21 3l-9 9m7 1v7H4V5h7"/>'
  };
  return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || '') + '</svg>';
}
function layout(title, body, active = '', description = 'Discover cybersecurity jobs across India. Search direct employer listings, internships and junior security roles.') {
  const links = [['/','Find jobs','grid','jobs'], ['/insights','Hiring insights','chart','insights'], ['/sources','Sources','layers','sources'], ['/tracker','My tracker','bookmark','tracker']];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${h(description)}"><meta name="theme-color" content="#0b1018">
<title>${h(title)} | ShieldRoles</title><link rel="stylesheet" href="/style.css?v=4"><script src="/app.js?v=3" defer></script><link rel="alternate" type="application/rss+xml" title="ShieldRoles job feed" href="/feed.xml"></head>
<body><a class="skip" href="#main">Skip to content</a><header class="topbar"><div class="nav-inner"><a class="brand" href="/"><svg class="brand-icon" viewBox="0 0 40 44" aria-hidden="true"><path fill="currentColor" d="M20 1 38 7v11l-6-3V11L20 7l-9 3 27 13q-3 13-18 20L9 36l5-4 6 4q7-3 10-10L2 13V7Z"/><path d="M2 17l23 11-5 4-10-5 1 3-5 3Q2 27 2 17" fill="#76aeff"/></svg><span>Shield<span class="brand-accent">Roles</span></span></a>
<nav aria-label="Main navigation">${links.map(([href,label,icon,key])=>`<a href="${href}" ${key===active?'aria-current="page"':''}>${svg(icon)}<span>${label}</span>${key==='tracker'?'<span class="tracker-count" hidden>0</span>':''}</a>`).join('')}</nav>
<a class="top-cta" href="/feed.xml">${svg("rss")} RSS</a></div></header>
<main id="main" class="shell">${body}</main>
<footer class="footer"><div class="footer-inner"><span class="footer-brand">ShieldRoles<span> · Built for India's security community</span></span><div><a href="/privacy">Privacy</a><a href="/sources">Source policy</a><a href="/api/stats">Open data</a><a href="/feed.xml">RSS</a></div></div></footer></body></html>`;
}
function countBy(jobs, field) {
  const map = new Map();
  for (const job of jobs) {
    const values = Array.isArray(job[field]) ? job[field] : [job[field]];
    for (const value of values) if (value) map.set(value,(map.get(value)||0)+1);
  }
  return [...map].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
}
function stats(index) {
  const verified = index.jobs.filter(job=>isFreshlyChecked(job));
  const now = Date.now();
  return {
    indexed:index.jobs.length, verified:verified.length,
    fresh:verified.filter(job=>job.postedAt && Date.parse(job.postedAt) >= now-7*24*HOUR).length,
    entry:index.jobs.filter(job=>['Internship','Junior'].includes(job.level)).length,
    companies:new Set(index.jobs.map(job=>job.company)).size,
    sources:index.sources.filter(s=>s.state!=='key').length, platforms:new Set(index.jobs.map(job=>job.platform)).size,
    cities:countBy(index.jobs,'city'), categories:countBy(index.jobs,'category'),
    certifications:countBy(index.jobs,'certs'), companiesByCount:countBy(index.jobs,'company'),
    latestCheck:index.sources.map(source=>source.checkedAt).filter(Boolean).sort().at(-1)||null
  };
}
function statsStrip(index) {
  const s = stats(index);
  return `<section class="stats-strip" aria-label="Job market summary">
    ${[['briefcase',s.indexed,'Indexed jobs','Across public sources'],['activity',s.verified,'Feed-confirmed','Checked in last 48h'],['layers',s.companies,'Hiring companies','In the index'],['location',s.entry,'Early career roles','Internships & junior']].map(([icon,n,label,sub])=>`<div class="metric"><span class="metric-icon">${svg(icon)}</span><div><strong>${n}</strong><div class="metric-label">${label}</div><small>${sub}</small></div></div>`).join('')}
  </section>`;
}
function queryState(url) {
  const fields = ['q','category','city','level','company','platform','cert','workplace','date','sort','group','page'];
  return Object.fromEntries(fields.map(name=>[name,safeText(url.searchParams.get(name),name==='q'?100:name==='company'?120:80)]));
}
function filteredJobs(jobs, query) {
  const words = query.q.toLowerCase().split(/\s+/).filter(Boolean);
  const cutoff = ({day:1,three:3,week:7,month:30})[query.date] || 0;
  const result = jobs.filter(job=>{
    const text = [job.title,job.company,job.location,job.category,job.level,...job.certs].join(' ').toLowerCase();
    return words.every(word=>text.includes(word))
      && (query.group!=='yc' || job.yc)
      && (!query.category || query.category===job.category)
      && (!query.city || query.city===job.city)
      && (!query.level || (query.level==='Early career'?['Internship','Junior'].includes(job.level):query.level===job.level))
      && (!query.company || query.company===job.company)
      && (!query.platform || query.platform===job.platform)
      && (!query.cert || job.certs.includes(query.cert))
      && (!query.workplace || query.workplace===job.workplace)
      && (!cutoff || job.postedAt && Date.parse(job.postedAt) >= Date.now()-cutoff*24*HOUR);
  });
  return result.sort((a,b)=>{
    if(query.sort==='company') return a.company.localeCompare(b.company)||a.title.localeCompare(b.title);
    if(query.sort==='early') return LEVELS.indexOf(a.level)-LEVELS.indexOf(b.level)||a.title.localeCompare(b.title);
    return (Date.parse(b.postedAt)||0)-(Date.parse(a.postedAt)||0)
      || (Date.parse(b.checkedAt)||0)-(Date.parse(a.checkedAt)||0)
      || LEVELS.indexOf(a.level)-LEVELS.indexOf(b.level);
  });
}
function queryLink(query, changes = {}) {
  const merged = {...query,...changes};
  const params = new URLSearchParams();
  for (const [key,value] of Object.entries(merged)) if(value && !(key==='page'&&value==='1')) params.set(key,value);
  return '/' + (params.size?'?'+params.toString():'') + '#listings';
}
function select(name, label, values, selected, all) {
  const options = [...new Set(values)];
  if(selected && !options.includes(selected)) options.push(selected);
  return `<label class="field"><span>${h(label)}</span><select name="${h(name)}"><option value="">${h(all)}</option>${options.map(value=>`<option value="${h(value)}"${selected===value?' selected':''}>${h(value)}</option>`).join('')}</select></label>`;
}
function filterPanel(index, q) {
  return `<aside class="filter-rail"><section class="filters" id="filters"><button id="toggle-filters" aria-expanded="false" aria-controls="filter-wrap" type="button" hidden>${svg('filter')} Filters <span>+</span></button><div id="filter-wrap"><div class="filter-heading"><h2>${svg('filter')} Filters</h2><a href="/#listings">Reset</a></div>
  <form action="/#listings" method="get" id="filter-form">
    ${q.group==='yc'?'<input type="hidden" name="group" value="yc">':''}
    ${q.q?`<input type="hidden" name="q" value="${h(q.q)}">`:''}
    ${select('category','Specialisation',CATEGORIES,q.category,'All specialisations')}
    ${select('city','Location',countBy(index.jobs,'city').map(([name])=>name),q.city,'All India')}
    ${select('level','Experience',['Early career',...LEVELS],q.level,'All experience levels')}
    ${select('workplace','Work mode',['Remote','Hybrid','On-site','Unspecified'],q.workplace,'Any work mode')}
    ${select('company','Company',countBy(index.jobs,'company').map(([name])=>name).sort(),q.company,'All companies')}
    ${select('platform','Source platform',[...new Set(index.jobs.map(job=>job.platform))].sort(),q.platform,'All platforms')}
    ${select('cert','Certification',CERTIFICATIONS,q.cert,'Any certification')}
    <label class="field"><span>Publish date</span><select name="date"><option value="">Any time</option><option value="day" ${q.date==='day'?'selected':''}>Last 24 hours</option><option value="three" ${q.date==='three'?'selected':''}>Last 3 days</option><option value="week" ${q.date==='week'?'selected':''}>Last 7 days</option><option value="month" ${q.date==='month'?'selected':''}>Last 30 days</option></select></label>
    ${q.sort?`<input type="hidden" name="sort" value="${h(q.sort)}">`:''}
    <button class="btn primary full" type="submit">Apply filters</button>
  </form></div></section>${directoryLinks(index,true)}</aside>`;
}
function boardCredit(job) {
  if(!job.market) return h(job.platform);
  const host=SEARCH_HOSTS[job.source][0];
  return 'Via <a href="https://'+host+'/" target="_blank" rel="noopener noreferrer">'+h(job.platform)+'</a>';
}
function directoryLinks(index,compact=false) {
  const direct=index.sources.filter(s=>s.publisher);
  return `<section class="directory-links ${compact?'compact':'panel'}" id="more-boards">
    <h2>Explore other boards</h2>
    <p>These links open external sites. Only imported, India-eligible security jobs count toward our totals.</p>
    <div class="directory-grid">${direct.map(source=>`<a target="_blank" rel="noopener noreferrer" href="${h(source.url)}"><span class="board-mark mark-${h(source.publisher)}">${h(({linkedin:'in',indeed:'i',wellfound:'W',yc:'Y',naukri:'n',instahyre:'I',flexjobs:'F',hiringcafe:'H'})[source.publisher])}</span>${h(source.company)}${svg('external')}</a>`).join('')}</div>
  </section>`;
}
function quickTabs(q) {
  const tabs=[
    ['All jobs',{},!q.date && !q.level && !q.workplace && !q.group && !q.category],
    ['Last 24h',{date:'day'},q.date==='day'],
    ['Past week',{date:'week'},q.date==='week'],
    ['Early career',{level:'Early career'},q.level==='Early career'],
    ['Remote',{workplace:'Remote'},q.workplace==='Remote'],
    ['YC-backed',{group:'yc'},q.group==='yc']
  ];
  return `<div class="category-tabs" aria-label="Quick filters">${tabs.map(([label,fields,active],i)=>{
    const field=Object.keys(fields)[0];
    const link=i===0?'/#listings':queryLink(q,{...fields,...(active?{[field]:''}:{}),page:''});
    return `<a href="${h(link)}" class="${active?'active':''}" ${active?'aria-current="true"':''}>${i===5?'<b class="yc-mark">Y</b>':''}${label}</a>`;
  }).join('')}</div>`;
}
function jobCard(job) {
  const confirmed=isFreshlyChecked(job);
  const tone=categoryTone(job.category);
  const record=JSON.stringify({id:job.id,title:job.title,company:job.company,location:job.location,category:job.category});
  const locations=job.location.replace(/,\s*IN$/i,', India').replace(/\s+,/g,',');
  const newest=job.postedAt && Date.now()-Date.parse(job.postedAt)<24*HOUR;
  const status=confirmed?'Feed-confirmed':job.checkedAt?'Check outdated':'Indexed link';
  return `<article class="job-card">
    <div class="company-avatar tone-${tone}" aria-hidden="true">${h(initials(job.company))}</div>
    <div class="job-content">
      <div class="job-company"><a href="/company/${h(slug(job.company))}">${h(job.company)}</a>
        ${confirmed?`<span class="check-icon" title="Feed-confirmed in the last 48 hours">${svg('verified')}<span class="sr-only">Feed-confirmed</span></span>`:''}
        <span class="source-label">${boardCredit(job)}</span>${job.yc?'<a class="yc-tag" href="/?group=yc#listings">YC-backed</a>':''}
      </div>
      <h3><a href="${h(job.url)}" target="_blank" rel="noopener noreferrer">${h(job.title)} ${svg('external')}</a>${newest?'<span class="new-job">NEW</span>':''}</h3>
      <div class="job-meta"><span>${svg('location')}${h(locations)}</span>${job.level==='Unspecified'?'':`<span>${svg('briefcase')}${h(job.level)}</span>`}${job.workplace==='Unspecified'||job.workplace==='Remote'&&/remote/i.test(locations)?'':`<span>${svg('monitor')}${h(job.workplace)}</span>`}</div>
      <div class="tags"><a class="tag tone-${tone}" href="${h(queryLink({category:job.category}))}">${h(job.category)}</a>
        ${job.certs.slice(0,3).map(cert=>`<a class="tag cert" href="${h(queryLink({cert}))}">${h(cert)}</a>`).join('')}
        ${isLongOpen(job)?'<span class="tag warning">Published 60+ days ago</span>':''}${job.possibleRepost?'<span class="tag warning">Possible repost</span>':''}
        ${confirmed?'':`<span class="muted">${status}</span>`}
      </div>
    </div>
    <div class="job-actions">
      <div class="action-row"><span class="published-age" title="${job.postedAt?h(job.dateKind+' · '+prettyDate(job.postedAt)):'No publication date reported'}">${job.postedAt?h(job.dateOnly?prettyDate(job.postedAt):relativePublished(job.postedAt)):'Undated'}</span>
      <button class="icon-button save-job" data-job="${h(record)}" aria-pressed="false" aria-label="Save ${h(job.title)}" title="Save job">${svg('bookmark')}</button></div>
      <div class="job-links"><a class="details-link" href="/jobs/${h(job.id)}">Role details</a><a class="btn secondary" href="${h(job.url)}" target="_blank" rel="noopener noreferrer">${job.market?"View job":"Apply"} ${svg('external')}</a></div>
    </div>
  </article>`;
}
function checkedInIndia(value) {
  return new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',
    second:'2-digit',hourCycle:'h23',timeZone:'Asia/Kolkata'}).format(new Date(value))+' IST';
}
function jobBoard(index, url) {
  const q = queryState(url);
  const jobs = filteredJobs(index.jobs,q);
  const pageSize = 12;
  const maxPage = Math.max(1,Math.ceil(jobs.length/pageSize));
  const page = Math.min(maxPage,Math.max(1,Number.isSafeInteger(Number(q.page))?Number(q.page):1));
  const enabled = Object.entries(q).filter(([key,value])=>value && !['q','page','sort'].includes(key));
  const count = stats(index);
  const cards=jobs.slice((page-1)*pageSize,page*pageSize).map(jobCard).join('');
  const hiddenFields = Object.entries(q).filter(([key,value])=>value && !['q','city','page'].includes(key)).map(([key,value])=>`<input type="hidden" name="${key}" value="${h(value)}">`).join('');
  const cities=[...new Set([...count.cities.map(([city])=>city),q.city].filter(Boolean))];
  return layout('Cybersecurity jobs in India',`<section class="hero">
    <div class="hero-scene" aria-hidden="true"></div>
    <div class="hero-main">
      <div class="hero-status"><span class="dot"></span><span id="latest-feed">${count.latestCheck?'Last feed check '+h(checkedInIndia(count.latestCheck)):'Snapshot · '+prettyDate(INDEXED_AT)}</span></div>
      <h1>Cybersecurity jobs <em>in India</em></h1>
      <form class="search-box" action="/#listings" method="get">${hiddenFields}<label class="search-text">${svg('search')}<input name="q" id="search" value="${h(q.q)}" aria-label="Search jobs or companies" placeholder="Role, skill or company" maxlength="100"></label>
        <label class="city-search">${svg('location')}<select name="city" aria-label="Location"><option value="">All India</option>${cities.map(city=>`<option ${q.city===city?'selected':''} value="${h(city)}">${h(city)}</option>`).join('')}</select></label>
        <button class="btn primary" type="submit">Search jobs</button>
      </form>
      <div class="stats-strip hero-stats">
        <a href="/#listings"><strong>${count.indexed}</strong> jobs</a>
        <a href="/insights"><strong>${count.companies}</strong> companies</a>
        <a href="/?level=Early+career#listings"><strong>${count.entry}</strong> early career</a>
        <a href="/?date=week#listings"><strong>${count.fresh}</strong> this week</a>
      </div>
    </div>
  </section>
  <section class="discovery" id="listings">${filterPanel(index,q)}<div class="results">
  <div class="results-heading"><div><h2>${q.q?'Search results':'Job listings'} <span>${jobs.length}</span></h2>
  <p class="result-count">${jobs.length?'Showing '+((page-1)*pageSize+1)+'–'+Math.min(page*pageSize,jobs.length)+' of '+jobs.length+' indexed roles':'No matching roles'}</p></div>
  <div class="result-tools"><button class="refresh-btn" id="check-jobs" type="button" hidden>${svg('refresh')}<span>Refresh jobs</span></button>
  <form class="sort-form" action="/#listings" method="get">${Object.entries(q).filter(([k,v])=>v&&!['page','sort'].includes(k)).map(([k,v])=>`<input type="hidden" name="${k}" value="${h(v)}">`).join('')}<label class="sr-only" for="sort">Sort</label><select id="sort" name="sort"><option value="">Newest first</option><option value="early" ${q.sort==='early'?'selected':''}>Early career first</option><option value="company" ${q.sort==='company'?'selected':''}>Company A–Z</option></select><noscript><button class="btn secondary" type="submit">Go</button></noscript></form></div></div>
  ${quickTabs(q)}
  <div id="feed-progress" role="status" aria-live="polite"></div>
  ${enabled.length||q.q?`<div class="active-filters">${(q.q?[['q',q.q],...enabled]:enabled).map(([key,value])=>`<a href="${h(queryLink(q,{[key]:'',page:''}))}" aria-label="Remove ${h(value)} filter">${h(({yc:'YC-backed',week:'Past week',month:'Past month',day:'Last 24h',three:'Last 3 days'})[value]||value)} ×</a>`).join('')}<a class="clear-all" href="/#listings">Clear all</a></div>`:''}
  <div id="job-results"><div class="job-list">${cards||'<div class="empty"><strong>No jobs match these filters</strong><p>Try another location or broaden your search.</p><a class="btn secondary" href="/#listings">Clear all filters</a></div>'}</div>
  ${maxPage>1?`<nav class="pagination" aria-label="Job pages">${page>1?`<a class="btn secondary" href="${h(queryLink(q,{page:String(page-1)}))}">Previous</a>`:''}<span>Page ${page} of ${maxPage}</span>${page<maxPage?`<a class="btn secondary" href="${h(queryLink(q,{page:String(page+1)}))}">Next</a>`:''}</nav>`:''}</div></div></section>`,'jobs');
}
function jobDetail(job) {
  return layout(job.title,`<div class="breadcrumb"><a href="/">Jobs</a> / <a href="/company/${h(slug(job.company))}">${h(job.company)}</a> / Job details</div>
  <section class="detail-hero"><div class="company-avatar large tone-${categoryTone(job.category)}">${h(initials(job.company))}</div><div><p class="eyebrow">${h(job.company)} · ${h(job.platform)}</p><h1>${h(job.title)}</h1><p>${h(job.location)} · ${h(job.level)}</p></div></section>
  ${jobCard(job)}<div class="detail-grid"><section class="panel"><h2>Role details</h2><dl class="facts"><dt>Specialisation</dt><dd>${h(job.category)}</dd><dt>Experience</dt><dd>${h(job.level)}</dd><dt>Work mode</dt><dd>${h(job.workplace)}</dd><dt>Source publish date</dt><dd>${job.postedAt?h(prettyDate(job.postedAt)):'Unavailable'}</dd><dt>Last feed confirmation</dt><dd>${job.checkedAt?h(prettyDate(job.checkedAt)):'Pending'}</dd><dt>Certifications mentioned</dt><dd>${h(job.certs.join(', ')||'Not recorded')}</dd></dl>
  <p>Check the full role description and requirements on the original posting.</p><a class="btn primary" href="${h(job.url)}" target="_blank" rel="noopener noreferrer">${job.market?'View on '+h(job.platform):'View employer posting'} ${svg('external')}</a></section>
  <section class="panel"><h2>Before applying</h2><p>ShieldRoles links to employers and job boards. Check the employer's page for current eligibility, location and availability.</p>${isLongOpen(job)?'<p class="warning-text">This role’s reported publish date is 60 days or older. Verify its status with the employer.</p>':''}<p>ShieldRoles does not handle applications, resumes or payments.</p></section></div>`,'jobs',job.title+' at '+job.company+' in '+job.location+'. View the original posting.');
}
function barList(pairs, filter) {
  const highest = Math.max(1,...pairs.map(([,n])=>n));
  return pairs.length ? '<div class="bars">'+pairs.slice(0,10).map(([label,n])=>`<div class="bar-row"><a href="${h(queryLink({[filter]:label}))}">${h(label)}</a><meter min="0" max="${highest}" value="${n}" aria-label="${h(label)} count"></meter><strong>${n}</strong></div>`).join('')+'</div>' : '<p class="muted">No data recorded yet.</p>';
}
function insightsPage(index) {
  const s = stats(index);
  return layout('India security hiring insights',`<section class="page-heading"><div class="eyebrow">INDIA HIRING INTELLIGENCE</div><h1>Hiring insights</h1><p>Explore the current index by security discipline, city, employer and certification. Aggregate counts include indexed links and recently confirmed roles.</p><div class="page-actions"><a class="btn secondary" href="/api/stats">View JSON</a><a class="btn secondary" href="/stats.csv">Download CSV</a></div></section>
  ${statsStrip(index)}<div class="insight-grid"><section class="panel"><h2>Specialisations in demand</h2>${barList(s.categories,'category')}</section><section class="panel"><h2>Top hiring locations</h2>${barList(s.cities,'city')}</section><section class="panel"><h2>Certifications mentioned</h2><p>Counts are based on certifications actually recorded from available source text.</p>${barList(s.certifications,'cert')}</section><section class="panel"><h2>Companies with indexed roles</h2>${barList(s.companiesByCount,'company')}</section></div><section class="panel"><h2>Freshness & coverage</h2><p>${s.fresh} feed-confirmed roles have a source-reported publish date in the past 7 days. ${index.jobs.filter(job=>isLongOpen(job)).length} roles have a reported publish date at least 60 days old. Missing dates are excluded from both counts.</p><p>Weekly historical comparisons will require durable, repeated observations. The current view is a point-in-time snapshot.</p></section>`,'insights');
}
function indiaBoardStatus(index) {
  return `<section class="board-status" aria-label="India job board feeds">${INDIA_BOARD_IDS.map(id=>{
    const source=index.sources.find(s=>s.id===id);
    if(!source) return '';
    const count=index.jobs.filter(j=>j.source===id).length;
    const state=({key:'API key required',failed:'Refresh failed',ok:'Feed checked',pending:'Awaiting check'})[source.state] || 'Awaiting check';
    const enabled=source.state!=='key';
    return `<article class="panel source-tile"><strong>${h(source.platform)}</strong>
      <p class="status ${source.state==='ok'?'confirmed':'pending'}"><span class="dot"></span>${state}</p>
      <p>${h(source.provider || 'External search')}${source.checkedAt?'<br>Last success '+h(checkedInIndia(source.checkedAt)):''}</p>
      ${enabled?`<a href="${h(queryLink({platform:source.platform}))}">${count} indexed ${count===1?'job':'jobs'} →</a>`:`<a href="${h(source.url)}" target="_blank" rel="noopener noreferrer">Visit board ${svg('external')}</a>`}
    </article>`;
  }).join('')}</section>`;
}
function sourcesPage(index) {
  const sourceNames = {Remotive:'Remote jobs · delayed by 24 hours',Jobicy:'Remote jobs feed','JobsForce India':'India job search',Jooble:'India search with an API key',Greenhouse:'Public Job Board API',Lever:'Public Postings API',Ashby:'Public Job Posting API',SmartRecruiters:'Posting API (access may require credentials)',Workday:'Public link referral','Oracle Recruiting':'Public link referral','Employer website':'Public link referral'};
  const counts = countBy(index.jobs,'platform');
  return layout('Source directory',`<section class="page-heading"><div class="eyebrow">TRANSPARENT DATA</div><h1>Where jobs come from</h1><p>Employer boards, job search services and individual careers links. A failed check keeps the last successful employer snapshot. Search results expire and require a fresh check. Counts show unique listings after filters.</p></section>
  ${indiaBoardStatus(index)}${directoryLinks(index)}<div class="source-overview">${Object.entries(sourceNames).map(([name,desc])=>`<section class="panel source-tile"><strong>${h(name)}</strong><p>${h(desc)}</p><span>${counts.find(([key])=>key===name)?.[1]||0} indexed roles</span></section>`).join('')}</div>
  <section class="panel"><h2>Source directory <span class="muted">(${index.sources.length})</span></h2><div class="table-scroll"><table><thead><tr><th>Employer or board</th><th>Source</th><th>State</th><th>Last success</th><th>Listings</th><th>Original source</th></tr></thead><tbody>${index.sources.map(source=>{
  const labels={key:'Needs API key',ok:'Feed checked',snapshot:'API snapshot',failed:'Refresh failed',manual:'Link referral',pending:'Awaiting check'};
  const original=source.key?feedUrl(source):source.url;
  const locked=source.publisher && source.state==='key';
  return `<tr><td><a href="${locked?'#more-boards':source.market?'/?platform='+encodeURIComponent(source.platform)+'#listings':'/company/'+h(slug(source.company))}">${h(source.company)}</a></td><td>${h(source.platform)}</td><td><span class="status ${source.state==='ok'?'confirmed':'pending'}"><span class="dot"></span>${locked?(INDIA_BOARD_IDS.includes(source.id)?'API key required':'External search'):labels[source.state]||'Awaiting check'}</span></td><td>${h(source.checkedAt?prettyDate(source.checkedAt):'—')}</td><td>${index.jobs.filter(job=>job.source===source.id).length}</td><td>${original?`<a href="${h(original)}" target="_blank" rel="noopener noreferrer">${source.publisher?'Visit board':source.market?'API info':source.key?'Source API':'Careers site'} ${svg('external')}</a>`:''}</td></tr>`;
  }).join('')}</tbody></table></div></section><section class="panel"><h2>Source policy</h2><p>Listings marked YC-backed come from the employers’ own boards. External search links open independently. Indeed India and Naukri can use SearchApi. Other publisher imports use JSearch, which can also supply these two boards when configured. Himalayas uses its own API. Each result links to the original listing. Remotive delays public results by 24 hours.</p><p>Automated adapters use documented posting and job search APIs with fixed sources, bounded response sizes and refresh intervals. Source authorization and availability can change. Referrals include links and employer metadata. Full descriptions and application forms stay on the original site.</p><p>Source documents: <a href="https://docs.greenhouse.io/job-board.html" rel="noopener noreferrer" target="_blank">Greenhouse</a> · <a href="https://github.com/lever/postings-api" rel="noopener noreferrer" target="_blank">Lever</a> · <a href="https://developers.ashbyhq.com/docs/public-job-posting-api" rel="noopener noreferrer" target="_blank">Ashby</a> · <a href="https://developers.smartrecruiters.com/docs/posting-api" rel="noopener noreferrer" target="_blank">SmartRecruiters</a>.</p></section>`,'sources');
}
function companyPage(index, company) {
  const jobs = filteredJobs(index.jobs.filter(job=>slug(job.company)===company),{q:''});
  const source = index.sources.find(s=>!s.market && slug(s.company)===company) || (jobs.length?{company:jobs[0].company,platform:jobs[0].platform}:null);
  if(!source) return null;
  return layout(source.company+' cybersecurity jobs',`<div class="breadcrumb"><a href="/sources">Companies</a> / ${h(source.company)}</div><section class="detail-hero"><div class="company-avatar large tone-cyan">${h(initials(source.company))}</div><div><div class="eyebrow">${h(source.platform)}</div><h1>${h(source.company)}</h1><p>${jobs.length} indexed security roles · India</p></div></section><div class="job-list">${jobs.map(jobCard).join('')||'<div class="empty"><strong>No indexed roles at this time</strong><p>Check the employer career board for the latest openings.</p></div>'}</div>${source.url?`<p><a href="${h(source.url)}" rel="noopener noreferrer" target="_blank" class="btn secondary">Visit employer careers site ${svg('external')}</a></p>`:''}`,'sources');
}
function trackerPage() {
  return layout('My application tracker',`<section class="page-heading"><div class="eyebrow">YOUR WORKSPACE</div><h1>My application tracker</h1><p>Save roles and move them through each application stage.</p>
    <p id="tracker-mode" role="status">Checking tracker settings…</p>
    <div class="page-actions" id="account-actions">
      <a class="btn primary" href="/#listings">Explore jobs</a>
      <a class="btn secondary" id="sign-in" href="/auth/google" hidden>Sign in with Google</a>
      <button class="btn secondary" type="button" id="import-guest" hidden>Copy guest saves</button>
      <button class="btn secondary" type="button" id="sign-out" hidden>Sign out</button>
    </div></section><div id="tracker" class="tracker-grid" aria-live="polite"><p class="muted">Loading your saved roles…</p></div><noscript>Enable JavaScript to use your tracker.</noscript><button class="btn secondary" id="export-tracker" type="button">Export saved jobs</button> <button class="text-button" type="button" id="clear-tracker" hidden>Clear saved jobs</button>`,'tracker');
}
function privacyPage() {
  return layout('Privacy',`<section class="page-heading"><h1>Privacy</h1><p>ShieldRoles is a public job index and link referral tool.</p></section><section class="panel prose"><h2>Data on this site</h2><p>As a guest, jobs and stages stay in this browser. Clearing site data removes guest saves. Anyone using this browser profile can see them.</p><h2>Optional Google sync</h2><p>Where enabled, signing in authorizes Google to identify your account. We store a pseudonymous account identifier, job IDs, titles, companies, categories, locations and application stages. We discard Google access tokens after sign-in. An essential login cookie lasts up to 10 minutes and a session cookie lasts up to 30 days. Sign out on shared devices.</p><p>Guest saves remain separate unless you choose to copy them. Export your tracker or clear saved jobs at any time. Clearing a synced tracker removes its saved records from our active database and keeps the empty account identifier. Clearing browser data alone does not remove synced records. We do not collect resumes or payment details.</p><h2>Public job data</h2><p>Job listings is collected from permitted employer APIs, job search APIs and public posting links. Availability and publish dates depend on the source. Employers and job boards have their own terms and privacy notices.</p><h2>Hosting</h2><p>The hosting provider may process connection and operational information to serve and protect the site. The application uses no marketing or analytics trackers. Public search terms are included in page URLs.</p><h2>Employer links</h2><p>When you open an employer link, its privacy practices apply. Submit your application only through the employer’s official website.</p></section>`);
}
export {escapeHtml,queryState,filteredJobs,jobBoard,stats,jobDetail,companyPage,relativePublished};
