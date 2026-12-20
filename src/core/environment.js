// src/core/environment.js
import * as THREE from 'three';

const STORAGE_KEY = 'wiroto.env.v2';

export const ENV_PRESETS = {
  kelas_tkr: {
    id: 'kelas_tkr',
    label: 'Bengkel Kelas TKR',
    bg: 0xe6ecf3,
    fog: 0xe6ecf3,
    hemiSky: 0xffffff,
    hemiGround: 0xaab9c8,
    hemiIntensity: 1.9,
    sunIntensity: 2.6,
    floor: 0xd5dee8,
    gridMain: 0xb6c4d4,
    gridSub: 0xcbd5e1,
  },
  bengkel_mobil: {
    id: 'bengkel_mobil',
    label: 'Bengkel Mobil',
    bg: 0xd8dfe6,
    fog: 0xd8dfe6,
    hemiSky: 0xf4f7fa,
    hemiGround: 0x7c8a98,
    hemiIntensity: 1.75,
    sunIntensity: 2.8,
    floor: 0xb9c3ce,
    gridMain: 0x94a3b8,
    gridSub: 0xadb9c6,
  },
  polos_putih: {
    id: 'polos_putih',
    label: 'Polos Putih',
    bg: 0xf8fafc,
    fog: 0xf8fafc,
    hemiSky: 0xffffff,
    hemiGround: 0xdce4ed,
    hemiIntensity: 2.15,
    sunIntensity: 2.4,
    floor: 0xf1f5f9,
    gridMain: 0xdbe3ec,
    gridSub: 0xe9eef4,
  },
  lapangan: {
    id: 'lapangan',
    label: 'Di Lapangan',
    bg: 0xd7ebfa,
    fog: 0xdcebf7,
    hemiSky: 0xeaf6ff,
    hemiGround: 0x96a69a,
    hemiIntensity: 2.05,
    sunIntensity: 3.0,
    floor: 0xc5ced4,
    gridMain: 0x9aa6b2,
    gridSub: 0xb5c0ca,
  },
};

export function getSavedEnv() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && ENV_PRESETS[saved]) return saved;
  } catch {}
  return 'kelas_tkr';
}

export function setGlobalEnv(presetId) {
  const id = ENV_PRESETS[presetId] ? presetId : 'kelas_tkr';
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('wiroto:env-change', { detail: { preset: id } }));
  }
  return id;
}

export function applyStudioEnvironment(scene, lights, presetId) {
  const p = ENV_PRESETS[presetId] || ENV_PRESETS.kelas_tkr;
  scene.background = new THREE.Color(p.bg);
  scene.fog = new THREE.Fog(p.fog, 22, 65);
  if (lights?.hemi) {
    lights.hemi.color.setHex(p.hemiSky);
    lights.hemi.groundColor.setHex(p.hemiGround);
    lights.hemi.intensity = p.hemiIntensity;
  }
  if (lights?.sun) {
    lights.sun.intensity = p.sunIntensity;
  }
}
