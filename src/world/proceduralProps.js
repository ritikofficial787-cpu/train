import * as THREE from 'three';

function rand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const WALL_COLORS = [0xfef3c7, 0xfde68a, 0xfed7aa, 0xe2e8f0, 0xd1fae5, 0xfecdd3, 0xdbeafe];
const ROOF_MAT = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85 });
const CONCRETE_MAT = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88 });
const DARK_METAL_MAT = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
const GLASS_MAT = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.7 });
const WOOD_MAT = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
const TANK_MAT = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });

/**
 * Detailed Indian village/town house with terrace/sloped roof, veranda, windows, door, & roof tank.
 */
export function createIndianHouse(seed) {
  const g = new THREE.Group();
  const w = 6.5 + rand(seed + 1) * 3.5;
  const h = 3.6 + rand(seed + 2) * 1.2;
  const d = 6.0 + rand(seed + 3) * 3.0;
  const wallColor = WALL_COLORS[Math.floor(rand(seed + 4) * WALL_COLORS.length)];
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.88 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Parapet terrace roof or pitched roof
  if (seed % 2 === 0) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.28, d + 0.4), CONCRETE_MAT);
    roof.position.y = h + 0.14;
    g.add(roof);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.0, 10), TANK_MAT);
    tank.position.set(w * 0.25, h + 0.78, d * 0.2);
    g.add(tank);
  } else {
    const pitched = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.2, 4), ROOF_MAT);
    pitched.rotation.y = Math.PI / 4;
    pitched.position.y = h + 1.1;
    pitched.castShadow = true;
    g.add(pitched);
  }

  // Front door & windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.12), WOOD_MAT);
  door.position.set(0, 1.05, d * 0.5 + 0.04);
  g.add(door);

  for (const xSide of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 0.1), GLASS_MAT);
    win.position.set(xSide * (w * 0.28), h * 0.55, d * 0.5 + 0.04);
    g.add(win);
  }

  return g;
}

/**
 * Multi-storey Indian apartment building with balconies, window grid & rooftop water tank.
 */
export function createIndianApartment(seed) {
  const g = new THREE.Group();
  const floors = 3 + Math.floor(rand(seed + 1) * 4);
  const w = 11 + rand(seed + 2) * 5;
  const d = 9 + rand(seed + 3) * 4;
  const floorH = 3.2;
  const totalH = floors * floorH;
  const wallColor = WALL_COLORS[Math.floor(rand(seed + 5) * WALL_COLORS.length)];
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, totalH, d), wallMat);
  body.position.y = totalH * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Parapet & water tank
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.4, d + 0.5), CONCRETE_MAT);
  roof.position.y = totalH + 0.2;
  g.add(roof);

  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.6, 10), TANK_MAT);
  tank.position.set(-w * 0.25, totalH + 1.2, 0);
  g.add(tank);

  // Balconies & windows per floor
  const balconyGeo = new THREE.BoxGeometry(w * 0.65, 0.25, 1.1);
  const railGeo = new THREE.BoxGeometry(w * 0.65, 0.85, 0.08);
  const winGeo = new THREE.BoxGeometry(1.3, 1.2, 0.1);

  for (let f = 1; f < floors; f++) {
    const y = f * floorH;
    const bal = new THREE.Mesh(balconyGeo, CONCRETE_MAT);
    bal.position.set(0, y + 0.15, d * 0.5 + 0.55);
    const rail = new THREE.Mesh(railGeo, DARK_METAL_MAT);
    rail.position.set(0, y + 0.65, d * 0.5 + 1.05);
    g.add(bal, rail);

    for (const wx of [-w * 0.3, 0, w * 0.3]) {
      const win = new THREE.Mesh(winGeo, GLASS_MAT);
      win.position.set(wx, y + 1.6, d * 0.5 + 0.05);
      g.add(win);
    }
  }

  return g;
}

/**
 * Roadside Indian shop / chai stall with striped awning and signboard.
 */
export function createRoadsideShop(seed) {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: WALL_COLORS[Math.floor(rand(seed + 7) * WALL_COLORS.length)],
    roughness: 0.85
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.3, 4.4), wallMat);
  body.position.y = 1.65;
  body.castShadow = true;
  g.add(body);

  const awningMat = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0xdc2626 : 0x0284c7,
    roughness: 0.7
  });
  const awning = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.16, 1.8), awningMat);
  awning.position.set(0, 2.55, 2.9);
  awning.rotation.x = 0.25;
  g.add(awning);

  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.0, 0.7), WOOD_MAT);
  counter.position.set(0, 0.5, 2.35);
  g.add(counter);

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.7, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.25 })
  );
  sign.position.set(0, 3.1, 2.25);
  g.add(sign);

  return g;
}

/**
 * Classic Indian Railway concrete overhead water tower.
 */
export function createWaterTower() {
  const g = new THREE.Group();
  const legGeo = new THREE.CylinderGeometry(0.28, 0.34, 10, 8);
  for (const [lx, lz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) {
    const leg = new THREE.Mesh(legGeo, CONCRETE_MAT);
    leg.position.set(lx, 5, lz);
    leg.castShadow = true;
    g.add(leg);
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 3.8, 16), CONCRETE_MAT);
  tank.position.y = 11.8;
  tank.castShadow = true;
  g.add(tank);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.2, 16), ROOF_MAT);
  cap.position.y = 14.3;
  g.add(cap);
  return g;
}

/**
 * Hanging Indian Railway station clock.
 */
export function createStationClock() {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.2, 16), DARK_METAL_MAT);
  rim.rotation.z = Math.PI / 2;
  const face = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 0.22, 16),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef3c7, emissiveIntensity: 0.4 })
  );
  face.rotation.z = Math.PI / 2;
  g.add(rim, face);
  return g;
}

/**
 * Digital LED Arrival / Departure Board for major railway stations.
 */
export function createDigitalBoard(stationName) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 184);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(`INDIAN RAILWAYS • ${stationName}`, 20, 42);
  ctx.fillStyle = '#22c55e';
  ctx.font = '22px monospace';
  ctx.fillText('12002 SHATABDI EXP   PF-1  ON TIME', 20, 92);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('12951 RAJDHANI EXP   PF-2  ARRIVING', 20, 134);
  ctx.fillStyle = '#f87171';
  ctx.fillText('12627 KARNATAKA EXP  PF-3  DEPARTED', 20, 172);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 1.4, 3.8),
    new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.65 })
  );
}

/**
 * Trackside Kilometer Marker & Electrical Relay Box.
 */
export function createTracksideMarker(km) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, 0.14), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
  post.position.y = 0.55;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.25, 0.15), DARK_METAL_MAT);
  cap.position.y = 1.05;
  g.add(post, cap);

  if (km % 2 === 0) {
    const relay = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.7), CONCRETE_MAT);
    relay.position.set(1.4, 0.65, 0);
    g.add(relay);
  }
  return g;
}

/**
 * Streetlight pole with glowing lamp.
 */
export function createStreetLight() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 8), DARK_METAL_MAT);
  pole.position.y = 3.1;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.1), DARK_METAL_MAT);
  arm.position.set(0.65, 6.1, 0);
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.12, 0.25),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.2 })
  );
  bulb.position.set(1.25, 6.02, 0);
  g.add(pole, arm, bulb);
  return g;
}

/**
 * Road vehicle (car, truck, or auto-rickshaw) for living road traffic & parking lots.
 */
export function createRoadVehicle(kind = 'car', colorHex = 0x2563eb) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.3 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);

  if (kind === 'truck') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.2, 2.2), bodyMat);
    cab.position.set(0, 1.4, 1.8);
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 2.5, 4.8),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 })
    );
    cargo.position.set(0, 1.6, -1.8);
    g.add(cab, cargo);
  } else if (kind === 'auto') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.1, 2.2), new THREE.MeshStandardMaterial({ color: 0x16a34a }));
    base.position.y = 0.8;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.65, 2.1), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
    canopy.position.y = 1.65;
    g.add(base, canopy);
  } else {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.75, 4.1), bodyMat);
    chassis.position.y = 0.65;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.65, 2.1), GLASS_MAT);
    cabin.position.set(0, 1.3, -0.2);
    g.add(chassis, cabin);
  }

  for (const [wx, wz] of [[-0.85, 1.2], [0.85, 1.2], [-0.85, -1.2], [0.85, -1.2]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.35, wz);
    g.add(w);
  }
  return g;
}

/**
 * Stylized pedestrian for animated station platforms.
 */
export function createPedestrian(seed) {
  const g = new THREE.Group();
  const shirtColor = WALL_COLORS[Math.floor(rand(seed + 13) * WALL_COLORS.length)];
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.65, 0.25),
    new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.85 })
  );
  torso.position.y = 1.15;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 })
  );
  head.position.y = 1.65;
  const legs = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.75, 0.22),
    DARK_METAL_MAT
  );
  legs.position.y = 0.4;
  g.add(torso, head, legs);
  return g;
}

/**
 * LOD High-Rise Skyscraper (detailed nearby, simple silhouette at >260m).
 */
export function createHighRiseLOD(seed) {
  const lod = new THREE.LOD();
  const floors = 8 + Math.floor(rand(seed + 3) * 8);
  const w = 14 + rand(seed + 5) * 6;
  const d = 14 + rand(seed + 7) * 6;
  const h = floors * 3.3;
  const color = WALL_COLORS[Math.floor(rand(seed + 11) * WALL_COLORS.length)];

  const hi = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.75 })
  );
  body.position.y = h * 0.5;
  hi.add(body);

  // Glass curtain strips & rooftop helipad/spire
  const glassStrip = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.15, h * 0.85, d * 0.65),
    GLASS_MAT
  );
  glassStrip.position.y = h * 0.5;
  hi.add(glassStrip);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.4, 6, 8), DARK_METAL_MAT);
  spire.position.y = h + 3;
  hi.add(spire);

  const low = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ color })
  );
  low.position.y = h * 0.5;

  lod.addLevel(hi, 0);
  lod.addLevel(low, 260);
  return lod;
}

/**
 * Commercial Shopping Mall / Market Complex.
 */
export function createShoppingMall(seed) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(24, 9, 18),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 })
  );
  base.position.y = 4.5;
  const atrium = new THREE.Mesh(new THREE.BoxGeometry(14, 11, 10), GLASS_MAT);
  atrium.position.y = 5.5;
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(12, 1.8, 0.3),
    new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.4 })
  );
  sign.position.set(0, 8.2, 9.2);
  g.add(base, atrium, sign);
  return g;
}

/**
 * City Park with green lawn, footpath, trees/bushes, fountain & playground.
 */
export function createCityPark() {
  const g = new THREE.Group();
  const lawn = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.95 })
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = 0.04;
  g.add(lawn);

  const pathMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 });
  const p1 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 34), pathMat);
  p1.rotation.x = -Math.PI / 2;
  p1.position.y = 0.06;
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(34, 3.2), pathMat);
  p2.rotation.x = -Math.PI / 2;
  p2.position.y = 0.06;
  g.add(p1, p2);

  // Central fountain
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.6, 16), CONCRETE_MAT);
  basin.position.y = 0.3;
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 2.8, 0.65, 16),
    new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.2, metalness: 0.4 })
  );
  water.position.y = 0.32;
  g.add(basin, water);
  return g;
}

/**
 * City Bus Terminal with covered shelter bays.
 */
export function createBusStation() {
  const g = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.BoxGeometry(22, 0.25, 16), CONCRETE_MAT);
  pad.position.y = 0.12;
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(18, 0.3, 8),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 })
  );
  roof.position.set(0, 4.2, 0);
  g.add(pad, roof);

  for (const px of [-7, 0, 7]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.0, 8), DARK_METAL_MAT);
    col.position.set(px, 2.1, 0);
    g.add(col);
  }
  return g;
}

/**
 * Side-street Roundabout connecting urban blocks outside the main highway.
 */
export function createRoundabout() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.5, 9.5, 24),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  const island = new THREE.Mesh(
    new THREE.CylinderGeometry(4.4, 4.5, 0.35, 24),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.95 })
  );
  island.position.y = 0.18;
  g.add(ring, island);
  return g;
}
