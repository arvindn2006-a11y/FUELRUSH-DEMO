import * as THREE from 'three';
import { ENVIRONMENTS } from '../config/levels.js';
import { CarFactory } from './CarFactory.js';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates procedural canvas textures for asphalt, side routes, and finish checkered line.
 */
function createRoadTexture(baseHex, laneColor, dashed = true, wet = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    const v = wet ? (Math.random() > 0.5 ? 52 : 12) : (Math.random() > 0.5 ? 48 : 22);
    ctx.fillStyle = `rgba(${v},${v},${v + 8},0.22)`;
    ctx.fillRect(x, y, 2, 3);
  }

  // Edge solid lines
  ctx.fillStyle = laneColor;
  ctx.fillRect(8, 0, 5, 512);
  ctx.fillRect(243, 0, 5, 512);

  // Center dashed lines
  if (dashed) {
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(125, y, 6, 34);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export class TrackBuilder {
  constructor(level, qualityProfile) {
    this.level = level;
    this.env = ENVIRONMENTS[level.environment] || ENVIRONMENTS.modern_highway;
    this.quality = qualityProfile;
    this.rand = seededRandom(level.id * 9173 + 1337);

    this.group = new THREE.Group();
    this.fuelPickups = [];
    this.fuelStations = [];
    this.nitroPads = [];
    this.obstacles = [];
    this.oilSlicks = [];
    this.trafficVehicles = [];
    this.animatedObjects = [];
  }

  /**
   * Evaluates main track center in world coordinates at longitudinal distance s (meters).
   * Note: car drives forward along -Z! So world Z = -s.
   */
  getCenterAt(s) {
    const { ampX, freqX, ampY, freqY } = this.level.curveProfile;
    const L = this.level.length;
    const easeIn = smoothstep(0, 180, s);
    const easeOut = 1 - smoothstep(L - 180, L, s);
    const envFactor = easeIn * easeOut;

    const x = envFactor * (
      ampX * Math.sin(s * freqX) +
      ampX * 0.35 * Math.sin(s * freqX * 2.15 + 0.8)
    );
    const y = envFactor * ampY * (1 - Math.cos(s * freqY));
    return { x, y, z: -s };
  }

  getTangentYawAt(s) {
    const p1 = this.getCenterAt(Math.max(0, s - 2));
    const p2 = this.getCenterAt(Math.min(this.level.length, s + 2));
    const dx = p2.x - p1.x;
    const dz = p2.z - p1.z; // negative
    return Math.atan2(-dx, -dz);
  }

  /**
   * Returns side route lateral offset relative to main centerline if active at s.
   */
  getSideRouteAt(s) {
    for (const r of this.level.sideRoutes) {
      if (s >= r.startS && s <= r.endS) {
        const trans = 75;
        const enter = smoothstep(r.startS, r.startS + trans, s);
        const exit = 1 - smoothstep(r.endS - trans, r.endS, s);
        const blend = Math.min(enter, exit);

        const baseAttach = r.side * (this.level.mainWidth * 0.5 + r.width * 0.38);
        const targetOffset = r.side * (r.offset + Math.sin((s - r.startS) * 0.025) * 1.8);
        const lateralOffset = THREE.MathUtils.lerp(baseAttach, targetOffset, blend);
        const separated = blend > 0.42;

        return {
          route: r,
          lateralOffset,
          width: r.width,
          blend,
          separated
        };
      }
    }
    return null;
  }

  /**
   * Returns drivable lateral corridors relative to main centerline at longitudinal s.
   * Used by physics for smooth branching onto risky side routes & guardrail collision.
   */
  getDriveCorridors(s, currentRelX) {
    const mainHalf = this.level.mainWidth * 0.5 - 0.85;
    const sideInfo = this.getSideRouteAt(s);

    if (!sideInfo) {
      return {
        minX: -mainHalf,
        maxX: mainHalf,
        onSideRoute: false,
        nearSideRoute: null
      };
    }

    const sideHalf = sideInfo.width * 0.5 - 0.7;
    const sideMin = sideInfo.lateralOffset - sideHalf;
    const sideMax = sideInfo.lateralOffset + sideHalf;

    // Junction zone (entry/exit): unified wide corridor bridging main and side route!
    if (!sideInfo.separated) {
      return {
        minX: Math.min(-mainHalf, sideMin),
        maxX: Math.max(mainHalf, sideMax),
        onSideRoute: Math.abs(currentRelX) > mainHalf * 0.85,
        nearSideRoute: sideInfo
      };
    }

    // Separated zone: pick whichever branch the player committed to
    const distMain = Math.abs(currentRelX);
    const distSide = Math.abs(currentRelX - sideInfo.lateralOffset);
    if (distSide < distMain) {
      return {
        minX: sideMin,
        maxX: sideMax,
        onSideRoute: true,
        nearSideRoute: sideInfo
      };
    }
    return {
      minX: -mainHalf,
      maxX: mainHalf,
      onSideRoute: false,
      nearSideRoute: sideInfo
    };
  }

  build() {
    this.buildSkyAndGround();
    this.buildMainRoad();
    this.buildSideRoutes();
    this.buildEntities();
    this.buildEnvironmentProps();
    this.buildFinishGantry();
    return this.group;
  }

  buildSkyAndGround() {
    // Large ground plane following level length
    const groundGeo = new THREE.PlaneGeometry(1600, this.level.length + 1200, 1, 1);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.env.groundColor),
      roughness: this.env.props === 'coastal_highway' ? 0.25 : 0.92,
      metalness: this.env.props === 'coastal_highway' ? 0.55 : 0.05
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -1.6, -this.level.length * 0.5);
    ground.receiveShadow = this.quality.shadows;
    this.group.add(ground);
  }

  buildRoadRibbon(sampleFn, halfWidthFn, step, colorHex, laneColor, dashed, curbA, curbB, isSide = false) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    const curbPos = [];
    const curbColors = [];
    const curbIdx = [];

    const points = sampleFn();
    let vCoord = 0;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const hw = halfWidthFn(p.s);
      if (i > 0) {
        vCoord += (p.s - points[i - 1].s) / 14;
      }

      positions.push(p.x - hw, p.y, p.z);
      positions.push(p.x + hw, p.y, p.z);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, vCoord, 1, vCoord);

      // Curb strips
      const cw = 0.65;
      const cColor = new THREE.Color(i % 2 === 0 ? curbA : curbB);
      // Left curb
      curbPos.push(p.x - hw - cw, p.y + 0.03, p.z);
      curbPos.push(p.x - hw, p.y + 0.03, p.z);
      // Right curb
      curbPos.push(p.x + hw, p.y + 0.03, p.z);
      curbPos.push(p.x + hw + cw, p.y + 0.03, p.z);

      for (let k = 0; k < 4; k++) {
        curbColors.push(cColor.r, cColor.g, cColor.b);
      }

      if (i < points.length - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);

        const ca = i * 4;
        curbIdx.push(ca, ca + 1, ca + 4, ca + 1, ca + 5, ca + 4);
        curbIdx.push(ca + 2, ca + 3, ca + 6, ca + 3, ca + 7, ca + 6);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);

    const tex = createRoadTexture(colorHex, laneColor, dashed, this.env.rain);
    const roadMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: this.env.rain ? 0.18 : 0.72,
      metalness: this.env.rain ? 0.45 : 0.12
    });

    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = this.quality.shadows;
    if (isSide) roadMesh.position.y = 0.015;
    this.group.add(roadMesh);

    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
    curbGeo.setAttribute('color', new THREE.Float32BufferAttribute(curbColors, 3));
    curbGeo.setIndex(curbIdx);
    curbGeo.computeVertexNormals();
    const curbMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      emissive: this.env.night ? new THREE.Color(curbA) : new THREE.Color(0x000000),
      emissiveIntensity: this.env.night ? 0.35 : 0
    });
    const curbMesh = new THREE.Mesh(curbGeo, curbMat);
    this.group.add(curbMesh);
  }

  buildMainRoad() {
    const step = 10;
    this.buildRoadRibbon(
      () => {
        const pts = [];
        for (let s = -40; s <= this.level.length + 120; s += step) {
          const c = this.getCenterAt(Math.max(0, Math.min(this.level.length, s)));
          pts.push({ s, x: c.x, y: c.y, z: -s });
        }
        return pts;
      },
      () => this.level.mainWidth * 0.5,
      step,
      this.env.roadColor,
      '#e2e8f0',
      true,
      this.env.curbA,
      this.env.curbB,
      false
    );
  }

  buildSideRoutes() {
    const step = 8;
    for (const r of this.level.sideRoutes) {
      this.buildRoadRibbon(
        () => {
          const pts = [];
          for (let s = r.startS; s <= r.endS; s += step) {
            const c = this.getCenterAt(s);
            const info = this.getSideRouteAt(s);
            pts.push({
              s,
              x: c.x + (info ? info.lateralOffset : 0),
              y: c.y + 0.02,
              z: c.z
            });
          }
          // Ensure exact end point
          const cEnd = this.getCenterAt(r.endS);
          const infoEnd = this.getSideRouteAt(r.endS);
          pts.push({
            s: r.endS,
            x: cEnd.x + (infoEnd ? infoEnd.lateralOffset : 0),
            y: cEnd.y + 0.02,
            z: cEnd.z
          });
          return pts;
        },
        () => r.width * 0.5,
        step,
        this.env.sideRoadColor,
        '#f59e0b',
        false,
        '#10b981',
        '#f59e0b',
        true
      );

      // Glowing Fuel Route Entrance Arch / Directional Beacons
      this.buildRouteSignpost(r.startS + 15, r.side);
    }
  }

  buildRouteSignpost(s, side) {
    const c = this.getCenterAt(s);
    const mainHalf = this.level.mainWidth * 0.5;
    const signGroup = new THREE.Group();
    signGroup.position.set(c.x + side * (mainHalf + 1.4), c.y, c.z);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 5.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 })
    );
    pole.position.y = 2.6;
    signGroup.add(pole);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.35, 0.22),
      new THREE.MeshStandardMaterial({
        color: 0x064e3b,
        emissive: 0x10b981,
        emissiveIntensity: 1.4
      })
    );
    board.position.set(-side * 0.8, 4.7, 0);
    signGroup.add(board);

    // Glowing green chevron arrow bars
    const chevMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 4), chevMat);
    arrow.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    arrow.position.set(-side * 0.8, 4.7, 0.18);
    signGroup.add(arrow);

    this.group.add(signGroup);
  }

  buildEntities() {
    // 1. Shared geometries & materials for pooled/instanced pickups & hazards
    const fuelGeo = new THREE.CylinderGeometry(0.52, 0.52, 1.15, 14);
    const fuelMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 1.6,
      metalness: 0.4,
      roughness: 0.25
    });
    const fuelRingGeo = new THREE.TorusGeometry(0.85, 0.06, 8, 24);
    const fuelRingMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });

    const nitroGeo = new THREE.BoxGeometry(2.2, 0.12, 4.2);
    const nitroMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.82
    });

    const barrierGeo = new THREE.BoxGeometry(2.3, 1.05, 0.95);
    const barrierMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.55,
      metalness: 0.2
    });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });

    const oilGeo = new THREE.CircleGeometry(1.9, 18);
    oilGeo.rotateX(-Math.PI / 2);
    const oilMat = new THREE.MeshPhysicalMaterial({
      color: 0x09090b,
      roughness: 0.05,
      metalness: 0.85,
      clearcoat: 1.0
    });

    const spawnFuel = (s, relX, value = 22) => {
      const c = this.getCenterAt(s);
      const grp = new THREE.Group();
      const drum = new THREE.Mesh(fuelGeo, fuelMat);
      drum.position.y = 0.85;
      const ring = new THREE.Mesh(fuelRingGeo, fuelRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.25;
      grp.add(drum, ring);
      grp.position.set(c.x + relX, c.y, c.z);
      this.group.add(grp);
      this.fuelPickups.push({ s, relX, mesh: grp, value, collected: false, radius: 1.85 });
      this.animatedObjects.push({ mesh: drum, type: 'spin' });
    };

    const spawnNitroPad = (s, relX) => {
      const c = this.getCenterAt(s);
      const pad = new THREE.Mesh(nitroGeo, nitroMat);
      pad.position.set(c.x + relX, c.y + 0.06, c.z);
      pad.rotation.y = this.getTangentYawAt(s);
      this.group.add(pad);
      this.nitroPads.push({ s, relX, mesh: pad, triggered: false, radius: 2.3 });
    };

    const spawnObstacle = (s, relX) => {
      const c = this.getCenterAt(s);
      const grp = new THREE.Group();
      const box = new THREE.Mesh(barrierGeo, barrierMat);
      box.position.y = 0.52;
      box.castShadow = this.quality.shadows;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.24, 0.99), stripeMat);
      cap.position.y = 0.75;
      grp.add(box, cap);
      grp.position.set(c.x + relX, c.y, c.z);
      grp.rotation.y = this.getTangentYawAt(s);
      this.group.add(grp);
      this.obstacles.push({ s, relX, mesh: grp, halfW: 1.25, halfL: 0.7, hitCooldown: 0 });
    };

    // A) Sparse main road fuel pickups (few, forcing side route decisions!)
    const mainFuelCount = Math.max(2, Math.floor(this.level.length / 850));
    for (let i = 0; i < mainFuelCount; i++) {
      const s = 320 + ((this.level.length - 500) * (i + 0.5)) / mainFuelCount;
      const lane = (this.rand() - 0.5) * (this.level.mainWidth * 0.55);
      spawnFuel(s, lane, 14);
    }

    // Main road nitro pads
    const mainNitroCount = 4 + Math.floor(this.level.id / 3);
    for (let i = 0; i < mainNitroCount; i++) {
      const s = 260 + ((this.level.length - 450) * (i + 0.3)) / mainNitroCount;
      const lane = (this.rand() - 0.5) * (this.level.mainWidth * 0.6);
      spawnNitroPad(s, lane);
    }

    // B) Side route rich Fuel Canisters, Hazards, Nitro Pads & Fuel Stations
    for (const r of this.level.sideRoutes) {
      const spanStart = r.startS + 75;
      const spanEnd = r.endS - 75;
      const span = Math.max(80, spanEnd - spanStart);

      for (let i = 0; i < r.fuelCount; i++) {
        const s = spanStart + (span * (i + 0.5)) / r.fuelCount;
        const info = this.getSideRouteAt(s);
        const jitter = (this.rand() - 0.5) * (r.width * 0.42);
        spawnFuel(s, (info ? info.lateralOffset : r.side * r.offset) + jitter, 24);
      }

      for (let i = 0; i < (r.nitroCount || 1); i++) {
        const s = spanStart + (span * (i + 0.35)) / (r.nitroCount || 1);
        const info = this.getSideRouteAt(s);
        spawnNitroPad(s, info ? info.lateralOffset : r.side * r.offset);
      }

      for (let i = 0; i < r.hazardCount; i++) {
        const s = spanStart + (span * (i + 0.68)) / (r.hazardCount + 0.4);
        const info = this.getSideRouteAt(s);
        const sideShift = (i % 2 === 0 ? 1 : -1) * (r.width * 0.22);
        spawnObstacle(s, (info ? info.lateralOffset : r.side * r.offset) + sideShift);
      }

      if (r.hasStation) {
        const sMid = (r.startS + r.endS) * 0.5;
        const info = this.getSideRouteAt(sMid);
        const relX = info ? info.lateralOffset : r.side * r.offset;
        const c = this.getCenterAt(sMid);

        const station = new THREE.Group();
        const canopy = new THREE.Mesh(
          new THREE.BoxGeometry(r.width + 1.2, 0.35, 9),
          new THREE.MeshStandardMaterial({ color: 0x065f46, emissive: 0x10b981, emissiveIntensity: 0.7 })
        );
        canopy.position.y = 4.4;
        station.add(canopy);

        const pillarGeo = new THREE.BoxGeometry(0.45, 4.4, 0.45);
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6 });
        [[-r.width * 0.46, -3.5], [r.width * 0.46, -3.5], [-r.width * 0.46, 3.5], [r.width * 0.46, 3.5]].forEach(([px, pz]) => {
          const p = new THREE.Mesh(pillarGeo, pillarMat);
          p.position.set(px, 2.2, pz);
          station.add(p);
        });

        const padZone = new THREE.Mesh(
          new THREE.PlaneGeometry(r.width * 0.8, 8),
          new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.35 })
        );
        padZone.rotation.x = -Math.PI / 2;
        padZone.position.y = 0.05;
        station.add(padZone);

        station.position.set(c.x + relX, c.y, c.z);
        this.group.add(station);
        this.fuelStations.push({ s: sMid, relX, radius: 4.5, used: false });
      }
    }

    // C) Main road static obstacles
    for (let i = 0; i < this.level.obstacleCount; i++) {
      const s = 280 + ((this.level.length - 440) * (i + this.rand() * 0.6)) / this.level.obstacleCount;
      const lane = (this.rand() - 0.5) * (this.level.mainWidth * 0.7);
      spawnObstacle(s, lane);
    }

    // D) Oil Slicks
    for (let i = 0; i < (this.level.oilSlickCount || 0); i++) {
      const s = 300 + ((this.level.length - 480) * (i + 0.5)) / this.level.oilSlickCount;
      const lane = (this.rand() - 0.5) * (this.level.mainWidth * 0.65);
      const c = this.getCenterAt(s);
      const oil = new THREE.Mesh(oilGeo, oilMat);
      oil.position.set(c.x + lane, c.y + 0.04, c.z);
      this.group.add(oil);
      this.oilSlicks.push({ s, relX: lane, radius: 2.1 });
    }

    // E) Moving Traffic Vehicles
    const trafficColors = ['#94a3b8', '#38bdf8', '#facc15', '#fb7185', '#a855f7', '#cbd5e1'];
    const trafficConfig = {
      bodyStyle: {
        length: 4.3,
        width: 1.88,
        height: 1.32,
        noseSlope: 0.14,
        cabinLength: 2.0,
        wingType: 'lip',
        exhaustCount: 2,
        headlightStyle: 'quad_halo',
        hasSideScoops: false,
        hasRoofScoop: false
      }
    };

    for (let i = 0; i < this.level.trafficDensity; i++) {
      const s = 260 + ((this.level.length - 420) * i) / Math.max(1, this.level.trafficDensity);
      const laneSide = i % 2 === 0 ? -1 : 1;
      const relX = laneSide * (this.level.mainWidth * 0.24 + this.rand() * 1.1);
      const color = trafficColors[i % trafficColors.length];
      const car = CarFactory.createCar(trafficConfig, {
        forTraffic: true,
        paintHex: color,
        includeLightCones: false
      });
      const c = this.getCenterAt(s);
      car.root.position.set(c.x + relX, c.y, c.z);
      this.group.add(car.root);
      this.trafficVehicles.push({
        mesh: car.root,
        wheels: car.wheels,
        s,
        relX,
        speed: 18 + this.rand() * 16, // m/s moving forward along track
        halfW: 1.05,
        halfL: 2.25,
        hitCooldown: 0
      });
    }
  }

  buildEnvironmentProps() {
    const propsType = this.env.props;
    const step = Math.round(34 / this.quality.propDensity);
    const L = this.level.length;

    // Materials reused across props
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 });
    const lightBulbMat = new THREE.MeshBasicMaterial({ color: this.env.night ? 0x38bdf8 : 0xfef08a });
    const neonMats = [
      new THREE.MeshBasicMaterial({ color: 0x00f0ff }),
      new THREE.MeshBasicMaterial({ color: 0xe11d48 }),
      new THREE.MeshBasicMaterial({ color: 0xa855f7 })
    ];

    for (let s = 40; s < L + 40; s += step) {
      const c = this.getCenterAt(Math.min(L, s));
      const yaw = this.getTangentYawAt(Math.min(L, s));
      const sideMargin = this.level.mainWidth * 0.5 + 11;

      // Streetlights in urban/night/tunnel/rainy environments
      if (['neon_city', 'night_circuit', 'rainy_city', 'modern_highway'].includes(propsType)) {
        [-1, 1].forEach(side => {
          const info = this.getSideRouteAt(s);
          if (info && info.route.side === side) return; // Don't block side route!
          const pole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 6.2, 0.22), darkMetal);
          pole.position.set(c.x + side * (this.level.mainWidth * 0.5 + 1.6), c.y + 3.1, c.z);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.35), lightBulbMat);
          lamp.position.set(c.x + side * (this.level.mainWidth * 0.5 + 0.9), c.y + 6.1, c.z);
          this.group.add(pole, lamp);
        });
      }

      // Tunnel arches
      if (propsType === 'tunnel_racing') {
        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(19, 1.3, 8, 20, Math.PI),
          darkMetal
        );
        arch.position.set(c.x, c.y, c.z);
        arch.rotation.y = yaw;
        this.group.add(arch);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.22, 0.8), neonMats[s % neonMats.length]);
        strip.position.set(c.x, c.y + 17.5, c.z);
        this.group.add(strip);
        continue;
      }

      // Environment-specific landmarks on left and right
      [-1, 1].forEach(side => {
        const info = this.getSideRouteAt(s);
        const extraDist = info && info.route.side === side ? 24 : 0;
        const xPos = c.x + side * (sideMargin + extraDist + this.rand() * 14);

        if (propsType === 'neon_city' || propsType === 'rainy_city' || propsType === 'night_circuit') {
          const h = 18 + this.rand() * 38;
          const w = 9 + this.rand() * 10;
          const bldg = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, w),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.5 })
          );
          bldg.position.set(xPos, c.y + h * 0.5 - 2, c.z);
          this.group.add(bldg);

          const neonStrip = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.2, 0.65, w + 0.2),
            neonMats[Math.floor(this.rand() * neonMats.length)]
          );
          neonStrip.position.set(xPos, c.y + h * (0.45 + this.rand() * 0.45), c.z);
          this.group.add(neonStrip);
        } else if (propsType === 'desert_highway') {
          const h = 10 + this.rand() * 24;
          const mesa = new THREE.Mesh(
            new THREE.CylinderGeometry(3 + this.rand() * 5, 7 + this.rand() * 7, h, 7),
            new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.92 })
          );
          mesa.position.set(xPos + side * 6, c.y + h * 0.5 - 2, c.z);
          this.group.add(mesa);
        } else if (propsType === 'mountain_roads' || propsType === 'extreme_mountain') {
          const h = 18 + this.rand() * 32;
          const peak = new THREE.Mesh(
            new THREE.ConeGeometry(8 + this.rand() * 8, h, 6),
            new THREE.MeshStandardMaterial({
              color: propsType === 'extreme_mountain' ? 0x1e293b : 0x475569,
              roughness: 0.88
            })
          );
          peak.position.set(xPos + side * 8, c.y + h * 0.5 - 3, c.z);
          this.group.add(peak);
        } else if (propsType === 'industrial_zone') {
          const h = 12 + this.rand() * 18;
          const silo = new THREE.Mesh(
            new THREE.CylinderGeometry(3.2, 3.2, h, 12),
            new THREE.MeshStandardMaterial({ color: 0x52525b, metalness: 0.6, roughness: 0.5 })
          );
          silo.position.set(xPos, c.y + h * 0.5 - 2, c.z);
          this.group.add(silo);
        } else {
          // Modern / Coastal trees & palms
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.42, 5.5, 7),
            new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
          );
          trunk.position.set(xPos, c.y + 2.5, c.z);
          const crown = new THREE.Mesh(
            new THREE.ConeGeometry(2.6, 5.2, 7),
            new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 })
          );
          crown.position.set(xPos, c.y + 6.4, c.z);
          this.group.add(trunk, crown);
        }
      });
    }
  }

  buildFinishGantry() {
    const L = this.level.length;
    const c = this.getCenterAt(L);
    const gantry = new THREE.Group();
    gantry.position.set(c.x, c.y, c.z);

    const w = this.level.mainWidth + 3;
    const pillarGeo = new THREE.BoxGeometry(0.8, 8.5, 0.8);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.6 });
    const leftP = new THREE.Mesh(pillarGeo, pillarMat);
    leftP.position.set(-w * 0.5, 4.25, 0);
    const rightP = new THREE.Mesh(pillarGeo, pillarMat);
    rightP.position.set(w * 0.5, 4.25, 0);

    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1, 2.0, 0.7),
      new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        emissive: 0xe11d48,
        emissiveIntensity: 0.9
      })
    );
    banner.position.set(0, 7.8, 0);

    // Checkered line on road
    const checkCanvas = document.createElement('canvas');
    checkCanvas.width = 256;
    checkCanvas.height = 64;
    const ctx = checkCanvas.getContext('2d');
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 16; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#09090b';
        ctx.fillRect(x * 16, y * 16, 16, 16);
      }
    }
    const checkTex = new THREE.CanvasTexture(checkCanvas);
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(this.level.mainWidth, 4),
      new THREE.MeshBasicMaterial({ map: checkTex })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.06;

    gantry.add(leftP, rightP, banner, line);
    this.group.add(gantry);
  }

  update(dt, playerS) {
    // Animate spinning fuel canisters
    for (const item of this.animatedObjects) {
      if (item.type === 'spin' && item.mesh.visible) {
        item.mesh.rotation.y += dt * 2.6;
        item.mesh.position.y = 0.9 + Math.sin(performance.now() * 0.004) * 0.16;
      }
    }

    // Move AI traffic smoothly along main road
    for (const tv of this.trafficVehicles) {
      tv.s += tv.speed * dt;
      if (tv.s > this.level.length - 40) {
        tv.s = 120; // Loop traffic seamlessly
      }
      if (tv.hitCooldown > 0) tv.hitCooldown -= dt;

      const c = this.getCenterAt(tv.s);
      const yaw = this.getTangentYawAt(tv.s);
      tv.mesh.position.set(c.x + tv.relX, c.y, c.z);
      tv.mesh.rotation.y = yaw;
      for (const w of tv.wheels) {
        w.rotation.x -= (tv.speed * dt) / 0.34;
      }
    }
  }
}

