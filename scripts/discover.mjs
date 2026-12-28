import { writeFile } from 'node:fs/promises';
import { readFeedJson } from '../dist/server/index.js';

// Discovery uses a licensed search API and writes a review queue. Sources must be
// verified and approved before the public index ingests them.
const key=process.env.BRAVE_SEARCH_API_KEY;
if(!key) {
  console.error('Set BRAVE_SEARCH_API_KEY for a permitted Brave Search API plan.');
  process.exit(1);
}
const queries=[
  'India cybersecurity jobs security engineer analyst employer careers',
  'India SOC analyst application security IAM GRC red team jobs career',
  'India cybersecurity fresher internship security analyst company careers',
  'India security engineer cloud security vulnerability management job employer'
];
const candidates=new Map();
for(const query of queries) {
  const endpoint=new URL('https://api.search.brave.com/res/v1/web/search');
  endpoint.search=new URLSearchParams({q:query,count:'20',country:'IN',search_lang:'en'}).toString();
  const data=await readFeedJson(endpoint.href,{Accept:'application/json','X-Subscription-Token':key});
  const rows=Array.isArray(data.web?.results)?data.web.results.slice(0,20):[];
  for(const row of rows) {
    if(typeof row.url!=='string'||typeof row.title!=='string'||row.url.length>1600) continue;
    let url;
    try {url=new URL(row.url);} catch {continue;}
    if(url.protocol!=='https:'||url.username||url.password||url.port) continue;
    if(!/\b(security|cybersecurity|infosec|appsec|soc|iam|grc|penetration|threat|devsecops)\b/i.test(row.title)) continue;
    url.hash='';
    candidates.set(url.href,{title:row.title.slice(0,220),url:url.href,query,review:'Verify employer, India location, source terms and publication status'});
  }
  // Avoid rapid requests to the provider.
  await new Promise(resolve=>setTimeout(resolve,1100));
}
await writeFile(new URL('../discovery-candidates.json',import.meta.url),JSON.stringify([...candidates.values()],null,2)+'\n');
console.log('Discovered '+candidates.size+' candidate links for source review.');
