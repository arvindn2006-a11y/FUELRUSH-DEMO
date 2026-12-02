import * as THREE from 'three';
import { ENVIRONMENTS } from '../config/levels.js';
import { CarFactory } from './CarFactory.js';
import { TRAFFIC_MODELS } from './AssetManager.js';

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

function createRoadTexture(baseHex, laneColor, dashed = true, wet = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  // Realistic asphalt aggregate grain & tire track wear bands
  ctx.fillStyle = wet ? 'rgba(10,16,28,0.28)' : 'rgba(0,0,0,0.16)';
  ctx.fillRect(42, 0, 48, 512);
  ctx.fillRect(166, 0, 48, 512);

  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    const v = wet ? (Math.random() > 0.5 ? 64 : 10) : (Math.random() > 0.5 ? 54 : 20);
    ctx.fillStyle = `rgba(${v},${v},${v + 8},0.22)`;
    ctx.fillRect(x, y, 2, 3);
  }

  // Edge solid shoulder lines + rumble texture
  ctx.fillStyle = laneColor;
  ctx.fillRect(10, 0, 6, 512);
  ctx.fillRect(240, 0, 6, 512);

  // Multi-lane dashed markings
  if (dashed) {
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    for (let y = 14; y < 512; y += 64) {
      ctx.fillRect(125, y, 6, 36);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let y = 30; y < 512; y += 64) {
      ctx.fillRect(66, y, 3, 24);
      ctx.fillRect(187, y, 3, 24);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;

  // Wet puddle roughnessMap for rainy / night wet-road reflections
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 128;
  rCanvas.height = 256;
  const rctx = rCanvas.getContext('2d');
  rctx.fillStyle = wet ? '#555555' : '#cccccc';
  rctx.fillRect(0, 0, 128, 256);
  if (wet) {
    for (let i = 0; i < 14; i++) {
      const gx = Math.random() * 128;
      const gy = Math.random() * 256;
      const rad = 14 + Math.random() * 28;
      const grad = rctx.createRadialGradient(gx, gy, 2, gx, gy, rad);
      grad.addColorStop(0, '#101010');
      grad.addColorStop(1, 'rgba(85,85,85,0)');
      rctx.fillStyle = grad;
      rctx.beginPath(); rctx.arc(gx, gy, rad, 0, Math.PI * 2); rctx.fill();
    }
  }
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { tex, roughnessMap };
}

function createBuildingWindowTexture(accentHex = '#00f0ff', night = true) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = night ? '#0b1020' : '#334155';
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 8; y < 248; y += 16) {
    for (let x = 8; x < 120; x += 14) {
      const lit = Math.random() > (night ? 0.42 : 0.72);
      if (lit) {
        ctx.fillStyle = Math.random() > 0.85 ? accentHex : (night ? '#fef08a' : '#cbd5e1');
        ctx.fillRect(x, y, 9, 10);
      } else {
        ctx.fillStyle = 'rgba(15,23,42,0.75)';
        ctx.fillRect(x, y, 9, 10);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class TrackBuilder {
  constructor(level, qualityProfile) {
    this.level = level;
    this.env = ENVIRONMENTS[level.environment] || ENVIRONMENTS.modern_highway;
    this.quality = qualityProfile;
    this.rand = seededRandom(level.id * 9173 + 1337);

    this.group = new THREE.Group();
    this.skyDome = null;
    this.fuelPickups = [];
    this.fuelStations = [];
    this.nitroPads = [];
    this.obstacles = [];
    this.oilSlicks = [];
    this.trafficVehicles = [];
    this.animatedObjects = [];
  }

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
    return Math.atan2(-(p2.x - p1.x), -(p2.z - p1.z));
  }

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

        return { route: r, lateralOffset, width: r.width, blend, separated };
      }
    }
    return null;
  }

  getDriveCorridors(s, currentRelX) {
    const mainHalf = this.level.mainWidth * 0.5 - 0.85;
    const sideInfo = this.getSideRouteAt(s);

    if (!sideInfo) {
      return { minX: -mainHalf, maxX: mainHalf, onSideRoute: false, nearSideRoute: null };
    }

    const sideHalf = sideInfo.width * 0.5 - 0.7;
    const sideMin = sideInfo.lateralOffset - sideHalf;
    const sideMax = sideInfo.lateralOffset + sideHalf;

    if (!sideInfo.separated) {
      return {
        minX: Math.min(-mainHalf, sideMin),
        maxX: Math.max(mainHalf, sideMax),
        onSideRoute: Math.abs(currentRelX) > mainHalf * 0.85,
        nearSideRoute: sideInfo
      };
    }

    const distMain = Math.abs(currentRelX);
    const distSide = Math.abs(currentRelX - sideInfo.lateralOffset);
    if (distSide < distMain) {
      return { minX: sideMin, maxX: sideMax, onSideRoute: true, nearSideRoute: sideInfo };
    }
    return { minX: -mainHalf, maxX: mainHalf, onSideRoute: false, nearSideRoute: sideInfo };
  }

  build() {
    this.buildSkyAndGround();
    this.buildMainRoad();
    this.buildSideRoutes();
    this.buildGuardrails();
    this.buildEntities();
    this.buildEnvironmentProps();
    this.buildFinishGantry();
    return this.group;
  }

  buildSkyAndGround() {
    // Gradient Atmospheric Sky Dome
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(this.env.skyTop) },
        bottomColor: { value: new THREE.Color(this.env.skyHorizon) }
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), 0.55), 0.0)), 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(620, 24, 16), skyMat);
    this.group.add(this.skyDome);

    // Main terrain bed + coastal ocean shimmer
    const groundGeo = new THREE.PlaneGeometry(1800, this.level.length + 1400, 1, 1);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.env.groundColor),
      roughness: this.env.props === 'coastal_highway' ? 0.14 : 0.92,
      metalness: this.env.props === 'coastal_highway' ? 0.72 : 0.06
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -1.8, -this.level.length * 0.5);
    ground.receiveShadow = this.quality.shadows;
    this.group.add(ground);
  }

  buildRoadRibbon(sampleFn, halfWidthFn, colorHex, laneColor, dashed, curbA, curbB, isSide = false) {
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
      if (i > 0) vCoord += (p.s - points[i - 1].s) / 14;

      positions.push(p.x - hw, p.y, p.z, p.x + hw, p.y, p.z);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, vCoord, 1, vCoord);

      const cw = 0.68;
      const cColor = new THREE.Color(i % 2 === 0 ? curbA : curbB);
      curbPos.push(
        p.x - hw - cw, p.y + 0.04, p.z,
        p.x - hw, p.y + 0.04, p.z,
        p.x + hw, p.y + 0.04, p.z,
        p.x + hw + cw, p.y + 0.04, p.z
      );
      for (let k = 0; k < 4; k++) curbColors.push(cColor.r, cColor.g, cColor.b);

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

    const { tex, roughnessMap } = createRoadTexture(colorHex, laneColor, dashed, this.env.rain || this.env.night);
    const roadMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughnessMap,
      roughness: this.env.rain ? 0.25 : (this.env.night ? 0.42 : 0.72),
      metalness: this.env.rain ? 0.58 : (this.env.night ? 0.32 : 0.14)
    });

    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = this.quality.shadows;
    if (isSide) roadMesh.position.y = 0.02;
    this.group.add(roadMesh);

    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
    curbGeo.setAttribute('color', new THREE.Float32BufferAttribute(curbColors, 3));
    curbGeo.setIndex(curbIdx);
    curbGeo.computeVertexNormals();
    const curbMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.4,
      emissive: this.env.night ? new THREE.Color(curbA) : new THREE.Color(0x000000),
      emissiveIntensity: this.env.night ? 0.45 : 0
    });
    this.group.add(new THREE.Mesh(curbGeo, curbMat));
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
            pts.push({ s, x: c.x + (info ? info.lateralOffset : 0), y: c.y + 0.02, z: c.z });
          }
          const cEnd = this.getCenterAt(r.endS);
          const infoEnd = this.getSideRouteAt(r.endS);
          pts.push({ s: r.endS, x: cEnd.x + (infoEnd ? infoEnd.lateralOffset : 0), y: cEnd.y + 0.02, z: cEnd.z });
          return pts;
        },
        () => r.width * 0.5,
        this.env.sideRoadColor,
        '#f59e0b',
        false,
        '#10b981',
        '#f59e0b',
        true
      );
      this.buildRouteSignpost(r.startS + 15, r.side);
    }
  }

  /**
   * Builds continuous metallic W-beam highway guardrails & support posts.
   */
  buildGuardrails() {
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.78,
      roughness: 0.35
    });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.5 });
    const postGeo = new THREE.BoxGeometry(0.14, 0.9, 0.14);

    const buildRailSide = (side) => {
      const pts = [];
      for (let s = 0; s <= this.level.length; s += 16) {
        const info = this.getSideRouteAt(s);
        // Leave gap on the fork opening so player smoothly enters/exits side routes
        if (info && info.route.side === side && !info.separated) {
          if (pts.length > 1) {
            const curve = new THREE.CatmullRomCurve3(pts);
            this.group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 2, 0.12, 6, false), railMat));
          }
          pts.length = 0;
          continue;
        }
        const c = this.getCenterAt(s);
        const edgeX = info && info.route.side === side && info.separated
          ? c.x + info.lateralOffset + side * (info.width * 0.5 + 0.75)
          : c.x + side * (this.level.mainWidth * 0.5 + 0.75);
        pts.push(new THREE.Vector3(edgeX, c.y + 0.68, c.z));

        if (s % 32 === 0) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(edgeX, c.y + 0.42, c.z);
          this.group.add(post);
        }
      }
      if (pts.length > 1) {
        const curve = new THREE.CatmullRomCurve3(pts);
        this.group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 2, 0.12, 6, false), railMat));
      }
    };

    buildRailSide(-1);
    buildRailSide(1);
  }

  buildRouteSignpost(s, side) {
    const c = this.getCenterAt(s);
    const mainHalf = this.level.mainWidth * 0.5;
    const signGroup = new THREE.Group();
    signGroup.position.set(c.x + side * (mainHalf + 1.4), c.y, c.z);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 5.4, 10),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75 })
    );
    pole.position.y = 2.7;
    signGroup.add(pole);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 1.35, 0.24),
      new THREE.MeshStandardMaterial({
        color: 0x064e3b,
        emissive: 0x10b981,
        emissiveIntensity: 1.8
      })
    );
    board.position.set(-side * 0.85, 4.9, 0);
    signGroup.add(board);

    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.46, 0.95, 4),
      new THREE.MeshBasicMaterial({ color: 0x34d399 })
    );
    arrow.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    arrow.position.set(-side * 0.85, 4.9, 0.18);
    signGroup.add(arrow);
    this.group.add(signGroup);
  }

  buildEntities() {
    const fuelGeo = new THREE.CylinderGeometry(0.54, 0.54, 1.2, 16);
    const fuelMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.9,
      metalness: 0.5,
      roughness: 0.2
    });
    const fuelRingGeo = new THREE.TorusGeometry(0.92, 0.065, 8, 28);
    const fuelRingMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });

    const nitroGeo = new THREE.BoxGeometry(2.3, 0.12, 4.4);
    const nitroMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.88 });

    const barrierGeo = new THREE.BoxGeometry(2.35, 1.05, 0.95);
    const barrierMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.25 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });

    const oilGeo = new THREE.CircleGeometry(2.0, 20);
    oilGeo.rotateX(-Math.PI / 2);
    const oilMat = new THREE.MeshPhysicalMaterial({ color: 0x09090b, roughness: 0.04, metalness: 0.9, clearcoat: 1.0 });

    const spawnFuel = (s, relX, value = 22) => {
      const c = this.getCenterAt(s);
      const grp = new THREE.Group();
      const drum = new THREE.Mesh(fuelGeo, fuelMat);
      drum.position.y = 0.88;
      const ring = new THREE.Mesh(fuelRingGeo, fuelRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.26;
      grp.add(drum, ring);
      grp.position.set(c.x + relX, c.y, c.z);
      this.group.add(grp);
      this.fuelPickups.push({ s, relX, mesh: grp, value, collected: false, radius: 1.9 });
      this.animatedObjects.push({ mesh: drum, type: 'spin' });
    };

    const spawnNitroPad = (s, relX) => {
      const c = this.getCenterAt(s);
      const pad = new THREE.Mesh(nitroGeo, nitroMat);
      pad.position.set(c.x + relX, c.y + 0.06, c.z);
      pad.rotation.y = this.getTangentYawAt(s);
      this.group.add(pad);
      this.nitroPads.push({ s, relX, mesh: pad, triggered: false, radius: 2.35 });
    };

    const spawnObstacle = (s, relX) => {
      const c = this.getCenterAt(s);
      const grp = new THREE.Group();
      const box = new THREE.Mesh(barrierGeo, barrierMat);
      box.position.y = 0.52;
      box.castShadow = this.quality.shadows;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.24, 0.98), stripeMat);
      cap.position.y = 0.76;
      grp.add(box, cap);
      grp.position.set(c.x + relX, c.y, c.z);
      grp.rotation.y = this.getTangentYawAt(s);
      this.group.add(grp);
      this.obstacles.push({ s, relX, mesh: grp, halfW: 1.25, halfL: 0.7, hitCooldown: 0 });
    };

    const mainFuelCount = Math.max(2, Math.floor(this.level.length / 850));
    for (let i = 0; i < mainFuelCount; i++) {
      const s = 320 + ((this.level.length - 500) * (i + 0.5)) / mainFuelCount;
      const lane = (this.rand() - 0.5) * (this.level.mainWidth * 0.55);
      spawnFuel(s, lane, 14);
    }

    const mainNitroCount = 4 + Math.floor(this.level.id / 3);
    for (let i = 0; i < mainNitroCount; i++) {
      const s = 260 + ((this.level.length - 450) * (i + 0.3)) / mainNitroCount;
      const lane = (this.rand() - 0.5) * (this.level.mainWidth * 0.6);
      spawnNitroPad(s, lane);
    }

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
          new THREE.BoxGeometry(r.width + 1.4, 0.38, 9.5),
          new THREE.MeshStandardMaterial({ color: 0x065f46, emissive: 0x10b981, emissiveIntensity: 1.0 })
        );
        canopy.position.y = 4.5;
        station.add(canopy);

        const pillarGeo = new THREE.BoxGeometry(0.45, 4.5, 0.45);
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65 });
        [[-r.width * 0.46, -3.5], [r.width * 0.46, -3.5], [-r.width * 0.46, 3.5], [r.width * 0.46, 3.5]].forEach(([px, pz]) => {
          const p = new THREE.Mesh(pillarGeo, pillarMat);
          p.position.set(px, 2.25, pz);
          station.add(p);
        });

        const padZone = new THREE.Mesh(
          new THREE.PlaneGeometry(r.width * 0.85, 8.5),
          new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.42 })
        );
        padZone.rotation.x = -Math.PI / 2;
        padZone.position.y = 0.05;
        station.add(padZone);

        station.position.set(c.x + relX, c.y, c.z);
        this.group.add(station);
        this.fuelStations.push({ s: sMid, relX, radius: 4.6, used: false });
      }
    }

    for (let i = 0; i < this.level.obstacleCount; i++) {
      const s = 280 + ((this.level.length - 440) * (i + this.rand() * 0.6)) / this.level.obstacleCount;
      const lane = (this.rand() - 0.5) * (this.level.mainWidth * 0.7);
      spawnObstacle(s, lane);
    }

    for (let i = 0; i < (this.level.oilSlickCount || 0); i++) {
      const s = 300 + ((this.level.length - 480) * (i + 0.5)) / this.level.oilSlickCount;
      const lane = (this.rand() - 0.5) * (this.level.mainWidth * 0.65);
      const c = this.getCenterAt(s);
      const oil = new THREE.Mesh(oilGeo, oilMat);
      oil.position.set(c.x + lane, c.y + 0.04, c.z);
      this.group.add(oil);
      this.oilSlicks.push({ s, relX: lane, radius: 2.15 });
    }

    // Real GLB AI Traffic Vehicles
    const trafficColors = ['#94a3b8', '#38bdf8', '#facc15', '#fb7185', '#a855f7', '#e2e8f0'];
    for (let i = 0; i < this.level.trafficDensity; i++) {
      const s = 260 + ((this.level.length - 420) * i) / Math.max(1, this.level.trafficDensity);
      const laneSide = i % 2 === 0 ? -1 : 1;
      const relX = laneSide * (this.level.mainWidth * 0.24 + this.rand() * 1.1);
      const color = trafficColors[i % trafficColors.length];
      const modelUrl = TRAFFIC_MODELS[i % TRAFFIC_MODELS.length];
      const car = CarFactory.createFromGLB({ modelUrl, design: { length: 4.4, width: 1.9 } }, {
        forTraffic: true,
        paintHex: color,
        includeLightCones: false
      });
      car.setHeadlights(this.env.night || this.env.rain);
      const c = this.getCenterAt(s);
      car.root.position.set(c.x + relX, c.y, c.z);
      this.group.add(car.root);
      this.trafficVehicles.push({
        mesh: car.root,
        wheels: car.wheels,
        s,
        relX,
        speed: 19 + this.rand() * 17,
        halfW: 1.05,
        halfL: 2.25,
        hitCooldown: 0
      });
    }
  }

  buildEnvironmentProps() {
    const propsType = this.env.props;
    const step = Math.round(32 / this.quality.propDensity);
    const L = this.level.length;

    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
    const lightBulbMat = new THREE.MeshBasicMaterial({ color: this.env.night ? 0x38bdf8 : 0xfef08a });
    const neonMats = [
      new THREE.MeshBasicMaterial({ color: 0x00f0ff }),
      new THREE.MeshBasicMaterial({ color: 0xe11d48 }),
      new THREE.MeshBasicMaterial({ color: 0xa855f7 })
    ];
    const windowTex = createBuildingWindowTexture(this.env.curbA, this.env.night);
    const bldgMat = new THREE.MeshStandardMaterial({
      map: windowTex,
      roughness: 0.45,
      metalness: 0.4,
      emissive: this.env.night ? new THREE.Color(0x1e293b) : new THREE.Color(0x000000),
      emissiveMap: windowTex,
      emissiveIntensity: this.env.night ? 1.1 : 0
    });

    for (let s = 40; s < L + 40; s += step) {
      const c = this.getCenterAt(Math.min(L, s));
      const yaw = this.getTangentYawAt(Math.min(L, s));
      const sideMargin = this.level.mainWidth * 0.5 + 12;

      // Overhead Highway Gantries every ~220m
      if (s % 220 < step && propsType !== 'tunnel_racing') {
        const gw = this.level.mainWidth + 5;
        const archGrp = new THREE.Group();
        archGrp.position.set(c.x, c.y, c.z);
        archGrp.rotation.y = yaw;
        const pL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 0.45), darkMetal);
        pL.position.set(-gw * 0.5, 3.6, 0);
        const pR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 0.45), darkMetal);
        pR.position.set(gw * 0.5, 3.6, 0);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.6, 0.65, 0.55), darkMetal);
        cross.position.set(0, 7.0, 0);
        const neonBar = new THREE.Mesh(new THREE.BoxGeometry(gw * 0.85, 0.14, 0.62), neonMats[s % neonMats.length]);
        neonBar.position.set(0, 6.75, 0);
        archGrp.add(pL, pR, cross, neonBar);
        this.group.add(archGrp);
      }

      // Elevated Bridge / Viaduct Support Piers when road climbs
      if (c.y > 2.2) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(this.level.mainWidth * 0.72, c.y + 2, 1.4), darkMetal);
        pier.position.set(c.x, (c.y - 2) * 0.5, c.z);
        pier.rotation.y = yaw;
        this.group.add(pier);
      }

      // Curved Streetlights
      if (['neon_city', 'night_circuit', 'rainy_city', 'modern_highway', 'coastal_highway'].includes(propsType)) {
        [-1, 1].forEach(side => {
          const info = this.getSideRouteAt(s);
          if (info && info.route.side === side) return;
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 6.6, 8), darkMetal);
          pole.position.set(c.x + side * (this.level.mainWidth * 0.5 + 1.5), c.y + 3.3, c.z);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.12), darkMetal);
          arm.position.set(c.x + side * (this.level.mainWidth * 0.5 + 0.75), c.y + 6.5, c.z);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.32), lightBulbMat);
          lamp.position.set(c.x + side * (this.level.mainWidth * 0.5 + 0.2), c.y + 6.42, c.z);
          this.group.add(pole, arm, lamp);
        });
      }

      if (propsType === 'tunnel_racing') {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(21, 1.8, 10, 22, Math.PI), darkMetal);
        arch.position.set(c.x, c.y, c.z);
        arch.rotation.y = yaw;
        this.group.add(arch);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 0.9), neonMats[s % neonMats.length]);
        strip.position.set(c.x, c.y + 18.8, c.z);
        this.group.add(strip);
        continue;
      }

      [-1, 1].forEach(side => {
        const info = this.getSideRouteAt(s);
        const extraDist = info && info.route.side === side ? 24 : 0;
        const xPos = c.x + side * (sideMargin + extraDist + this.rand() * 14);

        if (propsType === 'neon_city' || propsType === 'rainy_city' || propsType === 'night_circuit') {
          const h = 24 + this.rand() * 46;
          const w = 10 + this.rand() * 11;
          const lobby = new THREE.Mesh(new THREE.BoxGeometry(w * 1.08, 4.5, w * 1.08), darkMetal);
          lobby.position.set(xPos, c.y + 0.2, c.z);
          const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), bldgMat);
          bldg.position.set(xPos, c.y + h * 0.5 - 1, c.z);
          const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, 5.2, w * 0.68), darkMetal);
          crown.position.set(xPos, c.y + h + 1.2, c.z);
          const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 6.5, 6), darkMetal);
          spire.position.set(xPos, c.y + h + 6.5, c.z);
          const neonStrip = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.28, 0.58, w + 0.28),
            neonMats[Math.floor(this.rand() * neonMats.length)]
          );
          neonStrip.position.set(xPos, c.y + h * 0.84, c.z);
          this.group.add(lobby, bldg, crown, spire, neonStrip);
        } else if (propsType === 'desert_highway') {
          const h = 12 + this.rand() * 26;
          const mesa = new THREE.Mesh(
            new THREE.CylinderGeometry(3.5 + this.rand() * 5, 8 + this.rand() * 8, h, 8),
            new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.92 })
          );
          mesa.position.set(xPos + side * 7, c.y + h * 0.5 - 2, c.z);
          this.group.add(mesa);
        } else if (propsType === 'mountain_roads' || propsType === 'extreme_mountain') {
          const h = 22 + this.rand() * 38;
          const peak = new THREE.Mesh(
            new THREE.ConeGeometry(10 + this.rand() * 9, h, 7),
            new THREE.MeshStandardMaterial({
              color: propsType === 'extreme_mountain' ? 0x1e293b : 0x475569,
              roughness: 0.88
            })
          );
          peak.position.set(xPos + side * 9, c.y + h * 0.5 - 3, c.z);
          this.group.add(peak);
        } else if (propsType === 'industrial_zone') {
          const h = 14 + this.rand() * 20;
          const silo = new THREE.Mesh(
            new THREE.CylinderGeometry(3.6, 3.6, h, 14),
            new THREE.MeshStandardMaterial({ color: 0x52525b, metalness: 0.65, roughness: 0.45 })
          );
          silo.position.set(xPos, c.y + h * 0.5 - 2, c.z);
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), neonMats[1]);
          beacon.position.set(xPos, c.y + h - 1.5, c.z);
          this.group.add(silo, beacon);
        } else {
          // Layered Conifer / Coastal Palms
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.45, 5.8, 8),
            new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
          );
          trunk.position.set(xPos, c.y + 2.6, c.z);
          const crown1 = new THREE.Mesh(
            new THREE.ConeGeometry(2.8, 4.4, 8),
            new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 })
          );
          crown1.position.set(xPos, c.y + 5.6, c.z);
          const crown2 = new THREE.Mesh(
            new THREE.ConeGeometry(2.1, 3.6, 8),
            new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.82 })
          );
          crown2.position.set(xPos, c.y + 7.4, c.z);
          this.group.add(trunk, crown1, crown2);
        }
      });
    }
  }

  buildFinishGantry() {
    const L = this.level.length;
    const c = this.getCenterAt(L);
    const gantry = new THREE.Group();
    gantry.position.set(c.x, c.y, c.z);

    const w = this.level.mainWidth + 3.5;
    const pillarGeo = new THREE.BoxGeometry(0.85, 8.8, 0.85);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.65 });
    const leftP = new THREE.Mesh(pillarGeo, pillarMat);
    leftP.position.set(-w * 0.5, 4.4, 0);
    const rightP = new THREE.Mesh(pillarGeo, pillarMat);
    rightP.position.set(w * 0.5, 4.4, 0);

    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1, 2.2, 0.75),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0xe11d48, emissiveIntensity: 1.4 })
    );
    banner.position.set(0, 8.0, 0);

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
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(this.level.mainWidth, 4.2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(checkCanvas) })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.06;

    gantry.add(leftP, rightP, banner, line);
    this.group.add(gantry);
  }

  update(dt, playerWorldPos) {
    if (this.skyDome && playerWorldPos) {
      this.skyDome.position.set(playerWorldPos.x, playerWorldPos.y, playerWorldPos.z);
    }

    for (const item of this.animatedObjects) {
      if (item.type === 'spin' && item.mesh.visible) {
        item.mesh.rotation.y += dt * 2.8;
        item.mesh.position.y = 0.9 + Math.sin(performance.now() * 0.0045) * 0.16;
      }
    }

    for (const tv of this.trafficVehicles) {
      tv.s += tv.speed * dt;
      if (tv.s > this.level.length - 40) tv.s = 120;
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
