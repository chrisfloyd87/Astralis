import type {
  FactionId,
  FactionInfo,
  OwnedAssetTerms,
  ResourceId,
  ShipChassisId,
  StationModuleId,
  WeaponTypeId,
} from '../types/game';

export const GALAXY_TARGET_GDP = 100_000_000_000; // 100 Billion CR starting galactic economy
export const STATION_BASE_PRICE = 1_000_000; // 1,000,000 CR to purchase/deploy a space station
export const PLANET_MIN_PRICE = 1_000_000_000; // 1,000,000,000 CR (1 Billion) starting price for a planet
export const DOCS_VAPE_PRICE = 100_000_000; // Hidden contraband relic
export const ADMIN_TAX_SHARE = 0.01; // 1% of all collected taxes go to Admin reinvestment pool

export function formatCredits(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e4) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${Math.round(abs).toLocaleString()}`;
}

export function calculateAssetYieldPerMin(asset: OwnedAssetTerms, reinvestBonus = 1): {
  miningTax: number;
  tradeTax: number;
  total: number;
  volumeFactor: number;
} {
  // Laffer-style economic balance: sweet spot around 8-12% tax; high taxes discourage traffic
  const rate = Math.max(1, Math.min(20, asset.taxRate));
  const volumeFactor = Math.max(0.32, 1.18 - Math.pow(rate / 18, 1.65) * 0.72);
  const upgradeMult = 1 + asset.reinvestLevel * 0.35;
  const miningTax = Math.round(asset.baseMiningOutput * (rate / 100) * volumeFactor * upgradeMult * reinvestBonus);
  const tradeTax = Math.round(asset.baseTradeOutput * (rate / 100) * volumeFactor * upgradeMult * reinvestBonus);
  return {
    miningTax,
    tradeTax,
    total: miningTax + tradeTax,
    volumeFactor,
  };
}

export function getReinvestUpgradeCost(asset: OwnedAssetTerms): number {
  return Math.round(asset.purchasePrice * 0.18 * Math.pow(1.45, asset.reinvestLevel));
}

export interface ResourceMeta {
  id: ResourceId;
  name: string;
  tier: 'food' | 'raw' | 'precious' | 'refined' | 'advanced';
  basePrice: number;
  color: string;
  description: string;
}

export const FOOD_RESOURCE_IDS: ResourceId[] = [
  'solar_grain',
  'hydro_greens',
  'frost_berries',
  'reef_protein',
  'spiced_fungi',
];

export const RESOURCES: Record<ResourceId, ResourceMeta> = {
  solar_grain: {
    id: 'solar_grain',
    name: 'Solar Wheat',
    tier: 'food',
    basePrice: 48,
    color: '#eab308',
    description: 'Golden high-calorie exo-grain grown in home yards and verdant plains.',
  },
  hydro_greens: {
    id: 'hydro_greens',
    name: 'Hydro Greens',
    tier: 'food',
    basePrice: 64,
    color: '#22c55e',
    description: 'Crisp leafy hydroponic produce feeding colony habitats and station crews.',
  },
  frost_berries: {
    id: 'frost_berries',
    name: 'Frost Berries',
    tier: 'food',
    basePrice: 95,
    color: '#38bdf8',
    description: 'Sweet cold-hardy fruit harvested on cryo worlds and high-altitude valleys.',
  },
  reef_protein: {
    id: 'reef_protein',
    name: 'Aqua Protein',
    tier: 'food',
    basePrice: 135,
    color: '#0ea5e9',
    description: 'Nutrient-dense kelp and aquaculture harvest traded across core markets.',
  },
  spiced_fungi: {
    id: 'spiced_fungi',
    name: 'Umami Fungi',
    tier: 'food',
    basePrice: 160,
    color: '#10b981',
    description: 'Gourmet bioluminescent mushrooms prized by planetary restaurants and traders.',
  },
  ferrite: {
    id: 'ferrite',
    name: 'Ferrite Ore',
    tier: 'raw',
    basePrice: 110,
    color: '#94a3b8',
    description: 'Dense metallic iron-nickel ore extracted from asteroid belts and rocky crusts.',
  },
  copper_ore: {
    id: 'copper_ore',
    name: 'Copper Ore',
    tier: 'raw',
    basePrice: 145,
    color: '#ea580c',
    description: 'Conductive industrial copper essential for colony wiring, solar arrays, and pods.',
  },
  lithium_salts: {
    id: 'lithium_salts',
    name: 'Lithium Salts',
    tier: 'raw',
    basePrice: 280,
    color: '#f472b6',
    description: 'Evaporite battery minerals harvested from geothermal flats and desert basins.',
  },
  cobalt_vein: {
    id: 'cobalt_vein',
    name: 'Cobalt Ore',
    tier: 'raw',
    basePrice: 360,
    color: '#60a5fa',
    description: 'Heat-resistant blue metal required for thruster alloys and defense armor.',
  },
  quartz_crystal: {
    id: 'quartz_crystal',
    name: 'Industrial Quartz',
    tier: 'raw',
    basePrice: 195,
    color: '#e0f2fe',
    description: 'Pure silicon-dioxide crystals used in viewport glass, sensors, and processors.',
  },
  rare_earths: {
    id: 'rare_earths',
    name: 'Rare Earths',
    tier: 'raw',
    basePrice: 620,
    color: '#c084fc',
    description: 'High-tech magnetic oxides powering advanced electronics and orbital commerce.',
  },
  aetherium: {
    id: 'aetherium',
    name: 'Aetherium Crystal',
    tier: 'raw',
    basePrice: 340,
    color: '#06b6d4',
    description: 'Resonant energy crystal prized for shield harmonics and hyperdrive coils.',
  },
  cryo_silica: {
    id: 'cryo_silica',
    name: 'Cryo-Silica',
    tier: 'raw',
    basePrice: 230,
    color: '#7dd3fc',
    description: 'Sub-zero lattice glass harvested from glacial moons and icy rings.',
  },
  plasma_isotope: {
    id: 'plasma_isotope',
    name: 'Plasma Isotope',
    tier: 'raw',
    basePrice: 460,
    color: '#f59e0b',
    description: 'Volatile thermal fuel distilled from volcanic worlds and stellar coronas.',
  },
  void_carbon: {
    id: 'void_carbon',
    name: 'Void Carbon',
    tier: 'raw',
    basePrice: 390,
    color: '#a78bfa',
    description: 'Ultra-light superconducting carbon fibers found on shattered ringworlds.',
  },
  xeno_spores: {
    id: 'xeno_spores',
    name: 'Xenobiotic Spores',
    tier: 'raw',
    basePrice: 420,
    color: '#34d399',
    description: 'Bio-luminescent organic polymers gathered from verdant and fungal biospheres.',
  },
  silver: {
    id: 'silver',
    name: 'Silver Bullion',
    tier: 'precious',
    basePrice: 2_800,
    color: '#e2e8f0',
    description: 'Refined industrial-grade sterling silver mined in varying veins across belts and moons.',
  },
  gold: {
    id: 'gold',
    name: 'Gold Bullion',
    tier: 'precious',
    basePrice: 18_500,
    color: '#fbbf24',
    description: 'High-conductivity royal gold standard anchoring inter-sector reserve banks.',
  },
  platinum: {
    id: 'platinum',
    name: 'Platinum Ingot',
    tier: 'precious',
    basePrice: 68_000,
    color: '#c4b5fd',
    description: 'Ultra-dense precious catalyst metal prized by station yards and core treasuries.',
  },
  titanium_alloy: {
    id: 'titanium_alloy',
    name: 'Titanium Alloy',
    tier: 'refined',
    basePrice: 1_150,
    color: '#cbd5e1',
    description: 'Reinforced structural plating used in starship hulls and station rings.',
  },
  photonic_lens: {
    id: 'photonic_lens',
    name: 'Photonic Lens',
    tier: 'refined',
    basePrice: 1_850,
    color: '#38bdf8',
    description: 'Precision optical emitter array for mining lasers and trade relay optics.',
  },
  flux_capacitor: {
    id: 'flux_capacitor',
    name: 'Flux Capacitor',
    tier: 'refined',
    basePrice: 2_400,
    color: '#fbbf24',
    description: 'High-density plasma regulator stabilizing afterburners and orbital grids.',
  },
  nanoweave: {
    id: 'nanoweave',
    name: 'Nanoweave Mesh',
    tier: 'refined',
    basePrice: 2_900,
    color: '#10b981',
    description: 'Self-sealing carbon-organic composite for resilient starship hulls.',
  },
  quantum_core: {
    id: 'quantum_core',
    name: 'Quantum Core',
    tier: 'advanced',
    basePrice: 12_500,
    color: '#22d3ee',
    description: 'Zero-point computational core required for advanced warp relays and planetary exchanges.',
  },
  antimatter_cell: {
    id: 'antimatter_cell',
    name: 'Antimatter Cell',
    tier: 'advanced',
    basePrice: 24_000,
    color: '#f43f5e',
    description: 'Magnetically contained high-yield energy cartridge powering capital stations.',
  },
};

export interface CraftingRecipe {
  id: string;
  output: ResourceId;
  outputQty: number;
  category: 'alloys' | 'components' | 'advanced';
  ingredients: Partial<Record<ResourceId, number>>;
  creditCost: number;
  description: string;
}

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'rec_titanium',
    output: 'titanium_alloy',
    outputQty: 2,
    category: 'alloys',
    ingredients: { ferrite: 4, void_carbon: 1 },
    creditCost: 120,
    description: 'Smelt Ferrite Ore with Void Carbon into starship-grade hull plating.',
  },
  {
    id: 'rec_photonic',
    output: 'photonic_lens',
    outputQty: 1,
    category: 'components',
    ingredients: { cryo_silica: 3, aetherium: 2 },
    creditCost: 220,
    description: 'Focus resonant Aetherium through supercooled Cryo-Silica prisms.',
  },
  {
    id: 'rec_flux',
    output: 'flux_capacitor',
    outputQty: 1,
    category: 'components',
    ingredients: { plasma_isotope: 2, silver: 1, ferrite: 2 },
    creditCost: 340,
    description: 'Channel plasma isotopes across silver superconductors into an energy matrix.',
  },
  {
    id: 'rec_nanoweave',
    output: 'nanoweave',
    outputQty: 1,
    category: 'alloys',
    ingredients: { void_carbon: 2, xeno_spores: 3 },
    creditCost: 360,
    description: 'Bond bio-polymers with void carbon for adaptive hull repair.',
  },
  {
    id: 'rec_quantum',
    output: 'quantum_core',
    outputQty: 1,
    category: 'advanced',
    ingredients: { photonic_lens: 2, gold: 1, aetherium: 3 },
    creditCost: 1_200,
    description: 'Assemble a gold-shielded entangled photonic matrix for warp navigation.',
  },
  {
    id: 'rec_antimatter',
    output: 'antimatter_cell',
    outputQty: 1,
    category: 'advanced',
    ingredients: { flux_capacitor: 2, platinum: 1, plasma_isotope: 3 },
    creditCost: 2_800,
    description: 'Stabilize compressed isotopes inside a platinum magnetic bottle.',
  },
];

export interface ShipChassisSpec {
  id: ShipChassisId;
  name: string;
  role: string;
  cost: number;
  baseSpeed: number;
  baseHull: number;
  baseShield: number;
  baseCargo: number;
  agility: number;
  description: string;
}

export const SHIP_CHASSIS: Record<ShipChassisId, ShipChassisSpec> = {
  interceptor: {
    id: 'interceptor',
    name: 'Vanguard IX',
    role: 'Scout',
    cost: 0,
    baseSpeed: 118,
    baseHull: 120,
    baseShield: 110,
    baseCargo: 80,
    agility: 1.35,
    description: 'Nimble twin-delta surveyor built for smooth atmospheric dives and asteroid scouting.',
  },
  explorer: {
    id: 'explorer',
    name: 'Horizon Mk.IV',
    role: 'Prospector',
    cost: 45_000,
    baseSpeed: 108,
    baseHull: 160,
    baseShield: 160,
    baseCargo: 220,
    agility: 1.15,
    description: 'Long-range mineral survey ship tuned for precious-metal scanning.',
  },
  cruiser: {
    id: 'cruiser',
    name: 'Bastion Corvus',
    role: 'Heavy Miner',
    cost: 185_000,
    baseSpeed: 96,
    baseHull: 240,
    baseShield: 220,
    baseCargo: 420,
    agility: 0.92,
    description: 'Industrial extraction cruiser capable of stripping rich gold and platinum asteroids.',
  },
  freighter: {
    id: 'freighter',
    name: 'Atlas Hauler',
    role: 'Mega Freighter',
    cost: 420_000,
    baseSpeed: 88,
    baseHull: 260,
    baseShield: 180,
    baseCargo: 1_200,
    agility: 0.8,
    description: 'Flagship bulk cargo hauler built for inter-sector commodity arbitrage.',
  },
};

export interface WeaponSpec {
  id: WeaponTypeId;
  name: string;
  damage: number;
  fireRateMs: number;
  projectileSpeed: number;
  color: string;
  cost: number;
  description: string;
}

export const WEAPONS: Record<WeaponTypeId, WeaponSpec> = {
  pulse_laser: {
    id: 'pulse_laser',
    name: 'Mining Pulse Beam',
    damage: 22,
    fireRateMs: 165,
    projectileSpeed: 420,
    color: '#06b6d4',
    cost: 0,
    description: 'Standard dual-frequency extraction beam tuned for ferrite, silver, and silica veins.',
  },
  plasma_repeater: {
    id: 'plasma_repeater',
    name: 'Thermal Bore Cutter',
    damage: 34,
    fireRateMs: 210,
    projectileSpeed: 370,
    color: '#f59e0b',
    cost: 32_000,
    description: 'Superheated bore bolts that fracture volcanic and gold-rich boulders rapidly.',
  },
  railgun: {
    id: 'railgun',
    name: 'Seismic Mass Driver',
    damage: 64,
    fireRateMs: 410,
    projectileSpeed: 640,
    color: '#ef4444',
    cost: 110_000,
    description: 'High-impact kinetic extractor for dense platinum-core asteroids.',
  },
  ion_lance: {
    id: 'ion_lance',
    name: 'Resonant Ion Lance',
    damage: 48,
    fireRateMs: 240,
    projectileSpeed: 540,
    color: '#a78bfa',
    cost: 195_000,
    description: 'Precision resonant cutter maximizing precious metal yield per asteroid.',
  },
};

export interface StationModuleSpec {
  id: StationModuleId;
  name: string;
  costCredits: number;
  ingredients: Partial<Record<ResourceId, number>>;
  incomeBonus: number;
  description: string;
}

export const STATION_MODULES: Record<StationModuleId, StationModuleSpec> = {
  docking_ring: {
    id: 'docking_ring',
    name: 'Centrifuge Docking Ring',
    costCredits: 180_000,
    ingredients: { titanium_alloy: 2, silver: 2 },
    incomeBonus: 12_000,
    description: 'Expands docking bays for commercial freighters paying landing tariffs.',
  },
  ore_refinery: {
    id: 'ore_refinery',
    name: 'Orbital Precious Refinery',
    costCredits: 320_000,
    ingredients: { titanium_alloy: 3, silver: 4 },
    incomeBonus: 26_000,
    description: 'Smelts silver, gold, and platinum ore automatically for mining tax income.',
  },
  trade_exchange: {
    id: 'trade_exchange',
    name: 'Galactic Trade Exchange',
    costCredits: 550_000,
    ingredients: { photonic_lens: 1, gold: 2 },
    incomeBonus: 44_000,
    description: 'Hosts sector-wide spot markets and captures heavy sales-tax volume.',
  },
  defense_turrets: {
    id: 'defense_turrets',
    name: 'Automated Cargo Beacons',
    costCredits: 280_000,
    ingredients: { photonic_lens: 2, nanoweave: 1 },
    incomeBonus: 18_000,
    description: 'Guides NPC freighters faster into your docking bays, raising throughput.',
  },
  research_lab: {
    id: 'research_lab',
    name: 'Metallurgy Research Lab',
    costCredits: 750_000,
    ingredients: { quantum_core: 1, gold: 3 },
    incomeBonus: 58_000,
    description: 'Improves refinery recovery rates and boosts Vespera Concord standing.',
  },
  warp_relay: {
    id: 'warp_relay',
    name: 'Hyperdrive Trade Relay',
    costCredits: 1_250_000,
    ingredients: { quantum_core: 1, platinum: 2 },
    incomeBonus: 95_000,
    description: 'Connects distant sectors into high-volume trillion-credit shipping lanes.',
  },
};

export const FACTIONS: Record<FactionId, FactionInfo> = {
  aurelian: {
    id: 'aurelian',
    name: 'Aurelian Directorate',
    ethos: 'Heavy orbital engineering and deep-core gold/platinum mining.',
    color: '#f59e0b',
    specialty: 'Mining & Bullion',
    territoryShare: 30,
  },
  vespera: {
    id: 'vespera',
    name: 'Vespera Concord',
    ethos: 'Scientific discovery, alien cartography, and quantum navigation.',
    color: '#06b6d4',
    specialty: 'Hyperdrives & Sensors',
    territoryShare: 28,
  },
  kestrel: {
    id: 'kestrel',
    name: 'Kestrel Freeholds',
    ethos: 'Independent mercantile guilds running interstellar trade exchanges.',
    color: '#10b981',
    specialty: 'Trade Routes & Stations',
    territoryShare: 24,
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Syndicate',
    ethos: 'High-stakes industrialists and secretive rare-metal brokers.',
    color: '#ef4444',
    specialty: 'Rare Metals & Unlisted Goods',
    territoryShare: 18,
  },
};

export function createInitialInventory(): Record<ResourceId, number> {
  return {
    solar_grain: 0,
    hydro_greens: 0,
    frost_berries: 0,
    reef_protein: 0,
    spiced_fungi: 0,
    ferrite: 0,
    copper_ore: 0,
    lithium_salts: 0,
    cobalt_vein: 0,
    quartz_crystal: 0,
    rare_earths: 0,
    aetherium: 0,
    cryo_silica: 0,
    plasma_isotope: 0,
    void_carbon: 0,
    xeno_spores: 0,
    silver: 0,
    gold: 0,
    platinum: 0,
    titanium_alloy: 0,
    photonic_lens: 0,
    flux_capacitor: 0,
    nanoweave: 0,
    quantum_core: 0,
    antimatter_cell: 0,
  };
}

export function getUpgradeCost(level: number): {
  credits: number;
  ingredients: Partial<Record<ResourceId, number>>;
} {
  const credits = Math.round(12_000 * Math.pow(2.4, level - 1));
  if (level === 1) return { credits, ingredients: { titanium_alloy: 2, ferrite: 4 } };
  if (level === 2) return { credits, ingredients: { titanium_alloy: 3, silver: 2 } };
  if (level === 3) return { credits, ingredients: { photonic_lens: 2, gold: 2 } };
  return { credits, ingredients: { quantum_core: 1, platinum: 2 } };
}
