import * as THREE from 'three';

/**
 * Pooled Three.js VFX manager: tyre smoke puffs, collision sparks,
 * persistent skid-mark ribbons, speed streaks, and storm rain particles.
 */
export class EffectsManager {
  constructor(scene, qualityProfile, hasRain = false) {
    this.scene = scene;
    this.quality = qualityProfile;
    this.particles = [];
    this.skidMarks = [];
    this.skidCursor = 0;
    this.maxSkids = Math.floor(qualityProfile.maxParticles * 0.9);

    this.smokeGeo = new THREE.SphereGeometry(0.28, 6, 6);
    this.sparkGeo = new THREE.BoxGeometry(0.09, 0.09, 0.35);
    this.skidGeo = new THREE.PlaneGeometry(0.32, 1.3);
    this.skidGeo.rotateX(-Math.PI / 2);

    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0x09090b,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });

    // Rain particle system
    this.rainPoints = null;
    if (hasRain) {
      const count = qualityProfile.rainCount;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 65;
        positions[i * 3 + 1] = Math.random() * 26;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 75;
      }
      const rainGeo = new THREE.BufferGeometry();
      rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const rainMat = new THREE.PointsMaterial({
        color: 0xbae6fd,
        size: 0.22,
        transparent: true,
        opacity: 0.65
      });
      this.rainPoints = new THREE.Points(rainGeo, rainMat);
      this.scene.add(this.rainPoints);
    }

    // Pre-allocate skid mark pool
    for (let i = 0; i < this.maxSkids; i++) {
      const m = new THREE.Mesh(this.skidGeo, this.skidMat);
      m.visible = false;
      this.scene.add(m);
      this.skidMarks.push(m);
    }
  }

  spawnSmoke(x, y, z, colorHex = 0xdbeafe) {
    if (this.particles.length >= this.quality.maxParticles) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(this.smokeGeo, mat);
    mesh.position.set(x, y + 0.15, z);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 0.8 + Math.random() * 1.2,
      vz: (Math.random() - 0.5) * 1.4,
      life: 0.55,
      maxLife: 0.55,
      grow: 2.2
    });
  }

  spawnSparks(x, y, z, count = 10) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.quality.maxParticles) break;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfbbf24 : 0xf97316,
        transparent: true,
        opacity: 1.0
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(x, y + 0.4, z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 14,
        vy: 3 + Math.random() * 7,
        vz: (Math.random() - 0.5) * 14,
        life: 0.42,
        maxLife: 0.42,
        grow: 0,
        gravity: 18
      });
    }
  }

  placeSkidMark(x, y, z, yaw) {
    if (this.skidMarks.length === 0) return;
    const m = this.skidMarks[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % this.skidMarks.length;
    m.position.set(x, y + 0.04, z);
    m.rotation.y = yaw;
    m.visible = true;
  }

  update(dt, playerWorldPos) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      if (p.gravity) p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.grow > 0) {
        p.mesh.scale.addScalar(p.grow * dt);
      }
      p.mesh.material.opacity = Math.max(0, (p.life / p.maxLife) * 0.55);
    }

    if (this.rainPoints && playerWorldPos) {
      this.rainPoints.position.set(playerWorldPos.x, playerWorldPos.y, playerWorldPos.z - 14);
      const posAttr = this.rainPoints.geometry.getAttribute('position');
      const arr = posAttr.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= 34 * dt;
        if (arr[i + 1] < -2) {
          arr[i + 1] = 24;
        }
      }
      posAttr.needsUpdate = true;
    }
  }

  dispose() {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this.particles = [];
    this.smokeGeo.dispose();
    this.sparkGeo.dispose();
    this.skidGeo.dispose();
    this.skidMat.dispose();
    if (this.rainPoints) {
      this.rainPoints.geometry.dispose();
      this.rainPoints.material.dispose();
    }
  }
}

