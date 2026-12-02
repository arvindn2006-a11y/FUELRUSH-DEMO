import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CarFactory } from './CarFactory.js';
import { PostEffects } from './PostEffects.js';
import { assetManager } from './AssetManager.js';

function createGarageFloorTextures() {
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = 512;
  diffCanvas.height = 512;
  const dctx = diffCanvas.getContext('2d');
  dctx.fillStyle = '#0a0d14';
  dctx.fillRect(0, 0, 512, 512);

  // Subtle concrete tile grid + expansion joints
  dctx.strokeStyle = 'rgba(255,255,255,0.04)';
  dctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    dctx.beginPath(); dctx.moveTo(i, 0); dctx.lineTo(i, 512); dctx.stroke();
    dctx.beginPath(); dctx.moveTo(0, i); dctx.lineTo(512, i); dctx.stroke();
  }
  for (let i = 0; i < 4500; i++) {
    const v = Math.random() > 0.5 ? 28 : 8;
    dctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.22)`;
    dctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Wet puddle roughness map (darker = glossier wet reflection, lighter = drier concrete)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rctx = roughCanvas.getContext('2d');
  rctx.fillStyle = '#555555';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) {
    const gx = Math.random() * 256;
    const gy = Math.random() * 256;
    const rad = 24 + Math.random() * 52;
    const grad = rctx.createRadialGradient(gx, gy, 2, gx, gy, rad);
    grad.addColorStop(0, '#141414');
    grad.addColorStop(1, 'rgba(85,85,85,0)');
    rctx.fillStyle = grad;
    rctx.beginPath(); rctx.arc(gx, gy, rad, 0, Math.PI * 2); rctx.fill();
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(10, 10);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 6);

  return { map, roughnessMap };
}

/**
 * Enclosed AAA Architectural Supercar Garage & Showroom.
 * Powers 'loading', 'menu', and 'garage' seamlessly with:
 * - Enclosed concrete/steel garage bay, ceiling trusses & glowing light-bays
 * - Wet puddle-mapped reflective concrete floor
 * - Volumetric spotlight cones, sweeping rim lights & soft shadows
 * - Ambient smoke wisps & particles
 */
export class ShowroomScene {
  constructor(canvas, qualityProfile) {
    this.canvas = canvas;
    this.qualityProfile = qualityProfile;
    this.mode = 'loading';
    this.active = false;
    this.rafId = null;
    this.carInstance = null;
    this.currentCarId = null;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: qualityProfile.antialias,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(qualityProfile.pixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.enabled = qualityProfile.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04070e);
    this.scene.fog = new THREE.FogExp2(0x04070e, 0.026);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);
    this.yaw = 0.72;
    this.targetYaw = 0.72;
    this.pitch = 0.18;
    this.targetPitch = 0.18;
    this.distance = 5.4;
    this.targetDistance = 5.4;
    this.autoRotate = true;

    this.postFx = new PostEffects(this.renderer, this.scene, this.camera, qualityProfile, 0.48);

    this.buildArchitecturalGarage();
    this.bindInput();
    this.resize();
  }

  buildArchitecturalGarage() {
    const { map, roughnessMap } = createGarageFloorTextures();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 42),
      new THREE.MeshPhysicalMaterial({
        map,
        roughnessMap,
        roughness: 0.55,
        metalness: 0.42,
        clearcoat: 0.75,
        clearcoatRoughness: 0.16
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x0b0f19, metalness: 0.35, roughness: 0.75 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x161d2c, metalness: 0.78, roughness: 0.35 });
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x00d4ff });
    const redMat = new THREE.MeshBasicMaterial({ color: 0xe11d48 });
    const orangeMat = new THREE.MeshBasicMaterial({ color: 0xff7b00 });
    const lightPanelMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe });

    // Enclosed 4-Wall Industrial Garage Shell + Ceiling
    const bayW = 26;
    const bayH = 8.4;
    const bayD = 26;
    const walls = [
      { pos: [0, bayH * 0.5, -bayD * 0.5], rot: [0, 0, 0] },
      { pos: [0, bayH * 0.5, bayD * 0.5], rot: [0, Math.PI, 0] },
      { pos: [-bayW * 0.5, bayH * 0.5, 0], rot: [0, Math.PI / 2, 0] },
      { pos: [bayW * 0.5, bayH * 0.5, 0], rot: [0, -Math.PI / 2, 0] }
    ];
    walls.forEach(({ pos, rot }) => {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(bayW, bayH), wallMat);
      w.position.set(...pos);
      w.rotation.set(...rot);
      this.scene.add(w);
    });

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(bayW, bayD), wallMat);
    ceiling.position.y = bayH;
    ceiling.rotation.x = Math.PI / 2;
    this.scene.add(ceiling);

    // Structural Steel Wall Columns, Horizontal Wainscot Rails & Neon Strips
    for (let i = -2; i <= 2; i++) {
      const offset = i * 5.2;
      // Back & front wall steel ribs + vertical neon accents
      [-bayD * 0.5 + 0.25, bayD * 0.5 - 0.25].forEach((wz, sideIdx) => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.5, bayH, 0.5), steelMat);
        rib.position.set(offset, bayH * 0.5, wz);
        this.scene.add(rib);
        if (i !== 0) {
          const neon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.8, 0.08), sideIdx === 0 ? cyanMat : redMat);
          neon.position.set(offset, 3.0, wz + (sideIdx === 0 ? 0.26 : -0.26));
          this.scene.add(neon);
        }
      });

      // Left & right wall steel ribs + overhead ceiling trusses
      [-bayW * 0.5 + 0.25, bayW * 0.5 - 0.25].forEach((wx, sideIdx) => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.5, bayH, 0.5), steelMat);
        rib.position.set(wx, bayH * 0.5, offset);
        this.scene.add(rib);
        if (i % 2 === 0) {
          const neon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.4, 0.08), sideIdx === 0 ? orangeMat : cyanMat);
          neon.position.set(wx + (sideIdx === 0 ? 0.26 : -0.26), 2.8, offset);
          this.scene.add(neon);
        }
      });

      // Overhead ceiling steel truss beam
      const truss = new THREE.Mesh(new THREE.BoxGeometry(bayW, 0.45, 0.45), steelMat);
      truss.position.set(0, bayH - 0.4, offset);
      this.scene.add(truss);
    }

    // Garage Equipment Props (Tool Cabinets & Tire Racks along back corners)
    [[-9.5, -11.4], [9.5, -11.4]].forEach(([cx, cz], idx) => {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.35, 0.9), idx === 0 ? redMat : steelMat);
      cab.position.set(cx, 0.68, cz);
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.08, 0.96), steelMat);
      top.position.set(cx, 1.38, cz);
      this.scene.add(cab, top);
    });

    // Recessed Overhead LED Light Bays
    for (let i = -2; i <= 2; i++) {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.06, 0.24), lightPanelMat);
      bay.position.set(0, 5.4, i * 1.75);
      this.scene.add(bay);
    }

    // Turntable Platform
    this.turntable = new THREE.Group();
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.35, 3.65, 0.12, 64),
      new THREE.MeshStandardMaterial({ color: 0x101522, metalness: 0.85, roughness: 0.24 })
    );
    plinth.position.y = 0.06;
    plinth.receiveShadow = true;
    this.turntable.add(plinth);

    const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(3.48, 0.032, 12, 72), cyanMat);
    ringOuter.rotation.x = Math.PI / 2;
    ringOuter.position.y = 0.125;
    this.turntable.add(ringOuter);
    this.scene.add(this.turntable);

    // Volumetric Spotlight Cones
    const volMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.045,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const volGeo = new THREE.ConeGeometry(3.2, 7.6, 24, 1, true);
    this.volConeA = new THREE.Mesh(volGeo, volMat);
    this.volConeA.position.set(3.2, 4.1, 2.2);
    this.volConeA.rotation.z = 0.36;
    this.scene.add(this.volConeA);

    this.volConeB = new THREE.Mesh(volGeo, volMat);
    this.volConeB.position.set(-3.2, 4.1, -2.2);
    this.volConeB.rotation.z = -0.36;
    this.scene.add(this.volConeB);

    // Floating Atmospheric Garage Dust & Smoke Wisps
    const pCount = 130;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 18;
      pPos[i * 3 + 1] = 0.2 + Math.random() * 5.0;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    this.particles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.06, transparent: true, opacity: 0.58 })
    );
    this.scene.add(this.particles);

    // Multi-Point Cinematic Garage Lighting
    this.scene.add(new THREE.HemisphereLight(0x93c5fd, 0x070a12, 0.85));

    this.spotA = new THREE.SpotLight(0xffffff, 115, 32, Math.PI / 4.4, 0.55, 1.35);
    this.spotA.position.set(4.5, 7.8, 5.2);
    this.spotA.castShadow = this.qualityProfile.shadows;
    this.spotA.shadow.mapSize.set(this.qualityProfile.tier === 'high' ? 2048 : 1024, this.qualityProfile.tier === 'high' ? 2048 : 1024);
    this.spotA.shadow.bias = -0.0004;
    this.scene.add(this.spotA);

    this.spotB = new THREE.SpotLight(0x00d4ff, 80, 28, Math.PI / 4.2, 0.6, 1.4);
    this.spotB.position.set(-5.0, 5.8, -4.5);
    this.scene.add(this.spotB);

    this.rimRed = new THREE.PointLight(0xe11d48, 30, 18);
    this.rimRed.position.set(4.8, 2.0, -3.5);
    this.scene.add(this.rimRed);
  }

  setMode(mode) {
    this.mode = mode;
    this.autoRotate = mode !== 'garage';
    if (mode === 'menu') {
      this.targetPitch = 0.16;
      this.targetDistance = 5.1;
    } else if (mode === 'loading') {
      this.targetPitch = 0.18;
      this.targetDistance = 5.6;
    } else {
      this.targetPitch = 0.21;
      this.targetDistance = 5.3;
    }
  }

  bindInput() {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let pinchStartDist = 0;

    const onDown = (x, y) => {
      if (this.mode !== 'garage') return;
      dragging = true;
      this.autoRotate = false;
      lastX = x;
      lastY = y;
    };
    const onMove = (x, y) => {
      if (!dragging || this.mode !== 'garage') return;
      const dx = x - lastX;
      const dy = y - lastY;
      lastX = x;
      lastY = y;
      this.targetYaw -= dx * 0.0085;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.006, 0.07, 0.68);
    };
    const onUp = () => { dragging = false; };

    this._handlers = {
      mousedown: e => onDown(e.clientX, e.clientY),
      mousemove: e => onMove(e.clientX, e.clientY),
      mouseup: onUp,
      wheel: e => {
        if (this.mode !== 'garage') return;
        e.preventDefault();
        this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + e.deltaY * 0.0038, 3.6, 8.6);
      },
      touchstart: e => {
        if (this.mode !== 'garage') return;
        if (e.touches.length === 1) onDown(e.touches[0].clientX, e.touches[0].clientY);
        else if (e.touches.length === 2) {
          dragging = false;
          pinchStartDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
        }
      },
      touchmove: e => {
        if (this.mode !== 'garage') return;
        if (e.touches.length === 1) onMove(e.touches[0].clientX, e.touches[0].clientY);
        else if (e.touches.length === 2) {
          const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          const delta = pinchStartDist - dist;
          pinchStartDist = dist;
          this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + delta * 0.015, 3.6, 8.6);
        }
      },
      touchend: onUp
    };

    this.canvas.addEventListener('mousedown', this._handlers.mousedown);
    window.addEventListener('mousemove', this._handlers.mousemove);
    window.addEventListener('mouseup', this._handlers.mouseup);
    this.canvas.addEventListener('wheel', this._handlers.wheel, { passive: false });
    this.canvas.addEventListener('touchstart', this._handlers.touchstart, { passive: true });
    this.canvas.addEventListener('touchmove', this._handlers.touchmove, { passive: true });
    window.addEventListener('touchend', this._handlers.touchend);
  }

  async showCar(carConfig) {
    this.currentCarId = carConfig.id;
    if (!assetManager.has(carConfig.modelUrl)) {
      await assetManager.loadGLB(carConfig.modelUrl);
    }
    if (this.currentCarId !== carConfig.id) return;

    if (this.carInstance) {
      this.turntable.remove(this.carInstance.root);
      this.carInstance = null;
    }

    this.carInstance = CarFactory.createFromGLB(carConfig, {
      paintHex: carConfig.paintHex,
      nitroPresetIndex: carConfig.nitroPresetIndex,
      includeLightCones: true,
      enableHeadlightSpot: true
    });
    this.carInstance.root.position.y = 0.12;
    this.carInstance.setHeadlights(false);
    this.carInstance.setNitro(true, 0.42);
    this.turntable.add(this.carInstance.root);

    setTimeout(() => {
      if (this.carInstance && this.currentCarId === carConfig.id) {
        this.carInstance.setHeadlights(true);
      }
    }, 160);
  }

  updateCustomization(paintHex, nitroPresetIndex) {
    if (!this.carInstance) return;
    if (paintHex) this.carInstance.updatePaint(paintHex);
    if (nitroPresetIndex !== undefined) this.carInstance.updateNitroPreset(nitroPresetIndex);
  }

  resize() {
    const w = Math.max(window.innerWidth, 300);
    const h = Math.max(window.innerHeight, 240);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.postFx.setSize(w, h);
  }

  start() {
    if (this.active) return;
    this.active = true;
    this.resize();
    let last = performance.now();
    const tick = (now) => {
      if (!this.active) return;
      const dt = Math.min((now - last) * 0.001, 0.05);
      last = now;
      const t = now * 0.001;

      if (this.autoRotate || this.mode !== 'garage') {
        this.targetYaw += dt * (this.mode === 'loading' ? 0.42 : 0.26);
      }

      this.spotA.position.x = Math.sin(t * 0.7) * 5.8;
      this.spotB.position.x = Math.cos(t * 0.55) * 5.4;
      this.particles.rotation.y += dt * 0.05;

      this.yaw = THREE.MathUtils.lerp(this.yaw, this.targetYaw, Math.min(1, dt * 7));
      this.pitch = THREE.MathUtils.lerp(this.pitch, this.targetPitch, Math.min(1, dt * 7));
      this.distance = THREE.MathUtils.lerp(this.distance, this.targetDistance, Math.min(1, dt * 7));

      if (this.carInstance) {
        this.carInstance.setNitro(true, this.mode === 'menu' ? 0.45 : 0.58);
      }

      const cx = Math.sin(this.yaw) * Math.cos(this.pitch) * this.distance;
      const cy = Math.sin(this.pitch) * this.distance + 0.70;
      const cz = Math.cos(this.yaw) * Math.cos(this.pitch) * this.distance;
      this.camera.position.set(cx, cy, cz);

      const lookX = (this.mode === 'menu' && window.innerWidth > 900) ? -0.95 : 0;
      this.camera.lookAt(lookX, 0.62, 0);

      this.postFx.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.active = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }

  dispose() {
    this.stop();
    this.canvas.removeEventListener('mousedown', this._handlers.mousedown);
    window.removeEventListener('mousemove', this._handlers.mousemove);
    window.removeEventListener('mouseup', this._handlers.mouseup);
    this.canvas.removeEventListener('wheel', this._handlers.wheel);
    this.canvas.removeEventListener('touchstart', this._handlers.touchstart);
    this.canvas.removeEventListener('touchmove', this._handlers.touchmove);
    window.removeEventListener('touchend', this._handlers.touchend);
    this.postFx.dispose();
    this.envRT?.dispose();
    this.renderer.dispose();
  }
}
