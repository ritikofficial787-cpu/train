import * as THREE from 'three';
import { createRoadVehicle } from './proceduralProps.js';

export class LivingWorld {
  constructor(scene, trackSystem, assets = {}) {
    this.scene = scene;
    this.trackSystem = trackSystem;
    this.assets = assets;
    this.weather = 'clear'; // 'clear' | 'cloudy' | 'rain'

    this.roadVehicles = [];
    this.birds = [];
    this.rainSystem = null;

    this._initRoadVehicles();
    this._initBirds();
    this._initRain();
  }

  _initRoadVehicles() {
    const colors = [0xef4444, 0x2563eb, 0xfacc15, 0x10b981, 0xf8fafc];
    const kinds = ['car', 'auto', 'truck', 'car', 'auto', 'car'];
    const glbCars = this.assets.cars || [];

    // Two 4-lane curved highways on BOTH sides of tracks:
    // Left Highway (-38m): lanes -42.8, -39.5 (-Z) and -36.5, -33.2 (+Z)
    // Right Highway (+38m): lanes +33.2, +36.5 (-Z) and +39.5, +42.8 (+Z)
    const lanes = [
      { x: -42.8, dir: -1 },
      { x: -39.5, dir: -1 },
      { x: -36.5, dir: 1 },
      { x: -33.2, dir: 1 },
      { x: 33.2, dir: -1 },
      { x: 36.5, dir: -1 },
      { x: 39.5, dir: 1 },
      { x: 42.8, dir: 1 }
    ];

    const totalVehicles = Math.max(16, glbCars.length);
    for (let i = 0; i < totalVehicles; i++) {
      const laneIdx = i % lanes.length;
      const lane = lanes[laneIdx];
      const mesh =
        glbCars.length > 0
          ? glbCars[i % glbCars.length].clone(true)
          : createRoadVehicle(kinds[i % kinds.length], colors[i % colors.length]);

      this.scene.add(mesh);
      const baseSpeed = 12 + (i % 4) * 3.5;
      this.roadVehicles.push({
        mesh,
        laneIdx,
        laneX: lane.x,
        sOffset: 60 + i * 58,
        dir: lane.dir,
        baseSpeed,
        speed: baseSpeed,
        crashedTimer: 0
      });
    }
  }

  _initBirds() {
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide });
    const wingGeo = new THREE.PlaneGeometry(0.9, 0.35);
    for (let i = 0; i < 10; i++) {
      const b = new THREE.Mesh(wingGeo, birdMat);
      b.rotation.x = Math.PI / 2;
      this.scene.add(b);
      this.birds.push({
        mesh: b,
        offsetX: (i - 5) * 6 + Math.sin(i) * 4,
        offsetY: 38 + (i % 3) * 6,
        offsetZ: Math.abs(i - 5) * 4,
        phase: i * 0.7
      });
    }
  }

  _initRain() {
    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = Math.random() * 55;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 160;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.32,
      transparent: true,
      opacity: 0.65
    });
    this.rainSystem = new THREE.Points(geo, mat);
    this.rainSystem.visible = false;
    this.scene.add(this.rainSystem);
  }

  setWeather(weather) {
    this.weather = weather;
    if (this.rainSystem) {
      this.rainSystem.visible = weather === 'rain';
    }
  }

  update(dt, timeSec, playerLeadS, locoPos) {
    // 1. Update 4-lane road vehicles with braking & car-to-car collision physics
    for (let i = 0; i < this.roadVehicles.length; i++) {
      const rv = this.roadVehicles[i];

      if (rv.crashedTimer > 0) {
        rv.crashedTimer -= dt;
        rv.speed = Math.max(0, rv.speed - dt * 15);
      } else {
        // Check vehicle ahead in the same lane
        let minGap = 999;
        let aheadCar = null;
        for (let j = 0; j < this.roadVehicles.length; j++) {
          if (i === j) continue;
          const other = this.roadVehicles[j];
          if (other.laneIdx !== rv.laneIdx) continue;
          const ds = (other.sOffset - rv.sOffset) * rv.dir;
          if (ds > 0 && ds < minGap) {
            minGap = ds;
            aheadCar = other;
          }
        }

        if (aheadCar && minGap < 6.5) {
          // Physical car-to-car collision impulse!
          rv.speed = 0;
          rv.crashedTimer = 1.5;
          aheadCar.speed = Math.min(aheadCar.baseSpeed * 1.4, aheadCar.speed + 6);
          rv.sOffset -= rv.dir * 1.2;
        } else if (aheadCar && minGap < 22) {
          // Smooth braking to maintain safe following distance
          const target = Math.min(rv.baseSpeed, aheadCar.speed * 0.9);
          rv.speed += (target - rv.speed) * Math.min(1, dt * 4.5);
        } else {
          rv.speed += (rv.baseSpeed - rv.speed) * Math.min(1, dt * 2.0);
        }
      }

      rv.sOffset += rv.dir * rv.speed * dt;
      if (rv.sOffset < playerLeadS - 320) rv.sOffset = playerLeadS + 680;
      if (rv.sOffset > playerLeadS + 750) rv.sOffset = playerLeadS - 260;

      const f = this.trackSystem.getCenterlineFrame(rv.sOffset);
      rv.mesh.position.copy(f.pos).addScaledVector(f.right, rv.laneX);
      rv.mesh.position.y = f.pos.y - 0.13;
      const yaw = Math.atan2(f.tangent.x, f.tangent.z);
      rv.mesh.rotation.y = rv.dir >= 0 ? yaw : yaw + Math.PI;
    }

    // 2. Update distant birds
    for (const b of this.birds) {
      b.mesh.position.set(
        locoPos.x + b.offsetX + Math.sin(timeSec * 0.4 + b.phase) * 12,
        b.offsetY + Math.sin(timeSec * 4 + b.phase) * 0.6,
        locoPos.z + 95 + b.offsetZ
      );
      b.mesh.rotation.z = Math.sin(timeSec * 7 + b.phase) * 0.35;
    }

    // 3. Update rain particles if active
    if (this.rainSystem && this.rainSystem.visible) {
      this.rainSystem.position.set(locoPos.x, 0, locoPos.z + 20);
      const posAttr = this.rainSystem.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) - dt * 36;
        if (y < 0) y = 55;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }
  }
}
