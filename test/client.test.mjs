import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const client=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const key='shieldroles-tracker-v1';
const guest={id:'gh-test-1',title:'Security Engineer',company:'Example',category:'Application security',location:'India',stage:'Interview'};
const settle=()=>new Promise(resolve=>setImmediate(resolve));

class Control {
  constructor() {this.handlers={};this.children=[];this.dataset={};}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  setAttribute(k,v){this[k]=v;}
  addEventListener(name,fn){this.handlers[name]=fn;}
  click(){if(!this.disabled) return this.handlers.click();}
}
async function browser(store,state) {
  const elements={};
  for(const id of ['tracker-mode','tracker','sign-in','sign-out','import-guest','clear-tracker']) elements[id]=new Control();
  const button=new Control();
  button.dataset.job=JSON.stringify(guest);
  const sent=[];
  const document={
    createElement:()=>new Control(),addEventListener(){},
    querySelectorAll:selector=>selector.startsWith('.save-job')?[button]:[],
    getElementById:id=>elements[id]
  };
  const window={addEventListener(){},alert:message=>assert.fail(message),confirm:()=>true};
  const fetch=async(path,options)=>{
    if(options.method==='POST') {
      sent.push({path,body:JSON.parse(options.body)});
      return Response.json({version:1});
    }
    return Response.json(state);
  };
  const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
  runInNewContext(client,{location:{search:''},document,window,localStorage,fetch,AbortSignal,URLSearchParams});
  await settle();
  return {button,elements,sent};
}
test('guest saves, application stages and reloads stay local, including when Google is available',async()=>{
  const store=new Map();
  const state={enabled:true,signedIn:false};
  const {button,elements,sent}=await browser(store,state);
  assert.equal(elements['sign-in'].hidden,false);
  button.click();
  assert.equal(button['aria-pressed'],'true');
  const select=elements.tracker.children[0].children.at(-1).children[3].children[1];
  select.value='Interview';
  select.handlers.change();
  assert.deepEqual(JSON.parse(store.get(key)),[guest]);
  assert.equal(sent.length,0);
  const reopened=await browser(store,{enabled:false,signedIn:false});
  assert.equal(reopened.button['aria-pressed'],'true');
  assert.equal(reopened.elements['sign-in'].hidden,true);
  reopened.button.click();
  assert.deepEqual(JSON.parse(store.get(key)),[]);
});
test('Google sign-in keeps guest records separate until explicit copy and restores them on logout',async()=>{
  const store=new Map([[key,JSON.stringify([guest])]]);
  const account={...guest,id:'gh-test-2',stage:'Applied'};
  const {button,elements,sent}=await browser(store,{enabled:true,signedIn:true,records:[account],tag:'test',version:0});
  assert.equal(button['aria-pressed'],'false');
  assert.equal(elements['import-guest'].hidden,false);
  assert.equal(sent.length,0);
  elements['import-guest'].click();
  await settle();
  assert.deepEqual(sent[0].body.records,[account,guest]);
  assert.equal(elements['import-guest'].hidden,true);
  assert.deepEqual(JSON.parse(store.get(key)),[guest]);
  await elements['sign-out'].click();
  assert.equal(sent[1].path,'/auth/logout');
  assert.equal(button['aria-pressed'],'true');
  assert.equal(elements['sign-in'].hidden,false);
  assert.deepEqual(JSON.parse(store.get(key)),[guest]);
});

test('opening and refreshing the board loads filtered results and keeps the saved state on new cards',async()=>{
  const calls=[];
  const button=new Control(),progress=new Control();
  const cards=[];
  let displayed;
  const newCard=()=>{
    const card=new Control();
    card.dataset.job=JSON.stringify(guest);
    cards.push(card);
    return card;
  };
  const initial=newCard();
  const document={
    addEventListener(){},
    getElementById:id=>({'check-jobs':button,'feed-progress':progress})[id],
    querySelectorAll:selector=>selector.startsWith('.save-job')?[cards.at(-1)]:[],
    querySelector:selector=>selector==='#job-results'?{replaceWith(node){displayed=node;newCard();}}:null
  };
  class DOMParser {
    parseFromString(value) {
      return {getElementById:()=>true,querySelector:selector=>selector==='#job-results'?value:null};
    }
  }
  const fetch=async(path,options)=>{
    if(path==='/api/tracker') return Response.json({enabled:false,signedIn:false});
    calls.push({path,options});
    if(path==='/api/jobs/refresh') {
      const first=!options.headers['X-Board-Start'];
      return Response.json({status:'complete',startedAt:100,remaining:first?1:0,checked:1,failed:0});
    }
    return new Response('filtered-list-'+calls.length);
  };
  let stored=JSON.stringify([guest]);
  const localStorage={getItem:()=>stored,setItem:(key,value)=>{stored=value;}};
  const location={pathname:'/jobs',search:'?q=analyst&level=Junior&page=2'};
  const window={addEventListener(){}};
  runInNewContext(client,{location,window,document,DOMParser,localStorage,fetch,AbortSignal,URLSearchParams});
  await settle();
  assert.deepEqual(calls.map(c=>c.path),['/api/jobs/refresh','/api/jobs/refresh','/jobs?q=analyst&level=Junior&page=2']);
  assert.equal(calls[0].options.method,'POST');
  assert.equal(calls[0].options.headers['X-ShieldRoles'],'listings');
  assert.equal(calls[1].options.headers['X-Board-Start'],'100');
  assert.ok(calls.every(c=>c.options.cache==='no-store'));
  assert.equal(displayed,'filtered-list-3');
  assert.notEqual(initial,cards.at(-1));
  assert.equal(cards.at(-1)['aria-pressed'],'true');
  assert.match(progress.textContent,/2 feeds checked/);
  assert.equal(button.disabled,false);
  await button.click();
  assert.equal(displayed,'filtered-list-6');
  cards.at(-1).click();
  assert.deepEqual(JSON.parse(stored),[]);
});
