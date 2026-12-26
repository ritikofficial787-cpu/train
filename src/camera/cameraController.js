import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export const CAMERA_MODES = [
  { id: 'third', name: 'Third-Person' },
  { id: 'cockpit', name: 'Driver Cockpit' },
  { id: 'front', name: 'Front Locomotive' },
  { id: 'side', name: 'Side-View' },
  { id: 'rear', name: 'Rear Train' },
  { id: 'tail', name: 'Last Coach View' },
  { id: 'free', name: 'Free Cinematic' }
];

export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.modeIndex = 0;
    this.desiredPos = new THREE.Vector3();
    this.desiredLook = new THREE.Vector3();
    this.currentLook = new THREE.Vector3(0, 3, 20);
    this.initialized = false;

    // 360-degree mouse look offsets (yaw = full 360°, pitch = clamped)
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.zoomDist = 1.0;
    this._dragging = false;
    this._lastX = 0;
    this._lastY = 0;

    this.orbit = new OrbitControls(camera, domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.minDistance = 8;
    this.orbit.maxDistance = 120;
    this.orbit.maxPolarAngle = Math.PI * 0.48;
    this.orbit.enabled = false;

    this._bindMouseLook();
  }

  _bindMouseLook() {
    this.domElement.addEventListener('pointerdown', (e) => {
      if (this.getCurrentMode().id === 'free') return;
      this._dragging = true;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this._dragging || this.getCurrentMode().id === 'free') return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;

      this.lookYaw -= dx * 0.0055;
      this.lookPitch = THREE.MathUtils.clamp(this.lookPitch + dy * 0.0045, -0.85, 0.95);
    });

    window.addEventListener('pointerup', () => {
      this._dragging = false;
    });

    this.domElement.addEventListener(
      'wheel',
      (e) => {
        if (this.getCurrentMode().id === 'free') return;
        this.zoomDist = THREE.MathUtils.clamp(this.zoomDist + e.deltaY * 0.0008, 0.55, 2.2);
      },
      { passive: true }
    );
  }

  getCurrentMode() {
    return CAMERA_MODES[this.modeIndex];
  }

  nextMode() {
    this.modeIndex = (this.modeIndex + 1) % CAMERA_MODES.length;
    const mode = this.getCurrentMode();
    this.orbit.enabled = mode.id === 'free';
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.zoomDist = 1.0;
    return mode;
  }

  update(dt, consist, insideTunnel) {
    const locoPos = consist.getLocomotiveWorldPosition();
    const locoQuat = consist.getLocomotiveQuaternion();
    const rearPos = consist.getRearCoachWorldPosition();

    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(locoQuat).normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(locoQuat).normalize();
    const up = new THREE.Vector3(0, 1, 0);

    const mode = this.getCurrentMode();

    if (mode.id === 'free') {
      this.orbit.target.copy(locoPos).addScaledVector(up, 2.5);
      this.orbit.update();
      return;
    }

    if (mode.id === 'cockpit' || mode.id === 'front') {
      const basePos =
        mode.id === 'cockpit'
          ? locoPos.clone().addScaledVector(up, 3.25).addScaledVector(forward, 7.6)
          : locoPos.clone().addScaledVector(up, 2.2).addScaledVector(forward, 13.5);

      const lookDir = forward
        .clone()
        .applyAxisAngle(up, this.lookYaw)
        .addScaledVector(up, -this.lookPitch * 0.8)
        .normalize();

      this.desiredPos.copy(basePos);
      this.desiredLook.copy(basePos).addScaledVector(lookDir, 45);
    } else if (mode.id === 'third') {
      const dist = (insideTunnel ? 14 : 28) * this.zoomDist;
      const height = (insideTunnel ? 4.8 : 10.5) * (0.7 + this.zoomDist * 0.3);
      const offset = forward
        .clone()
        .multiplyScalar(-dist)
        .addScaledVector(right, insideTunnel ? 0 : 7.5)
        .applyAxisAngle(up, this.lookYaw);
      offset.y = height + this.lookPitch * 14;

      this.desiredPos.copy(locoPos).add(offset);
      this.desiredLook.copy(locoPos).addScaledVector(up, 2.2);
    } else if (mode.id === 'side') {
      const offset = right
        .clone()
        .multiplyScalar(22 * this.zoomDist)
        .addScaledVector(forward, -8)
        .applyAxisAngle(up, this.lookYaw);
      offset.y = 6.0 + this.lookPitch * 12;

      this.desiredPos.copy(locoPos).add(offset);
      this.desiredLook.copy(locoPos).addScaledVector(up, 2.2);
    } else if (mode.id === 'rear') {
      const offset = forward
        .clone()
        .multiplyScalar(-22 * this.zoomDist)
        .applyAxisAngle(up, this.lookYaw);
      offset.y = 8.5 + this.lookPitch * 12;

      this.desiredPos.copy(rearPos).add(offset);
      this.desiredLook.copy(locoPos).addScaledVector(up, 2.2);
    } else if (mode.id === 'tail') {
      // Mounted at the tail door of the last (32nd) coach looking out behind the train (with 360° mouse look)
      const tailPos = rearPos
        .clone()
        .addScaledVector(forward, -10.8)
        .addScaledVector(up, 2.8);
      const lookDir = forward
        .clone()
        .negate()
        .applyAxisAngle(up, this.lookYaw)
        .addScaledVector(up, -this.lookPitch * 0.8)
        .normalize();

      this.desiredPos.copy(tailPos);
      this.desiredLook.copy(tailPos).addScaledVector(lookDir, 45);
    }

    // Prevent clipping below terrain/track bed
    this.desiredPos.y = Math.max(this.desiredPos.y, locoPos.y + 0.9);

    if (!this.initialized) {
      this.camera.position.copy(this.desiredPos);
      this.currentLook.copy(this.desiredLook);
      this.initialized = true;
    } else {
      const smooth = 1 - Math.exp(-dt * 8.0);
      this.camera.position.lerp(this.desiredPos, smooth);
      this.currentLook.lerp(this.desiredLook, smooth);
    }

    this.camera.lookAt(this.currentLook);
  }
}
