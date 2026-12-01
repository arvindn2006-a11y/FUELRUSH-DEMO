import * as THREE from 'three';

/**
 * Responsive arcade-sim vehicle physics & Fuel Routing collision solver.
 * Tracks car state in road-relative coordinates (s, relX) + world position/yaw,
 * giving buttery-smooth cornering, drifting, inertia, suspension roll/pitch,
 * oil slick loss of traction, nitro boost, fuel depletion, and branch collisions.
 */
export class PhysicsEngine {
  constructor(carConfig, levelConfig, trackBuilder) {
    this.car = carConfig;
    this.level = levelConfig;
    this.track = trackBuilder;

    const p = carConfig.physics;
    this.maxFuel = p.fuelCapacity;
    this.fuel = this.maxFuel * ((levelConfig.startFuelPct ?? 100) / 100);
    this.nitro = 75; // 0 - 100
    this.nitroActive = false;

    this.s = 0; // longitudinal distance along track (0 .. level.length)
    this.relX = 0; // lateral offset from track center
    this.speed = 0; // m/s forward speed
    this.lateralVel = 0; // m/s lateral velocity
    this.headingOffset = 0; // car angle relative to track tangent (radians)
    this.steerAngle = 0;

    this.drifting = false;
    this.driftAngle = 0;
    this.driftScore = 0;
    this.driftCombo = 1.0;
    this.currentDriftChain = 0;

    this.oilTimer = 0;
    this.shakeAmount = 0;
    this.onSideRoute = false;
    this.lastOnSideRoute = false;
    this.sideRoutesVisited = new Set();

    this.fuelCollectedCount = 0;
    this.collisionsCount = 0;
    this.score = 0;
    this.gear = 1;
    this.rpm = 1200;

    this.chassisPitch = 0;
    this.chassisRoll = 0;
  }

  update(dt, input, callbacks = {}) {
    const p = this.car.physics;
    const wetGrip = this.level.wetGripMult ?? 1.0;

    if (this.oilTimer > 0) this.oilTimer = Math.max(0, this.oilTimer - dt);
    if (this.shakeAmount > 0) this.shakeAmount = Math.max(0, this.shakeAmount - dt * 2.8);

    // 1. Nitro activation & depletion
    const wantsNitro = input.nitro && this.nitro > 3 && this.speed > 12;
    this.nitroActive = wantsNitro;
    if (this.nitroActive) {
      this.nitro = Math.max(0, this.nitro - dt * 24);
    } else {
      // Passive + drift nitro regeneration
      this.nitro = Math.min(100, this.nitro + dt * (this.drifting ? 11.5 : 2.2));
    }

    // 2. Longitudinal acceleration / braking / drag
    const effectiveMaxSpeed = p.maxSpeed * (this.nitroActive ? p.nitroBoost : 1.0);
    const accelForce = p.accelForce * (this.nitroActive ? 1.55 : 1.0);

    if (input.accel) {
      const speedRatio = Math.max(0, this.speed / effectiveMaxSpeed);
      const torqueFactor = Math.max(0.28, 1.15 - speedRatio * 0.85);
      this.speed += accelForce * torqueFactor * dt;
    } else if (input.brake) {
      if (this.speed > 2) {
        this.speed -= p.brakeForce * dt;
      } else {
        this.speed = Math.max(-14, this.speed - 20 * dt);
      }
    } else {
      // Rolling resistance + aerodynamic drag
      this.speed *= Math.max(0, 1 - 0.55 * dt);
    }

    // Soft cap above max speed
    if (this.speed > effectiveMaxSpeed) {
      this.speed = THREE.MathUtils.lerp(this.speed, effectiveMaxSpeed, dt * 4.5);
    }
    if (this.speed < -14) this.speed = -14;

    // 3. Speed-sensitive steering & drifting physics
    const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speed) / 18, 0, 1);
    const highSpeedDamp = 1 - THREE.MathUtils.clamp((this.speed - 45) / 130, 0, 0.35);

    const targetSteer = steerInput * 0.45 * highSpeedDamp;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, dt * 11);

    const wantsDrift = input.drift && Math.abs(this.speed) > 22 && Math.abs(steerInput) > 0.1;
    this.drifting = wantsDrift;

    const slipGrip = (this.oilTimer > 0 ? 1.4 : (this.drifting ? p.driftGrip : p.grip)) * wetGrip;
    const yawRate = steerInput * p.turnRate * speedFactor * highSpeedDamp * (this.drifting ? 1.28 : 1.0);

    // Note: in our world, +X is right, -Z is forward, so turning right decreases heading angle around Y or increases lateral X.
    // Let's keep headingOffset positive = pointing right (+X).
    this.headingOffset += yawRate * dt;
    this.headingOffset = THREE.MathUtils.clamp(this.headingOffset, -0.78, 0.78);

    // Recenter heading subtly when not steering (arcade stability)
    if (Math.abs(steerInput) < 0.05) {
      this.headingOffset = THREE.MathUtils.lerp(this.headingOffset, 0, dt * (this.drifting ? 1.6 : 4.2));
    }

    // Lateral velocity responds to headingOffset & grip
    const desiredLatVel = Math.sin(this.headingOffset) * this.speed;
    this.lateralVel = THREE.MathUtils.lerp(this.lateralVel, desiredLatVel, Math.min(1, dt * slipGrip));

    // Advance longitudinal s and lateral relX
    const forwardVel = Math.cos(this.headingOffset) * this.speed;
    this.s += forwardVel * dt;
    this.relX += this.lateralVel * dt;
    if (this.s < 0) {
      this.s = 0;
      this.speed = Math.max(0, this.speed);
    }

    // Drift scoring
    this.driftAngle = Math.abs(this.headingOffset);
    if (this.drifting && this.speed > 24 && this.driftAngle > 0.14) {
      const gained = this.speed * this.driftAngle * 14 * this.driftCombo * dt;
      this.currentDriftChain += gained;
      this.driftScore += gained;
      this.score += gained;
      this.driftCombo = Math.min(4.0, this.driftCombo + dt * 0.45);
    } else if (!this.drifting && this.currentDriftChain > 0) {
      this.currentDriftChain = 0;
      this.driftCombo = Math.max(1.0, this.driftCombo - dt * 1.4);
    }

    // Distance score
    if (forwardVel > 0) {
      this.score += forwardVel * dt * 1.35;
    }

    // 4. Track & Side-Route Corridor Constraints (Guardrail collisions)
    const corridors = this.track.getDriveCorridors(this.s, this.relX);
    this.onSideRoute = corridors.onSideRoute;

    if (this.onSideRoute && !this.lastOnSideRoute && corridors.nearSideRoute) {
      const rKey = `${this.level.id}_${corridors.nearSideRoute.route.startS}`;
      if (!this.sideRoutesVisited.has(rKey)) {
        this.sideRoutesVisited.add(rKey);
        this.score += 350;
        callbacks.onEnterSideRoute?.();
      }
    }
    this.lastOnSideRoute = this.onSideRoute;

    if (this.relX < corridors.minX) {
      this.relX = corridors.minX;
      if (this.lateralVel < -4) {
        this.speed *= 0.86;
        this.shakeAmount = Math.max(this.shakeAmount, 0.35);
        callbacks.onWallScrape?.();
      }
      this.lateralVel = Math.max(0, this.lateralVel * -0.25);
      this.headingOffset = Math.max(0, this.headingOffset * 0.4);
    } else if (this.relX > corridors.maxX) {
      this.relX = corridors.maxX;
      if (this.lateralVel > 4) {
        this.speed *= 0.86;
        this.shakeAmount = Math.max(this.shakeAmount, 0.35);
        callbacks.onWallScrape?.();
      }
      this.lateralVel = Math.min(0, this.lateralVel * -0.25);
      this.headingOffset = Math.min(0, this.headingOffset * 0.4);
    }

    // 5. Fuel Consumption (Core Fuel Routing mechanic!)
    const throttleBurn = input.accel ? 1.0 : 0.32;
    const nitroBurn = this.nitroActive ? 1.32 : 1.0;
    const speedBurn = 0.5 + (Math.abs(this.speed) / p.maxSpeed) * 0.75;
    const burnRate = p.fuelBurnBase * this.level.fuelDrainMult * throttleBurn * nitroBurn * speedBurn;
    this.fuel = Math.max(0, this.fuel - burnRate * dt);

    // 6. Real Collision Detection: Fuel Pickups, Stations, Nitro Pads, Oil Slicks, Obstacles, Traffic
    // Fuel Canisters
    for (const fp of this.track.fuelPickups) {
      if (fp.collected) continue;
      if (Math.abs(this.s - fp.s) < fp.radius + 1.2 && Math.abs(this.relX - fp.relX) < fp.radius + 0.8) {
        fp.collected = true;
        fp.mesh.visible = false;
        this.fuel = Math.min(this.maxFuel, this.fuel + fp.value);
        this.fuelCollectedCount += 1;
        this.score += 200;
        callbacks.onFuelPickup?.(fp.value);
      }
    }

    // Fuel Stations (full refill on risky side route!)
    for (const st of this.track.fuelStations) {
      if (st.used) continue;
      if (Math.abs(this.s - st.s) < st.radius && Math.abs(this.relX - st.relX) < st.radius) {
        st.used = true;
        this.fuel = this.maxFuel;
        this.fuelCollectedCount += 2;
        this.score += 500;
        callbacks.onFuelStation?.();
      }
    }

    // Nitro Pads
    for (const pad of this.track.nitroPads) {
      if (pad.triggered) continue;
      if (Math.abs(this.s - pad.s) < 2.6 && Math.abs(this.relX - pad.relX) < 1.8) {
        pad.triggered = true;
        this.nitro = Math.min(100, this.nitro + 38);
        this.speed = Math.min(effectiveMaxSpeed * 1.12, this.speed + 16);
        this.score += 150;
        callbacks.onNitroPad?.();
      }
    }

    // Oil Slicks
    for (const oil of this.track.oilSlicks) {
      if (Math.abs(this.s - oil.s) < oil.radius && Math.abs(this.relX - oil.relX) < oil.radius) {
        if (this.oilTimer <= 0.1) {
          this.oilTimer = 1.6;
          this.headingOffset += (Math.random() > 0.5 ? 1 : -1) * 0.24;
          callbacks.onOilHit?.();
        }
      }
    }

    // Static Obstacles
    for (const obs of this.track.obstacles) {
      if (obs.hitCooldown > 0) {
        obs.hitCooldown -= dt;
        continue;
      }
      if (Math.abs(this.s - obs.s) < obs.halfL + 1.9 && Math.abs(this.relX - obs.relX) < obs.halfW + 0.9) {
        obs.hitCooldown = 1.0;
        this.speed *= 0.42;
        this.shakeAmount = 0.95;
        this.collisionsCount += 1;
        this.driftCombo = 1.0;
        // Knock obstacle aside visually
        obs.mesh.position.y += 1.4;
        obs.mesh.rotation.z += 0.6;
        callbacks.onCollision?.(1.0);
      }
    }

    // Moving AI Traffic
    for (const tv of this.track.trafficVehicles) {
      if (tv.hitCooldown > 0) continue;
      if (Math.abs(this.s - tv.s) < tv.halfL + 2.0 && Math.abs(this.relX - tv.relX) < tv.halfW + 0.9) {
        tv.hitCooldown = 1.2;
        const impact = Math.max(0.4, (this.speed - tv.speed) / 40);
        this.speed = Math.max(12, this.speed * 0.48);
        tv.speed += 14;
        this.shakeAmount = 1.0;
        this.collisionsCount += 1;
        this.driftCombo = 1.0;
        callbacks.onCollision?.(impact);
      }
    }

    // 7. Gearbox, RPM & Suspension Visuals
    const speedRatio = Math.max(0, this.speed) / p.maxSpeed;
    const gearCount = 6;
    const newGear = Math.min(gearCount, Math.max(1, Math.floor(speedRatio * gearCount) + 1));
    if (newGear > this.gear) {
      callbacks.onGearShift?.(newGear);
    }
    this.gear = newGear;
    const gearMin = (this.gear - 1) / gearCount;
    const gearMax = this.gear / gearCount;
    const inGearRatio = THREE.MathUtils.clamp((speedRatio - gearMin) / (gearMax - gearMin), 0, 1);
    this.rpm = 1800 + inGearRatio * 6800 + (this.nitroActive ? 900 : 0);

    // Suspension pitch & roll
    const targetPitch = input.accel ? (this.nitroActive ? 0.042 : 0.024) : (input.brake ? -0.04 : 0);
    const targetRoll = -steerInput * speedFactor * 0.055;
    this.chassisPitch = THREE.MathUtils.lerp(this.chassisPitch, targetPitch, dt * 8);
    this.chassisRoll = THREE.MathUtils.lerp(this.chassisRoll, targetRoll, dt * 8);
  }

  getWorldTransform() {
    const c = this.track.getCenterAt(Math.min(this.level.length, this.s));
    const trackYaw = this.track.getTangentYawAt(Math.min(this.level.length, this.s));
    return {
      x: c.x + this.relX,
      y: c.y,
      z: c.z,
      yaw: trackYaw - this.headingOffset
    };
  }

  getFuelPercent() {
    return (this.fuel / this.maxFuel) * 100;
  }

  getSpeedKmh() {
    return Math.max(0, Math.round(this.speed * 3.45));
  }
}

