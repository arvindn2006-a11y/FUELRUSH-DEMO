import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CARS } from '../config/cars.js';
import { CarFactory } from './CarFactory.js';
import { PostEffects } from './PostEffects.js';
import { audioEngine } from './AudioEngine.js';

/**
 * 9-Scene AAA Opening Cinematic using the actual loaded .glb Flagship Hypercar:
 *  Scene 1: Black screen, embers & deep engine rumble
 *  Scene 2: Supercar silhouette emerges in darkness
 *  Scene 3: Headlights switch on dramatically
 *  Scene 4: Camera sweeps around sculpted bodywork, wheels & details
 *  Scene 5: Engine revs hard with tyre smoke buildup
 *  Scene 6: Car rockets past camera with nitro flames, smoke & motion blur
 *  Scene 7: FUEL RUSH / EXTREME ROUTES title reveal
 *  Scene 8: CREATED BY ARVIND ORIGINALS production reveal
 *  Scene 9: Smooth transition into Main Menu
 */
export class IntroCinematic {
  constructor({ canvas, overlayEl, qualityProfile, onComplete }) {
    this.canvas = canvas;
    this.overlay = overlayEl;
    this.quality = qualityProfile;
    this.onComplete = onComplete;
    this.stopped = false;
    this.elapsed = 0;
    this.lightsTurnedOn = false;
    this.revPlayed = false;
    this.launchPlayed = false;
    this.boomPlayed = false;
    this.smokeParticles = [];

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
    this.scene.fog = new THREE.FogExp2(0x020306, 0.042);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 160);
    this.postFx = new PostEffects(this.renderer, this.scene, this.camera, qualityProfile, 0.65);

    this.buildScene();
    this.resize();
  }

  buildScene() {
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 260),
      new THREE.MeshPhysicalMaterial({
        color: 0x070a12,
        metalness: 0.82,
        roughness: 0.15,
        clearcoat: 0.85
      })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.z = -70;
    this.scene.add(road);

    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe11d48 });
    [-4.5, 4.5].forEach(lx => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 260), lineMat);
      strip.position.set(lx, 0.02, -70);
      this.scene.add(strip);
    });

    this.keyLight = new THREE.SpotLight(0xffffff, 0, 35, Math.PI / 4, 0.5, 1.4);
    this.keyLight.position.set(4.5, 6.2, 4.5);
    this.scene.add(this.keyLight);

    this.rimCyan = new THREE.PointLight(0x00f0ff, 0, 18);
    this.rimCyan.position.set(-4.6, 2.2, -2.5);
    this.scene.add(this.rimCyan);

    this.rimRed = new THREE.PointLight(0xe11d48, 0, 18);
    this.rimRed.position.set(4.6, 2.0, 2.5);
    this.scene.add(this.rimRed);

    // Load actual Flagship Hypercar GLB
    const flagship = CARS[CARS.length - 1];
    this.car = CarFactory.createFromGLB(flagship, {
      paintHex: '#d90429',
      nitroPresetIndex: 0,
      includeLightCones: true,
      enableHeadlightSpot: false
    });
    this.car.setHeadlights(false);
    this.car.setNitro(false);
    this.scene.add(this.car.root);

    const emberCount = 150;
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
      new THREE.PointsMaterial({ color: 0xf97316, size: 0.085, transparent: true, opacity: 0.78 })
    );
    this.scene.add(this.embers);

    this.smokeGeo = new THREE.SphereGeometry(0.24, 6, 6);
  }

  spawnSmoke(x, z) {
    if (this.smokeParticles.length > 40) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.35, depthWrite: false });
    const mesh = new THREE.Mesh(this.smokeGeo, mat);
    mesh.position.set(x, 0.22, z);
    this.scene.add(mesh);
    this.smokeParticles.push({ mesh, life: 0.7, maxLife: 0.7 });
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.postFx.setSize(w, h);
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

      this.embers.rotation.y += dt * 0.08;

      for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
        const sp = this.smokeParticles[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          this.scene.remove(sp.mesh);
          sp.mesh.material.dispose();
          this.smokeParticles.splice(i, 1);
          continue;
        }
        sp.mesh.position.y += dt * 0.9;
        sp.mesh.scale.addScalar(dt * 2.2);
        sp.mesh.material.opacity = (sp.life / sp.maxLife) * 0.35;
      }

      // SCENE 1 (0.0 - 1.2s): Black screen, embers, engine rumble
      if (t < 1.2) {
        this.camera.position.set(2.8, 1.3, -5.8);
        this.camera.lookAt(0, 0.62, 0);
      }
      // SCENE 2 (1.2 - 2.4s): Supercar silhouette emerges in darkness
      else if (t < 2.4) {
        const p = (t - 1.2) / 1.2;
        this.rimRed.intensity = p * 16;
        this.rimCyan.intensity = p * 12;
        this.keyLight.intensity = p * 8;
        this.camera.position.set(2.8 - p * 0.4, 1.25, -5.8);
        this.camera.lookAt(0, 0.62, 0);
      }
      // SCENE 3 (2.4 - 3.6s): Headlights switch ON dramatically
      else if (t < 3.6) {
        if (!this.lightsTurnedOn) {
          this.lightsTurnedOn = true;
          this.car.setHeadlights(true);
          audioEngine.playUiClick();
        }
        const p = (t - 2.4) / 1.2;
        this.keyLight.intensity = 8 + p * 38;
        this.rimCyan.intensity = 12 + p * 18;
        this.camera.position.set(2.4 - p * 1.4, 1.15, -5.5);
        this.camera.lookAt(0, 0.62, 0);
      }
      // SCENE 4 (3.6 - 6.0s): Orbital camera sweeps around body, wheels & rear aero
      else if (t < 6.0) {
        const p = (t - 3.6) / 2.4;
        this.keyLight.intensity = 58;
        const angle = -0.35 + p * 2.2;
        const dist = 4.9 - Math.sin(p * Math.PI) * 0.5;
        this.camera.position.set(Math.sin(angle) * dist, 1.05 + p * 0.45, -Math.cos(angle) * dist);
        this.camera.lookAt(0, 0.58, 0);
      }
      // SCENE 5 (6.0 - 7.3s): Engine revs hard with tyre smoke
      else if (t < 7.3) {
        if (!this.revPlayed) {
          this.revPlayed = true;
          audioEngine.playIntroRev();
        }
        const p = (t - 6.0) / 1.3;
        this.car.chassisGroup.position.y = Math.sin(t * 55) * 0.008;
        this.spawnSmoke(-0.85, 1.5);
        this.spawnSmoke(0.85, 1.5);
        this.camera.position.set(1.7, 0.92, -5.2 - p * 0.4);
        this.camera.lookAt(0, 0.62, 0);
      }
      // SCENE 6 (7.3 - 9.2s): Car accelerates past camera with nitro flames & motion blur
      else if (t < 9.2) {
        if (!this.launchPlayed) {
          this.launchPlayed = true;
          audioEngine.playNitroPad();
        }
        const p = (t - 7.3) / 1.9;
        this.car.setNitro(true, 1.45);
        this.car.root.position.z = -Math.pow(p, 2.2) * 80;
        for (const w of this.car.wheels) w.rotation.x -= dt * 52;
        this.spawnSmoke(-0.8, this.car.root.position.z + 1.5);
        this.spawnSmoke(0.8, this.car.root.position.z + 1.5);

        this.camera.fov = 44 + p * 32;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(1.85 - p * 0.6, 0.9, -5.5);
        this.camera.lookAt(0, 0.6, this.car.root.position.z);

        if (p > 0.72 && flashEl) {
          flashEl.style.opacity = String((p - 0.72) / 0.28);
        }
      }
      // SCENE 7 (9.2 - 11.2s): FUEL RUSH / EXTREME ROUTES title reveal
      else if (t < 11.2) {
        if (!this.boomPlayed) {
          this.boomPlayed = true;
          audioEngine.playExhaustPop(1.0);
        }
        if (flashEl) flashEl.style.opacity = String(Math.max(0, 1 - (t - 9.2) * 2.5));
        if (titleBlock) titleBlock.classList.add('visible');
      }
      // SCENE 8 (11.2 - 13.2s): CREATED BY ARVIND ORIGINALS
      else if (t < 13.2) {
        if (titleBlock) titleBlock.classList.remove('visible');
        if (prodBlock) prodBlock.classList.add('visible');
      }
      // SCENE 9 (13.2s+): Transition to Main Menu
      else {
        this.finish();
        return;
      }

      this.postFx.render();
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
    this.smokeGeo?.dispose();
    this.postFx?.dispose();
    this.envRT?.dispose();
    this.renderer?.dispose();
  }
}
