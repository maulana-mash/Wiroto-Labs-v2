// src/ui/settingsModal.js
import { workshopAudio, LOFI_PRESETS } from '../audio/workshopAudio.js';
import { listCustomTracks, saveCustomTrack, deleteCustomTrack } from '../audio/customAudioStore.js';
import { ENV_PRESETS, getSavedEnv, setGlobalEnv } from '../core/environment.js';
import { APP_META, GENERAL_GUIDES, getModuleInstruction } from '../core/instructionsData.js';

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function envSwatchColors(preset) {
  const toHex = (num) => `#${Number(num).toString(16).padStart(6, '0')}`;
  return { bg: toHex(preset.bg), floor: toHex(preset.floor) };
}

export function mountSettingsModal(initialModuleId = 'fig00') {
  if (typeof document === 'undefined') return { open() {}, close() {}, setModule() {} };

  let currentModuleId = initialModuleId;
  let activeTab = 'audio';
  let customTracks = [];

  const overlay = document.createElement('div');
  overlay.id = 'wl-settings-modal';
  overlay.className = 'wl-settings-overlay';
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'wl-settings-title');

  overlay.innerHTML = `
    <div class="wl-settings-card" role="document">
      <header class="wl-settings-head">
        <div class="wl-settings-head-left">
          <span class="wl-settings-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </span>
          <div>
            <h2 id="wl-settings-title" class="wl-settings-title">Pengaturan</h2>
            <p class="wl-settings-sub">${APP_META.name} ${APP_META.version}</p>
          </div>
        </div>
        <button id="wl-settings-close" type="button" class="wl-settings-close" aria-label="Tutup pengaturan">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </header>

      <nav class="wl-settings-tabs" role="tablist" aria-label="Kategori pengaturan">
        <button type="button" class="wl-stab is-active" role="tab" data-stab="audio" aria-selected="true">Audio &amp; Suasana</button>
        <button type="button" class="wl-stab" role="tab" data-stab="instructions" aria-selected="false">Instruksi</button>
        <button type="button" class="wl-stab" role="tab" data-stab="about" aria-selected="false">Tentang</button>
      </nav>

      <div class="wl-settings-body">
        <!-- TAB 1: AUDIO & SUASANA -->
        <section class="wl-spanel" data-spanel="audio">
          <div class="wl-sgroup">
            <div class="wl-sgroup-head">
              <h3>Kontrol Suara &amp; Volume</h3>
              <button id="wl-btn-test-sfx" type="button" class="wl-mini-btn">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
                <span>Uji Suara</span>
              </button>
            </div>

            <div class="wl-srow">
              <div class="wl-srow-info">
                <strong>Suara Efek Modul (SFX)</strong>
                <span>Bunyi mesin, sakelar, multimeter, rem, dan alarm K3</span>
              </div>
              <label class="wl-switch">
                <input id="wl-opt-sfx" type="checkbox" />
                <span class="wl-switch-track"></span>
              </label>
            </div>

            <div class="wl-slider-row">
              <div class="wl-slider-label">
                <label for="wl-vol-sfx">Volume SFX Modul</label>
                <strong id="wl-vol-sfx-val">85%</strong>
              </div>
              <input id="wl-vol-sfx" class="wl-range" type="range" min="0" max="100" step="1" value="85" />
            </div>

            <div class="wl-divider"></div>

            <div class="wl-srow">
              <div class="wl-srow-info">
                <strong>Mode Suara Lofi (Latar Belakang)</strong>
                <span>Musik fokus dan suasana latar saat praktikum</span>
              </div>
              <label class="wl-switch">
                <input id="wl-opt-lofi" type="checkbox" />
                <span class="wl-switch-track"></span>
              </label>
            </div>

            <div class="wl-slider-row">
              <div class="wl-slider-label">
                <label for="wl-vol-lofi">Volume Lofi / Latar</label>
                <strong id="wl-vol-lofi-val">70%</strong>
              </div>
              <input id="wl-vol-lofi" class="wl-range" type="range" min="0" max="100" step="1" value="70" />
            </div>
          </div>

          <div class="wl-sgroup">
            <div class="wl-sgroup-head">
              <h3>Suara Latar (Lofi &amp; Kustom)</h3>
              <button id="wl-btn-add-audio" type="button" class="wl-mini-btn is-primary">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>Tambah Suara</span>
              </button>
              <input id="wl-input-custom-audio" type="file" accept="audio/*" hidden />
            </div>
            <p id="wl-audio-status" class="wl-status-note" hidden></p>
            <div id="wl-lofi-preset-list" class="wl-track-grid"></div>
            <div id="wl-custom-track-wrap" class="wl-custom-wrap" hidden>
              <div class="wl-sublabel">Suara Kustom Saya (Tersimpan Luring di Perangkat)</div>
              <div id="wl-custom-track-list" class="wl-custom-list"></div>
            </div>
          </div>

          <div class="wl-sgroup">
            <div class="wl-sgroup-head">
              <h3>Suasana Ruangan 3D</h3>
            </div>
            <div id="wl-env-grid" class="wl-env-grid"></div>
          </div>
        </section>

        <!-- TAB 2: INSTRUKSI -->
        <section class="wl-spanel" data-spanel="instructions" hidden>
          <div id="wl-module-task-box" class="wl-task-card"></div>
          <div class="wl-sgroup">
            <div class="wl-sgroup-head">
              <h3>Panduan Umum Laboratorium</h3>
            </div>
            <div id="wl-general-guides" class="wl-guide-grid"></div>
          </div>
        </section>

        <!-- TAB 3: TENTANG -->
        <section class="wl-spanel" data-spanel="about" hidden>
          <div class="wl-about-hero">
            <img src="./assets/logo.png" alt="Logo Wiroto Labs" class="wl-about-logo" />
            <div class="wl-about-meta">
              <h3>${APP_META.name}</h3>
              <div class="wl-about-badges">
                <span class="wl-pill is-accent">${APP_META.version}</span>
                <span class="wl-pill">${APP_META.umbrella}</span>
                <span class="wl-pill">${APP_META.moduleCount} Modul · ${APP_META.labCount} Lab</span>
              </div>
              <p>${APP_META.summary}</p>
            </div>
          </div>

          <div class="wl-sgroup">
            <div class="wl-sgroup-head">
              <h3>Pengembang &amp; Induk Proyek</h3>
            </div>
            <div class="wl-credit-grid">
              <div class="wl-credit-item">
                <span>Pengembang</span>
                <strong>${APP_META.developer}</strong>
              </div>
              <div class="wl-credit-item">
                <span>Induk Proyek</span>
                <strong>${APP_META.umbrella}</strong>
              </div>
              <div class="wl-credit-item">
                <span>Arsitektur</span>
                <strong>100% Luring · WebGL 2 · Web Audio</strong>
              </div>
              <div class="wl-credit-item">
                <span>Cakupan Praktikum</span>
                <strong>Kelistrikan · AC · Mesin · Chasis</strong>
              </div>
            </div>
          </div>

          <div class="wl-sgroup">
            <div class="wl-sgroup-head">
              <h3>Riwayat Pembaruan</h3>
            </div>
            <ol class="wl-changelog">
              ${APP_META.changelog.map((c) => `
                <li>
                  <span class="wl-chg-ver">${escapeHtml(c.version)}</span>
                  <span class="wl-chg-note">${escapeHtml(c.note)}</span>
                </li>
              `).join('')}
            </ol>
          </div>
        </section>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const btnTrigger = document.getElementById('btn-open-settings');
  const btnClose = overlay.querySelector('#wl-settings-close');
  const tabBtns = overlay.querySelectorAll('.wl-stab');
  const panels = overlay.querySelectorAll('.wl-spanel');
  const optSfx = overlay.querySelector('#wl-opt-sfx');
  const optLofi = overlay.querySelector('#wl-opt-lofi');
  const volSfx = overlay.querySelector('#wl-vol-sfx');
  const volSfxVal = overlay.querySelector('#wl-vol-sfx-val');
  const volLofi = overlay.querySelector('#wl-vol-lofi');
  const volLofiVal = overlay.querySelector('#wl-vol-lofi-val');
  const btnTestSfx = overlay.querySelector('#wl-btn-test-sfx');
  const btnAddAudio = overlay.querySelector('#wl-btn-add-audio');
  const inputCustomAudio = overlay.querySelector('#wl-input-custom-audio');
  const statusEl = overlay.querySelector('#wl-audio-status');
  const presetListEl = overlay.querySelector('#wl-lofi-preset-list');
  const customWrapEl = overlay.querySelector('#wl-custom-track-wrap');
  const customListEl = overlay.querySelector('#wl-custom-track-list');
  const envGridEl = overlay.querySelector('#wl-env-grid');
  const taskBoxEl = overlay.querySelector('#wl-module-task-box');
  const generalGuidesEl = overlay.querySelector('#wl-general-guides');

  function setStatus(msg, kind = 'info') {
    if (!statusEl) return;
    if (!msg) {
      statusEl.hidden = true;
      statusEl.textContent = '';
      return;
    }
    statusEl.hidden = false;
    statusEl.className = `wl-status-note is-${kind}`;
    statusEl.textContent = msg;
  }

  function switchTab(tabId) {
    activeTab = tabId;
    tabBtns.forEach((btn) => {
      const on = btn.dataset.stab === tabId;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.spanel !== tabId;
    });
  }

  function renderAudioState() {
    const s = workshopAudio.getSettings();
    optSfx.checked = s.sfx;
    optLofi.checked = s.lofi;
    const sfxPct = Math.round(s.sfxVolume * 100);
    const lofiPct = Math.round(s.lofiVolume * 100);
    volSfx.value = String(sfxPct);
    volSfxVal.textContent = `${sfxPct}%`;
    volLofi.value = String(lofiPct);
    volLofiVal.textContent = `${lofiPct}%`;

    presetListEl.innerHTML = LOFI_PRESETS.map((p) => {
      const active = s.lofiTrack === p.id;
      return `
        <button type="button" class="wl-track-card ${active ? 'is-active' : ''}" data-track-id="${escapeHtml(p.id)}">
          <span class="wl-track-dot" aria-hidden="true"></span>
          <span class="wl-track-text">
            <strong>${escapeHtml(p.label)}</strong>
            <small>${escapeHtml(p.desc)}</small>
          </span>
        </button>
      `;
    }).join('');

    presetListEl.querySelectorAll('[data-track-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        workshopAudio.unlock();
        workshopAudio.setLofiTrack(btn.dataset.trackId);
        if (!workshopAudio.lofiEnabled) {
          workshopAudio.setLofiEnabled(true);
        }
      });
    });

    if (customTracks.length > 0) {
      customWrapEl.hidden = false;
      customListEl.innerHTML = customTracks.map((t) => {
        const trackKey = `custom:${t.id}`;
        const active = s.lofiTrack === trackKey;
        return `
          <div class="wl-custom-item ${active ? 'is-active' : ''}">
            <button type="button" class="wl-custom-pick" data-custom-play="${escapeHtml(trackKey)}">
              <span class="wl-track-dot" aria-hidden="true"></span>
              <span class="wl-custom-name">${escapeHtml(t.name)}</span>
              <span class="wl-custom-size">${formatBytes(t.size)}</span>
            </button>
            <button type="button" class="wl-custom-del" data-custom-del="${escapeHtml(t.id)}" title="Hapus suara kustom" aria-label="Hapus ${escapeHtml(t.name)}">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M3 6h18" />
                <path d="M8 6V4h8v2" />
                <path d="M19 6l-1 14H6L5 6" />
              </svg>
            </button>
          </div>
        `;
      }).join('');

      customListEl.querySelectorAll('[data-custom-play]').forEach((btn) => {
        btn.addEventListener('click', () => {
          workshopAudio.unlock();
          workshopAudio.setLofiTrack(btn.dataset.customPlay);
          if (!workshopAudio.lofiEnabled) {
            workshopAudio.setLofiEnabled(true);
          }
        });
      });

      customListEl.querySelectorAll('[data-custom-del]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const delId = btn.dataset.customDel;
          try {
            await deleteCustomTrack(delId);
            if (workshopAudio.lofiTrack === `custom:${delId}`) {
              workshopAudio.setLofiTrack('warm_rhodes');
            }
            await refreshCustomTracks();
            setStatus('Suara kustom dihapus dari penyimpanan perangkat.', 'info');
          } catch (err) {
            setStatus(err?.message || 'Gagal menghapus suara kustom.', 'error');
          }
        });
      });
    } else {
      customWrapEl.hidden = true;
      customListEl.innerHTML = '';
    }
  }

  function renderEnvState(activePreset = getSavedEnv()) {
    envGridEl.innerHTML = Object.values(ENV_PRESETS).map((p) => {
      const swatch = envSwatchColors(p);
      const active = p.id === activePreset;
      return `
        <button type="button" class="wl-env-card ${active ? 'is-active' : ''}" data-env-pick="${escapeHtml(p.id)}">
          <span class="wl-env-swatch" aria-hidden="true" style="background: linear-gradient(180deg, ${swatch.bg} 55%, ${swatch.floor} 55%);"></span>
          <span class="wl-env-name">${escapeHtml(p.label)}</span>
        </button>
      `;
    }).join('');

    envGridEl.querySelectorAll('[data-env-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = setGlobalEnv(btn.dataset.envPick);
        renderEnvState(next);
      });
    });
  }

  function renderInstructions() {
    const mod = getModuleInstruction(currentModuleId);
    taskBoxEl.innerHTML = `
      <div class="wl-task-head">
        <span class="wl-pill is-accent">${escapeHtml(mod.code)}</span>
        <div>
          <h3>Tugas Modul Aktif: ${escapeHtml(mod.title)}</h3>
          <p>${escapeHtml(mod.goal)}</p>
        </div>
      </div>
      <ol class="wl-task-steps">
        ${mod.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}
      </ol>
      <div class="wl-task-target">
        <strong>Target Capaian:</strong> ${escapeHtml(mod.target)}
      </div>
    `;

    generalGuidesEl.innerHTML = GENERAL_GUIDES.map((g) => `
      <article class="wl-guide-card">
        <h4>${escapeHtml(g.title)}</h4>
        <ul>
          ${g.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
        </ul>
      </article>
    `).join('');
  }

  async function refreshCustomTracks() {
    customTracks = await listCustomTracks();
    renderAudioState();
  }

  function open(tab = activeTab) {
    switchTab(tab);
    renderAudioState();
    renderEnvState();
    renderInstructions();
    refreshCustomTracks();
    overlay.hidden = false;
    btnTrigger?.classList.add('is-active');
    btnTrigger?.setAttribute('aria-expanded', 'true');
  }

  function close() {
    overlay.hidden = true;
    btnTrigger?.classList.remove('is-active');
    btnTrigger?.setAttribute('aria-expanded', 'false');
    setStatus('');
  }

  function setModule(moduleId) {
    currentModuleId = moduleId || 'fig00';
    if (!overlay.hidden) renderInstructions();
  }

  btnTrigger?.addEventListener('click', () => {
    workshopAudio.unlock();
    if (overlay.hidden) open();
    else close();
  });

  btnClose?.addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !overlay.hidden) close();
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.stab));
  });

  optSfx.addEventListener('change', () => {
    workshopAudio.unlock();
    workshopAudio.setSfxEnabled(optSfx.checked);
  });

  optLofi.addEventListener('change', () => {
    workshopAudio.unlock();
    workshopAudio.setLofiEnabled(optLofi.checked);
  });

  volSfx.addEventListener('input', () => {
    workshopAudio.unlock();
    const v = Number(volSfx.value) / 100;
    volSfxVal.textContent = `${volSfx.value}%`;
    workshopAudio.setSfxVolume(v);
  });

  volLofi.addEventListener('input', () => {
    workshopAudio.unlock();
    const v = Number(volLofi.value) / 100;
    volLofiVal.textContent = `${volLofi.value}%`;
    workshopAudio.setLofiVolume(v);
  });

  btnTestSfx.addEventListener('click', () => {
    workshopAudio.unlock();
    workshopAudio.playTestTone();
  });

  btnAddAudio.addEventListener('click', () => {
    inputCustomAudio.value = '';
    inputCustomAudio.click();
  });

  inputCustomAudio.addEventListener('change', async () => {
    const file = inputCustomAudio.files?.[0];
    if (!file) return;
    setStatus('Menyimpan berkas audio ke perangkat...', 'info');
    try {
      const saved = await saveCustomTrack(file);
      await refreshCustomTracks();
      workshopAudio.unlock();
      workshopAudio.setLofiTrack(`custom:${saved.id}`);
      if (!workshopAudio.lofiEnabled) {
        workshopAudio.setLofiEnabled(true);
      }
      setStatus(`"${saved.name}" tersimpan dan sedang diputar.`, 'ok');
    } catch (err) {
      setStatus(err?.message || 'Gagal menambahkan berkas audio.', 'error');
    }
  });

  window.addEventListener('wiroto:audio-change', () => {
    if (!overlay.hidden) renderAudioState();
  });

  window.addEventListener('wiroto:env-change', (e) => {
    if (!overlay.hidden) renderEnvState(e.detail?.preset || getSavedEnv());
  });

  window.addEventListener('wiroto:module-change', (e) => {
    if (e.detail?.id) setModule(e.detail.id);
  });

  return { open, close, setModule };
}
