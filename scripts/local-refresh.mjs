import { refreshFeeds } from '../dist/server/index.js';

import {existsSync,readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';

export function localEnvironment(db) {
  const file=new URL('../.env',import.meta.url);
  const local=existsSync(file)?parseEnv(readFileSync(file,'utf8')):{};
  const env={DB:db};
  for(const name of [
    'REFRESH_SECRET','SMARTRECRUITERS_API_KEY','JOOBLE_IN_API_KEY','JSEARCH_API_KEY','JSEARCH_PUBLISHERS',
    'SEARCHAPI_KEY','SEARCHAPI_PUBLISHERS','HIMALAYAS_API_KEY','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','APP_ORIGIN'
  ]) env[name]=process.env[name]??local[name];
  return env;
}

// Drain due batches on startup so a new local installation needn't wait for page views.
export async function refreshDue(env,fetcher=fetch) {
  const totals={checked:0,succeeded:0,failed:0};
  for(let i=0;i<50;i++) {
    const batch=await refreshFeeds(env,4,fetcher);
    if(batch.status!=='complete') return {...totals,status:batch.status};
    for(const field of Object.keys(totals)) totals[field]+=batch[field];
    if(batch.checked<4) break;
  }
  return {...totals,status:'complete'};
}
