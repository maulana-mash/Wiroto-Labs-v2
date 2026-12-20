// tools/build-audio.mjs
// Sintesis & mastering 25 efek suara bengkel otomotif offline (.ogg Opus 48 kHz mono) via FFmpeg lokal.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'assets', 'audio');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Pastikan ffmpeg tersedia
const probe = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
if (probe.status !== 0) {
  throw new Error('FFmpeg tidak ditemukan di PATH. Pastikan ffmpeg.exe terpasang.');
}

/**
 * Helper membuat filter seamless loop: memotong durasi lebih panjang lalu acrossfade ujung ke awal
 * agar tidak ada bunyi klik/pop saat Web Audio melakukan loop=true.
 */
function runFfmpeg(outName, filterComplex, durationSec, { loop = false, bitrate = '48k' } = {}) {
  const outPath = path.join(OUT_DIR, outName);
  const fade = loop ? 0.12 : 0;
  const rawDur = loop ? (durationSec + fade).toFixed(3) : durationSec.toFixed(3);

  let fc = filterComplex.replaceAll('__DUR__', rawDur);
  if (loop) {
    fc += `;[aout]asplit=2[a1][a2];[a1]atrim=start=${fade.toFixed(3)}:end=${rawDur},asetpts=PTS-STARTPTS[body];[a2]atrim=start=0:end=${fade.toFixed(3)},asetpts=PTS-STARTPTS[head];[body][head]acrossfade=d=${fade.toFixed(3)}:c1=tri:c2=tri,alimiter=limit=0.92[final]`;
  } else {
    fc += ';[aout]alimiter=limit=0.92[final]';
  }

  const args = [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-filter_complex', fc,
    '-map', '[final]',
    '-ac', '1',
    '-ar', '48000',
    '-c:a', 'libopus',
    '-b:a', bitrate,
    '-vbr', 'on',
    outPath,
  ];

  const res = spawnSync('ffmpeg', args, { encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`FFmpeg gagal untuk ${outName}:\n${res.stderr}`);
  }
  const size = fs.statSync(outPath).size;
  return { name: outName, bytes: size, loop };
}

const SPECS = [
  // ================= GLOBAL & MESIN =================
  {
    name: 'key_click.ogg',
    dur: 0.09,
    loop: false,
    fc: `aevalsrc=exprs='(0.7*sin(2*PI*1650*t)+0.4*sin(2*PI*3420*t))*exp(-65*t)+0.5*sin(2*PI*420*t)*exp(-48*t)':s=48000:d=__DUR__[s1];anoisesrc=c=white:r=48000:d=__DUR__[n1];[n1]bandpass=f=2400:width_type=q:w=2,afade=t=out:st=0.005:d=0.04,volume=0.35[nf];[s1][nf]amix=inputs=2:normalize=0,volume=0.85[aout]`,
  },
  {
    name: 'starter_crank.ogg',
    dur: 2.0,
    loop: true,
    fc: `aevalsrc=exprs='(0.55+0.45*sin(2*PI*8*t))*(0.42*sin(2*PI*195*t+0.4*sin(2*PI*8*t))+0.28*sin(2*PI*390*t)+0.16*sin(2*PI*780*t)+0.18*sin(2*PI*64*t))':s=48000:d=__DUR__[s1];anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=520:width_type=q:w=1.4,tremolo=f=8:d=0.65,volume=0.22[nf];[s1][nf]amix=inputs=2:normalize=0,lowpass=f=1850,highpass=f=45,volume=0.72[aout]`,
  },
  {
    name: 'engine_idle.ogg',
    dur: 2.4,
    loop: true,
    fc: `aevalsrc=exprs='(0.88+0.12*sin(2*PI*7.5*t))*(0.44*sin(2*PI*30*t)+0.34*sin(2*PI*60*t+0.3)+0.22*sin(2*PI*90*t+0.7)+0.14*sin(2*PI*120*t)+0.08*sin(2*PI*150*t)+0.05*sin(2*PI*240*t))':s=48000:d=__DUR__[s1];anoisesrc=c=brown:r=48000:d=__DUR__[n1];[n1]bandpass=f=220:width_type=q:w=0.9,tremolo=f=30:d=0.35,volume=0.28[nf];[s1][nf]amix=inputs=2:normalize=0,lowpass=f=780,highpass=f=26,volume=0.78[aout]`,
  },
  {
    name: 'engine_rev.ogg',
    dur: 2.0,
    loop: true,
    fc: `aevalsrc=exprs='0.38*sin(2*PI*100*t)+0.32*sin(2*PI*200*t+0.2)+0.22*sin(2*PI*300*t+0.6)+0.15*sin(2*PI*400*t)+0.10*sin(2*PI*500*t)+0.16*sin(2*PI*50*t)':s=48000:d=__DUR__[s1];anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=680:width_type=q:w=0.8,tremolo=f=50:d=0.25,volume=0.26[nf];[s1][nf]amix=inputs=2:normalize=0,lowpass=f=2200,highpass=f=45,volume=0.72[aout]`,
  },
  {
    name: 'engine_stop.ogg',
    dur: 0.55,
    loop: false,
    fc: `aevalsrc=exprs='(0.45*sin(2*PI*(34*t-26*t*t))+0.35*sin(2*PI*(68*t-52*t*t))+0.2*sin(2*PI*(102*t-78*t*t)))*exp(-4.2*t)':s=48000:d=__DUR__[s1];anoisesrc=c=brown:r=48000:d=__DUR__[n1];[n1]lowpass=f=320,afade=t=out:st=0.05:d=0.48,volume=0.28[nf];[s1][nf]amix=inputs=2:normalize=0,lowpass=f=650,afade=t=out:st=0.35:d=0.2,volume=0.85[aout]`,
  },
  {
    name: 'k3_alarm.ogg',
    dur: 0.38,
    loop: false,
    fc: `aevalsrc=exprs='(lt(t,0.14)*sin(2*PI*920*t)+gt(t,0.19)*lt(t,0.35)*sin(2*PI*740*t))*0.65':s=48000:d=__DUR__,lowpass=f=2400,afade=t=in:d=0.008,afade=t=out:st=0.34:d=0.04,volume=0.75[aout]`,
  },
  {
    name: 'ratchet_click.ogg',
    dur: 0.10,
    loop: false,
    fc: `aevalsrc=exprs='(0.6*sin(2*PI*2200*t)*exp(-95*t)+0.45*sin(2*PI*2800*(t-0.028))*gt(t,0.028)*exp(-95*max(0,t-0.028)))':s=48000:d=__DUR__[s1];anoisesrc=c=white:r=48000:d=__DUR__[n1];[n1]bandpass=f=3600:width_type=q:w=2.2,afade=t=out:st=0.01:d=0.06,volume=0.25[nf];[s1][nf]amix=inputs=2:normalize=0,volume=0.85[aout]`,
  },

  // ================= KELISTRIKAN MESIN (EL01–EL03) =================
  {
    name: 'solenoid_clack.ogg',
    dur: 0.12,
    loop: false,
    fc: `aevalsrc=exprs='0.6*sin(2*PI*140*t)*exp(-38*t)+0.45*sin(2*PI*1480*t)*exp(-72*t)+0.3*sin(2*PI*2950*t)*exp(-95*t)':s=48000:d=__DUR__[s1];anoisesrc=c=white:r=48000:d=__DUR__[n1];[n1]bandpass=f=1800:width_type=q:w=1.8,afade=t=out:st=0.005:d=0.05,volume=0.32[nf];[s1][nf]amix=inputs=2:normalize=0,volume=0.9[aout]`,
  },
  {
    name: 'alternator_whine.ogg',
    dur: 2.0,
    loop: true,
    fc: `aevalsrc=exprs='0.42*sin(2*PI*620*t)+0.24*sin(2*PI*1240*t)+0.12*sin(2*PI*1860*t)+0.20*sin(2*PI*155*t)':s=48000:d=__DUR__[s1];anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=1400:width_type=q:w=2.0,volume=0.09[nf];[s1][nf]amix=inputs=2:normalize=0,lowpass=f=2800,volume=0.52[aout]`,
  },
  {
    name: 'spark_arc.ogg',
    dur: 1.2,
    loop: true,
    fc: `anoisesrc=c=white:r=48000:d=__DUR__[n1];[n1]bandpass=f=4200:width_type=q:w=1.2[nb];aevalsrc=exprs='pow(max(0,sin(2*PI*6*t)),18)':s=48000:d=__DUR__[env];[nb][env]amultiply,highpass=f=1600,volume=0.95[aout]`,
  },

  // ================= SISTEM AC (AC05) =================
  {
    name: 'coupler_snap.ogg',
    dur: 0.16,
    loop: false,
    fc: `aevalsrc=exprs='0.55*sin(2*PI*1850*t)*exp(-75*t)+0.4*sin(2*PI*520*t)*exp(-42*t)':s=48000:d=__DUR__[s1];anoisesrc=c=white:r=48000:d=__DUR__[n1];[n1]bandpass=f=4800:width_type=q:w=1.4,afade=t=in:st=0.015:d=0.01,afade=t=out:st=0.04:d=0.11,volume=0.38[nf];[s1][nf]amix=inputs=2:normalize=0,volume=0.88[aout]`,
  },
  {
    name: 'valve_turn.ogg',
    dur: 0.14,
    loop: false,
    fc: `aevalsrc=exprs='(0.45*sin(2*PI*980*t)+0.3*sin(2*PI*1760*t))*exp(-45*t)':s=48000:d=__DUR__[s1];anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=1500:width_type=q:w=2.4,afade=t=out:st=0.02:d=0.10,volume=0.25[nf];[s1][nf]amix=inputs=2:normalize=0,volume=0.82[aout]`,
  },
  {
    name: 'vacuum_pump.ogg',
    dur: 2.4,
    loop: true,
    fc: `aevalsrc=exprs='(0.75+0.25*sin(2*PI*24*t))*(0.42*sin(2*PI*50*t)+0.32*sin(2*PI*100*t)+0.22*sin(2*PI*150*t)+0.14*sin(2*PI*250*t))':s=48000:d=__DUR__[s1];anoisesrc=c=brown:r=48000:d=__DUR__[n1];[n1]bandpass=f=360:width_type=q:w=1.1,tremolo=f=24:d=0.45,volume=0.35[nf];[s1][nf]amix=inputs=2:normalize=0,lowpass=f=1100,highpass=f=38,volume=0.72[aout]`,
  },
  {
    name: 'recovery_unit.ogg',
    dur: 2.0,
    loop: true,
    fc: `aevalsrc=exprs='(0.82+0.18*sin(2*PI*18*t))*(0.38*sin(2*PI*60*t)+0.30*sin(2*PI*120*t)+0.18*sin(2*PI*240*t)+0.12*sin(2*PI*420*t))':s=48000:d=__DUR__[s1];anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=600:width_type=q:w=1.2,volume=0.22[nf];[s1][nf]amix=inputs=2:normalize=0,lowpass=f=1500,highpass=f=45,volume=0.68[aout]`,
  },
  {
    name: 'gas_hiss.ogg',
    dur: 2.0,
    loop: true,
    fc: `anoisesrc=c=white:r=48000:d=__DUR__[n1];[n1]bandpass=f=5200:width_type=q:w=0.75,highpass=f=2200,tremolo=f=3.5:d=0.12,volume=0.58[aout]`,
  },
  {
    name: 'ac_fan.ogg',
    dur: 2.4,
    loop: true,
    fc: `anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=460:width_type=q:w=0.65,lowpass=f=1450[nf];aevalsrc=exprs='0.14*sin(2*PI*115*t)+0.08*sin(2*PI*230*t)':s=48000:d=__DUR__[s1];[nf][s1]amix=inputs=2:normalize=0,volume=0.68[aout]`,
  },

  // ================= CHASIS: REM, KOPLING & TRANSMISI =================
  {
    name: 'brake_pedal_hiss.ogg',
    dur: 0.28,
    loop: false,
    fc: `anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=2200:width_type=q:w=0.9,afade=t=in:d=0.02,afade=t=out:st=0.07:d=0.20,volume=0.65[nf];aevalsrc=exprs='0.28*sin(2*PI*120*t)*exp(-22*t)':s=48000:d=__DUR__[s1];[nf][s1]amix=inputs=2:normalize=0,volume=0.82[aout]`,
  },
  {
    name: 'wheel_spin.ogg',
    dur: 2.0,
    loop: true,
    fc: `anoisesrc=c=brown:r=48000:d=__DUR__[n1];[n1]bandpass=f=240:width_type=q:w=1.2[nf];aevalsrc=exprs='0.24*sin(2*PI*140*t)+0.12*sin(2*PI*280*t)':s=48000:d=__DUR__[s1];[nf][s1]amix=inputs=2:normalize=0,lowpass=f=850,volume=0.58[aout]`,
  },
  {
    name: 'brake_friction.ogg',
    dur: 2.0,
    loop: true,
    fc: `anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=1150:width_type=q:w=1.1[nf];aevalsrc=exprs='0.18*sin(2*PI*420*t)+0.12*sin(2*PI*890*t)+0.07*sin(2*PI*1760*t)':s=48000:d=__DUR__[s1];[nf][s1]amix=inputs=2:normalize=0,lowpass=f=2800,highpass=f=260,volume=0.62[aout]`,
  },
  {
    name: 'clutch_pedal.ogg',
    dur: 0.22,
    loop: false,
    fc: `aevalsrc=exprs='(0.42*sin(2*PI*(180+140*t)*t)+0.25*sin(2*PI*460*t))*exp(-14*t)':s=48000:d=__DUR__[s1];anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=900:width_type=q:w=1.8,afade=t=out:st=0.03:d=0.17,volume=0.22[nf];[s1][nf]amix=inputs=2:normalize=0,volume=0.82[aout]`,
  },
  {
    name: 'clutch_slip.ogg',
    dur: 2.0,
    loop: true,
    fc: `anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=1650:width_type=q:w=1.3,lowpass=f=3200,volume=0.52[aout]`,
  },
  {
    name: 'gear_shift_clunk.ogg',
    dur: 0.18,
    loop: false,
    fc: `aevalsrc=exprs='0.52*sin(2*PI*150*t)*exp(-34*t)+0.35*sin(2*PI*920*t)*exp(-65*t)+0.45*sin(2*PI*190*max(0,t-0.055))*gt(t,0.055)*exp(-38*max(0,t-0.055))+0.3*sin(2*PI*1350*max(0,t-0.055))*gt(t,0.055)*exp(-75*max(0,t-0.055))':s=48000:d=__DUR__[s1];anoisesrc=c=white:r=48000:d=__DUR__[n1];[n1]bandpass=f=1600:width_type=q:w=1.5,afade=t=out:st=0.02:d=0.13,volume=0.24[nf];[s1][nf]amix=inputs=2:normalize=0,volume=0.90[aout]`,
  },
  {
    name: 'gear_whine_helical.ogg',
    dur: 2.0,
    loop: true,
    fc: `aevalsrc=exprs='0.34*sin(2*PI*440*t)+0.22*sin(2*PI*880*t)+0.10*sin(2*PI*1320*t)':s=48000:d=__DUR__[s1];anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=900:width_type=q:w=1.8,volume=0.14[nf];[s1][nf]amix=inputs=2:normalize=0,lowpass=f=2200,volume=0.52[aout]`,
  },
  {
    name: 'gear_whine_reverse.ogg',
    dur: 2.0,
    loop: true,
    fc: `aevalsrc=exprs='0.36*sin(2*PI*660*t)+0.28*sin(2*PI*1320*t)+0.16*sin(2*PI*1980*t)+0.10*sin(2*PI*330*t)':s=48000:d=__DUR__[s1];anoisesrc=c=pink:r=48000:d=__DUR__[n1];[n1]bandpass=f=1450:width_type=q:w=2.0,volume=0.16[nf];[s1][nf]amix=inputs=2:normalize=0,lowpass=f=3200,volume=0.58[aout]`,
  },
  {
    name: 'gear_grind.ogg',
    dur: 0.32,
    loop: false,
    fc: `aevalsrc=exprs='(0.45*sin(2*PI*290*t)+0.35*sin(2*PI*740*t)+0.28*sin(2*PI*1520*t))*(0.5+0.5*sin(2*PI*55*t))':s=48000:d=__DUR__[s1];anoisesrc=c=white:r=48000:d=__DUR__[n1];[n1]bandpass=f=1900:width_type=q:w=1.1,tremolo=f=42:d=0.8,volume=0.45[nf];[s1][nf]amix=inputs=2:normalize=0,afade=t=in:d=0.015,afade=t=out:st=0.20:d=0.12,volume=0.85[aout]`,
  },
];

let totalBytes = 0;
const results = [];
const soundbank = {};
for (const spec of SPECS) {
  const info = runFfmpeg(spec.name, spec.fc, spec.dur, { loop: spec.loop });
  totalBytes += info.bytes;
  results.push(info);
  const key = spec.name.replace(/\.ogg$/i, '');
  soundbank[key] = fs.readFileSync(path.join(OUT_DIR, spec.name)).toString('base64');
}

const bankPath = path.join(OUT_DIR, 'soundbank.json');
fs.writeFileSync(bankPath, JSON.stringify(soundbank), 'utf8');
const bankBytes = fs.statSync(bankPath).size;

console.log(`Audio build selesai: ${results.length} berkas (.ogg) + soundbank.json -> assets/audio/`);
console.log(`Total ukuran .ogg: ${(totalBytes / 1024).toFixed(1)} KB | soundbank.json: ${(bankBytes / 1024).toFixed(1)} KB`);
for (const r of results) {
  console.log(`  - ${r.name.padEnd(24)} ${(r.bytes / 1024).toFixed(1).padStart(6)} KB ${r.loop ? '[loop]' : '[oneshot]'}`);
}
