import type {
  AnomalyBeacon,
  AnomalyBeaconKind,
  AnomalyRewardType,
  ExpeditionLogbook,
  HazardZone,
  HazardZoneKind,
  RefuelBuoy,
  StarSystem,
} from '../types/game';
import { createRng } from './universe';

const LOGBOOK_STORAGE_KEY = 'astralis_expedition_logbook_v1';

function hashSeedKey(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

const BEACON_TITLES: Record<AnomalyBeaconKind, string[]> = {
  derelict_relay: [
    'Derelict Relay',
    'Drift Comms Buoy',
    'Shattered Transponder',
    'Ghost Beacon',
  ],
  gravity_echo: [
    'Gravity Echo',
    'Tidal Singularity Node',
    'Phase-Shift Anchor',
    'Lagrangian Pulse',
  ],
  dead_star_ping: [
    'Dead-Star Ping',
    'Remnant Pulsar Echo',
    'Ash-Core Telemetry',
    'Cinder Magnetar Ping',
  ],
};

const HAZARD_TITLES: Record<HazardZoneKind, string[]> = {
  nebula_drift: [
    'Ionized Nebula Drift',
    'Amber Dust Veil',
    'Cobalt Plasma Cloud',
    'Solar Wake Fog',
  ],
  asteroid_density: [
    'Shattered Rock Pocket',
    'Dense Debris Shoal',
    'Gravel Ring Cluster',
    'Iron Fragment Field',
  ],
};

const BUOY_CALLSIGNS = [
  'Refuel Buoy Alpha',
  'Transit Fuel Pod',
  'Orbital Tanker Node',
  'Waypoint Siphon',
];

const LOG_SUBJECTS: Record<AnomalyBeaconKind, string[]> = {
  derelict_relay: [
    'Recovered a looping black-box transmission from an uncharted surveyor',
    'Decoded a centuries-old cargo manifest pulsing through cracked solar vanes',
    'Captured a faint distress harmonic left behind by a lost freighter convoy',
    'Intercepted an automated nav-probe still logging forgotten jump corridors',
  ],
  gravity_echo: [
    'Measured a clean gravitational ripple bending starlight across the drift',
    'Logged a standing orbital resonance humming beneath the sector ecliptic',
    'Triangulated a ghost mass signature echoing off the inner asteroid belt',
    'Recorded a micro-lensing shear that briefly doubled the local starfield',
  ],
  dead_star_ping: [
    'Isolated a rhythmic neutron tick bouncing from a collapsed dwarf remnant',
    'Sampled cold synchrotron whispers lingering at the edge of the hazard belt',
    'Pinned a crisp pulsar beat outliving the dead sun that forged this sector',
    'Archived a crystalline radio spike echoing across the dark outer rim',
  ],
};

const LOG_CLOSERS = [
  'heading holds steady and tanks still smell of ozone.',
  'nav charts updated before the static swallowed the carrier wave.',
  'marked the bearing in amber ink for whoever flies this seed next.',
  'hull sensors cooled cleanly as the signal faded into deep space.',
  'worth the fuel burn just to hear the void answer back.',
  'telemetry locked cleanly into the ship archive.',
];

export interface SectorAnomalies {
  hazards: HazardZone[];
  beacons: AnomalyBeacon[];
  buoys: RefuelBuoy[];
}

export function sanitizeSeedCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  return cleaned || 'ORION-4096';
}

export function getSeedFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const seed = params.get('seed');
    if (!seed || !seed.trim()) return null;
    return sanitizeSeedCode(seed);
  } catch {
    return null;
  }
}

export function setSeedInUrl(seed: string) {
  if (typeof window === 'undefined') return;
  try {
    const clean = sanitizeSeedCode(seed);
    const url = new URL(window.location.href);
    url.searchParams.set('seed', clean);
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore history errors in sandboxed iframes
  }
}

export function buildShareableSeedUrl(seed: string): string {
  const clean = sanitizeSeedCode(seed);
  if (typeof window === 'undefined') return `?seed=${clean}`;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('seed', clean);
    return url.toString();
  } catch {
    return `?seed=${clean}`;
  }
}

export function generateSectorAnomalies(
  system: StarSystem,
  universeSeed: string,
): SectorAnomalies {
  const rng = createRng(hashSeedKey(`${sanitizeSeedCode(universeSeed)}::${system.id}::anomalies_v1`));

  // 1-2 deterministic hazard zones per sector (nebula drift or dense asteroid pocket)
  const hazardCount = rng() > 0.42 ? 2 : 1;
  const hazards: HazardZone[] = [];
  const baseHazardAngle = rng() * Math.PI * 2;
  const nebulaColors = ['#f59e0b', '#38bdf8', '#c084fc', '#fb7185'];

  for (let h = 0; h < hazardCount; h++) {
    const kind: HazardZoneKind = h % 2 === 0 ? (rng() > 0.45 ? 'nebula_drift' : 'asteroid_density') : 'asteroid_density';
    const angle = baseHazardAngle + h * (Math.PI * 0.92 + rng() * 0.45);
    const dist = 420 + rng() * 440;
    const y = (rng() - 0.5) * 60;
    const radius = 92 + rng() * 38;
    const names = HAZARD_TITLES[kind];
    const title = names[Math.floor(rng() * names.length)];

    hazards.push({
      id: `${system.id}-hz-${h}`,
      systemId: system.id,
      name: `${system.name.split(' ')[0]} ${title}`,
      kind,
      position: [
        Number((Math.cos(angle) * dist).toFixed(1)),
        Number(y.toFixed(1)),
        Number((Math.sin(angle) * dist).toFixed(1)),
      ],
      radius: Number(radius.toFixed(1)),
      color: kind === 'nebula_drift' ? nebulaColors[Math.floor(rng() * nebulaColors.length)] : '#94a3b8',
    });
  }

  // 2-3 deterministic anomaly beacons per sector (at least 1 standard + 1 high-yield inside a hazard zone)
  const beaconCount = rng() > 0.35 ? 3 : 2;
  const kinds: AnomalyBeaconKind[] = ['derelict_relay', 'gravity_echo', 'dead_star_ping'];
  const rewards: AnomalyRewardType[] = ['fuel_cache', 'data_shard', 'captains_log'];
  const beacons: AnomalyBeacon[] = [];

  for (let b = 0; b < beaconCount; b++) {
    const kind = kinds[(b + Math.floor(rng() * kinds.length)) % kinds.length];
    const titles = BEACON_TITLES[kind];
    const baseTitle = titles[Math.floor(rng() * titles.length)];
    const tag = `${String.fromCharCode(65 + b)}-${Math.floor(10 + rng() * 89)}`;

    // Place the final beacon (and occasionally the second) deeper inside a hazard zone for risk-reward
    const inHazard = b === beaconCount - 1 || (beaconCount === 3 && b === 1 && hazards.length > 1);
    const hazard = inHazard ? hazards[b % hazards.length] : null;

    let bx = 0;
    let by = 0;
    let bz = 0;

    if (hazard) {
      const offsetA = rng() * Math.PI * 2;
      const offsetR = hazard.radius * (0.28 + rng() * 0.36);
      bx = hazard.position[0] + Math.cos(offsetA) * offsetR;
      by = hazard.position[1] + (rng() - 0.5) * 20;
      bz = hazard.position[2] + Math.sin(offsetA) * offsetR;
    } else {
      // Keep first beacon reasonably close to spawn vector (0, 26, 265) so players catch its signal quickly
      const angle = b === 0 ? Math.PI * 0.48 + (rng() - 0.5) * 0.9 : rng() * Math.PI * 2;
      const dist = b === 0 ? 270 + rng() * 180 : 380 + rng() * 460;
      bx = Math.cos(angle) * dist;
      by = (rng() - 0.5) * 56;
      bz = Math.sin(angle) * dist;
    }

    // Ensure each sector has varied rewards: guarantee at least one fuel cache or data shard & log
    const rewardType = rewards[(b + Math.floor(rng() * 3)) % rewards.length];
    const highYield = Boolean(hazard);
    const fuelAmount = rewardType === 'fuel_cache' ? (highYield ? 52 : 36) : highYield ? 18 : 10;
    const shardScore = rewardType === 'data_shard' ? (highYield ? 450 : 250) : highYield ? 220 : 120;
    const creditBonus = highYield ? Math.round(4200 + rng() * 3800) : Math.round(1400 + rng() * 1800);

    const subjectPool = LOG_SUBJECTS[kind];
    const subject = subjectPool[Math.floor(rng() * subjectPool.length)];
    const closer = LOG_CLOSERS[Math.floor(rng() * LOG_CLOSERS.length)];
    const locationClause = hazard ? `deep inside ${hazard.name}` : `in ${system.name}`;
    const logEntry = `${subject} ${locationClause}; ${closer}`;
    const landmarkName = hazard ? hazard.name : `${baseTitle} ${tag}`;

    beacons.push({
      id: `${system.id}-bcn-${b}`,
      systemId: system.id,
      name: `${baseTitle} ${tag}`,
      kind,
      position: [Number(bx.toFixed(1)), Number(by.toFixed(1)), Number(bz.toFixed(1))],
      highYield,
      hazardZoneId: hazard?.id || null,
      hazardZoneName: hazard?.name || null,
      rewardType,
      fuelAmount,
      shardScore,
      creditBonus,
      logEntry,
      landmarkName,
    });
  }

  // 1-2 deterministic Refuel Buoys placed outside hazards along safer transit lanes
  const buoyCount = rng() > 0.45 ? 2 : 1;
  const buoys: RefuelBuoy[] = [];
  for (let i = 0; i < buoyCount; i++) {
    const angle = baseHazardAngle + Math.PI + (i === 0 ? -0.45 : 0.65) + (rng() - 0.5) * 0.35;
    const dist = 240 + i * 240 + rng() * 90;
    const y = (rng() - 0.5) * 28;
    const label = BUOY_CALLSIGNS[(i + Math.floor(rng() * BUOY_CALLSIGNS.length)) % BUOY_CALLSIGNS.length];
    buoys.push({
      id: `${system.id}-buoy-${i}`,
      systemId: system.id,
      name: `${system.name.split(' ')[0]} ${label}`,
      position: [
        Number((Math.cos(angle) * dist).toFixed(1)),
        Number(y.toFixed(1)),
        Number((Math.sin(angle) * dist).toFixed(1)),
      ],
    });
  }

  return { hazards, beacons, buoys };
}

export function createFreshLogbook(seed: string, initialSystemId = 'sys-0'): ExpeditionLogbook {
  return {
    seed: sanitizeSeedCode(seed),
    runEnded: false,
    endReason: null,
    sectorsVisited: [initialSystemId],
    sectorsCleared: [],
    resolvedBeaconIds: [],
    beaconsResolved: 0,
    dataShards: 0,
    discoveryScore: 0,
    distanceKm: 0,
    fuelConsumed: 0,
    landmarksDiscovered: [],
    captainsLogs: [],
    startedAt: Date.now(),
  };
}

export function loadExpeditionLogbook(seed: string, initialSystemId = 'sys-0'): ExpeditionLogbook {
  const cleanSeed = sanitizeSeedCode(seed);
  try {
    const raw = localStorage.getItem(LOGBOOK_STORAGE_KEY);
    if (!raw) return createFreshLogbook(cleanSeed, initialSystemId);
    const parsed = JSON.parse(raw) as Partial<ExpeditionLogbook>;
    if (!parsed || sanitizeSeedCode(parsed.seed || '') !== cleanSeed) {
      return createFreshLogbook(cleanSeed, initialSystemId);
    }
    return {
      ...createFreshLogbook(cleanSeed, initialSystemId),
      ...parsed,
      seed: cleanSeed,
      sectorsVisited: Array.isArray(parsed.sectorsVisited) ? parsed.sectorsVisited : [initialSystemId],
      sectorsCleared: Array.isArray(parsed.sectorsCleared) ? parsed.sectorsCleared : [],
      resolvedBeaconIds: Array.isArray(parsed.resolvedBeaconIds) ? parsed.resolvedBeaconIds : [],
      landmarksDiscovered: Array.isArray(parsed.landmarksDiscovered) ? parsed.landmarksDiscovered : [],
      captainsLogs: Array.isArray(parsed.captainsLogs) ? parsed.captainsLogs : [],
    };
  } catch {
    return createFreshLogbook(cleanSeed, initialSystemId);
  }
}

export function saveExpeditionLogbook(logbook: ExpeditionLogbook) {
  try {
    localStorage.setItem(LOGBOOK_STORAGE_KEY, JSON.stringify(logbook));
  } catch {
    // ignore quota errors
  }
}

export function computeFuelEfficiencyPct(logbook: ExpeditionLogbook): number {
  // Baseline expectation: ~100 fuel yields ~14 km of mixed exploration & scans; scale 0-100% cleanly
  if (logbook.fuelConsumed <= 0.5) return 100;
  const kmPer100Fuel = (logbook.distanceKm / Math.max(0.5, logbook.fuelConsumed)) * 100;
  const beaconBonus = logbook.beaconsResolved * 4;
  return Math.max(12, Math.min(100, Math.round((kmPer100Fuel / 12.5) * 72 + beaconBonus)));
}
