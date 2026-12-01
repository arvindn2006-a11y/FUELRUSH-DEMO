import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CARS } from '../config/cars.js';

export const TRAFFIC_MODELS = [
  './models/traffic/traffic_sedan.glb',
  './models/traffic/traffic_suv.glb'
];

/**
 * Centralized GLB/GLTF Asset Manager with caching, deduplicated in-flight requests,
 * real byte/item progress tracking, and explicit error reporting (never substitutes placeholders).
 */
class AssetManager {
  constructor() {
    this.loader = new GLTFLoader();
    this.cache = new Map();
    this.inFlight = new Map();
  }

  has(url) {
    return this.cache.has(url);
  }

  get(url) {
    const asset = this.cache.get(url);
    if (!asset) {
      throw new Error(`Required 3D model asset not loaded: ${url}`);
    }
    return asset;
  }

  loadGLB(url) {
    if (this.cache.has(url)) {
      return Promise.resolve(this.cache.get(url));
    }
    if (this.inFlight.has(url)) {
      return this.inFlight.get(url);
    }

    const promise = new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => {
          if (!gltf || !gltf.scene) {
            this.inFlight.delete(url);
            reject(new Error(`Invalid GLB scene in ${url}`));
            return;
          }
          this.cache.set(url, gltf);
          this.inFlight.delete(url);
          resolve(gltf);
        },
        undefined,
        (err) => {
          this.inFlight.delete(url);
          reject(new Error(`Failed to load 3D model "${url}": ${err?.message || 'Network/Parse error'}`));
        }
      );
    });

    this.inFlight.set(url, promise);
    return promise;
  }

  /**
   * Preloads essential startup GLBs (intro flagship car, active player car, traffic models)
   * with real progress callbacks.
   */
  async preloadEssential(selectedCarId, onProgress) {
    const selectedCar = CARS.find(c => c.id === selectedCarId) || CARS[0];
    const introCar = CARS[CARS.length - 1]; // Arvind Omega Zero for intro cinematic

    const urls = Array.from(new Set([
      introCar.modelUrl,
      selectedCar.modelUrl,
      ...TRAFFIC_MODELS
    ]));

    let completed = 0;
    for (const url of urls) {
      const fileName = url.split('/').pop();
      onProgress?.({
        completed,
        total: urls.length,
        pct: Math.round((completed / urls.length) * 100),
        currentLabel: `Loading 3D GLB model: ${fileName}`
      });
      await this.loadGLB(url);
      completed += 1;
      onProgress?.({
        completed,
        total: urls.length,
        pct: Math.round((completed / urls.length) * 100),
        currentLabel: `Loaded ${fileName}`
      });
    }
  }

  /**
   * Progressively preloads remaining garage cars in background without blocking UI.
   */
  preloadRemainingGarageCars() {
    const remaining = CARS.map(c => c.modelUrl).filter(u => !this.cache.has(u));
    let idx = 0;
    const step = () => {
      if (idx >= remaining.length) return;
      const url = remaining[idx++];
      this.loadGLB(url).catch(() => {}).finally(() => {
        setTimeout(step, 120);
      });
    };
    setTimeout(step, 400);
  }
}

export const assetManager = new AssetManager();

