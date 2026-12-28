const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=31536000',
  'Cache-Control': 'no-store'
};
function response(body, type, status = 200, extras = {}) {
  return new Response(body,{status,headers:{...SECURITY_HEADERS,'Content-Type':type,...extras}});
}
const html = (body,status=200) => response(body,'text/html; charset=utf-8',status);
const json = (data,status=200) => response(JSON.stringify(data),'application/json; charset=utf-8',status);
const plain = (body,status=200,extras={}) => response(body,'text/plain; charset=utf-8',status,extras);
function xmlText(text) {
  return String(text??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[char]);
}
function rss(index,origin) {
  const jobs = index.jobs.filter(job=>!job.market).sort((a,b)=>(Date.parse(b.postedAt)||0)-(Date.parse(a.postedAt)||0)).slice(0,100);
  return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>ShieldRoles India</title><link>'+xmlText(origin)+'</link><description>Public cybersecurity job index</description>'+
    jobs.map(job=>'<item><title>'+xmlText(job.title+' · '+job.company)+'</title><link>'+xmlText(origin+'/jobs/'+job.id)+'</link><guid isPermaLink="true">'+xmlText(origin+'/jobs/'+job.id)+'</guid><description>'+xmlText(job.location+' · '+job.category+' · '+(isFreshlyChecked(job)?'Feed-confirmed':'Indexed link'))+'</description>'+(job.postedAt?'<pubDate>'+new Date(job.postedAt).toUTCString()+'</pubDate>':'')+'</item>').join('')+'</channel></rss>';
}
function csvValue(value) {
  // Protect spreadsheet consumers from interpreted formula prefixes.
  const text=String(value??'');
  return '"'+(/^[\s]*[=+\-@]/.test(text)?"'":'')+text.replace(/"/g,'""')+'"';
}
function statsCsv(index) {
  const summary=stats(index);
  const rows=[['dimension','label','count']];
  for(const [field,pairs] of [['category',summary.categories],['city',summary.cities],['certification',summary.certifications],['company',summary.companiesByCount]]) {
    for(const [name,count] of pairs) rows.push([field,name,count]);
  }
  return rows.map(row=>row.map(csvValue).join(',')).join('\r\n');
}
async function authorizedRefresh(request,env) {
  if(typeof env.REFRESH_SECRET!=='string'||env.REFRESH_SECRET.length<32||env.REFRESH_SECRET.length>200) return false;
  const auth=request.headers.get('authorization')||'';
  if(!auth.startsWith('Bearer ')||auth.length>207) return false;
  const encoder=new TextEncoder();
  const [a,b]=await Promise.all([auth.slice(7),env.REFRESH_SECRET].map(text=>crypto.subtle.digest('SHA-256',encoder.encode(text))));
  const x=new Uint8Array(a), y=new Uint8Array(b);
  let diff=0;
  for(let i=0;i<x.length;i++) diff|=x[i]^y[i];
  return diff===0;
}
async function refreshBoard(request,env,fetcher=fetch) {
  if(request.method!=='POST') return plain('Method not allowed',405,{Allow:'POST'});
  if(request.headers.get('origin')!==new URL(request.url).origin || request.headers.get('x-shieldroles')!=='listings') {
    return json({error:'Invalid refresh request'},403);
  }
  const supplied=request.headers.get('x-board-start');
  const startedAt=supplied===null?Date.now():Math.min(Number(supplied),Date.now());
  if(!Number.isSafeInteger(startedAt) || startedAt<Date.now()-10*60_000) return json({error:'Refresh expired'},400);
  const result=await refreshFeeds(env,4,fetcher,startedAt);
  return json({...result,startedAt});
}
async function workerFetch(request,env={}) {
  try {
    const url=new URL(request.url);
    if(url.href.length>2048) return plain('Request URL is too long',414);
    if(url.pathname.startsWith('/auth/') || url.pathname==='/api/tracker') return await trackerRoute(request,env);
    if(url.pathname==='/api/jobs/refresh') return await refreshBoard(request,env);
    if(url.pathname==='/internal/refresh') {
      if(request.method!=='POST') return plain('Method not allowed',405,{'Allow':'POST'});
      if(!await authorizedRefresh(request,env)) return json({error:'Unauthorized'},401);
      return json(await refreshFeeds(env));
    }
    if(!['GET','HEAD'].includes(request.method)) return plain('Method not allowed',405,{'Allow':'GET, HEAD'});
    let result;
    if(url.pathname==='/skyline.svg') result=response(ASSETS.skyline,'image/svg+xml; charset=utf-8',200,{'Cache-Control':'public, max-age=86400'});
    else if(url.pathname==='/style.css') result=response(ASSETS.css,'text/css; charset=utf-8',200,{'Cache-Control':'public, max-age=300'});
    else if(url.pathname==='/app.js') result=response(ASSETS.js,'text/javascript; charset=utf-8',200,{'Cache-Control':'public, max-age=300'});
    else if(url.pathname==='/robots.txt') result=plain('User-agent: *\nDisallow: /internal/\nDisallow: /auth/\nDisallow: /api/tracker\nDisallow: /api/jobs/refresh\nDisallow: /tracker\nSitemap: '+url.origin+'/sitemap.xml\n');
    else if(url.pathname==='/privacy') result=html(privacyPage());
    else if(url.pathname==='/tracker') result=html(trackerPage());
    else {
      const index=await getIndex(env);
      if(url.pathname==='/'||url.pathname==='/jobs') {
        result=html(jobBoard(index,url));
      } else if(url.pathname==='/insights') result=html(insightsPage(index));
      else if(url.pathname==='/sources') result=html(sourcesPage(index));
      else if(url.pathname==='/api/stats') result=json({...stats(index),indexedOn:INDEXED_AT,coverageNote:'Counts reflect public indexed links and feed-confirmed roles.'});
      else if(url.pathname==='/stats.csv') result=response(statsCsv(index),'text/csv; charset=utf-8',200,{'Content-Disposition':'attachment; filename="shieldroles-india-stats.csv"'});
      else if(url.pathname==='/feed.xml') result=response(rss(index,url.origin),'application/rss+xml; charset=utf-8');
      else if(url.pathname==='/sitemap.xml') {
        const paths=['/','/insights','/sources',...index.jobs.filter(job=>!job.market).map(job=>'/jobs/'+job.id),...index.sources.filter(source=>!source.market).map(source=>'/company/'+slug(source.company))];
        result=response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(path=>'<url><loc>'+xmlText(url.origin+path)+'</loc></url>').join('')+'</urlset>','application/xml; charset=utf-8');
      } else if(/^\/jobs\/[a-z0-9-]{1,130}$/.test(url.pathname)) {
        const job=index.jobs.find(row=>row.id===url.pathname.slice(6));
        if(job) result=html(jobDetail(job));
      } else if(/^\/company\/[a-z0-9-]{1,120}$/.test(url.pathname)) {
        const company=companyPage(index,url.pathname.slice(9));
        if(company) result=html(company);
      }
      if(!result) result=html(layout('Page unavailable','<div class="empty"><h1>Page unavailable</h1><p>This listing may have closed or moved.</p><a class="btn primary" href="/">Find jobs</a></div>'),404);
    }
    return request.method==='HEAD'?new Response(null,{status:result.status,headers:result.headers}):result;
  } catch {
    console.error('request_failed');
    return html(layout('Temporarily unavailable','<div class="empty"><h1>Temporarily unavailable</h1><p>Please try again shortly.</p><a class="btn secondary" href="/">Return home</a></div>'),503);
  }
}
export default {
  fetch: workerFetch,
  scheduled(_event,env,ctx) { ctx.waitUntil(refreshFeeds(env).catch(()=>console.warn('scheduled_refresh_unavailable'))); }
};
export {workerFetch,refreshBoard,authorizedRefresh,statsCsv,refreshFeeds};
