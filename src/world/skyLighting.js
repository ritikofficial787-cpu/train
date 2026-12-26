import * as THREE from 'three';

const PRESETS = {
  day: {
    sky: 0x87ceeb,
    fog: 0xaad8ec,
    sunColor: 0xfff8e7,
    sunIntensity: 2.4,
    sunPos: [90, 120, 60],
    hemiSky: 0xbae6fd,
    hemiGround: 0x57534e,
    hemiIntensity: 0.85,
    isNight: false
  },
  sunrise: {
    sky: 0xfdba74,
    fog: 0xfed7aa,
    sunColor: 0xffa94d,
    sunIntensity: 2.0,
    sunPos: [130, 26, 80],
    hemiSky: 0xfed7aa,
    hemiGround: 0x44403c,
    hemiIntensity: 0.7,
    isNight: false
  },
  sunset: {
    sky: 0xf97316,
    fog: 0xfb923c,
    sunColor: 0xff6b35,
    sunIntensity: 1.9,
    sunPos: [-130, 22, 70],
    hemiSky: 0xfdba74,
    hemiGround: 0x292524,
    hemiIntensity: 0.65,
    isNight: false
  },
  night: {
    sky: 0x0b132b,
    fog: 0x0f172a,
    sunColor: 0x93c5fd,
    sunIntensity: 0.45,
    sunPos: [-60, 90, 40],
    hemiSky: 0x1e293b,
    hemiGround: 0x090d16,
    hemiIntensity: 0.45,
    isNight: true
  }
};

export class SkyLighting {
  constructor(scene) {
    this.scene = scene;
    this.preset = 'day';
    this.isNight = false;

    this.scene.background = new THREE.Color(PRESETS.day.sky);
    this.scene.fog = new THREE.FogExp2(PRESETS.day.fog, 0.00145);

    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x57534e, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff8e7, 2.4);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 280;
    const d = 85;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.clouds = this._createClouds();
    this.scene.add(this.clouds);

    this.applyPreset('day');
  }

  _createClouds() {
    const group = new THREE.Group();
    const geo = new THREE.BoxGeometry(28, 4, 16);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55
    });
    const inst = new THREE.InstancedMesh(geo, mat, 36);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 36; i++) {
      dummy.position.set(
        (Math.random() - 0.5) * 900,
        115 + Math.random() * 45,
        (Math.random() - 0.5) * 1400
      );
      dummy.scale.set(
        0.8 + Math.random() * 1.8,
        0.7 + Math.random() * 0.8,
        0.8 + Math.random() * 1.5
      );
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
    return group;
  }

  applyPreset(name) {
    const p = PRESETS[name] || PRESETS.day;
    this.preset = name;
    this.isNight = p.isNight;

    this.scene.background.setHex(p.sky);
    this.scene.fog.color.setHex(p.fog);
    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.sunOffset = new THREE.Vector3(...p.sunPos);

    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;
  }

  setShadowQuality(quality) {
    if (quality === 'high') {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
    } else if (quality === 'balanced') {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
    } else {
      this.sunLight.castShadow = false;
    }
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  setWeather(weather) {
    if (weather === 'rain') {
      this.scene.fog.density = 0.0026;
      this.sunLight.intensity = this.isNight ? 0.35 : 1.1;
    } else if (weather === 'cloudy') {
      this.scene.fog.density = 0.0021;
      this.sunLight.intensity = this.isNight ? 0.4 : 1.5;
    } else {
      this.scene.fog.density = 0.00145;
      this.applyPreset(this.preset);
    }
  }

  update(focusPos, dt = 0.016) {
    this.sunLight.position.copy(focusPos).add(this.sunOffset);
    this.sunLight.target.position.copy(focusPos);
    this.sunLight.target.updateMatrixWorld();

    // Slowly drift clouds & keep cloud field centered around train
    this.cloudDrift = ((this.cloudDrift || 0) + dt * 2.5) % 400;
    this.clouds.position.z = Math.floor(focusPos.z / 400) * 400 - this.cloudDrift;
    this.clouds.position.x = focusPos.x;
  }
}
