import * as THREE from 'three';

/**
 * Independent Automatic Cinematic Train Crossing Camera System.
 * Detects approaching/passing AI trains on the parallel track, saves the exact
 * previous camera state, smoothly sequences 5 cinematic angles across the full
 * crossing of both trains, and restores the exact previous camera afterward.
 */
export class CinematicCrossingCamera {
  constructor(camera, cameraCtrl) {
    this.camera = camera;
    this.cameraCtrl = cameraCtrl;

    this.active = false;
    this.restoring = false;
    this.restoreProgress = 0;

    this.targetTrain = null;
    this.crossingStartS = 0;
    this.crossingEndS = 0;
    this.completedCrossings = new Map(); // trainId -> lastLeadS when completed

    this.savedState = null;
    this.desiredPos = new THREE.Vector3();
    this.desiredLook = new THREE.Vector3();
    this.currentLook = new THREE.Vector3();
    this.currentAngleLabel = '';
  }

  _saveCameraState() {
    this.savedState = {
      modeIndex: this.cameraCtrl.modeIndex,
      lookYaw: this.cameraCtrl.lookYaw,
      lookPitch: this.cameraCtrl.lookPitch,
      zoomDist: this.cameraCtrl.zoomDist,
      orbitEnabled: this.cameraCtrl.orbit.enabled,
      position: this.camera.position.clone(),
      currentLook: this.cameraCtrl.currentLook.clone()
    };
    this.cameraCtrl.orbit.enabled = false;
    this.currentLook.copy(this.cameraCtrl.currentLook);
  }

  cancelByUser() {
    if (!this.active && !this.restoring) return;
    if (this.targetTrain) {
      this.completedCrossings.set(this.targetTrain.id, this.targetTrain.leadS);
    }
    this.active = false;
    this.restoring = false;
    this.targetTrain = null;
    this.currentAngleLabel = '';
  }

  reset() {
    this.active = false;
    this.restoring = false;
    this.targetTrain = null;
    this.completedCrossings.clear();
    this.currentAngleLabel = '';
  }

  /**
   * Evaluates whether a parallel/opposite AI train is about to cross the player train.
   */
  _findCrossingCandidate(aiTrains, playerLeadS, playerTrack, insideTunnel) {
    if (insideTunnel) return null;

    const pHeadS = playerLeadS + 10;
    const pTailS = playerLeadS - 705;

    for (const t of aiTrains) {
      if (t.track === playerTrack || t.speed < 2.5) continue;

      // Cooldown check: do not re-trigger for the same crossing pass
      const lastS = this.completedCrossings.get(t.id);
      if (lastS !== undefined && Math.abs(t.leadS - lastS) < 420) continue;

      const aiHeadS = t.leadS;
      const aiTailS = t.leadS - t.dir * t.totalLen;
      const aiMinS = Math.min(aiHeadS, aiTailS);
      const aiMaxS = Math.max(aiHeadS, aiTailS);

      // Opposite-direction train approaching from ahead (within 155m of player nose)
      if (t.dir === -1) {
        const gap = aiMinS - pHeadS;
        if (gap <= 155 && aiMaxS >= pTailS - 15) {
          return t;
        }
      } else {
        // Same-direction overtaking/passing when heads are within 110m
        const gap = Math.abs(aiHeadS - pHeadS);
        if (gap <= 110 && aiMaxS >= pTailS && aiMinS <= pHeadS + 110) {
          return t;
        }
      }
    }
    return null;
  }

  _isCrossingFinished(t, playerLeadS) {
    if (!t) return true;
    const pHeadS = playerLeadS + 10;
    const pTailS = playerLeadS - 705;
    const aiHeadS = t.leadS;
    const aiTailS = t.leadS - t.dir * t.totalLen;
    const aiMinS = Math.min(aiHeadS, aiTailS);
    const aiMaxS = Math.max(aiHeadS, aiTailS);

    if (t.dir === -1) {
      // Wait until AI's last coach has cleared player's tail (or AI recycled)
      return aiMaxS < pTailS - 35 || aiMinS > pHeadS + 320;
    }
    // Same-direction: cleared when no longer overlapping + 40m buffer
    return aiMinS > pHeadS + 140 || aiMaxS < pTailS - 40;
  }

  update(dt, { consist, aiTraffic, trackSystem, playerTrack, insideTunnel, crashed, onStartCrossing, onEndCrossing }) {
    if (crashed || insideTunnel) {
      if (this.active) {
        this._beginRestore();
        onEndCrossing?.();
      }
      return false;
    }

    const playerLeadS = consist.leadS;

    // 1. Handle smooth restore back to exact saved camera state
    if (this.restoring && this.savedState) {
      this.restoreProgress += dt * 1.4;
      this.cameraCtrl.update(dt, consist, insideTunnel);

      if (this.restoreProgress >= 1) {
        this.restoring = false;
        this.cameraCtrl.orbit.enabled = this.savedState.orbitEnabled;
        this.savedState = null;
        this.currentAngleLabel = '';
        return false;
      }
      return true;
    }

    // 2. Detect new crossing if not currently active
    if (!this.active) {
      const candidate = this._findCrossingCandidate(
        aiTraffic.trains,
        playerLeadS,
        playerTrack,
        insideTunnel
      );
      if (candidate) {
        this._saveCameraState();
        this.active = true;
        this.targetTrain = candidate;
        this.crossingStartS = playerLeadS;
        onStartCrossing?.(candidate);
      } else {
        return false;
      }
    }

    // 3. Check if entire crossing (including last coach) is finished
    if (this._isCrossingFinished(this.targetTrain, playerLeadS)) {
      this.completedCrossings.set(this.targetTrain.id, this.targetTrain.leadS);
      this._beginRestore();
      onEndCrossing?.();
      return true;
    }

    // 4. Compute crossing progress (0 -> 1) across full train length
    const t = this.targetTrain;
    const pHeadS = playerLeadS + 10;
    const pTailS = playerLeadS - 705;
    const aiHeadS = t.leadS;
    const totalSpan = 155 + 705 + t.totalLen;
    const covered = pHeadS + 155 - aiHeadS;
    const progress = THREE.MathUtils.clamp(covered / Math.max(200, totalSpan), 0, 1);

    const locoPos = consist.getLocomotiveWorldPosition();
    const locoQuat = consist.getLocomotiveQuaternion();
    const aiLeadPos = t.vehicles[0]?.mesh?.position?.clone() || locoPos.clone();

    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(locoQuat).normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(locoQuat).normalize();
    const up = new THREE.Vector3(0, 1, 0);

    // Choose side opposite to the AI track so we see BOTH trains cleanly side-by-side
    const sideSign = playerTrack === 0 ? -1 : 1;
    const midPoint = locoPos.clone().add(aiLeadPos).multiplyScalar(0.5);

    if (progress < 0.20) {
      // Camera 2: Front Three-Quarter Shot
      this.currentAngleLabel = 'Cinematic • Front 3/4';
      this.desiredPos
        .copy(midPoint)
        .addScaledVector(forward, 55)
        .addScaledVector(right, sideSign * 26)
        .addScaledVector(up, 11);
      this.desiredLook.copy(midPoint).addScaledVector(up, 2.5);
    } else if (progress < 0.46) {
      // Camera 1: Side Wide Shot showing complete crossing
      this.currentAngleLabel = 'Cinematic • Side Wide';
      this.desiredPos
        .copy(midPoint)
        .addScaledVector(right, sideSign * 34)
        .addScaledVector(forward, -12)
        .addScaledVector(up, 13);
      this.desiredLook.copy(midPoint).addScaledVector(forward, -18).addScaledVector(up, 2);
    } else if (progress < 0.72) {
      // Camera 4: Elevated Cinematic Shot showing both full formations
      this.currentAngleLabel = 'Cinematic • Elevated';
      this.desiredPos
        .copy(locoPos)
        .addScaledVector(forward, -55)
        .addScaledVector(right, sideSign * 24)
        .addScaledVector(up, 26);
      this.desiredLook.copy(locoPos).addScaledVector(forward, -25).addScaledVector(up, 2);
    } else if (progress < 0.88) {
      // Camera 5: Parallel Tracking Shot gliding along passing coaches
      this.currentAngleLabel = 'Cinematic • Parallel';
      this.desiredPos
        .copy(aiLeadPos)
        .addScaledVector(right, sideSign * 24)
        .addScaledVector(forward, 18)
        .addScaledVector(up, 8);
      this.desiredLook.copy(aiLeadPos).addScaledVector(forward, -20).addScaledVector(up, 2);
    } else {
      // Camera 3: Rear Wide Shot showing complete train clearing
      this.currentAngleLabel = 'Cinematic • Rear Wide';
      const rearPos = consist.getRearCoachWorldPosition();
      this.desiredPos
        .copy(rearPos)
        .addScaledVector(forward, -38)
        .addScaledVector(right, sideSign * 26)
        .addScaledVector(up, 14);
      this.desiredLook.copy(rearPos).addScaledVector(forward, 25).addScaledVector(up, 2.5);
    }

    // Clamp above ground/tracks to prevent clipping
    const trackFrame = trackSystem.getCenterlineFrame(playerLeadS);
    this.desiredPos.y = Math.max(this.desiredPos.y, trackFrame.pos.y + 5.5);

    const smooth = 1 - Math.exp(-dt * 3.0);
    this.camera.position.lerp(this.desiredPos, smooth);
    this.currentLook.lerp(this.desiredLook, smooth);
    this.camera.lookAt(this.currentLook);

    return true;
  }

  _beginRestore() {
    this.active = false;
    this.targetTrain = null;
    if (this.savedState) {
      this.cameraCtrl.modeIndex = this.savedState.modeIndex;
      this.cameraCtrl.lookYaw = this.savedState.lookYaw;
      this.cameraCtrl.lookPitch = this.savedState.lookPitch;
      this.cameraCtrl.zoomDist = this.savedState.zoomDist;
      this.restoring = true;
      this.restoreProgress = 0;
    }
  }
}
