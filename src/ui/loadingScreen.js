// src/ui/loadingScreen.js
const ARC_CIRCUMFERENCE = 314.16;
const SWEEP_RATIO = 250 / 360; // busur 250 derajat (-125 deg s.d. +125 deg)
const ACTIVE_ARC = ARC_CIRCUMFERENCE * SWEEP_RATIO;

export function createLoadingController() {
  const root = document.getElementById('wl-boot-loader');
  const arc = document.getElementById('wl-arc-progress');
  const needle = document.getElementById('wl-needle-group');
  const statusEl = document.getElementById('wl-loader-status');
  const pctEl = document.getElementById('wl-loader-pct');
  const barEl = document.getElementById('wl-bar-fill');
  const veil = document.getElementById('wl-stage-veil');
  const veilText = document.getElementById('wl-veil-text');

  const bootStartedAt = typeof performance !== 'undefined' ? performance.now() : 0;
  let dismissed = false;
  let veilTimer = 0;

  function setProgress(pct, label) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (arc) {
      const filled = (clamped / 100) * ACTIVE_ARC;
      arc.style.strokeDashoffset = String((ARC_CIRCUMFERENCE - filled).toFixed(2));
    }
    if (needle) {
      const deg = -125 + (clamped / 100) * 250;
      needle.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    }
    if (barEl) {
      barEl.style.transform = `scaleX(${(clamped / 100).toFixed(3)})`;
    }
    if (pctEl) pctEl.textContent = `${String(clamped).padStart(2, '0')}%`;
    if (label && statusEl) statusEl.textContent = label;
  }

  function finishBoot(minVisibleMs = 520) {
    if (dismissed || !root) return;
    dismissed = true;
    setProgress(100, 'SIAP PRAKTIK');
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const elapsed = (typeof performance !== 'undefined' ? performance.now() : 0) - bootStartedAt;
    const wait = reduced ? 0 : Math.max(0, minVisibleMs - elapsed);

    setTimeout(() => {
      root.classList.add('is-exiting');
      root.style.pointerEvents = 'none';
      setTimeout(() => {
        root.hidden = true;
        root.setAttribute('aria-hidden', 'true');
        root.style.pointerEvents = 'none';
      }, reduced ? 20 : 540);
    }, wait);
  }

  function showModuleVeil(label = 'Memuat model 3D...') {
    if (!veil) return;
    clearTimeout(veilTimer);
    if (veilText) veilText.textContent = label;
    veil.hidden = false;
    veil.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => veil.classList.add('is-visible'));
  }

  function hideModuleVeil() {
    if (!veil) return;
    clearTimeout(veilTimer);
    veil.classList.remove('is-visible');
    veil.setAttribute('aria-hidden', 'true');
    veilTimer = setTimeout(() => {
      veil.hidden = true;
    }, 240);
  }

  // Mulai segera pada 18% agar jarum langsung terasa hidup
  setProgress(18, 'INISIALISASI WORKBENCH');

  return { setProgress, finishBoot, showModuleVeil, hideModuleVeil };
}
