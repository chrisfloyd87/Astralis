import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  Home,
  Leaf,
  MapPin,
  Sprout,
  Sun,
  Warehouse,
  X,
} from 'lucide-react';
import type {
  HomeProperty,
  PlanetData,
  RealEstateHolding,
  RealEstateListing,
  ResourceId,
  StarSystem,
} from '../types/game';
import { formatCredits, RESOURCES } from '../game/crafting';
import {
  appraiseHomeProperty,
  appraiseRealEstateHolding,
  calculateRealEstateRentPerMin,
  FARMABLE_CROPS,
  generatePlanetRealEstateListings,
  getRealEstateUpgradeCost,
  POD_TIER_SPECS,
  SOLAR_ARRAY_COST,
  STORAGE_SILO_COST,
  YARD_LEVEL_SPECS,
} from '../game/sandboxEconomy';

interface PropertyHomeModalProps {
  credits: number;
  homeProperty?: HomeProperty;
  realEstate: RealEstateHolding[];
  currentSystem: StarSystem;
  allSystems: StarSystem[];
  reinvestBonus: number;
  onUpgradePod: () => void;
  onUpgradeYard: () => void;
  onBuyHomeInfra: (kind: 'solar' | 'silo') => void;
  onPlantCrop: (plotId: string, cropId: ResourceId) => void;
  onHarvestCrop: (plotId: string) => void;
  onHarvestAllCrops: () => void;
  onSellHome: () => void;
  onBuyNewHome: (planet: PlanetData) => void;
  onBuyRealEstate: (listing: RealEstateListing) => void;
  onUpgradeRealEstate: (holdingId: string) => void;
  onSellRealEstate: (holdingId: string) => void;
  onOpenGlossary: () => void;
  onClose: () => void;
}

export const PropertyHomeModal: React.FC<PropertyHomeModalProps> = ({
  credits,
  homeProperty,
  realEstate,
  currentSystem,
  allSystems,
  reinvestBonus,
  onUpgradePod,
  onUpgradeYard,
  onBuyHomeInfra,
  onPlantCrop,
  onHarvestCrop,
  onHarvestAllCrops,
  onSellHome,
  onBuyNewHome,
  onBuyRealEstate,
  onUpgradeRealEstate,
  onSellRealEstate,
  onOpenGlossary,
  onClose,
}) => {
  const [tab, setTab] = useState<'home' | 'market'>('home');
  const [selectedPlanetId, setSelectedPlanetId] = useState<string>(
    homeProperty?.planetId || currentSystem.planets[0]?.id || '',
  );
  const [selectedCropToPlant, setSelectedCropToPlant] = useState<ResourceId>('solar_grain');
  const [confirmSellHome, setConfirmSellHome] = useState(false);

  const planetIndex = useMemo(() => {
    const map = new Map<string, { planet: PlanetData; system: StarSystem }>();
    for (const sys of allSystems) {
      for (const pl of sys.planets) {
        map.set(pl.id, { planet: pl, system: sys });
      }
    }
    return map;
  }, [allSystems]);

  const homePlanetEntry = homeProperty ? planetIndex.get(homeProperty.planetId) : undefined;
  const homeAppraisal = homeProperty
    ? appraiseHomeProperty(homeProperty, homePlanetEntry?.planet)
    : 0;

  const currentPodSpec = homeProperty
    ? POD_TIER_SPECS[Math.min(POD_TIER_SPECS.length - 1, Math.max(0, homeProperty.podTier - 1))]
    : POD_TIER_SPECS[0];
  const nextPodSpec =
    homeProperty && homeProperty.podTier < POD_TIER_SPECS.length
      ? POD_TIER_SPECS[homeProperty.podTier]
      : null;

  const currentYardSpec = homeProperty
    ? YARD_LEVEL_SPECS[Math.min(YARD_LEVEL_SPECS.length - 1, Math.max(0, homeProperty.yardLevel - 1))]
    : YARD_LEVEL_SPECS[0];
  const nextYardSpec =
    homeProperty && homeProperty.yardLevel < YARD_LEVEL_SPECS.length
      ? YARD_LEVEL_SPECS[homeProperty.yardLevel]
      : null;

  const readyPlotsCount =
    homeProperty && !homeProperty.sold
      ? homeProperty.cropPlots.filter((p) => p.cropId && p.progress >= 100).length
      : 0;

  const activePlanetEntry =
    planetIndex.get(selectedPlanetId) ||
    (currentSystem.planets[0]
      ? { planet: currentSystem.planets[0], system: currentSystem }
      : undefined);

  const listings = useMemo(() => {
    if (!activePlanetEntry) return [];
    return generatePlanetRealEstateListings(activePlanetEntry.planet, activePlanetEntry.system);
  }, [activePlanetEntry]);

  const ownedListingIds = useMemo(
    () => new Set(realEstate.map((h) => h.listingId)),
    [realEstate],
  );

  const portfolioStats = useMemo(() => {
    let totalValue = homeProperty && !homeProperty.sold ? homeAppraisal : 0;
    let grossRentPerMin = 0;
    let upkeepPerMin = 0;
    for (const h of realEstate) {
      const p = planetIndex.get(h.planetId)?.planet;
      totalValue += appraiseRealEstateHolding(h, p);
      const calc = calculateRealEstateRentPerMin(h, reinvestBonus);
      grossRentPerMin += calc.grossRent;
      upkeepPerMin += calc.upkeep;
    }
    return {
      totalValue,
      grossRentPerMin,
      upkeepPerMin,
      netRentPerMin: Math.max(0, grossRentPerMin - upkeepPerMin),
    };
  }, [homeProperty, homeAppraisal, realEstate, planetIndex, reinvestBonus]);

  const newHomeBuyPrice = activePlanetEntry
    ? Math.round(12_000 * (1 + ((activePlanetEntry.planet.growthMultiplier || 1) - 1) * 1.45))
    : 12_000;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-white/15 bg-[#060b16] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Home className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-semibold tracking-wide text-white sm:text-lg">
                Homestead &amp; Planetary Real Estate
              </h2>
              <p className="text-xs text-slate-400">
                Expand your 3D Living Pod &amp; Yard, farm food crops, or invest across every planet’s land market
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenGlossary}
              className="text-xs text-cyan-300 underline-offset-2 hover:text-cyan-200 hover:underline"
            >
              Real Estate Economics
            </button>
            <div className="text-right font-mono text-xs tabular-nums">
              <div className="text-slate-400">Cash Balance</div>
              <div className="text-sm font-semibold text-amber-300">{formatCredits(credits)} CR</div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close real estate panel"
              className="rounded border border-white/15 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-white/10 bg-[#091122] px-4 py-2.5 text-xs sm:grid-cols-4 sm:px-6">
          <div>
            <div className="text-slate-400">Total Property Equity</div>
            <div className="font-mono text-sm font-semibold text-white tabular-nums">
              {formatCredits(portfolioStats.totalValue)} CR
            </div>
          </div>
          <div>
            <div className="text-slate-400">Home Pod Appraisal</div>
            <div className="font-mono text-sm font-semibold text-emerald-300 tabular-nums">
              {homeProperty && !homeProperty.sold ? `${formatCredits(homeAppraisal)} CR` : 'Sold'}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Rental Properties</div>
            <div className="font-mono text-sm font-semibold text-cyan-300 tabular-nums">
              {realEstate.length} holdings
            </div>
          </div>
          <div>
            <div className="text-slate-400">Net Rent Income</div>
            <div className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
              +{formatCredits(portfolioStats.netRentPerMin)} CR/min
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-white/10 px-4 pt-2 sm:px-6">
          <button
            onClick={() => setTab('home')}
            className={`flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
              tab === 'home'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sprout className="h-3.5 w-3.5" />
            Home Pod &amp; Farm Yard
            {readyPlotsCount > 0 && (
              <span className="font-mono text-emerald-400">· {readyPlotsCount} ready</span>
            )}
          </button>
          <button
            onClick={() => setTab('market')}
            className={`flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
              tab === 'market'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Planetary Real Estate ({realEstate.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {tab === 'home' ? (
            homeProperty && !homeProperty.sold ? (
              <div className="space-y-5">
                {/* Living Pod & Yard Upgrade Cards */}
                <div className="grid gap-4 md:grid-cols-2">
                  {/* Living Pod Card */}
                  <div className="rounded-lg border border-white/10 bg-[#0b1325] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-slate-400">
                          Living Pod · Tier {homeProperty.podTier} / {POD_TIER_SPECS.length}
                        </div>
                        <h3 className="text-base font-semibold text-white">{currentPodSpec.name}</h3>
                        <p className="mt-1 text-xs text-slate-400">{currentPodSpec.desc}</p>
                      </div>
                      <div className="text-right font-mono text-xs tabular-nums">
                        <div className="text-slate-400">Planet</div>
                        <div className="text-emerald-300">{homeProperty.planetName}</div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs">
                      <span className="text-slate-300">
                        Utility Bill:{' '}
                        <strong className="font-mono text-amber-300 tabular-nums">
                          {homeProperty.hasSolarArray
                            ? Math.round(currentPodSpec.utilityPerMin * 0.4)
                            : currentPodSpec.utilityPerMin}{' '}
                          CR/min
                        </strong>
                        {homeProperty.hasSolarArray && (
                          <span className="ml-1 text-emerald-400">(-60% Solar)</span>
                        )}
                      </span>
                      {nextPodSpec ? (
                        <button
                          onClick={onUpgradePod}
                          disabled={credits < nextPodSpec.upgradeCost}
                          className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                        >
                          Upgrade to {nextPodSpec.name} ({formatCredits(nextPodSpec.upgradeCost)} CR)
                        </button>
                      ) : (
                        <span className="font-semibold text-emerald-400">Max Pod Tier Reached</span>
                      )}
                    </div>
                  </div>

                  {/* Expandable Yard Card */}
                  <div className="rounded-lg border border-white/10 bg-[#0b1325] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-slate-400">
                          Homestead Yard · Level {homeProperty.yardLevel} / {YARD_LEVEL_SPECS.length}
                        </div>
                        <h3 className="text-base font-semibold text-white">{currentYardSpec.name}</h3>
                        <p className="mt-1 text-xs text-slate-400">
                          {currentYardSpec.acres} acres · {currentYardSpec.maxPlots} active food farming plots visible outside your 3D pod.
                        </p>
                      </div>
                      <div className="text-right font-mono text-xs tabular-nums">
                        <div className="text-slate-400">Market Appraisal</div>
                        <div className="text-emerald-300">{formatCredits(homeAppraisal)} CR</div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs">
                      <span className="text-slate-300">
                        Plots:{' '}
                        <strong className="font-mono text-white tabular-nums">
                          {homeProperty.cropPlots.length} / {currentYardSpec.maxPlots}
                        </strong>
                      </span>
                      {nextYardSpec ? (
                        <button
                          onClick={onUpgradeYard}
                          disabled={credits < nextYardSpec.upgradeCost}
                          className="rounded bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                        >
                          Expand Yard +{nextYardSpec.maxPlots - currentYardSpec.maxPlots} Plots (
                          {formatCredits(nextYardSpec.upgradeCost)} CR)
                        </button>
                      ) : (
                        <span className="font-semibold text-cyan-300">Max Yard Acreage Reached</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Infrastructure Add-ons & Resale */}
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0a1222] p-3">
                    <div className="flex items-start gap-2.5">
                      <Sun className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                      <div>
                        <div className="text-xs font-semibold text-white">Roof Solar Array</div>
                        <div className="text-[11px] text-slate-400">
                          Cuts recurring pod utility bills by 60% permanently.
                        </div>
                      </div>
                    </div>
                    {homeProperty.hasSolarArray ? (
                      <span className="text-xs font-semibold text-emerald-400">Installed</span>
                    ) : (
                      <button
                        onClick={() => onBuyHomeInfra('solar')}
                        disabled={credits < SOLAR_ARRAY_COST}
                        className="shrink-0 rounded bg-amber-600 px-2.5 py-1.5 font-mono text-xs font-semibold text-white hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        {formatCredits(SOLAR_ARRAY_COST)} CR
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0a1222] p-3">
                    <div className="flex items-start gap-2.5">
                      <Warehouse className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
                      <div>
                        <div className="text-xs font-semibold text-white">Harvest Storage Silo</div>
                        <div className="text-[11px] text-slate-400">
                          Increases all yard crop harvest yields by +50%.
                        </div>
                      </div>
                    </div>
                    {homeProperty.hasStorageSilo ? (
                      <span className="text-xs font-semibold text-emerald-400">Installed</span>
                    ) : (
                      <button
                        onClick={() => onBuyHomeInfra('silo')}
                        disabled={credits < STORAGE_SILO_COST}
                        className="shrink-0 rounded bg-cyan-600 px-2.5 py-1.5 font-mono text-xs font-semibold text-white hover:bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        {formatCredits(STORAGE_SILO_COST)} CR
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0a1222] p-3">
                    <div>
                      <div className="text-xs font-semibold text-white">Sell Living Pod &amp; Yard</div>
                      <div className="text-[11px] text-slate-400">
                        Liquidate home equity at {formatCredits(homeAppraisal)} CR.
                      </div>
                    </div>
                    {confirmSellHome ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            onSellHome();
                            setConfirmSellHome(false);
                          }}
                          className="rounded bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => setConfirmSellHome(false)}
                          className="rounded border border-white/15 px-2 py-1.5 text-xs text-slate-300 hover:bg-white/10"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmSellHome(true)}
                        className="shrink-0 rounded border border-rose-500/40 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/15"
                      >
                        Sell Home
                      </button>
                    )}
                  </div>
                </div>

                {/* Crop Farming Grid */}
                <div className="rounded-lg border border-white/10 bg-[#0b1325] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                        <Leaf className="h-4 w-4 text-emerald-400" />
                        Yard Food Crop Plots
                      </h3>
                      <p className="text-xs text-slate-400">
                        Growing crops eliminates daily ration bills (0 CR/min) and gives free food to sell at local markets.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedCropToPlant}
                        onChange={(e) => setSelectedCropToPlant(e.target.value as ResourceId)}
                        className="rounded border border-white/15 bg-[#060b16] px-2.5 py-1.5 text-xs text-slate-100"
                      >
                        {FARMABLE_CROPS.map((crop) => (
                          <option key={crop.id} value={crop.id}>
                            {crop.name} ({crop.seedCost === 0 ? 'Free Seed' : `${crop.seedCost} CR`}) · Base{' '}
                            {RESOURCES[crop.id].basePrice} CR/u
                          </option>
                        ))}
                      </select>
                      {readyPlotsCount > 0 && (
                        <button
                          onClick={onHarvestAllCrops}
                          className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          Harvest All ({readyPlotsCount})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {homeProperty.cropPlots.map((plot, index) => {
                      const cropSpec = plot.cropId
                        ? FARMABLE_CROPS.find((c) => c.id === plot.cropId)
                        : null;
                      const selectedSpec = FARMABLE_CROPS.find((c) => c.id === selectedCropToPlant)!;
                      const isReady = Boolean(plot.cropId && plot.progress >= 100);
                      return (
                        <div
                          key={plot.id}
                          className="flex flex-col justify-between rounded border border-white/10 bg-[#080f1e] p-3"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-200">Plot #{index + 1}</span>
                            <span
                              className={`font-mono tabular-nums ${
                                isReady
                                  ? 'text-emerald-400'
                                  : plot.cropId
                                    ? 'text-amber-300'
                                    : 'text-slate-500'
                              }`}
                            >
                              {isReady ? 'READY' : plot.cropId ? `${plot.progress}%` : 'Empty Soil'}
                            </span>
                          </div>

                          {plot.cropId && cropSpec ? (
                            <div className="mt-2">
                              <div className="text-sm font-medium text-white">{cropSpec.name}</div>
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-slate-800">
                                <div
                                  className={`h-full transition-all ${
                                    isReady ? 'bg-emerald-400' : 'bg-amber-400'
                                  }`}
                                  style={{ width: `${Math.min(100, plot.progress)}%` }}
                                />
                              </div>
                              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                                <span>
                                  Yield: <strong className="text-slate-200">{plot.yieldQty}u</strong>
                                </span>
                                {isReady ? (
                                  <button
                                    onClick={() => onHarvestCrop(plot.id)}
                                    className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                                  >
                                    Harvest +{plot.yieldQty}
                                  </button>
                                ) : (
                                  <span>Growing (20s ticks)</span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="mt-3 flex items-center justify-between">
                              <span className="text-[11px] text-slate-400">
                                Seed: {selectedSpec.seedCost === 0 ? 'Free' : `${selectedSpec.seedCost} CR`}
                              </span>
                              <button
                                onClick={() => onPlantCrop(plot.id, selectedCropToPlant)}
                                disabled={credits < selectedSpec.seedCost}
                                className="rounded bg-cyan-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-500"
                              >
                                Plant {selectedSpec.name}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-white/10 bg-[#0b1325] p-6 text-center">
                <Home className="mx-auto h-9 w-9 text-slate-400" />
                <h3 className="mt-2 text-base font-semibold text-white">
                  You Sold Your Living Pod &amp; Yard
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                  You are currently renting temporary orbital quarters (40 CR/min). Establish a new primary Living Pod &amp; Yard on any planet below.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  <select
                    value={selectedPlanetId}
                    onChange={(e) => setSelectedPlanetId(e.target.value)}
                    className="rounded border border-white/15 bg-[#060b16] px-3 py-2 text-xs text-white"
                  >
                    {allSystems.map((sys) => (
                      <optgroup key={sys.id} label={sys.name}>
                        {sys.planets.map((pl) => (
                          <option key={pl.id} value={pl.id}>
                            {pl.name} ({pl.biomeLabel})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {activePlanetEntry && (
                    <button
                      onClick={() => onBuyNewHome(activePlanetEntry.planet)}
                      disabled={credits < newHomeBuyPrice}
                      className="rounded bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      Buy Living Pod on {activePlanetEntry.planet.name} ({formatCredits(newHomeBuyPrice)} CR)
                    </button>
                  )}
                </div>
              </div>
            )
          ) : (
            <div className="space-y-6">
              {/* Planet Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0b1325] p-3.5">
                <div className="flex items-center gap-2 text-xs">
                  <MapPin className="h-4 w-4 text-cyan-400" />
                  <span className="font-semibold text-slate-200">Browse Planetary Land Market:</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={selectedPlanetId}
                    onChange={(e) => setSelectedPlanetId(e.target.value)}
                    className="rounded border border-white/15 bg-[#060b16] px-3 py-1.5 text-xs text-white"
                  >
                    {allSystems.map((sys) => (
                      <optgroup key={sys.id} label={`${sys.name} (${sys.economyType})`}>
                        {sys.planets.map((pl) => (
                          <option key={pl.id} value={pl.id}>
                            {pl.name} · Pop {Math.round(pl.population / 1000)}k · Growth{' '}
                            {Math.round(((pl.growthMultiplier || 1) - 1) * 100)}%
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              </div>

              {/* Listings for Selected Planet */}
              <div>
                <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Available Listings on {activePlanetEntry?.planet.name || 'Planet'}
                </h3>
                <div className="grid gap-3 md:grid-cols-2">
                  {listings.map((listing) => {
                    const alreadyOwned = ownedListingIds.has(listing.id);
                    const netRent = Math.max(0, listing.baseRentPerMin - listing.upkeepPerMin);
                    return (
                      <div
                        key={listing.id}
                        className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#0b1325] p-4"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-semibold text-white">{listing.name}</div>
                              <div className="mt-0.5 text-xs text-slate-400">{listing.description}</div>
                            </div>
                            <div className="text-right font-mono text-sm font-semibold text-amber-300 tabular-nums">
                              {formatCredits(listing.currentPrice)} CR
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs tabular-nums">
                            <span className="text-emerald-400">
                              Gross +{formatCredits(listing.baseRentPerMin)}/m
                            </span>
                            <span className="text-rose-300">
                              Upkeep -{formatCredits(listing.upkeepPerMin)}/m
                            </span>
                            <span className="text-cyan-300">
                              Net +{formatCredits(netRent)}/m
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 flex justify-end border-t border-white/10 pt-3">
                          {alreadyOwned ? (
                            <span className="text-xs font-semibold text-emerald-400">
                              Owned in Your Portfolio
                            </span>
                          ) : (
                            <button
                              onClick={() => onBuyRealEstate(listing)}
                              disabled={credits < listing.currentPrice || realEstate.length >= 40}
                              className="rounded bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-500"
                            >
                              {realEstate.length >= 40
                                ? 'Portfolio Cap (40)'
                                : `Purchase (${formatCredits(listing.currentPrice)} CR)`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Owned Portfolio Holdings */}
              <div>
                <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Your Owned Planetary Real Estate ({realEstate.length})
                </h3>
                {realEstate.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
                    No investment properties owned yet. Earn starter cash from gigs, foraging, or yard farming to buy your first Homestead Parcel.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {realEstate.map((holding) => {
                      const pl = planetIndex.get(holding.planetId)?.planet;
                      const currentVal = appraiseRealEstateHolding(holding, pl);
                      const gainPct = Math.round(
                        ((currentVal - holding.purchasePrice) / Math.max(1, holding.purchasePrice)) * 100,
                      );
                      const rent = calculateRealEstateRentPerMin(holding, reinvestBonus);
                      const upgradeCost = getRealEstateUpgradeCost(holding);

                      return (
                        <div
                          key={holding.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0a1222] p-3.5"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-white">{holding.name}</span>
                              <span className="font-mono text-xs text-cyan-300">
                                · Lvl {holding.upgradeLevel}/5
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs tabular-nums">
                              <span className="text-slate-300">
                                Value: {formatCredits(currentVal)} CR{' '}
                                <span className={gainPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                  ({gainPct >= 0 ? '+' : ''}
                                  {gainPct}%)
                                </span>
                              </span>
                              <span className="text-emerald-400">
                                Net Rent +{formatCredits(rent.netRent)}/m
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {holding.upgradeLevel < 5 && (
                              <button
                                onClick={() => onUpgradeRealEstate(holding.id)}
                                disabled={credits < upgradeCost}
                                className="flex items-center gap-1 rounded bg-emerald-600/90 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500"
                              >
                                <ArrowUpRight className="h-3.5 w-3.5" />
                                Renovate ({formatCredits(upgradeCost)} CR)
                              </button>
                            )}
                            <button
                              onClick={() => onSellRealEstate(holding.id)}
                              className="rounded border border-amber-500/40 px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/15"
                            >
                              Sell ({formatCredits(currentVal)} CR)
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
