import * as THREE from 'three';
import { HALF_SPACING, RAIL_HEIGHT, TRACK_GAUGE } from './trackSystem.js';
import { createBogie } from '../train/bogieBuilder.js';
import {
  createWaterTower,
  createStationClock,
  createDigitalBoard,
  createRoadsideShop,
  createRoadVehicle,
  createPedestrian
} from './proceduralProps.js';

export const STATION_NAMES = [
  'NEW DELHI JN',
  'MATHURA JN',
  'AGRA CANTT',
  'GWALIOR JN',
  'JHANSI JN',
  'BHOPAL JN',
  'ITARSI JN',
  'NAGPUR JN',
  'BALLARSHAH',
  'VIJAYAWADA JN',
  'GUDUR JN',
  'CHENNAI CENTRAL'
];

export const STATION_INTERVAL = 1680;

export class StationBuilder {
  constructor(assets, trackSystem) {
    this.assets = assets;
    this.trackSystem = trackSystem;

    this.platformMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 });
    this.edgeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.7 });
    this.roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.35 });
    this.pillarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.6 });
    this.benchMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    this.fobMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.5 });
  }

  getStationAt(s) {
    const idx = Math.round(s / STATION_INTERVAL);
    const centerS = idx * STATION_INTERVAL;
    const name = STATION_NAMES[((idx % STATION_NAMES.length) + STATION_NAMES.length) % STATION_NAMES.length];
    const isMajor = idx % 2 === 0;
    return { index: idx, centerS, name, isMajor };
  }

  buildStation(stationInfo) {
    const { index, centerS, name, isMajor } = stationInfo;
    const group = new THREE.Group();
    const f = this.trackSystem.getCenterlineFrame(centerS);
    const yaw = Math.atan2(f.tangent.x, f.tangent.z);

    group.position.copy(f.pos);
    group.rotation.y = yaw;

    const platLen = isMajor ? 220 : 150;
    const platWidth = isMajor ? 7.5 : 5.5;

    // 1. Left & Right Platforms
    const sideOffsets = [-(HALF_SPACING + 2.0 + platWidth * 0.5), HALF_SPACING + 2.0 + platWidth * 0.5];
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const xOff = sideOffsets[sIdx];
      const plat = new THREE.Mesh(new THREE.BoxGeometry(platWidth, 1.05, platLen), this.platformMat);
      plat.position.set(xOff, 0.52, 0);
      plat.receiveShadow = true;
      plat.castShadow = true;
      group.add(plat);

      const stripX = sIdx === 0 ? xOff + platWidth * 0.5 - 0.2 : xOff - platWidth * 0.5 + 0.2;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, platLen), this.edgeMat);
      strip.position.set(stripX, 1.06, 0);
      group.add(strip);

      const roofLen = platLen * 0.65;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(platWidth - 0.6, 0.22, roofLen), this.roofMat);
      roof.position.set(xOff, 4.85, 0);
      roof.castShadow = true;
      group.add(roof);

      const pillarGeo = new THREE.CylinderGeometry(0.12, 0.14, 3.8, 8);
      for (let z = -roofLen * 0.45; z <= roofLen * 0.45; z += 18) {
        const p = new THREE.Mesh(pillarGeo, this.pillarMat);
        p.position.set(xOff, 2.95, z);
        p.castShadow = true;
        group.add(p);

        const bench = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 2.2), this.benchMat);
        bench.position.set(xOff, 1.3, z + 4.5);
        group.add(bench);

        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(0.6, 0.14, 0.35),
          new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.7 })
        );
        lamp.position.set(xOff, 4.68, z);
        group.add(lamp);
      }

      group.add(this._createNameBoard(name, xOff, platLen * 0.42));
      group.add(this._createNameBoard(name, xOff, -platLen * 0.42));

      // Station clock, digital arrival/departure board, food stalls & waiting pedestrians
      const clock = createStationClock();
      clock.position.set(xOff, 4.15, 0);
      group.add(clock);

      const dBoard = createDigitalBoard(name);
      dBoard.position.set(xOff, 3.2, sIdx === 0 ? 22 : -22);
      group.add(dBoard);

      const stall = createRoadsideShop(index * 7 + sIdx);
      stall.position.set(xOff, 1.05, sIdx === 0 ? -18 : 18);
      stall.rotation.y = sIdx === 0 ? Math.PI / 2 : -Math.PI / 2;
      stall.scale.setScalar(0.65);
      group.add(stall);

      for (let p = 0; p < 8; p++) {
        const ped = createPedestrian(index * 13 + sIdx * 9 + p);
        ped.position.set(
          xOff + (sIdx === 0 ? 1.2 : -1.2),
          1.05,
          (p - 3.5) * 14
        );
        group.add(ped);
      }
    }

    // Overhead railway water tower & station parking lot
    const tower = createWaterTower();
    tower.position.set(-(HALF_SPACING + 28), 0, -platLen * 0.38);
    group.add(tower);

    const parkingColors = [0x2563eb, 0xfacc15, 0xef4444, 0xf8fafc];
    const glbCars = this.assets.cars || [];
    for (let k = 0; k < 5; k++) {
      const car =
        glbCars.length > 0 && k < 3
          ? glbCars[(index + k) % glbCars.length].clone(true)
          : createRoadVehicle(k % 2 === 0 ? 'car' : 'auto', parkingColors[k % parkingColors.length]);
      car.position.set(HALF_SPACING + 24, 0, -28 + k * 7);
      car.rotation.y = Math.PI / 2;
      group.add(car);
    }

    // 2. Station Buildings (placed well outside both tracks & platforms so tracks stay 100% clear)
    if (this.assets.station) {
      const stModel = this.assets.station.clone(true);
      const sideSign = isMajor ? 1 : index % 2 === 0 ? -1 : 1;
      stModel.position.set(sideSign * (HALF_SPACING + 33.5), 0.2, 0);
      if (sideSign === 1) stModel.rotation.y = Math.PI;
      group.add(stModel);
    }

    // 3. Foot Overbridge
    const fobSpan = (HALF_SPACING + 2.0 + platWidth) * 2 - 2;
    const fobDeck = new THREE.Mesh(new THREE.BoxGeometry(fobSpan, 0.35, 3.2), this.fobMat);
    fobDeck.position.set(0, 6.8, 12);
    fobDeck.castShadow = true;
    group.add(fobDeck);

    // 4. 3-Aspect Signals
    group.add(this._createSignal(-(HALF_SPACING + 1.8), platLen * 0.5 + 15, 'green'));
    group.add(this._createSignal(HALF_SPACING + 1.8, -(platLen * 0.5 + 15), 'yellow'));

    // 5. Multiple Stationary Trains across platforms & sidings aligned to station platforms
    if (isMajor) {
      this._addVariedTrain(group, HALF_SPACING + 14.5, 45, 'class91_mark3', 4);
      this._addVariedTrain(group, -(HALF_SPACING + 14.5), 40, 'indian', 4);
      this._addVariedTrain(group, HALF_SPACING + 21.5, 35, index % 4 === 0 ? 'highspeed' : 'ginza', 1);
    } else {
      this._addVariedTrain(group, HALF_SPACING + 13.5, 35, index % 2 === 0 ? 'dmu' : 'ginza', index % 2 === 0 ? 3 : 1);
    }

    return group;
  }

  _createNameBoard(stationName, x, z) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(stationName, 256, 82);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.3, 4.2),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })
    );
    board.position.set(x, 2.7, z);
    board.rotation.y = Math.PI / 2;

    const grp = new THREE.Group();
    const legGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.8, 6);
    const l1 = new THREE.Mesh(legGeo, this.pillarMat);
    l1.position.set(x - 1.5, 1.8, z);
    const l2 = new THREE.Mesh(legGeo, this.pillarMat);
    l2.position.set(x + 1.5, 1.8, z);
    grp.add(board, l1, l2);
    return grp;
  }

  _createSignal(x, z, aspect = 'green') {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 5.2, 8), this.pillarMat);
    post.position.y = 2.6;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.3, 0.35), new THREE.MeshStandardMaterial({ color: 0x111827 }));
    head.position.y = 4.9;
    const color = aspect === 'green' ? 0x22c55e : aspect === 'yellow' ? 0xfacc15 : 0xef4444;
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.0 })
    );
    lamp.position.set(0, aspect === 'green' ? 4.55 : 4.95, 0.16);
    g.add(post, head, lamp);
    return g;
  }

  _addVariedTrain(parent, xOffset, zStart, kind, count) {
    const trainGrp = new THREE.Group();
    trainGrp.position.set(xOffset, 0, zStart);

    const sidingLen = (count + 1) * 22 + 24;
    const zCenter = -sidingLen * 0.35;

    // Ballast bed + sleepers under stationary train so it never looks like it is on grass
    const ballast = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.32, sidingLen),
      this.trackSystem.ballastMat
    );
    ballast.position.set(0, -0.14, zCenter);
    ballast.receiveShadow = true;
    trainGrp.add(ballast);

    const sleeperGeo = new THREE.BoxGeometry(2.5, 0.12, 0.26);
    for (let zs = zCenter - sidingLen * 0.48; zs <= zCenter + sidingLen * 0.48; zs += 1.0) {
      const sl = new THREE.Mesh(sleeperGeo, this.trackSystem.sleeperMat);
      sl.position.set(0, 0.04, zs);
      trainGrp.add(sl);
    }

    const railGeo = new THREE.BoxGeometry(0.08, 0.16, sidingLen);
    const rL = new THREE.Mesh(railGeo, this.trackSystem.railMat);
    rL.position.set(-TRACK_GAUGE * 0.5, 0.10, zCenter);
    const rR = new THREE.Mesh(railGeo, this.trackSystem.railMat);
    rR.position.set(TRACK_GAUGE * 0.5, 0.10, zCenter);
    trainGrp.add(rL, rR);

    let zCursor = 0;

    if (kind === 'highspeed' && this.assets.highSpeedTrain) {
      const hs = this.assets.highSpeedTrain.clone(true);
      hs.position.set(0, RAIL_HEIGHT, zCursor);
      trainGrp.add(hs);
      parent.add(trainGrp);
      return;
    }

    if (kind === 'ginza' && this.assets.ginzaTrain) {
      const gCar = this.assets.ginzaTrain.clone(true);
      gCar.position.set(0, RAIL_HEIGHT, zCenter);
      trainGrp.add(gCar);
      parent.add(trainGrp);
      return;
    }

    if (kind === 'class91_mark3' && this.assets.class91) {
      const loco = this.assets.class91.clone(true);
      loco.position.set(0, RAIL_HEIGHT, zCursor);
      trainGrp.add(loco);
      zCursor -= 20.5;
      for (let i = 0; i < count; i++) {
        if (this.assets.mark3) {
          const car = this.assets.mark3.clone(true);
          car.position.set(0, RAIL_HEIGHT, zCursor);
          trainGrp.add(car);
        }
        zCursor -= 21.8;
      }
      parent.add(trainGrp);
      return;
    }

    if (kind === 'dmu' && this.assets.dmuLoco) {
      const loco = this.assets.dmuLoco.clone(true);
      loco.position.set(0, RAIL_HEIGHT, zCursor);
      trainGrp.add(loco);
      zCursor -= 20.5;
      for (let i = 0; i < count; i++) {
        if (this.assets.dmuCoach) {
          const car = this.assets.dmuCoach.clone(true);
          car.position.set(0, RAIL_HEIGHT, zCursor);
          trainGrp.add(car);
        }
        zCursor -= 20.5;
      }
      parent.add(trainGrp);
      return;
    }

    // Default: WAP-4 + Indian coaches
    if (this.assets.wap4) {
      const loco = this.assets.wap4.clone(true);
      loco.position.set(0, RAIL_HEIGHT, zCursor);
      trainGrp.add(loco);
      zCursor -= 19.8;
    }
    for (let i = 0; i < count; i++) {
      const b1 = createBogie();
      b1.group.position.set(0, RAIL_HEIGHT, zCursor + 7.0);
      const b2 = createBogie();
      b2.group.position.set(0, RAIL_HEIGHT, zCursor - 7.0);
      trainGrp.add(b1.group, b2.group);
      if (this.assets.coach) {
        const c = this.assets.coach.clone(true);
        c.position.set(0, RAIL_HEIGHT + 0.52, zCursor);
        trainGrp.add(c);
      }
      zCursor -= 21.3;
    }
    parent.add(trainGrp);
  }
}
