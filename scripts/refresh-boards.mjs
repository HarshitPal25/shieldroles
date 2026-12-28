import {getIndex,refreshFeeds,INDIA_BOARD_IDS} from '../dist/server/index.js';
import {openLocalDatabase} from './local-db.mjs';
import {localEnvironment} from './local-refresh.mjs';

const db=openLocalDatabase();
try {
  const env=localEnvironment(db);
  const result=await refreshFeeds(env,INDIA_BOARD_IDS.length,fetch,null,INDIA_BOARD_IDS);
  const index=await getIndex(env);
  console.table(INDIA_BOARD_IDS.map(id=>{
    const source=index.sources.find(s=>s.id===id);
    return {board:source.platform,provider:source.provider || 'Key required',state:source.state,
      listings:index.jobs.filter(job=>job.source===id).length,lastSuccess:source.checkedAt || 'Never'};
  }));
  if(result.status==='busy') console.log('Another refresh is in progress.');
  if(result.status==='unavailable') console.log('Cannot reach the job feeds. Previous check times are shown.');
  if(result.status==='complete') console.log(result.checked+' feeds checked, '+result.failed+' failed. Recent checks are reused.');
  if(result.failed || result.status==='unavailable') process.exitCode=1;
} finally {db.close();}
