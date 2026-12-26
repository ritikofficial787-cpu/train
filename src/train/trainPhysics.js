export class TrainPhysics {
  constructor() {
    this.engineRunning = true;
    this.direction = 1; // 1 = Forward, -1 = Reverse
    this.speedMs = 0; // signed m/s along route
    this.throttle = 0; // 0..1
    this.brake = 0; // 0..1
    this.emergencyBrake = false;

    this.maxForwardMs = 130 / 3.6; // 130 km/h
    this.maxReverseMs = 45 / 3.6; // 45 km/h

    // Control inputs held by user
    this.inputAccel = false;
    this.inputBrake = false;
    this.autopilot = false;
    this.autopilotDwell = 0;
    this._lastAutoStation = '';
  }

  setAutopilot(enabled) {
    this.autopilot = enabled;
    if (enabled) {
      this.engineRunning = true;
      this.direction = 1;
      this.emergencyBrake = false;
    } else {
      this.inputAccel = false;
      this.inputBrake = false;
    }
    return this.autopilot;
  }

  updateAutopilot(dt, { signalState, warning, distToNextStationKm, nextStationName, onRequestSwitch }) {
    if (!this.autopilot || !this.engineRunning) return;

    const speedKmh = this.getSpeedKmh();

    // 1. Station dwell timer
    if (this.autopilotDwell > 0) {
      this.autopilotDwell -= dt;
      this.inputAccel = false;
      this.inputBrake = true;
      return;
    }

    // 2. Collision avoidance: if train ahead on same track, switch lane safely!
    if (warning) {
      if (speedKmh < 90) {
        onRequestSwitch?.();
      } else {
        this.inputAccel = false;
        this.inputBrake = true;
        return;
      }
    }

    // 3. Target speed based on signal & approaching station
    let targetKmh = 98;
    if (signalState === 'RED') targetKmh = 0;
    else if (signalState === 'YELLOW') targetKmh = 55;

    if (distToNextStationKm < 0.22 && this._lastAutoStation !== nextStationName) {
      targetKmh = distToNextStationKm < 0.05 ? 0 : Math.min(targetKmh, 35);
      if (distToNextStationKm < 0.035 && speedKmh < 2) {
        this._lastAutoStation = nextStationName;
        this.autopilotDwell = 5.0;
        this.inputAccel = false;
        this.inputBrake = true;
        return;
      }
    }

    // 4. Smooth throttle / brake controller
    if (speedKmh < targetKmh - 2) {
      this.inputAccel = true;
      this.inputBrake = false;
    } else if (speedKmh > targetKmh + 4) {
      this.inputAccel = false;
      this.inputBrake = true;
    } else {
      this.inputAccel = false;
      this.inputBrake = false;
    }
  }

  toggleEngine() {
    this.engineRunning = !this.engineRunning;
    if (!this.engineRunning) {
      this.throttle = 0;
    }
    return this.engineRunning;
  }

  toggleReverse() {
    if (Math.abs(this.speedMs) > 0.5) {
      return { ok: false, message: 'Stop train before changing direction!' };
    }
    this.direction *= -1;
    return { ok: true, direction: this.direction };
  }

  triggerEmergencyBrake() {
    this.emergencyBrake = true;
    this.throttle = 0;
    this.brake = 1;
  }

  releaseEmergencyBrake() {
    this.emergencyBrake = false;
  }

  update(dt, slopeSin = 0) {
    // Throttle & brake ramping
    if (this.emergencyBrake) {
      this.throttle = 0;
      this.brake = 1;
    } else {
      if (this.inputAccel && this.engineRunning) {
        this.throttle = Math.min(1, this.throttle + dt * 0.85);
        this.brake = Math.max(0, this.brake - dt * 2.5);
      } else {
        this.throttle = Math.max(0, this.throttle - dt * 1.4);
      }

      if (this.inputBrake) {
        this.brake = Math.min(1, this.brake + dt * 1.6);
        this.throttle = Math.max(0, this.throttle - dt * 2.0);
      } else {
        this.brake = Math.max(0, this.brake - dt * 2.0);
      }
    }

    // Forces (m/s^2)
    const maxSpd = this.direction === 1 ? this.maxForwardMs : this.maxReverseMs;
    const driveAccel = this.engineRunning ? this.throttle * 1.85 * this.direction : 0;

    // Rolling + aerodynamic drag + gravity on inclines/declines
    const drag = -this.speedMs * 0.015 - Math.sign(this.speedMs) * 0.04;
    const gravity = -9.81 * slopeSin * 0.35;

    // Braking deceleration opposes current velocity
    let brakeDecel = 0;
    if (Math.abs(this.speedMs) > 0.01) {
      const decelMag = this.emergencyBrake ? 6.5 : this.brake * 3.2;
      brakeDecel = -Math.sign(this.speedMs) * decelMag;
    }

    const prevSign = Math.sign(this.speedMs);
    this.speedMs += (driveAccel + drag + gravity + brakeDecel) * dt;

    // Prevent brake/drag from reversing direction when stopping
    if (this.brake > 0.05 || !this.inputAccel) {
      if (prevSign !== 0 && Math.sign(this.speedMs) !== prevSign) {
        this.speedMs = 0;
      }
    }

    if (Math.abs(this.speedMs) < 0.02 && !this.inputAccel) {
      this.speedMs = 0;
    }

    // Clamp to max speed in active direction
    if (this.direction === 1) {
      this.speedMs = Math.min(maxSpd, Math.max(-this.maxReverseMs, this.speedMs));
    } else {
      this.speedMs = Math.max(-maxSpd, Math.min(this.maxForwardMs, this.speedMs));
    }

    // Auto-release emergency brake once stopped
    if (this.emergencyBrake && Math.abs(this.speedMs) === 0 && !this.inputBrake) {
      this.emergencyBrake = false;
      this.brake = 0;
    }

    return this.speedMs * dt;
  }

  getSpeedKmh() {
    return Math.abs(this.speedMs) * 3.6;
  }
}
