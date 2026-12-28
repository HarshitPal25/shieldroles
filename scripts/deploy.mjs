import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const database='shieldroles';
const wranglerVersion='4.177.0';

function wrangler(...args) {
  const capture=args.includes('--json');
  const npm=process.env.npm_execpath;
  if(!npm) throw new Error('Run this script using npm run deploy.');
  const result=spawnSync(process.execPath,[npm,'exec','--yes','--package=wrangler@'+wranglerVersion,
    '--','wrangler',...args],{
    cwd:root,stdio:['inherit',capture?'pipe':'inherit','inherit'],encoding:'utf8',
    env:{...process.env,WRANGLER_SEND_METRICS:'false'}
  });
  if(result.error) throw result.error;
  if(result.status!==0) throw new Error('Wrangler could not complete '+args.slice(0,2).join(' ')+'.');
  return capture?JSON.parse(result.stdout):undefined;
}

// Supply the directory and runner in tests so no Cloudflare account is needed.
export function deploy(directory,run,login=false) {
  const config=resolve(directory,'wrangler.toml');
  if(login) run('login');
  if(!existsSync(config)) {
    const template=readFileSync(resolve(directory,'wrangler.example.toml'),'utf8');
    const list=()=>{
      const databases=run('d1','list','--json');
      if(!Array.isArray(databases)) throw new Error('Unexpected D1 database list.');
      return databases.find(item=>item.name===database);
    };
    let db=list();
    if(!db) {
      run('d1','create',database,'--update-config=false');
      db=list();
    }
    if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(db?.uuid||'')) {
      throw new Error('Could not verify the ShieldRoles D1 database ID. Check Wrangler and retry.');
    }
    writeFileSync(config,template.replace('REPLACE_WITH_D1_DATABASE_ID',db.uuid),{flag:'wx'});
  }
  if(readFileSync(config,'utf8').includes('REPLACE_WITH_D1_DATABASE_ID')) {
    throw new Error('Set the D1 database ID in your existing wrangler.toml before deploying.');
  }
  run('deploy','--dry-run');
  run('d1','migrations','apply','DB','--remote');
  run('deploy');
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const interactive=process.stdin.isTTY && !process.env.CI && !process.env.CLOUDFLARE_API_TOKEN;
    deploy(root,wrangler,interactive && !existsSync(resolve(root,'wrangler.toml')));
  } catch(error) {
    console.error('Deployment stopped. '+error.message);
    process.exitCode=1;
  }
}
