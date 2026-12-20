import { PartMarkers } from './partMarkers.js';
import * as THREE from 'three';
import { assemblies, advanceDrive, separateParts } from './scultaModels.js';

// Isolated controls for studying a component. They never change the trainer circuit.
export class MechanicalInspection {
  constructor(model, stage, spec = assemblies[model.name]) {
    this.model = model;
    this.spec = spec;
    this.bounds = new Map(model.children.map(part => [part, new THREE.Box3().setFromObject(part)]));
    this.stage = stage;
    this.focus = null;
    this.progress = 0;
    this.target = 0;
    this.wire = new THREE.MeshBasicMaterial({ color: 0x74d8fa, wireframe: true });
    this.originals = new Map();
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (mesh.material.name === 'glass') {
        this.glass = mesh.material = mesh.material.clone();
      }
      this.originals.set(mesh, mesh.material);
    });
    this.wheel = model.getObjectByName('wheel');
    this.plate = model.getObjectByName('plate');
    this.panel = document.getElementById('mechanical-panel');
    this.panel.hidden = false;
    this.buttons = this.panel.querySelector('.mechanical-parts');
    this.drive = this.panel.querySelector('.mechanical-drive');
    this.drive.hidden = !this.wheel;
    this.events = new AbortController();
    const options = { signal: this.events.signal };
    for (const [key, name] of [[null, 'Semua'], ...model.children.map(p => [p.name, this.spec.parts[p.name][0]])]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'insp-view-btn';
      if (key) {
        const number = document.createElement('b');
        number.textContent = String(this.buttons.children.length).padStart(2, '0');
        button.append(number);
      }
      button.append(key ? ' ' + name : name);
      button.setAttribute('aria-pressed', String(!key));
      button.addEventListener('click', () => {
        this.focus = key;
        for (const b of this.buttons.children) b.setAttribute('aria-pressed', String(b === button));
        for (const part of model.children) part.visible = !key || part.name === key;
        this.layout();
      }, options);
      this.buttons.appendChild(button);
    }
    if (this.wheel) {
      for (const button of this.drive.querySelectorAll('button')) {
        button.addEventListener('click', () => this.setDrive(button.dataset.drive), options);
      }
      this.setDrive('off');
    }

    this.markers = new PartMarkers(stage, model,
      model.children.map(part => this.spec.parts[part.name][0]),
      i => this.buttons.children[this.focus ? 0 : i + 1].click());
    this.layout();
  }

  setDrive(mode) {
    this.mode = mode;
    for (const b of this.drive.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(mode === b.dataset.drive));
    }
    this.drive.querySelector('p').textContent = {
      off: 'Motor mati. Puli dan poros diam.',
      free: 'Motor hidup. Puli berputar bebas, poros diam.',
      coupled: 'Koil aktif. Puli dan poros berputar bersama.',
    }[mode];
  }

  setOptions({ isExploded, separation, showLabels, isWireframe, lensOpacity }) {
    const target = isExploded ? separation : 0;
    if (target !== this.target && this.focus) this.buttons.firstElementChild.click();
    this.target = target;
    this.showLabels = showLabels;
    if (this.glass) this.glass.opacity = lensOpacity;
    for (const [mesh, original] of this.originals) mesh.material = isWireframe ? this.wire : original;
  }

  setView(view) {
    // A head-on projection would hide the stack. Lay the parts side by
    // side without rotating them, preserving each individual face view.
    const endViews = { z: ['front','back'], y: ['top','bottom'], x: ['left','right'] };
    this.endView = endViews[this.spec.axis].includes(view);
    this.layout();
  }

  layout() {
    const m = this.model;
    // Fit in local coordinates so the inspector zoom slider stays independent.
    separateParts(m, this.progress, this.spec);
    const box = new THREE.Box3();
    const bounds = new THREE.Box3();
    const lateral = this.spec.axis === 'x' ? 'z' : 'x';
    let edge = 0;
    for (const group of m.children) {
      group.position[lateral] = 0;
      if (!group.visible) continue;
      bounds.copy(this.bounds.get(group));
      if (this.endView && !this.focus) {
        const axis = this.spec.axis;
        group.position[axis] = -0.5 * (bounds.min[axis] + bounds.max[axis]) * this.progress;
        group.position[lateral] = (edge - bounds.min[lateral]) * this.progress;
        edge += bounds.max[lateral] - bounds.min[lateral] + 0.32 / this.spec.scale;
      }
      box.union(bounds.translate(group.position));
    }
    if (this.plate) this.plateOffset = this.plate.position.z;
    const size = box.getSize(new THREE.Vector3());
    const aspect = this.stage.clientWidth / Math.max(1, this.stage.clientHeight);
    const span = (this.spec.axis !== 'y' || this.endView) && !this.focus
      ? Math.min(4.55, 3.05 * Math.max(1, aspect)) : 2.68 * Math.max(1, Math.min(1.32, 1 / aspect));
    const scale = Math.min(this.focus ? Infinity : this.spec.scale,
      span / Math.max(size.x, size.y, size.z), 2.68 / size.y);

    m.scale.setScalar(scale);
    box.getCenter(m.position).multiplyScalar(-scale);
  }

  update(dt, camera) {
    if (this.width !== this.stage.clientWidth || this.height !== this.stage.clientHeight) {
      this.width = this.stage.clientWidth;
      this.height = this.stage.clientHeight;
      this.layout();
    }
    if (this.progress !== this.target) {
      this.progress += (this.target - this.progress) * Math.min(1, dt * 10);
      if (Math.abs(this.target - this.progress) < 0.001) this.progress = this.target;
      this.layout();
    }
    if (this.wheel) {
      advanceDrive(this.wheel, this.plate, this.mode === 'off' ? 0 : 360,
        this.mode === 'coupled', dt, this.progress, this.plateOffset);
    }
    this.markers.update(camera, this.showLabels, !this.focus && (this.spec.axis !== 'y' || this.endView));
  }

  dispose() {
    this.events.abort();
    this.panel.hidden = true;
    this.buttons.replaceChildren();
    this.markers.dispose();
    this.wire.dispose();
    this.glass?.dispose();
    this.model.removeFromParent();
  }
}
