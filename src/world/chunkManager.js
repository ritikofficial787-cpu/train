import { STATION_INTERVAL } from './stationBuilder.js';

export const CHUNK_LENGTH = 120; // meters
const CHUNKS_AHEAD = 7; // 840m visible ahead (fast & smooth)
const CHUNKS_BEHIND = 7; // 840m kept behind so 32-coach train stays on loaded track

export class ChunkManager {
  constructor(scene, trackSystem, stationBuilder, environmentBuilder) {
    this.scene = scene;
    this.trackSystem = trackSystem;
    this.stationBuilder = stationBuilder;
    this.environmentBuilder = environmentBuilder;

    this.chunks = new Map(); // chunkIndex -> { group, biome, stationInfo }
    this.switchMeshes = new Set();
  }

  update(leadS) {
    const currentIdx = Math.floor(leadS / CHUNK_LENGTH);
    const minIdx = currentIdx - CHUNKS_BEHIND;
    const maxIdx = currentIdx + CHUNKS_AHEAD;

    // 1. Spawn missing chunks
    for (let idx = minIdx; idx <= maxIdx; idx++) {
      if (!this.chunks.has(idx)) {
        this._createChunk(idx);
      }
    }

    // 2. Remove distant chunks behind (or far ahead if reversing)
    for (const [idx, data] of this.chunks.entries()) {
      if (idx < minIdx - 1 || idx > maxIdx + 1) {
        this.scene.remove(data.group);
        this._disposeGroup(data.group);
        this.chunks.delete(idx);
      }
    }

    // 3. Ensure any newly requested crossover switch has its 3D rails in scene
    for (const sw of this.trackSystem.switches) {
      if (!sw._meshAdded) {
        const mesh = this.trackSystem.buildCrossoverMesh(sw);
        this.scene.add(mesh);
        this.switchMeshes.add(mesh);
        sw._meshAdded = true;
      }
    }
  }

  _createChunk(idx) {
    const sStart = idx * CHUNK_LENGTH;
    const sEnd = sStart + CHUNK_LENGTH;
    const midS = (sStart + sEnd) * 0.5;

    const group = new THREE.Group();

    // Check if this chunk hosts a station center
    const nearestStation = this.stationBuilder.getStationAt(midS);
    const isStationCenter =
      nearestStation.centerS >= sStart && nearestStation.centerS < sEnd;
    const nearStation = Math.abs(midS - nearestStation.centerS) <= 130;

    // Track mesh
    group.add(this.trackSystem.buildTrackChunk(sStart, sEnd));

    // Environment mesh
    const { group: envGrp, biome } = this.environmentBuilder.buildChunkEnvironment(
      idx,
      sStart,
      sEnd,
      nearStation
    );
    group.add(envGrp);

    // Station mesh
    if (isStationCenter) {
      group.add(this.stationBuilder.buildStation(nearestStation));
    }

    this.scene.add(group);
    this.chunks.set(idx, { group, biome, sStart, sEnd });
  }

  getCurrentBiome(leadS) {
    const idx = Math.floor(leadS / CHUNK_LENGTH);
    return this.chunks.get(idx)?.biome || 'city';
  }

  isInsideTunnel(leadS) {
    const idx = Math.floor(leadS / CHUNK_LENGTH);
    const chunk = this.chunks.get(idx);
    return chunk?.biome === 'tunnel';
  }

  getStationProgress(leadS) {
    const idx = Math.floor(leadS / STATION_INTERVAL);
    const current = this.stationBuilder.getStationAt(idx * STATION_INTERVAL);
    const next = this.stationBuilder.getStationAt((idx + 1) * STATION_INTERVAL);
    const distToNext = Math.max(0, next.centerS - leadS);
    return {
      currentName: current.name,
      nextName: next.name,
      distKm: (distToNext / 1000).toFixed(2)
    };
  }

  _disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry) {
        obj.geometry.dispose();
      }
    });
  }
}

import * as THREE from 'three';
