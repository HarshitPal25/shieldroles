import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {deploy} from '../scripts/deploy.mjs';

const db={name:'shieldroles',uuid:'90eed748-7d45-4674-b052-aa43de831ece'};
function setup(t) {
  const directory=mkdtempSync(join(tmpdir(),'shieldroles-deploy-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  copyFileSync(new URL('../wrangler.example.toml',import.meta.url),join(directory,'wrangler.example.toml'));
  return {directory,config:join(directory,'wrangler.toml')};
}

test('first deploy provisions D1 once, checks the build and applies migrations before publishing',t=>{
  const {directory,config}=setup(t);
  const calls=[];
  let created=false;
  function run(...args) {
    const command=args.join(' ');
    calls.push(command);
    if(command==='d1 list --json') return created?[db]:[];
    if(command==='d1 create shieldroles --update-config=false') created=true;
  }
  deploy(directory,run,true);
  assert.deepEqual(calls,['login','d1 list --json','d1 create shieldroles --update-config=false',
    'd1 list --json','deploy --dry-run','d1 migrations apply DB --remote','deploy']);
  const toml=readFileSync(config,'utf8');
  assert.ok(toml.includes(db.uuid));
  assert.ok(toml.includes('binding = "DB"'));
  assert.ok(toml.includes('migrations_dir = "drizzle"'));
  calls.length=0;
  deploy(directory,run);
  assert.deepEqual(calls,['deploy --dry-run','d1 migrations apply DB --remote','deploy']);
  assert.equal(readFileSync(config,'utf8'),toml);
});

test('deploy reuses the named database and stops before publication if migrations fail',t=>{
  const {directory,config}=setup(t);
  const calls=[];
  assert.throws(()=>deploy(directory,(...args)=>{
    calls.push(args.join(' '));
    if(args[1]==='list') return [{name:'other'},db];
    if(args[1]==='migrations') throw new Error('Failed migration');
  }),/Failed migration/);
  assert.deepEqual(calls,['d1 list --json','deploy --dry-run','d1 migrations apply DB --remote']);
  writeFileSync(config,'database_id = "REPLACE_WITH_D1_DATABASE_ID"');
  assert.throws(()=>deploy(directory,()=>assert.fail('Unconfigured deployment')),/database ID/);
});
