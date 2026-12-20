import {modelInsets} from './leaderLabels.js';
import * as THREE from '../../vendor/three.module.min.js';

const preferredSurface = {
  housing:'housing_fins', pinion:'pinion_gear', solenoid:'solenoid_shell', plug:'plug_insulator',
  plate: /^(plate_disc|plate_facing)$/, body: /^(body_cast|body_motor)$/, wheel: /^(wheel_pulley|wheel_ring)$/, coil: /^(coil_yoke|coil_primary)$/,
  fuel:/^fuel_(rail|pump|pipes|pipe[0-3])$/, turbo:'turbo_casing',
  crank:'crank_pulley', pistons:/^pistons_crown/, train:/^train_(cam|rock)/,
  block: 'block_cast', back: 'back_cap', shell: 'shell_tank', casing: 'Volute casing',
  head: /^(head_bezel|head_cast)$/, fitting: 'fitting_hex', motor: 'DC Motor cylinder',
  input: /^input_g[0-9]+$/, output: /^output_g[0-9]+$/,
  pressure: 'pressure_cover', bearing: 'bearing_race', counter: 'counter_gear', hub: 'hub_sleeve',
  master: 'master_body', rotor: /^(rotor_disc|rotor_pulley)$/, pads: 'pads_outerFace', caliper: 'caliper_body',
};

// A small depth map for annotations only. Each pixel stores the frontmost
// part, so a hole, a hidden coil or a nearby casing cannot steal a pointer.
export function surfaceMap(groups, camera, w, h, preferred = null) {
  const depth = new Float32Array(w * h).fill(Infinity);
  const ids = new Uint8Array(w * h);
  const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const mvp = new THREE.Matrix4(), p = new THREE.Vector3();
  const instance = new THREE.Matrix4();
  let scratch = new Float32Array(0);
  groups.forEach((group, i) => group.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    const target = preferredSurface[group.name];
    const priority = target instanceof RegExp ? target.test(mesh.name) : mesh.name === target;
    const { index, attributes: { position } } = mesh.geometry;
    for (let copy=0; copy<(mesh.isInstancedMesh ? mesh.count : 1); copy++) {
      mvp.multiplyMatrices(vp, mesh.matrixWorld);
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(copy, instance);
        mvp.multiply(instance);
      }
      const countNeeded = 3 * position.count;
      if (scratch.length < countNeeded) scratch = new Float32Array(countNeeded);
      const pts = scratch;
      for (let j = 0; j < position.count; j++) {
        p.fromBufferAttribute(position, j).applyMatrix4(mvp);
        pts[3*j] = (1 + p.x) * w / 2;
        pts[3*j+1] = (1 - p.y) * h / 2;
        pts[3*j+2] = p.z;
      }
      const count = index ? index.count : position.count;
      for (let k = 0; k < count; k += 3) {
        const a = 3 * (index ? index.getX(k) : k);
        const b = 3 * (index ? index.getX(k+1) : k+1);
        const c = 3 * (index ? index.getX(k+2) : k+2);
        const x = pts[a], y = pts[a+1], z = pts[a+2];
        const dx = pts[b]-x, dy = pts[b+1]-y, ex = pts[c]-x, ey = pts[c+1]-y;
        const area = dx*ey - dy*ex;
        if (Math.abs(area) < 1e-6 || Math.max(z, pts[b+2], pts[c+2]) > 1) continue;
        const right = Math.min(w-1, x + Math.max(0,dx,ex));
        const bottom = Math.min(h-1, y + Math.max(0,dy,ey));
        const left = Math.max(0, Math.ceil(x + Math.min(0,dx,ex)));
        for (let v = Math.max(0, Math.ceil(y + Math.min(0,dy,ey))); v <= bottom; v++) {
          for (let u = left; u <= right; u++) {
            const s = ((u-x)*ey - (v-y)*ex) / area;
            const t = ((v-y)*dx - (u-x)*dy) / area;
            if (s < 0 || t < 0 || s+t > 1) continue;
            const d = z + s*(pts[b+2]-z) + t*(pts[c+2]-z);
            const at = v*w + u;
            if (d >= -1 && d < depth[at]) {
              depth[at] = d;
              ids[at] = i+1;
              if (preferred) preferred[at] = Number(priority);
            }
          }
        }
      }
    }
  }));
  return ids;
}

// Pack within a rail while preserving spatial order, including after orbiting.
export function pack(items, min, max, gap = 8) {
  let edge = min;
  for (const item of items) {
    item.start = Math.max(edge, item.mid - item.size/2);
    edge = item.start + item.size + gap;
  }
  edge = max;
  for (let i = items.length-1; i >= 0; i--) {
    const item = items[i];
    item.start = Math.min(item.start, edge - item.size);
    edge = item.start - gap;
  }
}

const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);

export class PartMarkers {
  constructor(stage, root, names, onFocus) {
    this.stage = stage;
    this.root = root;
    this.layer = document.createElement('div');
    this.layer.className = 'part-markers';
    this.lines = svg('svg');
    this.layer.append(this.lines);
    stage.append(this.layer);
    this.items = root.children.map((part, i) => {
      const label = document.createElement(onFocus ? 'button' : 'span');
      label.className = 'part-marker';
      const number = document.createElement('b');
      number.textContent = String(i + 1).padStart(2, '0');
      const caption = document.createElement('span');
      caption.textContent = names[i] || part.name;
      label.append(number, caption);
      label.setAttribute('aria-label', caption.textContent);
      if (onFocus) {
        label.type = 'button';
        label.title = 'Fokus pada ' + names[i];
        label.onclick = () => onFocus(i);
      }
      const line = svg('path'), dot = svg('circle'), path = svg('g');
      dot.setAttribute('r', '4');
      path.append(line,dot);
      this.lines.append(path);
      this.layer.append(label);
      return { part, label, line, dot, path, id: i+1 };
    });
  }

  update(camera, enabled, horizontal) {
    this.layer.hidden = !enabled;
    if (!enabled) { this.key = ''; return; }
    const width = this.stage.clientWidth, height = this.stage.clientHeight;
    if (!width || !height) return;
    camera.updateMatrixWorld();
    this.root.updateWorldMatrix(true, true);
    // No rendering readback or repeated layout work while the camera is idle.
    const key = [width,height,horizontal,camera.projectionMatrix.elements,camera.matrixWorld.elements,
      ...this.items.flatMap(({part}) => [part.userData.variant,part.visible && part.matrixWorld.elements])].join('|');
    if (key === this.key) return;
    // Let orbit controls stay responsive while preserving the final, exact pose.
    const now = performance.now();
    if (this.key && now - this.lastSample < 50) return;
    this.lastSample = now;
    this.key = key;
    const step = Math.max(1, Math.ceil(Math.max(width,height)/340));
    const w = Math.ceil(width/step), h = Math.ceil(height/step);
    const preferred = new Uint8Array(w*h);
    const ids = surfaceMap(this.root.children, camera, w, h, preferred);
    for (const item of this.items) {
      item.pixels = [];
      item.primary = [];
      item.x0 = w; item.y0 = h; item.x1 = item.y1 = 0;
    }
    for (let n = 0; n < ids.length; n++) {
      if (!ids[n]) continue;
      const item = this.items[ids[n]-1], x = n%w, y = Math.floor(n/w);
      item.x0 = Math.min(item.x0,x); item.x1 = Math.max(item.x1,x);
      item.y0 = Math.min(item.y0,y); item.y1 = Math.max(item.y1,y);
      item.pixels.push(n);
      if (preferred[n]) item.primary.push(n);
    }
    const visible = this.items.filter(item => {
      const hide = item.pixels.length < 6;
      if (item.primary.length >= 10) {
        item.pixels = item.primary;
        item.x0 = w; item.y0 = h; item.x1 = item.y1 = 0;
        for (const n of item.primary) {
          const x = n%w, y = Math.floor(n/w);
          item.x0 = Math.min(item.x0,x); item.x1 = Math.max(item.x1,x);
          item.y0 = Math.min(item.y0,y); item.y1 = Math.max(item.y1,y);
        }
      }
      item.label.hidden = hide;
      item.path.style.display = hide ? 'none' : '';
      return !hide;
    });
    const inset=modelInsets(this.stage);
    const compact = width < 580 || height < 365;
    if (width > height && visible.length === 1) horizontal = false;
    this.layer.classList.toggle('compact', compact);
    this.layer.classList.toggle('number-only', (width < 420 || height < 255) && visible.length > 2);
    for (const item of visible) {
      item.mid = horizontal ? (item.x0+item.x1)*width/(2*w) : (item.y0+item.y1)*height/(2*h);
    }
    visible.sort((a,b) => a.mid - b.mid);
    const rails = [[], []];
    visible.forEach((item,i) => {
      // On a compact assembled object, put each tag on its closest edge.
      const side = horizontal ? i%2 : Number(item.x0+item.x1 > w);
      rails[rails[side].length > rails[1-side].length ? 1-side : side].push(item);
    });
    rails.forEach((items, side) => {
      // On very narrow stages wrap the longest captions before packing.
      const maxWidth = horizontal ? Math.floor((width-inset.left-20)/Math.max(1,items.length)) - 10 : width * 0.34;
      for (const item of items) item.label.style.maxWidth = maxWidth + 'px';
      for (const item of items) item.size = horizontal ? item.label.offsetWidth : item.label.offsetHeight;
      const padTop = compact ? 32 : 48;
      const padBottom = inset.bottom;
      const first = horizontal ? inset.left+10 : Math.max(64,padTop);
      const end = horizontal ? width-10 : height-padBottom;
      const free = end - first - items.reduce((sum,item) => sum + item.size, 0);
      pack(items, first, end, Math.max(0, Math.min(compact ? 4 : 10, free/Math.max(1,items.length-1))));
      for (const item of items) {
        const { label, line, dot, pixels, id, x0, x1, y0, y1, start } = item;
        const lw = label.offsetWidth, lh = label.offsetHeight;
        const tx = horizontal ? start : side ? width-14-lw : inset.left+14;
        const ty = horizontal ? (side ? height-padBottom-lh : 64) : start;
        label.style.transform = 'translate(' + Math.round(tx) + 'px,' + Math.round(ty) + 'px)';
        const x = tx + lw*(horizontal ? 0.5 : 1-side);
        const y = ty + lh*(horizontal ? 1-side : 0.5);
        // Aim inside the contour towards the facing edge, away from silhouette noise.
        const u = x0 + (x1-x0)*(horizontal ? 0.5 : side ? 0.84 : 0.16);
        const v = y0 + (y1-y0)*(horizontal ? side ? 0.84 : 0.16 : 0.5);
        let best = Infinity, anchor = 0;
        for (const n of pixels) {
          const inset = ids[n-1]===id && ids[n+1]===id && ids[n-w]===id && ids[n+w]===id;
          const score = (n%w-u)**2 + (Math.floor(n/w)-v)**2 + (inset ? 0 : 36);
          if (score < best) { best = score; anchor = n; }
        }
        const ax = anchor%w * width/w, ay = Math.floor(anchor/w)*height/h;
        const dx = ax-x, dy = ay-y;
        const bend = Math.min(Math.abs(dx),Math.abs(dy));
        const bx = horizontal ? x : ax-Math.sign(dx)*bend;
        const by = horizontal ? ay-Math.sign(dy)*bend : y;
        line.setAttribute('d', 'M'+x+' '+y+' L'+bx+' '+by+' L'+ax+' '+ay);
        dot.setAttribute('cx', ax);
        dot.setAttribute('cy', ay);
      }
    });
  }

  dispose() { this.layer.remove(); }
}
