import {labelRails} from './leaderLabels.js';
import { roadWheel } from './roadWheel.js';
// src/scene/transmission3dScene.js
import * as THREE from 'three';
import { mountStudio } from './studio.js';
import { ENV_PRESETS, getSavedEnv } from '../core/environment.js';
import { outputRotation, GEAR_SPECS, PART_BY_ID, TRANSMISSION_PARTS } from '../core/transmissionFlow.js';

const OUTPUT_Y = 1.65;
const COUNTER_Y = 0.72;
const IDLER_Y = 0.915;
const IDLER_Z = -0.44;

// 11 stations arranged along X axis inside realistic 3-piece gearbox housing.
const STATIONS = {
  input_shaft:       new THREE.Vector3(-2.65, OUTPUT_Y, 0),
  main_drive_gear:   new THREE.Vector3(-1.55, OUTPUT_Y, 0),
  counter_gear:      new THREE.Vector3(0.05,  COUNTER_Y, 0),
  gear_3:            new THREE.Vector3(-0.75, OUTPUT_Y, 0),
  gear_2:            new THREE.Vector3(0.05,  OUTPUT_Y, 0),
  clutch_hub_sleeve: new THREE.Vector3(0.45,  OUTPUT_Y, 0),
  gear_1:            new THREE.Vector3(0.85,  OUTPUT_Y, 0),
  gear_5:            new THREE.Vector3(1.55,  OUTPUT_Y, 0),
  reverse_idler:     new THREE.Vector3(2.15,  IDLER_Y, IDLER_Z),
  reverse_gear:      new THREE.Vector3(2.15,  OUTPUT_Y, 0),
  output_shaft:      new THREE.Vector3(3.15,  OUTPUT_Y, 0),
};

const SLEEVE_POS_X = {
  N: 0.45,
  '1': 0.52,
  '2': 0.38,
  '3': -1.08,
  '4': -1.22,
  '5': 1.23,
  R: 2.48,
};

function buildGearGeometry(outerR, innerR, width, teeth, helicalTwist = 0.22) {
  const shape = new THREE.Shape();
  const rootR = Math.max(innerR + .008, outerR - .076);
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i += 1) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.36;
    const a3 = a0 + step * 0.64;
    const a4 = a0 + step * 0.78;
    const p0x = Math.cos(a0) * rootR;
    const p0y = Math.sin(a0) * rootR;
    if (i === 0) shape.moveTo(p0x, p0y);
    else shape.lineTo(p0x, p0y);
    shape.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
  }
  shape.closePath();

  if (innerR > 0.02) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.004,
    bevelSegments: 1,
    steps: helicalTwist ? 3 : 1,
  });
  geo.translate(0, 0, -width / 2);

  // Subtle helical twist along extrusion axis (Z) before rotating onto X shaft.
  if (helicalTwist) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const z = pos.getZ(i);
      const t = z / Math.max(width, 0.001);
      const ang = t * helicalTwist;
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setX(i, x * Math.cos(ang) - y * Math.sin(ang));
      pos.setY(i, x * Math.sin(ang) + y * Math.cos(ang));
    }
    geo.computeVertexNormals();
  }
  geo.rotateY(Math.PI / 2);
  return geo;
}

export function transmission3dScene(host, getState, callbacks = {}) {
  const studio = mountStudio(host, (camera, controls) => {
    controls.target.set(1.50,1.56,0);
    camera.position.set(.71,.34,1).setLength(Math.max(10.4,17.8/camera.aspect)).add(controls.target);
  });
  const { scene, camera, controls } = studio;
  controls.enablePan = true;
  controls.minDistance = 2.6;
  controls.maxDistance = 55;
  controls.maxPolarAngle = Math.PI * 0.49;

  // Floor & grid synced to global environment.
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xd5dee8, roughness: 0.88, metalness: 0.05 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(18, 48), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.01;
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

  const fillLight = new THREE.DirectionalLight(0xdbeafe, 1.5);
  fillLight.position.set(-4, 5, -6);
  scene.add(fillLight);

  const disposables = [];
  const track = (x) => { disposables.push(x); return x; };

  const gearBaseMat = () => track(new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.78,
    roughness: 0.28,
  }));
  const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xd9a12b, metalness: 0.72, roughness: 0.3 }));
  const shaftMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.86, roughness: 0.24 }));

  const gearboxRoot = new THREE.Group();
  gearboxRoot.name = 'ch03_transmission_3d';
  scene.add(gearboxRoot);

  // Part registry (11 clickable parts).
  const partMeshes = new Map();
  const partMaterials = new Map();
  const pickTargets = [];

  function registerPart(id, group, mats) {
    for (const m of mats) {
      if (m?.color && m.userData.baseColor === undefined) {
        m.userData.baseColor = m.color.getHex();
      }
    }
    partMeshes.set(id, group);
    partMaterials.set(id, mats);
    group.traverse((o) => {
      if (o.isMesh) {
        o.userData.partId = id;
        pickTargets.push(o);
      }
    });
    gearboxRoot.add(group);
  }

  // 1. Input Shaft (left, splined collar + pilot shaft)
  {
    const g = new THREE.Group();
    const m = shaftMat.clone();
    track(m);
    const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 1.45, 20)), m);
    bar.rotation.z = Math.PI / 2;
    const spline = new THREE.Mesh(track(new THREE.CylinderGeometry(0.145, 0.145, 0.55, 12)), m);
    spline.rotation.z = Math.PI / 2;
    spline.position.x = -0.32;
    bar.scale.y=1.25;bar.position.x=.17;
    const teeth=new THREE.Mesh(buildGearGeometry(.17,.139,.52,16,0),m);
    teeth.position.x=spline.position.x;
    g.add(bar,spline,teeth);
    g.position.copy(STATIONS.input_shaft);
    registerPart('input_shaft', g, [m]);
  }

  // 2. Main Drive Gear (helical input gear)
  {
    const g = new THREE.Group();
    const m = gearBaseMat();
    const gear = new THREE.Mesh(track(buildGearGeometry(0.452, 0.11, 0.30, 20, 0.22)), m);
    g.add(gear);
    g.position.copy(STATIONS.main_drive_gear);
    registerPart('main_drive_gear', g, [m]);
  }

  // 3. Counter Gear Shaft (6-stage layshaft meshing directly underneath output shaft)
  {
    const g = new THREE.Group();
    const m = gearBaseMat();
    const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.10, 0.10, 4.35, 18)), m);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = 0.25;
    g.add(shaft);
    // [offsetX relative to 0.05, outerR, teeth, twist]
    const stages = [
      [-1.60, 0.537, 24, -0.22], // meshes main_drive_gear
      [-0.80, 0.461, 19, -0.22], // meshes gear_3
      [0.00,  0.376, 16, -0.22], // meshes gear_2
      [0.80,  0.265, 10, -0.22], // meshes gear_1
      [1.50,  0.584, 25, -0.22], // meshes gear_5 (overdrive)
      [2.10,  0.226, 10, 0],     // spur gear for reverse_idler
    ];
    for (const [dx, r, t, tw] of stages) {
      const sg = new THREE.Mesh(track(buildGearGeometry(r, 0.10, 0.28, t, tw)), m);
      sg.position.x = dx;
      g.add(sg);
    }
    g.position.copy(STATIONS.counter_gear);
    registerPart('counter_gear', g, [m]);
  }

  // Helper for output shaft speed gears (1, 2, 3, 5, R)
  function addSpeedGear(id, outerR, teeth, width = 0.28, twist = 0.22) {
    const g = new THREE.Group();
    const m = gearBaseMat();
    const gear = new THREE.Mesh(track(buildGearGeometry(outerR, 0.13, width, teeth, twist)), m);
    const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.20, 0.20, width + 0.08, 16)), brassMat);
    collar.rotation.z = Math.PI / 2;
    for(const side of [-1,1]){
      const lip=new THREE.Mesh(new THREE.TorusGeometry(outerR*.65,.015,6,36),m);
      lip.rotation.y=Math.PI/2;lip.position.x=side*(width/2+.013);
      g.add(lip);
    }
    g.add(gear, collar);
    g.position.copy(STATIONS[id]);
    registerPart(id, g, [m]);
  }

  addSpeedGear('gear_3', 0.529, 22, 0.28, 0.22);
  addSpeedGear('gear_2', 0.614, 27, 0.28, 0.22);
  addSpeedGear('gear_1', 0.725, 30, 0.30, 0.22);
  addSpeedGear('gear_5', 0.406, 17, 0.26, 0.22);
  addSpeedGear('reverse_gear', 0.60, 29, 0.28, 0);

  // 8. Reverse Idler Gear (straight spur meshing between counter rear stage and reverse_gear)
  {
    const g = new THREE.Group();
    const m = gearBaseMat();
    const pin = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 0.54, 14)), m);
    pin.rotation.z = Math.PI / 2;
    const gear = new THREE.Mesh(track(buildGearGeometry(0.31, 0.08, 0.26, 14, 0)), m);
    g.add(pin, gear);
    g.position.copy(STATIONS.reverse_idler);
    registerPart('reverse_idler', g, [m]);
  }

  // 9. Clutch Hub Sleeve (synchronizer sliding collar)
  {
    const g = new THREE.Group();
    const m = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.25 }));
    const ring = new THREE.Mesh(track(buildGearGeometry(0.32, 0.16, 0.26, 20, 0)), m);
    const groove = new THREE.Mesh(track(new THREE.TorusGeometry(0.30, 0.03, 8, 24)), brassMat);
    groove.rotation.y = Math.PI / 2;
    g.add(ring, groove);
    g.position.copy(STATIONS.clutch_hub_sleeve);
    registerPart('clutch_hub_sleeve', g, [m]);
  }

  // 10. Output Shaft (runs continuously through rear speeds out to extension housing)
  {
    const g = new THREE.Group();
    const m = shaftMat.clone();
    track(m);
    const mainBar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 5.35, 20)), m);
    mainBar.rotation.z = Math.PI / 2;
    mainBar.position.x = -1.88;
    const flange = new THREE.Mesh(track(new THREE.CylinderGeometry(0.30, 0.30, 0.12, 18)), m);
    flange.rotation.z = Math.PI / 2;
    flange.position.x = 0.65;
    const wheel=roadWheel();
    wheel.name='road_wheel';
    wheel.rotation.y=Math.PI/2;
    wheel.scale.setScalar(OUTPUT_Y);
    wheel.position.x=1.71;
    const axle=new THREE.Mesh(new THREE.CylinderGeometry(.137,.137,1.10,24).rotateZ(Math.PI/2),m);
    axle.position.x=1.215;
    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(.21,.27,.18,32).rotateZ(Math.PI/2),m);
    wheelHub.position.x=1.25;
    g.add(mainBar,flange,axle,wheelHub,wheel);
    g.position.copy(STATIONS.output_shaft);
    registerPart('output_shaft', g, [m]);
  }

  // Pick an actual surface first, then allow a wider hit on exposed shaft spans.
  const assists=[];
  for(const [id,x,length] of [['input_shaft',-2.74,1.44],['output_shaft',3.43,1.96]]){
    const hit=new THREE.Mesh(new THREE.CylinderGeometry(.26,.26,length,16).rotateZ(Math.PI/2),
      new THREE.MeshBasicMaterial({visible:false}));
    hit.position.set(x,OUTPUT_Y,0);
    hit.userData.partId=id;
    gearboxRoot.add(hit);assists.push(hit);
  }
  const intersections=()=>{
    const hits=raycaster.intersectObjects(pickTargets,false);
    return hits.length ? hits : raycaster.intersectObjects(assists,false);
  };

  // 3-Piece Gearbox Housing (Bell Housing + Finned Main Case + Extension Housing + Shifter Lever)
  const caseGroup = new THREE.Group();
  caseGroup.name = 'gearbox_housing';
  const caseSolidMat = track(new THREE.MeshStandardMaterial({
    color: 0xacb8c2,
    metalness: 0.58,
    roughness: 0.42,
    side: THREE.DoubleSide,
  }));
  const caseXrayMat = track(new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.065,
    depthWrite: false,
    roughness: 0.25,
    metalness: 0.12,
    side: THREE.DoubleSide,
  }));
  const caseMeshes = [];
  const cutawayMeshes = []; // front/top covers hidden in 'cutaway' mode

  const addCase = (mesh, isFrontCover = false) => {
    mesh.userData.isCase = true;
    caseGroup.add(mesh);
    caseMeshes.push(mesh);
    if (isFrontCover) cutawayMeshes.push(mesh);
  };

  // Hollow castings. Axial sections are [x, radius], about y=1.34.
  // The countershaft needs 1.22 clearance under fifth gear including the bevel.
  function casting(profile){
    const contour=profile.map(([x,r])=>new THREE.Vector2(r,x));
    for(const [start,arc,cover] of [[1.37,2.30,false],[3.67,2*Math.PI-2.30,true]]){
      const geo=new THREE.LatheGeometry(contour,32,start,arc).rotateZ(-Math.PI/2);
      const shell=new THREE.Mesh(geo,caseSolidMat);
      shell.position.y=1.34;
      addCase(shell,cover);
    }
  }
  casting([[-2.99,1.24],[-2.99,1.32],[-2.90,1.32],[-2.88,1.28],[-2.28,1.06],[-2.0,1.12],[-1.85,1.29],[-1.85,1.2],[-2.28,.98],[-2.99,1.24]]);
  casting([[-1.85,1.24],[-1.85,1.285],[2.49,1.285],[2.49,1.24],[-1.85,1.24]]);
  casting([[2.49,1.24],[2.49,1.285],[2.63,1.27],[2.87,.89],[3.4,.60],[3.60,.59],[3.60,.53],[3.4,.53],[2.87,.80],[2.49,1.24]]);
  for(const x of [-1.84,-1.24,-.42,.45,1.24,1.85,2.48]){
    casting([[x-.045,1.28],[x-.03,1.33],[x+.03,1.33],[x+.045,1.28]]);
  }
  for(const x of [-1.91,2.55]){
    for(let i=0;i<14;i++){
      const a=i*Math.PI/7;
      const stud=new THREE.Mesh(new THREE.CylinderGeometry(.044,.044,.118,6).rotateZ(Math.PI/2),shaftMat);
      stud.position.set(x,1.34-1.285*Math.sin(a),1.285*Math.cos(a));
      addCase(stud,a<1.37||a>3.67);
    }
  }
  // Reinforcement webs along the cast housing, outside the moving gear envelope.
  for (let i=0;i<10;i++){
    const a=(i+.5)*Math.PI/5;
    const rib=new THREE.Mesh(new THREE.BoxGeometry(4.34,.046,.057),caseSolidMat);
    rib.rotation.x=a;
    rib.position.set(.32,1.34-1.302*Math.sin(a),1.302*Math.cos(a));
    addCase(rib,a<1.37||a>3.67);
  }
  for (const [x,r] of [[-2.96,1.29],[-1.83,1.28],[2.47,1.28],[3.56,.58]]) {
    casting([[x-.048,r-.028],[x-.048,r+.055],[x+.048,r+.055],[x+.048,r-.028]]);
  }
  // Collar clearance at each station is limited by the two adjacent cones.
  for (const [x,y,r,bore,mat] of [[-1.99,OUTPUT_Y,.254,.116,shaftMat],[3.49,OUTPUT_Y,.217,.116,shaftMat],
    [-1.81,COUNTER_Y,.18,.103,shaftMat],[2.38,COUNTER_Y,.18,.103,shaftMat],
    ...[-1.34,-.97,-.17,.267,.636,1.34].map(x=>[x,OUTPUT_Y,.136,.113,brassMat])]){
    const profile=[[bore,-.029],[r-.016,-.029],[r,-.016],[r,.016],[r-.016,.029],[bore,.029],[bore,-.029]];
    const g=new THREE.LatheGeometry(profile.map(([u,v])=>new THREE.Vector2(u,v)),40);
    const seat=new THREE.Mesh(g.rotateZ(-Math.PI/2),mat);
    seat.position.set(x,y,0);
    gearboxRoot.add(seat);
  }
  const boot=new THREE.Mesh(new THREE.CylinderGeometry(.13,.29,.48,24),caseSolidMat);
  boot.position.set(2.88,2.33,0);
  const stick=new THREE.Mesh(new THREE.CylinderGeometry(.046,.06,.76,14),shaftMat);
  stick.position.set(2.946,2.88,0);stick.rotation.z=-.18;
  for(let k=0;k<5;k++){
    const fold=new THREE.Mesh(new THREE.TorusGeometry(.26-.029*k,.027,8,32),shaftMat);
    fold.rotation.x=Math.PI/2;
    fold.position.set(2.88,2.16+.081*k,0);
    caseGroup.add(fold);
  }
  const knob=new THREE.Mesh(new THREE.SphereGeometry(.156,24,16),new THREE.MeshStandardMaterial({color:0x26303c}));
  knob.position.set(3.01,3.25,0);
  caseGroup.add(boot,stick,knob);
  gearboxRoot.add(caseGroup);

  // Power flow chain tubes & animated particles.
  const chainGroup = new THREE.Group();
  scene.add(chainGroup);
  const flowSphereGeo = track(new THREE.SphereGeometry(0.11, 12, 12));
  const flowSphereMat = track(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  const flowParticles = [];
  for (let i = 0; i < 8; i += 1) {
    const p = new THREE.Mesh(flowSphereGeo, flowSphereMat);
    p.visible = false;
    chainGroup.add(p);
    flowParticles.push(p);
  }
  let chainMeshes = [];
  let chainCurve = null;
  let lastChainKey = '';

  function rebuildChain(seq) {
    for (const old of chainMeshes) {
      chainGroup.remove(old);
      old.geometry?.dispose?.();
      old.material?.dispose?.();
    }
    chainMeshes = [];
    chainCurve = null;
    if (!seq || seq.length < 2) return;
    const pts = seq.map((id) => STATIONS[id]).filter(Boolean);
    if (pts.length < 2) return;
    chainCurve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.25);
    const tubeGeo = new THREE.TubeGeometry(chainCurve, Math.max(24, pts.length * 14), 0.068, 10, false);
    const tubeMat = new THREE.MeshBasicMaterial({ color: 0xea580c, transparent: true, opacity: 0.85 });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    chainGroup.add(tube);
    chainMeshes.push(tube);
  }

  // Case visibility mode ('solid' | 'cutaway' | 'xray').
  let caseMode = 'xray';
  function setCaseMode(next) {
    caseMode = next;
    chainGroup.visible=next!=='solid';
    for (const m of caseMeshes) {
      const hiddenCut = caseMode === 'cutaway' && cutawayMeshes.includes(m);
      m.visible = !hiddenCut;
      m.material = caseMode === 'xray' ? caseXrayMat : caseSolidMat;
    }
    studio.invalidate();
  }
  setCaseMode('xray');

  // Hover tooltip & HTML part labels (font 11px).
  const tooltip = document.createElement('div');
  tooltip.style.cssText = 'position:absolute;padding:4px 8px;border-radius:6px;background:#0f172ae6;color:#f8fafc;font:600 11px/1.3 Inter,sans-serif;pointer-events:none;transform:translate(10px,-115%);z-index:4;display:none;white-space:nowrap;';
  host.appendChild(tooltip);

  const overlay = document.createElement('div');
  overlay.className = 'gl-part-overlay';
  overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2;display:none;';
  host.appendChild(overlay);
  const labelButtons = TRANSMISSION_PARTS.map((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = p.label;
    btn.style.cssText = 'position:absolute;transform:translate(-50%,-50%);padding:4px 8px;min-height:0;border-radius:999px;border:1px solid #ffffff80;background:#0f2438d9;color:#eef6ff;font:600 11px/1.3 Inter,sans-serif;white-space:nowrap;pointer-events:auto;cursor:pointer;';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onPartClick?.(p.id);
    });
    overlay.appendChild(btn);
    return { id: p.id, btn };
  });

  let showLabels = false;
  function setLabels(v) {
    showLabels = Boolean(v);
    overlay.style.display = showLabels ? 'block' : 'none';
    studio.invalidate();
  }

  // Click-vs-drag raycasting straight onto the 11 transmission parts (never blocked by case in cutaway/xray).
  const dom = controls.domElement;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let pointerDown = null;
  let hoveredId = null;

  const onPointerDown = (e) => {
    if (e.button === 0) pointerDown = { x: e.clientX, y: e.clientY };
  };

  const clearHover = () => {
    hoveredId = null;
    dom.style.cursor = 'default';
    tooltip.style.display = 'none';
  };
  const onPointerMove = (e) => {
    const rect = dom.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = intersections();
    if (hits.length) {
      hoveredId = hits[0].object.userData.partId;
      dom.style.cursor = 'pointer';
      const meta = PART_BY_ID[hoveredId];
      if (meta) {
        tooltip.textContent = meta.label;
        tooltip.style.display = 'block';
        tooltip.style.left = Math.min(rect.width-tooltip.offsetWidth-14, e.clientX-rect.left)+'px';
        tooltip.style.top = Math.max(tooltip.offsetHeight+8, e.clientY-rect.top)+'px';
      }
    } else clearHover();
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
    const hits = intersections();
    if (hits.length && hits[0].object.userData.partId) {
      callbacks.onPartClick?.(hits[0].object.userData.partId);
    }
  };

  dom.addEventListener('pointerleave', clearHover);
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerup', onPointerUp);

  let flowTime = 0;
  let jamStart = 0;
  let lastRunState = 'idle';
  const drawLabels=labelRails(host,overlay,labelButtons.map(({id,btn})=>({id,btn,anchor:partMeshes.get(id).position})));

  studio.start((dt, now) => {
    const st = getState();
    const seq = st.sequence || [];
    const seqSet = new Set(seq);
    const runState = st.runState || 'idle'; // 'idle' | 'running' | 'jammed'
    const gear = st.gear || 'N';


    if (runState === 'jammed' && lastRunState !== 'jammed') {
      jamStart = now;
    }
    lastRunState = runState;
    const isJamming = runState === 'jammed' && now - jamStart < 950;

    // Update part highlights (selected = orange, hovered = sky blue, jammed = red).
    for (const [id, mats] of partMaterials) {
      const selected = seqSet.has(id);
      const isHover = hoveredId === id;
      for (const m of mats) {
        if (isJamming && selected) {
          m.color.setHex(0xdc2626);
          m.emissive.setHex(0x7f1d1d);
          m.emissiveIntensity = 0.7;
        } else if (selected) {
          m.color.setHex(0xea580c);
          m.emissive.setHex(0x7c2d12);
          m.emissiveIntensity = 0.45;
        } else if (isHover) {
          m.color.setHex(0x38bdf8);
          m.emissive.setHex(0x0c4a6e);
          m.emissiveIntensity = 0.35;
        } else {
          m.color.setHex(m.userData.baseColor ?? (id.includes('shaft') ? 0xcbd5e1 : 0x94a3b8));
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }
    }

    // Slide clutch hub sleeve toward selected gear position.
    const sleeve = partMeshes.get('clutch_hub_sleeve');
    if (sleeve) {
      const targetX = SLEEVE_POS_X[gear] ?? SLEEVE_POS_X.N;
      // Change synchronizer station without dragging a solid ring through other gears.
      const delta=targetX-sleeve.position.x;
      sleeve.position.x+=Math.abs(delta)>.17 ? delta : delta*Math.min(1,dt*10);
    }

    // Rebuild power-flow chain tube when sequence changes.
    const chainKey = seq.join('|');
    if (chainKey !== lastChainKey) {
      lastChainKey = chainKey;
      rebuildChain(seq);
    }

    // Kinematic shaft rotations + ratio-accurate output speed.
    if (isJamming) {
      gearboxRoot.position.x = Math.sin(now * 0.08) * 0.05;
    } else {
      gearboxRoot.position.x = 0;
    }

    const inputRpm = runState === 'running' ? Math.max(0, st.inputRpm || 0) : 0;
    const baseSpin = dt * (inputRpm / 60) * 0.45;
    if (baseSpin > 0) {
      partMeshes.get('input_shaft').rotation.x += baseSpin;
      partMeshes.get('main_drive_gear').rotation.x += baseSpin;
      partMeshes.get('counter_gear').rotation.x -= baseSpin / 1.2;
      partMeshes.get('reverse_idler').rotation.x += baseSpin * 10/14/1.2;
      const outSpin = outputRotation(gear, baseSpin);
      partMeshes.get('output_shaft').rotation.x += outSpin;
      partMeshes.get('clutch_hub_sleeve').rotation.x += outSpin;
      // Constant-mesh gears freewheel on the shaft until a sleeve locks one.
      for (const ratio of ['1','2','3','5','R']) {
        const id = ratio === 'R' ? 'reverse_gear' : GEAR_SPECS[ratio].speedGear;
        partMeshes.get(id).rotation.x += outputRotation(ratio, baseSpin);
      }
    }

    // Animate particles along power-flow chain curve.
    flowTime += dt * (runState === 'running' ? 0.55 : 0.15);
    flowParticles.forEach((p, idx) => {
      p.visible = Boolean(chainCurve && runState === 'running');
      if (p.visible) {
        const u = (flowTime + idx / flowParticles.length) % 1;
        p.position.copy(chainCurve.getPoint(u));
      }
    });

    // Update projected HTML labels.
    if(showLabels)drawLabels(camera,entry=>seqSet.has(entry.id));
    return true;
  });

  return {
    reset: studio.reset,
    sync: studio.invalidate,
    setCaseMode,
    setLabels,
    parts: TRANSMISSION_PARTS.map((p) => p.label),
    dispose: () => {
      window.removeEventListener('wiroto:env-change', onEnvChange);
      dom.removeEventListener('pointerleave', clearHover);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      tooltip.remove();
      overlay.remove();
      rebuildChain([]);
      gridHelper.geometry?.dispose?.();
      if (Array.isArray(gridHelper.material)) gridHelper.material.forEach((m) => m.dispose());
      else gridHelper.material?.dispose?.();
      floorMat.dispose();
      for (const item of disposables) {
        try { item.dispose?.(); } catch {}
      }
      studio.dispose();
    },
  };
}
