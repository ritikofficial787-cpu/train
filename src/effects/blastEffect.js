import * as THREE from 'three';

/**
 * 3D Explosion / Blast simulation for train collisions:
 * fireball core, shockwave ring, fiery sparks & rising dark smoke particles.
 */
export class BlastEffect {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.elapsed = 0;

    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    // Fireball sphere
    this.fireMat = new THREE.MeshBasicMaterial({
      color: 0xff6b00,
      transparent: true,
      opacity: 0.95
    });
    this.fireball = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 16), this.fireMat);
    this.group.add(this.fireball);

    // Shockwave ring
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9
    });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.5, 24), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.group.add(this.ring);

    // Flash light
    this.light = new THREE.PointLight(0xff7b00, 0, 80);
    this.light.position.y = 3;
    this.group.add(this.light);

    // Particles (sparks + smoke)
    this.particleCount = 160;
    this.velocities = [];
    const positions = new Float32Array(this.particleCount * 3);
    const colors = new Float32Array(this.particleCount * 3);
    for (let i = 0; i < this.particleCount; i++) {
      this.velocities.push(new THREE.Vector3());
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const pMat = new THREE.PointsMaterial({
      size: 1.4,
      vertexColors: true,
      transparent: true,
      opacity: 0.92
    });
    this.particles = new THREE.Points(geo, pMat);
    this.group.add(this.particles);
  }

  trigger(worldPos) {
    this.active = true;
    this.elapsed = 0;
    this.group.position.copy(worldPos);
    this.group.position.y += 1.8;
    this.group.visible = true;

    this.fireball.scale.setScalar(0.5);
    this.fireMat.opacity = 0.95;
    this.ring.scale.setScalar(0.5);
    this.ringMat.opacity = 0.9;
    this.light.intensity = 120;

    const posAttr = this.particles.geometry.attributes.position;
    const colAttr = this.particles.geometry.attributes.color;

    for (let i = 0; i < this.particleCount; i++) {
      posAttr.setXYZ(i, (Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2);
      const isSmoke = i % 3 === 0;
      const spd = isSmoke ? 4 + Math.random() * 7 : 8 + Math.random() * 18;
      const ang = Math.random() * Math.PI * 2;
      this.velocities[i].set(
        Math.cos(ang) * spd * 0.7,
        3 + Math.random() * spd,
        Math.sin(ang) * spd * 0.7
      );
      if (isSmoke) {
        colAttr.setXYZ(i, 0.18, 0.18, 0.2);
      } else {
        colAttr.setXYZ(i, 1.0, 0.35 + Math.random() * 0.55, 0.05);
      }
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  reset() {
    this.active = false;
    this.group.visible = false;
    this.light.intensity = 0;
  }

  update(dt) {
    if (!this.active) return;
    this.elapsed += dt;

    // Expand & fade fireball
    const fbScale = 0.5 + this.elapsed * 7.5;
    this.fireball.scale.setScalar(Math.min(fbScale, 7.5));
    this.fireMat.opacity = Math.max(0, 0.95 - this.elapsed * 0.85);

    // Expand & fade shockwave
    const rgScale = 0.5 + this.elapsed * 14;
    this.ring.scale.setScalar(rgScale);
    this.ringMat.opacity = Math.max(0, 0.9 - this.elapsed * 1.1);

    this.light.intensity = Math.max(0, 120 * (1 - this.elapsed * 0.9));

    // Update sparks & rising smoke
    const posAttr = this.particles.geometry.attributes.position;
    for (let i = 0; i < this.particleCount; i++) {
      const v = this.velocities[i];
      const isSmoke = i % 3 === 0;
      if (!isSmoke) {
        v.y -= 14 * dt; // gravity on sparks
      } else {
        v.multiplyScalar(0.985);
        v.y += 2.2 * dt; // smoke rises
      }
      let x = posAttr.getX(i) + v.x * dt;
      let y = posAttr.getY(i) + v.y * dt;
      let z = posAttr.getZ(i) + v.z * dt;
      if (y < -1.5) {
        y = -1.5;
        v.y *= -0.3;
      }
      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
  }
}
