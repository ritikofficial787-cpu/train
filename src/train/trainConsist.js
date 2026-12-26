import * as THREE from 'three';
import { RAIL_HEIGHT } from '../world/trackSystem.js';
import { createBogie } from './bogieBuilder.js';

export const COACH_COUNT = 32; // 12 + 20 additional passenger coaches for a long Indian Express

export class TrainConsist {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.vehicles = []; // [loco, coach1, ..., coach12]
    this.wheels = [];
    this.leadS = 140; // Starting position along route (meters)
    this.headlight = null;
    this.headlightTarget = new THREE.Object3D();
    this.scene.add(this.headlightTarget);

    this._buildConsist();
  }

  _buildConsist() {
    // 1. Locomotive (WAP-4)
    const locoGroup = new THREE.Group();
    if (this.assets.wap4) {
      const locoMesh = this.assets.wap4.clone(true);
      locoMesh.position.y = RAIL_HEIGHT;
      locoGroup.add(locoMesh);
    } else {
      const fallback = new THREE.Mesh(
        new THREE.BoxGeometry(3.0, 4.1, 18.0),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
      );
      fallback.position.y = RAIL_HEIGHT + 2.1;
      locoGroup.add(fallback);
    }

    // Add locomotive headlight for night/tunnels
    this.headlight = new THREE.SpotLight(0xfff4d6, 0, 140, Math.PI / 6, 0.45, 1.2);
    this.headlight.position.set(0, 3.6, 8.8);
    this.headlight.target = this.headlightTarget;
    locoGroup.add(this.headlight);

    this.group.add(locoGroup);
    this.vehicles.push({
      mesh: locoGroup,
      length: 18.2,
      bogieHalfSpan: 5.5,
      sOffset: 0,
      isLoco: true
    });

    // 2. Exactly 12 Passenger Coaches
    let currentOffset = -(18.2 * 0.5 + 0.9 + 20.6 * 0.5);
    const coachSpacing = 21.4; // 20.5m coach + 0.9m vestibule gap

    for (let i = 0; i < COACH_COUNT; i++) {
      const coachGroup = new THREE.Group();

      // Attach 2 procedural ICF/LHB bogies under the coach
      const frontBogie = createBogie();
      frontBogie.group.position.set(0, RAIL_HEIGHT, 7.1);
      const rearBogie = createBogie();
      rearBogie.group.position.set(0, RAIL_HEIGHT, -7.1);
      coachGroup.add(frontBogie.group, rearBogie.group);
      this.wheels.push(...frontBogie.wheels, ...rearBogie.wheels);

      // Attach coach body (cast shadows only on first 6 coaches for fast mobile/PC FPS)
      if (this.assets.coach) {
        const body = this.assets.coach.clone(true);
        body.position.y = RAIL_HEIGHT + 0.52;
        if (i >= 6) {
          body.traverse((o) => {
            if (o.isMesh) o.castShadow = false;
          });
        }
        coachGroup.add(body);
      } else {
        const fallback = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 3.4, 20.5),
          new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 })
        );
        fallback.position.y = RAIL_HEIGHT + 2.3;
        coachGroup.add(fallback);
      }

      // Vestibule connector at front of coach
      const vestibule = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 2.3, 1.0),
        new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 })
      );
      vestibule.position.set(0, RAIL_HEIGHT + 1.85, 10.65);
      coachGroup.add(vestibule);

      this.group.add(coachGroup);
      this.vehicles.push({
        mesh: coachGroup,
        length: 20.5,
        bogieHalfSpan: 7.1,
        sOffset: currentOffset,
        isLoco: false
      });

      currentOffset -= coachSpacing;
    }
  }

  /**
   * Updates all 13 vehicles (1 loco + 12 coaches) along the track spline + active switches,
   * and rotates wheels proportional to linear displacement.
   */
  update(trackSystem, deltaDistance) {
    this.leadS += deltaDistance;

    for (const v of this.vehicles) {
      const centerS = this.leadS + v.sOffset;
      const front = trackSystem.getConsistPointAt(centerS + v.bogieHalfSpan);
      const rear = trackSystem.getConsistPointAt(centerS - v.bogieHalfSpan);

      const mid = front.pos.clone().add(rear.pos).multiplyScalar(0.5);
      v.mesh.position.copy(mid);

      // Orient vehicle smoothly from rear bogie -> front bogie
      const dir = front.pos.clone().sub(rear.pos).normalize();
      const targetLook = mid.clone().add(dir);
      v.mesh.lookAt(targetLook);
    }

    // Update headlight target 60m ahead of locomotive
    const ahead = trackSystem.getConsistPointAt(this.leadS + 65);
    this.headlightTarget.position.copy(ahead.pos).add(new THREE.Vector3(0, 1.2, 0));

    // Rotate wheels
    const wheelRadius = 0.45;
    const angleDelta = deltaDistance / wheelRadius;
    for (const w of this.wheels) {
      w.rotation.x += angleDelta;
    }
  }

  getLocomotiveWorldPosition() {
    return this.vehicles[0].mesh.position.clone();
  }

  getLocomotiveQuaternion() {
    return this.vehicles[0].mesh.quaternion.clone();
  }

  getRearCoachWorldPosition() {
    return this.vehicles[this.vehicles.length - 1].mesh.position.clone();
  }

  setHeadlightEnabled(enabled) {
    if (this.headlight) {
      this.headlight.intensity = enabled ? 85 : 0;
    }
  }

  applyDerailmentTilt() {
    if (this.vehicles[0]) {
      this.vehicles[0].mesh.rotation.z += 0.22;
      this.vehicles[0].mesh.position.y += 0.35;
    }
    if (this.vehicles[1]) {
      this.vehicles[1].mesh.rotation.z -= 0.14;
    }
  }

  reset(startS = 140) {
    this.leadS = startS;
    for (const v of this.vehicles) {
      v.mesh.rotation.set(0, 0, 0);
    }
  }
}
