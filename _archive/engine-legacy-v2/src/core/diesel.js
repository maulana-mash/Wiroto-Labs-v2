// Illustrative trainer values. Rail decay and preheat are compressed in time.
// No timing or threshold here represents a service specification.
export const dieselJobs=[
  {id:'diesel2l',asset:'en_2l',code:'EN03',title:'Diesel 2L dan 2L-T',
    note:'Injeksi tidak langsung, pompa VE dan turbo',stroke:92,rod:111,
    goal:'Ukur tekanan nosel dan boost pada 2.500 RPM dengan beban 60%.',
    cases:[['2L','2L tanpa turbo','nozzle'],['2L-T','2L-T turbo','wastegate']]},
  {id:'2kd',asset:'en_2kd',code:'EN04',title:'2KD-FTV Common Rail',
    note:'Tekanan rail, katup SCV dan aliran balik injektor',stroke:94,rod:110,
    goal:'Bandingkan tekanan rail dan aliran balik pada 2.500 RPM dengan beban 60%.',
    cases:[['A','Kasus A','scv'],['B','Kasus B','return']]}
];

export function dieselReadings(b){
  const {running,load,rpm,rail}=b;
  const defect=b.fault?b.job.cases.find(c=>c[0]===b.variant)[2]:null;
  const turbo=rail||b.variant==='2L-T';
  const demand=running?Math.min(1,rpm/2500)*load/100:0;
  const targetMPa=rail&&running?30+100*demand:0;
  const returnRate=rail&&running?10+demand*(defect==='return'?100:10):0;
  const loss=defect==='scv' ? .50 : defect==='return' ? .45 : 0;
  const railMPa=running?targetMPa*(1-loss):b.residual;
  const limp=targetMPa-railMPa>20;
  const boost=turbo?demand*(defect==='wastegate' ? .3 : 1.2):0;
  const nozzle=running&&!rail?(defect==='nozzle'?95:145):0;
  const smoke=!running?'Diam':defect&&!rail&&demand>.25?'Pekat':'Ringan';
  const torque=running?load*(1.45+.8*boost)*(limp ? .5 : defect==='nozzle' ? .7 : 1):0;
  return {variant:b.variant,turbo,boost,nozzle,smoke,torque,returnRate,railMPa,targetMPa,limp,
    dtc:limp?'CR-01':'Normal',glow:b.heating>0,rotor:b.rotor,heatReady:b.warm};
}

export function dieselInjection(a,rail){
  if(rail&&a>=696&&a<706)return 'Pilot';
  if(a>=712||a<14)return 'Utama';
  return '';
}

export function repairDiesel(b,action){
  if(b.rail&&(b.residual>0||!b.confirmed))
    return b.reject('Tunggu indikator simulasi 0 MPa dan konfirmasikan tekanan nol.');
  const correct=b.job.cases.find(c=>c[0]===b.variant)[2];
  if(action!==correct)return b.reject(b.rail?
    'Periksa bukti. Aliran balik acuan 16 mL/menit. Aliran berlebih mengarah ke injektor.':
    'Bandingkan nosel dengan acuan 145 bar dan boost 2L-T dengan 0,72 bar.');
  return true;
}
