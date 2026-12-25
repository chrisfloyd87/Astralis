export type FactionId = 'aurelian' | 'vespera' | 'kestrel' | 'obsidian';

export type ShipChassisId = 'interceptor' | 'explorer' | 'cruiser' | 'freighter';

export type WeaponTypeId = 'pulse_laser' | 'plasma_repeater' | 'railgun' | 'ion_lance';

export type PlanetBiome =
  | 'verdant'
  | 'volcanic'
  | 'cryo'
  | 'bioluminescent'
  | 'megalith'
  | 'ringworld'
  | 'amber_marsh'
  | 'oceanic';

export type ResourceId =
  // Harvestable Food & Agriculture
  | 'solar_grain'
  | 'hydro_greens'
  | 'frost_berries'
  | 'reef_protein'
  | 'spiced_fungi'
  // Raw & Industrial Minerals
  | 'ferrite'
  | 'copper_ore'
  | 'lithium_salts'
  | 'cobalt_vein'
  | 'quartz_crystal'
  | 'rare_earths'
  | 'aetherium'
  | 'cryo_silica'
  | 'plasma_isotope'
  | 'void_carbon'
  | 'xeno_spores'
  // Precious Metals
  | 'silver'
  | 'gold'
  | 'platinum'
  // Refined & Advanced Components
  | 'titanium_alloy'
  | 'quantum_core'
  | 'photonic_lens'
  | 'flux_capacitor'
  | 'nanoweave'
  | 'antimatter_cell';

export type StationModuleId =
  | 'docking_ring'
  | 'ore_refinery'
  | 'trade_exchange'
  | 'defense_turrets'
  | 'research_lab'
  | 'warp_relay';

export interface FactionInfo {
  id: FactionId;
  name: string;
  ethos: string;
  color: string;
  specialty: string;
  territoryShare: number;
}

export interface MetalDeposits {
  silver: number; // 0-100 richness index
  gold: number; // 0-100 richness index
  platinum: number; // 0-100 richness index
}

export interface MarketResourceState {
  supply: number;
  demand: number;
  price: number;
  priceChangePct: number;
}

export type CitizenRole = 'prospector' | 'refiner' | 'merchant' | 'industrialist' | 'steward';

export type CreditRating = 'AAA' | 'AA' | 'A' | 'B' | 'C';

export interface PlanetaryCitizen {
  id: string;
  name: string;
  role: CitizenRole;
  planetId: string;
  planetName: string;
  systemId: string;
  creditRating: CreditRating;
  specialtyResource: ResourceId;
  consumesResource: ResourceId;
  businessName: string;
  outputPerMin: number;
  capital: number;
  suitColor: string;
}

export interface LoanCollateral {
  type: 'enterprise' | 'bullion';
  label: string;
  estimatedValue: number;
  incomePerMin?: number;
  resourceId?: ResourceId;
  quantity?: number;
}

export interface LoanOffer {
  id: string;
  borrowerId: string;
  borrowerName: string;
  borrowerRole: CitizenRole;
  creditRating: CreditRating;
  planetId: string;
  planetName: string;
  systemId: string;
  businessName: string;
  requestedPrincipal: number;
  termInstallments: number;
  baseDefaultRiskPct: number;
  purpose: string;
  collateral: LoanCollateral;
}

export interface ActiveLoan {
  id: string;
  borrowerId: string;
  borrowerName: string;
  borrowerRole: CitizenRole;
  creditRating: CreditRating;
  planetId: string;
  planetName: string;
  systemId: string;
  principal: number;
  interestRate: number; // 1 - 10%
  totalDue: number;
  remainingBalance: number;
  installmentsTotal: number;
  installmentsPaid: number;
  missedPayments: number;
  status: 'active' | 'repaid' | 'defaulted' | 'seized';
  collateral: LoanCollateral;
}

export interface SeizedEnterprise {
  id: string;
  name: string;
  planetId: string;
  planetName: string;
  systemId: string;
  incomePerMin: number;
  specialtyResource: ResourceId;
  seizedFrom: string;
}

export interface EconomySnapshot {
  systemGrowth: Record<string, number>;
  gdpMultiplier: number;
}

export interface PlanetData {
  id: string;
  systemId: string;
  name: string;
  biome: PlanetBiome;
  biomeLabel: string;
  radius: number;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  position: [number, number, number];
  gravity: number;
  temperatureC: number;
  hasRings: boolean;
  primaryColor: string;
  secondaryColor: string;
  atmosphereColor: string;
  resources: ResourceId[];
  metalDeposits: MetalDeposits;
  dangerLevel: number;
  description: string;
  purchasePrice: number; // Starting at 50,000,000 CR
  baseMiningOutput: number; // Base CR/min from mining output before tax
  baseTradeOutput: number; // Base CR/min from goods sold before tax
  population: number; // Growing planetary inhabitants
  growthMultiplier: number; // Starts at 1.00, grows with economy
}

export interface OwnedAssetTerms {
  id: string;
  name: string;
  systemId: string;
  purchasePrice: number;
  taxRate: number; // 1 - 20%
  reinvestLevel: number; // 0 - 10 economic reinvestment upgrades
  baseMiningOutput: number;
  baseTradeOutput: number;
}

export interface StarSystem {
  id: string;
  name: string;
  seed: number;
  starType: string;
  starColor: string;
  starRadius: number;
  galaxyCoords: [number, number];
  factionId: FactionId;
  factionControl: Record<FactionId, number>;
  economyType: 'mining' | 'science' | 'trade' | 'frontier' | 'black_market';
  dangerLevel: number;
  planets: PlanetData[];
  asteroidCount: number;
  marketPrices: Record<ResourceId, number>;
  marketState: Record<ResourceId, MarketResourceState>;
  sectorGdp: number; // Portion of the ~100 Trillion CR galaxy economy (growable)
  baseSectorGdp: number; // Initial sector GDP baseline for growth % tracking
  growthMultiplier: number; // Dynamic sector economic growth factor
  salesTaxRate: number; // Dynamic sector sales tax %
}

export interface SpaceStation {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  systemId: string;
  position: [number, number, number];
  modules: StationModuleId[];
  factionId: FactionId;
  tradeVolume: number;
  purchasePrice?: number; // ~1,000,000 CR baseline
  taxRate?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TradeRoute {
  id: string;
  ownerId: string;
  fromStationId: string;
  toStationId: string;
  fromSystemId: string;
  toSystemId: string;
  commodity: ResourceId;
  profitPerMinute: number;
  active: boolean;
  createdAt?: unknown;
}

export interface ShipConfig {
  chassis: ShipChassisId;
  hullColor: string;
  accentColor: string;
  thrusterColor: string;
  weaponType: WeaponTypeId;
  weaponLevel: number;
  shieldLevel: number;
  engineLevel: number;
  hullLevel: number;
  cargoLevel: number;
}

export interface PilotProfile {
  callsign: string;
  universeSeed: string;
  currentSystemId: string;
  credits: number;
  discoveredSystems: string[];
  discoveredPlanets: string[];
  inventory: Record<ResourceId, number>;
  ship: ShipConfig;
  factionRep: Record<FactionId, number>;
  bountiesClaimed: number;
  flightHours: number;
  role?: 'pilot' | 'admin';
  adminStarterGranted?: boolean;
  ownedStations?: Record<string, OwnedAssetTerms>;
  ownedPlanets?: Record<string, OwnedAssetTerms>;
  taxesCollected?: number;
  adminTaxPool?: number;
  reinvestedTotal?: number;
  docsVapeOwned?: boolean;
  loans?: ActiveLoan[];
  seizedEnterprises?: SeizedEnterprise[];
  economySnapshot?: EconomySnapshot;
  homeProperty?: HomeProperty;
  realEstate?: RealEstateHolding[];
  stockPortfolio?: Record<string, StockPosition>;
  mercenaries?: MercenaryState;
  lifestyle?: LifestyleState;
}

export interface CropPlotState {
  id: string;
  cropId: ResourceId | null;
  progress: number; // 0 - 100
  yieldQty: number;
}

export interface HomeProperty {
  planetId: string;
  systemId: string;
  planetName: string;
  podTier: number; // 1 - 5
  yardLevel: number; // 1 - 5
  hasSolarArray: boolean;
  hasStorageSilo: boolean;
  cropPlots: CropPlotState[];
  baseValue: number;
  sold: boolean;
}

export type RealEstateType =
  | 'homestead'
  | 'agri_farm'
  | 'commercial_arcade'
  | 'residential_tower'
  | 'industrial_yard';

export interface RealEstateListing {
  id: string;
  planetId: string;
  planetName: string;
  systemId: string;
  type: RealEstateType;
  name: string;
  basePrice: number;
  currentPrice: number;
  baseRentPerMin: number;
  upkeepPerMin: number;
  description: string;
}

export interface RealEstateHolding {
  id: string;
  listingId: string;
  planetId: string;
  planetName: string;
  systemId: string;
  type: RealEstateType;
  name: string;
  purchasePrice: number;
  upgradeLevel: number; // 0 - 5
  baseRentPerMin: number;
  upkeepPerMin: number;
}

export type MarketAssetClass = 'stock' | 'crypto' | 'etf' | 'commodity';

export type StockSector =
  | 'Agriculture'
  | 'Mining'
  | 'Bullion'
  | 'Real Estate'
  | 'Logistics'
  | 'Defense'
  | 'Crypto'
  | 'DeFi'
  | 'Meme'
  | 'Index ETF'
  | 'Commodity';

export interface AiStockTradeEvent {
  id: string;
  tick: number;
  traderName: string;
  traderRole: CitizenRole;
  planetName: string;
  ticker: string;
  assetClass?: MarketAssetClass;
  action: 'buy' | 'sell' | 'short' | 'cover';
  shares: number;
  price: number;
  reason: string;
}

export interface CustomMarketAsset {
  id: string;
  ticker: string;
  name: string;
  assetClass: MarketAssetClass;
  sector: StockSector;
  basePrice: number;
  sharesOutstanding: number;
  volatility: number;
  yieldPct: number; // Dividend % for stocks/ETFs or Staking APY % for crypto
  peBase: number;
  networkName: string;
  description: string;
  linkedResources: ResourceId[];
  published: boolean;
  createdBy: string;
}

export interface StockListing {
  ticker: string;
  name: string;
  assetClass?: MarketAssetClass;
  sector: StockSector;
  systemId: string;
  linkedResources: ResourceId[];
  price: number;
  previousPrice: number;
  basePrice: number;
  history: number[]; // Up to 20 recent tick prices
  eps: number;
  peRatio: number;
  dividendYieldPct: number; // Dividend yield % (stocks/ETFs) or Staking APY % (crypto)
  stakingApyPct?: number;
  volatility?: number; // Multiplier around 1.0 (stocks) to 3.2 (meme crypto)
  networkName?: string; // Chain / consensus label for crypto assets
  maxSupply?: number;
  sharesOutstanding: number;
  marketCap: number;
  shortInterestPct?: number; // % of float shorted by AI traders & players
  aiNetFlow?: number; // Net AI units bought (+) or sold/shorted (-) on latest tick
  lastAiAction?: string;
  customCreated?: boolean;
  customAssetId?: string;
  createdBy?: string;
  description: string;
}

export interface StockPosition {
  ticker: string;
  shares: number;
  avgCost: number;
  shortShares?: number;
  shortAvgEntry?: number;
  shortCollateral?: number;
}

export type MercenaryUnitId =
  | 'recon_escort'
  | 'freighter_guard'
  | 'orbital_frigate'
  | 'planetary_legion';

export interface PirateRaidEvent {
  id: string;
  tick: number;
  targetType: 'cargo' | 'planet';
  targetName: string;
  pirateStrength: number;
  defenseStrength: number;
  outcome: 'repelled' | 'mitigated' | 'breached';
  creditImpact: number; // positive = salvage bounty, negative = stolen credits
  summary: string;
}

export interface MercenaryState {
  units: Record<MercenaryUnitId, number>;
  cargoAllocationPct: number; // 0 - 100 (% assigned to cargo escort; rest to planet defense)
  raidLog: PirateRaidEvent[];
  raidsRepelled: number;
  raidsSuffered: number;
}

export interface LifestyleState {
  unpaidBills: number;
  activeSubscriptions: string[];
  ownedTemptations: string[];
  totalTemptationSpent: number;
  opportunityCostEstimate: number;
  gigsCompleted: number;
  lastExpensesPerMin: number;
  lastPassiveIncomePerMin: number;
  spinPlays: number;
}

export interface CloudPilotSummary {
  uid: string;
  callsign: string;
  role: 'pilot' | 'admin';
  credits: number;
  universeSeed: string;
  bountiesClaimed: number;
  taxesCollected?: number;
}

export type AnomalyBeaconKind = 'derelict_relay' | 'gravity_echo' | 'dead_star_ping';

export type AnomalyRewardType = 'fuel_cache' | 'data_shard' | 'captains_log';

export type HazardZoneKind = 'nebula_drift' | 'asteroid_density';

export interface HazardZone {
  id: string;
  systemId: string;
  name: string;
  kind: HazardZoneKind;
  position: [number, number, number];
  radius: number;
  color: string;
}

export interface AnomalyBeacon {
  id: string;
  systemId: string;
  name: string;
  kind: AnomalyBeaconKind;
  position: [number, number, number];
  highYield: boolean;
  hazardZoneId: string | null;
  hazardZoneName: string | null;
  rewardType: AnomalyRewardType;
  fuelAmount: number;
  shardScore: number;
  creditBonus: number;
  logEntry: string;
  landmarkName: string;
}

export interface RefuelBuoy {
  id: string;
  systemId: string;
  name: string;
  position: [number, number, number];
}

export interface BeaconTelemetry {
  id: string;
  name: string;
  kind: AnomalyBeaconKind;
  distance: number;
  bearingDeg: number; // -180 to 180 (negative = left, positive = right)
  elevationDeg: number; // -90 to 90
  alignment: number; // 0 to 1 (1 = dead-center ahead)
  highYield: boolean;
  hazardZoneName: string | null;
  canResolve: boolean;
  pingPulseTick: number;
}

export interface CaptainsLogEntry {
  id: string;
  sectorName: string;
  beaconName: string;
  text: string;
  timestamp: number;
}

export interface ExpeditionLogbook {
  seed: string;
  runEnded: boolean;
  endReason: 'out_of_fuel' | 'manual' | null;
  sectorsVisited: string[];
  sectorsCleared: string[];
  resolvedBeaconIds: string[];
  beaconsResolved: number;
  dataShards: number;
  discoveryScore: number;
  distanceKm: number;
  fuelConsumed: number;
  landmarksDiscovered: string[];
  captainsLogs: CaptainsLogEntry[];
  startedAt: number;
}

export interface FlightTelemetry {
  speed: number;
  maxSpeed: number;
  boostEnergy: number;
  fuel: number;
  maxFuel: number;
  heat: number;
  overheated: boolean;
  boosting: boolean;
  braking: boolean;
  lowFuelWarning: boolean;
  lowFuelPulseTick: number;
  outOfFuel: boolean;
  inHazardZone: string | null;
  scanPulseActive: boolean;
  nearestBeacon: BeaconTelemetry | null;
  remainingSectorBeacons: number;
  totalSectorBeacons: number;
  nearestBuoyName: string | null;
  nearestBuoyDist: number;
  canRefuelAtBuoy: boolean;
  hull: number;
  maxHull: number;
  shield: number;
  maxShield: number;
  flightAssist: boolean;
  powerMode: 'balanced' | 'weapons' | 'shields' | 'engines';
  nearestPlanet: PlanetData | null;
  nearestPlanetDist: number;
  nearestStation: SpaceStation | null;
  nearestStationDist: number;
  targetName: string | null;
  targetType: 'planet' | 'station' | 'hostile' | 'asteroid' | 'beacon' | 'buoy' | null;
  targetDistance: number;
  targetHealthPct: number | null;
  canLand: boolean;
  canDock: boolean;
  controllerConnected: boolean;
  controllerName: string;
  coordinates: [number, number, number];
  inCombat: boolean;
  surfaceMode: boolean;
  surfacePlanetId: string | null;
}

export interface RemotePilotState {
  id: string;
  callsign: string;
  systemId: string;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  chassis: ShipChassisId;
  hullColor: string;
  thrusterColor: string;
  boosting: boolean;
  lastUpdated: number;
}

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  systemName?: string;
  timestamp: number;
}

export type ActivePanel =
  | 'none'
  | 'galaxy'
  | 'hangar'
  | 'crafting'
  | 'stocks'
  | 'property'
  | 'lifestyle'
  | 'defense'
  | 'stations'
  | 'bank'
  | 'glossary'
  | 'multiplayer'
  | 'audio'
  | 'controls'
  | 'new_character'
  | 'admin';
