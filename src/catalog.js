import { engineJobs } from './core/engine.js';
import { chassisJobs } from './core/chassis.js';
import { electricalJobs } from './core/engineElectrical.js';
import { MODULES } from './core/modulesData.js';

const symbols = [
  '<path d="M10 13h28v21H10zM14 9h5v4m10 0V9h5v4M15 22h6m-3-3v6m10-3h5M7 30H5V17h5m28 0h5v13h-5"/>',
  '<path d="M24 5v38M8 14l32 20M8 34l32-20M18 9l6 6 6-6m0 30-6-6-6 6M8 21l8-2-1-8m25 16-8 2 1 8M15 37l1-8-8-2m25-16-1 8 8 2"/>',
  '<path d="M11 6h26v14l-4 5H15l-4-5zM11 11h26M11 15h26M20 25l-2 10a6 6 0 1 0 12 0l-2-10"/><circle cx="24" cy="36" r="2"/>',
  '<circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="8"/><circle cx="24" cy="24" r="2"/><path d="M35 9q12 6 7 21l-7-2q2-8-5-12zM14 18l2-2m-3 12 2 3m9 4h2"/>',
];
export const plans = [
  ['Electrical Lab','Kelistrikan', MODULES.filter(m => m.id.startsWith('fig')).concat(electricalJobs)],
  ['Air Conditioning Lab','Sistem AC', MODULES.filter(m => m.id.startsWith('ac'))],
  ['Engine Lab','Mesin', engineJobs],
  ['Chassis Lab','Sasis', chassisJobs, ['Poros propeler dan diferensial','Kemudi, suspensi dan roda']],
];

export function header(title = 'Katalog lab') {
  return `<header class="lab-header"><div class="lab-wrap">
    <a class="lab-logo" href="./index.html"><img src="./assets/logo.png" alt="">Wiroto Labs</a>
    <span>${title}</span><a class="lab-link" href="${title === 'Katalog lab' ? '?inspect=ac_compressor' : title==='Engine Lab'?'./index.html#lab-2':title==='Chassis Lab'?'./index.html#lab-3':title==='Electrical Lab'?'./index.html#lab-0':'./index.html#lab-1'}">${title === 'Katalog lab' ? 'Inspeksi 3D' : 'Katalog lab'} &nearr;</a>
  </div></header>`;
}

function illustration() {
  const ring = (x,color,angle) => `<g transform="translate(${x} 87)">
    <circle r="63" cy="7" fill="#03152b" stroke="#69889b" stroke-width="2"/>
    <circle r="62" fill="#14273a" stroke="${color}" stroke-width="7"/>
    <circle r="53" fill="#f1f6f6"/>
    ${Array.from({length:41},(_,i)=>`<path transform="rotate(${i*6.5-130})" d="M0 -48V-${i%5?44:39}" stroke="#203851" stroke-width="${i%5?1:2}"/>`).join('')}
    <path d="M-33 -15 A36 36 0 0 1 33 -15" fill="none" stroke="${color}" stroke-width="5"/>
    <text y="29" fill="#122e48" font-size="11" font-weight="800" text-anchor="middle">${x<200?'LOW':'HIGH'}</text>
    <path transform="rotate(${angle})" d="M-4 11L0 -44L4 11Z" fill="#203047"/><circle r="6" fill="#101f2d"/>
  </g>`;
  return `<svg viewBox="0 0 420 255" aria-hidden="true" class="hero-art">
    <g fill="none" stroke-width="10"><path d="M129 191C130 282 16 196 20 305" stroke="#279fff"/><path d="M210 191C210 279 321 204 367 305" stroke="#faba3b"/><path d="M291 191C291 270 404 204 405 271" stroke="#fa6661"/></g>
    <path d="M210 171V61c0-25 32-17 18-39c-9-13-31-6-30 10" stroke="#b6cacc" stroke-width="7" fill="none"/>
    ${[129,210,291].map(x=>`<rect x="${x-10}" y="121" width="20" height="89" rx="4" fill="#d8ac6b"/><path d="M${x-10} 196h20m-20 6h20" stroke="#91693e" stroke-width="3"/>`).join('')}
    <rect x="89" y="155" width="242" height="38" rx="9" fill="#738ba4"/><rect x="89" y="152" width="242" height="32" rx="7" fill="#ccdae5"/>
    <circle cx="210" cy="169" r="14" fill="#4b6277"/><circle cx="210" cy="169" r="9" fill="#0f3747" stroke="#ebfbff" stroke-width="3"/>
    ${[98,322].map((x,i)=>`<circle cx="${x}" cy="169" r="24" fill="${i?'#b22e35':'#154fb9'}"/><circle cx="${x}" cy="169" r="19" fill="${i?'#f4676b':'#3b9bfd'}"/><path d="M${x-11} 169h22" stroke="white" stroke-width="4"/>`).join('')}
    ${ring(125,'#368dff',-46)}${ring(295,'#ff6a60',44)}
  </svg>`;
}

export function catalog() {
  document.title = 'Katalog laboratorium | Wiroto Labs';
  document.body.insertAdjacentHTML('afterbegin',header()+`<main class="lab-wrap catalog">
    <section class="lab-hero">
      <div><small>Praktikum virtual &nbsp; / &nbsp; R134a</small><h1>Simulator servis AC</h1>
      <p>Pasang selang, uji kebocoran, lalu bandingkan performa AC sebelum dan sesudah servis.</p>
      <a href="?module=service">Mulai servis &nbsp; &rarr;</a></div>${illustration()}
    </section>
    <div class="lab-heading"><h2>Pilih laboratorium</h2><span>${plans.reduce((total,lab)=>total+lab[2].length,0)} modul &middot; 1 simulator servis</span></div>
    <nav class="lab-tabs" aria-label="Laboratorium">${plans.map(([name,title,mods],i)=>`
      <a href="#lab-${i}" data-lab="${i}" aria-label="${name}">
      <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${symbols[i]}</svg>
      <span><b>${title}</b><small>${mods.length?mods.length+' modul':'Direncanakan'}</small></span></a>`).join('')}</nav>
    <section id="lab-list" aria-live="polite"></section>
  </main>`);
  function select() {
    const index = Number(location.hash.match(/^#lab-([0-3])$/)?.[1] || 0);
    const [name,,mods,soon] = plans[index];
    document.querySelectorAll('[data-lab]').forEach(el=>el.setAttribute('aria-current',String(Number(el.dataset.lab)===index)));
    const rows = mods.map(m=>[m.id,m.title,m.subtitle || m.description || m.note]);
    if (index===1) rows.unshift(['service','Simulator servis AC','Lembar kerja, servis dan uji performa']);
    document.getElementById('lab-list').innerHTML = `<div class="lab-heading"><h2>${name}</h2>${index===1?'<a href="?inspect=ac_compressor">Lihat komponen 3D &rarr;</a>':''}</div>
    <div class="lab-rows">${!mods.length?soon.map(t=>`<div><b>${t}</b><small>Direncanakan</small></div>`).join(''):rows.map(([id,title,sub])=>`<a href="?module=${id}"><strong>${id==='service'?'SERVIS':index===2?mods.find(m=>m.id===id).code:index===3?'CH0'+(mods.findIndex(m=>m.id===id)+1):electricalJobs.some(e=>e.id===id)?'EL0'+(electricalJobs.findIndex(e=>e.id===id)+1):id.toUpperCase()}</strong>
    <span><b>${title}</b><small>${sub}</small></span><i>&rarr;</i></a>`).join('')}${mods.length && soon?soon.map(t=>`<div><b>${t}</b><small>Direncanakan</small></div>`).join(''):''}</div>`;
  }
  window.addEventListener('hashchange',select);
  select();
}
