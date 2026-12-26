import * as THREE from 'three';
import { HALF_SPACING, RAIL_HEIGHT, TRACK_GAUGE } from './trackSystem.js';
import {
  createIndianHouse,
  createIndianApartment,
  createRoadsideShop,
  createWaterTower,
  createTracksideMarker,
  createStreetLight,
  createHighRiseLOD,
  createShoppingMall,
  createCityPark,
  createBusStation,
  createRoundabout
} from './proceduralProps.js';

function seededRand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export const ZONE_LABELS = {
  city: 'ZONE 1 • CITY',
  village: 'ZONE 2 • VILLAGE',
  forest: 'ZONE 3 • FOREST',
  mountains: 'ZONE 4 • MOUNTAINS',
  tunnel: 'ZONE 4 • MOUNTAIN TUNNEL',
  snow: 'ZONE 5 • SNOW MOUNTAINS',
  river: 'ZONE 6 • RIVER & BRIDGE',
  valley: 'ZONE 6 • VALLEY VIADUCT',
  crossing: 'ZONE 2 • LEVEL CROSSING',
  industrial: 'ZONE 7 • INDUSTRIAL YARD'
};

export class EnvironmentBuilder {
  constructor(assets, trackSystem) {
    this.assets = assets;
    this.trackSystem = trackSystem;

    this.groundMat = new THREE.MeshStandardMaterial({ color: 0x4d6b3c, roughness: 0.96 });
    this.snowGroundMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });
    this.fieldGreenMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.95 });
    this.fieldGoldMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.95 });
    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      roughness: 0.18,
      metalness: 0.55
    });
    this.roadMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.9 });
    this.highwayMat = this._create4LaneHighwayMaterial();
    this.mountainMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.95 });
    this.greenMountainMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.95 });
    this.snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82 });
    // Brighten tunnel lining slightly instead of dynamic PointLights (prevents shader recompilation lag spikes)
    this.tunnelMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      emissive: 0x1e293b,
      emissiveIntensity: 0.45,
      roughness: 0.9,
      side: THREE.DoubleSide
    });
    this.tunnelRibMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85
    });
    this.bridgeSteelMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.45,
      metalness: 0.72
    });
    this.concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
    this.tunnelLightMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5
    });

    this._prepareTreeInstancing();
    this._initTunnelPortalGeo();
  }

  _buildSlopedGroundRibbon(sStart, sEnd, width, mat) {
    const step = 12.0;
    const count = Math.ceil((sEnd - sStart) / step);
    const verts = [];
    const indices = [];
    const hw = width * 0.5;

    for (let i = 0; i <= count; i++) {
      const s = sStart + i * step;
      const f = this.trackSystem.getCenterlineFrame(s);
      const pL = f.pos.clone().addScaledVector(f.right, -hw);
      const pR = f.pos.clone().addScaledVector(f.right, hw);
      const y = f.pos.y - 0.48;
      verts.push(pL.x, y, pL.z, pR.x, y, pR.z);
      if (i < count) {
        const b = i * 2;
        indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  _buildCurvedHighwayRibbon(sStart, sEnd, latOffset, width) {
    const step = 3.0;
    const count = Math.ceil((sEnd - sStart) / step);
    const verts = [];
    const uvs = [];
    const indices = [];
    const hw = width * 0.5;

    for (let i = 0; i <= count; i++) {
      const s = sStart + i * step;
      const f = this.trackSystem.getCenterlineFrame(s);
      const center = f.pos.clone().addScaledVector(f.right, latOffset);
      const pL = center.clone().addScaledVector(f.right, -hw);
      const pR = center.clone().addScaledVector(f.right, hw);
      const y = center.y - 0.14;
      verts.push(pL.x, y, pL.z, pR.x, y, pR.z);
      const v = (s - sStart) / 20;
      uvs.push(0, v, 1, v);

      if (i < count) {
        const b = i * 2;
        indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.highwayMat);
    mesh.receiveShadow = true;
    return mesh;
  }

  _create4LaneHighwayMaterial() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 512, 512);

    // Asphalt noise
    for (let i = 0; i < 3000; i++) {
      const v = 42 + Math.floor(Math.random() * 25);
      ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }

    // Outer white edge lines
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(14, 0, 8, 512);
    ctx.fillRect(490, 0, 8, 512);

    // Double yellow median divider (separates 2 lanes left & 2 lanes right = 4-lane highway)
    ctx.fillStyle = '#facc15';
    ctx.fillRect(248, 0, 6, 512);
    ctx.fillRect(258, 0, 6, 512);

    // Dashed white lane dividers at 1/4 and 3/4 width
    ctx.fillStyle = '#e2e8f0';
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(132, y, 6, 34);
      ctx.fillRect(374, y, 6, 34);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 });
  }

  _initTunnelPortalGeo() {
    // Horseshoe portal wall with arched opening for 2 tracks
    const shape = new THREE.Shape();
    shape.moveTo(-14, 0);
    shape.lineTo(-14, 10.5);
    shape.lineTo(14, 10.5);
    shape.lineTo(14, 0);
    shape.lineTo(7.4, 0);
    shape.absarc(0, 2.2, 7.4, 0, Math.PI, false);
    shape.lineTo(-7.4, 0);
    shape.closePath();

    this.portalGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 2.2,
      bevelEnabled: false
    });
    this.portalGeo.translate(0, 0, -1.1);
  }

  _prepareTreeInstancing() {
    this.treePrototypes = [];
    const sources = [...(this.assets.trees || [])];
    if (this.assets.treeOld) sources.push(this.assets.treeOld);

    for (const proto of sources) {
      const parts = [];
      proto.updateMatrixWorld(true);
      proto.traverse((obj) => {
        if (obj.isMesh && obj.geometry && obj.material) {
          parts.push({ geometry: obj.geometry, material: obj.material, matrix: obj.matrixWorld.clone() });
        }
      });
      if (parts.length > 0) this.treePrototypes.push(parts);
    }
  }

  getBiomeForChunk(chunkIndex, isStationChunk) {
    if (isStationChunk) return 'city';
    const mod = ((chunkIndex % 16) + 16) % 16;
    if (mod === 1 || mod === 15) return 'city';
    if (mod === 2 || mod === 9) return 'village';
    if (mod === 3 || mod === 11) return 'river';
    if (mod === 4 || mod === 10) return 'forest';
    if (mod === 5) return 'mountains';
    if (mod === 6) return 'tunnel';
    if (mod === 7 || mod === 8) return 'snow';
    if (mod === 12) return 'valley';
    if (mod === 13) return 'crossing';
    if (mod === 14) return 'industrial';
    return 'village';
  }

  buildChunkEnvironment(chunkIndex, sStart, sEnd, isStationChunk) {
    const group = new THREE.Group();
    const midS = (sStart + sEnd) * 0.5;
    const len = sEnd - sStart;
    const f = this.trackSystem.getCenterlineFrame(midS);
    const yaw = Math.atan2(f.tangent.x, f.tangent.z);
    const biome = this.getBiomeForChunk(chunkIndex, isStationChunk);

    // 1. Sloped ground terrain ribbon matching track incline/decline smoothly
    if (biome === 'river') {
      this._buildRiverBridge(group, f, yaw, len);
    } else if (biome === 'valley') {
      this._buildValleyViaduct(group, f, yaw, len);
    } else {
      const gMat = biome === 'snow' ? this.snowGroundMat : this.groundMat;
      group.add(this._buildSlopedGroundRibbon(sStart, sEnd, 480, gMat));
    }

    // 2. Solid, grounded mountain ranges (no floating photogrammetry shells)
    if (biome === 'snow') {
      this._populateSnowMountains(group, chunkIndex, f, yaw, len);
    } else if (biome === 'mountains') {
      this._populateNormalMountains(group, chunkIndex, f, yaw, len);
    } else if (biome !== 'river' && biome !== 'valley') {
      this._addDistantHorizonHills(group, chunkIndex, f, yaw);
    }

    // 3. Zone-specific structures
    if (biome === 'tunnel') {
      this._buildTunnel(group, f, yaw, len);
    } else if (biome === 'crossing') {
      this._buildLevelCrossing(group, f, yaw);
    } else if (biome === 'city') {
      this._populateCity(group, chunkIndex, f, yaw, len, isStationChunk);
    } else if (biome === 'village') {
      this._populateVillage(group, chunkIndex, f, yaw, len);
    } else if (biome === 'forest') {
      this._populateForestTerrain(group, chunkIndex, f, yaw);
    } else if (biome === 'industrial') {
      this._populateIndustrialYard(group, chunkIndex, f, yaw, len);
    }

    // 4. Instanced trees (skip inside tunnel & river/valley gorge)
    if (biome !== 'tunnel' && biome !== 'river' && biome !== 'valley') {
      const treeCount = biome === 'forest' ? 70 : biome === 'snow' ? 28 : biome === 'city' ? 18 : 34;
      this._populateTreesInstanced(group, chunkIndex, f, yaw, len, treeCount, isStationChunk);

      const km = Math.max(0, Math.round(midS / 1000));
      const marker = createTracksideMarker(km);
      marker.position.copy(f.pos).addScaledVector(f.right, -(HALF_SPACING + 3.2));
      marker.rotation.y = yaw;
      group.add(marker);
    }

    // Continuous Curved 3-4 Lane Divided Highways on BOTH sides of the tracks (x = -38m & +38m) in ALL zones
    group.add(this._buildCurvedHighwayRibbon(sStart, sEnd, -38.0, 14.0));
    group.add(this._buildCurvedHighwayRibbon(sStart, sEnd, 38.0, 14.0));

    return { group, biome };
  }

  _populateForestTerrain(group, seed, f, yaw) {
    const local = new THREE.Group();
    local.position.copy(f.pos);
    local.rotation.y = yaw;

    // Place rustic_autumn_road.glb (with road hidden) on outer side of tracks
    if (this.assets.rusticTerrain) {
      const side = seed % 2 === 0 ? -1 : 1;
      const rt = this.assets.rusticTerrain.clone(true);
      rt.position.set(side * 98, -1.5, 0);
      local.add(rt);
    }

    // Place Nevada desert canyon terrain (road removed) & rocks strictly outside both highways (±45m)
    if (this.assets.nevadaTerrain) {
      for (const side of [-1, 1]) {
        const nt = this.assets.nevadaTerrain.clone(true);
        nt.position.set(side * 122, -2.5, 0);
        if (side === 1) nt.rotation.y = Math.PI;
        local.add(nt);
      }
    }

    const dProps = this.assets.desertProps || [];
    for (let i = 0; i < dProps.length; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const p = dProps[i].clone(true);
      p.position.set(side * (62 + i * 10), -0.4, (i - 1.5) * 28);
      local.add(p);
    }
    group.add(local);
  }

  _populateNormalMountains(group, seed, f, yaw, len) {
    const local = new THREE.Group();
    local.position.copy(f.pos);
    local.rotation.y = yaw;

    // Place Nevada canyon terrain flanking outside both highways
    if (this.assets.nevadaTerrain) {
      for (const side of [-1, 1]) {
        const nt = this.assets.nevadaTerrain.clone(true);
        nt.position.set(side * 125, -2.8, 0);
        if (side === 1) nt.rotation.y = Math.PI;
        local.add(nt);
      }
    }

    if (this.assets.mountainRoad) {
      const side = seed % 2 === 0 ? -1 : 1;
      const mr = this.assets.mountainRoad.clone(true);
      mr.position.set(side * 135, -6.0, 0);
      local.add(mr);
    }

    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const r = 42 + seededRand(seed * 11 + i) * 35;
      const h = 42 + seededRand(seed * 17 + i) * 45;
      const z = (Math.floor(i / 2) - 1) * (len * 0.36);
      const x = side * (52 + r + seededRand(seed * 23 + i) * 24);

      const m = new THREE.Mesh(
        new THREE.ConeGeometry(r, h, 8),
        i % 3 === 0 ? this.mountainMat : this.greenMountainMat
      );
      m.position.set(x, h * 0.5 - 3.0, z);
      m.rotation.y = seededRand(seed * 29 + i) * Math.PI;
      m.castShadow = true;
      m.receiveShadow = true;
      local.add(m);
    }
    group.add(local);
  }

  _populateSnowMountains(group, seed, f, yaw, len) {
    const local = new THREE.Group();
    local.position.copy(f.pos);
    local.rotation.y = yaw;

    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const r = 48 + seededRand(seed * 31 + i) * 38;
      const h = 55 + seededRand(seed * 37 + i) * 50;
      const z = (Math.floor(i / 2) - 1) * (len * 0.36);
      const x = side * (68 + r * 0.7 + seededRand(seed * 41 + i) * 28);

      // Rocky mountain base
      const rock = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), this.mountainMat);
      rock.position.set(x, h * 0.5 - 3.5, z);
      rock.rotation.y = seededRand(seed * 43 + i) * Math.PI;
      local.add(rock);

      // Snow cap peak seamlessly sitting on upper 45% of mountain
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(r * 0.48, h * 0.48, 8),
        this.snowCapMat
      );
      cap.position.set(x, h * 0.77 - 3.5, z);
      cap.rotation.y = rock.rotation.y;
      local.add(cap);
    }
    group.add(local);
  }

  _addDistantHorizonHills(group, seed, f, yaw) {
    const local = new THREE.Group();
    local.position.copy(f.pos);
    local.rotation.y = yaw;
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const r = 45 + seededRand(seed * 13 + i) * 45;
      const h = 38 + seededRand(seed * 17 + i) * 50;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), this.mountainMat);
      cone.position.set(side * (165 + seededRand(seed * 23 + i) * 55), h * 0.5 - 5.0, (i - 1.5) * 32);
      local.add(cone);
    }
    group.add(local);
  }

  _buildRiverBridge(group, f, yaw, len) {
    const local = new THREE.Group();
    local.position.copy(f.pos);
    local.rotation.y = yaw;

    // Riverbanks at both ends of the bridge chunk (s = start and end)
    const bankGeo = new THREE.BoxGeometry(480, 7.5, 16);
    for (const zPos of [-len * 0.5 + 4, len * 0.5 - 4]) {
      const bank = new THREE.Mesh(bankGeo, this.groundMat);
      bank.position.set(0, -4.1, zPos);
      bank.receiveShadow = true;
      local.add(bank);
    }

    // Wide river water below the bridge
    const water = new THREE.Mesh(new THREE.PlaneGeometry(480, len + 4), this.waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -7.5;
    local.add(water);

    // Solid railway bridge deck directly supporting both parallel tracks
    const deckW = HALF_SPACING * 2 + 5.8;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.8, len), this.concreteMat);
    deck.position.set(0, -0.55, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    local.add(deck);

    // Concrete piers into river
    const pierGeo = new THREE.BoxGeometry(deckW - 0.6, 8.0, 3.2);
    for (let z = -len * 0.35; z <= len * 0.35; z += 28) {
      const pier = new THREE.Mesh(pierGeo, this.concreteMat);
      pier.position.set(0, -4.6, z);
      pier.castShadow = true;
      local.add(pier);
    }

    // Steel truss side girders + overhead cross-bracing (clears OHE at 6.6m)
    const chordGeo = new THREE.BoxGeometry(0.45, 0.45, len);
    const topY = 7.2;
    for (const side of [-1, 1]) {
      const x = side * (HALF_SPACING + 2.75);
      const topChord = new THREE.Mesh(chordGeo, this.bridgeSteelMat);
      topChord.position.set(x, topY, 0);
      const botChord = new THREE.Mesh(chordGeo, this.bridgeSteelMat);
      botChord.position.set(x, 0.2, 0);
      local.add(topChord, botChord);

      // Vertical & diagonal truss struts every 12m
      for (let z = -len * 0.45; z <= len * 0.45; z += 12) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.38, topY, 0.38), this.bridgeSteelMat);
        post.position.set(x, topY * 0.5, z);
        local.add(post);

        if (side === -1) {
          const cross = new THREE.Mesh(
            new THREE.BoxGeometry(deckW - 0.4, 0.35, 0.35),
            this.bridgeSteelMat
          );
          cross.position.set(0, topY, z);
          local.add(cross);
        }
      }
    }

    group.add(local);
  }

  _buildTunnel(group, f, yaw, len) {
    const local = new THREE.Group();
    local.position.copy(f.pos);
    local.rotation.y = yaw;

    // Thick arched concrete tunnel lining enclosing both tracks (radius 7.8m, centered at y=1.8 -> top at 9.6m)
    const archGeo = new THREE.CylinderGeometry(7.8, 7.8, len, 22, 1, true, 0, Math.PI);
    archGeo.rotateZ(Math.PI / 2);
    archGeo.rotateY(Math.PI / 2);
    const arch = new THREE.Mesh(archGeo, this.tunnelMat);
    arch.position.y = 1.8;
    local.add(arch);

    // Side concrete tunnel walls from Y=0 to Y=2.0
    const wallGeo = new THREE.BoxGeometry(0.8, 2.4, len);
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(wallGeo, this.tunnelMat);
      w.position.set(side * 7.8, 1.0, 0);
      local.add(w);
    }

    // Extruded horseshoe stone/concrete portals at entrance & exit
    for (const zPos of [-len * 0.5 + 1.1, len * 0.5 - 1.1]) {
      const portal = new THREE.Mesh(this.portalGeo, this.concreteMat);
      portal.position.set(0, -0.2, zPos);
      portal.castShadow = true;
      local.add(portal);
    }

    // Interior concrete arch ribs & warm amber tunnel lights every 15m
    const lightGeo = new THREE.BoxGeometry(0.28, 0.28, 0.8);
    const ribGeo = new THREE.TorusGeometry(7.65, 0.22, 6, 18, Math.PI);
    for (let z = -len * 0.4; z <= len * 0.4; z += 15) {
      const rib = new THREE.Mesh(ribGeo, this.tunnelRibMat);
      rib.position.set(0, 1.8, z);
      local.add(rib);

      for (const side of [-1, 1]) {
        const l = new THREE.Mesh(lightGeo, this.tunnelLightMat);
        l.position.set(side * 7.2, 4.5, z);
        local.add(l);
      }
    }

    // Mountain flanks strictly OUTSIDE both 4-lane highways (74 - 24 = 50m > 45m highway edge!)
    const flankGeo = new THREE.ConeGeometry(24, 38, 8);
    for (const side of [-1, 1]) {
      for (let z = -len * 0.32; z <= len * 0.32; z += len * 0.32) {
        const flank = new THREE.Mesh(flankGeo, this.greenMountainMat);
        flank.position.set(side * 74, 17.0, z);
        local.add(flank);
      }
    }
    // Natural conical mountain peaks above the tunnel ceiling (never a flat rectangle)
    const crestPeakGeo = new THREE.ConeGeometry(26, 22, 8);
    for (const zPeak of [-len * 0.22, len * 0.22]) {
      const peak = new THREE.Mesh(crestPeakGeo, this.greenMountainMat);
      peak.position.set(0, 21.0, zPeak);
      local.add(peak);
    }

    group.add(local);
  }

  _buildLevelCrossing(group, f, yaw) {
    const local = new THREE.Group();
    local.position.copy(f.pos);
    local.rotation.y = yaw;

    const road = new THREE.Mesh(new THREE.BoxGeometry(220, 0.08, 9.5), this.roadMat);
    road.position.y = 0.01;
    road.receiveShadow = true;
    local.add(road);

    if (this.assets.crossing) {
      const cross = this.assets.crossing.clone(true);
      cross.position.set(0, 0.02, 0);
      local.add(cross);
    }

    const gateMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.4, 8), postMat);
      post.position.set(side * (HALF_SPACING + 4.2), 0.7, -5.2);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 9.5), gateMat);
      bar.position.set(side * (HALF_SPACING + 4.2), 1.15, 0);
      local.add(post, bar);
    }

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 3.6), this.concreteMat);
    cabin.position.set(-(HALF_SPACING + 8.5), 1.6, 8.5);
    cabin.castShadow = true;
    local.add(cabin);

    group.add(local);
  }

  _buildValleyViaduct(group, f, yaw, len) {
    const local = new THREE.Group();
    local.position.copy(f.pos);
    local.rotation.y = yaw;

    // Valley floor below (-9.5m) with smooth sloped transition ramps at both ends
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(480, len + 4), this.groundMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -9.5;
    floor.receiveShadow = true;
    local.add(floor);

    // Solid railway viaduct deck directly supporting both tracks (train runs OVER it)
    const deckW = HALF_SPACING * 2 + 6.2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.9, len), this.concreteMat);
    deck.position.set(0, -0.6, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    local.add(deck);

    // Side safety parapets/railings along deck edges
    const railGeo = new THREE.BoxGeometry(0.35, 1.1, len);
    for (const side of [-1, 1]) {
      const parapet = new THREE.Mesh(railGeo, this.concreteMat);
      parapet.position.set(side * (deckW * 0.5 - 0.2), 0.35, 0);
      local.add(parapet);
    }

    // Tall concrete viaduct piers reaching down to the valley floor
    const pierGeo = new THREE.BoxGeometry(deckW - 0.8, 9.5, 3.4);
    for (let z = -len * 0.36; z <= len * 0.36; z += 24) {
      const pier = new THREE.Mesh(pierGeo, this.concreteMat);
      pier.position.set(0, -5.2, z);
      pier.castShadow = true;
      local.add(pier);
    }

    group.add(local);
  }

  _populateCity(group, seed, f, yaw, len, isStationChunk) {
    const local = new THREE.Group();
    local.position.copy(f.pos);
    local.rotation.y = yaw;

    const minDist = isStationChunk ? 56 : 50;
    const bList = this.assets.buildings || [];

    // Streetlights along the inner edge of both curved highways
    for (const side of [-1, 1]) {
      for (let z = -len * 0.4; z <= len * 0.4; z += 30) {
        const sl = createStreetLight();
        sl.position.set(side * 30.2, -0.3, z);
        if (side === -1) sl.rotation.y = Math.PI;
        local.add(sl);
      }
    }

    // Grounded Tokyo Scene blocks outside track corridor
    if (!isStationChunk && this.assets.tokyoScene && seed % 2 === 0) {
      const ts = this.assets.tokyoScene.clone(true);
      ts.position.set(82, -0.5, 0);
      local.add(ts);
    }

    // Add Parks, Bus Stations, Malls, Roundabouts & LOD High-Rises in City Zones
    if (!isStationChunk) {
      if (seed % 2 === 0) {
        const park = createCityPark();
        park.position.set(-72, -0.4, 24);
        local.add(park);

        const rbt = createRoundabout();
        rbt.position.set(-56, -0.4, -28);
        local.add(rbt);
      } else {
        const busSt = createBusStation();
        busSt.position.set(-66, -0.4, 0);
        local.add(busSt);

        const mall = createShoppingMall(seed);
        mall.position.set(74, -0.4, -18);
        local.add(mall);
      }
    }

    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (minDist + seededRand(seed * 31 + i) * 68);
      const z = (seededRand(seed * 37 + i) - 0.5) * (len - 16);
      const rotY = Math.floor(seededRand(seed * 41 + i) * 4) * (Math.PI / 2);

      if (bList.length > 0 && i % 4 === 0) {
        const b = bList[i % bList.length].clone(true);
        const sc = 0.85 + seededRand(seed * 43 + i) * 0.45;
        b.scale.multiplyScalar(sc);
        b.position.set(x, -0.35, z);
        b.rotation.y = rotY;
        local.add(b);
      } else if (i % 4 === 1) {
        const apt = createIndianApartment(seed * 19 + i);
        apt.position.set(x, -0.35, z);
        apt.rotation.y = rotY;
        local.add(apt);
      } else if (i % 4 === 2) {
        const hr = createHighRiseLOD(seed * 29 + i);
        hr.position.set(side * (78 + seededRand(seed * 53 + i) * 40), -0.35, z);
        hr.rotation.y = rotY;
        local.add(hr);
      } else {
        const shop = createRoadsideShop(seed * 23 + i);
        shop.position.set(side * 52, -0.35, z);
        shop.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        local.add(shop);
      }
    }
    group.add(local);
  }

  _populateVillage(group, seed, f, yaw, len) {
    const local = new THREE.Group();
    local.position.copy(f.pos);
    local.rotation.y = yaw;

    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      // Place all village houses strictly OUTSIDE the ±31..45m 4-lane highways
      const x = side * (53 + seededRand(seed * 71 + i) * 38);
      const z = (seededRand(seed * 73 + i) - 0.5) * (len - 18);
      if (this.assets.izba && i < 3) {
        const house = this.assets.izba.clone(true);
        house.position.set(x, -0.25, z);
        house.rotation.y = seededRand(seed * 79 + i) * Math.PI * 2;
        house.scale.multiplyScalar(0.8 + seededRand(seed * 83 + i) * 0.35);
        local.add(house);
      } else {
        const ih = createIndianHouse(seed * 17 + i);
        ih.position.set(x, -0.35, z);
        ih.rotation.y = seededRand(seed * 89 + i) * Math.PI * 2;
        local.add(ih);
      }
    }
    if (seed % 2 === 0) {
      const wt = createWaterTower();
      wt.position.set(55, -0.35, 18);
      local.add(wt);
    }
    this._addCropPatches(local, seed, len);
    group.add(local);
  }

  _populateIndustrialYard(group, seed, f, yaw, len) {
    const local = new THREE.Group();
    local.position.copy(f.pos);
    local.rotation.y = yaw;

    if (this.assets.railStraight) {
      const rs = this.assets.railStraight.clone(true);
      rs.position.set(HALF_SPACING + 11, 0.05, 0);
      local.add(rs);
    }

    const yardX = HALF_SPACING + 11;
    const railGeo = new THREE.BoxGeometry(0.08, 0.16, len * 0.85);
    const rL = new THREE.Mesh(railGeo, this.trackSystem.railMat);
    rL.position.set(yardX - TRACK_GAUGE * 0.5, 0.08, 0);
    const rR = new THREE.Mesh(railGeo, this.trackSystem.railMat);
    rR.position.set(yardX + TRACK_GAUGE * 0.5, 0.08, 0);
    local.add(rL, rR);

    const yardCars = [
      this.assets.freightTanker,
      this.assets.freightBoxcar,
      this.assets.freightTanker,
      this.assets.freightBoxcar
    ].filter(Boolean);

    let zPos = 28;
    for (const carProto of yardCars) {
      const car = carProto.clone(true);
      car.position.set(yardX, RAIL_HEIGHT, zPos);
      local.add(car);
      zPos -= 18;
    }

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.6, metalness: 0.4 });
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (55 + seededRand(seed * 89 + i) * 35);
      const z = (i - 1.5) * 26;
      if (i === 0 && this.assets.brutalist) {
        const b = this.assets.brutalist.clone(true);
        b.position.set(x, -0.2, z);
        local.add(b);
      } else {
        const shed = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 22), wallMat);
        shed.position.set(x, 3.5, z);
        shed.castShadow = true;
        local.add(shed);
        const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 18, 10), roofMat);
        chimney.position.set(x + side * 6, 8.8, z);
        local.add(chimney);
      }
    }
    group.add(local);
  }

  _addCropPatches(local, seed, len) {
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const w = 26 + seededRand(seed * 19 + i) * 35;
      const d = 24 + seededRand(seed * 29 + i) * 30;
      const mat = i % 3 === 0 ? this.fieldGoldMat : this.fieldGreenMat;
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(side * (62 + seededRand(seed * 11 + i) * 35), -0.44, (i - 2.5) * (len / 6));
      patch.receiveShadow = true;
      local.add(patch);
    }
  }

  _populateTreesInstanced(group, seed, f, yaw, len, count, isStationChunk) {
    if (this.treePrototypes.length === 0) return;

    // Keep trees outside both 4-lane highways (which occupy ±31m..±45m)
    const minClearance = isStationChunk ? 54 : 49;
    const dummy = new THREE.Object3D();

    for (let pIdx = 0; pIdx < this.treePrototypes.length; pIdx++) {
      const perProto = Math.max(4, Math.floor(count / this.treePrototypes.length));
      const matrices = [];

      for (let i = 0; i < perProto; i++) {
        const sVal = seed * 101 + pIdx * 37 + i;
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (minClearance + seededRand(sVal) * 95);
        const z = (seededRand(sVal + 3) - 0.5) * len;
        const scale = 0.75 + seededRand(sVal + 7) * 0.75;

        const worldPos = new THREE.Vector3(x, 0, z)
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
          .add(f.pos);
        const fAtTree = this.trackSystem.getCenterlineFrame(f.pos.z + z);
        worldPos.y = fAtTree.pos.y - 0.42;

        dummy.position.copy(worldPos);
        dummy.rotation.set(0, seededRand(sVal + 11) * Math.PI * 2, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
      }

      for (const part of this.treePrototypes[pIdx]) {
        const inst = new THREE.InstancedMesh(part.geometry, part.material, matrices.length);
        inst.castShadow = false;
        inst.receiveShadow = true;
        for (let m = 0; m < matrices.length; m++) {
          const finalMat = matrices[m].clone().multiply(part.matrix);
          inst.setMatrixAt(m, finalMat);
        }
        inst.instanceMatrix.needsUpdate = true;
        group.add(inst);
      }
    }
  }
}
