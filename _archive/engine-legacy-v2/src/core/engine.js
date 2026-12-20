import {dieselJobs,dieselReadings,dieselInjection,repairDiesel} from './diesel.js';
// Educational reference settings only. Cylinders use zero-based indices.
// Zero degrees is firing TDC of cylinder 1, not the beginning of intake.
export const firingAngles=[0,540,180,360];
export const engineJobs=[
  {id:'k5',code:'EN01',title:'Kijang 5K',note:'OHV 8 katup, karburator dan penyetelan celah katup',stroke:74,rod:120,
    goal:'Ukur kompresi silinder 1 dan 4 pada 900 RPM dan beban 20%.'},
  {id:'k3ve',code:'EN02',title:'Avanza K3-VE',note:'DOHC 16 katup, injeksi EFI dan diagnosis VVT-i',stroke:78,rod:118,
    goal:'Ukur respons VVT-i pada 2.500 RPM dan beban 60%.'},
  ...dieselJobs
];
const wrap=a=>((a%720)+720)%720;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rad=Math.PI/180;
export function strokeOf(deg,i){
  return ['Usaha','Buang','Hisap','Kompresi'][Math.floor(wrap(deg-firingAngles[i])/180)];
}
export function pistonOffsetMm(deg,stroke,rod){
  const r=stroke/2,a=deg*rad;
  return r*(1-Math.cos(a))+rod-Math.sqrt(rod*rod-(r*Math.sin(a))**2);
}
const lift=(a,center)=>Math.abs(a-center)<90?8*Math.cos((a-center)*rad)**2:0;

export class EngineBench {
  constructor(id){
    this.job=engineJobs.find(j=>j.id===id);
    if(!this.job)throw new Error('Trainer mesin tidak dikenal');
    this.ohv=id==='k5';
    this.rail=id==='2kd';
    this.diesel=!!this.job.cases;
    this.variant=this.job.cases?.[0][0];
    this.reset();
  }
  reset(fault=false){
    this.running=false;
    this.rpm=this.ohv?900:2500;
    this.load=this.ohv?20:60;
    this.speed=this.diesel ? .02 : .1;
    this.heating=0;this.warm=false;this.residual=0;this.confirmed=false;this.rotor=0;
    this.crankDeg=0;
    this.advance=0;
    this.fault=fault;
    this.tuning={gaps:this.ohv && fault?[.05,.25,.25,.05]:[.25,.25,.25,.25],timing:8};
    this.before=this.after=null;
    this.repaired=this.complete=false;
    this.message=this.job.goal;
  }
  selectVariant(value){
    if(this.running||this.heating||this.before||this.complete||this.residual||
      !this.job.cases?.some(c=>c[0]===value))return this.reject('Reset latihan sebelum mengganti pilihan.');
    this.variant=value;
    this.reset(this.fault);
    return true;
  }
  preheat(){
    if(!this.diesel||this.rail||this.running||this.warm||this.heating)return false;
    this.heating=1.2;
    this.message='Busi pijar sedang memanaskan ruang awal.';
    return true;
  }
  confirmZero(){
    if(!this.rail||this.running||this.residual>0||!this.before||!this.fault)
      return this.reject('Konfirmasi hanya tersedia setelah pengukuran, mesin mati dan indikator 0 MPa.');
    this.confirmed=true;
    this.message='Tekanan simulasi nol. Pilih perbaikan berdasarkan data aliran balik.';
    return true;
  }
  start(){
    if(this.diesel&&!this.rail&&!this.running&&!this.warm)
      return this.reject('Aktifkan pemanas awal dan tunggu sampai siap.');
    if(this.rail){
      if(this.running)this.residual=dieselReadings(this).railMPa;
      else this.residual=0;
      this.confirmed=false;
    }
    this.running=!this.running;
    if(this.complete)return;
    if(this.diesel&&!this.running&&this.before&&this.fault){
      this.message=this.rail?'Tunggu tekanan simulasi nol, lalu konfirmasikan sebelum perbaikan.':'Pilih perbaikan berdasarkan tekanan nosel dan boost.';
      return;
    }
    if(!this.running&&this.fault&&this.before){
      this.message=this.ohv?'Cari TMA kompresi silinder 1 dan 4. Setel celah masing-masing ke 0,25 mm.':'Pulihkan OCV, kemudian nyalakan mesin dan ukur ulang.';
    }else this.message=this.running?this.job.goal:'Mesin mati. Posisi poros dipertahankan.';
  }
  reject(message){this.message=message;return false;}
  turn(step){
    if(this.running||!this.ohv||![15,90].includes(step))return false;
    this.crankDeg=wrap(this.crankDeg+step);
    return true;
  }
  get tdc(){return firingAngles.indexOf(this.crankDeg);}
  get target(){
    return this.ohv||this.diesel?0:Math.round(clamp((this.rpm-1000)/1500,0,1)*(8+this.load*.2));
  }
  tick(dt){
    if(!(dt>0))return;
    if(!this.running){
      this.residual=Math.max(0,this.residual-30*dt);
      if(this.heating){
        this.heating=Math.max(0,this.heating-dt);
        if(!this.heating){this.warm=true;this.message='Pemanasan selesai. Nyalakan mesin.';}
      }
      return;
    }
    this.crankDeg=wrap(this.crankDeg+6*this.rpm*dt*this.speed);
    if(this.diesel){
      const {boost}=dieselReadings(this);
      this.rotor=(this.rotor+dt*this.speed*this.rpm*(.05+boost*.3))%(2*Math.PI);
    }else if(!this.ohv){
      const delta=(this.fault?0:this.target)-this.advance;
      this.advance+=clamp(delta,-dt*45,dt*45);
    }
  }
  sample(){
    const {stroke,rod}=this.job;
    const {timing,gaps}=this.tuning;
    const rpm=this.running?this.rpm:0;
    const cylinders=firingAngles.map((fire,i)=>{
      const a=wrap(this.crankDeg-fire);
      const intake=lift(a,450-this.advance),exhaust=lift(a,270);
      const stage=this.diesel&&this.running?dieselInjection(a,this.rail):'';
      return {stage,phase:strokeOf(this.crankDeg,i),angle:a,
        drop:pistonOffsetMm(a,stroke,rod),tilt:Math.asin(stroke/2*Math.sin(a*rad)/rod),
        intake,exhaust,spark:!this.diesel&&this.running && (a>=720-timing||a<6),
        injection:this.diesel?!!stage:this.running&&!this.ohv&&a>=340 && a<400,
        compression:rpm?(this.diesel?30:Math.max(0,11.8-18*Math.abs(gaps[i]-.25))):0};
    });
    if(this.diesel)return {rpm,cylinders,deg:this.crankDeg,cam:this.crankDeg/2,advance:0,...dieselReadings(this)};
    const dtc=!this.ohv&&this.fault&&rpm>=2000&&this.target>=12?'VVT-01':'Normal';
    return {rpm,cylinders,deg:this.crankDeg,cam:this.crankDeg/2,advance:this.advance,
      target:this.target,dtc,timing,ckp:rpm,cmp:rpm/2,tps:this.load,
      map:rpm?28+.65*this.load:100,ect:85,pulse:rpm&&!this.ohv?1.4+.045*this.load+(dtc==='Normal'?0:.7):0,
      torque:rpm?this.load*(1.2+this.advance*.012):0};
  }
  record(){
    if(this.complete)return this.reject('Latihan ini selesai. Pilih Reset untuk mengulang.');
    if(!this.running)return this.reject('Nyalakan mesin sebelum mengukur.');
    if(this.ohv&&this.tuning.timing!==8)return this.reject('Matikan mesin dan atur pengapian acuan ke 8 derajat.');
    if(this.rpm!==(this.ohv?900:2500)||this.load!==(this.ohv?20:60))return this.reject(this.job.goal);
    const s=this.sample();
    if(!this.diesel&&!this.ohv&&!this.fault&&Math.abs(s.target-s.advance)>.01)return this.reject('Tunggu sudut cam mencapai target.');
    if(this.fault){
      if(!this.before)this.before=s;
      if(this.diesel){
        this.message='Data awal tersimpan. Matikan mesin untuk melanjutkan diagnosis.';
        return true;
      }
      this.message=this.ohv?'Matikan mesin. Cari TMA kompresi silinder 1 dan 4, lalu setel masing-masing ke 0,25 mm.':'Sudut cam tidak mencapai target. Matikan mesin dan pulihkan OCV.';
      return true;
    }
    this.after=s;this.complete=true;
    this.message=this.repaired?'Perbaikan terverifikasi pada kondisi ukur yang sama.':'Pengukuran normal selesai. Coba Latihan gangguan.';
    return true;
  }
  fix(action){
    if(!this.fault||!this.before)return this.reject('Catat kondisi gangguan terlebih dahulu.');
    if(this.running)return this.reject('Matikan mesin sebelum melakukan perbaikan.');
    if(this.diesel&&!repairDiesel(this,action))return false;
    if(this.ohv){
      const gap=action;
      const i=this.tdc;
      if(i!==0&&i!==3)return this.reject('Putar engkol ke TMA kompresi silinder 1 atau 4.');
      if(gap!==.25)return this.reject('Celah acuan trainer adalah 0,25 mm.');
      this.tuning.gaps[i]=gap;
      if(this.tuning.gaps.some(v=>v!==.25)){
        this.message='Silinder '+(i+1)+' sudah disetel. Putar engkol 360 derajat ke silinder lainnya.';
        return true;
      }
    }
    this.fault=false;this.repaired=true;
    this.message='Nyalakan mesin dan ukur ulang. '+this.job.goal;
    return true;
  }
}
