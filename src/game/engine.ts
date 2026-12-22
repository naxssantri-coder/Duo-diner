import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { apiUrl } from './api';
import { DinerAudio } from './audio';
import { createDinerMaterials } from './materials';
import { createChibiChef } from './models/chef';
import { ChibiCustomerRig, createChibiCustomer } from './models/customer';
import { FloatingTextManager } from './models/floatingText';
import { createFoodFactory } from './models/food';
import { buildKitchen, StationRuntime } from './models/kitchen';
import { createNameTagSprite, NameTagSprite } from './models/nameTag';
import { createWorldProgressBar, WorldProgressBar } from './models/progressBar';
import { DinerNetworkClient } from './network';
import { createDinerTextures } from './textures';
import {
  ActiveOrder,
  BurgerPlateState,
  CameraMode,
  canCombineItems,
  combineItems,
  ConnectionStatus,
  countPlateParts,
  createDefaultUpgrades,
  CustomerSnapshot,
  DINING_SEATS,
  FOOD_META,
  FoodItemId,
  GAME_CONSTANTS,
  GameEffectEvent,
  GameMode,
  getChopRequired,
  getDecorTipBonus,
  getItemDisplayLabel,
  getMaxSeats,
  getPatienceMultiplier,
  getRecipeIdForItem,
  getStoveCookDuration,
  getStoveCookOutput,
  HeldItem,
  HudSnapshot,
  INGREDIENT_META,
  InteractionPrompt,
  isCookableOnStove,
  isFinishedDish,
  missingPlateParts,
  PersistentProgress,
  QualityTier,
  RECIPE_LIST,
  RECIPES,
  RectCollider,
  RoomSnapshot,
  SessionSummary,
  UpgradeId,
  UpgradeLevels,
} from './types';

const QUALITY_STORAGE_KEY = 'duo_diner_quality_v1';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  gravity: number;
}

const BURN_DURATION = GAME_CONSTANTS.BURN_DURATION;

interface CustomerRigEntry {
  rig: ChibiCustomerRig;
  foodMesh: THREE.Group | null;
  lastFoodId: FoodItemId | null;
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  targetYaw: number;
}

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3();
const _slotWorldPos = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function resolveCircleAABB(
  x: number,
  z: number,
  radius: number,
  rect: RectCollider
): [number, number] {
  const closestX = Math.max(rect.minX, Math.min(x, rect.maxX));
  const closestZ = Math.max(rect.minZ, Math.min(z, rect.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return [x, z];
  }

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    return [x + (dx / dist) * push, z + (dz / dist) * push];
  }

  const penLeft = x - rect.minX;
  const penRight = rect.maxX - x;
  const penTop = z - rect.minZ;
  const penBottom = rect.maxZ - z;
  const minPen = Math.min(penLeft, penRight, penTop, penBottom);
  if (minPen === penLeft) return [rect.minX - radius, z];
  if (minPen === penRight) return [rect.maxX + radius, z];
  if (minPen === penTop) return [x, rect.minZ - radius];
  return [x, rect.maxZ + radius];
}

function shortestAngleDiff(current: number, target: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function itemSignature(item: HeldItem | null): string {
  if (!item) return 'none';
  if (item.id === 'burger_plate' && item.plate) {
    const p = item.plate;
    return `plate:${p.hasBun ? 1 : 0}${p.hasPatty ? 1 : 0}${p.hasLettuce ? 1 : 0}${p.hasTomato ? 1 : 0}`;
  }
  return item.id;
}

export class DuoDinerEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private audio = new DinerAudio();
  private floatingText: FloatingTextManager;
  private keyLight!: THREE.DirectionalLight;
  private qualityTier: QualityTier = 'auto';
  private maxParticles = 48;
  private frameAccum = 0;
  private frameCount = 0;
  private autoScaledDown = false;
  private servePunch = 0;
  private prevCustomerIds = new Set<number>();

  private textures: ReturnType<typeof createDinerTextures>;
  private materials: ReturnType<typeof createDinerMaterials>;
  private foods: ReturnType<typeof createFoodFactory>;
  private kitchen: ReturnType<typeof buildKitchen>;
  private hostChef: ReturnType<typeof createChibiChef>;
  private partnerChef: ReturnType<typeof createChibiChef>;
  private chef: ReturnType<typeof createChibiChef>;
  private remoteChef: ReturnType<typeof createChibiChef>;
  private localNameTag: NameTagSprite;
  private remoteNameTag: NameTagSprite;
  private network: DinerNetworkClient;

  // Selection highlight ring & indicator
  private targetRing: THREE.Mesh;
  private targetRingMat: THREE.MeshBasicMaterial;
  private targetInnerDisc: THREE.Mesh;
  private targetInnerMat: THREE.MeshBasicMaterial;
  private stationMarkerRing: THREE.Mesh;
  private stationMarkerMat: THREE.MeshBasicMaterial;
  private stationDiamond: THREE.Mesh;
  private stationDiamondMat: THREE.MeshStandardMaterial;

  // World-space 3D progress bars
  private stoveProgressBar: WorldProgressBar;
  private chopProgressBar: WorldProgressBar;

  // Lightweight particle pool
  private particles: Particle[] = [];
  private particleGeo = new THREE.SphereGeometry(0.08, 7, 6);
  private particleSteamMat = new THREE.MeshBasicMaterial({
    color: '#fffdf9',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  private particleSmokeMat = new THREE.MeshBasicMaterial({
    color: '#4f4644',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  private particleWaterMat = new THREE.MeshBasicMaterial({
    color: '#88e0ff',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  private particleSparkMat = new THREE.MeshBasicMaterial({
    color: '#ffd966',
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  private particleChopMat = new THREE.MeshBasicMaterial({
    color: '#e87e64',
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  private particleLettuceMat = new THREE.MeshBasicMaterial({
    color: '#7cd16b',
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  // Loop & lifecycle
  private frameId = 0;
  private isTimeoutHandle = false;
  private disposed = false;
  private contextLost = false;
  private lastTimeMs = 0;
  private elapsed = 0;

  // Player state
  private chefX = -0.3;
  private chefZ = 1.65;
  private chefYaw = Math.PI;
  private interactFaceYaw: number | null = null;
  private chefVelX = 0;
  private chefVelZ = 0;
  private readonly chefScale = 1.16;
  private readonly chefRadius = GAME_CONSTANTS.CHEF_RADIUS;
  private readonly moveSpeed = GAME_CONSTANTS.MOVE_SPEED;
  private holding: HeldItem | null = null;
  private heldMesh: THREE.Group | null = null;
  private holdingSig = 'none';

  // Remote partner chef interpolation state (Phase 3 co-op)
  private remoteTargetX = 1.15;
  private remoteTargetZ = 1.72;
  private remoteTargetYaw = Math.PI;
  private remoteX = 1.15;
  private remoteZ = 1.72;
  private remoteYaw = Math.PI;
  private remoteSpeedNorm = 0;
  private remoteHolding: HeldItem | null = null;
  private remoteHeldMesh: THREE.Group | null = null;
  private remoteHoldingSig = 'none';
  private remoteVisible = false;
  private remoteConnected = false;
  private remoteName: string | null = null;
  private localSlot: 0 | 1 = 0;
  private lastInteractSendMs = 0;

  // World interaction state
  private activeStation: StationRuntime | null = null;
  private prevActiveStation: StationRuntime | null = null;
  private sinkRunning = false;
  private sinkTimer = 0;
  private bellBounce = 0;
  private trashOpenTimer = 0;
  private steamTimer = 0;

  // Orders, customers, economy & progression (Phase 4)
  private coins = 0; // Shared restaurant wallet
  private sessionCoins = 0;
  private score = 0;
  private servedCount = 0;
  private failedCount = 0;
  private satisfactionSamples: number[] = [];
  private satisfaction = 100;
  private shiftDuration: number = GAME_CONSTANTS.SHIFT_DURATION_SEC;
  private shiftTimeRemaining: number = GAME_CONSTANTS.SHIFT_DURATION_SEC;
  private upgrades: UpgradeLevels = createDefaultUpgrades();
  private bestScore = 0;
  private lastResults: SessionSummary | null = null;
  private orders: ActiveOrder[] = [];
  private customers: (CustomerSnapshot & { stateTimer?: number })[] = [];
  private customerRigs = new Map<number, CustomerRigEntry>();
  private nextOrderId = 1;
  private nextCustomerId = 1;
  private nextOrderTimer = 0;
  private lastOrderUiPush = 0;

  // Camera orbit rotation state
  private cameraYaw = 0;
  private cameraYawTarget = 0;
  private camDragPointerId: number | null = null;
  private camDragLastX = 0;

  // Input state
  private keys: Record<string, boolean> = {};
  private joyX = 0;
  private joyZ = 0;

  // Game & HUD state
  private mode: GameMode = 'menu';
  private started = false;
  private cameraMode: CameraMode = 'follow';
  private interactionCount = 0;
  private toastMessage: string | null = null;
  private toastSeq = 0;
  private lastPromptKey = '';
  private webglError: string | null = null;
  private connectionStatus: ConnectionStatus = 'offline';
  private roomSnapshot: RoomSnapshot | null = null;
  private localPlayerId: string | null = null;

  // Bound event listeners
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onVisibilityChangeBound: () => void;
  private onCanvasPointerDownBound: (e: PointerEvent) => void;
  private onCanvasPointerMoveBound: (e: PointerEvent) => void;
  private onCanvasPointerUpBound: (e: PointerEvent) => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      Math.max(1, container.clientWidth),
      Math.max(1, container.clientHeight)
    );
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const bgHex = '#faeedc';
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.Fog(bgHex, 20, 42);
    this.floatingText = new FloatingTextManager(this.scene);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.68;
    pmremGenerator.dispose();

    const aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    const fov = aspect < 0.9 ? 54 : aspect < 1.2 ? 48 : 42;
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.2, 80);
    this.camera.position.set(2.4, 9.6, 12.2);
    _camCurrentLook.set(0, 0.85, -0.4);
    this.camera.lookAt(_camCurrentLook);

    // 3-point warm/cool studio lighting rig
    const hemi = new THREE.HemisphereLight('#dff3ff', '#f3cfa7', 0.9);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff0d4', 1.9);
    keyLight.position.set(7.5, 13.5, 8.5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 32;
    const d = 10.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    this.scene.add(keyLight);
    this.keyLight = keyLight;

    // Load saved adaptive quality tier
    try {
      const savedQ = window.localStorage.getItem(QUALITY_STORAGE_KEY) as QualityTier | null;
      if (savedQ === 'auto' || savedQ === 'high' || savedQ === 'balanced' || savedQ === 'low') {
        this.qualityTier = savedQ;
      }
    } catch {
      // Ignore storage errors
    }
    this.applyQualityProfile(this.qualityTier);

    const rimLight = new THREE.DirectionalLight('#b9dcff', 0.55);
    rimLight.position.set(-9, 7, -8);
    this.scene.add(rimLight);

    const islandGlow = new THREE.PointLight('#ffdca8', 0.9, 10, 1.8);
    islandGlow.position.set(0, 3.3, 0.4);
    this.scene.add(islandGlow);

    // Build procedural assets & scene
    this.textures = createDinerTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.materials = createDinerMaterials(this.textures, this.isSoftwareGl);
    this.foods = createFoodFactory();
    this.kitchen = buildKitchen(this.materials, this.foods);
    this.scene.add(this.kitchen.root);

    // Hero chibi chef Mochi (Host - coral) & Partner chef Matcha (mint)
    this.hostChef = createChibiChef(this.materials.contactShadow, {
      hair: '#5a3a29',
      scarf: '#f16c52',
      apron: '#f7a582',
      pants: '#4c5f72',
      shoes: '#6b422e',
    });
    this.hostChef.root.scale.setScalar(this.chefScale);
    this.hostChef.root.position.set(this.chefX, 0, this.chefZ);
    this.hostChef.root.rotation.y = this.chefYaw;
    this.scene.add(this.hostChef.root);

    this.partnerChef = createChibiChef(this.materials.contactShadow, {
      hair: '#3e5449',
      scarf: '#33a382',
      apron: '#7dd4b8',
      pants: '#3e5662',
      shoes: '#4b5a4e',
    });
    this.partnerChef.root.scale.setScalar(this.chefScale);
    this.partnerChef.root.position.set(1.15, 0, 1.72);
    this.partnerChef.root.rotation.y = 0.22;
    this.partnerChef.root.visible = false;
    this.scene.add(this.partnerChef.root);

    this.chef = this.hostChef;
    this.remoteChef = this.partnerChef;

    // Floating crisp nameplates used in Co-op mode
    this.localNameTag = createNameTagSprite();
    this.localNameTag.sprite.position.set(0, 2.02, 0);
    this.localNameTag.sprite.visible = false;
    this.chef.root.add(this.localNameTag.sprite);

    this.remoteNameTag = createNameTagSprite();
    this.remoteNameTag.sprite.position.set(0, 2.02, 0);
    this.remoteNameTag.sprite.visible = false;
    this.remoteChef.root.add(this.remoteNameTag.sprite);

    // Realtime multiplayer client (connects on demand when creating/joining a room)
    this.network = new DinerNetworkClient({
      onStatus: (status) => {
        this.connectionStatus = status;
        this.emitHud();
      },
      onRoomState: (snapshot) => this.applyRoomSnapshot(snapshot),
      onPlayerMoved: (payload) => this.applyRemoteMove(payload),
      onEffect: (event) => this.applyNetworkEffect(event),
      onNotice: (message) => {
        this.pushToast(message);
        this.emitHud();
      },
      onRoomClosed: (reason) => {
        this.exitToMenu(reason);
      },
    });

    // Station floor target ring
    const ringGeo = new THREE.RingGeometry(0.46, 0.62, 28);
    this.targetRingMat = new THREE.MeshBasicMaterial({
      color: '#ff9669',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.targetRing = new THREE.Mesh(ringGeo, this.targetRingMat);
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.position.y = 0.03;
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);

    const innerDiscGeo = new THREE.CircleGeometry(0.46, 24);
    this.targetInnerMat = new THREE.MeshBasicMaterial({
      color: '#ffdd9b',
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });
    this.targetInnerDisc = new THREE.Mesh(innerDiscGeo, this.targetInnerMat);
    this.targetInnerDisc.rotation.x = -Math.PI / 2;
    this.targetInnerDisc.position.y = 0.025;
    this.targetInnerDisc.visible = false;
    this.scene.add(this.targetInnerDisc);

    const markerGeo = new THREE.RingGeometry(0.32, 0.42, 24);
    this.stationMarkerMat = new THREE.MeshBasicMaterial({
      color: '#ffd068',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.stationMarkerRing = new THREE.Mesh(markerGeo, this.stationMarkerMat);
    this.stationMarkerRing.rotation.x = -Math.PI / 2;
    this.stationMarkerRing.visible = false;
    this.scene.add(this.stationMarkerRing);

    const diamondGeo = new THREE.OctahedronGeometry(0.14, 0);
    this.stationDiamondMat = new THREE.MeshStandardMaterial({
      color: '#ff9468',
      emissive: new THREE.Color('#ff7043'),
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.1,
    });
    this.stationDiamond = new THREE.Mesh(diamondGeo, this.stationDiamondMat);
    this.stationDiamond.scale.set(0.95, 1.35, 0.95);
    this.stationDiamond.visible = false;
    this.scene.add(this.stationDiamond);

    // Diegetic 3D world-space progress bars for Stove & Chopping Board
    this.stoveProgressBar = createWorldProgressBar(1.02, 0.17);
    this.stoveProgressBar.group.position.set(
      this.kitchen.steamAnchor.x,
      2.02,
      this.kitchen.steamAnchor.z
    );
    this.scene.add(this.stoveProgressBar.group);

    this.chopProgressBar = createWorldProgressBar(0.96, 0.16);
    this.chopProgressBar.group.position.set(-1.55, 1.88, 0.2);
    this.scene.add(this.chopProgressBar.group);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind listeners
    this.onResizeBound = () => this.handleResize();
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onBlurBound = () => this.clearInputs();
    this.onVisibilityChangeBound = () => {
      if (document.hidden) this.clearInputs();
    };
    this.onCanvasPointerDownBound = (e) => this.handleCanvasPointerDown(e);
    this.onCanvasPointerMoveBound = (e) => this.handleCanvasPointerMove(e);
    this.onCanvasPointerUpBound = (e) => this.handleCanvasPointerUp(e);
    this.onContextLostBound = (e) => this.handleContextLost(e);
    this.onContextRestoredBound = () => this.handleContextRestored();

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onCanvasPointerDownBound);
    this.renderer.domElement.addEventListener('pointermove', this.onCanvasPointerMoveBound);
    this.renderer.domElement.addEventListener('pointerup', this.onCanvasPointerUpBound);
    this.renderer.domElement.addEventListener('pointercancel', this.onCanvasPointerUpBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound, false);

    this.emitHud();
    void this.loadInitialProgress();
    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  private applyQualityProfile(tier: QualityTier): void {
    const effective =
      tier === 'auto' ? (this.autoScaledDown ? 'balanced' : 'high') : tier;
    const dpr = window.devicePixelRatio || 1;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
      this.maxParticles = 28;
      return;
    }
    if (effective === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
      this.maxParticles = 20;
    } else if (effective === 'balanced') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.maxParticles = 34;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.maxParticles = 54;
    }
  }

  public setQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
    this.autoScaledDown = false;
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, tier);
    } catch {
      // Ignore storage errors
    }
    this.applyQualityProfile(tier);
    this.emitHud();
  }

  public setMasterVolume(v: number): void {
    this.audio.unlock();
    this.audio.setMasterVolume(v);
    this.emitHud();
  }

  public setMusicVolume(v: number): void {
    this.audio.unlock();
    this.audio.setMusicVolume(v);
    this.emitHud();
  }

  public setSfxVolume(v: number): void {
    this.audio.unlock();
    this.audio.setSfxVolume(v);
    this.emitHud();
  }

  public playUiTap(): void {
    this.audio.unlock();
    this.audio.playUiTap();
  }

  public onAppPause(): void {
    this.clearInputs();
    this.audio.setSizzling(false);
    this.audio.setPaused(true);
  }

  public onAppResume(): void {
    this.audio.setPaused(false);
    if (this.mode === 'coop' || this.mode === 'lobby' || this.network.hasPendingSession()) {
      this.network.forceReconnect();
    }
  }

  public tryResumeSession(): void {
    this.network.tryResumeSession();
  }

  private async loadInitialProgress(): Promise<void> {
    try {
      const res = await fetch(apiUrl('/api/progress'));
      if (!res.ok) return;
      const body = (await res.json()) as { ok?: boolean; progress?: PersistentProgress };
      const data = body.progress;
      if (!data || this.disposed) return;
      this.coins = Math.max(0, Math.floor(data.walletCoins ?? 0));
      this.upgrades = { ...createDefaultUpgrades(), ...(data.upgrades ?? {}) };
      this.bestScore = Math.max(0, Math.floor(data.bestScore ?? 0));
      this.kitchen.applyDecor(this.upgrades.decor_furniture, this.upgrades.decor_lighting);
      this.emitHud();
    } catch {
      // Offline/transient startup error — defaults remain usable
    }
  }

  private clearCustomerRigs(): void {
    this.customerRigs.forEach((entry) => {
      this.scene.remove(entry.rig.root);
      entry.rig.dispose();
      if (entry.foodMesh) {
        this.scene.remove(entry.foodMesh);
      }
    });
    this.customerRigs.clear();
  }

  private spawnLocalCustomer(): void {
    const maxSeats = getMaxSeats(this.upgrades);
    const taken = new Set(this.customers.map((c) => c.seatIndex));
    const freeIndices: number[] = [];
    for (let i = 0; i < Math.min(maxSeats, DINING_SEATS.length); i++) {
      if (!taken.has(i)) freeIndices.push(i);
    }
    if (freeIndices.length === 0) return;

    const seatIndex = freeIndices[Math.floor(Math.random() * freeIndices.length)];
    const seat = DINING_SEATS[seatIndex];
    const recipe = RECIPE_LIST[Math.floor(Math.random() * RECIPE_LIST.length)];
    const maxPatience = Math.round(recipe.basePatienceSec * getPatienceMultiplier(this.upgrades));

    const id = this.nextCustomerId++;
    this.customers.push({
      id,
      seatIndex,
      state: 'ARRIVING',
      stateTimer: 0,
      appearanceSeed: id,
      recipeId: recipe.id,
      orderId: null,
      x: seat.entryX,
      z: seat.entryZ,
      yaw: Math.atan2(seat.seatX - seat.entryX, seat.seatZ - seat.entryZ),
      happy: true,
      patience: maxPatience,
      maxPatience,
    });
  }

  private computeLocalSatisfaction(): number {
    if (this.satisfactionSamples.length === 0) return 100;
    const sum = this.satisfactionSamples.reduce((a, b) => a + b, 0);
    return Math.round(sum / this.satisfactionSamples.length);
  }

  private endSoloShift(): void {
    this.started = false;
    this.mode = 'results';
    this.shiftTimeRemaining = 0;
    const sat = this.computeLocalSatisfaction();
    this.satisfaction = sat;
    const fallbackSummary: SessionSummary = {
      servedCount: this.servedCount,
      failedCount: this.failedCount,
      sessionCoins: this.sessionCoins,
      sessionScore: this.score,
      satisfaction: sat,
      walletCoins: this.coins,
      bestScore: Math.max(this.bestScore, this.score),
      durationSec: this.shiftDuration,
    };
    this.lastResults = fallbackSummary;
    this.bestScore = fallbackSummary.bestScore;
    this.audio.playServeSuccess();
    this.pushToast('Shift complete! Check your diner results.');
    this.emitHud();

    // Persist solo shift earnings to the shared server progress store
    void fetch(apiUrl('/api/progress/solo-result'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionCoins: this.sessionCoins,
        sessionScore: this.score,
        servedCount: this.servedCount,
        failedCount: this.failedCount,
      }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const body = (await res.json()) as { ok?: boolean; progress?: PersistentProgress };
        const saved = body.progress;
        if (!saved || this.disposed) return;
        this.coins = saved.walletCoins;
        this.bestScore = saved.bestScore;
        this.upgrades = { ...createDefaultUpgrades(), ...(saved.upgrades ?? {}) };
        if (this.lastResults) {
          this.lastResults = {
            ...this.lastResults,
            walletCoins: saved.walletCoins,
            bestScore: saved.bestScore,
          };
        }
        this.emitHud();
      })
      .catch(() => {
        // Keep local summary visible even if persistence request fails
      });
  }

  public startGame(): void {
    this.startSoloGame();
  }

  public startSoloGame(): void {
    this.audio.unlock();
    this.clearKitchenStationsLocal();
    this.clearCustomerRigs();
    this.assignChefSlot(0);
    this.remoteVisible = false;
    this.remoteChef.root.visible = false;
    this.localNameTag.sprite.visible = false;
    this.remoteNameTag.sprite.visible = false;

    this.mode = 'solo';
    this.started = true;
    this.lastResults = null;
    this.chefX = -0.3;
    this.chefZ = 1.65;
    this.chefYaw = Math.PI;
    this.chefVelX = 0;
    this.chefVelZ = 0;
    this.setHolding(null);
    this.sessionCoins = 0;
    this.score = 0;
    this.servedCount = 0;
    this.failedCount = 0;
    this.satisfactionSamples = [];
    this.satisfaction = 100;
    this.shiftDuration = GAME_CONSTANTS.SHIFT_DURATION_SEC;
    this.shiftTimeRemaining = this.shiftDuration;
    this.orders = [];
    this.customers = [];
    this.kitchen.applyDecor(this.upgrades.decor_furniture, this.upgrades.decor_lighting);
    this.spawnLocalCustomer();
    this.nextOrderTimer = 8;
    this.chef.triggerHop();
    this.audio.playBell();
    this.bellBounce = 1.0;
    this.spawnBurst(this.kitchen.bellAnchor, this.particleSparkMat, 7, 1.4, 2.2);
    this.pushToast('Shift started! Burgers, Pizza & Pancakes await.');
    this.emitHud();
  }

  public async createCoopRoom(playerName: string): Promise<{ ok: boolean; error?: string }> {
    this.audio.unlock();
    const ack = await this.network.createRoom(playerName);
    if (!ack.ok) {
      this.emitHud();
      return { ok: false, error: ack.error ?? 'Could not create room.' };
    }
    this.localPlayerId = ack.playerId ?? null;
    if (ack.room) {
      this.applyRoomSnapshot(ack.room);
    }
    return { ok: true };
  }

  public async joinCoopRoom(
    code: string,
    playerName: string
  ): Promise<{ ok: boolean; error?: string }> {
    this.audio.unlock();
    const ack = await this.network.joinRoom(code, playerName);
    if (!ack.ok) {
      this.emitHud();
      return { ok: false, error: ack.error ?? 'Could not join room.' };
    }
    this.localPlayerId = ack.playerId ?? null;
    if (ack.room) {
      this.applyRoomSnapshot(ack.room);
    }
    return { ok: true };
  }

  public async setCoopReady(ready: boolean): Promise<{ ok: boolean; error?: string }> {
    this.audio.unlock();
    return this.network.setReady(ready);
  }

  public async startCoopMatch(): Promise<{ ok: boolean; error?: string }> {
    this.audio.unlock();
    return this.network.startMatch();
  }

  public async startNextShift(): Promise<{ ok: boolean; error?: string }> {
    this.audio.unlock();
    if (this.roomSnapshot) {
      return this.network.startNextShift();
    }
    this.startSoloGame();
    return { ok: true };
  }

  public async buyUpgrade(
    upgradeId: UpgradeId
  ): Promise<{ ok: boolean; error?: string; toast?: string }> {
    this.audio.unlock();
    if (this.roomSnapshot) {
      const ack = await this.network.buyUpgrade(upgradeId);
      if (ack.ok && ack.progress) {
        this.coins = ack.progress.walletCoins;
        this.upgrades = { ...createDefaultUpgrades(), ...(ack.progress.upgrades ?? {}) };
        this.bestScore = ack.progress.bestScore;
        this.kitchen.applyDecor(this.upgrades.decor_furniture, this.upgrades.decor_lighting);
        this.audio.playCookReady();
        this.emitHud();
      }
      return ack;
    }

    try {
      const res = await fetch(apiUrl('/api/progress/upgrade'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ upgradeId }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        toast?: string;
        progress?: PersistentProgress;
      };
      if (data.ok && data.progress) {
        this.coins = data.progress.walletCoins;
        this.upgrades = { ...createDefaultUpgrades(), ...(data.progress.upgrades ?? {}) };
        this.bestScore = data.progress.bestScore;
        this.kitchen.applyDecor(this.upgrades.decor_furniture, this.upgrades.decor_lighting);
        this.audio.playCookReady();
        if (data.toast) this.pushToast(data.toast);
        this.emitHud();
      }
      return { ok: data.ok, error: data.error, toast: data.toast };
    } catch {
      return { ok: false, error: 'Could not reach server to buy upgrade.' };
    }
  }

  public async leaveCoopRoom(): Promise<void> {
    this.audio.unlock();
    await this.network.leaveRoom();
    this.exitToMenu('Left the multiplayer room.');
  }

  private exitToMenu(toast?: string): void {
    this.clearKitchenStationsLocal();
    this.clearCustomerRigs();
    this.assignChefSlot(0);
    this.setHolding(null);
    this.setRemoteHolding(null);
    this.remoteVisible = false;
    this.remoteChef.root.visible = false;
    this.localNameTag.sprite.visible = false;
    this.remoteNameTag.sprite.visible = false;
    this.roomSnapshot = null;
    this.localPlayerId = null;
    this.remoteName = null;
    this.remoteConnected = false;
    this.mode = 'menu';
    this.started = false;
    this.orders = [];
    this.customers = [];
    this.sessionCoins = 0;
    this.score = 0;
    this.servedCount = 0;
    this.failedCount = 0;
    this.satisfactionSamples = [];
    this.satisfaction = 100;
    this.shiftTimeRemaining = this.shiftDuration;
    this.lastResults = null;
    this.chefX = -0.3;
    this.chefZ = 1.65;
    this.chefYaw = Math.PI;
    this.cameraYawTarget = 0;
    if (toast) this.pushToast(toast);
    void this.loadInitialProgress();
    this.emitHud();
  }

  private assignChefSlot(slot: 0 | 1): void {
    if (this.localSlot === slot) return;
    // Detach carried meshes & name tags cleanly before swapping rigs
    if (this.heldMesh) {
      this.chef.carryAnchor.remove(this.heldMesh);
      this.heldMesh = null;
    }
    if (this.remoteHeldMesh) {
      this.remoteChef.carryAnchor.remove(this.remoteHeldMesh);
      this.remoteHeldMesh = null;
    }
    this.chef.root.remove(this.localNameTag.sprite);
    this.remoteChef.root.remove(this.remoteNameTag.sprite);

    this.localSlot = slot;
    if (slot === 0) {
      this.chef = this.hostChef;
      this.remoteChef = this.partnerChef;
    } else {
      this.chef = this.partnerChef;
      this.remoteChef = this.hostChef;
    }

    this.chef.root.add(this.localNameTag.sprite);
    this.remoteChef.root.add(this.remoteNameTag.sprite);
    this.holdingSig = 'none';
    this.remoteHoldingSig = 'none';
    if (this.holding) this.syncHeldMesh(this.holding, true);
    if (this.remoteHolding) this.syncRemoteHeldMesh(this.remoteHolding, true);
  }

  private clearKitchenStationsLocal(): void {
    for (const st of this.kitchen.stations) {
      this.clearStationItem(st);
    }
    this.sinkRunning = false;
    this.sinkTimer = 0;
  }

  private applyRoomSnapshot(snapshot: RoomSnapshot): void {
    const prevPhase = this.roomSnapshot?.phase;
    this.roomSnapshot = snapshot;
    const myId = this.localPlayerId ?? this.network.getLocalPlayerId();
    this.localPlayerId = myId;

    const me = snapshot.players.find((p) => p.id === myId) ?? snapshot.players[0] ?? null;
    const partner = snapshot.players.find((p) => p.id !== me?.id) ?? null;

    if (me) {
      this.assignChefSlot(me.slot);
      this.chef.root.visible = true;
      this.localNameTag.update(me.name, me.slot === 0 ? '#f26c4f' : '#33a382', !me.connected);
      this.localNameTag.sprite.visible = snapshot.phase === 'playing';

      // Authoritative spawn sync on match start
      if (snapshot.phase === 'playing' && prevPhase !== 'playing') {
        this.chefX = me.x;
        this.chefZ = me.z;
        this.chefYaw = me.yaw;
        this.chefVelX = 0;
        this.chefVelZ = 0;
        this.cameraYawTarget = 0;
      }

      this.syncHeldMesh(me.holding, false);
    }

    if (partner) {
      this.remoteVisible = true;
      this.remoteChef.root.visible = true;
      this.remoteConnected = partner.connected;
      this.remoteName = partner.name;
      this.remoteTargetX = partner.x;
      this.remoteTargetZ = partner.z;
      this.remoteTargetYaw = partner.yaw;
      this.remoteSpeedNorm = partner.connected ? partner.speedNorm : 0;
      this.remoteNameTag.update(
        partner.name,
        partner.slot === 0 ? '#f26c4f' : '#33a382',
        !partner.connected
      );
      this.remoteNameTag.sprite.visible = snapshot.phase === 'playing';
      if (prevPhase !== 'playing' && snapshot.phase === 'playing') {
        this.remoteX = partner.x;
        this.remoteZ = partner.z;
        this.remoteYaw = partner.yaw;
      }
      this.syncRemoteHeldMesh(partner.holding, false);
    } else {
      this.remoteVisible = false;
      this.remoteConnected = false;
      this.remoteName = null;
      this.remoteChef.root.visible = false;
      this.remoteNameTag.sprite.visible = false;
      this.setRemoteHolding(null);
    }

    // Reconcile stations strictly from server state
    for (const sSnap of snapshot.stations) {
      const st = this.kitchen.stations.find((item) => item.id === sSnap.id);
      if (!st) continue;
      const curSig = itemSignature(st.placedItem);
      const nextSig = itemSignature(sSnap.placedItem);
      if (curSig !== nextSig) {
        if (sSnap.placedItem) {
          this.placeOnStation(st, sSnap.placedItem);
        } else {
          this.clearStationItem(st);
        }
      }
      st.cookTime = sSnap.cookTime;
      st.burnTime = sSnap.burnTime;
      st.chopSteps = sSnap.chopSteps;
    }

    this.orders = snapshot.orders.map((o) => ({ ...o }));
    this.customers = snapshot.customers.map((c) => ({ ...c }));
    this.coins = snapshot.coins;
    this.sessionCoins = snapshot.sessionCoins;
    this.score = snapshot.score;
    this.servedCount = snapshot.servedCount;
    this.failedCount = snapshot.failedCount;
    this.satisfaction = snapshot.satisfaction;
    this.shiftTimeRemaining = snapshot.shiftTimeRemaining;
    this.shiftDuration = snapshot.shiftDuration;
    this.upgrades = { ...createDefaultUpgrades(), ...(snapshot.upgrades ?? {}) };
    this.bestScore = snapshot.bestScore;
    this.lastResults = snapshot.lastResults;
    this.sinkRunning = snapshot.sinkRunning;
    this.sinkTimer = snapshot.sinkTimer;

    this.kitchen.applyDecor(this.upgrades.decor_furniture, this.upgrades.decor_lighting);

    if (snapshot.phase === 'lobby') {
      this.mode = 'lobby';
      this.started = false;
      this.clearCustomerRigs();
      this.chefX = GAME_CONSTANTS.PLAYER_SPAWNS[this.localSlot].x;
      this.chefZ = GAME_CONSTANTS.PLAYER_SPAWNS[this.localSlot].z;
      this.chefYaw = 0.25;
      if (partner) {
        this.remoteX = GAME_CONSTANTS.PLAYER_SPAWNS[partner.slot].x;
        this.remoteZ = GAME_CONSTANTS.PLAYER_SPAWNS[partner.slot].z;
        this.remoteYaw = -0.25;
      }
    } else if (snapshot.phase === 'results') {
      this.mode = 'results';
      this.started = false;
    } else {
      this.mode = 'coop';
      this.started = true;
    }

    this.emitHud();
  }

  private applyRemoteMove(payload: {
    id: string;
    x: number;
    z: number;
    yaw: number;
    speedNorm: number;
  }): void {
    if (payload.id === this.localPlayerId) return;
    this.remoteTargetX = payload.x;
    this.remoteTargetZ = payload.z;
    this.remoteTargetYaw = payload.yaw;
    this.remoteSpeedNorm = payload.speedNorm;
    this.remoteVisible = true;
    this.remoteChef.root.visible = true;
  }

  private applyNetworkEffect(event: GameEffectEvent): void {
    const isLocal = event.playerId === this.localPlayerId;
    const actor = event.playerId ? (isLocal ? this.chef : this.remoteChef) : null;
    const st = event.stationId
      ? this.kitchen.stations.find((s) => s.id === event.stationId)
      : undefined;

    if (event.toast) {
      this.pushToast(event.toast);
      this.emitHud();
    }

    switch (event.type) {
      case 'pickup':
        actor?.triggerHop();
        if (isLocal) this.audio.playPickup();
        break;
      case 'place':
        actor?.triggerHop();
        if (isLocal) this.audio.playPlace();
        if (event.stationId === 'stove_main') {
          this.spawnBurst(this.kitchen.steamAnchor, this.particleSteamMat, 5, 0.8, -0.4);
        }
        break;
      case 'chop':
        actor?.triggerChop();
        this.audio.playChop();
        if (st) {
          st.slotAnchor.getWorldPosition(_slotWorldPos);
          _slotWorldPos.y += 0.14;
          const isTomato = st.placedItem?.id === 'tomato';
          this.spawnBurst(
            _slotWorldPos,
            isTomato ? this.particleChopMat : this.particleLettuceMat,
            6,
            1.35,
            3.0
          );
        }
        break;
      case 'trash':
        actor?.triggerHop();
        this.trashOpenTimer = 0.72;
        this.audio.playTrash();
        this.spawnBurst(this.kitchen.trashAnchor, this.particleSmokeMat, 5, 0.9, 1.5);
        break;
      case 'water':
        actor?.triggerHop();
        this.audio.playWater();
        this.spawnBurst(this.kitchen.sinkAnchor, this.particleWaterMat, 7, 1.2, 2.2);
        break;
      case 'bell':
        actor?.triggerHop();
        this.bellBounce = 1.0;
        this.audio.playBell();
        this.spawnBurst(this.kitchen.bellAnchor, this.particleSparkMat, 8, 1.6, 2.0);
        break;
      case 'assemble':
        actor?.triggerHop();
        this.audio.playAssemble();
        if (st) {
          st.slotAnchor.getWorldPosition(_slotWorldPos);
          _slotWorldPos.y += 0.2;
          this.spawnBurst(_slotWorldPos, this.particleSparkMat, 6, 1.2, 2.0);
        }
        break;
      case 'cook_ready':
        actor?.triggerHop();
        this.audio.playCookReady();
        if (st) {
          st.slotAnchor.getWorldPosition(_slotWorldPos);
          _slotWorldPos.y += 0.2;
          this.spawnBurst(_slotWorldPos, this.particleSparkMat, 10, 1.5, 1.9);
        } else {
          this.spawnBurst(this.kitchen.steamAnchor, this.particleSparkMat, 9, 1.3, 1.8);
        }
        break;
      case 'burn':
        actor?.setExpression('oops', 1.3);
        this.audio.playBurn();
        this.spawnBurst(this.kitchen.steamAnchor, this.particleSmokeMat, 8, 1.1, -0.6);
        this.floatingText.spawn(this.kitchen.steamAnchor.clone().add(new THREE.Vector3(0, 0.5, 0)), 'Burnt!', '#c94338');
        break;
      case 'serve':
        actor?.triggerServe();
        this.bellBounce = 1.0;
        this.servePunch = 1.0;
        this.audio.playServeSuccess();
        this.audio.playCoin();
        this.spawnBurst(this.kitchen.bellAnchor, this.particleSparkMat, 18, 2.2, 2.0);
        this.floatingText.spawn(this.kitchen.bellAnchor.clone().add(new THREE.Vector3(0, 0.55, 0)), 'Served!', '#2e8767');
        break;
      case 'hint':
        if (isLocal) {
          this.chef.setExpression('oops', 0.85);
          this.audio.playHint();
        }
        break;
      case 'customer_angry':
        this.audio.playBurn();
        this.floatingText.spawn(new THREE.Vector3(0, 2.2, 5.2), 'Missed!', '#c94338');
        break;
      case 'upgrade_bought':
        this.chef.triggerServe();
        this.audio.playCoin();
        this.audio.playCookReady();
        this.spawnBurst(this.kitchen.bellAnchor, this.particleSparkMat, 16, 2.1, 1.8);
        this.floatingText.spawn(this.kitchen.bellAnchor.clone().add(new THREE.Vector3(0, 0.6, 0)), 'Upgraded!', '#d99a26');
        break;
      case 'shift_end':
        this.audio.playServeSuccess();
        this.spawnBurst(this.kitchen.bellAnchor, this.particleSparkMat, 20, 2.3, 1.8);
        break;
      case 'hop':
        actor?.triggerHop();
        break;
    }
  }

  public setJoystick(x: number, y: number): void {
    const mag = Math.hypot(x, y);
    if (mag < 0.1) {
      this.joyX = 0;
      this.joyZ = 0;
      return;
    }
    this.joyX = THREE.MathUtils.clamp(x, -1, 1);
    this.joyZ = THREE.MathUtils.clamp(y, -1, 1);
  }

  public toggleCameraMode(): void {
    this.audio.unlock();
    this.cameraMode = this.cameraMode === 'follow' ? 'overview' : 'follow';
    this.cameraYawTarget = 0;
    this.emitHud();
  }

  public rotateCameraStep(deltaRad: number): void {
    this.audio.unlock();
    this.cameraYawTarget = THREE.MathUtils.clamp(
      this.cameraYawTarget + deltaRad,
      -0.56,
      0.56
    );
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud();
  }

  public resetChefPosition(): void {
    this.audio.unlock();
    const spawn =
      this.mode === 'coop'
        ? GAME_CONSTANTS.PLAYER_SPAWNS[this.localSlot]
        : { x: -0.3, z: 1.65, yaw: Math.PI };
    this.chefX = spawn.x;
    this.chefZ = spawn.z;
    this.chefVelX = 0;
    this.chefVelZ = 0;
    this.chefYaw = spawn.yaw;
    this.interactFaceYaw = null;
    this.cameraYawTarget = 0;
    this.chef.triggerHop();
    this.audio.playPickup();
    this.pushToast('Back to center!');
    this.emitHud();
  }

  public triggerInteract(): void {
    this.audio.unlock();
    if (!this.started) {
      if (this.mode === 'menu') {
        this.startSoloGame();
      }
      return;
    }
    if (!this.activeStation) return;

    const st = this.activeStation;
    const held = this.holding;
    this.interactFaceYaw = Math.atan2(st.worldX - this.chefX, st.worldZ - this.chefZ);

    // Phase 3 Co-op: server validates and executes the interaction atomically
    if (this.mode === 'coop') {
      const now = performance.now();
      if (now - this.lastInteractSendMs < 110) return;
      this.lastInteractSendMs = now;
      this.interactionCount++;
      void this.network
        .interactStation(st.id, this.chefX, this.chefZ)
        .then((ack) => {
          if (ack.toast) {
            this.pushToast(ack.toast);
            this.emitHud();
          } else if (!ack.ok && ack.error) {
            this.pushToast(ack.error);
            this.emitHud();
          }
        });
      return;
    }

    switch (st.kind) {
      case 'crate': {
        if (!held && st.ingredient) {
          this.setHolding({ id: st.ingredient });
          this.chef.triggerHop();
          this.audio.playPickup();
          this.interactionCount++;
          this.pushToast(`Picked up ${INGREDIENT_META[st.ingredient].label}`);
        } else if (held && st.ingredient && held.id === st.ingredient) {
          this.setHolding(null);
          this.chef.triggerHop();
          this.audio.playPlace();
          this.interactionCount++;
          this.pushToast(`Returned ${INGREDIENT_META[st.ingredient].label}`);
        } else if (
          held &&
          st.ingredient &&
          held.id !== 'burger_plate' &&
          !isFinishedDish(held.id)
        ) {
          const prevLabel = FOOD_META[held.id].label;
          this.setHolding({ id: st.ingredient });
          this.chef.triggerHop();
          this.audio.playPickup();
          this.interactionCount++;
          this.pushToast(`Swapped ${prevLabel} for ${INGREDIENT_META[st.ingredient].label}`);
        } else if (held && (held.id === 'burger_plate' || isFinishedDish(held.id))) {
          this.audio.playHint();
          this.pushToast('Place your dish on a counter first');
        }
        break;
      }

      case 'trash': {
        if (held) {
          const label = getItemDisplayLabel(held);
          this.setHolding(null);
          this.trashOpenTimer = 0.72;
          this.chef.triggerHop();
          this.audio.playTrash();
          this.spawnBurst(this.kitchen.trashAnchor, this.particleSmokeMat, 5, 0.9, 1.5);
          this.interactionCount++;
          this.pushToast(`Tossed ${label}`);
        } else {
          this.trashOpenTimer = 0.45;
          this.audio.playPlace();
          this.interactionCount++;
          this.pushToast('Bin is empty');
        }
        break;
      }

      case 'stove': {
        if (held && !st.placedItem) {
          if (isCookableOnStove(held.id)) {
            this.placeOnStation(st, { id: held.id });
            this.setHolding(null);
            this.chef.triggerHop();
            this.audio.playPlace();
            this.spawnBurst(this.kitchen.steamAnchor, this.particleSteamMat, 5, 0.8, -0.4);
            this.interactionCount++;
            this.pushToast(`Cooking ${FOOD_META[held.id].label}! Grab it when green.`);
          } else {
            this.audio.playHint();
            this.pushToast('Cook Raw Patty, Raw Pizza, or Pancake Batter on the stove');
          }
        } else if (!held && st.placedItem) {
          const picked = st.placedItem;
          this.clearStationItem(st);
          this.setHolding(picked);
          this.chef.triggerHop();
          this.audio.playPickup();
          this.interactionCount++;
          if (picked.id === 'cooked_patty' || isFinishedDish(picked.id)) {
            this.pushToast(`Fresh ${FOOD_META[picked.id].label}!`);
          } else if (picked.id === 'burnt_patty' || picked.id === 'burnt_food') {
            this.pushToast('Oh no, burnt! Toss it in the bin.');
          } else {
            this.pushToast(`Picked up ${FOOD_META[picked.id].label}`);
          }
        } else if (held && st.placedItem) {
          if (
            held.id === 'burger_plate' &&
            st.placedItem.id === 'cooked_patty' &&
            canCombineItems(held, st.placedItem)
          ) {
            const combined = combineItems(held, st.placedItem);
            this.clearStationItem(st);
            this.setHolding(combined);
            this.handleCombineFeedback(combined, this.kitchen.steamAnchor);
          } else {
            this.audio.playHint();
            this.pushToast('Stove pan is busy');
          }
        } else {
          this.audio.playPlace();
          this.pushToast('Bring a Patty, Raw Pizza, or Batter to cook');
        }
        break;
      }

      case 'sink': {
        if (held) {
          if (!st.placedItem) {
            this.placeOnStation(st, held);
            this.setHolding(null);
            this.sinkRunning = true;
            this.sinkTimer = 2.6;
            this.chef.triggerHop();
            this.audio.playWater();
            this.spawnBurst(this.kitchen.sinkAnchor, this.particleWaterMat, 8, 1.3, 2.5);
            this.interactionCount++;
            this.pushToast(`Rinsing ${getItemDisplayLabel(st.placedItem!)}`);
          } else {
            this.swapWithStation(st);
          }
        } else if (st.placedItem) {
          const picked = st.placedItem;
          this.clearStationItem(st);
          this.setHolding(picked);
          this.chef.triggerHop();
          this.audio.playPickup();
          this.interactionCount++;
          this.pushToast(`Picked up ${getItemDisplayLabel(picked)}`);
        } else {
          this.sinkRunning = !this.sinkRunning;
          this.sinkTimer = this.sinkRunning ? 3.5 : 0;
          this.audio.playWater();
          if (this.sinkRunning) {
            this.spawnBurst(this.kitchen.sinkAnchor, this.particleWaterMat, 7, 1.2, 2.2);
          }
          this.interactionCount++;
          this.pushToast(this.sinkRunning ? 'Faucet on' : 'Faucet off');
        }
        break;
      }

      case 'serve': {
        // Serving validates against active ORDERING customer orders across all 3 recipes
        if (held && isFinishedDish(held.id)) {
          this.tryServeDishLocal(held.id, null);
          return;
        }
        if (st.placedItem && isFinishedDish(st.placedItem.id) && !held) {
          this.tryServeDishLocal(st.placedItem.id, st);
          return;
        }
        if (st.hasBell) {
          if (held && held.id === 'burger_plate' && held.plate) {
            const miss = missingPlateParts(held.plate);
            this.audio.playHint();
            this.pushToast(`Almost! Still needs: ${miss.join(', ')}`);
          } else {
            this.bellBounce = 1.0;
            this.chef.triggerHop();
            this.audio.playBell();
            this.spawnBurst(this.kitchen.bellAnchor, this.particleSparkMat, 8, 1.6, 2.0);
            this.interactionCount++;
            this.pushToast(
              this.orders.length > 0
                ? `Orders waiting: ${this.orders.map((o) => RECIPES[o.recipeId].shortName).join(', ')}`
                : 'Order up! Ding!'
            );
          }
          break;
        }
        this.handleCounterInteract(st, held, 'pass');
        break;
      }

      case 'prep': {
        const chopReq = getChopRequired(this.upgrades);
        if (
          st.hasBoard &&
          !held &&
          st.placedItem &&
          (st.placedItem.id === 'tomato' || st.placedItem.id === 'lettuce')
        ) {
          const veg = st.placedItem.id;
          st.chopSteps += 1;
          this.chef.triggerChop();
          this.audio.playChop();
          st.slotAnchor.getWorldPosition(_slotWorldPos);
          _slotWorldPos.y += 0.16;
          this.spawnBurst(
            _slotWorldPos,
            veg === 'tomato' ? this.particleChopMat : this.particleLettuceMat,
            6,
            1.35,
            3.0
          );
          this.interactionCount++;
          if (st.chopSteps >= chopReq) {
            const resultId: FoodItemId = veg === 'tomato' ? 'sliced_tomato' : 'chopped_lettuce';
            this.placeOnStation(st, { id: resultId });
            this.audio.playCookReady();
            this.spawnBurst(_slotWorldPos, this.particleSparkMat, 8, 1.4, 2.0);
            this.pushToast(`${FOOD_META[resultId].label} ready!`);
          } else {
            this.pushToast(`Chopping... ${st.chopSteps}/${chopReq}`);
          }
          break;
        }

        if (st.hasBoard && !held && !st.placedItem) {
          this.chef.triggerChop();
          this.audio.playChop();
          st.slotAnchor.getWorldPosition(_slotWorldPos);
          _slotWorldPos.y += 0.12;
          this.spawnBurst(_slotWorldPos, this.particleSteamMat, 4, 0.9, 2.2);
          this.interactionCount++;
          this.pushToast('Place a Tomato or Lettuce here to chop');
          break;
        }

        this.handleCounterInteract(st, held, 'counter');
        break;
      }
    }

    this.emitHud();
  }

  private handleCounterInteract(
    st: StationRuntime,
    held: HeldItem | null,
    surfaceLabel: 'counter' | 'pass'
  ): void {
    // 1. Place on empty counter
    if (held && !st.placedItem) {
      this.placeOnStation(st, held);
      this.setHolding(null);
      this.chef.triggerHop();
      this.audio.playPlace();
      this.interactionCount++;
      if (st.hasBoard && (held.id === 'tomato' || held.id === 'lettuce')) {
        const chopReq = getChopRequired(this.upgrades);
        this.pushToast(`Tap to chop ${FOOD_META[held.id].label} (${chopReq}x)`);
      } else {
        this.pushToast(`Placed ${getItemDisplayLabel(held)} on ${surfaceLabel}`);
      }
      return;
    }

    // 2. Pick up from counter
    if (!held && st.placedItem) {
      const picked = st.placedItem;
      this.clearStationItem(st);
      this.setHolding(picked);
      this.chef.triggerHop();
      this.audio.playPickup();
      this.interactionCount++;
      this.pushToast(`Picked up ${getItemDisplayLabel(picked)}`);
      return;
    }

    // 3. Combine burger ingredients seamlessly!
    if (held && st.placedItem && canCombineItems(held, st.placedItem)) {
      const combined = combineItems(held, st.placedItem);
      this.placeOnStation(st, combined);
      this.setHolding(null);
      st.slotAnchor.getWorldPosition(_slotWorldPos);
      _slotWorldPos.y += 0.2;
      this.handleCombineFeedback(combined, _slotWorldPos);
      return;
    }

    // 4. Otherwise swap cleanly
    if (held && st.placedItem) {
      this.swapWithStation(st);
    }
  }

  private handleCombineFeedback(result: HeldItem, burstOrigin: THREE.Vector3): void {
    this.chef.triggerHop();
    this.interactionCount++;
    if (result.id === 'classic_burger') {
      this.audio.playCookReady();
      this.spawnBurst(burstOrigin, this.particleSparkMat, 12, 1.8, 1.9);
      this.pushToast('Classic Burger ready! Serve it at the pass!');
    } else if (result.id === 'raw_pizza') {
      this.audio.playAssemble();
      this.spawnBurst(burstOrigin, this.particleSparkMat, 8, 1.4, 2.0);
      this.pushToast('Raw Pizza ready! Bake it on the stove.');
    } else if (result.id === 'raw_pancake') {
      this.audio.playAssemble();
      this.spawnBurst(burstOrigin, this.particleSparkMat, 8, 1.4, 2.0);
      this.pushToast('Pancake Batter ready! Grill it on the stove.');
    } else {
      this.audio.playAssemble();
      this.spawnBurst(burstOrigin, this.particleSparkMat, 6, 1.2, 2.0);
      this.pushToast(`Stacked! ${getItemDisplayLabel(result)}`);
    }
  }

  private tryServeDishLocal(dishId: FoodItemId, fromStation: StationRuntime | null): void {
    const recipeId = getRecipeIdForItem(dishId);
    if (!recipeId) {
      this.audio.playHint();
      this.pushToast('Finish cooking that dish first!');
      this.emitHud();
      return;
    }

    const orderIdx = this.orders.findIndex((o) => o.recipeId === recipeId);
    if (orderIdx === -1) {
      const wanted =
        this.orders.length > 0
          ? this.orders.map((o) => RECIPES[o.recipeId].shortName).join(', ')
          : 'no active orders yet';
      this.audio.playHint();
      this.pushToast(`Wrong dish! Waiting for: ${wanted}`);
      this.emitHud();
      return;
    }

    if (fromStation) {
      this.clearStationItem(fromStation);
    } else {
      this.setHolding(null);
    }

    const [order] = this.orders.splice(orderIdx, 1);
    const recipe = RECIPES[recipeId];
    const ratio = Math.max(0, Math.min(1, order.timeRemaining / Math.max(1, order.maxTime)));
    const speedTip = ratio > 0.65 ? 6 : ratio > 0.35 ? 3 : 0;
    const decorTip = getDecorTipBonus(this.upgrades);
    const totalCoins = order.rewardCoins + speedTip + decorTip;
    const totalScore = recipe.baseScore + Math.round(ratio * 60) + decorTip * 10;

    this.servedCount += 1;
    this.sessionCoins += totalCoins;
    this.coins += totalCoins;
    this.score += totalScore;
    this.satisfactionSamples.push(Math.max(30, Math.round(ratio * 100)));
    this.satisfaction = this.computeLocalSatisfaction();

    const cust = this.customers.find((c) => c.id === order.customerId);
    if (cust) {
      cust.state = 'EATING';
      cust.stateTimer = GAME_CONSTANTS.CUSTOMER_EAT_SEC;
      cust.orderId = null;
      cust.happy = true;
    }

    this.chef.triggerServe();
    this.bellBounce = 1.0;
    this.servePunch = 1.0;
    this.audio.playServeSuccess();
    this.audio.playCoin();
    this.spawnBurst(this.kitchen.bellAnchor, this.particleSparkMat, 18, 2.2, 2.0);
    this.floatingText.spawn(
      this.kitchen.bellAnchor.clone().add(new THREE.Vector3(0, 0.55, 0)),
      `+${totalCoins}c!`,
      '#d99a26'
    );
    this.interactionCount++;

    const bonusText =
      speedTip + decorTip > 0 ? ` (+${speedTip + decorTip} tip)` : '';
    this.pushToast(`${recipe.name} served! +${totalCoins}c${bonusText}`);
    this.emitHud();
  }

  private setHolding(item: HeldItem | null): void {
    this.syncHeldMesh(item, true);
  }

  private syncHeldMesh(item: HeldItem | null, force: boolean): void {
    const sig = itemSignature(item);
    if (!force && sig === this.holdingSig) return;
    this.holdingSig = sig;
    if (this.heldMesh) {
      this.chef.carryAnchor.remove(this.heldMesh);
      this.heldMesh = null;
    }
    this.holding = item;
    if (item) {
      const m = this.foods.createFood(item.id, 1.26, item.plate);
      this.chef.carryAnchor.add(m);
      this.heldMesh = m;
    }
  }

  private setRemoteHolding(item: HeldItem | null): void {
    this.syncRemoteHeldMesh(item, true);
  }

  private syncRemoteHeldMesh(item: HeldItem | null, force: boolean): void {
    const sig = itemSignature(item);
    if (!force && sig === this.remoteHoldingSig) return;
    this.remoteHoldingSig = sig;
    if (this.remoteHeldMesh) {
      this.remoteChef.carryAnchor.remove(this.remoteHeldMesh);
      this.remoteHeldMesh = null;
    }
    this.remoteHolding = item;
    if (item) {
      const m = this.foods.createFood(item.id, 1.26, item.plate);
      this.remoteChef.carryAnchor.add(m);
      this.remoteHeldMesh = m;
    }
  }

  private placeOnStation(st: StationRuntime, item: HeldItem): void {
    const keepChop = st.placedItem?.id === item.id;
    if (st.placedMesh) {
      st.slotAnchor.remove(st.placedMesh);
      st.placedMesh = null;
    }
    const mesh = this.foods.createFood(item.id, 1.22, item.plate);
    st.slotAnchor.add(mesh);
    st.placedItem = item;
    st.placedMesh = mesh;
    if (!keepChop) {
      st.cookTime = 0;
      st.burnTime = 0;
      st.chopSteps = 0;
    }
  }

  private clearStationItem(st: StationRuntime): void {
    if (st.placedMesh) {
      st.slotAnchor.remove(st.placedMesh);
      st.placedMesh = null;
    }
    st.placedItem = null;
    st.cookTime = 0;
    st.burnTime = 0;
    st.chopSteps = 0;
  }

  private swapWithStation(st: StationRuntime): void {
    const held = this.holding;
    const onCounter = st.placedItem;
    if (!held || !onCounter) return;
    this.placeOnStation(st, held);
    this.setHolding(onCounter);
    this.chef.triggerHop();
    this.audio.playPickup();
    this.interactionCount++;
    this.pushToast(`Swapped for ${getItemDisplayLabel(onCounter)}`);
  }

  private pushToast(msg: string): void {
    this.toastMessage = msg;
    this.toastSeq += 1;
  }

  private spawnBurst(
    origin: THREE.Vector3,
    material: THREE.Material,
    count: number,
    spread: number,
    gravity: number
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const mesh = new THREE.Mesh(this.particleGeo, material);
      mesh.position.copy(origin);
      const a = Math.random() * Math.PI * 2;
      const spd = spread * (0.35 + Math.random() * 0.65);
      const vel = new THREE.Vector3(
        Math.cos(a) * spd,
        1.1 + Math.random() * 1.4,
        Math.sin(a) * spd
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        startScale: 0.65 + Math.random() * 0.45,
        endScale: 0.08,
        gravity,
      });
    }
  }

  private getActivePlateSnapshot(): BurgerPlateState | null {
    if (this.holding?.id === 'classic_burger') {
      return { hasBun: true, hasPatty: true, hasLettuce: true, hasTomato: true };
    }
    let best: BurgerPlateState | null =
      this.holding?.id === 'burger_plate' && this.holding.plate ? this.holding.plate : null;
    let bestCount = best ? countPlateParts(best) : 0;

    for (const st of this.kitchen.stations) {
      if (st.placedItem?.id === 'classic_burger') {
        return { hasBun: true, hasPatty: true, hasLettuce: true, hasTomato: true };
      }
      if (st.placedItem?.id === 'burger_plate' && st.placedItem.plate) {
        const c = countPlateParts(st.placedItem.plate);
        if (c > bestCount) {
          best = st.placedItem.plate;
          bestCount = c;
        }
      }
    }
    return best;
  }

  private computePrompt(): InteractionPrompt | null {
    const st = this.activeStation;
    if (!st) return null;
    const held = this.holding;

    switch (st.kind) {
      case 'crate':
        if (!held && st.ingredient) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: `Pick ${INGREDIENT_META[st.ingredient].shortLabel ?? INGREDIENT_META[st.ingredient].label}`,
            tone: 'primary',
            canInteract: true,
          };
        }
        if (held && st.ingredient === held.id) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: 'Put Back',
            tone: 'neutral',
            canInteract: true,
          };
        }
        if (held && (held.id === 'burger_plate' || held.id === 'classic_burger')) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: 'Hands Full',
            tone: 'neutral',
            canInteract: true,
          };
        }
        return {
          stationId: st.id,
          stationLabel: st.label,
          actionLabel: st.ingredient ? `Swap: ${INGREDIENT_META[st.ingredient].shortLabel}` : 'Swap',
          tone: 'primary',
          canInteract: true,
        };

      case 'trash':
        return {
          stationId: st.id,
          stationLabel: st.label,
          actionLabel: held ? 'Discard' : 'Open Bin',
          tone: held ? 'primary' : 'neutral',
          canInteract: true,
        };

      case 'stove':
        if (held && !st.placedItem) {
          const ok = isCookableOnStove(held.id);
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: ok
              ? held.id === 'raw_pizza'
                ? 'Bake Pizza'
                : held.id === 'raw_pancake'
                  ? 'Cook Pancake'
                  : 'Grill Patty'
              : 'Raw Dish Only',
            tone: ok ? 'primary' : 'neutral',
            canInteract: true,
          };
        }
        if (!held && st.placedItem) {
          const ready =
            st.placedItem.id === 'cooked_patty' || isFinishedDish(st.placedItem.id);
          const burnt =
            st.placedItem.id === 'burnt_patty' || st.placedItem.id === 'burnt_food';
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: ready
              ? `Take ${FOOD_META[st.placedItem.id].shortLabel ?? 'Dish'}!`
              : burnt
                ? 'Take Burnt'
                : `Take ${FOOD_META[st.placedItem.id].shortLabel ?? 'Item'}`,
            tone: ready ? 'mint' : 'primary',
            canInteract: true,
          };
        }
        if (held && st.placedItem && canCombineItems(held, st.placedItem)) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: 'Add to Plate',
            tone: 'mint',
            canInteract: true,
          };
        }
        return {
          stationId: st.id,
          stationLabel: st.label,
          actionLabel: st.placedItem ? 'Cooking...' : 'Check Stove',
          tone: 'neutral',
          canInteract: true,
        };

      case 'sink':
        if (held && !st.placedItem) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: 'Rinse Item',
            tone: 'mint',
            canInteract: true,
          };
        }
        if (!held && st.placedItem) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: 'Take Item',
            tone: 'primary',
            canInteract: true,
          };
        }
        if (held && st.placedItem) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: 'Swap Item',
            tone: 'mint',
            canInteract: true,
          };
        }
        return {
          stationId: st.id,
          stationLabel: st.label,
          actionLabel: this.sinkRunning ? 'Water Off' : 'Water On',
          tone: 'mint',
          canInteract: true,
        };

      case 'serve':
        if (held && isFinishedDish(held.id)) {
          return {
            stationId: st.id,
            stationLabel: 'Serve Window',
            actionLabel: `Serve ${FOOD_META[held.id].shortLabel ?? 'Dish'}!`,
            tone: 'mint',
            canInteract: true,
          };
        }
        if (!held && st.placedItem && isFinishedDish(st.placedItem.id)) {
          return {
            stationId: st.id,
            stationLabel: 'Serve Window',
            actionLabel: `Serve ${FOOD_META[st.placedItem.id].shortLabel ?? 'Dish'}!`,
            tone: 'mint',
            canInteract: true,
          };
        }
        if (st.hasBell) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: held?.id === 'burger_plate' ? 'Check Plate' : 'Ring Bell',
            tone: 'mint',
            canInteract: true,
          };
        }
        if (held && st.placedItem && canCombineItems(held, st.placedItem)) {
          const combo = combineItems(held, st.placedItem);
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel:
              combo.id === 'raw_pizza'
                ? 'Make Pizza'
                : combo.id === 'raw_pancake'
                  ? 'Mix Batter'
                  : 'Stack Burger',
            tone: 'mint',
            canInteract: true,
          };
        }
        if (held && !st.placedItem) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: 'Place Here',
            tone: 'primary',
            canInteract: true,
          };
        }
        if (!held && st.placedItem) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: `Take ${FOOD_META[st.placedItem.id].shortLabel ?? 'Item'}`,
            tone: 'primary',
            canInteract: true,
          };
        }
        return null;

      case 'prep': {
        const chopReq = getChopRequired(this.upgrades);
        if (
          st.hasBoard &&
          !held &&
          st.placedItem &&
          (st.placedItem.id === 'tomato' || st.placedItem.id === 'lettuce')
        ) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: `Chop (${st.chopSteps}/${chopReq})`,
            tone: 'mint',
            canInteract: true,
          };
        }
        if (held && st.placedItem && canCombineItems(held, st.placedItem)) {
          const combo = combineItems(held, st.placedItem);
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel:
              combo.id === 'raw_pizza'
                ? 'Make Pizza'
                : combo.id === 'raw_pancake'
                  ? 'Mix Batter'
                  : 'Stack Burger',
            tone: 'mint',
            canInteract: true,
          };
        }
        if (held && !st.placedItem) {
          if (st.hasBoard && (held.id === 'tomato' || held.id === 'lettuce')) {
            return {
              stationId: st.id,
              stationLabel: st.label,
              actionLabel: 'Place to Chop',
              tone: 'mint',
              canInteract: true,
            };
          }
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: 'Place Here',
            tone: 'primary',
            canInteract: true,
          };
        }
        if (!held && st.placedItem) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: `Take ${FOOD_META[st.placedItem.id].shortLabel ?? 'Item'}`,
            tone: 'primary',
            canInteract: true,
          };
        }
        if (held && st.placedItem) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: 'Swap Item',
            tone: 'primary',
            canInteract: true,
          };
        }
        if (st.hasBoard) {
          return {
            stationId: st.id,
            stationLabel: st.label,
            actionLabel: 'Chop Board',
            tone: 'neutral',
            canInteract: true,
          };
        }
        return null;
      }
    }
  }

  private emitHud(): void {
    const prompt = this.computePrompt();
    this.lastPromptKey = prompt ? `${prompt.stationId}:${prompt.actionLabel}` : 'none';
    document.body.dataset.playing = this.started ? '1' : '0';
    this.onHudUpdate({
      started: this.started,
      mode: this.mode,
      holding: this.holding,
      prompt,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      audioSettings: this.audio.getSettings(),
      qualityTier: this.qualityTier,
      coins: this.coins,
      sessionCoins: this.sessionCoins,
      score: this.score,
      servedCount: this.servedCount,
      failedCount: this.failedCount,
      satisfaction: this.satisfaction,
      shiftTimeRemaining: Math.max(0, this.shiftTimeRemaining),
      shiftDuration: this.shiftDuration,
      upgrades: { ...this.upgrades },
      bestScore: this.bestScore,
      customers: this.customers.map((c) => ({
        id: c.id,
        seatIndex: c.seatIndex,
        state: c.state,
        appearanceSeed: c.appearanceSeed,
        recipeId: c.recipeId,
        orderId: c.orderId,
        x: c.x,
        z: c.z,
        yaw: c.yaw,
        happy: c.happy,
        patience: c.patience,
        maxPatience: c.maxPatience,
      })),
      orders: this.orders.map((o) => ({ ...o })),
      activePlate: this.getActivePlateSnapshot(),
      lastResults: this.lastResults,
      interactionCount: this.interactionCount,
      toastMessage: this.toastMessage,
      toastSeq: this.toastSeq,
      webglError: this.webglError,
      connectionStatus: this.connectionStatus,
      room: this.roomSnapshot,
      localPlayerId: this.localPlayerId,
      partnerName: this.remoteName,
      partnerConnected: this.remoteConnected,
    });
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.9 ? 54 : aspect < 1.2 ? 48 : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private clearInputs(): void {
    this.keys = {};
    this.joyX = 0;
    this.joyZ = 0;
    this.camDragPointerId = null;
  }

  private handleCanvasPointerDown(e: PointerEvent): void {
    if (!this.started) return;
    if (this.camDragPointerId !== null) return;
    this.camDragPointerId = e.pointerId;
    this.camDragLastX = e.clientX;
    this.audio.unlock();
  }

  private handleCanvasPointerMove(e: PointerEvent): void {
    if (this.camDragPointerId !== e.pointerId) return;
    const dx = e.clientX - this.camDragLastX;
    this.camDragLastX = e.clientX;
    this.cameraYawTarget = THREE.MathUtils.clamp(
      this.cameraYawTarget - dx * 0.0045,
      -0.56,
      0.56
    );
  }

  private handleCanvasPointerUp(e: PointerEvent): void {
    if (this.camDragPointerId === e.pointerId) {
      this.camDragPointerId = null;
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    const activeTag = document.activeElement?.tagName;
    const onButton = activeTag === 'BUTTON' || activeTag === 'A';

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      (code === 'Space' && !onButton)
    ) {
      e.preventDefault();
    }
    this.keys[code] = true;

    if (!e.repeat) {
      if (code === 'KeyE' || (code === 'Space' && !onButton)) {
        this.triggerInteract();
      } else if (code === 'Enter' && !this.started && this.mode === 'menu' && !onButton) {
        this.startSoloGame();
      } else if (code === 'KeyC') {
        this.toggleCameraMode();
      } else if (code === 'KeyM') {
        this.toggleMute();
      } else if (code === 'KeyR') {
        this.resetChefPosition();
      } else if (code === 'KeyQ' || code === 'BracketLeft') {
        this.rotateCameraStep(-0.18);
      } else if (code === 'KeyZ' || code === 'BracketRight') {
        this.rotateCameraStep(0.18);
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys[e.code] = false;
  }

  private handleContextLost(e: Event): void {
    e.preventDefault();
    this.contextLost = true;
    this.webglError = 'Display context paused. Restoring kitchen...';
    this.emitHud();
  }

  private handleContextRestored(): void {
    this.contextLost = false;
    this.webglError = null;
    this.emitHud();
  }

  private findClosestStation(): StationRuntime | null {
    let best: StationRuntime | null = null;
    let bestScore = Infinity;

    const forwardX = Math.sin(this.chefYaw);
    const forwardZ = Math.cos(this.chefYaw);

    for (const st of this.kitchen.stations) {
      const dx = st.interactX - this.chefX;
      const dz = st.interactZ - this.chefZ;
      const dist = Math.hypot(dx, dz);
      if (dist > st.radius) continue;
      const dot = dist > 0.05 ? (dx * forwardX + dz * forwardZ) / dist : 0;
      const score = dist - dot * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = st;
      }
    }
    return best;
  }

  private syncCustomerRigs(dt: number): void {
    const aliveIds = new Set(this.customers.map((c) => c.id));
    for (const [id, entry] of this.customerRigs.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(entry.rig.root);
        entry.rig.dispose();
        if (entry.foodMesh) {
          this.scene.remove(entry.foodMesh);
        }
        this.customerRigs.delete(id);
      }
    }

    for (const c of this.customers) {
      let entry = this.customerRigs.get(c.id);
      if (!entry) {
        const rig = createChibiCustomer(
          c.appearanceSeed,
          c.recipeId,
          this.materials.contactShadow
        );
        rig.root.position.set(c.x, 0, c.z);
        rig.root.rotation.y = c.yaw;
        this.scene.add(rig.root);
        entry = {
          rig,
          foodMesh: null,
          lastFoodId: null,
          x: c.x,
          z: c.z,
          yaw: c.yaw,
          targetX: c.x,
          targetZ: c.z,
          targetYaw: c.yaw,
        };
        this.customerRigs.set(c.id, entry);
      }

      entry.targetX = c.x;
      entry.targetZ = c.z;
      entry.targetYaw = c.yaw;
      const dx = entry.targetX - entry.x;
      const dz = entry.targetZ - entry.z;
      const dist = Math.hypot(dx, dz);
      entry.x = THREE.MathUtils.damp(entry.x, entry.targetX, 10, dt);
      entry.z = THREE.MathUtils.damp(entry.z, entry.targetZ, 10, dt);
      entry.yaw += shortestAngleDiff(entry.yaw, entry.targetYaw) * (1 - Math.exp(-10 * dt));
      entry.rig.root.position.set(entry.x, 0, entry.z);
      entry.rig.root.rotation.y = entry.yaw;

      const speedNorm = Math.min(1, dist * 3.5);
      entry.rig.updateVisuals(
        dt,
        this.elapsed,
        c.state,
        speedNorm,
        c.happy,
        c.recipeId,
        c.patience,
        c.maxPatience,
        this.camera.quaternion
      );

      // Show dish on cafe table while guest is EATING
      const wantsFood = c.state === 'EATING' ? RECIPES[c.recipeId].outputItem : null;
      if (wantsFood !== entry.lastFoodId) {
        if (entry.foodMesh) {
          this.scene.remove(entry.foodMesh);
          entry.foodMesh = null;
        }
        entry.lastFoodId = wantsFood;
        if (wantsFood) {
          const seat = DINING_SEATS[c.seatIndex];
          const mesh = this.foods.createFood(wantsFood, 1.08);
          mesh.position.set(seat.foodX, 0.92, seat.foodZ);
          this.scene.add(mesh);
          entry.foodMesh = mesh;
        }
      }
    }
  }

  private updateCookingAndOrders(dt: number): void {
    const isCoop = this.mode === 'coop';

    // --- A. Stove cooking & burning progress visual + solo transitions ---
    const stoveSt = this.kitchen.stations.find((s) => s.id === 'stove_main');
    const isStoveSizzling = Boolean(
      stoveSt?.placedItem &&
        (isCookableOnStove(stoveSt.placedItem.id) ||
          stoveSt.placedItem.id === 'cooked_patty' ||
          stoveSt.placedItem.id === 'pizza' ||
          stoveSt.placedItem.id === 'strawberry_pancake')
    );
    this.audio.setSizzling(this.started && isStoveSizzling);

    if (stoveSt?.placedItem && isCookableOnStove(stoveSt.placedItem.id)) {
      const cookDur = getStoveCookDuration(stoveSt.placedItem.id, this.upgrades);
      stoveSt.cookTime = Math.min(cookDur, stoveSt.cookTime + dt);
      const ratio = stoveSt.cookTime / cookDur;
      this.stoveProgressBar.setVisible(true);
      this.stoveProgressBar.setProgress(ratio, '#f5a641');
      this.stoveProgressBar.faceCamera(this.camera.quaternion);
      this.steamTimer -= dt;
      if (this.steamTimer <= 0) {
        this.steamTimer = 0.2;
        this.spawnBurst(this.kitchen.steamAnchor, this.particleSteamMat, 1, 0.28, -0.8);
        if (Math.random() < 0.35) {
          this.spawnBurst(this.kitchen.steamAnchor, this.particleSparkMat, 1, 0.55, 2.2);
        }
      }
      if (!isCoop && stoveSt.cookTime >= cookDur) {
        const out = getStoveCookOutput(stoveSt.placedItem.id)!;
        this.placeOnStation(stoveSt, { id: out });
        this.audio.playCookReady();
        this.spawnBurst(this.kitchen.steamAnchor, this.particleSparkMat, 9, 1.3, 1.8);
        this.pushToast(`${FOOD_META[out].label} is done! Grab it before it burns!`);
        this.emitHud();
      }
    } else if (
      stoveSt?.placedItem &&
      (stoveSt.placedItem.id === 'cooked_patty' ||
        stoveSt.placedItem.id === 'pizza' ||
        stoveSt.placedItem.id === 'strawberry_pancake')
    ) {
      const burnMax = BURN_DURATION * (1 + (this.upgrades.kitchen_speed ?? 0) * 0.1);
      stoveSt.burnTime = Math.min(burnMax, stoveSt.burnTime + dt);
      const ratio = 1 - stoveSt.burnTime / burnMax;
      const danger = stoveSt.burnTime / burnMax > 0.55;
      this.stoveProgressBar.setVisible(true);
      this.stoveProgressBar.setProgress(
        Math.max(0.05, ratio),
        danger ? (Math.sin(this.elapsed * 16) > 0 ? '#e85349' : '#f59e42') : '#49ba96'
      );
      this.stoveProgressBar.faceCamera(this.camera.quaternion);
      this.steamTimer -= dt;
      if (this.steamTimer <= 0) {
        this.steamTimer = danger ? 0.16 : 0.28;
        this.spawnBurst(
          this.kitchen.steamAnchor,
          danger ? this.particleSmokeMat : this.particleSteamMat,
          1,
          0.3,
          -0.9
        );
      }
      if (!isCoop && stoveSt.burnTime >= burnMax) {
        const burntId: FoodItemId =
          stoveSt.placedItem.id === 'cooked_patty' ? 'burnt_patty' : 'burnt_food';
        this.placeOnStation(stoveSt, { id: burntId });
        this.audio.playBurn();
        this.spawnBurst(this.kitchen.steamAnchor, this.particleSmokeMat, 8, 1.1, -0.6);
        this.pushToast('Dish burnt! Toss it in the trash bin.');
        this.emitHud();
      }
    } else if (
      stoveSt?.placedItem?.id === 'burnt_patty' ||
      stoveSt?.placedItem?.id === 'burnt_food'
    ) {
      this.stoveProgressBar.setVisible(false);
      this.steamTimer -= dt;
      if (this.steamTimer <= 0) {
        this.steamTimer = 0.26;
        this.spawnBurst(this.kitchen.steamAnchor, this.particleSmokeMat, 1, 0.24, -0.9);
      }
    } else {
      this.stoveProgressBar.setVisible(false);
    }

    const stoveActive = Boolean(stoveSt?.placedItem);
    const targetGlow = stoveActive ? 1.65 + Math.sin(this.elapsed * 7) * 0.25 : 0.15;
    this.kitchen.stoveGlowMats.forEach((m) => {
      m.emissiveIntensity = THREE.MathUtils.damp(m.emissiveIntensity, targetGlow, 6, dt);
    });

    // --- B. Chopping board 3D progress bar ---
    const chopSt = this.kitchen.stations.find((s) => s.id === 'prep_left');
    const chopReq = getChopRequired(this.upgrades);
    if (
      chopSt?.placedItem &&
      (chopSt.placedItem.id === 'tomato' || chopSt.placedItem.id === 'lettuce') &&
      chopSt.chopSteps > 0
    ) {
      this.chopProgressBar.setVisible(true);
      this.chopProgressBar.setProgress(chopSt.chopSteps / chopReq, '#49ba96');
      this.chopProgressBar.faceCamera(this.camera.quaternion);
    } else {
      this.chopProgressBar.setVisible(false);
    }

    // --- C. Solo shift timer & Customer AI state machine ---
    if (this.started && !isCoop) {
      this.shiftTimeRemaining -= dt;
      if (this.shiftTimeRemaining <= 0) {
        this.endSoloShift();
        this.syncCustomerRigs(dt);
        return;
      }

      const maxSeats = getMaxSeats(this.upgrades);
      const elapsedShift = this.shiftDuration - this.shiftTimeRemaining;
      const spawnInterval = Math.max(5.5, 11.5 - elapsedShift * 0.032);
      if (this.customers.length < maxSeats) {
        this.nextOrderTimer -= dt;
        if (this.nextOrderTimer <= 0 || this.customers.length === 0) {
          this.spawnLocalCustomer();
          this.nextOrderTimer = spawnInterval;
        }
      }

      for (let i = this.customers.length - 1; i >= 0; i--) {
        const c = this.customers[i];
        const seat = DINING_SEATS[c.seatIndex];

        if (c.state === 'ARRIVING') {
          const dx = seat.seatX - c.x;
          const dz = seat.seatZ - c.z;
          const dist = Math.hypot(dx, dz);
          const step = GAME_CONSTANTS.CUSTOMER_ARRIVE_SPEED * dt;
          if (dist <= step) {
            c.x = seat.seatX;
            c.z = seat.seatZ;
            c.yaw = seat.faceYaw;
            c.state = 'WAITING';
            c.stateTimer = GAME_CONSTANTS.CUSTOMER_WAIT_SEC;
          } else {
            c.x += (dx / dist) * step;
            c.z += (dz / dist) * step;
            c.yaw = Math.atan2(dx, dz);
          }
        } else if (c.state === 'WAITING') {
          c.stateTimer = (c.stateTimer ?? 0) - dt;
          if (c.stateTimer <= 0) {
            c.state = 'ORDERING';
            const recipe = RECIPES[c.recipeId];
            const orderId = this.nextOrderId++;
            c.orderId = orderId;
            this.orders.push({
              id: orderId,
              recipeId: c.recipeId,
              recipeName: recipe.name,
              rewardCoins: recipe.baseCoins,
              timeRemaining: c.maxPatience,
              maxTime: c.maxPatience,
              customerId: c.id,
              seatIndex: c.seatIndex,
            });
            this.emitHud();
          }
        } else if (c.state === 'ORDERING') {
          c.patience -= dt;
          const ord = this.orders.find((o) => o.id === c.orderId);
          if (ord) ord.timeRemaining = Math.max(0, c.patience);
          if (c.patience <= 0) {
            c.happy = false;
            c.state = 'LEAVING';
            c.patience = 0;
            if (c.orderId !== null) {
              const oi = this.orders.findIndex((o) => o.id === c.orderId);
              if (oi !== -1) this.orders.splice(oi, 1);
              c.orderId = null;
            }
            this.failedCount += 1;
            this.score = Math.max(0, this.score - GAME_CONSTANTS.FAILURE_SCORE_PENALTY);
            this.satisfactionSamples.push(0);
            this.satisfaction = this.computeLocalSatisfaction();
            this.audio.playBurn();
            this.pushToast(
              `${RECIPES[c.recipeId].name} guest left unhappy (-${GAME_CONSTANTS.FAILURE_SCORE_PENALTY} pts)`
            );
            this.emitHud();
          }
        } else if (c.state === 'EATING') {
          c.stateTimer = (c.stateTimer ?? 0) - dt;
          if (c.stateTimer <= 0) {
            c.state = 'LEAVING';
            c.yaw = Math.atan2(seat.entryX - c.x, seat.entryZ - c.z);
          }
        } else if (c.state === 'LEAVING') {
          const dx = seat.entryX - c.x;
          const dz = seat.entryZ - c.z;
          const dist = Math.hypot(dx, dz);
          const step = GAME_CONSTANTS.CUSTOMER_ARRIVE_SPEED * 1.1 * dt;
          if (dist <= step) {
            this.customers.splice(i, 1);
          } else {
            c.x += (dx / dist) * step;
            c.z += (dz / dist) * step;
            c.yaw = Math.atan2(dx, dz);
          }
        }
      }

      this.lastOrderUiPush += dt;
      if (this.lastOrderUiPush >= 0.35) {
        this.lastOrderUiPush = 0;
        this.emitHud();
      }
    }

    // --- D. Sync 3D customer rigs in both Solo and Co-op ---
    this.syncCustomerRigs(dt);
  }

  private updateSimulation(dt: number, nowMs: number): void {
    this.elapsed += dt;

    // 1. Movement vector (camera-relative)
    let inputX = this.joyX;
    let inputZ = this.joyZ;

    if (this.started) {
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) inputX -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) inputX += 1;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) inputZ -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) inputZ += 1;
    } else {
      inputX = 0;
      inputZ = 0;
    }

    const mag = Math.hypot(inputX, inputZ);
    if (mag > 1) {
      inputX /= mag;
      inputZ /= mag;
    }

    this.cameraYaw = THREE.MathUtils.damp(this.cameraYaw, this.cameraYawTarget, 7.5, dt);
    const cosY = Math.cos(this.cameraYaw);
    const sinY = Math.sin(this.cameraYaw);
    const moveX = inputX * cosY + inputZ * sinY;
    const moveZ = -inputX * sinY + inputZ * cosY;

    const targetVx = moveX * this.moveSpeed;
    const targetVz = moveZ * this.moveSpeed;
    this.chefVelX = THREE.MathUtils.damp(this.chefVelX, targetVx, 15, dt);
    this.chefVelZ = THREE.MathUtils.damp(this.chefVelZ, targetVz, 15, dt);

    const prevX = this.chefX;
    const prevZ = this.chefZ;
    let nextX = this.chefX + this.chefVelX * dt;
    let nextZ = this.chefZ + this.chefVelZ * dt;

    // 2. Circle-vs-AABB collision with sliding resolution
    for (let pass = 0; pass < 2; pass++) {
      for (const col of this.kitchen.colliders) {
        [nextX, nextZ] = resolveCircleAABB(nextX, nextZ, this.chefRadius, col);
      }
      nextX = THREE.MathUtils.clamp(nextX, this.kitchen.bounds.minX, this.kitchen.bounds.maxX);
      nextZ = THREE.MathUtils.clamp(nextZ, this.kitchen.bounds.minZ, this.kitchen.bounds.maxZ);
    }

    this.chefX = nextX;
    this.chefZ = nextZ;

    const actualSpeed = dt > 1e-4 ? Math.hypot(nextX - prevX, nextZ - prevZ) / dt : 0;
    const inputSpeedNorm = THREE.MathUtils.clamp(Math.hypot(moveX, moveZ), 0, 1);
    const animSpeedNorm = THREE.MathUtils.clamp(actualSpeed / this.moveSpeed, 0, 1);

    if (inputSpeedNorm > 0.08) {
      this.interactFaceYaw = null;
      const targetYaw = Math.atan2(moveX, moveZ);
      this.chefYaw += shortestAngleDiff(this.chefYaw, targetYaw) * (1 - Math.exp(-14 * dt));
      if (this.started && animSpeedNorm > 0.25) {
        this.audio.playFootstep(nowMs);
      }
    } else if (this.interactFaceYaw !== null) {
      const diff = shortestAngleDiff(this.chefYaw, this.interactFaceYaw);
      this.chefYaw += diff * (1 - Math.exp(-16 * dt));
      if (Math.abs(diff) < 0.02) this.interactFaceYaw = null;
    } else if (!this.started) {
      this.chefYaw += shortestAngleDiff(this.chefYaw, 0.28) * (1 - Math.exp(-6 * dt));
    }

    this.chef.root.position.set(this.chefX, 0, this.chefZ);
    this.chef.root.rotation.y = this.chefYaw;
    const nearStoveCooking = Boolean(
      this.started &&
        this.activeStation?.id === 'stove_main' &&
        this.activeStation.placedItem !== null
    );
    this.chef.updateAnimation(
      dt,
      this.elapsed,
      animSpeedNorm,
      this.holding !== null,
      !this.started,
      nearStoveCooking
    );

    // Subtle arrival chime when a new guest enters the diner
    if (this.started) {
      const currentIds = new Set(this.customers.map((c) => c.id));
      let arrived = false;
      currentIds.forEach((id) => {
        if (!this.prevCustomerIds.has(id)) arrived = true;
      });
      this.prevCustomerIds = currentIds;
      if (arrived) {
        this.audio.playCustomerArrive();
      }
    } else if (this.prevCustomerIds.size > 0) {
      this.prevCustomerIds.clear();
    }

    // Update floating 3D popups + serve micro-zoom punch
    this.floatingText.update(dt);
    if (this.servePunch > 0) {
      this.servePunch = Math.max(0, this.servePunch - dt * 3.5);
    }

    // Adaptive auto quality check (if sustained < 26 FPS on real hardware, step down cleanly)
    if (!this.isSoftwareGl && this.qualityTier === 'auto' && !this.autoScaledDown && this.started) {
      this.frameAccum += dt;
      this.frameCount += 1;
      if (this.frameCount >= 90) {
        const avgFps = this.frameCount / Math.max(0.001, this.frameAccum);
        this.frameAccum = 0;
        this.frameCount = 0;
        if (avgFps < 26) {
          this.autoScaledDown = true;
          this.applyQualityProfile('auto');
        }
      }
    }

    // Send throttled movement update to server when playing online Co-op
    if (this.mode === 'coop' && this.started) {
      this.network.sendMove(
        {
          x: this.chefX,
          z: this.chefZ,
          yaw: this.chefYaw,
          speedNorm: animSpeedNorm,
        },
        nowMs
      );
    }

    // Interpolate remote co-op partner chef smoothly
    if (this.remoteVisible) {
      this.remoteX = THREE.MathUtils.damp(this.remoteX, this.remoteTargetX, 12, dt);
      this.remoteZ = THREE.MathUtils.damp(this.remoteZ, this.remoteTargetZ, 12, dt);
      this.remoteYaw += shortestAngleDiff(this.remoteYaw, this.remoteTargetYaw) * (1 - Math.exp(-14 * dt));
      this.remoteChef.root.position.set(this.remoteX, 0, this.remoteZ);
      this.remoteChef.root.rotation.y = this.remoteYaw;
      this.remoteChef.updateAnimation(
        dt,
        this.elapsed,
        this.mode === 'coop' ? this.remoteSpeedNorm : 0,
        this.remoteHolding !== null,
        this.mode === 'lobby'
      );
    }

    // 3. Closest interactable station highlight
    this.activeStation = this.started ? this.findClosestStation() : null;
    const prompt = this.computePrompt();
    const promptKey = prompt ? `${prompt.stationId}:${prompt.actionLabel}` : 'none';
    if (promptKey !== this.lastPromptKey) {
      this.emitHud();
    }

    if (this.prevActiveStation && this.prevActiveStation !== this.activeStation) {
      this.prevActiveStation.stationGroup.scale.set(1, 1, 1);
    }
    this.prevActiveStation = this.activeStation;

    if (this.activeStation && prompt) {
      const accentHex =
        prompt.tone === 'mint' ? '#49ba96' : prompt.tone === 'primary' ? '#f47452' : '#c9ae8c';

      this.targetRing.visible = true;
      this.targetInnerDisc.visible = true;
      this.targetRing.position.set(
        this.activeStation.highlightX,
        0.03,
        this.activeStation.highlightZ
      );
      this.targetInnerDisc.position.set(
        this.activeStation.highlightX,
        0.024,
        this.activeStation.highlightZ
      );
      const ringBreath = 1 + Math.sin(this.elapsed * 4.2) * 0.06;
      this.targetRing.scale.setScalar(ringBreath);
      this.targetRingMat.color.set(accentHex);

      const popScale = THREE.MathUtils.damp(this.activeStation.stationGroup.scale.x, 1.028, 12, dt);
      this.activeStation.stationGroup.scale.set(popScale, popScale, popScale);

      this.stationMarkerRing.visible = true;
      this.activeStation.slotAnchor.getWorldPosition(_slotWorldPos);
      this.stationMarkerRing.position.set(_slotWorldPos.x, _slotWorldPos.y + 0.04, _slotWorldPos.z);
      this.stationMarkerRing.scale.setScalar(0.95 + Math.sin(this.elapsed * 4.5) * 0.08);
      this.stationMarkerMat.color.set(accentHex);

      this.stationDiamond.visible = true;
      this.stationDiamond.position.set(
        this.activeStation.worldX,
        this.activeStation.markerHeight + Math.sin(this.elapsed * 4.5) * 0.09,
        this.activeStation.worldZ
      );
      this.stationDiamond.rotation.y = this.elapsed * 2.1;
      this.stationDiamondMat.color.set(accentHex);
      this.stationDiamondMat.emissive.set(accentHex);
    } else {
      this.targetRing.visible = false;
      this.targetInnerDisc.visible = false;
      this.stationMarkerRing.visible = false;
      this.stationDiamond.visible = false;
    }

    // 4. Cooking timers, chopping progress bars, and orders
    this.updateCookingAndOrders(dt);

    // 5. Environmental animated props
    this.kitchen.clockMinuteHand.rotation.z = -this.elapsed * 0.14;
    this.kitchen.clockHourHand.rotation.z = -this.elapsed * 0.02 - 1.1;

    if (this.bellBounce > 0) {
      this.bellBounce = Math.max(0, this.bellBounce - dt * 2.8);
      const b = Math.sin(this.bellBounce * Math.PI * 3) * this.bellBounce * 0.08;
      this.kitchen.bellDome.scale.set(1 + b * 1.4, 1 - b, 1 + b * 1.4);
    } else {
      this.kitchen.bellDome.scale.set(1, 1, 1);
    }

    if (this.trashOpenTimer > 0) {
      this.trashOpenTimer = Math.max(0, this.trashOpenTimer - dt);
    }
    const targetLidRot = this.trashOpenTimer > 0 ? -1.05 : 0;
    this.kitchen.trashLidPivot.rotation.z = THREE.MathUtils.damp(
      this.kitchen.trashLidPivot.rotation.z,
      targetLidRot,
      14,
      dt
    );

    if (this.sinkRunning) {
      this.sinkTimer -= dt;
      if (this.sinkTimer <= 0) {
        this.sinkRunning = false;
      }
      this.kitchen.waterStream.visible = true;
      const wScale = 0.85 + Math.sin(this.elapsed * 26) * 0.15;
      this.kitchen.waterStream.scale.set(wScale, 1, wScale);
    } else {
      this.kitchen.waterStream.visible = false;
    }

    // 6. Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(THREE.MathUtils.lerp(p.startScale, p.endScale, t));
    }

    // 7. Smooth damped three-quarter camera
    if (!this.started) {
      const swayX = Math.sin(this.elapsed * 0.28) * 1.1;
      _camTargetPos.set(1.2 + swayX, 8.2, 11.4);
      _camTargetLook.set(-0.2, 0.85, 0.2);
    } else if (this.cameraMode === 'overview') {
      const baseZ = 13.4;
      _camTargetPos.set(
        Math.sin(this.cameraYaw) * baseZ,
        11.6,
        Math.cos(this.cameraYaw) * baseZ
      );
      _camTargetLook.set(0.0, 0.35, -0.2);
    } else {
      const followX = THREE.MathUtils.clamp(this.chefX * 0.55, -2.5, 2.5);
      const followZ = THREE.MathUtils.clamp(this.chefZ * 0.35, -1.3, 1.5);
      const lookX = followX * 0.72;
      const lookZ = followZ * 0.55 - 0.35;
      const dist = 10.95 + followZ * 0.5;
      _camTargetPos.set(
        lookX + Math.sin(this.cameraYaw) * dist,
        8.4,
        lookZ + Math.cos(this.cameraYaw) * dist
      );
      _camTargetLook.set(lookX, 0.75, lookZ);
    }

    if (this.servePunch > 0.001) {
      const punch = Math.sin(this.servePunch * Math.PI) * 0.42;
      _camTargetPos.y -= punch * 0.45;
      _camTargetPos.z -= punch * 0.7;
      _camTargetLook.y += punch * 0.14;
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 4.2, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 4.2, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 4.2, dt);

    _camCurrentLook.x = THREE.MathUtils.damp(_camCurrentLook.x, _camTargetLook.x, 5.2, dt);
    _camCurrentLook.y = THREE.MathUtils.damp(_camCurrentLook.y, _camTargetLook.y, 5.2, dt);
    _camCurrentLook.z = THREE.MathUtils.damp(_camCurrentLook.z, _camTargetLook.z, 5.2, dt);
    this.camera.lookAt(_camCurrentLook);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync =
      typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (sync) gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.isTimeoutHandle = true;
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.isTimeoutHandle = true;
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.isTimeoutHandle = true;
    this.frameId = window.setTimeout(poll, 6);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.isTimeoutHandle = false;
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = nowMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!this.contextLost) {
      this.updateSimulation(dt, nowMs);
      this.renderer.render(this.scene, this.camera);
    }

    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimeoutHandle) {
      clearTimeout(this.frameId);
    } else {
      cancelAnimationFrame(this.frameId);
    }

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onCanvasPointerDownBound);
    this.renderer.domElement.removeEventListener('pointermove', this.onCanvasPointerMoveBound);
    this.renderer.domElement.removeEventListener('pointerup', this.onCanvasPointerUpBound);
    this.renderer.domElement.removeEventListener('pointercancel', this.onCanvasPointerUpBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.particles.forEach((p) => this.scene.remove(p.mesh));
    this.particles = [];
    this.particleGeo.dispose();
    this.particleSteamMat.dispose();
    this.particleSmokeMat.dispose();
    this.particleWaterMat.dispose();
    this.particleSparkMat.dispose();
    this.particleChopMat.dispose();
    this.particleLettuceMat.dispose();

    this.stoveProgressBar.dispose();
    this.chopProgressBar.dispose();

    this.targetRing.geometry.dispose();
    this.targetRingMat.dispose();
    this.targetInnerDisc.geometry.dispose();
    this.targetInnerMat.dispose();
    this.stationMarkerRing.geometry.dispose();
    this.stationMarkerMat.dispose();
    this.stationDiamond.geometry.dispose();
    this.stationDiamondMat.dispose();

    this.floatingText.dispose();
    this.audio.dispose();
    this.clearCustomerRigs();
    this.network.dispose();
    this.localNameTag.dispose();
    this.remoteNameTag.dispose();
    this.hostChef.dispose();
    this.partnerChef.dispose();
    this.kitchen.dispose();
    this.foods.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
