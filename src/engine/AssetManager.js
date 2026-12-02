import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CARS } from '../config/cars.js';

export const TRAFFIC_MODELS = [
  './models/traffic/traffic_sedan.glb',
  './models/traffic/traffic_suv.glb'
];

export const HERO_CONCEPT_URL = './models/external/CarConcept.glb';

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

  loadGLB(url, onByteProgress) {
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
        (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            onByteProgress?.(evt.loaded / evt.total);
          }
        },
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
   * 1. Loads Hero CarConcept.glb FIRST (with live byte progress!) so the 3D loading garage
   *    displays a real sculpted supercar immediately.
   * 2. Loads active player car + traffic GLBs.
   */
  async preloadEssential(selectedCarId, onProgress, onHeroReady) {
    const selectedCar = CARS.find(c => c.id === selectedCarId) || CARS[0];

    onProgress?.({ pct: 4, currentLabel: 'Loading Flagship Concept Supercar GLB...' });
    await this.loadGLB(HERO_CONCEPT_URL, (ratio) => {
      onProgress?.({
        pct: Math.round(4 + ratio * 46),
        currentLabel: `Streaming Concept Supercar (${Math.round(ratio * 100)}%)...`
      });
    });
    onHeroReady?.();

    const remainingUrls = Array.from(new Set([
      selectedCar.modelUrl,
      ...TRAFFIC_MODELS
    ])).filter(u => !this.cache.has(u));

    if (remainingUrls.length === 0) {
      onProgress?.({ pct: 100, currentLabel: 'All essential 3D assets ready!' });
      return;
    }

    let idx = 0;
    for (const url of remainingUrls) {
      const fileName = url.split('/').pop();
      onProgress?.({
        pct: Math.round(50 + (idx / remainingUrls.length) * 48),
        currentLabel: `Loading 3D Asset: ${fileName}...`
      });
      await this.loadGLB(url);
      idx += 1;
      onProgress?.({
        pct: Math.round(50 + (idx / remainingUrls.length) * 50),
        currentLabel: `Loaded ${fileName}`
      });
    }
  }

  preloadRemainingGarageCars() {
    const remaining = CARS.map(c => c.modelUrl).filter(u => !this.cache.has(u));
    let idx = 0;
    const step = () => {
      if (idx >= remaining.length) return;
      const url = remaining[idx++];
      this.loadGLB(url).catch(() => { }).finally(() => setTimeout(step, 140));
    };
    setTimeout(step, 350);
  }
}

export const assetManager = new AssetManager();
