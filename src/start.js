import { bindSidebarToggle, highlightUnifiedNav, renderUnifiedNav, resolveModuleItem } from './shell.js';
import { workshopAudio } from './audio/workshopAudio.js';
import { createLoadingController } from './ui/loadingScreen.js';
import { mountSettingsModal } from './ui/settingsModal.js';

const loader = createLoadingController();
workshopAudio.bindGlobalSidebar();
const settingsModal = mountSettingsModal();

const params = new URLSearchParams(location.search);
const navEl = document.getElementById('module-nav-list');
const boardMain = document.querySelector('.workbench-main');
const labWorkspace = document.getElementById('lab-workspace');
const diagnosisPanel = document.getElementById('diagnosis-panel');
const layout = document.querySelector('.app-layout');

if (layout) layout.hidden = false;

let activeKind = null;
let activeId = null;
let boardApp = null;
let activeCleanup = null;
let switchSeq = 0;
let booted = false;
let veilSafetyTimer = 0;

function hideVeilSafe() {
  clearTimeout(veilSafetyTimer);
  veilSafetyTimer = 0;
  loader.hideModuleVeil();
}

function clearLabWorkspace() {
  workshopAudio.stopAllLoops();
  if (activeCleanup) {
    try { activeCleanup(); } catch (err) { console.warn(err); }
    activeCleanup = null;
  }
  if (labWorkspace) labWorkspace.innerHTML = '';
}

function disposeBoardApp() {
  if (!boardApp) return;
  try { boardApp.dispose?.(); } catch (err) { console.warn(err); }
  boardApp = null;
  window.automotiveBenchApp = null;
}

async function openModule(rawId, { inspect = null, updateUrl = true } = {}) {
  const seq = ++switchSeq;
  const item = resolveModuleItem(rawId || 'fig00');
  activeId = item.id;
  settingsModal.setModule(item.id);
  window.dispatchEvent(new CustomEvent('wiroto:module-change', {
    detail: { id: item.id, code: item.code, title: item.title, kind: item.kind },
  }));
  workshopAudio.stopAllLoops();
  const isHeavyGlb = item.kind === 'service' || item.id === 'engine_stand' || item.kind === 'electrical';
  if (booted) {
    if (isHeavyGlb) {
      clearTimeout(veilSafetyTimer);
      loader.showModuleVeil(`Memuat model 3D ${item.title}...`);
      veilSafetyTimer = setTimeout(hideVeilSafe, 15000);
    } else {
      hideVeilSafe();
    }
  }
  if (updateUrl) {
    const nextUrl = inspect ? `?inspect=${encodeURIComponent(inspect)}` : `?module=${encodeURIComponent(item.id)}`;
    history.replaceState(null, '', nextUrl);
  }
  highlightUnifiedNav(navEl, item.id);
  if(matchMedia('(max-width:960px)').matches)document.getElementById('btn-brand-toggle').getAttribute('aria-expanded')==='true' && document.getElementById('btn-brand-toggle').click();
  if(item.id==='ac04')document.querySelector('.dx-drawer').open=innerWidth>960;

  try {
    if (item.kind === 'board') {
      clearLabWorkspace();
      if (labWorkspace) labWorkspace.hidden = true;
      if (boardMain) boardMain.hidden = false;
      if (diagnosisPanel) diagnosisPanel.hidden = false;
      document.body.classList.remove('labs');
      if (!boardApp) {
        const { AutomotiveBenchApp } = await import('./app.js');
        if (seq !== switchSeq) return;
        boardApp = new AutomotiveBenchApp({ manageSidebar: false, initialModule: item.id, inspect });
        window.automotiveBenchApp = boardApp;
      } else {
        boardApp.selectModule(item.id);
        boardApp.resume?.();
        if (inspect) boardApp.openInspectorComponent?.(inspect);
      }
      activeKind = 'board';
      return;
    }

    // Non-board lab: dispose board WebGL context so only 1 active WebGL canvas exists.
    disposeBoardApp();
    clearLabWorkspace();
    document.body.classList.remove('diagnosing');
    document.body.classList.add('labs');
    if (boardMain) boardMain.hidden = true;
    if (diagnosisPanel) diagnosisPanel.hidden = true;
    if (labWorkspace) labWorkspace.hidden = false;

    let cleanup = null;
    const onReady = () => {
      if (seq === switchSeq) hideVeilSafe();
    };
    if (item.kind === 'service') {
      const { service } = await import('./service.js');
      if (seq !== switchSeq) return;
      cleanup = service(labWorkspace, { onReady });
    } else if (item.kind === 'electrical') {
      const { electrical } = await import('./electrical.js');
      if (seq !== switchSeq) return;
      cleanup = electrical(item.id, labWorkspace, { onReady });
    } else if (item.kind === 'engine') {
      if (item.id === 'engine_stand') {
        const { engineStand } = await import('./engineStand.js');
        if (seq !== switchSeq) return;
        cleanup = engineStand(labWorkspace, { onReady });
      } else {
        const { engine } = await import('./engine.js');
        if (seq !== switchSeq) return;
        cleanup = engine(item.id, labWorkspace);
      }
    } else if (item.kind === 'chassis') {
      const { chassis } = await import('./chassis.js');
      if (seq !== switchSeq) return;
      cleanup = chassis(item.id, labWorkspace);
    }
    if (seq === switchSeq) {
      activeCleanup = typeof cleanup === 'function' ? cleanup : null;
      activeKind = item.kind;
      labWorkspace?.scrollTo?.(0, 0);
    } else if (typeof cleanup === 'function') {
      cleanup();
    }
  } catch (error) {
    console.error(error);
    hideVeilSafe();
    if (labWorkspace) {
      labWorkspace.hidden = false;
      labWorkspace.innerHTML = '<main class="lab-wrap svc"><h1>Modul gagal dimuat</h1><p>Periksa server lokal dan dukungan WebGL 2 browser.</p><button type="button" id="retry-home">Buka Dasar &amp; Multimeter</button></main>';
      labWorkspace.querySelector('#retry-home')?.addEventListener('click', () => openModule('fig00'));
    }
  }
}

try {
  const sidebar=bindSidebarToggle();
  const narrow=matchMedia('(max-width:960px)');
  const adapt=()=>sidebar.setCollapsed(narrow.matches);
  narrow.addEventListener('change',adapt);
  adapt();
  const inspectParam = params.get('inspect');
  let inspection = null;
  if (inspectParam) {
    const { INSPECTOR_COMPONENTS } = await import('./scene/componentInspector3D.js');
    inspection = INSPECTOR_COMPONENTS.find((c) => c.category === 'ac' && c.id === inspectParam) || null;
  }
  const routeParam = params.get('module');
  const initialId = inspection ? 'ac03' : resolveModuleItem(routeParam || 'fig00').id;
  renderUnifiedNav(navEl, initialId, (id) => openModule(id));
  loader.setProgress(42, 'MEMUAT MODUL & ASET');
  await openModule(initialId, { inspect: inspection?.id || null, updateUrl: false });
  loader.setProgress(78, 'MENYIAPKAN KANVAS WEBGL');
  booted = true;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  loader.finishBoot();
} catch (error) {
  console.error(error);
  loader.finishBoot(0);
  document.body.className = 'labs';
  document.body.innerHTML = '<main class="lab-wrap"><h1>Halaman gagal dimuat</h1><p>Periksa server lokal. Trainer 3D juga memerlukan WebGL 2 dan akselerasi grafis.</p><a href="./index.html">Muat ulang</a></main>';
}
