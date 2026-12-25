import type {
  AiStockTradeEvent,
  CustomMarketAsset,
  HomeProperty,
  LifestyleState,
  MarketAssetClass,
  MercenaryState,
  MercenaryUnitId,
  PilotProfile,
  PirateRaidEvent,
  PlanetaryCitizen,
  PlanetData,
  RealEstateHolding,
  RealEstateListing,
  RealEstateType,
  ResourceId,
  StarSystem,
  StockListing,
  StockPosition,
  StockSector,
} from '../types/game';
import {
  calculateAssetYieldPerMin,
  FOOD_RESOURCE_IDS,
  formatCredits,
  RESOURCES,
} from './crafting';
import { createRng } from './universe';

// ============================================================================
// 1. HOME PLANET LIVING POD, EXPANDABLE YARD & FOOD FARMING
// ============================================================================

export const POD_TIER_SPECS = [
  { tier: 1, name: 'Starter Living Pod', utilityPerMin: 24, upgradeCost: 0, valueBonus: 0, desc: 'Compact pressurized habitat shell with basic life support.' },
  { tier: 2, name: 'Hydroponic Cabin', utilityPerMin: 36, upgradeCost: 4_500, valueBonus: 9_000, desc: 'Expanded living quarters with integrated water recycler.' },
  { tier: 3, name: 'Sunlit Eco Villa', utilityPerMin: 58, upgradeCost: 22_000, valueBonus: 42_000, desc: 'Multi-room glass-domed residence prized by frontier colonists.' },
  { tier: 4, name: 'Terraced Manor Complex', utilityPerMin: 95, upgradeCost: 115_000, valueBonus: 210_000, desc: 'Spacious planetary residence with private landing pad.' },
  { tier: 5, name: 'Sovereign Planetary Estate', utilityPerMin: 160, upgradeCost: 650_000, valueBonus: 1_200_000, desc: 'Prestige multi-dome compound commanding top real estate resale value.' },
] as const;

export const YARD_LEVEL_SPECS = [
  { level: 1, name: 'Starter Fenced Plot', maxPlots: 2, upgradeCost: 0, valueBonus: 0, acres: 0.5 },
  { level: 2, name: 'Irrigated Homestead Yard', maxPlots: 4, upgradeCost: 2_800, valueBonus: 6_500, acres: 1.5 },
  { level: 3, name: 'Terraced Agri-Compound', maxPlots: 6, upgradeCost: 14_000, valueBonus: 32_000, acres: 3.5 },
  { level: 4, name: 'Commercial Greenhouse Acreage', maxPlots: 8, upgradeCost: 65_000, valueBonus: 145_000, acres: 8.0 },
  { level: 5, name: 'Automated Bio-Ranch', maxPlots: 10, upgradeCost: 280_000, valueBonus: 620_000, acres: 20.0 },
] as const;

export const SOLAR_ARRAY_COST = 3_200; // Cuts pod utility bill by 60%
export const STORAGE_SILO_COST = 6_400; // Boosts crop harvest yield by +50%

export const FARMABLE_CROPS: Array<{
  id: ResourceId;
  name: string;
  seedCost: number;
  baseYield: number;
  growthPerTick: number;
}> = [
  { id: 'solar_grain', name: 'Solar Wheat', seedCost: 0, baseYield: 4, growthPerTick: 35 },
  { id: 'hydro_greens', name: 'Hydro Greens', seedCost: 0, baseYield: 3, growthPerTick: 34 },
  { id: 'frost_berries', name: 'Frost Berries', seedCost: 85, baseYield: 4, growthPerTick: 30 },
  { id: 'reef_protein', name: 'Aqua Protein', seedCost: 140, baseYield: 4, growthPerTick: 28 },
  { id: 'spiced_fungi', name: 'Umami Fungi', seedCost: 220, baseYield: 4, growthPerTick: 26 },
];

export function createStarterHomeProperty(homePlanet: PlanetData): HomeProperty {
  return {
    planetId: homePlanet.id,
    systemId: homePlanet.systemId,
    planetName: homePlanet.name,
    podTier: 1,
    yardLevel: 1,
    hasSolarArray: false,
    hasStorageSilo: false,
    cropPlots: [
      { id: 'plot-1', cropId: 'solar_grain', progress: 50, yieldQty: 4 },
      { id: 'plot-2', cropId: 'hydro_greens', progress: 35, yieldQty: 3 },
    ],
    baseValue: 12_000,
    sold: false,
  };
}

export function appraiseHomeProperty(home: HomeProperty, planet?: PlanetData): number {
  if (home.sold) return 0;
  const podSpec = POD_TIER_SPECS[Math.min(POD_TIER_SPECS.length - 1, Math.max(0, home.podTier - 1))];
  const yardSpec = YARD_LEVEL_SPECS[Math.min(YARD_LEVEL_SPECS.length - 1, Math.max(0, home.yardLevel - 1))];
  const infra = (home.hasSolarArray ? 4_800 : 0) + (home.hasStorageSilo ? 9_500 : 0);
  const growthMult = planet?.growthMultiplier || 1;
  const raw = home.baseValue + podSpec.valueBonus + yardSpec.valueBonus + infra;
  return Math.round(raw * (1 + (growthMult - 1) * 1.45));
}

export function advanceHomeCropsOnTick(home?: HomeProperty): {
  nextHome?: HomeProperty;
  newlyReadyCount: number;
} {
  if (!home || home.sold) return { nextHome: home, newlyReadyCount: 0 };
  let newlyReadyCount = 0;
  const nextPlots = home.cropPlots.map((plot) => {
    if (!plot.cropId || plot.progress >= 100) return plot;
    const spec = FARMABLE_CROPS.find((c) => c.id === plot.cropId);
    const step = spec ? spec.growthPerTick : 34;
    const nextProgress = Math.min(100, plot.progress + step);
    if (nextProgress >= 100 && plot.progress < 100) newlyReadyCount += 1;
    const baseYield = spec ? spec.baseYield : 3;
    const yieldQty = home.hasStorageSilo ? Math.ceil(baseYield * 1.5) : baseYield;
    return { ...plot, progress: nextProgress, yieldQty };
  });
  return { nextHome: { ...home, cropPlots: nextPlots }, newlyReadyCount };
}

// ============================================================================
// 2. PLANETARY REAL ESTATE MARKET (ON EVERY PLANET)
// ============================================================================

const REAL_ESTATE_TEMPLATES: Array<{
  type: RealEstateType;
  suffix: string;
  basePrice: number;
  rentYieldPctPerMin: number;
  upkeepPctOfRent: number;
  desc: string;
}> = [
  {
    type: 'homestead',
    suffix: 'Homestead Parcel',
    basePrice: 18_500,
    rentYieldPctPerMin: 0.011,
    upkeepPctOfRent: 0.22,
    desc: 'Entry-level residential pod lot with steady settler tenant demand.',
  },
  {
    type: 'agri_farm',
    suffix: 'Agri-Hydro Farmstead',
    basePrice: 68_000,
    rentYieldPctPerMin: 0.0125,
    upkeepPctOfRent: 0.24,
    desc: 'Irrigated food production acreage leased to local planetary growers.',
  },
  {
    type: 'commercial_arcade',
    suffix: 'Market Arcade',
    basePrice: 280_000,
    rentYieldPctPerMin: 0.0135,
    upkeepPctOfRent: 0.26,
    desc: 'Prime colony retail promenade collecting merchant stall leases.',
  },
  {
    type: 'industrial_yard',
    suffix: 'Mineral Freight Yard',
    basePrice: 1_250_000,
    rentYieldPctPerMin: 0.0145,
    upkeepPctOfRent: 0.28,
    desc: 'Ore staging warehouse leased to planetary mining outfits and haulers.',
  },
  {
    type: 'residential_tower',
    suffix: 'Skyline Spire',
    basePrice: 6_500_000,
    rentYieldPctPerMin: 0.0155,
    upkeepPctOfRent: 0.3,
    desc: 'High-density habitat tower appreciating rapidly with planetary population.',
  },
];

export function generatePlanetRealEstateListings(
  planet: PlanetData,
  system: StarSystem,
): RealEstateListing[] {
  const seed = planet.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 17);
  const rng = createRng(seed);
  const popScale = 0.78 + Math.min(1.6, planet.population / 450_000);
  const growthMult = planet.growthMultiplier || 1;
  const sectorBias = system.economyType === 'trade' ? 1.12 : system.economyType === 'frontier' ? 0.88 : 1;

  return REAL_ESTATE_TEMPLATES.map((tpl, idx) => {
    const variance = 0.86 + rng() * 0.28;
    const basePrice = Math.round((tpl.basePrice * popScale * sectorBias * variance) / 500) * 500;
    const currentPrice = Math.round(basePrice * (1 + (growthMult - 1) * 1.5));
    const baseRentPerMin = Math.max(85, Math.round(basePrice * tpl.rentYieldPctPerMin));
    const upkeepPerMin = Math.max(20, Math.round(baseRentPerMin * tpl.upkeepPctOfRent));
    return {
      id: `re_${planet.id}_${idx}`,
      planetId: planet.id,
      planetName: planet.name,
      systemId: planet.systemId,
      type: tpl.type,
      name: `${planet.name} ${tpl.suffix}`,
      basePrice,
      currentPrice,
      baseRentPerMin,
      upkeepPerMin,
      description: tpl.desc,
    };
  });
}

export function getRealEstateUpgradeCost(holding: RealEstateHolding): number {
  return Math.round(holding.purchasePrice * 0.32 * Math.pow(1.45, holding.upgradeLevel));
}

export function appraiseRealEstateHolding(
  holding: RealEstateHolding,
  planet?: PlanetData,
): number {
  const growthMult = planet?.growthMultiplier || 1;
  const upgradeBonus = 1 + holding.upgradeLevel * 0.34;
  return Math.round(holding.purchasePrice * upgradeBonus * (1 + (growthMult - 1) * 1.5));
}

export function calculateRealEstateRentPerMin(
  holding: RealEstateHolding,
  reinvestBonus = 1,
): { grossRent: number; upkeep: number; netRent: number } {
  const upgradeMult = 1 + holding.upgradeLevel * 0.38;
  const grossRent = Math.round(holding.baseRentPerMin * upgradeMult * reinvestBonus);
  const upkeep = Math.round(holding.upkeepPerMin * (1 + holding.upgradeLevel * 0.2));
  return { grossRent, upkeep, netRent: Math.max(0, grossRent - upkeep) };
}

// ============================================================================
// 3. GALACTIC BUSINESS STOCK MARKET, CRYPTO EXCHANGE & ADMIN ASSET FORGE
// ============================================================================

const CUSTOM_ASSETS_STORAGE_KEY = 'astralis_custom_market_assets_v1';

export function formatAssetPrice(price: number): string {
  if (!Number.isFinite(price)) return '0.00';
  if (price < 1) return price.toFixed(4);
  if (price < 10) return price.toFixed(3);
  return price.toFixed(2);
}

interface StockTemplate {
  ticker: string;
  name: string;
  assetClass: MarketAssetClass;
  sector: StockSector;
  linkedResources: ResourceId[];
  basePrice: number;
  peBase: number;
  dividendYieldPct: number;
  volatility: number;
  networkName?: string;
  maxSupply?: number;
  sharesOutstanding: number;
  description: string;
}

const STOCK_TEMPLATES: StockTemplate[] = [
  {
    ticker: 'SLRG',
    name: 'SolarGrain Co-Op',
    assetClass: 'stock',
    sector: 'Agriculture',
    linkedResources: ['solar_grain', 'hydro_greens'],
    basePrice: 18,
    peBase: 14,
    dividendYieldPct: 2.8,
    volatility: 0.9,
    sharesOutstanding: 85_000_000,
    description: 'Accessible starter agri-business supplying frontier wheat and greens.',
  },
  {
    ticker: 'AQPR',
    name: 'Pelagic AquaFoods',
    assetClass: 'stock',
    sector: 'Agriculture',
    linkedResources: ['reef_protein', 'frost_berries', 'spiced_fungi'],
    basePrice: 44,
    peBase: 16,
    dividendYieldPct: 2.4,
    volatility: 0.95,
    sharesOutstanding: 60_000_000,
    description: 'Oceanic protein fisheries and specialty gourmet food distributor.',
  },
  {
    ticker: 'COPR',
    name: 'Frontier Copper & Ore',
    assetClass: 'stock',
    sector: 'Mining',
    linkedResources: ['copper_ore', 'ferrite', 'quartz_crystal'],
    basePrice: 29,
    peBase: 12,
    dividendYieldPct: 3.1,
    volatility: 1.0,
    sharesOutstanding: 95_000_000,
    description: 'Industrial miner feeding planetary construction, pods, and wiring.',
  },
  {
    ticker: 'LITH',
    name: 'Helios Battery Minerals',
    assetClass: 'stock',
    sector: 'Mining',
    linkedResources: ['lithium_salts', 'cobalt_vein', 'rare_earths'],
    basePrice: 86,
    peBase: 21,
    dividendYieldPct: 1.4,
    volatility: 1.15,
    sharesOutstanding: 72_000_000,
    description: 'High-growth lithium, cobalt, and rare-earth supplier for starships.',
  },
  {
    ticker: 'AETH',
    name: 'Vespera Quantum Tech',
    assetClass: 'stock',
    sector: 'Mining',
    linkedResources: ['aetherium', 'quantum_core', 'photonic_lens'],
    basePrice: 215,
    peBase: 28,
    dividendYieldPct: 0.9,
    volatility: 1.25,
    sharesOutstanding: 48_000_000,
    description: 'Precision optics and hyperdrive core fabricator with strong growth.',
  },
  {
    ticker: 'SLVR',
    name: 'Sterling Assay Guild',
    assetClass: 'stock',
    sector: 'Bullion',
    linkedResources: ['silver', 'copper_ore'],
    basePrice: 64,
    peBase: 15,
    dividendYieldPct: 3.5,
    volatility: 0.85,
    sharesOutstanding: 64_000_000,
    description: 'Steady precious-metals smelter paying reliable quarterly dividends.',
  },
  {
    ticker: 'AURM',
    name: 'Aurelian Gold Reserve',
    assetClass: 'stock',
    sector: 'Bullion',
    linkedResources: ['gold', 'silver'],
    basePrice: 340,
    peBase: 18,
    dividendYieldPct: 3.2,
    volatility: 0.8,
    sharesOutstanding: 36_000_000,
    description: 'Blue-chip bullion trust anchored by galactic gold refinery vaults.',
  },
  {
    ticker: 'PLAT',
    name: 'Crown Platinum Holdings',
    assetClass: 'stock',
    sector: 'Bullion',
    linkedResources: ['platinum', 'antimatter_cell'],
    basePrice: 890,
    peBase: 22,
    dividendYieldPct: 2.6,
    volatility: 0.95,
    sharesOutstanding: 22_000_000,
    description: 'Ultra-high-margin platinum catalyst and capital-station supplier.',
  },
  {
    ticker: 'HOME',
    name: 'Colony Habitat REIT',
    assetClass: 'stock',
    sector: 'Real Estate',
    linkedResources: ['ferrite', 'quartz_crystal', 'solar_grain'],
    basePrice: 52,
    peBase: 17,
    dividendYieldPct: 4.8,
    volatility: 0.8,
    sharesOutstanding: 78_000_000,
    description: 'Real Estate Investment Trust distributing planetary residential rents.',
  },
  {
    ticker: 'LAND',
    name: 'Orbital Estates Trust',
    assetClass: 'stock',
    sector: 'Real Estate',
    linkedResources: ['titanium_alloy', 'copper_ore', 'gold'],
    basePrice: 175,
    peBase: 19,
    dividendYieldPct: 4.4,
    volatility: 0.85,
    sharesOutstanding: 44_000_000,
    description: 'Commercial arcades and skyline spire REIT tracking galactic GDP.',
  },
  {
    ticker: 'KSTL',
    name: 'Kestrel Bulk Freight',
    assetClass: 'stock',
    sector: 'Logistics',
    linkedResources: ['plasma_isotope', 'titanium_alloy', 'solar_grain'],
    basePrice: 118,
    peBase: 15,
    dividendYieldPct: 2.9,
    volatility: 0.95,
    sharesOutstanding: 58_000_000,
    description: 'Inter-sector trade freighter network earning volume tariffs.',
  },
  {
    ticker: 'MERC',
    name: 'Valkyrie Security Corp',
    assetClass: 'stock',
    sector: 'Defense',
    linkedResources: ['cobalt_vein', 'nanoweave', 'flux_capacitor'],
    basePrice: 142,
    peBase: 16,
    dividendYieldPct: 2.2,
    volatility: 1.05,
    sharesOutstanding: 42_000_000,
    description: 'Private escort and planetary garrison contractor thriving in pirate zones.',
  },
  // --- Galactic Crypto Coins & Tokens ---
  {
    ticker: 'ASTRA',
    name: 'Astralis Core',
    assetClass: 'crypto',
    sector: 'Crypto',
    linkedResources: ['aetherium', 'quantum_core'],
    basePrice: 1_420,
    peBase: 32,
    dividendYieldPct: 3.4,
    volatility: 1.65,
    networkName: 'Quantum PoW',
    maxSupply: 21_000_000,
    sharesOutstanding: 19_400_000,
    description: 'Fixed-cap interstellar digital reserve coin secured by deep-space quantum relays.',
  },
  {
    ticker: 'VESP',
    name: 'Vespera SmartChain',
    assetClass: 'crypto',
    sector: 'DeFi',
    linkedResources: ['photonic_lens', 'flux_capacitor'],
    basePrice: 168,
    peBase: 26,
    dividendYieldPct: 5.8,
    volatility: 1.9,
    networkName: 'HyperChain L1',
    maxSupply: 120_000_000,
    sharesOutstanding: 94_000_000,
    description: 'Smart-contract Layer-1 powering orbital DEX liquidity and programmable escrow loans.',
  },
  {
    ticker: 'WARP',
    name: 'WarpPool Protocol',
    assetClass: 'crypto',
    sector: 'DeFi',
    linkedResources: ['plasma_isotope', 'aetherium'],
    basePrice: 28,
    peBase: 24,
    dividendYieldPct: 9.2,
    volatility: 2.15,
    networkName: 'Orbital DeFi',
    maxSupply: 450_000_000,
    sharesOutstanding: 310_000_000,
    description: 'High-APY cross-sector liquidity protocol rewarding stakers with swap fees.',
  },
  {
    ticker: 'NEBX',
    name: 'Nebula Compute Token',
    assetClass: 'crypto',
    sector: 'Crypto',
    linkedResources: ['rare_earths', 'quantum_core'],
    basePrice: 64,
    peBase: 30,
    dividendYieldPct: 4.6,
    volatility: 2.25,
    networkName: 'MeshNet AI',
    maxSupply: 280_000_000,
    sharesOutstanding: 185_000_000,
    description: 'Decentralized astrogation & telemetry compute network traded heavily by AI citizens.',
  },
  {
    ticker: 'DOGE9',
    name: 'AstroPug Coin',
    assetClass: 'crypto',
    sector: 'Meme',
    linkedResources: ['solar_grain', 'xeno_spores'],
    basePrice: 1.45,
    peBase: 48,
    dividendYieldPct: 0,
    volatility: 3.1,
    networkName: 'MemeNet',
    maxSupply: 10_000_000_000,
    sharesOutstanding: 8_200_000_000,
    description: 'Hyper-volatile frontier meme coin prone to AI hype waves, rug-drops, and short squeezes.',
  },
  {
    ticker: 'CRUSD',
    name: 'Orbital Credit Stable',
    assetClass: 'crypto',
    sector: 'DeFi',
    linkedResources: ['gold', 'silver'],
    basePrice: 10.0,
    peBase: 10,
    dividendYieldPct: 4.2,
    volatility: 0.14,
    networkName: 'Treasury Peg',
    maxSupply: 5_000_000_000,
    sharesOutstanding: 2_400_000_000,
    description: 'Reserve-backed 10 CR stable token earning steady staking yield with minimal volatility.',
  },
  // --- Diversified Index ETF ---
  {
    ticker: 'GALX',
    name: 'Galactic 12 Index ETF',
    assetClass: 'etf',
    sector: 'Index ETF',
    linkedResources: ['solar_grain', 'copper_ore', 'gold', 'aetherium'],
    basePrice: 125,
    peBase: 17,
    dividendYieldPct: 2.9,
    volatility: 0.72,
    sharesOutstanding: 110_000_000,
    description: 'Diversified broad-market index fund tracking major agricultural, mining, bullion, and logistics leaders.',
  },
];

export function loadLocalCustomAssets(): CustomMarketAsset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_ASSETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((a) => a && typeof a.ticker === 'string' && typeof a.name === 'string');
  } catch {
    return [];
  }
}

export function saveLocalCustomAssets(assets: CustomMarketAsset[]): void {
  try {
    localStorage.setItem(CUSTOM_ASSETS_STORAGE_KEY, JSON.stringify(assets.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildListingFromCustomAsset(
  asset: CustomMarketAsset,
  systems: StarSystem[],
  seedSalt = 41,
): StockListing {
  const hash = asset.ticker.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), seedSalt);
  const rng = createRng(hash);
  const sys = systems[Math.abs(hash) % Math.max(1, systems.length)] || systems[0];
  const minFloor = asset.assetClass === 'crypto' ? 0.05 : 1;
  const price = Math.max(minFloor, Number(asset.basePrice.toFixed(asset.basePrice < 10 ? 3 : 2)));
  const vol = Math.max(0.15, Math.min(5, asset.volatility || 1.5));
  const history: number[] = [];
  let p = price * (0.95 + rng() * 0.1);
  for (let h = 0; h < 12; h++) {
    const step = (rng() - 0.49) * 0.03 * Math.min(2.5, vol);
    p = Math.max(minFloor, Number((p * (1 + step)).toFixed(price < 10 ? 3 : 2)));
    history.push(p);
  }
  history.push(price);

  const peBase = Math.max(1, asset.peBase || (asset.assetClass === 'crypto' ? 28 : 16));
  const eps = Number((price / peBase).toFixed(2));
  const shares = Math.max(1000, Math.round(asset.sharesOutstanding || 1_000_000));

  return {
    ticker: asset.ticker.toUpperCase(),
    name: asset.name,
    assetClass: asset.assetClass,
    sector: asset.sector,
    systemId: sys?.id || 'sys-0',
    linkedResources: asset.linkedResources?.length ? asset.linkedResources : ['aetherium'],
    price,
    previousPrice: history[history.length - 2] || price,
    basePrice: price,
    history,
    eps,
    peRatio: peBase,
    dividendYieldPct: Math.max(0, asset.yieldPct || 0),
    stakingApyPct: asset.assetClass === 'crypto' ? Math.max(0, asset.yieldPct || 0) : undefined,
    volatility: vol,
    networkName: asset.networkName || (asset.assetClass === 'crypto' ? 'Custom L1' : undefined),
    maxSupply: asset.assetClass === 'crypto' ? shares : undefined,
    sharesOutstanding: shares,
    marketCap: Math.round(price * shares),
    shortInterestPct: Number((2.5 + rng() * 6.5).toFixed(1)),
    aiNetFlow: 0,
    lastAiAction: undefined,
    customCreated: true,
    customAssetId: asset.id,
    createdBy: asset.createdBy,
    description: asset.description || 'Admin-launched galactic market asset.',
  };
}

export function mergeCustomMarketAssets(
  currentListings: StockListing[],
  customAssets: CustomMarketAsset[],
  systems: StarSystem[],
): StockListing[] {
  const byTicker = new Map(currentListings.map((s) => [s.ticker, s]));
  for (const asset of customAssets) {
    if (!asset.published) continue;
    const ticker = asset.ticker.toUpperCase();
    if (!byTicker.has(ticker)) {
      byTicker.set(ticker, buildListingFromCustomAsset(asset, systems));
    }
  }
  return Array.from(byTicker.values());
}

export function applyAdminMarketCatalyst(
  stocks: StockListing[],
  ticker: string,
  pctDelta: number,
  headline?: string,
): StockListing[] {
  return stocks.map((s) => {
    if (s.ticker !== ticker) return s;
    const minFloor = s.assetClass === 'crypto' ? 0.05 : 1;
    const decimals = s.price < 10 ? 3 : 2;
    const nextPrice = Math.max(minFloor, Number((s.price * (1 + pctDelta)).toFixed(decimals)));
    return {
      ...s,
      previousPrice: s.price,
      price: nextPrice,
      history: [...s.history.slice(-19), nextPrice],
      marketCap: Math.round(nextPrice * s.sharesOutstanding),
      lastAiAction:
        headline ||
        `Admin catalyst ${pctDelta >= 0 ? '+' : ''}${Math.round(pctDelta * 100)}% market shock`,
    };
  });
}

export function generateInitialStocks(
  systems: StarSystem[],
  universeSeed: string,
  customAssets: CustomMarketAsset[] = [],
): StockListing[] {
  const seed = universeSeed.split('').reduce((a, c) => a * 37 + c.charCodeAt(0), 97);
  const rng = createRng(seed);

  const builtIn: StockListing[] = STOCK_TEMPLATES.map((tpl, idx) => {
    const sys = systems[idx % systems.length] || systems[0];
    const isStable = tpl.volatility <= 0.2;
    const startMult = isStable ? 0.995 + rng() * 0.01 : 0.92 + rng() * 0.16;
    const decimals = tpl.basePrice < 10 ? 3 : 2;
    const minFloor = tpl.assetClass === 'crypto' ? 0.05 : 4;
    const price = Math.max(minFloor, Number((tpl.basePrice * startMult).toFixed(decimals)));
    const history: number[] = [];
    let p = price * (isStable ? 0.998 + rng() * 0.004 : 0.94 + rng() * 0.08);
    for (let h = 0; h < 12; h++) {
      const step = isStable ? (rng() - 0.5) * 0.004 : (rng() - 0.485) * 0.032 * Math.min(2.2, tpl.volatility);
      p = Math.max(minFloor, Number((p * (1 + step)).toFixed(decimals)));
      history.push(p);
    }
    history.push(price);
    const eps = Number((price / tpl.peBase).toFixed(2));
    const marketCap = Math.round(price * tpl.sharesOutstanding);

    return {
      ticker: tpl.ticker,
      name: tpl.name,
      assetClass: tpl.assetClass,
      sector: tpl.sector,
      systemId: sys.id,
      linkedResources: tpl.linkedResources,
      price,
      previousPrice: history[history.length - 2] || price,
      basePrice: tpl.basePrice,
      history,
      eps,
      peRatio: tpl.peBase,
      dividendYieldPct: tpl.dividendYieldPct,
      stakingApyPct: tpl.assetClass === 'crypto' ? tpl.dividendYieldPct : undefined,
      volatility: tpl.volatility,
      networkName: tpl.networkName,
      maxSupply: tpl.maxSupply,
      sharesOutstanding: tpl.sharesOutstanding,
      marketCap,
      shortInterestPct: Number((isStable ? 0.6 + rng() * 0.8 : 2.2 + rng() * 6.8).toFixed(1)),
      aiNetFlow: 0,
      lastAiAction: undefined,
      description: tpl.description,
    };
  });

  return mergeCustomMarketAssets(builtIn, customAssets, systems);
}

export const SHORT_BORROW_FEE_PCT_PER_TICK = 0.0035; // 0.35% per 20s tick

export function updateStocksOnTick(
  stocks: StockListing[],
  systems: StarSystem[],
  portfolio: Record<string, StockPosition>,
  tickCount: number,
  citizens: PlanetaryCitizen[] = [],
): {
  nextStocks: StockListing[];
  dividendPayout: number;
  shortBorrowFees: number;
  marginCallCreditsReturned: number;
  nextPortfolio: Record<string, StockPosition>;
  aiTrades: AiStockTradeEvent[];
  marginCallEvents: string[];
} {
  const rng = createRng(tickCount * 48271 + 1337);
  const sysMap = new Map(systems.map((s) => [s.id, s]));
  let dividendPayout = 0;
  let shortBorrowFees = 0;
  let marginCallCreditsReturned = 0;
  const aiTrades: AiStockTradeEvent[] = [];
  const marginCallEvents: string[] = [];

  // Clone portfolio cleanly so margin calls / borrow fees mutate immutably
  const nextPortfolio: Record<string, StockPosition> = {};
  for (const [k, v] of Object.entries(portfolio || {})) {
    nextPortfolio[k] = { ...v };
  }

  const nextStocks = stocks.map((stock, sIdx) => {
    const sys = sysMap.get(stock.systemId) || systems[0];
    const assetClass: MarketAssetClass = stock.assetClass || 'stock';
    const isCrypto = assetClass === 'crypto';
    const vol = Math.max(0.12, Math.min(4.5, stock.volatility ?? (isCrypto ? 1.85 : 1.0)));
    const isStablecoin = isCrypto && vol <= 0.22;

    // Fundamental driver: average linked commodity price ratio vs base price
    let commodityRatioSum = 0;
    for (const rId of stock.linkedResources) {
      const resInfo = RESOURCES[rId];
      if (!resInfo) continue;
      const livePrice = sys.marketState?.[rId]?.price || sys.marketPrices[rId] || resInfo.basePrice;
      commodityRatioSum += livePrice / Math.max(1, resInfo.basePrice);
    }
    const avgCommodityRatio = commodityRatioSum / Math.max(1, stock.linkedResources.length);
    const gdpBoost = sys.growthMultiplier || 1;
    const fundamentalTarget = isStablecoin
      ? stock.basePrice
      : stock.basePrice * avgCommodityRatio * (0.85 + gdpBoost * 0.18);
    const valuationGap = (fundamentalTarget - stock.price) / Math.max(0.5, stock.price);

    let shortInterestPct = stock.shortInterestPct ?? 4.5;
    let aiNetFlow = 0;
    let lastAiAction: string | undefined = stock.lastAiAction;

    // AI Planetary Citizens actively trade stocks, crypto coins, ETFs & custom admin assets
    const aiParticipationChance = isStablecoin ? 0.25 : isCrypto ? 0.72 : 0.62;
    if (citizens.length > 0 && rng() < aiParticipationChance) {
      const trader = citizens[Math.floor(rng() * citizens.length)];
      const baseLots = Math.max(
        isCrypto && stock.price < 5 ? 120 : 15,
        Math.round((trader.capital / Math.max(0.25, stock.price)) * (0.04 + rng() * 0.08)),
      );
      const shares = Math.min(isCrypto && stock.price < 5 ? 25_000 : 2_500, baseLots);

      let action: AiStockTradeEvent['action'];
      let reason: string;

      if (shortInterestPct > (isCrypto ? 11.5 : 13.5) && (valuationGap > 0.03 || (isCrypto && rng() < 0.45)) && rng() < 0.65) {
        // Short squeeze: AI bears rush to cover as momentum/fundamentals turn bullish
        action = 'cover';
        reason = isCrypto ? 'crypto short squeeze' : 'short squeeze cover';
        aiNetFlow += Math.round(shares * 1.4);
        shortInterestPct = Math.max(1.0, shortInterestPct - (1.2 + rng() * 1.8));
      } else if (valuationGap < -0.07 || (!isCrypto && stock.peRatio > 24 && rng() < 0.55) || (isCrypto && !isStablecoin && rng() < 0.28)) {
        // Overvalued stock or overextended crypto pump attracts AI short sellers or profit takers
        if (trader.role === 'industrialist' || trader.role === 'merchant' || rng() < 0.54) {
          action = 'short';
          reason = isCrypto
            ? stock.sector === 'Meme'
              ? 'shorting meme pump'
              : 'betting on token pullback'
            : stock.peRatio > 24
              ? `high P/E (${stock.peRatio.toFixed(0)}×)`
              : 'above fundamental value';
          aiNetFlow -= shares;
          shortInterestPct = Math.min(30, shortInterestPct + (0.7 + rng() * 1.2));
        } else {
          action = 'sell';
          reason = isCrypto ? 'taking crypto profits' : 'taking profits on rally';
          aiNetFlow -= shares;
        }
      } else if (valuationGap > 0.04 || rng() < 0.56) {
        action = 'buy';
        reason = isStablecoin
          ? 'parking cash in stablecoin'
          : isCrypto
            ? stock.sector === 'Meme'
              ? 'meme momentum FOMO'
              : (stock.stakingApyPct || stock.dividendYieldPct) > 4
                ? `${(stock.stakingApyPct || stock.dividendYieldPct).toFixed(1)}% staking yield farm`
                : 'accumulating digital reserve'
            : valuationGap > 0.06
              ? 'undervalued vs sector commodities'
              : `${stock.dividendYieldPct.toFixed(1)}% dividend accumulation`;
        aiNetFlow += shares;
      } else {
        action = rng() < 0.5 ? 'sell' : 'short';
        reason =
          action === 'short'
            ? isCrypto
              ? 'hedging crypto volatility'
              : 'hedging sector slowdown'
            : 'rebalancing portfolio';
        aiNetFlow -= shares;
        if (action === 'short') {
          shortInterestPct = Math.min(30, shortInterestPct + 0.5);
        }
      }

      const unitLabel = isCrypto ? 'coins' : 'sh';
      const verb =
        action === 'buy'
          ? 'bought'
          : action === 'sell'
            ? 'sold'
            : action === 'short'
              ? 'shorted'
              : 'covered';
      lastAiAction = `${trader.name} ${verb} ${shares.toLocaleString()} ${unitLabel} (${reason})`;

      aiTrades.push({
        id: `ait_${tickCount}_${sIdx}_${Math.floor(rng() * 9999)}`,
        tick: tickCount,
        traderName: trader.name,
        traderRole: trader.role,
        planetName: trader.planetName,
        ticker: stock.ticker,
        assetClass,
        action,
        shares,
        price: stock.price,
        reason,
      });
    }

    // Smooth mean-reversion toward fundamentals + AI order flow + volatility-scaled market noise
    const pullWeight = isStablecoin ? 0.55 : isCrypto ? 0.08 : 0.14;
    const pull = valuationGap * pullWeight;
    const flowDenom = isCrypto && stock.price < 5 ? 18_000 : 1_800;
    const aiPressure = Math.max(
      -0.05 * vol,
      Math.min(0.055 * vol, (aiNetFlow / flowDenom) * 0.028 * Math.min(2.2, vol)),
    );
    const noise = (rng() - 0.488) * 0.052 * vol;
    const maxDown = isStablecoin ? -0.008 : Math.max(-0.22, -0.085 * vol);
    const maxUp = isStablecoin ? 0.008 : Math.min(0.26, 0.095 * vol);
    const pctMove = Math.max(maxDown, Math.min(maxUp, pull + aiPressure + noise));

    const minFloor = isCrypto ? 0.05 : 1;
    const decimals = stock.price < 1 ? 4 : stock.price < 10 ? 3 : 2;
    const nextPrice = Math.max(minFloor, Number((stock.price * (1 + pctMove)).toFixed(decimals)));

    const eps = Math.max(
      0.05,
      Number(((fundamentalTarget / Math.max(8, stock.peRatio)) * 0.35 + stock.eps * 0.65).toFixed(2)),
    );
    const peRatio = Number(Math.max(4, Math.min(95, nextPrice / Math.max(0.05, eps))).toFixed(1));
    const history = [...stock.history.slice(-19), nextPrice];

    const pos = nextPortfolio[stock.ticker];
    if (pos) {
      // 1. Long shares/coins earn recurring dividends or staking APY rewards
      const yieldRate = isCrypto ? (stock.stakingApyPct ?? stock.dividendYieldPct) : stock.dividendYieldPct;
      if (pos.shares > 0 && yieldRate > 0) {
        const holdingValue = pos.shares * nextPrice;
        const tickYield = Math.round((holdingValue * (yieldRate / 100)) / 90);
        dividendPayout += Math.max(1, tickYield);
      }

      // 2. Short positions pay borrow fee & face automatic margin call if losses approach collateral
      const shortShares = pos.shortShares || 0;
      const shortEntry = pos.shortAvgEntry || nextPrice;
      let shortCollateral = pos.shortCollateral || 0;

      if (shortShares > 0) {
        const borrowFee = Math.max(1, Math.round(shortShares * nextPrice * SHORT_BORROW_FEE_PCT_PER_TICK));
        shortBorrowFees += borrowFee;
        shortCollateral = Math.max(0, shortCollateral - borrowFee);

        const unrealizedShortPnl = (shortEntry - nextPrice) * shortShares;
        const remainingEquity = shortCollateral + unrealizedShortPnl;

        if (remainingEquity <= Math.max(10, shortCollateral * 0.15)) {
          // Margin Call: automatically cover short to prevent negative balance
          const returned = Math.max(0, Math.round(remainingEquity));
          marginCallCreditsReturned += returned;
          marginCallEvents.push(
            `Margin Call on ${stock.ticker}: ${shortShares} short auto-covered at ${formatAssetPrice(nextPrice)} CR`,
          );
          pos.shortShares = 0;
          pos.shortAvgEntry = 0;
          pos.shortCollateral = 0;
          if (pos.shares <= 0) {
            delete nextPortfolio[stock.ticker];
          }
        } else {
          pos.shortCollateral = shortCollateral;
        }
      }
    }

    return {
      ...stock,
      previousPrice: stock.price,
      price: nextPrice,
      history,
      eps,
      peRatio,
      shortInterestPct: Number(shortInterestPct.toFixed(1)),
      aiNetFlow,
      lastAiAction,
      marketCap: Math.round(nextPrice * stock.sharesOutstanding),
    };
  });

  return {
    nextStocks,
    dividendPayout,
    shortBorrowFees,
    marginCallCreditsReturned,
    nextPortfolio,
    aiTrades,
    marginCallEvents,
  };
}

export function applyStockTradePriceImpact(
  stocks: StockListing[],
  ticker: string,
  deltaShares: number, // positive = buy or cover, negative = sell or short
  isShortOrder = false,
): StockListing[] {
  return stocks.map((s) => {
    if (s.ticker !== ticker) return s;
    const isCrypto = s.assetClass === 'crypto';
    const vol = Math.max(0.15, Math.min(3.5, s.volatility ?? (isCrypto ? 1.8 : 1.0)));
    const denom = isCrypto && s.price < 5 ? 18_000 : 2_500;
    const impact = Math.max(-0.065 * vol, Math.min(0.065 * vol, (deltaShares / denom) * 0.016 * vol));
    const minFloor = isCrypto ? 0.05 : 1;
    const decimals = s.price < 1 ? 4 : s.price < 10 ? 3 : 2;
    const nextPrice = Math.max(minFloor, Number((s.price * (1 + impact)).toFixed(decimals)));
    let nextShortInterest = s.shortInterestPct ?? 4.5;
    if (isShortOrder) {
      const siDelta = (-deltaShares / (isCrypto && s.price < 5 ? 12_000 : 1_500)) * 0.9;
      nextShortInterest = Math.max(0.5, Math.min(35, Number((nextShortInterest + siDelta).toFixed(1))));
    }
    return {
      ...s,
      price: nextPrice,
      shortInterestPct: nextShortInterest,
      marketCap: Math.round(nextPrice * s.sharesOutstanding),
    };
  });
}

// ============================================================================
// 4. MERCENARY ARMIES & AUTOMATED PIRATE RAID DEFENSE
// ============================================================================

export const MERCENARY_UNITS: Record<
  MercenaryUnitId,
  {
    id: MercenaryUnitId;
    name: string;
    hireCost: number;
    upkeepPerMin: number;
    defensePower: number;
    role: string;
    description: string;
  }
> = {
  recon_escort: {
    id: 'recon_escort',
    name: 'Recon Escort Wing',
    hireCost: 3_500,
    upkeepPerMin: 95,
    defensePower: 18,
    role: 'Light Convoy Guard',
    description: 'Agile interceptors screening freighters against opportunistic raiders.',
  },
  freighter_guard: {
    id: 'freighter_guard',
    name: 'Armored Cargo Corvettes',
    hireCost: 22_000,
    upkeepPerMin: 520,
    defensePower: 95,
    role: 'Trade Lane Security',
    description: 'Shielded gunships escorting bullion shipments and station deliveries.',
  },
  orbital_frigate: {
    id: 'orbital_frigate',
    name: 'Orbital Defense Frigate',
    hireCost: 145_000,
    upkeepPerMin: 2_800,
    defensePower: 460,
    role: 'Sector Patrol',
    description: 'Capital escort vessel deterring organized Obsidian Syndicate raiding fleets.',
  },
  planetary_legion: {
    id: 'planetary_legion',
    name: 'Planetary Garrison Legion',
    hireCost: 850_000,
    upkeepPerMin: 14_500,
    defensePower: 2_400,
    role: 'Planetary Army',
    description: 'Full mechanized surface & orbital defense force safeguarding billion-credit worlds.',
  },
};

export function createDefaultMercenaryState(): MercenaryState {
  return {
    units: {
      recon_escort: 0,
      freighter_guard: 0,
      orbital_frigate: 0,
      planetary_legion: 0,
    },
    cargoAllocationPct: 50,
    raidLog: [],
    raidsRepelled: 0,
    raidsSuffered: 0,
  };
}

export function calculateMercenaryTotals(merc?: MercenaryState): {
  totalUnits: number;
  totalPower: number;
  cargoPower: number;
  planetPower: number;
  upkeepPerMin: number;
} {
  const m = merc || createDefaultMercenaryState();
  let totalUnits = 0;
  let totalPower = 0;
  let upkeepPerMin = 0;
  for (const spec of Object.values(MERCENARY_UNITS)) {
    const qty = Math.max(0, m.units[spec.id] || 0);
    totalUnits += qty;
    totalPower += qty * spec.defensePower;
    upkeepPerMin += qty * spec.upkeepPerMin;
  }
  const cargoShare = Math.max(0, Math.min(100, m.cargoAllocationPct ?? 50)) / 100;
  const cargoPower = Math.round(totalPower * cargoShare);
  const planetPower = totalPower - cargoPower;
  return { totalUnits, totalPower, cargoPower, planetPower, upkeepPerMin };
}

export function resolveAutomatedPirateRaid(params: {
  profile: PilotProfile;
  currentSystem: StarSystem;
  tickCount: number;
}): {
  raidEvent: PirateRaidEvent | null;
  creditDelta: number;
  nextMercenaries: MercenaryState;
} {
  const { profile, currentSystem, tickCount } = params;
  const merc = profile.mercenaries || createDefaultMercenaryState();

  // Protect 0-CR beginners: raiders only target players once they have meaningful wealth/assets
  const ownedAssetCount =
    (profile.realEstate?.length || 0) +
    Object.keys(profile.ownedStations || {}).length +
    Object.keys(profile.ownedPlanets || {}).length;
  const cargoValue = Object.entries(profile.inventory || {}).reduce(
    (sum, [rId, qty]) => sum + (RESOURCES[rId as ResourceId]?.basePrice || 0) * (qty || 0),
    0,
  );
  const exposedWealth = profile.credits + cargoValue + ownedAssetCount * 35_000;
  if (exposedWealth < 8_000) {
    return { raidEvent: null, creditDelta: 0, nextMercenaries: merc };
  }

  // Trigger roughly every ~3-5 minutes depending on sector danger
  const rng = createRng(tickCount * 9187 + currentSystem.seed);
  const raidChance = 0.045 + currentSystem.dangerLevel * 0.025;
  if (rng() > raidChance) {
    return { raidEvent: null, creditDelta: 0, nextMercenaries: merc };
  }

  const { cargoPower, planetPower } = calculateMercenaryTotals(merc);
  const targetPlanet = ownedAssetCount > 0 && rng() > 0.48;
  const targetType: 'cargo' | 'planet' = targetPlanet ? 'planet' : 'cargo';
  const targetName = targetPlanet
    ? Object.values(profile.ownedPlanets || {})[0]?.name ||
      profile.realEstate?.[0]?.planetName ||
      currentSystem.planets[0]?.name ||
      currentSystem.name
    : `${currentSystem.name} Cargo Lane`;

  // Pirate raid strength scales with danger level & player wealth
  const wealthScale = Math.min(2_600, Math.round(Math.pow(exposedWealth / 1000, 0.56) * 8));
  const pirateStrength = Math.max(
    14,
    Math.round((16 + currentSystem.dangerLevel * 18 + wealthScale) * (0.78 + rng() * 0.44)),
  );
  const defenseStrength = targetType === 'planet' ? planetPower : cargoPower;

  let outcome: PirateRaidEvent['outcome'];
  let creditImpact = 0;
  let summary = '';

  if (defenseStrength >= pirateStrength) {
    outcome = 'repelled';
    creditImpact = Math.round(pirateStrength * 38 + 450);
    summary = `Mercenaries repelled pirates at ${targetName} (+${formatCredits(creditImpact)} CR salvage)`;
  } else if (defenseStrength >= pirateStrength * 0.45) {
    outcome = 'mitigated';
    const loss = Math.min(Math.round(profile.credits * 0.03), Math.round((pirateStrength - defenseStrength) * 28));
    creditImpact = -Math.max(120, loss);
    summary = `Escorts blunted a raid at ${targetName} (${formatCredits(creditImpact)} CR minor loss)`;
  } else {
    outcome = 'breached';
    const loss = Math.min(Math.round(profile.credits * 0.08), Math.round(pirateStrength * 55));
    creditImpact = -Math.max(250, loss);
    summary = `Pirates raided undefended ${targetName} (${formatCredits(creditImpact)} CR lost — hire mercenaries)`;
  }

  const raidEvent: PirateRaidEvent = {
    id: `raid_${tickCount}_${Math.floor(rng() * 9999)}`,
    tick: tickCount,
    targetType,
    targetName,
    pirateStrength,
    defenseStrength,
    outcome,
    creditImpact,
    summary,
  };

  const nextMercenaries: MercenaryState = {
    ...merc,
    raidLog: [raidEvent, ...(merc.raidLog || [])].slice(0, 12),
    raidsRepelled: (merc.raidsRepelled || 0) + (outcome === 'repelled' ? 1 : 0),
    raidsSuffered: (merc.raidsSuffered || 0) + (outcome === 'repelled' ? 0 : 1),
  };

  return { raidEvent, creditDelta: creditImpact, nextMercenaries };
}

// ============================================================================
// 5. ECONOMIC MOBILITY: ZERO-CAPITAL GIGS, EXPENSES & TEMPTATIONS
// ============================================================================

export interface LocalGigSpec {
  id: string;
  title: string;
  payCredits: number;
  cooldownSec: number;
  category: 'Labor' | 'Agriculture' | 'Logistics';
  description: string;
  bonusResource?: ResourceId;
}

export const LOCAL_GIGS: LocalGigSpec[] = [
  {
    id: 'gig_dock_loader',
    title: 'Colony Dock Cargo Shift',
    payCredits: 120,
    cooldownSec: 8,
    category: 'Labor',
    description: 'Unload incoming mineral pods at the landing pad for immediate starter wages.',
  },
  {
    id: 'gig_farm_hand',
    title: 'Hydro-Farm Harvest Shift',
    payCredits: 175,
    cooldownSec: 12,
    category: 'Agriculture',
    description: 'Assist local growers with irrigation lines and take home spare grain.',
    bonusResource: 'solar_grain',
  },
  {
    id: 'gig_ore_assay',
    title: 'Mineral Assay Runner',
    payCredits: 260,
    cooldownSec: 16,
    category: 'Logistics',
    description: 'Deliver copper and quartz core samples to the planetary refinery desk.',
    bonusResource: 'copper_ore',
  },
  {
    id: 'gig_ledger_clerk',
    title: 'Exchange Audit & Tally',
    payCredits: 390,
    cooldownSec: 22,
    category: 'Logistics',
    description: 'Verify commodity manifests for Kestrel trade brokers.',
  },
];

export interface TemptationSpec {
  id: string;
  name: string;
  kind: 'one_time' | 'subscription';
  cost: number;
  recurringPerMin: number;
  tag: string;
  description: string;
  econLesson: string;
}

export const LIFESTYLE_TEMPTATIONS: TemptationSpec[] = [
  {
    id: 'sub_espresso',
    name: 'Nebula Artisanal Espresso Club',
    kind: 'subscription',
    cost: 60,
    recurringPerMin: 55,
    tag: 'Daily Indulgence',
    description: 'Premium roasted space-beans delivered to your pod every cycle. Delicious, zero return.',
    econLesson: 'Small daily recurring habits quietly compound into thousands in lost investment capital.',
  },
  {
    id: 'sub_holostream',
    name: 'Holo-Stream Ultra 8K Pass',
    kind: 'subscription',
    cost: 120,
    recurringPerMin: 110,
    tag: 'Subscription Creep',
    description: 'Unlimited galactic sports & entertainment feeds in your living pod.',
    econLesson: 'Subscriptions raise fixed monthly burn rate even when you forget to use them.',
  },
  {
    id: 'sub_vip_lounge',
    name: 'VIP Orbital Sky-Lounge Membership',
    kind: 'subscription',
    cost: 1_500,
    recurringPerMin: 480,
    tag: 'Status Burn',
    description: 'Velvet-rope access to gilded station lounges with prestige bragging rights.',
    econLesson: 'Lifestyle inflation rises alongside income unless you intentionally cap recurring wants.',
  },
  {
    id: 'item_sneakers',
    name: 'Limited-Edition Gravity Sneakers',
    kind: 'one_time',
    cost: 1_800,
    recurringPerMin: 0,
    tag: 'Impulse Buy',
    description: 'Hyped collector boots that lose 90% of value the moment you walk outside.',
    econLesson: 'Depreciating consumer goods feel exciting today but generate $0 future cash flow.',
  },
  {
    id: 'item_gold_rims',
    name: 'Chrome-Gold Rover Rims & LED Underglow',
    kind: 'one_time',
    cost: 5_400,
    recurringPerMin: 0,
    tag: 'Vanity Flex',
    description: 'Turn heads around the colony outpost—zero speed or cargo benefit.',
    econLesson: 'The same 5,400 CR buys a Hydroponic Cabin upgrade or 300 shares of SolarGrain.',
  },
  {
    id: 'item_holowatch',
    name: 'Chrono-Diamond Holo-Watch',
    kind: 'one_time',
    cost: 28_000,
    recurringPerMin: 0,
    tag: 'Luxury Flex',
    description: 'Tells the exact same galactic time as your ship HUD, wrapped in rare crystal.',
    econLesson: 'True wealth is the assets you keep—not the luxury symbols you spend cash on.',
  },
  {
    id: 'item_yacht_suite',
    name: 'Gilded Pleasure Yacht Trim Kit',
    kind: 'one_time',
    cost: 240_000,
    recurringPerMin: 0,
    tag: 'Status Splurge',
    description: 'Marble bar & velvet cabin decor for pure status flexing across the sector.',
    econLesson: 'Compare depreciating status purchases against an income-producing Market Arcade.',
  },
];

export const ORBITAL_SPIN_COST = 500;

export function rollOrbitalSpin(playIndex: number): {
  payout: number;
  label: string;
} {
  // Deliberate negative expected value (~76% RTP) to teach house edge & expected value
  const r = createRng(Date.now() ^ (playIndex * 7919))();
  if (r < 0.56) return { payout: 0, label: 'Empty Capsule — House Wins' };
  if (r < 0.84) return { payout: 250, label: 'Half Rebate (+250 CR)' };
  if (r < 0.96) return { payout: 900, label: 'Lucky Hit (+900 CR)' };
  return { payout: 3_200, label: 'Rare Jackpot (+3,200 CR)!' };
}

export function createDefaultLifestyleState(): LifestyleState {
  return {
    unpaidBills: 0,
    activeSubscriptions: [],
    ownedTemptations: [],
    totalTemptationSpent: 0,
    opportunityCostEstimate: 0,
    gigsCompleted: 0,
    lastExpensesPerMin: 0,
    lastPassiveIncomePerMin: 0,
    spinPlays: 0,
  };
}

export function calculateRecurringExpensesPerMin(profile: PilotProfile): {
  podUtilities: number;
  foodRations: number;
  shipMaintenance: number;
  realEstateUpkeep: number;
  subscriptions: number;
  mercenaryPayroll: number;
  totalPerMin: number;
  selfSufficientFood: boolean;
} {
  const home = profile.homeProperty;
  const podSpec =
    home && !home.sold
      ? POD_TIER_SPECS[Math.min(POD_TIER_SPECS.length - 1, Math.max(0, home.podTier - 1))]
      : null;

  const rawUtilities = podSpec ? podSpec.utilityPerMin : 40; // Renting temporary station quarters if pod sold
  const podUtilities = home?.hasSolarArray ? Math.round(rawUtilities * 0.4) : rawUtilities;

  // Growing or holding your own food eliminates daily ration grocery bills!
  const heldFoodQty = FOOD_RESOURCE_IDS.reduce((sum, id) => sum + (profile.inventory?.[id] || 0), 0);
  const hasGrowingCrops = Boolean(home && !home.sold && home.cropPlots.some((p) => p.cropId));
  const selfSufficientFood = heldFoodQty >= 2 || hasGrowingCrops;
  const foodRations = selfSufficientFood ? 0 : 28;

  const shipTierSum =
    (profile.ship.weaponLevel +
      profile.ship.shieldLevel +
      profile.ship.engineLevel +
      profile.ship.hullLevel +
      profile.ship.cargoLevel) -
    5;
  const chassisBase =
    profile.ship.chassis === 'freighter'
      ? 140
      : profile.ship.chassis === 'cruiser'
        ? 90
        : profile.ship.chassis === 'explorer'
          ? 45
          : 15;
  const shipMaintenance = chassisBase + Math.max(0, shipTierSum) * 14;

  const realEstateUpkeep = (profile.realEstate || []).reduce(
    (sum, h) => sum + calculateRealEstateRentPerMin(h, 1).upkeep,
    0,
  );

  const activeSubs = profile.lifestyle?.activeSubscriptions || [];
  const subscriptions = activeSubs.reduce((sum, id) => {
    const spec = LIFESTYLE_TEMPTATIONS.find((t) => t.id === id);
    return sum + (spec ? spec.recurringPerMin : 0);
  }, 0);

  const mercenaryPayroll = calculateMercenaryTotals(profile.mercenaries).upkeepPerMin;

  const totalPerMin =
    podUtilities + foodRations + shipMaintenance + realEstateUpkeep + subscriptions + mercenaryPayroll;

  return {
    podUtilities,
    foodRations,
    shipMaintenance,
    realEstateUpkeep,
    subscriptions,
    mercenaryPayroll,
    totalPerMin,
    selfSufficientFood,
  };
}

export function calculateNetWorthAndMobility(
  profile: PilotProfile,
  systems: StarSystem[],
  stocks: StockListing[],
  reinvestBonus: number,
): {
  cash: number;
  inventoryValue: number;
  stocksValue: number;
  realEstateValue: number;
  macroAssetsValue: number;
  loansValue: number;
  unpaidBills: number;
  netWorth: number;
  passiveIncomePerMin: number;
  expensesPerMin: number;
  netCashFlowPerMin: number;
  stageName: string;
  nextStageName: string | null;
  nextStageTarget: number | null;
  stageProgressPct: number;
  financiallyIndependent: boolean;
} {
  const planetById = new Map<string, PlanetData>();
  for (const s of systems) {
    for (const p of s.planets) planetById.set(p.id, p);
  }
  const stockMap = new Map(stocks.map((s) => [s.ticker, s]));

  const cash = Math.max(0, Math.round(profile.credits || 0));
  const inventoryValue = Object.entries(profile.inventory || {}).reduce(
    (sum, [id, qty]) => sum + (RESOURCES[id as ResourceId]?.basePrice || 0) * (qty || 0),
    0,
  );
  const stocksValue = Object.values(profile.stockPortfolio || {}).reduce((sum, pos) => {
    const st = stockMap.get(pos.ticker);
    const livePrice = st?.price || pos.avgCost || pos.shortAvgEntry || 0;
    const longVal = Math.round(livePrice * Math.max(0, pos.shares || 0));
    const shortShares = Math.max(0, pos.shortShares || 0);
    const shortEquity =
      shortShares > 0
        ? Math.max(
            0,
            Math.round((pos.shortCollateral || 0) + ((pos.shortAvgEntry || livePrice) - livePrice) * shortShares),
          )
        : 0;
    return sum + longVal + shortEquity;
  }, 0);

  const homeVal = profile.homeProperty
    ? appraiseHomeProperty(profile.homeProperty, planetById.get(profile.homeProperty.planetId))
    : 0;
  const propsVal = (profile.realEstate || []).reduce(
    (sum, h) => sum + appraiseRealEstateHolding(h, planetById.get(h.planetId)),
    0,
  );
  const realEstateValue = homeVal + propsVal;

  const macroAssetsValue =
    Object.values(profile.ownedStations || {}).reduce((s, a) => s + a.purchasePrice, 0) +
    Object.values(profile.ownedPlanets || {}).reduce((s, a) => s + a.purchasePrice, 0);

  const loansValue = (profile.loans || [])
    .filter((l) => l.status === 'active')
    .reduce((sum, l) => sum + l.remainingBalance, 0);

  const unpaidBills = Math.max(0, Math.round(profile.lifestyle?.unpaidBills || 0));
  const netWorth = Math.max(
    0,
    cash + inventoryValue + stocksValue + realEstateValue + macroAssetsValue + loansValue - unpaidBills,
  );

  // Passive income per minute (gross rent + dividends + seized enterprises + station/planet taxes)
  const realEstateRentPerMin = (profile.realEstate || []).reduce(
    (sum, h) => sum + calculateRealEstateRentPerMin(h, reinvestBonus).grossRent,
    0,
  );
  const stockDivPerMin = Object.values(profile.stockPortfolio || {}).reduce((sum, pos) => {
    const st = stockMap.get(pos.ticker);
    if (!st || pos.shares <= 0) return sum;
    return sum + Math.round(((pos.shares * st.price * (st.dividendYieldPct / 100)) / 90) * 3);
  }, 0);
  const seizedPerMin = Math.round(
    (profile.seizedEnterprises || []).reduce((sum, e) => sum + e.incomePerMin, 0) * reinvestBonus,
  );
  const macroTaxPerMin =
    Object.values(profile.ownedStations || {}).reduce(
      (sum, st) => sum + calculateAssetYieldPerMin(st, reinvestBonus).total,
      0,
    ) +
    Object.values(profile.ownedPlanets || {}).reduce(
      (sum, pl) => sum + calculateAssetYieldPerMin(pl, reinvestBonus).total,
      0,
    );

  const passiveIncomePerMin = realEstateRentPerMin + stockDivPerMin + seizedPerMin + macroTaxPerMin;
  const expensesPerMin = calculateRecurringExpensesPerMin(profile).totalPerMin;
  const netCashFlowPerMin = passiveIncomePerMin - expensesPerMin;

  const STAGES = [
    { name: 'Zero-Start Earner', min: 0 },
    { name: 'Self-Sufficient Homesteader', min: 15_000 },
    { name: 'Active Market Investor', min: 65_000 },
    { name: 'Planetary Landlord', min: 350_000 },
    { name: 'Orbital Capitalist', min: 2_500_000 },
    { name: 'Sector Tycoon', min: 50_000_000 },
    { name: 'Planetary Sovereign', min: 1_000_000_000 },
  ];

  let idx = 0;
  for (let i = 0; i < STAGES.length; i++) {
    if (netWorth >= STAGES[i].min) idx = i;
  }
  const curStage = STAGES[idx];
  const nextStage = STAGES[idx + 1] || null;
  const stageProgressPct = nextStage
    ? Math.min(100, Math.max(0, Math.round(((netWorth - curStage.min) / (nextStage.min - curStage.min)) * 100)))
    : 100;

  return {
    cash,
    inventoryValue,
    stocksValue,
    realEstateValue,
    macroAssetsValue,
    loansValue,
    unpaidBills,
    netWorth,
    passiveIncomePerMin,
    expensesPerMin,
    netCashFlowPerMin,
    stageName: curStage.name,
    nextStageName: nextStage?.name || null,
    nextStageTarget: nextStage?.min || null,
    stageProgressPct,
    financiallyIndependent: passiveIncomePerMin > 0 && passiveIncomePerMin >= expensesPerMin,
  };
}

// ============================================================================
// 6. OPTIONAL ECONOMICS GLOSSARY (PLAIN-ENGLISH LEARNING GUIDE)
// ============================================================================

export interface GlossaryEntry {
  id: string;
  term: string;
  category: 'Personal Finance' | 'Markets' | 'Investing' | 'Macroeconomics';
  summary: string;
  formulaOrRule: string;
  inGameTip: string;
}

export const ECONOMICS_GLOSSARY: GlossaryEntry[] = [
  {
    id: 'supply_demand',
    term: 'Supply & Demand',
    category: 'Markets',
    summary: 'Prices rise when buyers want more of a good than is available (shortage) and fall when shelves are overflowing (surplus).',
    formulaOrRule: 'Price Signal ∝ Demand / Supply',
    inGameTip: 'Buy food or minerals in Surplus sectors and haul them to Shortage sectors for arbitrage profits.',
  },
  {
    id: 'economic_mobility',
    term: 'Economic Mobility',
    category: 'Personal Finance',
    summary: 'The ability to move up from zero wealth by converting early labor income into skills, productive assets, and compounding returns.',
    formulaOrRule: 'Labor Wages → Savings → Productive Assets → Passive Income',
    inGameTip: 'Start at 0 CR with gigs, foraging, and yard crops, then roll savings into real estate and dividend stocks.',
  },
  {
    id: 'cash_flow',
    term: 'Cash Flow & Financial Independence',
    category: 'Personal Finance',
    summary: 'Net Cash Flow is your recurring passive income minus recurring living and operating expenses. Positive net cash flow frees you from needing to work gigs.',
    formulaOrRule: 'Net Cash Flow = Passive Income − Recurring Expenses',
    inGameTip: 'Install a Solar Array to slash pod utilities and grow food in your yard to drop ration expenses to 0 CR.',
  },
  {
    id: 'opportunity_cost',
    term: 'Opportunity Cost',
    category: 'Personal Finance',
    summary: 'The true cost of any purchase is the next-best productive alternative you gave up by spending that money.',
    formulaOrRule: 'True Cost = Sticker Price + Foregone Compound Growth',
    inGameTip: 'Check the Temptations tab to see how much wealth impulse splurges forfeit compared to owning equities or land.',
  },
  {
    id: 'lifestyle_creep',
    term: 'Lifestyle Creep (Inflation)',
    category: 'Personal Finance',
    summary: 'When recurring spending on subscriptions and status items grows just as fast as your income, leaving you no wealthier despite earning more.',
    formulaOrRule: 'Keep Fixed Burn Rate << Passive Income Growth',
    inGameTip: 'Cancel unnecessary VIP lounge or streaming subscriptions until your dividends easily cover them.',
  },
  {
    id: 'expected_value',
    term: 'Expected Value & House Edge',
    category: 'Markets',
    summary: 'The long-run average outcome of a wager. Games of chance with negative expected value reliably transfer wealth from players to the house over time.',
    formulaOrRule: 'EV = Σ (Probability × Payout) − Entry Cost',
    inGameTip: 'The Orbital Spin crate returns ~76% on average—fun once in a while, but never a path to wealth.',
  },
  {
    id: 'stock_market_cap',
    term: 'Market Capitalization',
    category: 'Investing',
    summary: 'The total market value of a public company—not just its share price—calculated by multiplying share price by total shares outstanding.',
    formulaOrRule: 'Market Cap = Share Price × Shares Outstanding',
    inGameTip: 'A 20 CR share is not automatically "cheaper" than a 200 CR share—always compare Market Cap and P/E Ratio.',
  },
  {
    id: 'pe_ratio',
    term: 'Price-to-Earnings (P/E) Ratio',
    category: 'Investing',
    summary: 'How many credits investors are willing to pay for 1 credit of a company’s annual earnings. Low P/E suggests value; high P/E prices in faster growth.',
    formulaOrRule: 'P/E Ratio = Share Price / Earnings Per Share (EPS)',
    inGameTip: 'Compare P/E ratios inside the Stock Exchange when picking between steady bullion refiners and growth tech.',
  },
  {
    id: 'dividends',
    term: 'Dividends & Compounding',
    category: 'Investing',
    summary: 'Cash profits shared directly with stockholders every period. Reinvesting dividends into more shares creates exponential compounding.',
    formulaOrRule: 'Dividend Yield = Annual Dividend / Share Price',
    inGameTip: 'REITs like HOME and LAND pay high dividend yields that feed directly into your positive cash flow.',
  },
  {
    id: 'real_estate_equity',
    term: 'Real Estate Equity & Appreciation',
    category: 'Investing',
    summary: 'Land and buildings earn recurring rent while rising in market value as the surrounding planet’s population and GDP expand.',
    formulaOrRule: 'Total Return = Net Rental Cash Flow + Capital Appreciation',
    inGameTip: 'Expand your Home Pod & Yard or buy lots on fast-growing planets, then sell when land values appreciate.',
  },
  {
    id: 'gdp',
    term: 'Gross Domestic Product (GDP)',
    category: 'Macroeconomics',
    summary: 'The total value of all goods and services produced across an economy. A growing economy lifts wages, property prices, and corporate earnings.',
    formulaOrRule: 'GDP = Consumption + Investment + Production Exports',
    inGameTip: 'Every new Universe begins at 100B CR GDP and grows dynamically as AI citizens and players trade and invest.',
  },
  {
    id: 'collateral_interest',
    term: 'Credit Risk, Interest & Collateral',
    category: 'Investing',
    summary: 'Lenders charge interest to compensate for time and default risk; pledging collateral protects the lender if a borrower fails to repay.',
    formulaOrRule: 'Higher Interest → Higher Yield, Higher Borrower Strain',
    inGameTip: 'In the Galactic Bank, balance rates up to 10% against borrower credit ratings—and seize collateral on default.',
  },
  {
    id: 'risk_insurance',
    term: 'Security Risk & Operating Overhead',
    category: 'Macroeconomics',
    summary: 'Protecting valuable assets carries an ongoing cost. Smart operators size insurance and security spend proportionally to the wealth at risk.',
    formulaOrRule: 'Optimal Security Cost < Expected Unprotected Loss',
    inGameTip: 'Hire mercenaries only as your cargo and planetary assets grow, splitting strength between escorts and garrisons.',
  },
  {
    id: 'short_selling',
    term: 'Short Selling, Borrow Fees & Short Squeezes',
    category: 'Investing',
    summary: 'Shorting borrows shares or coins to sell now and buy back cheaper later. You profit when prices fall, but pay ongoing borrow fees and face margin calls if the asset spikes.',
    formulaOrRule: 'Short P&L = (Entry Price − Current Price) × Units − Borrow Fees',
    inGameTip: 'Watch AI citizen trade flow and short interest—high short interest can trigger a rapid short squeeze if momentum flips!',
  },
  {
    id: 'crypto_volatility',
    term: 'Crypto Volatility, Scarcity & Staking APY',
    category: 'Investing',
    summary: 'Digital tokens often carry higher volatility than blue-chip stocks because valuations hinge on network adoption, supply caps, and hype cycles rather than steady earnings. Staking locks coins to earn network APY.',
    formulaOrRule: 'Higher Volatility → Larger Potential Gains & Drawdowns',
    inGameTip: 'Compare fixed-cap ASTRA, yield-bearing CRUSD stablecoins, and volatile DOGE9 meme coins in the Crypto tab.',
  },
  {
    id: 'index_etf',
    term: 'Diversification & Index ETFs',
    category: 'Investing',
    summary: 'An Index ETF bundles many businesses into one tradeable fund, smoothing out single-company risk while capturing broad economic growth.',
    formulaOrRule: 'Diversification lowers unsystematic risk without sacrificing market growth',
    inGameTip: 'Holding GALX alongside individual stocks or crypto cushions your portfolio during single-sector crashes.',
  },
  {
    id: 'tax_laffer',
    term: 'Taxation & Economic Incentives',
    category: 'Macroeconomics',
    summary: 'Moderate tax rates fund infrastructure while keeping commerce thriving; excessive taxes drive merchants away and shrink total revenue.',
    formulaOrRule: 'Tax Revenue = Tax Rate × Economic Activity Volume',
    inGameTip: 'When you own stations or 1B CR planets, keep tax sliders in the 8%–12% sweet spot and reinvest profits.',
  },
];
