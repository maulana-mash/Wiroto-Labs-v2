import {engineJobs} from './core/engine.js';

const $=id=>document.getElementById(id);
const fmt=(n,d=0)=>n.toLocaleString('id-ID',{minimumFractionDigits:d,maximumFractionDigits:d});
export function dieselPanel(b){
  const {rail,job}=b;
  const metrics=rail?['Putaran','Target rail','Rail aktual','Aliran balik']:['Putaran','Nosel','Boost','Torsi'];
  const comparison=rail?['Target (MPa)','Aktual (MPa)','Balik (mL/min)','Mode']:['Nosel (bar)','Boost (bar)','Torsi (Nm)','Asap'];
  const actions=rail?[['scv','Pulihkan SCV'],['return','Perbaiki injektor']]:
    [['nozzle','Kalibrasi nosel'],['wastegate','Perbaiki wastegate']];
  const setup=`<label class="en-select">${rail?'Skenario':'Varian mesin'}
    <select id="variant">${job.cases.map(([v,label])=>`<option value="${v}">${label}</option>`).join('')}</select></label>
    ${rail?'':'<button id="glow">Pemanas awal</button>'}`;
  const lesson=`<p class="en-state" id="diesel-state"></p>
    ${rail?'<button id="confirm" hidden>Konfirmasi 0 MPa</button>':''}
    <label id="repair-options" class="en-select" hidden>Tindakan
    <select id="repair"><option value="">Pilih perbaikan</option>
    ${actions.map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select></label>`;
  const flow=`<div class="svc-card en-fuel">
    <h2>${rail?'Sirkuit common rail':'Pompa distributor VE'}</h2>
    <p>${rail?'Pompa suplai, SCV, rail, lalu injektor. Jalur biru muda membawa bahan bakar kembali.':'Pompa VE membagi bahan bakar ke empat nosel. Injeksi terjadi di ruang awal.'}</p>
    <div class="en-strip">${(rail?['Pompa','SCV','Rail','Injektor']:['Pemanas','Pompa VE','Nosel']).map((v,i)=>`<span id="fuel-${i}">${v}</span>`).join('')}</div>
    <p id="diesel-guide"></p>
    <p>${rail?'Injeksi pilot mendahului injeksi utama. Tekanan dan waktu peluruhan hanya berlaku di trainer virtual.':'Pada kondisi uji, acuan nosel 145 bar. Boost acuan 2L-T sebesar 0,72 bar. Pilih Reset untuk mengganti varian.'}</p>
  </div>`;
  function readings(s,rpm){
    return rail?[rpm,fmt(s.targetMPa)+' MPa',fmt(s.railMPa,s.railMPa>0&&s.railMPa<1?2:1)+' MPa',fmt(s.returnRate)+' mL/min']:
      [rpm,s.rpm?fmt(s.nozzle)+' bar':'—',s.turbo?fmt(s.boost,2)+' bar':'Tanpa turbo',fmt(s.torque,1)+' Nm'];
  }
  function evidence(s){
    return rail?[fmt(s.targetMPa),fmt(s.railMPa,1),fmt(s.returnRate),s.limp?'Aman':'Normal']:
      [fmt(s.nozzle),s.turbo?fmt(s.boost,2):'—',fmt(s.torque,1),s.smoke];
  }
  function display(s){
    const live=s.cylinders.findIndex(c=>c.injection);
    $('signals').textContent=live<0?'Tidak ada injeksi pada sudut ini.':'Silinder '+(live+1)+' · Injeksi '+s.cylinders[live].stage.toLowerCase();
    $('diesel-guide').textContent=rail?'Acuan aliran balik 16 mL/menit. Bandingkan dengan nilai aktual.':
      'Asap simulasi · '+s.smoke+' · Kompresi '+(s.rpm?'30 bar':'—');
    $('variant').disabled=b.running||!!b.before||b.complete||!!b.heating||!!b.residual;
    $('variant').value=b.variant;
    if(rail){
      $('diesel-state').textContent=b.running?(s.limp?'CR-01 · Mode aman, torsi dibatasi':'Tekanan sesuai target'):
        b.residual?'Tekanan tersisa '+fmt(Math.ceil(b.residual*10)/10,1)+' MPa · Perbaikan terkunci':
        b.confirmed?'Tekanan nol dikonfirmasi.':'Rail simulasi 0 MPa';
      $('confirm').hidden=!(b.fault&&b.before&&!b.running&&!b.confirmed);
      $('confirm').disabled=!!b.residual;
    }else{
      $('glow').disabled=b.running||b.warm||!!b.heating;
      $('glow').textContent=b.heating?'Memanaskan…':b.warm?'Pemanas siap':'Pemanas awal';
      $('diesel-state').textContent=b.variant+' · '+(b.warm?'Ruang awal hangat':b.heating?'Busi pijar aktif':'Pemanasan diperlukan');
    }
    $('repair-options').hidden=!b.fault||!b.before;
    $('fix').disabled=b.running||(rail&&!b.confirmed);
    $('repair').disabled=$('fix').disabled;
  }
  const other=engineJobs.find(j=>j.cases&&j.id!==job.id);
  return {metrics,comparison,setup,lesson,flow,readings,evidence,display,other};
}
