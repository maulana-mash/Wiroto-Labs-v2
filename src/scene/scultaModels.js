// The assets exported by tools/build-models.mjs have flat, origin-pivoted nodes.
// A node prefix names a mechanical assembly. Offsets below are in millimetres.
import * as THREE from '../../vendor/three.module.min.js';

const engineParts = {
  block: ['Blok silinder',-405], crank: ['Poros engkol',-140],
  pistons: ['Piston dan batang',0], head: ['Kepala silinder',45], train: ['Mekanisme katup',280]
};
const dieselParts = {
  ...engineParts,block:['Blok silinder',-420],train:['Mekanisme katup',85],
  fuel:['Injeksi VE',315], turbo:['Turbo',570]
};
export const assemblies = {
  el_starter:{axis:'z',scale:.01,parts:{body:['Motor',-160],solenoid:['Solenoid',15],pinion:['Pinion',90]}},
  el_alternator:{axis:'z',scale:.01,parts:{housing:['Stator',-90],rotor:['Rotor',45]}},
  el_ignition:{axis:'y',scale:.01,parts:{coil:['Koil',86],plug:['Busi',-86]}},
  en_2l: {axis:'y',scale:0.01,parts:dieselParts},
  en_2kd: {axis:'y',scale:0.01,parts:{...dieselParts,fuel:['Common rail',315]}},
  en_k5: {axis:'y',scale:0.01,parts:engineParts},
  en_k3ve: {axis:'y',scale:0.01,parts:engineParts},
  ac_compressor: {
    axis: 'z', scale: 0.01,
    parts: {
      back: ['Tutup belakang', -169],
      body: ['Rumah kompresor', -76],
      coil: ['Koil magnet', -10],
      wheel: ['Puli', 55],
      plate: ['Pelat kopling', 159],
    },
  },
  ac_expansion: {
    axis: 'y', scale: 0.031,
    parts: {
      cap: ['Diafragma', 58],
      needle: ['Jarum katup', 34],
      block: ['Blok katup', -12],
      base: ['Pegas dan penyetel', -42],
    },
  },
  ac_drier: {
    axis: 'y', scale: 0.016,
    parts: {
      head: ['Tutup dan kaca intip', 106],
      filter: ['Filter dan pengering', 84],
      shell: ['Tabung', -36],
    },
  },
  ac_pressure: {
    axis: 'y', scale: 0.035,
    parts: {
      socket: ['Soket dua pin', 26],
      disc: ['Diafragma', 14],
      case: ['Rumah saklar', -4],
      fitting: ['Port tekanan', -17],
    },
  },
  ch_clutch: {
    axis: 'z', scale: 0.01,
    parts: {
      wheel: ['Roda gila', -180],
      plate: ['Pelat gesek', -85],
      pressure: ['Pelat tekan', 55],
      bearing: ['Bantalan', 165],
    },
  },
  ch_gearbox: {
    axis: 'z', scale: 0.01,
    parts: {
      input: ['Gigi masukan', -127],
      counter: ['Perantara', -32],
      output: ['Gigi keluaran', 50],
      hub: ['Pengunci', 133],
    },
  },
  ch_brake: {
    axis: 'z', scale: 0.01,
    parts: {
      master: ['Master silinder', -175],
      rotor: ['Cakram', -60],
      pads: ['Kampas', 50],
      caliper: ['Kaliper', 175],
    },
  },
};

// Reader for the subset produced by our Sculta build only (uncompressed,
// indexed triangles, tightly packed attributes, opaque or tinted PBR).
export function decodeModel(id, buffer) {
  const data = new DataView(buffer);
  const u32 = offset => data.getUint32(offset, true);
  if (u32(0) !== 0x46546c67 || u32(4) !== 2 || u32(8) !== buffer.byteLength ||
      u32(16) !== 0x4e4f534a || u32(24 + u32(12)) !== 0x004e4942) {
    throw new Error('GLB tidak valid: ' + id);
  }
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, u32(12))));
  const bin = 28 + u32(12);
  function attribute(index, size) {
    const a = doc.accessors[index];
    const view = doc.bufferViews[a.bufferView];
    const Format = size === 3 ? (a.componentType === 5126 && Float32Array)
      : ({ 5123: Uint16Array, 5125: Uint32Array })[a.componentType];
    if (!Format || a.type !== (size === 3 ? 'VEC3' : 'SCALAR') || view.byteStride || a.sparse) {
      throw new Error('Format atribut tidak didukung: ' + id);
    }
    const offset = bin + (view.byteOffset || 0) + (a.byteOffset || 0);
    return new THREE.BufferAttribute(new Format(buffer, offset, a.count * size).slice(), size);
  }

  const materials = doc.materials.map(({name, pbrMetallicRoughness: pbr}) => {
    const [r, g, b, opacity] = pbr.baseColorFactor;
    return new THREE.MeshStandardMaterial({
      name, color: new THREE.Color(r, g, b), opacity,
      transparent: opacity < 1, depthWrite: opacity >= 1,
      metalness: pbr.metallicFactor, roughness: pbr.roughnessFactor,
    });
  });
  const root = new THREE.Group();
  root.name = id;
  const spec = assemblies[id];
  for (const key of Object.keys(spec.parts)) {
    const part = new THREE.Group();
    part.name = key;
    root.add(part);
  }
  for (const node of doc.nodes) {
    const primitives = doc.meshes[node.mesh]?.primitives;
    const group = root.children.find(c => c.name === node.name.split('_')[0]);
    if (!group || node.children || primitives?.length !== 1 || primitives[0].mode !== 4) {
      throw new Error('Struktur Sculta tidak sesuai: ' + node.name);
    }
    const p = primitives[0];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', attribute(p.attributes.POSITION, 3));
    geometry.setAttribute('normal', attribute(p.attributes.NORMAL, 3));
    geometry.setIndex(attribute(p.indices, 1));
    if (node.matrix) {
      geometry.applyMatrix4(new THREE.Matrix4().fromArray(node.matrix));
    } else if (node.translation || node.rotation || node.scale) {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(...(node.translation || [0, 0, 0])),
        new THREE.Quaternion(...(node.rotation || [0, 0, 0, 1])),
        new THREE.Vector3(...(node.scale || [1, 1, 1]))
      );
      geometry.applyMatrix4(m);
    }
    // glTF stores metres, Y-up. Keep geometry in mm, axial assemblies face +Z.
    geometry.scale(1000, 1000, 1000);
    if (spec.axis === 'z') geometry.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, materials[p.material]);
    mesh.name = node.name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (root.children.some(group => !group.children.length)) throw new Error('Rakitan kosong: ' + id);
  return root;
}

const models = new Map();
export async function loadAssembly(id) {
  if (!models.has(id)) {
    const url = new URL('../../assets/models/' + id + '.glb', import.meta.url);
    models.set(id, fetch(url).then(async response => {
      if (!response.ok) throw new Error(id + ' HTTP ' + response.status);
      return decodeModel(id, await response.arrayBuffer());
    }).catch(error => {
      models.delete(id);
      throw error;
    }));
  }
  // Share immutable geometries and materials but keep poses per scene.
  return (await models.get(id)).clone();
}

export function separateParts(model, amount, { axis, parts } = assemblies[model.name]) {
  for (const part of model.children) part.position[axis] = amount * parts[part.name][1];
}

// Intentionally slowed so the mark on the pulley is visible during instruction.
export function driveAngle(rpm, dt) {
  return (rpm || 0) * dt * Math.PI / 300;
}

export function advanceDrive(wheel, plate, rpm, engaged, dt, separation = 0, offset = separation * assemblies.ac_compressor.parts.plate[1]) {
  const angle = driveAngle(rpm, dt);
  wheel.rotation.z -= angle;
  if (engaged) plate.rotation.z -= angle;
  plate.position.z = offset -
    (engaged ? 4 * (1 - separation) : 0);
}
