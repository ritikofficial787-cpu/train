import * as THREE from 'three';
import { AssetLibrary } from './assets/assetLoader.js';
import { TrackSystem } from './world/trackSystem.js';
import { TrainConsist } from './train/trainConsist.js';
import { TrainPhysics } from './train/trainPhysics.js';
import { SkyLighting } from './world/skyLighting.js';
import { StationBuilder } from './world/stationBuilder.js';
import { EnvironmentBuilder, ZONE_LABELS } from './world/environmentBuilder.js';
import { ChunkManager, CHUNK_LENGTH } from './world/chunkManager.js';
import { CameraController } from './camera/cameraController.js';
import { CinematicCrossingCamera } from './camera/cinematicCrossingCamera.js';
import { HUDController } from './ui/hudController.js';
import { AudioEngine } from './audio/audioEngine.js';
import { AITrafficManager } from './traffic/aiTrafficManager.js';
import { LivingWorld } from './world/livingWorld.js';
import { BlastEffect } from './effects/blastEffect.js';

class IndianRailwaySimulator {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.paused = false;
    this.crashed = false;
    this.crashTimer = 0;
    this.distanceMeters = 0;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.3,
      1400
    );

    const isMobile = window.innerWidth < 900;
    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1 : 1.5));
    this.renderer.shadowMap.enabled = !isMobile;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);

    this.audio = new AudioEngine(this.camera, this.scene);
    this.sky = new SkyLighting(this.scene);
    this.trackSystem = new TrackSystem();
    this.blast = new BlastEffect(this.scene);
    this.physics = new TrainPhysics();
    this.cameraCtrl = new CameraController(this.camera, this.renderer.domElement);
    this.cinematicCam = new CinematicCrossingCamera(this.camera, this.cameraCtrl);

    this.hud = new HUDController({
      initialVolumes: this.audio.volumes,
      onToggleAutopilot: () => {
        if (!this.audio.enabled) this.audio.enable();
        this.physics.engineRunning = true;
        const active = this.physics.setAutopilot(!this.physics.autopilot);
        if (active) this.audio.onEngineStart();
        this.hud.showToast(active ? 'AUTOPILOT ENGAGED • Train Driving Automatically' : 'AUTOPILOT DISENGAGED • Manual Control');
      },
      onAccel: (held) => {
        if (held) {
          if (!this.audio.enabled) {
            this.audio.enable().then(() => this.audio.onEngineStart());
          }
          if (this.physics.autopilot) this.physics.setAutopilot(false);
          this.physics.engineRunning = true;
        }
        this.physics.inputAccel = held;
      },
      onBrake: (held) => {
        if (held && this.physics.autopilot) this.physics.setAutopilot(false);
        if (held && this.physics.getSpeedKmh() > 5) this.audio.onBrake(false);
        this.physics.inputBrake = held;
      },
      onEmergencyBrake: () => {
        this.physics.setAutopilot(false);
        this.physics.triggerEmergencyBrake();
        this.audio.onBrake(true);
        this.hud.showToast('EMERGENCY BRAKE APPLIED!');
      },
      onToggleReverse: () => {
        const res = this.physics.toggleReverse();
        if (!res.ok) this.hud.showToast(res.message);
        else this.hud.showToast(res.direction === 1 ? 'Direction: FORWARD' : 'Direction: REVERSE');
      },
      onSwitchTrack: (targetTrack) => {
        const res = this.trackSystem.requestSwitch(
          this.consist.leadS,
          targetTrack,
          this.physics.getSpeedKmh()
        );
        this.hud.showToast(res.message);
      },
      onHorn: () => {
        if (!this.audio.enabled) this.audio.enable();
        const variant = this.audio.onHorn();
        const label = variant === 'horn_short' ? 'Short Horn' : variant === 'horn_repeat' ? 'Repeated Horn' : 'Long Horn';
        this.hud.showToast(`WAP-4 ${label}`);
      },
      onToggleAudio: async () => {
        if (!this.audio.enabled) {
          const info = await this.audio.enable();
          this.hud.el.btnAudio.innerHTML = this.audio.muted ? '🔇 <span>Muted</span>' : '🔊 <span>Audio</span>';
          this.hud.el.audioNote.textContent =
            info.announcementsLoaded > 0
              ? `3D Audio: ${info.loaded} SFX + ${info.announcementsLoaded} Hindi PA clips loaded.`
              : `3D Audio: ${info.loaded} SFX loaded. Add Hindi voice clips in /assests/audio/announcements/`;
          this.hud.showToast(`3D Spatial Audio Enabled (${info.loaded} sounds)`);
        } else {
          this.audio.setMuted(!this.audio.muted);
          this.hud.el.btnAudio.innerHTML = this.audio.muted ? '🔇 <span>Muted</span>' : '🔊 <span>Audio</span>';
          this.hud.showToast(this.audio.muted ? 'Audio Muted' : 'Audio Unmuted');
        }
      },
      onNextCamera: () => {
        this.cinematicCam.cancelByUser();
        const mode = this.cameraCtrl.nextMode();
        this.audio.setCockpitMode(mode.id === 'cockpit');
        this.hud.showToast(`Camera: ${mode.name}`);
      },
      onSetPaused: (p) => {
        this.paused = p;
        this.hud.setPaused(p);
      },
      onTogglePause: () => {
        if (this.crashed) return;
        this.paused = !this.paused;
        this.hud.setPaused(this.paused);
      },
      onRestartGame: () => {
        this._restartGame();
      },
      onLightingPreset: (preset) => {
        this.sky.applyPreset(preset);
      },
      onWeatherPreset: (weather) => {
        this.sky.setWeather(weather);
        this.livingWorld?.setWeather(weather);
        this.hud.showToast(`Weather: ${weather.toUpperCase()}`);
      },
      onQualityPreset: (quality) => {
        const dpr = quality === 'high' ? Math.min(window.devicePixelRatio, 2) : quality === 'balanced' ? 1.25 : 1;
        this.renderer.setPixelRatio(dpr);
        this.sky.setShadowQuality(quality);
      },
      onTrafficPreset: (density) => {
        this.aiTraffic?.setDensity(density, this.consist.leadS);
        this.hud.showToast(`AI Traffic: ${density.toUpperCase()}`);
      },
      onVolumeChange: (channel, val) => {
        this.audio.setVolume(channel, val);
      }
    });

    window.addEventListener('resize', () => this._onResize());
  }

  async init() {
    const library = new AssetLibrary();
    const assets = await library.loadAll((ratio, key) => {
      this.hud.setLoadingProgress(ratio, key);
    });
    console.info('[AssetLibrary] Loaded:', library.stats.loaded.length, 'Failed:', library.stats.failed);

    this.consist = new TrainConsist(this.scene, assets);
    this.audio.attachPlayerTrain(
      this.consist.vehicles[0].mesh,
      this.consist.vehicles[6]?.mesh
    );
    this.stationBuilder = new StationBuilder(assets, this.trackSystem);
    this.envBuilder = new EnvironmentBuilder(assets, this.trackSystem);
    this.chunkManager = new ChunkManager(
      this.scene,
      this.trackSystem,
      this.stationBuilder,
      this.envBuilder
    );
    this.aiTraffic = new AITrafficManager(
      this.scene,
      assets,
      this.trackSystem,
      this.audio
    );
    this.livingWorld = new LivingWorld(this.scene, this.trackSystem, assets);

    // Build initial chunks and place train on rails before showing world
    this.chunkManager.update(this.consist.leadS);
    this.consist.update(this.trackSystem, 0);
    this.cameraCtrl.update(0.016, this.consist, false);

    this.hud.hideLoading();
    this.hud.showToast('Press W / ACCELERATE to drive or T for AUTOPILOT!');

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _restartGame() {
    this.crashed = false;
    this.crashTimer = 0;
    this.paused = false;
    this.distanceMeters = 0;

    this.blast.reset();
    this.hud.hideGameOver();
    this.hud.setCollisionWarning(null);

    this.physics.setAutopilot(false);
    this.physics.engineRunning = true;
    this.physics.speedMs = 0;
    this.physics.throttle = 0;
    this.physics.brake = 0;
    this.physics.direction = 1;
    this.physics.emergencyBrake = false;
    this.physics.inputAccel = false;
    this.physics.inputBrake = false;

    this.trackSystem.reset();
    this.consist.reset(140);
    this.cinematicCam.reset();
    this.chunkManager.update(this.consist.leadS);
    this.consist.update(this.trackSystem, 0);
    this.aiTraffic.setDensity(this.aiTraffic.density, this.consist.leadS);
    this.cameraCtrl.initialized = false;
    this.cameraCtrl.update(0.016, this.consist, false);

    this.hud.showToast('New Game Started! Press W / ACCELERATE or T for AUTOPILOT.');
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));

    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (!this.paused) {
      if (this.crashed) {
        this.blast.update(dt);
        this.crashTimer += dt;
        if (this.crashTimer < 0.85) {
          this.camera.position.x += (Math.random() - 0.5) * 0.45;
          this.camera.position.y += (Math.random() - 0.5) * 0.35;
        }
        this.renderer.render(this.scene, this.camera);
        return;
      }

      const stationProgressPre = this.chunkManager.getStationProgress(this.consist.leadS);
      const { collision, warning } = this.aiTraffic.checkPlayerProximityAndCollision(
        this.consist.leadS,
        this.trackSystem.currentTargetTrack
      );

      this.physics.updateAutopilot(dt, {
        signalState: this.aiTraffic.signalState,
        warning,
        distToNextStationKm: parseFloat(stationProgressPre.distKm),
        nextStationName: stationProgressPre.nextName,
        onRequestSwitch: () => {
          const altTrack = this.trackSystem.currentTargetTrack === 0 ? 1 : 0;
          this.trackSystem.requestSwitch(
            this.consist.leadS,
            altTrack,
            this.physics.getSpeedKmh()
          );
        }
      });

      const locoFrame = this.trackSystem.getCenterlineFrame(this.consist.leadS);
      const deltaDist = this.physics.update(dt, locoFrame.tangent.y);
      this.distanceMeters += Math.abs(deltaDist);

      this.consist.update(this.trackSystem, deltaDist);
      this.chunkManager.update(this.consist.leadS);
      this.aiTraffic.update(
        dt,
        this.consist.leadS,
        this.trackSystem.currentTargetTrack,
        this.physics.speedMs
      );

      this.hud.setCollisionWarning(warning);

      if (collision) {
        this.crashed = true;
        this.crashTimer = 0;
        this.physics.speedMs = 0;
        this.physics.setAutopilot(false);
    this.physics.engineRunning = true;
        this.physics.inputAccel = false;
        this.audio.onBrake(true);
        this.audio.onEngineStop();
        this.consist.applyDerailmentTilt();
        if (collision.train.vehicles[0]) {
          collision.train.vehicles[0].mesh.rotation.z -= 0.25;
        }
        this.blast.trigger(collision.point);
        setTimeout(() => {
          if (this.crashed) {
            this.hud.showGameOver(
              `Collided with ${collision.train.name} on Track ${this.trackSystem.currentTargetTrack + 1}!`,
              this.distanceMeters / 1000
            );
          }
        }, 1100);
      }
      const biome = this.chunkManager.getCurrentBiome(this.consist.leadS);
      const stationProgress = this.chunkManager.getStationProgress(this.consist.leadS);

      this.audio.updatePlayerTelemetry(
        this.physics.getSpeedKmh(),
        this.physics.throttle,
        this.consist.leadS,
        this.physics.engineRunning,
        {
          biome,
          distToNextStationKm: parseFloat(stationProgress.distKm),
          nextStationName: stationProgress.nextName,
          chunkIdx: Math.floor(this.consist.leadS / CHUNK_LENGTH),
          locoPos: this.consist.getLocomotiveWorldPosition()
        }
      );

      const inTunnel = this.chunkManager.isInsideTunnel(this.consist.leadS);
      this.consist.setHeadlightEnabled(this.sky.isNight || inTunnel);
      this.sky.update(this.consist.getLocomotiveWorldPosition(), dt);
      this.livingWorld.update(dt, now * 0.001, this.consist.leadS, this.consist.getLocomotiveWorldPosition());

      const cinematicActive = this.cinematicCam.update(dt, {
        consist: this.consist,
        aiTraffic: this.aiTraffic,
        trackSystem: this.trackSystem,
        playerTrack: this.trackSystem.currentTargetTrack,
        insideTunnel: inTunnel,
        crashed: this.crashed,
        onStartCrossing: (aiTrain) => {
          this.audio.setCockpitMode(false);
          this.hud.showToast(`🎬 Cinematic Crossing: ${aiTrain.name}`);
        },
        onEndCrossing: () => {
          const restored = this.cameraCtrl.getCurrentMode();
          this.audio.setCockpitMode(restored.id === 'cockpit');
        }
      });

      if (!cinematicActive) {
        this.cameraCtrl.update(dt, this.consist, inTunnel);
      }

      this.hud.updateTelemetry({
        speedKmh: this.physics.getSpeedKmh(),
        throttle: this.physics.throttle,
        brake: this.physics.brake,
        engineRunning: this.physics.engineRunning,
        autopilot: this.physics.autopilot,
        direction: this.physics.direction,
        trackIndex: this.trackSystem.currentTargetTrack,
        zoneLabel: ZONE_LABELS[biome] || 'INDIAN RAILWAY',
        signalState: this.aiTraffic.signalState,
        distanceKm: this.distanceMeters / 1000,
        stationProgress,
        cameraName: this.cinematicCam.active
          ? this.cinematicCam.currentAngleLabel
          : this.cameraCtrl.getCurrentMode().name
      });
    }

    this.renderer.render(this.scene, this.camera);
  }
}

const sim = new IndianRailwaySimulator();
sim.init();
