import {dieselPanel} from './dieselPanel.js';
import {header} from './catalog.js';
import {EngineBench} from './core/engine.js';
import {bindGlobalEnvMenus,renderEnvSelectorMarkup} from './shell.js';

const $=id=>document.getElementById(id);
const fmt=(n,d=0)=>n.toLocaleString('id-ID',{minimumFractionDigits:d,maximumFractionDigits:d});
const range=(id,label,min,max,step,value)=>`<label class="ch-range">${label}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"><output id="${id}-value"></output></label>`;

export function engine(id, host = document.body){
  const b=new EngineBench(id),{job,ohv}=b;
  const embedded = host !== document.body;
  const options={mode:'normal',labels:true,distance:65,focus:-1};
  let view, disposed = false, rafId = 0, unbindEnv = null;
  const diesel=b.diesel?dieselPanel(b):null;
  const metrics=diesel?diesel.metrics:ohv?['Putaran','Engkol','Pengapian','Kompresi 1']:['Putaran','Target','Cam masuk','Injeksi'];
  const comparison=diesel?diesel.comparison:ohv?['Sil. 1 (bar)','Sil. 4 (bar)','BTDC']:['Cam masuk','DTC virtual','Pulsa (ms)'];
  document.title=job.title+' | Wiroto Labs';
  host.insertAdjacentHTML('afterbegin',(embedded?'':header('Engine Lab'))+`
  <main class="lab-wrap svc power chassis engine">
    <div class="svc-top">
      <div><h1>${job.title}</h1><small>${job.code} &middot; ${job.note}</small></div>
      <div>${renderEnvSelectorMarkup()}<button id="demo">Demo</button><button id="fault">Latihan gangguan</button><button id="clear">Reset</button></div>
    </div>
    <div class="svc-layout">
      <section class="svc-work">
        <div class="svc-visual">
          <div class="svc-modes">
            <button data-view="normal">Normal</button><button data-view="xray">X-Ray</button>
            <button data-view="explode">Terurai</button><button id="labels">Penanda</button>
            <button id="home-view">Reset kamera</button>
          </div>
          <div id="svc-model"><span>Memuat rakitan mesin.</span></div>
          <div id="mode-note">Putar model untuk melihat penggerak &middot; Pilih penanda untuk fokus</div>
          <div class="svc-readings">${metrics.map((m,i)=>`<div><small>${m}</small><strong id="metric${i}"></strong></div>`).join('')}</div>
        </div>
        <div class="svc-card">
          <div class="svc-row"><h2>Kontrol mesin</h2><button id="key" class="recommended"></button></div>
          ${diesel?`<div class="ch-buttons">${diesel.setup}</div>`:''}
          ${range('rpm','Putaran',750,4500,50,b.rpm)}
          ${range('load','Beban',0,100,5,b.load)}
          <div class="ch-buttons">
            <label>Kecepatan visual <select id="speed"><option value=".02">0,02x</option><option value=".1" selected>0,1x</option><option value=".5">0,5x</option><option value="1">1x</option></select></label>
            ${ohv?'<button id="turn15">+15&deg;</button><button id="turn90">+90&deg;</button>':''}
          </div>
          <div class="svc-row ch-options"><label>Fokus bagian <select id="part"><option value="-1">Semua</option></select></label>
          <label>Jarak terurai <input id="distance" type="range" min="10" max="100" step="5" value="65"><output id="space">65%</output></label></div>
        </div>
      </section>
      <aside class="svc-log">
        <div class="svc-card">
          <h2 id="mode"></h2><p>${job.goal}</p>
          <div class="svc-coach" role="status" id="coach"></div>
          ${diesel?diesel.lesson:ohv?`<p id="tdc"></p><div class="ch-buttons"><button id="align">Ke tanda 90&deg; berikutnya</button>
          <label>Target celah <select id="gap"><option value=".05">0,05 mm</option><option value=".25" selected>0,25 mm</option><option value=".45">0,45 mm</option></select></label></div>
          ${range('timing','BTDC',0,15,1,8)}`:'<p id="dtc"></p>'}
          <div class="ch-buttons"><button id="record" class="recommended">Catat pengukuran</button>
          <button id="fix" hidden>${diesel?'Terapkan':ohv?'Setel celah':'Pulihkan OCV'}</button></div>
        </div>
        <div class="svc-card">
          <h2>Siklus empat langkah</h2>
          <p>${diesel?'Urutan pembakaran':'Urutan pengapian'} &nbsp; 1 &rarr; 3 &rarr; 4 &rarr; 2</p>
          <div class="en-cycle">${[1,2,3,4].map(n=>`<div><small>Sil. ${n}</small><b id="phase${n}"></b></div>`).join('')}</div>
          <p id="signals"></p>
        </div>
        ${diesel?diesel.flow:''}
        <div class="svc-card">
          <h2>Bukti pengukuran</h2>
          <table><thead><tr><th>Parameter</th><th>Awal</th><th>Akhir</th></tr></thead>
          <tbody>${comparison.map((v,i)=>`<tr><td>${v}</td><td id="before${i}"></td><td id="after${i}"></td></tr>`).join('')}</tbody></table>
          <p>Nilai acuan simulasi untuk latihan. Gunakan manual kendaraan untuk praktik bengkel.</p>
          <a href="?module=${diesel?diesel.other.id:ohv?'k3ve':'k5'}">${diesel?diesel.other.title:ohv?'Avanza K3-VE':'Kijang 5K'} &rarr;</a>
        </div>
      </aside>
    </div>
  </main>`);
  function display(){
    const s=b.sample(),rpm=fmt(s.rpm)+' RPM';
    const vals=diesel?diesel.readings(s,rpm):ohv?[rpm,fmt(s.deg%720,1)+'°',s.timing+'°',s.rpm?fmt(s.cylinders[0].compression,1)+' bar':'—']:
      [rpm,fmt(s.target)+'°',fmt(s.advance,1)+'°',fmt(s.pulse,1)+' ms'];
    vals.forEach((v,i)=>$('metric'+i).textContent=v);
    s.cylinders.forEach((c,i)=>{
      const el=$('phase'+(i+1));
      el.textContent=c.phase;el.dataset.phase=c.phase;
    });
    if(diesel)diesel.display(s);
    else if(ohv){
      $('tdc').textContent=b.running?'Matikan mesin untuk memutar engkol manual.':b.tdc<0?'Cari TMA kompresi dengan tombol +15° atau +90°.':'TMA kompresi silinder '+(b.tdc+1)+' · Celah '+fmt(b.tuning.gaps[b.tdc],2)+' mm';
      $('signals').textContent='Poros nok '+fmt(s.cam,1)+'° · Katup masuk hijau, buang merah.';
    }else{
      $('dtc').textContent=s.rpm?'DTC virtual · '+s.dtc+' · Torsi '+fmt(s.torque,1)+' Nm':'Mesin mati · OCV tanpa perintah';
      $('signals').textContent='CKP '+fmt(s.ckp)+' RPM · CMP '+fmt(s.cmp)+' RPM · TPS '+s.tps+'% · MAP '+fmt(s.map,1)+' kPa · ECT '+s.ect+' °C';
    }
  }
  function sync(){
    $('key').textContent=b.running?'Matikan mesin':'Nyalakan mesin';
    $('mode').textContent=b.complete?'Selesai':b.fault?'Diagnosis':b.repaired?'Verifikasi':'Praktik terbimbing';
    $('coach').textContent=diesel&&!b.rail&&!b.warm&&!b.heating&&b.message===job.goal?'Aktifkan pemanas awal sebelum menyalakan mesin.':b.message===job.goal?(b.running?'Catat pengukuran saat kondisi uji tercapai.':'Nyalakan mesin, lalu catat pengukuran.'):b.message;
    $('fix').hidden=!b.fault||!b.before;
    $('record').disabled=b.complete;
    $('record').textContent=b.repaired?'Ukur ulang':'Catat pengukuran';
    for(const k of ['rpm','load']){
      $(k).value=b[k];$(k+'-value').textContent=fmt(b[k])+(k==='rpm'?' RPM':'%');
    }
    if(ohv){
      for(const k of ['align','turn15','turn90','gap','timing'])$(k).disabled=b.running;
      $('timing').value=b.tuning.timing;$('timing-value').textContent=b.tuning.timing+'°';
    }
    $('speed').value=String(b.speed).replace(/^0\./,'.');
    if(diesel){
      const turbo=Array.from($('part').options).find(o=>o.textContent==='Turbo');
      if(turbo){
        turbo.disabled=b.variant==='2L';
        if(turbo.disabled&&options.focus===Number(turbo.value))options.focus=-1;
      }
    }
    $('part').value=String(options.focus);
    $('space').textContent=options.distance+'%';
    $('labels').setAttribute('aria-pressed',String(options.labels));
    for(const btn of document.querySelectorAll('[data-view]'))btn.setAttribute('aria-pressed',String(options.mode===btn.dataset.view));
    for(const key of ['before','after']){
      const s=b[key];
      const values=!s?comparison.map(()=>String.fromCharCode(8212)):diesel?diesel.evidence(s):ohv?[fmt(s.cylinders[0].compression,1),fmt(s.cylinders[3].compression,1),s.timing+'°']:
        [fmt(s.advance,1)+'°',s.dtc,fmt(s.pulse,1)];
      values.forEach((v,i)=>$(key+i).textContent=v);
    }
    display();view?.sync();
  }
  function reset(fault=false){
    b.reset(fault);options.focus=-1;options.mode='normal';options.labels=true;
    if(diesel)$('repair').selectedIndex=0;
    if(ohv)$('gap').selectedIndex=fault?0:1;
    view?.reset();sync();
  }
  $('demo').onclick=()=>{reset();if(diesel&&!b.rail)b.warm=true;b.start();options.mode='xray';sync()};
  $('fault').onclick=()=>reset(true);
  $('clear').onclick=()=>reset();
  $('key').onclick=()=>{b.start();sync()};
  $('record').onclick=()=>{b.record();sync()};
  $('fix').onclick=()=>{b.fix(diesel?$('repair').value:ohv?Number($('gap').value):undefined);sync()};
  if(diesel){
    $('variant').onchange=()=>{
      if(b.selectVariant($('variant').value)){
        options.focus=-1;$('repair').selectedIndex=0;
        view?.reset();
      }
      sync();
    };
    if(b.rail)$('confirm').onclick=()=>{b.confirmZero();sync()};
    else $('glow').onclick=()=>{b.preheat();sync()};
  }
  if(ohv){
    for(const step of [15,90])$('turn'+step).onclick=()=>{b.turn(step);sync()};
    $('align').onclick=()=>{b.crankDeg=(Math.floor(b.crankDeg/90)+1)*90%720;sync()};
    $('timing').oninput=()=>{b.tuning.timing=Number($('timing').value);sync()};
  }
  for(const k of ['rpm','load','speed'])$(k).oninput=()=>{b[k]=Number($(k).value);sync()};
  for(const el of document.querySelectorAll('[data-view]'))el.onclick=()=>{options.mode=el.dataset.view;options.focus=-1;sync()};
  $('distance').oninput=()=>{options.mode='explode';options.focus=-1;options.distance=Number($('distance').value);sync()};
  $('labels').onclick=()=>{options.labels=!options.labels;sync()};
  $('part').onchange=()=>{options.focus=Number($('part').value);sync()};
  $('home-view').onclick=()=>{options.focus=-1;view?.reset();sync()};
  unbindEnv = bindGlobalEnvMenus(host);
  let previous=performance.now(),updated=0;
  function tick(now){
    if (disposed) return;
    const dt=Math.min(.1,(now-previous)/1000);previous=now;
    if((b.running||b.heating||b.residual)&&!document.hidden){
      const wasPending=!b.running;
      b.tick(dt);
      if(wasPending&&!b.heating&&!b.residual)sync();
      if(now-updated>=80){updated=now;display()}
    }
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);sync();
  import('./scene/engineScene.js').then(({engineScene})=>{
    if (disposed) return null;
    return engineScene($('svc-model'),b,options,sync);
  }).then(ready=>{
    if (!ready) return;
    if (disposed) { ready.dispose?.(); return; }
    view=ready;$('svc-model').querySelector('span')?.remove();
    view.parts.forEach((name,i)=>$('part').add(new Option(name,String(i))));
    sync();
  }).catch(error=>{
    if (disposed) return;
    console.error(error);
    $('svc-model').textContent='Tampilan 3D tidak tersedia. Pengukuran tetap aktif.';
    for(const el of document.querySelectorAll('.svc-modes,.ch-options,#mode-note'))el.hidden=true;
  });
  return () => {
    disposed = true;
    if (rafId) cancelAnimationFrame(rafId);
    unbindEnv?.();
    view?.dispose?.();
    view = null;
  };
}
