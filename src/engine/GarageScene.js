import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CarFactory } from './CarFactory.js';

/**
 * Interactive 3D Showroom Garage with 360 orbit, zoom, turntable rotation,
 * studio lighting, reflections, and live paint / nitro customization preview.
 */
export class GarageScene {
  constructor(canvas, qualityProfile) {
    this.canvas = canvas;
    this.qualityProfile = qualityProfile;
    this.active = false;
    this.rafId = null;
    this.carInstance = null;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: qualityProfile.antialias,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(qualityProfile.pixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = qualityProfile.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070910);
    this.scene.fog = new THREE.FogExp2(0x070910, 0.032);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
    this.yaw = 0.65;
    this.pitch = 0.22;
    this.distance = 6.2;
    this.autoRotate = true;

    this.buildShowroom();
    this.bindInput();
    this.resize();
  }

  buildShowroom() {
    // Reflective dark floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(28, 48),
      new THREE.MeshStandardMaterial({
        color: 0x0b0f18,
        metalness: 0.72,
        roughness: 0.22
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Turntable platform
    this.turntable = new THREE.Group();
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.45, 0.14, 48),
      new THREE.MeshStandardMaterial({
        color: 0x151b28,
        metalness: 0.8,
        roughness: 0.25
      })
    );
    plinth.position.y = 0.07;
    plinth.receiveShadow = true;
    this.turntable.add(plinth);

    // Glowing neon turntable ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.32, 0.035, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.14;
    this.turntable.add(ring);
    this.ringMesh = ring;

    this.scene.add(this.turntable);

    // Overhead light arch bars
    const archMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    for (let i = -2; i <= 2; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.06, 0.14), archMat);
      strip.position.set(0, 4.6, i * 1.9);
      this.scene.add(strip);
    }

    // Studio lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.9);
    this.scene.add(hemi);

    const keyLight = new THREE.SpotLight(0xffffff, 70, 25, Math.PI / 4, 0.45, 1.5);
    keyLight.position.set(4.5, 7.5, 5.5);
    keyLight.castShadow = this.qualityProfile.shadows;
    keyLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(keyLight);

    const rimLight1 = new THREE.PointLight(0x00f0ff, 22, 16);
    rimLight1.position.set(-4.5, 2.5, -3.5);
    this.scene.add(rimLight1);

    const rimLight2 = new THREE.PointLight(0xe11d48, 22, 16);
    rimLight2.position.set(4.5, 2.2, -3.5);
    this.scene.add(rimLight2);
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
      this.yaw -= dx * 0.008;
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.006, 0.08, 0.72);
    };
    const onUp = () => { dragging = false; };

    this._handlers = {
      mousedown: e => onDown(e.clientX, e.clientY),
      mousemove: e => onMove(e.clientX, e.clientY),
      mouseup: onUp,
      wheel: e => {
        e.preventDefault();
        this.distance = THREE.MathUtils.clamp(this.distance + e.deltaY * 0.004, 3.8, 9.2);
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
          this.distance = THREE.MathUtils.clamp(this.distance + delta * 0.015, 3.8, 9.2);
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

  showCar(carConfig) {
    if (this.carInstance) {
      this.turntable.remove(this.carInstance.root);
      this.carInstance = null;
    }
    this.carInstance = CarFactory.createCar(carConfig, {
      paintHex: carConfig.paintHex,
      nitroPresetIndex: carConfig.nitroPresetIndex,
      includeLightCones: false
    });
    this.carInstance.root.position.y = 0.14;
    this.carInstance.setHeadlights(true);
    this.carInstance.setNitro(true, 0.72);
    this.turntable.add(this.carInstance.root);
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
        this.yaw += dt * 0.34;
      }
      if (this.carInstance) {
        this.carInstance.setNitro(true, 0.68);
      }

      const cx = Math.sin(this.yaw) * Math.cos(this.pitch) * this.distance;
      const cy = Math.sin(this.pitch) * this.distance + 0.75;
      const cz = Math.cos(this.yaw) * Math.cos(this.pitch) * this.distance;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, 0.65, 0);

      this.renderer.render(this.scene, this.camera);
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
    this.envRT?.dispose();
    this.renderer.dispose();
  }
}

