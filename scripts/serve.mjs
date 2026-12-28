import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { refreshDue,localEnvironment } from './local-refresh.mjs';
import worker from '../dist/server/index.js';
import { openLocalDatabase } from './local-db.mjs';

const port=Number(process.env.SHIELDROLES_PORT||4173);
if(!Number.isInteger(port)||port<1024||port>65535) throw new Error('Invalid port');
const db=openLocalDatabase();
const env=localEnvironment(db);
const allowRefresh=process.env.SHIELDROLES_OFFLINE!=='1';
env.OFFLINE=!allowRefresh;
const appOrigin='http://127.0.0.1:'+port;
const server=createServer(async (incoming,outgoing)=>{
  try {
    const rawUrl=incoming.url||'/';
    if(!rawUrl.startsWith('/')||rawUrl.startsWith('//')) {
      outgoing.writeHead(400,{'Content-Type':'text/plain'}).end('Invalid request');
      return;
    }
    const options={method:incoming.method,headers:incoming.headers};
    if (incoming.method==='POST' && rawUrl==='/api/tracker') {
      options.body=Readable.toWeb(incoming);
      options.duplex='half';
    } else incoming.resume();
    const origin=incoming.headers.host==='localhost:'+port?'http://localhost:'+port:appOrigin;
    const request=new Request(origin+rawUrl,options);
    const result=await worker.fetch(request,env,{});
    const headers=Object.fromEntries(result.headers);
    if(result.headers.has('set-cookie')) headers['set-cookie']=result.headers.getSetCookie();
    outgoing.writeHead(result.status,headers);
    outgoing.end(incoming.method==='HEAD'?undefined:Buffer.from(await result.arrayBuffer()));
  } catch {
    outgoing.writeHead(500,{'Content-Type':'text/plain'}).end('Request failed');
  }
});
server.requestTimeout=20_000;
server.headersTimeout=10_000;
let refreshTimer;
server.listen(port,'127.0.0.1',()=>{
  console.log('ShieldRoles preview: '+appOrigin);
  if(allowRefresh) {
    let busy=false;
    const run=async()=>{
      if(busy) return;
      busy=true;
      try {
        const totals=await refreshDue(env);
        if(totals.checked) console.log('Refresh',totals);
      } catch { console.warn('Local scheduled refresh failed'); }
      finally { busy=false; }
    };
    run();
    refreshTimer=setInterval(run,5*60_000);
    refreshTimer.unref();
  }
});
const shutdown=()=>{clearInterval(refreshTimer);server.close(()=>{db.close();process.exit(0);});};
process.on('SIGINT',shutdown);
process.on('SIGTERM',shutdown);
