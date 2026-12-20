import { firingAngles } from '../core/engine.js';
import {labelRails} from './leaderLabels.js';
// src/scene/engineStandScene.js
import * as THREE from 'three';
import { mountStudio } from './studio.js';
import { loadStandardGlb } from './glbLoader.js';
import { ENV_PRESETS, getSavedEnv } from '../core/environment.js';
import { createDistributorRig, createEngineIgnitionHarness } from './distributorRig.js';

const PART_LABELS = {
  rangka_utama: 'Rangka Engine Stand',
  roda_utama: 'Roda Putar',
  mount_utama: 'Engine Mounting',
  mesin_utama: 'Blok Silinder',
  kepala_utama: 'Kepala Silinder',
  udara_utama: 'Saluran & Filter Udara',
  buang_utama: 'Exhaust Manifold',
  pengapian_utama: 'Sistem Pengapian',
  starter_utama: 'Motor Starter',
  penggerak_utama: 'Sabuk & Puli Penggerak',
  kipas_utama: 'Kipas Radiator',
  radiator_utama: 'Radiator',
  selang_utama: 'Selang Pendingin',
  aki_utama: 'Aki 12V',
  tangki_utama: 'Tangki Bahan Bakar',
  panel_utama: 'Panel Instrumen',
  kabel_utama: 'Kabel Kelistrikan',
};

const XRAY_NODES = new Set([
  'mesin_utama',
  'kepala_utama',
  'udara_utama',
  'buang_utama',
  'pengapian_utama',
  'selang_utama',
]);

const CRANK_PIN_OFFSETS = [0, Math.PI, Math.PI, 0]; // 1-3-4-2 inline 4

function wrapAroundLocalCenter(obj) {
  if (!obj) return null;
  if (!obj.geometry?.boundingBox) obj.geometry?.computeBoundingBox?.();
  const bb = obj.geometry?.boundingBox;
  if (!bb) return obj;
  const cy = (bb.min.y + bb.max.y) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;
  if (Math.hypot(cy, cz) < 0.008) return obj;
  const pivot = new THREE.Group();
  pivot.name = obj.name + '_pivot';
  pivot.position.set(obj.position.x, obj.position.y + cy, obj.position.z + cz);
  obj.parent.add(pivot);
  obj.position.set(0, -cy, -cz);
  pivot.add(obj);
  return pivot;
}

export async function engineStandScene(host, getBench, callbacks = {}) {
  const rawModel = await loadStandardGlb('../../assets/models/trainer_bensin.glb?v=2');
  if(!host.isConnected)return null;
  const studio = mountStudio(host, (camera, controls) => {
    camera.position.set(-.58,.34,1).setLength(Math.max(13.5,15.6/camera.aspect)).add(new THREE.Vector3(0,2.54,0));
    controls.target.set(0,2.54,0);
  });
  const { scene, camera, controls } = studio;
  controls.enablePan = true;
  controls.minDistance = 2.0;
  controls.maxDistance = 55;
  controls.maxPolarAngle = Math.PI * 0.49;

  // Floor & grid synced to global environment preset.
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

  // Load Trainer-Bensin GLB offline.

  const modelWrap = new THREE.Group();
  modelWrap.name = 'trainer_bensin_normalized';
  modelWrap.add(rawModel);
  scene.add(modelWrap);

  rawModel.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(rawModel);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const scaleFactor = 6.4 / Math.max(rawSize.x, 0.001);
  rawModel.scale.setScalar(scaleFactor);
  rawModel.position.set(
    -rawCenter.x * scaleFactor,
    -rawBox.min.y * scaleFactor,
    -rawCenter.z * scaleFactor,
  );
  rawModel.updateMatrixWorld(true);

  const blockNode = rawModel.getObjectByName('mesin_utama');
  const headNode = rawModel.getObjectByName('kepala_utama');
  const panelNode = rawModel.getObjectByName('panel_utama');
  const starterNode = rawModel.getObjectByName('starter_utama');
  const ignitionNode = rawModel.getObjectByName('pengapian_utama');

  const fanNode = wrapAroundLocalCenter(rawModel.getObjectByName('kipas_utama'));
  const crankPulley = wrapAroundLocalCenter(rawModel.getObjectByName('penggerak_sumbu_engkol'));
  const altPulley = wrapAroundLocalCenter(rawModel.getObjectByName('penggerak_sumbu_alternator'));
  const pumpPulley = wrapAroundLocalCenter(rawModel.getObjectByName('penggerak_sumbu_pompa'));

  // Save original materials for normal/xray toggle.
  const origMaterials = new Map();
  rawModel.traverse((o) => {
    if (o.isMesh) origMaterials.set(o, o.material);
  });
  const xrayMat = new THREE.MeshStandardMaterial({
    color: 0x8ad8f8,
    transparent: true,
    opacity: 0.075,
    depthWrite: false,
    roughness: 0.25,
    metalness: 0.1,
    side: THREE.FrontSide,
  });

  // Measure block & head in studio world coordinates to embed internal 4-cylinder rig accurately.
  const blockBox = blockNode ? new THREE.Box3().setFromObject(blockNode) : new THREE.Box3(new THREE.Vector3(-1.2, 2.2, -0.8), new THREE.Vector3(1.2, 4.2, 0.8));
  const headBox = headNode ? new THREE.Box3().setFromObject(headNode) : new THREE.Box3(new THREE.Vector3(-1.1, 4.2, -0.7), new THREE.Vector3(1.1, 5.1, 0.7));
  const blockSize = blockBox.getSize(new THREE.Vector3());
  const blockCenter = blockBox.getCenter(new THREE.Vector3());
  const headCenter = headBox.getCenter(new THREE.Vector3());

  // The casting AABB includes the oil filter and flywheel. Register the bore
  // line on the block origin and the crank pulley axis, not these accessories.
  blockNode?.getWorldPosition(blockCenter);
  headCenter.x=blockCenter.x;
  headCenter.z=blockCenter.z;
  blockSize.x=.448*scaleFactor;
  const alongX = true;
  const lineLength = alongX ? blockSize.x : blockSize.z;
  const spacing = lineLength * 0.21;
  const cylRadius = Math.max(0.12, Math.min(spacing * 0.36, (alongX ? blockSize.z : blockSize.x) * 0.22));
  const crankY = blockCenter.y;
  const crankThrow = .039*scaleFactor;
  const strokeWorld = crankThrow * 2;
  const pistonBaseTopY = crankY + crankThrow + .122*scaleFactor + cylRadius*.2;
  const valveRestY = crankY + .192*scaleFactor;
  const valveTravel = .008*scaleFactor;

  const internalGroup = new THREE.Group();
  internalGroup.name = 'xray_4cyl_internal';
  internalGroup.visible = false;
  scene.add(internalGroup);

  const metalDark = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.32 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xdbe5ee, metalness: 0.46, roughness: 0.24 });
  const rodMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.49, roughness: 0.35 });
  const intakeMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x0b4f24, emissiveIntensity: 0.25, metalness: 0.35, roughness: 0.35 });
  const exhaustMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x5c1111, emissiveIntensity: 0.25, metalness: 0.35, roughness: 0.35 });
  const springMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.3 });
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const camMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.65, roughness: 0.3 });
  const flywheelMat = new THREE.MeshStandardMaterial({ color: 0x3f4c5c, metalness: 0.78, roughness: 0.34 });
  const pinionMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.24 });
  const chamberMats = [];
  const flameColor = new THREE.Color(0xff6b1a);
  const flashYellow = new THREE.Color(0xfde047);
  const ownedExtraGeos = [];
  const trackExtraGeo = (g) => { ownedExtraGeos.push(g); return g; };

  // Flywheel Outer Ring Gear Teeth (mounted directly on GLB flywheel perimeter, no extra inner ring)
  const flywheelGroup = new THREE.Group();
  flywheelGroup.name = 'flywheel_ring_gear';
  const fwOuterR = 0.181 * scaleFactor;
  const fwX = blockCenter.x - 0.270 * scaleFactor;
  flywheelGroup.position.set(fwX, crankY, blockCenter.z);
  const fwToothGeo = trackExtraGeo(new THREE.BoxGeometry(0.016 * scaleFactor, 0.0075 * scaleFactor, 0.0068 * scaleFactor));
  for (let i = 0; i < 60; i += 1) {
    const a = (i / 60) * Math.PI * 2;
    const t = new THREE.Mesh(fwToothGeo, steelMat);
    t.position.set(0, Math.cos(a) * (fwOuterR + 0.0028 * scaleFactor), Math.sin(a) * (fwOuterR + 0.0028 * scaleFactor));
    t.rotation.x = a;
    flywheelGroup.add(t);
  }
  scene.add(flywheelGroup);

  // Starter Bendix Drive Shaft + Sliding Pinion Gear (meshing tooth-to-tooth with outer flywheel rim when START)
  const starterPinion = new THREE.Group();
  starterPinion.name = 'starter_pinion_live';
  const starterBarrel = rawModel.getObjectByName('starter_utama_p0') || starterNode;
  const stWorld = new THREE.Vector3(blockCenter.x - 0.242 * scaleFactor, crankY - 0.044 * scaleFactor, blockCenter.z - 0.169 * scaleFactor);
  let sb = null;
  if (starterBarrel) {
    sb = new THREE.Box3().setFromObject(starterBarrel);
    stWorld.set(sb.min.x, (sb.min.y + sb.max.y) * 0.5, (sb.min.z + sb.max.z) * 0.5);
  }
  // Offset pinion shaft outward along -Z inside starter nose so radial center distance = fwOuterR + pinPitch (0.2058 * scale)
  const pinY = stWorld.y;
  const pinZ = stWorld.z - 0.032 * scaleFactor;
  const pinRadius = 0.0175 * scaleFactor;
  const pinBaseX = sb ? sb.min.x - 0.009 * scaleFactor : fwX + 0.019 * scaleFactor;
  const shaftStart = sb ? sb.min.x + 0.012 * scaleFactor : pinBaseX + 0.020 * scaleFactor;
  const shaftEnd = fwX - 0.011 * scaleFactor;
  const starterPinionShaft = new THREE.Mesh(
    trackExtraGeo(new THREE.CylinderGeometry(0.008 * scaleFactor, 0.008 * scaleFactor, Math.abs(shaftStart - shaftEnd), 14)),
    metalDark,
  );
  starterPinionShaft.name = 'starter_pinion_shaft';
  starterPinionShaft.rotation.z = Math.PI / 2;
  starterPinionShaft.position.set((shaftStart + shaftEnd) * 0.5, pinY, pinZ);
  scene.add(starterPinionShaft);

  starterPinion.position.set(pinBaseX, pinY, pinZ);
  const pinHub = new THREE.Mesh(trackExtraGeo(new THREE.CylinderGeometry(pinRadius, pinRadius, 0.016 * scaleFactor, 16)), pinionMat);
  pinHub.rotation.z = Math.PI / 2;
  starterPinion.add(pinHub);
  const pinToothGeo = trackExtraGeo(new THREE.BoxGeometry(0.016 * scaleFactor, 0.006 * scaleFactor, 0.0055 * scaleFactor));
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    const t = new THREE.Mesh(pinToothGeo, metalDark);
    t.position.set(0, Math.cos(a) * (pinRadius + 0.003 * scaleFactor), Math.sin(a) * (pinRadius + 0.003 * scaleFactor));
    t.rotation.x = a;
    starterPinion.add(t);
  }
  scene.add(starterPinion);
  let pinionSlide = 0;

  // Live conventional 3D distributor rig + companion coil & 4 HT leads registered at pengapian_utama
  const distRig = createDistributorRig({ includeCoilAndPlugs: false });
  const distAnchor = new THREE.Vector3(blockCenter.x - 0.14 * scaleFactor, crankY + 0.24 * scaleFactor, blockCenter.z + 0.21 * scaleFactor);
  if (ignitionNode) {
    ignitionNode.getWorldPosition(distAnchor);
  }
  const distScale = 0.88 * scaleFactor;
  distRig.root.scale.setScalar(distScale);
  distRig.root.position.set(distAnchor.x, distAnchor.y - 0.015 * scaleFactor, distAnchor.z + 0.055 * scaleFactor);
  distRig.root.visible = false;
  scene.add(distRig.root);
  const ignHarness = createEngineIgnitionHarness({
    distOrigin: distRig.root.position,
    distScale,
    blockCenter,
    spacing,
    scaleFactor,
  });
  ignHarness.group.visible = false;
  scene.add(ignHarness.group);
  let distCapMode = 'closed';

  // Crankshaft main journal + 4 crankpins + counterweights.
  const crankGroup = new THREE.Group();
  crankGroup.position.set(blockCenter.x, crankY, blockCenter.z);
  internalGroup.add(crankGroup);

  const mainShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(cylRadius * 0.22, cylRadius * 0.22, lineLength * 0.96, 16),
    metalDark,
  );
  mainShaft.rotation.z = Math.PI / 2;
  crankGroup.add(mainShaft);

  // Camshaft rotating at 1/2 crank speed inside cylinder head.
  const camGroup = new THREE.Group();
  camGroup.position.set(headCenter.x, valveRestY + .113 * scaleFactor, headCenter.z);
  internalGroup.add(camGroup);

  const camShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(cylRadius * 0.14, cylRadius * 0.14, lineLength * 0.92, 12),
    camMat,
  );
  camShaft.rotation.z = Math.PI / 2;
  camGroup.add(camShaft);

  const cylRigs = [];
  const upVec = new THREE.Vector3(0, 1, 0);
  const crankWorldPos = new THREE.Vector3();
  const wristWorldPos = new THREE.Vector3();
  const rodDir = new THREE.Vector3();

  for (let i = 0; i < 4; i += 1) {
    const offset = (i - 1.5) * spacing;
    const cx = blockCenter.x + (alongX ? offset : 0);
    const cz = blockCenter.z + (alongX ? 0 : offset);
    const phase = CRANK_PIN_OFFSETS[i];

    // Crankpin + counterweight cheek attached to crankGroup.
    const pinLocalY = Math.cos(phase) * crankThrow;
    const pinLocalZ = Math.sin(phase) * crankThrow;
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(cylRadius * 0.18, cylRadius * 0.18, cylRadius * 0.9, 12),
      steelMat,
    );
    pin.rotation.z = Math.PI / 2;
    pin.position.set(offset, pinLocalY, pinLocalZ);
    crankGroup.add(pin);

    for (const side of [-1,1]) {
      const cheek = new THREE.Mesh(new THREE.CapsuleGeometry(cylRadius*.28, crankThrow, 5, 16), metalDark);
      cheek.position.set(offset + side*cylRadius*.38, pinLocalY*.5, pinLocalZ*.5);
      cheek.rotation.x = phase;
      crankGroup.add(cheek);
    }

    // Adjacent lobes share the X shaft. Each nose points down at peak lift.
    for (const [side, peak, mat] of [[-1,450,intakeMat],[1,270,exhaustMat]]) {
      const profile = [];
      for (let step=0;step<64;step++){
        const a=step*Math.PI/32;
        const lift=Math.abs(a-Math.PI)<Math.PI/4 ? .008*Math.cos(2*a)**2 : 0;
        const radius=(.012+lift)*scaleFactor;
        profile.push(new THREE.Vector2(radius*Math.cos(a),radius*Math.sin(a)));
      }
      const geo=new THREE.ExtrudeGeometry(new THREE.Shape(profile),{depth:.014*scaleFactor,bevelEnabled:false});
      geo.center().translate(.004*scaleFactor,0,0).rotateZ(Math.PI/2).rotateY(Math.PI/2);
      const lobe=new THREE.Mesh(geo,mat);
      lobe.position.x=offset+side*.012*scaleFactor;
      lobe.rotation.x=-(firingAngles[i]+peak)*Math.PI/360;
      camGroup.add(lobe);
    }

    // Piston + 2 compression rings.
    const piston = new THREE.Group();
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(cylRadius * 0.88, cylRadius * 0.88, cylRadius * 0.95, 18), steelMat);
    const ringGeo = new THREE.TorusGeometry(cylRadius * 0.9, cylRadius * 0.045, 6, 20);
    const r1 = new THREE.Mesh(ringGeo, metalDark);
    r1.rotation.x = Math.PI / 2;
    r1.position.y = cylRadius * 0.28;
    const r2 = new THREE.Mesh(ringGeo, metalDark);
    r2.rotation.x = Math.PI / 2;
    r2.position.y = cylRadius * 0.12;
    piston.add(crown, r1, r2);
    piston.position.set(cx, pistonBaseTopY, cz);
    internalGroup.add(piston);

    // Connecting rod (unit height cylinder dynamically stretched/rotated between crankpin & wrist pin).
    const conRod = new THREE.Mesh(new THREE.BoxGeometry(cylRadius * 0.2, 1, cylRadius * 0.22), rodMat);
    internalGroup.add(conRod);

    // Intake & Exhaust valves + springs.
    const buildValve = (mat, zSign) => {
      const grp = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(cylRadius * 0.08, cylRadius * 0.08, scaleFactor * .099, 12), mat);
      stem.position.y = scaleFactor * .0495;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(cylRadius * 0.30, cylRadius * 0.10, cylRadius * 0.12, 14), mat);
      const turns = Array.from({length:85},(_,n)=>{
        const a=n*Math.PI/6;
        return new THREE.Vector3(.007*Math.cos(a),.056*n/84,.007*Math.sin(a)).multiplyScalar(scaleFactor);
      });
      const spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(turns),84,.0013*scaleFactor,6),springMat);
      spring.position.y = .043*scaleFactor;
      grp.userData.spring=spring;
      const follower=new THREE.Mesh(new THREE.CylinderGeometry(.009*scaleFactor,.009*scaleFactor,.004*scaleFactor,20),steelMat);
      follower.position.y=.099*scaleFactor;
      grp.add(stem,head,spring,follower);
      grp.position.set(cx + zSign*.012*scaleFactor,valveRestY,cz);
      internalGroup.add(grp);
      return grp;
    };
    const intakeValve = buildValve(intakeMat, -1);
    const exhaustValve = buildValve(exhaustMat, 1);

    // Spark plug flash sphere at cylinder top.
    const spark = new THREE.Mesh(new THREE.SphereGeometry(cylRadius * 0.26, 12, 12), sparkMat);
    spark.position.set(cx, headBox.min.y + 0.06, cz);
    spark.visible = false;
    internalGroup.add(spark);

    // Combustion chamber gas/flame cylinder (X-Ray visual: intake mist -> compression -> orange flame or cold unburned mist)
    const chamberMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, depthWrite: false, opacity: 0 });
    chamberMats.push(chamberMat);
    const chamber = new THREE.Mesh(trackExtraGeo(new THREE.CylinderGeometry(cylRadius * 0.84, cylRadius * 0.84, 1, 18)), chamberMat);
    chamber.position.set(cx, valveRestY - 0.06 * scaleFactor, cz);
    internalGroup.add(chamber);

    cylRigs.push({
      cx,
      cz,
      offset,
      phase,
      piston,
      conRod,
      intakeValve,
      exhaustValve,
      spark,
      chamber,
      chamberMat,
    });
  }

  // Live 3D instrument panel screen mounted on panel_utama outer face.
  const panelCvs = document.createElement('canvas');
  panelCvs.width = 256;
  panelCvs.height = 128;
  const panelCtx = panelCvs.getContext('2d');
  const panelTex = new THREE.CanvasTexture(panelCvs);
  panelTex.colorSpace = THREE.SRGBColorSpace;
  const panelScreenMat = new THREE.MeshBasicMaterial({ map: panelTex });
  if(panelNode){
    // Mount the display on two posts above the sloping instrument cluster.
    // Its frame, feet and LCD share the GLB node even in exploded view.
    const housing=new THREE.Group();
    housing.position.set(.062,.244,0);
    housing.rotation.z=-.32;
    panelNode.add(housing);
    const shell=new THREE.Mesh(new THREE.BoxGeometry(.038,.164,.32),
      new THREE.MeshStandardMaterial({color:0x142741,roughness:.48}));
    housing.add(shell);
    for(const side of [-1,1]){
      const post=new THREE.Mesh(new THREE.CylinderGeometry(.011,.017,.063,16),metalDark);
      post.position.set(.013,-.106,side*.12);
      housing.add(post);
    }
    const panelScreen=new THREE.Mesh(new THREE.PlaneGeometry(.296,.143),panelScreenMat);
    panelScreen.position.x=-.0195;
    panelScreen.rotation.y=-Math.PI/2;
    housing.add(panelScreen);
  }
  let lastPanelKey = '';
  function drawPanel(s) {
    const key = `${Math.round(s.rpm / 25)}|${s.lamps.battery}|${s.lamps.oil}|${s.lamps.checkEngine}|${s.lamps.overheat}`;
    if (key === lastPanelKey) return;
    lastPanelKey = key;
    panelCtx.fillStyle = '#0f172a';
    panelCtx.fillRect(0, 0, 256, 128);
    panelCtx.strokeStyle = '#334155';
    panelCtx.lineWidth = 4;
    panelCtx.strokeRect(2, 2, 252, 124);
    panelCtx.fillStyle = '#e2e8f0';
    panelCtx.font = 'bold 26px monospace';
    panelCtx.fillText(`${Math.round(s.rpm).toLocaleString('id-ID')} RPM`, 16, 38);
    // Bar RPM
    panelCtx.fillStyle = '#1e293b';
    panelCtx.fillRect(16, 48, 224, 18);
    panelCtx.fillStyle = s.rpm > 3500 ? '#f97316' : '#38bdf8';
    panelCtx.fillRect(16, 48, Math.round(224 * Math.min(1, s.rpm / 4500)), 18);
    // 4 indicator lamps
    const lamps = [
      ['AKI', s.lamps.battery, '#ef4444'],
      ['OLI', s.lamps.oil, '#ef4444'],
      ['MIL', s.lamps.checkEngine, '#f59e0b'],
      ['TEMP', s.lamps.overheat, '#ef4444'],
    ];
    lamps.forEach(([txt, on, col], i) => {
      const x = 16 + i * 57;
      panelCtx.fillStyle = on ? col : '#1e293b';
      panelCtx.fillRect(x, 82, 50, 30);
      panelCtx.fillStyle = on ? '#ffffff' : '#b6c5d9';
      panelCtx.font = 'bold 13px sans-serif';
      panelCtx.textAlign = 'center';
      panelCtx.fillText(txt, x + 25, 102);
      panelCtx.textAlign = 'left';
    });
    panelTex.needsUpdate = true;
  }

  // Collect 17 top-level inspectable parts for Exploded view + Focus + HTML markers.
  const partEntries = [];
  for (const child of rawModel.children) {
    if (!PART_LABELS[child.name]) continue;
    const basePos = child.position.clone();
    const box = new THREE.Box3().setFromObject(child);
    const center = box.getCenter(new THREE.Vector3());
    partEntries.push({
      id: child.name,
      label: PART_LABELS[child.name],
      obj: child,
      basePos,
      dir: center.clone().sub(new THREE.Vector3(0, 2.2, 0)).normalize(),
    });
  }

  // Lightweight HTML overlay markers (font 11px, crisp contrast, zero triangle rasterizer stall).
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

  let mode = 'normal';
  let explodeAmount = 0;
  let focusedIndex = -1;
  let showLabels = false;
  const drawLabels=labelRails(host,overlay,partEntries.map(({obj},i)=>({obj,btn:labelButtons[i]})));

  function applyMode(nextMode) {
    mode = nextMode;
    for (const [mesh, mat] of origMaterials) mesh.material = mat;
    if (mode === 'xray') {
      internalGroup.visible = true;
      for (const name of XRAY_NODES) {
        const node = rawModel.getObjectByName(name);
        node?.traverse((m) => { if (m.isMesh) m.material = xrayMat; });
      }
    } else {
      internalGroup.visible = false;
    }
    syncDistributorVisibility();
    studio.invalidate();
  }

  function syncDistributorVisibility() {
    const showLive = explodeAmount === 0 && distCapMode !== 'closed';
    distRig.root.visible = showLive || focusedIndex === -2;
    ignHarness.group.visible = distRig.root.visible;
    if (ignitionNode) ignitionNode.visible = !distRig.root.visible;
  }

  function setDistributorCap(nextCap) {
    distCapMode = nextCap;
    distRig.setCapMode(nextCap);
    syncDistributorVisibility();
    studio.invalidate();
  }

  function focusSubsystem(name) {
    if (name === 'all') {
      focusedIndex = -1;
      syncDistributorVisibility();
      studio.reset();
      return;
    }
    if (name === 'distributor') {
      focusedIndex = -2;
      distRig.root.visible = true;
      ignHarness.group.visible = true;
      if (ignitionNode) ignitionNode.visible = false;
      const c = new THREE.Vector3();
      distRig.root.getWorldPosition(c);
      c.y += 0.08 * scaleFactor;
      const d = Math.max(2.3, 0.84 * scaleFactor);
      camera.position.set(c.x + d * 0.72, c.y + d * 0.56, c.z + d * 0.86);
      controls.target.copy(c);
      controls.update();
      studio.invalidate();
      return;
    }
    if (name === 'starter') {
      const c = starterPinion.position.clone();
      const d = Math.max(2.4, 0.9 * scaleFactor);
      camera.position.set(c.x - d * 0.65, c.y + d * 0.35, c.z - d * 0.85);
      controls.target.copy(c);
      controls.update();
      studio.invalidate();
      return;
    }
    if (name === 'alternator' && altPulley) {
      const c = new THREE.Vector3();
      altPulley.getWorldPosition(c);
      const d = Math.max(2.4, 0.9 * scaleFactor);
      camera.position.set(c.x + d * 0.9, c.y + d * 0.3, c.z + d * 0.75);
      controls.target.copy(c);
      controls.update();
      studio.invalidate();
      return;
    }
    if (name === 'combustion') {
      applyMode('xray');
      const c = new THREE.Vector3(blockCenter.x, crankY + 0.14 * scaleFactor, blockCenter.z);
      const d = Math.max(3.6, 1.35 * scaleFactor);
      camera.position.set(c.x - d * 0.18, c.y + d * 0.28, c.z + d * 1.0);
      controls.target.copy(c);
      controls.update();
      studio.invalidate();
    }
  }

  function setExplode(percent) {
    explodeAmount = Math.max(0, Math.min(1, Number(percent) / 100));
    if (explodeAmount > 0 && mode === 'xray') {
      internalGroup.visible = false;
    } else if (explodeAmount === 0 && mode === 'xray') {
      internalGroup.visible = true;
    }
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
    const dist = Math.max(2.2, Math.max(sz.x/camera.aspect, sz.y, sz.z/camera.aspect) * 2.5);
    camera.position.set(c.x + dist * 0.45, c.y + dist * 0.35, c.z + dist * 0.9);
    if(entry.obj===panelNode)camera.position.set(c.x-dist,c.y+.12*dist,c.z);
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

  studio.start((dt, now, dirty) => {
    const bench = getBench();
    const s = bench.sample();

    // Explode displacement (disables vibration while exploded so basePos stays clean).
    if (explodeAmount > 0 || dirty) {
      for (const entry of partEntries) {
        entry.obj.position.set(
          entry.basePos.x + entry.dir.x * explodeAmount * (0.95 / scaleFactor),
          entry.basePos.y + entry.dir.y * explodeAmount * (0.55 / scaleFactor),
          entry.basePos.z + entry.dir.z * explodeAmount * (0.95 / scaleFactor),
        );
      }
      flywheelGroup.visible = explodeAmount === 0;
      starterPinion.visible = explodeAmount === 0;
      starterPinionShaft.visible = explodeAmount === 0;
      syncDistributorVisibility();
    }



    // Subtle idle vibration on engine block when running & assembled.
    if (explodeAmount === 0 && s.running && blockNode) {
      const base = partEntries.find((e) => e.obj === blockNode)?.basePos;
      if (base) {
        const amp = 0.0025 / scaleFactor;
        blockNode.position.x = base.x + Math.sin(now * 0.065) * amp;
      }
    }

    // Spin pulleys, flywheel, starter pinion & radiator fan (fan stops on cooling fault).
    const spin = dt * (s.rpm / 60) * bench.speed * Math.PI * 2;
    const crankRadGlobal = (s.crankDeg * Math.PI) / 180;
    if (crankPulley) crankPulley.rotation.x = crankRadGlobal;
    flywheelGroup.rotation.x = crankRadGlobal;
    const slideTarget = s.pinionEngaged ? 1 : 0;
    pinionSlide += (slideTarget - pinionSlide) * Math.min(1, dt * 12);
    starterPinion.position.x = pinBaseX + pinionSlide * (fwX - pinBaseX);
    if (s.pinionEngaged) starterPinion.rotation.x -= Math.max(spin, dt * 4) * 3.8;
    if (spin > 0) {
      if (altPulley) altPulley.rotation.x += spin * 1.4;
      if (pumpPulley) pumpPulley.rotation.x += spin * 1.1;
      if (s.fanRunning && fanNode) fanNode.rotation.x += spin * 1.25;
    }
    if (distRig.root.visible) {
      distRig.update(s, dt);
      ignHarness.update(distCapMode, s.cylinders.map((c) => c.plugConnected));
    }

    // Update internal X-Ray 4-cylinder kinematics.
    if (internalGroup.visible) {
      const crankRad = (s.crankDeg * Math.PI) / 180;
      const camRad = (s.camDeg * Math.PI) / 180;
      crankGroup.rotation.x = crankRad;
      camGroup.rotation.x = camRad;

      cylRigs.forEach((rig, i) => {
        const cyl = s.cylinders[i];
        const dropWorld = (cyl.drop / bench.stroke) * strokeWorld;
        const pistonY = pistonBaseTopY - dropWorld;
        rig.piston.position.y = pistonY;

        // Compute exact crankpin position in world space after crank rotation.
        const pinAngle = crankRad + rig.phase;
        crankWorldPos.set(
          rig.cx,
          crankY + Math.cos(pinAngle) * crankThrow,
          rig.cz + Math.sin(pinAngle) * crankThrow,
        );
        wristWorldPos.set(rig.cx, pistonY - cylRadius * 0.2, rig.cz);
        rodDir.subVectors(wristWorldPos, crankWorldPos);
        const len = Math.max(0.05, rodDir.length());
        rig.conRod.position.copy(crankWorldPos).addScaledVector(rodDir, 0.5);
        rig.conRod.scale.set(1, len, 1);
        rig.conRod.quaternion.setFromUnitVectors(upVec, rodDir.normalize());

        // Move intake & exhaust valves downward into combustion chamber.
        for(const [valve,lift] of [[rig.intakeValve,cyl.intake],[rig.exhaustValve,cyl.exhaust]]) {
          const displacement=lift/8*valveTravel;
          valve.position.y=valveRestY-displacement;
          const spring=valve.userData.spring;
          spring.position.y=.043*scaleFactor+displacement;
          spring.scale.y=1-lift/56;
        }
        rig.spark.visible = cyl.spark;

        // Combustion chamber mist / orange flame visualization
        const roofY = valveRestY - 0.014 * scaleFactor;
        const crownY = pistonY + cylRadius * 0.48;
        const h = Math.max(0.015, roofY - crownY);
        rig.chamber.position.y = crownY + h * 0.5;
        rig.chamber.scale.set(1, h, 1);
        if (cyl.phase === 'Hisap') {
          rig.chamberMat.color.setHex(0x38bdf8);
          rig.chamberMat.opacity = 0.36;
        } else if (cyl.phase === 'Kompresi') {
          rig.chamberMat.color.setHex(0x0284c7);
          rig.chamberMat.opacity = 0.54;
        } else if (cyl.phase === 'Usaha') {
          if (cyl.combusting) {
            const fade = Math.max(0, Math.min(1, 1 - cyl.angle / 145));
            rig.chamberMat.color.copy(flameColor).lerp(flashYellow, Math.max(0, 1 - cyl.angle / 32) * 0.65);
            rig.chamberMat.opacity = 0.32 + fade * 0.58;
          } else {
            rig.chamberMat.color.setHex(0x64748b);
            rig.chamberMat.opacity = 0.34;
          }
        } else {
          rig.chamberMat.color.setHex(cyl.plugConnected ? 0x94a3b8 : 0x475569);
          rig.chamberMat.opacity = 0.24;
        }
      });
    }

    drawPanel(s);

    if(showLabels)drawLabels(camera,(_,idx)=>idx===focusedIndex);
    return true;
  });

  return {
    reset: () => {
      focusedIndex = -1;
      studio.reset();
    },
    view: applyMode,
    setExplode,
    focusPart,
    focusSubsystem,
    setDistributorCap,
    setLabels,
    parts: partEntries.map((e) => e.label),
    dispose: () => {
      window.removeEventListener('wiroto:env-change', onEnvChange);
      overlay.remove();
      distRig.dispose();
      ignHarness.dispose();
      for (const g of ownedExtraGeos) g.dispose?.();
      for (const m of chamberMats) m.dispose?.();
      flywheelMat.dispose();
      pinionMat.dispose();
      gridHelper.geometry?.dispose?.();
      if (Array.isArray(gridHelper.material)) gridHelper.material.forEach((m) => m.dispose());
      else gridHelper.material?.dispose?.();
      floorMat.dispose();
      xrayMat.dispose();
      metalDark.dispose();
      steelMat.dispose();
      rodMat.dispose();
      intakeMat.dispose();
      exhaustMat.dispose();
      springMat.dispose();
      sparkMat.dispose();
      camMat.dispose();
      panelScreenMat.dispose();
      panelTex.dispose();
      studio.dispose();
    },
  };
}
