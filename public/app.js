'use strict';
(() => {
  const KEY = 'shieldroles-tracker-v1';
  const STAGES = ['Saved', 'Applied', 'Interview', 'Offer', 'Closed'];
  function valid(record) {
    return record && typeof record === 'object' &&
      typeof record.id === 'string' && /^[a-z0-9-]{1,130}$/.test(record.id) &&
      ['title','company','location','category'].every(field=>typeof record[field]==='string' && record[field].length<=300);
  }
  function read() {
    try {
      const records=JSON.parse(localStorage.getItem(KEY)||'[]');
      return Array.isArray(records)?records.filter(valid).slice(0,250).map(record=>({...record,stage:STAGES.includes(record.stage)?record.stage:'Saved'})):[];
    } catch { return []; }
  }
  let records=[];
  let account=null;
  let busy=false;
  let syncEnabled=false;
  let modeMessage='';
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('shieldroles-tracker'):null;
  const get=id=>document.getElementById(id);
  async function api(path,body) {
    const options={credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)};
    if(body) Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json','X-ShieldRoles':'tracker'},body:JSON.stringify(body)});
    const res=await fetch(path,options);
    if(!res.ok) throw new Error(String(res.status));
    return res.json();
  }
  function render() {
    renderButtons();
    renderTracker();
    for(const button of document.querySelectorAll('.save-job, #tracker select, #tracker button, #account-actions button, #clear-tracker, #export-tracker')) button.disabled=busy;
    if(!get('tracker-mode')) return;
    const guests=read();
    get('sign-in').hidden=!syncEnabled || !!account;
    get('sign-out').hidden=!account;
    get('import-guest').hidden=!account || !guests.some(g=>!records.some(r=>r.id===g.id));
    get('clear-tracker').hidden=!records.length;
    const status=account?'Signed in with Google. Changes sync to this account. Guest saves remain on this browser.':
      'Guest mode. Saves stay in this browser.'+(syncEnabled?' Sign in to sync across devices.':'');
    get('tracker-mode').textContent=modeMessage || (busy?'Updating tracker…':status);
  }
  async function hydrate() {
    if(busy) return;
    busy=true;
    render();
    try {
      const state=await api('/api/tracker');
      account=state.signedIn?{tag:state.tag,version:state.version}:null;
      syncEnabled=state.enabled;
      records=account?state.records.filter(valid):read();
      modeMessage='';
      if(new URLSearchParams(location.search).get('login')==='failed') {
        modeMessage='Google sign-in did not finish. Try again or keep using guest mode.';
        history.replaceState(null,'','/tracker');
      }
    } catch {
      account=null;
      records=read();
      syncEnabled=false;
      modeMessage='Sync is unavailable. Showing guest saves on this browser only.';
    } finally {busy=false;render();}
  }
  async function persist() {
    if(busy) return;
    if(!account) {
      try {localStorage.setItem(KEY,JSON.stringify(records));}
      catch {window.alert('Your browser could not save these changes. Check browser storage settings.');records=read();}
      render();
      return;
    }
    const snapshot={...account,records};
    busy=true;
    render();
    try {
      const result=await api('/api/tracker',snapshot);
      account.version=result.version;
      channel?.postMessage('updated');
    } catch(error) {
      busy=false;
      await hydrate();
      window.alert(error.message==='409'?'The tracker changed on another page. Check the latest records and retry.':'Sync could not be confirmed. Check the tracker before retrying.');
    } finally {busy=false;render();}
  }
  function element(tag,className,text) {
    const node=document.createElement(tag);
    if(className) node.className=className;
    if(text!==undefined) node.textContent=text;
    return node;
  }
  function renderButtons() {
    for(const node of document.querySelectorAll('.tracker-count')) {
      node.hidden=records.length===0;
      node.textContent=String(records.length);
    }
    for(const button of document.querySelectorAll('.save-job')) {
      try {
        const job=JSON.parse(button.dataset.job);
        const saved=records.some(record=>record.id===job.id);
        button.setAttribute('aria-pressed',String(saved));
        button.setAttribute('aria-label',(saved?'Remove saved job ':'Save ')+job.title);
        button.title=saved?'Remove saved job':'Save job';
      } catch { button.disabled=true; }
    }
  }
  function renderTracker() {
    const target=document.getElementById('tracker');
    if(!target) return;
    target.replaceChildren();
    for(const stage of STAGES) {
      const column=element('section','tracker-column');
      const heading=element('h2','',stage);
      const jobs=records.filter(record=>record.stage===stage);
      heading.append(element('span','',String(jobs.length)));
      column.append(heading);
      if(!jobs.length) column.append(element('p','tracker-empty','No roles'));
      for(const job of jobs) {
        const card=element('article','tracker-card');
        card.append(element('p','muted',job.company));
        const link=element('a','tracker-title',job.title);
        link.href='/jobs/'+encodeURIComponent(job.id);
        card.append(link,element('p','muted',job.location));
        const label=element('label','field');
        label.append(element('span','','Application stage'));
        const select=element('select');
        for(const stageName of STAGES) {
          const option=element('option','',stageName);
          option.value=stageName;
          select.append(option);
        }
        select.value=stage;
        select.addEventListener('change',()=>{
          job.stage=select.value;
          persist();
        });
        label.append(select);
        const remove=element('button','text-button','Remove');
        remove.type='button';
        remove.addEventListener('click',()=>{
          records=records.filter(record=>record.id!==job.id);
          persist();
        });
        card.append(label,remove);
        column.append(card);
      }
      target.append(column);
    }
  }
  function toggleSave(button) {
    let job;
    try { job=JSON.parse(button.dataset.job); } catch { return; }
    if(!valid(job)) return;
    if(records.some(record=>record.id===job.id)) records=records.filter(record=>record.id!==job.id);
    else {
      if(records.length>=250) { window.alert('Your tracker has reached its 250-job limit. Remove a saved role to add another.'); return; }
      records.push({...job,stage:'Saved'});
    }
    persist();
  }
  function bindSaveButtons() {
    for(const button of document.querySelectorAll('.save-job')) {
      button.disabled=busy;
      button.addEventListener('click',()=>toggleSave(button));
    }
  }
  bindSaveButtons();
  const exportButton=document.getElementById('export-tracker');
  if(exportButton) exportButton.addEventListener('click',()=>{
    const blob=new Blob([JSON.stringify(records,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const link=element('a');
    link.href=url;
    link.download='shieldroles-tracker.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  get('import-guest')?.addEventListener('click',()=>{
    if(!account || busy) return;
    const ids=new Set(records.map(record=>record.id));
    const extra=read().filter(job=>!ids.has(job.id));
    if(extra.length+records.length>250) return window.alert('Copying these jobs would exceed 250 saves. Remove some jobs first.');
    if(!window.confirm('Copy '+extra.length+' guest saves to this Google account? Existing account stages and local copies will be kept.')) return;
    records.push(...extra);
    persist();
  });
  get('clear-tracker')?.addEventListener('click',()=>{
    if(busy || !window.confirm(account?'Remove all saved jobs from this account on every device?':'Remove all guest saves from this browser?')) return;
    records=[];
    persist();
  });
  get('sign-out')?.addEventListener('click',async()=>{
    if(busy || !account) return;
    busy=true;
    render();
    try {
      await api('/auth/logout',{logout:true});
      account=null;
      records=read();
      channel?.postMessage('signed-out');
    } catch {window.alert('Sign-out was not confirmed. Please try again.');}
    finally {busy=false;render();}
  });
  window.addEventListener('storage',event=>{
    if(!busy && (event.key===KEY || event.key===null)) {
      if(!account) records=read();
      render();
    }
  });
  channel?.addEventListener('message',()=>hydrate());
  window.addEventListener('pageshow',event=>{ if(event.persisted) hydrate(); });
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible' && syncEnabled) hydrate();
  });
  hydrate();

  const refreshButton=get('check-jobs');
  const progress=get('feed-progress');
  if(!refreshButton || !progress) return;
  const filterToggle=get('toggle-filters');
  if(filterToggle) {
    filterToggle.hidden=false;
    filterToggle.addEventListener('click',()=>{
      const expanded=filterToggle.getAttribute('aria-expanded')!=='true';
      filterToggle.setAttribute('aria-expanded',String(expanded));
      filterToggle.querySelector('span').textContent=expanded?'−':'+';
    });
  }
  const sort=get('sort');
  sort?.addEventListener('change',()=>sort.form.requestSubmit());
  const refreshText=refreshButton.querySelector?.('span')||refreshButton;
  refreshButton.hidden=false;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function showLatest() {
    // Reuse the server's sorting, filters and pagination. Never submit an
    // in-progress edit from the search box or replace the tracker state.
    const res=await fetch(location.pathname+location.search,{
      cache:'no-store',redirect:'error',credentials:'same-origin',signal:AbortSignal.timeout(15000)
    });
    if(!res.ok) throw new Error('Listings unavailable');
    const page=new DOMParser().parseFromString(await res.text(),'text/html');
    if(!page.getElementById('job-results')) throw new Error('Invalid listings');
    const active=document.activeElement?.closest?.('#job-results .save-job')?.dataset.job;
    for(const selector of ['.stats-strip','#latest-feed','.results-heading > div','#job-results']) {
      const update=page.querySelector(selector);
      if(update) document.querySelector(selector)?.replaceWith(update);
    }
    for(const select of document.querySelectorAll('#filter-form select, .city-search select')) {
      const form=select.closest('.city-search')?'.city-search':'#filter-form';
      const update=page.querySelector(form+' select[name="'+select.name+'"]');
      if(update && select!==document.activeElement && [...update.options].some(option=>option.value===select.value)) {
        update.value=select.value;
        select.replaceWith(update);
      }
    }
    bindSaveButtons();
    renderButtons();
    if(active) [...document.querySelectorAll('.save-job')].find(button=>button.dataset.job===active)?.focus({preventScroll:true});
  }
  async function checkListings() {
    if(refreshButton.disabled) return;
    refreshButton.disabled=true;
    refreshButton.setAttribute('aria-label','Checking for new jobs');
    refreshText.textContent='Checking…';
    progress.textContent='Checking for new jobs…';
    let checked=0,failed=0,startedAt,lastPaint=Date.now();
    let message='Some feeds are still updating. Showing the latest available listings.';
    try {
      const deadline=Date.now()+5*60_000;
      for(let attempt=0;attempt<60 && Date.now()<deadline;attempt++) {
        const headers={'X-ShieldRoles':'listings'};
        if(startedAt) headers['X-Board-Start']=String(startedAt);
        const response=await fetch('/api/jobs/refresh',{
          method:'POST',headers,cache:'no-store',redirect:'error',credentials:'same-origin',
          signal:AbortSignal.timeout(105000)
        });
        if(!response.ok) throw new Error('Refresh unavailable');
        const result=await response.json();
        startedAt=result.startedAt;
        if(result.status==='unavailable') {
          message='Live checks unavailable. Showing the last saved listings.';
          break;
        }
        if(result.status==='busy') {
          progress.textContent='Another refresh is running. Loading its results…';
          await wait(1500);
        } else {
          checked+=result.checked;
          failed+=result.failed;
          if(!result.remaining) {
            if(failed) message=(checked-failed)+' feeds updated · '+failed+' unavailable. Previous listings kept.';
            else if(checked) message=checked+' feed'+(checked===1?'':'s')+' checked. Listings updated.';
            else message='Latest saved listings loaded. Recent checks are shared across visits.';
            break;
          }
          progress.textContent='Checking for jobs · '+result.remaining+' feeds remaining';
        }
        if(Date.now()-lastPaint>6000) {
          await showLatest();
          lastPaint=Date.now();
        }
      }
    } catch {
      message='Live checks interrupted. Showing the latest available listings.';
    } finally {
      // Always re-read, even on a shared sweep or when an upstream feed failed.
      try {await showLatest();}
      catch {message='Couldn’t reload results. Showing the previous listings.';}
      progress.textContent=message;
      refreshText.textContent='Refresh jobs';
      refreshButton.disabled=false;
      refreshButton.setAttribute('aria-label','Refresh jobs');
    }
  }
  refreshButton.addEventListener('click',checkListings);
  window.addEventListener('pageshow',event=>{if(event.persisted) checkListings();});
  checkListings();
})();
