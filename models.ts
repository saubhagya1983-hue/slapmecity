import * as THREE from 'three';
import { AnimalType, CityTheme, LandmarkType, TreeStyle, VehicleType } from './types';

export interface HumanoidRig {
  group: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
}

export interface HumanoidOptions {
  isPlayer?: boolean;
  shirtColor?: number;
  pantsColor?: number;
  skinColor?: number;
  hairColor?: number;
  hasCap?: boolean;
  capColor?: number;
  hasBackpack?: boolean;
  isSeated?: boolean;
}

export function createHumanoidModel(opts: HumanoidOptions = {}): HumanoidRig {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: opts.skinColor ?? 0xe0ac82,
    roughness: 0.65,
    metalness: 0.02,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: opts.shirtColor ?? (opts.isPlayer ? 0x2563eb : 0x475569),
    roughness: 0.82,
    metalness: 0.04,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: opts.pantsColor ?? (opts.isPlayer ? 0x1e293b : 0x334155),
    roughness: 0.88,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: opts.isPlayer ? 0xf8fafc : 0x18181b,
    roughness: 0.35,
    metalness: 0.1,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: opts.hairColor ?? 0x261c15,
    roughness: 0.9,
    metalness: 0.0,
  });

  // Pelvis / Hips (grounded via legs)
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.24), pantsMat);
  hips.position.y = 0.84;
  hips.castShadow = true;
  group.add(hips);

  // Legs (pivoted at hip y = 0.78)
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.12, 0.78, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.38, 10), pantsMat);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.058, 0.34, 10), pantsMat);
    shin.position.y = -0.54;
    shin.castShadow = true;
    legPivot.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.24), shoeMat);
    shoe.position.set(0, -0.735, 0.04);
    shoe.castShadow = true;
    legPivot.add(shoe);

    return legPivot;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  group.add(leftLeg, rightLeg);

  // Torso group pivoted at waist y = 0.92
  const torso = new THREE.Group();
  torso.position.y = 0.92;
  group.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.26), shirtMat);
  chest.position.y = 0.26;
  chest.castShadow = true;
  chest.receiveShadow = true;
  torso.add(chest);

  // Collar / Jacket Lapel Accent
  const accentMat = new THREE.MeshStandardMaterial({
    color: opts.isPlayer ? 0xf59e0b : 0xe2e8f0,
    roughness: 0.45,
    metalness: 0.15,
  });
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.275), accentMat);
  collar.position.set(0, 0.49, 0.005);
  torso.add(collar);

  if (opts.hasBackpack || opts.isPlayer) {
    const packMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.55,
      metalness: 0.12,
    });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.16), packMat);
    pack.position.set(0, 0.28, -0.19);
    pack.castShadow = true;
    torso.add(pack);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.02), accentMat);
    stripe.position.set(0, 0.34, -0.27);
    torso.add(stripe);
  }

  // Arms pivoted at shoulder y = 0.46 relative to torso
  const makeArm = (side: -1 | 1): { shoulder: THREE.Group; forearm: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.31, 0.46, 0);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.26, 10), shirtMat);
    upperArm.position.y = -0.13;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearm = new THREE.Group();
    forearm.position.y = -0.26;
    shoulder.add(forearm);

    const lowerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.24, 10), skinMat);
    lowerArm.position.y = -0.12;
    lowerArm.castShadow = true;
    forearm.add(lowerArm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.07), skinMat);
    hand.position.y = -0.26;
    hand.castShadow = true;
    forearm.add(hand);

    return { shoulder, forearm };
  };

  const lArm = makeArm(-1);
  const rArm = makeArm(1);
  torso.add(lArm.shoulder, rArm.shoulder);

  // Head pivoted at neck y = 0.56 relative to torso
  const head = new THREE.Group();
  head.position.y = 0.56;
  torso.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.1, 10), skinMat);
  neck.position.y = 0.02;
  head.add(neck);

  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), skinMat);
  cranium.position.y = 0.19;
  cranium.castShadow = true;
  head.add(cranium);

  // Eyes (so facing direction is unmistakable)
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.1 });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.02), eyeMat);
  eyeL.position.set(-0.055, 0.21, 0.13);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.055;
  head.add(eyeL, eyeR);

  // Hair or Cap
  if (opts.hasCap || opts.isPlayer) {
    const capMat = new THREE.MeshStandardMaterial({
      color: opts.capColor ?? (opts.isPlayer ? 0xf59e0b : 0xef4444),
      roughness: 0.65,
      metalness: 0.05,
    });
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.28), capMat);
    dome.position.set(0, 0.34, 0);
    dome.castShadow = true;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.03, 0.14), capMat);
    brim.position.set(0, 0.3, 0.17);
    head.add(dome, brim);
  } else {
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.28), hairMat);
    hairTop.position.set(0, 0.33, -0.01);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.18, 0.07), hairMat);
    hairBack.position.set(0, 0.23, -0.12);
    head.add(hairTop, hairBack);
  }

  if (opts.isSeated) {
    leftLeg.rotation.x = -Math.PI / 2.2;
    rightLeg.rotation.x = -Math.PI / 2.2;
    group.position.y = -0.35;
  }

  return {
    group,
    torso,
    head,
    leftArm: lArm.shoulder,
    rightArm: rArm.shoulder,
    rightForearm: rArm.forearm,
    leftLeg,
    rightLeg,
  };
}

export interface VehicleModelResult {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  length: number;
  width: number;
  height: number;
}

export function createVehicleModel(type: VehicleType, city: CityTheme): VehicleModelResult {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.2, metalness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.1, metalness: 0.8 });
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });

  const makeWheel = (radius: number, width: number, x: number, y: number, z: number) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(x, y, z);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 12), rimMat);
    rim.rotation.z = Math.PI / 2;
    wGroup.add(tire, rim);
    group.add(wGroup);
    wheels.push(wGroup);
  };

  if (type === 'car' || type === 'taxi') {
    const carPalette = [0x2563eb, 0xdc2626, 0x0f766e, 0xe2e8f0, 0x475569, 0x7c3aed];
    const bodyHex =
      type === 'taxi'
        ? city.taxiColor
        : carPalette[Math.floor(Math.random() * carPalette.length)];
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: bodyHex,
      roughness: 0.22,
      metalness: 0.6,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 4.1), paintMat);
    chassis.position.y = 0.62;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    group.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.58, 2.15), paintMat);
    cabin.position.set(0, 1.18, -0.15);
    cabin.castShadow = true;
    group.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 2.22), glassMat);
    windshield.position.set(0, 1.16, -0.15);
    group.add(windshield);

    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.18, 0.16), tireMat);
    bumperF.position.set(0, 0.36, 2.04);
    const bumperB = bumperF.clone();
    bumperB.position.z = -2.04;
    group.add(bumperF, bumperB);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headLightMat);
    hlL.position.set(-0.62, 0.66, 2.05);
    const hlR = hlL.clone();
    hlR.position.x = 0.62;
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), tailLightMat);
    tlL.position.set(-0.62, 0.66, -2.05);
    const tlR = tlL.clone();
    tlR.position.x = 0.62;
    group.add(hlL, hlR, tlL, tlR);

    if (type === 'taxi') {
      const signMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.7,
        roughness: 0.3,
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.24), signMat);
      sign.position.set(0, 1.56, -0.05);
      group.add(sign);
    }

    makeWheel(0.34, 0.24, -0.92, 0.34, 1.3);
    makeWheel(0.34, 0.24, 0.92, 0.34, 1.3);
    makeWheel(0.34, 0.24, -0.92, 0.34, -1.3);
    makeWheel(0.34, 0.24, 0.92, 0.34, -1.3);

    return { group, wheels, length: 4.3, width: 2.0, height: 1.7 };
  }

  if (type === 'bus') {
    const busMat = new THREE.MeshPhysicalMaterial({
      color: city.busColor,
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.5,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.3 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.35, 7.6), busMat);
    body.position.y = 1.62;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const windowBand = new THREE.Mesh(new THREE.BoxGeometry(2.49, 0.85, 7.1), glassMat);
    windowBand.position.set(0, 2.0, 0.1);
    group.add(windowBand);

    const roofAC1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.26, 1.6), trimMat);
    roofAC1.position.set(0, 2.92, 1.4);
    const roofAC2 = roofAC1.clone();
    roofAC2.position.z = -1.6;
    group.add(roofAC1, roofAC2);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), headLightMat);
    hlL.position.set(-0.82, 0.72, 3.81);
    const hlR = hlL.clone();
    hlR.position.x = 0.82;
    group.add(hlL, hlR);

    makeWheel(0.46, 0.28, -1.18, 0.46, 2.3);
    makeWheel(0.46, 0.28, 1.18, 0.46, 2.3);
    makeWheel(0.46, 0.28, -1.18, 0.46, -2.3);
    makeWheel(0.46, 0.28, 1.18, 0.46, -2.3);

    return { group, wheels, length: 7.8, width: 2.55, height: 3.1 };
  }

  if (type === 'motorcycle') {
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      roughness: 0.2,
      metalness: 0.7,
      clearcoat: 0.9,
    });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 1.2), rimMat);
    frame.position.set(0, 0.54, 0);
    frame.castShadow = true;
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.52), paintMat);
    tank.position.set(0, 0.82, 0.22);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.62), tireMat);
    seat.position.set(0, 0.76, -0.28);
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8), rimMat);
    fork.position.set(0, 0.68, 0.58);
    fork.rotation.x = -0.35;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.06), tireMat);
    handle.position.set(0, 0.98, 0.46);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), headLightMat);
    hl.position.set(0, 0.84, 0.68);
    group.add(frame, tank, seat, fork, handle, hl);

    makeWheel(0.32, 0.16, 0, 0.32, 0.68);
    makeWheel(0.32, 0.18, 0, 0.32, -0.68);
    return { group, wheels, length: 2.0, width: 0.75, height: 1.1 };
  }

  if (type === 'scooter') {
    const paintMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.3, metalness: 0.4 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 1.05), tireMat);
    deck.position.set(0, 0.32, 0);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.16), paintMat);
    shield.position.set(0, 0.62, 0.46);
    shield.rotation.x = -0.2;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.55), tireMat);
    seat.position.set(0, 0.66, -0.24);
    const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.58), paintMat);
    rearBody.position.set(0, 0.46, -0.26);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.08), rimMat);
    handle.position.set(0, 0.96, 0.4);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.06), headLightMat);
    hl.position.set(0, 0.78, 0.54);
    group.add(deck, shield, seat, rearBody, handle, hl);

    makeWheel(0.22, 0.14, 0, 0.22, 0.56);
    makeWheel(0.22, 0.14, 0, 0.22, -0.54);
    return { group, wheels, length: 1.65, width: 0.65, height: 1.05 };
  }

  // Bicycle
  const bikeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.65 });
  const bar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.76, 8), bikeMat);
  bar1.position.set(0, 0.58, 0);
  bar1.rotation.x = Math.PI / 2;
  const bar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 8), bikeMat);
  bar2.position.set(0, 0.54, -0.15);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.24), tireMat);
  saddle.position.set(0, 0.84, -0.18);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 8), rimMat);
  stem.position.set(0, 0.64, 0.42);
  stem.rotation.x = -0.25;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.04), tireMat);
  handle.position.set(0, 0.94, 0.35);
  group.add(bar1, bar2, saddle, stem, handle);

  const makeSpokeWheel = (zPos: number) => {
    const w = new THREE.Group();
    w.position.set(0, 0.32, zPos);
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.032, 8, 20), tireMat);
    torus.rotation.y = Math.PI / 2;
    torus.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 8), rimMat);
    hub.rotation.z = Math.PI / 2;
    w.add(torus, hub);
    group.add(w);
    wheels.push(w);
  };
  makeSpokeWheel(0.54);
  makeSpokeWheel(-0.54);

  return { group, wheels, length: 1.7, width: 0.55, height: 1.0 };
}

export interface AnimalRig {
  group: THREE.Group;
  legs: THREE.Mesh[];
  tail: THREE.Mesh;
}

export function createAnimalModel(type: AnimalType): AnimalRig {
  const group = new THREE.Group();
  const isDog = type === 'dog';
  const furColors = isDog ? [0xb47b44, 0xd4a373, 0x3b2f2f, 0xe5e0d8] : [0xf97316, 0x334155, 0xf1f5f9, 0x6b7280];
  const furMat = new THREE.MeshStandardMaterial({
    color: furColors[Math.floor(Math.random() * furColors.length)],
    roughness: 0.88,
    metalness: 0.0,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: isDog ? 0xef4444 : 0x38bdf8,
    roughness: 0.4,
    metalness: 0.2,
  });

  const scale = isDog ? 1.0 : 0.72;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28 * scale, 0.24 * scale, 0.56 * scale), furMat);
  body.position.set(0, 0.34 * scale, 0);
  body.castShadow = true;
  group.add(body);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.22 * scale, 0.12 * scale, 0.08 * scale), collarMat);
  collar.position.set(0, 0.42 * scale, 0.25 * scale);
  group.add(collar);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22 * scale, 0.2 * scale, 0.22 * scale), furMat);
  head.position.set(0, 0.48 * scale, 0.34 * scale);
  head.castShadow = true;
  group.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12 * scale, 0.1 * scale, 0.12 * scale), furMat);
  snout.position.set(0, 0.44 * scale, 0.47 * scale);
  group.add(snout);

  const earGeo = isDog ? new THREE.BoxGeometry(0.06 * scale, 0.12 * scale, 0.06 * scale) : new THREE.ConeGeometry(0.05 * scale, 0.1 * scale, 4);
  const earL = new THREE.Mesh(earGeo, furMat);
  earL.position.set(-0.09 * scale, isDog ? 0.54 * scale : 0.62 * scale, 0.33 * scale);
  const earR = earL.clone();
  earR.position.x = 0.09 * scale;
  group.add(earL, earR);

  const legs: THREE.Mesh[] = [];
  const legGeo = new THREE.CylinderGeometry(0.04 * scale, 0.032 * scale, 0.24 * scale, 8);
  const legCoords = [
    [-0.09, 0.18],
    [0.09, 0.18],
    [-0.09, -0.18],
    [0.09, -0.18],
  ];
  for (const [lx, lz] of legCoords) {
    const leg = new THREE.Mesh(legGeo, furMat);
    leg.position.set(lx * scale, 0.12 * scale, lz * scale);
    leg.castShadow = true;
    group.add(leg);
    legs.push(leg);
  }

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * scale, 0.02 * scale, 0.28 * scale, 6), furMat);
  tail.position.set(0, 0.44 * scale, -0.34 * scale);
  tail.rotation.x = isDog ? -0.7 : -0.4;
  group.add(tail);

  return { group, legs, tail };
}

export function createTreeModel(style: TreeStyle): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.92, metalness: 0.0 });

  if (style === 'palm') {
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e8540, roughness: 0.72, metalness: 0.02 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 4.6, 8), trunkMat);
    trunk.position.y = 2.3;
    trunk.castShadow = true;
    group.add(trunk);

    for (let i = 0; i < 6; i++) {
      const frond = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 2.2), leafMat);
      const angle = (i / 6) * Math.PI * 2;
      frond.position.set(Math.sin(angle) * 0.95, 4.5, Math.cos(angle) * 0.95);
      frond.rotation.y = angle;
      frond.rotation.x = 0.28;
      frond.castShadow = true;
      group.add(frond);
    }
    return group;
  }

  if (style === 'pine' || style === 'cypress') {
    const leafMat = new THREE.MeshStandardMaterial({
      color: style === 'cypress' ? 0x265933 : 0x2d6b3f,
      roughness: 0.85,
    });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.8, 8), trunkMat);
    trunk.position.y = 0.9;
    trunk.castShadow = true;
    group.add(trunk);

    const tiers = style === 'cypress' ? 2 : 3;
    for (let i = 0; i < tiers; i++) {
      const r = style === 'cypress' ? 0.85 - i * 0.2 : 1.55 - i * 0.35;
      const h = style === 'cypress' ? 2.8 : 1.9;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), leafMat);
      cone.position.y = 2.2 + i * 1.15;
      cone.castShadow = true;
      group.add(cone);
    }
    return group;
  }

  // Oak or Sakura
  const crownColor = style === 'sakura' ? 0xf9a8d4 : 0x3b7d3e;
  const crownMat = new THREE.MeshStandardMaterial({ color: crownColor, roughness: 0.78 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 2.2, 8), trunkMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  group.add(trunk);

  const mainCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 1), crownMat);
  mainCrown.position.y = 3.2;
  mainCrown.castShadow = true;
  const sub1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), crownMat);
  sub1.position.set(0.8, 2.8, 0.4);
  const sub2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), crownMat);
  sub2.position.set(-0.75, 2.9, -0.35);
  group.add(mainCrown, sub1, sub2);
  return group;
}

export function createLandmarkModel(type: LandmarkType, city: CityTheme): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.72, metalness: 0.05 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.8 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.22, metalness: 0.88 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: city.buildingGlass,
    roughness: 0.12,
    metalness: 0.4,
    clearcoat: 0.9,
  });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.25 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 });

  switch (type) {
    case 'eiffel': {
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x5c5346, roughness: 0.55, metalness: 0.65 });
      const legOffsets = [
        [-4.5, -4.5],
        [4.5, -4.5],
        [-4.5, 4.5],
        [4.5, 4.5],
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.1, 14, 6), ironMat);
        leg.position.set(lx * 0.62, 7, lz * 0.62);
        leg.lookAt(0, 22, 0);
        leg.rotateX(Math.PI / 2);
        leg.castShadow = true;
        group.add(leg);
      }
      const deck1 = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.2, 8.5), ironMat);
      deck1.position.y = 12;
      const mid = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.6, 18, 4), ironMat);
      mid.rotation.y = Math.PI / 4;
      mid.position.y = 21;
      const deck2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.0, 4.2), ironMat);
      deck2.position.y = 29;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.3, 18, 8), ironMat);
      spire.position.y = 38;
      group.add(deck1, mid, deck2, spire);
      break;
    }

    case 'big_ben': {
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 26, 5.6), stoneMat);
      shaft.position.y = 13;
      shaft.castShadow = true;
      const clockBox = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.2, 6.2), stoneMat);
      clockBox.position.y = 27.5;
      const dialMat = new THREE.MeshStandardMaterial({
        color: 0xfef9c3,
        emissive: 0xfef08a,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      });
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 6.35, 16), dialMat);
      dial.rotation.x = Math.PI / 2;
      dial.position.y = 27.5;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.3, 9.5, 4), steelMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 34.8;
      const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 3, 8), goldMat);
      finial.position.y = 40.5;
      group.add(shaft, clockBox, dial, roof, finial);
      break;
    }

    case 'tokyo_tower': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 6.5, 18, 4), redMat);
      base.rotation.y = Math.PI / 4;
      base.position.y = 9;
      const obs1 = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.0, 6.4), whiteMat);
      obs1.position.y = 18;
      const mid = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.7, 16, 4), whiteMat);
      mid.rotation.y = Math.PI / 4;
      mid.position.y = 26;
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.85, 12, 8), redMat);
      antenna.position.y = 39;
      group.add(base, obs1, mid, antenna);
      break;
    }

    case 'burj_khalifa': {
      const tiers = [
        { r: 5.5, h: 14, y: 7 },
        { r: 4.1, h: 14, y: 20 },
        { r: 2.8, h: 13, y: 32 },
        { r: 1.7, h: 11, y: 42 },
        { r: 0.8, h: 9, y: 51 },
      ];
      for (const t of tiers) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(t.r * 0.85, t.r, t.h, 6), glassMat);
        cyl.position.y = t.y;
        cyl.castShadow = true;
        group.add(cyl);
      }
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.55, 12, 8), steelMat);
      needle.position.y = 60;
      group.add(needle);
      break;
    }

    case 'marina_bay': {
      for (let i = -1; i <= 1; i++) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(3.4, 28, 3.8), glassMat);
        tower.position.set(i * 5.2, 14, 0);
        tower.castShadow = true;
        group.add(tower);
      }
      const skypark = new THREE.Mesh(new THREE.BoxGeometry(17.5, 1.8, 4.6), steelMat);
      skypark.position.set(0.6, 28.8, 0);
      const prow = new THREE.Mesh(new THREE.ConeGeometry(2.4, 5.0, 4), steelMat);
      prow.rotation.z = -Math.PI / 2;
      prow.position.set(10.5, 28.8, 0);
      group.add(skypark, prow);
      break;
    }

    case 'opera_house': {
      const podium = new THREE.Mesh(new THREE.BoxGeometry(16, 2.2, 11), stoneMat);
      podium.position.y = 1.1;
      group.add(podium);
      const sails = [
        { x: -4.2, z: -1, s: 1.0 },
        { x: 0, z: -1.5, s: 1.25 },
        { x: 4.2, z: 0.5, s: 0.9 },
      ];
      for (const sail of sails) {
        const shell = new THREE.Mesh(new THREE.ConeGeometry(3.2 * sail.s, 9.5 * sail.s, 6, 1, false, 0, Math.PI), whiteMat);
        shell.position.set(sail.x, 2.2 + 4.2 * sail.s, sail.z);
        shell.rotation.z = -0.18;
        shell.castShadow = true;
        group.add(shell);
      }
      break;
    }

    case 'cn_tower':
    case 'seoul_tower':
    case 'tv_tower_berlin': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.2, 24, 12), whiteMat);
      base.position.y = 12;
      base.castShadow = true;
      const pod =
        type === 'tv_tower_berlin'
          ? new THREE.Mesh(new THREE.SphereGeometry(3.6, 18, 18), steelMat)
          : new THREE.Mesh(new THREE.CylinderGeometry(4.0, 3.2, 3.6, 16), steelMat);
      pod.position.y = 25.5;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.7, 14, 8), type === 'seoul_tower' ? redMat : whiteMat);
      spire.position.y = 34;
      group.add(base, pod, spire);
      break;
    }

    case 'colosseum': {
      const outer = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.8, 8.5, 20, 1, true), stoneMat);
      outer.position.y = 4.25;
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 8.5, 20, 1, true), stoneMat);
      inner.position.y = 4.25;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(8.4, 1.1, 8, 20), stoneMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 8.5;
      group.add(outer, inner, rim);
      break;
    }

    case 'stupa_pagoda': {
      const base = new THREE.Mesh(new THREE.BoxGeometry(12, 2.2, 12), whiteMat);
      base.position.y = 1.1;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(5.2, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), whiteMat);
      dome.position.y = 2.2;
      const harmika = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.0, 2.6), goldMat);
      harmika.position.y = 8.2;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.4, 5.2, 12), goldMat);
      spire.position.y = 11.8;
      group.add(base, dome, harmika, spire);
      break;
    }

    case 'gateway_india': {
      const pierL = new THREE.Mesh(new THREE.BoxGeometry(3.4, 11.5, 4.2), stoneMat);
      pierL.position.set(-4.2, 5.75, 0);
      const pierR = pierL.clone();
      pierR.position.x = 4.2;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(12.2, 3.6, 4.2), stoneMat);
      lintel.position.set(0, 11.8, 0);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), stoneMat);
      dome.position.set(0, 13.6, 0);
      const turretL = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 3.2, 8), stoneMat);
      turretL.position.set(-4.8, 15.0, 0);
      const turretR = turretL.clone();
      turretR.position.x = 4.8;
      group.add(pierL, pierR, lintel, dome, turretL, turretR);
      break;
    }

    case 'canal_windmill': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 11, 8), stoneMat);
      base.position.y = 5.5;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.2, 8), redMat);
      cap.position.y = 12.6;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 8), steelMat);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(0, 10.2, 2.4);
      const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 10.5, 0.15), whiteMat);
      blade1.position.set(0, 10.2, 2.8);
      blade1.rotation.z = Math.PI / 4;
      const blade2 = blade1.clone();
      blade2.rotation.z = -Math.PI / 4;
      group.add(base, cap, hub, blade1, blade2);
      break;
    }

    case 'galata_mosque': {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(12, 7.5, 12), stoneMat);
      hall.position.y = 3.75;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(5.2, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), steelMat);
      dome.position.y = 7.5;
      const offsets = [
        [-6.4, -6.4],
        [6.4, -6.4],
        [-6.4, 6.4],
        [6.4, 6.4],
      ];
      for (const [mx, mz] of offsets) {
        const min = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 16, 10), whiteMat);
        min.position.set(mx, 8, mz);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.4, 10), goldMat);
        tip.position.set(mx, 17.2, mz);
        group.add(min, tip);
      }
      group.add(hall, dome);
      break;
    }

    case 'sagrada':
    case 'wat_arun': {
      const mat = type === 'wat_arun' ? goldMat : stoneMat;
      const base = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 10), mat);
      base.position.y = 4;
      group.add(base);
      const positions = [
        [0, 0, 26, 2.0],
        [-3.2, -3.2, 18, 1.3],
        [3.2, -3.2, 18, 1.3],
        [-3.2, 3.2, 18, 1.3],
        [3.2, 3.2, 18, 1.3],
      ];
      for (const [sx, sz, h, r] of positions) {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), mat);
        spire.position.set(sx, 8 + h / 2, sz);
        spire.castShadow = true;
        group.add(spire);
      }
      break;
    }

    case 'palm_observatory': {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(14, 4.5, 8), whiteMat);
      hall.position.y = 2.25;
      const domeMain = new THREE.Mesh(new THREE.SphereGeometry(3.4, 18, 14, 0, Math.PI * 2, 0, Math.PI / 2), steelMat);
      domeMain.position.set(0, 4.5, 0);
      const domeL = new THREE.Mesh(new THREE.SphereGeometry(2.0, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), steelMat);
      domeL.position.set(-5.0, 4.5, 0);
      const domeR = domeL.clone();
      domeR.position.x = 5.0;
      group.add(hall, domeMain, domeL, domeR);
      break;
    }

    default: {
      // empire_state, ifc_hk, willis_tower — stepped art-deco / modernist skyscraper spire
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(10, 16, 10), stoneMat);
      p1.position.y = 8;
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 14, 7.2), glassMat);
      p2.position.y = 23;
      const p3 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 10, 4.4), stoneMat);
      p3.position.y = 35;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.8, 12, 8), steelMat);
      spire.position.y = 46;
      group.add(p1, p2, p3, spire);
      break;
    }
  }

  return group;
}
