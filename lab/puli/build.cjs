const fs=require('fs'), read=p=>fs.readFileSync(p,'utf8');
const html=read('viewer.html.in').replace('CORE64',()=>fs.readFileSync('../../vendor/three.core.min.js').toString('base64')).replace('MODULE64',()=>fs.readFileSync('../../vendor/three.module.min.js').toString('base64')).replace('GLB64',()=>fs.readFileSync('puli.glb').toString('base64')).replace('LICENSE_TEXT',()=>read('../../vendor/LICENSE'));
fs.writeFileSync('Puli-AC.html',html)
