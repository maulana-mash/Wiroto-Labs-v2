// Educational model. Parameters describe the virtual trainer only.
export const jobs = [
  ['normal','Servis berkala',500,'Bandingkan performa sebelum dan sesudah servis pada sistem rapat.'],
  ['leak','Kebocoran sambungan',320,'Buktikan kebocoran melalui uji tahan, temukan sumbernya dan uji kembali.'],
  ['low','Muatan kurang',260,'Telusuri penyebab suhu kisi tinggi saat jumlah refrigeran berkurang.'],
  ['high','Muatan berlebih',680,'Kembalikan muatan sesuai target dan amati tekanan sisi tinggi.'],
  ['fan','Kipas kondensor',500,'Periksa aliran udara saat tekanan tinggi meningkat.'],
  ['block','Sumbatan katup ekspansi',500,'Periksa hambatan aliran di jalur ekspansi.'],
  ['weak','Kompresor lemah',500,'Periksa penyebab selisih tekanan yang terlalu kecil.'],
  ['air','Udara dalam sistem',500,'Bandingkan hasil uji setelah udara dikeluarkan dalam simulasi.'],
  ['dirty','Kondensor kotor',500,'Cari penyebab pelepasan panas yang berkurang.'],
  ['ice','Evaporator membeku',500,'Temukan penyebab aliran udara yang terhambat.'],
  ['drier','Sumbatan drier',500,'Bandingkan hambatan di drier dengan gangguan pada katup ekspansi.'],
  ['clutch','Kopling tidak terhubung',500,'Selidiki poros yang tidak berputar ketika AC diminta aktif.'],
].map(([id,title,mass,goal])=>({id,title,mass,goal}));

export const tools = {recover:'Mesin recovery',pump:'Pompa vakum',charge:'Tabung R134a'};
export const faults = {
  leak:'Kebocoran pada sambungan kondensor', fan:'Kipas kondensor mati',
  weak:'Kompresor lemah', block:'TXV tersumbat', dirty:'Sirip kondensor kotor',
  ice:'Evaporator membeku', drier:'Drier tersumbat', clutch:'Kopling tidak terhubung'
};
export const steps = ['Catat kondisi awal','Recovery','Vakum','Uji tahan','Isi 500 g','Uji performa'];
export const actions = {read:'Catat kondisi awal',recover:'Recovery',pump:'Vakum',hold:'Uji tahan',
  charge:'Isi refrigeran',check:'Uji performa',scan:'Deteksi gangguan',fix:'Perbaiki gangguan'};

export class ServiceBench {
  constructor(id='normal') {
    this.job=jobs.find(j=>j.id===id) || jobs[0];
    this.fault=faults[this.job.id] ? this.job.id : null;
    this.air=this.job.id==='air';
    this.mass=this.job.mass;
    this.recovered=0;
    this.supply=2000;
    this.ports={blue:'',red:'',yellow:''};
    this.valves={lp:false,hp:false};
    this.dose=500;
    this.history=[];
    this.clock=0;
    this.points=100;
    this.penalties=new Set();
    this.pressure=1013; // mbar absolute when no refrigerant is present
    this.holdTrace=[];
    this.vacuum=false;
    this.tight=false;
    this.busy=null;
    this.found=false;
    this.before=null;
    this.after=null;
    this.running=false;
    this.acOn=false;
    this.cylinderInverted=false; // false = tegak (gas / LP), true = terbalik (cair / HP)
    this.complete=false;
    this.message='Hubungkan selang biru ke LP dan merah ke HP untuk membaca manifold.';
  }

  get connected(){return this.ports.blue==='lp' && this.ports.red==='hp'}
  get closed(){return !this.valves.lp && !this.valves.hp}
  get target(){return Math.abs(this.mass-500)<=5}
  get progress() {
    return [!!this.before, this.recovered>0 && (this.mass===0 || this.tight),this.vacuum,this.tight,
      this.tight && this.target,this.complete];
  }
  get next(){
    if(this.complete) return 'done';
    if(!this.before) return 'read';
    if(this.mass>0 && (!this.tight || this.mass>505)) return 'recover';
    if(this.fault && (this.fault!=='leak' || this.failedHold)) return this.found?'fix':'scan';
    if(!this.vacuum) return 'pump';
    if(!this.tight) return 'hold';
    if(!this.target) return 'charge';
    return 'check';
  }
  get advice() {
    if(this.busy) return 'Simulasi berlangsung. Tunggu hasil atau hentikan alat.';
    if(this.complete) return 'Pekerjaan selesai. Unduh laporan untuk meninjau bukti ukur.';
    if((this.next==='read' || this.next==='check') && this.closed){
      if(!this.running) return 'Nyalakan mesin, lalu aktifkan A/C untuk mengukur performa.';
      if(!this.acOn) return 'Aktifkan A/C. Puli luar mengikuti mesin, poros masih diam.';
    }
    if(!this.connected) return 'Pasang selang biru ke LP dan merah ke HP.';
    const k=this.next;
    if(k==='hold' && this.closed) return 'Sistem terisolasi. Mulai uji tahan dan amati perubahan tekanan.';
    if(k==='recover' && this.ports.yellow===k && this.valves.lp && this.valves.hp) return 'Jalur ke mesin recovery siap. Mulai recovery.';
    if(k==='pump' && this.ports.yellow===k && this.valves.lp && this.valves.hp) return 'Jalur ke pompa siap. Mulai vakum.';
    if(tools[k] && this.ports.yellow!==k && !this.closed)
      return 'Tutup kedua katup sebelum menghubungkan selang kuning ke alat berikutnya.';
    if(k==='charge' && this.supply<500-this.mass)
      return 'Persediaan tabung tidak cukup. Ulangi lembar kerja untuk mengisi ulang persediaan.';
    const guide={
      read:'Tutup kedua katup lalu catat kondisi awal.',
      recover:'Pilih mesin recovery pada selang kuning dan buka kedua katup.',
      pump:'Pilih pompa vakum pada selang kuning dan buka kedua katup.',
      hold:'Tutup kedua katup untuk mengisolasi sistem lalu mulai uji tahan.',
      scan:'Tutup kedua katup. Jalankan deteksi gangguan.',
      fix:'Perbaiki temuan pada sistem kosong dan ulangi pengujian.',
      charge:'Pilih tabung pada selang kuning: buka LP saja (tabung tegak/gas) atau HP saja (mesin mati + tabung terbalik/cair) lalu masukkan '+(500-this.mass)+' g.',
      check:'Tutup katup LP dan HP, lalu jalankan uji performa.'
    };
    return guide[k];
  }

  // All gauges, views and reports consume this same snapshot.
  snapshot() {
    const m=this.mass, f=this.fault;
    const rpm=this.running && this.acOn && m>100 && f!=='clutch' ? 1500:0;
    const fan=this.running && this.acOn && f!=='fan';
    const low=Math.max(0,(500-m)/500), high=Math.max(0,(m-500)/500);
    const hot=(!fan?105:0)+(f==='dirty'?65:0)+(this.air?55:0);
    const restriction=f==='block'?1:f==='drier'?0.75:0;
    const idle=m>0?Math.min(80,m*0.48):((this.pressure-1013)*0.014504);
    const lp=rpm?30-24*low+15*high-22*restriction+(f==='weak'?29:0)-(f==='ice'?12:0):idle;
    const hp=rpm?175-115*low+210*high+hot+30*restriction-(f==='weak'?65:0):idle;
    const temp=rpm?Math.min(31,7+low*26+high*18+hot*0.13+14*restriction+(f==='weak'?15:0)+(f==='ice'?12:0)):29;
    return {driveRpm:this.running?1500:0,acOn:this.acOn,lp:Math.round(lp*10)/10,hp:Math.round(hp*10)/10,temp:Math.round(temp*10)/10,rpm,fan,
      mass:m,recovered:this.recovered,supply:this.supply,mbar:m===0?Math.round(this.pressure*100)/100:null};
  }
  note(message,error=false){
    this.message=message;
    this.error=error;
    this.history.push({second:Math.round(this.clock),message,error,...this.snapshot()});
    return !error;
  }
  fail(reason){
    if(!this.penalties.has(reason)){
      this.penalties.add(reason);
      this.points=Math.max(0,this.points-5);
    }
    return this.note(reason,true);
  }
  connect(key,value){
    if(this.busy || this.complete) return false;
    if(!this.closed) return this.fail('Tutup kedua katup sebelum mengganti sambungan.');
    if(!Object.hasOwn(this.ports,key)) return false;
    if(value && !(key==='yellow'?Object.hasOwn(tools,value):['lp','hp'].includes(value))) return false;
    this.ports[key]=value;
    const name={blue:'Biru',red:'Merah',yellow:'Kuning'}[key];
    if(value && key!=='yellow' && value!==(key==='blue'?'lp':'hp')) return this.fail(name+' pada port yang salah. Periksa tanda LP dan HP.');
    return this.note(name+' · '+(tools[value] || value.toUpperCase() || 'dilepas'));
  }
  toggleCylinder(){
    if(this.busy || this.complete) return false;
    this.cylinderInverted=!this.cylinderInverted;
    return this.note(
      this.cylinderInverted
        ? 'Tabung R-134a diputar terbalik (fase cair · khusus pengisian sisi HP saat mesin mati).'
        : 'Tabung R-134a ditegakkan (fase gas · aman untuk pengisian sisi LP).'
    );
  }
  setEngineRunning(on){
    if(this.busy) return this.note('Hentikan proses alat terlebih dahulu.',true);
    if(on && this.valves.hp){
      return this.fail('Bahaya K3: Backflow tekanan tinggi! Tutup katup HP sebelum menyalakan mesin.');
    }
    if(on && this.valves.lp && this.cylinderInverted){
      return this.fail('Bahaya K3: Liquid slugging! Tegakkan tabung R-134a sebelum menyalakan mesin.');
    }
    this.running=Boolean(on);
    if(!this.running) this.acOn=false;
    return this.note(
      !this.running
        ? 'Mesin dan poros berhenti.'
        : 'Mesin menyala (1.500 RPM). Puli luar berputar bebas, poros diam.'
    );
  }
  power(key){
    if(this.busy) return this.note('Hentikan alat terlebih dahulu.',true);
    if(key==='engine'){
      if(!this.running){
        if(this.valves.hp){
          return this.fail('Bahaya K3: Backflow tekanan tinggi! Tutup katup HP sebelum menyalakan mesin.');
        }
        if(this.valves.lp && this.cylinderInverted){
          return this.fail('Bahaya K3: Liquid slugging! Tegakkan tabung R-134a sebelum menyalakan mesin.');
        }
      }
      if(!this.closed && !(this.ports.yellow==='charge' && this.valves.lp && !this.valves.hp && !this.cylinderInverted && this.tight)){
        return this.note('Hentikan alat dan tutup kedua katup terlebih dahulu.',true);
      }
      this.running=!this.running;
      if(!this.running) this.acOn=false;
    } else if(key==='ac'){
      const lpChargeReady=this.ports.yellow==='charge' && !this.valves.hp && !this.cylinderInverted && this.tight;
      if(!this.closed && !(lpChargeReady && this.valves.lp)){
        return this.note('Hentikan alat dan tutup kedua katup terlebih dahulu.',true);
      }
      if(!this.running) return this.note('Nyalakan mesin lebih dahulu.',true);
      if(!this.acOn && this.mass<=100 && !lpChargeReady){
        return this.note('Muatan virtual belum cukup untuk mengaktifkan A/C.',true);
      }
      this.acOn=!this.acOn;
    } else return false;
    return this.note(!this.running?'Mesin dan poros berhenti.':!this.acOn?'Puli berputar bebas. Poros diam.':
      this.snapshot().rpm?'Kopling terhubung. Poros berputar.':'A/C diminta, tetapi poros diam. Periksa kopling.');
  }
  toggle(side) {
    if(this.complete || this.busy || !Object.hasOwn(this.valves,side)) return false;
    if(!this.connected && !this.valves[side]) return this.fail('Periksa kedua selang sebelum membuka katup.');
    const opening=!this.valves[side];
    if(this.running && opening){
      if(side==='hp'){
        return this.fail('Bahaya K3: Jangan membuka katup HP saat mesin menyala (risiko backflow ke tabung).');
      }
      const validLpGasCharge=this.ports.yellow==='charge' && this.tight && !this.cylinderInverted;
      if(!validLpGasCharge){
        return this.note('Matikan mesin sebelum membuka katup servis (atau pastikan tabung tegak & terhubung ke R-134a untuk isi LP).',true);
      }
    }
    if(opening && !this.ports.yellow && this.mass>0){
      return this.fail('Pelanggaran K3: Jangan membuka katup saat selang kuning terlepas (refrigeran terbuang ke udara).');
    }
    this.valves[side]=!this.valves[side];
    return this.note('Katup '+side.toUpperCase()+(this.valves[side]?' terbuka.':' tertutup.'));
  }
  start(key) {
    if(this.busy || this.complete || !Object.hasOwn(actions,key)) return false;
    const performanceTest=key==='read' || key==='check';
    const lpOnly=this.valves.lp && !this.valves.hp;
    const hpOnly=this.valves.hp && !this.valves.lp;
    const allowRunningLpCharge=key==='charge' && this.running && lpOnly && !this.cylinderInverted;
    if(performanceTest && (!this.running || !this.acOn)) return this.note('Nyalakan mesin dan A/C untuk pengukuran.',true);
    if(!performanceTest && this.running && !allowRunningLpCharge){
      if(key==='charge' && hpOnly){
        return this.fail('Bahaya K3: Pengisian sisi HP dilarang saat mesin menyala (risiko backflow tekanan tinggi).');
      }
      if(key==='charge' && lpOnly && this.cylinderInverted){
        return this.fail('Bahaya K3: Liquid slugging! Tegakkan tabung R-134a sebelum mengisi sisi LP saat mesin menyala.');
      }
      return this.note('Matikan mesin sebelum memulai pekerjaan servis.',true);
    }
    if(!this.connected) return this.fail('Pasang biru ke LP dan merah ke HP.');
    if(!this.before && key!=='read') return this.fail('Catat kondisi awal sebelum mengubah sistem.');
    if(tools[key]){
      if(this.ports.yellow!==key) return this.fail('Selang kuning perlu terhubung ke '+tools[key]+'.');
      if(key==='charge'){
        if(!lpOnly && !hpOnly){
          return this.fail('Pilih satu jalur pengisian saja: buka LP saja (gas) atau HP saja (cair, mesin mati).');
        }
        if(hpOnly && !this.cylinderInverted){
          return this.fail('Wajib balik tabung R-134a (fase cair) untuk pengisian melalui sisi HP.');
        }
      } else if(!this.valves.lp || !this.valves.hp){
        return this.fail('Buka katup LP dan HP.');
      }
    } else if(!this.closed) return this.fail('Isolasi alat dengan menutup kedua katup.');
    if(key==='read'){
      if(this.before) return this.note('Data awal sudah tersimpan.');
      this.before=this.snapshot();
      const ok=this.note('Kondisi awal tersimpan. Penggerak berhenti untuk servis.');
      this.running=false;
      this.acOn=false;
      return ok;
    }
    if(key==='scan'){
      this.found=!!this.fault;
      return this.note(faults[this.fault] || 'Tidak ditemukan kerusakan komponen atau kebocoran.');
    }
    if(key==='fix'){
      if(!this.found || !this.fault) return this.fail('Belum ada temuan. Gunakan deteksi gangguan.');
      if(this.mass>0) return this.fail('Lakukan recovery sebelum perbaikan.');
      if(this.fault==='leak' && !this.failedHold) return this.fail('Buktikan kebocoran lewat uji tahan terlebih dahulu.');
      const fault=this.fault;
      this.fault=null;
      this.found=false;
      this.pressure=1013;
      this.vacuum=this.tight=false;
      this.holdTrace=[];
      return this.note(faults[fault]+' diperbaiki. Lakukan vakum ulang.');
    }
    if(key==='recover' && !this.mass) return this.fail('Sistem sudah kosong.');
    if(key==='pump' && this.mass>0) return this.fail('Masih ada refrigeran. Selesaikan recovery.');
    if(key==='hold' && (!this.vacuum || this.mass)) return this.fail('Lakukan vakum pada sistem kosong terlebih dahulu.');
    if(key==='charge'){
      if(!this.tight) return this.fail('Uji tahan harus lulus sebelum pengisian.');
      if(!Number.isInteger(this.dose) || this.dose<=0 || this.dose>this.supply || this.dose+this.mass>750)
        return this.fail('Periksa dosis, sisa tabung dan kapasitas simulasi 750 g.');
    }
    if(key==='check' && !this.mass) return this.fail('Sistem kosong. Selesaikan pengisian.');
    if(key==='recover' || key==='pump') {
      this.vacuum=this.tight=false;
      this.holdTrace=[];
    }
    if(key==='hold') {this.holdTrace=[this.pressure];this.tight=false;}
    // Uji performa hanya membaca keadaan mesin yang dipilih pengguna.
    this.after=null;
    this.busy={key,elapsed:0,duration:({recover:4,pump:5,hold:5,charge:4,check:3})[key],
      mass:this.mass,supply:this.supply,recovered:this.recovered,pressure:this.pressure,dose:this.dose};
    return this.note(actions[key]+' dimulai.');
  }
  stop(){
    if(!this.busy) return;
    this.running=false;
    this.acOn=false;
    this.busy=null;
    this.note('Alat dihentikan. Perubahan massa dipertahankan.');
  }
  tick(dt) {
    const t=this.busy;
    if(!t || !Number.isFinite(dt) || dt<=0) return;
    const elapsed=Math.min(dt,t.duration-t.elapsed);
    this.clock+=elapsed;
    t.elapsed+=elapsed;
    const ratio=t.elapsed/t.duration;
    if(t.key==='recover'){
      const grams=Math.round(t.mass*ratio);
      this.mass=t.mass-grams;
      this.recovered=t.recovered+grams;
      this.pressure=1013;
    }
    if(t.key==='pump') this.pressure=0.4+(t.pressure-0.4)*Math.pow(1-ratio,5);
    if(t.key==='hold'){
      this.pressure=t.pressure+ratio*(this.fault==='leak'?38:0.05);
      this.holdTrace.push(this.pressure);
    }
    if(t.key==='charge'){
      const grams=Math.round(t.dose*ratio);
      this.mass=t.mass+grams;
      this.supply=t.supply-grams;
    }
    if(ratio<1) return;
    this.busy=null;
    if(t.key==='recover') return this.note(t.mass+' g masuk tabung recovery.');
    if(t.key==='pump'){
      this.vacuum=true;
      this.air=false;
      return this.note('Vakum tercapai. Tekanan absolut 0,40 mbar.');
    }
    if(t.key==='hold'){
      this.tight=this.pressure-t.pressure<1;
      if(!this.tight) { this.failedHold=true; this.vacuum=false; }
      const mbar=v=>v.toFixed(2).replace('.',',');
      return this.note('Uji tahan '+(this.tight?'lulus':'gagal')+' · '+mbar(t.pressure)+' → '+mbar(this.pressure)+' mbar.',!this.tight);
    }
    if(t.key==='charge') return this.note('Masuk '+t.dose+' g. Isi sistem '+this.mass+' g.');
    this.after=this.snapshot();
    const {lp,hp,temp,rpm,fan}=this.after;
    this.complete=!!(this.tight && this.target && !this.fault && rpm===1500 && fan && lp>=26 && lp<=36 && hp>=155 && hp<=195 && temp<=10);
    if(this.complete) return this.note('Performa sesuai target. Laporan siap diunduh.');
    this.running=this.acOn=false;
    return this.fail('Belum lulus. Mesin dihentikan. Periksa muatan, hasil uji tahan dan kondisi komponen.');
  }
}
