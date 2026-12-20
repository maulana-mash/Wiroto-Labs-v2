import { solveLinearDC } from './nodalSolver.js';
import { evaluatePointGap } from './engineStand.js';

export const electricalJobs = [
  {id:'starter',title:'Sistem starter',control:'START',device:'Motor starter',
    note:'Bandingkan tegangan terminal 50 dan motor saat solenoid menarik.',
    links:[['Aki +','B'],['Aki +','Kunci'],['ST','50'],['M','Motor +'],['Massa','Aki −']],
    probes:[['50','Massa'],['B','M'],['Motor +','Massa']],
    fault:1,cause:'Kontak utama solenoid gagal menutup meski koil aktif. Periksa beda tegangan B dan M.',
    signal:'Putaran starter',unit:'RPM'},
  {id:'charging',title:'Sistem pengisian',control:'Mesin hidup',device:'Alternator',
    note:'Bandingkan tegangan aki saat mesin mati dan hidup. Periksa jalur B+.',
    links:[['Aki +','Kunci'],['IG','Regulator'],['B+','Fusible link'],['Sekring','Aki +'],['Massa','Aki −']],
    probes:[['B+','Massa'],['Fusible link','Sekring'],['Aki +','Aki −']],
    fault:1,cause:'Sekring utama terbuka. Alternator menghasilkan tegangan tetapi arus tidak mencapai aki.',
    signal:'Arus ke aki',unit:'A'},
  {id:'ignition',title:'Sistem pengapian',control:'Pemicu aktif',device:'Koil dan busi',
    note:'Telusuri arus primer saat pengisian koil. Amati percikan saat arus terputus.',
    links:[['Aki +','Kunci'],['IG','Masuk F1'],['Keluar F1','Koil +'],['Koil −','Pemicu'],['Massa','Aki −']],
    probes:[['IG','Massa'],['Koil +','Koil −'],['Masuk F1','Keluar F1']],
    fault:2,cause:'Sekring F1 terputus. Koil primer tidak mendapat energi sehingga tidak ada percikan.',
    signal:'Energi primer',unit:'mJ'}
];
const [pos,neg]=['Aki +','Aki −'];
const voltage=(v,a,b)=>v[a]==null || v[b]==null ? null:v[a]-v[b];
const fmtVoltage=v=>(Math.abs(v)<.005?0:v).toFixed(2).replace('.',',');
const br=(a,b,r)=>({a,b,r});

export class ElectricalTrainer {
  constructor(id) {
    this.job=electricalJobs.find(j=>j.id===id);
    this.reset();
  }
  reset(fault=false) {
    this.wires=new Set();
    this.on=false;
    this.fault=fault;
    this.repaired=false;
    this.verified=false;
    this.results=new Map();
    this.before=null;
    this.rpm=1500;
    this.engineRunning=false;
    this.pointGapMm=0.45;
    this.condenserConnected=true;
    this.plugWires=[true,true,true,true];
    this.crankDeg=0;
    this.message='Pasang kelima kabel atau gunakan Demo, lalu aktifkan sistem.';
    if(fault) {this.demo();this.message='Sistem gagal bekerja. Ukur beda tegangan dan pilih jalur yang terputus.';}
  }
  demo(){
    this.wires=new Set(this.job.links.map((_,i)=>i));this.on=true;this.results.clear();
  }
  toggleWire(i){
    if(this.fault || this.repaired || !this.job.links[i])return;
    if(this.wires.has(i))this.wires.delete(i);else this.wires.add(i);
    this.results.clear();
  }
  setRpm(value){
    this.rpm=Math.max(750,Math.min(4500,Math.round(Number(value)||1500)));
  }
  setPointGap(mm){
    this.pointGapMm=Math.round(Math.max(0,Math.min(0.9,Number(mm)||0))*100)/100;
  }
  toggleCondenser(){
    this.condenserConnected=!this.condenserConnected;
  }
  togglePlugWire(idx){
    if(idx>=0 && idx<4)this.plugWires[idx]=!this.plugWires[idx];
  }
  tick(dt){
    if(!Number.isFinite(dt)||dt<=0)return 0;
    const s=this.solve();
    let spinRpm=0;
    if(this.job.id==='starter'){
      spinRpm=s.active?s.signal:(this.engineRunning?900:0);
    }else if(this.job.id==='charging'){
      spinRpm=this.on?this.rpm:0;
    }else{
      spinRpm=this.on?this.rpm:0;
    }
    if(spinRpm>0){
      this.crankDeg=((this.crankDeg+6*spinRpm*dt*0.08)%720+720)%720;
    }
    return spinRpm;
  }
  solve() {
    const id=this.job.id;
    const branches=[...this.wires].map(i=>br(...this.job.links[i],.004));
    if(this.on) branches.push(br('Kunci',id==='starter'?'ST':'IG',.012));
    const solve=(extra=[],vOc=12.6,batPos=pos,rBat=.018)=>{
      const all=branches.concat(extra);
      const pins=new Set([pos,neg,...all.flatMap(w=>[w.a,w.b])]);
      return solveLinearDC({branches:all,pinIds:[...pins],batPos,batNeg:neg,vOc,rBat}).nodeVoltages;
    };
    const gapEval=evaluatePointGap(this.pointGapMm);
    let v,signal=0,active=false,control=false;
    if(id==='starter'){
      branches.push(br('50','Massa',1.4),br('Motor +','Massa',.082));
      control=voltage(solve(),'50','Massa')>8;
      if(control && !this.fault)branches.push(br('B','M',.001));
      v=solve();
      active=voltage(v,'Motor +','Massa')>6;
      if(active)signal=Math.round(voltage(v,'Motor +','Massa')*23);
    } else if(id==='charging'){
      branches.push(br('Regulator','Massa',24),br(pos,neg,5));
      if(!this.fault)branches.push(br('Fusible link','Sekring',.003));
      control=voltage(solve(),'Regulator','Massa')>9;
      v=solve();
      if(control){
        const altVoc=this.rpm<=1500
          ? 13.4+((this.rpm-750)/750)*1.0
          : 14.4+((this.rpm-1500)/3000)*0.15;
        const rAlt=this.rpm<=1500
          ? 0.062-((this.rpm-750)/750)*0.014
          : 0.048-((this.rpm-1500)/3000)*0.012;
        const primary=solve([br('B+',neg,rAlt)]);
        const secondary=solve([br(pos,neg,.018)],altVoc,'B+',rAlt);
        v=Object.fromEntries(Object.keys(primary).map(k=>[k,primary[k]==null?null:primary[k]+secondary[k]]));
      }
      signal=Math.round((v[pos]-12.6)/.018*10)/10;
      active=signal>0;
    } else {
      if(!this.fault)branches.push(br('Masuk F1','Keluar F1',.015));
      branches.push(br('Koil +','Koil −',2.8));
      if(this.on)branches.push(br('Pemicu','Massa',.07));
      v=solve();
      const current=(voltage(v,'Koil +','Koil −')||0)/2.8;
      const baseEnergy=Math.round(.5*4*current*current*10)/10;
      const dwellFactor=this.pointGapMm<0.15?0:this.pointGapMm>0.78?0.55:1;
      const condFactor=this.condenserConnected?1:0.45;
      signal=Math.round(baseEnergy*dwellFactor*condFactor*10)/10;
      active=signal>12 && this.pointGapMm>=0.15;
      control=this.on;
    }
    const camMod90=(this.crankDeg/2)%90;
    const pointsOpen=gapEval.status!=='closed' && camMod90<(90-gapEval.dwellDeg);
    const pointArcing=Boolean(this.on && !this.condenserConnected && this.pointGapMm>=0.15 && pointsOpen);
    return {
      active,
      control,
      signal,
      battery:v[pos],
      readings:this.job.probes.map(pair=>voltage(v,...pair)),
      cylinderBurn:this.plugWires.map(ok=>Boolean(active && ok)),
      pointGapMm:this.pointGapMm,
      dwellDeg:gapEval.dwellDeg,
      pointGapLabel:gapEval.label,
      pointsOpen,
      condenserConnected:this.condenserConnected,
      pointArcing,
      plugWires:[...this.plugWires],
      rpm:this.rpm,
      crankDeg:this.crankDeg,
      engineRunning:this.engineRunning,
    };
  }
  measure(index){
    const value=this.solve().readings[index];
    if(value==null) {this.message='Titik ukur mengambang. Periksa sambungan dan posisi kendali.';return;}
    this.results.set(index,value);
    this.message=this.job.probes[index].join(' / ')+' · '+fmtVoltage(value)+' V';
    if(this.repaired && index===this.job.fault && this.on && Math.abs(value)<.5 && this.solve().active){
      this.verified=true;this.message='Terverifikasi. Beda tegangan turun dari '+fmtVoltage(this.before)+' ke '+fmtVoltage(value)+' V dan sistem kembali aktif.';
    }
  }
  repair(index){
    if(!this.fault || !this.on || !this.results.has(index)){
      this.message='Aktifkan sistem dan ukur jalur yang dipilih lebih dahulu.';return;
    }
    if(index!==this.job.fault){this.message='Jalur ini bukan sumber gangguan. Bandingkan dengan hasil lainnya.';return;}
    this.before=this.results.get(index);this.results.clear();
    this.fault=false;this.repaired=true;
    this.message=this.job.cause+' Perbaikan selesai. Ukur ulang jalur tersebut.';
  }
}
