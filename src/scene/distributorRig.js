// src/scene/distributorRig.js
// Reusable conventional breaker-point distributor 3D assembly (+ optional coil, plug wires & 4 spark plugs).
import * as THREE from 'three';

const FIRING_TOWER_ANGLES = [
  Math.PI * 0.25,  // Sil. 1
  Math.PI * 1.75,  // Sil. 2 (fires 4th -> 1-3-4-2)
  Math.PI * 0.75,  // Sil. 3 (fires 2nd)
  Math.PI * 1.25,  // Sil. 4 (fires 3rd)
];

function tagRole(obj, role, extra = {}) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.userData = { ...child.userData, role, ...extra };
    }
  });
}

export function createDistributorRig({ includeCoilAndPlugs = false } = {}) {
  const root = new THREE.Group();
  root.name = 'distributor_rig';

  const ownedGeos = [];
  const ownedMats = [];
  const trackGeo = (g) => { ownedGeos.push(g); return g; };
  const trackMat = (m) => { ownedMats.push(m); return m; };

  // Materials
  const aluMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2cbd4, metalness: 0.72, roughness: 0.34 }));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.80, roughness: 0.28 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.36 }));
  const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd4a24c, metalness: 0.82, roughness: 0.28 }));
  const copperMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb87333, metalness: 0.76, roughness: 0.32 }));
  const bakeliteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4a2518, metalness: 0.08, roughness: 0.42, transparent: true, opacity: 1 }));
  const rotorBakeliteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b2c1a, metalness: 0.05, roughness: 0.38 }));
  const ceramicMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.04, roughness: 0.24 }));
  const rubberMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.04, roughness: 0.82 }));
  const coilBodyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.35 }));
  const coilTopMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7f1d1d, metalness: 0.08, roughness: 0.38 }));
  const pointSparkMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  const pointSparkCoreMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
  const plugSparkMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));

  // 1. Drive shaft + helical drive gear (spins at 1/2 crank RPM)
  const shaftGroup = new THREE.Group();
  shaftGroup.name = 'distributor_shaft';
  root.add(shaftGroup);

  const driveShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 16)), steelMat);
  driveShaft.position.y = -0.025;
  shaftGroup.add(driveShaft);

  // Helical drive gear at bottom of shaft
  const gearHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.036, 20)), darkSteelMat);
  gearHub.position.y = -0.118;
  shaftGroup.add(gearHub);
  const toothGeo = trackGeo(new THREE.BoxGeometry(0.008, 0.034, 0.009));
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    const t = new THREE.Mesh(toothGeo, steelMat);
    t.position.set(Math.cos(a) * 0.027, -0.118, Math.sin(a) * 0.027);
    t.rotation.y = -a;
    t.rotation.z = 0.32;
    shaftGroup.add(t);
  }

  // 2. Cast aluminum housing body + open breaker-plate bowl
  const housingGroup = new THREE.Group();
  housingGroup.name = 'distributor_housing';
  root.add(housingGroup);

  const lowerBarrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.024, 0.11, 24)), aluMat);
  lowerBarrel.position.y = -0.038;
  housingGroup.add(lowerBarrel);

  const mountFlange = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.014, 24)), aluMat);
  mountFlange.position.y = -0.068;
  housingGroup.add(mountFlange);

  const flangeEarGeo = trackGeo(new THREE.BoxGeometry(0.038, 0.012, 0.032));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(flangeEarGeo, aluMat);
    ear.position.set(side * 0.058, -0.068, 0);
    housingGroup.add(ear);
    const bolt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.018, 6)), steelMat);
    bolt.position.set(side * 0.064, -0.062, 0);
    housingGroup.add(bolt);
  }

  // Bowl outer rim (open at top so breaker plate & points are visible when cap opens)
  const bowlOuter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.076, 0.066, 0.052, 28, 1, true)), aluMat);
  bowlOuter.position.y = 0.04;
  bowlOuter.material = trackMat(aluMat.clone());
  bowlOuter.material.side = THREE.DoubleSide;
  housingGroup.add(bowlOuter);

  const bowlFloor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.066, 0.012, 28)), darkSteelMat);
  bowlFloor.position.y = 0.018;
  housingGroup.add(bowlFloor);

  const rimLip = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.075, 0.005, 10, 32)), aluMat);
  rimLip.rotation.x = Math.PI / 2;
  rimLip.position.y = 0.066;
  housingGroup.add(rimLip);

  // Side spring clip anchors
  const clipAnchorGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.026, 0.018));
  for (const side of [-1, 1]) {
    const anchor = new THREE.Mesh(clipAnchorGeo, steelMat);
    anchor.position.set(side * 0.077, 0.054, 0);
    housingGroup.add(anchor);
  }

  // 3. Vacuum Advance Pod on -X side
  const vacGroup = new THREE.Group();
  vacGroup.name = 'vacuum_advancer';
  housingGroup.add(vacGroup);

  const vacPod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.030, 0.028, 0.026, 20)), aluMat);
  vacPod.rotation.z = Math.PI / 2;
  vacPod.position.set(-0.106, 0.034, -0.02);
  vacGroup.add(vacPod);
  const vacCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.030, 0.012, 20)), steelMat);
  vacCap.rotation.z = Math.PI / 2;
  vacCap.position.set(-0.122, 0.034, -0.02);
  vacGroup.add(vacCap);
  const vacRod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.048, 8)), steelMat);
  vacRod.rotation.z = Math.PI / 2;
  vacRod.position.set(-0.078, 0.034, -0.02);
  vacGroup.add(vacRod);
  const vacNipple = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 10)), brassMat);
  vacNipple.rotation.z = Math.PI / 2;
  vacNipple.position.set(-0.136, 0.034, -0.02);
  vacGroup.add(vacNipple);

  // 4. 4-Lobe Cam (spins on shaftGroup)
  const camShape = new THREE.Shape();
  const camSteps = 64;
  for (let i = 0; i <= camSteps; i += 1) {
    const a = (i / camSteps) * Math.PI * 2;
    const lobe = Math.pow(Math.max(0, Math.cos(a * 2)), 4); // 4 lobes around 2*PI
    const r = 0.0185 + 0.0075 * lobe;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) camShape.moveTo(px, py);
    else camShape.lineTo(px, py);
  }
  const camGeo = trackGeo(new THREE.ExtrudeGeometry(camShape, { depth: 0.034, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2 }));
  camGeo.rotateX(Math.PI / 2);
  camGeo.translate(0, 0.068, 0);
  const camMesh = new THREE.Mesh(camGeo, darkSteelMat);
  camMesh.name = 'cam_4lobe';
  shaftGroup.add(camMesh);

  // 5. Breaker Points (Platina) inside breaker plate
  const pointsGroup = new THREE.Group();
  pointsGroup.name = 'breaker_points';
  housingGroup.add(pointsGroup);

  const plate = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.005, 24)), steelMat);
  plate.position.y = 0.032;
  pointsGroup.add(plate);

  // Stationary contact + adjusting screw
  const fixedBracket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.016, 0.016)), steelMat);
  fixedBracket.position.set(0.038, 0.044, 0.018);
  pointsGroup.add(fixedBracket);
  const fixedContact = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 12)), brassMat);
  fixedContact.rotation.x = Math.PI / 2;
  fixedContact.position.set(0.029, 0.046, 0.008);
  pointsGroup.add(fixedContact);
  const adjScrew = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.012, 10)), brassMat);
  adjScrew.position.set(0.046, 0.056, 0.022);
  pointsGroup.add(adjScrew);

  // Pivoting movable breaker arm + rubbing block
  const armPivot = new THREE.Group();
  armPivot.name = 'breaker_arm_pivot';
  armPivot.position.set(0.018, 0.046, -0.042);
  pointsGroup.add(armPivot);

  const pivotPin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.018, 10)), brassMat);
  armPivot.add(pivotPin);
  const armBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, 0.012, 0.056)), copperMat);
  armBar.position.set(0.006, 0, 0.026);
  armBar.rotation.y = 0.24;
  armPivot.add(armBar);
  const rubbingBlock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.012, 0.010)), rotorBakeliteMat);
  rubbingBlock.position.set(-0.003, 0, 0.034);
  armPivot.add(rubbingBlock);
  const movableContact = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 12)), brassMat);
  movableContact.rotation.x = Math.PI / 2;
  movableContact.position.set(0.014, 0, 0.044);
  armPivot.add(movableContact);

  // Contact arcing flash (visible when condenser disconnected & points open)
  const sparkCluster = new THREE.Group();
  sparkCluster.name = 'point_arc_flash';
  sparkCluster.position.set(0.034, 0.048, 0.004);
  const arcOuter = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.011, 10, 10)), pointSparkMat);
  const arcCore = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0055, 8, 8)), pointSparkCoreMat);
  sparkCluster.add(arcOuter, arcCore);
  sparkCluster.visible = false;
  pointsGroup.add(sparkCluster);

  // 6. Condenser canister on +X/+Z side of housing
  const condenserGroup = new THREE.Group();
  condenserGroup.name = 'distributor_condenser';
  housingGroup.add(condenserGroup);

  const condMat = trackMat(aluMat.clone());
  condMat.transparent = true;
  condMat.opacity = 1;
  const condBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.042, 18)), condMat);
  condBody.rotation.x = Math.PI / 2;
  condBody.position.set(0.088, 0.040, 0.022);
  condenserGroup.add(condBody);
  const condCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 16)), brassMat);
  condCap.rotation.x = Math.PI / 2;
  condCap.position.set(0.088, 0.040, 0.045);
  condenserGroup.add(condCap);
  const condWireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.088, 0.042, 0.046),
    new THREE.Vector3(0.072, 0.062, 0.042),
    new THREE.Vector3(0.052, 0.056, 0.022),
  ]);
  const condWire = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(condWireCurve, 12, 0.0028, 6, false)), rubberMat);
  condenserGroup.add(condWire);

  // 7. Rotor arm on top of shaft
  const rotorGroup = new THREE.Group();
  rotorGroup.name = 'distributor_rotor';
  rotorGroup.position.y = 0.076;
  shaftGroup.add(rotorGroup);

  const rotorHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.020, 0.022, 0.018, 18)), rotorBakeliteMat);
  rotorGroup.add(rotorHub);
  const rotorArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.054, 0.012, 0.016)), rotorBakeliteMat);
  rotorArm.position.set(0.024, 0.004, 0);
  rotorGroup.add(rotorArm);
  const rotorBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.003, 0.010)), brassMat);
  rotorBlade.position.set(0.032, 0.011, 0);
  rotorGroup.add(rotorBlade);
  const rotorCenterBtn = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 12)), brassMat);
  rotorCenterBtn.position.set(0, 0.011, 0);
  rotorGroup.add(rotorCenterBtn);

  // 8. Distributor Cap (3 modes: closed / transparent / open)
  const capGroup = new THREE.Group();
  capGroup.name = 'distributor_cap';
  root.add(capGroup);

  const capBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.074, 0.078, 0.068, 28)), bakeliteMat);
  capBase.position.y = 0.100;
  capGroup.add(capBase);
  const capDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.48)), bakeliteMat);
  capDome.scale.set(1, 0.44, 1);
  capDome.position.y = 0.132;
  capGroup.add(capDome);

  // Central HT coil tower
  const centerTower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.052, 16)), bakeliteMat);
  centerTower.position.y = 0.172;
  capGroup.add(centerTower);
  const centerBoot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.022, 14)), rubberMat);
  centerBoot.position.y = 0.194;
  capGroup.add(centerBoot);

  // 4 outer spark-plug towers + inner brass electrodes
  const towerPositions = FIRING_TOWER_ANGLES.map((angle, i) => {
    const r = 0.048;
    const tx = Math.cos(angle) * r;
    const tz = Math.sin(angle) * r;
    const tower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.014, 0.044, 14)), bakeliteMat);
    tower.position.set(tx, 0.162, tz);
    capGroup.add(tower);
    const pin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.028, 10)), brassMat);
    pin.position.set(tx * 1.12, 0.095, tz * 1.12);
    capGroup.add(pin);
    return { index: i, localTip: new THREE.Vector3(tx, 0.184, tz) };
  });

  // Two side clips on cap
  const clipGeo = trackGeo(new THREE.BoxGeometry(0.008, 0.056, 0.012));
  for (const side of [-1, 1]) {
    const clip = new THREE.Mesh(clipGeo, steelMat);
    clip.position.set(side * 0.078, 0.088, 0);
    capGroup.add(clip);
  }
  tagRole(capGroup, 'distributorCap');

  // 9. Optional Coil + 4 Spark Plugs + 4 clickable plug wires (for EN04 Detail view)
  const plugMeshes = [];
  const plugWireGroups = [];
  const plugSparks = [];
  let coilWireMesh = null;

  if (includeCoilAndPlugs) {
    // Ignition Coil mounted on -X side
    const coilGroup = new THREE.Group();
    coilGroup.name = 'ignition_coil';
    coilGroup.position.set(-0.24, 0.04, -0.02);
    root.add(coilGroup);

    const coilCyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 22)), coilBodyMat);
    coilGroup.add(coilCyl);
    const coilTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.041, 0.041, 0.024, 22)), coilTopMat);
    coilTop.position.y = 0.088;
    coilGroup.add(coilTop);
    const coilTower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.019, 0.052, 16)), coilTopMat);
    coilTower.position.y = 0.118;
    coilGroup.add(coilTower);
    const bracket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.098, 0.036, 0.014)), steelMat);
    bracket.position.set(0, -0.02, -0.042);
    coilGroup.add(bracket);
    for (const sx of [-0.024, 0.024]) {
      const stud = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.020, 10)), brassMat);
      stud.position.set(sx, 0.104, 0.016);
      coilGroup.add(stud);
    }

    const coilCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24, 0.184, -0.02),
      new THREE.Vector3(-0.18, 0.255, 0.01),
      new THREE.Vector3(-0.07, 0.245, 0.01),
      new THREE.Vector3(0, 0.204, 0),
    ]);
    coilWireMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(coilCurve, 24, 0.0055, 8, false)), rubberMat);
    coilWireMesh.name = 'ht_coil_wire';
    root.add(coilWireMesh);

    // Steel spark-plug test rail + 4 spark plugs
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.022, 0.056)), darkSteelMat);
    rail.position.set(0, -0.09, 0.22);
    root.add(rail);

    for (let i = 0; i < 4; i += 1) {
      const px = (i - 1.5) * 0.11;
      const pz = 0.22;
      const pGroup = new THREE.Group();
      pGroup.name = `spark_plug_${i + 1}`;
      pGroup.position.set(px, -0.042, pz);
      root.add(pGroup);

      // Threaded lower barrel + hex nut + white ceramic ribbed insulator
      const thread = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.036, 12)), steelMat);
      thread.position.y = -0.056;
      const hex = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.018, 6)), aluMat);
      hex.position.y = -0.028;
      const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.012, 0.072, 16)), ceramicMat);
      body.position.y = 0.016;
      const ribGeo = trackGeo(new THREE.TorusGeometry(0.0125, 0.0022, 6, 16));
      for (let r = 0; r < 4; r += 1) {
        const rib = new THREE.Mesh(ribGeo, ceramicMat);
        rib.rotation.x = Math.PI / 2;
        rib.position.y = 0.004 + r * 0.013;
        pGroup.add(rib);
      }
      const term = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.018, 10)), brassMat);
      term.position.y = 0.060;
      const gndEl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.003, 0.005)), steelMat);
      gndEl.position.set(0.004, -0.082, 0);
      const centerEl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0022, 0.0022, 0.012, 8)), brassMat);
      centerEl.position.y = -0.075;

      const spArc = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.012, 10, 10)), plugSparkMat);
      spArc.position.set(0, -0.078, 0);
      spArc.visible = false;
      plugSparks.push(spArc);

      pGroup.add(thread, hex, body, term, gndEl, centerEl, spArc);
      plugMeshes.push(pGroup);

      // Clickable high-tension plug wire from cap tower to spark plug boot
      const tPos = towerPositions[i].localTip;
      const wireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.08, transparent: true, opacity: 1 }));
      const connectedCurve = new THREE.CatmullRomCurve3([
        tPos.clone(),
        new THREE.Vector3(tPos.x * 1.4, 0.23, tPos.z + 0.06),
        new THREE.Vector3(px, 0.14, pz - 0.03),
        new THREE.Vector3(px, 0.034, pz),
      ]);
      const wireMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(connectedCurve, 20, 0.0048, 8, false)), wireMat);
      const boot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.010, 0.012, 0.028, 12)), rubberMat);
      boot.position.set(px, 0.026, pz);

      const wireGroup = new THREE.Group();
      wireGroup.name = `plug_wire_${i + 1}`;
      wireGroup.add(wireMesh, boot);
      tagRole(wireGroup, 'plugWire', { index: i });
      root.add(wireGroup);
      plugWireGroups.push({ group: wireGroup, mesh: wireMesh, boot, mat: wireMat });
    }
  }

  let capMode = 'closed';
  let capLerp = 0; // 0 = closed/transparent seated, 1 = open lifted

  function setCapMode(mode) {
    if (!['closed', 'transparent', 'open'].includes(mode)) return;
    capMode = mode;
    if (mode === 'transparent') {
      bakeliteMat.opacity = 0.24;
      bakeliteMat.depthWrite = false;
    } else {
      bakeliteMat.opacity = 1;
      bakeliteMat.depthWrite = true;
    }
  }

  function update(state = {}, dt = 0.016) {
    const crankDeg = Number(state.crankDeg) || 0;
    const camRad = (crankDeg * Math.PI) / 360;
    shaftGroup.rotation.y = camRad;

    // Smoothly lift & tilt cap when open
    const targetLift = capMode === 'open' ? 1 : 0;
    capLerp += (targetLift - capLerp) * Math.min(1, dt * 9);
    capGroup.position.set(capLerp * 0.048, capLerp * 0.142, capLerp * 0.088);
    capGroup.rotation.set(-capLerp * 0.42, 0, capLerp * 0.10);
    if (coilWireMesh) coilWireMesh.visible = capLerp < 0.25;

    // Breaker arm swings open cleanly based on gap setting when cam lobe lifts rubbing block
    const gapMm = Number(state.pointGapMm ?? 0.45);
    const armOpenAngle = state.pointsOpen && gapMm >= 0.15
      ? (0.05 + gapMm * 0.28)
      : 0;
    armPivot.rotation.y = armOpenAngle;

    // Contact arcing flash at points when condenser is disconnected
    sparkCluster.visible = Boolean(state.pointArcing);
    if (sparkCluster.visible) {
      const pulse = 0.8 + Math.random() * 0.6;
      sparkCluster.scale.setScalar(pulse);
    }

    // Condenser visual connected vs disconnected
    const condOn = state.condenserConnected !== false;
    condenserGroup.position.x = condOn ? 0 : 0.032;
    condMat.opacity = condOn ? 1 : 0.42;
    condWire.visible = condOn;

    // Update optional plug wires & sparks
    if (includeCoilAndPlugs) {
      const wires = state.plugWires || [true, true, true, true];
      const showArches = capLerp < 0.22;
      const firingIdx = Math.floor(((crankDeg % 720) + 720) % 720 / 180);
      const firingOrder = [0, 2, 3, 1]; // 1-3-4-2
      for (let i = 0; i < 4; i += 1) {
        const w = plugWireGroups[i];
        const connected = wires[i] !== false;
        w.mesh.visible = showArches;
        w.mat.opacity = connected ? 1 : 0.26;
        w.group.position.y = connected ? 0 : 0.052;
        const canSpark = state.cylinderBurn
          ? Boolean(state.cylinderBurn[i])
          : Boolean(state.cylinders?.[i]?.spark);
        const isFiringNow = state.cylinders
          ? Boolean(state.cylinders[i]?.spark)
          : (canSpark && firingOrder[firingIdx] === i);
        plugSparks[i].visible = isFiringNow;
      }
    }
  }

  function getPickTargets() {
    const targets = [capGroup];
    for (const w of plugWireGroups) targets.push(w.group);
    return targets;
  }

  function getParts() {
    const list = ['Rumah & Poros', 'Vacuum Advancer', 'Nok 4-Tonjolan & Platina', 'Kondensor', 'Rotor', 'Tutup Distributor'];
    if (includeCoilAndPlugs) list.push('Koil Pengapian', 'Kabel Busi & 4 Busi');
    return list;
  }

  function dispose() {
    for (const g of ownedGeos) g.dispose?.();
    for (const m of ownedMats) m.dispose?.();
  }

  return {
    root,
    capGroup,
    condenserGroup,
    setCapMode,
    getCapMode: () => capMode,
    update,
    getPickTargets,
    getParts,
    dispose,
  };
}

// Companion ignition coil + 4 HT spark-plug leads from distributor cap to cylinder head (engine context).
export function createEngineIgnitionHarness({ distOrigin, distScale, blockCenter, spacing, scaleFactor }) {
  const group = new THREE.Group();
  group.name = 'engine_ignition_harness';

  const geos = [];
  const mats = [];
  const tGeo = (g) => { geos.push(g); return g; };
  const tMat = (m) => { mats.push(m); return m; };

  const coilBodyMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.35 }));
  const coilTopMat = tMat(new THREE.MeshStandardMaterial({ color: 0x7f1d1d, metalness: 0.1, roughness: 0.38 }));
  const steelMat = tMat(new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.78, roughness: 0.3 }));
  const brassMat = tMat(new THREE.MeshStandardMaterial({ color: 0xd4a24c, metalness: 0.82, roughness: 0.28 }));
  const bootMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.82, metalness: 0.05 }));
  const htCoilMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.08 }));

  // Compact ignition coil mounted neatly beside distributor on -X side
  const coilPos = distOrigin.clone().add(new THREE.Vector3(-0.185 * scaleFactor, 0.015 * scaleFactor, -0.025 * scaleFactor));
  const coilGroup = new THREE.Group();
  coilGroup.position.copy(coilPos);
  const coilCyl = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.030 * scaleFactor, 0.030 * scaleFactor, 0.115 * scaleFactor, 20)), coilBodyMat);
  const coilCap = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.029 * scaleFactor, 0.029 * scaleFactor, 0.018 * scaleFactor, 20)), coilTopMat);
  coilCap.position.y = 0.064 * scaleFactor;
  const coilTower = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.010 * scaleFactor, 0.014 * scaleFactor, 0.038 * scaleFactor, 14)), coilTopMat);
  coilTower.position.y = 0.086 * scaleFactor;
  const clampBand = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.032 * scaleFactor, 0.032 * scaleFactor, 0.022 * scaleFactor, 18)), steelMat);
  coilGroup.add(coilCyl, coilCap, coilTower, clampBand);
  for (const sx of [-0.016, 0.016]) {
    const stud = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.004 * scaleFactor, 0.004 * scaleFactor, 0.014 * scaleFactor, 10)), brassMat);
    stud.position.set(sx * scaleFactor, 0.075 * scaleFactor, 0.010 * scaleFactor);
    coilGroup.add(stud);
  }
  group.add(coilGroup);

  const centerCapTip = distOrigin.clone().add(new THREE.Vector3(0, 0.194 * distScale, 0));
  const coilTip = coilPos.clone().add(new THREE.Vector3(0, 0.105 * scaleFactor, 0));
  const htMid = coilTip.clone().lerp(centerCapTip, 0.5).add(new THREE.Vector3(0, 0.075 * scaleFactor, 0.035 * scaleFactor));
  const coilLead = new THREE.Mesh(
    tGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([coilTip, htMid, centerCapTip]), 18, 0.0052 * scaleFactor, 8, false)),
    htCoilMat,
  );
  group.add(coilLead);

  // 4 spark-plug leads from distributor cap towers to front wells of cylinder head
  const plugEntries = [];
  for (let i = 0; i < 4; i += 1) {
    const angle = FIRING_TOWER_ANGLES[i];
    const towerTip = distOrigin.clone().add(new THREE.Vector3(
      Math.cos(angle) * 0.048 * distScale,
      0.184 * distScale,
      Math.sin(angle) * 0.048 * distScale,
    ));
    const plugPos = new THREE.Vector3(
      blockCenter.x + (i - 1.5) * spacing,
      blockCenter.y + 0.275 * scaleFactor,
      blockCenter.z + 0.125 * scaleFactor,
    );
    const arcHigh = new THREE.Vector3(
      towerTip.x * 0.55 + plugPos.x * 0.45,
      Math.max(towerTip.y, plugPos.y) + (0.075 + i * 0.008) * scaleFactor,
      Math.max(towerTip.z, plugPos.z) + 0.035 * scaleFactor,
    );
    const wireMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.72, metalness: 0.08, transparent: true, opacity: 1 }));
    const leadMesh = new THREE.Mesh(
      tGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([towerTip, arcHigh, plugPos.clone().add(new THREE.Vector3(0, 0.02 * scaleFactor, 0.035 * scaleFactor)), plugPos]), 20, 0.0046 * scaleFactor, 8, false)),
      wireMat,
    );
    const boot = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.011 * scaleFactor, 0.013 * scaleFactor, 0.038 * scaleFactor, 12)), bootMat);
    boot.position.copy(plugPos);
    boot.rotation.x = Math.PI * 0.36;

    const pGrp = new THREE.Group();
    pGrp.name = `engine_plug_wire_${i + 1}`;
    pGrp.add(leadMesh, boot);
    tagRole(pGrp, 'plugWire', { index: i });
    group.add(pGrp);
    plugEntries.push({ group: pGrp, leadMesh, boot, mat: wireMat });
  }

  const coilPosTerm = coilPos.clone().add(new THREE.Vector3(-0.016 * scaleFactor, 0.082 * scaleFactor, 0.010 * scaleFactor));
  const coilNegTerm = coilPos.clone().add(new THREE.Vector3(0.016 * scaleFactor, 0.082 * scaleFactor, 0.010 * scaleFactor));
  const distTerm = distOrigin.clone().add(new THREE.Vector3(-0.078 * distScale, 0.045 * distScale, 0.025 * distScale));

  return {
    group,
    coilPosTerm,
    coilNegTerm,
    distTerm,
    update(capMode, plugWires = [true, true, true, true]) {
      const showArches = capMode !== 'open';
      coilLead.visible = showArches;
      for (let i = 0; i < 4; i += 1) {
        const e = plugEntries[i];
        const connected = plugWires[i] !== false;
        e.leadMesh.visible = showArches;
        e.mat.opacity = connected ? 1 : 0.24;
        e.group.position.z = connected ? 0 : 0.035 * scaleFactor;
      }
    },
    getPickTargets() {
      return plugEntries.map((e) => e.group);
    },
    dispose() {
      for (const g of geos) g.dispose?.();
      for (const m of mats) m.dispose?.();
    },
  };
}
