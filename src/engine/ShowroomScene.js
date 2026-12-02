import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CarFactory } from './CarFactory.js';
import { PostEffects } from './PostEffects.js';
import { assetManager } from './AssetManager.js';

/**
 * Shared NFS Most Wanted / Asphalt 8 inspired Dark Wet-Asphalt Garage & Showroom.
 * Powers:
 *  - 'loading': Rotating hero supercar, sweeping spotlights, headlights illuminating wet floor, fog & embers
 *  - 'menu': Full-screen animated sweeping camera around the player's active supercar
 *  - 'garage': Interactive 360-degree drag/touch orbit + zoom + live paint/nitro customization
 */
export class ShowroomScene {
  constructor(canvas, qualityProfile) {
    this.canvas = canvas;
    this.qualityProfile = qualityProfile;
    this.mode = 'loading'; // 'loading' | 'menu' | 'garage'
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
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.shadowMap.enabled = qualityProfile.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04070f);
    this.scene.fog = new THREE.FogExp2(0x04070f, 0.032);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);
    this.yaw = 0.72;
    this.targetYaw = 0.72;
    this.pitch = 0.19;
    this.targetPitch = 0.19;
    this.distance = 5.4;
    this.targetDistance = 5.4;
    this.autoRotate = true;

    this.postFx = new PostEffects(this.renderer, this.scene, this.camera, qualityProfile, 0.50);

    this.buildEnvironment();
    this.bindInput();
    this.resize();
  }

  buildEnvironment() {
    // Wet glossy dark underground garage floor (controlled reflection, zero white glare)
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(36, 64),
      new THREE.MeshPhysicalMaterial({
        color: 0x06080f,
        metalness: 0.52,
        roughness: 0.28,
        clearcoat: 0.65,
        clearcoatRoughness: 0.18
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Underground architectural pillars & NFS-style electric blue / deep red neon light bars
    const colMat = new THREE.MeshStandardMaterial({ color: 0x101521, metalness: 0.7, roughness: 0.35 });
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x00d4ff });
    const redMat = new THREE.MeshBasicMaterial({ color: 0xe11d48 });
    const orangeMat = new THREE.MeshBasicMaterial({ color: 0xff7b00 });

    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI * 2) / 16;
      const r = 14.5;
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 8.2, 0.9), colMat);
      col.position.set(Math.cos(a) * r, 4.1, Math.sin(a) * r);
      col.rotation.y = -a;
      this.scene.add(col);

      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 5.4, 0.12),
        i % 3 === 0 ? redMat : (i % 3 === 1 ? cyanMat : orangeMat)
      );
      bar.position.set(Math.cos(a) * (r - 0.5), 3.1, Math.sin(a) * (r - 0.5));
      bar.rotation.y = -a;
      this.scene.add(bar);
    }

    // Turntable plinth
    this.turntable = new THREE.Group();
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.3, 3.65, 0.14, 64),
      new THREE.MeshStandardMaterial({ color: 0x111724, metalness: 0.88, roughness: 0.2 })
    );
    plinth.position.y = 0.07;
    plinth.receiveShadow = true;
    this.turntable.add(plinth);

    const ringOuter = new THREE.Mesh(
      new THREE.TorusGeometry(3.46, 0.032, 12, 72),
      cyanMat
    );
    ringOuter.rotation.x = Math.PI / 2;
    ringOuter.position.y = 0.145;
    this.turntable.add(ringOuter);
    this.ringMesh = ringOuter;

    this.scene.add(this.turntable);

    // Overhead studio softbox strips
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xe2f1ff });
    for (let i = -2; i <= 2; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.05, 0.18), stripMat);
      strip.position.set(0, 4.9, i * 1.7);
      this.scene.add(strip);
    }

    // Atmospheric floating dust/ember particles
    const pCount = 120;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 18;
      pPos[i * 3 + 1] = 0.3 + Math.random() * 4.5;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    this.particles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.065, transparent: true, opacity: 0.65 })
    );
    this.scene.add(this.particles);

    // Moving Sweeping Spotlights + Dramatic Rim Lighting
    this.scene.add(new THREE.HemisphereLight(0x93c5fd, 0x090d16, 0.85));

    this.spotA = new THREE.SpotLight(0xffffff, 110, 30, Math.PI / 4.5, 0.55, 1.35);
    this.spotA.position.set(4.5, 7.8, 5.2);
    this.spotA.castShadow = this.qualityProfile.shadows;
    this.spotA.shadow.mapSize.set(1024, 1024);
    this.spotA.shadow.bias = -0.0004;
    this.scene.add(this.spotA);

    this.spotB = new THREE.SpotLight(0x00d4ff, 75, 26, Math.PI / 4.2, 0.6, 1.4);
    this.spotB.position.set(-5.0, 5.5, -4.5);
    this.scene.add(this.spotB);

    this.rimRed = new THREE.PointLight(0xe11d48, 28, 18);
    this.rimRed.position.set(4.8, 2.0, -3.5);
    this.scene.add(this.rimRed);
  }

  setMode(mode) {
    this.mode = mode;
    this.autoRotate = mode !== 'garage';
    if (mode === 'menu') {
      // Frame car cleanly on the right-center so left racing menu has clear visual breathing room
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
        if (e.touches.length === 1) {
          onDown(e.touches[0].clientX, e.touches[0].clientY);
        } else if (e.touches.length === 2) {
          dragging = false;
          pinchStartDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
        }
      },
      touchmove: e => {
        if (this.mode !== 'garage') return;
        if (e.touches.length === 1) {
          onMove(e.touches[0].clientX, e.touches[0].clientY);
        } else if (e.touches.length === 2) {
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
    this.carInstance.root.position.y = 0.14;
    this.carInstance.setHeadlights(false);
    this.carInstance.setNitro(true, 0.45);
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

      // Sweep spotlights smoothly across car bodywork
      this.spotA.position.x = Math.sin(t * 0.7) * 5.8;
      this.spotB.position.x = Math.cos(t * 0.55) * 5.4;
      this.particles.rotation.y += dt * 0.05;

      this.yaw = THREE.MathUtils.lerp(this.yaw, this.targetYaw, Math.min(1, dt * 7));
      this.pitch = THREE.MathUtils.lerp(this.pitch, this.targetPitch, Math.min(1, dt * 7));
      this.distance = THREE.MathUtils.lerp(this.distance, this.targetDistance, Math.min(1, dt * 7));

      if (this.carInstance) {
        this.carInstance.setNitro(true, this.mode === 'menu' ? 0.45 : 0.60);
      }

      const cx = Math.sin(this.yaw) * Math.cos(this.pitch) * this.distance;
      const cy = Math.sin(this.pitch) * this.distance + 0.70;
      const cz = Math.cos(this.yaw) * Math.cos(this.pitch) * this.distance;
      this.camera.position.set(cx, cy, cz);

      // In Main Menu mode on desktop, offset lookAt slightly left so the car frames nicely to the right of the menu rail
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
