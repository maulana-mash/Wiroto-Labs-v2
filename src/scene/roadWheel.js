import * as T from 'three';

// Diameter 2 local units. Rotate the parent about the axle, never its tread.
export function roadWheel({ghost=false}={}){
  const wheel=new T.Group();
  const rubber=new T.MeshStandardMaterial({color:0x20252d,roughness:.84});
  const rim=new T.MeshStandardMaterial({color:0xd3dbe5,metalness:.52,roughness:.3});
  const dark=new T.MeshStandardMaterial({color:0x3a4756,metalness:.46,roughness:.42});
  if(ghost)for(const m of [rubber,rim,dark])Object.assign(m,{transparent:true,opacity:.19,depthWrite:false});
  function revolve(coords,mat){
    const geo=new T.LatheGeometry(coords.map(([r,z])=>new T.Vector2(r,z)),ghost?36:72);
    geo.rotateX(Math.PI/2);
    const part=new T.Mesh(geo,mat);wheel.add(part);
  }
  revolve([[.64,-.29],[.69,-.32],[.78,-.337],[.88,-.31],[.952,-.27],[.982,-.21],
    [.982,.21],[.952,.27],[.88,.31],[.78,.337],[.69,.32],[.64,.29],[.64,-.29]],rubber);
  revolve([[.62,-.31],[.66,-.31],[.66,.31],[.61,.31],[.59,.28],[.59,-.29],[.62,-.31]],rim);
  function circle(r,width,z,mat){
    const m=new T.Mesh(new T.CylinderGeometry(r,r,width,32).rotateX(Math.PI/2),mat);
    m.position.z=z; wheel.add(m);
  }
  circle(.17,.48,0,dark);
  circle(.09,.5,0,rim);
  const temp=new T.Object3D();
  function repeat(n,g,mat,place){
    const inst=new T.InstancedMesh(g,mat,n);
    for(let i=0;i<n;i++){
      temp.rotation.set(0,0,0);temp.position.set(0,0,0);
      place(i,temp);
      temp.updateMatrix(); inst.setMatrixAt(i,temp.matrix);
    }
    wheel.add(inst);
  }
  repeat(10,new T.BoxGeometry(.082,.51,.092),rim,(i,o)=>{
    const a=i*Math.PI*2/5;
    o.rotation.z=a;o.translateY(.376);o.position.z=i<5?.214:-.214;
    o.rotateZ(.14);
  });
  if(!ghost){
    repeat(10,new T.CylinderGeometry(.022,.022,.033,6).rotateX(Math.PI/2),rim,(i,o)=>{
      o.rotation.z=i*Math.PI*2/5;o.translateY(.126);o.position.z=i<5?.253:-.253;
    });
    repeat(240,new T.BoxGeometry(.076,.027,.118),rubber,(i,o)=>{
      const row=i%4;
      o.rotation.z=(Math.floor(i/4)+.25*(row%2))*Math.PI/30;
      o.translateY(.986);o.position.z=(row-1.5)*.13;o.rotateY(row<2?.35:-.35);
    });
    for(const side of [-1,1]){
      const mark=new T.Mesh(new T.CapsuleGeometry(.032,.135,4,10),new T.MeshStandardMaterial({color:0xffb21f}));
      mark.position.set(0,.822,side*.322);wheel.add(mark);
      for(const radius of [.71,.895]){
        const bead=new T.Mesh(new T.TorusGeometry(radius,.009,6,64),dark);
        bead.position.z=side*.316;
        wheel.add(bead);
      }
    }
  }
  return wheel;
}
