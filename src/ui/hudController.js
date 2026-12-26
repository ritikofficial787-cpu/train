export class HUDController {
  constructor(handlers) {
    this.handlers = handlers;
    this.toastTimer = null;

    this.el = {
      hud: document.getElementById('hud'),
      loading: document.getElementById('loading-screen'),
      loadingBar: document.getElementById('loading-bar'),
      loadingPercent: document.getElementById('loading-percent'),
      loadingFile: document.getElementById('loading-file'),
      loadingStatus: document.getElementById('loading-status'),

      speed: document.getElementById('hud-speed'),
      speedBar: document.getElementById('hud-speed-bar'),
      thrBar: document.getElementById('hud-throttle-bar'),
      brkBar: document.getElementById('hud-brake-bar'),
      engineStatus: document.getElementById('hud-engine-status'),
      direction: document.getElementById('hud-direction'),
      track: document.getElementById('hud-track'),
      zone: document.getElementById('hud-zone'),
      signal: document.getElementById('hud-signal'),
      cameraName: document.getElementById('hud-camera-name'),
      distance: document.getElementById('hud-distance'),
      currentStation: document.getElementById('hud-current-station'),
      nextStation: document.getElementById('hud-next-station'),
      toast: document.getElementById('hud-toast'),
      collisionWarning: document.getElementById('collision-warning'),
      gameoverModal: document.getElementById('gameover-modal'),
      gameoverReason: document.getElementById('gameover-reason'),
      gameoverDistance: document.getElementById('gameover-distance'),
      btnRestartGame: document.getElementById('btn-restart-game'),

      btnAutopilot: document.getElementById('btn-autopilot'),
      btnAccel: document.getElementById('btn-accel'),
      btnBrake: document.getElementById('btn-brake'),
      btnEBrake: document.getElementById('btn-ebrake'),
      btnReverse: document.getElementById('btn-reverse'),
      btnLeftTrack: document.getElementById('btn-left-track'),
      btnRightTrack: document.getElementById('btn-right-track'),
      btnHorn: document.getElementById('btn-horn'),
      btnAudio: document.getElementById('btn-audio'),
      btnToggleControls: document.getElementById('btn-toggle-controls'),
      drivingDeck: document.querySelector('.hud-bottom-right'),
      btnCamera: document.getElementById('btn-camera'),
      audioNote: document.getElementById('audio-status-note'),
      btnPause: document.getElementById('btn-pause'),
      btnResume: document.getElementById('btn-resume'),
      btnFullscreen: document.getElementById('btn-fullscreen'),
      btnSettings: document.getElementById('btn-settings'),
      btnCloseSettings: document.getElementById('btn-close-settings'),
      btnSettingsFromPause: document.getElementById('btn-open-settings-from-pause'),
      pauseModal: document.getElementById('pause-modal'),
      settingsModal: document.getElementById('settings-modal')
    };

    this._bindEvents();
  }

  setLoadingProgress(ratio, key) {
    const pct = Math.round(ratio * 100);
    this.el.loadingBar.style.width = `${pct}%`;
    this.el.loadingPercent.textContent = `${pct}%`;
    this.el.loadingFile.textContent = `Loaded: ${key}`;
  }

  hideLoading() {
    this.el.loading.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
  }

  showToast(msg) {
    this.el.toast.textContent = msg;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.add('hidden');
    }, 2400);
  }

  updateTelemetry({ speedKmh, throttle, brake, engineRunning, autopilot, direction, trackIndex, zoneLabel, signalState, distanceKm, stationProgress, cameraName }) {
    this.el.speed.textContent = Math.round(speedKmh);
    this.el.speedBar.style.width = `${Math.min(100, (speedKmh / 130) * 100)}%`;
    this.el.thrBar.style.width = `${Math.round(throttle * 100)}%`;
    this.el.brkBar.style.width = `${Math.round(brake * 100)}%`;

    this.el.engineStatus.textContent = autopilot ? 'AUTOPILOT ON' : 'ENGINE READY';
    this.el.engineStatus.className = 'engine-badge on';
    if (this.el.btnAutopilot) {
      this.el.btnAutopilot.textContent = autopilot ? 'AUTOPILOT: ON [T]' : 'AUTOPILOT [T]';
      this.el.btnAutopilot.classList.toggle('running', !!autopilot);
    }

    this.el.direction.textContent = direction === 1 ? 'FWD' : 'REV';
    this.el.track.textContent = trackIndex === 0 ? 'TRACK 1 (L)' : 'TRACK 2 (R)';
    if (this.el.zone && zoneLabel) this.el.zone.textContent = zoneLabel;
    if (this.el.signal && signalState) {
      this.el.signal.textContent = signalState;
      this.el.signal.style.color =
        signalState === 'GREEN' ? '#22c55e' : signalState === 'YELLOW' ? '#facc15' : '#ef4444';
    }
    this.el.cameraName.textContent = cameraName;
    this.el.distance.textContent = `${distanceKm.toFixed(2)} km`;
    this.el.currentStation.textContent = stationProgress.currentName;
    this.el.nextStation.textContent = `${stationProgress.nextName} • ${stationProgress.distKm} km`;
  }

  setPaused(paused) {
    this.el.pauseModal.classList.toggle('hidden', !paused);
  }

  setCollisionWarning(warning) {
    if (!warning) {
      this.el.collisionWarning.classList.add('hidden');
      return;
    }
    this.el.collisionWarning.textContent = `⚠ COLLISION WARNING! SWITCH TO ${warning.recommendedTrack} • ${warning.trainName} (${warning.dist}m)`;
    this.el.collisionWarning.classList.remove('hidden');
  }

  showGameOver(reason, distanceKm) {
    this.el.collisionWarning.classList.add('hidden');
    this.el.gameoverReason.textContent = reason;
    this.el.gameoverDistance.textContent = `Distance Traveled: ${distanceKm.toFixed(2)} km`;
    this.el.gameoverModal.classList.remove('hidden');
  }

  hideGameOver() {
    this.el.gameoverModal.classList.add('hidden');
  }

  _bindHold(btn, onDown, onUp) {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('active');
      onDown();
    });
    const release = () => {
      btn.classList.remove('active');
      onUp();
    };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);
  }

  _bindEvents() {
    this.el.btnAutopilot?.addEventListener('click', () => this.handlers.onToggleAutopilot());
    this.el.btnReverse.addEventListener('click', () => this.handlers.onToggleReverse());
    this.el.btnEBrake.addEventListener('click', () => this.handlers.onEmergencyBrake());
    this.el.btnLeftTrack.addEventListener('click', () => this.handlers.onSwitchTrack(0));
    this.el.btnRightTrack.addEventListener('click', () => this.handlers.onSwitchTrack(1));
    this.el.btnHorn.addEventListener('click', () => this.handlers.onHorn());
    this.el.btnAudio.addEventListener('click', () => this.handlers.onToggleAudio());
    this.el.btnToggleControls?.addEventListener('click', () => {
      const hidden = this.el.drivingDeck?.classList.toggle('hidden');
      this.el.btnToggleControls.innerHTML = hidden ? '👁 <span>Show UI</span>' : '👁 <span>Controls</span>';
    });
    this.el.btnCamera.addEventListener('click', () => this.handlers.onNextCamera());

    this._bindHold(this.el.btnAccel, () => this.handlers.onAccel(true), () => this.handlers.onAccel(false));
    this._bindHold(this.el.btnBrake, () => this.handlers.onBrake(true), () => this.handlers.onBrake(false));

    this.el.btnPause.addEventListener('click', () => this.handlers.onSetPaused(true));
    this.el.btnResume.addEventListener('click', () => this.handlers.onSetPaused(false));
    this.el.btnRestartGame.addEventListener('click', () => this.handlers.onRestartGame());
    this.el.btnSettings.addEventListener('click', () => {
      this.el.settingsModal.classList.remove('hidden');
    });
    this.el.btnSettingsFromPause.addEventListener('click', () => {
      this.el.pauseModal.classList.add('hidden');
      this.el.settingsModal.classList.remove('hidden');
    });
    this.el.btnCloseSettings.addEventListener('click', () => {
      this.el.settingsModal.classList.add('hidden');
    });

    this.el.btnFullscreen.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    // Lighting & Quality presets
    document.querySelectorAll('#lighting-presets .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#lighting-presets .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.handlers.onLightingPreset(btn.dataset.preset);
      });
    });

    document.querySelectorAll('#weather-presets .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#weather-presets .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.handlers.onWeatherPreset(btn.dataset.weather);
      });
    });

    document.querySelectorAll('#quality-presets .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#quality-presets .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.handlers.onQualityPreset(btn.dataset.quality);
      });
    });

    document.querySelectorAll('#traffic-presets .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#traffic-presets .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.handlers.onTrafficPreset(btn.dataset.traffic);
      });
    });

    const volMap = [
      ['vol-master', 'master'],
      ['vol-engine', 'engine'],
      ['vol-horn', 'horn'],
      ['vol-track', 'track'],
      ['vol-env', 'environment'],
      ['vol-announce', 'announcements']
    ];
    for (const [id, ch] of volMap) {
      const inp = document.getElementById(id);
      if (inp) {
        if (this.handlers.initialVolumes && this.handlers.initialVolumes[ch] !== undefined) {
          inp.value = this.handlers.initialVolumes[ch];
        }
        inp.addEventListener('input', () => this.handlers.onVolumeChange(ch, parseFloat(inp.value)));
      }
    }

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') this.handlers.onAccel(true);
      else if (k === 's' || e.key === 'ArrowDown') this.handlers.onBrake(true);
      else if (k === ' ') {
        e.preventDefault();
        this.handlers.onEmergencyBrake();
      } else if (k === 'h') this.handlers.onHorn();
      else if (k === 't') this.handlers.onToggleAutopilot();
      else if (k === 'p') this.handlers.onTogglePause();
      else if (k === 'r') this.handlers.onToggleReverse();
      else if (k === 'c') this.handlers.onNextCamera();
      else if (k === 'a') this.handlers.onSwitchTrack(0);
      else if (k === 'd') this.handlers.onSwitchTrack(1);
    });

    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') this.handlers.onAccel(false);
      else if (k === 's' || e.key === 'ArrowDown') this.handlers.onBrake(false);
    });
  }
}
