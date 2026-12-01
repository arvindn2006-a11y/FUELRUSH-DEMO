import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CarFactory } from './CarFactory.js';
import { PostEffects } from './PostEffects.js';
import { assetManager } from './AssetManager.js';

/**
 * Premium 3D Supercar Showroom Garage:
 * - Sculpted GLB supercar centered on a reflective turntable
 * - Cinematic overhead light arches, rim lights & soft shadows
 * - UnrealBloomPass for headlights, brake taillights & neon accents
 * - Smooth 360 orbit camera + zoom + animated headlight greeting
 */
export class GarageScene {
  constructor(canvas, qualityProfile) {
    this.canvas = canvas;
    this.qualityProfile = qualityProfile;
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
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = qualityProfile.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050811);
    this.scene.fog = new THREE.FogExp2(0x050811, 0.028);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);
    this.yaw = 0.68;
    this.targetYaw = 0.68;
    this.pitch = 0.20;
    this.targetPitch = 0.20;
    this.distance = 5.4;
    this.targetDistance = 5.4;
    this.autoRotate = true;

    this.postFx = new PostEffects(this.renderer, this.scene, this.camera, qualityProfile, 0.45);

    this.buildShowroom();
    this.bindInput();
    this.resize();
  }

  buildShowroom() {
    // Glossy reflective dark showroom floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(32, 64),
      new THREE.MeshPhysicalMaterial({
        color: 0x090d16,
        metalness: 0.78,
        roughness: 0.16,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Showroom outer wall ribs for architectural depth
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.6, roughness: 0.4 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI * 2) / 16;
      const r = 13.5;
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.5, 0.8), ribMat);
      pillar.position.set(Math.cos(a) * r, 3.75, Math.sin(a) * r);
      pillar.rotation.y = -a;
      this.scene.add(pillar);

      if (i % 2 === 0) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 5.2, 0.1), glowMat);
        strip.position.set(Math.cos(a) * (r - 0.42), 3.1, Math.sin(a) * (r - 0.42));
        strip.rotation.y = -a;
        this.scene.add(strip);
      }
    }

    // Turntable platform
    this.turntable = new THREE.Group();
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.25, 3.55, 0.14, 64),
      new THREE.MeshStandardMaterial({
        color: 0x131926,
        metalness: 0.85,
        roughness: 0.22
      })
    );
    plinth.position.y = 0.07;
    plinth.receiveShadow = true;
    this.turntable.add(plinth);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.38, 0.032, 12, 72),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.14;
    this.turntable.add(ring);

    this.scene.add(this.turntable);

    // Overhead softbox light strips
    const archMat = new THREE.MeshBasicMaterial({ color: 0xe2f1ff });
    for (let i = -2; i <= 2; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.05, 0.18), archMat);
      strip.position.set(0, 4.7, i * 1.65);
      this.scene.add(strip);
    }

    // Cinematic Showroom Lighting
    const hemi = new THREE.HemisphereLight(0xa5d8ff, 0x0b1020, 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.SpotLight(0xffffff, 95, 28, Math.PI / 4.2, 0.5, 1.4);
    keyLight.position.set(4.8, 7.6, 5.2);
    keyLight.castShadow = this.qualityProfile.shadows;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const rimCyan = new THREE.PointLight(0x00f0ff, 26, 16);
    rimCyan.position.set(-4.8, 2.2, -3.6);
    this.scene.add(rimCyan);

    const rimCrimson = new THREE.PointLight(0xe11d48, 26, 16);
    rimCrimson.position.set(4.8, 2.0, -3.6);
    this.scene.add(rimCrimson);
  }

  bindInput() {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let pinchStartDist = 0;

    const onDown = (x, y) => {
      dragging = true;
      this.autoRotate = false;
      lastX = x;
      lastY = y;
    };
    const onMove = (x, y) => {
      if (!dragging) return;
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
        e.preventDefault();
        this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + e.deltaY * 0.0038, 3.6, 8.6);
      },
      touchstart: e => {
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
      includeLightCones: true
    });
    this.carInstance.root.position.y = 0.14;
    this.carInstance.setHeadlights(false);
    this.carInstance.setNitro(true, 0.55);
    this.turntable.add(this.carInstance.root);

    // Animated headlight greeting flash
    setTimeout(() => {
      if (this.carInstance && this.currentCarId === carConfig.id) {
        this.carInstance.setHeadlights(true);
      }
    }, 180);

    // Smooth camera angle reset on car change
    this.autoRotate = true;
  }

  updateCustomization(paintHex, nitroPresetIndex) {
    if (!this.carInstance) return;
    if (paintHex) this.carInstance.updatePaint(paintHex);
    if (nitroPresetIndex !== undefined) this.carInstance.updateNitroPreset(nitroPresetIndex);
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(rect?.width || window.innerWidth, 300);
    const h = Math.max(rect?.height || window.innerHeight, 240);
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

      if (this.autoRotate) {
        this.targetYaw += dt * 0.30;
      }
      this.yaw = THREE.MathUtils.lerp(this.yaw, this.targetYaw, Math.min(1, dt * 8));
      this.pitch = THREE.MathUtils.lerp(this.pitch, this.targetPitch, Math.min(1, dt * 8));
      this.distance = THREE.MathUtils.lerp(this.distance, this.targetDistance, Math.min(1, dt * 8));

      if (this.carInstance) {
        this.carInstance.setNitro(true, 0.58);
      }

      const cx = Math.sin(this.yaw) * Math.cos(this.pitch) * this.distance;
      const cy = Math.sin(this.pitch) * this.distance + 0.72;
      const cz = Math.cos(this.yaw) * Math.cos(this.pitch) * this.distance;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, 0.62, 0);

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
