import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CARS } from '../config/cars.js';
import { CarFactory } from './CarFactory.js';
import { PostEffects } from './PostEffects.js';
import { audioEngine } from './AudioEngine.js';

/**
 * 11-Scene AAA Opening Cinematic using the actual loaded .glb Flagship Hypercar:
 *   Scene 1: Black screen & deep engine idle sound + embers
 *   Scene 2: Dark cinematic garage with supercar silhouette
 *   Scene 3: Headlights slowly switch ON & illuminate wet floor
 *   Scene 4: Camera sweeps across front grille, bonnet, alloy wheels & side profile
 *   Scene 5: Rear exhaust pipes & carbon diffuser reveal
 *   Scene 6: Engine revs powerfully
 *   Scene 7: Tyres spin, smoke rises & car launches
 *   Scene 8: Car rockets past camera with motion blur, sparks & nitro flames
 *   Scene 9: FUEL RUSH / EXTREME ROUTES metallic reveal
 *   Scene 10: CREATED BY ARVIND ORIGINALS production reveal
 *   Scene 11: Smooth transition into Main Menu
 */
export class IntroCinematic {
  constructor({ canvas, overlayEl, qualityProfile, onComplete }) {
    this.canvas = canvas;
    this.overlay = overlayEl;
    this.quality = qualityProfile;
    this.onComplete = onComplete;
    this.stopped = false;
    this.elapsed = 0;

    this.flags = { lights: false, rev: false, launch: false, boom: false };
    this.smokeParticles = [];
    this.sparkParticles = [];

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: qualityProfile.antialias,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(qualityProfile.pixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020307);
    this.scene.fog = new THREE.FogExp2(0x020307, 0.038);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 180);
    this.postFx = new PostEffects(this.renderer, this.scene, this.camera, qualityProfile, 0.65);

    this.buildScene();
    this.resize();
  }

  buildScene() {
    // Dark wet asphalt garage floor (rich dark charcoal so lighting & rim reflections stay dramatic)
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 280),
      new THREE.MeshStandardMaterial({
        color: 0x05070c,
        metalness: 0.22,
        roughness: 0.46
      })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.z = -75;
    this.scene.add(road);

    // Garage neon lane rails & structural pillars
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x00d4ff });
    const redMat = new THREE.MeshBasicMaterial({ color: 0xe11d48 });
    const colMat = new THREE.MeshStandardMaterial({ color: 0x0f1522, metalness: 0.7, roughness: 0.35 });
    [-4.8, 4.8].forEach((lx, idx) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 280), idx === 0 ? cyanMat : redMat);
      strip.position.set(lx, 0.02, -75);
      this.scene.add(strip);
    });
    for (let z = -120; z <= 10; z += 14) {
      [-7.5, 7.5].forEach(px => {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 7.2, 0.7), colMat);
        col.position.set(px, 3.6, z);
        this.scene.add(col);
      });
    }

    this.keyLight = new THREE.SpotLight(0xffffff, 0, 35, Math.PI / 4, 0.5, 1.4);
    this.keyLight.position.set(4.5, 6.2, 4.5);
    this.scene.add(this.keyLight);

    this.rimCyan = new THREE.PointLight(0x00d4ff, 0, 18);
    this.rimCyan.position.set(-4.8, 2.2, -2.5);
    this.scene.add(this.rimCyan);

    this.rimRed = new THREE.PointLight(0xe11d48, 0, 18);
    this.rimRed.position.set(4.8, 2.0, 2.5);
    this.scene.add(this.rimRed);

    const flagship = CARS[CARS.length - 1];
    this.car = CarFactory.createFromGLB(flagship, {
      paintHex: '#d90429',
      nitroPresetIndex: 0,
      includeLightCones: true,
      enableHeadlightSpot: true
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
      new THREE.PointsMaterial({ color: 0xff7b00, size: 0.085, transparent: true, opacity: 0.78 })
    );
    this.scene.add(this.embers);

    this.smokeGeo = new THREE.SphereGeometry(0.24, 6, 6);
    this.sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.35);
  }

  spawnSmoke(x, z) {
    if (this.smokeParticles.length > 48) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.36, depthWrite: false });
    const mesh = new THREE.Mesh(this.smokeGeo, mat);
    mesh.position.set(x, 0.22, z);
    this.scene.add(mesh);
    this.smokeParticles.push({ mesh, life: 0.75, maxLife: 0.75 });
  }

  spawnSpark(x, z) {
    if (this.sparkParticles.length > 32) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0xff9500, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(this.sparkGeo, mat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.8, 0.22 + Math.random() * 0.2, z);
    this.scene.add(mesh);
    this.sparkParticles.push({
      mesh,
      vx: (Math.random() - 0.5) * 7,
      vy: 1.5 + Math.random() * 4,
      vz: 6 + Math.random() * 6,
      life: 0.4,
      maxLife: 0.4
    });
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
        sp.mesh.material.opacity = (sp.life / sp.maxLife) * 0.36;
      }

      for (let i = this.sparkParticles.length - 1; i >= 0; i--) {
        const sp = this.sparkParticles[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          this.scene.remove(sp.mesh);
          sp.mesh.material.dispose();
          this.sparkParticles.splice(i, 1);
          continue;
        }
        sp.vy -= 12 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.material.opacity = sp.life / sp.maxLife;
      }

      // SCENE 1 (0.0 - 1.1s): Black screen + embers + deep idle rumble
      if (t < 1.1) {
        this.camera.position.set(2.9, 1.35, -5.8);
        this.camera.lookAt(0, 0.62, 0);
      }
      // SCENE 2 (1.1 - 2.3s): Dark cinematic garage silhouette reveal
      else if (t < 2.3) {
        const p = (t - 1.1) / 1.2;
        this.rimRed.intensity = p * 18;
        this.rimCyan.intensity = p * 14;
        this.keyLight.intensity = p * 8;
        this.camera.position.set(2.9 - p * 0.3, 1.25, -5.8);
        this.camera.lookAt(0, 0.62, 0);
      }
      // SCENE 3 (2.3 - 3.6s): Headlights slowly switch ON & illuminate floor
      else if (t < 3.6) {
        if (!this.flags.lights) {
          this.flags.lights = true;
          this.car.setHeadlights(true);
          audioEngine.playUiClick();
        }
        const p = (t - 2.3) / 1.3;
        this.keyLight.intensity = 8 + p * 44;
        this.rimCyan.intensity = 14 + p * 16;
        this.camera.position.set(2.6 - p * 1.6, 1.10, -5.4);
        this.camera.lookAt(0, 0.58, -0.5);
      }
      // SCENE 4 (3.6 - 6.3s): Camera sweeps front grille, bonnet, wheels & side profile
      else if (t < 6.3) {
        const p = (t - 3.6) / 2.7;
        this.keyLight.intensity = 62;
        const angle = -0.25 + p * 1.95;
        const dist = 4.4 - Math.sin(p * Math.PI) * 0.55;
        this.camera.position.set(Math.sin(angle) * dist, 0.92 + p * 0.3, -Math.cos(angle) * dist);
        this.camera.lookAt(0, 0.56, 0);
      }
      // SCENE 5 (6.3 - 7.9s): Rear exhaust & diffuser reveal
      else if (t < 7.9) {
        const p = (t - 6.3) / 1.6;
        this.camera.position.set(0.9 - p * 1.8, 0.62, 3.8);
        this.camera.lookAt(0, 0.45, 1.4);
      }
      // SCENE 6 (7.9 - 9.2s): Engine revs powerfully
      else if (t < 9.2) {
        if (!this.flags.rev) {
          this.flags.rev = true;
          audioEngine.playIntroRev();
        }
        this.car.chassisGroup.position.y = Math.sin(t * 58) * 0.008;
        this.camera.position.set(-1.3, 0.72, 3.9);
        this.camera.lookAt(0, 0.50, 0.8);
      }
      // SCENE 7 (9.2 - 10.6s): Tyres spin, smoke rises & car accelerates
      else if (t < 10.6) {
        const p = (t - 9.2) / 1.4;
        for (const w of this.car.wheels) w.rotation.x -= dt * 42;
        this.spawnSmoke(-0.88, 1.5);
        this.spawnSmoke(0.88, 1.5);
        this.car.root.position.z = -p * p * 4.5;
        this.camera.position.set(1.75, 0.95, -5.2);
        this.camera.lookAt(0, 0.58, this.car.root.position.z);
      }
      // SCENE 8 (10.6 - 12.6s): Car rockets past camera with motion blur, sparks & nitro flames
      else if (t < 12.6) {
        if (!this.flags.launch) {
          this.flags.launch = true;
          audioEngine.playNitroPad();
        }
        const p = (t - 10.6) / 2.0;
        this.car.setNitro(true, 1.5);
        this.car.root.position.z = -4.5 - Math.pow(p, 2.1) * 85;
        for (const w of this.car.wheels) w.rotation.x -= dt * 58;
        this.spawnSmoke(-0.85, this.car.root.position.z + 1.5);
        this.spawnSmoke(0.85, this.car.root.position.z + 1.5);
        if (Math.random() > 0.35) this.spawnSpark(0, this.car.root.position.z + 1.8);

        this.camera.fov = 44 + p * 34;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(1.85 - p * 0.55, 0.92, -5.6);
        this.camera.lookAt(0, 0.6, this.car.root.position.z);

        if (p > 0.70 && flashEl) {
          flashEl.style.opacity = String((p - 0.70) / 0.30);
        }
      }
      // SCENE 9 (12.6 - 14.6s): FUEL RUSH / EXTREME ROUTES title reveal
      else if (t < 14.6) {
        if (!this.flags.boom) {
          this.flags.boom = true;
          audioEngine.playExhaustPop(1.0);
        }
        if (flashEl) flashEl.style.opacity = String(Math.max(0, 1 - (t - 12.6) * 2.5));
        if (titleBlock) titleBlock.classList.add('visible');
      }
      // SCENE 10 (14.6 - 16.6s): CREATED BY ARVIND ORIGINALS
      else if (t < 16.6) {
        if (titleBlock) titleBlock.classList.remove('visible');
        if (prodBlock) prodBlock.classList.add('visible');
      }
      // SCENE 11 (16.6s+): Transition smoothly into Main Menu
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
    this.sparkGeo?.dispose();
    this.postFx?.dispose();
    this.envRT?.dispose();
    this.renderer?.dispose();
  }
}
