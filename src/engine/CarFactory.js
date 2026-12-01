import * as THREE from 'three';
import { NITRO_PRESETS } from '../config/cars.js';
import { assetManager } from './AssetManager.js';

/**
 * Instantiates playable supercars and traffic vehicles directly from cached GLB scenes.
 * Zero primitive/box fallback: throws if the GLB asset is not loaded.
 */
export class CarFactory {
  static createFromGLB(carConfig, options = {}) {
    const {
      forTraffic = false,
      nitroPresetIndex = carConfig.nitroPresetIndex ?? 0,
      paintHex = carConfig.paintHex || '#d90429',
      includeLightCones = true,
      enableHeadlightSpot = false
    } = options;

    const modelUrl = carConfig.modelUrl;
    const gltf = assetManager.get(modelUrl);
    const root = gltf.scene.clone(true);

    let chassisGroup = root.getObjectByName('ChassisGroup') || root;
    const wheels = [];
    const frontWheelPivots = [];
    const paintMaterials = [];
    const caliperMaterials = [];
    const headlightMaterials = [];
    const taillightMaterials = [];
    const exhaustTips = [];

    // Clone materials per car instance so paint, brake glow, and lights are independent
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = !forTraffic;
        obj.receiveShadow = true;
        if (obj.material) {
          obj.material = obj.material.clone();
          const mName = obj.material.name || '';
          if (mName.includes('CarPaintMat') || obj.name.startsWith('PaintMesh_')) {
            paintMaterials.push(obj.material);
          } else if (mName.includes('CaliperMat')) {
            caliperMaterials.push(obj.material);
          } else if (mName.includes('HeadlightMat') || obj.name.startsWith('Headlight_')) {
            headlightMaterials.push(obj.material);
          } else if (mName.includes('TaillightMat') || obj.name.startsWith('Taillight_')) {
            taillightMaterials.push(obj.material);
          }
        }
      }
      if (obj.name.startsWith('Wheel_')) wheels.push(obj);
      if (obj.name === 'Steer_FL' || obj.name === 'Steer_FR') frontWheelPivots.push(obj);
      if (obj.name.startsWith('ExhaustTip_')) exhaustTips.push(obj);
    });

    // Apply customized paint immediately
    for (const m of paintMaterials) m.color.set(paintHex);
    for (const m of caliperMaterials) m.color.set(paintHex);

    // Volumetric headlight cones + optional real SpotLight illumination
    const lightBeams = new THREE.Group();
    let headSpot = null;
    if (includeLightCones && !forTraffic) {
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.085,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      });
      const coneGeo = new THREE.ConeGeometry(1.55, 13.0, 18, 1, true);
      coneGeo.translate(0, -6.5, 0);
      coneGeo.rotateX(Math.PI / 2);
      const halfL = (carConfig.design?.length || 4.6) * 0.5;
      const hlX = (carConfig.design?.width || 2.0) * 0.32;
      [-hlX, hlX].forEach((hx) => {
        const beam = new THREE.Mesh(coneGeo, beamMat);
        beam.position.set(hx, 0.42, -halfL + 0.12);
        lightBeams.add(beam);
      });
      chassisGroup.add(lightBeams);

      if (enableHeadlightSpot) {
        headSpot = new THREE.SpotLight(0xe0f2fe, 42, 68, Math.PI / 5.2, 0.55, 1.4);
        headSpot.position.set(0, 0.65, -halfL + 0.2);
        const spotTarget = new THREE.Object3D();
        spotTarget.position.set(0, 0.1, -halfL - 22);
        chassisGroup.add(headSpot, spotTarget);
        headSpot.target = spotTarget;
      }
    }

    // Dual-layer animated Nitro flames attached at exact GLB ExhaustTip_* positions
    const nitroPreset = NITRO_PRESETS[nitroPresetIndex] || NITRO_PRESETS[0];
    const flameOuterMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(nitroPreset.secondary),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const flameInnerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(nitroPreset.primary),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const nitroFlames = [];
    if (!forTraffic) {
      exhaustTips.forEach((tip) => {
        const flameGroup = new THREE.Group();
        const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.115, 1.5, 12), flameOuterMat);
        outerCone.rotation.x = Math.PI / 2;
        outerCone.position.z = 0.75;
        const innerCone = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.92, 10), flameInnerMat);
        innerCone.rotation.x = Math.PI / 2;
        innerCone.position.z = 0.48;
        flameGroup.add(outerCone, innerCone);
        flameGroup.position.set(0, 0, 0.06);
        flameGroup.visible = false;
        tip.add(flameGroup);
        nitroFlames.push(flameGroup);
      });
    }

    return {
      root,
      chassisGroup,
      wheels,
      frontWheelPivots,
      nitroFlames,
      exhaustTips,
      lightBeams,
      setBraking(isBraking) {
        const intensity = isBraking ? 6.8 : 2.2;
        for (const m of taillightMaterials) m.emissiveIntensity = intensity;
      },
      setHeadlights(on) {
        const intensity = on ? 4.2 : 0.15;
        for (const m of headlightMaterials) m.emissiveIntensity = intensity;
        lightBeams.visible = on;
        if (headSpot) headSpot.visible = on;
      },
      setNitro(active, intensity = 1) {
        nitroFlames.forEach((fg, idx) => {
          fg.visible = active;
          if (active) {
            const flicker = 0.78 + Math.sin(performance.now() * 0.048 + idx * 2.3) * 0.28;
            fg.scale.set(1, 1, flicker * intensity);
          }
        });
      },
      updatePaint(hex) {
        for (const m of paintMaterials) m.color.set(hex);
        for (const m of caliperMaterials) m.color.set(hex);
      },
      updateNitroPreset(idx) {
        const preset = NITRO_PRESETS[idx] || NITRO_PRESETS[0];
        flameOuterMat.color.set(preset.secondary);
        flameInnerMat.color.set(preset.primary);
      }
    };
  }
}
