import * as THREE from 'three';

export const TRACK_GAUGE = 1.676; // Indian Broad Gauge (meters)
export const TRACK_SPACING = 5.5; // Center-to-center distance between Track 1 and Track 2
export const HALF_SPACING = TRACK_SPACING * 0.5; // 2.75m
export const RAIL_HEIGHT = 0.18;

/**
 * Deterministic endless railway centerline + dual-track geometry + smooth S-curve switching.
 */
export class TrackSystem {
  constructor() {
    // Active/historical switch transitions: { startS, endS, fromTrack, toTrack }
    this.switches = [];
    this.currentTargetTrack = 0; // 0 = Left (Track 1), 1 = Right (Track 2)

    this._initSharedAssets();
  }

  reset() {
    this.switches = [];
    this.currentTargetTrack = 0;
  }

  _initSharedAssets() {
    // Procedural ballast texture
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#5a5650';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4500; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const v = 60 + Math.floor(Math.random() * 65);
      ctx.fillStyle = `rgb(${v},${v - 3},${v - 6})`;
      ctx.fillRect(x, y, 2 + Math.random() * 2, 2 + Math.random() * 2);
    }
    const ballastTex = new THREE.CanvasTexture(canvas);
    ballastTex.wrapS = THREE.RepeatWrapping;
    ballastTex.wrapT = THREE.RepeatWrapping;
    ballastTex.repeat.set(2, 24);
    ballastTex.colorSpace = THREE.SRGBColorSpace;

    this.ballastMat = new THREE.MeshStandardMaterial({
      map: ballastTex,
      roughness: 0.95,
      metalness: 0.05
    });

    this.sleeperGeo = new THREE.BoxGeometry(2.55, 0.14, 0.26);
    this.sleeperMat = new THREE.MeshStandardMaterial({
      color: 0x8b8982,
      roughness: 0.9,
      metalness: 0.05
    });

    this.railMat = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.28,
      metalness: 0.88
    });

    this.ohePoleMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.6,
      metalness: 0.65
    });

    this.oheWireMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.4,
      metalness: 0.8
    });
  }

  /**
   * Deterministic horizontal centerline X(s) and elevation Y(s).
   * Stations/bridges/tunnels can query or align cleanly.
   */
  getCenterline(s) {
    // Heavy sweeping railway curves (S-curves with smooth tangent transitions)
    const x =
      Math.sin(s * 0.0038) * 78 +
      Math.sin(s * 0.0014 + 0.9) * 95;
    const z = s;

    // Big smooth railway inclines & declines (0.2m valley up to +27m mountain grade)
    const y = (1 - Math.cos(s * 0.0028)) * 13.5 + 0.2;
    return new THREE.Vector3(x, y, z);
  }

  getCenterlineFrame(s) {
    const eps = 0.5;
    const p0 = this.getCenterline(s - eps);
    const p1 = this.getCenterline(s + eps);
    const pos = this.getCenterline(s);
    const tangent = p1.sub(p0).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, tangent).normalize();
    return { pos, tangent, right, up };
  }

  /**
   * Lateral offset from centerline for trackIndex (0 = Left, 1 = Right)
   */
  getTrackLateralOffset(trackIndex) {
    return trackIndex === 0 ? -HALF_SPACING : HALF_SPACING;
  }

  /**
   * Returns world position & frame on a specific track (0 or 1).
   */
  getTrackPoint(s, trackIndex) {
    const frame = this.getCenterlineFrame(s);
    const lat = this.getTrackLateralOffset(trackIndex);
    const pos = frame.pos.clone().addScaledVector(frame.right, lat);
    return { pos, tangent: frame.tangent, right: frame.right, up: frame.up };
  }

  /**
   * Initiates a smooth S-curve track switch starting ahead of the train's lead position.
   * Returns { ok, message, switchObj }
   */
  requestSwitch(leadS, targetTrack, speedKmh) {
    if (targetTrack === this.currentTargetTrack) {
      return { ok: false, message: `Already on ${targetTrack === 0 ? 'Left' : 'Right'} Track` };
    }
    if (Math.abs(speedKmh) > 95) {
      return { ok: false, message: 'Slow below 95 km/h for safe track switching!' };
    }
    // Check if a switch is already in progress near leadS
    const active = this.switches.find(
      (sw) => leadS >= sw.startS - 15 && leadS <= sw.endS + 5
    );
    if (active) {
      return { ok: false, message: 'Switch already in progress!' };
    }

    const startS = leadS + 8;
    const switchLen = 72;
    const sw = {
      startS,
      endS: startS + switchLen,
      fromTrack: this.currentTargetTrack,
      toTrack: targetTrack
    };
    this.switches.push(sw);
    this.currentTargetTrack = targetTrack;

    // Prune very old switches behind the train
    if (this.switches.length > 16) {
      this.switches.shift();
    }

    return {
      ok: true,
      message: `Switching to ${targetTrack === 0 ? 'LEFT (Track 1)' : 'RIGHT (Track 2)'}`,
      switchObj: sw
    };
  }

  /**
   * Evaluates the exact lateral offset & heading correction for any train vehicle at distance `s`
   * along the route, accounting for any active/past switches.
   */
  getConsistPointAt(s) {
    const frame = this.getCenterlineFrame(s);

    // Find the latest switch that affects `s`
    let lat = this.getTrackLateralOffset(this.currentTargetTrack);
    let extraHeading = 0;

    if (this.switches.length > 0) {
      // Determine track at `s` by walking switches in order
      let trackAtS = this.switches[0].fromTrack;
      for (const sw of this.switches) {
        if (s < sw.startS) {
          lat = this.getTrackLateralOffset(trackAtS);
          break;
        } else if (s <= sw.endS) {
          const t = (s - sw.startS) / (sw.endS - sw.startS);
          const smooth = t * t * (3 - 2 * t); // smoothstep
          const fromLat = this.getTrackLateralOffset(sw.fromTrack);
          const toLat = this.getTrackLateralOffset(sw.toTrack);
          lat = THREE.MathUtils.lerp(fromLat, toLat, smooth);
          const dSmooth = (6 * t * (1 - t)) / (sw.endS - sw.startS);
          extraHeading = Math.atan((toLat - fromLat) * dSmooth);
          break;
        } else {
          trackAtS = sw.toTrack;
          lat = this.getTrackLateralOffset(trackAtS);
        }
      }
    }

    const pos = frame.pos.clone().addScaledVector(frame.right, lat);
    const tangent = frame.tangent
      .clone()
      .applyAxisAngle(frame.up, -extraHeading)
      .normalize();

    return { pos, tangent, right: frame.right, up: frame.up, lat };
  }

  /**
   * Builds a 3D crossover turnout mesh for a switch so the player sees real switch rails.
   */
  buildCrossoverMesh(sw) {
    const group = new THREE.Group();
    const steps = 28;
    const leftPts = [];
    const rightPts = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const s = THREE.MathUtils.lerp(sw.startS, sw.endS, t);
      const smooth = t * t * (3 - 2 * t);
      const fromLat = this.getTrackLateralOffset(sw.fromTrack);
      const toLat = this.getTrackLateralOffset(sw.toTrack);
      const lat = THREE.MathUtils.lerp(fromLat, toLat, smooth);
      const frame = this.getCenterlineFrame(s);
      const center = frame.pos.clone().addScaledVector(frame.right, lat);
      leftPts.push(center.clone().addScaledVector(frame.right, -TRACK_GAUGE * 0.5));
      rightPts.push(center.clone().addScaledVector(frame.right, TRACK_GAUGE * 0.5));
    }

    group.add(this._buildRailRibbon(leftPts));
    group.add(this._buildRailRibbon(rightPts));
    return group;
  }

  /**
   * Builds a chunk of dual railway tracks (ballast, sleepers, 4 rails, OHE masts & wires).
   */
  buildTrackChunk(sStart, sEnd) {
    const group = new THREE.Group();
    const step = 3.0;
    const count = Math.ceil((sEnd - sStart) / step);

    // 1. Ballast bed covering both parallel tracks
    const ballastVerts = [];
    const ballastUvs = [];
    const ballastIndices = [];
    const halfTop = HALF_SPACING + 1.85;
    const halfBot = HALF_SPACING + 2.85;

    for (let i = 0; i <= count; i++) {
      const s = sStart + i * step;
      const f = this.getCenterlineFrame(s);
      const pLBot = f.pos.clone().addScaledVector(f.right, -halfBot).add(new THREE.Vector3(0, -0.35, 0));
      const pLTop = f.pos.clone().addScaledVector(f.right, -halfTop).add(new THREE.Vector3(0, 0.02, 0));
      const pRTop = f.pos.clone().addScaledVector(f.right, halfTop).add(new THREE.Vector3(0, 0.02, 0));
      const pRBot = f.pos.clone().addScaledVector(f.right, halfBot).add(new THREE.Vector3(0, -0.35, 0));

      ballastVerts.push(
        pLBot.x, pLBot.y, pLBot.z,
        pLTop.x, pLTop.y, pLTop.z,
        pRTop.x, pRTop.y, pRTop.z,
        pRBot.x, pRBot.y, pRBot.z
      );
      const v = (s - sStart) / 12;
      ballastUvs.push(0, v, 0.2, v, 0.8, v, 1, v);

      if (i < count) {
        const base = i * 4;
        for (let k = 0; k < 3; k++) {
          ballastIndices.push(
            base + k, base + k + 4, base + k + 1,
            base + k + 1, base + k + 4, base + k + 5
          );
        }
      }
    }

    const ballastGeo = new THREE.BufferGeometry();
    ballastGeo.setAttribute('position', new THREE.Float32BufferAttribute(ballastVerts, 3));
    ballastGeo.setAttribute('uv', new THREE.Float32BufferAttribute(ballastUvs, 2));
    ballastGeo.setIndex(ballastIndices);
    ballastGeo.computeVertexNormals();
    const ballastMesh = new THREE.Mesh(ballastGeo, this.ballastMat);
    ballastMesh.receiveShadow = true;
    group.add(ballastMesh);

    // 2. Sleepers (InstancedMesh for both tracks)
    const sleeperStep = 0.72;
    const sleeperCountPerTrack = Math.floor((sEnd - sStart) / sleeperStep);
    const sleepers = new THREE.InstancedMesh(
      this.sleeperGeo,
      this.sleeperMat,
      sleeperCountPerTrack * 2
    );
    sleepers.receiveShadow = true;
    sleepers.castShadow = false;

    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let i = 0; i < sleeperCountPerTrack; i++) {
      const s = sStart + i * sleeperStep;
      const f = this.getCenterlineFrame(s);
      const yaw = Math.atan2(f.tangent.x, f.tangent.z);

      for (let t = 0; t < 2; t++) {
        const lat = this.getTrackLateralOffset(t);
        dummy.position.copy(f.pos).addScaledVector(f.right, lat);
        dummy.position.y += 0.05;
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        sleepers.setMatrixAt(idx++, dummy.matrix);
      }
    }
    sleepers.instanceMatrix.needsUpdate = true;
    group.add(sleepers);

    // 3. Four continuous rails (2 per track)
    for (let t = 0; t < 2; t++) {
      const leftRailPts = [];
      const rightRailPts = [];
      const lat = this.getTrackLateralOffset(t);

      for (let i = 0; i <= count; i++) {
        const s = sStart + i * step;
        const f = this.getCenterlineFrame(s);
        const c = f.pos.clone().addScaledVector(f.right, lat);
        leftRailPts.push(c.clone().addScaledVector(f.right, -TRACK_GAUGE * 0.5));
        rightRailPts.push(c.clone().addScaledVector(f.right, TRACK_GAUGE * 0.5));
      }
      group.add(this._buildRailRibbon(leftRailPts));
      group.add(this._buildRailRibbon(rightRailPts));
    }

    // 4. OHE (Overhead Electrification) Portal Masts & Wires every 45m
    this._buildOHE(group, sStart, sEnd);

    return group;
  }

  _buildRailRibbon(points) {
    const verts = [];
    const indices = [];
    const hw = 0.045;
    const h0 = 0.10;
    const h1 = RAIL_HEIGHT;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const next = points[Math.min(i + 1, points.length - 1)];
      const prev = points[Math.max(i - 1, 0)];
      const dir = next.clone().sub(prev).normalize();
      const right = new THREE.Vector3(dir.z, 0, -dir.x).normalize();

      const l0 = p.clone().addScaledVector(right, -hw).add(new THREE.Vector3(0, h0, 0));
      const l1 = p.clone().addScaledVector(right, -hw).add(new THREE.Vector3(0, h1, 0));
      const r1 = p.clone().addScaledVector(right, hw).add(new THREE.Vector3(0, h1, 0));
      const r0 = p.clone().addScaledVector(right, hw).add(new THREE.Vector3(0, h0, 0));

      verts.push(
        l0.x, l0.y, l0.z,
        l1.x, l1.y, l1.z,
        r1.x, r1.y, r1.z,
        r0.x, r0.y, r0.z
      );

      if (i < points.length - 1) {
        const b = i * 4;
        for (let k = 0; k < 3; k++) {
          indices.push(b + k, b + k + 4, b + k + 1, b + k + 1, b + k + 4, b + k + 5);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.railMat);
    mesh.receiveShadow = true;
    return mesh;
  }

  _buildOHE(group, sStart, sEnd) {
    const oheStep = 45;
    const first = Math.ceil(sStart / oheStep) * oheStep;
    const mastGeo = new THREE.BoxGeometry(0.22, 6.4, 0.22);
    const beamGeo = new THREE.BoxGeometry(TRACK_SPACING + 4.4, 0.18, 0.18);

    for (let s = first; s < sEnd; s += oheStep) {
      const f = this.getCenterlineFrame(s);
      const yaw = Math.atan2(f.tangent.x, f.tangent.z);

      const portal = new THREE.Group();
      portal.position.copy(f.pos);
      portal.rotation.y = yaw;

      const leftMast = new THREE.Mesh(mastGeo, this.ohePoleMat);
      leftMast.position.set(-(HALF_SPACING + 2.1), 3.1, 0);
      leftMast.castShadow = true;

      const rightMast = new THREE.Mesh(mastGeo, this.ohePoleMat);
      rightMast.position.set(HALF_SPACING + 2.1, 3.1, 0);
      rightMast.castShadow = true;

      const crossBeam = new THREE.Mesh(beamGeo, this.ohePoleMat);
      crossBeam.position.set(0, 5.75, 0);

      portal.add(leftMast, rightMast, crossBeam);
      group.add(portal);
    }

    // Contact wires above both tracks
    for (let t = 0; t < 2; t++) {
      const wirePts = [];
      const lat = this.getTrackLateralOffset(t);
      const segs = 12;
      for (let i = 0; i <= segs; i++) {
        const s = THREE.MathUtils.lerp(sStart, sEnd, i / segs);
        const f = this.getCenterlineFrame(s);
        const p = f.pos.clone().addScaledVector(f.right, lat);
        p.y += 5.45;
        wirePts.push(p);
      }
      const wireGeo = new THREE.BufferGeometry().setFromPoints(wirePts);
      const wireLine = new THREE.Line(wireGeo, this.oheWireMat);
      group.add(wireLine);
    }
  }
}
