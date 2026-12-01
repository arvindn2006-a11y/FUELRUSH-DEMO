import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { CARS } from '../src/config/cars.js';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onloadend?.();
        this.onload?.({ target: this });
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
        this.onloadend?.();
        this.onload?.({ target: this });
      });
    }
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function evalHalfWidth(u, halfW, d) {
  const noseShape = Math.pow(smoothstep(0.0, 0.14, u), 0.55);
  const baseNose = d.noseTaper + (1.0 - d.noseTaper) * noseShape;
  const frontArch = Math.exp(-Math.pow((u - 0.21) / 0.10, 2)) * 0.055;
  const waistDip = Math.exp(-Math.pow((u - 0.47) / 0.14, 2)) * (1.0 - d.waistPinch);
  const rearArch = Math.exp(-Math.pow((u - 0.77) / 0.13, 2)) * (d.haunchFlare - 1.0);
  const rearTaper = smoothstep(0.84, 1.0, u) * 0.10;
  return halfW * (baseNose + frontArch - waistDip + rearArch - rearTaper);
}

function evalBodyProfileY(u, H, d) {
  const clearance = 0.14;
  const noseRise = smoothstep(0.0, 0.05, u);
  const bottomY = clearance + (1 - noseRise) * 0.06;

  const noseHeight = 0.30 + noseRise * 0.18;
  const frontFenderPeak = Math.exp(-Math.pow((u - 0.20) / 0.11, 2)) * (H * 0.22 + d.fenderCrest);
  const midBelt = smoothstep(0.15, 0.60, u) * (H * 0.28);
  const rearHaunchPeak = Math.exp(-Math.pow((u - 0.78) / 0.15, 2)) * (H * 0.20 + d.fenderCrest * 0.6);
  const tailDrop = smoothstep(0.86, 1.0, u) * 0.08;

  const shoulderY = noseHeight + frontFenderPeak + midBelt + rearHaunchPeak - tailDrop;
  const hoodDipMask = Math.exp(-Math.pow((u - 0.22) / 0.13, 2));
  const rearDeckSlope = smoothstep(0.62, 0.98, u) * 0.06;
  const centerCrownY = shoulderY - hoodDipMask * d.hoodDip + rearDeckSlope * 0.4;

  return { bottomY, shoulderY, centerCrownY };
}

function buildSculptedBodyGeometry(d) {
  const L = d.length;
  const halfL = L * 0.5;
  const halfW = d.width * 0.5;
  const H = d.height;
  const wr = d.wheelRadius || 0.35;

  const frontWheelZ = -halfL + 0.215 * L;
  const rearWheelZ = -halfL + 0.785 * L;
  const archR = wr + 0.095;

  const nu = 46;
  const ns = 20;
  const gridRight = [];
  const gridLeft = [];

  for (let iu = 0; iu <= nu; iu++) {
    const u = iu / nu;
    const z = -halfL + u * L;
    const hw = evalHalfWidth(u, halfW, d);
    const { bottomY, shoulderY, centerCrownY } = evalBodyProfileY(u, H, d);

    let archCutY = 0;
    let archInset = 0;
    for (const wz of [frontWheelZ, rearWheelZ]) {
      const dz = Math.abs(z - wz);
      if (dz < archR) {
        const arcH = 0.34 + Math.sqrt(Math.max(0, archR * archR - dz * dz)) * 0.92;
        if (arcH > archCutY) archCutY = arcH;
        archInset = Math.max(archInset, (1 - dz / archR) * 0.12);
      }
    }

    const intakeEnv = Math.exp(-Math.pow((u - 0.54) / 0.085, 2));
    const rowR = [];
    const rowL = [];

    for (let is = 0; is <= ns; is++) {
      const s = is / ns;
      let x = 0;
      let y = bottomY;

      if (s < 0.28) {
        const t = s / 0.28;
        const rockerLift = archCutY > bottomY ? smoothstep(0.55, 1.0, t) * (archCutY - bottomY) : 0;
        x = t * (hw * 0.94 - archInset);
        y = bottomY + Math.pow(t, 2.2) * 0.08 + rockerLift;
      } else if (s < 0.62) {
        const t = (s - 0.28) / 0.34;
        const startY = Math.max(bottomY + 0.08, archCutY);
        const bulge = Math.sin(t * Math.PI) * 0.055;
        const scoopCarve = intakeEnv * Math.sin(t * Math.PI) * 0.13;
        x = hw * (0.94 + bulge) - archInset * (1 - t * 0.75) - scoopCarve;
        y = THREE.MathUtils.lerp(startY, shoulderY, t);
      } else {
        const t = (s - 0.62) / 0.38;
        const smoothT = smoothstep(0, 1, t);
        x = hw * 0.94 * (1 - smoothT);
        const crestBump = Math.sin(t * Math.PI) * (d.fenderCrest * 0.38);
        y = THREE.MathUtils.lerp(shoulderY, centerCrownY, smoothT) + crestBump;
      }

      if (iu === 0 || iu === nu) {
        x *= 0.25;
        y = THREE.MathUtils.lerp(bottomY + 0.08, centerCrownY * 0.78, s);
      }

      rowR.push([x, y, z]);
      rowL.push([-x, y, z]);
    }
    gridRight.push(rowR);
    gridLeft.push(rowL);
  }

  const positions = [];
  const indices = [];
  const stride = ns + 1;
  for (let iu = 0; iu <= nu; iu++) {
    for (let is = 0; is <= ns; is++) positions.push(...gridRight[iu][is]);
  }
  const leftOffset = (nu + 1) * stride;
  for (let iu = 0; iu <= nu; iu++) {
    for (let is = 0; is <= ns; is++) positions.push(...gridLeft[iu][is]);
  }

  for (let iu = 0; iu < nu; iu++) {
    for (let is = 0; is < ns; is++) {
      const a = iu * stride + is;
      const b = (iu + 1) * stride + is;
      const c = (iu + 1) * stride + (is + 1);
      const dIdx = iu * stride + (is + 1);
      indices.push(a, dIdx, b, b, dIdx, c);

      const la = leftOffset + a;
      const lb = leftOffset + b;
      const lc = leftOffset + c;
      const ld = leftOffset + dIdx;
      indices.push(la, lb, ld, lb, lc, ld);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildCanopyGeometry(d, isGlassShell = true) {
  const L = d.length;
  const halfW = d.width * 0.5;
  const H = d.height;
  const cabStartZ = d.cabinOffsetZ - d.cabinLength * 0.52;
  const cabEndZ = d.cabinOffsetZ + d.cabinLength * 0.62;
  const spanZ = cabEndZ - cabStartZ;

  const nu = 20;
  const nx = 14;
  const positions = [];
  const indices = [];

  for (let iu = 0; iu <= nu; iu++) {
    const u = iu / nu;
    const z = cabStartZ + u * spanZ;

    let archY;
    if (u < 0.34) {
      archY = THREE.MathUtils.lerp(H * 0.56, H, smoothstep(0, 0.34, u));
    } else if (u < 0.62) {
      const t = (u - 0.34) / 0.28;
      archY = H + Math.sin(t * Math.PI) * 0.025;
    } else {
      archY = THREE.MathUtils.lerp(H, H * 0.63, smoothstep(0.62, 1.0, u));
    }

    const uNorm = (z + L * 0.5) / L;
    const bodyW = evalHalfWidth(clamp(uNorm, 0.1, 0.9), halfW, d);
    const cabinBaseW = bodyW * (isGlassShell ? 0.77 : 0.68);
    const roofTaper = 1 - Math.pow(Math.abs(u - 0.45) * 1.45, 2) * 0.22;
    const topW = cabinBaseW * d.roofWidthRatio * roofTaper;

    for (let ix = 0; ix <= nx; ix++) {
      const s = (ix / nx) * 2 - 1;
      const absS = Math.abs(s);
      const x = s * THREE.MathUtils.lerp(topW, cabinBaseW, Math.pow(absS, 1.6));
      const dome = (1 - absS * absS) * 0.045;
      const sideDrop = Math.pow(absS, 2.2) * (archY - H * 0.54);
      const y = archY + dome - sideDrop;
      positions.push(x, y, z);
    }
  }

  const stride = nx + 1;
  for (let iu = 0; iu < nu; iu++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iu * stride + ix;
      const b = (iu + 1) * stride + ix;
      const c = (iu + 1) * stride + (ix + 1);
      const dIdx = iu * stride + (ix + 1);
      indices.push(a, b, dIdx, b, c, dIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWheelAssembly(radius, width, wheelStyle, isLeft, mats) {
  const steerPivot = new THREE.Group();
  const spinGroup = new THREE.Group();
  steerPivot.add(spinGroup);

  const rIn = radius * 0.64;
  const rRim = radius * 0.68;
  const rShoulder = radius * 0.96;
  const hw = width * 0.5;
  const lathePts = [
    new THREE.Vector2(rIn, -hw * 0.86),
    new THREE.Vector2(rRim, -hw * 0.92),
    new THREE.Vector2(radius * 0.85, -hw * 1.02),
    new THREE.Vector2(rShoulder, -hw * 0.94),
    new THREE.Vector2(radius, -hw * 0.82),
    new THREE.Vector2(radius, hw * 0.82),
    new THREE.Vector2(rShoulder, hw * 0.94),
    new THREE.Vector2(radius * 0.85, hw * 1.02),
    new THREE.Vector2(rRim, hw * 0.92),
    new THREE.Vector2(rIn, hw * 0.86)
  ];
  const tireGeo = new THREE.LatheGeometry(lathePts, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMesh = new THREE.Mesh(tireGeo, mats.tire);
  tireMesh.castShadow = true;
  spinGroup.add(tireMesh);

  const barrelGeo = new THREE.CylinderGeometry(rRim, rRim, width * 0.84, 24, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(barrelGeo, mats.darkMetal));

  const outerDir = isLeft ? -1 : 1;
  const lipGeo = new THREE.TorusGeometry(rRim * 0.97, 0.02, 10, 28);
  lipGeo.rotateY(Math.PI / 2);
  const lipMesh = new THREE.Mesh(lipGeo, mats.rim);
  lipMesh.position.x = outerDir * hw * 0.84;
  spinGroup.add(lipMesh);

  const faceX = outerDir * hw * 0.72;
  const hubCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.068, 0.06, 16).rotateZ(Math.PI / 2),
    mats.accent
  );
  hubCap.position.x = faceX;
  spinGroup.add(hubCap);

  if (wheelStyle === 'y_split_10') {
    for (let i = 0; i < 5; i++) {
      const baseAngle = (i * Math.PI * 2) / 5;
      [-0.18, 0.18].forEach((offset) => {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, rRim * 0.88, 0.026), mats.rim);
        const a = baseAngle + offset;
        spoke.position.set(faceX, Math.cos(a) * rRim * 0.48, Math.sin(a) * rRim * 0.48);
        spoke.rotation.x = a;
        spinGroup.add(spoke);
      });
    }
  } else if (wheelStyle === 'turbine_aero') {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI * 2) / 10;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, rRim * 0.88, 0.055),
        i % 2 === 0 ? mats.rim : mats.carbon
      );
      blade.position.set(faceX, Math.cos(a) * rRim * 0.48, Math.sin(a) * rRim * 0.48);
      blade.rotation.x = a + 0.25;
      blade.rotation.y = 0.22 * outerDir;
      spinGroup.add(blade);
    }
  } else if (wheelStyle === 'centerlock_12') {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, rRim * 0.9, 6), mats.rim);
      spoke.position.set(faceX, Math.cos(a) * rRim * 0.48, Math.sin(a) * rRim * 0.48);
      spoke.rotation.x = a;
      spinGroup.add(spoke);
    }
  } else if (wheelStyle === 'deep_dish_6') {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, rRim * 0.88, 0.052), mats.rim);
      spoke.position.set(faceX - outerDir * 0.04, Math.cos(a) * rRim * 0.48, Math.sin(a) * rRim * 0.48);
      spoke.rotation.x = a;
      spinGroup.add(spoke);
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.036, rRim * 0.9, 0.046), mats.rim);
      spoke.position.set(faceX, Math.cos(a) * rRim * 0.48, Math.sin(a) * rRim * 0.48);
      spoke.rotation.x = a;
      spinGroup.add(spoke);
    }
  }

  const rotor = new THREE.Mesh(
    new THREE.CylinderGeometry(rRim * 0.78, rRim * 0.78, 0.025, 24).rotateZ(Math.PI / 2),
    mats.brakeDisc
  );
  rotor.position.x = outerDir * hw * 0.25;
  spinGroup.add(rotor);

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.15, 0.11), mats.caliper);
  caliper.position.set(outerDir * hw * 0.28, 0.06, 0.13);
  steerPivot.add(caliper);

  return { steerPivot, spinGroup };
}

function buildRearWing(d, mats) {
  const grp = new THREE.Group();
  const L = d.length;
  const W = d.width;
  const H = d.height;
  const halfL = L * 0.5;
  const deckY = H * 0.66;

  if (d.wingType === 'lip') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.055, 0.13), mats.carbon);
    lip.position.set(0, deckY + 0.02, halfL - 0.09);
    lip.rotation.x = -0.25;
    grp.add(lip);
    return grp;
  }

  if (d.wingType === 'ducktail') {
    const duckShape = new THREE.Shape();
    duckShape.moveTo(0, 0);
    duckShape.quadraticCurveTo(0.18, 0.02, 0.24, 0.15);
    duckShape.lineTo(0.18, 0.16);
    duckShape.quadraticCurveTo(0.08, 0.06, 0, 0.04);
    duckShape.closePath();
    const duckW = W * 0.82;
    const duckGeo = new THREE.ExtrudeGeometry(duckShape, { depth: duckW, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015 });
    duckGeo.rotateY(-Math.PI / 2);
    duckGeo.translate(duckW * 0.5, deckY - 0.02, halfL - 0.24);
    const duckMesh = new THREE.Mesh(duckGeo, mats.paint);
    duckMesh.name = 'PaintMesh_Wing';
    grp.add(duckMesh);
    return grp;
  }

  const wingW = W * (d.wingType === 'swan_gt' ? 1.02 : 0.90);
  const wingY = d.wingType === 'swan_gt' || d.wingType === 'gt_high' ? deckY + 0.30 : deckY + 0.17;
  const wingZ = halfL - 0.12;

  const foil = new THREE.Shape();
  foil.moveTo(-0.15, 0.01);
  foil.quadraticCurveTo(-0.02, 0.055, 0.15, 0.015);
  foil.quadraticCurveTo(0.0, -0.01, -0.15, 0.01);
  const foilGeo = new THREE.ExtrudeGeometry(foil, { depth: wingW, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01 });
  foilGeo.rotateY(-Math.PI / 2);
  foilGeo.translate(wingW * 0.5, wingY, wingZ);
  const blade = new THREE.Mesh(foilGeo, mats.carbon);
  blade.rotation.x = 0.08;
  grp.add(blade);

  const epShape = new THREE.Shape();
  epShape.moveTo(-0.18, -0.10);
  epShape.lineTo(0.20, -0.06);
  epShape.lineTo(0.22, 0.11);
  epShape.lineTo(-0.14, 0.09);
  epShape.closePath();
  const epGeo = new THREE.ExtrudeGeometry(epShape, { depth: 0.025, bevelEnabled: false });
  epGeo.rotateY(Math.PI / 2);
  [-wingW * 0.5, wingW * 0.5 - 0.025].forEach((ex) => {
    const ep = new THREE.Mesh(epGeo, mats.paint);
    ep.name = 'PaintMesh_Endplate';
    ep.position.set(ex, wingY, wingZ);
    grp.add(ep);
  });

  const pylonH = wingY - deckY + 0.06;
  [-W * 0.21, W * 0.21].forEach((px) => {
    const py = new THREE.Mesh(new THREE.BoxGeometry(0.035, pylonH, 0.14), mats.carbon);
    py.position.set(px, deckY + pylonH * 0.5 - 0.02, wingZ + 0.03);
    py.rotation.x = d.wingType === 'swan_gt' ? -0.22 : 0.12;
    grp.add(py);
  });

  return grp;
}

function buildCarDetails(d, mats, root) {
  const L = d.length;
  const halfL = L * 0.5;
  const W = d.width;
  const halfW = W * 0.5;
  const H = d.height;

  const splitterPts = [
    new THREE.Vector3(-halfW * 0.68, 0.16, -halfL - 0.05),
    new THREE.Vector3(0, 0.16, -halfL - 0.11),
    new THREE.Vector3(halfW * 0.68, 0.16, -halfL - 0.05)
  ];
  const splitterLip = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(splitterPts), 16, 0.045, 8, false),
    mats.carbon
  );
  splitterLip.scale.set(1, 0.45, 1.4);
  root.add(splitterLip);

  if (d.hasCanards) {
    [-1, 1].forEach((side) => {
      const canard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.28), mats.carbon);
      canard.position.set(side * halfW * 0.78, 0.29, -halfL + 0.34);
      canard.rotation.z = side * 0.22;
      canard.rotation.y = side * -0.28;
      root.add(canard);
    });
  }

  [-1, 1].forEach((side) => {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.06, L * 0.44), mats.carbon);
    skirt.position.set(side * (halfW * d.waistPinch - 0.02), 0.17, 0.02);
    root.add(skirt);

    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.05), mats.carbon);
    stalk.position.set(side * (halfW * 0.78), H * 0.63, d.cabinOffsetZ - d.cabinLength * 0.24);
    stalk.rotation.z = side * 0.25;
    const housing = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), mats.paint);
    housing.name = 'PaintMesh_Mirror';
    housing.scale.set(1.2, 0.68, 1.45);
    housing.position.set(side * (halfW * 0.87), H * 0.66, d.cabinOffsetZ - d.cabinLength * 0.22);
    root.add(stalk, housing);
  });

  const diffBase = new THREE.Mesh(new THREE.BoxGeometry(W * 0.76, 0.15, 0.30), mats.carbon);
  diffBase.position.set(0, 0.22, halfL - 0.06);
  diffBase.rotation.x = 0.18;
  root.add(diffBase);
  for (let i = -2; i <= 2; i++) {
    const strake = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.16, 0.34), mats.carbon);
    strake.position.set(i * (W * 0.14), 0.21, halfL - 0.03);
    root.add(strake);
  }

  const rearGrille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.74, 0.22, 0.06), mats.grille);
  rearGrille.position.set(0, H * 0.45, halfL - 0.02);
  root.add(rearGrille);

  if (d.hasButtress) {
    [-1, 1].forEach((side) => {
      const bCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * halfW * 0.44, H * 0.94, d.cabinOffsetZ + d.cabinLength * 0.16),
        new THREE.Vector3(side * halfW * 0.56, H * 0.80, d.cabinOffsetZ + d.cabinLength * 0.42),
        new THREE.Vector3(side * halfW * 0.64, H * 0.66, halfL - 0.45)
      ]);
      const buttress = new THREE.Mesh(new THREE.TubeGeometry(bCurve, 12, 0.05, 8, false), mats.paint);
      buttress.name = 'PaintMesh_Buttress';
      buttress.scale.set(0.7, 1.1, 1.0);
      root.add(buttress);
    });
  }
  if (d.hasRoofScoop) {
    const scoop = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.52, 8).rotateX(Math.PI / 2), mats.carbon);
    scoop.scale.set(1.25, 0.65, 1.0);
    scoop.position.set(0, H + 0.03, d.cabinOffsetZ + 0.15);
    root.add(scoop);
  }
  if (d.hasSharkFin) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.18, 0.68), mats.carbon);
    fin.position.set(0, H * 0.85, d.cabinOffsetZ + d.cabinLength * 0.48);
    fin.rotation.x = -0.35;
    root.add(fin);
  }

  const hlZ = -halfL + 0.28;
  const hlX = halfW * 0.64;
  const hlY = 0.44;

  if (d.headlightStyle === 'cyber_bar') {
    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-hlX * 1.08, hlY, hlZ + 0.12),
      new THREE.Vector3(0, hlY - 0.03, -halfL + 0.04),
      new THREE.Vector3(hlX * 1.08, hlY, hlZ + 0.12)
    ]);
    const bar = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 20, 0.025, 8, false), mats.headlight);
    bar.name = 'Headlight_Bar';
    root.add(bar);
  } else {
    [-1, 1].forEach((side, idx) => {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mats.grille);
      pod.scale.set(1.5, 0.45, 2.2);
      pod.position.set(side * hlX, hlY, hlZ);
      pod.rotation.y = side * -0.25;
      root.add(pod);

      const drlPts = [
        new THREE.Vector3(side * (hlX - 0.12), hlY - 0.02, hlZ - 0.08),
        new THREE.Vector3(side * hlX, hlY + 0.01, hlZ),
        new THREE.Vector3(side * (hlX + 0.12), hlY + 0.06, hlZ + 0.14)
      ];
      const drl = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(drlPts), 10, 0.022, 6, false),
        mats.headlight
      );
      drl.name = `Headlight_${idx}`;
      root.add(drl);
    });
  }

  const tlZ = halfL - 0.01;
  const tlY = H * 0.56;
  if (d.taillightStyle === 'full_bar') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.04, 0.05), mats.taillight);
    bar.position.set(0, tlY, tlZ);
    bar.name = 'Taillight_Bar';
    root.add(bar);
  } else if (d.taillightStyle === 'twin_ring') {
    [-1, 1].forEach((side) => {
      [0.24, 0.36].forEach((rx, rIdx) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 18), mats.taillight);
        ring.position.set(side * halfW * rx * 2, tlY, tlZ);
        ring.name = `Taillight_${side}_${rIdx}`;
        root.add(ring);
      });
    });
  } else {
    [-1, 1].forEach((side, idx) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(W * 0.25, 0.045, 0.05), mats.taillight);
      blade.position.set(side * W * 0.28, tlY, tlZ);
      blade.rotation.z = side * 0.12;
      blade.name = `Taillight_${idx}`;
      root.add(blade);
    });
  }

  const exPositions = {
    quad_outboard: [[-0.56, 0.22, halfL], [-0.42, 0.22, halfL], [0.42, 0.22, halfL], [0.56, 0.22, halfL]],
    quad_high: [[-0.24, 0.42, halfL], [-0.10, 0.42, halfL], [0.10, 0.42, halfL], [0.24, 0.42, halfL]],
    twin_high_center: [[-0.14, 0.44, halfL], [0.14, 0.44, halfL]],
    twin_center_oval: [[-0.16, 0.24, halfL], [0.16, 0.24, halfL]]
  }[d.exhaustStyle] || [[-0.36, 0.24, halfL], [0.36, 0.24, halfL]];

  exPositions.forEach(([ex, ey, ez], idx) => {
    const tipGroup = new THREE.Group();
    tipGroup.name = `ExhaustTip_${idx}`;
    tipGroup.position.set(ex, ey, ez);

    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.058, 0.14, 14, 1, true).rotateX(Math.PI / 2),
      mats.chrome
    );
    const bore = new THREE.Mesh(new THREE.CircleGeometry(0.048, 12), mats.grille);
    bore.position.z = 0.02;
    tipGroup.add(pipe, bore);
    root.add(tipGroup);
  });
}

function buildCarGLBScene(carSpec) {
  const d = carSpec.design;
  const root = new THREE.Group();
  root.name = `Car_${carSpec.id}`;

  const chassis = new THREE.Group();
  chassis.name = 'ChassisGroup';
  root.add(chassis);

  const mats = {
    paint: new THREE.MeshPhysicalMaterial({
      name: 'CarPaintMat',
      color: new THREE.Color(carSpec.paintHex),
      metalness: 0.78,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 1.0
    }),
    carbon: new THREE.MeshStandardMaterial({ name: 'CarbonMat', color: 0x151820, metalness: 0.35, roughness: 0.42 }),
    glass: new THREE.MeshPhysicalMaterial({ name: 'CabinGlassMat', color: 0x060a14, metalness: 0.15, roughness: 0.05, clearcoat: 1.0, transparent: true, opacity: 0.88 }),
    grille: new THREE.MeshStandardMaterial({ name: 'GrilleMat', color: 0x090b10, metalness: 0.2, roughness: 0.75 }),
    tire: new THREE.MeshStandardMaterial({ name: 'TireMat', color: 0x12141a, metalness: 0.05, roughness: 0.86 }),
    rim: new THREE.MeshStandardMaterial({ name: 'RimMat', color: 0xdbeafe, metalness: 0.92, roughness: 0.16 }),
    darkMetal: new THREE.MeshStandardMaterial({ name: 'DarkMetalMat', color: 0x1e293b, metalness: 0.8, roughness: 0.32 }),
    brakeDisc: new THREE.MeshStandardMaterial({ name: 'BrakeDiscMat', color: 0x94a3b8, metalness: 0.88, roughness: 0.28 }),
    caliper: new THREE.MeshStandardMaterial({ name: 'CaliperMat', color: new THREE.Color(carSpec.paintHex), metalness: 0.55, roughness: 0.28 }),
    chrome: new THREE.MeshStandardMaterial({ name: 'ChromeMat', color: 0xf1f5f9, metalness: 0.96, roughness: 0.10 }),
    accent: new THREE.MeshStandardMaterial({ name: 'AccentMat', color: new THREE.Color(carSpec.accentHex || '#111827'), metalness: 0.6, roughness: 0.28 }),
    headlight: new THREE.MeshStandardMaterial({ name: 'HeadlightMat', color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 3.2, roughness: 0.1 }),
    taillight: new THREE.MeshStandardMaterial({ name: 'TaillightMat', color: 0xff1a33, emissive: 0xff0022, emissiveIntensity: 2.6, roughness: 0.15 })
  };

  const bodyMesh = new THREE.Mesh(buildSculptedBodyGeometry(d), mats.paint);
  bodyMesh.name = 'PaintMesh_Body';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  chassis.add(bodyMesh);

  const halfL = d.length * 0.5;
  const halfW = d.width * 0.5;
  const wr = d.wheelRadius || 0.35;
  const frontZ = -halfL + 0.215 * d.length;
  const rearZ = -halfL + 0.785 * d.length;

  const linerGeo = new THREE.CylinderGeometry(wr + 0.08, wr + 0.08, 0.36, 18, 1, false, 0, Math.PI);
  linerGeo.rotateZ(Math.PI / 2);
  [[-halfW * 0.78, frontZ], [halfW * 0.78, frontZ], [-halfW * 0.80, rearZ], [halfW * 0.80, rearZ]].forEach(([lx, lz]) => {
    const liner = new THREE.Mesh(linerGeo, mats.grille);
    liner.position.set(lx, wr, lz);
    chassis.add(liner);
  });

  const glassCanopy = new THREE.Mesh(buildCanopyGeometry(d, true), mats.glass);
  glassCanopy.name = 'CanopyGlass';
  chassis.add(glassCanopy);

  const roofCap = new THREE.Mesh(buildCanopyGeometry(d, false), mats.carbon);
  roofCap.scale.set(0.76, 1.01, 0.38);
  roofCap.position.set(0, 0.01, d.cabinOffsetZ * 0.25);
  roofCap.name = 'RoofPanel';
  chassis.add(roofCap);

  chassis.add(buildRearWing(d, mats));
  buildCarDetails(d, mats, chassis);

  const wheelWidth = 0.28;
  const wheelX = halfW - 0.15;
  [
    { name: 'FL', x: -wheelX, z: frontZ, left: true },
    { name: 'FR', x: wheelX, z: frontZ, left: false },
    { name: 'RL', x: -wheelX, z: rearZ, left: true },
    { name: 'RR', x: wheelX, z: rearZ, left: false }
  ].forEach((ws) => {
    const { steerPivot, spinGroup } = buildWheelAssembly(wr, wheelWidth, d.wheelStyle, ws.left, mats);
    steerPivot.name = `Steer_${ws.name}`;
    spinGroup.name = `Wheel_${ws.name}`;
    steerPivot.position.set(ws.x, wr, ws.z);
    root.add(steerPivot);
  });

  return root;
}

function exportToGLB(obj, outPath) {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      obj,
      (binary) => {
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.writeFileSync(outPath, Buffer.from(binary));
        resolve(binary.byteLength);
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

async function main() {
  for (const car of CARS) {
    const scene = buildCarGLBScene(car);
    const outPath = path.resolve('public/models/cars', `${car.id}.glb`);
    const bytes = await exportToGLB(scene, outPath);
    console.log(`Generated ${car.id}.glb (${(bytes / 1024).toFixed(1)} KB)`);
  }

  const trafficTemplates = [
    {
      id: 'traffic_sedan',
      paintHex: '#64748b',
      accentHex: '#1e293b',
      design: {
        length: 4.35, width: 1.86, height: 1.38,
        noseTaper: 0.78, waistPinch: 0.96, haunchFlare: 1.01,
        cabinOffsetZ: 0.1, cabinLength: 2.15, roofWidthRatio: 0.76,
        fenderCrest: 0.04, hoodDip: -0.02, wingType: 'lip',
        exhaustStyle: 'twin_center_oval', headlightStyle: 'twin_pod',
        taillightStyle: 'full_bar', wheelStyle: 'spoke_5_star', wheelRadius: 0.34,
        hasRoofScoop: false, hasSharkFin: false, hasCanards: false, hasButtress: false
      }
    },
    {
      id: 'traffic_suv',
      paintHex: '#475569',
      accentHex: '#0f172a',
      design: {
        length: 4.65, width: 2.00, height: 1.62,
        noseTaper: 0.82, waistPinch: 0.97, haunchFlare: 1.02,
        cabinOffsetZ: 0.25, cabinLength: 2.45, roofWidthRatio: 0.80,
        fenderCrest: 0.03, hoodDip: -0.04, wingType: 'lip',
        exhaustStyle: 'quad_outboard', headlightStyle: 'quad_halo',
        taillightStyle: 'blade_split', wheelStyle: 'deep_dish_6', wheelRadius: 0.38,
        hasRoofScoop: false, hasSharkFin: false, hasCanards: false, hasButtress: false
      }
    }
  ];

  for (const t of trafficTemplates) {
    const scene = buildCarGLBScene(t);
    const outPath = path.resolve('public/models/traffic', `${t.id}.glb`);
    const bytes = await exportToGLB(scene, outPath);
    console.log(`Generated ${t.id}.glb (${(bytes / 1024).toFixed(1)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
