import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * Manages adaptive post-processing (UnrealBloomPass on High/Medium, direct render on Low).
 */
export class PostEffects {
  constructor(renderer, scene, camera, qualityProfile, bloomStrength = 0.55) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enabled = qualityProfile.tier !== 'low';
    this.composer = null;
    this.bloomPass = null;

    if (this.enabled) {
      const w = Math.max(renderer.domElement.clientWidth || window.innerWidth, 300);
      const h = Math.max(renderer.domElement.clientHeight || window.innerHeight, 200);
      this.composer = new EffectComposer(renderer);
      this.composer.setPixelRatio(qualityProfile.pixelRatio);
      this.composer.setSize(w, h);

      const renderPass = new RenderPass(scene, camera);
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        qualityProfile.tier === 'high' ? bloomStrength : bloomStrength * 0.72,
        0.42,
        0.82
      );
      const outputPass = new OutputPass();

      this.composer.addPass(renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(outputPass);
    }
  }

  setSize(w, h) {
    if (this.composer) {
      this.composer.setSize(w, h);
    }
  }

  render() {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.bloomPass?.dispose();
    this.composer?.dispose();
  }
}

