// src/shell.js
import { MODULES } from './core/modulesData.js';
import { electricalJobs } from './core/engineElectrical.js';
import { chassisJobs } from './core/chassis.js';
import { ENV_PRESETS, getSavedEnv, setGlobalEnv } from './core/environment.js';

const SHORT_TITLE = {
  fig00: 'Dasar & Multimeter',
  fig01: 'Sekring & Beban',
  fig02: 'Relay & Klakson',
  fig03: 'Lampu Kota & Rem',
  fig04: 'Lampu Kepala',
  fig05: 'Sein & Hazard',
  fig06: 'Full Trainer Bodi',
  ac01: 'Kelistrikan Blower',
  ac02: 'Kelistrikan Clutch',
  ac03: 'Full Trainer AC',
  ac04: 'Diagnosis AC',
  starter: 'Sistem Starter',
  charging: 'Sistem Pengisian',
  ignition: 'Pengapian & Distributor',
  brake: 'Rem Hidraulis',
  clutch: 'Kopling Manual',
  gearbox: 'Transmisi Manual',
};

export const LAB_SECTIONS = [
  {
    id: 'kelistrikan',
    title: '1. Kelistrikan',
    items: [
      ...MODULES.filter((m) => m.id.startsWith('fig')).map((m) => ({
        id: m.id,
        code: m.id.replace('fig', ''),
        title: SHORT_TITLE[m.id] || m.title,
        kind: 'board',
      })),
    ],
  },
  {
    id: 'ac',
    title: '2. Sistem AC',
    items: [
      ...MODULES.filter((m) => m.id.startsWith('ac')).map((m) => ({
        id: m.id,
        code: m.id.toUpperCase(),
        title: SHORT_TITLE[m.id] || m.title,
        kind: 'board',
      })),
      {
        id: 'service',
        code: 'AC05',
        title: 'Servis AC 3D',
        kind: 'service',
      },
    ],
  },
  {
    id: 'mesin',
    title: '3. Mesin',
    items: [
      {
        id: 'engine_stand',
        code: 'EN01',
        title: 'Trainer Mesin Bensin',
        kind: 'engine',
      },
      ...electricalJobs.map((j, i) => ({
        id: j.id,
        code: `EN0${i + 2}`,
        title: SHORT_TITLE[j.id] || j.title,
        kind: 'electrical',
      })),
    ],
  },
  {
    id: 'chasis',
    title: '4. Chasis',
    items: chassisJobs.map((j, i) => ({
      id: j.id,
      code: `CH0${i + 1}`,
      title: SHORT_TITLE[j.id] || j.title,
      kind: 'chassis',
    })),
  },
];

export const ALL_NAV_ITEMS = LAB_SECTIONS.flatMap((s) => s.items);

export function resolveModuleItem(id) {
  if (id === 'k5' || id === 'k3ve' || id === 'diesel2l' || id === '2kd') {
    return { id, code: 'EN', title: id.toUpperCase(), kind: 'engine' };
  }
  return ALL_NAV_ITEMS.find((item) => item.id === id) || ALL_NAV_ITEMS[0];
}

export function renderUnifiedNav(container, activeId, onSelect) {
  container.innerHTML = '';
  for (const section of LAB_SECTIONS) {
    const group = document.createElement('div');
    group.className = 'nav-section';

    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'nav-group nav-group-toggle';
    head.setAttribute('aria-expanded', 'true');
    head.innerHTML = `<span>${section.title}</span><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="6 9 12 15 18 9"/></svg>`;

    const list = document.createElement('div');
    list.className = 'nav-section-list';

    head.addEventListener('click', () => {
      const open = head.getAttribute('aria-expanded') === 'true';
      head.setAttribute('aria-expanded', String(!open));
      list.hidden = open;
    });

    for (const item of section.items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-item' + (item.id === activeId ? ' is-active' : '');
      btn.dataset.moduleId = item.id;
      btn.innerHTML = `<span class="nav-num">${item.code}</span><span class="nav-title">${item.title}</span>`;
      btn.addEventListener('click', () => onSelect(item.id));
      list.appendChild(btn);
    }

    group.append(head, list);
    container.appendChild(group);
  }
}

export function highlightUnifiedNav(container, activeId) {
  container.querySelectorAll('.nav-item[data-module-id]').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.moduleId === activeId);
  });
}

export function bindSidebarToggle() {
  const brandTrigger = document.getElementById('btn-brand-toggle');
  const reopenBtn = document.getElementById('btn-sidebar-reopen');
  const setCollapsed = (collapsed) => {
    document.body.classList.toggle('sidebar-collapsed', collapsed);
    if (brandTrigger) brandTrigger.setAttribute('aria-expanded', String(!collapsed));
    if (reopenBtn) reopenBtn.hidden = !collapsed;
    window.dispatchEvent(new Event('resize'));
  };

  brandTrigger?.addEventListener('click', () => {
    setCollapsed(!document.body.classList.contains('sidebar-collapsed'));
  });
  reopenBtn?.addEventListener('click', () => setCollapsed(false));
  return { setCollapsed };
}

export function renderEnvSelectorMarkup() {
  const current = getSavedEnv();
  return `<div class="env-dropdown-wrap global-env-wrap">
    <button type="button" class="btn global-env-btn" aria-expanded="false" title="Ubah suasana ruangan">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/>
      </svg>
      <span class="global-env-label">${ENV_PRESETS[current].label}</span>
    </button>
    <div class="env-menu global-env-menu" hidden>
      ${Object.values(ENV_PRESETS).map((p) => `<button class="env-option ${p.id === current ? 'is-active' : ''}" data-env="${p.id}" type="button">${p.label}</button>`).join('')}
    </div>
  </div>`;
}

export function bindGlobalEnvMenus(root = document) {
  const cleanups = [];
  root.querySelectorAll('.global-env-wrap').forEach((wrap) => {
    const btn = wrap.querySelector('.global-env-btn');
    const menu = wrap.querySelector('.global-env-menu');
    const label = wrap.querySelector('.global-env-label');
    if (!btn || !menu) return;

    const onDocClick = () => {
      if (!menu.hidden) {
        menu.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
      }
    };

    const onBtnClick = (e) => {
      e.stopPropagation();
      const open = menu.hidden;
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    };

    btn.addEventListener('click', onBtnClick);
    menu.querySelectorAll('.env-option').forEach((opt) => {
      opt.addEventListener('click', () => {
        const preset = setGlobalEnv(opt.dataset.env);
        menu.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
        menu.querySelectorAll('.env-option').forEach((b) => b.classList.toggle('is-active', b.dataset.env === preset));
        if (label) label.textContent = ENV_PRESETS[preset].label;
      });
    });
    window.addEventListener('click', onDocClick);
    cleanups.push(() => {
      btn.removeEventListener('click', onBtnClick);
      window.removeEventListener('click', onDocClick);
    });
  });
  return () => cleanups.forEach((fn) => fn());
}
