import type {
  FactionId,
  PlanetBiome,
  PlanetData,
  ResourceId,
  SpaceStation,
  StarSystem,
} from '../types/game';
import { GALAXY_TARGET_GDP, PLANET_MIN_PRICE, RESOURCES, STATION_BASE_PRICE } from './crafting';

// Seeded deterministic PRNG (cyrb128 + mulberry32)
function hashString(str: string): number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return (h >>> 0) || 1;
}

export function createRng(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateRandomUniverseSeed(): string {
  const prefixes = ['ORION', 'VEGA', 'LYRA', 'DRACO', 'CYGNUS', 'HELIOS', 'AETHER', 'NOVA', 'ZENITH', 'SOLARIS'];
  const p = prefixes[Math.floor(Math.random() * prefixes.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${p}-${num}`;
}

const SYSTEM_PREFIXES = [
  'Aethel', 'Vesper', 'Kestrel', 'Calydon', 'Sycorax', 'Thalassa',
  'Ophiuchus', 'Eridani', 'Altair', 'Nereid', 'Caelum', 'Hyperion',
  'Mizar', 'Zuben', 'Arcturus', 'Sargas', 'Alcor', 'Deneb',
  'Rigel', 'Antares', 'Procyon', 'Canopus', 'Pollux', 'Bellatrix',
];

const SYSTEM_SUFFIXES = [
  'Prime', 'Reach', 'Drift', 'Expanse', 'Gate', 'Cluster',
  'Deep', 'Verge', 'Haven', 'Crown', 'Rift', 'Spire',
];

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

const STAR_TYPES = [
  { label: 'G-Class Golden Star', color: '#fde68a', radius: 52 },
  { label: 'B-Class Blue Giant', color: '#7dd3fc', radius: 64 },
  { label: 'M-Class Crimson Dwarf', color: '#fb7185', radius: 44 },
  { label: 'K-Class Amber Star', color: '#fbbf24', radius: 48 },
  { label: 'A-Class Ivory Star', color: '#e0f2fe', radius: 56 },
  { label: 'O-Class Violet Pulsar', color: '#c4b5fd', radius: 46 },
];

interface BiomeTemplate {
  biome: PlanetBiome;
  label: string;
  primary: string;
  secondary: string;
  atmosphere: string;
  tempRange: [number, number];
  resources: ResourceId[];
  metalBias: { silver: number; gold: number; platinum: number };
  valueMult: number;
  desc: string;
}

const BIOME_TEMPLATES: BiomeTemplate[] = [
  {
    biome: 'verdant',
    label: 'Verdant Exoplanet',
    primary: '#1f7a5c',
    secondary: '#3d9970',
    atmosphere: '#38bdf8',
    tempRange: [14, 28],
    resources: ['solar_grain', 'hydro_greens', 'copper_ore', 'ferrite', 'silver'],
    metalBias: { silver: 55, gold: 35, platinum: 12 },
    valueMult: 1.35,
    desc: 'Fertile sunlit valleys ideal for home farming, copper mining, and growing trade settlements.',
  },
  {
    biome: 'volcanic',
    label: 'Volcanic Obsidian',
    primary: '#2c1e24',
    secondary: '#d9532f',
    atmosphere: '#fb923c',
    tempRange: [110, 340],
    resources: ['cobalt_vein', 'plasma_isotope', 'rare_earths', 'gold', 'platinum'],
    metalBias: { silver: 40, gold: 78, platinum: 45 },
    valueMult: 1.75,
    desc: 'Magma fissures rich with cobalt veins, rare earths, gold, and deep platinum seams.',
  },
  {
    biome: 'cryo',
    label: 'Cryo-Crystalline',
    primary: '#a5d8ff',
    secondary: '#4dabf7',
    atmosphere: '#bae6fd',
    tempRange: [-180, -45],
    resources: ['frost_berries', 'cryo_silica', 'quartz_crystal', 'silver', 'platinum'],
    metalBias: { silver: 65, gold: 22, platinum: 58 },
    valueMult: 1.3,
    desc: 'Glacial valleys yielding frost berries, industrial quartz, silver, and pure platinum.',
  },
  {
    biome: 'bioluminescent',
    label: 'Bioluminescent Fungal',
    primary: '#1e3a5f',
    secondary: '#2dd4bf',
    atmosphere: '#22d3ee',
    tempRange: [8, 26],
    resources: ['spiced_fungi', 'xeno_spores', 'hydro_greens', 'aetherium', 'silver'],
    metalBias: { silver: 60, gold: 30, platinum: 18 },
    valueMult: 1.38,
    desc: 'Twilight fungal groves rich in gourmet umami fungi, xenobiotic spores, and silver.',
  },
  {
    biome: 'megalith',
    label: 'Desert Megalith',
    primary: '#c28550',
    secondary: '#7c4a27',
    atmosphere: '#fcd34d',
    tempRange: [32, 78],
    resources: ['lithium_salts', 'copper_ore', 'quartz_crystal', 'ferrite', 'gold'],
    metalBias: { silver: 48, gold: 82, platinum: 28 },
    valueMult: 1.5,
    desc: 'Sandstone basins packed with lithium salt flats, copper veins, quartz, and gold.',
  },
  {
    biome: 'ringworld',
    label: 'Shattered Ringworld',
    primary: '#334155',
    secondary: '#64748b',
    atmosphere: '#818cf8',
    tempRange: [-60, 18],
    resources: ['rare_earths', 'void_carbon', 'cobalt_vein', 'platinum', 'gold'],
    metalBias: { silver: 52, gold: 55, platinum: 88 },
    valueMult: 2.1,
    desc: 'Ancient megastructure arcs densely laced with rare earths, platinum, and void carbon.',
  },
  {
    biome: 'amber_marsh',
    label: 'Amber Geothermal',
    primary: '#785124',
    secondary: '#d97706',
    atmosphere: '#f59e0b',
    tempRange: [28, 65],
    resources: ['solar_grain', 'lithium_salts', 'plasma_isotope', 'silver', 'gold'],
    metalBias: { silver: 68, gold: 58, platinum: 22 },
    valueMult: 1.2,
    desc: 'Warm mineral springs supporting geothermal grain terraces and lithium extraction.',
  },
  {
    biome: 'oceanic',
    label: 'Oceanic Archipelago',
    primary: '#0f4c75',
    secondary: '#3282b8',
    atmosphere: '#38bdf8',
    tempRange: [15, 29],
    resources: ['reef_protein', 'hydro_greens', 'quartz_crystal', 'silver', 'cryo_silica'],
    metalBias: { silver: 72, gold: 28, platinum: 36 },
    valueMult: 1.28,
    desc: 'Sapphire ocean atolls supporting rich aqua-protein fisheries and seabed mining.',
  },
];

const FACTION_IDS: FactionId[] = ['aurelian', 'vespera', 'kestrel', 'obsidian'];
const ECONOMIES: StarSystem['economyType'][] = ['mining', 'science', 'trade', 'frontier', 'black_market'];

export function generateGalaxy(universeSeed: string): StarSystem[] {
  const rootSeed = hashString(universeSeed);
  const rng = createRng(rootSeed);
  const systems: StarSystem[] = [];
  const usedNames = new Set<string>();
  const systemCount = 18;

  // Generate raw weights so total galactic GDP sums accurately to ~100 Trillion CR
  const gdpWeights: number[] = [];
  for (let i = 0; i < systemCount; i++) {
    gdpWeights.push(0.65 + rng() * 1.15);
  }
  const weightSum = gdpWeights.reduce((a, b) => a + b, 0);

  for (let i = 0; i < systemCount; i++) {
    let name = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      const p = SYSTEM_PREFIXES[Math.floor(rng() * SYSTEM_PREFIXES.length)];
      const s = SYSTEM_SUFFIXES[Math.floor(rng() * SYSTEM_SUFFIXES.length)];
      const candidate = `${p} ${s}`;
      if (!usedNames.has(candidate)) {
        name = candidate;
        usedNames.add(candidate);
        break;
      }
    }
    if (!name) name = `Sector ${i + 1}`;

    const star = STAR_TYPES[Math.floor(rng() * STAR_TYPES.length)];

    // Arrange galaxy coordinates in a spiral arm pattern with good spacing
    const arm = i % 3;
    const radial = i === 0 ? 0.08 : 0.14 + (i / systemCount) * 0.78;
    const angle = (arm * (Math.PI * 2)) / 3 + radial * 3.1 + (rng() - 0.5) * 0.65;
    const gx = Math.max(0.08, Math.min(0.92, 0.5 + Math.cos(angle) * radial * 0.44));
    const gy = Math.max(0.1, Math.min(0.9, 0.5 + Math.sin(angle) * radial * 0.42));

    const factionId: FactionId =
      i === 0 ? 'vespera' : FACTION_IDS[(arm + Math.floor(rng() * 2)) % FACTION_IDS.length];

    const factionControl: Record<FactionId, number> = {
      aurelian: 10 + Math.floor(rng() * 15),
      vespera: 10 + Math.floor(rng() * 15),
      kestrel: 10 + Math.floor(rng() * 15),
      obsidian: 8 + Math.floor(rng() * 15),
    };
    factionControl[factionId] += 36;
    const total = Object.values(factionControl).reduce((a, b) => a + b, 0);
    for (const f of FACTION_IDS) {
      factionControl[f] = Math.round((factionControl[f] / total) * 100);
    }

    const economyType: StarSystem['economyType'] =
      factionId === 'aurelian'
        ? 'mining'
        : factionId === 'vespera'
          ? 'science'
          : factionId === 'kestrel'
            ? 'trade'
            : factionId === 'obsidian' && rng() > 0.35
              ? 'black_market'
              : ECONOMIES[Math.floor(rng() * ECONOMIES.length)];

    const dangerLevel =
      i === 0 ? 1 : factionId === 'obsidian' ? 3 + Math.floor(rng() * 3) : 1 + Math.floor(rng() * 4);

    const sectorGdp = Math.round((gdpWeights[i] / weightSum) * GALAXY_TARGET_GDP);
    const salesTaxRate = Number((4 + rng() * 5).toFixed(1));

    // Generate 3-5 unique purchasable planets starting at 1,000,000,000 CR (1 Billion)
    const planetCount = i === 0 ? 4 : 3 + Math.floor(rng() * 3);
    const systemAnglePhase = rng() * Math.PI * 2;
    const planets: PlanetData[] = [];
    for (let pIdx = 0; pIdx < planetCount; pIdx++) {
      // First planet of starting system is always a welcoming Verdant Home Planet
      const tmpl =
        i === 0 && pIdx === 0
          ? BIOME_TEMPLATES[0]
          : BIOME_TEMPLATES[Math.floor(rng() * BIOME_TEMPLATES.length)];
      const orbitRadius = 340 + pIdx * 310 + rng() * 90;
      const orbitAngle =
        systemAnglePhase + (pIdx * Math.PI * 2) / planetCount + (rng() - 0.5) * 0.65;
      const planetRadius = 18 + rng() * 16;
      const yOffset = (rng() - 0.5) * 58;
      const pName = `${name.split(' ')[0]} ${ROMAN[pIdx] || pIdx + 1}`;
      const tempC = Math.round(
        tmpl.tempRange[0] + rng() * (tmpl.tempRange[1] - tmpl.tempRange[0]),
      );

      const silver = Math.min(100, Math.max(8, Math.round(tmpl.metalBias.silver * (0.55 + rng() * 0.9))));
      const gold = Math.min(100, Math.max(4, Math.round(tmpl.metalBias.gold * (0.45 + rng() * 1.05))));
      const platinum = Math.min(100, Math.max(2, Math.round(tmpl.metalBias.platinum * (0.35 + rng() * 1.25))));

      // Planets start at 1 Billion CR and scale with biome richness & precious metal veins
      const metalValueScore = (silver * 0.4 + gold * 1.1 + platinum * 2.2) / 100;
      const rawPrice =
        i === 0 && pIdx === 0
          ? PLANET_MIN_PRICE
          : Math.max(
              PLANET_MIN_PRICE,
              Math.round(
                (PLANET_MIN_PRICE * (0.85 + rng() * 1.9) * tmpl.valueMult + metalValueScore * 650_000_000) /
                  10_000_000,
              ) * 10_000_000,
            );

      // Base economic outputs (pre-tax) sized proportionally to 1B+ planet price
      const baseMiningOutput = Math.round(rawPrice * (0.025 + metalValueScore * 0.018));
      const baseTradeOutput = Math.round(rawPrice * (0.022 + (economyType === 'trade' ? 0.014 : 0)));

      planets.push({
        id: `sys-${i}-p-${pIdx}`,
        systemId: `sys-${i}`,
        name: pName,
        biome: tmpl.biome,
        biomeLabel: tmpl.label,
        radius: Number(planetRadius.toFixed(1)),
        orbitRadius: Number(orbitRadius.toFixed(1)),
        orbitAngle,
        orbitSpeed: (0.012 + rng() * 0.012) / (1 + pIdx * 0.45),
        position: [
          Math.cos(orbitAngle) * orbitRadius,
          yOffset,
          Math.sin(orbitAngle) * orbitRadius,
        ],
        gravity: Number((0.55 + (planetRadius / 34) * 1.15).toFixed(2)),
        temperatureC: tempC,
        hasRings: rng() > 0.62,
        primaryColor: tmpl.primary,
        secondaryColor: tmpl.secondary,
        atmosphereColor: tmpl.atmosphere,
        resources: tmpl.resources,
        metalDeposits: { silver, gold, platinum },
        dangerLevel: Math.min(5, Math.max(1, dangerLevel + (rng() > 0.6 ? 1 : 0))),
        description: tmpl.desc,
        purchasePrice: rawPrice,
        baseMiningOutput,
        baseTradeOutput,
        population: Math.round((45_000 + rng() * 680_000) * tmpl.valueMult),
        growthMultiplier: 1,
      });
    }

    // Dynamic supply/demand market pricing based on economy type
    const marketPrices = {} as Record<ResourceId, number>;
    const marketState = {} as Record<ResourceId, StarSystem['marketState'][ResourceId]>;
    for (const res of Object.values(RESOURCES)) {
      let supply = Math.round(140 + rng() * 140);
      let demand = Math.round(140 + rng() * 140);
      if (economyType === 'mining' && (res.tier === 'raw' || res.id === 'silver')) supply = Math.round(supply * 1.45);
      if (economyType === 'mining' && (res.tier === 'food' || res.tier === 'advanced')) demand = Math.round(demand * 1.34);
      if (economyType === 'frontier' && res.tier === 'food') supply = Math.round(supply * 1.32);
      if (economyType === 'science' && (res.id === 'aetherium' || res.id === 'rare_earths' || res.id === 'quantum_core' || res.id === 'platinum')) {
        demand = Math.round(demand * 1.38);
      }
      if (economyType === 'trade') {
        supply = Math.round(supply * 1.15);
        demand = Math.round(demand * 1.24);
      }
      if (economyType === 'black_market' && (res.id === 'gold' || res.id === 'platinum' || res.id === 'antimatter_cell' || res.id === 'rare_earths')) {
        supply = Math.round(supply * 0.78);
        demand = Math.round(demand * 1.38);
      }
      const ratio = Math.max(0.45, Math.min(2.45, demand / Math.max(25, supply)));
      const price = Math.max(15, Math.round(res.basePrice * ratio));
      marketPrices[res.id] = price;
      marketState[res.id] = {
        supply,
        demand,
        price,
        priceChangePct: Number((((price - res.basePrice) / res.basePrice) * 100).toFixed(1)),
      };
    }

    systems.push({
      id: `sys-${i}`,
      name,
      seed: Math.floor(rng() * 1e9),
      starType: star.label,
      starColor: star.color,
      starRadius: star.radius,
      galaxyCoords: [gx, gy],
      factionId,
      factionControl,
      economyType,
      dangerLevel,
      planets,
      asteroidCount: 65 + Math.floor(rng() * 55),
      marketPrices,
      marketState,
      sectorGdp,
      baseSectorGdp: sectorGdp,
      growthMultiplier: 1,
      salesTaxRate,
    });
  }

  return systems;
}

export function generateFactionStations(systems: StarSystem[]): SpaceStation[] {
  return systems.slice(0, 10).map((sys, idx) => ({
    id: `hub-${sys.id}`,
    ownerId: `faction-${sys.factionId}`,
    ownerName:
      sys.factionId === 'aurelian'
        ? 'Aurelian Directorate'
        : sys.factionId === 'vespera'
          ? 'Vespera Concord'
          : sys.factionId === 'kestrel'
            ? 'Kestrel Freeholds'
            : 'Obsidian Syndicate',
    name: `${sys.name.split(' ')[0]} Orbital Hub`,
    systemId: sys.id,
    position: [215 * Math.cos(idx * 1.1), 18, 215 * Math.sin(idx * 1.1)],
    modules: ['docking_ring', 'trade_exchange', idx % 2 === 0 ? 'ore_refinery' : 'research_lab'],
    factionId: sys.factionId,
    tradeVolume: 350_000 + idx * 120_000,
    purchasePrice: STATION_BASE_PRICE + idx * 250_000,
    taxRate: 8,
  }));
}
