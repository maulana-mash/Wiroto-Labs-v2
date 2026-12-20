// src/scene/rigidHose.js
import * as THREE from 'three';

export function buildRigidHoseMesh({
  pStart,
  dirStart,
  pEnd,
  dirEnd,
  color,
  radius = 0.018,
  stiffness = 0.36,
  lift = 0.12,
  clearanceZ = null,
}) {
  const dist = pStart.distanceTo(pEnd);
  const s = Math.max(0.14, Math.min(dist * 0.5, stiffness));

  const c1 = pStart.clone().addScaledVector(dirStart, s);
  const c2 = pEnd.clone().addScaledVector(dirEnd, s);
  // Leave the ferrules on their own axes. Turn below the front edge
  // only after clearing the worktop and return to the destination port.
  const path=[pStart.clone(),c1];
  if(clearanceZ!==null) {
    const front=Math.max(clearanceZ,c1.z+radius*3,c2.z+radius*3);
    const top=c1.clone().setZ(front);
    const bottom=c2.clone().setZ(front);
    const mid=top.clone().lerp(bottom,.5);
    mid.y+=lift;
    mid.z+=radius*3;
    path.push(top,mid,bottom);
  }else{
    const mid=c1.clone().lerp(c2,.5);
    mid.y+=lift;
    path.push(mid);
  }
  path.push(c2,pEnd.clone());
  const curve = new THREE.CatmullRomCurve3(
    path,
    false,
    'centripetal',
    0.35,
  );
  const geo = new THREE.TubeGeometry(curve, 36, radius, 10, false);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.42,
    metalness: 0.12,
  });

  const group = new THREE.Group();
  const hose = new THREE.Mesh(geo, mat);
  hose.castShadow = true;
  group.add(hose);

  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a24c, metalness: 0.82, roughness: 0.28 });
  const couplerGeo = new THREE.CylinderGeometry(radius * 1.65, radius * 1.65, radius * 3.6, 14);
  for (const [pt, dir] of [[pStart, dirStart], [pEnd, dirEnd]]) {
    const cap = new THREE.Mesh(couplerGeo, brassMat);
    cap.position.copy(pt).addScaledVector(dir, radius * 1.3);
    cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    group.add(cap);
  }
  return { group, curve };
}

function casing(w,h,d,r,mat){
  const profile=new THREE.Shape();
  const x=w/2,y=h/2;
  profile.moveTo(-x+r,-y);
  profile.lineTo(x-r,-y); profile.quadraticCurveTo(x,-y,x,-y+r);
  profile.lineTo(x,y-r); profile.quadraticCurveTo(x,y,x-r,y);
  profile.lineTo(-x+r,y); profile.quadraticCurveTo(-x,y,-x,y-r);
  profile.lineTo(-x,-y+r); profile.quadraticCurveTo(-x,-y,-x+r,-y);
  const geo=new THREE.ExtrudeGeometry(profile,{depth:d-.008,bevelSize:.004,bevelThickness:.004,bevelSegments:3,curveSegments:5});
  return new THREE.Mesh(geo.center(),mat);
}

export function createDigitalScale(position = new THREE.Vector3(0, 0, 0), scale = 1) {
  const group = new THREE.Group();
  group.name = 'ac_digital_scale';
  group.position.copy(position);
  group.scale.setScalar(scale);

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x263240, metalness: 0.35, roughness: 0.45 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xb9c6d2, metalness: 0.65, roughness: 0.32 });

  const base = casing(.46,.052,.46,.017,bodyMat);
  base.position.y = 0.03;
  base.receiveShadow = true;
  base.castShadow = true;
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(.202,.211,.026,48),plateMat);
  plate.position.y = 0.072;
  plate.receiveShadow = true;
  plate.castShadow = true;

  const cvs = document.createElement('canvas');
  cvs.width = 256;
  cvs.height = 96;
  const ctx = cvs.getContext('2d');
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  const lcd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.095),
    new THREE.MeshBasicMaterial({ map: tex }),
  );
  lcd.position.set(0, 0.055, 0.245);
  lcd.rotation.x = -0.35;

  const bezel=casing(.29,.10,.055,.013,bodyMat);
  bezel.rotation.x=lcd.rotation.x;
  bezel.position.set(0,.058,.245);
  lcd.position.set(0,.068,.277);
  group.add(base,plate,bezel,lcd);

  let lastText = '';
  function setGrams(grams) {
    const text = `${Math.round(grams)} g`;
    if (text === lastText) return;
    lastText = text;
    ctx.fillStyle = '#0f2922';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#36d6a8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = '#7bf5cf';
    ctx.font = 'bold 44px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(text, 128, 63);
    tex.needsUpdate = true;
  }
  setGrams(2000);

  return { group, setGrams };
}

export function createRecoveryUnit(position = new THREE.Vector3(0, 0, 0), scale = 1) {
  const group = new THREE.Group();
  group.name = 'ac_recovery_unit';
  group.position.copy(position);
  group.scale.setScalar(scale);

  const metal=(color,metalness=.38)=>new THREE.MeshStandardMaterial({color,metalness,roughness:.36});
  const shell=metal(0x164585), black=metal(0x182536,.15),silver=metal(0xbbc9db), yellow=metal(0xf7b72a);
  function add(m,x,y,z){m.position.set(x,y,z);group.add(m);return m}
  function cyl(r,h,mat,x,y,z,face=false){
    const m=add(new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,32),mat),x,y,z);
    if(face)m.rotation.x=Math.PI/2;
    return m;
  }
  add(casing(.417,.302,.293,.045,shell),0,.188,0);
  add(casing(.367,.259,.032,.023,black),0,.187,.144);
  for(const z of [-.114,.09]){
    add(casing(.43,.317,.039,.048,black),0,.188,z);
    for(const x of [-.158,.158])cyl(.038,.044,black,x,.022,z);
  }
  const grip=new THREE.CatmullRomCurve3([[-.119,.321,0],[-.114,.398,0],[0,.41,0],[.114,.398,0],[.119,.321,0]].map(a=>new THREE.Vector3(...a)));
  group.add(new THREE.Mesh(new THREE.TubeGeometry(grip,24,.019,10,false),black));
  for(const x of [-.099,.016]){
    cyl(.054,.029,silver,x,.244,.165,true);
    cyl(.045,.008,metal(0xf8fafc),x,.244,.181,true);
    const hand=add(casing(.004,.032,.009,.001,black),x-.007,.254,.187);
    hand.rotation.z=.62;
  }
  for(let i=0;i<6;i++)add(casing(.127,.006,.012,.003,silver),-.092,.083+i*.014,.165);
  cyl(.036,.028,black,.103,.108,.17,true);
  cyl(.029,.016,yellow,.103,.108,.191,true);
  // Separate receiver, with a domed shoulder, brass outlet and foot ring.
  cyl(.106,.034,black,-.35,.017,0);
  cyl(.11,.293,silver,-.35,.17,0);
  cyl(.111,.087,yellow,-.35,.27,0);
  const dome=add(new THREE.Mesh(new THREE.SphereGeometry(.11,32,16),yellow),-.35,.315,0);
  dome.scale.y=.51;
  cyl(.03,.068,silver,-.35,.385,0);
  cyl(.043,.017,shell,-.35,.422,0);
  const returnLine=new THREE.CatmullRomCurve3([[-.35,.391,.01],[-.35,.38,.14],[-.257,.25,.17],[-.202,.19,.09]].map(p=>new THREE.Vector3(...p)));
  group.add(new THREE.Mesh(new THREE.TubeGeometry(returnLine,24,.009,8,false),black));

  const ledMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x000000 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), ledMat);
  led.position.set(.121,.244,.165);

  const port = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.06, 14),
    new THREE.MeshStandardMaterial({ color: 0xd4a24c, metalness: 0.82, roughness: 0.25 }),
  );
  port.rotation.x = Math.PI / 2;
  port.position.set(.015,.119,.185);
  port.userData.portId = 'recover';

  group.add(led, port);

  return {
    group,
    portMesh: port,
    setActive(active) {
      ledMat.emissive.setHex(active ? 0x16a34a : 0x000000);
      ledMat.emissiveIntensity = active ? 1.4 : 0;
    },
  };
}
