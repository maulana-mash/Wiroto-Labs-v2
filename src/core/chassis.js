export const chassisJobs=[
  {id:'brake',title:'Rem hidraulis',note:'Bandingkan gaya pedal, tekanan hidraulis dan torsi pengereman.',
    goal:'Putar cakram. Tekan pedal dengan gaya 200 N hingga cakram berhenti.',
    cause:'Tekanan turun karena kebocoran di jalur hidraulis.',unit:'bar',metric:'Tekanan'},
  {id:'clutch',title:'Kopling manual',note:'Amati hubungan pelat gesek, gaya jepit dan putaran poros.',
    goal:'Pada 1.500 RPM, injak pedal penuh sampai poros keluaran berhenti. Lepas pedal hingga putaran sama.',
    cause:'Kampas aus membuat kapasitas torsi lebih rendah dari beban.',unit:'RPM',metric:'Selisih putaran'},
  {id:'gearbox',title:'Transmisi manual',note:'Bandingkan pasangan gigi, rasio reduksi dan arah putaran.',
    goal:'Pada 1.500 RPM, pilih gigi 1 lalu gigi 3. Injak kopling sebelum berpindah dan lepaskan untuk mengukur.',
    cause:'Selongsong pengunci gigi 1 tidak mengunci poros keluaran.',unit:'RPM',metric:'Poros keluar'}
];
// Pairs share a fixed pitch centre distance. Reverse uses an extra idler.
export const ratios={1:[14,42],2:[19,37],3:[24,32],4:[28,28],5:[31,25],R:[12,32],N:null};
export class Chassis {
  constructor(id){
    this.job=chassisJobs.find(j=>j.id===id);
    this.reset();
  }
  reset(fault=false){
    this.running=false; this.pedal=0;this.rpm=1500; this.gear='N';this.wheel=0;
    this.fault=fault;this.repaired=false;this.before=null;this.after=null;this.third=null;
    this.complete=false;this.first=false;this.message=this.job.goal;
  }
  get brake(){return this.job.id==='brake'}
  get gearbox(){return this.job.id==='gearbox'}
  start(){
    this.running=!this.running;
    if(this.brake)this.wheel=this.running?480:0;
    this.message=this.running?this.job.goal:'Penggerak berhenti.';
  }
  shift(gear){
    if(!Object.hasOwn(ratios,gear))return false;
    if(this.pedal<95){
      this.message='Injak pedal kopling sampai penuh sebelum memindahkan gigi.';return false;
    }
    this.gear=gear;this.message='Posisi '+gear+' dipilih. Lepas pedal untuk menyalurkan putaran.';
    return true;
  }
  sample() {
    if(this.brake){
      // Pedal leverage 4:1, 20 mm master and 40 mm floating caliper piston.
      const pa=this.pedal*4/(Math.PI*.01**2)*(this.fault ? .28 : 1);
      const clamp=2*pa*Math.PI*.02**2;
      return {rpm:this.wheel,out:this.wheel,pressure:pa/1e5,clamp,torque:clamp*.38*.11,metric:pa/1e5};
    }
    const rpm=this.running?this.rpm:0;
    const capacity=Math.max(0,1-this.pedal/90)*(this.fault&&!this.gearbox?54:165);
    const input=rpm*Math.min(1,capacity/90);
    const teeth=ratios[this.gear];
    const ratio=teeth?teeth[1]/teeth[0]:0;
    const locked=!!teeth && !(this.fault && this.gear==='1');
    const out=this.gearbox?(locked && input>0?input/ratio*(this.gear==='R'?-1:1):0):input;
    return {rpm,input,out,capacity,ratio,locked,slip:rpm-input,metric:this.gearbox?out:rpm-input};
  }
  tick(dt) {
    if(!this.running || !this.brake || !this.wheel || !(dt>0))return;
    // Equivalent inertia of the bench flywheel in kg m².
    this.wheel=Math.max(0,this.wheel-this.sample().torque/6*dt*30/Math.PI);
  }
  record(){
    if(!this.running){this.message='Aktifkan penggerak terlebih dahulu.';return false;}
    const s=this.sample();
    if(this.brake){
      if(this.pedal!==200 || s.out>0){this.message='Atur 200 N lalu tunggu cakram berhenti.';return false;}
    }else{
      if(this.rpm!==1500){this.message='Gunakan putaran 1.500 RPM.';return false;}
      if(!this.gearbox && !this.first){
        if(this.pedal!==100){this.message='Ukur saat pedal diinjak penuh terlebih dahulu.';return false;}
        this.first=true;this.message='Poros keluaran berhenti. Lepas pedal lalu ukur lagi.';return true;
      }
      if(this.pedal!==0){this.message='Lepaskan pedal kopling sepenuhnya.';return false;}
      if(this.gearbox && this.gear!==(this.first?'3':'1')){
        this.message='Pilih gigi '+(this.first?'3':'1')+' untuk pengukuran ini.';return false;
      }
    }
    if(this.fault){
      this.before=s;
      this.message=this.job.cause+' Perbaiki dan ulangi pengukuran.';return true;
    }
    if(this.gearbox && !this.first){
      this.first=true;this.after=s;
      this.message='Gigi 1 terukur '+Math.round(s.out)+' RPM. Bandingkan dengan gigi 3.';return true;
    }
    if(!this.gearbox)this.after=s;
    else this.third=s;
    this.complete=true;
    this.message=this.gearbox?'Rasio lebih kecil membuat keluaran gigi 3 lebih cepat daripada gigi 1.':
      this.brake?'Gaya pedal menghasilkan tekanan dan gaya jepit hingga cakram berhenti.':
      'Kopling terhubung. Selisih putaran kembali nol.';
    return true;
  }
  fix(){
    if(!this.fault || !this.before)return;
    this.fault=false;this.repaired=true;this.first=false;
    this.running=false;this.wheel=0;this.pedal=0;this.gear='N';
    this.message='Perbaikan selesai. Aktifkan kembali dan ulangi latihan untuk membuktikan hasilnya.';
  }
}
