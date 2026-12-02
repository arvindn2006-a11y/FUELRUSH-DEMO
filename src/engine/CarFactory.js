import * as THREE from 'three';
import { NITRO_PRESETS } from '../config/cars.js';
import { assetManager } from './AssetManager.js';

/**
 * Adds distinct carbon aero body-kit attachments (GT wings, front splitters,
 * canards, roof scoops) onto CarConcept.glb variants so each variant has a unique silhouette.
 */
function attachConceptAeroKit(bodyRoot, aeroKit, paintMat, exhaustTips) {
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x11141b, metalness: 0.45, roughness: 0.34 });
  const titaniumMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.92, roughness: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x05070a, metalness: 0.2, roughness: 0.85 });

  // Note: inside BodyUnderside local space, -Y is FRONT, +Y is REAR, +Z is UP!
  if (aeroKit === 'gt3_swan' || aeroKit === 'hyper_split' || aeroKit === 'omega_lm') {
    const splitCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.86, -2.30, 0.13),
      new THREE.Vector3(0, -2.47, 0.13),
      new THREE.Vector3(0.86, -2.30, 0.13)
    ]);
    const splitter = new THREE.Mesh(new THREE.TubeGeometry(splitCurve, 18, 0.038, 8, false), carbonMat);
    splitter.scale.set(1, 1.35, 0.38);
    bodyRoot.add(splitter);
  }

  // Sleek low-profile carbon GT Wing hugging the rear deck cleanly
  if (aeroKit === 'gt3_swan' || aeroKit === 'hyper_split' || aeroKit === 'omega_lm') {
    const wingW = aeroKit === 'omega_lm' ? 1.84 : (aeroKit === 'gt3_swan' ? 1.78 : 1.64);
    const wingY = 1.76;
    const wingZ = aeroKit === 'hyper_split' ? 1.09 : 1.13;

    // Wing main airfoil deck (width X = wingW, depth Y = 0.22, thickness Z = 0.036)
    const blade = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.22, 0.036), carbonMat);
    blade.position.set(0, wingY, wingZ);
    blade.rotation.x = 0.10;
    bodyRoot.add(blade);

    // Properly aligned side endplates
    const epGeo = new THREE.BoxGeometry(0.026, 0.26, 0.14);
    [-wingW * 0.5, wingW * 0.5].forEach((ex) => {
      const ep = new THREE.Mesh(epGeo, paintMat || carbonMat);
      ep.position.set(ex, wingY, wingZ - 0.02);
      bodyRoot.add(ep);
    });

    // Twin swept pylons anchored cleanly into the rear deck
    [-0.38, 0.38].forEach((px) => {
      const pyCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(px, 1.56, 0.94),
        new THREE.Vector3(px, 1.66, 1.03),
        new THREE.Vector3(px, wingY - 0.02, wingZ)
      ]);
      const pylon = new THREE.Mesh(new THREE.TubeGeometry(pyCurve, 10, 0.022, 8, false), carbonMat);
      bodyRoot.add(pylon);
    });
  }

  // Recessed Titanium Exhaust Tips cleanly tucked inside rear diffuser
  const tipCoords = (aeroKit === 'omega_lm' || aeroKit === 'hyper_split')
    ? [[-0.46, 1.93, 0.22], [-0.34, 1.93, 0.22], [0.34, 1.93, 0.22], [0.46, 1.93, 0.22]]
    : [[-0.44, 1.93, 0.22], [0.44, 1.93, 0.22]];

  tipCoords.forEach(([ex, ey, ez], idx) => {
    const tip = new THREE.Group();
    tip.name = `ExhaustTip_${idx}`;
    tip.position.set(ex, ey, ez);
    tip.rotation.x = -Math.PI / 2;

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.10, 16, 1, true).rotateX(Math.PI / 2), titaniumMat);
    const bore = new THREE.Mesh(new THREE.CircleGeometry(0.04, 12), darkMat);
    bore.position.z = 0.01;
    tip.add(pipe, bore);
    bodyRoot.add(tip);
    exhaustTips.push(tip);
  });
}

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

    if (carConfig.isConceptBase) {
      // Align CarConcept.glb so its nose points toward -Z (forward) and rear faces +Z (chase camera)
      cloned.rotation.y = Math.PI;

      // Wire Khronos CarConcept.glb materials & wheel hierarchy
      cloned.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = !forTraffic;
          obj.receiveShadow = true;
          if (obj.material) {
            obj.material = obj.material.clone();
            const mn = obj.material.name || '';
            if (mn === 'Paint 1 Carmine' || mn === 'Paint 2 Carmine') {
              obj.material.metalness = 0.82;
              obj.material.roughness = 0.14;
              obj.material.envMapIntensity = 1.45;
              if ('clearcoat' in obj.material) {
                obj.material.clearcoat = 1.0;
                obj.material.clearcoatRoughness = 0.05;
              }
              paintMaterials.push(obj.material);
              if (!primaryPaintMat) primaryPaintMat = obj.material;
            } else if (mn === 'Glass') {
              obj.material.metalness = 0.2;
              obj.material.roughness = 0.04;
              obj.material.envMapIntensity = 1.6;
            } else if (mn === 'Disc') {
              obj.material.metalness = 0.92;
              obj.material.roughness = 0.24;
            } else if (mn === 'Rim1' || mn === 'Rim2' || mn === 'Chrome') {
              obj.material.metalness = 0.94;
              obj.material.roughness = 0.14;
            } else if (mn === 'Tire' || mn === 'Tireside' || mn === 'Tiretread') {
              obj.material.metalness = 0.05;
              obj.material.roughness = 0.85;
            } else if (mn === 'Brake') {
              obj.material.metalness = 0.6;
              obj.material.roughness = 0.25;
              caliperMaterials.push(obj.material);
            } else if (mn === 'Headlight') {
              obj.material.emissive = new THREE.Color(0xe0f2fe);
              obj.material.emissiveIntensity = 4.5;
              headlightMaterials.push(obj.material);
            } else if (mn === 'Brakelight') {
              obj.material.color = new THREE.Color(0xff1122);
              obj.material.emissive = new THREE.Color(0xff0022);
              obj.material.emissiveIntensity = 3.8;
              taillightMaterials.push(obj.material);
            }
          }
        }
      });

      // Straighten front wheels & wire spin + steer pivots cleanly
      const bodyUnderside = cloned.getObjectByName('BodyUnderside') || cloned;
      ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'].forEach((wName) => {
        const wNode = cloned.getObjectByName(wName);
        if (!wNode) return;
        // Reset baked showroom steer/spin angle
        wNode.rotation.set(0, 0, 0);

        const spinGroup = new THREE.Group();
        const toMove = wNode.children.filter(ch => !ch.name.includes('BrakePad'));
        toMove.forEach(ch => spinGroup.add(ch));
        wNode.add(spinGroup);
        wheels.push(spinGroup);

        if (wName.startsWith('WheelFront')) {
          wNode.userData.isZSteer = true;
          frontWheelPivots.push(wNode);
        }
      });

      attachConceptAeroKit(bodyUnderside, carConfig.aeroKit, primaryPaintMat, exhaustTips);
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
