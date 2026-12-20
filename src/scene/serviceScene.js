import {labelRails} from './leaderLabels.js';
// src/scene/serviceScene.js
import * as THREE from 'three';
import { mountStudio } from './studio.js';
import { loadStandardGlb } from './glbLoader.js';
import { buildRigidHoseMesh, createDigitalScale, createRecoveryUnit } from './rigidHose.js';
import { ENV_PRESETS, getSavedEnv } from '../core/environment.js';

const HOSE_COLOR = {
  blue: 0x167fea,
  red: 0xe04439,
  yellow: 0xe9a129,
};

const VALID_TARGETS = {
  blue: ['lp', 'hp'],
  red: ['lp', 'hp'],
  yellow: ['recover', 'pump', 'charge'],
};

const PART_LABELS = {
  rangka_utama: 'Rangka Trainer',
  roda_utama: 'Roda Putar',
  meja_utama: 'Meja Kerja',
  kondensor_utama: 'Kondensor',
  kipas_utama: 'Kipas Kondensor',
  drier_utama: 'Receiver Drier',
  evaporator_utama: 'Evaporator',
  ventilasi_utama: 'Kisi Ventilasi',
  ekspansi_utama: 'Katup Ekspansi (TXV)',
  kompresor_utama: 'Kompresor',
  motor_utama: 'Motor Penggerak',
  sabuk_utama: 'Sabuk Penggerak',
  pelindung_utama: 'Pelindung Sabuk',
  sirkuit_utama: 'Pipa Sirkuit R-134a',
  manifold_utama: 'Manifold Gauge',
  pompa_utama: 'Pompa Vakum',
  tabung_utama: 'Tabung R-134a',
  ac_digital_scale: 'Timbangan Digital',
  ac_recovery_unit: 'Unit Recovery',
};

function getWorldPos(obj, target = new THREE.Vector3()) {
  obj.updateWorldMatrix(true, false);
  return obj.getWorldPosition(target);
}

export async function mountBench(host, state, callbacks = {}) {
  const rawModel = await loadStandardGlb('../../assets/models/trainer_ac.glb');
  if(!host.isConnected)return null;
  const frameCenter=new THREE.Vector3();
  let benchWidth=0;
  const studio = mountStudio(host, (camera, controls) => {
    const fit=benchWidth/(2*camera.aspect*Math.tan(camera.fov*Math.PI/360));
    const d=Math.max(13.25,fit*1.14+1.7);
    controls.target.copy(frameCenter);
    camera.position.set(frameCenter.x+.055*d,frameCenter.y+.153*d,frameCenter.z+d);
  });
  const { scene, camera, controls } = studio;
  controls.enablePan = true;
  controls.minDistance = 2.4;
  controls.maxDistance = 52;
  controls.maxPolarAngle = Math.PI * 0.49;

  // Floor & grid that track global environment preset.
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xd5dee8, roughness: 0.88, metalness: 0.05 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(18, 48), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.01;
  floor.receiveShadow = true;
  scene.add(floor);

  let gridHelper = new THREE.GridHelper(18, 18, 0xb6c4d4, 0xcbd5e1);
  gridHelper.position.y = 0.002;
  scene.add(gridHelper);

  const applyFloorPreset = (presetId) => {
    const p = ENV_PRESETS[presetId] || ENV_PRESETS.kelas_tkr;
    floorMat.color.setHex(p.floor);
    scene.remove(gridHelper);
    gridHelper.geometry?.dispose?.();
    if (Array.isArray(gridHelper.material)) gridHelper.material.forEach((m) => m.dispose());
    else gridHelper.material?.dispose?.();
    gridHelper = new THREE.GridHelper(18, 18, p.gridMain, p.gridSub);
    gridHelper.position.y = 0.002;
    scene.add(gridHelper);
    studio.invalidate();
  };
  applyFloorPreset(getSavedEnv());
  const onEnvChange = (e) => applyFloorPreset(e.detail?.preset || getSavedEnv());
  window.addEventListener('wiroto:env-change', onEnvChange);

  // Load Trainer-AC GLB offline.

  const modelWrap = new THREE.Group();
  modelWrap.name = 'trainer_ac_normalized';
  modelWrap.add(rawModel);
  scene.add(modelWrap);

  // Measure and normalize so trainer rests on y = 0 with total width ~6.5 studio units.
  rawModel.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(rawModel);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const scaleFactor = 6.5 / Math.max(rawSize.x, 0.001);
  rawModel.scale.setScalar(scaleFactor);
  rawModel.position.set(
    -rawCenter.x * scaleFactor,
    -rawBox.min.y * scaleFactor,
    -rawCenter.z * scaleFactor,
  );
  rawModel.updateMatrixWorld(true);

  // Hide static hoses from GLB so interactive rigid hoses represent live connections.
  const staticHoses = rawModel.getObjectByName('selang_utama');
  const staticServiceHose = rawModel.getObjectByName('servis_utama');
  if (staticHoses) staticHoses.visible = false;
  if (staticServiceHose) staticServiceHose.visible = false;

  // Locate animated & key nodes.
  const fanRotor = rawModel.getObjectByName('kipas_rotor');
  const compNode = rawModel.getObjectByName('kompresor_utama');
  const compClutch = rawModel.getObjectByName('kompresor_kopling');
  const compPulley = rawModel.getObjectByName('kompresor_puli');
  const motorPulley = rawModel.getObjectByName('motor_puli');
  const manifoldNode = rawModel.getObjectByName('manifold_utama');
  const needleHigh = rawModel.getObjectByName('manifold_jarum_HIGH');
  const needleLow = rawModel.getObjectByName('manifold_jarum_LOW');
  const tankNode = rawModel.getObjectByName('tabung_utama');
  const pumpNode = rawModel.getObjectByName('pompa_utama');
  const circuitNode = rawModel.getObjectByName('sirkuit_utama');
  const condenserNode = rawModel.getObjectByName('kondensor_utama');
  const evapNode = rawModel.getObjectByName('evaporator_utama');
  const frameNode = rawModel.getObjectByName('rangka_utama');
  const guardNode = rawModel.getObjectByName('pelindung_utama');

  // Stage the three tools side by side. A rear bottle hides the scale LCD
  // behind the recovery unit and makes the inverted fitting hard to pick.
  const equipScale = scaleFactor * .85;
  const pumpBox = new THREE.Box3().setFromObject(pumpNode);
  const pumpCenter = pumpBox.getCenter(new THREE.Vector3());
  const recoveryUnit = createRecoveryUnit(new THREE.Vector3(pumpBox.min.x - equipScale*.23, 0, pumpCenter.z + .08), equipScale*.92);
  scene.add(recoveryUnit.group);
  const recoveryBox = new THREE.Box3().setFromObject(recoveryUnit.group);
  const tankWorldCenter = new THREE.Vector3(recoveryBox.min.x-.27*equipScale,0,pumpCenter.z);
  const base = rawModel.worldToLocal(tankWorldCenter.clone());
  tankNode.position.set(base.x,tankNode.position.y,base.z);
  const tankBasePos = tankNode.position.clone();
  const tankLocalBox = new THREE.Box3().setFromObject(tankNode);
  const tankWorldHeight = tankLocalBox.max.y - tankLocalBox.min.y;
  const scalePlateTopWorld = 0.085 * equipScale;
  const digitalScale = createDigitalScale(new THREE.Vector3(tankWorldCenter.x, 0, tankWorldCenter.z), equipScale);
  scene.add(digitalScale.group);

  // Lift tank by scale plate height so it sits squarely on the scale.
  const tankLocalLift = scalePlateTopWorld / scaleFactor;
  const tankBaseY = tankBasePos.y + tankLocalLift;
  const tankLocalHeight = tankWorldHeight / scaleFactor;
  if (tankNode) tankNode.position.y = tankBaseY;

  const frameBox = new THREE.Box3().setFromObject(frameNode);
  frameBox.union(new THREE.Box3().setFromObject(digitalScale.group));
  frameBox.getCenter(frameCenter);
  benchWidth=frameBox.max.x-frameBox.min.x;

  // Store original materials per mesh for view mode toggling (clone only on demand).
  const origMaterials = new Map();
  const xrayMat = new THREE.MeshStandardMaterial({
    color: 0x7fd8f5,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    roughness: 0.2,
    metalness: 0.1,
  });
  const hotCircuitMat = new THREE.MeshStandardMaterial({ color: 0xe64833, roughness: 0.35, metalness: 0.35 });
  const warmCircuitMat = new THREE.MeshStandardMaterial({ color: 0xe98229, roughness: 0.35, metalness: 0.35 });
  const coldCircuitMat = new THREE.MeshStandardMaterial({ color: 0x2085f5, roughness: 0.35, metalness: 0.35 });
  const neutralCircuitMat = new THREE.MeshStandardMaterial({ color: 0x8ea4b5, roughness: 0.38, metalness: 0.45 });

  rawModel.traverse((o) => {
    if (o.isMesh) origMaterials.set(o, o.material);
  });

  // Collect inspectable top-level parts for Explode + Focus + Labels.
  const partEntries = [];
  const collectPart = (obj) => {
    if (!obj || !PART_LABELS[obj.name]) return;
    const basePos = obj.position.clone();
    const box = new THREE.Box3().setFromObject(obj);
    const center = box.getCenter(new THREE.Vector3());
    partEntries.push({
      id: obj.name,
      label: PART_LABELS[obj.name],
      obj,
      basePos,
      box,
      dir: center.clone().sub(new THREE.Vector3(0, 2.2, 0)).normalize(),
    });
  };
  for (const child of rawModel.children) {
    if (child.name !== 'selang_utama' && child.name !== 'servis_utama') {
      collectPart(child);
    }
  }
  collectPart(digitalScale.group);
  collectPart(recoveryUnit.group);

  // Flow particles along a closed loop connecting compressor -> condenser -> drier -> txv -> evap -> compressor.
  const flowPoints = [];
  const nodePosOr = (node, fallback) => {
    if (!node) return new THREE.Vector3(...fallback);
    const b = new THREE.Box3().setFromObject(node);
    return b.getCenter(new THREE.Vector3());
  };
  const pComp = nodePosOr(compNode, [-0.8, 1.5, 0.3]);
  const pCond = nodePosOr(condenserNode, [-0.2, 4.6, -0.7]);
  const pDrier = nodePosOr(rawModel.getObjectByName('drier_utama'), [1.7, 4.2, -0.5]);
  const pTxv = nodePosOr(rawModel.getObjectByName('ekspansi_utama'), [-0.5, 3.0, -0.1]);
  const pEvap = nodePosOr(evapNode, [0.7, 3.0, 0.1]);
  flowPoints.push(
    pComp.clone().add(new THREE.Vector3(-0.3, 0.3, 0.2)),
    new THREE.Vector3(pCond.x - 0.8, pCond.y, pCond.z + 0.2),
    pCond.clone().add(new THREE.Vector3(0.8, 0.2, 0.2)),
    pDrier.clone().add(new THREE.Vector3(0, 0, 0.2)),
    pTxv.clone().add(new THREE.Vector3(0, 0, 0.2)),
    pEvap.clone().add(new THREE.Vector3(0, 0, 0.35)),
    new THREE.Vector3(pEvap.x + 0.1, pComp.y + 0.6, pComp.z + 0.3),
  );
  const flowCurve = new THREE.CatmullRomCurve3(flowPoints, true, 'centripetal', 0.4);
  const flowGroup = new THREE.Group();
  const flowParticles = [];
  const flowGeo = new THREE.SphereGeometry(0.085, 10, 10);
  const flowMatHot = new THREE.MeshBasicMaterial({ color: 0xff8a3d });
  const flowMatCold = new THREE.MeshBasicMaterial({ color: 0x45d1ff });
  for (let i = 0; i < 12; i += 1) {
    const m = new THREE.Mesh(flowGeo, i < 6 ? flowMatHot : flowMatCold);
    m.visible = false;
    flowGroup.add(m);
    flowParticles.push(m);
  }
  scene.add(flowGroup);

  // Interactive port markers (3 sources on manifold + 5 targets).
  const sourceGroup = new THREE.Group();
  const targetGroup = new THREE.Group();
  const hoseGroup = new THREE.Group();
  scene.add(sourceGroup, targetGroup, hoseGroup);

  // Coordinates in the authors' local GLB frames, in metres. Follow the
  // couplers through inversion and separation instead of guessing from AABBs.
  const local=(node,x,y,z)=>node.localToWorld(new THREE.Vector3(x,y,z));
  const sourceAnchors={};
  const getChargePortPos=()=>local(tankNode,0,.425,.044);
  const getTargetAnchor=id=>{
    if(id==='lp')return local(circuitNode,-.331,-.132,.029);
    if(id==='hp')return local(circuitNode,-.421,-.037,-.115);
    if(id==='recover')return local(recoveryUnit.portMesh,0,.03,0);
    if(id==='pump')return local(pumpNode,-.10,.21,.008);
    return getChargePortPos();
  };
  function updateAnchors(){
    for(const [key,x] of [['blue',-.076],['yellow',0],['red',.076]]){
      sourceAnchors[key]=local(manifoldNode,x,.025,.039);
      sourceMarkers.get(key)?.position.copy(sourceAnchors[key]);
    }
    for(const [key,mesh] of targetMarkers)mesh.position.copy(getTargetAnchor(key));
  }
  const markerMeshes = [];
  const sourceMarkers = new Map();
  const targetMarkers = new Map();

  updateAnchors();
  function makeMarker(color, radius = 0.12) {
    const geo = new THREE.TorusGeometry(radius*.62,.019,8,24);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.2,
    });
    const m = new THREE.Mesh(geo, mat);
    const hit=new THREE.Mesh(new THREE.SphereGeometry(radius,10,8),new THREE.MeshBasicMaterial({visible:false}));
    m.add(hit);
    markerMeshes.push(m);
    return m;
  }

  for (const key of ['blue', 'yellow', 'red']) {
    const m = makeMarker(HOSE_COLOR[key], 0.115);
    m.position.copy(sourceAnchors[key]);
    m.userData = { role: 'source', hoseKey: key };
    sourceGroup.add(m);
    sourceMarkers.set(key, m);
  }

  const targetColors = { lp: 0x167fea, hp: 0xe04439, recover: 0x10b981, pump: 0x64748b, charge: 0xe9a129 };
  for (const id of ['lp', 'hp', 'recover', 'pump', 'charge']) {
    const m = makeMarker(targetColors[id], 0.125);
    m.position.copy(getTargetAnchor(id));
    m.userData = { role: 'target', portId: id };
    targetGroup.add(m);
    targetMarkers.set(id, m);
  }

  // HTML marker overlay for Explode / Focus inspection (zero heavy triangle rasterization).
  const overlay = document.createElement('div');
  overlay.className = 'gl-part-overlay';
  overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2;';
  host.appendChild(overlay);
  const labelButtons = partEntries.map((entry, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = `${idx + 1} · ${entry.label}`;
    btn.style.cssText = 'position:absolute;transform:translate(-50%,-50%);padding:4px 8px;min-height:0;border-radius:999px;border:1px solid #ffffff80;background:#0f2438d9;color:#eef6ff;font:600 11px/1.3 Inter,sans-serif;white-space:nowrap;pointer-events:auto;cursor:pointer;';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = focusedIndex === idx ? -1 : idx;
      focusPart(next);
      callbacks.onFocusChange?.(next);
    });
    overlay.appendChild(btn);
    return btn;
  });

  // State.
  let mode = 'real';
  let explodeAmount = 0; // 0..1
  let focusedIndex = -1;
  let showLabels = false;
  let selectedSource = null;
  let hoseCacheKey = '';
  let time = 0;
  let lastInverted = null;
  const activeHoseMeshes = [];

  function rebuildHoses(bench) {
    for (const old of activeHoseMeshes) {
      hoseGroup.remove(old);
      old.traverse((o) => {
        if (o.isMesh) {
          o.geometry?.dispose?.();
          o.material?.dispose?.();
        }
      });
    }
    activeHoseMeshes.length = 0;
    for (const hoseKey of ['blue', 'red', 'yellow']) {
      const targetPort = bench.ports[hoseKey];
      if (!targetPort) continue;
      const pStart = sourceAnchors[hoseKey];
      const pEnd = getTargetAnchor(targetPort);
      const dirStart = new THREE.Vector3(0,-.12,1).normalize();
      const dirEnd = targetPort==='pump'?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1);
      const { group } = buildRigidHoseMesh({
        pStart,
        dirStart,
        pEnd,
        dirEnd,
        color: HOSE_COLOR[hoseKey],
        radius: 0.034,
        stiffness: .075*scaleFactor,
        clearanceZ:local(frameNode,0,0,{blue:.403,red:.351,yellow:.486}[hoseKey]).z,
        lift: hoseKey === 'yellow' ? 0.22 : 0.14,
      });
      group.userData = { role: 'hose', hoseKey };
      group.traverse((o) => { if (o.isMesh) o.userData = { role: 'hose', hoseKey }; });
      hoseGroup.add(group);
      activeHoseMeshes.push(group);
    }
  }

  function applyVisualMode(nextMode) {
    mode = nextMode;
    for (const [mesh, mat] of origMaterials) mesh.material = mat;
    if (mode === 'xray') {
      const transparentNodes = [compNode, frameNode, guardNode].filter(Boolean);
      for (const n of transparentNodes) {
        n.traverse((m) => { if (m.isMesh) m.material = xrayMat; });
      }
    } else if (mode === 'thermal') {
      const s = state().snapshot();
      const hot = s.rpm > 0 ? hotCircuitMat : neutralCircuitMat;
      const cold = s.rpm > 0 ? coldCircuitMat : neutralCircuitMat;
      condenserNode?.traverse((m) => { if (m.isMesh) m.material = s.rpm > 0 ? warmCircuitMat : origMaterials.get(m); });
      evapNode?.traverse((m) => { if (m.isMesh) m.material = s.rpm > 0 ? cold : origMaterials.get(m); });
      circuitNode?.traverse((m) => { if (m.isMesh) m.material = hot; });
    }
    studio.invalidate();
  }

  function setExplode(percent) {
    explodeAmount = Math.max(0, Math.min(1, Number(percent) / 100));
    studio.invalidate();
  }

  function focusPart(index) {
    focusedIndex = index;
    if (index < 0 || !partEntries[index]) {
      studio.reset();
      return;
    }
    const entry = partEntries[index];
    const b = new THREE.Box3().setFromObject(entry.obj);
    const c = b.getCenter(new THREE.Vector3());
    const sz = b.getSize(new THREE.Vector3());
    const dist = Math.max(2.6, Math.max(sz.x/camera.aspect, sz.y, sz.z/camera.aspect) * 2.4);
    camera.position.set(c.x + dist * 0.45, c.y + dist * 0.4, c.z + dist * 0.9);
    controls.target.copy(c);
    controls.update();
    studio.invalidate();
  }

  function setLabels(visible) {
    showLabels = Boolean(visible);
    overlay.style.display = showLabels ? 'block' : 'none';
    studio.invalidate();
  }

  setLabels(false);

  // Raycast click-vs-drag interaction for rigid hoses & port markers.
  const dom = studio.controls.domElement;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let pointerDown = null;

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    pointerDown = { x: e.clientX, y: e.clientY };
  };

  const onPointerUp = (e) => {
    if (!pointerDown || e.button !== 0) return;
    const dist = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
    pointerDown = null;
    if (dist >= 6) return;

    const rect = dom.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);

    const pickables = [...sourceMarkers.values(), ...targetMarkers.values(), ...activeHoseMeshes];
    const hits = raycaster.intersectObjects(pickables, true);
    if (!hits.length) {
      if (selectedSource) {
        selectedSource = null;
        callbacks.onSelectionChange?.(null);
        studio.invalidate();
      }
      return;
    }

    const obj=hits[0].object;
    const data = obj.userData.role ? obj.userData : obj.parent.userData;
    const bench = state();
    if (data.role === 'source') {
      if (bench.ports[data.hoseKey] && selectedSource !== data.hoseKey) {
        callbacks.onPortConnect?.(data.hoseKey, '');
        selectedSource = null;
      } else {
        selectedSource = selectedSource === data.hoseKey ? null : data.hoseKey;
      }
      callbacks.onSelectionChange?.(selectedSource);
      studio.invalidate();
      return;
    }

    if (data.role === 'target') {
      if (selectedSource && VALID_TARGETS[selectedSource]?.includes(data.portId)) {
        callbacks.onPortConnect?.(selectedSource, data.portId);
        selectedSource = null;
        callbacks.onSelectionChange?.(null);
      } else {
        // Clicking an already occupied target disconnects it directly.
        const occupant = Object.entries(bench.ports).find(([, p]) => p === data.portId)?.[0];
        if (occupant) callbacks.onPortConnect?.(occupant, '');
      }
      studio.invalidate();
      return;
    }

    if (data.role === 'hose' && data.hoseKey) {
      callbacks.onPortConnect?.(data.hoseKey, '');
      studio.invalidate();
    }
  };

  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointerup', onPointerUp);

  // Save initial needle rotations.
  const baseHighRotZ = needleHigh ? needleHigh.rotation.z : 0;
  const baseLowRotZ = needleLow ? needleLow.rotation.z : 0;
  const drawLabels=labelRails(host,overlay,partEntries.map(({obj},i)=>({obj,btn:labelButtons[i]})));

  studio.start((dt, now, dirty) => {
    const bench = state();
    const s = bench.snapshot();
    time += dt;

    // Tank inversion animation/orientation on top of digital scale.
    const inv = Boolean(bench.cylinderInverted);
    if (tankNode && lastInverted !== inv) {
      lastInverted = inv;
      tankNode.rotation.z = inv ? Math.PI : 0;
      const explodeOffset = partEntries.find((e) => e.id === 'tabung_utama')?.dir || new THREE.Vector3();
      const base = inv ? tankBaseY + tankLocalHeight : tankBaseY;
      tankNode.position.y = base + explodeOffset.y * explodeAmount * (0.55 / scaleFactor);
      targetMarkers.get('charge')?.position.copy(getChargePortPos());
      hoseCacheKey = ''; // Force yellow hose rebuild if attached to tank.
    }

    // Explode separation on top-level parts.
    if (explodeAmount > 0 || dirty) {
      for (const entry of partEntries) {
        if (entry.obj === tankNode) {
          const base = inv ? tankBaseY + tankLocalHeight : tankBaseY;
          entry.obj.position.set(
            entry.basePos.x + entry.dir.x * explodeAmount * (0.9 / scaleFactor),
            base + entry.dir.y * explodeAmount * (0.55 / scaleFactor),
            entry.basePos.z + entry.dir.z * explodeAmount * (0.9 / scaleFactor),
          );
        } else if (entry.obj === digitalScale.group || entry.obj === recoveryUnit.group) {
          entry.obj.position.set(
            entry.basePos.x + entry.dir.x * explodeAmount * 0.95,
            entry.basePos.y,
            entry.basePos.z + entry.dir.z * explodeAmount * 0.95,
          );
        } else {
          entry.obj.position.set(
            entry.basePos.x + entry.dir.x * explodeAmount * (0.9 / scaleFactor),
            entry.basePos.y + entry.dir.y * explodeAmount * (0.55 / scaleFactor),
            entry.basePos.z + entry.dir.z * explodeAmount * (0.9 / scaleFactor),
          );
        }
      }
      updateAnchors();
    }

    // Update scale & recovery indicators.
    digitalScale.setGrams(s.supply);
    recoveryUnit.setActive(bench.busy?.key === 'recover');

    // Animate moving parts.
    if (s.fan && fanRotor) fanRotor.rotation.z -= dt * 8.5;
    if (s.driveRpm > 0 && motorPulley) motorPulley.rotation.z -= dt * 7.5;
    if (s.driveRpm > 0 && compPulley) compPulley.rotation.z -= dt * 6.0;
    if (s.rpm > 0 && compClutch) compClutch.rotation.z -= dt * 6.0;

    // Gauge needles sweep clockwise as pressure rises.
    if (needleLow) {
      const lpNorm = bench.connected ? Math.max(-0.08, Math.min(1, s.lp / 140)) : 0;
      needleLow.rotation.z = baseLowRotZ - lpNorm * 3.8;
    }
    if (needleHigh) {
      const hpNorm = bench.connected ? Math.max(0, Math.min(1, s.hp / 380)) : 0;
      needleHigh.rotation.z = baseHighRotZ - hpNorm * 3.8;
    }

    // Rebuild hoses only when connections or tank orientation change.
    const nextHoseKey = `${bench.ports.blue}|${bench.ports.red}|${bench.ports.yellow}|${inv}|${explodeAmount}`;
    if (nextHoseKey !== hoseCacheKey) {
      hoseCacheKey = nextHoseKey;
      rebuildHoses(bench);
    }

    // Pulse valid target markers when a source hose is selected.
    const pulse = 1 + 0.25 * Math.sin(now * 0.008);
    for (const [key, m] of sourceMarkers) {
      const active = selectedSource === key;
      m.scale.setScalar(active ? 1.28 : 1.0);
      m.material.emissiveIntensity = active ? 1.15 : 0.45;
    }
    for (const [id, m] of targetMarkers) {
      const valid = selectedSource && VALID_TARGETS[selectedSource]?.includes(id);
      m.scale.setScalar(valid ? pulse * 1.15 : 1.0);
      m.material.emissiveIntensity = valid ? 1.2 : 0.4;
    }

    // Flow particles.
    flowParticles.forEach((p, idx) => {
      p.visible = mode === 'flow' && s.rpm > 0;
      if (p.visible) {
        const u = (time * 0.24 + idx / flowParticles.length) % 1;
        p.position.copy(flowCurve.getPoint(u));
      }
    });

    // Projected HTML labels.
    if(showLabels)drawLabels(camera,(_,idx)=>idx===focusedIndex);
    return true;
  });

  return {
    reset: () => {
      focusedIndex = -1;
      studio.reset();
    },
    view: applyVisualMode,
    setExplode,
    focusPart,
    setLabels,
    parts: partEntries.map((e) => e.label),
    dispose: () => {
      window.removeEventListener('wiroto:env-change', onEnvChange);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerup', onPointerUp);
      overlay.remove();
      gridHelper.geometry?.dispose?.();
      if (Array.isArray(gridHelper.material)) gridHelper.material.forEach((m) => m.dispose());
      else gridHelper.material?.dispose?.();
      floorMat.dispose();
      xrayMat.dispose();
      hotCircuitMat.dispose();
      warmCircuitMat.dispose();
      coldCircuitMat.dispose();
      neutralCircuitMat.dispose();
      flowGeo.dispose();
      flowMatHot.dispose();
      flowMatCold.dispose();
      studio.dispose();
    },
  };
}
