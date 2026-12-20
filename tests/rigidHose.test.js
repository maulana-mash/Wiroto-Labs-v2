import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { Vector3 } from '../vendor/three.module.min.js';

test('AC05 selang pengisian melewati depan rangka dan ujung menempel saat tabung dibalik', async () => {
  const hook=registerHooks({resolve(id,ctx,next){
    if(id==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(id,ctx);
  }});
  try {
    const {buildRigidHoseMesh}=await import('../src/scene/rigidHose.js');
    // Local GLB coordinates in metres, at the service model's display scale.
    const scale=4.1;
    const pStart=new Vector3(-.306,.934,.101).multiplyScalar(scale);
    for(const y of [.07225+.425,.07225+.484-.425]){
      const pEnd=new Vector3(-1.79,y,.283).multiplyScalar(scale);
      const {curve,group}=buildRigidHoseMesh({
        pStart,pEnd,dirStart:new Vector3(0,-.12,1).normalize(),dirEnd:new Vector3(0,0,1),
        color:0xe9a129,stiffness:.075*scale,clearanceZ:.486*scale,lift:.22,radius:.034,
      });
      assert.ok(curve.getPoint(0).distanceTo(pStart)<1e-6);
      assert.ok(curve.getPoint(1).distanceTo(pEnd)<1e-6);
      const atPost=curve.getPoints(160).filter(point=>Math.abs(point.x/scale+.51)<.03);
      assert.ok(atPost.length>0);
      for(const pt of atPost)assert.ok(pt.z-.034 > .295*scale);
      group.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose()});
    }
  }finally{hook.deregister()}
});
