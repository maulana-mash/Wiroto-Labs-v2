// src/scene/engineElectrical3dScene.js
// Unified 2-level 3D scene for EN02 (Starter), EN03 (Charging), and EN04 (Ignition & Distributor).
// Keeps src/scene/electricalScene.js exports untouched and maintains 1 active WebGL context.
import * as THREE from 'three';
import { mountStudio, mm } from './studio.js';
import { loadStandardGlb } from './glbLoader.js';
import { assemblies, loadAssembly, separateParts } from './scultaModels.js';
import { PartMarkers } from './partMarkers.js';
import { ENV_PRESETS, getSavedEnv } from '../core/environment.js';
import { firingAngles, pistonOffsetMm } from '../core/engine.js';
import { electricalAssets, electricalRig } from './electricalScene.js';
import { createDistributorRig, createEngineIgnitionHarness } from './distributorRig.js';

const CRANK_PIN_OFFSETS = [0, Math.PI, Math.PI, 0];
const XRAY_NODES = new Set(['mesin_utama', 'kepala_utama', 'udara_utama', 'buang_utama', 'selang_utama']);

function wrapAroundLocalCenter(obj) {
  if (!obj) return null;
  if (!obj.geometry?.boundingBox) obj.geometry?.computeBoundingBox?.();
  const bb = obj.geometry?.boundingBox;
  if (!bb) return obj;
  const cy = (bb.min.y + bb.max.y) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;
  if (Math.hypot(cy, cz) < 0.008) return obj;
  const pivot = new THREE.Group();
  pivot.name = `${obj.name}_pivot`;
  pivot.position.set(obj.position.x, obj.position.y + cy, obj.position.z + cz);
  obj.parent.add(pivot);
  obj.position.set(0, -cy, -cz);
  pivot.add(obj);
  return pivot;
}

function wireColorFor(a, b) {
  const txt = `${a} ${b}`;
  if (/Massa|Aki −/i.test(txt)) return 0x1e293b;
  if (/ST|50|Pemicu|Regulator/i.test(txt)) return 0xd97706;
  return 0xdc2626;
}

function buildWireRoutes(jobId, pts) {
  const { akiPos, akiNeg, starterSolB, starterSol50, starterMot, altBPlus, altIg, panelKey, panelBack, fuseBox, fuseF1In, fuseF1Out, coilPos, coilNeg, distTerm, blockGndFront, blockGndRear } = pts;
  if (jobId === 'starter') {
    return [
      // 0: Aki + -> B (Solenoid) — routed cleanly UNDER flywheel & rear mount along lower frame rail
      {
        radius: 0.028,
        points: [
          akiPos.clone(),
          new THREE.Vector3(akiPos.x + 0.04, 2.24, 0.14),
          new THREE.Vector3(-2.12, 1.94, -0.98),
          new THREE.Vector3(-0.46, 1.96, -1.24),
          new THREE.Vector3(-0.20, 2.52, -1.12),
          starterSolB.clone(),
        ],
      },
      // 1: Aki + -> Kunci (rear of panel)
      {
        radius: 0.022,
        points: [
          akiPos.clone(),
          new THREE.Vector3(akiPos.x - 0.04, 3.18, 0.42),
          panelKey.clone(),
        ],
      },
      // 2: ST -> 50 (Solenoid) — routed along upper-rear outer rail, completely clear of flywheel & mount
      {
        radius: 0.020,
        points: [
          panelBack.clone(),
          new THREE.Vector3(-2.18, 3.58, -1.28),
          new THREE.Vector3(-0.56, 3.52, -1.32),
          new THREE.Vector3(-0.22, 3.22, -1.06),
          starterSol50.clone(),
        ],
      },
      // 3: M -> Motor + (short heavy strap from solenoid lower stud into starter motor housing)
      {
        radius: 0.026,
        points: [
          starterSol50.clone().add(new THREE.Vector3(0.01, -0.05, 0.04)),
          starterMot.clone().add(new THREE.Vector3(0.06, 0.04, -0.08)),
          starterMot.clone(),
        ],
      },
      // 4: Massa -> Aki - (routed around FRONT-LOWER side of flywheel, zero flywheel intersection)
      {
        radius: 0.028,
        points: [
          blockGndFront.clone(),
          new THREE.Vector3(-1.26, 2.04, 1.06),
          new THREE.Vector3(-1.58, 2.28, 0.96),
          akiNeg.clone(),
        ],
      },
    ];
  }
  if (jobId === 'charging') {
    const fuseIn = fuseBox.clone().add(new THREE.Vector3(0.14, 0.02, 0));
    const fuseOut = fuseBox.clone().add(new THREE.Vector3(-0.14, 0.02, 0));
    return [
      // 0: Aki + -> Kunci (clean upward run to panel back)
      {
        radius: 0.024,
        points: [
          akiPos.clone(),
          new THREE.Vector3(akiPos.x - 0.04, 3.18, 0.42),
          panelKey.clone(),
        ],
      },
      // 1: IG -> Regulator (routed neatly down along front blue frame rail, BELOW exhaust manifold!)
      {
        radius: 0.022,
        points: [
          panelKey.clone().add(new THREE.Vector3(0.12, -0.08, 0.35)),
          new THREE.Vector3(-2.15, 2.86, 1.44),
          new THREE.Vector3(-0.65, 2.66, 1.54),
          new THREE.Vector3(0.65, 2.68, 1.48),
          new THREE.Vector3(0.98, 2.98, 1.24),
          altIg.clone(),
        ],
      },
      // 2: B+ -> Fusible link (alternator rear B+ -> along front blue frame rail -> fuse box)
      {
        radius: 0.030,
        points: [
          altBPlus.clone(),
          new THREE.Vector3(1.02, 2.86, 1.32),
          new THREE.Vector3(0.55, 2.60, 1.60),
          new THREE.Vector3(-0.75, 2.60, 1.62),
          new THREE.Vector3(-1.55, 2.66, 1.58),
          fuseIn,
        ],
      },
      // 3: Sekring -> Aki + (short clean loop from fuse box to red battery + post)
      {
        radius: 0.030,
        points: [
          fuseOut,
          new THREE.Vector3(-2.36, 2.74, 1.18),
          new THREE.Vector3(-2.54, 2.78, 0.78),
          akiPos.clone(),
        ],
      },
      // 4: Massa -> Aki - (routed around front-lower side of flywheel, clear of flywheel & mount)
      {
        radius: 0.028,
        points: [
          blockGndFront.clone(),
          new THREE.Vector3(-1.26, 2.04, 1.06),
          new THREE.Vector3(-1.58, 2.28, 0.96),
          akiNeg.clone(),
        ],
      },
    ];
  }
  // ignition (EN04)
  return [
    // 0: Aki + -> Kunci
    {
      radius: 0.022,
      points: [
        akiPos.clone(),
        new THREE.Vector3(akiPos.x - 0.04, 3.18, 0.42),
        panelKey.clone(),
      ],
    },
    // 1: IG -> Masuk F1
    {
      radius: 0.022,
      points: [
        panelKey.clone().add(new THREE.Vector3(0.10, -0.02, 0.22)),
        fuseF1In.clone(),
      ],
    },
    // 2: Keluar F1 -> Koil +
    {
      radius: 0.024,
      points: [
        fuseF1Out.clone(),
        new THREE.Vector3((fuseF1Out.x + coilPos.x) * 0.5, Math.max(fuseF1Out.y, coilPos.y) + 0.16, Math.max(fuseF1Out.z, coilPos.z) + 0.18),
        coilPos.clone(),
      ],
    },
    // 3: Koil - -> Pemicu (Distributor side terminal)
    {
      radius: 0.022,
      points: [
        coilNeg.clone(),
        new THREE.Vector3((coilNeg.x + distTerm.x) * 0.5, Math.max(coilNeg.y, distTerm.y) + 0.08, Math.max(coilNeg.z, distTerm.z) + 0.12),
        distTerm.clone(),
      ],
    },
    // 4: Massa -> Aki - (routed around front-lower side of flywheel, clear of flywheel & mount)
    {
      radius: 0.028,
      points: [
        blockGndFront.clone(),
        new THREE.Vector3(-1.26, 2.04, 1.06),
        new THREE.Vector3(-1.58, 2.28, 0.96),
        akiNeg.clone(),
      ],
    },
  ];
}

export async function engineElectrical3dScene(host, trainer, options, callbacks = {}) {
  const jobId = trainer.job.id;
  const rawEngine = await loadStandardGlb('../../assets/models/trainer_bensin.glb?v=2');
  if (!host.isConnected) return null;

  let detailSculta = null;
  let detailRig = null;
  let detailDistRig = null;
  let detailParts = [];
  if (jobId === 'ignition') {
    detailDistRig = createDistributorRig({ includeCoilAndPlugs: true });
    detailDistRig.root.scale.setScalar(8.4);
    detailDistRig.root.position.set(0, -0.05, 0);
    detailParts = detailDistRig.getParts();
  } else {
    try {
      detailSculta = await loadAssembly(electricalAssets[jobId]);
      detailRig = electricalRig(detailSculta);
      detailParts = Object.values(assemblies[detailSculta.name].parts).map((p) => p[0]);
      detailSculta.scale.setScalar(mm(1));
    } catch (err) {
      console.warn('Model Sculta detail tidak tersedia:', err);
    }
  }
  if (!host.isConnected) {
    detailDistRig?.dispose();
    return null;
  }

  const ownedGeos = [];
  const ownedMats = [];
  const trackGeo = (g) => { ownedGeos.push(g); return g; };
  const trackMat = (m) => { ownedMats.push(m); return m; };

  // Dynamic anchors filled after engine normalization
  const camAnchors = {
    engineTarget: new THREE.Vector3(0, 2.5, 0),
    enginePos: new THREE.Vector3(-6.2, 4.4, 8.6),
  };

  const studio = mountStudio(host, (camera, controls) => {
    controls.enablePan = true;
    if (options.viewMode === 'detail') {
      controls.minDistance = 1.25;
      controls.maxDistance = 24;
      if (jobId === 'ignition') {
        controls.target.set(-0.18, 0.58, 0.35);
        camera.position.set(1.85, 2.75, Math.max(8.2, 8.6 / camera.aspect));
      } else {
        const starter = jobId === 'starter';
        const sel = detailSculta?.children[options.focus];
        let d = Math.max(starter ? 4.35 : 3.9, (starter ? 6.4 : 4.8) / camera.aspect);
        controls.target.set(0, starter ? 0.16 : 0, 0);
        if (sel) {
          detailSculta.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(sel, true);
          const ext = box.getSize(new THREE.Vector3());
          box.getCenter(controls.target);
          d = Math.max(1.9, 2.4 * Math.max(ext.x / camera.aspect, ext.y, ext.z / camera.aspect));
        }
        camera.position.set(starter ? -1.65 : -0.85, 0.42, 1).setLength(d).add(controls.target);
      }
      return;
    }

    controls.minDistance = 1.8;
    controls.maxDistance = 42;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.copy(camAnchors.engineTarget);
    const scaleDist = Math.max(1.0, 1.32 / Math.max(0.5, camera.aspect));
    camera.position.copy(camAnchors.enginePos).sub(camAnchors.engineTarget).multiplyScalar(scaleDist).add(camAnchors.engineTarget);
  });

  const { scene, camera, controls } = studio;
  const fillLight = new THREE.DirectionalLight(0xe1efff, 1.35);
  fillLight.position.set(-5, 3, 5);
  scene.add(fillLight);

  // Environment floor & grid
  const floorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd5dee8, roughness: 0.88, metalness: 0.05 }));
  const floor = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(18, 48)), floorMat);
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

  // -------- LEVEL 1: ENGINE CONTEXT GROUP --------
  const engineGroup = new THREE.Group();
  engineGroup.name = 'electrical_engine_context';
  scene.add(engineGroup);
  engineGroup.add(rawEngine);

  rawEngine.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(rawEngine);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const scaleFactor = 6.4 / Math.max(rawSize.x, 0.001);
  rawEngine.scale.setScalar(scaleFactor);
  rawEngine.position.set(
    -rawCenter.x * scaleFactor,
    -rawBox.min.y * scaleFactor,
    -rawCenter.z * scaleFactor,
  );
  rawEngine.updateMatrixWorld(true);

  const blockNode = rawEngine.getObjectByName('mesin_utama');
  const starterNode = rawEngine.getObjectByName('starter_utama');
  const ignitionNode = rawEngine.getObjectByName('pengapian_utama');
  const batteryNode = rawEngine.getObjectByName('aki_utama');
  const panelNode = rawEngine.getObjectByName('panel_utama');
  const kabelNode = rawEngine.getObjectByName('kabel_utama');
  // Hide static GLB cables in EN02–EN04 so interactive 3D harness cables never double-up or clash
  if (kabelNode) kabelNode.visible = false;

  const fanNode = wrapAroundLocalCenter(rawEngine.getObjectByName('kipas_utama'));
  const crankPulley = wrapAroundLocalCenter(rawEngine.getObjectByName('penggerak_sumbu_engkol'));
  const altPulley = wrapAroundLocalCenter(rawEngine.getObjectByName('penggerak_sumbu_alternator'));
  const pumpPulley = wrapAroundLocalCenter(rawEngine.getObjectByName('penggerak_sumbu_pompa'));

  const origMats = new Map();
  rawEngine.traverse((o) => { if (o.isMesh) origMats.set(o, o.material); });
  const xrayMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x8ad8f8,
    transparent: true,
    opacity: 0.085,
    depthWrite: false,
    roughness: 0.25,
  }));

  const posOf = (node, fb) => {
    const v = fb.clone();
    if (node) node.getWorldPosition(v);
    return v;
  };
  const centerOf = (node, fb) => {
    if (!node) return fb.clone();
    const b = new THREE.Box3().setFromObject(node);
    return b.isEmpty() ? fb.clone() : b.getCenter(new THREE.Vector3());
  };
  const blockCenter = posOf(blockNode, new THREE.Vector3(0.2, 2.7, 0));
  // Exact GLB battery posts: aki_utama_p3 = red (+) left post, aki_utama_p4 = black (-) right post
  const akiPos = centerOf(rawEngine.getObjectByName('aki_utama_p3'), new THREE.Vector3(-2.587, 2.74, 0.439));
  akiPos.y += 0.04;
  const akiNeg = centerOf(rawEngine.getObjectByName('aki_utama_p4'), new THREE.Vector3(-1.585, 2.74, 0.439));
  akiNeg.y += 0.04;
  const starterPos = posOf(starterNode, new THREE.Vector3(-0.473, 2.787, -0.759));
  const altPos = altPulley ? centerOf(altPulley, new THREE.Vector3(1.68, 3.32, 0.95)) : new THREE.Vector3(1.68, 3.32, 0.95);
  const distPos = posOf(ignitionNode, new THREE.Vector3(-0.5, 3.7, 0.95));
  const panelPos = posOf(panelNode, new THREE.Vector3(-2.69, 3.94, 0.05));

  // Set tailored initial camera for each subsystem
  if (jobId === 'starter') {
    camAnchors.engineTarget.set(blockCenter.x - 0.85, 2.35, -0.05);
    camAnchors.enginePos.set(starterPos.x - 5.4, starterPos.y + 2.4, starterPos.z - 6.8);
  } else if (jobId === 'charging') {
    camAnchors.engineTarget.set((altPos.x + akiPos.x) * 0.5 + 0.15, 2.55, 0.35);
    camAnchors.enginePos.set(1.4, 4.3, 9.8);
  } else {
    camAnchors.engineTarget.set(blockCenter.x - 0.18, blockCenter.y + 0.35, 0.25);
    camAnchors.enginePos.set(-1.6, 5.15, 11.6);
  }

  // Flywheel Outer Ring Gear Teeth (mounted directly on GLB flywheel perimeter, no extra inner ring)
  const metalDark = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.32 }));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdbe5ee, metalness: 0.5, roughness: 0.25 }));
  const fwGroup = new THREE.Group();
  fwGroup.name = 'flywheel_ring_gear';
  const fwOuterR = 0.181 * scaleFactor;
  const fwX = blockCenter.x - 0.270 * scaleFactor;
  fwGroup.position.set(fwX, blockCenter.y, blockCenter.z);
  const fwToothGeo = trackGeo(new THREE.BoxGeometry(0.016 * scaleFactor, 0.0075 * scaleFactor, 0.0068 * scaleFactor));
  for (let i = 0; i < 60; i += 1) {
    const a = (i / 60) * Math.PI * 2;
    const t = new THREE.Mesh(fwToothGeo, steelMat);
    t.position.set(0, Math.cos(a) * (fwOuterR + 0.0028 * scaleFactor), Math.sin(a) * (fwOuterR + 0.0028 * scaleFactor));
    t.rotation.x = a;
    fwGroup.add(t);
  }
  engineGroup.add(fwGroup);

  // Starter Bendix Drive Shaft + Sliding Pinion Gear (meshing tooth-to-tooth with outer flywheel rim when START)
  const starterPinion = new THREE.Group();
  starterPinion.name = 'starter_pinion_live';
  const starterBarrel = rawEngine.getObjectByName('starter_utama_p0') || starterNode;
  const sb = starterBarrel ? new THREE.Box3().setFromObject(starterBarrel) : null;
  const pinY = sb ? (sb.min.y + sb.max.y) * 0.5 : starterPos.y;
  const pinZ = (sb ? (sb.min.z + sb.max.z) * 0.5 : starterPos.z) - 0.032 * scaleFactor;
  const pinBaseX = sb ? sb.min.x - 0.009 * scaleFactor : fwX + 0.019 * scaleFactor;
  const shaftStart = sb ? sb.min.x + 0.012 * scaleFactor : pinBaseX + 0.020 * scaleFactor;
  const shaftEnd = fwX - 0.011 * scaleFactor;
  const starterPinionShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.008 * scaleFactor, 0.008 * scaleFactor, Math.abs(shaftStart - shaftEnd), 14)),
    metalDark,
  );
  starterPinionShaft.name = 'starter_pinion_shaft';
  starterPinionShaft.rotation.z = Math.PI / 2;
  starterPinionShaft.position.set((shaftStart + shaftEnd) * 0.5, pinY, pinZ);
  engineGroup.add(starterPinionShaft);

  starterPinion.position.set(pinBaseX, pinY, pinZ);
  const pinRadius = 0.0175 * scaleFactor;
  const pinHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(pinRadius, pinRadius, 0.016 * scaleFactor, 16)), steelMat);
  pinHub.rotation.z = Math.PI / 2;
  starterPinion.add(pinHub);
  const pinToothGeo = trackGeo(new THREE.BoxGeometry(0.016 * scaleFactor, 0.006 * scaleFactor, 0.0055 * scaleFactor));
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    const t = new THREE.Mesh(pinToothGeo, metalDark);
    t.position.set(0, Math.cos(a) * (pinRadius + 0.003 * scaleFactor), Math.sin(a) * (pinRadius + 0.003 * scaleFactor));
    t.rotation.x = a;
    starterPinion.add(t);
  }
  engineGroup.add(starterPinion);
  let pinionSlide = 0;

  // EN04 Context: Distributor Rig + Ignition Coil & 4 HT Plug Leads + X-Ray combustion block
  let engineDistRig = null;
  let engineIgnHarness = null;
  let internalGroup = null;
  const cylRigs = [];
  const flameColor = new THREE.Color(0xff6b1a);
  const flashYellow = new THREE.Color(0xfde047);

  if (jobId === 'ignition') {
    const spacing = 0.448 * scaleFactor * 0.21;
    engineDistRig = createDistributorRig({ includeCoilAndPlugs: false });
    const distScale = 0.88 * scaleFactor;
    engineDistRig.root.scale.setScalar(distScale);
    engineDistRig.root.position.set(distPos.x, distPos.y - 0.015 * scaleFactor, distPos.z + 0.055 * scaleFactor);
    engineGroup.add(engineDistRig.root);
    engineIgnHarness = createEngineIgnitionHarness({
      distOrigin: engineDistRig.root.position,
      distScale,
      blockCenter,
      spacing,
      scaleFactor,
    });
    engineGroup.add(engineIgnHarness.group);
    if (ignitionNode) ignitionNode.visible = false;

    internalGroup = new THREE.Group();
    internalGroup.name = 'en04_combustion_xray';
    internalGroup.visible = false;
    engineGroup.add(internalGroup);

    const cylRadius = Math.max(0.12, Math.min(spacing * 0.36, 0.17 * scaleFactor));
    const crankThrow = 0.039 * scaleFactor;
    const strokeWorld = crankThrow * 2;
    const pistonBaseTopY = blockCenter.y + crankThrow + 0.122 * scaleFactor + cylRadius * 0.2;
    const valveRestY = blockCenter.y + 0.192 * scaleFactor;
    const sparkMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfde047 }));

    for (let i = 0; i < 4; i += 1) {
      const cx = blockCenter.x + (i - 1.5) * spacing;
      const cz = blockCenter.z;
      const piston = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(cylRadius * 0.86, cylRadius * 0.86, cylRadius * 0.9, 16)), steelMat);
      piston.position.set(cx, pistonBaseTopY, cz);
      const chamberMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, depthWrite: false, opacity: 0.25 }));
      const chamber = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(cylRadius * 0.82, cylRadius * 0.82, 1, 16)), chamberMat);
      chamber.position.set(cx, valveRestY - 0.06 * scaleFactor, cz);
      const spark = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(cylRadius * 0.25, 10, 10)), sparkMat);
      spark.position.set(cx, valveRestY - 0.025 * scaleFactor, cz);
      spark.visible = false;
      internalGroup.add(piston, chamber, spark);
      cylRigs.push({ cx, cz, piston, chamber, chamberMat, spark, pistonBaseTopY, valveRestY, strokeWorld, cylRadius });
    }
  }

  // Physical inline Fuse Box (EN03, seated cleanly on front blue frame rail) & Fuse F1 holder (EN04)
  const fuseBoxPos = new THREE.Vector3(-1.92, 2.70, 1.54);
  const f1Pos = new THREE.Vector3(-2.28, 3.68, 0.92);
  if (jobId === 'charging') {
    const fuseMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.2 }));
    const fuseLidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.15 }));
    const fuseBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.30, 0.14, 0.20)), fuseMat);
    fuseBody.position.copy(fuseBoxPos);
    const fuseLid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.036, 0.16)), fuseLidMat);
    fuseLid.position.copy(fuseBoxPos).add(new THREE.Vector3(0, 0.082, 0));
    const fuseFoot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.10, 0.18)), metalDark);
    fuseFoot.position.copy(fuseBoxPos).add(new THREE.Vector3(0, -0.11, 0.04));
    engineGroup.add(fuseBody, fuseLid, fuseFoot);
  } else if (jobId === 'ignition') {
    const f1Body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, 0.11, 0.14)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.25 })),
    );
    f1Body.position.copy(f1Pos);
    const f1Cap = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.045, 0.10)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.38 })),
    );
    f1Cap.position.copy(f1Pos).add(new THREE.Vector3(0, 0.068, 0));
    engineGroup.add(f1Body, f1Cap);
  }

  // Exact hardware terminal coordinates for clean collision-free cable routing
  const solCapCenter = centerOf(rawEngine.getObjectByName('starter_utama_p3'), new THREE.Vector3(-0.296, 2.991, -0.888));
  const starterSolB = solCapCenter.clone().add(new THREE.Vector3(0.03, 0.045, 0.01));
  const starterSol50 = solCapCenter.clone().add(new THREE.Vector3(0.03, -0.025, -0.02));
  const starterMot = new THREE.Vector3(-0.24, 2.74, -0.82);
  // Alternator rear housing terminals (behind cylindrical housing, clear of exhaust manifold)
  const altBPlus = new THREE.Vector3(1.04, 3.20, 1.02);
  const altIg = new THREE.Vector3(1.04, 3.30, 0.96);
  const panelKey = new THREE.Vector3(-2.62, 3.64, 0.42);
  const panelBack = new THREE.Vector3(-2.62, 3.58, -0.22);
  const blockGndFront = new THREE.Vector3(-0.88, 2.54, 0.86);
  const blockGndRear = new THREE.Vector3(-0.92, 2.48, -0.58);

  const wireRoutes = buildWireRoutes(jobId, {
    akiPos,
    akiNeg,
    starterSolB,
    starterSol50,
    starterMot,
    altBPlus,
    altIg,
    panelKey,
    panelBack,
    fuseBox: fuseBoxPos,
    fuseF1In: f1Pos.clone().add(new THREE.Vector3(-0.11, 0, 0)),
    fuseF1Out: f1Pos.clone().add(new THREE.Vector3(0.11, 0, 0)),
    coilPos: engineIgnHarness ? engineIgnHarness.coilPosTerm : distPos.clone().add(new THREE.Vector3(-0.55, 0.08, 0.14)),
    coilNeg: engineIgnHarness ? engineIgnHarness.coilNegTerm : distPos.clone().add(new THREE.Vector3(-0.42, 0.02, 0.18)),
    distTerm: engineIgnHarness ? engineIgnHarness.distTerm : distPos.clone().add(new THREE.Vector3(0.08, -0.04, 0.14)),
    blockGndFront,
    blockGndRear,
  });

  // Interactive 5 3D Harness Cables (click directly in 3D to connect/disconnect!)
  const wireEntries = wireRoutes.map(({ points, radius }, i) => {
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.35);
    const color = wireColorFor(trainer.job.links[i][0], trainer.job.links[i][1]);
    const mat = trackMat(new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.14,
      roughness: 0.45,
      metalness: 0.15,
      transparent: true,
      opacity: 1,
    }));
    const segs = Math.max(20, points.length * 10);
    const mesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, segs, radius, 8, false)), mat);
    mesh.userData = { role: 'wire', index: i };
    engineGroup.add(mesh);

    // Compact brass lug collars at start & end terminals
    const endGeo = trackGeo(new THREE.SphereGeometry(radius * 1.48, 10, 10));
    const endMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd4a24c, metalness: 0.8, roughness: 0.3 }));
    const e1 = new THREE.Mesh(endGeo, endMat);
    e1.position.copy(points[0]);
    const e2 = new THREE.Mesh(endGeo, endMat);
    e2.position.copy(points[points.length - 1]);
    engineGroup.add(e1, e2);

    return { index: i, mesh, mat, baseColor: color, curve };
  });

  // EN03 Charging current beads follow the exact B+ -> Fuse -> Battery+ wire curves + clean voltage badge
  let chargeBeads = [];
  let voltSprite = null;
  let voltCtx = null;
  let voltTex = null;
  let lastVoltKey = '';
  let chargePhase = 0;

  if (jobId === 'charging') {
    const bPlusPath = new THREE.CurvePath();
    bPlusPath.add(wireEntries[2].curve); // B+ -> Fusible link
    bPlusPath.add(wireEntries[3].curve); // Sekring -> Aki +
    const beadGeo = trackGeo(new THREE.SphereGeometry(0.044, 10, 10));
    const beadMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    for (let i = 0; i < 10; i += 1) {
      const b = new THREE.Mesh(beadGeo, beadMat);
      b.visible = false;
      engineGroup.add(b);
      chargeBeads.push({ mesh: b, curve: bPlusPath, offset: i / 10 });
    }

    const cvs = document.createElement('canvas');
    cvs.width = 256;
    cvs.height = 96;
    voltCtx = cvs.getContext('2d');
    voltTex = new THREE.CanvasTexture(cvs);
    voltTex.colorSpace = THREE.SRGBColorSpace;
    const spMat = trackMat(new THREE.SpriteMaterial({ map: voltTex, depthTest: false, depthWrite: false, transparent: true }));
    voltSprite = new THREE.Sprite(spMat);
    voltSprite.renderOrder = 25;
    voltSprite.scale.set(1.36, 0.51, 1);
    voltSprite.position.set(-2.22, 3.18, 1.48);
    engineGroup.add(voltSprite);
  }

  function updateVoltSprite(s) {
    if (!voltCtx || !voltTex) return;
    const vText = s.battery == null ? '—' : s.battery.toFixed(2).replace('.', ',');
    const aText = s.signal.toFixed(1).replace('.', ',');
    const key = `${vText}|${aText}|${s.active}`;
    if (key === lastVoltKey) return;
    lastVoltKey = key;
    voltCtx.clearRect(0, 0, 256, 96);
    voltCtx.fillStyle = s.active ? '#0f2f2b' : '#0f172a';
    voltCtx.strokeStyle = s.active ? '#2dd4bf' : '#64748b';
    voltCtx.lineWidth = 5;
    voltCtx.beginPath();
    voltCtx.roundRect(6, 6, 244, 84, 16);
    voltCtx.fill();
    voltCtx.stroke();
    voltCtx.fillStyle = '#f8fafc';
    voltCtx.font = 'bold 30px monospace';
    voltCtx.textAlign = 'center';
    voltCtx.fillText(`${vText} V`, 128, 44);
    voltCtx.fillStyle = s.active ? '#5eead4' : '#cbd5e1';
    voltCtx.font = 'bold 21px monospace';
    voltCtx.fillText(`${s.active ? '+' : ''}${aText} A`, 128, 74);
    voltTex.needsUpdate = true;
  }

  // -------- LEVEL 2: DETAIL COMPONENT GROUP --------
  const detailGroup = new THREE.Group();
  detailGroup.name = 'electrical_detail_view';
  detailGroup.visible = false;
  scene.add(detailGroup);
  if (detailDistRig) detailGroup.add(detailDistRig.root);
  if (detailSculta) detailGroup.add(detailSculta);

  const markers = detailSculta
    ? new PartMarkers(host, detailSculta, detailParts, (i) => {
      options.focus = options.focus === i ? -1 : i;
      callbacks.onSync?.();
    })
    : null;

  // Raycasting click handler (< 6px drag threshold) for cables, cap & plug wires
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let downPos = null;

  const getActivePickables = () => {
    const list = [];
    if (options.viewMode === 'detail') {
      if (detailDistRig) list.push(...detailDistRig.getPickTargets());
    } else {
      for (const w of wireEntries) list.push(w.mesh);
      if (engineDistRig) list.push(...engineDistRig.getPickTargets());
      if (engineIgnHarness) list.push(...engineIgnHarness.getPickTargets());
    }
    return list;
  };

  const domEl = controls.domElement;
  const onPointerDown = (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e) => {
    if (!downPos) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist >= 6) return;
    const rect = domEl.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(getActivePickables(), true);
    if (!hits.length) return;
    const role = hits[0].object.userData?.role;
    const idx = hits[0].object.userData?.index;
    if (role === 'wire' && typeof idx === 'number') callbacks.onToggleWire?.(idx);
    else if (role === 'distributorCap') callbacks.onToggleCap?.();
    else if (role === 'plugWire' && typeof idx === 'number') callbacks.onTogglePlug?.(idx);
  };
  domEl.addEventListener('pointerdown', onPointerDown);
  domEl.addEventListener('pointerup', onPointerUp);

  let state = trainer.solve();
  let lastViewMode = options.viewMode;
  let lastFocus = options.focus;
  let lastXray = null;
  let gap = 0;

  function applyXray(on) {
    lastXray = Boolean(on);
    for (const [mesh, mat] of origMats) mesh.material = mat;
    if (internalGroup) internalGroup.visible = lastXray;
    if (lastXray) {
      for (const name of XRAY_NODES) {
        const node = rawEngine.getObjectByName(name);
        node?.traverse((m) => { if (m.isMesh) m.material = xrayMat; });
      }
    }
    studio.invalidate();
  }

  function syncMode() {
    const isDetail = options.viewMode === 'detail';
    engineGroup.visible = !isDetail;
    detailGroup.visible = isDetail;
    floor.visible = !isDetail;
    gridHelper.visible = !isDetail;
    if (!isDetail) markers?.update(camera, false, false);
    if (jobId === 'ignition' && lastXray !== Boolean(options.xray)) applyXray(Boolean(options.xray));
    if (lastViewMode !== options.viewMode) {
      lastViewMode = options.viewMode;
      studio.reset();
    }
  }
  syncMode();

  studio.start((dt, now) => {
    state = trainer.solve();
    syncMode();

    // Update 3D cables state
    for (const w of wireEntries) {
      const on = trainer.wires.has(w.index);
      w.mat.color.setHex(on ? w.baseColor : 0x94a3b8);
      w.mat.opacity = on ? 1 : 0.22;
      w.mat.emissiveIntensity = on ? 0.14 : 0.0;
      w.mesh.position.y = on ? 0 : -0.06;
    }

    if (options.viewMode === 'detail') {
      const targetGap = options.explode && options.focus < 0 ? options.distance / 100 : 0;
      gap += (targetGap - gap) * Math.min(1, dt * 11);
      if (Math.abs(gap - targetGap) < 0.002) gap = targetGap;

      if (detailSculta && detailRig) {
        detailSculta.scale.setScalar(mm(1) / (1 + gap * (jobId === 'starter' ? 0.38 : 0.23)));
        detailRig.pose(state, dt, now, gap);
        detailSculta.children.forEach((g, i) => { g.visible = options.focus < 0 || i === options.focus; });
        if (lastFocus !== options.focus) { lastFocus = options.focus; studio.reset(); }
        markers?.update(camera, Boolean(options.labels), false);
      } else if (detailDistRig) {
        detailDistRig.setCapMode(options.capMode || 'closed');
        detailDistRig.update({
          crankDeg: state.crankDeg,
          pointGapMm: state.pointGapMm,
          pointsOpen: state.pointsOpen,
          pointArcing: state.pointArcing,
          condenserConnected: state.condenserConnected,
          plugWires: state.plugWires,
          cylinderBurn: state.cylinderBurn,
        }, dt);
        markers?.update(camera, false, false);
      }
      return true;
    }

    // Engine Context Animations
    const crankRad = (state.crankDeg * Math.PI) / 180;
    const isSpinning = jobId === 'starter' ? (state.active || state.engineRunning) : (state.control || state.active);
    const spinRpm = jobId === 'starter' ? (state.active ? state.signal : state.engineRunning ? 900 : 0) : (isSpinning ? state.rpm : 0);
    const spin = dt * (spinRpm / 60) * 0.08 * Math.PI * 2;

    if (crankPulley) crankPulley.rotation.x = crankRad;
    fwGroup.rotation.x = crankRad;
    if (spin > 0) {
      if (altPulley) altPulley.rotation.x += spin * 1.45;
      if (pumpPulley) pumpPulley.rotation.x += spin * 1.1;
      if (fanNode) fanNode.rotation.x += spin * 1.25;
    }

    // Starter pinion slide & engage
    const engage = jobId === 'starter' && state.control;
    pinionSlide += ((engage ? 1 : 0) - pinionSlide) * Math.min(1, dt * 12);
    starterPinion.position.x = pinBaseX + pinionSlide * (fwX - pinBaseX);
    if (jobId === 'starter' && state.active) starterPinion.rotation.x -= Math.max(spin, dt * 4) * 3.8;

    // EN03 current beads + live 3D voltage readout
    if (jobId === 'charging') {
      updateVoltSprite(state);
      const flowing = state.active && state.signal > 0;
      if (flowing) chargePhase = (chargePhase + dt * (0.28 + Math.min(1.6, state.signal / 40))) % 1;
      for (const b of chargeBeads) {
        b.mesh.visible = flowing;
        if (flowing) b.curve.getPointAt((b.offset + chargePhase) % 1, b.mesh.position);
      }
    }

    // EN04 Distributor & X-Ray combustion
    if (engineDistRig) {
      engineDistRig.setCapMode(options.capMode || 'closed');
      engineDistRig.update({
        crankDeg: state.crankDeg,
        pointGapMm: state.pointGapMm,
        pointsOpen: state.pointsOpen,
        pointArcing: state.pointArcing,
        condenserConnected: state.condenserConnected,
        plugWires: state.plugWires,
        cylinderBurn: state.cylinderBurn,
      }, dt);
      engineIgnHarness?.update(options.capMode || 'closed', state.plugWires);
    }

    if (internalGroup && internalGroup.visible) {
      cylRigs.forEach((rig, i) => {
        const a = ((state.crankDeg - firingAngles[i]) % 720 + 720) % 720;
        const drop = (pistonOffsetMm(a, 78, 122) / 78) * rig.strokeWorld;
        const pistonY = rig.pistonBaseTopY - drop;
        rig.piston.position.y = pistonY;
        const roofY = rig.valveRestY - 0.014 * scaleFactor;
        const crownY = pistonY + rig.cylRadius * 0.45;
        const h = Math.max(0.015, roofY - crownY);
        rig.chamber.position.set(rig.cx, crownY + h * 0.5, rig.cz);
        rig.chamber.scale.set(1, h, 1);

        const canFire = Boolean(state.cylinderBurn?.[i]);
        rig.spark.visible = canFire && (a >= 712 || a < 14);
        if (a >= 360 && a < 540) {
          rig.chamberMat.color.setHex(0x38bdf8);
          rig.chamberMat.opacity = 0.36;
        } else if (a >= 540) {
          rig.chamberMat.color.setHex(0x0284c7);
          rig.chamberMat.opacity = 0.54;
        } else if (a < 180) {
          if (canFire && a < 145) {
            const fade = Math.max(0, 1 - a / 145);
            rig.chamberMat.color.copy(flameColor).lerp(flashYellow, Math.max(0, 1 - a / 30) * 0.6);
            rig.chamberMat.opacity = 0.32 + fade * 0.58;
          } else {
            rig.chamberMat.color.setHex(0x64748b);
            rig.chamberMat.opacity = 0.34;
          }
        } else {
          rig.chamberMat.color.setHex(canFire ? 0x94a3b8 : 0x475569);
          rig.chamberMat.opacity = 0.24;
        }
      });
    }

    return true;
  });

  return {
    parts: detailParts,
    reset: () => studio.reset(),
    sync: (next) => {
      state = next || trainer.solve();
      syncMode();
      studio.invalidate();
    },
    setCapMode: (mode) => {
      options.capMode = mode;
      engineDistRig?.setCapMode(mode);
      detailDistRig?.setCapMode(mode);
      studio.invalidate();
    },
    dispose: () => {
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('wiroto:env-change', onEnvChange);
      markers?.dispose?.();
      engineDistRig?.dispose();
      engineIgnHarness?.dispose();
      detailDistRig?.dispose();
      gridHelper.geometry?.dispose?.();
      if (Array.isArray(gridHelper.material)) gridHelper.material.forEach((m) => m.dispose());
      else gridHelper.material?.dispose?.();
      voltTex?.dispose();
      for (const g of ownedGeos) g.dispose?.();
      for (const m of ownedMats) m.dispose?.();
      studio.dispose();
    },
  };
}
