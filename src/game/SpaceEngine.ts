import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AnomalyBeacon,
  BeaconTelemetry,
  FlightTelemetry,
  HazardZone,
  HomeProperty,
  PlanetaryCitizen,
  PlanetData,
  RefuelBuoy,
  RemotePilotState,
  ResourceId,
  ShipConfig,
  SpaceStation,
  StarSystem,
} from '../types/game';
import { RESOURCES, SHIP_CHASSIS, WEAPONS } from './crafting';
import { audioEngine } from './AudioEngine';
import { generateSectorAnomalies } from './expedition';
import {
  buildHomePodAndYard,
  buildPlanetGroup,
  buildShipMesh,
  buildStationGroup,
  buildSurfaceEnvironment,
  getSurfaceHeight,
  type SurfaceNpcActor,
} from './proceduralMeshes';
import { createRng } from './universe';

// Pre-allocated math helpers outside render loop (Zero GC)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _mat4 = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _right = new THREE.Vector3(1, 0, 0);
const _forward = new THREE.Vector3(0, 0, -1);

interface Projectile {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  damage: number;
  fromPlayer: boolean;
}

interface ExplosionParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface AsteroidRecord {
  index: number;
  position: THREE.Vector3;
  scale: number;
  rotSpeed: number;
  hp: number;
  alive: boolean;
  resource: ResourceId;
}

interface BeaconEntity {
  data: AnomalyBeacon;
  group: THREE.Group;
  position: THREE.Vector3;
  ringA: THREE.Object3D;
  ringB: THREE.Object3D;
  pulseHalo: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  resolved: boolean;
  haloPhase: number;
}

interface HazardEntity {
  data: HazardZone;
  group: THREE.Group;
  position: THREE.Vector3;
}

interface BuoyEntity {
  data: RefuelBuoy;
  group: THREE.Group;
  position: THREE.Vector3;
  dockRing: THREE.Object3D;
  cooldown: number;
}

export interface TouchInputState {
  steerX: number; // -1 to 1 (yaw / rover turn)
  steerY: number; // -1 to 1 (pitch / rover throttle)
  thrust: number; // 0 to 1
  boost: boolean;
  fire: boolean;
}

export interface SpaceEngineCallbacks {
  onTelemetry: (telemetry: FlightTelemetry) => void;
  onResourceCollected: (resource: ResourceId, qty: number, source: string) => void;
  onBountyClaimed: (credits: number, factionTarget: string) => void;
  onLandRequested: (planet: PlanetData) => void;
  onDockRequested: (station: SpaceStation) => void;
  onToggleGalaxyMap: () => void;
  onToggleMenu: () => void;
  onBeaconResolved?: (beacon: AnomalyBeacon, remainingInSector: number) => void;
  onRefueled?: (sourceName: string, amountAdded: number) => void;
  onRefuelPurchaseRequested?: (sourceName: string) => void;
  onOutOfFuel?: () => void;
  onExpeditionSample?: (distanceKmDelta: number, fuelUsedDelta: number) => void;
  onScanNotice?: (message: string) => void;
  onShipMovedForNet: (payload: {
    position: [number, number, number];
    quaternion: [number, number, number, number];
    boosting: boolean;
  }) => void;
  onWeaponFiredForNet: (
    origin: [number, number, number],
    direction: [number, number, number],
    color: string,
  ) => void;
}

export class SpaceEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private spaceRoot = new THREE.Group();
  private surfaceRoot = new THREE.Group();

  private playerGroup = new THREE.Group();
  private shipVisual: { group: THREE.Group; thrusterFlames: THREE.Mesh[]; shieldShell: THREE.Mesh } | null = null;
  private roverVisual: THREE.Group | null = null;
  private shipConfig: ShipConfig;

  private currentSystem: StarSystem | null = null;
  private universeSeed = 'ORION-4096';
  private stations: SpaceStation[] = [];
  private planetGroups = new Map<string, { data: PlanetData; group: THREE.Group; angle: number }>();
  private stationGroups = new Map<string, { data: SpaceStation; group: THREE.Group }>();
  private remoteShips = new Map<
    string,
    {
      state: RemotePilotState;
      group: THREE.Group;
      targetPos: THREE.Vector3;
      targetQuat: THREE.Quaternion;
    }
  >();

  // Anomaly Beacons, Hazard Zones, Refuel Buoys & Scan Ring
  private beaconEntities: BeaconEntity[] = [];
  private hazardEntities: HazardEntity[] = [];
  private buoyEntities: BuoyEntity[] = [];
  private scanRingMesh: THREE.Mesh | null = null;
  private scanRingTimer = 0;
  private scanBoostTimer = 0;
  private beaconPingTimer = 0;
  private beaconPingTick = 0;
  private currentBeaconTelemetry: BeaconTelemetry | null = null;
  private currentHazardName: string | null = null;

  private asteroidMesh: THREE.InstancedMesh | null = null;
  private asteroids: AsteroidRecord[] = [];
  private projectiles: Projectile[] = [];
  private particles: ExplosionParticle[] = [];
  private starfield: THREE.Points | null = null;
  private warpTimer = 0;

  // Surface exploration state
  private surfaceMode = false;
  private surfacePlanet: PlanetData | null = null;
  private surfaceSeed = 1;
  private surfaceHarvestNodes: Array<{
    id: string;
    mesh: THREE.Object3D;
    position: THREE.Vector3;
    harvested: boolean;
    resourceId: ResourceId;
  }> = [];
  private surfaceNpcs: SurfaceNpcActor[] = [];
  private surfaceHomesteadRoot: THREE.Group | null = null;
  private surfaceRootContainer: THREE.Group | null = null;
  private surfaceYaw = 0;

  // Flight, Fuel & Heat state
  private velocity = new THREE.Vector3();
  private angularVel = new THREE.Vector3();
  private boostEnergy = 100;
  private fuel = 100;
  private readonly maxFuel = 100;
  private heat = 0;
  private overheated = false;
  private isBoosting = false;
  private isBraking = false;
  private brakeHissCooldown = 0;
  private lowFuelChirpTimer = 0;
  private lowFuelPulseTick = 0;
  private outOfFuel = false;
  private outOfFuelNotified = false;
  private accumDistanceMeters = 0;
  private accumFuelUsed = 0;
  private lastSampleFlush = 0;

  private hull = 110;
  private maxHull = 110;
  private shield = 100;
  private maxShield = 100;
  private shieldHitFlash = 0;
  private shieldRegenDelay = 0;
  private flightAssist = true;
  private powerMode: FlightTelemetry['powerMode'] = 'balanced';
  private cameraMode: 'chase' | 'cockpit' | 'orbit' = 'chase';
  private autopilotTargetPos: THREE.Vector3 | null = null;
  private targetIndex = 0;
  private lastFireTime = 0;
  private paused = false;
  private tabHidden = false;
  private ecoMode = false;

  // Input state
  private keys = new Set<string>();
  private mouseSteerX = 0;
  private mouseSteerY = 0;
  private mouseDragging = false;
  private mouseFire = false;
  private prevGamepadButtons: boolean[] = [];
  private touchInput: TouchInputState = {
    steerX: 0,
    steerY: 0,
    thrust: 0,
    boost: false,
    fire: false,
  };

  private callbacks: SpaceEngineCallbacks;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private lastTelemetryEmit = 0;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.PointLight;

  constructor(container: HTMLElement, shipConfig: ShipConfig, callbacks: SpaceEngineCallbacks) {
    this.container = container;
    this.shipConfig = { ...shipConfig };
    this.callbacks = callbacks;

    // Software WebGL guard (Three.js skill standard)
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // WebGL context loss guard
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040710);

    // Mandatory studio environment map for crisp metallic & glass PBR reflections
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(
      64,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.2,
      9500,
    );

    // Balanced warm/cool lighting rig
    this.keyLight = new THREE.DirectionalLight(0xfff4e0, 1.5);
    this.keyLight.position.set(120, 160, 90);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.PointLight(0xfde68a, 3.2, 4200, 0.42);
    this.sunLight.position.set(0, 0, 0);
    this.spaceRoot.add(this.sunLight);

    this.scene.add(this.spaceRoot);
    this.scene.add(this.surfaceRoot);
    this.surfaceRoot.visible = false;

    this.buildDeepSpaceStarfield();
    this.buildScanRing();
    this.scene.add(this.camera);
    this.rebuildPlayerShip(shipConfig);
    this.buildHoverRover();
    this.scene.add(this.playerGroup);

    this.bindEvents();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.clock.start();
    this.tick();
  }

  private buildDeepSpaceStarfield() {
    const count = 3200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#bae6fd'),
      new THREE.Color('#fde68a'),
      new THREE.Color('#c4b5fd'),
      new THREE.Color('#fda4af'),
    ];
    for (let i = 0; i < count; i++) {
      const r = 1400 + Math.random() * 2400;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 4.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      sizeAttenuation: true,
    });
    this.starfield = new THREE.Points(geo, mat);
    this.spaceRoot.add(this.starfield);
  }

  private buildHoverRover() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      metalness: 0.65,
      roughness: 0.3,
      clearcoat: 0.5,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.5 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 3.6), bodyMat);
    chassis.position.y = 1.05;
    g.add(chassis);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 1.3), darkMat);
    visor.position.set(0, 1.55, -0.5);
    g.add(visor);

    for (const sx of [-1.25, 1.25]) {
      for (const sz of [-1.2, 1.2]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.38, 12), darkMat);
        pod.position.set(sx, 0.52, sz);
        g.add(pod);
        const hover = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.1, 12), glowMat);
        hover.position.set(sx, 0.32, sz);
        g.add(hover);
      }
    }

    const headlight = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 0.15), glowMat);
    headlight.position.set(0, 1.1, -1.82);
    g.add(headlight);

    g.visible = false;
    this.roverVisual = g;
    this.playerGroup.add(g);
  }

  public rebuildPlayerShip(config: ShipConfig) {
    this.shipConfig = { ...config };
    const chassis = SHIP_CHASSIS[config.chassis];
    this.maxHull = Math.round(chassis.baseHull * (1 + (config.hullLevel - 1) * 0.28));
    this.maxShield = Math.round(chassis.baseShield * (1 + (config.shieldLevel - 1) * 0.32));
    this.hull = Math.min(this.maxHull, Math.max(this.hull, this.maxHull * 0.6));
    this.shield = this.maxShield;

    if (this.shipVisual) {
      this.playerGroup.remove(this.shipVisual.group);
    }
    this.shipVisual = buildShipMesh(config, this.isSoftwareGl);
    this.shipVisual.group.visible = !this.surfaceMode;
    this.playerGroup.add(this.shipVisual.group);
  }

  private buildScanRing() {
    const geo = new THREE.RingGeometry(2.6, 3.35, 56);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.scanRingMesh = new THREE.Mesh(geo, mat);
    this.scanRingMesh.visible = false;
    this.spaceRoot.add(this.scanRingMesh);
  }

  private disposeGroupResources(group: THREE.Object3D) {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });
  }

  private buildBeaconEntity(beacon: AnomalyBeacon, resolved: boolean): BeaconEntity {
    const group = new THREE.Group();
    const baseHex =
      beacon.kind === 'derelict_relay'
        ? 0x38bdf8
        : beacon.kind === 'gravity_echo'
          ? 0xc084fc
          : 0xfbbf24;
    const accentHex = beacon.highYield ? 0xf59e0b : baseHex;

    const coreMat = new THREE.MeshStandardMaterial({
      color: resolved ? 0x334155 : baseHex,
      emissive: new THREE.Color(resolved ? 0x10b981 : baseHex),
      emissiveIntensity: resolved ? 0.35 : 1.4,
      metalness: 0.72,
      roughness: 0.25,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), coreMat);
    group.add(core);

    const mastMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.85,
      roughness: 0.3,
    });
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 8.6, 8), mastMat);
    group.add(mast);

    const ringMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: resolved ? 0.15 : 0.75,
      metalness: 0.65,
      roughness: 0.3,
    });
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.16, 10, 32), ringMat);
    ringA.rotation.x = Math.PI * 0.35;
    group.add(ringA);

    const ringB = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.12, 10, 36), ringMat);
    ringB.rotation.y = Math.PI * 0.4;
    ringB.rotation.x = -Math.PI * 0.25;
    group.add(ringB);

    const haloGeo = new THREE.RingGeometry(4.4, 5.1, 36);
    const haloMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: resolved ? 0.06 : 0.45,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pulseHalo = new THREE.Mesh(haloGeo, haloMat);
    group.add(pulseHalo);

    const position = new THREE.Vector3(beacon.position[0], beacon.position[1], beacon.position[2]);
    group.position.copy(position);
    this.spaceRoot.add(group);

    return {
      data: beacon,
      group,
      position,
      ringA,
      ringB,
      pulseHalo,
      coreMat,
      resolved,
      haloPhase: 0,
    };
  }

  private buildHazardEntity(hazard: HazardZone, seedOffset: number): HazardEntity {
    const group = new THREE.Group();
    const position = new THREE.Vector3(hazard.position[0], hazard.position[1], hazard.position[2]);
    group.position.copy(position);
    const rng = createRng(seedOffset);

    if (hazard.kind === 'nebula_drift') {
      const color = new THREE.Color(hazard.color);
      for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(hazard.radius * (0.68 + i * 0.12), 20, 14),
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: i === 0 ? 0.085 : 0.055,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        puff.position.set(
          (rng() - 0.5) * hazard.radius * 0.45,
          (rng() - 0.5) * hazard.radius * 0.26,
          (rng() - 0.5) * hazard.radius * 0.45,
        );
        group.add(puff);
      }
    } else {
      // Dense asteroid pocket: extra instanced jagged rocks + faint dust boundary
      const rockCount = 28;
      const rockGeo = new THREE.DodecahedronGeometry(2.6, 0);
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.92,
        metalness: 0.2,
      });
      const inst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < rockCount; i++) {
        const a = rng() * Math.PI * 2;
        const r = hazard.radius * (0.22 + rng() * 0.72);
        dummy.position.set(Math.cos(a) * r, (rng() - 0.5) * hazard.radius * 0.48, Math.sin(a) * r);
        dummy.rotation.set(rng() * 6, rng() * 6, rng() * 6);
        dummy.scale.setScalar(0.8 + rng() * 1.9);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);

      const dustShell = new THREE.Mesh(
        new THREE.SphereGeometry(hazard.radius * 0.96, 18, 12),
        new THREE.MeshBasicMaterial({
          color: 0x94a3b8,
          transparent: true,
          opacity: 0.045,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      group.add(dustShell);
    }

    this.spaceRoot.add(group);
    return { data: hazard, group, position };
  }

  private buildBuoyEntity(buoy: RefuelBuoy): BuoyEntity {
    const group = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.7,
      roughness: 0.32,
    });
    const tankMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.45,
      metalness: 0.4,
      roughness: 0.35,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.78,
    });

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 9.5, 10), hullMat);
    group.add(mast);

    for (const angle of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 4.4, 12), tankMat);
      tank.position.set(Math.cos(angle) * 2.1, 0, Math.sin(angle) * 2.1);
      group.add(tank);
    }

    const dockRing = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.18, 10, 36), ringMat);
    dockRing.rotation.x = Math.PI / 2;
    group.add(dockRing);

    const position = new THREE.Vector3(buoy.position[0], buoy.position[1], buoy.position[2]);
    group.position.copy(position);
    this.spaceRoot.add(group);

    return { data: buoy, group, position, dockRing, cooldown: 0 };
  }

  public loadStarSystem(
    system: StarSystem,
    systemStations: SpaceStation[],
    triggerWarp = false,
    universeSeed?: string,
    resolvedBeaconIds: string[] = [],
  ) {
    this.currentSystem = system;
    if (universeSeed) this.universeSeed = universeSeed;
    this.stations = systemStations;
    this.autopilotTargetPos = null;

    if (this.surfaceMode) {
      this.exitSurfaceMode();
    }

    // Clear old system entities
    for (const entry of this.planetGroups.values()) {
      this.spaceRoot.remove(entry.group);
    }
    this.planetGroups.clear();

    for (const entry of this.stationGroups.values()) {
      this.spaceRoot.remove(entry.group);
    }
    this.stationGroups.clear();

    for (const b of this.beaconEntities) {
      this.spaceRoot.remove(b.group);
      this.disposeGroupResources(b.group);
    }
    this.beaconEntities = [];

    for (const h of this.hazardEntities) {
      this.spaceRoot.remove(h.group);
      this.disposeGroupResources(h.group);
    }
    this.hazardEntities = [];

    for (const buoy of this.buoyEntities) {
      this.spaceRoot.remove(buoy.group);
      this.disposeGroupResources(buoy.group);
    }
    this.buoyEntities = [];
    this.currentBeaconTelemetry = null;
    this.currentHazardName = null;
    this.scanBoostTimer = 0;

    const oldStar = this.spaceRoot.getObjectByName('centralStar');
    if (oldStar) this.spaceRoot.remove(oldStar);

    if (this.asteroidMesh) {
      this.spaceRoot.remove(this.asteroidMesh);
      this.asteroidMesh.geometry.dispose();
      (this.asteroidMesh.material as THREE.Material).dispose();
      this.asteroidMesh = null;
    }
    this.asteroids = [];

    // 1. Build Central Star + Corona Glow
    const starGroup = new THREE.Group();
    starGroup.name = 'centralStar';
    const starColor = new THREE.Color(system.starColor);
    const starCore = new THREE.Mesh(
      new THREE.SphereGeometry(system.starRadius, 36, 28),
      new THREE.MeshBasicMaterial({ color: starColor }),
    );
    starGroup.add(starCore);

    const coronaMat = new THREE.MeshBasicMaterial({
      color: starColor,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    });
    const corona = new THREE.Mesh(new THREE.SphereGeometry(system.starRadius * 1.48, 28, 20), coronaMat);
    starGroup.add(corona);
    this.spaceRoot.add(starGroup);
    this.sunLight.color.copy(starColor);

    // 2. Build Procedural Planets + Orbit Rings
    for (const p of system.planets) {
      const pGroup = buildPlanetGroup(p, this.maxAnisotropy);
      pGroup.position.set(p.position[0], p.position[1], p.position[2]);
      this.spaceRoot.add(pGroup);
      this.planetGroups.set(p.id, { data: p, group: pGroup, angle: p.orbitAngle });
    }

    // 3. Build Space Stations in this system
    this.syncStations(systemStations);

    // 4. Build Instanced Asteroid Belt
    const rng = createRng(system.seed);
    const count = system.asteroidCount;
    const rockGeo = new THREE.DodecahedronGeometry(3.2, 1);
    // Slightly perturb asteroid vertices for jagged natural rock look
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const f = 0.8 + ((i * 19) % 11) * 0.04;
      rp.setXYZ(i, rp.getX(i) * f, rp.getY(i) * f, rp.getZ(i) * f);
    }
    rockGeo.computeVertexNormals();

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.88,
      metalness: 0.22,
    });

    const inst = new THREE.InstancedMesh(rockGeo, rockMat, count);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const poolResources: ResourceId[] = [
      'ferrite',
      'copper_ore',
      'copper_ore',
      'lithium_salts',
      'cobalt_vein',
      'quartz_crystal',
      'rare_earths',
      'aetherium',
      'cryo_silica',
      'plasma_isotope',
      'void_carbon',
      'silver',
      'silver',
      'gold',
      'gold',
      'platinum',
    ];

    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const dist = 220 + rng() * 1080;
      const pos = new THREE.Vector3(Math.cos(a) * dist, (rng() - 0.5) * 95, Math.sin(a) * dist);
      const scale = 0.7 + rng() * 2.1;
      dummy.position.copy(pos);
      dummy.rotation.set(rng() * 6, rng() * 6, rng() * 6);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      const resource = poolResources[Math.floor(rng() * poolResources.length)];
      if (resource === 'gold') {
        tint.setHex(0xfbbf24);
      } else if (resource === 'silver') {
        tint.setHex(0xe2e8f0);
      } else if (resource === 'platinum') {
        tint.setHex(0xc4b5fd);
      } else if (resource === 'copper_ore') {
        tint.setHex(0xea580c);
      } else if (resource === 'cobalt_vein') {
        tint.setHex(0x60a5fa);
      } else {
        tint.setHSL(0.58 + (rng() - 0.5) * 0.14, 0.14, 0.38 + rng() * 0.25);
      }
      inst.setColorAt(i, tint);

      this.asteroids.push({
        index: i,
        position: pos,
        scale,
        rotSpeed: (rng() - 0.5) * 0.6,
        hp: Math.round(28 * scale),
        alive: true,
        resource,
      });
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.frustumCulled = false;
    this.asteroidMesh = inst;
    this.spaceRoot.add(inst);

    // 5. Build Deterministic Hazard Zones, Anomaly Beacons & Refuel Buoys from World Seed
    const sectorAnomalies = generateSectorAnomalies(system, this.universeSeed);
    const resolvedSet = new Set(resolvedBeaconIds);
    sectorAnomalies.hazards.forEach((hz, idx) => {
      this.hazardEntities.push(this.buildHazardEntity(hz, system.seed + 700 + idx * 97));
    });
    sectorAnomalies.beacons.forEach((bcn) => {
      this.beaconEntities.push(this.buildBeaconEntity(bcn, resolvedSet.has(bcn.id)));
    });
    sectorAnomalies.buoys.forEach((buoy) => {
      this.buoyEntities.push(this.buildBuoyEntity(buoy));
    });

    // Place player at a scenic entry vector facing the first planet
    this.playerGroup.position.set(0, 26, 265);
    this.playerGroup.quaternion.identity();
    this.velocity.set(0, 0, -28);
    this.angularVel.set(0, 0, 0);

    if (triggerWarp) {
      this.warpTimer = 1.45;
      audioEngine.playWarpJump();
    }
    audioEngine.setMood('space');
  }

  public syncStations(systemStations: SpaceStation[]) {
    this.stations = systemStations;
    if (!this.currentSystem) return;
    const inSystem = systemStations.filter((s) => s.systemId === this.currentSystem!.id);
    const keepIds = new Set(inSystem.map((s) => s.id));

    for (const [id, entry] of this.stationGroups.entries()) {
      if (!keepIds.has(id)) {
        this.spaceRoot.remove(entry.group);
        this.stationGroups.delete(id);
      }
    }

    for (const st of inSystem) {
      const existing = this.stationGroups.get(st.id);
      if (existing) {
        // Rebuild if module count changed
        if (existing.data.modules.length !== st.modules.length) {
          this.spaceRoot.remove(existing.group);
          const rebuilt = buildStationGroup(st);
          rebuilt.position.set(st.position[0], st.position[1], st.position[2]);
          this.spaceRoot.add(rebuilt);
          this.stationGroups.set(st.id, { data: st, group: rebuilt });
        }
      } else {
        const g = buildStationGroup(st);
        g.position.set(st.position[0], st.position[1], st.position[2]);
        this.spaceRoot.add(g);
        this.stationGroups.set(st.id, { data: st, group: g });
      }
    }
  }

  public updateRemotePilots(pilots: RemotePilotState[]) {
    if (!this.currentSystem) return;
    const sameSystem = pilots.filter((p) => p.systemId === this.currentSystem!.id);
    const activeIds = new Set(sameSystem.map((p) => p.id));

    for (const [id, entry] of this.remoteShips.entries()) {
      if (!activeIds.has(id)) {
        this.spaceRoot.remove(entry.group);
        this.remoteShips.delete(id);
      }
    }

    for (const p of sameSystem) {
      const existing = this.remoteShips.get(p.id);
      if (existing) {
        existing.state = p;
        existing.targetPos.set(p.position[0], p.position[1], p.position[2]);
        existing.targetQuat.set(p.quaternion[0], p.quaternion[1], p.quaternion[2], p.quaternion[3]);
      } else {
        const cfg: ShipConfig = {
          chassis: p.chassis || 'interceptor',
          hullColor: p.hullColor || '#38bdf8',
          accentColor: '#ffffff',
          thrusterColor: p.thrusterColor || '#06b6d4',
          weaponType: 'pulse_laser',
          weaponLevel: 1,
          shieldLevel: 1,
          engineLevel: 1,
          hullLevel: 1,
          cargoLevel: 1,
        };
        const visual = buildShipMesh(cfg, this.isSoftwareGl).group;
        visual.position.set(p.position[0], p.position[1], p.position[2]);
        this.spaceRoot.add(visual);
        this.remoteShips.set(p.id, {
          state: p,
          group: visual,
          targetPos: new THREE.Vector3(...p.position),
          targetQuat: new THREE.Quaternion(...p.quaternion),
        });
      }
    }
  }

  public spawnRemoteShot(origin: [number, number, number], direction: [number, number, number], color: string) {
    this.spawnProjectile(
      new THREE.Vector3(...origin),
      new THREE.Vector3(...direction).normalize().multiplyScalar(440),
      color,
      0,
      false,
    );
  }

  public enterSurfaceMode(
    planet: PlanetData,
    citizens: PlanetaryCitizen[] = [],
    homeProperty?: HomeProperty,
  ) {
    this.surfaceMode = true;
    this.surfacePlanet = planet;
    this.autopilotTargetPos = null;
    this.spaceRoot.visible = false;
    this.surfaceRoot.visible = true;

    while (this.surfaceRoot.children.length > 0) {
      this.surfaceRoot.remove(this.surfaceRoot.children[0]);
    }

    const built = buildSurfaceEnvironment(
      planet,
      this.shipConfig,
      this.isSoftwareGl,
      citizens,
      homeProperty,
    );
    this.surfaceRoot.add(built.root);
    this.surfaceRootContainer = built.root;
    this.surfaceHarvestNodes = built.harvestNodes;
    this.surfaceNpcs = built.npcs;
    this.surfaceHomesteadRoot = built.homesteadRoot;
    this.surfaceSeed = built.seed;

    const skyColor = new THREE.Color(planet.atmosphereColor).multiplyScalar(0.32);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(skyColor.getHex(), 0.0046);

    if (this.shipVisual) this.shipVisual.group.visible = false;
    if (this.roverVisual) this.roverVisual.visible = true;

    const startY = getSurfaceHeight(0, 0, this.surfaceSeed, planet.biome);
    this.playerGroup.position.set(0, startY, 0);
    this.surfaceYaw = 0;
    this.playerGroup.quaternion.identity();
    this.velocity.set(0, 0, 0);

    audioEngine.playChime('dock');
    audioEngine.setMood('surface');
  }

  public syncHomeProperty(homeProperty?: HomeProperty) {
    if (!this.surfaceMode || !this.surfacePlanet || !this.surfaceRootContainer) return;
    if (this.surfaceHomesteadRoot) {
      this.surfaceRootContainer.remove(this.surfaceHomesteadRoot);
      this.surfaceHomesteadRoot = null;
    }
    if (homeProperty && !homeProperty.sold && homeProperty.planetId === this.surfacePlanet.id) {
      const next = buildHomePodAndYard(homeProperty, (x, z) =>
        getSurfaceHeight(x, z, this.surfaceSeed, this.surfacePlanet!.biome),
      );
      this.surfaceRootContainer.add(next);
      this.surfaceHomesteadRoot = next;
    }
  }

  public exitSurfaceMode() {
    if (!this.surfaceMode) return;
    const planet = this.surfacePlanet;
    this.surfaceMode = false;
    this.surfacePlanet = null;
    this.surfaceNpcs = [];
    this.surfaceHomesteadRoot = null;
    this.surfaceRootContainer = null;
    this.surfaceRoot.visible = false;
    this.spaceRoot.visible = true;
    this.scene.background = new THREE.Color(0x040710);
    this.scene.fog = null;

    if (this.shipVisual) this.shipVisual.group.visible = true;
    if (this.roverVisual) this.roverVisual.visible = false;

    if (planet) {
      const entry = this.planetGroups.get(planet.id);
      const pPos = entry ? entry.group.position : new THREE.Vector3(...planet.position);
      this.playerGroup.position.copy(pPos).add(new THREE.Vector3(0, planet.radius + 32, planet.radius + 32));
      this.playerGroup.lookAt(0, 0, 0);
      this.velocity.set(0, 0, 0);
    }
    audioEngine.playWarpJump();
    audioEngine.setMood('space');
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
  }

  public setTouchInput(partial: Partial<TouchInputState>) {
    audioEngine.init();
    this.touchInput = { ...this.touchInput, ...partial };
  }

  public triggerInteract() {
    audioEngine.init();
    this.tryContextualInteract();
  }

  public setEcoMode(enabled: boolean) {
    this.ecoMode = enabled;
    this.renderer.setPixelRatio(enabled || this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = !enabled && !this.isSoftwareGl;
    this.keyLight.castShadow = !enabled && !this.isSoftwareGl;
  }

  public setAutopilotToPlanet(planetId: string) {
    const entry = this.planetGroups.get(planetId);
    if (entry) {
      this.autopilotTargetPos = entry.group.position.clone();
      audioEngine.playChime('craft');
    }
  }

  public setAutopilotToStation(stationId: string) {
    const entry = this.stationGroups.get(stationId);
    if (entry) {
      this.autopilotTargetPos = entry.group.position.clone();
      audioEngine.playChime('craft');
    }
  }

  public toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : this.cameraMode === 'cockpit' ? 'orbit' : 'chase';
  }

  public toggleFlightAssist() {
    this.flightAssist = !this.flightAssist;
    audioEngine.playChime('craft');
  }

  public cyclePowerMode() {
    const order: FlightTelemetry['powerMode'][] = ['balanced', 'weapons', 'shields', 'engines'];
    this.powerMode = order[(order.indexOf(this.powerMode) + 1) % order.length];
    audioEngine.playChime('craft');
  }

  public repairShip() {
    this.hull = this.maxHull;
    this.shield = this.maxShield;
    audioEngine.playChime('dock');
  }

  public getFuel(): number {
    return this.fuel;
  }

  public refuelShip(amount = 100, sourceName?: string) {
    const prev = this.fuel;
    this.fuel = Math.min(this.maxFuel, this.fuel + amount);
    this.heat = Math.max(0, this.heat - 35);
    this.overheated = false;
    if (this.fuel > 0) {
      this.outOfFuel = false;
      this.outOfFuelNotified = false;
    }
    if (this.fuel >= 25) {
      this.lowFuelChirpTimer = 0;
    }
    const added = Math.round(this.fuel - prev);
    if (added > 0) {
      audioEngine.playRefuelChime();
      if (sourceName) {
        this.callbacks.onRefueled?.(sourceName, added);
      }
    }
  }

  public consumeJumpFuel(cost = 18): boolean {
    if (this.outOfFuel || this.fuel < cost) {
      audioEngine.playChime('alert');
      return false;
    }
    this.fuel = Math.max(0, this.fuel - cost);
    this.accumFuelUsed += cost;
    this.heat = Math.min(100, this.heat + 22);
    if (this.fuel <= 0.05) {
      this.triggerOutOfFuelState();
    }
    return true;
  }

  public resetExpeditionFlight(fuel = 100) {
    this.fuel = Math.max(0, Math.min(this.maxFuel, fuel));
    this.heat = 0;
    this.overheated = false;
    this.outOfFuel = false;
    this.outOfFuelNotified = false;
    this.lowFuelChirpTimer = 0;
    this.lowFuelPulseTick = 0;
    this.boostEnergy = 100;
    this.scanBoostTimer = 0;
    this.scanRingTimer = 0;
    this.accumDistanceMeters = 0;
    this.accumFuelUsed = 0;
    this.velocity.set(0, 0, -24);
    this.angularVel.set(0, 0, 0);
  }

  private triggerOutOfFuelState() {
    this.fuel = 0;
    this.outOfFuel = true;
    this.isBoosting = false;
    this.lowFuelChirpTimer = 0;
    if (!this.outOfFuelNotified) {
      this.outOfFuelNotified = true;
      this.callbacks.onOutOfFuel?.();
    }
  }

  public resolveNearestBeacon(): boolean {
    if (this.surfaceMode) return false;
    let closest: BeaconEntity | null = null;
    let closestDist = Infinity;
    for (const b of this.beaconEntities) {
      if (b.resolved) continue;
      const d = this.playerGroup.position.distanceTo(b.position);
      if (d < closestDist) {
        closestDist = d;
        closest = b;
      }
    }
    if (!closest || closestDist > 76) return false;

    closest.resolved = true;
    closest.coreMat.color.setHex(0x334155);
    closest.coreMat.emissive.setHex(0x10b981);
    closest.coreMat.emissiveIntensity = 0.35;
    (closest.pulseHalo.material as THREE.MeshBasicMaterial).opacity = 0.06;

    this.spawnExplosion(
      closest.position,
      closest.data.highYield ? '#fbbf24' : '#38bdf8',
      18,
    );

    if (closest.data.fuelAmount > 0) {
      const prev = this.fuel;
      this.fuel = Math.min(this.maxFuel, this.fuel + closest.data.fuelAmount);
      if (this.fuel >= 25) this.lowFuelChirpTimer = 0;
      if (this.fuel > prev) {
        this.outOfFuel = false;
        this.outOfFuelNotified = false;
      }
    }

    audioEngine.playBeaconResolved(closest.data.rewardType);
    const remaining = this.beaconEntities.filter((b) => !b.resolved).length;
    this.callbacks.onBeaconResolved?.(closest.data, remaining);
    return true;
  }

  public triggerDeepScan(): boolean {
    audioEngine.init();
    if (this.surfaceMode) {
      const msg = this.pulseSurfaceScan();
      if (msg) this.callbacks.onScanNotice?.(msg);
      return true;
    }
    if (this.resolveNearestBeacon()) {
      return true;
    }
    if (this.overheated) {
      audioEngine.playChime('alert');
      this.callbacks.onScanNotice?.('Thermal core cooling — hold Deep Scan briefly');
      return false;
    }

    const scanFuelCost = 1.5;
    if (this.fuel >= scanFuelCost) {
      this.fuel = Math.max(0, this.fuel - scanFuelCost);
      this.accumFuelUsed += scanFuelCost;
    }
    this.heat = Math.min(100, this.heat + 14);
    if (this.heat >= 100) this.overheated = true;

    this.scanBoostTimer = 11.0;
    this.scanRingTimer = 1.35;
    if (this.scanRingMesh) {
      this.scanRingMesh.position.copy(this.playerGroup.position);
      this.scanRingMesh.quaternion.copy(this.playerGroup.quaternion);
      this.scanRingMesh.scale.setScalar(1);
      this.scanRingMesh.visible = true;
      (this.scanRingMesh.material as THREE.MeshBasicMaterial).opacity = 0.65;
    }

    audioEngine.playFilteredNoiseHiss('scan', 1.0);

    // Emit an immediate directional ping toward the nearest unresolved beacon if any exist
    const unresolved = this.beaconEntities.filter((b) => !b.resolved);
    if (unresolved.length === 0) {
      this.callbacks.onScanNotice?.('Sector sweep clear — all anomaly beacons resolved');
    } else {
      this.beaconPingTimer = 0.05;
    }

    if (this.fuel <= 0.05) {
      this.triggerOutOfFuelState();
    }
    return true;
  }

  public pulseSurfaceScan(): string | null {
    if (!this.surfaceMode || !this.surfacePlanet) return null;
    let nearestDist = Infinity;
    let nearestNode: (typeof this.surfaceHarvestNodes)[number] | null = null;
    for (const node of this.surfaceHarvestNodes) {
      if (node.harvested) continue;
      const d = node.position.distanceTo(this.playerGroup.position);
      if (d < nearestDist) {
        nearestDist = d;
        nearestNode = node;
      }
    }
    if (!nearestNode) {
      audioEngine.playChime('craft');
      return 'All surface mineral veins in this zone harvested';
    }
    if (nearestDist < 38) {
      nearestNode.harvested = true;
      nearestNode.mesh.visible = false;
      const pool = this.surfacePlanet.resources;
      const res = pool[Math.floor(Math.random() * pool.length)];
      this.spawnExplosion(nearestNode.position, this.surfacePlanet.atmosphereColor, 12);
      audioEngine.playChime('mine');
      this.callbacks.onResourceCollected(res, 2 + Math.floor(Math.random() * 3), this.surfacePlanet.name);
      return null;
    }
    audioEngine.playChime('craft');
    return `Nearest crystal deposit detected ${Math.round(nearestDist)}m away`;
  }

  public getPlayerPosition(): [number, number, number] {
    return [
      Number(this.playerGroup.position.x.toFixed(1)),
      Number(this.playerGroup.position.y.toFixed(1)),
      Number(this.playerGroup.position.z.toFixed(1)),
    ];
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointermove', this.handlePointerMove);
  }

  private handleVisibilityChange = () => {
    this.tabHidden = document.hidden;
    if (!this.tabHidden) {
      this.clock.getDelta();
    }
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    audioEngine.init();
    this.keys.add(e.code);

    if (e.repeat) return;
    if (e.code === 'KeyV') this.toggleCameraMode();
    if (e.code === 'KeyB' && !e.ctrlKey && !e.metaKey) this.toggleFlightAssist();
    if (e.code === 'KeyP') this.cyclePowerMode();
    if (e.code === 'Tab') {
      e.preventDefault();
      this.targetIndex++;
    }
    if (e.code === 'KeyL') this.tryContextualInteract();
    if (e.code === 'KeyX' && !this.paused) this.triggerDeepScan();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    audioEngine.init();
    if (e.button === 0) {
      this.mouseDragging = true;
    } else if (e.button === 2) {
      this.mouseFire = true;
    }
  };

  private handlePointerUp = () => {
    this.mouseDragging = false;
    this.mouseFire = false;
    this.mouseSteerX = 0;
    this.mouseSteerY = 0;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.mouseDragging || this.paused) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    this.mouseSteerX = THREE.MathUtils.clamp(nx, -1, 1);
    this.mouseSteerY = THREE.MathUtils.clamp(ny, -1, 1);
  };

  private tryContextualInteract() {
    if (this.surfaceMode) {
      this.harvestNearestSurfaceNode();
      return;
    }
    // Close anomaly beacon resolution takes priority
    if (this.resolveNearestBeacon()) {
      return;
    }
    // Check nearby Refuel Buoy (paid fuel purchase)
    for (const buoy of this.buoyEntities) {
      if (this.playerGroup.position.distanceTo(buoy.position) < 68) {
        this.callbacks.onRefuelPurchaseRequested?.(buoy.data.name);
        return;
      }
    }
    const { nearestPlanet, nearestPlanetDist, nearestStation, nearestStationDist } = this.findNearestLandmarks();
    if (nearestStation && nearestStationDist < 78) {
      this.callbacks.onDockRequested(nearestStation);
    } else if (nearestPlanet && nearestPlanetDist < nearestPlanet.radius + 78) {
      this.callbacks.onLandRequested(nearestPlanet);
    }
  }

  private harvestNearestSurfaceNode() {
    if (!this.surfacePlanet) return;
    for (const node of this.surfaceHarvestNodes) {
      if (node.harvested) continue;
      if (node.position.distanceTo(this.playerGroup.position) < 22) {
        node.harvested = true;
        node.mesh.visible = false;
        const res = node.resourceId || this.surfacePlanet.resources[0] || 'ferrite';
        this.spawnExplosion(node.position, RESOURCES[res]?.color || this.surfacePlanet.atmosphereColor, 10);
        audioEngine.playChime('mine');
        this.callbacks.onResourceCollected(res, 2 + Math.floor(Math.random() * 3), this.surfacePlanet.name);
        return;
      }
    }
  }

  // GTA-Style Controller Layout (Xbox / PlayStation standard gamepad mapping)
  private readGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = Array.from(pads).find((p) => p && p.connected) || null;
    if (!pad) {
      return {
        connected: false,
        name: '',
        pitch: 0,
        yaw: 0,
        roll: 0,
        throttle: 0,
        surfaceForward: 0,
        boost: false,
        fire: false,
        mine: false,
      };
    }

    const deadzone = (v: number) => {
      const a = Math.abs(v);
      if (a < 0.14) return 0;
      return Math.sign(v) * Math.pow((a - 0.14) / 0.86, 1.35);
    };

    const lx = deadzone(pad.axes[0] || 0);
    const ly = deadzone(pad.axes[1] || 0);
    const rx = deadzone(pad.axes[2] || 0);
    const rt = pad.buttons[7]?.value || 0;
    const lt = pad.buttons[6]?.value || 0;

    const justPressed = (idx: number) => {
      const cur = Boolean(pad.buttons[idx]?.pressed);
      const prev = Boolean(this.prevGamepadButtons[idx]);
      return cur && !prev;
    };

    // GTA-style face & shoulder actions:
    // Y / Triangle (3): Enter/Exit Vehicle -> Launch to Orbit on planet, or Land/Dock in space
    if (justPressed(3)) {
      if (this.surfaceMode) this.exitSurfaceMode();
      else this.tryContextualInteract();
    }
    // B / Circle (1): Handbrake / Flight Assist Toggle
    if (justPressed(1)) this.toggleFlightAssist();
    // LB / L1 (4): Cycle Target
    if (justPressed(4)) this.targetIndex++;
    // Start / Options (9): Galaxy Map
    if (justPressed(9)) this.callbacks.onToggleGalaxyMap();
    // Select / View (8): Hangar Menu
    if (justPressed(8)) this.callbacks.onToggleMenu();
    // D-Pad Up/Down: Power Routing; Left/Right: Camera Mode
    if (justPressed(12) || justPressed(13)) this.cyclePowerMode();
    if (justPressed(14) || justPressed(15)) this.toggleCameraMode();

    this.prevGamepadButtons = pad.buttons.map((b) => Boolean(b.pressed));

    // X / Square (2) OR RB / R1 (5): Shoot & Mine (and harvest on surface)
    const shootOrMine = Boolean(pad.buttons[2]?.pressed) || Boolean(pad.buttons[5]?.pressed);
    // A / Cross (0) OR L3 (10) OR full RT: Sprint / Afterburner Boost
    const boostPressed = Boolean(pad.buttons[0]?.pressed) || Boolean(pad.buttons[10]?.pressed) || rt > 0.92;

    return {
      connected: true,
      name: pad.id.slice(0, 32),
      pitch: ly,
      yaw: -lx,
      roll: -rx,
      throttle: rt - lt,
      // GTA surface driving supports both RT/LT gas-brake AND Left Stick push forward/back
      surfaceForward: rt - lt - ly * 0.9,
      boost: boostPressed,
      fire: shootOrMine,
      mine: shootOrMine,
    };
  }

  private spawnProjectile(
    origin: THREE.Vector3,
    velocity: THREE.Vector3,
    colorHex: string,
    damage: number,
    fromPlayer: boolean,
  ) {
    const geo = new THREE.CylinderGeometry(0.16, 0.16, 4.6, 6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex) });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    _v1.copy(origin).add(velocity);
    mesh.lookAt(_v1);
    this.spaceRoot.add(mesh);
    this.projectiles.push({ mesh, velocity, life: 1.9, damage, fromPlayer });
  }

  private spawnExplosion(pos: THREE.Vector3, colorHex: string, count = 14) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex) });
    const geo = new THREE.OctahedronGeometry(0.65, 0);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 45,
        (Math.random() - 0.5) * 45,
        (Math.random() - 0.5) * 45,
      );
      if (this.surfaceMode) this.surfaceRoot.add(m);
      else this.spaceRoot.add(m);
      this.particles.push({ mesh: m, velocity: vel, life: 0.75 + Math.random() * 0.4, maxLife: 1.15 });
    }
  }

  private firePlayerWeapons() {
    const weapon = WEAPONS[this.shipConfig.weaponType];
    const now = performance.now();
    const rateMult = this.powerMode === 'weapons' ? 0.78 : 1;
    if (now - this.lastFireTime < weapon.fireRateMs * rateMult) return;
    this.lastFireTime = now;

    const dmg = Math.round(weapon.damage * (1 + (this.shipConfig.weaponLevel - 1) * 0.34));
    const fwd = _v2.copy(_forward).applyQuaternion(this.playerGroup.quaternion).normalize();
    const right = _v3.copy(_right).applyQuaternion(this.playerGroup.quaternion).normalize();

    for (const side of [-2.4, 2.4]) {
      const origin = this.playerGroup.position
        .clone()
        .addScaledVector(right, side)
        .addScaledVector(fwd, 3.2);
      const vel = fwd.clone().multiplyScalar(weapon.projectileSpeed).add(this.velocity);
      this.spawnProjectile(origin, vel, weapon.color, dmg, true);
    }

    const sfxType =
      this.shipConfig.weaponType === 'railgun'
        ? 'railgun'
        : this.shipConfig.weaponType === 'plasma_repeater'
          ? 'plasma'
          : this.shipConfig.weaponType === 'ion_lance'
            ? 'ion'
            : 'pulse';
    audioEngine.playLaser(sfxType);

    this.callbacks.onWeaponFiredForNet(
      [this.playerGroup.position.x, this.playerGroup.position.y, this.playerGroup.position.z],
      [fwd.x, fwd.y, fwd.z],
      weapon.color,
    );
  }

  private findNearestLandmarks() {
    let nearestPlanet: PlanetData | null = null;
    let nearestPlanetDist = Infinity;
    for (const entry of this.planetGroups.values()) {
      const d = this.playerGroup.position.distanceTo(entry.group.position);
      if (d < nearestPlanetDist) {
        nearestPlanetDist = d;
        nearestPlanet = entry.data;
      }
    }

    let nearestStation: SpaceStation | null = null;
    let nearestStationDist = Infinity;
    for (const entry of this.stationGroups.values()) {
      const d = this.playerGroup.position.distanceTo(entry.group.position);
      if (d < nearestStationDist) {
        nearestStationDist = d;
        nearestStation = entry.data;
      }
    }

    return { nearestPlanet, nearestPlanetDist, nearestStation, nearestStationDist };
  }

  private updateSpaceFlight(dt: number, pad: ReturnType<SpaceEngine['readGamepad']>) {
    const chassis = SHIP_CHASSIS[this.shipConfig.chassis];
    const engineBoostMult = 1 + (this.shipConfig.engineLevel - 1) * 0.22;
    const powerSpeedMult = this.powerMode === 'engines' ? 1.24 : 1;
    const maxSpeed = chassis.baseSpeed * engineBoostMult * powerSpeedMult;
    const agility = chassis.agility;

    // Input aggregation (Keyboard + Mouse + PC Controller + Mobile Touch)
    let pitchIn = pad.pitch + this.touchInput.steerY * 0.95;
    let yawIn = pad.yaw - this.touchInput.steerX * 0.95;
    let rollIn = pad.roll;
    let thrustIn = pad.throttle + this.touchInput.thrust;
    let strafeX = 0;
    let strafeY = 0;

    if (this.keys.has('ArrowUp')) pitchIn -= 0.85;
    if (this.keys.has('ArrowDown')) pitchIn += 0.85;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) yawIn += 0.9;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) yawIn -= 0.9;
    if (this.keys.has('KeyQ')) rollIn += 1.0;
    if (this.keys.has('KeyE')) rollIn -= 1.0;
    if (this.keys.has('KeyW')) thrustIn += 1.0;
    if (this.keys.has('KeyS')) thrustIn -= 0.85;
    if (this.keys.has('KeyR')) strafeY += 1.0;
    if (this.keys.has('KeyF')) strafeY -= 1.0;

    if (this.mouseDragging) {
      yawIn -= this.mouseSteerX * 1.15;
      pitchIn -= this.mouseSteerY * 1.05;
    }

    const manualSteer =
      Math.abs(pitchIn) > 0.05 || Math.abs(yawIn) > 0.05 || Math.abs(rollIn) > 0.05 || Math.abs(thrustIn) > 0.05;
    if (manualSteer) this.autopilotTargetPos = null;

    // Autopilot smooth approach when engaged
    if (this.autopilotTargetPos) {
      const dist = this.playerGroup.position.distanceTo(this.autopilotTargetPos);
      if (dist < 62) {
        this.autopilotTargetPos = null;
      } else {
        _mat4.lookAt(this.playerGroup.position, this.autopilotTargetPos, _up);
        _q1.setFromRotationMatrix(_mat4);
        this.playerGroup.quaternion.slerp(_q1, 1 - Math.exp(-3.2 * dt));
        thrustIn = 0.85;
      }
    }

    // Check if ship is inside a deterministic hazard zone (nebula drift or dense asteroid pocket)
    let activeHazard: HazardEntity | null = null;
    for (const hz of this.hazardEntities) {
      if (this.playerGroup.position.distanceTo(hz.position) < hz.data.radius) {
        activeHazard = hz;
        break;
      }
    }
    this.currentHazardName = activeHazard ? activeHazard.data.name : null;

    // Reserve thrusters: running out of main fuel NEVER strands or resets the player; it only disables Boost & slows cruise
    const onReservePower = this.fuel <= 0.05;
    const boostRequested =
      !onReservePower &&
      !this.overheated &&
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || pad.boost || this.touchInput.boost);
    const boosting = boostRequested && this.boostEnergy > 4 && this.fuel > 0.25;
    this.isBoosting = boosting;

    if (boosting) {
      this.boostEnergy = Math.max(0, this.boostEnergy - 22 * dt);
      const boostFuelBurn = (activeHazard ? 3.2 : 2.4) * dt;
      this.fuel = Math.max(0, this.fuel - boostFuelBurn);
      this.accumFuelUsed += boostFuelBurn;
      this.heat = Math.min(100, this.heat + (activeHazard ? 24 : 18) * dt);
      if (this.heat >= 100) this.overheated = true;
      // Boosting pushes forward cleanly even without holding W
      if (thrustIn < 0.75) thrustIn = 0.85;
    } else {
      this.boostEnergy = Math.min(100, this.boostEnergy + (this.powerMode === 'engines' ? 24 : 16) * dt);
      // Light fuel draw during active main thrust; coasting draws zero fuel
      const activeThrottle = Math.min(1, Math.abs(thrustIn) + Math.abs(strafeX) * 0.4 + Math.abs(strafeY) * 0.4);
      if (!onReservePower && activeThrottle > 0.08) {
        const cruiseBurn = activeThrottle * (activeHazard ? 0.42 : 0.22) * dt;
        this.fuel = Math.max(0, this.fuel - cruiseBurn);
        this.accumFuelUsed += cruiseBurn;
      }
      // Thermal dissipation
      const coolRate = activeHazard?.data.kind === 'nebula_drift' ? 9.5 : 18.0;
      this.heat = Math.max(0, this.heat - coolRate * dt);
      if (this.overheated && this.heat <= 62) {
        this.overheated = false;
      }
    }

    // Subtle ambient heat buildup inside nebula hazards
    if (activeHazard?.data.kind === 'nebula_drift') {
      this.heat = Math.min(92, this.heat + 3.2 * dt);
    }

    if (!this.outOfFuel && this.fuel <= 0.02) {
      this.triggerOutOfFuelState();
    }

    // Smooth angular inertia (full steering even on reserve thrusters)
    const angDamp = 1 - Math.exp(-6.5 * dt);
    this.angularVel.x = THREE.MathUtils.lerp(this.angularVel.x, pitchIn * 1.65 * agility, angDamp);
    this.angularVel.y = THREE.MathUtils.lerp(this.angularVel.y, yawIn * 1.65 * agility, angDamp);
    this.angularVel.z = THREE.MathUtils.lerp(this.angularVel.z, rollIn * 2.1 * agility, angDamp);

    _q1.setFromAxisAngle(_right, this.angularVel.x * dt);
    this.playerGroup.quaternion.multiply(_q1);
    _q1.setFromAxisAngle(_up, this.angularVel.y * dt);
    this.playerGroup.quaternion.multiply(_q1);
    _q1.setFromAxisAngle(_forward, -this.angularVel.z * dt);
    this.playerGroup.quaternion.multiply(_q1);
    this.playerGroup.quaternion.normalize();

    // Thrust forces (reserve thrusters run at 58% cruise speed so you can always fly to buy fuel)
    const fwd = _v1.copy(_forward).applyQuaternion(this.playerGroup.quaternion);
    const right = _v2.copy(_right).applyQuaternion(this.playerGroup.quaternion);
    const up = _v3.copy(_up).applyQuaternion(this.playerGroup.quaternion);

    const prevSpeed = this.velocity.length();
    const brakingNow = thrustIn < -0.25 && prevSpeed > 12;
    this.isBraking = brakingNow;
    this.brakeHissCooldown = Math.max(0, this.brakeHissCooldown - dt);
    if (brakingNow && this.brakeHissCooldown <= 0) {
      audioEngine.playFilteredNoiseHiss('brake', Math.min(1, prevSpeed / Math.max(1, maxSpeed)));
      this.brakeHissCooldown = 0.36;
    }

    const reserveScale = onReservePower ? 0.58 : 1.0;
    const accel = (boosting ? 185 : 98) * engineBoostMult * reserveScale;
    this.velocity.addScaledVector(fwd, thrustIn * accel * dt);
    this.velocity.addScaledVector(right, strafeX * 55 * reserveScale * dt);
    this.velocity.addScaledVector(up, strafeY * 55 * reserveScale * dt);

    // Inertial flight assist damping vs realistic Newtonian drift (+ slight nebula drift resistance)
    const hazardDragExtra = activeHazard?.data.kind === 'nebula_drift' ? 0.32 : 0;
    const baseDrag = this.flightAssist ? 1.55 : 0.18;
    const drag = Math.exp(-(baseDrag + hazardDragExtra) * dt);
    this.velocity.multiplyScalar(drag);

    const speedLimit = boosting ? maxSpeed * 1.72 : maxSpeed * reserveScale;
    const speed = this.velocity.length();
    if (speed > speedLimit) {
      this.velocity.multiplyScalar(speedLimit / speed);
    }

    this.playerGroup.position.addScaledVector(this.velocity, dt);
    this.accumDistanceMeters += speed * dt;

    // Flush distance & fuel samples ~once per second for Shareable Seed Logbook
    const nowMs = performance.now();
    if (nowMs - this.lastSampleFlush >= 1000 && (this.accumDistanceMeters > 2 || this.accumFuelUsed > 0.05)) {
      this.lastSampleFlush = nowMs;
      const distKm = this.accumDistanceMeters / 1000;
      const fuelDelta = this.accumFuelUsed;
      this.accumDistanceMeters = 0;
      this.accumFuelUsed = 0;
      this.callbacks.onExpeditionSample?.(distKm, fuelDelta);
    }

    this.lowFuelChirpTimer = 0;

    // Keep player out of central star core
    if (this.currentSystem) {
      const distStar = this.playerGroup.position.length();
      const minStarDist = this.currentSystem.starRadius + 24;
      if (distStar < minStarDist && distStar > 0.001) {
        this.playerGroup.position.multiplyScalar(minStarDist / distStar);
      }
    }

    // Mining Lasers (always available even on reserve thrusters)
    if (this.keys.has('Space') || this.mouseFire || pad.fire || this.touchInput.fire) {
      this.firePlayerWeapons();
    }

    // Animate thruster flames & shield flash
    if (this.shipVisual) {
      const flameScale = (onReservePower ? 0.28 : 0.35) + (speed / maxSpeed) * 1.15 + (boosting ? 0.98 : 0);
      for (const f of this.shipVisual.thrusterFlames) {
        f.scale.set(1, 1, flameScale * (0.92 + Math.random() * 0.16));
      }
      if (this.shieldHitFlash > 0) {
        this.shieldHitFlash = Math.max(0, this.shieldHitFlash - dt * 2.4);
        (this.shipVisual.shieldShell.material as THREE.MeshBasicMaterial).opacity = this.shieldHitFlash * 0.65;
      }
    }

    // Boost FOV Kick: baseline 62deg + gentle speed drift (+3.5deg) + crisp +10.5deg boost kick, eased smoothly back on release
    const speedRatio = Math.min(1.6, speed / Math.max(1, maxSpeed));
    const targetFov =
      this.warpTimer > 0
        ? 92
        : 62 + Math.min(3.5, speedRatio * 3.5) + (boosting ? 10.5 : 0);
    const fovLambda = boosting || this.warpTimer > 0 ? 7.4 : 4.2;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, fovLambda, dt);
    this.camera.updateProjectionMatrix();

    // Smooth camera choreography
    if (this.cameraMode === 'cockpit') {
      const camPos = this.playerGroup.position
        .clone()
        .addScaledVector(up, 0.95)
        .addScaledVector(fwd, 1.4);
      this.camera.position.copy(camPos);
      this.camera.quaternion.copy(this.playerGroup.quaternion);
    } else if (this.cameraMode === 'orbit') {
      const t = this.clock.getElapsedTime() * 0.35;
      const desired = this.playerGroup.position
        .clone()
        .add(new THREE.Vector3(Math.cos(t) * 22, 8, Math.sin(t) * 22));
      this.camera.position.lerp(desired, 1 - Math.exp(-5 * dt));
      this.camera.lookAt(this.playerGroup.position);
    } else {
      const desiredPos = this.playerGroup.position
        .clone()
        .addScaledVector(fwd, -16 - (boosting ? 3.2 : 0))
        .addScaledVector(up, 5.2);
      this.camera.position.lerp(desiredPos, 1 - Math.exp(-7.5 * dt));
      const lookTarget = this.playerGroup.position.clone().addScaledVector(fwd, 28);
      _mat4.lookAt(this.camera.position, lookTarget, up);
      _q2.setFromRotationMatrix(_mat4);
      this.camera.quaternion.slerp(_q2, 1 - Math.exp(-9 * dt));
    }

    audioEngine.updateEngine(speed / maxSpeed, boosting, false);

    // Emit network transform
    this.callbacks.onShipMovedForNet({
      position: [this.playerGroup.position.x, this.playerGroup.position.y, this.playerGroup.position.z],
      quaternion: [
        this.playerGroup.quaternion.x,
        this.playerGroup.quaternion.y,
        this.playerGroup.quaternion.z,
        this.playerGroup.quaternion.w,
      ],
      boosting,
    });
  }

  private updateSurfaceExploration(dt: number, pad: ReturnType<SpaceEngine['readGamepad']>) {
    if (!this.surfacePlanet) return;

    let forwardIn = pad.surfaceForward - this.touchInput.steerY + this.touchInput.thrust;
    let turnIn = pad.yaw - this.touchInput.steerX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardIn += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardIn -= 0.75;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) turnIn += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) turnIn -= 1;

    forwardIn = THREE.MathUtils.clamp(forwardIn, -1, 1);
    const boosting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || pad.boost || this.touchInput.boost;
    this.surfaceYaw += turnIn * 2.1 * dt;
    _euler.set(0, this.surfaceYaw, 0);
    this.playerGroup.quaternion.setFromEuler(_euler);

    const speed = (boosting ? 38 : 22) * forwardIn;
    const fx = -Math.sin(this.surfaceYaw);
    const fz = -Math.cos(this.surfaceYaw);

    const nx = THREE.MathUtils.clamp(this.playerGroup.position.x + fx * speed * dt, -260, 260);
    const nz = THREE.MathUtils.clamp(this.playerGroup.position.z + fz * speed * dt, -260, 260);
    const ny = getSurfaceHeight(nx, nz, this.surfaceSeed, this.surfacePlanet.biome);
    this.playerGroup.position.set(nx, ny + 0.15, nz);

    if (this.keys.has('Space') || this.keys.has('KeyG') || pad.mine || pad.fire || this.touchInput.fire) {
      this.harvestNearestSurfaceNode();
    }

    // Animate planetary AI citizens patrolling smoothly between colony hubs & crystal veins
    for (const npc of this.surfaceNpcs) {
      if (npc.waypoints.length === 0) continue;
      if (npc.pauseTimer > 0) {
        npc.pauseTimer -= dt;
        npc.leftLeg.rotation.x = THREE.MathUtils.damp(npc.leftLeg.rotation.x, 0, 8, dt);
        npc.rightLeg.rotation.x = THREE.MathUtils.damp(npc.rightLeg.rotation.x, 0, 8, dt);
        npc.leftArm.rotation.x = THREE.MathUtils.damp(npc.leftArm.rotation.x, 0, 8, dt);
        npc.rightArm.rotation.x = THREE.MathUtils.damp(npc.rightArm.rotation.x, 0, 8, dt);
        continue;
      }

      const target = npc.waypoints[npc.waypointIndex];
      const dx = target.x - npc.group.position.x;
      const dz = target.y - npc.group.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.6) {
        npc.waypointIndex = (npc.waypointIndex + 1) % npc.waypoints.length;
        npc.pauseTimer = 1.4 + ((npc.waypointIndex * 0.7) % 2.1);
        continue;
      }

      const step = Math.min(dist, npc.speed * dt);
      const nextX = npc.group.position.x + (dx / dist) * step;
      const nextZ = npc.group.position.z + (dz / dist) * step;
      const nextY = getSurfaceHeight(nextX, nextZ, this.surfaceSeed, this.surfacePlanet.biome);
      npc.group.position.set(nextX, nextY, nextZ);

      const targetYaw = Math.atan2(dx, dz);
      const deltaYaw = Math.atan2(Math.sin(targetYaw - npc.group.rotation.y), Math.cos(targetYaw - npc.group.rotation.y));
      npc.group.rotation.y += deltaYaw * Math.min(1, dt * 6);

      npc.stridePhase += dt * npc.speed * 2.1;
      const swing = Math.sin(npc.stridePhase) * 0.55;
      npc.leftLeg.rotation.x = swing;
      npc.rightLeg.rotation.x = -swing;
      npc.leftArm.rotation.x = -swing * 0.75;
      npc.rightArm.rotation.x = swing * 0.75;
    }

    // Smooth surface chase cam
    const desired = new THREE.Vector3(nx - fx * 11, ny + 5.4, nz - fz * 11);
    this.camera.position.lerp(desired, 1 - Math.exp(-7 * dt));
    this.camera.lookAt(nx + fx * 12, ny + 2.2, nz + fz * 12);

    audioEngine.updateEngine(Math.abs(speed) / 38, boosting, true);
  }

  private updateWorldSimulation(dt: number) {
    // Rotate planets & stations
    for (const entry of this.planetGroups.values()) {
      entry.angle += entry.data.orbitSpeed * dt * 0.25;
      entry.group.position.x = Math.cos(entry.angle) * entry.data.orbitRadius;
      entry.group.position.z = Math.sin(entry.angle) * entry.data.orbitRadius;
      const surface = entry.group.getObjectByName('planetSurface');
      if (surface) surface.rotation.y += dt * 0.08;
    }

    for (const entry of this.stationGroups.values()) {
      const ring = entry.group.getObjectByName('stationRing');
      if (ring) ring.rotation.y += dt * 0.28;
    }

    // Smoothly interpolate multiplayer peers
    for (const entry of this.remoteShips.values()) {
      entry.group.position.lerp(entry.targetPos, 1 - Math.exp(-10 * dt));
      entry.group.quaternion.slerp(entry.targetQuat, 1 - Math.exp(-10 * dt));
    }

    if (this.warpTimer > 0) {
      this.warpTimer = Math.max(0, this.warpTimer - dt);
    }

    // Shield regen
    if (this.shieldRegenDelay > 0) {
      this.shieldRegenDelay -= dt;
    } else if (this.shield < this.maxShield) {
      const rate = (this.powerMode === 'shields' ? 18 : 10) * (1 + (this.shipConfig.shieldLevel - 1) * 0.25);
      this.shield = Math.min(this.maxShield, this.shield + rate * dt);
    }

    if (this.surfaceMode) return;

    // Peaceful economy-focused mode: ambient space soundtrack, no hostile shooters
    audioEngine.setMood('space');

    // Expanding 3D Deep Scan pulse ring animation
    if (this.scanBoostTimer > 0) {
      this.scanBoostTimer = Math.max(0, this.scanBoostTimer - dt);
    }
    if (this.scanRingMesh && this.scanRingTimer > 0) {
      this.scanRingTimer = Math.max(0, this.scanRingTimer - dt);
      const progress = 1 - this.scanRingTimer / 1.35;
      const radiusScale = 1 + progress * 34;
      this.scanRingMesh.scale.setScalar(radiusScale);
      (this.scanRingMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - progress) * 0.58);
      if (this.scanRingTimer <= 0) {
        this.scanRingMesh.visible = false;
      }
    }

    // Animate Hazard Zones (slow drift) & Refuel Buoys (paid purchase on interact / HUD)
    for (const hz of this.hazardEntities) {
      hz.group.rotation.y += dt * 0.04;
    }
    for (const buoy of this.buoyEntities) {
      buoy.dockRing.rotation.z += dt * 0.85;
      buoy.cooldown = Math.max(0, buoy.cooldown - dt);
    }

    // Animate Anomaly Beacons & Directional Telemetry Signal Chasing
    let nearestBeacon: BeaconEntity | null = null;
    let nearestBeaconDist = Infinity;
    for (const b of this.beaconEntities) {
      b.ringA.rotation.y += dt * (b.resolved ? 0.25 : 0.95);
      b.ringB.rotation.z -= dt * (b.resolved ? 0.2 : 0.72);
      b.pulseHalo.lookAt(this.camera.position);

      if (!b.resolved) {
        b.haloPhase = (b.haloPhase + dt * 0.75) % 1;
        const haloScale = 0.85 + b.haloPhase * 1.45;
        b.pulseHalo.scale.setScalar(haloScale);
        (b.pulseHalo.material as THREE.MeshBasicMaterial).opacity = (1 - b.haloPhase) * 0.45;

        const d = this.playerGroup.position.distanceTo(b.position);
        if (d < nearestBeaconDist) {
          nearestBeaconDist = d;
          nearestBeacon = b;
        }
      }
    }

    const trackingRange = this.scanBoostTimer > 0 ? 1400 : 780;
    if (nearestBeacon && nearestBeaconDist <= trackingRange) {
      // Transform vector from player to beacon into ship's local frame (Zero GC)
      _v4.copy(nearestBeacon.position).sub(this.playerGroup.position);
      const dist = Math.max(0.01, _v4.length());
      _v4.divideScalar(dist);
      _q3.copy(this.playerGroup.quaternion).invert();
      _v4.applyQuaternion(_q3);

      // Ship faces -Z in local frame, +X is right, +Y is up
      const bearingRad = Math.atan2(_v4.x, -_v4.z);
      const bearingDeg = Math.round(THREE.MathUtils.radToDeg(bearingRad));
      const elevationDeg = Math.round(THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(_v4.y, -1, 1))));
      const forwardDot = THREE.MathUtils.clamp(-_v4.z, -1, 1);
      const alignment = Math.pow(Math.max(0, forwardDot), 1.35);
      const proximity = THREE.MathUtils.clamp(1 - dist / 620, 0, 1);
      const stereoPan = THREE.MathUtils.clamp(_v4.x * 1.15, -0.82, 0.82);

      // Smoothly scale pulse tempo: 1.55s off-axis/far -> 0.26s tightly aligned & close
      const tempoBlend = alignment * 0.68 + proximity * 0.32;
      const pulseInterval = 1.55 - tempoBlend * 1.29;
      this.beaconPingTimer -= dt;
      if (this.beaconPingTimer <= 0) {
        this.beaconPingTimer = pulseInterval;
        this.beaconPingTick++;
        nearestBeacon.haloPhase = 0;
        audioEngine.playBeaconPing(alignment, proximity, stereoPan);
      }

      this.currentBeaconTelemetry = {
        id: nearestBeacon.data.id,
        name: nearestBeacon.data.name,
        kind: nearestBeacon.data.kind,
        distance: Math.round(dist),
        bearingDeg,
        elevationDeg,
        alignment: Number(alignment.toFixed(2)),
        highYield: nearestBeacon.data.highYield,
        hazardZoneName: nearestBeacon.data.hazardZoneName,
        canResolve: dist <= 76,
        pingPulseTick: this.beaconPingTick,
      };
    } else {
      this.currentBeaconTelemetry = null;
      this.beaconPingTimer = Math.min(this.beaconPingTimer, 0.35);
    }

    // Update mining laser projectiles & asteroid collision checks
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.velocity, dt);

      let hit = false;

      if (p.fromPlayer && this.asteroidMesh) {
        for (const ast of this.asteroids) {
          if (!ast.alive) continue;
          if (p.mesh.position.distanceTo(ast.position) < 4.5 * ast.scale + 2.5) {
            hit = true;
            ast.hp -= p.damage;
            this.spawnExplosion(
              p.mesh.position,
              ast.resource === 'gold'
                ? '#fbbf24'
                : ast.resource === 'platinum'
                  ? '#c4b5fd'
                  : ast.resource === 'silver'
                    ? '#e2e8f0'
                    : '#38bdf8',
              4,
            );
            if (ast.hp <= 0) {
              ast.alive = false;
              _mat4.makeScale(0, 0, 0);
              this.asteroidMesh.setMatrixAt(ast.index, _mat4);
              this.asteroidMesh.instanceMatrix.needsUpdate = true;
              this.spawnExplosion(ast.position, '#94a3b8', 14);
              audioEngine.playExplosion();
              const qty =
                ast.resource === 'platinum'
                  ? 1 + Math.floor(Math.random() * 2)
                  : ast.resource === 'gold'
                    ? 1 + Math.floor(ast.scale * 1.2)
                    : 2 + Math.floor(ast.scale * 1.4);
              this.callbacks.onResourceCollected(ast.resource, qty, 'Asteroid Vein');
            }
            break;
          }
        }
      }

      if (hit || p.life <= 0) {
        this.spaceRoot.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // Update explosion particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.mesh.position.addScaledVector(pt.velocity, dt);
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life / pt.maxLife));
      if (pt.life <= 0) {
        pt.mesh.parent?.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private emitTelemetry(pad: ReturnType<SpaceEngine['readGamepad']>) {
    const now = performance.now();
    if (now - this.lastTelemetryEmit < 90) return;
    this.lastTelemetryEmit = now;

    const { nearestPlanet, nearestPlanetDist, nearestStation, nearestStationDist } = this.findNearestLandmarks();

    // Target lock info
    let targetName: string | null = null;
    let targetType: FlightTelemetry['targetType'] = null;
    let targetDistance = 0;
    let targetHealthPct: number | null = null;

    if (nearestStation && nearestStationDist < nearestPlanetDist) {
      targetName = nearestStation.name;
      targetType = 'station';
      targetDistance = Math.round(nearestStationDist);
    } else if (nearestPlanet) {
      targetName = nearestPlanet.name;
      targetType = 'planet';
      targetDistance = Math.round(nearestPlanetDist);
    }

    let nearestBuoyName: string | null = null;
    let nearestBuoyDist = Infinity;
    for (const buoy of this.buoyEntities) {
      const d = this.playerGroup.position.distanceTo(buoy.position);
      if (d < nearestBuoyDist) {
        nearestBuoyDist = d;
        nearestBuoyName = buoy.data.name;
      }
    }

    const remainingSectorBeacons = this.beaconEntities.filter((b) => !b.resolved).length;
    const totalSectorBeacons = this.beaconEntities.length;

    const chassis = SHIP_CHASSIS[this.shipConfig.chassis];
    const maxSpeed = Math.round(chassis.baseSpeed * (1 + (this.shipConfig.engineLevel - 1) * 0.22));

    this.callbacks.onTelemetry({
      speed: Math.round(this.velocity.length()),
      maxSpeed,
      boostEnergy: Math.round(this.boostEnergy),
      fuel: Number(this.fuel.toFixed(1)),
      maxFuel: this.maxFuel,
      heat: Math.round(this.heat),
      overheated: this.overheated,
      boosting: this.isBoosting,
      braking: this.isBraking,
      lowFuelWarning: !this.surfaceMode && !this.outOfFuel && this.fuel > 0 && this.fuel < 25,
      lowFuelPulseTick: this.lowFuelPulseTick,
      outOfFuel: this.outOfFuel,
      inHazardZone: this.surfaceMode ? null : this.currentHazardName,
      scanPulseActive: this.scanBoostTimer > 0,
      nearestBeacon: this.surfaceMode ? null : this.currentBeaconTelemetry,
      remainingSectorBeacons,
      totalSectorBeacons,
      nearestBuoyName,
      nearestBuoyDist: Number.isFinite(nearestBuoyDist) ? Math.round(nearestBuoyDist) : 9999,
      canRefuelAtBuoy: !this.surfaceMode && nearestBuoyDist < 68,
      hull: Math.round(this.hull),
      maxHull: this.maxHull,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      flightAssist: this.flightAssist,
      powerMode: this.powerMode,
      nearestPlanet,
      nearestPlanetDist: Math.round(nearestPlanetDist),
      nearestStation,
      nearestStationDist: Math.round(nearestStationDist),
      targetName,
      targetType,
      targetDistance,
      targetHealthPct,
      canLand: !this.surfaceMode && Boolean(nearestPlanet && nearestPlanetDist < nearestPlanet.radius + 78),
      canDock: !this.surfaceMode && Boolean(nearestStation && nearestStationDist < 78),
      controllerConnected: pad.connected,
      controllerName: pad.name,
      coordinates: this.getPlayerPosition(),
      inCombat: false,
      surfaceMode: this.surfaceMode,
      surfacePlanetId: this.surfacePlanet?.id || null,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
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

  private tick = () => {
    if (this.disposed) return;

    // Zero GPU/CPU burn when tab is hidden in the background
    if (this.tabHidden) {
      this.frameId = window.setTimeout(this.tick, 350);
      return;
    }

    const dt = Math.min(this.clock.getDelta(), 0.08);
    const pad = this.readGamepad();

    if (!this.paused) {
      if (this.surfaceMode) {
        this.updateSurfaceExploration(dt, pad);
      } else {
        this.updateSpaceFlight(dt, pad);
      }
      this.updateWorldSimulation(dt);
      this.emitTelemetry(pad);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else if (this.ecoMode) {
      // Cap around ~30fps in Eco mode to dramatically cut GPU/power draw
      this.frameId = window.setTimeout(() => {
        this.frameId = requestAnimationFrame(this.tick);
      }, 28);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.dispose();
  }
}
