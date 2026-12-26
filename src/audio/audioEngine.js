import * as THREE from 'three';
import { AnnouncementSystem } from './announcementSystem.js';

export const AUDIO_FILES_SPEC = {
  engine_start: './assests/audio/engine_start.mp3',
  engine_idle: './assests/audio/engine_idle.mp3',
  engine_run: './assests/audio/engine_run.mp3',
  engine_stop: './assests/audio/engine_stop.mp3',
  horn_long: './assests/audio/horn_long.mp3',
  horn_short: './assests/audio/horn_short.mp3',
  horn_repeat: './assests/audio/horn_repeat.mp3',
  ai_horn: './assests/audio/ai_horn.mp3',
  track_roll: './assests/audio/track_roll.mp3',
  track_joint: './assests/audio/track_joint.mp3',
  brake_air: './assests/audio/brake_air.mp3',
  brake_squeal: './assests/audio/brake_squeal.mp3',
  crossing_bell: './assests/audio/crossing_bell.mp3',
  station_ambience: './assests/audio/station_ambience.mp3',
  birds: './assests/audio/birds.mp3',
  wind: './assests/audio/wind.mp3'
};

const STORAGE_KEY = 'indian_rail_audio_v1';

export class AudioEngine {
  constructor(camera, scene = null) {
    this.camera = camera;
    this.listener = new THREE.AudioListener();
    this.camera.add(this.listener);
    this.announcements = scene ? new AnnouncementSystem(this.listener, scene) : null;

    this.enabled = false;
    this.muted = false;
    this.isCockpit = false;
    this.hornIndex = 0;

    this.volumes = {
      master: 0.85,
      engine: 0.8,
      horn: 0.9,
      track: 0.75,
      environment: 0.7,
      announcements: 0.85
    };

    this._loadSavedSettings();

    this.buffers = new Map();
    this.missingFiles = Object.keys(AUDIO_FILES_SPEC);
    this.loadedFiles = [];

    this.playerSources = {};
    this.envSources = {};
    this.aiEmitters = [];
    this.cockpitFilter = null;

    this._lastJointS = 0;
    this._lastAnnouncedStation = '';
    this._lastCrossingChunk = -999;
    this._playedIntro = false;

    this._initCockpitFilter();
    this._initEnvironmentSources();
  }

  _loadSavedSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (typeof saved.muted === 'boolean') this.muted = saved.muted;
      if (saved.volumes) {
        Object.assign(this.volumes, saved.volumes);
      }
    } catch {
      // Ignore storage errors
    }
  }

  _saveSettings() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ muted: this.muted, volumes: this.volumes })
      );
    } catch {
      // Ignore storage errors
    }
  }

  _initCockpitFilter() {
    const ctx = this.listener.context;
    if (ctx) {
      this.cockpitFilter = ctx.createBiquadFilter();
      this.cockpitFilter.type = 'lowpass';
      this.cockpitFilter.frequency.value = 20000;
      this.listener.setFilter(this.cockpitFilter);
    }
  }

  _initEnvironmentSources() {
    const makeGlobal = (loop = false) => {
      const s = new THREE.Audio(this.listener);
      s.setLoop(loop);
      s.setVolume(0);
      return s;
    };
    this.envSources = {
      station: makeGlobal(true),
      birds: makeGlobal(true),
      wind: makeGlobal(true),
      crossingBell: makeGlobal(false),
      announcement: makeGlobal(false)
    };
  }

  async enable() {
    const ctx = this.listener.context;
    if (ctx && ctx.state === 'suspended') {
      await ctx.resume();
    }
    this.enabled = true;
    this._applyVolumes();
    await this._loadAvailableRecordings();
    if (this.announcements) {
      await this.announcements.loadManifest();
      this.announcements.setEnabled(this.enabled, this.muted, this.volumes.announcements);
    }

    return {
      enabled: this.enabled,
      loaded: this.loadedFiles.length,
      missing: this.missingFiles,
      announcementsLoaded: this.announcements?.loadedKeys.length || 0,
      announcementsMissing: this.announcements?.missingKeys || []
    };
  }

  async _loadAvailableRecordings() {
    if (this._checkedManifest) return;
    this._checkedManifest = true;

    try {
      const res = await fetch('./assests/audio/manifest.json');
      if (!res.ok) return;
      const manifest = await res.json();
      const loader = new THREE.AudioLoader();

      const availableKeys = Object.keys(AUDIO_FILES_SPEC).filter((k) => manifest[k]);
      await Promise.all(
        availableKeys.map(
          (key) =>
            new Promise((resolve) => {
              loader.load(
                manifest[key] || AUDIO_FILES_SPEC[key],
                (buf) => {
                  this.buffers.set(key, buf);
                  this.loadedFiles.push(key);
                  this.missingFiles = this.missingFiles.filter((m) => m !== key);
                  resolve();
                },
                undefined,
                () => resolve()
              );
            })
        )
      );

      this._bindLoadedBuffers();
    } catch {
      // Manifest unavailable
    }
  }

  attachPlayerTrain(locoMesh, midCoachMesh) {
    this.locoMesh = locoMesh;
    this.midCoachMesh = midCoachMesh || locoMesh;

    const makePositional = (parent, refDist = 14, maxDist = 240, loop = false) => {
      const src = new THREE.PositionalAudio(this.listener);
      src.setRefDistance(refDist);
      src.setRolloffFactor(1.25);
      src.setMaxDistance(maxDist);
      src.setLoop(loop);
      parent.add(src);
      return src;
    };

    this.playerSources = {
      engineIdle: makePositional(locoMesh, 16, 260, true),
      engineRun: makePositional(locoMesh, 16, 260, true),
      engineOneShot: makePositional(locoMesh, 16, 220, false),
      horn: makePositional(locoMesh, 28, 450, false),
      brake: makePositional(locoMesh, 16, 220, false),
      trackRoll: makePositional(this.midCoachMesh, 14, 200, true),
      trackJoint: makePositional(this.midCoachMesh, 14, 180, false)
    };
    this._bindLoadedBuffers();
  }

  _bindLoadedBuffers() {
    const playerMap = [
      ['engineIdle', 'engine_idle'],
      ['engineRun', 'engine_run'],
      ['trackRoll', 'track_roll']
    ];
    for (const [prop, key] of playerMap) {
      const src = this.playerSources[prop];
      const buf = this.buffers.get(key);
      if (src && buf && !src.buffer) {
        src.setBuffer(buf);
      }
    }

    const envMap = [
      ['station', 'station_ambience'],
      ['birds', 'birds'],
      ['wind', 'wind']
    ];
    for (const [prop, key] of envMap) {
      const src = this.envSources[prop];
      const buf = this.buffers.get(key);
      if (src && buf && !src.buffer) {
        src.setBuffer(buf);
      }
    }
  }

  attachAITrainEmitter(leadMesh) {
    if (!leadMesh) return null;
    const engine = new THREE.PositionalAudio(this.listener);
    engine.setRefDistance(20);
    engine.setRolloffFactor(1.3);
    engine.setMaxDistance(300);
    engine.setLoop(true);

    const track = new THREE.PositionalAudio(this.listener);
    track.setRefDistance(18);
    track.setRolloffFactor(1.35);
    track.setMaxDistance(260);
    track.setLoop(true);

    const horn = new THREE.PositionalAudio(this.listener);
    horn.setRefDistance(30);
    horn.setRolloffFactor(1.2);
    horn.setMaxDistance(420);
    horn.setLoop(false);

    if (this.buffers.has('engine_run')) engine.setBuffer(this.buffers.get('engine_run'));
    if (this.buffers.has('track_roll')) track.setBuffer(this.buffers.get('track_roll'));
    if (this.buffers.has('ai_horn')) horn.setBuffer(this.buffers.get('ai_horn'));

    leadMesh.add(engine, track, horn);
    const handle = { leadMesh, engine, track, horn };
    this.aiEmitters.push(handle);
    return handle;
  }

  updateAITrainEmitter(handle, aiSpeedMs, playerSpeedMs, aiDir) {
    if (!handle || !this.enabled || this.muted) return;
    if (!handle.engine.buffer && this.buffers.has('engine_run')) {
      handle.engine.setBuffer(this.buffers.get('engine_run'));
    }
    if (!handle.track.buffer && this.buffers.has('track_roll')) {
      handle.track.setBuffer(this.buffers.get('track_roll'));
    }
    if (!handle.horn.buffer && this.buffers.has('ai_horn')) {
      handle.horn.setBuffer(this.buffers.get('ai_horn'));
    }

    const rel = (aiDir * aiSpeedMs - playerSpeedMs) * 0.004;
    const rate = THREE.MathUtils.clamp(1.0 + rel, 0.78, 1.28);

    if (handle.engine.buffer) {
      if (!handle.engine.isPlaying && aiSpeedMs > 0.5) handle.engine.play();
      if (handle.engine.isPlaying && aiSpeedMs <= 0.5) handle.engine.stop();
      handle.engine.setPlaybackRate(rate);
      handle.engine.setVolume(this.volumes.engine * 0.7);
    }

    if (handle.track.buffer) {
      if (!handle.track.isPlaying && aiSpeedMs > 1.5) handle.track.play();
      if (handle.track.isPlaying && aiSpeedMs <= 1.5) handle.track.stop();
      const spdNorm = Math.min(1, aiSpeedMs / 32);
      handle.track.setPlaybackRate(THREE.MathUtils.clamp(0.7 + spdNorm * 0.6 + rel, 0.6, 1.4));
      handle.track.setVolume(this.volumes.track * spdNorm * 0.85);
    }
  }

  triggerAIHorn(handle) {
    if (!handle || !this.enabled || this.muted) return;
    if (!handle.horn.buffer && this.buffers.has('ai_horn')) {
      handle.horn.setBuffer(this.buffers.get('ai_horn'));
    }
    if (handle.horn.buffer && !handle.horn.isPlaying) {
      handle.horn.setVolume(this.volumes.environment * this.volumes.horn);
      handle.horn.play();
    }
  }

  setVolume(channel, value) {
    this.volumes[channel] = THREE.MathUtils.clamp(value, 0, 1);
    this._applyVolumes();
    this._saveSettings();
  }

  setMuted(muted) {
    this.muted = muted;
    this._applyVolumes();
    this._saveSettings();
  }

  setCockpitMode(isCockpit) {
    this.isCockpit = isCockpit;
    if (this.cockpitFilter && this.listener.context) {
      const targetFreq = isCockpit ? 1500 : 20000;
      this.cockpitFilter.frequency.setTargetAtTime(
        targetFreq,
        this.listener.context.currentTime,
        0.08
      );
    }
  }

  _applyVolumes() {
    const master = this.muted || !this.enabled ? 0 : this.volumes.master;
    this.listener.setMasterVolume(master);
    this.announcements?.setEnabled(this.enabled, this.muted, this.volumes.announcements);
  }

  _fadeVolume(audioObj, targetVol) {
    if (!audioObj?.gain || !this.listener.context) return;
    audioObj.gain.gain.setTargetAtTime(
      Math.max(0, targetVol),
      this.listener.context.currentTime,
      0.12
    );
  }

  onEngineStart() {
    if (!this.enabled) return;
    const one = this.playerSources.engineOneShot;
    if (one && this.buffers.has('engine_start')) {
      if (one.isPlaying) one.stop();
      one.setBuffer(this.buffers.get('engine_start'));
      one.setVolume(this.volumes.engine);
      one.play();
    }
    const idle = this.playerSources.engineIdle;
    if (idle?.buffer && !idle.isPlaying) {
      idle.setVolume(0);
      idle.play();
      this._fadeVolume(idle, this.volumes.engine * 0.65);
    }
  }

  onEngineStop() {
    if (this.playerSources.engineIdle?.isPlaying) this.playerSources.engineIdle.stop();
    if (this.playerSources.engineRun?.isPlaying) this.playerSources.engineRun.stop();
    const one = this.playerSources.engineOneShot;
    if (one && this.enabled && this.buffers.has('engine_stop')) {
      if (one.isPlaying) one.stop();
      one.setBuffer(this.buffers.get('engine_stop'));
      one.setVolume(this.volumes.engine);
      one.play();
    }
  }

  onHorn() {
    if (!this.enabled || this.muted) return;
    const keys = ['horn_short', 'horn_long', 'horn_repeat'];
    const key = keys[this.hornIndex % keys.length];
    this.hornIndex++;
    const buf = this.buffers.get(key) || this.buffers.get('horn_long');
    const src = this.playerSources.horn;
    if (src && buf) {
      if (src.isPlaying) src.stop();
      src.setBuffer(buf);
      src.setVolume(this.volumes.horn);
      src.play();
    }
    return key;
  }

  onBrake(isEmergency = false) {
    if (!this.enabled || this.muted) return;
    const key = isEmergency ? 'brake_squeal' : 'brake_air';
    const buf = this.buffers.get(key);
    const src = this.playerSources.brake;
    if (src && buf && !src.isPlaying) {
      src.setBuffer(buf);
      src.setVolume(this.volumes.track * 0.9);
      src.play();
    }
  }

  playAnnouncement(key, eventId = key, worldPos = null) {
    if (!this.enabled || this.muted || !this.announcements) return false;
    return this.announcements.trigger(key, eventId, worldPos);
  }

  updatePlayerTelemetry(speedKmh, throttle, leadS, engineRunning, envContext = {}) {
    if (!this.enabled || this.muted) return;

    // 1. Engine idle vs running blend with speed & throttle
    const idleSrc = this.playerSources.engineIdle;
    if (idleSrc?.buffer) {
      if (engineRunning && !idleSrc.isPlaying) idleSrc.play();
      if (!engineRunning && idleSrc.isPlaying) idleSrc.stop();
      const idleTarget = engineRunning ? this.volumes.engine * Math.max(0.15, 0.7 - speedKmh / 90) : 0;
      this._fadeVolume(idleSrc, idleTarget);
    }

    const runSrc = this.playerSources.engineRun;
    if (runSrc?.buffer) {
      if (engineRunning && !runSrc.isPlaying) runSrc.play();
      if (!engineRunning && runSrc.isPlaying) runSrc.stop();
      const loadFactor = Math.min(1, speedKmh / 110) * 0.55 + throttle * 0.45;
      this._fadeVolume(runSrc, engineRunning ? this.volumes.engine * (0.2 + loadFactor * 0.8) : 0);
      runSrc.setPlaybackRate(0.8 + loadFactor * 0.6);
    }

    // 2. Track rolling sound proportional to speed
    const rollSrc = this.playerSources.trackRoll;
    if (rollSrc?.buffer) {
      if (speedKmh > 2 && !rollSrc.isPlaying) rollSrc.play();
      if (speedKmh <= 2 && rollSrc.isPlaying) rollSrc.stop();
      const norm = Math.min(1, speedKmh / 120);
      this._fadeVolume(rollSrc, this.volumes.track * norm);
      rollSrc.setPlaybackRate(0.65 + norm * 0.75);
    }

    // 3. Clickety-clack rail joint every 13m
    if (speedKmh > 5 && Math.abs(leadS - this._lastJointS) >= 13) {
      this._lastJointS = leadS;
      const jointSrc = this.playerSources.trackJoint;
      const buf = this.buffers.get('track_joint');
      if (jointSrc && buf && !jointSrc.isPlaying) {
        jointSrc.setBuffer(buf);
        jointSrc.setVolume(this.volumes.track * Math.min(1, speedKmh / 90) * 0.7);
        jointSrc.play();
      }
    }

    // 4. Environment & Zone Audio (Station ambience, birds, wind, crossing bell, PA announcements)
    const { biome = 'city', distToNextStationKm = 99, nextStationName = '', chunkIdx = 0, stationPos = null, locoPos = null } = envContext;
    const nearStation = distToNextStationKm < 0.16;

    const stSrc = this.envSources.station;
    if (stSrc?.buffer) {
      if (!stSrc.isPlaying) stSrc.play();
      this._fadeVolume(stSrc, nearStation ? this.volumes.environment * 0.65 : 0);
    }

    if (distToNextStationKm < 0.24 && distToNextStationKm > 0.05 && this._lastAnnouncedStation !== nextStationName) {
      this._lastAnnouncedStation = nextStationName;
      this.playAnnouncement('arrive_12951', `${nextStationName}:player:arrive`, stationPos || locoPos);
    }

    const birdSrc = this.envSources.birds;
    if (birdSrc?.buffer) {
      if (!birdSrc.isPlaying) birdSrc.play();
      const birdZone = biome === 'forest' || biome === 'village' || biome === 'mountains';
      this._fadeVolume(birdSrc, birdZone ? this.volumes.environment * 0.4 : 0);
    }

    const windSrc = this.envSources.wind;
    if (windSrc?.buffer) {
      if (!windSrc.isPlaying) windSrc.play();
      const windLevel = Math.min(1, speedKmh / 120) * 0.5 + (biome === 'snow' || biome === 'mountains' ? 0.35 : 0);
      this._fadeVolume(windSrc, this.volumes.environment * windLevel * 0.55);
    }

    if (biome === 'crossing' && this._lastCrossingChunk !== chunkIdx) {
      this._lastCrossingChunk = chunkIdx;
      const bell = this.envSources.crossingBell;
      if (bell && this.buffers.has('crossing_bell') && !bell.isPlaying) {
        bell.setBuffer(this.buffers.get('crossing_bell'));
        bell.setVolume(this.volumes.environment * 0.85);
        bell.play();
      }
      this.playAnnouncement('crossing_warning', `crossing:${chunkIdx}`, locoPos);
    }
  }
}
