import * as THREE from 'three';
import { NITRO_PRESETS } from '../config/cars.js';

/**
 * Generates sculpted, multi-part 3D supercar meshes in Three.js.
 * Orientation: +Z is forward? Wait — in Three.js chase camera looking down -Z:
 * Let's standardize ALL vehicles so:
 *   -Z is FORWARD (nose points toward -Z)
 *   +Z is REAR (tail/exhausts point toward +Z)
 *   +Y is UP
 *   +X is RIGHT, -X is LEFT
 */
export class CarFactory {
  static createCar(carConfig, options = {}) {
    const {
      forTraffic = false,
      nitroPresetIndex = carConfig.nitroPresetIndex ?? 0,
      paintHex = carConfig.paintHex || '#e11d48',
      includeLightCones = true
    } = options;

    const root = new THREE.Group();
    const chassisGroup = new THREE.Group();
    root.add(chassisGroup);

    const style = carConfig.bodyStyle || {
      length: 4.6,
      width: 2.0,
      height: 1.12,
      noseSlope: 0.32,
      cabinLength: 1.75,
      wingType: 'gt_low',
      exhaustCount: 2,
      headlightStyle: 'blade',
      hasSideScoops: true,
      hasRoofScoop: false
    };

    const L = style.length;
    const W = style.width;
    const H = style.height;
    const halfL = L * 0.5;
    const halfW = W * 0.5;

    // Materials
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      metalness: 0.68,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 0.95
    });

    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x14161c,
      metalness: 0.4,
      roughness: 0.42
    });

    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(carConfig.accentHex || '#111827'),
      metalness: 0.55,
      roughness: 0.3
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x070b14,
      metalness: 0.25,
      roughness: 0.06,
      clearcoat: 1.0,
      opacity: 0.92,
      transparent: true
    });

    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      metalness: 0.95,
      roughness: 0.12
    });

    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 3.0,
      roughness: 0.1
    });

    const taillightMat = new THREE.MeshStandardMaterial({
      color: 0xff1e38,
      emissive: 0xff0022,
      emissiveIntensity: 2.0,
      roughness: 0.2
    });

    // 1. Sculpted Main Body Profile (Extruded along X, then centered)
    const bodyShape = new THREE.Shape();
    const noseY = 0.28;
    const hoodY = H * (0.56 - style.noseSlope * 0.25);
    const roofY = H;
    const deckY = H * 0.68;
    const rearY = 0.32;

    // Side profile in (z, y) coordinates where -halfL is front nose, +halfL is rear
    bodyShape.moveTo(-halfL, noseY);
    bodyShape.lineTo(-halfL + 0.12, noseY + 0.16);
    bodyShape.quadraticCurveTo(-halfL * 0.55, hoodY + 0.06, -style.cabinLength * 0.45, hoodY + 0.04);
    // Windshield up to roof
    bodyShape.lineTo(-style.cabinLength * 0.12, roofY);
    // Roofline
    bodyShape.lineTo(style.cabinLength * 0.36, roofY - 0.02);
    // Fastback rear slope
    bodyShape.lineTo(halfL - 0.25, deckY);
    bodyShape.lineTo(halfL, deckY - 0.08);
    bodyShape.lineTo(halfL - 0.04, rearY);
    // Underbody
    bodyShape.lineTo(halfL * 0.55, 0.20);
    bodyShape.lineTo(-halfL * 0.55, 0.20);
    bodyShape.closePath();

    const bodyWidth = W * 0.84;
    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: bodyWidth,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 3
    });
    // Rotate so extrusion depth (Z in shape) becomes X width, and shape X becomes world Z
    bodyGeo.rotateY(-Math.PI / 2);
    bodyGeo.translate(bodyWidth * 0.5, 0, 0);

    const mainBody = new THREE.Mesh(bodyGeo, paintMat);
    mainBody.castShadow = !forTraffic;
    mainBody.receiveShadow = true;
    chassisGroup.add(mainBody);

    // 2. Sculpted Greenhouse / Canopy Glass
    const glassShape = new THREE.Shape();
    glassShape.moveTo(-style.cabinLength * 0.42, hoodY + 0.05);
    glassShape.lineTo(-style.cabinLength * 0.10, roofY - 0.01);
    glassShape.lineTo(style.cabinLength * 0.35, roofY - 0.03);
    glassShape.lineTo(halfL - 0.42, deckY + 0.02);
    glassShape.lineTo(-style.cabinLength * 0.35, hoodY + 0.02);
    glassShape.closePath();

    const canopyW = bodyWidth * 0.78;
    const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
      depth: canopyW,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 2
    });
    glassGeo.rotateY(-Math.PI / 2);
    glassGeo.translate(canopyW * 0.5, 0.015, 0);
    const canopy = new THREE.Mesh(glassGeo, glassMat);
    chassisGroup.add(canopy);

    // 3. Flared Front & Rear Fenders / Haunches
    const fenderGeo = new THREE.BoxGeometry(0.24, 0.34, 0.96);
    const fenderPositions = [
      [-halfW + 0.14, 0.44, -halfL * 0.56],
      [halfW - 0.14, 0.44, -halfL * 0.56],
      [-halfW + 0.13, 0.47, halfL * 0.56],
      [halfW - 0.13, 0.47, halfL * 0.56]
    ];
    fenderPositions.forEach(([fx, fy, fz]) => {
      const f = new THREE.Mesh(fenderGeo, paintMat);
      f.position.set(fx, fy, fz);
      f.castShadow = !forTraffic;
      chassisGroup.add(f);
    });

    // 4. Front Carbon Splitter & Side Skirts & Rear Diffuser
    const splitter = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.98, 0.06, 0.42),
      carbonMat
    );
    splitter.position.set(0, 0.21, -halfL + 0.06);
    chassisGroup.add(splitter);

    const skirtGeo = new THREE.BoxGeometry(0.14, 0.09, L * 0.54);
    [-halfW + 0.08, halfW - 0.08].forEach(sx => {
      const skirt = new THREE.Mesh(skirtGeo, carbonMat);
      skirt.position.set(sx, 0.22, 0);
      chassisGroup.add(skirt);
    });

    const diffuser = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.86, 0.16, 0.28),
      carbonMat
    );
    diffuser.position.set(0, 0.26, halfL - 0.05);
    chassisGroup.add(diffuser);

    // Diffuser fins
    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.24), accentMat);
      fin.position.set(i * (W * 0.15), 0.25, halfL + 0.02);
      chassisGroup.add(fin);
    }

    // 5. Side Air Scoops & Roof Scoop
    if (style.hasSideScoops) {
      const scoopGeo = new THREE.BoxGeometry(0.15, 0.24, 0.65);
      [-halfW + 0.16, halfW - 0.16].forEach(sx => {
        const scoop = new THREE.Mesh(scoopGeo, carbonMat);
        scoop.position.set(sx, 0.48, 0.25);
        chassisGroup.add(scoop);
      });
    }

    if (style.hasRoofScoop) {
      const roofScoop = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.11, 0.55),
        carbonMat
      );
      roofScoop.position.set(0, roofY + 0.04, 0.12);
      chassisGroup.add(roofScoop);
    }

    // 6. Rear Aero Wing
    if (style.wingType !== 'lip') {
      const wingWidth = W * (style.wingType === 'swan_gt' ? 1.02 : 0.92);
      const wingY = style.wingType === 'gt_high' || style.wingType === 'swan_gt' ? deckY + 0.30 : deckY + 0.15;
      const wingBlade = new THREE.Mesh(
        new THREE.BoxGeometry(wingWidth, 0.05, 0.26),
        carbonMat
      );
      wingBlade.position.set(0, wingY, halfL - 0.12);
      wingBlade.rotation.x = 0.09;
      wingBlade.castShadow = !forTraffic;
      chassisGroup.add(wingBlade);

      // Endplates
      const endPlateGeo = new THREE.BoxGeometry(0.04, 0.18, 0.30);
      [-wingWidth * 0.5, wingWidth * 0.5].forEach(ex => {
        const ep = new THREE.Mesh(endPlateGeo, paintMat);
        ep.position.set(ex, wingY - 0.01, halfL - 0.12);
        chassisGroup.add(ep);
      });

      // Pylons
      const pylonH = wingY - deckY + 0.04;
      const pylonGeo = new THREE.BoxGeometry(0.05, pylonH, 0.14);
      [-W * 0.22, W * 0.22].forEach(px => {
        const py = new THREE.Mesh(pylonGeo, carbonMat);
        py.position.set(px, deckY + pylonH * 0.5 - 0.03, halfL - 0.14);
        chassisGroup.add(py);
      });
    } else {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.07, 0.14), carbonMat);
      lip.position.set(0, deckY + 0.04, halfL - 0.06);
      chassisGroup.add(lip);
    }

    // 7. LED Headlights + Optional Headlight Beams
    const hlOffsetX = W * 0.33;
    const hlY = 0.44;
    const hlZ = -halfL + 0.12;
    [-hlOffsetX, hlOffsetX].forEach(hx => {
      if (style.headlightStyle === 'quad_halo') {
        const r1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12), headlightMat);
        r1.rotation.x = Math.PI / 2;
        r1.position.set(hx, hlY, hlZ);
        chassisGroup.add(r1);
      } else {
        const hl = new THREE.Mesh(
          new THREE.BoxGeometry(style.headlightStyle === 'slit' ? 0.34 : 0.26, 0.06, 0.14),
          headlightMat
        );
        hl.position.set(hx, hlY, hlZ);
        hl.rotation.y = hx < 0 ? 0.2 : -0.2;
        chassisGroup.add(hl);
      }
    });

    // Subtle volumetric headlight beams for player/intro car
    const lightBeams = new THREE.Group();
    if (includeLightCones && !forTraffic) {
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      });
      const coneGeo = new THREE.ConeGeometry(1.4, 9.5, 16, 1, true);
      coneGeo.translate(0, -4.75, 0);
      coneGeo.rotateX(Math.PI / 2);
      [-hlOffsetX, hlOffsetX].forEach(hx => {
        const beam = new THREE.Mesh(coneGeo, beamMat);
        beam.position.set(hx, hlY - 0.05, hlZ - 0.1);
        lightBeams.add(beam);
      });
      chassisGroup.add(lightBeams);
    }

    // 8. Rear LED Taillight Bar + Exhaust Tips + Nitro Flame Meshes
    const tailBar = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.84, 0.065, 0.06),
      taillightMat
    );
    tailBar.position.set(0, deckY - 0.14, halfL + 0.01);
    chassisGroup.add(tailBar);

    const nitroPreset = NITRO_PRESETS[nitroPresetIndex] || NITRO_PRESETS[0];
    const exhaustPositions = style.exhaustCount === 4
      ? [-0.46, -0.32, 0.32, 0.46]
      : [-0.34, 0.34];

    const nitroFlames = [];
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
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    exhaustPositions.forEach(ex => {
      const tip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.062, 0.14, 12),
        chromeMat
      );
      tip.rotation.x = Math.PI / 2;
      tip.position.set(ex, 0.27, halfL + 0.02);
      chassisGroup.add(tip);

      if (!forTraffic) {
        const flameGroup = new THREE.Group();
        const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.35, 10), flameOuterMat);
        outerCone.rotation.x = Math.PI / 2;
        outerCone.position.z = 0.68;
        const innerCone = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.85, 8), flameInnerMat);
        innerCone.rotation.x = Math.PI / 2;
        innerCone.position.z = 0.44;
        flameGroup.add(outerCone, innerCone);
        flameGroup.position.set(ex, 0.27, halfL + 0.07);
        flameGroup.visible = false;
        chassisGroup.add(flameGroup);
        nitroFlames.push(flameGroup);
      }
    });

    // 9. Detailed Wheels (4x: tire + alloy rim + spoke cross + brake rotor + caliper)
    const wheelRadius = 0.34;
    const wheelWidth = 0.26;
    const wheelX = halfW - 0.12;
    const frontZ = -halfL * 0.58;
    const rearZ = halfL * 0.56;

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.85, metalness: 0.1 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.18 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(paintHex), metalness: 0.5, roughness: 0.3 });

    const wheels = [];
    const frontWheelPivots = [];

    const wheelCoords = [
      { x: -wheelX, z: frontZ, front: true },
      { x: wheelX, z: frontZ, front: true },
      { x: -wheelX, z: rearZ, front: false },
      { x: wheelX, z: rearZ, front: false }
    ];

    const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 20);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.64, wheelRadius * 0.64, wheelWidth + 0.01, 16);
    rimGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(wheelWidth + 0.02, wheelRadius * 1.15, 0.045);

    wheelCoords.forEach(({ x, z, front }) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, wheelRadius, z);

      const wheelSpinGroup = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = !forTraffic;
      const rim = new THREE.Mesh(rimGeo, rimMat);
      wheelSpinGroup.add(tire, rim);

      // 3 crossed spokes for unmistakable rotational motion
      for (let s = 0; s < 3; s++) {
        const spoke = new THREE.Mesh(spokeGeo, carbonMat);
        spoke.rotation.x = (s * Math.PI) / 3;
        wheelSpinGroup.add(spoke);
      }

      pivot.add(wheelSpinGroup);

      // Brake caliper (doesn't spin with wheel)
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.11), caliperMat);
      caliper.position.set(x < 0 ? 0.06 : -0.06, 0.04, 0.12);
      pivot.add(caliper);

      root.add(pivot);
      wheels.push(wheelSpinGroup);
      if (front) frontWheelPivots.push(pivot);
    });

    return {
      root,
      chassisGroup,
      wheels,
      frontWheelPivots,
      nitroFlames,
      lightBeams,
      materials: {
        paintMat,
        taillightMat,
        headlightMat,
        flameOuterMat,
        flameInnerMat
      },
      setBraking(isBraking) {
        taillightMat.emissiveIntensity = isBraking ? 6.0 : 2.0;
      },
      setHeadlights(on) {
        headlightMat.emissiveIntensity = on ? 3.5 : 0.15;
        lightBeams.visible = on;
      },
      setNitro(active, intensity = 1) {
        nitroFlames.forEach((fg, idx) => {
          fg.visible = active;
          if (active) {
            const flicker = 0.82 + Math.sin(performance.now() * 0.04 + idx * 2.1) * 0.25;
            fg.scale.set(1, 1, flicker * intensity);
          }
        });
      },
      updatePaint(hex) {
        paintMat.color.set(hex);
        caliperMat.color.set(hex);
      },
      updateNitroPreset(idx) {
        const preset = NITRO_PRESETS[idx] || NITRO_PRESETS[0];
        flameOuterMat.color.set(preset.secondary);
        flameInnerMat.color.set(preset.primary);
      }
    };
  }
}

