import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {Box3,Group,PerspectiveCamera} from '../vendor/three.module.min.js';
import {assemblies,decodeModel} from '../src/scene/scultaModels.js';
import {surfaceMap} from '../src/scene/partMarkers.js';

// Match the browser import map for the offline Three.js assets.
const files={'three':'three.module.min.js','three/addons/controls/OrbitControls.js':'OrbitControls.js',
  'three/addons/environments/RoomEnvironment.js':'RoomEnvironment.js'};
const hooks=registerHooks({resolve(id,ctx,next){
  if(!Object.hasOwn(files,id)) return next(id,ctx);
  return {shortCircuit:true,url:new URL('../vendor/'+files[id],import.meta.url).href};
}});
const {ComponentInspector3D,groupAssembly,proceduralAC}=await import('../src/scene/componentInspector3D.js');
const {MechanicalInspection}=await import('../src/scene/mechanicalInspection.js');
hooks.deregister();

const builders={ac_blower:'Blower',ac_evaporator:'Evaporator',ac_panel:'Panel',ac_condenser:'Condenser'};
function build(id) {
  if(assemblies[id]){
    const data=readFileSync(new URL('../assets/models/'+id+'.glb',import.meta.url));
    return decodeModel(id,new Uint8Array(data).buffer);
  }
  const owner=Object.assign(Object.create(ComponentInspector3D.prototype),{
    parts:new Group(),shellMeshes:[],glassMaterials:[],exploded:new Group(),_addLabel(){}
  });
  owner['_buildAc'+builders[id]+'Model']();
  return groupAssembly(id,owner.parts);
}

for(const [id,spec] of Object.entries({...assemblies,...proceduralAC})){
  test('Inspection • '+id+' • three views, 10/50/100%, focus and reset',()=>{
    const model=build(id);
    const bounds=new Map(model.children.map(part=>[part,new Box3().setFromObject(part)]));
    for(const box of bounds.values())assert.ok(!box.isEmpty());
    const rig=Object.assign(Object.create(MechanicalInspection.prototype),{
      model,spec,bounds,focus:null,stage:{clientWidth:360,clientHeight:320}
    });
    const camera=new PerspectiveCamera(36,360/320,.1,100);
    for(const [axis,xyz] of [['z',[0,0,6.8]],['x',[6.8,0,0]],['perspective',[3.6,2.3,5.6]]]){
      camera.position.set(...xyz);camera.lookAt(0,0,0);camera.updateMatrixWorld();
      rig.endView=axis===spec.axis;
      for(const progress of [.1,.5,1]){
        rig.progress=progress;
        rig.layout();model.updateMatrixWorld(true);
        const ids=surfaceMap(model.children,camera,108,96);
        assert.ok(ids.some(n=>n>0),'projected surface should be visible');
        assert.ok(ids.every(n=>n<=model.children.length));
        if(rig.endView && progress===1) for(let i=1;i<=model.children.length;i++)
          assert.ok(ids.includes(i),'missing separated part '+i);
      }
    }
    for(const part of model.children){
      rig.focus=part.name;
      model.children.forEach(p=>p.visible=p===part);
      rig.layout();model.updateMatrixWorld(true);
      const ids=new Set(surfaceMap(model.children,camera,108,96));
      ids.delete(0);
      assert.deepEqual([...ids],[model.children.indexOf(part)+1]);
    }
    rig.focus=null;rig.progress=0;
    model.children.forEach(p=>p.visible=true);
    rig.layout();
    assert.ok(model.children.every(p=>p.position.length()===0));
  });
}
