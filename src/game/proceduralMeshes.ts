import * as THREE from 'three';
import type { HomeProperty, PlanetaryCitizen, PlanetData, ResourceId, ShipConfig, SpaceStation } from '../types/game';
import { FOOD_RESOURCE_IDS, RESOURCES } from './crafting';
import { createRng } from './universe';

export interface SurfaceNpcActor {
  id: string;
  name: string;
  role: PlanetaryCitizen['role'];
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  waypoints: THREE.Vector2[];
  waypointIndex: number;
  speed: number;
  pauseTimer: number;
  stridePhase: number;
}

// Deterministic surface elevation function shared by terrain mesh, props, and rover physics
export function getSurfaceHeight(x: number, z: number, seed: number, biome: PlanetData['biome']): number {
  const s1 = (seed % 997) * 0.013;
  const s2 = (seed % 541) * 0.021;
  const amp =
    biome === 'volcanic'
      ? 14
      : biome === 'cryo'
        ? 11
        : biome === 'megalith'
          ? 9
          : biome === 'oceanic'
            ? 6.5
            : biome === 'ringworld'
              ? 4.2
              : 10;

  const h1 = Math.sin(x * 0.022 + s1) * Math.cos(z * 0.022 + s2) * amp;
  const h2 = Math.sin(x * 0.058 - z * 0.044 + s2) * (amp * 0.36);
  const h3 = Math.cos(x * 0.13 + z * 0.11) * (amp * 0.12);

  // Flatten a natural landing pad clearing around origin (0, 0)
  const distSq = x * x + z * z;
  const flatFactor = THREE.MathUtils.smoothstep(Math.sqrt(distSq), 18, 52);

  const raw = (h1 + h2 + h3) * flatFactor;
  return biome === 'oceanic' ? Math.max(-1.8, raw) : raw;
}

// Procedural Planet Albedo Texture (SRGBColorSpace + max anisotropy)
function createPlanetTexture(planet: PlanetData, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(planet.name.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 17));

  ctx.fillStyle = planet.primaryColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Layered latitude bands and organic continents
  for (let i = 0; i < 42; i++) {
    const x = rng() * canvas.width;
    const y = rng() * canvas.height;
    const rx = 24 + rng() * 90;
    const ry = 14 + rng() * 48;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rx);
    grad.addColorStop(0, planet.secondaryColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.45 + rng() * 0.35;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Biome-specific surface details
  ctx.globalAlpha = 0.55;
  if (planet.biome === 'volcanic') {
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      let lx = rng() * canvas.width;
      let ly = rng() * canvas.height;
      ctx.moveTo(lx, ly);
      for (let s = 0; s < 5; s++) {
        lx += (rng() - 0.5) * 44;
        ly += (rng() - 0.5) * 32;
        ctx.lineTo(lx, ly);
      }
      ctx.stroke();
    }
  } else if (planet.biome === 'ringworld') {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    for (let y = 16; y < canvas.height; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
  } else if (planet.biome === 'cryo') {
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 30; i++) {
      const x = rng() * canvas.width;
      const y = rng() * canvas.height;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng() - 0.5) * 60, y + (rng() - 0.5) * 40);
      ctx.stroke();
    }
  } else {
    // Cloud wisps
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.22;
    for (let i = 0; i < 28; i++) {
      const x = rng() * canvas.width;
      const y = 20 + rng() * (canvas.height - 40);
      ctx.beginPath();
      ctx.ellipse(x, y, 30 + rng() * 75, 5 + rng() * 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// Procedural Planetary Ring Texture
function createRingTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.18, `${accentHex}55`);
  grad.addColorStop(0.35, 'rgba(226,232,240,0.65)');
  grad.addColorStop(0.48, 'rgba(0,0,0,0.08)');
  grad.addColorStop(0.68, `${accentHex}88`);
  grad.addColorStop(0.88, 'rgba(226,232,240,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildPlanetGroup(planet: PlanetData, maxAnisotropy: number): THREE.Group {
  const group = new THREE.Group();
  group.name = `planet_${planet.id}`;

  const albedo = createPlanetTexture(planet, maxAnisotropy);
  const surfaceMat = new THREE.MeshStandardMaterial({
    map: albedo,
    roughness: planet.biome === 'oceanic' || planet.biome === 'cryo' ? 0.35 : 0.78,
    metalness: planet.biome === 'ringworld' ? 0.65 : 0.08,
  });

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(planet.radius, 40, 32), surfaceMat);
  sphere.name = 'planetSurface';
  group.add(sphere);

  // Fresnel atmosphere halo
  const atmoColor = new THREE.Color(planet.atmosphereColor);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: atmoColor },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float rim = 1.0 - max(dot(vNormal, viewDir), 0.0);
        float glow = pow(rim, 3.0) * 0.95;
        gl_FragColor = vec4(uColor, glow);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(planet.radius * 1.11, 32, 24), atmoMat);
  group.add(atmo);

  if (planet.hasRings) {
    const ringGeo = new THREE.RingGeometry(planet.radius * 1.38, planet.radius * 2.32, 64);
    const pos = ringGeo.attributes.position;
    const uv = ringGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const r = Math.sqrt(vx * vx + vy * vy);
      const t = (r - planet.radius * 1.38) / (planet.radius * 0.94);
      uv.setXY(i, t, 0.5);
    }
    const ringMat = new THREE.MeshBasicMaterial({
      map: createRingTexture(planet.atmosphereColor),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2 + 0.28;
    ring.rotation.y = 0.22;
    group.add(ring);
  }

  // Subtle orbital beacon ring for navigation readability
  const beaconMat = new THREE.MeshBasicMaterial({
    color: planet.atmosphereColor,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beacon = new THREE.Mesh(
    new THREE.RingGeometry(planet.radius * 1.18, planet.radius * 1.21, 48),
    beaconMat,
  );
  beacon.rotation.x = Math.PI / 2;
  group.add(beacon);

  return group;
}

// Composite 8-12 Part Procedural Starship Mesh (Vanguard, Horizon, Bastion, Atlas)
export function buildShipMesh(config: ShipConfig, isSoftwareGl: boolean): {
  group: THREE.Group;
  thrusterFlames: THREE.Mesh[];
  shieldShell: THREE.Mesh;
} {
  const group = new THREE.Group();
  const thrusterFlames: THREE.Mesh[] = [];

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.hullColor),
    metalness: 0.78,
    roughness: 0.26,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.52,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.accentColor),
    metalness: 0.55,
    roughness: 0.3,
    emissive: new THREE.Color(config.accentColor),
    emissiveIntensity: 0.25,
  });

  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.15,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.65 : 0.92,
    ior: 1.54,
    clearcoat: 1.0,
  });

  const flameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(config.thrusterColor),
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 1. Primary sculpted hull fuselage (ExtrudeGeometry with bevel)
  const hullShape = new THREE.Shape();
  if (config.chassis === 'freighter') {
    hullShape.moveTo(0, 4.4);
    hullShape.lineTo(1.7, 2.8);
    hullShape.lineTo(2.1, -3.4);
    hullShape.lineTo(-2.1, -3.4);
    hullShape.lineTo(-1.7, 2.8);
  } else if (config.chassis === 'cruiser') {
    hullShape.moveTo(0, 5.4);
    hullShape.lineTo(1.4, 1.8);
    hullShape.lineTo(2.0, -3.8);
    hullShape.lineTo(-2.0, -3.8);
    hullShape.lineTo(-1.4, 1.8);
  } else if (config.chassis === 'explorer') {
    hullShape.moveTo(0, 5.0);
    hullShape.lineTo(1.25, 1.6);
    hullShape.lineTo(1.5, -3.2);
    hullShape.lineTo(-1.5, -3.2);
    hullShape.lineTo(-1.25, 1.6);
  } else {
    // Interceptor sleek delta
    hullShape.moveTo(0, 5.2);
    hullShape.lineTo(1.15, 0.8);
    hullShape.lineTo(1.35, -3.1);
    hullShape.lineTo(-1.35, -3.1);
    hullShape.lineTo(-1.15, 0.8);
  }
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: config.chassis === 'freighter' ? 1.5 : 0.85,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.22,
    bevelThickness: 0.22,
  });
  hullGeo.center();
  hullGeo.rotateX(Math.PI / 2);
  // Orient nose toward -Z (Three.js forward convention)
  hullGeo.rotateY(Math.PI);
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // 2. Cockpit canopy
  const canopyGeo = new THREE.SphereGeometry(0.9, 18, 12);
  canopyGeo.scale(0.88, 0.55, 1.9);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.58, -0.75);
  group.add(canopy);

  // 3. Dorsal spine ridge & trim
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 4.2), darkTrimMat);
  spine.position.set(0, 0.55, 0.95);
  group.add(spine);

  const accentStripe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 4.6), accentMat);
  accentStripe.position.set(0, 0.78, 0.5);
  group.add(accentStripe);

  // 4. Swept Wings / Sponsons
  const wingSpan =
    config.chassis === 'explorer' ? 6.2 : config.chassis === 'cruiser' ? 5.2 : config.chassis === 'freighter' ? 4.4 : 5.4;
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.9);
  wingShape.lineTo(wingSpan, -1.6);
  wingShape.lineTo(wingSpan - 0.55, -2.6);
  wingShape.lineTo(0, -1.8);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 1,
  });
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, hullMat);
  rightWing.position.set(0.85, 0.05, 0.8);
  rightWing.rotation.z = config.chassis === 'interceptor' ? -0.14 : -0.05;
  group.add(rightWing);

  const leftWing = new THREE.Mesh(wingGeo, hullMat);
  leftWing.scale.x = -1;
  leftWing.position.set(-0.85, 0.05, 0.8);
  leftWing.rotation.z = config.chassis === 'interceptor' ? 0.14 : 0.05;
  group.add(leftWing);

  // 5. Cargo pods (Freighter/Explorer) or Armored Sponsons (Cruiser)
  if (config.chassis === 'freighter') {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.2, 12), darkTrimMat);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(side * 2.35, -0.25, -0.5 + k * 2.4);
        group.add(pod);
      }
    }
  } else if (config.chassis === 'cruiser') {
    for (const side of [-1, 1]) {
      const sponson = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 4.6), darkTrimMat);
      sponson.position.set(side * 2.2, 0.05, 0.6);
      group.add(sponson);
    }
  }

  // 6. Wingtip Laser/Railgun Cannons
  const cannonOffsets = config.chassis === 'cruiser' ? [-2.7, -1.7, 1.7, 2.7] : [-2.6, 2.6];
  for (const cx of cannonOffsets) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.4, 8), darkTrimMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(cx, -0.08, -1.2);
    group.add(barrel);

    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.35, 8), accentMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(cx, -0.08, -2.45);
    group.add(muzzle);
  }

  // 7. Twin or Quad Engine Nacelles + Reactive Plasma Plumes
  const enginePositions =
    config.chassis === 'cruiser' || config.chassis === 'freighter'
      ? [-1.6, -0.65, 0.65, 1.6]
      : [-0.95, 0.95];

  for (const ex of enginePositions) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 2.2, 12), darkTrimMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(ex, 0.0, 2.8);
    group.add(nacelle);

    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.18, 12),
      new THREE.MeshBasicMaterial({ color: config.thrusterColor }),
    );
    core.rotation.x = Math.PI / 2;
    core.position.set(ex, 0.0, 3.88);
    group.add(core);

    const flameGeo = new THREE.ConeGeometry(0.34, 2.6, 10, 1, true);
    flameGeo.translate(0, -1.3, 0);
    flameGeo.rotateX(-Math.PI / 2);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, 0, 3.92);
    group.add(flame);
    thrusterFlames.push(flame);
  }

  // 8. Deflector Shield Shell (flashes when taking hits)
  const shieldMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(config.thrusterColor),
    transparent: true,
    opacity: 0.0,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldShell = new THREE.Mesh(new THREE.IcosahedronGeometry(5.8, 2), shieldMat);
  shieldShell.renderOrder = 5;
  group.add(shieldShell);

  return { group, thrusterFlames, shieldShell };
}

// Composite Modular Space Station Group
export function buildStationGroup(station: SpaceStation): THREE.Group {
  const group = new THREE.Group();
  group.name = `station_${station.id}`;

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.85,
    roughness: 0.28,
  });

  const hullDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.48,
  });

  const accentHex =
    station.factionId === 'aurelian'
      ? '#f59e0b'
      : station.factionId === 'vespera'
        ? '#06b6d4'
        : station.factionId === 'kestrel'
          ? '#10b981'
          : '#ef4444';

  const beaconMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(accentHex),
  });

  // Central core spire
  const core = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.8, 34, 16), hullDarkMat);
  group.add(core);

  const upperDeck = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 6.2, 6, 16), metalMat);
  upperDeck.position.y = 11;
  group.add(upperDeck);

  // Rotating Habitat / Docking Centrifuge Ring
  const ringPivot = new THREE.Group();
  ringPivot.name = 'stationRing';
  const mainRing = new THREE.Mesh(new THREE.TorusGeometry(19, 2.2, 12, 36), metalMat);
  mainRing.rotation.x = Math.PI / 2;
  ringPivot.add(mainRing);

  // Four structural spokes
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(36, 1.4, 1.4), hullDarkMat);
    spoke.rotation.y = (i * Math.PI) / 4;
    ringPivot.add(spoke);
  }
  group.add(ringPivot);

  // Module-driven visual additions
  if (station.modules.includes('docking_ring')) {
    const secondRing = new THREE.Mesh(new THREE.TorusGeometry(14.5, 1.4, 10, 32), hullDarkMat);
    secondRing.rotation.x = Math.PI / 2;
    secondRing.position.y = -8;
    group.add(secondRing);
  }

  if (station.modules.includes('ore_refinery')) {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 11, 10), metalMat);
      silo.position.set(Math.cos(a) * 8.5, -10, Math.sin(a) * 8.5);
      group.add(silo);
    }
  }

  if (station.modules.includes('trade_exchange')) {
    const holoRing = new THREE.Mesh(
      new THREE.TorusGeometry(23, 0.35, 8, 48),
      new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.7 }),
    );
    holoRing.rotation.x = Math.PI / 2;
    holoRing.position.y = 4;
    group.add(holoRing);
  }

  if (station.modules.includes('research_lab')) {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.2, clearcoat: 1 }),
    );
    dome.position.y = 17;
    group.add(dome);
  }

  if (station.modules.includes('warp_relay')) {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const pylon = new THREE.Mesh(new THREE.ConeGeometry(1.6, 16, 6), beaconMat);
      pylon.position.set(Math.cos(a) * 10, 22, Math.sin(a) * 10);
      group.add(pylon);
    }
  }

  // Solar Arrays
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    metalness: 0.9,
    roughness: 0.2,
  });
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(24, 0.25, 5.5), solarMat);
    panel.position.set(side * 16, 11, 0);
    group.add(panel);
  }

  // Docking beacon crown
  const topBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), beaconMat);
  topBeacon.position.y = 21;
  group.add(topBeacon);

  return group;
}

// Composite 8-part procedural 3D planetary AI character (bottom-center grounded pivot)
function buildCitizenNpcMesh(suitColorHex: string): {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
} {
  const group = new THREE.Group();
  const accentColor = new THREE.Color(suitColorHex);

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.68,
    metalness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.36,
    metalness: 0.45,
    emissive: accentColor,
    emissiveIntensity: 0.18,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.28,
    metalness: 0.78,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.9,
    emissive: accentColor,
    emissiveIntensity: 0.5,
  });

  // Grounded contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 16),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  // Articulated legs (pivoted at hip y = 1.05)
  const legGeo = new THREE.BoxGeometry(0.28, 0.95, 0.3);
  legGeo.translate(0, -0.475, 0);
  const bootGeo = new THREE.BoxGeometry(0.32, 0.2, 0.42);
  bootGeo.translate(0, -0.95, 0.06);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.22, 1.05, 0);
  leftLeg.add(new THREE.Mesh(legGeo, suitMat), new THREE.Mesh(bootGeo, metalMat));
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.22, 1.05, 0);
  rightLeg.add(new THREE.Mesh(legGeo, suitMat), new THREE.Mesh(bootGeo, metalMat));
  group.add(rightLeg);

  // Torso + chest trim + life-support backpack
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.95, 0.46), suitMat);
  torso.position.y = 1.55;
  group.add(torso);

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.5), trimMat);
  chestPlate.position.y = 1.72;
  group.add(chestPlate);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.32), metalMat);
  backpack.position.set(0, 1.62, -0.34);
  group.add(backpack);

  const beaconTip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8), trimMat);
  beaconTip.position.set(0.2, 2.15, -0.34);
  group.add(beaconTip);

  // Articulated arms (pivoted at shoulders y = 1.92)
  const armGeo = new THREE.BoxGeometry(0.22, 0.78, 0.24);
  armGeo.translate(0, -0.36, 0);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.52, 1.92, 0);
  leftArm.add(new THREE.Mesh(armGeo, trimMat));
  group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.52, 1.92, 0);
  rightArm.add(new THREE.Mesh(armGeo, trimMat));
  group.add(rightArm);

  // Helmet + glossy visor
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 12), suitMat);
  helmet.position.y = 2.34;
  group.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.22), visorMat);
  visor.position.set(0, 2.36, 0.26);
  group.add(visor);

  return { group, leftLeg, rightLeg, leftArm, rightArm };
}

// Composite 5-part planetary colony outpost pod (grounded at bottom-center)
function buildColonyOutpostPod(accentHex: string): THREE.Group {
  const pod = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.65 });
  const domeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.25 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.5,
  });

  const foundation = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.4, 1.1, 8), baseMat);
  foundation.position.y = 0.55;
  pod.add(foundation);

  const dome = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 5.1, 3.2, 8), domeMat);
  dome.position.y = 2.65;
  pod.add(dome);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 3.9, 1.1, 8), baseMat);
  cap.position.y = 4.75;
  pod.add(cap);

  const lightRing = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.16, 8, 24), glowMat);
  lightRing.rotation.x = Math.PI / 2;
  lightRing.position.y = 3.2;
  pod.add(lightRing);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 4.2, 8), baseMat);
  mast.position.set(0, 7.1, 0);
  pod.add(mast);

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), glowMat);
  beacon.position.set(0, 9.3, 0);
  pod.add(beacon);

  return pod;
}

// Composite 3D Player Living Pod + Expandable Fenced Homestead Yard with Growing Crops
export function buildHomePodAndYard(
  home: HomeProperty,
  heightAt: (x: number, z: number) => number,
): THREE.Group {
  const compound = new THREE.Group();
  compound.name = 'playerHomestead';

  const anchorX = 11;
  const anchorZ = -10;
  const baseY = heightAt(anchorX, anchorZ);
  compound.position.set(anchorX, baseY - 0.1, anchorZ);

  const hullMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.34, metalness: 0.25 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.68 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.5,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.48,
    roughness: 0.12,
    metalness: 0.85,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5132, roughness: 0.82, metalness: 0.08 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.95, metalness: 0.02 });

  // Grounded contact shadow under pod
  const podRadius = 3.2 + (home.podTier - 1) * 0.65;
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(podRadius * 1.45, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.06;
  compound.add(shadow);

  // 1. Living Pod Foundation & Primary Habitat Shell (scales with podTier 1-5)
  const foundation = new THREE.Mesh(
    new THREE.CylinderGeometry(podRadius + 0.55, podRadius + 0.95, 0.7, 8),
    trimMat,
  );
  foundation.position.y = 0.35;
  compound.add(foundation);

  const bodyHeight = 2.6 + (home.podTier - 1) * 0.45;
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(podRadius * 0.86, podRadius, bodyHeight, 10),
    hullMat,
  );
  body.position.y = 0.7 + bodyHeight / 2;
  compound.add(body);

  // Warm illuminated panoramic window facing spawn
  const viewport = new THREE.Mesh(new THREE.BoxGeometry(podRadius * 0.95, 0.95, 0.35), glassMat);
  viewport.position.set(0, 1.85, podRadius * 0.88);
  compound.add(viewport);

  // Airlock door frame
  const airlock = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 0.9), trimMat);
  airlock.position.set(-podRadius * 0.78, 1.45, podRadius * 0.52);
  airlock.rotation.y = -0.65;
  compound.add(airlock);

  const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 0.96), accentMat);
  doorGlow.position.set(-podRadius * 0.78, 2.52, podRadius * 0.52);
  doorGlow.rotation.y = -0.65;
  compound.add(doorGlow);

  // Roof dome cap
  const roof = new THREE.Mesh(
    new THREE.SphereGeometry(podRadius * 0.84, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    home.podTier >= 3 ? glassMat : trimMat,
  );
  roof.position.y = 0.7 + bodyHeight;
  compound.add(roof);

  // Tier 2+: Hydroponic Side Wing
  if (home.podTier >= 2) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.1, 2.8), hullMat);
    wing.position.set(podRadius + 1.3, 1.4, -0.4);
    compound.add(wing);
    const wingGlass = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.65, 2.4), glassMat);
    wingGlass.position.set(podRadius + 1.3, 2.65, -0.4);
    compound.add(wingGlass);
  }

  // Tier 4+: Opposite Manor Wing + Upper Spire
  if (home.podTier >= 4) {
    const wing2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.4, 3.2), hullMat);
    wing2.position.set(-(podRadius + 1.4), 1.55, -0.6);
    compound.add(wing2);
    const upperTower = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 2.2, 8), hullMat);
    upperTower.position.y = 0.7 + bodyHeight + 1.8;
    compound.add(upperTower);
  }

  // Tier 5: Sovereign Estate Beacon Crown
  if (home.podTier >= 5) {
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(podRadius * 1.05, 0.18, 8, 28), accentMat);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 0.7 + bodyHeight + 0.35;
    compound.add(crownRing);
  }

  // Optional Solar Array (cuts living utilities by 60%)
  if (home.hasSolarArray) {
    const solarMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.2, metalness: 0.88 });
    for (let s = 0; s < 2; s++) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.1, 6), trimMat);
      stand.position.set(-podRadius - 1.8, 1.05, 3.2 + s * 3.4);
      compound.add(stand);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 1.8), solarMat);
      panel.position.set(-podRadius - 1.8, 2.15, 3.2 + s * 3.4);
      panel.rotation.x = 0.36;
      compound.add(panel);
    }
  }

  // Optional Storage Silo (boosts yard harvest yield +50%)
  if (home.hasStorageSilo) {
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 5.2, 12), trimMat);
    silo.position.set(podRadius + 2.6, 2.6, 3.4);
    compound.add(silo);
    const siloCap = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.2, 12), accentMat);
    siloCap.position.set(podRadius + 2.6, 5.8, 3.4);
    compound.add(siloCap);
  }

  // 2. Expandable Fenced Yard Perimeter (grows with yardLevel 1-5)
  const yardW = 11 + (home.yardLevel - 1) * 3.4;
  const yardD = 9 + (home.yardLevel - 1) * 2.8;
  const yardCenterZ = podRadius + yardD / 2 + 2.2;

  const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.25, 6);
  const corners: Array<[number, number]> = [
    [-yardW / 2, yardCenterZ - yardD / 2],
    [yardW / 2, yardCenterZ - yardD / 2],
    [yardW / 2, yardCenterZ + yardD / 2],
    [-yardW / 2, yardCenterZ + yardD / 2],
  ];
  for (const [cx, cz] of corners) {
    const post = new THREE.Mesh(postGeo, trimMat);
    post.position.set(cx, 0.62, cz);
    compound.add(post);
  }
  const railH = new THREE.Mesh(new THREE.BoxGeometry(yardW, 0.1, 0.1), woodMat);
  const backRail = railH.clone();
  backRail.position.set(0, 0.92, yardCenterZ + yardD / 2);
  compound.add(backRail);
  const sideRailGeo = new THREE.BoxGeometry(0.1, 0.1, yardD);
  const leftRail = new THREE.Mesh(sideRailGeo, woodMat);
  leftRail.position.set(-yardW / 2, 0.92, yardCenterZ);
  compound.add(leftRail);
  const rightRail = new THREE.Mesh(sideRailGeo, woodMat);
  rightRail.position.set(yardW / 2, 0.92, yardCenterZ);
  compound.add(rightRail);

  // 3. Raised Crop Beds inside the Yard showing real planted crops & growth progress
  const plotCount = Math.max(2, home.cropPlots.length);
  const cols = Math.min(5, Math.ceil(plotCount / 2));
  const bedW = Math.min(3.2, (yardW - 2.2) / cols - 0.5);
  const bedD = 2.4;

  home.cropPlots.forEach((plot, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const x = -((cols - 1) * (bedW + 0.65)) / 2 + col * (bedW + 0.65);
    const z = yardCenterZ - yardD / 2 + 2.1 + row * (bedD + 1.15);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.36, bedD), woodMat);
    frame.position.set(x, 0.18, z);
    compound.add(frame);

    const soil = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.2, 0.2, bedD - 0.2), soilMat);
    soil.position.set(x, 0.32, z);
    compound.add(soil);

    if (plot.cropId) {
      const cropColor = new THREE.Color(RESOURCES[plot.cropId]?.color || '#22c55e');
      const growthScale = 0.25 + (Math.min(100, Math.max(0, plot.progress)) / 100) * 0.95;
      const cropMat = new THREE.MeshStandardMaterial({
        color: cropColor,
        roughness: 0.62,
        metalness: 0.08,
        emissive: plot.progress >= 100 ? cropColor : new THREE.Color(0x000000),
        emissiveIntensity: plot.progress >= 100 ? 0.35 : 0,
      });
      for (let r = -1; r <= 1; r++) {
        const stalk = new THREE.Mesh(
          new THREE.ConeGeometry(0.32 * growthScale, 1.05 * growthScale, 6),
          cropMat,
        );
        stalk.position.set(x + r * (bedW * 0.26), 0.42 + 0.52 * growthScale, z);
        compound.add(stalk);
      }
    }
  });

  return compound;
}

// Build 3D Procedural Planetary Surface Environment for landed exploration
export function buildSurfaceEnvironment(
  planet: PlanetData,
  shipConfig: ShipConfig,
  isSoftwareGl: boolean,
  citizens: PlanetaryCitizen[] = [],
  homeProperty?: HomeProperty,
): {
  root: THREE.Group;
  harvestNodes: Array<{
    id: string;
    mesh: THREE.Object3D;
    position: THREE.Vector3;
    harvested: boolean;
    resourceId: ResourceId;
  }>;
  npcs: SurfaceNpcActor[];
  homesteadRoot: THREE.Group | null;
  seed: number;
} {
  const root = new THREE.Group();
  const seed = planet.name.split('').reduce((a, c) => a * 37 + c.charCodeAt(0), 113);
  const rng = createRng(seed);

  // 1. Displaced Planetary Terrain (extends far beyond play perimeter into horizon fog)
  const size = 680;
  const segs = 96;
  const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c1 = new THREE.Color(planet.primaryColor);
  const c2 = new THREE.Color(planet.secondaryColor);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getSurfaceHeight(x, z, seed, planet.biome);
    pos.setY(i, y);

    const t = THREE.MathUtils.clamp((y + 10) / 22, 0, 1);
    tmpColor.copy(c1).lerp(c2, t);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: planet.biome === 'cryo' ? 0.35 : 0.85,
    metalness: planet.biome === 'ringworld' ? 0.55 : 0.08,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  root.add(terrain);

  // Optional oceanic / lava plane for oceanic or volcanic worlds
  if (planet.biome === 'oceanic' || planet.biome === 'volcanic') {
    const liquidMat = new THREE.MeshPhysicalMaterial({
      color: planet.biome === 'oceanic' ? 0x0ea5e9 : 0xea580c,
      emissive: planet.biome === 'volcanic' ? 0x9a3412 : 0x000000,
      emissiveIntensity: planet.biome === 'volcanic' ? 0.7 : 0,
      roughness: 0.15,
      metalness: 0.2,
      transparent: planet.biome === 'oceanic',
      opacity: planet.biome === 'oceanic' ? 0.82 : 1,
    });
    const liquid = new THREE.Mesh(new THREE.PlaneGeometry(size, size), liquidMat);
    liquid.rotation.x = -Math.PI / 2;
    liquid.position.y = planet.biome === 'oceanic' ? -1.4 : -5.5;
    root.add(liquid);
  }

  // 2. Instanced Alien Spires / Flora / Megaliths (grounded flush at getSurfaceHeight)
  const propCount = 130;
  const propGeo =
    planet.biome === 'verdant' || planet.biome === 'bioluminescent'
      ? new THREE.ConeGeometry(2.6, 13, 7)
      : planet.biome === 'megalith' || planet.biome === 'ringworld'
        ? new THREE.BoxGeometry(3.2, 16, 3.2)
        : new THREE.ConeGeometry(2.1, 11, 5);
  // Pivot at bottom-center so instances rest flush on terrain
  propGeo.translate(0, propGeo.parameters.height / 2, 0);

  const propMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: planet.biome === 'cryo' ? 0.25 : 0.7,
    metalness: planet.biome === 'ringworld' ? 0.72 : 0.15,
    emissive:
      planet.biome === 'bioluminescent' ? new THREE.Color(planet.atmosphereColor) : new THREE.Color(0x000000),
    emissiveIntensity: planet.biome === 'bioluminescent' ? 0.35 : 0,
  });

  const propMesh = new THREE.InstancedMesh(propGeo, propMat, propCount);
  const dummy = new THREE.Object3D();
  const basePropColor = new THREE.Color(planet.secondaryColor);
  const instColor = new THREE.Color();

  for (let i = 0; i < propCount; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 34 + rng() * 230;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;
    const py = getSurfaceHeight(px, pz, seed, planet.biome);

    const scale = 0.7 + rng() * 1.4;
    dummy.position.set(px, py - 0.35, pz);
    dummy.rotation.set((rng() - 0.5) * 0.18, rng() * Math.PI * 2, (rng() - 0.5) * 0.18);
    dummy.scale.set(scale * (0.85 + rng() * 0.3), scale, scale * (0.85 + rng() * 0.3));
    dummy.updateMatrix();
    propMesh.setMatrixAt(i, dummy.matrix);

    instColor.copy(basePropColor).offsetHSL((rng() - 0.5) * 0.08, 0, (rng() - 0.5) * 0.14);
    propMesh.setColorAt(i, instColor);
  }
  propMesh.instanceMatrix.needsUpdate = true;
  if (propMesh.instanceColor) propMesh.instanceColor.needsUpdate = true;
  propMesh.computeBoundingSphere();
  root.add(propMesh);

  // 3. Landed Player Starship parked on the landing clearing with contact shadow
  const landedShip = buildShipMesh(shipConfig, isSoftwareGl).group;
  landedShip.position.set(-14, getSurfaceHeight(-14, -12, seed, planet.biome) + 1.85, -12);
  landedShip.rotation.y = 0.65;
  root.add(landedShip);

  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(new THREE.CircleGeometry(7.2, 24), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(-14, getSurfaceHeight(-14, -12, seed, planet.biome) + 0.06, -12);
  root.add(shadowPlane);

  // 4. Giant gas giant / moon hanging in the alien sky
  const skyMoon = new THREE.Mesh(
    new THREE.SphereGeometry(42, 28, 20),
    new THREE.MeshStandardMaterial({
      color: planet.atmosphereColor,
      roughness: 0.75,
      emissive: new THREE.Color(planet.atmosphereColor),
      emissiveIntensity: 0.16,
    }),
  );
  skyMoon.position.set(160, 145, -240);
  root.add(skyMoon);

  // 5. Harvestable Planetary Food Plants & Mineral Crystal Outcrops
  const harvestNodes: Array<{
    id: string;
    mesh: THREE.Object3D;
    position: THREE.Vector3;
    harvested: boolean;
    resourceId: ResourceId;
  }> = [];

  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + rng() * 0.35;
    // Place first few nodes close to spawn/homestead so a 0-CR starter can forage immediately
    const d = i < 5 ? 16 + rng() * 20 : 32 + rng() * 105;
    const nx = Math.cos(a) * d;
    const nz = Math.sin(a) * d;
    const ny = getSurfaceHeight(nx, nz, seed, planet.biome);
    const resourceId = planet.resources[i % planet.resources.length] || 'ferrite';
    const isFood = FOOD_RESOURCE_IDS.includes(resourceId);
    const nodeColor = new THREE.Color(RESOURCES[resourceId]?.color || planet.atmosphereColor);

    const cluster = new THREE.Group();
    if (isFood) {
      // Lush harvestable food flora / grain cluster
      const leafMat = new THREE.MeshStandardMaterial({
        color: nodeColor,
        emissive: nodeColor,
        emissiveIntensity: 0.22,
        roughness: 0.55,
        metalness: 0.08,
      });
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.85, metalness: 0.05 });
      for (let c = 0; c < 4; c++) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.4 + c * 0.25, 6), stemMat);
        stem.position.set((c - 1.5) * 0.55, 0.75, (c % 2) * 0.45);
        cluster.add(stem);
        const fruit = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52, 0), leafMat);
        fruit.position.set((c - 1.5) * 0.55, 1.55 + c * 0.22, (c % 2) * 0.45);
        cluster.add(fruit);
      }
    } else {
      // Mineral & precious-metal ore vein outcrop
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: nodeColor,
        emissive: nodeColor,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.55,
        clearcoat: 0.9,
      });
      for (let c = 0; c < 3; c++) {
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(1.0 + c * 0.24, 0), crystalMat);
        shard.scale.set(0.7, 2.0, 0.7);
        shard.position.set((c - 1) * 0.85, 1.25, (c % 2) * 0.55);
        shard.rotation.z = (c - 1) * 0.25;
        cluster.add(shard);
      }
    }
    cluster.position.set(nx, ny, nz);
    root.add(cluster);
    harvestNodes.push({
      id: `node_${i}`,
      mesh: cluster,
      position: new THREE.Vector3(nx, ny, nz),
      harvested: false,
      resourceId,
    });
  }

  // 5b. Player's 3D Living Pod & Expandable Homestead Yard (if on their Home Planet and not sold)
  let homesteadRoot: THREE.Group | null = null;
  if (homeProperty && !homeProperty.sold && homeProperty.planetId === planet.id) {
    homesteadRoot = buildHomePodAndYard(homeProperty, (x, z) =>
      getSurfaceHeight(x, z, seed, planet.biome),
    );
    root.add(homesteadRoot);
  }

  // 6. Planetary Trade & Colony Outpost Pods (near landing zone so citizens have lively hubs)
  const hubCoords: Array<[number, number]> = [
    [22, -16],
    [-26, 22],
    [34, 26],
  ];
  for (const [hx, hz] of hubCoords) {
    const pod = buildColonyOutpostPod(planet.atmosphereColor);
    const hy = getSurfaceHeight(hx, hz, seed, planet.biome);
    pod.position.set(hx, hy - 0.15, hz);
    root.add(pod);
  }

  // 7. Animated 3D Planetary AI Citizens patrolling between outpost pads & mineral veins
  const npcs: SurfaceNpcActor[] = [];
  const npcList = citizens.length > 0 ? citizens.slice(0, 10) : [];
  for (let i = 0; i < npcList.length; i++) {
    const c = npcList[i];
    const rig = buildCitizenNpcMesh(c.suitColor);
    const startAngle = (i / Math.max(1, npcList.length)) * Math.PI * 2 + rng() * 0.5;
    const startRadius = 14 + rng() * 24;
    const sx = Math.cos(startAngle) * startRadius;
    const sz = Math.sin(startAngle) * startRadius;
    const sy = getSurfaceHeight(sx, sz, seed, planet.biome);
    rig.group.position.set(sx, sy, sz);
    root.add(rig.group);

    // Build patrol loop touching outpost hubs and nearby harvest veins
    const waypoints: THREE.Vector2[] = [
      new THREE.Vector2(sx, sz),
      new THREE.Vector2(hubCoords[i % hubCoords.length][0] + (rng() - 0.5) * 9, hubCoords[i % hubCoords.length][1] + (rng() - 0.5) * 9),
      new THREE.Vector2(hubCoords[(i + 1) % hubCoords.length][0] + (rng() - 0.5) * 10, hubCoords[(i + 1) % hubCoords.length][1] + (rng() - 0.5) * 10),
    ];
    if (harvestNodes.length > 0) {
      const node = harvestNodes[i % harvestNodes.length];
      waypoints.push(new THREE.Vector2(node.position.x + 3.5, node.position.z - 3.5));
    }

    npcs.push({
      id: c.id,
      name: c.name,
      role: c.role,
      group: rig.group,
      leftLeg: rig.leftLeg,
      rightLeg: rig.rightLeg,
      leftArm: rig.leftArm,
      rightArm: rig.rightArm,
      waypoints,
      waypointIndex: 1,
      speed: 3.4 + rng() * 1.9,
      pauseTimer: rng() * 1.5,
      stridePhase: rng() * Math.PI * 2,
    });
  }

  return { root, harvestNodes, npcs, homesteadRoot, seed };
}
