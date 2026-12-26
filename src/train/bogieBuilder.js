import * as THREE from 'three';
import { TRACK_GAUGE } from '../world/trackSystem.js';

const wheelRadius = 0.45;
const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.14, 18);
wheelGeo.rotateZ(Math.PI / 2);

const flangeGeo = new THREE.CylinderGeometry(wheelRadius + 0.04, wheelRadius + 0.04, 0.03, 18);
flangeGeo.rotateZ(Math.PI / 2);

const axleGeo = new THREE.CylinderGeometry(0.08, 0.08, TRACK_GAUGE + 0.1, 10);
axleGeo.rotateZ(Math.PI / 2);

const frameGeo = new THREE.BoxGeometry(TRACK_GAUGE + 0.42, 0.24, 2.75);
const bolsterGeo = new THREE.BoxGeometry(TRACK_GAUGE + 0.52, 0.22, 0.65);

const steelMat = new THREE.MeshStandardMaterial({
  color: 0x334155,
  roughness: 0.42,
  metalness: 0.82
});

const frameMat = new THREE.MeshStandardMaterial({
  color: 0x1e293b,
  roughness: 0.72,
  metalness: 0.45
});

/**
 * Builds a realistic Indian Railways ICF/LHB 2-axle bogie.
 * Returns { group, wheels } where `wheels` are rotated around X by distance/wheelRadius.
 */
export function createBogie() {
  const group = new THREE.Group();
  const wheels = [];

  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.position.y = wheelRadius + 0.14;
  frame.castShadow = true;
  group.add(frame);

  const bolster = new THREE.Mesh(bolsterGeo, frameMat);
  bolster.position.y = wheelRadius + 0.28;
  group.add(bolster);

  const axleOffsets = [-0.95, 0.95];
  for (const zOff of axleOffsets) {
    const wheelset = new THREE.Group();
    wheelset.position.set(0, wheelRadius, zOff);

    const axle = new THREE.Mesh(axleGeo, steelMat);
    const leftWheel = new THREE.Mesh(wheelGeo, steelMat);
    leftWheel.position.x = -TRACK_GAUGE * 0.5;
    const leftFlange = new THREE.Mesh(flangeGeo, steelMat);
    leftFlange.position.x = -TRACK_GAUGE * 0.5 + 0.07;

    const rightWheel = new THREE.Mesh(wheelGeo, steelMat);
    rightWheel.position.x = TRACK_GAUGE * 0.5;
    const rightFlange = new THREE.Mesh(flangeGeo, steelMat);
    rightFlange.position.x = TRACK_GAUGE * 0.5 - 0.07;

    wheelset.add(axle, leftWheel, leftFlange, rightWheel, rightFlange);
    group.add(wheelset);
    wheels.push(wheelset);
  }

  return { group, wheels, wheelRadius };
}
