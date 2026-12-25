import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Compass,
  Crosshair,
  Gamepad2,
  Hammer,
  Home,
  Landmark,
  LogOut,
  Map as MapIcon,
  Rocket,
  Radar,
  Shield,
  Sliders,
  Swords,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import type {
  ActivePanel,
  AiStockTradeEvent,
  ChatMessage,
  CustomMarketAsset,
  ExpeditionLogbook,
  FactionId,
  FlightTelemetry,
  LoanOffer,
  MercenaryUnitId,
  OwnedAssetTerms,
  PilotProfile,
  PlanetData,
  PlanetaryCitizen,
  RealEstateHolding,
  RealEstateListing,
  RemotePilotState,
  ResourceId,
  SeizedEnterprise,
  ShipConfig,
  SpaceStation,
  StarSystem,
  StationModuleId,
  StockListing,
  TradeRoute,
} from './types/game';
import {
  ADMIN_TAX_SHARE,
  calculateAssetYieldPerMin,
  createInitialInventory,
  DOCS_VAPE_PRICE,
  FACTIONS,
  formatCredits,
  getReinvestUpgradeCost,
  RESOURCES,
  STATION_BASE_PRICE,
  STATION_MODULES,
} from './game/crafting';
import {
  generateFactionStations,
  generateGalaxy,
  generateRandomUniverseSeed,
} from './game/universe';
import {
  applyEconomySnapshotToSystems,
  applyPlayerTradeSupplyDemand,
  createActiveLoanFromOffer,
  ECONOMY_TICK_MS,
  generateGalaxyCitizens,
  generateLoanOffers,
  runLiveEconomyTick,
} from './game/economy';
import {
  advanceHomeCropsOnTick,
  applyAdminMarketCatalyst,
  applyStockTradePriceImpact,
  appraiseHomeProperty,
  appraiseRealEstateHolding,
  buildListingFromCustomAsset,
  calculateRealEstateRentPerMin,
  calculateRecurringExpensesPerMin,
  createDefaultLifestyleState,
  createDefaultMercenaryState,
  createStarterHomeProperty,
  FARMABLE_CROPS,
  formatAssetPrice,
  generateInitialStocks,
  getRealEstateUpgradeCost,
  LIFESTYLE_TEMPTATIONS,
  loadLocalCustomAssets,
  LOCAL_GIGS,
  MERCENARY_UNITS,
  mergeCustomMarketAssets,
  ORBITAL_SPIN_COST,
  POD_TIER_SPECS,
  resolveAutomatedPirateRaid,
  rollOrbitalSpin,
  saveLocalCustomAssets,
  SOLAR_ARRAY_COST,
  STORAGE_SILO_COST,
  updateStocksOnTick,
  YARD_LEVEL_SPECS,
} from './game/sandboxEconomy';
import { SpaceEngine } from './game/SpaceEngine';
import { audioEngine } from './game/AudioEngine';
import { MultiplayerClient } from './game/multiplayerClient';
import {
  auth,
  deleteCloudMarketAsset,
  deleteCloudTradeRoute,
  ensureAdminRecord,
  isAdminAccount,
  loadCloudMarketAssets,
  loadCloudPilotProfile,
  loadCloudStations,
  loadCloudTradeRoutes,
  resetCloudPilotData,
  saveCloudMarketAsset,
  saveCloudPilotProfile,
  saveCloudStation,
  saveCloudTradeRoute,
  signInWithGoogle,
  signOutPilot,
} from './firebase';
import { GalaxyMapModal } from './components/GalaxyMapModal';
import { ShipHangarModal } from './components/ShipHangarModal';
import { CraftingModal } from './components/CraftingModal';
import { StationsTradeModal } from './components/StationsTradeModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { ControlsAudioModal } from './components/ControlsAudioModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import type { CreateCustomAssetPayload } from './components/AdminAssetForge';
import { EconomyBankModal } from './components/EconomyBankModal';
import { StockExchangeModal } from './components/StockExchangeModal';
import { PropertyHomeModal } from './components/PropertyHomeModal';
import { LifestyleMobilityModal } from './components/LifestyleMobilityModal';
import { MercenaryDefenseModal } from './components/MercenaryDefenseModal';
import { EconomicsGlossaryModal } from './components/EconomicsGlossaryModal';
import { NewCharacterModal } from './components/NewCharacterModal';
import { MobileControls } from './components/MobileControls';
import { FlightDiegeticHud } from './components/FlightDiegeticHud';
import { ExpeditionLogbookCard } from './components/ExpeditionLogbookCard';
import {
  createFreshLogbook,
  getSeedFromUrl,
  loadExpeditionLogbook,
  sanitizeSeedCode,
  saveExpeditionLogbook,
  setSeedInUrl,
} from './game/expedition';

const LOCAL_SAVE_KEY = 'astralis_pilot_save_v2';

function createDefaultProfile(homePlanet?: PlanetData): PilotProfile {
  return {
    callsign: 'Vanguard-01',
    universeSeed: 'ORION-4096',
    currentSystemId: 'sys-0',
    credits: 0,
    discoveredSystems: ['sys-0'],
    discoveredPlanets: homePlanet ? [homePlanet.id] : ['sys-0-p-0'],
    inventory: createInitialInventory(),
    ship: {
      chassis: 'interceptor',
      hullColor: '#38bdf8',
      accentColor: '#06b6d4',
      thrusterColor: '#06b6d4',
      weaponType: 'pulse_laser',
      weaponLevel: 1,
      shieldLevel: 1,
      engineLevel: 1,
      hullLevel: 1,
      cargoLevel: 1,
    },
    factionRep: {
      aurelian: 15,
      vespera: 25,
      kestrel: 20,
      obsidian: 0,
    },
    bountiesClaimed: 0,
    flightHours: 0,
    ownedStations: {},
    ownedPlanets: {},
    taxesCollected: 0,
    adminTaxPool: 0,
    reinvestedTotal: 0,
    docsVapeOwned: false,
    loans: [],
    seizedEnterprises: [],
    economySnapshot: undefined,
    homeProperty: homePlanet ? createStarterHomeProperty(homePlanet) : undefined,
    realEstate: [],
    stockPortfolio: {},
    mercenaries: createDefaultMercenaryState(),
    lifestyle: createDefaultLifestyleState(),
  };
}

function normalizePilotProfile(raw: Partial<PilotProfile> | null, systemsForSeed: StarSystem[]): PilotProfile {
  const homePlanet = systemsForSeed[0]?.planets[0];
  const base = createDefaultProfile(homePlanet);
  if (!raw) return base;
  const defaultMerc = createDefaultMercenaryState();
  const defaultLife = createDefaultLifestyleState();
  return {
    ...base,
    ...raw,
    credits: Math.max(0, Number(raw.credits) || 0),
    ship: { ...base.ship, ...(raw.ship || {}) },
    inventory: { ...base.inventory, ...(raw.inventory || {}) },
    factionRep: { ...base.factionRep, ...(raw.factionRep || {}) },
    ownedStations: raw.ownedStations || {},
    ownedPlanets: raw.ownedPlanets || {},
    taxesCollected: Number(raw.taxesCollected) || 0,
    adminTaxPool: Number(raw.adminTaxPool) || 0,
    reinvestedTotal: Number(raw.reinvestedTotal) || 0,
    docsVapeOwned: Boolean(raw.docsVapeOwned),
    loans: Array.isArray(raw.loans) ? raw.loans.slice(0, 40) : [],
    seizedEnterprises: Array.isArray(raw.seizedEnterprises)
      ? raw.seizedEnterprises.slice(0, 40)
      : [],
    economySnapshot: raw.economySnapshot,
    homeProperty:
      raw.homeProperty && typeof raw.homeProperty === 'object'
        ? raw.homeProperty
        : base.homeProperty,
    realEstate: Array.isArray(raw.realEstate) ? raw.realEstate.slice(0, 40) : [],
    stockPortfolio:
      raw.stockPortfolio && typeof raw.stockPortfolio === 'object' ? raw.stockPortfolio : {},
    mercenaries: raw.mercenaries
      ? {
          ...defaultMerc,
          ...raw.mercenaries,
          units: { ...defaultMerc.units, ...(raw.mercenaries.units || {}) },
          raidLog: Array.isArray(raw.mercenaries.raidLog)
            ? raw.mercenaries.raidLog.slice(0, 12)
            : [],
        }
      : defaultMerc,
    lifestyle: raw.lifestyle
      ? {
          ...defaultLife,
          ...raw.lifestyle,
          activeSubscriptions: Array.isArray(raw.lifestyle.activeSubscriptions)
            ? raw.lifestyle.activeSubscriptions.slice(0, 20)
            : [],
          ownedTemptations: Array.isArray(raw.lifestyle.ownedTemptations)
            ? raw.lifestyle.ownedTemptations.slice(0, 20)
            : [],
        }
      : defaultLife,
  };
}

function buildInitialSessionState(): {
  profile: PilotProfile;
  systems: StarSystem[];
  citizens: PlanetaryCitizen[];
  stocks: StockListing[];
  localCustomAssets: CustomMarketAsset[];
  logbook: ExpeditionLogbook;
  bootedFromUrlSeed: boolean;
} {
  let parsed: Partial<PilotProfile> | null = null;
  try {
    const raw = localStorage.getItem(LOCAL_SAVE_KEY);
    if (raw) parsed = JSON.parse(raw) as Partial<PilotProfile>;
  } catch {
    parsed = null;
  }
  const urlSeed = getSeedFromUrl();
  const bootedFromUrlSeed = Boolean(urlSeed);
  const seed = urlSeed || sanitizeSeedCode(parsed?.universeSeed || 'ORION-4096');
  const seedChangedFromLocal = Boolean(urlSeed && parsed?.universeSeed && sanitizeSeedCode(parsed.universeSeed) !== urlSeed);

  const generated = generateGalaxy(seed);
  const systems = seedChangedFromLocal
    ? generated
    : applyEconomySnapshotToSystems(generated, parsed?.economySnapshot);
  const baseProfile = normalizePilotProfile(seedChangedFromLocal ? null : parsed, systems);
  const profile: PilotProfile = {
    ...baseProfile,
    universeSeed: seed,
    currentSystemId: bootedFromUrlSeed ? systems[0].id : baseProfile.currentSystemId,
    discoveredSystems: baseProfile.discoveredSystems.includes(systems[0].id)
      ? baseProfile.discoveredSystems
      : [systems[0].id, ...baseProfile.discoveredSystems],
  };
  const citizens = generateGalaxyCitizens(systems, seed);
  const localCustomAssets = loadLocalCustomAssets();
  const stocks = generateInitialStocks(systems, seed, localCustomAssets);
  const logbook = loadExpeditionLogbook(seed, profile.currentSystemId);
  return { profile, systems, citizens, stocks, localCustomAssets, logbook, bootedFromUrlSeed };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SpaceEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);
  const cloudProfileExistsRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const lastCloudHashRef = useRef<string>('');

  const initialSessionRef = useRef<ReturnType<typeof buildInitialSessionState> | null>(null);
  if (!initialSessionRef.current) {
    initialSessionRef.current = buildInitialSessionState();
  }

  const [profile, setProfile] = useState<PilotProfile>(() => initialSessionRef.current!.profile);
  const [systems, setSystems] = useState<StarSystem[]>(() => initialSessionRef.current!.systems);
  const [citizens, setCitizens] = useState<PlanetaryCitizen[]>(
    () => initialSessionRef.current!.citizens,
  );
  const [stocks, setStocks] = useState<StockListing[]>(() => initialSessionRef.current!.stocks);
  const [customAssets, setCustomAssets] = useState<CustomMarketAsset[]>(
    () => initialSessionRef.current!.localCustomAssets,
  );
  const customAssetsRef = useRef<CustomMarketAsset[]>(customAssets);
  customAssetsRef.current = customAssets;
  const [aiStockTrades, setAiStockTrades] = useState<AiStockTradeEvent[]>([]);
  const [economyTickCount, setEconomyTickCount] = useState(0);
  const [bankPlanetFocusId, setBankPlanetFocusId] = useState<string | null>(null);
  const [gigCooldowns, setGigCooldowns] = useState<Record<string, number>>({});
  const [lastSpinResult, setLastSpinResult] = useState<{ payout: number; label: string } | null>(
    null,
  );
  const [playerStations, setPlayerStations] = useState<SpaceStation[]>([]);
  const [netStations, setNetStations] = useState<SpaceStation[]>([]);
  const [tradeRoutes, setTradeRoutes] = useState<TradeRoute[]>([]);

  const [activePanel, setActivePanel] = useState<ActivePanel>('none');
  const [logbook, setLogbook] = useState<ExpeditionLogbook>(
    () => initialSessionRef.current!.logbook,
  );
  const [logbookOpen, setLogbookOpen] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isResettingCharacter, setIsResettingCharacter] = useState(false);

  // Firebase Auth & Cloud Save state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<'idle' | 'saving' | 'synced'>('idle');
  const isAdmin = useMemo(() => isAdminAccount(user), [user]);

  // Multiplayer state
  const [mpConnected, setMpConnected] = useState(false);
  const [roomCode, setRoomCode] = useState('FRONTIER-01');
  const [remotePilots, setRemotePilots] = useState<RemotePilotState[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // Audio, Mobile & Performance state
  const [muted, setMuted] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.42);
  const [sfxVolume, setSfxVolume] = useState(0.65);
  const [ecoGraphics, setEcoGraphics] = useState(false);
  const [touchControlsMode, setTouchControlsMode] = useState<'auto' | 'on' | 'off'>('auto');
  const [isMobileDevice, setIsMobileDevice] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768
      : false,
  );

  useEffect(() => {
    const check = () => {
      setIsMobileDevice(window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768);
    };
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const showTouchControls =
    touchControlsMode === 'on' || (touchControlsMode === 'auto' && isMobileDevice);

  const reinvestBonus = useMemo(
    () => 1 + Math.min(2, (profile.reinvestedTotal || 0) / 500_000_000),
    [profile.reinvestedTotal],
  );

  const [telemetry, setTelemetry] = useState<FlightTelemetry>({
    speed: 0,
    maxSpeed: 115,
    boostEnergy: 100,
    fuel: 100,
    maxFuel: 100,
    heat: 0,
    overheated: false,
    boosting: false,
    braking: false,
    lowFuelWarning: false,
    lowFuelPulseTick: 0,
    outOfFuel: false,
    inHazardZone: null,
    scanPulseActive: false,
    nearestBeacon: null,
    remainingSectorBeacons: 0,
    totalSectorBeacons: 0,
    nearestBuoyName: null,
    nearestBuoyDist: 9999,
    canRefuelAtBuoy: false,
    hull: 110,
    maxHull: 110,
    shield: 100,
    maxShield: 100,
    flightAssist: true,
    powerMode: 'balanced',
    nearestPlanet: null,
    nearestPlanetDist: 999,
    nearestStation: null,
    nearestStationDist: 999,
    targetName: null,
    targetType: null,
    targetDistance: 0,
    targetHealthPct: null,
    canLand: false,
    canDock: false,
    controllerConnected: false,
    controllerName: '',
    coordinates: [0, 0, 265],
    inCombat: false,
    surfaceMode: false,
    surfacePlanetId: null,
  });

  const factionStations = useMemo(() => generateFactionStations(systems), [systems]);
  const allStations = useMemo(() => {
    const map = new Map<string, SpaceStation>();
    for (const st of [...factionStations, ...netStations, ...playerStations]) {
      map.set(st.id, st);
    }
    return Array.from(map.values());
  }, [factionStations, netStations, playerStations]);

  const currentSystem = useMemo(
    () => systems.find((s) => s.id === profile.currentSystemId) || systems[0],
    [systems, profile.currentSystemId],
  );

  const surfacePlanet = useMemo(
    () =>
      telemetry.surfacePlanetId
        ? currentSystem.planets.find((p) => p.id === telemetry.surfacePlanetId) || null
        : null,
    [currentSystem, telemetry.surfacePlanetId],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(t);
  }, [toast]);

  const loanOffers = useMemo(
    () =>
      generateLoanOffers(
        citizens,
        profile.loans || [],
        profile.seizedEnterprises || [],
        profile.currentSystemId,
        economyTickCount,
      ),
    [citizens, profile.loans, profile.seizedEnterprises, profile.currentSystemId, economyTickCount],
  );

  const defaultedLoansCount = useMemo(
    () => (profile.loans || []).filter((l) => l.status === 'defaulted').length,
    [profile.loans],
  );

  // Keep latest mutable refs for SpaceEngine callbacks & live ticks so WebGL never remounts
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const currentSystemRef = useRef(currentSystem);
  currentSystemRef.current = currentSystem;
  const systemsRef = useRef(systems);
  systemsRef.current = systems;
  const citizensRef = useRef(citizens);
  citizensRef.current = citizens;
  const stocksRef = useRef(stocks);
  stocksRef.current = stocks;
  const economyTickRef = useRef(economyTickCount);
  economyTickRef.current = economyTickCount;
  const logbookRef = useRef(logbook);
  logbookRef.current = logbook;
  const handleBuyFuelRef = useRef<(sourceName: string, remoteDelivery?: boolean) => void>(() => {});

  // Persist Shareable Seed Logbook locally
  useEffect(() => {
    saveExpeditionLogbook(logbook);
  }, [logbook]);

  // Keep URL ?seed= parameter synchronized cleanly with active universe seed
  useEffect(() => {
    if (profile.universeSeed) {
      setSeedInUrl(profile.universeSeed);
    }
  }, [profile.universeSeed]);

  // Save locally immediately (free) + cost-efficient 30s batched Firestore cloud save with dirty-hash deduplication
  useEffect(() => {
    const serialized = JSON.stringify(profile);
    try {
      localStorage.setItem(LOCAL_SAVE_KEY, serialized);
    } catch {
      // ignore storage quota errors
    }

    if (!authReady || !user) return;
    if (serialized === lastCloudHashRef.current) return;

    if (saveTimerRef.current !== null) clearTimeout(saveTimerRef.current);
    setCloudStatus('saving');
    saveTimerRef.current = window.setTimeout(() => {
      void saveCloudPilotProfile(user.uid, profile, !cloudProfileExistsRef.current, isAdmin)
        .then(() => {
          cloudProfileExistsRef.current = true;
          lastCloudHashRef.current = serialized;
          setCloudStatus('synced');
        })
        .catch(() => {
          setCloudStatus('idle');
        });
    }, 30000);
  }, [profile, authReady, user, isAdmin]);

  // Firebase Auth listener + initial Cloud Load (with automatic Admin promotion & 10M starting credits)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        cloudProfileExistsRef.current = false;
        setCloudStatus('idle');
        return;
      }

      const adminUser = isAdminAccount(firebaseUser);

      void (async () => {
        try {
          if (adminUser) {
            await ensureAdminRecord(firebaseUser.uid);
          }

          const [cloudProf, cloudSts, cloudRoutes, cloudAssets] = await Promise.all([
            loadCloudPilotProfile(firebaseUser.uid),
            loadCloudStations(firebaseUser.uid),
            loadCloudTradeRoutes(firebaseUser.uid),
            loadCloudMarketAssets().catch(() => [] as CustomMarketAsset[]),
          ]);

          const mergedCustomAssets = (() => {
            const byId = new Map<string, CustomMarketAsset>();
            for (const a of customAssetsRef.current) byId.set(a.id, a);
            for (const a of cloudAssets) byId.set(a.id, a);
            return Array.from(byId.values());
          })();
          if (mergedCustomAssets.length > 0) {
            setCustomAssets(mergedCustomAssets);
            saveLocalCustomAssets(mergedCustomAssets);
          }

          if (cloudProf) {
            cloudProfileExistsRef.current = true;
            const loadedSystems = applyEconomySnapshotToSystems(
              generateGalaxy(cloudProf.universeSeed || 'ORION-4096'),
              cloudProf.economySnapshot,
            );
            const normalizedCloud = normalizePilotProfile(cloudProf, loadedSystems);
            const resolvedProfile: PilotProfile = adminUser
              ? {
                  ...normalizedCloud,
                  role: 'admin',
                }
              : normalizedCloud;

            if (adminUser && cloudProf.role !== 'admin') {
              await saveCloudPilotProfile(firebaseUser.uid, resolvedProfile, false, true);
            }

            lastCloudHashRef.current = JSON.stringify(resolvedProfile);
            setProfile(resolvedProfile);
            setSystems(loadedSystems);
            setCitizens(generateGalaxyCitizens(loadedSystems, resolvedProfile.universeSeed));
            setStocks(
              generateInitialStocks(
                loadedSystems,
                resolvedProfile.universeSeed,
                mergedCustomAssets,
              ),
            );
            const targetSys =
              loadedSystems.find((s) => s.id === resolvedProfile.currentSystemId) ||
              loadedSystems[0];
            const cloudLogbook = loadExpeditionLogbook(
              resolvedProfile.universeSeed,
              targetSys.id,
            );
            setLogbook(cloudLogbook);
            engineRef.current?.rebuildPlayerShip(resolvedProfile.ship);
            engineRef.current?.loadStarSystem(
              targetSys,
              [...generateFactionStations(loadedSystems), ...cloudSts],
              false,
              resolvedProfile.universeSeed,
              cloudLogbook.resolvedBeaconIds,
            );
            setCloudStatus('synced');
            showToast(
              adminUser
                ? `Admin console ready for ${resolvedProfile.callsign}`
                : `Cloud save restored for ${resolvedProfile.callsign}`,
            );
          } else {
            // Upload current local progress on first sign-in (0-CR start preserved; Admin can mint via console)
            const callsign = (firebaseUser.displayName || profileRef.current.callsign).slice(0, 24);
            const merged: PilotProfile = {
              ...profileRef.current,
              callsign,
              role: adminUser ? 'admin' : 'pilot',
            };
            setProfile(merged);
            if (cloudAssets.length > 0) {
              setStocks((prev) =>
                mergeCustomMarketAssets(prev, mergedCustomAssets, systemsRef.current),
              );
            }
            await saveCloudPilotProfile(firebaseUser.uid, merged, true, adminUser);
            cloudProfileExistsRef.current = true;
            lastCloudHashRef.current = JSON.stringify(merged);
            setCloudStatus('synced');
            showToast(
              adminUser
                ? 'Admin account ready · Open Admin console anytime to mint credits'
                : 'Cloud saves enabled',
            );
          }

          if (cloudSts.length > 0) setPlayerStations(cloudSts);
          if (cloudRoutes.length > 0) setTradeRoutes(cloudRoutes);
        } catch {
          // Error already logged by handleFirestoreError
        }
      })();
    });
    return unsub;
  }, [showToast]);

  // Passive Economy & Tax Dividend tick (every 30s, paused when tab is hidden)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const cur = profileRef.current;
      const bonus = 1 + Math.min(2, (cur.reinvestedTotal || 0) / 500_000_000);
      const routePerMin = tradeRoutes.reduce((sum, r) => sum + (r.active ? r.profitPerMinute : 0), 0);
      const stationTaxPerMin = Object.values(cur.ownedStations || {}).reduce(
        (sum, st) => sum + calculateAssetYieldPerMin(st, bonus).total,
        0,
      );
      const planetTaxPerMin = Object.values(cur.ownedPlanets || {}).reduce(
        (sum, pl) => sum + calculateAssetYieldPerMin(pl, bonus).total,
        0,
      );

      const routePayout = Math.round(routePerMin / 2);
      const taxPayout = Math.round((stationTaxPerMin + planetTaxPerMin) / 2);
      const totalPayout = routePayout + taxPayout;

      if (totalPayout > 0) {
        const adminShare = Math.round(taxPayout * ADMIN_TAX_SHARE);
        setProfile((prev) => ({
          ...prev,
          credits: prev.credits + totalPayout,
          taxesCollected: (prev.taxesCollected || 0) + taxPayout,
          adminTaxPool: (prev.adminTaxPool || 0) + adminShare,
        }));
      }
    }, 30000);
    return () => clearInterval(id);
  }, [tradeRoutes]);

  // Live Supply/Demand, GDP Growth, Stocks, Crops, Real Estate Rent, Expenses & Pirate Defense (every 20s)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const cur = profileRef.current;
      const nextTick = economyTickRef.current + 1;
      const bonus = 1 + Math.min(2, (cur.reinvestedTotal || 0) / 500_000_000);

      const result = runLiveEconomyTick({
        systems: systemsRef.current,
        citizens: citizensRef.current,
        loans: cur.loans || [],
        seizedEnterprises: cur.seizedEnterprises || [],
        ownedStations: cur.ownedStations || {},
        ownedPlanets: cur.ownedPlanets || {},
        reinvestBonus: bonus,
        tickCount: nextTick,
      });

      const stockTick = updateStocksOnTick(
        stocksRef.current,
        result.nextSystems,
        cur.stockPortfolio || {},
        nextTick,
        citizensRef.current,
      );

      const cropTick = advanceHomeCropsOnTick(cur.homeProperty);
      const raidTick = resolveAutomatedPirateRaid({
        profile: cur,
        currentSystem: currentSystemRef.current,
        tickCount: nextTick,
      });

      const realEstateGrossPerMin = (cur.realEstate || []).reduce(
        (sum, h) => sum + calculateRealEstateRentPerMin(h, bonus).grossRent,
        0,
      );
      const tickRealEstateRent = Math.round(realEstateGrossPerMin / 3);
      const expenseBreakdown = calculateRecurringExpensesPerMin(cur);
      const tickExpenses = Math.round(expenseBreakdown.totalPerMin / 3);
      const passiveIncomePerMin =
        realEstateGrossPerMin +
        stockTick.dividendPayout * 3 +
        Math.round(
          (cur.seizedEnterprises || []).reduce((sum, e) => sum + e.incomePerMin, 0) * bonus,
        );

      setSystems(result.nextSystems);
      setStocks(stockTick.nextStocks);
      if (stockTick.aiTrades.length > 0) {
        setAiStockTrades((prev) => [...stockTick.aiTrades, ...prev].slice(0, 24));
      }
      setEconomyTickCount(nextTick);

      const totalTaxes = result.interestTaxCollected + result.seizedEnterpriseTax;
      const positiveInflow =
        result.loanRepaymentCredits +
        result.seizedEnterprisePayout +
        stockTick.dividendPayout +
        stockTick.marginCallCreditsReturned +
        tickRealEstateRent +
        Math.max(0, raidTick.creditDelta);
      const raidLoss = Math.max(0, -raidTick.creditDelta);

      setProfile((prev) => {
        const life = prev.lifestyle || createDefaultLifestyleState();
        let nextCredits = Math.max(0, prev.credits + positiveInflow - raidLoss);
        let nextUnpaidBills = Math.max(0, life.unpaidBills || 0);

        // Soft recurring expense settlement (never soft-locks a 0-CR starter)
        if (nextCredits >= tickExpenses) {
          nextCredits -= tickExpenses;
          if (nextUnpaidBills > 0 && nextCredits > 0) {
            const payDown = Math.min(nextUnpaidBills, Math.round(nextCredits * 0.25));
            nextCredits -= payDown;
            nextUnpaidBills -= payDown;
          }
        } else {
          const shortfall = tickExpenses - nextCredits;
          nextCredits = 0;
          nextUnpaidBills = Math.min(5_000_000, nextUnpaidBills + shortfall);
        }

        // Compound opportunity cost estimate on temptation spending (~1.5% per tick)
        const prevOpp = Math.max(life.opportunityCostEstimate || 0, life.totalTemptationSpent || 0);
        const nextOpp =
          (life.totalTemptationSpent || 0) > 0
            ? Math.round(prevOpp * 1.015)
            : life.opportunityCostEstimate || 0;

        return {
          ...prev,
          credits: nextCredits,
          loans: result.nextLoans.slice(0, 40),
          stockPortfolio: stockTick.nextPortfolio,
          taxesCollected: (prev.taxesCollected || 0) + totalTaxes,
          adminTaxPool: (prev.adminTaxPool || 0) + result.adminTaxShareEarned,
          economySnapshot: result.snapshot,
          homeProperty: cropTick.nextHome,
          mercenaries: raidTick.nextMercenaries,
          lifestyle: {
            ...life,
            unpaidBills: nextUnpaidBills,
            opportunityCostEstimate: nextOpp,
            lastExpensesPerMin: expenseBreakdown.totalPerMin,
            lastPassiveIncomePerMin: passiveIncomePerMin,
          },
        };
      });

      if (stockTick.marginCallEvents.length > 0) {
        showToast(stockTick.marginCallEvents[0]);
      } else if (raidTick.raidEvent) {
        showToast(raidTick.raidEvent.summary);
      } else if (result.events.length > 0) {
        showToast(result.events[0]);
      } else if (cropTick.newlyReadyCount > 0) {
        showToast(
          `${cropTick.newlyReadyCount} yard crop plot${cropTick.newlyReadyCount > 1 ? 's' : ''} ready to harvest at your Living Pod!`,
        );
      }
    }, ECONOMY_TICK_MS);
    return () => clearInterval(id);
  }, [showToast]);

  // Mount Three.js SpaceEngine ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new SpaceEngine(mount, profileRef.current.ship, {
      onTelemetry: (t) => setTelemetry(t),
      onResourceCollected: (resource, qty, source) => {
        const unitValue = RESOURCES[resource].basePrice;
        const levy = Math.max(1, Math.round(unitValue * qty * 0.05));
        const adminCut = Math.max(0, Math.round(levy * ADMIN_TAX_SHARE));
        setProfile((prev) => ({
          ...prev,
          inventory: {
            ...prev.inventory,
            [resource]: (prev.inventory[resource] || 0) + qty,
          },
          taxesCollected: (prev.taxesCollected || 0) + levy,
          adminTaxPool: (prev.adminTaxPool || 0) + adminCut,
        }));
        showToast(`+${qty} ${RESOURCES[resource].name} (${source})`);
      },
      onBountyClaimed: (credits, factionTarget) => {
        setProfile((prev) => ({
          ...prev,
          credits: prev.credits + credits,
          bountiesClaimed: prev.bountiesClaimed + 1,
          factionRep: {
            ...prev.factionRep,
            vespera: (prev.factionRep.vespera || 0) + 6,
            kestrel: (prev.factionRep.kestrel || 0) + 4,
            [factionTarget]: Math.max(-50, (prev.factionRep[factionTarget as FactionId] || 0) - 5),
          },
        }));
        // Dynamically shift sector control away from Obsidian Syndicate
        setSystems((prev) =>
          prev.map((sys) => {
            if (sys.id !== currentSystemRef.current.id) return sys;
            const nextCtrl = { ...sys.factionControl };
            nextCtrl.obsidian = Math.max(4, nextCtrl.obsidian - 6);
            nextCtrl.vespera = Math.min(82, nextCtrl.vespera + 6);
            return { ...sys, factionControl: nextCtrl };
          }),
        );
        showToast(`Raider neutralized · +${credits} CR bounty`);
      },
      onLandRequested: (planet) => {
        setProfile((prev) => ({
          ...prev,
          discoveredPlanets: prev.discoveredPlanets.includes(planet.id)
            ? prev.discoveredPlanets
            : [...prev.discoveredPlanets, planet.id],
        }));
        setLogbook((prev) => ({
          ...prev,
          landmarksDiscovered: prev.landmarksDiscovered.includes(planet.name)
            ? prev.landmarksDiscovered
            : [planet.name, ...prev.landmarksDiscovered].slice(0, 12),
        }));
        const planetCitizens = citizensRef.current.filter((c) => c.planetId === planet.id);
        engine.enterSurfaceMode(planet, planetCitizens, profileRef.current.homeProperty);
        showToast(`Landed on ${planet.name} — ${planetCitizens.length} local citizens active`);
      },
      onDockRequested: (station) => {
        audioEngine.playChime('dock');
        setLogbook((prev) => ({
          ...prev,
          landmarksDiscovered: prev.landmarksDiscovered.includes(station.name)
            ? prev.landmarksDiscovered
            : [station.name, ...prev.landmarksDiscovered].slice(0, 12),
        }));
        setActivePanel('stations');
        showToast(`Docked & refueled at ${station.name}`);
      },
      onBeaconResolved: (beacon, remainingInSector) => {
        const sys = currentSystemRef.current;
        setProfile((prev) => ({
          ...prev,
          credits: prev.credits + beacon.creditBonus,
        }));
        setLogbook((prev) => {
          const alreadyResolved = prev.resolvedBeaconIds.includes(beacon.id);
          if (alreadyResolved) return prev;
          const nextResolved = [...prev.resolvedBeaconIds, beacon.id];
          const nextCleared =
            remainingInSector === 0 && !prev.sectorsCleared.includes(sys.id)
              ? [...prev.sectorsCleared, sys.id]
              : prev.sectorsCleared;
          const nextLandmarks = prev.landmarksDiscovered.includes(beacon.landmarkName)
            ? prev.landmarksDiscovered
            : [beacon.landmarkName, ...prev.landmarksDiscovered].slice(0, 12);
          const nextLogs = [
            {
              id: `${beacon.id}-${Date.now()}`,
              sectorName: sys.name,
              beaconName: beacon.name,
              text: beacon.logEntry,
              timestamp: Date.now(),
            },
            ...prev.captainsLogs,
          ].slice(0, 24);

          return {
            ...prev,
            resolvedBeaconIds: nextResolved,
            beaconsResolved: prev.beaconsResolved + 1,
            dataShards: prev.dataShards + (beacon.rewardType === 'data_shard' ? 1 : 0),
            discoveryScore: prev.discoveryScore + beacon.shardScore,
            sectorsCleared: nextCleared,
            landmarksDiscovered: nextLandmarks,
            captainsLogs: nextLogs,
          };
        });

        const rewardSummary =
          beacon.rewardType === 'fuel_cache'
            ? `Fuel Cache +${beacon.fuelAmount}% & +${formatCredits(beacon.creditBonus)} CR`
            : beacon.rewardType === 'data_shard'
              ? `Data Shard (+${beacon.shardScore} pts, +${formatCredits(beacon.creditBonus)} CR)`
              : `Captain's Log archived (+${beacon.shardScore} pts)`;
        showToast(
          remainingInSector === 0
            ? `${beacon.name} resolved · ${rewardSummary} · Sector Cleared!`
            : `${beacon.name} resolved · ${rewardSummary}`,
        );
      },
      onRefueled: (sourceName, amountAdded) => {
        showToast(`Refueled +${amountAdded}% at ${sourceName}`);
      },
      onRefuelPurchaseRequested: (sourceName) => {
        handleBuyFuelRef.current(sourceName, false);
      },
      onOutOfFuel: () => {
        showToast('Main fuel empty — running on reserve thrusters. Click Buy Fuel anytime to top up.');
      },
      onExpeditionSample: (distanceKmDelta, fuelUsedDelta) => {
        setLogbook((prev) => ({
          ...prev,
          distanceKm: Number((prev.distanceKm + distanceKmDelta).toFixed(2)),
          fuelConsumed: Number((prev.fuelConsumed + fuelUsedDelta).toFixed(2)),
        }));
      },
      onScanNotice: (message) => {
        showToast(message);
      },
      onToggleGalaxyMap: () => {
        setActivePanel((p) => (p === 'galaxy' ? 'none' : 'galaxy'));
      },
      onToggleMenu: () => {
        setActivePanel((p) => (p === 'hangar' ? 'none' : 'hangar'));
      },
      onShipMovedForNet: ({ position, quaternion, boosting }) => {
        mpRef.current?.sendPilotState({
          systemId: profileRef.current.currentSystemId,
          position,
          quaternion,
          chassis: profileRef.current.ship.chassis,
          hullColor: profileRef.current.ship.hullColor,
          thrusterColor: profileRef.current.ship.thrusterColor,
          callsign: profileRef.current.callsign,
          boosting,
        });
      },
      onWeaponFiredForNet: (origin, direction, color) => {
        mpRef.current?.sendFire(profileRef.current.currentSystemId, origin, direction, color);
      },
    });

    engineRef.current = engine;
    engine.loadStarSystem(
      currentSystemRef.current,
      generateFactionStations(systems),
      false,
      profileRef.current.universeSeed,
      logbookRef.current.resolvedBeaconIds,
    );

    // Boot directly in space flight when opened via shared ?seed=XXXX link; otherwise land at Home Pod
    const home = profileRef.current.homeProperty;
    if (
      !initialSessionRef.current?.bootedFromUrlSeed &&
      home &&
      !home.sold &&
      currentSystemRef.current.id === home.systemId
    ) {
      const homePlanet =
        currentSystemRef.current.planets.find((p) => p.id === home.planetId) ||
        currentSystemRef.current.planets[0];
      if (homePlanet) {
        const homeCitizens = citizensRef.current.filter((c) => c.planetId === homePlanet.id);
        engine.enterSurfaceMode(homePlanet, homeCitizens, home);
      }
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
      audioEngine.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync stations into Three.js whenever stations list updates
  useEffect(() => {
    engineRef.current?.syncStations(allStations);
  }, [allStations]);

  // Live-update 3D Home Pod, Yard fencing & crops whenever homeProperty changes
  useEffect(() => {
    engineRef.current?.syncHomeProperty(profile.homeProperty);
  }, [profile.homeProperty]);

  // Pause Three.js input when a modal or Logbook summary card is open
  useEffect(() => {
    engineRef.current?.setPaused(activePanel !== 'none' || logbookOpen);
  }, [activePanel, logbookOpen]);

  // Connect real WebSocket multiplayer client
  useEffect(() => {
    const client = new MultiplayerClient({
      onStatus: (connected, activeRoom, roomSeed) => {
        setMpConnected(connected);
        setRoomCode(activeRoom);
        if (connected && roomSeed && roomSeed !== profileRef.current.universeSeed) {
          // Keep current seed if default room, or adopt shared room seed if custom
        }
      },
      onPilotsSync: (pilots) => {
        setRemotePilots(pilots);
        engineRef.current?.updateRemotePilots(pilots);
      },
      onPilotUpdate: (pilot) => {
        setRemotePilots((prev) => {
          const next = prev.filter((p) => p.id !== pilot.id);
          next.push(pilot);
          engineRef.current?.updateRemotePilots(next);
          return next;
        });
      },
      onPilotLeft: (pilotId) => {
        setRemotePilots((prev) => {
          const next = prev.filter((p) => p.id !== pilotId);
          engineRef.current?.updateRemotePilots(next);
          return next;
        });
      },
      onPilotFired: (evt) => {
        if (evt.systemId === profileRef.current.currentSystemId) {
          engineRef.current?.spawnRemoteShot(evt.origin, evt.direction, evt.color);
        }
      },
      onStationSync: (station) => {
        setNetStations((prev) => (prev.some((s) => s.id === station.id) ? prev : [...prev, station]));
      },
      onChatHistory: (msgs) => setChatMessages(msgs),
      onChatMessage: (msg) => setChatMessages((prev) => [...prev.slice(-39), msg]),
    });

    mpRef.current = client;
    client.connect({
      roomCode: 'FRONTIER-01',
      callsign: profileRef.current.callsign,
      universeSeed: profileRef.current.universeSeed,
      systemId: profileRef.current.currentSystemId,
      chassis: profileRef.current.ship.chassis,
      hullColor: profileRef.current.ship.hullColor,
      thrusterColor: profileRef.current.ship.thrusterColor,
    });

    return () => {
      client.disconnect();
      mpRef.current = null;
    };
  }, []);

  // Global Panel Hotkeys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Escape') {
        setActivePanel('none');
        setLogbookOpen(false);
      }
      if (e.code === 'KeyJ') setLogbookOpen((open) => !open);
      if (e.code === 'KeyM') setActivePanel((p) => (p === 'galaxy' ? 'none' : 'galaxy'));
      if (e.code === 'KeyH') setActivePanel((p) => (p === 'hangar' ? 'none' : 'hangar'));
      if (e.code === 'KeyC') setActivePanel((p) => (p === 'crafting' ? 'none' : 'crafting'));
      if (e.code === 'KeyK') setActivePanel((p) => (p === 'stocks' ? 'none' : 'stocks'));
      if (e.code === 'KeyR') setActivePanel((p) => (p === 'property' ? 'none' : 'property'));
      if (e.code === 'KeyG') setActivePanel((p) => (p === 'lifestyle' ? 'none' : 'lifestyle'));
      if (e.code === 'KeyV') setActivePanel((p) => (p === 'defense' ? 'none' : 'defense'));
      if (e.code === 'KeyI') setActivePanel((p) => (p === 'glossary' ? 'none' : 'glossary'));
      if (e.code === 'KeyN') setActivePanel((p) => (p === 'stations' ? 'none' : 'stations'));
      if (e.code === 'KeyO') {
        setBankPlanetFocusId(null);
        setActivePanel((p) => (p === 'bank' ? 'none' : 'bank'));
      }
      if (e.code === 'KeyU') setActivePanel((p) => (p === 'multiplayer' ? 'none' : 'multiplayer'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // --- Fuel Pricing & Paid Refueling ---
  const fuelUnitPrice = useMemo(() => {
    const plasmaPrice = currentSystem.marketPrices?.plasma_isotope ?? 340;
    return Math.max(2, Math.round(plasmaPrice / 85));
  }, [currentSystem.marketPrices]);

  const missingFuelPct = Math.max(0, Math.ceil((telemetry.maxFuel || 100) - telemetry.fuel));
  const buoyRefuelCost = missingFuelPct > 0 ? Math.max(15, missingFuelPct * fuelUnitPrice) : 0;
  const remoteRefuelCost =
    missingFuelPct > 0 ? Math.max(25, Math.ceil(missingFuelPct * fuelUnitPrice * 1.5)) : 0;

  const handleBuyFuel = useCallback(
    (sourceName: string, remoteDelivery = false) => {
      const currentFuel = engineRef.current?.getFuel() ?? telemetry.fuel;
      const missing = Math.max(0, Math.ceil(100 - currentFuel));
      if (missing <= 1) {
        showToast('Fuel tanks are already full (100%)');
        return;
      }

      const unitRate = remoteDelivery ? fuelUnitPrice * 1.5 : fuelUnitPrice;
      const fullTankCost = Math.max(remoteDelivery ? 25 : 15, Math.ceil(missing * unitRate));
      const availableCredits = profileRef.current.credits;

      if (availableCredits >= fullTankCost) {
        setProfile((prev) => ({
          ...prev,
          credits: Math.max(0, prev.credits - fullTankCost),
        }));
        engineRef.current?.refuelShip(100, sourceName);
        showToast(
          `Bought full fuel tank (+${missing}%) at ${sourceName} for ${formatCredits(fullTankCost)} CR`,
        );
        return;
      }

      const affordableUnits = Math.floor(availableCredits / unitRate);
      if (affordableUnits >= 10) {
        const spend = Math.ceil(affordableUnits * unitRate);
        setProfile((prev) => ({
          ...prev,
          credits: Math.max(0, prev.credits - spend),
        }));
        engineRef.current?.refuelShip(affordableUnits, sourceName);
        showToast(
          `Bought +${affordableUnits}% fuel at ${sourceName} for ${formatCredits(spend)} CR`,
        );
        return;
      }

      // 0-CR or low-balance starter safety net: issue +50% fuel on an Emergency Fuel Tab
      const emergencyUnits = Math.min(missing, 50);
      const tabCost = Math.max(40, Math.ceil(emergencyUnits * unitRate * 1.25));
      setProfile((prev) => {
        const life = prev.lifestyle || createDefaultLifestyleState();
        return {
          ...prev,
          lifestyle: {
            ...life,
            unpaidBills: (life.unpaidBills || 0) + tabCost,
          },
        };
      });
      engineRef.current?.refuelShip(emergencyUnits, `${sourceName} (Emergency Tab)`);
      showToast(
        `Emergency +${emergencyUnits}% fuel delivered — ${formatCredits(tabCost)} CR added to your Bills tab`,
      );
    },
    [fuelUnitPrice, showToast, telemetry.fuel],
  );

  handleBuyFuelRef.current = handleBuyFuel;

  // --- Gameplay Handlers ---
  const handleWarpToSystem = (systemId: string) => {
    const target = systems.find((s) => s.id === systemId);
    if (!target) return;
    if (systemId !== profile.currentSystemId) {
      const ok = engineRef.current?.consumeJumpFuel(14) ?? true;
      if (!ok) {
        showToast('Need at least 14% fuel to jump — click Buy Fuel to top up');
        return;
      }
    }
    setProfile((prev) => ({
      ...prev,
      currentSystemId: systemId,
      discoveredSystems: prev.discoveredSystems.includes(systemId)
        ? prev.discoveredSystems
        : [...prev.discoveredSystems, systemId],
    }));
    setLogbook((prev) => ({
      ...prev,
      sectorsVisited: prev.sectorsVisited.includes(systemId)
        ? prev.sectorsVisited
        : [...prev.sectorsVisited, systemId],
    }));
    engineRef.current?.loadStarSystem(
      target,
      allStations,
      true,
      profile.universeSeed,
      logbookRef.current.resolvedBeaconIds,
    );
    showToast(`Hyperdrive arrival: ${target.name} (-14% fuel)`);
  };

  const handleStartExpeditionSeed = (seedCode: string) => {
    const cleanSeed = sanitizeSeedCode(seedCode);
    const nextSystems = generateGalaxy(cleanSeed);
    const nextCitizens = generateGalaxyCitizens(nextSystems, cleanSeed);
    const nextStocks = generateInitialStocks(nextSystems, cleanSeed, customAssetsRef.current);
    const homePlanet = nextSystems[0].planets[0];
    const starterHome = createStarterHomeProperty(homePlanet);
    const freshLogbook = createFreshLogbook(cleanSeed, nextSystems[0].id);

    setSeedInUrl(cleanSeed);
    setSystems(nextSystems);
    setCitizens(nextCitizens);
    setStocks(nextStocks);
    setAiStockTrades([]);
    setPlayerStations([]);
    setTradeRoutes([]);
    setLogbook(freshLogbook);
    setProfile((prev) => ({
      ...createDefaultProfile(homePlanet),
      callsign: prev.callsign,
      role: prev.role,
      universeSeed: cleanSeed,
      currentSystemId: nextSystems[0].id,
      discoveredSystems: [nextSystems[0].id],
      discoveredPlanets: [homePlanet.id],
      homeProperty: starterHome,
    }));

    engineRef.current?.resetExpeditionFlight(100);
    engineRef.current?.loadStarSystem(
      nextSystems[0],
      generateFactionStations(nextSystems),
      true,
      cleanSeed,
      [],
    );
    setLogbookOpen(false);
    setActivePanel('none');
    showToast(`Expedition launched · Seed ${cleanSeed} · Tanks 100%`);
  };

  const handleGenerateNewUniverse = (customSeed?: string) => {
    const seed = sanitizeSeedCode(customSeed || generateRandomUniverseSeed());
    const nextSystems = generateGalaxy(seed);
    const nextCitizens = generateGalaxyCitizens(nextSystems, seed);
    const nextStocks = generateInitialStocks(nextSystems, seed, customAssetsRef.current);
    const homePlanet = nextSystems[0].planets[0];
    const starterHome = createStarterHomeProperty(homePlanet);
    const freshLogbook = createFreshLogbook(seed, nextSystems[0].id);

    setSeedInUrl(seed);
    setSystems(nextSystems);
    setCitizens(nextCitizens);
    setStocks(nextStocks);
    setAiStockTrades([]);
    setPlayerStations([]);
    setTradeRoutes([]);
    setLogbook(freshLogbook);
    setProfile((prev) => ({
      ...createDefaultProfile(homePlanet),
      callsign: prev.callsign,
      role: prev.role,
      universeSeed: seed,
      currentSystemId: nextSystems[0].id,
      discoveredSystems: [nextSystems[0].id],
      discoveredPlanets: [homePlanet.id],
      homeProperty: starterHome,
    }));

    engineRef.current?.resetExpeditionFlight(100);
    engineRef.current?.loadStarSystem(
      nextSystems[0],
      generateFactionStations(nextSystems),
      true,
      seed,
      [],
    );
    const homeCitizens = nextCitizens.filter((c) => c.planetId === homePlanet.id);
    engineRef.current?.enterSurfaceMode(homePlanet, homeCitizens, starterHome);
    showToast(`New 100B CR universe ${seed} · Starting at 0 CR on ${homePlanet.name}`);
  };

  const handleStartNewCharacter = async (options: {
    callsign: string;
    hullColor: string;
    accentColor: string;
    thrusterColor: string;
    universeSeed: string;
  }) => {
    setIsResettingCharacter(true);
    try {
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      const seed = options.universeSeed.trim().slice(0, 48) || generateRandomUniverseSeed();
      const nextSystems = generateGalaxy(seed);
      const nextCitizens = generateGalaxyCitizens(nextSystems, seed);
      const nextStocks = generateInitialStocks(nextSystems, seed, customAssetsRef.current);
      setAiStockTrades([]);
      const homePlanet = nextSystems[0].planets[0];
      const starterHome = createStarterHomeProperty(homePlanet);
      const base = createDefaultProfile(homePlanet);

      const freshProfile: PilotProfile = {
        ...base,
        callsign: options.callsign.trim().slice(0, 24) || 'Vanguard-01',
        universeSeed: seed,
        currentSystemId: nextSystems[0].id,
        discoveredSystems: [nextSystems[0].id],
        discoveredPlanets: [homePlanet.id],
        role: isAdmin ? 'admin' : 'pilot',
        ship: {
          ...base.ship,
          hullColor: options.hullColor,
          accentColor: options.accentColor,
          thrusterColor: options.thrusterColor,
        },
        homeProperty: starterHome,
      };

      const serialized = JSON.stringify(freshProfile);
      try {
        localStorage.removeItem('astralis_pilot_save_v1');
        localStorage.setItem(LOCAL_SAVE_KEY, serialized);
      } catch {
        // ignore storage quota errors
      }

      if (user) {
        setCloudStatus('saving');
        await resetCloudPilotData(user.uid, freshProfile, isAdmin);
        cloudProfileExistsRef.current = true;
        lastCloudHashRef.current = serialized;
        setCloudStatus('synced');
      }

      const freshLogbook = createFreshLogbook(seed, nextSystems[0].id);
      setSeedInUrl(seed);
      setLogbook(freshLogbook);
      setLogbookOpen(false);
      setSystems(nextSystems);
      setCitizens(nextCitizens);
      setStocks(nextStocks);
      setEconomyTickCount(0);
      setGigCooldowns({});
      setLastSpinResult(null);
      setBankPlanetFocusId(null);
      setPlayerStations([]);
      setTradeRoutes([]);
      setProfile(freshProfile);

      engineRef.current?.rebuildPlayerShip(freshProfile.ship);
      engineRef.current?.repairShip();
      engineRef.current?.resetExpeditionFlight(100);
      engineRef.current?.loadStarSystem(
        nextSystems[0],
        generateFactionStations(nextSystems),
        true,
        seed,
        [],
      );
      const homeCitizens = nextCitizens.filter((c) => c.planetId === homePlanet.id);
      engineRef.current?.enterSurfaceMode(homePlanet, homeCitizens, starterHome);

      mpRef.current?.connect({
        roomCode,
        callsign: freshProfile.callsign,
        universeSeed: freshProfile.universeSeed,
        systemId: freshProfile.currentSystemId,
        chassis: freshProfile.ship.chassis,
        hullColor: freshProfile.ship.hullColor,
        thrusterColor: freshProfile.ship.thrusterColor,
      });

      setActivePanel('none');
      audioEngine.playChime('dock');
      showToast(
        `Welcome, ${freshProfile.callsign}! Fresh 0 CR start on ${homePlanet.name} (${seed})`,
      );
    } catch {
      setCloudStatus('idle');
      showToast('Could not reset cloud save — please try again');
    } finally {
      setIsResettingCharacter(false);
    }
  };

  const handleLaunchPlanetSurface = (planet: PlanetData) => {
    setProfile((prev) => ({
      ...prev,
      discoveredPlanets: prev.discoveredPlanets.includes(planet.id)
        ? prev.discoveredPlanets
        : [...prev.discoveredPlanets, planet.id],
    }));
    const planetCitizens = citizensRef.current.filter((c) => c.planetId === planet.id);
    engineRef.current?.enterSurfaceMode(planet, planetCitizens, profileRef.current.homeProperty);
    showToast(`Rover deployed on ${planet.name} · ${planetCitizens.length} citizens nearby`);
  };

  // --- Stock Market Handler ---
  const handleTradeStock = (ticker: string, deltaShares: number) => {
    const stock = stocks.find((s) => s.ticker === ticker);
    if (!stock || deltaShares === 0) return;

    if (deltaShares > 0) {
      const cost = Math.round(stock.price * deltaShares);
      if (profile.credits < cost) return;
      setProfile((prev) => {
        if (prev.credits < cost) return prev;
        const curPos = prev.stockPortfolio?.[ticker] || { ticker, shares: 0, avgCost: 0 };
        const nextShares = curPos.shares + deltaShares;
        const nextAvg =
          (curPos.shares * curPos.avgCost + deltaShares * stock.price) / Math.max(1, nextShares);
        return {
          ...prev,
          credits: prev.credits - cost,
          stockPortfolio: {
            ...(prev.stockPortfolio || {}),
            [ticker]: {
              ...curPos,
              ticker,
              shares: nextShares,
              avgCost: Number(nextAvg.toFixed(stock.price < 10 ? 3 : 2)),
            },
          },
        };
      });
      setStocks((prev) => applyStockTradePriceImpact(prev, ticker, deltaShares));
      audioEngine.playChime('mine');
      showToast(`Bought ${deltaShares.toLocaleString()} ${ticker} for ${formatCredits(cost)} CR`);
    } else {
      const sellQty = Math.abs(deltaShares);
      const existing = profile.stockPortfolio?.[ticker];
      if (!existing || existing.shares < sellQty) return;
      const proceeds = Math.round(stock.price * sellQty);
      setProfile((prev) => {
        const cur = prev.stockPortfolio?.[ticker];
        if (!cur || cur.shares < sellQty) return prev;
        const nextPortfolio = { ...(prev.stockPortfolio || {}) };
        const rem = cur.shares - sellQty;
        if (rem <= 0 && (cur.shortShares || 0) <= 0) {
          delete nextPortfolio[ticker];
        } else {
          nextPortfolio[ticker] = { ...cur, shares: Math.max(0, rem) };
        }
        return {
          ...prev,
          credits: prev.credits + proceeds,
          stockPortfolio: nextPortfolio,
        };
      });
      setStocks((prev) => applyStockTradePriceImpact(prev, ticker, deltaShares));
      audioEngine.playChime('mine');
      showToast(`Sold ${sellQty.toLocaleString()} ${ticker} for +${formatCredits(proceeds)} CR`);
    }
  };

  // --- Admin Market Asset Forge Handlers (Create Coins, Stocks, ETFs, Catalysts) ---
  const handleCreateCustomAsset = async (
    payload: CreateCustomAssetPayload,
  ): Promise<string | null> => {
    if (!isAdmin || !user) return 'Verified admin sign-in required to launch market assets.';
    const cleanTicker = payload.ticker.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    if (stocksRef.current.some((s) => s.ticker === cleanTicker)) {
      return `Ticker ${cleanTicker} already exists on the exchange.`;
    }
    const assetId = `asset_${cleanTicker}_${Date.now().toString(36)}`;
    const newAsset: CustomMarketAsset = {
      id: assetId,
      ticker: cleanTicker,
      name: payload.name,
      assetClass: payload.assetClass,
      sector: payload.sector,
      basePrice: payload.basePrice,
      sharesOutstanding: payload.sharesOutstanding,
      volatility: payload.volatility,
      yieldPct: payload.yieldPct,
      peBase: payload.peBase,
      networkName: payload.networkName,
      description: payload.description,
      linkedResources: payload.linkedResources,
      published: true,
      createdBy: user.uid,
    };

    try {
      await saveCloudMarketAsset(user.uid, newAsset);
    } catch {
      return 'Could not publish asset to Firestore. Check admin permissions.';
    }

    const nextCustom = [...customAssetsRef.current, newAsset];
    setCustomAssets(nextCustom);
    saveLocalCustomAssets(nextCustom);

    const listing = buildListingFromCustomAsset(newAsset, systemsRef.current);
    setStocks((prev) => [listing, ...prev]);

    if (payload.founderAllocationUnits > 0) {
      setProfile((prev) => {
        const curPos = prev.stockPortfolio?.[cleanTicker] || {
          ticker: cleanTicker,
          shares: 0,
          avgCost: listing.price,
        };
        const nextShares = curPos.shares + payload.founderAllocationUnits;
        return {
          ...prev,
          stockPortfolio: {
            ...(prev.stockPortfolio || {}),
            [cleanTicker]: {
              ...curPos,
              ticker: cleanTicker,
              shares: nextShares,
              avgCost: listing.price,
            },
          },
        };
      });
    }

    audioEngine.playChime('craft');
    showToast(
      `Admin launched ${cleanTicker} (${payload.assetClass.toUpperCase()}) at ${formatAssetPrice(listing.price)} CR`,
    );
    return null;
  };

  const handleDeleteCustomAsset = (assetId: string, ticker: string) => {
    if (!isAdmin || !user) return;
    void deleteCloudMarketAsset(assetId).catch(() => {});
    const nextCustom = customAssetsRef.current.filter((a) => a.id !== assetId && a.ticker !== ticker);
    setCustomAssets(nextCustom);
    saveLocalCustomAssets(nextCustom);
    setStocks((prev) => prev.filter((s) => s.ticker !== ticker));
    showToast(`Delisted custom asset ${ticker} from exchange`);
  };

  const handleTriggerMarketCatalyst = (ticker: string, pctDelta: number) => {
    if (!isAdmin) return;
    setStocks((prev) => applyAdminMarketCatalyst(prev, ticker, pctDelta));
    audioEngine.playChime(pctDelta >= 0 ? 'mine' : 'alert');
    showToast(
      `Admin catalyst: ${ticker} ${pctDelta >= 0 ? '+' : ''}${Math.round(pctDelta * 100)}% shock`,
    );
  };

  // --- Stock & Crypto Market Short Selling & Covering Handler ---
  const handleShortStock = (ticker: string, deltaShortShares: number) => {
    const stock = stocks.find((s) => s.ticker === ticker);
    if (!stock || deltaShortShares === 0) return;

    if (deltaShortShares > 0) {
      // Open short: lock 100% cash collateral so player cannot go into negative cash
      const collateral = Math.round(stock.price * deltaShortShares);
      if (profile.credits < collateral) return;
      setProfile((prev) => {
        if (prev.credits < collateral) return prev;
        const curPos = prev.stockPortfolio?.[ticker] || { ticker, shares: 0, avgCost: 0 };
        const prevShort = curPos.shortShares || 0;
        const prevEntry = curPos.shortAvgEntry || 0;
        const nextShort = prevShort + deltaShortShares;
        const nextEntry =
          (prevShort * prevEntry + deltaShortShares * stock.price) / Math.max(1, nextShort);
        return {
          ...prev,
          credits: prev.credits - collateral,
          stockPortfolio: {
            ...(prev.stockPortfolio || {}),
            [ticker]: {
              ...curPos,
              shortShares: nextShort,
              shortAvgEntry: Number(nextEntry.toFixed(stock.price < 10 ? 3 : 2)),
              shortCollateral: (curPos.shortCollateral || 0) + collateral,
            },
          },
        };
      });
      setStocks((prev) => applyStockTradePriceImpact(prev, ticker, -deltaShortShares, true));
      audioEngine.playChime('mine');
      showToast(`Shorted ${deltaShortShares.toLocaleString()} ${ticker} @ ${formatAssetPrice(stock.price)} CR (Margin ${formatCredits(collateral)} CR)`);
    } else {
      // Cover short: release proportional collateral + realized short P&L
      const coverQty = Math.abs(deltaShortShares);
      const existing = profile.stockPortfolio?.[ticker];
      const existingShort = existing?.shortShares || 0;
      if (!existing || existingShort < coverQty) return;

      const entry = existing.shortAvgEntry || stock.price;
      const totalCollat = existing.shortCollateral || 0;
      const releasedCollat = Math.round(totalCollat * (coverQty / Math.max(1, existingShort)));
      const realizedPnl = Math.round((entry - stock.price) * coverQty);
      const payout = Math.max(0, releasedCollat + realizedPnl);

      setProfile((prev) => {
        const cur = prev.stockPortfolio?.[ticker];
        const curShort = cur?.shortShares || 0;
        if (!cur || curShort < coverQty) return prev;
        const nextPortfolio = { ...(prev.stockPortfolio || {}) };
        const remShort = curShort - coverQty;
        const remCollat = Math.max(0, (cur.shortCollateral || 0) - releasedCollat);
        if (remShort <= 0 && (cur.shares || 0) <= 0) {
          delete nextPortfolio[ticker];
        } else {
          nextPortfolio[ticker] = {
            ...cur,
            shortShares: remShort,
            shortAvgEntry: remShort > 0 ? cur.shortAvgEntry : 0,
            shortCollateral: remShort > 0 ? remCollat : 0,
          };
        }
        return {
          ...prev,
          credits: prev.credits + payout,
          stockPortfolio: nextPortfolio,
        };
      });
      setStocks((prev) => applyStockTradePriceImpact(prev, ticker, coverQty, true));
      audioEngine.playChime('craft');
      showToast(
        `Covered ${coverQty} ${ticker} short · P&L ${realizedPnl >= 0 ? '+' : ''}${formatCredits(realizedPnl)} CR`,
      );
    }
  };

  // --- Home Living Pod, Expandable Yard & Crop Farming Handlers ---
  const handleUpgradeHomePod = () => {
    const home = profile.homeProperty;
    if (!home || home.sold || home.podTier >= POD_TIER_SPECS.length) return;
    const nextSpec = POD_TIER_SPECS[home.podTier];
    if (profile.credits < nextSpec.upgradeCost) return;
    setProfile((prev) => {
      if (!prev.homeProperty || prev.credits < nextSpec.upgradeCost) return prev;
      return {
        ...prev,
        credits: prev.credits - nextSpec.upgradeCost,
        homeProperty: { ...prev.homeProperty, podTier: prev.homeProperty.podTier + 1 },
      };
    });
    audioEngine.playChime('craft');
    showToast(`Living Pod upgraded to ${nextSpec.name}`);
  };

  const handleUpgradeHomeYard = () => {
    const home = profile.homeProperty;
    if (!home || home.sold || home.yardLevel >= YARD_LEVEL_SPECS.length) return;
    const nextSpec = YARD_LEVEL_SPECS[home.yardLevel];
    if (profile.credits < nextSpec.upgradeCost) return;
    setProfile((prev) => {
      if (!prev.homeProperty || prev.credits < nextSpec.upgradeCost) return prev;
      const nextPlots = [...prev.homeProperty.cropPlots];
      while (nextPlots.length < nextSpec.maxPlots) {
        nextPlots.push({
          id: `plot-${nextPlots.length + 1}`,
          cropId: null,
          progress: 0,
          yieldQty: 0,
        });
      }
      return {
        ...prev,
        credits: prev.credits - nextSpec.upgradeCost,
        homeProperty: {
          ...prev.homeProperty,
          yardLevel: prev.homeProperty.yardLevel + 1,
          cropPlots: nextPlots,
        },
      };
    });
    audioEngine.playChime('craft');
    showToast(`Yard expanded to ${nextSpec.name} (${nextSpec.maxPlots} plots)`);
  };

  const handleBuyHomeInfra = (kind: 'solar' | 'silo') => {
    const home = profile.homeProperty;
    if (!home || home.sold) return;
    const cost = kind === 'solar' ? SOLAR_ARRAY_COST : STORAGE_SILO_COST;
    if (kind === 'solar' && home.hasSolarArray) return;
    if (kind === 'silo' && home.hasStorageSilo) return;
    if (profile.credits < cost) return;
    setProfile((prev) => {
      if (!prev.homeProperty || prev.credits < cost) return prev;
      return {
        ...prev,
        credits: prev.credits - cost,
        homeProperty: {
          ...prev.homeProperty,
          hasSolarArray: kind === 'solar' ? true : prev.homeProperty.hasSolarArray,
          hasStorageSilo: kind === 'silo' ? true : prev.homeProperty.hasStorageSilo,
        },
      };
    });
    audioEngine.playChime('craft');
    showToast(
      kind === 'solar'
        ? 'Roof Solar Array installed · Pod utilities cut by 60%'
        : 'Storage Silo built · Crop harvest yields boosted +50%',
    );
  };

  const handlePlantCrop = (plotId: string, cropId: ResourceId) => {
    const home = profile.homeProperty;
    const spec = FARMABLE_CROPS.find((c) => c.id === cropId);
    if (!home || home.sold || !spec || profile.credits < spec.seedCost) return;
    setProfile((prev) => {
      if (!prev.homeProperty || prev.credits < spec.seedCost) return prev;
      const yieldQty = prev.homeProperty.hasStorageSilo
        ? Math.ceil(spec.baseYield * 1.5)
        : spec.baseYield;
      return {
        ...prev,
        credits: prev.credits - spec.seedCost,
        homeProperty: {
          ...prev.homeProperty,
          cropPlots: prev.homeProperty.cropPlots.map((p) =>
            p.id === plotId ? { ...p, cropId, progress: 12, yieldQty } : p,
          ),
        },
      };
    });
    audioEngine.playChime('mine');
    showToast(`Planted ${spec.name} in your yard`);
  };

  const handleHarvestCrop = (plotId: string) => {
    const home = profile.homeProperty;
    if (!home || home.sold) return;
    const plot = home.cropPlots.find((p) => p.id === plotId && p.cropId && p.progress >= 100);
    if (!plot || !plot.cropId) return;
    const harvestedId = plot.cropId;
    const qty = Math.max(1, plot.yieldQty);
    setProfile((prev) => {
      if (!prev.homeProperty) return prev;
      return {
        ...prev,
        inventory: {
          ...prev.inventory,
          [harvestedId]: (prev.inventory[harvestedId] || 0) + qty,
        },
        homeProperty: {
          ...prev.homeProperty,
          cropPlots: prev.homeProperty.cropPlots.map((p) =>
            p.id === plotId ? { ...p, cropId: null, progress: 0, yieldQty: 0 } : p,
          ),
        },
      };
    });
    audioEngine.playChime('mine');
    showToast(`Harvested +${qty} ${RESOURCES[harvestedId].name} from your yard`);
  };

  const handleHarvestAllCrops = () => {
    const home = profile.homeProperty;
    if (!home || home.sold) return;
    const ready = home.cropPlots.filter((p) => p.cropId && p.progress >= 100);
    if (ready.length === 0) return;
    setProfile((prev) => {
      if (!prev.homeProperty) return prev;
      const nextInv = { ...prev.inventory };
      const nextPlots = prev.homeProperty.cropPlots.map((p) => {
        if (p.cropId && p.progress >= 100) {
          nextInv[p.cropId] = (nextInv[p.cropId] || 0) + Math.max(1, p.yieldQty);
          return { ...p, cropId: null, progress: 0, yieldQty: 0 };
        }
        return p;
      });
      return {
        ...prev,
        inventory: nextInv,
        homeProperty: { ...prev.homeProperty, cropPlots: nextPlots },
      };
    });
    audioEngine.playChime('craft');
    showToast(`Harvested ${ready.length} ready food crop plots`);
  };

  const handleSellHomeProperty = () => {
    const home = profile.homeProperty;
    if (!home || home.sold) return;
    const planet = systems.flatMap((s) => s.planets).find((p) => p.id === home.planetId);
    const salePrice = appraiseHomeProperty(home, planet);
    setProfile((prev) => {
      if (!prev.homeProperty || prev.homeProperty.sold) return prev;
      return {
        ...prev,
        credits: prev.credits + salePrice,
        homeProperty: { ...prev.homeProperty, sold: true },
      };
    });
    audioEngine.playChime('dock');
    showToast(`Sold Living Pod & Yard for +${formatCredits(salePrice)} CR`);
  };

  const handleBuyNewHome = (planet: PlanetData) => {
    const buyPrice = Math.round(12_000 * (1 + ((planet.growthMultiplier || 1) - 1) * 1.45));
    if (profile.credits < buyPrice) return;
    const freshHome = createStarterHomeProperty(planet);
    setProfile((prev) => {
      if (prev.credits < buyPrice) return prev;
      return {
        ...prev,
        credits: prev.credits - buyPrice,
        homeProperty: freshHome,
      };
    });
    audioEngine.playChime('dock');
    showToast(`Established new Living Pod & Yard on ${planet.name}`);
  };

  // --- Planetary Real Estate Handlers ---
  const handleBuyRealEstate = (listing: RealEstateListing) => {
    if (profile.credits < listing.currentPrice || (profile.realEstate?.length || 0) >= 40) return;
    const holding: RealEstateHolding = {
      id: `hold_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      listingId: listing.id,
      planetId: listing.planetId,
      planetName: listing.planetName,
      systemId: listing.systemId,
      type: listing.type,
      name: listing.name,
      purchasePrice: listing.currentPrice,
      upgradeLevel: 0,
      baseRentPerMin: listing.baseRentPerMin,
      upkeepPerMin: listing.upkeepPerMin,
    };
    setProfile((prev) => {
      if (prev.credits < listing.currentPrice) return prev;
      return {
        ...prev,
        credits: prev.credits - listing.currentPrice,
        realEstate: [holding, ...(prev.realEstate || [])].slice(0, 40),
      };
    });
    audioEngine.playChime('dock');
    showToast(`Purchased ${listing.name} (+${formatCredits(listing.baseRentPerMin)} CR/m gross)`);
  };

  const handleUpgradeRealEstate = (holdingId: string) => {
    const target = (profile.realEstate || []).find((h) => h.id === holdingId);
    if (!target || target.upgradeLevel >= 5) return;
    const cost = getRealEstateUpgradeCost(target);
    if (profile.credits < cost) return;
    setProfile((prev) => {
      if (prev.credits < cost) return prev;
      return {
        ...prev,
        credits: prev.credits - cost,
        realEstate: (prev.realEstate || []).map((h) =>
          h.id === holdingId ? { ...h, upgradeLevel: h.upgradeLevel + 1 } : h,
        ),
      };
    });
    audioEngine.playChime('craft');
    showToast(`Renovated ${target.name} to Level ${target.upgradeLevel + 1}`);
  };

  const handleSellRealEstate = (holdingId: string) => {
    const target = (profile.realEstate || []).find((h) => h.id === holdingId);
    if (!target) return;
    const planet = systems.flatMap((s) => s.planets).find((p) => p.id === target.planetId);
    const salePrice = appraiseRealEstateHolding(target, planet);
    setProfile((prev) => ({
      ...prev,
      credits: prev.credits + salePrice,
      realEstate: (prev.realEstate || []).filter((h) => h.id !== holdingId),
    }));
    audioEngine.playChime('dock');
    showToast(`Sold ${target.name} for +${formatCredits(salePrice)} CR`);
  };

  // --- Economic Mobility, Gigs, Bills & Temptations Handlers ---
  const handleWorkGig = (gigId: string) => {
    const gig = LOCAL_GIGS.find((g) => g.id === gigId);
    if (!gig) return;
    const now = Date.now();
    if ((gigCooldowns[gigId] || 0) > now) return;
    setGigCooldowns((prev) => ({ ...prev, [gigId]: now + gig.cooldownSec * 1000 }));
    setProfile((prev) => {
      const life = prev.lifestyle || createDefaultLifestyleState();
      const nextInv = { ...prev.inventory };
      if (gig.bonusResource) {
        nextInv[gig.bonusResource] = (nextInv[gig.bonusResource] || 0) + 1;
      }
      return {
        ...prev,
        credits: prev.credits + gig.payCredits,
        inventory: nextInv,
        lifestyle: { ...life, gigsCompleted: (life.gigsCompleted || 0) + 1 },
      };
    });
    audioEngine.playChime('mine');
    showToast(
      `Shift complete: +${formatCredits(gig.payCredits)} CR${
        gig.bonusResource ? ` & +1 ${RESOURCES[gig.bonusResource].name}` : ''
      }`,
    );
  };

  const handleToggleSubscription = (subId: string) => {
    const spec = LIFESTYLE_TEMPTATIONS.find((t) => t.id === subId && t.kind === 'subscription');
    if (!spec) return;
    const active = profile.lifestyle?.activeSubscriptions || [];
    if (active.includes(subId)) {
      setProfile((prev) => {
        const life = prev.lifestyle || createDefaultLifestyleState();
        return {
          ...prev,
          lifestyle: {
            ...life,
            activeSubscriptions: life.activeSubscriptions.filter((id) => id !== subId),
          },
        };
      });
      showToast(`Canceled ${spec.name} · Saved ${spec.recurringPerMin} CR/min`);
    } else {
      if (profile.credits < spec.cost) return;
      setProfile((prev) => {
        if (prev.credits < spec.cost) return prev;
        const life = prev.lifestyle || createDefaultLifestyleState();
        return {
          ...prev,
          credits: prev.credits - spec.cost,
          lifestyle: {
            ...life,
            activeSubscriptions: [...life.activeSubscriptions, subId].slice(0, 20),
            totalTemptationSpent: (life.totalTemptationSpent || 0) + spec.cost,
            opportunityCostEstimate: (life.opportunityCostEstimate || 0) + spec.cost,
          },
        };
      });
      showToast(`Subscribed to ${spec.name} (-${spec.recurringPerMin} CR/min)`);
    }
  };

  const handleBuyTemptation = (itemId: string) => {
    const spec = LIFESTYLE_TEMPTATIONS.find((t) => t.id === itemId && t.kind === 'one_time');
    if (!spec || profile.credits < spec.cost) return;
    if (profile.lifestyle?.ownedTemptations?.includes(itemId)) return;
    setProfile((prev) => {
      if (prev.credits < spec.cost) return prev;
      const life = prev.lifestyle || createDefaultLifestyleState();
      return {
        ...prev,
        credits: prev.credits - spec.cost,
        lifestyle: {
          ...life,
          ownedTemptations: [...life.ownedTemptations, itemId].slice(0, 20),
          totalTemptationSpent: (life.totalTemptationSpent || 0) + spec.cost,
          opportunityCostEstimate: (life.opportunityCostEstimate || 0) + spec.cost,
        },
      };
    });
    audioEngine.playChime('mine');
    showToast(`Splurged ${formatCredits(spec.cost)} CR on ${spec.name} (0 CR resale value)`);
  };

  const handlePlayOrbitalSpin = () => {
    if (profile.credits < ORBITAL_SPIN_COST) return;
    const playIdx = (profile.lifestyle?.spinPlays || 0) + 1;
    const outcome = rollOrbitalSpin(playIdx);
    setLastSpinResult(outcome);
    const netLoss = Math.max(0, ORBITAL_SPIN_COST - outcome.payout);
    setProfile((prev) => {
      if (prev.credits < ORBITAL_SPIN_COST) return prev;
      const life = prev.lifestyle || createDefaultLifestyleState();
      return {
        ...prev,
        credits: prev.credits - ORBITAL_SPIN_COST + outcome.payout,
        lifestyle: {
          ...life,
          spinPlays: playIdx,
          totalTemptationSpent: (life.totalTemptationSpent || 0) + netLoss,
          opportunityCostEstimate: (life.opportunityCostEstimate || 0) + netLoss,
        },
      };
    });
    audioEngine.playChime(outcome.payout > ORBITAL_SPIN_COST ? 'dock' : 'mine');
    showToast(`Orbital Spin: ${outcome.label}`);
  };

  const handlePayUnpaidBills = () => {
    const owed = profile.lifestyle?.unpaidBills || 0;
    if (owed <= 0 || profile.credits <= 0) return;
    const pay = Math.min(owed, profile.credits);
    setProfile((prev) => {
      const life = prev.lifestyle || createDefaultLifestyleState();
      const actual = Math.min(life.unpaidBills || 0, prev.credits);
      return {
        ...prev,
        credits: prev.credits - actual,
        lifestyle: { ...life, unpaidBills: Math.max(0, (life.unpaidBills || 0) - actual) },
      };
    });
    audioEngine.playChime('dock');
    showToast(`Paid ${formatCredits(pay)} CR toward unpaid bills`);
  };

  // --- Mercenary Army Handlers ---
  const handleHireMercenary = (unitId: MercenaryUnitId, count: number) => {
    const spec = MERCENARY_UNITS[unitId];
    const totalCost = spec.hireCost * count;
    if (profile.credits < totalCost) return;
    setProfile((prev) => {
      if (prev.credits < totalCost) return prev;
      const merc = prev.mercenaries || createDefaultMercenaryState();
      return {
        ...prev,
        credits: prev.credits - totalCost,
        mercenaries: {
          ...merc,
          units: { ...merc.units, [unitId]: (merc.units[unitId] || 0) + count },
        },
      };
    });
    audioEngine.playChime('craft');
    showToast(`Hired ${count}× ${spec.name} (+${(spec.defensePower * count).toLocaleString()} PWR)`);
  };

  const handleDismissMercenary = (unitId: MercenaryUnitId) => {
    const merc = profile.mercenaries || createDefaultMercenaryState();
    if ((merc.units[unitId] || 0) <= 0) return;
    setProfile((prev) => {
      const m = prev.mercenaries || createDefaultMercenaryState();
      return {
        ...prev,
        mercenaries: {
          ...m,
          units: { ...m.units, [unitId]: Math.max(0, (m.units[unitId] || 0) - 1) },
        },
      };
    });
    showToast(`Dismissed 1 ${MERCENARY_UNITS[unitId].name} · Payroll reduced`);
  };

  const handleSetCargoAllocation = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    setProfile((prev) => {
      const m = prev.mercenaries || createDefaultMercenaryState();
      return { ...prev, mercenaries: { ...m, cargoAllocationPct: clamped } };
    });
  };

  const handleUpdateShip = (
    nextShip: ShipConfig,
    creditDelta: number,
    spentResources?: Partial<Record<ResourceId, number>>,
  ) => {
    setProfile((prev) => {
      const nextInv = { ...prev.inventory };
      if (spentResources) {
        for (const [r, q] of Object.entries(spentResources)) {
          nextInv[r as ResourceId] = Math.max(0, (nextInv[r as ResourceId] || 0) - (q || 0));
        }
      }
      return {
        ...prev,
        credits: Math.max(0, prev.credits + creditDelta),
        ship: nextShip,
        inventory: nextInv,
      };
    });
    engineRef.current?.rebuildPlayerShip(nextShip);
    audioEngine.playChime('craft');
    showToast('Starship configuration updated');
  };

  const handleCraft = (
    output: ResourceId,
    outputQty: number,
    ingredients: Partial<Record<ResourceId, number>>,
    creditCost: number,
  ) => {
    setProfile((prev) => {
      const nextInv = { ...prev.inventory };
      for (const [r, q] of Object.entries(ingredients)) {
        nextInv[r as ResourceId] = Math.max(0, (nextInv[r as ResourceId] || 0) - (q || 0));
      }
      nextInv[output] = (nextInv[output] || 0) + outputQty;
      return { ...prev, credits: Math.max(0, prev.credits - creditCost), inventory: nextInv };
    });
    audioEngine.playChime('craft');
    showToast(`Fabricated +${outputQty} ${RESOURCES[output].name}`);
  };

  const handleTradeCommodity = (resource: ResourceId, deltaQty: number, unitPrice: number) => {
    const curHeld = profile.inventory[resource] || 0;
    if (deltaQty > 0 && profile.credits < unitPrice * deltaQty) return;
    if (deltaQty < 0 && curHeld < Math.abs(deltaQty)) return;

    const taxRatePct = currentSystem.salesTaxRate || 6;
    setProfile((prev) => {
      const cur = prev.inventory[resource] || 0;
      if (deltaQty > 0 && prev.credits < unitPrice * deltaQty) return prev;
      if (deltaQty < 0 && cur < Math.abs(deltaQty)) return prev;
      const fId = currentSystem.factionId;

      if (deltaQty < 0) {
        const qtySold = Math.abs(deltaQty);
        const perkMult = prev.docsVapeOwned ? 1.1 : 1;
        const gross = Math.round(unitPrice * qtySold * perkMult);
        const salesTax = Math.round(gross * (taxRatePct / 100));
        const netProceeds = gross - salesTax;
        const adminCut = Math.round(salesTax * ADMIN_TAX_SHARE);
        return {
          ...prev,
          credits: prev.credits + netProceeds,
          inventory: { ...prev.inventory, [resource]: cur - qtySold },
          factionRep: { ...prev.factionRep, [fId]: (prev.factionRep[fId] || 0) + 1 },
          taxesCollected: (prev.taxesCollected || 0) + salesTax,
          adminTaxPool: (prev.adminTaxPool || 0) + adminCut,
        };
      }

      const cost = Math.round(unitPrice * deltaQty);
      const salesTax = Math.round(cost * (taxRatePct / 100));
      const adminCut = Math.round(salesTax * ADMIN_TAX_SHARE);
      return {
        ...prev,
        credits: prev.credits - cost,
        inventory: { ...prev.inventory, [resource]: cur + deltaQty },
        factionRep: { ...prev.factionRep, [fId]: (prev.factionRep[fId] || 0) + 1 },
        taxesCollected: (prev.taxesCollected || 0) + salesTax,
        adminTaxPool: (prev.adminTaxPool || 0) + adminCut,
      };
    });
    setSystems((prev) => applyPlayerTradeSupplyDemand(prev, currentSystem.id, resource, deltaQty));
    audioEngine.playChime('mine');
  };

  const handleApproveLoan = (offer: LoanOffer, interestRate: number) => {
    if (profile.credits < offer.requestedPrincipal) return;
    const newLoan = createActiveLoanFromOffer(offer, interestRate);
    setProfile((prev) => {
      if (prev.credits < offer.requestedPrincipal) return prev;
      return {
        ...prev,
        credits: prev.credits - offer.requestedPrincipal,
        loans: [newLoan, ...(prev.loans || [])].slice(0, 40),
      };
    });
    audioEngine.playChime('dock');
    showToast(
      `Funded ${offer.borrowerName} · ${formatCredits(offer.requestedPrincipal)} CR at ${newLoan.interestRate}% APR`,
    );
  };

  const handleSeizeCollateral = (loanId: string) => {
    const target = (profile.loans || []).find((l) => l.id === loanId && l.status === 'defaulted');
    if (!target) return;

    if (target.collateral.type === 'enterprise') {
      const borrower = citizens.find((c) => c.id === target.borrowerId);
      const enterprise: SeizedEnterprise = {
        id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: target.collateral.label,
        planetId: target.planetId,
        planetName: target.planetName,
        systemId: target.systemId,
        incomePerMin: target.collateral.incomePerMin || 25_000,
        specialtyResource: borrower?.specialtyResource || target.collateral.resourceId || 'gold',
        seizedFrom: target.borrowerName,
      };
      setProfile((prev) => ({
        ...prev,
        loans: (prev.loans || []).map((l) => (l.id === loanId ? { ...l, status: 'seized' as const } : l)),
        seizedEnterprises: [enterprise, ...(prev.seizedEnterprises || [])].slice(0, 40),
      }));
      audioEngine.playChime('craft');
      showToast(
        `Seized ${enterprise.name} (+${formatCredits(enterprise.incomePerMin)} CR/min)`,
      );
      return;
    }

    const resId = target.collateral.resourceId || 'gold';
    const qty = Math.max(1, target.collateral.quantity || 10);
    setProfile((prev) => ({
      ...prev,
      loans: (prev.loans || []).map((l) => (l.id === loanId ? { ...l, status: 'seized' as const } : l)),
      inventory: {
        ...prev.inventory,
        [resId]: (prev.inventory[resId] || 0) + qty,
      },
    }));
    audioEngine.playChime('craft');
    showToast(`Seized ${qty} ${RESOURCES[resId].name} bullion from ${target.borrowerName}`);
  };

  const handleBuyDocsVape = () => {
    if (profile.docsVapeOwned || profile.credits < DOCS_VAPE_PRICE) return;
    const tax = Math.round(DOCS_VAPE_PRICE * 0.05);
    const adminCut = Math.round(tax * ADMIN_TAX_SHARE);
    setProfile((prev) => ({
      ...prev,
      credits: prev.credits - DOCS_VAPE_PRICE,
      docsVapeOwned: true,
      taxesCollected: (prev.taxesCollected || 0) + tax,
      adminTaxPool: (prev.adminTaxPool || 0) + adminCut,
    }));
    audioEngine.playChime('dock');
    showToast("Doc's vape acquired · Permanent +10% sell price perk unlocked");
  };

  const handleBuyPlanet = (planet: PlanetData) => {
    if (profile.ownedPlanets?.[planet.id] || profile.credits < planet.purchasePrice) return;
    const terms: OwnedAssetTerms = {
      id: planet.id,
      name: planet.name,
      systemId: planet.systemId,
      purchasePrice: planet.purchasePrice,
      taxRate: 10,
      reinvestLevel: 0,
      baseMiningOutput: planet.baseMiningOutput,
      baseTradeOutput: planet.baseTradeOutput,
    };
    const transferTax = Math.round(planet.purchasePrice * 0.02);
    const adminCut = Math.round(transferTax * ADMIN_TAX_SHARE);
    setProfile((prev) => ({
      ...prev,
      credits: prev.credits - planet.purchasePrice,
      ownedPlanets: { ...(prev.ownedPlanets || {}), [planet.id]: terms },
      taxesCollected: (prev.taxesCollected || 0) + transferTax,
      adminTaxPool: (prev.adminTaxPool || 0) + adminCut,
    }));
    audioEngine.playChime('dock');
    showToast(`Acquired planet ${planet.name} for ${formatCredits(planet.purchasePrice)} CR`);
  };

  const handleUpdatePlanetTax = (planetId: string, taxRate: number) => {
    const clamped = Math.max(1, Math.min(20, Math.round(taxRate)));
    setProfile((prev) => {
      const existing = prev.ownedPlanets?.[planetId];
      if (!existing) return prev;
      return {
        ...prev,
        ownedPlanets: {
          ...(prev.ownedPlanets || {}),
          [planetId]: { ...existing, taxRate: clamped },
        },
      };
    });
  };

  const handleReinvestPlanet = (planetId: string) => {
    const existing = profile.ownedPlanets?.[planetId];
    if (!existing || existing.reinvestLevel >= 10) return;
    const cost = getReinvestUpgradeCost(existing);
    if (profile.credits < cost) return;
    setProfile((prev) => {
      const target = prev.ownedPlanets?.[planetId];
      if (!target) return prev;
      return {
        ...prev,
        credits: prev.credits - cost,
        reinvestedTotal: (prev.reinvestedTotal || 0) + cost,
        ownedPlanets: {
          ...(prev.ownedPlanets || {}),
          [planetId]: { ...target, reinvestLevel: target.reinvestLevel + 1 },
        },
      };
    });
    audioEngine.playChime('craft');
    showToast(`Reinvested in ${existing.name} infrastructure (+35% yield)`);
  };

  const handleBuyStation = (station: SpaceStation) => {
    const price = station.purchasePrice || STATION_BASE_PRICE;
    if (profile.ownedStations?.[station.id] || profile.credits < price) return;
    const terms: OwnedAssetTerms = {
      id: station.id,
      name: station.name,
      systemId: station.systemId,
      purchasePrice: price,
      taxRate: station.taxRate || 10,
      reinvestLevel: 0,
      baseMiningOutput: Math.round(Math.max(90_000, station.tradeVolume * 0.25)),
      baseTradeOutput: Math.round(Math.max(180_000, station.tradeVolume * 0.5)),
    };
    const transferTax = Math.round(price * 0.02);
    const adminCut = Math.round(transferTax * ADMIN_TAX_SHARE);
    setProfile((prev) => ({
      ...prev,
      credits: prev.credits - price,
      ownedStations: { ...(prev.ownedStations || {}), [station.id]: terms },
      taxesCollected: (prev.taxesCollected || 0) + transferTax,
      adminTaxPool: (prev.adminTaxPool || 0) + adminCut,
    }));
    audioEngine.playChime('dock');
    showToast(`Purchased station ${station.name} for ${formatCredits(price)} CR`);
  };

  const handleUpdateStationTax = (stationId: string, taxRate: number) => {
    const clamped = Math.max(1, Math.min(20, Math.round(taxRate)));
    setProfile((prev) => {
      const existing = prev.ownedStations?.[stationId];
      if (!existing) return prev;
      return {
        ...prev,
        ownedStations: {
          ...(prev.ownedStations || {}),
          [stationId]: { ...existing, taxRate: clamped },
        },
      };
    });
  };

  const handleReinvestStation = (stationId: string) => {
    const existing = profile.ownedStations?.[stationId];
    if (!existing || existing.reinvestLevel >= 10) return;
    const cost = getReinvestUpgradeCost(existing);
    if (profile.credits < cost) return;
    setProfile((prev) => {
      const target = prev.ownedStations?.[stationId];
      if (!target) return prev;
      return {
        ...prev,
        credits: prev.credits - cost,
        reinvestedTotal: (prev.reinvestedTotal || 0) + cost,
        ownedStations: {
          ...(prev.ownedStations || {}),
          [stationId]: { ...target, reinvestLevel: target.reinvestLevel + 1 },
        },
      };
    });
    audioEngine.playChime('craft');
    showToast(`Reinvested in ${existing.name} trade bays (+35% yield)`);
  };

  const handleBuildStation = (name: string, factionId: FactionId) => {
    if (profile.credits < STATION_BASE_PRICE) return;
    const pos = engineRef.current?.getPlayerPosition() || [120, 15, 120];
    const stationPos: [number, number, number] = [pos[0] + 45, pos[1], pos[2] - 45];
    const ownerId = user?.uid || 'local';
    const newStation: SpaceStation = {
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId,
      ownerName: profile.callsign,
      name,
      systemId: currentSystem.id,
      position: stationPos,
      modules: ['docking_ring'],
      factionId,
      tradeVolume: 650_000,
      purchasePrice: STATION_BASE_PRICE,
      taxRate: 10,
    };

    const ownership: OwnedAssetTerms = {
      id: newStation.id,
      name: newStation.name,
      systemId: newStation.systemId,
      purchasePrice: STATION_BASE_PRICE,
      taxRate: 10,
      reinvestLevel: 0,
      baseMiningOutput: 120_000,
      baseTradeOutput: 240_000,
    };

    setProfile((prev) => ({
      ...prev,
      credits: prev.credits - STATION_BASE_PRICE,
      ownedStations: { ...(prev.ownedStations || {}), [newStation.id]: ownership },
      factionRep: { ...prev.factionRep, [factionId]: (prev.factionRep[factionId] || 0) + 15 },
    }));
    setPlayerStations((prev) => [...prev, newStation]);
    mpRef.current?.sendStationBuilt(newStation);

    // Shift sector faction influence toward chosen faction
    setSystems((prev) =>
      prev.map((sys) => {
        if (sys.id !== currentSystem.id) return sys;
        const ctrl = { ...sys.factionControl };
        ctrl[factionId] = Math.min(85, ctrl[factionId] + 12);
        return { ...sys, factionControl: ctrl };
      }),
    );

    if (user) {
      void saveCloudStation(user.uid, newStation, true).catch(() => {});
    }
    audioEngine.playChime('dock');
    showToast(`Commissioned station "${name}" in ${currentSystem.name}`);
  };

  const handleClaimAdminTax = () => {
    const pool = Math.max(0, Math.round(profile.adminTaxPool || 0));
    if (pool <= 0) return;
    setProfile((prev) => ({
      ...prev,
      credits: prev.credits + (prev.adminTaxPool || 0),
      adminTaxPool: 0,
    }));
    audioEngine.playChime('dock');
    showToast(`Claimed ${formatCredits(pool)} CR from 1% tax pool`);
  };

  const handleReinvestAdminTax = (extraAmount?: number) => {
    if (typeof extraAmount === 'number') {
      if (profile.credits < extraAmount || extraAmount <= 0) return;
      setProfile((prev) => ({
        ...prev,
        credits: prev.credits - extraAmount,
        reinvestedTotal: (prev.reinvestedTotal || 0) + extraAmount,
      }));
      audioEngine.playChime('craft');
      showToast(`Reinvested ${formatCredits(extraAmount)} CR into galactic economy`);
      return;
    }

    const pool = Math.max(0, Math.round(profile.adminTaxPool || 0));
    if (pool <= 0) return;
    setProfile((prev) => ({
      ...prev,
      adminTaxPool: 0,
      reinvestedTotal: (prev.reinvestedTotal || 0) + pool,
    }));
    audioEngine.playChime('craft');
    showToast(`Reinvested ${formatCredits(pool)} CR tax pool · Global yield increased`);
  };

  const handleAddStationModule = (stationId: string, moduleId: StationModuleId) => {
    const spec = STATION_MODULES[moduleId];
    if (profile.credits < spec.costCredits) return;

    let updatedStation: SpaceStation | null = null;
    setPlayerStations((prev) =>
      prev.map((st) => {
        if (st.id !== stationId || st.modules.includes(moduleId)) return st;
        updatedStation = {
          ...st,
          modules: [...st.modules, moduleId],
          tradeVolume: st.tradeVolume + spec.incomeBonus * 2,
        };
        return updatedStation;
      }),
    );

    setProfile((prev) => {
      const nextInv = { ...prev.inventory };
      for (const [r, q] of Object.entries(spec.ingredients)) {
        nextInv[r as ResourceId] = Math.max(0, (nextInv[r as ResourceId] || 0) - (q || 0));
      }
      return { ...prev, credits: prev.credits - spec.costCredits, inventory: nextInv };
    });

    if (updatedStation) {
      mpRef.current?.sendStationBuilt(updatedStation);
      if (user) {
        void saveCloudStation(user.uid, updatedStation, false).catch(() => {});
      }
    }
    audioEngine.playChime('craft');
    showToast(`Installed ${spec.name}`);
  };

  const handleCreateTradeRoute = (fromStationId: string, toStationId: string, commodity: ResourceId) => {
    const sA = allStations.find((s) => s.id === fromStationId);
    const sB = allStations.find((s) => s.id === toStationId);
    if (!sA || !sB || fromStationId === toStationId) return;

    const baseProfit = RESOURCES[commodity].basePrice;
    const modBonus = (sA.modules.length + sB.modules.length) * 45;
    const crossSystemBonus = sA.systemId !== sB.systemId ? 180 : 60;

    const route: TradeRoute = {
      id: `rt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: user?.uid || 'local',
      fromStationId,
      toStationId,
      fromSystemId: sA.systemId,
      toSystemId: sB.systemId,
      commodity,
      profitPerMinute: Math.round(baseProfit * 0.6 + modBonus + crossSystemBonus),
      active: true,
    };

    setTradeRoutes((prev) => [...prev, route]);
    if (user) {
      void saveCloudTradeRoute(user.uid, route).catch(() => {});
    }
    audioEngine.playChime('dock');
    showToast(`Trade link established (+${route.profitPerMinute} CR/min)`);
  };

  const handleDeleteTradeRoute = (routeId: string) => {
    setTradeRoutes((prev) => prev.filter((r) => r.id !== routeId));
    if (user) {
      void deleteCloudTradeRoute(routeId).catch(() => {});
    }
  };

  const handleJoinRoom = (nextRoom: string, nextCallsign: string) => {
    setProfile((prev) => ({ ...prev, callsign: nextCallsign.slice(0, 24) }));
    setRoomCode(nextRoom);
    mpRef.current?.connect({
      roomCode: nextRoom,
      callsign: nextCallsign,
      universeSeed: profile.universeSeed,
      systemId: profile.currentSystemId,
      chassis: profile.ship.chassis,
      hullColor: profile.ship.hullColor,
      thrusterColor: profile.ship.thrusterColor,
    });
    showToast(`Joining squadron room ${nextRoom}`);
  };

  const handleCloudAuth = async () => {
    if (user) {
      await signOutPilot();
      showToast('Signed out · Local save active');
    } else {
      try {
        await signInWithGoogle();
      } catch {
        showToast('Sign-in canceled');
      }
    }
  };

  const hullPct = Math.round((telemetry.hull / Math.max(1, telemetry.maxHull)) * 100);
  const shieldPct = Math.round((telemetry.shield / Math.max(1, telemetry.maxShield)) * 100);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#050810]">
      {/* Dedicated Isolated 3D WebGL Viewport Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* Minimal Center Flight Reticle (Space mode only, unobtrusive) */}
      {!telemetry.surfaceMode && activePanel === 'none' && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="relative w-12 h-12 flex items-center justify-center opacity-55">
            <Crosshair className="w-6 h-6 text-cyan-300 stroke-[1.5]" />
          </div>
        </div>
      )}

      {/* Clean Single-Row Top Bar (Mobile responsive, no backdrop-blur over WebGL) */}
      <header className="fixed top-0 inset-x-0 z-20 flex items-center justify-between gap-2 sm:gap-6 px-3 sm:px-5 py-2.5 sm:py-3 bg-[#060a14]/90 border-b border-slate-800/80">
          {/* Zone 1: Brand Wordmark + Mobile Credits */}
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="font-display text-sm sm:text-base font-bold tracking-[0.14em] text-white whitespace-nowrap">
              ASTRALIS
            </span>
            <span className="md:hidden font-mono-tabular text-xs font-semibold text-amber-400">
              {formatCredits(profile.credits)} CR
            </span>
          </div>

          {/* Zone 2: Quiet Unboxed Sector & Ship Metadata */}
          <div className="hidden md:flex items-center gap-2.5 text-xs font-mono-tabular text-slate-300 truncate">
            <span className="text-white font-semibold">{currentSystem.name}</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span style={{ color: FACTIONS[currentSystem.factionId].color }}>
              {FACTIONS[currentSystem.factionId].name}
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-amber-400 font-semibold">{formatCredits(profile.credits)} CR</span>
            {telemetry.controllerConnected && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-cyan-300">
                  <Gamepad2 className="w-3.5 h-3.5" />
                  Controller Ready
                </span>
              </>
            )}
            {remotePilots.length > 0 && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-emerald-400">{remotePilots.length + 1} Wingmen</span>
              </>
            )}
            {isAdmin && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                  <Shield className="w-3.5 h-3.5" />
                  Admin
                </span>
              </>
            )}
          </div>

          {/* Zone 3: New Pilot & Cloud Progression Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setActivePanel('new_character')}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              title="Start Over or Create a New Character (0 CR)"
            >
              <UserPlus className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden lg:inline">New Pilot</span>
            </button>
            <button
              onClick={() => void handleCloudAuth()}
              className="flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-medium text-slate-100 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              title={user ? `Signed in as ${user.email}` : 'Sign in with Google for cross-platform cloud saves'}
            >
              {user ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">{cloudStatus === 'saving' ? 'Saving...' : 'Cloud Synced'}</span>
                  <LogOut className="w-3 h-3 text-slate-400 sm:ml-1" />
                </>
              ) : (
                <>
                  <Cloud className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="hidden sm:inline">Cloud Save Sign In</span>
                  <span className="sm:hidden">Sign In</span>
                </>
              )}
            </button>
          </div>
        </header>

      {/* Diegetic Flight HUD: Corner Mute Toggle, Directional Beacon Bearing & Buy Fuel */}
      <FlightDiegeticHud
        telemetry={telemetry}
        muted={muted}
        hideFlightOverlays={activePanel !== 'none' || logbookOpen}
        fuelUnitPrice={fuelUnitPrice}
        buoyRefuelCost={buoyRefuelCost}
        remoteRefuelCost={remoteRefuelCost}
        onToggleMute={() => {
          audioEngine.init();
          const next = !muted;
          setMuted(next);
          audioEngine.setMuted(next);
        }}
        onDeepScan={() => {
          engineRef.current?.triggerDeepScan();
        }}
        onResolveBeacon={() => {
          engineRef.current?.resolveNearestBeacon();
        }}
        onBuyFuelAtBuoy={() => {
          handleBuyFuel(telemetry.nearestBuoyName || 'Refuel Buoy', false);
        }}
        onBuyFuelRemote={() => {
          handleBuyFuel('Orbital Fuel Drone', true);
        }}
        onOpenLogbook={() => {
          setActivePanel('none');
          setLogbookOpen(true);
        }}
      />

      {/* Mobile Touch Controls Overlay */}
      {activePanel === 'none' && !logbookOpen && showTouchControls && (
        <MobileControls
          surfaceMode={telemetry.surfaceMode}
          canLand={telemetry.canLand}
          canDock={telemetry.canDock}
          onTouchChange={(partial) => engineRef.current?.setTouchInput(partial)}
          onInteract={() => engineRef.current?.triggerInteract()}
          onScan={() => {
            engineRef.current?.triggerDeepScan();
          }}
          onExitSurface={() => engineRef.current?.exitSurfaceMode()}
        />
      )}

      {/* Subtle Event Toast (Top-Center below beacon strip) */}
      {toast && (
        <div className="pointer-events-none fixed top-28 sm:top-28 left-1/2 -translate-x-1/2 z-30 max-w-[92vw] px-3.5 py-2 rounded-lg bg-[#091122]/95 border border-cyan-500/40 text-xs font-medium text-cyan-100 truncate">
          {toast}
        </div>
      )}

      {/* Contextual Surface / Approach Action Strip (above bottom dock) */}
      {activePanel === 'none' && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2.5 px-4">
          {telemetry.surfaceMode && surfacePlanet && (
            <div className="flex flex-wrap items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#070d1b]/95 border border-cyan-500/40">
              <span className="font-display text-xs font-semibold text-white">
                {surfacePlanet.name} Surface · {surfacePlanet.biomeLabel} · Pop{' '}
                {surfacePlanet.population.toLocaleString()}
              </span>
              <button
                onClick={() => {
                  const msg = engineRef.current?.pulseSurfaceScan();
                  if (msg) showToast(msg);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Radar className="w-3.5 h-3.5" />
                Scan &amp; Harvest
              </button>
              <button
                onClick={() => setActivePanel('property')}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                {profile.homeProperty?.planetId === surfacePlanet.id && !profile.homeProperty.sold
                  ? 'My Pod & Farm'
                  : 'Planet Real Estate'}
              </button>
              <button
                onClick={() => {
                  setBankPlanetFocusId(surfacePlanet.id);
                  setActivePanel('bank');
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Landmark className="w-3.5 h-3.5 text-amber-400" />
                Citizens &amp; Loans
              </button>
              <button
                onClick={() => engineRef.current?.exitSurfaceMode()}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Rocket className="w-3.5 h-3.5" />
                Launch to Orbit (Y)
              </button>
            </div>
          )}

          {!telemetry.surfaceMode && telemetry.canLand && telemetry.nearestPlanet && (
            <div className="flex flex-wrap items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#070d1b]/95 border border-cyan-500/50">
              <span className="font-display text-xs font-semibold text-white">
                {telemetry.nearestPlanet.name} Orbital Approach
              </span>
              <button
                onClick={() => handleLaunchPlanetSurface(telemetry.nearestPlanet!)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                Land &amp; Explore (L / Y)
              </button>
            </div>
          )}

          {!telemetry.surfaceMode && telemetry.canDock && telemetry.nearestStation && (
            <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#070d1b]/95 border border-emerald-500/50">
              <span className="font-display text-xs font-semibold text-white">
                {telemetry.nearestStation.name} Docking Corridor
              </span>
              <button
                onClick={() => setActivePanel('stations')}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                Dock &amp; Trade (L / Y)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Unified Collapsible Bottom Flight & Command Dock (Zero side-panel occlusion) */}
      <div
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(980px,95vw)] transition-transform duration-200 ${
          hudCollapsed ? 'translate-y-[calc(100%-26px)]' : 'translate-y-0'
        }`}
      >
          {/* Collapse Handle */}
          <div className="flex justify-center">
            <button
              onClick={() => setHudCollapsed((c) => !c)}
              className="flex items-center gap-1 px-3 py-1 rounded-t-lg bg-[#070d1b]/95 border border-b-0 border-slate-800 text-[11px] font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            >
              {hudCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {hudCollapsed ? 'Show Controls' : 'Hide Controls'}
            </button>
          </div>

          <div className="rounded-xl bg-[#070d1b]/95 border border-slate-800 px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5 sm:gap-3">
            {/* Compact Flight Telemetry */}
            <div className="hidden sm:flex flex-wrap items-center gap-4">
              <div className="min-w-[82px]">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Velocity</div>
                <div className="font-mono-tabular text-sm font-semibold text-white">
                  {telemetry.speed} <span className="text-[11px] text-slate-400">m/s</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="w-20 space-y-1">
                  <div className="flex justify-between text-[10px] font-mono-tabular">
                    <span className={telemetry.fuel < 25 ? 'text-amber-400 font-semibold' : 'text-emerald-400'}>
                      FUEL
                    </span>
                    <span className={telemetry.fuel < 25 ? 'text-amber-200' : 'text-slate-300'}>
                      {Math.round(telemetry.fuel)}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-colors ${
                        telemetry.fuel < 25 ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, telemetry.fuel))}%` }}
                    />
                  </div>
                </div>
                {telemetry.fuel < 95 && (
                  <button
                    onClick={() => handleBuyFuel('Orbital Fuel Drone', true)}
                    className="px-2 py-1 rounded bg-amber-500/20 border border-amber-500/45 text-[10px] font-mono-tabular font-semibold text-amber-200 hover:bg-amber-500/35 transition-colors whitespace-nowrap cursor-pointer"
                    title={`Buy full tank (${formatCredits(remoteRefuelCost)} CR)`}
                  >
                    +Fuel ({formatCredits(remoteRefuelCost)})
                  </button>
                )}
              </div>

              <div className="w-16 space-y-1">
                <div className="flex justify-between text-[10px] font-mono-tabular">
                  <span className={telemetry.overheated || telemetry.heat > 75 ? 'text-rose-400' : 'text-orange-300'}>
                    HEAT
                  </span>
                  <span className="text-slate-300">{telemetry.heat}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${
                      telemetry.overheated || telemetry.heat > 75 ? 'bg-rose-500' : 'bg-orange-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, telemetry.heat))}%` }}
                  />
                </div>
              </div>

              <div className="w-20 space-y-1">
                <div className="flex justify-between text-[10px] font-mono-tabular">
                  <span className="text-cyan-400">SHD</span>
                  <span className="text-slate-300">{shieldPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-cyan-400" style={{ width: `${shieldPct}%` }} />
                </div>
              </div>

              <div className="w-20 space-y-1">
                <div className="flex justify-between text-[10px] font-mono-tabular">
                  <span className="text-amber-400">HULL</span>
                  <span className="text-slate-300">{hullPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-amber-400" style={{ width: `${hullPct}%` }} />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => engineRef.current?.toggleFlightAssist()}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-mono-tabular border transition-colors whitespace-nowrap cursor-pointer ${
                    telemetry.flightAssist
                      ? 'bg-slate-800 border-slate-700 text-cyan-300'
                      : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  }`}
                  title="Toggle Flight Assist vs Newtonian Drift (B)"
                >
                  {telemetry.flightAssist ? 'FA: ON' : 'FA: DRIFT'}
                </button>
                <button
                  onClick={() => engineRef.current?.cyclePowerMode()}
                  className="px-2.5 py-1.5 rounded-md bg-slate-800 border border-slate-700 text-[11px] font-mono-tabular text-slate-200 hover:bg-slate-700 transition-colors uppercase whitespace-nowrap cursor-pointer"
                  title="Cycle Power Routing (P)"
                >
                  PWR: {telemetry.powerMode.slice(0, 3)}
                </button>
              </div>
            </div>

            {/* Unified Command Actions (Horizontally scrollable on narrow mobile screens) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
              <button
                onClick={() => setActivePanel('galaxy')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                title="Galaxy Map & Planets (M)"
              >
                <MapIcon className="w-3.5 h-3.5" />
                Galaxy
              </button>
              <button
                onClick={() => setActivePanel('property')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                title="Home Living Pod, Farm Yard & Planetary Real Estate (R)"
              >
                <Home className="w-3.5 h-3.5 text-emerald-400" />
                Home
              </button>
              <button
                onClick={() => setActivePanel('lifestyle')}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer shrink-0 ${
                  (profile.lifestyle?.unpaidBills || 0) > 0
                    ? 'bg-rose-500/20 border border-rose-500/40 text-rose-200 hover:bg-rose-500/30'
                    : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                }`}
                title="Economic Mobility, Zero-Capital Gigs, Expenses & Temptations (G)"
              >
                <Wallet className="w-3.5 h-3.5 text-amber-400" />
                Earn
              </button>
              <button
                onClick={() => setActivePanel('stocks')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                title="Galactic Stock & Crypto Exchange (K)"
              >
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                Exchange
              </button>
              <button
                onClick={() => setActivePanel('crafting')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                title="Food, Minerals, Bullion & Crafting Market (C)"
              >
                <Hammer className="w-3.5 h-3.5 text-cyan-400" />
                Market
              </button>
              <button
                onClick={() => setActivePanel('defense')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                title="Mercenary Armies & Pirate Defense (V)"
              >
                <Swords className="w-3.5 h-3.5 text-cyan-300" />
                Defense
              </button>
              <button
                onClick={() => setActivePanel('stations')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                title="Space Stations & Trade Routes (N)"
              >
                <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                Stations
              </button>
              <button
                onClick={() => {
                  setBankPlanetFocusId(null);
                  setActivePanel('bank');
                }}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer shrink-0 ${
                  defaultedLoansCount > 0
                    ? 'bg-amber-500/20 border border-amber-500/40 text-amber-200 hover:bg-amber-500/30'
                    : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                }`}
                title="Galactic Bank, AI Loans & Planetary Citizens (O)"
              >
                <Landmark className="w-3.5 h-3.5 text-amber-400" />
                Bank{defaultedLoansCount > 0 ? ` (${defaultedLoansCount})` : ''}
              </button>
              <button
                onClick={() => setActivePanel('hangar')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                title="Ship Hangar & Upgrades (H)"
              >
                <Wrench className="w-3.5 h-3.5 text-amber-400" />
                Hangar
              </button>
              <button
                onClick={() => setActivePanel('glossary')}
                className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                title="Optional Economics Field Glossary (I)"
              >
                <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
                Glossary
              </button>
              <button
                onClick={() => setActivePanel('multiplayer')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer shrink-0"
              >
                <Users className="w-3.5 h-3.5 text-cyan-300" />
                Co-Op
              </button>
              <button
                onClick={() => setActivePanel('controls')}
                className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                title="GTA Controller Layout, Touch & Audio Mix"
              >
                <Sliders className="w-3.5 h-3.5" />
                Controls
              </button>
              {isAdmin && (
                <button
                  onClick={() => setActivePanel('admin')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                  title="Open Fleet Admin Console"
                >
                  <Shield className="w-3.5 h-3.5" />
                  Admin
                </button>
              )}
            </div>
          </div>
      </div>

      {/* System Modals */}
      {activePanel === 'galaxy' && (
        <GalaxyMapModal
          systems={systems}
          currentSystemId={profile.currentSystemId}
          universeSeed={profile.universeSeed}
          credits={profile.credits}
          discoveredSystems={profile.discoveredSystems}
          discoveredPlanets={profile.discoveredPlanets}
          factionRep={profile.factionRep}
          stations={allStations}
          tradeRoutes={tradeRoutes}
          ownedPlanets={profile.ownedPlanets || {}}
          reinvestBonus={reinvestBonus}
          onWarpToSystem={handleWarpToSystem}
          onAutopilotPlanet={(planet) => {
            engineRef.current?.setAutopilotToPlanet(planet.id);
            showToast(`Autopilot engaged: ${planet.name}`);
          }}
          onLaunchPlanetSurface={handleLaunchPlanetSurface}
          onBuyPlanet={handleBuyPlanet}
          onUpdatePlanetTax={handleUpdatePlanetTax}
          onReinvestPlanet={handleReinvestPlanet}
          onInspectPlanetCitizens={(planetId) => {
            setBankPlanetFocusId(planetId);
            setActivePanel('bank');
          }}
          onGenerateNewUniverse={handleGenerateNewUniverse}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'bank' && (
        <EconomyBankModal
          systems={systems}
          currentSystem={currentSystem}
          initialPlanetId={bankPlanetFocusId}
          credits={profile.credits}
          citizens={citizens}
          loanOffers={loanOffers}
          activeLoans={profile.loans || []}
          seizedEnterprises={profile.seizedEnterprises || []}
          reinvestBonus={reinvestBonus}
          onApproveLoan={handleApproveLoan}
          onSeizeCollateral={handleSeizeCollateral}
          onClose={() => {
            setBankPlanetFocusId(null);
            setActivePanel('none');
          }}
        />
      )}

      {activePanel === 'hangar' && (
        <ShipHangarModal
          ship={profile.ship}
          credits={profile.credits}
          inventory={profile.inventory}
          hull={telemetry.hull}
          maxHull={telemetry.maxHull}
          onUpdateShip={handleUpdateShip}
          onRepairHull={() => {
            const cost = Math.max(50, Math.round((telemetry.maxHull - telemetry.hull) * 3));
            if (profile.credits < cost) return;
            setProfile((prev) => ({ ...prev, credits: prev.credits - cost }));
            engineRef.current?.repairShip();
            showToast('Hull & deflector shields restored');
          }}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'crafting' && (
        <CraftingModal
          inventory={profile.inventory}
          credits={profile.credits}
          currentSystem={currentSystem}
          docsVapeOwned={Boolean(profile.docsVapeOwned)}
          onBuyDocsVape={handleBuyDocsVape}
          onCraft={handleCraft}
          onTradeCommodity={handleTradeCommodity}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'stocks' && (
        <StockExchangeModal
          stocks={stocks}
          portfolio={profile.stockPortfolio || {}}
          aiTrades={aiStockTrades}
          credits={profile.credits}
          isAdmin={isAdmin}
          onTradeStock={handleTradeStock}
          onShortStock={handleShortStock}
          onCreateCustomAsset={handleCreateCustomAsset}
          onDeleteCustomAsset={handleDeleteCustomAsset}
          onTriggerCatalyst={handleTriggerMarketCatalyst}
          onOpenGlossary={() => setActivePanel('glossary')}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'property' && (
        <PropertyHomeModal
          credits={profile.credits}
          homeProperty={profile.homeProperty}
          realEstate={profile.realEstate || []}
          currentSystem={currentSystem}
          allSystems={systems}
          reinvestBonus={reinvestBonus}
          onUpgradePod={handleUpgradeHomePod}
          onUpgradeYard={handleUpgradeHomeYard}
          onBuyHomeInfra={handleBuyHomeInfra}
          onPlantCrop={handlePlantCrop}
          onHarvestCrop={handleHarvestCrop}
          onHarvestAllCrops={handleHarvestAllCrops}
          onSellHome={handleSellHomeProperty}
          onBuyNewHome={handleBuyNewHome}
          onBuyRealEstate={handleBuyRealEstate}
          onUpgradeRealEstate={handleUpgradeRealEstate}
          onSellRealEstate={handleSellRealEstate}
          onOpenGlossary={() => setActivePanel('glossary')}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'lifestyle' && (
        <LifestyleMobilityModal
          profile={profile}
          systems={systems}
          stocks={stocks}
          reinvestBonus={reinvestBonus}
          gigCooldowns={gigCooldowns}
          lastSpinResult={lastSpinResult}
          onWorkGig={handleWorkGig}
          onToggleSubscription={handleToggleSubscription}
          onBuyTemptation={handleBuyTemptation}
          onPlayOrbitalSpin={handlePlayOrbitalSpin}
          onPayUnpaidBills={handlePayUnpaidBills}
          onOpenGlossary={() => setActivePanel('glossary')}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'defense' && (
        <MercenaryDefenseModal
          credits={profile.credits}
          mercenaries={profile.mercenaries || createDefaultMercenaryState()}
          currentSystemName={currentSystem.name}
          currentSystemDanger={currentSystem.dangerLevel}
          onHireUnit={handleHireMercenary}
          onDismissUnit={handleDismissMercenary}
          onSetCargoAllocation={handleSetCargoAllocation}
          onOpenGlossary={() => setActivePanel('glossary')}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'glossary' && (
        <EconomicsGlossaryModal onClose={() => setActivePanel('none')} />
      )}

      {activePanel === 'stations' && (
        <StationsTradeModal
          currentSystem={currentSystem}
          systems={systems}
          stations={allStations}
          tradeRoutes={tradeRoutes}
          credits={profile.credits}
          inventory={profile.inventory}
          ownerUid={user?.uid || 'local'}
          ownedStations={profile.ownedStations || {}}
          ownedPlanets={profile.ownedPlanets || {}}
          reinvestBonus={reinvestBonus}
          onBuildStation={handleBuildStation}
          onBuyStation={handleBuyStation}
          onUpdateStationTax={handleUpdateStationTax}
          onReinvestStation={handleReinvestStation}
          onAddModule={handleAddStationModule}
          onCreateTradeRoute={handleCreateTradeRoute}
          onDeleteTradeRoute={handleDeleteTradeRoute}
          onAutopilotStation={(stId) => {
            engineRef.current?.setAutopilotToStation(stId);
            showToast('Autopilot locked onto orbital station');
          }}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'multiplayer' && (
        <MultiplayerModal
          connected={mpConnected}
          roomCode={roomCode}
          callsign={profile.callsign}
          universeSeed={profile.universeSeed}
          remotePilots={remotePilots}
          systems={systems}
          chatMessages={chatMessages}
          onJoinRoom={handleJoinRoom}
          onSendChat={(text) => mpRef.current?.sendChat(text, currentSystem.name)}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'controls' && (
        <ControlsAudioModal
          controllerConnected={telemetry.controllerConnected}
          controllerName={telemetry.controllerName}
          muted={muted}
          musicVolume={musicVolume}
          sfxVolume={sfxVolume}
          ecoGraphics={ecoGraphics}
          touchControlsMode={touchControlsMode}
          onTouchControlsMode={setTouchControlsMode}
          onToggleEcoGraphics={() => {
            setEcoGraphics((prev) => {
              const next = !prev;
              engineRef.current?.setEcoMode(next);
              showToast(next ? 'Eco GPU mode enabled (30 FPS cap)' : 'Full performance GPU mode');
              return next;
            });
          }}
          onToggleMute={() => {
            const next = !muted;
            setMuted(next);
            audioEngine.setMuted(next);
          }}
          onMusicVolume={(v) => {
            setMusicVolume(v);
            audioEngine.setMusicVolume(v);
          }}
          onSfxVolume={(v) => {
            setSfxVolume(v);
            audioEngine.setSfxVolume(v);
          }}
          onOpenNewCharacter={() => setActivePanel('new_character')}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'new_character' && (
        <NewCharacterModal
          currentCallsign={profile.callsign}
          currentCredits={profile.credits}
          currentUniverseSeed={profile.universeSeed}
          cloudSignedIn={Boolean(user)}
          isAdmin={isAdmin}
          isResetting={isResettingCharacter}
          onConfirmNewCharacter={handleStartNewCharacter}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'admin' && isAdmin && user && (
        <AdminPanelModal
          adminEmail={user.email || ''}
          currentUid={user.uid}
          profile={profile}
          reinvestBonus={reinvestBonus}
          stocks={stocks}
          onSetCredits={(credits) => {
            setProfile((prev) => ({ ...prev, credits: Math.max(0, Math.round(credits)) }));
            showToast(`Treasury set to ${formatCredits(Math.max(0, Math.round(credits)))} CR`);
          }}
          onClaimTaxPool={handleClaimAdminTax}
          onReinvestTaxPool={handleReinvestAdminTax}
          onCreateCustomAsset={handleCreateCustomAsset}
          onDeleteCustomAsset={handleDeleteCustomAsset}
          onTriggerCatalyst={handleTriggerMarketCatalyst}
          onGrantAllResources={(amount) => {
            setProfile((prev) => {
              const nextInv = { ...prev.inventory };
              for (const key of Object.keys(RESOURCES) as ResourceId[]) {
                nextInv[key] = (nextInv[key] || 0) + amount;
              }
              return { ...prev, inventory: nextInv };
            });
            audioEngine.playChime('craft');
            showToast(`+${amount} of all crafting materials added`);
          }}
          onMaxOutShip={() => {
            const maxedShip: ShipConfig = {
              ...profile.ship,
              weaponLevel: 5,
              shieldLevel: 5,
              engineLevel: 5,
              hullLevel: 5,
              cargoLevel: 5,
            };
            setProfile((prev) => ({ ...prev, ship: maxedShip }));
            engineRef.current?.rebuildPlayerShip(maxedShip);
            engineRef.current?.repairShip();
            audioEngine.playChime('craft');
            showToast('All ship subsystems upgraded to Tier 5');
          }}
          onUnlockGalaxy={() => {
            const allSysIds = systems.map((s) => s.id);
            const allPlanetIds = systems.flatMap((s) => s.planets.map((p) => p.id));
            setProfile((prev) => ({
              ...prev,
              discoveredSystems: allSysIds.slice(0, 32),
              discoveredPlanets: allPlanetIds.slice(0, 128),
            }));
            audioEngine.playChime('dock');
            showToast('Full galactic cartography unlocked');
          }}
          onClose={() => setActivePanel('none')}
        />
      )}
      {logbookOpen && (
        <ExpeditionLogbookCard
          logbook={logbook}
          currentSystemName={currentSystem.name}
          currentFuel={telemetry.fuel}
          refuelCost={remoteRefuelCost}
          onBuyFuel={() => handleBuyFuel('Orbital Fuel Drone', true)}
          onCopySeed={(shareUrl) => {
            showToast(`Copied shareable seed link (${shareUrl.split('?')[1] || logbook.seed})`);
          }}
          onRetrySameSeed={() => handleStartExpeditionSeed(logbook.seed)}
          onRollNewSeed={() => handleStartExpeditionSeed(generateRandomUniverseSeed())}
          onLoadSeed={(seed) => handleStartExpeditionSeed(seed)}
          onClose={() => setLogbookOpen(false)}
        />
      )}
    </div>
  );
}
