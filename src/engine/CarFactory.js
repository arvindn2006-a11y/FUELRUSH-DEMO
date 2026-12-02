import * as THREE from 'three';
import { NITRO_PRESETS } from '../config/cars.js';
import { assetManager } from './AssetManager.js';

export class CarFactory {
  static createFromGLB(carConfig, options = {}) {
    const {
      forTraffic = false,
      nitroPresetIndex = carConfig.nitroPresetIndex ?? 0,
      paintHex = carConfig.paintHex || '#d90429',
      includeLightCones = true,
      enableHeadlightSpot = false
    } = options;

    const gltf = assetManager.get(carConfig.modelUrl);
    const cloned = gltf.scene.clone(true);

    const root = new THREE.Group();
    const chassisGroup = new THREE.Group();
    chassisGroup.add(cloned);
    root.add(chassisGroup);

    const wheels = [];
    const frontWheelPivots = [];
    const paintMaterials = [];
    const caliperMaterials = [];
    const headlightMaterials = [];
    const taillightMaterials = [];
    const exhaustTips = [];
    let primaryPaintMat = null;

    if (carConfig.isWedgeSupercar || carConfig.modelUrl?.includes('wedge_supercar')) {
      // Align wedge_supercar.glb (+Z nose) so its nose points toward -Z (forward)
      cloned.rotation.y = Math.PI;

      cloned.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = !forTraffic;
          obj.receiveShadow = true;
          if (obj.material) {
            obj.material = obj.material.clone();
            const mn = obj.material.name || '';
            if (mn === 'Paint_Silver') {
              obj.material.metalness = 0.80;
              obj.material.roughness = 0.15;
              obj.material.envMapIntensity = 1.45;
              if ('clearcoat' in obj.material) {
                obj.material.clearcoat = 1.0;
                obj.material.clearcoatRoughness = 0.05;
              }
              paintMaterials.push(obj.material);
              if (!primaryPaintMat) primaryPaintMat = obj.material;
            } else if (mn === 'Glass' || mn === 'Lens' || mn === 'Lens_Red') {
              obj.material.roughness = 0.04;
              obj.material.envMapIntensity = 1.6;
            } else if (mn === 'Disc' || mn === 'Chrome' || mn === 'Alu' || mn === 'Alloy_Dark' || mn === 'Alloy_Black') {
              obj.material.envMapIntensity = 1.35;
            } else if (mn === 'Caliper_Red') {
              obj.material.metalness = 0.6;
              obj.material.roughness = 0.25;
              caliperMaterials.push(obj.material);
            } else if (mn === 'LED') {
              obj.material.emissive = new THREE.Color(0xe0f2fe);
              obj.material.emissiveIntensity = 4.4;
              headlightMaterials.push(obj.material);
            } else if (mn === 'LED_Red') {
              obj.material.color = new THREE.Color(0xff1122);
              obj.material.emissive = new THREE.Color(0xff0022);
              obj.material.emissiveIntensity = 2.2;
              taillightMaterials.push(obj.material);
            }
          }
        }
      });

      // Wrap each wheel in steerPivot -> spinGroup so Wheel_FR/RR (rotated 180 deg Y) spin & steer identically
      ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'].forEach((wName) => {
        const wNode = cloned.getObjectByName(wName);
        if (!wNode || !wNode.parent) return;
        const parent = wNode.parent;
        const steerPivot = new THREE.Group();
        steerPivot.name = `Steer_${wName}`;
        steerPivot.position.copy(wNode.position);

        const spinGroup = new THREE.Group();
        spinGroup.name = `Spin_${wName}`;
        wNode.position.set(0, 0, 0);

        parent.add(steerPivot);
        steerPivot.add(spinGroup);
        spinGroup.add(wNode);
        wheels.push(spinGroup);

        if (wName === 'Wheel_FL' || wName === 'Wheel_FR') {
          frontWheelPivots.push(steerPivot);
        }
      });

      // Rear twin-center exhaust anchor points in chassisGroup space (+Z is rear)
      [-0.11, 0.11].forEach((ex) => {
        const tip = new THREE.Object3D();
        tip.position.set(ex, 0.28, 2.22);
        chassisGroup.add(tip);
        exhaustTips.push(tip);
      });
    } else {
      // Custom C2-smooth GLB model
      cloned.traverse((obj) => {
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
    }

    for (const m of paintMaterials) m.color.set(paintHex);
    for (const m of caliperMaterials) m.color.set(paintHex);

    // Volumetric Headlight Cones + Real SpotLight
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
      const coneGeo = new THREE.ConeGeometry(1.55, 13.5, 18, 1, true);
      coneGeo.translate(0, -6.75, 0);
      coneGeo.rotateX(Math.PI / 2);
      const halfL = (carConfig.design?.length || 4.7) * 0.5;
      const hlX = (carConfig.design?.width || 2.02) * 0.32;
      [-hlX, hlX].forEach((hx) => {
        const beam = new THREE.Mesh(coneGeo, beamMat);
        beam.position.set(hx, 0.48, -halfL + 0.14);
        lightBeams.add(beam);
      });
      chassisGroup.add(lightBeams);

      if (enableHeadlightSpot) {
        headSpot = new THREE.SpotLight(0xe0f2fe, 46, 72, Math.PI / 5, 0.55, 1.4);
        headSpot.position.set(0, 0.68, -halfL + 0.25);
        const spotTarget = new THREE.Object3D();
        spotTarget.position.set(0, 0.08, -halfL - 24);
        chassisGroup.add(headSpot, spotTarget);
        headSpot.target = spotTarget;
      }
    }

    // Dual-layer animated Nitro flames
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
        const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.115, 1.55, 12), flameOuterMat);
        outerCone.rotation.x = Math.PI / 2;
        outerCone.position.z = 0.78;
        const innerCone = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.96, 10), flameInnerMat);
        innerCone.rotation.x = Math.PI / 2;
        innerCone.position.z = 0.50;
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
      isConceptBase: !!carConfig.isConceptBase,
      setSteer(angle) {
        for (const piv of frontWheelPivots) {
          if (piv.userData.isZSteer) piv.rotation.z = -angle;
          else piv.rotation.y = -angle;
        }
      },
      spinWheels(deltaAngle) {
        for (const w of wheels) {
          w.rotation.x += deltaAngle;
        }
      },
      setBraking(isBraking) {
        const intensity = isBraking ? 7.2 : 2.2;
        for (const m of taillightMaterials) m.emissiveIntensity = intensity;
      },
      setHeadlights(on) {
        const intensity = on ? 4.4 : 0.15;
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
