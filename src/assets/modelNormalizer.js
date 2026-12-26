import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Centers a Group/Object3D on X/Z and places its lowest point at Y = 0.
 * Supports targetLength / targetHeight auto-scaling so models exported in mm/cm/km normalize cleanly.
 */
export function normalizeModel(root, options = {}) {
  const {
    scale = 1,
    targetMaxDim = null,
    targetLengthZ = null,
    targetHeightY = null,
    rotateY = 0,
    centerXZ = true,
    groundY = true,
    convertUnlit = false,
    alphaTestFoliage = false,
    castShadow = true,
    receiveShadow = true
  } = options;

  const wrapper = new THREE.Group();
  if (rotateY !== 0) {
    root.rotation.y += rotateY;
  }
  if (typeof scale === 'number' && scale !== 1) {
    root.scale.multiplyScalar(scale);
  }
  root.updateMatrixWorld(true);

  let box = new THREE.Box3().setFromObject(root);
  if (!box.isEmpty() && (targetMaxDim || targetLengthZ || targetHeightY)) {
    const size = box.getSize(new THREE.Vector3());
    let factor = 1;
    if (targetHeightY && size.y > 0.001) {
      factor = targetHeightY / size.y;
    } else if (targetLengthZ && size.z > 0.001) {
      factor = targetLengthZ / size.z;
    } else if (targetMaxDim) {
      const maxDim = Math.max(size.x, size.y, size.z);
      if (maxDim > 0.001) factor = targetMaxDim / maxDim;
    }
    root.scale.multiplyScalar(factor);
    root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(root);
  }

  if (!box.isEmpty()) {
    const center = box.getCenter(new THREE.Vector3());
    if (centerXZ) {
      root.position.x -= center.x;
      root.position.z -= center.z;
    }
    if (groundY) {
      root.position.y -= box.min.y;
    }
  }

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const updated = mats.map((mat) => {
      if (!mat) return mat;
      if (convertUnlit && mat.isMeshBasicMaterial) {
        return new THREE.MeshStandardMaterial({
          map: mat.map || null,
          color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
          roughness: 0.85,
          metalness: 0.05,
          side: mat.side
        });
      }
      if (alphaTestFoliage && mat.transparent) {
        mat.transparent = false;
        mat.alphaTest = 0.42;
        mat.side = THREE.DoubleSide;
        mat.needsUpdate = true;
      }
      return mat;
    });
    obj.material = Array.isArray(obj.material) ? updated : updated[0];
  });

  wrapper.add(root);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

/**
 * Merges a multi-mesh model by material into minimal draw-call meshes.
 */
export function mergeByMaterial(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map();

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;

    let geom = obj.geometry.clone();
    geom.applyMatrix4(obj.matrixWorld);
    if (geom.index) {
      geom = geom.toNonIndexed();
    }
    if (!geom.attributes.normal) {
      geom.computeVertexNormals();
    }
    for (const attr of Object.keys(geom.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
        geom.deleteAttribute(attr);
      }
    }
    if (!geom.attributes.uv) {
      const count = geom.attributes.position.count;
      geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    if (!buckets.has(mat.uuid)) {
      buckets.set(mat.uuid, { material: mat, geometries: [] });
    }
    buckets.get(mat.uuid).geometries.push(geom);
  });

  const mergedGroup = new THREE.Group();
  for (const { material, geometries } of buckets.values()) {
    if (geometries.length === 0) continue;
    const merged = mergeGeometries(geometries, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mergedGroup.add(mesh);
  }
  return mergedGroup;
}

/**
 * Extracts named child sub-trees while preserving their world scale & orientation.
 */
export function extractNamedSubmodels(root, targetNames, extraOptions = {}) {
  const result = {};
  root.updateMatrixWorld(true);
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();

  for (const name of targetNames) {
    const found = root.getObjectByName(name);
    if (found) {
      found.matrixWorld.decompose(pos, quat, scl);
      const cloned = found.clone(true);
      cloned.position.set(0, 0, 0);
      cloned.quaternion.copy(quat);
      cloned.scale.copy(scl);
      result[name] = normalizeModel(cloned, {
        scale: 1,
        centerXZ: true,
        groundY: true,
        ...extraOptions
      });
    }
  }
  return result;
}
