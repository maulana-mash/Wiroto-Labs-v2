import * as T from '../../vendor/three.module.min.js';
import fs from 'node:fs';
const src=fs.readFileSync('Puli-AC.html','utf8');
const models=Function('T',src.slice(src.indexOf('const mat=new'),src.indexOf('let x=.92'))+';return [three(),sculta()]')(T);
for(const m of models){
let tris=0,meshes=0;
m.traverse(o=>{if(o.geometry){meshes++;const g=o.geometry;tris+=(g.index||g.attributes.position).count/3}});
console.log(new T.Box3().setFromObject(m),tris,meshes);
}
const S=1152;
for(const [id,model] of models.entries()){
const rgb=Buffer.alloc(S*S*3),depth=new Float32Array(S*S).fill(-999);
for(let i=0;i<S*S;i++)rgb.set([24,33,43],i*3);
const rot=new T.Euler(.92,-.38,0,'YXZ');
model.traverse(({geometry:g})=>{
 if(!g)return;
 const pos=[],norm=[];
 for(let i=0;i<g.attributes.position.count;i++){
 const p=new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyEuler(rot),k=1950/(252-p.z);
 pos.push([S/2+k*p.x,S/2-k*p.y,p.z]);
 norm.push(new T.Vector3().fromBufferAttribute(g.attributes.normal,i).applyEuler(rot))}
 for(let i=0;i<(g.index||g.attributes.position).count;i+=3){
 const [a,b,c]=[0,1,2].map(j=>g.index?g.index.getX(i+j):i+j);
 const [x,y,z]=pos[a],[X,Y,Z]=pos[b],[u,v,w]=pos[c],d=(X-x)*(v-y)-(Y-y)*(u-x);
 if(d>=0)continue;
 for(let j=Math.ceil(Math.min(y,Y,v));j<=Math.max(y,Y,v);j++)for(let h=Math.ceil(Math.min(x,X,u));h<=Math.max(x,X,u);h++){
 const f=((h-x)*(v-y)-(j-y)*(u-x))/d,t=((j-y)*(X-x)-(h-x)*(Y-y))/d,l=1-f-t;
 if(Math.min(l,f,t)<-1e-7)continue;
 const q=j*S+h,D=z*l+Z*f+w*t;if(D<=depth[q])continue;depth[q]=D;
 const n=norm[a].clone().multiplyScalar(l).addScaledVector(norm[b],f).addScaledVector(norm[c],t).normalize();
 const bright=53+40*n.y+80*Math.max(0,n.z*.65-n.x*.5+n.y*.55)+95*Math.pow(Math.max(0,n.z*.85-n.x*.38+n.y*.36),18)+55*Math.max(0,n.x);
 rgb.set([.9,1,1.1].map(k=>Math.min(255,k*bright)),3*q)
 }
 }
});
fs.writeFileSync(process.env.TEMP+'/puli'+id+'.rgb',rgb)
}
