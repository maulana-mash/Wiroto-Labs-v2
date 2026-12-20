import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {applyStudioEnvironment, getSavedEnv} from '../core/environment.js';

// Mechanical assets use mm. The display scale of a complete group may be
// adjusted independently for inspection or an illustrative bench layout.
export const MM_PER_UNIT = 100;
export const mm = value => value / MM_PER_UNIT;
export const materialTypes = {
  steel:[0x9cafbd,.48,.32], alloy:[0xd5e1e8,.38,.34], dark:[0x344454,.32,.45],
  rubber:[0x202a33,.02,.9], friction:[0x62524a,.05,.81], copper:[0xcd7539,.44,.36],
  plastic:[0x235b79,.06,.53], glass:[0x98dbe9,.04,.2,.42], paint:[0xc34133,.24,.38],
  driven:[0x148779,.26,.42], input:[0xe79e39,.32,.41]
};

export function materialBank() {
  const bank=new Map();
  return key=>{
    if(bank.has(key))return bank.get(key);
    const [color,metalness,roughness,opacity=1]=materialTypes[key] || [key,.29,.48];
    const mat=new T.MeshStandardMaterial({color,metalness,roughness,opacity,transparent:opacity<1,depthWrite:opacity===1});
    bank.set(key,mat);
    return mat;
  };
}

export function mountStudio(host,place) {
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  const camera=new T.PerspectiveCamera(34,1,.05,100);
  const scene=new T.Scene();
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enablePan=false;
  controls.minDistance=3;
  controls.maxDistance=36;
  const sun=new T.DirectionalLight(0xffffff,2.8);
  sun.position.set(4,7,6);
  const hemi=new T.HemisphereLight(0xffffff,0xacbfd4,2.1);
  scene.add(sun,hemi);
  applyStudioEnvironment(scene,{sun,hemi},getSavedEnv());
  host.append(renderer.domElement);
  let dirty=true,active=true,last=0,frame,update;
  const invalidate=()=>{dirty=true;};
  const onEnv=(e)=>{
    applyStudioEnvironment(scene,{sun,hemi},e.detail?.preset || getSavedEnv());
    invalidate();
  };
  window.addEventListener('wiroto:env-change',onEnv);
  function reset(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w || !h)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5,Math.sqrt(1800000/(w*h))));
    renderer.setSize(w,h,false);
    camera.clearViewOffset();
    const panel=host.parentElement?.querySelector('.hud-panel:not([hidden])');
    const left=w>=740 && panel ? panel.offsetWidth+20 : 0;
    const bottom=w<740 && panel ? panel.offsetHeight+12 : 0;
    const usableH=Math.max(100,h-148-bottom);
    camera.aspect=(w-left)/usableH;
    camera.updateProjectionMatrix();
    controls.target.set(0,0,0);
    place(camera,controls);
    // Compose in the unobstructed part of the full-size WebGL surface.
    const aspect=camera.aspect;
    camera.setViewOffset(w-left,usableH,-left,-58,w,h);
    camera.aspect=aspect;
    camera.updateProjectionMatrix();
    controls.update();invalidate();
  }
  host.addEventListener('framing',reset);
  const size=new ResizeObserver(reset);
  size.observe(host);
  const visibility=new IntersectionObserver(([e])=>{active=e.isIntersecting;invalidate();});
  visibility.observe(host);
  controls.addEventListener('change',invalidate);
  function draw(now) {
    frame=requestAnimationFrame(draw);
    if(!active || document.hidden || now-last<30)return;
    const dt=Math.min(.08,(now-last)/1000);
    last=now;
    const paint=update(dt,now,dirty);
    if(dirty || paint) renderer.render(scene,camera);
    dirty=false;
  }
  let disposed=false;
  const pageHide=e=>{if(!e.persisted)dispose()};
  function dispose(){
    if(disposed)return;
    disposed=true;
    window.removeEventListener('pagehide',pageHide);
    host.removeEventListener('framing',reset);
    window.removeEventListener('wiroto:env-change',onEnv);
    cancelAnimationFrame(frame);size.disconnect();visibility.disconnect();controls.dispose();
    const resources=new Set();
    scene.traverse(o=>{
      if(o.geometry && !o.geometry.userData?.sharedAsset)resources.add(o.geometry);
      if(o.isInstancedMesh)resources.add(o);
      for(const m of [o.material].flat())if(m && !m.userData?.sharedAsset){
        resources.add(m);
        if(m.map && !m.map.userData?.sharedAsset)resources.add(m.map);
      }
    });
    for(const r of resources)r.dispose();
    renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
  }
  window.addEventListener('pagehide',pageHide);
  return {scene,camera,controls,reset,invalidate,dispose,start(fn){
    update=fn;reset();frame=requestAnimationFrame(draw);
  }};
}
