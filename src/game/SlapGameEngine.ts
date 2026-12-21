import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  buildCityWorld,
  BuiltCityWorld,
  groundHeightAt,
  isOnRoad,
  PedestrianActor,
  ROAD_COORDS,
  WORLD_BOUND,
} from './cityBuilder';
import { createHumanoidModel, HumanoidRig } from './models';
import {
  createContactShadowTexture,
  createOutcomeLabelTexture,
  createSkyGradientTexture,
} from './textures';
import { soundEngine } from './audio';
import { CityTheme, FeedbackEvent, HudSnapshot } from './types';

const SLAP_RANGE = 2.85;
const WALK_SPEED = 6.2;
const RUN_SPEED = 11.4;
const PLAYER_RADIUS = 0.48;

// Pre-allocated math helpers (Zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

interface ParticleBurstItem {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onFeedback: (event: FeedbackEvent) => void;
  onCoinsChanged: (newCoins: number, delta: number, isCorrect: boolean) => void;
  onLevelComplete: (summary: {
    level: number;
    successfulSlaps: number;
    wrongSlaps: number;
    coinsEarned: number;
  }) => void;
  onContextError: (message: string) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function segmentBlockedByBox(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): boolean {
  // Slab intersection in XZ plane for t in [0, 1]
  const dx = bx - ax;
  const dz = bz - az;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (ax < minX || ax > maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ax) * inv;
    let t2 = (maxX - ax) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (az < minZ || az > maxZ) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - az) * inv;
    let t2 = (maxZ - az) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return tMin <= tMax;
}

export class SlapGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private skyTex: THREE.CanvasTexture | null = null;

  private world: BuiltCityWorld | null = null;
  private playerRig!: HumanoidRig;
  private playerShadow!: THREE.Mesh;
  private targetRing!: THREE.Mesh;
  private targetRingMat!: THREE.MeshBasicMaterial;
  private guideArrow!: THREE.Mesh;
  private outcomeSuccessTex!: THREE.CanvasTexture;
  private outcomePenaltyTex!: THREE.CanvasTexture;

  private particles: ParticleBurstItem[] = [];
  private particleGeo!: THREE.BoxGeometry;
  private goldParticleMat!: THREE.MeshStandardMaterial;
  private redParticleMat!: THREE.MeshStandardMaterial;

  // Game state
  private currentCity!: CityTheme;
  private currentLevel = 1;
  private coins = 0;
  private levelCoinsEarned = 0;
  private successfulSlaps = 0;
  private wrongSlaps = 0;
  private targetGoal = 10;
  private isPaused = true;
  private levelDone = false;
  private levelCompletePendingTimer = 0;

  // Player kinematics
  private playerPos = new THREE.Vector3(0, 0.14, 14);
  private playerRotY = Math.PI;
  private walkPhase = 0;
  private footstepAccum = 0;
  private slapAnimTimer = 0;
  private slapCooldown = 0;
  private nearbyTarget: PedestrianActor | null = null;

  // Camera orbit
  private camYaw = Math.PI;
  private camPitch = 0.34;
  private camDist = 7.2;
  private isDraggingCamera = false;
  private activeTouchId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchSensitivity = 1.0;

  // Input state
  private keys: Record<string, boolean> = {};
  private joystick = { x: 0, y: 0 };
  private mobileRun = false;

  // Loop
  private frameId = 0;
  private lastTime = performance.now();
  private hudEmitAccum = 0;
  private trafficPhaseTimer = 0;
  private feedbackSeq = 1;
  private disposed = false;
  private highQuality = true;

  // Bound handlers
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleMouseDownBound: (e: MouseEvent) => void;
  private handleMouseMoveBound: (e: MouseEvent) => void;
  private handleMouseUpBound: () => void;
  private handleWheelBound: (e: WheelEvent) => void;
  private handleTouchStartBound: (e: TouchEvent) => void;
  private handleTouchMoveBound: (e: TouchEvent) => void;
  private handleTouchEndBound: (e: TouchEvent) => void;

  constructor(
    container: HTMLElement,
    initialCity: CityTheme,
    initialLevel: number,
    initialCoins: number,
    highQuality: boolean,
    touchSensitivity: number,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.currentCity = initialCity;
    this.currentLevel = initialLevel;
    this.coins = initialCoins;
    this.highQuality = highQuality;
    this.touchSensitivity = touchSensitivity;
    this.isSoftwareGl = detectSoftwareGl();

    this.handleResizeBound = this.onResize.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleMouseDownBound = this.onMouseDown.bind(this);
    this.handleMouseMoveBound = this.onMouseMove.bind(this);
    this.handleMouseUpBound = this.onMouseUp.bind(this);
    this.handleWheelBound = this.onWheel.bind(this);
    this.handleTouchStartBound = this.onTouchStart.bind(this);
    this.handleTouchMoveBound = this.onTouchMove.bind(this);
    this.handleTouchEndBound = this.onTouchEnd.bind(this);

    this.initRendererAndScene();
    this.loadLevel(initialCity, initialLevel, initialCoins);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.startLoop();
  }

  private initRendererAndScene(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl && this.highQuality,
        powerPreference: 'high-performance',
      });
    } catch {
      this.callbacks.onContextError('WebGL is unavailable in this browser. Please enable hardware acceleration.');
      throw new Error('WebGL initialization failed');
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, this.highQuality ? 2 : 1.25)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.highQuality;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.callbacks.onContextError('3D graphics context was lost. Restoring...');
    });
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();

    // Studio PBR environment reflection
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.15, 420);

    // 3-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x9fd0ff, 0x50565f, 0.75);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff5df, 1.6);
    this.keyLight.position.set(35, 58, 28);
    this.keyLight.castShadow = !this.isSoftwareGl && this.highQuality;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 160;
    const d = 42;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0xbcd8ff, 0.45);
    this.rimLight.position.set(-40, 26, -38);
    this.scene.add(this.rimLight);

    // Player character rig
    this.playerRig = createHumanoidModel({
      isPlayer: true,
      shirtColor: 0x2563eb,
      pantsColor: 0x1e293b,
      capColor: 0xf59e0b,
      hasCap: true,
      hasBackpack: true,
    });
    this.scene.add(this.playerRig.group);

    const shadowTex = createContactShadowTexture();
    this.playerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.48 })
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.playerShadow);

    // Target indicator ring under targeted pedestrian
    this.targetRingMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.targetRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 28), this.targetRingMat);
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);
const arrowGeo = new THREE.ConeGeometry(0.32, 0.9, 8);
arrowGeo.rotateX(Math.PI / 2);
const arrowMat = new THREE.MeshStandardMaterial({
  color: 0xff2e88,
  emissive: 0xff1493,
  emissiveIntensity: 0.7,
  roughness: 0.25,
});
this.guideArrow = new THREE.Mesh(arrowGeo, arrowMat);
this.guideArrow.visible = false;
this.scene.add(this.guideArrow);

    this.outcomeSuccessTex = createOutcomeLabelTexture('+100 COINS!', '#16a34a');
    this.outcomePenaltyTex = createOutcomeLabelTexture('-200 PENALTY!', '#dc2626');

    this.particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    this.goldParticleMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.5,
      roughness: 0.25,
      metalness: 0.7,
    });
    this.redParticleMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.6,
      roughness: 0.35,
    });
  }

  public loadLevel(city: CityTheme, level: number, currentCoins: number): void {
    this.disposeCurrentWorld();

    this.currentCity = city;
    this.currentLevel = level;
    this.coins = currentCoins;
    this.levelCoinsEarned = 0;
    this.successfulSlaps = 0;
    this.wrongSlaps = 0;
    this.targetGoal = Math.min(80, 10 * level);
    this.levelDone = false;
    this.levelCompletePendingTimer = 0;
    this.nearbyTarget = null;
    this.targetRing.visible = false;

    // Sky & Fog matching city theme
    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = createSkyGradientTexture(city.skyTop, city.skyHorizon);
    this.scene.background = this.skyTex;
    this.scene.fog = new THREE.FogExp2(city.fogColor, city.fogDensity);

    this.keyLight.color.set(city.sunColor);
    this.keyLight.intensity = city.sunIntensity;
    this.hemiLight.color.set(city.hemiSky);
    this.hemiLight.groundColor.set(city.hemiGround);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildCityWorld(city, level, maxAniso, this.highQuality);
    this.scene.add(this.world.root);

    // Reset player in Central Landmark Plaza facing north
    this.playerPos.set(0, groundHeightAt(0, 14), 14);
    this.playerRotY = Math.PI;
    this.playerRig.group.position.copy(this.playerPos);
    this.playerRig.group.rotation.y = this.playerRotY;
    this.camYaw = 0;
    this.camPitch = 0.34;
    this.updateCameraImmediate();

    this.emitHudSnapshot();
  }

  public switchCityKeepProgress(city: CityTheme): void {
    // Switching cities preserves level, coins, and restarts current level cleanly in the new city
    // Or better: rebuilds world in new city while keeping current level & coins intact!
    const preservedCoins = this.coins;
    const preservedLevel = this.currentLevel;
    this.loadLevel(city, preservedLevel, preservedCoins);
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (paused) {
      this.keys = {};
      this.joystick.x = 0;
      this.joystick.y = 0;
      this.mobileRun = false;
    }
  }

  public setTouchSensitivity(val: number): void {
    this.touchSensitivity = val;
  }

  public setHighQuality(high: boolean): void {
    this.highQuality = high;
    if (!this.renderer) return;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, high ? 2 : 1.25)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && high;
    this.keyLight.castShadow = !this.isSoftwareGl && high;
  }

  public setJoystickInput(x: number, y: number): void {
    this.joystick.x = THREE.MathUtils.clamp(x, -1, 1);
    this.joystick.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setRunPressed(running: boolean): void {
    this.mobileRun = running;
  }

  public triggerSlap(): void {
    if (this.isPaused || this.levelDone || this.slapCooldown > 0) return;
    if (!this.nearbyTarget) return; // Only work when close enough to a valid pedestrian

    soundEngine.unlock();
    this.slapCooldown = 0.36;
    this.slapAnimTimer = 0.34;

    // Face the slapped target cleanly
    const target = this.nearbyTarget;
    const dx = target.position.x - this.playerPos.x;
    const dz = target.position.z - this.playerPos.z;
    this.playerRotY = Math.atan2(dx, dz);

    soundEngine.playSlapSound();

    if (target.labelType === 'SLAP_ME') {
      target.slapped = true;
      target.reactionKind = 'happy_recoil';
      target.reactionTimer = 1.1;
      target.labelMat.map = this.outcomeSuccessTex;
      target.labelMat.needsUpdate = true;

      this.successfulSlaps += 1;
      this.coins += 100;
      this.levelCoinsEarned += 100;
      this.spawnBurst(target.position.x, target.position.y + 1.5, target.position.z, true);
      soundEngine.playCoinSound();

      this.callbacks.onCoinsChanged(this.coins, 100, true);
      this.callbacks.onFeedback({
        id: this.feedbackSeq++,
        type: 'reward',
        title: '+100 COINS',
        subtitle: `Target ${this.successfulSlaps} / ${this.targetGoal}`,
      });

      if (this.successfulSlaps >= this.targetGoal) {
        this.levelDone = true;
        this.levelCompletePendingTimer = 0.75;
        soundEngine.playLevelCompleteSound();
      }
    } else {
      // DO NOT SLAP ME penalty!
      target.reactionKind = 'angry_shake';
      target.reactionTimer = 1.6;
      const prevMap = target.labelMat.map;
      target.labelMat.map = this.outcomePenaltyTex;
      target.labelMat.needsUpdate = true;
      window.setTimeout(() => {
        if (!this.disposed && target.labelMat && prevMap) {
          target.labelMat.map = prevMap;
          target.labelMat.needsUpdate = true;
        }
      }, 1100);

      this.wrongSlaps += 1;
      const deducted = Math.min(this.coins, 200);
      this.coins = Math.max(0, this.coins - 200);
      this.levelCoinsEarned -= deducted;
      this.spawnBurst(target.position.x, target.position.y + 1.5, target.position.z, false);
      soundEngine.playPenaltySound();

      this.callbacks.onCoinsChanged(this.coins, -200, false);
      this.callbacks.onFeedback({
        id: this.feedbackSeq++,
        type: 'penalty',
        title: '-200 COINS!',
        subtitle: 'Wrong target — DO NOT SLAP ME!',
      });
    }

    this.emitHudSnapshot();
  }

  private spawnBurst(x: number, y: number, z: number, isReward: boolean): void {
    const mat = isReward ? this.goldParticleMat : this.redParticleMat;
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 2.0 + Math.random() * 2.5;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * speed, 2.8 + Math.random() * 2.2, Math.sin(angle) * speed),
        life: 0,
        maxLife: 0.65 + Math.random() * 0.25,
      });
    }
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);

    canvas.addEventListener('mousedown', this.handleMouseDownBound);
    window.addEventListener('mousemove', this.handleMouseMoveBound);
    window.addEventListener('mouseup', this.handleMouseUpBound);
    canvas.addEventListener('wheel', this.handleWheelBound, { passive: true });

    canvas.addEventListener('touchstart', this.handleTouchStartBound, { passive: false });
    canvas.addEventListener('touchmove', this.handleTouchMoveBound, { passive: false });
    canvas.addEventListener('touchend', this.handleTouchEndBound);
    canvas.addEventListener('touchcancel', this.handleTouchEndBound);
  }

  private onResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.isPaused) return;
    this.keys[e.code] = true;
    if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'KeyF') {
      e.preventDefault();
      this.triggerSlap();
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys[e.code] = false;
  }

  private onMouseDown(e: MouseEvent): void {
    if (this.isPaused) return;
    soundEngine.unlock();
    this.isDraggingCamera = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  }

  private onMouseMove(e: MouseEvent): void {
    if (!this.isDraggingCamera || this.isPaused) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.camYaw -= dx * 0.0055 * this.touchSensitivity;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004 * this.touchSensitivity, 0.08, 1.05);
  }

  private onMouseUp(): void {
    this.isDraggingCamera = false;
  }

  private onWheel(e: WheelEvent): void {
    if (this.isPaused) return;
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.004, 4.2, 12.5);
  }

  private onTouchStart(e: TouchEvent): void {
    if (this.isPaused) return;
    soundEngine.unlock();
    if (this.activeTouchId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      this.activeTouchId = t.identifier;
      this.lastPointerX = t.clientX;
      this.lastPointerY = t.clientY;
    }
  }

  private onTouchMove(e: TouchEvent): void {
    if (this.isPaused || this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeTouchId) {
        e.preventDefault();
        const dx = t.clientX - this.lastPointerX;
        const dy = t.clientY - this.lastPointerY;
        this.lastPointerX = t.clientX;
        this.lastPointerY = t.clientY;
        this.camYaw -= dx * 0.0065 * this.touchSensitivity;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0045 * this.touchSensitivity, 0.08, 1.05);
        break;
      }
    }
  }

  private onTouchEnd(e: TouchEvent): void {
    if (this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.activeTouchId) {
        this.activeTouchId = null;
        break;
      }
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      if (!this.isPaused) {
        this.update(dt);
          if (this.world && !this.levelDone) {
    let nearest: THREE.Vector3 | null = null;
    let minDistSq = Infinity;

    for (const ped of this.world.pedestrians) {
      if (ped.labelType !== 'SLAP_ME' || ped.slapped) continue;
      const dx = ped.position.x - this.playerPos.x;
      const dz = ped.position.z - this.playerPos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDistSq) {
        minDistSq = distSq;
        nearest = ped.position;
      }
    }

    if (nearest && minDistSq > 9) {
      const dx = nearest.x - this.playerPos.x;
      const dz = nearest.z - this.playerPos.z;
      const angle = Math.atan2(dx, dz);

      this.guideArrow.position.set(
        this.playerPos.x + Math.sin(angle) * 1.1,
        this.playerPos.y + 2.6,
        this.playerPos.z + Math.cos(angle) * 1.1
      );
      this.guideArrow.rotation.y = angle;
      this.guideArrow.visible = true;
    } else {
      this.guideArrow.visible = false;
    }
  }

      } else {
        // Gentle idle showcase orbit when menu is open behind canvas
        this.camYaw += dt * 0.12;
        this.updateCameraSmooth(dt);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    if (this.slapCooldown > 0) this.slapCooldown = Math.max(0, this.slapCooldown - dt);
    if (this.slapAnimTimer > 0) this.slapAnimTimer = Math.max(0, this.slapAnimTimer - dt);

    if (this.levelDone && this.levelCompletePendingTimer > 0) {
      this.levelCompletePendingTimer -= dt;
      if (this.levelCompletePendingTimer <= 0) {
        this.isPaused = true;
        this.callbacks.onLevelComplete({
          level: this.currentLevel,
          successfulSlaps: this.successfulSlaps,
          wrongSlaps: this.wrongSlaps,
          coinsEarned: this.levelCoinsEarned,
        });
      }
    }

    this.updatePlayer(dt);
    this.updatePedestrians(dt);
    this.updateVehicles(dt);
    this.updateAnimals(dt);
    this.updateTrafficLights(dt);
    this.updateParticles(dt);
    this.updateTargetDetection();
    this.updateCameraSmooth(dt);

    // Keep shadow frustum centered on player
    this.keyLight.position.set(this.playerPos.x + 32, 56, this.playerPos.z + 26);
    this.keyLight.target.position.copy(this.playerPos);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot();
    }
  }

  private isPlayerRunning(): boolean {
    return (
      this.mobileRun ||
      !!this.keys['ShiftLeft'] ||
      !!this.keys['ShiftRight']
    );
  }

  private updatePlayer(dt: number): void {
    let inputX = this.joystick.x;
    let inputZ = this.joystick.y;

    if (this.keys['KeyW'] || this.keys['ArrowUp']) inputZ -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) inputZ += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) inputX -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) inputX += 1;

    const len = Math.hypot(inputX, inputZ);
    const running = this.isPlayerRunning();
    const moveSpeed = running ? RUN_SPEED : WALK_SPEED;

    if (len > 0.05) {
      const nx = inputX / Math.max(1, len);
      const nz = inputZ / Math.max(1, len);

      // Camera-relative movement direction on XZ plane
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      // Forward from camera is (-sinY, -cosY), Right is (cosY, -sinY)
      const worldMoveX = nx * cosY + nz * sinY;
      const worldMoveZ = -nx * sinY + nz * cosY;

      const stepX = worldMoveX * moveSpeed * dt;
      const stepZ = worldMoveZ * moveSpeed * dt;

      this.moveWithCollision(stepX, stepZ);

      // Smoothly rotate player toward movement direction
      const targetYaw = Math.atan2(worldMoveX, worldMoveZ);
      let diff = targetYaw - this.playerRotY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerRotY += diff * (1 - Math.exp(-14 * dt));

      // Walk / Run cycle animation
      const cycleRate = running ? 14 : 9.2;
      this.walkPhase += dt * cycleRate;
      const swing = Math.sin(this.walkPhase) * (running ? 0.85 : 0.55);

      this.playerRig.leftLeg.rotation.x = swing;
      this.playerRig.rightLeg.rotation.x = -swing;
      this.playerRig.leftArm.rotation.x = -swing * 0.85;
      if (this.slapAnimTimer <= 0) {
        this.playerRig.rightArm.rotation.x = swing * 0.85;
        this.playerRig.rightArm.rotation.z = 0;
        this.playerRig.rightForearm.rotation.x = running ? -0.6 : -0.25;
        this.playerRig.torso.rotation.y = 0;
      }
      this.playerRig.torso.position.y = 0.92 + Math.abs(Math.cos(this.walkPhase)) * (running ? 0.065 : 0.03);

      this.footstepAccum += dt * (running ? 3.2 : 2.1);
      if (this.footstepAccum >= 1) {
        this.footstepAccum = 0;
        soundEngine.playFootstep(running);
      }
    } else {
      // Smooth return to natural idle stance
      const damp = 1 - Math.exp(-10 * dt);
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.lerp(this.playerRig.leftLeg.rotation.x, 0, damp);
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.lerp(this.playerRig.rightLeg.rotation.x, 0, damp);
      this.playerRig.leftArm.rotation.x = THREE.MathUtils.lerp(this.playerRig.leftArm.rotation.x, 0, damp);
      if (this.slapAnimTimer <= 0) {
        this.playerRig.rightArm.rotation.x = THREE.MathUtils.lerp(this.playerRig.rightArm.rotation.x, 0, damp);
        this.playerRig.rightArm.rotation.z = THREE.MathUtils.lerp(this.playerRig.rightArm.rotation.z, 0, damp);
        this.playerRig.rightForearm.rotation.x = THREE.MathUtils.lerp(this.playerRig.rightForearm.rotation.x, -0.1, damp);
        this.playerRig.torso.rotation.y = THREE.MathUtils.lerp(this.playerRig.torso.rotation.y, 0, damp);
      }
      this.playerRig.torso.position.y = 0.92 + Math.sin(performance.now() * 0.003) * 0.012;
    }

    // Convincing Arm & Hand Slap Swing Animation
    if (this.slapAnimTimer > 0) {
      const p = 1 - this.slapAnimTimer / 0.34; // 0 -> 1
      if (p < 0.35) {
        // Wind-up
        const t = p / 0.35;
        this.playerRig.torso.rotation.y = -0.45 * t;
        this.playerRig.rightArm.rotation.x = -1.35 * t;
        this.playerRig.rightArm.rotation.z = -1.1 * t;
        this.playerRig.rightForearm.rotation.x = -0.45 * t;
      } else {
        // Crisp horizontal slap follow-through
        const t = (p - 0.35) / 0.65;
        const arc = Math.sin(t * Math.PI);
        this.playerRig.torso.rotation.y = -0.45 + 1.05 * arc;
        this.playerRig.rightArm.rotation.x = -1.4;
        this.playerRig.rightArm.rotation.z = -1.1 + 2.0 * arc;
        this.playerRig.rightForearm.rotation.x = -0.2;
      }
    }

    const targetGroundY = groundHeightAt(this.playerPos.x, this.playerPos.z);
    this.playerPos.y = THREE.MathUtils.lerp(this.playerPos.y, targetGroundY, 1 - Math.exp(-16 * dt));

    this.playerRig.group.position.copy(this.playerPos);
    this.playerRig.group.rotation.y = this.playerRotY;
    this.playerShadow.position.set(this.playerPos.x, this.playerPos.y + 0.02, this.playerPos.z);
  }

  private moveWithCollision(dx: number, dz: number): void {
    const world = this.world;
    if (!world) return;

    const tryX = THREE.MathUtils.clamp(this.playerPos.x + dx, -WORLD_BOUND, WORLD_BOUND);
    if (!this.collidesAt(tryX, this.playerPos.z)) {
      this.playerPos.x = tryX;
    }

    const tryZ = THREE.MathUtils.clamp(this.playerPos.z + dz, -WORLD_BOUND, WORLD_BOUND);
    if (!this.collidesAt(this.playerPos.x, tryZ)) {
      this.playerPos.z = tryZ;
    }
  }

  private collidesAt(x: number, z: number): boolean {
    if (!this.world) return false;
    const r = PLAYER_RADIUS;
    for (const obs of this.world.obstacles) {
      if (x + r > obs.minX && x - r < obs.maxX && z + r > obs.minZ && z - r < obs.maxZ) {
        return true;
      }
    }
    // Also collide gently with moving vehicles
    for (const v of this.world.vehicles) {
      const vx = v.group.position.x;
      const vz = v.group.position.z;
      const halfX = (v.axis === 'x' ? v.length : v.width) * 0.5 + r;
      const halfZ = (v.axis === 'z' ? v.length : v.width) * 0.5 + r;
      if (Math.abs(x - vx) < halfX && Math.abs(z - vz) < halfZ) {
        return true;
      }
    }
    return false;
  }

  private updatePedestrians(dt: number): void {
    if (!this.world) return;
    const nowSec = performance.now() * 0.001;

    for (const ped of this.world.pedestrians) {
      if (ped.reactionTimer > 0) {
        ped.reactionTimer = Math.max(0, ped.reactionTimer - dt);
        if (ped.reactionKind === 'happy_recoil') {
          ped.rig.torso.rotation.z = Math.sin(ped.reactionTimer * 18) * 0.22;
          ped.rig.head.rotation.y = Math.sin(ped.reactionTimer * 22) * 0.45;
          ped.rig.leftArm.rotation.x = -2.2;
          ped.rig.rightArm.rotation.x = -2.2;
        } else if (ped.reactionKind === 'angry_shake') {
          ped.rig.torso.rotation.z = Math.sin(ped.reactionTimer * 26) * 0.16;
          ped.rig.head.rotation.y = Math.sin(ped.reactionTimer * 30) * 0.55;
          ped.rig.leftArm.rotation.z = 0.8;
          ped.rig.rightArm.rotation.z = -0.8;
        }
        if (ped.reactionTimer <= 0) {
          ped.reactionKind = 'none';
          ped.rig.torso.rotation.z = 0;
          ped.rig.head.rotation.y = 0;
          ped.rig.leftArm.rotation.z = 0;
          ped.rig.rightArm.rotation.z = 0;
        }
      }

      if (ped.isStationaryVehicleUser) {
        // Seated or standing beside vehicle: natural idle look-around
        ped.rig.head.rotation.y = Math.sin(nowSec * 1.4 + ped.walkPhase) * 0.22;
        continue;
      }

      if (ped.idleTimer > 0) {
        ped.idleTimer -= dt;
        const damp = 1 - Math.exp(-8 * dt);
        ped.rig.leftLeg.rotation.x = THREE.MathUtils.lerp(ped.rig.leftLeg.rotation.x, 0, damp);
        ped.rig.rightLeg.rotation.x = THREE.MathUtils.lerp(ped.rig.rightLeg.rotation.x, 0, damp);
        ped.rig.leftArm.rotation.x = THREE.MathUtils.lerp(ped.rig.leftArm.rotation.x, 0, damp);
        ped.rig.rightArm.rotation.x = THREE.MathUtils.lerp(ped.rig.rightArm.rotation.x, 0, damp);
        ped.rig.head.rotation.y = Math.sin(nowSec * 1.8 + ped.walkPhase) * 0.28;
        continue;
      }

      _v1.copy(ped.targetPos).sub(ped.position);
      _v1.y = 0;
      const dist = _v1.length();

      if (dist < 0.6) {
        ped.idleTimer = 1.0 + Math.random() * 2.4;
        ped.targetPos.set(
          ped.homePos.x + (Math.random() - 0.5) * 11,
          ped.homePos.y,
          ped.homePos.z + (Math.random() - 0.5) * 11
        );
      } else {
        _v1.divideScalar(dist);
        const nx = ped.position.x + _v1.x * ped.speed * dt;
        const nz = ped.position.z + _v1.z * ped.speed * dt;

        // Keep pedestrians on sidewalks/parks and out of buildings
        const blocked =
          isOnRoad(nx, nz) ||
          this.world.obstacles.some(
            (o) => nx > o.minX - 0.55 && nx < o.maxX + 0.55 && nz > o.minZ - 0.55 && nz < o.maxZ + 0.55
          );

        if (blocked) {
          ped.targetPos.copy(ped.homePos);
          ped.idleTimer = 0.4;
        } else {
          ped.position.x = nx;
          ped.position.z = nz;
          ped.position.y = groundHeightAt(nx, nz);
          const targetYaw = Math.atan2(_v1.x, _v1.z);
          let diff = targetYaw - ped.rotationY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          ped.rotationY += diff * (1 - Math.exp(-9 * dt));

          ped.walkPhase += dt * 7.5;
          const s = Math.sin(ped.walkPhase) * 0.5;
          ped.rig.leftLeg.rotation.x = s;
          ped.rig.rightLeg.rotation.x = -s;
          ped.rig.leftArm.rotation.x = -s * 0.7;
          ped.rig.rightArm.rotation.x = s * 0.7;
          ped.rig.head.rotation.y = 0;
        }
      }

      ped.rig.group.position.copy(ped.position);
      ped.rig.group.rotation.y = ped.rotationY;
      ped.contactShadow.position.set(ped.position.x, ped.position.y + 0.02, ped.position.z);

      // Gentle float on SLAP ME labels
      if (!ped.slapped) {
        ped.labelSprite.position.y = 2.45 + Math.sin(nowSec * 3 + ped.walkPhase) * 0.06;
      }
    }
  }

  private updateVehicles(dt: number): void {
    if (!this.world) return;
    const redForZ = Math.floor(this.trafficPhaseTimer / 8) % 2 === 0;

    for (const v of this.world.vehicles) {
      let shouldStop = false;

      // 1. Stop safely if player is near or directly in front of vehicle
      const vx = v.group.position.x;
      const vz = v.group.position.z;
      const distToPlayer = Math.hypot(this.playerPos.x - vx, this.playerPos.z - vz);
      if (distToPlayer < 6.5) {
        // Check if player is ahead or very close to vehicle during slap interaction
        const forwardOffset =
          v.axis === 'z'
            ? (this.playerPos.z - vz) * v.dir
            : (this.playerPos.x - vx) * v.dir;
        const lateralDist =
          v.axis === 'z'
            ? Math.abs(this.playerPos.x - vx)
            : Math.abs(this.playerPos.z - vz);
        if ((forwardOffset > -1.0 && forwardOffset < 6.5 && lateralDist < v.width * 0.9 + 1.6) || distToPlayer < 3.4) {
          shouldStop = true;
        }
      }

      // 2. Stop at red traffic lights near main intersections (-22, 22)
      const isRed = v.axis === 'z' ? redForZ : !redForZ;
      if (isRed) {
        for (const ic of [-22, 22]) {
          const distToStopLine = (ic - v.dir * 8.5 - v.posCoord) * v.dir;
          if (distToStopLine > 0 && distToStopLine < 4.5) {
            shouldStop = true;
            break;
          }
        }
      }

      // 3. Keep safe distance from vehicle ahead in same lane
      for (const other of this.world.vehicles) {
        if (other === v || other.axis !== v.axis || other.dir !== v.dir || Math.abs(other.laneCoord - v.laneCoord) > 0.5) {
          continue;
        }
        const gap = (other.posCoord - v.posCoord) * v.dir;
        if (gap > 0 && gap < v.length * 0.5 + other.length * 0.5 + 3.2) {
          shouldStop = true;
          break;
        }
      }

      v.stoppedForInteraction = shouldStop;
      const targetSpd = shouldStop ? 0 : v.baseSpeed;
      v.currentSpeed = THREE.MathUtils.lerp(v.currentSpeed, targetSpd, 1 - Math.exp(-7 * dt));

      v.posCoord += v.dir * v.currentSpeed * dt;
      if (v.posCoord > 118) v.posCoord = -118;
      if (v.posCoord < -118) v.posCoord = 118;

      if (v.axis === 'z') {
        v.group.position.set(v.laneCoord, 0, v.posCoord);
      } else {
        v.group.position.set(v.posCoord, 0, v.laneCoord);
      }

      // Spin wheels smoothly
      const wheelSpin = v.currentSpeed * dt * 2.4;
      for (const w of v.wheels) {
        w.rotation.x += wheelSpin;
      }
    }
  }

  private updateAnimals(dt: number): void {
    if (!this.world) return;
    const nowSec = performance.now() * 0.001;

    for (const a of this.world.animals) {
      if (a.pauseTimer > 0) {
        a.pauseTimer -= dt;
        a.rig.tail.rotation.z = Math.sin(nowSec * 9 + a.phase) * 0.35;
        continue;
      }

      _v1.copy(a.targetPos).sub(a.position);
      _v1.y = 0;
      const d = _v1.length();
      if (d < 0.45) {
        a.pauseTimer = 1.2 + Math.random() * 2.2;
        a.targetPos.set(
          a.homePos.x + (Math.random() - 0.5) * 9,
          a.homePos.y,
          a.homePos.z + (Math.random() - 0.5) * 9
        );
      } else {
        _v1.divideScalar(d);
        const nx = a.position.x + _v1.x * a.speed * dt;
        const nz = a.position.z + _v1.z * a.speed * dt;
        const blocked =
          isOnRoad(nx, nz) ||
          this.world.obstacles.some(
            (o) => nx > o.minX - 0.4 && nx < o.maxX + 0.4 && nz > o.minZ - 0.4 && nz < o.maxZ + 0.4
          );
        if (blocked) {
          a.targetPos.copy(a.homePos);
          a.pauseTimer = 0.5;
        } else {
          a.position.x = nx;
          a.position.z = nz;
          a.position.y = groundHeightAt(nx, nz);
          a.rotationY = Math.atan2(_v1.x, _v1.z);
          a.phase += dt * 11;
          const s = Math.sin(a.phase) * 0.55;
          a.rig.legs[0].rotation.x = s;
          a.rig.legs[1].rotation.x = -s;
          a.rig.legs[2].rotation.x = -s;
          a.rig.legs[3].rotation.x = s;
          a.rig.tail.rotation.z = Math.sin(nowSec * 10 + a.phase) * 0.4;
        }
      }
      a.rig.group.position.copy(a.position);
      a.rig.group.rotation.y = a.rotationY;
    }
  }

  private updateTrafficLights(dt: number): void {
    if (!this.world) return;
    this.trafficPhaseTimer += dt;
    const redForZ = Math.floor(this.trafficPhaseTimer / 8) % 2 === 0;
    for (const tl of this.world.trafficLights) {
      tl.redMat.emissiveIntensity = redForZ ? 1.1 : 0.1;
      tl.greenMat.emissiveIntensity = redForZ ? 0.1 : 1.1;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 8;
      p.mesh.rotation.y += dt * 6;
      const scale = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(scale);
    }
  }

  private hasLineOfSight(ped: PedestrianActor): boolean {
    if (!this.world) return true;
    const ax = this.playerPos.x;
    const az = this.playerPos.z;
    const bx = ped.position.x;
    const bz = ped.position.z;

    for (const obs of this.world.obstacles) {
      // Allow slapping a character seated on or standing right beside a parked vehicle if they are closer than the vehicle's far face
      if (ped.isStationaryVehicleUser && obs.kind === 'vehicle') {
        // Only block if player is on the opposite side of the vehicle
        const pedInsideOrAdjacent =
          bx >= obs.minX - 0.35 && bx <= obs.maxX + 0.35 && bz >= obs.minZ - 0.35 && bz <= obs.maxZ + 0.35;
        if (pedInsideOrAdjacent) continue;
      }
      if (segmentBlockedByBox(ax, az, bx, bz, obs.minX, obs.maxX, obs.minZ, obs.maxZ)) {
        return false;
      }
    }

    // Also block slapping through moving vehicles
    for (const v of this.world.vehicles) {
      const vx = v.group.position.x;
      const vz = v.group.position.z;
      const hx = (v.axis === 'x' ? v.length : v.width) * 0.5;
      const hz = (v.axis === 'z' ? v.length : v.width) * 0.5;
      if (segmentBlockedByBox(ax, az, bx, bz, vx - hx, vx + hx, vz - hz, vz + hz)) {
        return false;
      }
    }

    return true;
  }

  private updateTargetDetection(): void {
    if (!this.world) return;
    let bestPed: PedestrianActor | null = null;
    let bestDist = SLAP_RANGE;

    for (const ped of this.world.pedestrians) {
      if (ped.slapped) continue;
      if (ped.labelType === 'DO_NOT_SLAP_ME' && ped.reactionTimer > 0) continue;
      const dist = Math.hypot(ped.position.x - this.playerPos.x, ped.position.z - this.playerPos.z);
      if (dist <= bestDist && this.hasLineOfSight(ped)) {
        bestDist = dist;
        bestPed = ped;
      }
    }

    this.nearbyTarget = bestPed;
    if (bestPed) {
      this.targetRing.visible = true;
      this.targetRing.position.set(bestPed.position.x, groundHeightAt(bestPed.position.x, bestPed.position.z) + 0.04, bestPed.position.z);
      this.targetRingMat.color.setHex(bestPed.labelType === 'SLAP_ME' ? 0x22c55e : 0xef4444);
      const pulse = 1 + Math.sin(performance.now() * 0.008) * 0.08;
      this.targetRing.scale.setScalar(pulse);
    } else {
      this.targetRing.visible = false;
    }
  }

  private updateCameraImmediate(): void {
    const horizDist = Math.cos(this.camPitch) * this.camDist;
    const vertDist = Math.sin(this.camPitch) * this.camDist;
    this.camera.position.set(
      this.playerPos.x + Math.sin(this.camYaw) * horizDist,
      this.playerPos.y + 1.5 + vertDist,
      this.playerPos.z + Math.cos(this.camYaw) * horizDist
    );
    this.camera.lookAt(this.playerPos.x, this.playerPos.y + 1.35, this.playerPos.z);
  }

  private updateCameraSmooth(dt: number): void {
    const horizDist = Math.cos(this.camPitch) * this.camDist;
    const vertDist = Math.sin(this.camPitch) * this.camDist;

    _camTarget.set(this.playerPos.x, this.playerPos.y + 1.4, this.playerPos.z);
    _camDesired.set(
      this.playerPos.x + Math.sin(this.camYaw) * horizDist,
      this.playerPos.y + 1.5 + vertDist,
      this.playerPos.z + Math.cos(this.camYaw) * horizDist
    );

    // Prevent camera from clipping inside buildings
    if (this.world) {
      _v2.copy(_camDesired).sub(_camTarget);
      const maxLen = _v2.length();
      if (maxLen > 0.1) {
        _v2.divideScalar(maxLen);
        for (let step = 1.6; step < maxLen; step += 0.6) {
          const sx = _camTarget.x + _v2.x * step;
          const sy = _camTarget.y + _v2.y * step;
          const sz = _camTarget.z + _v2.z * step;
          const insideBldg = this.world.obstacles.some(
            (o) => o.kind === 'building' && sy < o.maxY && sx > o.minX - 0.3 && sx < o.maxX + 0.3 && sz > o.minZ - 0.3 && sz < o.maxZ + 0.3
          );
          if (insideBldg) {
            _camDesired.copy(_camTarget).addScaledVector(_v2, Math.max(1.4, step - 0.5));
            break;
          }
        }
      }
    }

    const alpha = 1 - Math.exp(-12 * dt);
    this.camera.position.lerp(_camDesired, alpha);
    this.camera.lookAt(_camTarget);
  }

  private emitHudSnapshot(): void {
    // Find nearest remaining SLAP_ME pedestrian for optional subtle compass indicator
    let nearestDist: number | null = null;
    let nearestAngle: number | null = null;
    if (this.world) {
      for (const ped of this.world.pedestrians) {
        if (ped.slapped || ped.labelType !== 'SLAP_ME') continue;
        const dx = ped.position.x - this.playerPos.x;
        const dz = ped.position.z - this.playerPos.z;
        const d = Math.hypot(dx, dz);
        if (nearestDist === null || d < nearestDist) {
          nearestDist = d;
          const sinY = Math.sin(this.camYaw);
          const cosY = Math.cos(this.camYaw);
          const forwardDot = dx * -sinY + dz * -cosY;
          const rightDot = dx * cosY + dz * -sinY;
          nearestAngle = Math.atan2(rightDot, forwardDot);
        }
      }
    }

    const nearbyDist = this.nearbyTarget
      ? Math.hypot(this.nearbyTarget.position.x - this.playerPos.x, this.nearbyTarget.position.z - this.playerPos.z)
      : 0;

    this.callbacks.onHudUpdate({
      level: this.currentLevel,
      coins: this.coins,
      successfulSlaps: this.successfulSlaps,
      wrongSlaps: this.wrongSlaps,
      targetGoal: this.targetGoal,
      remainingTargets: Math.max(0, this.targetGoal - this.successfulSlaps),
      cityName: this.currentCity.name,
      cityCountry: this.currentCity.country,
      landmarkName: this.currentCity.landmarkName,
      nearbyTarget: this.nearbyTarget
        ? {
            id: this.nearbyTarget.id,
            labelType: this.nearbyTarget.labelType,
            distance: nearbyDist,
          }
        : null,
      nearestTargetAngle: nearestAngle,
      nearestTargetDist: nearestDist,
      isRunning: this.isPlayerRunning(),
      levelCoinsEarned: this.levelCoinsEarned,
    });
  }

  private disposeCurrentWorld(): void {
    if (!this.world) return;
    this.scene.remove(this.world.root);
    for (const g of this.world.disposables.geometries) g.dispose();
    for (const m of this.world.disposables.materials) m.dispose();
    for (const t of this.world.disposables.textures) t.dispose();
    this.world = null;

    for (const p of this.particles) {
      this.scene.remove(p.mesh);
    }
    this.particles = [];
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const canvas = this.renderer.domElement;
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    canvas.removeEventListener('mousedown', this.handleMouseDownBound);
    window.removeEventListener('mousemove', this.handleMouseMoveBound);
    window.removeEventListener('mouseup', this.handleMouseUpBound);
    canvas.removeEventListener('wheel', this.handleWheelBound);
    canvas.removeEventListener('touchstart', this.handleTouchStartBound);
    canvas.removeEventListener('touchmove', this.handleTouchMoveBound);
    canvas.removeEventListener('touchend', this.handleTouchEndBound);
    canvas.removeEventListener('touchcancel', this.handleTouchEndBound);

    this.disposeCurrentWorld();
    if (this.skyTex) this.skyTex.dispose();
    if (this.envRT) this.envRT.dispose();
    this.outcomeSuccessTex.dispose();
    this.outcomePenaltyTex.dispose();
    this.particleGeo.dispose();
    this.goldParticleMat.dispose();
    this.redParticleMat.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}

void ROAD_COORDS;
void _v3;
