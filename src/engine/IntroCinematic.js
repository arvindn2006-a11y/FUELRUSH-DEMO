import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CARS } from '../config/cars.js';
import { CarFactory } from './CarFactory.js';
import { audioEngine } from './AudioEngine.js';

/**
 * Signature 6-Scene AAA Opening Cinematic:
 *   Scene 1: Darkness, embers, deep engine rumble
 *   Scene 2: Hypercar silhouette reveal, headlights flare on, slow camera orbit, tyre smoke
 *   Scene 3: Speed explosion — car launches past camera with blazing nitro flames & sparks
 *   Scene 4: FUEL RUSH / EXTREME ROUTES bold metallic title reveal
 *   Scene 5: CREATED BY ARVIND ORIGINALS production card
 *   Scene 6: Smooth transition into Main Menu
 */
export class IntroCinematic {
  constructor({ canvas, overlayEl, qualityProfile, onComplete }) {
    this.canvas = canvas;
    this.overlay = overlayEl;
    this.quality = qualityProfile;
    this.onComplete = onComplete;
    this.stopped = false;
    this.elapsed = 0;
    this.revPlayed = false;
    this.boomPlayed = false;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: qualityProfile.antialias,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(qualityProfile.pixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020306);
    this.scene.fog = new THREE.FogExp2(0x020306, 0.045);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 150);

    this.buildScene();
    this.resize();
  }

  buildScene() {
    // Dark glossy asphalt strip
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 240),
      new THREE.MeshStandardMaterial({
        color: 0x090b12,
        metalness: 0.78,
        roughness: 0.2
      })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.z = -60;
    this.scene.add(road);

    // Subtle glowing lane edge lines
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe11d48 });
    [-4.5, 4.5].forEach(lx => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 240), lineMat);
      strip.position.set(lx, 0.02, -60);
      this.scene.add(strip);
    });

    // Dramatic rim lighting
    this.keyLight = new THREE.SpotLight(0xffffff, 0, 35, Math.PI / 4, 0.5, 1.5);
    this.keyLight.position.set(4, 6, 4);
    this.scene.add(this.keyLight);

    this.rimCyan = new THREE.PointLight(0x00f0ff, 0, 18);
    this.rimCyan.position.set(-4.5, 2.2, -2);
    this.scene.add(this.rimCyan);

    this.rimRed = new THREE.PointLight(0xe11d48, 0, 18);
    this.rimRed.position.set(4.5, 2.0, 2);
    this.scene.add(this.rimRed);

    // Flagship Hypercar (Arvind Omega Zero)
    const flagship = CARS[CARS.length - 1];
    this.car = CarFactory.createCar(flagship, {
      paintHex: '#e11d48',
      nitroPresetIndex: 0,
      includeLightCones: true
    });
    this.car.setHeadlights(false);
    this.car.setNitro(false);
    this.scene.add(this.car.root);

    // Floating glowing embers
    const emberCount = 140;
    const pos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 1] = Math.random() * 5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 35;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.embers = new THREE.Points(
      emberGeo,
      new THREE.PointsMaterial({ color: 0xf97316, size: 0.09, transparent: true, opacity: 0.75 })
    );
    this.scene.add(this.embers);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    this.elapsed = 0;
    let last = performance.now();

    const titleBlock = this.overlay.querySelector('[data-intro-title]');
    const prodBlock = this.overlay.querySelector('[data-intro-prod]');
    const flashEl = this.overlay.querySelector('[data-intro-flash]');

    const tick = (now) => {
      if (this.stopped) return;
      const dt = Math.min((now - last) * 0.001, 0.05);
      last = now;
      this.elapsed += dt;
      const t = this.elapsed;

      // Embers drift upward
      this.embers.rotation.y += dt * 0.08;

      // SCENE 1 (0.0s - 1.6s): Darkness, embers, distant rumble
      if (t < 1.6) {
        const p = t / 1.6;
        this.keyLight.intensity = p * 10;
        this.rimRed.intensity = p * 8;
        this.camera.position.set(3.2, 1.35, -5.8);
        this.camera.lookAt(0, 0.65, 0);
      }
      // SCENE 2 (1.6s - 4.2s): Supercar silhouette reveal, headlights ON, orbital sweep
      else if (t < 4.2) {
        if (!this.revPlayed) {
          this.revPlayed = true;
          this.car.setHeadlights(true);
          audioEngine.playIntroRev();
        }
        const p = (t - 1.6) / 2.6;
        this.keyLight.intensity = 10 + p * 55;
        this.rimCyan.intensity = p * 26;
        this.rimRed.intensity = 14 + p * 18;
        const angle = -0.55 + p * 1.45;
        const dist = 5.4 - p * 0.8;
        this.camera.position.set(Math.sin(angle) * dist, 1.15 + p * 0.35, -Math.cos(angle) * dist);
        this.camera.lookAt(0, 0.62, 0);
      }
      // SCENE 3 (4.2s - 6.3s): Speed explosion — car rockets past the camera with nitro flames!
      else if (t < 6.3) {
        const p = (t - 4.2) / 2.1;
        this.car.setNitro(true, 1.4);
        const accelZ = -Math.pow(p, 2.3) * 75;
        this.car.root.position.z = accelZ;
        for (const w of this.car.wheels) {
          w.rotation.x -= dt * 48;
        }
        this.camera.fov = 46 + p * 28;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(1.65 - p * 0.5, 0.95, -5.5);
        this.camera.lookAt(this.car.root.position.x, 0.65, this.car.root.position.z);

        if (p > 0.72 && flashEl) {
          flashEl.style.opacity = String((p - 0.72) / 0.28);
        }
      }
      // SCENE 4 (6.3s - 8.4s): FUEL RUSH: EXTREME ROUTES Title Reveal
      else if (t < 8.4) {
        if (!this.boomPlayed) {
          this.boomPlayed = true;
          audioEngine.playNitroPad();
        }
        if (flashEl) flashEl.style.opacity = String(Math.max(0, 1 - (t - 6.3) * 2.5));
        if (titleBlock) titleBlock.classList.add('visible');
      }
      // SCENE 5 (8.4s - 10.6s): CREATED BY ARVIND ORIGINALS Production Card
      else if (t < 10.6) {
        if (titleBlock) titleBlock.classList.remove('visible');
        if (prodBlock) prodBlock.classList.add('visible');
      }
      // SCENE 6 (10.6s+): Transition smoothly to Main Menu
      else {
        this.finish();
        return;
      }

      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  finish() {
    if (this.stopped) return;
    this.stopped = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.onComplete?.();
  }

  dispose() {
    this.stopped = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.envRT?.dispose();
    this.renderer?.dispose();
  }
}

