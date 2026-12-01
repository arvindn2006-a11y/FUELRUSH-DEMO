export class QualityManager {
  constructor() {
    this.detectedTier = this.detectDeviceTier();
    this.activeSetting = 'auto';
  }

  detectDeviceTier() {
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && window.innerWidth < 1024);
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    const dpr = window.devicePixelRatio || 1;

    if (isMobile) {
      if (cores >= 6 && mem >= 4 && dpr >= 2) return 'medium';
      return 'low';
    }
    if (cores >= 6 && mem >= 8) return 'high';
    if (cores >= 4) return 'medium';
    return 'low';
  }

  setSetting(setting) {
    this.activeSetting = setting || 'auto';
  }

  getEffectiveTier() {
    if (this.activeSetting && this.activeSetting !== 'auto') {
      return this.activeSetting;
    }
    return this.detectedTier;
  }

  getProfile() {
    const tier = this.getEffectiveTier();
    if (tier === 'high') {
      return {
        tier: 'high',
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        shadows: true,
        shadowMapSize: 2048,
        antialias: true,
        maxParticles: 240,
        rainCount: 450,
        drawDistance: 460,
        propDensity: 1.0,
        headlightShadow: false,
        envMapRes: 256,
        speedLines: true
      };
    }
    if (tier === 'medium') {
      return {
        tier: 'medium',
        pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
        shadows: true,
        shadowMapSize: 1024,
        antialias: true,
        maxParticles: 130,
        rainCount: 220,
        drawDistance: 360,
        propDensity: 0.72,
        headlightShadow: false,
        envMapRes: 128,
        speedLines: true
      };
    }
    return {
      tier: 'low',
      pixelRatio: Math.min(window.devicePixelRatio || 1, 1.15),
      shadows: false,
      shadowMapSize: 512,
      antialias: false,
      maxParticles: 70,
      rainCount: 110,
      drawDistance: 280,
      propDensity: 0.45,
      headlightShadow: false,
      envMapRes: 64,
      speedLines: false
    };
  }
}

export const qualityManager = new QualityManager();

