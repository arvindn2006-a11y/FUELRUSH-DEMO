import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ENVIRONMENTS } from '../config/levels.js';
import { CarFactory } from './CarFactory.js';
import { TrackBuilder } from './TrackBuilder.js';
import { PhysicsEngine } from './PhysicsEngine.js';
import { EffectsManager } from './EffectsManager.js';
import { audioEngine } from './AudioEngine.js';

export class RaceController {
  constructor({ canvas, carConfig, levelConfig, qualityProfile, callbacks }) {
    this.canvas = canvas;
    this.carConfig = carConfig;
    this.levelConfig = levelConfig;
    this.quality = qualityProfile;
    this.callbacks = callbacks || {};

    this.env = ENVIRONMENTS[levelConfig.environment] || ENVIRONMENTS.modern_highway;
    this.paused = false;
    this.ended = false;
    this.countdownTimer = 2.8;
    this.lastCountStep = 4;
    this.elapsedRaceTime = 0;
    this.thunderTimer = 5 + Math.random() * 6;
    this.skidTimer = 0;

    this.input = {
      accel: false,
      brake: false,
      left: false,
      right: false,
      nitro: false,
      drift: false
    };

    this.initRenderer();
    this.initScene();
    this.resize();
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: this.quality.antialias,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(this.quality.pixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.env.skyHorizon);
    this.scene.fog = new THREE.FogExp2(this.env.fogColor, this.env.fogDensity);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.2, this.quality.drawDistance + 120);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(
      new THREE.Color(this.env.skyTop),
      new THREE.Color(this.env.groundColor),
      this.env.ambientIntensity
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(new THREE.Color(this.env.sunColor), this.env.sunIntensity);
    this.sunLight.position.set(24, 48, 30);
    if (this.quality.shadows) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(this.quality.shadowMapSize, this.quality.shadowMapSize);
      this.sunLight.shadow.camera.near = 5;
      this.sunLight.shadow.camera.far = 160;
      const d = 45;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Build Track
    this.track = new TrackBuilder(this.levelConfig, this.quality);
    this.scene.add(this.track.build());

    // Build Player Supercar
    this.playerCar = CarFactory.createCar(this.carConfig, {
      paintHex: this.carConfig.paintHex,
      nitroPresetIndex: this.carConfig.nitroPresetIndex,
      includeLightCones: true
    });
    this.playerCar.setHeadlights(this.env.night || this.env.rain);
    this.scene.add(this.playerCar.root);

    // Physics & VFX
    this.physics = new PhysicsEngine(this.carConfig, this.levelConfig, this.track);
    this.effects = new EffectsManager(this.scene, this.quality, this.env.rain);

    // Initial placement
    this.syncCarTransform(0);
    this.camera.position.set(0, 3.6, 8.2);
    this.camera.lookAt(0, 1.0, -10);

    // Start engine audio
    audioEngine.startEngine(this.carConfig.audioProfile);
  }

  setInput(patch) {
    Object.assign(this.input, patch);
  }

  setPaused(paused) {
    this.paused = paused;
    if (paused) {
      audioEngine.updateEngine({ rpm: 1000, speedRatio: 0, throttle: false, nitro: false, driftIntensity: 0 });
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    this.rafId = null;
    let last = performance.now();
    const loop = (now) => {
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min((now - last) * 0.001, 0.05);
      last = now;

      if (!this.paused && !this.ended) {
        this.step(dt);
      }
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  step(dt) {
    // 1. Pre-race Countdown
    if (this.countdownTimer > 0) {
      this.countdownTimer -= dt;
      const stepNum = Math.ceil(this.countdownTimer);
      if (stepNum < this.lastCountStep && stepNum >= 1) {
        this.lastCountStep = stepNum;
        audioEngine.playCountdown(false);
        this.callbacks.onCountdown?.(String(stepNum));
      }
      if (this.countdownTimer <= 0) {
        audioEngine.playCountdown(true);
        this.callbacks.onCountdown?.('GO!');
      }
      // Subtle rev idle during countdown
      audioEngine.updateEngine({
        rpm: this.input.accel ? 5400 : 1400,
        speedRatio: 0,
        throttle: this.input.accel,
        nitro: false,
        driftIntensity: 0,
        raining: this.env.rain
      });
      this.track.update(dt, 0);
      this.syncCamera(dt);
      return;
    }

    this.elapsedRaceTime += dt;

    // 2. Physics Step
    this.physics.update(dt, this.input, {
      onFuelPickup: (val) => {
        audioEngine.playFuelPickup();
        this.callbacks.onEventToast?.(`+${val} FUEL COLLECTED`, 'fuel');
      },
      onFuelStation: () => {
        audioEngine.playFuelStation();
        this.callbacks.onEventToast?.('FUEL STATION — TANK 100%!', 'station');
      },
      onNitroPad: () => {
        audioEngine.playNitroPad();
        this.callbacks.onEventToast?.('NITRO BOOST PAD!', 'nitro');
      },
      onOilHit: () => {
        audioEngine.playCollision(0.4);
        this.callbacks.onEventToast?.('OIL SLICK — GRIP LOST!', 'warn');
      },
      onEnterSideRoute: () => {
        this.callbacks.onEventToast?.('RISKY FUEL ROUTE +350', 'route');
      },
      onWallScrape: () => {
        audioEngine.playCollision(0.35);
        const tf = this.physics.getWorldTransform();
        this.effects.spawnSparks(tf.x, tf.y, tf.z, 5);
      },
      onCollision: (intensity) => {
        audioEngine.playCollision(intensity);
        const tf = this.physics.getWorldTransform();
        this.effects.spawnSparks(tf.x, tf.y, tf.z, 12);
        this.callbacks.onEventToast?.('IMPACT!', 'danger');
      },
      onGearShift: () => {
        audioEngine.playGearShift();
      }
    });

    // 3. Track & VFX Updates
    this.track.update(dt, this.physics.s);
    const tf = this.syncCarTransform(dt);
    this.effects.update(dt, tf);

    // Drift smoke + skid marks
    if (this.physics.drifting && this.physics.speed > 20) {
      this.skidTimer += dt;
      if (this.skidTimer > 0.03) {
        this.skidTimer = 0;
        const cosY = Math.cos(tf.yaw);
        const sinY = Math.sin(tf.yaw);
        const rearLocalZ = 1.25;
        const rx = tf.x + sinY * rearLocalZ;
        const rz = tf.z + cosY * rearLocalZ;
        this.effects.spawnSmoke(rx - cosY * 0.7, tf.y, rz + sinY * 0.7);
        this.effects.spawnSmoke(rx + cosY * 0.7, tf.y, rz - sinY * 0.7);
        this.effects.placeSkidMark(rx - cosY * 0.7, tf.y, rz + sinY * 0.7, tf.yaw);
        this.effects.placeSkidMark(rx + cosY * 0.7, tf.y, rz - sinY * 0.7, tf.yaw);
      }
    }

    // Rain storm lightning
    if (this.env.rain) {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 7 + Math.random() * 10;
        audioEngine.playThunder();
        this.hemiLight.intensity = 3.2;
        setTimeout(() => {
          if (this.hemiLight) this.hemiLight.intensity = this.env.ambientIntensity;
        }, 120);
      }
    }

    // 4. Audio Engine Sync
    const speedRatio = Math.max(0, this.physics.speed) / this.carConfig.physics.maxSpeed;
    audioEngine.updateEngine({
      rpm: this.physics.rpm,
      speedRatio,
      throttle: this.input.accel,
      nitro: this.physics.nitroActive,
      driftIntensity: this.physics.drifting ? Math.min(1, this.physics.driftAngle * 2.2) : 0,
      raining: this.env.rain
    });

    // 5. Dynamic Chase Camera
    this.syncCamera(dt);

    // 6. Move sun shadow frustum with car
    this.sunLight.position.set(tf.x + 24, tf.y + 45, tf.z + 20);
    this.sunLight.target.position.set(tf.x, tf.y, tf.z - 25);

    // 7. Upcoming Fuel Route Alert
    let routeAlert = null;
    for (const r of this.levelConfig.sideRoutes) {
      const dist = r.startS - this.physics.s;
      if (dist > 0 && dist < 130) {
        routeAlert = {
          side: r.side > 0 ? 'RIGHT' : 'LEFT',
          dist: Math.round(dist),
          hasStation: !!r.hasStation
        };
        break;
      }
    }

    // 8. Push HUD telemetry
    this.callbacks.onTelemetry?.({
      speedKmh: this.physics.getSpeedKmh(),
      gear: this.physics.gear,
      rpm: this.physics.rpm,
      fuelPct: this.physics.getFuelPercent(),
      nitroPct: this.physics.nitro,
      nitroActive: this.physics.nitroActive,
      drifting: this.physics.drifting,
      driftScore: Math.round(this.physics.driftScore),
      driftCombo: this.physics.driftCombo,
      score: Math.round(this.physics.score),
      timeSec: this.elapsedRaceTime,
      timeLimitSec: this.levelConfig.timeLimitSec,
      distanceM: Math.round(this.physics.s),
      totalLengthM: this.levelConfig.length,
      fuelCollected: this.physics.fuelCollectedCount,
      onSideRoute: this.physics.onSideRoute,
      oilSlip: this.physics.oilTimer > 0,
      routeAlert,
      speedRatio
    });

    // 9. Win / Lose Checks
    if (this.physics.fuel <= 0) {
      this.finishRace(false, 'Fuel Tank Exhausted!');
      return;
    }
    if (this.elapsedRaceTime >= this.levelConfig.timeLimitSec) {
      this.finishRace(false, 'Race Timer Expired!');
      return;
    }
    if (this.physics.s >= this.levelConfig.length) {
      this.finishRace(true, 'Finish Line Crossed!');
    }
  }

  syncCarTransform(dt) {
    const tf = this.physics.getWorldTransform();
    this.playerCar.root.position.set(tf.x, tf.y, tf.z);
    this.playerCar.root.rotation.y = tf.yaw;

    // Suspension pitch/roll
    this.playerCar.chassisGroup.rotation.x = this.physics.chassisPitch;
    this.playerCar.chassisGroup.rotation.z = this.physics.chassisRoll;

    // Front steering & all-wheel rotation
    for (const piv of this.playerCar.frontWheelPivots) {
      piv.rotation.y = -this.physics.steerAngle;
    }
    for (const w of this.playerCar.wheels) {
      w.rotation.x -= (this.physics.speed * dt) / 0.34;
    }

    this.playerCar.setBraking(this.input.brake);
    this.playerCar.setNitro(this.physics.nitroActive, 1.15);

    return tf;
  }

  syncCamera(dt) {
    const tf = this.physics.getWorldTransform();
    const speedRatio = Math.max(0, this.physics.speed) / this.carConfig.physics.maxSpeed;

    // Dynamic FOV boost with speed & nitro
    const targetFov = 62 + speedRatio * 14 + (this.physics.nitroActive ? 10 : 0);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
    this.camera.updateProjectionMatrix();

    // Follow behind the car along its heading
    const followDist = 6.7 + (this.physics.nitroActive ? 0.65 : 0);
    const followHeight = 2.65;
    const camYaw = tf.yaw + this.physics.headingOffset * 0.35;

    const targetX = tf.x + Math.sin(camYaw) * followDist;
    const targetY = tf.y + followHeight;
    const targetZ = tf.z + Math.cos(camYaw) * followDist;

    const shake = this.physics.shakeAmount * 0.45 + (this.physics.nitroActive ? 0.04 : 0);
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    this.camera.position.lerp(new THREE.Vector3(targetX + sx, targetY + sy, targetZ), Math.min(1, dt * 10));

    const lookAheadX = tf.x - Math.sin(tf.yaw) * 11;
    const lookAheadZ = tf.z - Math.cos(tf.yaw) * 11;
    this.camera.lookAt(lookAheadX, tf.y + 1.05, lookAheadZ);
  }

  finishRace(won, reason) {
    if (this.ended) return;
    this.ended = true;
    audioEngine.stopEngine();

    if (won) {
      audioEngine.playWin();
    } else {
      audioEngine.playLose();
    }

    const th = this.levelConfig.starThresholds;
    const fuelPct = this.physics.getFuelPercent();
    const finalScore = Math.round(this.physics.score + (won ? fuelPct * 12 : 0));

    let stars = 0;
    if (won) {
      stars = 1;
      if (this.elapsedRaceTime <= th.time2) stars = 2;
      if (this.elapsedRaceTime <= th.time3 || finalScore >= th.score3) stars = 3;
    }

    const rewardCredits = won
      ? Math.round(this.levelConfig.rewardCredits * (0.7 + stars * 0.2))
      : Math.round(this.levelConfig.rewardCredits * 0.12);

    this.callbacks.onRaceEnd?.({
      won,
      reason,
      levelId: this.levelConfig.id,
      score: finalScore,
      timeSec: this.elapsedRaceTime,
      fuelCollected: this.physics.fuelCollectedCount,
      fuelRemainingPct: Math.round(fuelPct),
      driftScore: Math.round(this.physics.driftScore),
      sideRoutesTaken: this.physics.sideRoutesVisited.size,
      distanceKm: this.physics.s / 1000,
      stars,
      rewardCredits
    });
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    audioEngine.stopEngine();
    this.effects?.dispose();
    this.envRT?.dispose();
    this.renderer?.dispose();
  }
}

