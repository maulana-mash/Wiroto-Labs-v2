import {resolveModuleItem} from './shell.js';

const icons={
  demo:'M7 4v16l13-8z',fault:'M12 3 2 21h20L12 3z M12 9v5m0 3v1',
  reset:'M4 5v6h6 M4 11a8 8 0 1 1 2 7',
  view:'M2 12q10-16 20 0-10 16-20 0 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  work:'M3 6h8m4 0h6M3 12h3m4 0h11M3 18h11m4 0h3M11 4h4v4h-4zM6 10h4v4H6zM14 16h4v4h-4z',
  log:'M5 4h14v17H5zM9 3h6v3H9zM9 11h6m-6 5h6',
  close:'m6 6 12 12M18 6 6 18'
};
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[name]+'"/></svg>';
const el=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls});

// Move the actual controls before binding the simulation. Each input retains one owner.
export function mountWorkbench(host,id){
  const item=resolveModuleItem(id), root=host.querySelector('main');
  const get=s=>root.querySelector(s);
  const old=get('.svc-top'), tools=old.lastElementChild, env=get('.global-env-wrap');
  const tabs=get('.ch03-tabs'), job=tools.querySelector('.svc-job-pick');
  const work=get('.svc-work'), log=get('.svc-log'), model=get('#svc-model');
  const modes=get('.svc-modes'), inspect=get('.svc-inspect-bar,.el-view,.ch-options');
  const note=get('#mode-note'), meters=get('.svc-readings');
  const stage=el('div','stage'), bar=el('header','topbar'), actions=el('div','action-group');
  bar.innerHTML='<div class="title-group"><span class="fig-badge">'+item.code+'</span><h2 class="module-title">'+item.title+'</h2></div><span class="status-pill"><span class="status-dot"></span><span>Siap</span></span>';
  const badge=bar.lastElementChild;
  bar.append(actions);
  const panel=el('aside','hud-panel'), dock=el('nav','hud-dock');
  const pages={work,log,view:el('div','view-settings')};
  const titles={work:'Kontrol',log:id==='service'?'Progres':'Pengukuran',view:'Tampilan'};
  if(tabs) titles.log='Riwayat';
  const buttons={};
  const heading=el('div','hud-heading');
  heading.innerHTML='<h2></h2><button type="button" class="icon-btn" aria-label="Tutup panel">'+icon('close')+'</button>';
  panel.append(heading);
  function open(key){
    panel.hidden=!key;
    stage.dataset.panel=key||'';
    for(const [k,page] of Object.entries(pages)){
      page.hidden=k!==key;
      buttons[k].setAttribute('aria-expanded',String(key===k));
    }
    heading.firstChild.textContent=titles[key]||'';
    model.dispatchEvent(new Event('framing'));
  }
  const action=(button,name,label,handler)=>{
    button ||= el('button','btn');
    button.classList.add('btn');
    button.innerHTML=icon(name)+'<span>'+label+'</span>';
    button.title=label;
    button.setAttribute('aria-label',label);
    if(handler)button.onclick=handler;
    actions.append(button);
    return button;
  };
  const choose=idx=>{
    open('work');
    if(job){const select=job.querySelector('select'); select.selectedIndex=idx; select.dispatchEvent(new Event('change')); }
  };
  if(tabs){
    action(null,'demo','Demo',()=>{open('work');tabs.querySelector('[data-ch03-tab=demo]').click()});
    action(null,'work','Latihan',()=>{open('work');tabs.querySelector('[data-ch03-tab=flow]').click()});
  }else{
    action(get('#demo,#en-demo'),'demo','Demo',id==='service'?()=>choose(0):null);
    action(get('#fault'),'fault','Gangguan',job?()=>choose(1):null);
  }
  action(get('#clear,#restart,#ch03-reset,#en-reset'),'reset','Reset');
  if (env) {
    actions.append(env);
    const envBtn=env.querySelector('button');
    if (envBtn) {
      envBtn.setAttribute('aria-label','Suasana');
      envBtn.insertAdjacentHTML('beforeend','<span>Suasana</span>');
    }
  }
  for(const [key,page] of Object.entries(pages)){
    const b=action(null,key,titles[key],()=>open(stage.dataset.panel===key?null:key));
    buttons[key]=b;
    if(key!=='view')dock.append(b);
    panel.append(page);
  }
  heading.lastChild.onclick=()=>open(null);
  root.onkeydown=e=>{if(e.key==='Escape')open(null)};
  if(inspect)pages.view.append(inspect);
  pages.view.prepend(modes);
  work.querySelector('.svc-visual').remove();
  if(tabs||job)work.prepend(tabs||job);
  const telemetry=el('div','hud-telemetry');
  telemetry.append(note,meters);
  stage.append(model,dock,panel,telemetry);
  root.className='workbench-main workshop';
  root.dataset.module=id;
  root.replaceChildren(bar,stage);
  root.querySelectorAll('.hud-panel button').forEach(b=>b.classList.add('btn'));
  root.querySelectorAll('a[href*="module="]').forEach(a=>{
    a.onclick=e=>{e.preventDefault();document.querySelector('.nav-item[data-module-id="'+new URL(a.href).searchParams.get('module')+'"]')?.click()};
  });
  const status=()=>{
    const cranking=root.querySelector('.ign-start-btn.is-cranking');
    const ignActive=root.querySelector('.ign-switch [aria-pressed=true]');
    const keyBtn=root.querySelector('#key[aria-pressed=true]');
    const rpmEl=root.querySelector('#en-rpm,#ch-rpm,#gb-in,#stat-rpm');
    const rpmVal=rpmEl ? parseFloat(rpmEl.textContent.replace(/[^\d.,-]/g,'').replace(/\./g,'').replace(',','.')) : 0;
    const transEl=root.querySelector('#transmission');
    const engineActive=(Number.isFinite(rpmVal) && rpmVal > 0) || Boolean(transEl && /1\.500|Puli bebas/i.test(transEl.textContent));
    const loadEl=root.querySelector('#load');
    const loadTxt=loadEl?.textContent.trim() || '';
    const isElecSub=id==='starter' || id==='charging' || id==='ignition';
    let label='Siap';
    let ok=false;
    let warn=false;
    if (cranking) {
      label='Cranking';
      warn=true;
    } else if (isElecSub) {
      if (id === 'starter') {
        if (keyBtn) { label='Cranking'; warn=true; }
        else if (loadTxt === 'Hidup') { label='Mesin Hidup'; ok=true; }
        else { label='Mesin Mati'; }
      } else if (id === 'charging') {
        if (loadTxt === 'Aktif') { label='Mengisi Aki'; ok=true; }
        else if (keyBtn) { label='Mesin Hidup'; warn=true; }
        else { label='Mesin Mati'; }
      } else {
        if (loadTxt === 'Aktif') { label='Pengapian Aktif'; ok=true; }
        else if (keyBtn) { label='Pemicu ON'; warn=true; }
        else { label='Pengapian Mati'; }
      }
    } else if (engineActive) {
      label='Mesin Hidup';
      ok=true;
    } else if (keyBtn) {
      label='Aktif';
      ok=true;
    } else if (ignActive) {
      const k=ignActive.textContent.trim().toUpperCase();
      label=k==='OFF' ? 'Mesin Mati' : k==='ACC' ? 'Kontak ACC' : k==='ON' ? 'Kontak ON' : 'Siaga';
      warn=k==='ON' || k==='ACC';
    } else {
      const mode=root.querySelector('#mode,#en-mode-heading,#gb-feedback-title');
      label=mode?.textContent.trim() || 'Siap';
      ok=/terverifikasi|Berhasil/i.test(label);
    }
    badge.lastChild.textContent=label;
    badge.classList.toggle('is-ok',ok);
    badge.classList.toggle('is-warn',warn);
  };
  const observer=new MutationObserver(status);
  observer.observe(stage,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-pressed','class']});
  status();
  open(matchMedia('(min-width:1100px)').matches?'work':null);
  return ()=>observer.disconnect();
}
