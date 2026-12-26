import * as THREE from 'three';
import { RAIL_HEIGHT } from '../world/trackSystem.js';
import { STATION_INTERVAL } from '../world/stationBuilder.js';
import { createBogie } from '../train/bogieBuilder.js';

const BLOCK_SIZE = 400; // meters per signal block

const AI_PRESETS = [
  { name: 'Rajdhani Exp', type: 'indian', track: 1, dir: -1, maxSpeed: 31, coaches: 22 },
  { name: 'Shatabdi GNER', type: 'class91', track: 1, dir: -1, maxSpeed: 33, coaches: 20 },
  { name: 'Vande High-Speed', type: 'highspeed', track: 0, dir: 1, maxSpeed: 34, coaches: 1 },
  { name: 'Suburban EMU', type: 'ginza', track: 1, dir: -1, maxSpeed: 24, coaches: 16 },
  { name: 'Intercity DMU', type: 'dmu', track: 0, dir: 1, maxSpeed: 25, coaches: 16 },
  { name: 'Freight Express', type: 'freight', track: 1, dir: -1, maxSpeed: 20, coaches: 22 }
];

export class AITrafficManager {
  constructor(scene, assets, trackSystem, audioEngine) {
    this.scene = scene;
    this.assets = assets;
    this.trackSystem = trackSystem;
    this.audioEngine = audioEngine;

    this.trains = [];
    this.density = 'medium'; // 'low' | 'medium' | 'high'
    this.occupiedBlocks = new Map(); // "track:blockIdx" -> trainId
    this.signalState = 'GREEN'; // Signal ahead of player

    this.setDensity('medium', 140);
  }

  setDensity(level, playerLeadS = 140) {
    this.density = level;
    const targetCount = level === 'low' ? 2 : level === 'high' ? 6 : 4;

    // Clear existing AI trains
    for (const t of this.trains) {
      this.scene.remove(t.group);
    }
    this.trains = [];

    for (let i = 0; i < targetCount; i++) {
      const preset = AI_PRESETS[i % AI_PRESETS.length];
      const spawnS =
        preset.dir === -1
          ? playerLeadS + 650 + i * 520
          : playerLeadS + 480 + i * 680;
      this.trains.push(this._createAITrain(i, preset, spawnS));
    }
  }

  _createAITrain(id, preset, startS) {
    const group = new THREE.Group();
    const vehicles = [];
    const wheels = [];
    let sOffset = 0;

    if (preset.type === 'highspeed' && this.assets.highSpeedTrain) {
      const g = new THREE.Group();
      const mesh = this.assets.highSpeedTrain.clone(true);
      mesh.position.y = RAIL_HEIGHT;
      g.add(mesh);
      group.add(g);
      vehicles.push({ mesh: g, bogieHalfSpan: 8, sOffset: 0 });
    } else if (preset.type === 'ginza' && this.assets.ginzaTrain) {
      // ginzaTrain GLB is already a complete 6-car ~109m trainset
      const g = new THREE.Group();
      const mesh = this.assets.ginzaTrain.clone(true);
      mesh.position.y = RAIL_HEIGHT;
      g.add(mesh);
      group.add(g);
      vehicles.push({ mesh: g, bogieHalfSpan: 22, sOffset: 0 });
      sOffset = -95;
    } else if (preset.type === 'class91' && this.assets.class91) {
      const lGrp = new THREE.Group();
      const loco = this.assets.class91.clone(true);
      loco.position.y = RAIL_HEIGHT;
      lGrp.add(loco);
      group.add(lGrp);
      vehicles.push({ mesh: lGrp, bogieHalfSpan: 5.5, sOffset: 0 });
      sOffset -= 20.5;
      for (let c = 0; c < preset.coaches; c++) {
        const cGrp = new THREE.Group();
        if (this.assets.mark3) {
          const car = this.assets.mark3.clone(true);
          car.position.y = RAIL_HEIGHT;
          cGrp.add(car);
        }
        group.add(cGrp);
        vehicles.push({ mesh: cGrp, bogieHalfSpan: 7, sOffset });
        sOffset -= 21.8;
      }
    } else if (preset.type === 'dmu' && this.assets.dmuLoco) {
      const lGrp = new THREE.Group();
      const loco = this.assets.dmuLoco.clone(true);
      loco.position.y = RAIL_HEIGHT;
      lGrp.add(loco);
      group.add(lGrp);
      vehicles.push({ mesh: lGrp, bogieHalfSpan: 5.5, sOffset: 0 });
      sOffset -= 20.5;
      for (let c = 0; c < preset.coaches; c++) {
        const cGrp = new THREE.Group();
        if (this.assets.dmuCoach) {
          const car = this.assets.dmuCoach.clone(true);
          car.position.y = RAIL_HEIGHT;
          cGrp.add(car);
        }
        group.add(cGrp);
        vehicles.push({ mesh: cGrp, bogieHalfSpan: 6.5, sOffset });
        sOffset -= 20.5;
      }
    } else if (preset.type === 'freight' && (this.assets.freightTanker || this.assets.freightBoxcar)) {
      if (this.assets.wap4) {
        const lGrp = new THREE.Group();
        const loco = this.assets.wap4.clone(true);
        loco.position.y = RAIL_HEIGHT;
        lGrp.add(loco);
        group.add(lGrp);
        vehicles.push({ mesh: lGrp, bogieHalfSpan: 5.5, sOffset: 0 });
        sOffset -= 19.5;
      }
      for (let c = 0; c < preset.coaches; c++) {
        const cGrp = new THREE.Group();
        const proto = c % 2 === 0 ? this.assets.freightTanker : this.assets.freightBoxcar;
        if (proto) {
          const car = proto.clone(true);
          car.position.y = RAIL_HEIGHT;
          cGrp.add(car);
        }
        group.add(cGrp);
        vehicles.push({ mesh: cGrp, bogieHalfSpan: 5, sOffset });
        sOffset -= 17.5;
      }
    } else {
      // Indian WAP-4 + Coaches
      if (this.assets.wap4) {
        const lGrp = new THREE.Group();
        const loco = this.assets.wap4.clone(true);
        loco.position.y = RAIL_HEIGHT;
        lGrp.add(loco);
        group.add(lGrp);
        vehicles.push({ mesh: lGrp, bogieHalfSpan: 5.5, sOffset: 0 });
        sOffset -= 19.8;
      }
      for (let c = 0; c < preset.coaches; c++) {
        const cGrp = new THREE.Group();
        const b1 = createBogie();
        b1.group.position.set(0, RAIL_HEIGHT, 7.1);
        const b2 = createBogie();
        b2.group.position.set(0, RAIL_HEIGHT, -7.1);
        cGrp.add(b1.group, b2.group);
        wheels.push(...b1.wheels, ...b2.wheels);
        if (this.assets.coach) {
          const body = this.assets.coach.clone(true);
          body.position.y = RAIL_HEIGHT + 0.52;
          cGrp.add(body);
        }
        group.add(cGrp);
        vehicles.push({ mesh: cGrp, bogieHalfSpan: 7.1, sOffset });
        sOffset -= 21.4;
      }
    }

    // Attach 3D positional audio emitter to the AI lead vehicle
    const audioHandle = this.audioEngine?.attachAITrainEmitter(vehicles[0]?.mesh || group);

    this.scene.add(group);
    return {
      id: `ai_${id}`,
      name: preset.name,
      track: preset.track,
      dir: preset.dir,
      leadS: startS,
      speed: preset.maxSpeed * 0.7,
      maxSpeed: preset.maxSpeed,
      dwellTimer: 0,
      lastHornS: -99999,
      totalLen: Math.abs(sOffset) + 20,
      group,
      vehicles,
      wheels,
      audioHandle
    };
  }

  _registerOccupancy(playerLeadS, playerTrack) {
    this.occupiedBlocks.clear();
    // Register player train blocks (32 coaches = ~710m)
    const pMin = Math.floor((playerLeadS - 710) / BLOCK_SIZE);
    const pMax = Math.floor((playerLeadS + 25) / BLOCK_SIZE);
    for (let b = pMin; b <= pMax; b++) {
      this.occupiedBlocks.set(`${playerTrack}:${b}`, 'player');
    }

    // Register AI train blocks
    for (const t of this.trains) {
      const sA = t.leadS;
      const sB = t.leadS - t.dir * t.totalLen;
      const bMin = Math.floor(Math.min(sA, sB) / BLOCK_SIZE);
      const bMax = Math.floor(Math.max(sA, sB) / BLOCK_SIZE);
      for (let b = bMin; b <= bMax; b++) {
        const key = `${t.track}:${b}`;
        if (!this.occupiedBlocks.has(key)) {
          this.occupiedBlocks.set(key, t.id);
        }
      }
    }
  }

  _checkSignalAhead(track, s, dir, selfId) {
    const curBlock = Math.floor(s / BLOCK_SIZE);
    const next1 = `${track}:${curBlock + dir}`;
    const next2 = `${track}:${curBlock + dir * 2}`;
    const occ1 = this.occupiedBlocks.get(next1);
    const occ2 = this.occupiedBlocks.get(next2);
    if (occ1 && occ1 !== selfId) return 'RED';
    if (occ2 && occ2 !== selfId) return 'YELLOW';
    return 'GREEN';
  }

  update(dt, playerLeadS, playerTrack, playerSpeedMs) {
    this._registerOccupancy(playerLeadS, playerTrack);

    // Update signal aspect ahead of player
    this.signalState = this._checkSignalAhead(playerTrack, playerLeadS, 1, 'player');

    for (const t of this.trains) {
      // Recycle AI trains that are far behind/ahead of player
      if (t.dir === -1 && t.leadS < playerLeadS - 650) {
        t.leadS = playerLeadS + 1350 + Math.random() * 500;
        t.speed = t.maxSpeed * 0.8;
      } else if (t.dir === 1 && t.leadS < playerLeadS - 750) {
        t.leadS = playerLeadS + 850 + Math.random() * 400;
      } else if (t.dir === 1 && t.leadS > playerLeadS + 1950) {
        t.leadS = playerLeadS + 900;
      }

      // Check block signal ahead
      const sig = this._checkSignalAhead(t.track, t.leadS, t.dir, t.id);

      // Check station stop (dwell 6s at stations)
      const nearestSt = Math.round(t.leadS / STATION_INTERVAL) * STATION_INTERVAL;
      const distToStation = Math.abs(t.leadS - nearestSt);

      if (t.dwellTimer > 0) {
        t.dwellTimer -= dt;
        t.speed = 0;
        if (t.dwellTimer <= 0) {
          this.audioEngine?.triggerAIHorn(t.audioHandle);
        }
      } else if (sig === 'RED') {
        t.speed = Math.max(0, t.speed - dt * 5.5);
      } else if (sig === 'YELLOW') {
        const target = t.maxSpeed * 0.45;
        t.speed += (target - t.speed) * Math.min(1, dt * 1.2);
      } else if (distToStation < 18 && t.speed > 0 && Math.abs(t.leadS - t.lastHornS) > 300) {
        // Arrive & stop at station
        t.speed = Math.max(0, t.speed - dt * 6.0);
        if (t.speed < 0.5) {
          t.speed = 0;
          t.dwellTimer = 6.0;
          t.lastHornS = t.leadS;
        }
      } else {
        // Cruise at maxSpeed
        t.speed = Math.min(t.maxSpeed, t.speed + dt * 2.2);
        // Sound AI horn & station PA arrival announcement when approaching station
        if (distToStation < 140 && Math.abs(t.leadS - t.lastHornS) > 400) {
          t.lastHornS = t.leadS;
          this.audioEngine?.triggerAIHorn(t.audioHandle);
          if (Math.abs(t.leadS - playerLeadS) < 350) {
            this.audioEngine?.playAnnouncement(
              'arrive_12951',
              `st_${nearestSt}:${t.id}:arrive`,
              t.vehicles[0]?.mesh?.position
            );
          }
        }
      }

      const deltaS = t.dir * t.speed * dt;
      t.leadS += deltaS;

      // Honk when passing near the player train on the parallel track!
      if (
        t.speed > 3 &&
        Math.abs(t.leadS - playerLeadS) < 150 &&
        Math.abs(t.leadS - t.lastHornS) > 320
      ) {
        t.lastHornS = t.leadS;
        this.audioEngine?.triggerAIHorn(t.audioHandle);
      }

      // Update each AI vehicle along the track spline
      for (const v of t.vehicles) {
        const centerS = t.leadS - t.dir * Math.abs(v.sOffset);
        const front = this.trackSystem.getTrackPoint(centerS + t.dir * v.bogieHalfSpan, t.track);
        const rear = this.trackSystem.getTrackPoint(centerS - t.dir * v.bogieHalfSpan, t.track);
        const mid = front.pos.clone().add(rear.pos).multiplyScalar(0.5);
        v.mesh.position.copy(mid);
        const dirVec = front.pos.clone().sub(rear.pos).normalize();
        v.mesh.lookAt(mid.clone().add(dirVec));
      }

      // Rotate AI bogie wheels
      const ang = (t.speed * dt) / 0.45;
      for (const w of t.wheels) {
        w.rotation.x += ang;
      }

      // Update 3D spatial audio for this AI train (Doppler + distance)
      this.audioEngine?.updateAITrainEmitter(
        t.audioHandle,
        t.speed,
        playerSpeedMs,
        t.dir
      );
    }
  }

  /**
   * Checks if any AI train is on the same track within 380m (warning) or overlapping (collision).
   */
  checkPlayerProximityAndCollision(playerLeadS, playerTrack) {
    const pPt = this.trackSystem.getConsistPointAt(playerLeadS);
    const pMinS = playerLeadS - 710;
    const pMaxS = playerLeadS + 9.5;

    let closestWarning = null;

    for (const t of this.trains) {
      const aiLat = this.trackSystem.getTrackLateralOffset(t.track);
      if (Math.abs(pPt.lat - aiLat) > 2.35) continue;

      const aiA = t.leadS + t.dir * 9;
      const aiB = t.leadS - t.dir * (t.totalLen - 10);
      const aiMinS = Math.min(aiA, aiB);
      const aiMaxS = Math.max(aiA, aiB);

      // Check overlap -> real collision!
      if (pMaxS >= aiMinS && pMinS <= aiMaxS) {
        const impactPos =
          t.vehicles[0]?.mesh?.position?.clone() || pPt.pos.clone();
        return {
          collision: { train: t, point: impactPos },
          warning: null
        };
      }

      // Compute gap distance for lane-change warning
      const gap = pMaxS < aiMinS ? aiMinS - pMaxS : pMinS - aiMaxS;
      if (gap < 380) {
        if (!closestWarning || gap < closestWarning.dist) {
          closestWarning = {
            dist: Math.round(gap),
            trainName: t.name,
            recommendedTrack: playerTrack === 0 ? 'RIGHT TRACK [D]' : 'LEFT TRACK [A]'
          };
        }
      }
    }

    return { collision: null, warning: closestWarning };
  }
}
