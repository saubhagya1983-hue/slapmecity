import * as THREE from 'three';
import {
  AnimalType,
  CityTheme,
  PedestrianLabelType,
  VehicleType,
} from './types';
import {
  createAsphaltTexture,
  createContactShadowTexture,
  createFacadeTexture,
  createGrassTexture,
  createPedestrianLabelTexture,
  createSidewalkTexture,
} from './textures';
import {
  AnimalRig,
  createAnimalModel,
  createLandmarkModel,
  createTreeModel,
  createVehicleModel,
  HumanoidRig,
  createHumanoidModel,
} from './models';

export const BLOCK_STRIDE = 44;
export const ROAD_WIDTH = 12;
export const SIDEWALK_SIZE = BLOCK_STRIDE - ROAD_WIDTH; // 32
export const SIDEWALK_HEIGHT = 0.14;
export const WORLD_BOUND = 112;

export const ROAD_COORDS = [-110, -66, -22, 22, 66, 110];
export const BLOCK_INDICES = [-2, -1, 0, 1, 2];

export interface BoxObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  kind: 'building' | 'vehicle' | 'prop';
}

export interface PedestrianActor {
  id: string;
  labelType: PedestrianLabelType;
  slapped: boolean;
  rig: HumanoidRig;
  labelSprite: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  contactShadow: THREE.Mesh;
  position: THREE.Vector3;
  rotationY: number;
  speed: number;
  walkPhase: number;
  homePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  idleTimer: number;
  reactionTimer: number;
  reactionKind: 'none' | 'happy_recoil' | 'angry_shake';
  isStationaryVehicleUser: boolean;
}

export interface MovingVehicleActor {
  type: VehicleType;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  axis: 'x' | 'z';
  dir: 1 | -1;
  laneCoord: number;
  posCoord: number;
  baseSpeed: number;
  currentSpeed: number;
  length: number;
  width: number;
  stoppedForInteraction: boolean;
}

export interface AnimalActor {
  type: AnimalType;
  rig: AnimalRig;
  position: THREE.Vector3;
  rotationY: number;
  speed: number;
  phase: number;
  homePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  pauseTimer: number;
}

export interface TrafficLightNode {
  redMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
  axis: 'x' | 'z';
}

export interface BuiltCityWorld {
  root: THREE.Group;
  obstacles: BoxObstacle[];
  pedestrians: PedestrianActor[];
  vehicles: MovingVehicleActor[];
  animals: AnimalActor[];
  trafficLights: TrafficLightNode[];
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

export function groundHeightAt(x: number, z: number): number {
  for (const rc of ROAD_COORDS) {
    if (Math.abs(x - rc) < ROAD_WIDTH * 0.5 || Math.abs(z - rc) < ROAD_WIDTH * 0.5) {
      return 0;
    }
  }
  return SIDEWALK_HEIGHT;
}

export function isOnRoad(x: number, z: number): boolean {
  for (const rc of ROAD_COORDS) {
    if (Math.abs(x - rc) < ROAD_WIDTH * 0.5 || Math.abs(z - rc) < ROAD_WIDTH * 0.5) {
      return true;
    }
  }
  return false;
}

export function buildCityWorld(
  city: CityTheme,
  level: number,
  anisotropy: number,
  highQuality: boolean
): BuiltCityWorld {
  const root = new THREE.Group();
  const obstacles: BoxObstacle[] = [];
  const pedestrians: PedestrianActor[] = [];
  const vehicles: MovingVehicleActor[] = [];
  const animals: AnimalActor[] = [];
  const trafficLights: TrafficLightNode[] = [];

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const isNightOrDusk = city.timeOfDay === 'night' || city.timeOfDay === 'dusk';

  // 1. Expansive Asphalt Ground (extends way into horizon fog so no floating void)
  const asphaltTex = trackTex(createAsphaltTexture(city, anisotropy));
  const roadGeo = trackGeo(new THREE.PlaneGeometry(760, 760));
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  const groundMesh = new THREE.Mesh(roadGeo, roadMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // 2. Shared Sidewalk, Grass, Curb, and Facade Materials
  const sidewalkTex = trackTex(createSidewalkTexture(city, anisotropy));
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.82,
      metalness: 0.04,
    })
  );
  const curbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: city.curbColor,
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  const grassTex = trackTex(createGrassTexture(city, anisotropy));
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: 0.92,
      metalness: 0.0,
    })
  );

  // Facade material pool (6 variations)
  const facadeMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 6; i++) {
    const wall = city.buildingWalls[i % city.buildingWalls.length];
    const accent = city.buildingAccents[i % city.buildingAccents.length];
    const tex = trackTex(
      createFacadeTexture(wall, city.buildingGlass, accent, city.windowStyle, isNightOrDusk, anisotropy)
    );
    facadeMats.push(
      trackMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: city.windowStyle === 'curtain' ? 0.35 : 0.72,
          metalness: city.windowStyle === 'curtain' ? 0.45 : 0.08,
        })
      )
    );
  }
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.65,
      metalness: 0.25,
    })
  );

  // 3. Instanced Road Lane Markings & Crosswalks
  const dashGeo = trackGeo(new THREE.PlaneGeometry(0.32, 3.2));
  const laneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: city.laneColor,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const dashMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (const rc of ROAD_COORDS) {
    for (let d = -120; d <= 120; d += 8) {
      // Skip inside intersections
      const nearIntersection = ROAD_COORDS.some((other) => Math.abs(d - other) < 7);
      if (nearIntersection) continue;

      // Z-aligned road dashes
      dummy.position.set(rc, 0.025, d);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      dashMatrices.push(dummy.matrix.clone());

      // X-aligned road dashes
      dummy.position.set(d, 0.025, rc);
      dummy.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      dummy.updateMatrix();
      dashMatrices.push(dummy.matrix.clone());
    }
  }
  if (dashMatrices.length > 0) {
    const dashInst = new THREE.InstancedMesh(dashGeo, laneMat, dashMatrices.length);
    dashMatrices.forEach((m, i) => dashInst.setMatrixAt(i, m));
    dashInst.instanceMatrix.needsUpdate = true;
    dashInst.computeBoundingSphere();
    root.add(dashInst);
  }

  // Crosswalks
  const stripeGeo = trackGeo(new THREE.PlaneGeometry(0.55, 2.6));
  const stripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: city.crosswalkColor,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const stripeMatrices: THREE.Matrix4[] = [];
  for (const rx of ROAD_COORDS) {
    for (const rz of ROAD_COORDS) {
      if (Math.abs(rx) > 80 || Math.abs(rz) > 80) continue;
      for (let s = -4; s <= 4; s += 1.4) {
        // North/South crosswalks
        for (const side of [-1, 1]) {
          dummy.position.set(rx + s, 0.03, rz + side * 7.6);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.updateMatrix();
          stripeMatrices.push(dummy.matrix.clone());
        }
        // East/West crosswalks
        for (const side of [-1, 1]) {
          dummy.position.set(rx + side * 7.6, 0.03, rz + s);
          dummy.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
          dummy.updateMatrix();
          stripeMatrices.push(dummy.matrix.clone());
        }
      }
    }
  }
  if (stripeMatrices.length > 0) {
    const stripeInst = new THREE.InstancedMesh(stripeGeo, stripeMat, stripeMatrices.length);
    stripeMatrices.forEach((m, i) => stripeInst.setMatrixAt(i, m));
    stripeInst.instanceMatrix.needsUpdate = true;
    stripeInst.computeBoundingSphere();
    root.add(stripeInst);
  }

  // 4. Build 5x5 City Blocks
  const blockSlabGeo = trackGeo(new THREE.BoxGeometry(SIDEWALK_SIZE, SIDEWALK_HEIGHT, SIDEWALK_SIZE));
  const parkSpawnPoints: THREE.Vector3[] = [];
  const sidewalkSpawnPoints: THREE.Vector3[] = [];
  const benchMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.75 }));
  const metalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.75 }));
  const bulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: isNightOrDusk ? 1.4 : 0.35,
      roughness: 0.2,
    })
  );

  // Streetlight helper
  const addStreetlight = (x: number, z: number, yaw: number) => {
    const g = new THREE.Group();
    g.position.set(x, SIDEWALK_HEIGHT, z);
    g.rotation.y = yaw;
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 8)), metalMat);
    pole.position.y = 2.6;
    pole.castShadow = highQuality;
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.1, 1.3)), metalMat);
    arm.position.set(0, 5.1, 0.55);
    const lamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.44)), bulbMat);
    lamp.position.set(0, 5.02, 1.1);
    g.add(pole, arm, lamp);
    root.add(g);
  };

  // Bench helper
  const addBench = (x: number, z: number, yaw: number) => {
    const g = new THREE.Group();
    g.position.set(x, SIDEWALK_HEIGHT, z);
    g.rotation.y = yaw;
    const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 0.12, 0.55)), benchMat);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 0.45, 0.1)), benchMat);
    back.position.set(0, 0.72, -0.24);
    const legL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.45, 0.5)), metalMat);
    legL.position.set(-0.75, 0.225, 0);
    const legR = legL.clone();
    legR.position.x = 0.75;
    g.add(seat, back, legL, legR);
    root.add(g);
    obstacles.push({ minX: x - 0.95, maxX: x + 0.95, minZ: z - 0.45, maxZ: z + 0.45, maxY: 1.1, kind: 'prop' });
  };

  for (const bx of BLOCK_INDICES) {
    for (const bz of BLOCK_INDICES) {
      const cx = bx * BLOCK_STRIDE;
      const cz = bz * BLOCK_STRIDE;

      // Sidewalk platform
      const slab = new THREE.Mesh(blockSlabGeo, sidewalkMat);
      slab.position.set(cx, SIDEWALK_HEIGHT / 2, cz);
      slab.receiveShadow = true;
      root.add(slab);

      // Streetlights at corners of each block
      addStreetlight(cx - 14.5, cz - 14.5, Math.PI * 0.25);
      addStreetlight(cx + 14.5, cz + 14.5, -Math.PI * 0.75);

      // Sidewalk perimeter spawn points
      for (const offset of [-13.4, 13.4]) {
        sidewalkSpawnPoints.push(new THREE.Vector3(cx + offset, SIDEWALK_HEIGHT, cz - 7));
        sidewalkSpawnPoints.push(new THREE.Vector3(cx + offset, SIDEWALK_HEIGHT, cz + 7));
        sidewalkSpawnPoints.push(new THREE.Vector3(cx - 7, SIDEWALK_HEIGHT, cz + offset));
        sidewalkSpawnPoints.push(new THREE.Vector3(cx + 7, SIDEWALK_HEIGHT, cz + offset));
      }

      const isCentralPlaza = bx === 0 && bz === 0;
      const isPocketPark =
        !isCentralPlaza &&
        ((bx === -1 && bz === 1) ||
          (bx === 1 && bz === -1) ||
          (level >= 2 && bx === -2 && bz === -1) ||
          (level >= 3 && bx === 2 && bz === 1));

      if (isCentralPlaza) {
        // Central Park + City Landmark
        const lawn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 0.04, 24)), grassMat);
        lawn.position.set(cx, SIDEWALK_HEIGHT + 0.02, cz);
        lawn.receiveShadow = true;
        root.add(lawn);

        // Paved central cross walkways
        const walk1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.5, 0.05, 31)), sidewalkMat);
        walk1.position.set(cx, SIDEWALK_HEIGHT + 0.025, cz);
        const walk2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(31, 0.05, 5.5)), sidewalkMat);
        walk2.position.set(cx, SIDEWALK_HEIGHT + 0.025, cz);
        root.add(walk1, walk2);

        // Iconic Landmark
        const landmark = createLandmarkModel(city.landmarkType, city);
        landmark.position.set(cx, SIDEWALK_HEIGHT + 0.04, cz - 2);
        landmark.scale.setScalar(0.55);
        root.add(landmark);
        obstacles.push({
          minX: cx - 5.2,
          maxX: cx + 5.2,
          minZ: cz - 7.2,
          maxZ: cz + 3.2,
          maxY: 28,
          kind: 'building',
        });

        // Plaza trees & benches
        const cornerTrees = [
          [-9.5, -9.5],
          [9.5, -9.5],
          [-9.5, 9.5],
          [9.5, 9.5],
        ];
        for (const [tx, tz] of cornerTrees) {
          const tree = createTreeModel(city.treeStyle);
          tree.position.set(cx + tx, SIDEWALK_HEIGHT + 0.04, cz + tz);
          root.add(tree);
          obstacles.push({
            minX: cx + tx - 0.55,
            maxX: cx + tx + 0.55,
            minZ: cz + tz - 0.55,
            maxZ: cz + tz + 0.55,
            maxY: 5,
            kind: 'prop',
          });
        }
        addBench(cx - 5.2, cz + 7.5, 0);
        addBench(cx + 5.2, cz + 7.5, 0);
        parkSpawnPoints.push(
          new THREE.Vector3(cx - 6, SIDEWALK_HEIGHT + 0.04, cz + 10),
          new THREE.Vector3(cx + 6, SIDEWALK_HEIGHT + 0.04, cz + 10),
          new THREE.Vector3(cx - 10, SIDEWALK_HEIGHT + 0.04, cz),
          new THREE.Vector3(cx + 10, SIDEWALK_HEIGHT + 0.04, cz)
        );
      } else if (isPocketPark) {
        // Neighborhood Green Park
        const lawn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(25, 0.04, 25)), grassMat);
        lawn.position.set(cx, SIDEWALK_HEIGHT + 0.02, cz);
        lawn.receiveShadow = true;
        root.add(lawn);

        for (let t = 0; t < 4; t++) {
          const angle = (t / 4) * Math.PI * 2 + 0.5;
          const tx = cx + Math.cos(angle) * 7.5;
          const tz = cz + Math.sin(angle) * 7.5;
          const tree = createTreeModel(city.treeStyle);
          tree.position.set(tx, SIDEWALK_HEIGHT + 0.04, tz);
          root.add(tree);
          obstacles.push({ minX: tx - 0.5, maxX: tx + 0.5, minZ: tz - 0.5, maxZ: tz + 0.5, maxY: 5, kind: 'prop' });
        }
        addBench(cx, cz - 3.5, 0);
        addBench(cx, cz + 3.5, Math.PI);
        parkSpawnPoints.push(
          new THREE.Vector3(cx - 4, SIDEWALK_HEIGHT + 0.04, cz - 5),
          new THREE.Vector3(cx + 4, SIDEWALK_HEIGHT + 0.04, cz + 5),
          new THREE.Vector3(cx - 6, SIDEWALK_HEIGHT + 0.04, cz + 4),
          new THREE.Vector3(cx + 6, SIDEWALK_HEIGHT + 0.04, cz - 4)
        );
      } else {
        // Urban Commercial / Residential Building Block (2x2 buildings per block with central alley)
        const subOffsets = [
          [-6.2, -6.2],
          [6.2, -6.2],
          [-6.2, 6.2],
          [6.2, 6.2],
        ];
        for (let s = 0; s < subOffsets.length; s++) {
          const [ox, oz] = subOffsets[s];
          const bw = 9.4 + ((Math.abs(bx * 7 + bz * 3 + s) % 3) * 0.7);
          const bd = 9.4 + ((Math.abs(bx * 5 + bz * 11 + s) % 3) * 0.7);
          const distFromCenter = Math.hypot(bx, bz);
          const baseH = distFromCenter <= 1.5 ? 20 : 12;
          const bh = baseH + ((Math.abs(bx * 13 + bz * 17 + s * 7) % 5) * 6) + Math.min(12, level * 1.5);

          const matIdx = Math.abs(bx * 3 + bz * 5 + s) % facadeMats.length;
          const bGroup = new THREE.Group();
          bGroup.position.set(cx + ox, SIDEWALK_HEIGHT, cz + oz);

          // Main tower / building body
          const bodyGeo = trackGeo(new THREE.BoxGeometry(bw, bh, bd));
          const bodyMesh = new THREE.Mesh(bodyGeo, facadeMats[matIdx]);
          bodyMesh.position.y = bh / 2;
          bodyMesh.castShadow = highQuality;
          bodyMesh.receiveShadow = true;
          bGroup.add(bodyMesh);

          // Ground-floor awning / shopfront accent
          const awningCol = city.buildingAccents[(s + Math.abs(bx)) % city.buildingAccents.length];
          const awningMat = trackMat(new THREE.MeshStandardMaterial({ color: awningCol, roughness: 0.55 }));
          const awning = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw + 0.5, 0.38, bd + 0.5)), awningMat);
          awning.position.y = 3.2;
          bGroup.add(awning);

          // Distinct city roof silhouette
          if (city.roofStyle === 'spire' && bh > 24) {
            const crown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw * 0.62, 3.2, bd * 0.62)), roofMat);
            crown.position.y = bh + 1.6;
            const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.35, 6.5, 8)), metalMat);
            spire.position.y = bh + 6.2;
            bGroup.add(crown, spire);
          } else if (city.roofStyle === 'mansard') {
            const mansard = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(bw * 0.45, bw * 0.68, 2.8, 4)), roofMat);
            mansard.rotation.y = Math.PI / 4;
            mansard.position.y = bh + 1.4;
            bGroup.add(mansard);
          } else if (city.roofStyle === 'pagoda') {
            const eave1 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(bw * 0.78, 2.4, 4)), awningMat);
            eave1.rotation.y = Math.PI / 4;
            eave1.position.y = bh + 1.2;
            bGroup.add(eave1);
          } else if (city.roofStyle === 'dome') {
            const dome = new THREE.Mesh(
              trackGeo(new THREE.SphereGeometry(bw * 0.34, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
              roofMat
            );
            dome.position.y = bh;
            bGroup.add(dome);
          } else {
            const hvac = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw * 0.45, 1.2, bd * 0.45)), roofMat);
            hvac.position.y = bh + 0.6;
            bGroup.add(hvac);
          }

          root.add(bGroup);
          obstacles.push({
            minX: cx + ox - bw / 2,
            maxX: cx + ox + bw / 2,
            minZ: cz + oz - bd / 2,
            maxZ: cz + oz + bd / 2,
            maxY: SIDEWALK_HEIGHT + bh,
            kind: 'building',
          });
        }

        // Sidewalk trees along outer edges
        if ((Math.abs(bx) + Math.abs(bz)) % 2 === 0) {
          const tree = createTreeModel(city.treeStyle);
          tree.position.set(cx, SIDEWALK_HEIGHT, cz + 14.2);
          root.add(tree);
        }
      }
    }
  }

  // 5. Outer Skyline Horizon Ring (prevents empty edge void)
  const outerGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const outerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: city.buildingWalls[0],
      roughness: 0.75,
      metalness: 0.15,
    })
  );
  const outerMatrices: THREE.Matrix4[] = [];
  for (let angle = 0; angle < Math.PI * 2; angle += 0.14) {
    for (const dist of [136, 168, 204]) {
      const ox = Math.cos(angle) * dist + (Math.sin(angle * 3) * 8);
      const oz = Math.sin(angle) * dist + (Math.cos(angle * 5) * 8);
      const h = 18 + Math.abs(Math.sin(angle * 7 + dist)) * 38;
      const w = 12 + Math.abs(Math.cos(angle * 4)) * 10;
      dummy.position.set(ox, h / 2, oz);
      dummy.rotation.set(0, angle, 0);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      outerMatrices.push(dummy.matrix.clone());
    }
  }
  const outerInst = new THREE.InstancedMesh(outerGeo, outerMat, outerMatrices.length);
  outerMatrices.forEach((m, i) => outerInst.setMatrixAt(i, m));
  outerInst.instanceMatrix.needsUpdate = true;
  outerInst.computeBoundingSphere();
  root.add(outerInst);

  // 6. Traffic Lights at Main Intersections
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 }));
  for (const rx of [-22, 22]) {
    for (const rz of [-22, 22]) {
      const tlGroup = new THREE.Group();
      tlGroup.position.set(rx + 6.4, SIDEWALK_HEIGHT, rz + 6.4);
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.12, 4.4, 8)), poleMat);
      post.position.y = 2.2;
      const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 1.1, 0.45)), poleMat);
      box.position.y = 4.1;
      const redMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9 })
      );
      const greenMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.1 })
      );
      const redLens = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 8, 8)), redMat);
      redLens.position.set(0, 4.35, 0.22);
      const greenLens = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 8, 8)), greenMat);
      greenLens.position.set(0, 3.85, 0.22);
      tlGroup.add(post, box, redLens, greenLens);
      root.add(tlGroup);
      trafficLights.push({ redMat, greenMat, axis: 'z' });
    }
  }

  // 7. Stationary Parked Vehicles + Eligible Characters Standing Beside or Seated On Them
  const contactShadowTex = trackTex(createContactShadowTexture());
  const contactShadowGeo = trackGeo(new THREE.PlaneGeometry(1.1, 1.1));
  const labelGeoUnused = null;
  void labelGeoUnused;

  const greenLabelTex = trackTex(createPedestrianLabelTexture('SLAP_ME', 'green'));
  const yellowLabelTex = trackTex(createPedestrianLabelTexture('SLAP_ME', 'yellow'));
  const redLabelTex = trackTex(createPedestrianLabelTexture('DO_NOT_SLAP_ME'));

  const outfitColors = [0x2563eb, 0x0d9488, 0xe11d48, 0x7c3aed, 0xd97706, 0x334155, 0x16a34a, 0xdb2777];
  const pantsColors = [0x1e293b, 0x334155, 0x3f3f46, 0x1e3a8a, 0x4b5563];
  const skinColors = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
  const hairColors = [0x1c1917, 0x451a03, 0x78350f, 0xd97706, 0x6b7280];

  const spawnPedestrian = (
    id: string,
    labelType: PedestrianLabelType,
    pos: THREE.Vector3,
    isSeated: boolean,
    isStationaryVehicleUser: boolean
  ) => {
    const idx = pedestrians.length;
    const rig = createHumanoidModel({
      shirtColor: outfitColors[idx % outfitColors.length],
      pantsColor: pantsColors[idx % pantsColors.length],
      skinColor: skinColors[idx % skinColors.length],
      hairColor: hairColors[idx % hairColors.length],
      hasCap: idx % 4 === 0,
      capColor: outfitColors[(idx + 3) % outfitColors.length],
      isSeated,
    });
    rig.group.position.copy(pos);
    root.add(rig.group);

    // Label sprite floating above head
    const tex =
      labelType === 'SLAP_ME'
        ? idx % 2 === 0
          ? greenLabelTex
          : yellowLabelTex
        : redLabelTex;
    const labelMat = trackMat(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthTest: true,
        depthWrite: false,
      })
    );
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.position.set(0, isSeated ? 2.15 : 2.45, 0);
    labelSprite.scale.set(2.05, 0.58, 1);
    rig.group.add(labelSprite);

    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      })
    );
    const contactShadow = new THREE.Mesh(contactShadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(pos.x, pos.y + 0.02, pos.z);
    root.add(contactShadow);

    const wanderTarget = pos.clone();
    if (!isStationaryVehicleUser) {
      wanderTarget.x += (Math.random() - 0.5) * 8;
      wanderTarget.z += (Math.random() - 0.5) * 8;
    }

    pedestrians.push({
      id,
      labelType,
      slapped: false,
      rig,
      labelSprite,
      labelMat,
      contactShadow,
      position: pos.clone(),
      rotationY: Math.random() * Math.PI * 2,
      speed: isStationaryVehicleUser ? 0 : 1.35 + Math.random() * 0.75,
      walkPhase: Math.random() * Math.PI * 2,
      homePos: pos.clone(),
      targetPos: wanderTarget,
      idleTimer: Math.random() * 1.5,
      reactionTimer: 0,
      reactionKind: 'none',
      isStationaryVehicleUser,
    });
  };

  // Stationary parked vehicles with riders/bystanders
  const parkedVehicleSpots: { x: number; z: number; yaw: number; vType: VehicleType; seated: boolean }[] = [
    { x: -15.5, z: 12, yaw: 0, vType: 'scooter', seated: true },
    { x: 15.5, z: -10, yaw: Math.PI, vType: 'motorcycle', seated: true },
    { x: -28.5, z: -14, yaw: Math.PI / 2, vType: 'car', seated: false },
    { x: 28.5, z: 14, yaw: -Math.PI / 2, vType: 'bicycle', seated: true },
    { x: -15.5, z: -32, yaw: 0, vType: 'taxi', seated: false },
    { x: 15.5, z: 32, yaw: Math.PI, vType: 'scooter', seated: true },
    { x: -58, z: 15.5, yaw: Math.PI / 2, vType: 'motorcycle', seated: true },
    { x: 58, z: -15.5, yaw: -Math.PI / 2, vType: 'bicycle', seated: true },
  ];

  const targetGoal = 10 * level; // Level 1 = 10, Level 2 = 20, Level N = 10*N
  const doNotSlapCount = Math.min(65, 6 + level * 5);

  let slapTargetsSpawned = 0;
  let decoysSpawned = 0;

  for (let i = 0; i < parkedVehicleSpots.length; i++) {
    const spot = parkedVehicleSpots[i];
    const vModel = createVehicleModel(spot.vType, city);
    vModel.group.position.set(spot.x, 0, spot.z);
    vModel.group.rotation.y = spot.yaw;
    root.add(vModel.group);

    obstacles.push({
      minX: spot.x - (spot.yaw === 0 || spot.yaw === Math.PI ? vModel.width * 0.5 : vModel.length * 0.5),
      maxX: spot.x + (spot.yaw === 0 || spot.yaw === Math.PI ? vModel.width * 0.5 : vModel.length * 0.5),
      minZ: spot.z - (spot.yaw === 0 || spot.yaw === Math.PI ? vModel.length * 0.5 : vModel.width * 0.5),
      maxZ: spot.z + (spot.yaw === 0 || spot.yaw === Math.PI ? vModel.length * 0.5 : vModel.width * 0.5),
      maxY: vModel.height,
      kind: 'vehicle',
    });

    const isSlapMe = i % 2 === 0 && slapTargetsSpawned < targetGoal;
    const labelType: PedestrianLabelType = isSlapMe ? 'SLAP_ME' : 'DO_NOT_SLAP_ME';
    if (isSlapMe) slapTargetsSpawned++;
    else decoysSpawned++;

    const pedPos = spot.seated
      ? new THREE.Vector3(spot.x, 0.52, spot.z)
      : new THREE.Vector3(spot.x + (spot.x > 0 ? 1.45 : -1.45), SIDEWALK_HEIGHT, spot.z);

    spawnPedestrian(`ped_parked_${i}`, labelType, pedPos, spot.seated, true);
  }

  // Build candidate walkable spawn locations prioritizing near-plaza on Level 1 and wider city on higher levels
  const allWalkSpots = [...parkSpawnPoints, ...sidewalkSpawnPoints];
  // Sort by distance from (0,0) and mix deterministically with level spread
  allWalkSpots.sort((a, b) => a.lengthSq() - b.lengthSq());

  const maxSpreadPool = Math.min(allWalkSpots.length, 32 + level * 14);
  const pickSpot = (index: number): THREE.Vector3 => {
    const base = allWalkSpots[(index * 7 + level * 3) % maxSpreadPool];
    const jitterX = (Math.random() - 0.5) * 3.2;
    const jitterZ = (Math.random() - 0.5) * 3.2;
    const p = new THREE.Vector3(base.x + jitterX, base.y, base.z + jitterZ);
    // Verify not inside a building obstacle
    for (const obs of obstacles) {
      if (obs.kind === 'building' && p.x > obs.minX - 0.8 && p.x < obs.maxX + 0.8 && p.z > obs.minZ - 0.8 && p.z < obs.maxZ + 0.8) {
        return base.clone();
      }
    }
    return p;
  };

  let spotCursor = 0;
  while (slapTargetsSpawned < targetGoal) {
    const pos = pickSpot(spotCursor++);
    spawnPedestrian(`ped_target_${slapTargetsSpawned}`, 'SLAP_ME', pos, false, false);
    slapTargetsSpawned++;
  }

  while (decoysSpawned < doNotSlapCount) {
    const pos = pickSpot(spotCursor++);
    spawnPedestrian(`ped_decoy_${decoysSpawned}`, 'DO_NOT_SLAP_ME', pos, false, false);
    decoysSpawned++;
  }

  // 8. Moving Vehicles (cars, taxis, buses, motorcycles, scooters, bicycles)
  const movingCount = Math.min(28, 10 + level * 2);
  const vTypes: VehicleType[] = ['car', 'taxi', 'bus', 'motorcycle', 'scooter', 'bicycle'];
  for (let i = 0; i < movingCount; i++) {
    const vType = vTypes[i % vTypes.length];
    const axis: 'x' | 'z' = i % 2 === 0 ? 'z' : 'x';
    const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
    const roadCenter = ROAD_COORDS[1 + (i % 4)]; // -66, -22, 22, 66
    const laneOffset = dir * 2.8;
    const laneCoord = roadCenter + laneOffset;
    const posCoord = -95 + ((i * 29) % 190);

    const model = createVehicleModel(vType, city);
    if (axis === 'z') {
      model.group.position.set(laneCoord, 0, posCoord);
      model.group.rotation.y = dir === 1 ? 0 : Math.PI;
    } else {
      model.group.position.set(posCoord, 0, laneCoord);
      model.group.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    }
    root.add(model.group);

    const baseSpeed =
      vType === 'bicycle'
        ? 5.2
        : vType === 'scooter'
          ? 7.5
          : vType === 'bus'
            ? 8.0
            : vType === 'motorcycle'
              ? 11.5
              : 10.0;

    vehicles.push({
      type: vType,
      group: model.group,
      wheels: model.wheels,
      axis,
      dir,
      laneCoord,
      posCoord,
      baseSpeed,
      currentSpeed: baseSpeed,
      length: model.length,
      width: model.width,
      stoppedForInteraction: false,
    });
  }

  // 9. Walking Animals (dogs & cats) in parks & sidewalks
  const animalCount = Math.min(16, 5 + level);
  for (let i = 0; i < animalCount; i++) {
    const aType: AnimalType = i % 2 === 0 ? 'dog' : 'cat';
    const rig = createAnimalModel(aType);
    const home = allWalkSpots[(i * 5) % Math.min(allWalkSpots.length, 24)].clone();
    rig.group.position.copy(home);
    root.add(rig.group);

    animals.push({
      type: aType,
      rig,
      position: home.clone(),
      rotationY: Math.random() * Math.PI * 2,
      speed: aType === 'dog' ? 2.1 : 1.5,
      phase: Math.random() * Math.PI * 2,
      homePos: home.clone(),
      targetPos: home.clone().add(new THREE.Vector3((Math.random() - 0.5) * 7, 0, (Math.random() - 0.5) * 7)),
      pauseTimer: Math.random() * 2,
    });
  }

  return {
    root,
    obstacles,
    pedestrians,
    vehicles,
    animals,
    trafficLights,
    disposables: { geometries, materials, textures },
  };
}
