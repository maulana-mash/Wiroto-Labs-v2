// src/scene/glbLoader.js
import * as THREE from 'three';

const COMPONENT_ARRAY = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
};

const TYPE_SIZE = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT4: 16,
};

function readAccessor(doc, bin, buffer, accessorIndex) {
  const acc = doc.accessors[accessorIndex];
  const view = doc.bufferViews[acc.bufferView];
  const Ctor = COMPONENT_ARRAY[acc.componentType];
  const itemSize = TYPE_SIZE[acc.type];
  if (!Ctor || !itemSize) {
    throw new Error(`Accessor glTF tidak didukung: ${acc.type}/${acc.componentType}`);
  }
  const byteOffset = bin + (view.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = view.byteStride || 0;
  const elemBytes = Ctor.BYTES_PER_ELEMENT;

  if (!stride || stride === itemSize * elemBytes) {
    const arr = new Ctor(buffer, byteOffset, acc.count * itemSize).slice();
    return new THREE.BufferAttribute(arr, itemSize, Boolean(acc.normalized));
  }

  const out = new Ctor(acc.count * itemSize);
  const dv = new DataView(buffer);
  for (let i = 0; i < acc.count; i += 1) {
    const base = byteOffset + i * stride;
    for (let k = 0; k < itemSize; k += 1) {
      const pos = base + k * elemBytes;
      if (acc.componentType === 5126) out[i * itemSize + k] = dv.getFloat32(pos, true);
      else if (acc.componentType === 5123) out[i * itemSize + k] = dv.getUint16(pos, true);
      else if (acc.componentType === 5125) out[i * itemSize + k] = dv.getUint32(pos, true);
      else if (acc.componentType === 5121) out[i * itemSize + k] = dv.getUint8(pos);
      else if (acc.componentType === 5122) out[i * itemSize + k] = dv.getInt16(pos, true);
      else out[i * itemSize + k] = dv.getInt8(pos);
    }
  }
  return new THREE.BufferAttribute(out, itemSize, Boolean(acc.normalized));
}

async function decodeTextures(doc, bin, buffer) {
  if (!doc.textures?.length || !doc.images?.length) return [];
  const decodedImages = await Promise.all(
    doc.images.map(async (img) => {
      if (img.bufferView === undefined) return null;
      const view = doc.bufferViews[img.bufferView];
      const bytes = new Uint8Array(buffer, bin + (view.byteOffset || 0), view.byteLength);
      const blob = new Blob([bytes], { type: img.mimeType || 'image/png' });
      if (typeof createImageBitmap === 'function') {
        return createImageBitmap(blob);
      }
      return null;
    }),
  );
  return doc.textures.map((texDef) => {
    const img = decodedImages[texDef.source];
    if (!img) return null;
    const tex = new THREE.Texture(img);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}

export async function parseStandardGlb(buffer, label = 'model') {
  const dv = new DataView(buffer);
  const u32 = (off) => dv.getUint32(off, true);
  if (u32(0) !== 0x46546c67 || u32(4) !== 2) {
    throw new Error(`Header GLB tidak valid: ${label}`);
  }
  const jsonLen = u32(12);
  if (u32(16) !== 0x4e4f534a) throw new Error(`Chunk JSON hilang: ${label}`);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLen)));
  if (doc.extensionsRequired?.includes('KHR_draco_mesh_compression')) {
    throw new Error(`GLB memakai kompresi Draco (${label}).`);
  }
  const binChunkOffset = 20 + jsonLen;
  const bin = binChunkOffset + 8;

  const textures = await decodeTextures(doc, bin, buffer);
  const materials = (doc.materials || []).map((m) => {
    const pbr = m.pbrMetallicRoughness || {};
    const factor = pbr.baseColorFactor || [0.8, 0.8, 0.8, 1];
    const alphaMode = m.alphaMode || 'OPAQUE';
    const transparent = alphaMode === 'BLEND' || factor[3] < 0.99;
    const mat = new THREE.MeshStandardMaterial({
      name: m.name || '',
      color: new THREE.Color(factor[0], factor[1], factor[2]),
      opacity: factor[3],
      transparent,
      depthWrite: !transparent,
      metalness: pbr.metallicFactor ?? 0.35,
      roughness: pbr.roughnessFactor ?? 0.55,
      side: m.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
    if (alphaMode === 'MASK') mat.alphaTest = m.alphaCutoff ?? 0.5;
    if (m.emissiveFactor) {
      mat.emissive = new THREE.Color(...m.emissiveFactor);
    }
    if (pbr.baseColorTexture && textures[pbr.baseColorTexture.index]) {
      mat.map = textures[pbr.baseColorTexture.index];
    }
    mat.userData.sharedAsset = true;
    return mat;
  });

  const defaultMat = new THREE.MeshStandardMaterial({ color: 0xb0bac5, metalness: 0.3, roughness: 0.55 });
  defaultMat.userData.sharedAsset = true;

  function buildMeshObject(meshIndex, nodeName) {
    const meshDef = doc.meshes[meshIndex];
    const prims = meshDef.primitives || [];
    const holder = prims.length > 1 ? new THREE.Group() : null;
    if (holder) holder.name = nodeName || meshDef.name || `mesh_${meshIndex}`;

    for (let i = 0; i < prims.length; i += 1) {
      const p = prims[i];
      if (p.mode !== undefined && p.mode !== 4) continue;
      const geo = new THREE.BufferGeometry();
      if (p.attributes.POSITION !== undefined) {
        geo.setAttribute('position', readAccessor(doc, bin, buffer, p.attributes.POSITION));
      }
      if (p.attributes.NORMAL !== undefined) {
        geo.setAttribute('normal', readAccessor(doc, bin, buffer, p.attributes.NORMAL));
      } else {
        geo.computeVertexNormals();
      }
      if (p.attributes.TEXCOORD_0 !== undefined) {
        geo.setAttribute('uv', readAccessor(doc, bin, buffer, p.attributes.TEXCOORD_0));
      }
      if (p.attributes.COLOR_0 !== undefined) {
        geo.setAttribute('color', readAccessor(doc, bin, buffer, p.attributes.COLOR_0));
      }
      if (p.indices !== undefined) {
        geo.setIndex(readAccessor(doc, bin, buffer, p.indices));
      }
      geo.userData.sharedAsset = true;
      const mat = p.material !== undefined ? materials[p.material] : defaultMat;
      if (p.attributes.COLOR_0 !== undefined && !mat.vertexColors) {
        mat.vertexColors = true;
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = holder ? `${holder.name}_p${i}` : (nodeName || meshDef.name || `mesh_${meshIndex}`);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (!holder) return mesh;
      holder.add(mesh);
    }
    return holder || new THREE.Group();
  }

  function buildNode(nodeIndex) {
    const n = doc.nodes[nodeIndex];
    let obj;
    if (n.mesh !== undefined && !n.children?.length) {
      obj = buildMeshObject(n.mesh, n.name);
    } else {
      obj = new THREE.Group();
      obj.name = n.name || `node_${nodeIndex}`;
      if (n.mesh !== undefined) obj.add(buildMeshObject(n.mesh, `${obj.name}_mesh`));
      for (const childIdx of n.children || []) {
        obj.add(buildNode(childIdx));
      }
    }
    if (n.matrix) {
      const m = new THREE.Matrix4().fromArray(n.matrix);
      m.decompose(obj.position, obj.quaternion, obj.scale);
    } else {
      if (n.translation) obj.position.fromArray(n.translation);
      if (n.rotation) obj.quaternion.fromArray(n.rotation);
      if (n.scale) obj.scale.fromArray(n.scale);
    }
    return obj;
  }

  const root = new THREE.Group();
  root.name = label;
  const sceneDef = doc.scenes?.[doc.scene ?? 0];
  for (const nodeIdx of sceneDef?.nodes || []) {
    root.add(buildNode(nodeIdx));
  }
  return root;
}

const glbCache = new Map();

export async function loadStandardGlb(relPath) {
  const url = new URL(relPath, import.meta.url).href;
  if (!glbCache.has(url)) {
    glbCache.set(
      url,
      fetch(url)
        .then(async (res) => {
          if (!res.ok) throw new Error(`Gagal memuat GLB ${relPath} (HTTP ${res.status})`);
          return parseStandardGlb(await res.arrayBuffer(), relPath);
        })
        .catch((err) => {
          glbCache.delete(url);
          throw err;
        }),
    );
  }
  const template = await glbCache.get(url);
  return template.clone(true);
}
