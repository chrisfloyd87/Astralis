import React, { useState } from 'react';
import { Compass, Coins, Navigation, RefreshCw, TrendingUp, X } from 'lucide-react';
import type {
  FactionId,
  OwnedAssetTerms,
  PlanetData,
  SpaceStation,
  StarSystem,
  TradeRoute,
} from '../types/game';
import {
  calculateAssetYieldPerMin,
  FACTIONS,
  formatCredits,
  getReinvestUpgradeCost,
  RESOURCES,
} from '../game/crafting';

interface GalaxyMapModalProps {
  systems: StarSystem[];
  currentSystemId: string;
  universeSeed: string;
  credits: number;
  discoveredSystems: string[];
  discoveredPlanets: string[];
  factionRep: Record<FactionId, number>;
  stations: SpaceStation[];
  tradeRoutes: TradeRoute[];
  ownedPlanets: Record<string, OwnedAssetTerms>;
  reinvestBonus: number;
  onWarpToSystem: (systemId: string) => void;
  onAutopilotPlanet: (planet: PlanetData) => void;
  onLaunchPlanetSurface: (planet: PlanetData) => void;
  onBuyPlanet: (planet: PlanetData) => void;
  onUpdatePlanetTax: (planetId: string, taxRate: number) => void;
  onReinvestPlanet: (planetId: string) => void;
  onInspectPlanetCitizens?: (planetId: string) => void;
  onGenerateNewUniverse: (seed?: string) => void;
  onClose: () => void;
}

export const GalaxyMapModal: React.FC<GalaxyMapModalProps> = ({
  systems,
  currentSystemId,
  universeSeed,
  credits,
  discoveredSystems,
  discoveredPlanets,
  factionRep,
  stations,
  tradeRoutes,
  ownedPlanets,
  reinvestBonus,
  onWarpToSystem,
  onAutopilotPlanet,
  onLaunchPlanetSurface,
  onBuyPlanet,
  onUpdatePlanetTax,
  onReinvestPlanet,
  onInspectPlanetCitizens,
  onGenerateNewUniverse,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState(currentSystemId);
  const [seedInput, setSeedInput] = useState(universeSeed);

  const selectedSystem = systems.find((s) => s.id === selectedId) || systems[0];
  const isCurrent = selectedSystem.id === currentSystemId;
  const totalGalaxyGdp = systems.reduce((sum, s) => sum + (s.sectorGdp || 0), 0);
  const baseGalaxyGdp = systems.reduce((sum, s) => sum + (s.baseSectorGdp || s.sectorGdp || 0), 0);
  const galaxyGrowthPct = baseGalaxyGdp > 0 ? ((totalGalaxyGdp - baseGalaxyGdp) / baseGalaxyGdp) * 100 : 0;

  const factionTotals: Record<FactionId, number> = { aurelian: 0, vespera: 0, kestrel: 0, obsidian: 0 };
  for (const sys of systems) {
    factionTotals[sys.factionId]++;
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040710]/88 p-2 sm:p-4 md:p-6">
      <div className="w-full max-w-6xl max-h-[92dvh] rounded-xl bg-[#090f1d] border border-slate-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-800">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white whitespace-nowrap">
              Galactic Cartography
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs text-slate-400 font-mono-tabular">
              <span className="text-emerald-400">
                GDP {formatCredits(totalGalaxyGdp)} CR (+{galaxyGrowthPct.toFixed(2)}%)
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-400">{formatCredits(credits)} CR</span>
              <span className="hidden md:inline" aria-hidden="true">·</span>
              <span className="hidden md:inline">{discoveredSystems.length}/{systems.length} Systems</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (seedInput.trim()) onGenerateNewUniverse(seedInput.trim().toUpperCase());
              }}
              className="hidden lg:flex items-center gap-1.5"
            >
              <input
                type="text"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                maxLength={32}
                placeholder="Universe seed"
                className="w-32 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono-tabular text-slate-200 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                Load Seed
              </button>
            </form>
            <button
              onClick={() => onGenerateNewUniverse()}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-medium text-cyan-300 hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
              title="Generate a brand-new random universe"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              New Universe
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close galaxy map"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Split */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-y-auto lg:overflow-hidden">
          {/* Left: Interactive Star Chart */}
          <div className="lg:col-span-6 relative bg-[#050914] border-b lg:border-b-0 lg:border-r border-slate-800 min-h-[260px] lg:min-h-0 flex flex-col">
            <svg viewBox="0 0 1000 640" className="w-full h-full flex-1">
              {[160, 320, 480].map((y) => (
                <line key={y} x1="40" y1={y} x2="960" y2={y} stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
              ))}
              {[200, 400, 600, 800].map((x) => (
                <line key={x} x1={x} y1="30" x2={x} y2="610" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
              ))}

              {systems.map((sys, idx) => {
                const next = systems[(idx + 1) % systems.length];
                return (
                  <line
                    key={`lane-${sys.id}`}
                    x1={sys.galaxyCoords[0] * 1000}
                    y1={sys.galaxyCoords[1] * 640}
                    x2={next.galaxyCoords[0] * 1000}
                    y2={next.galaxyCoords[1] * 640}
                    stroke="rgba(100,116,139,0.22)"
                    strokeWidth="1.2"
                    strokeDasharray="4 5"
                  />
                );
              })}

              {tradeRoutes.map((route) => {
                const s1 = systems.find((s) => s.id === route.fromSystemId);
                const s2 = systems.find((s) => s.id === route.toSystemId);
                if (!s1 || !s2) return null;
                return (
                  <line
                    key={route.id}
                    x1={s1.galaxyCoords[0] * 1000}
                    y1={s1.galaxyCoords[1] * 640}
                    x2={s2.galaxyCoords[0] * 1000}
                    y2={s2.galaxyCoords[1] * 640}
                    stroke="#10b981"
                    strokeWidth="2.4"
                    opacity="0.85"
                  />
                );
              })}

              {systems.map((sys) => {
                const cx = sys.galaxyCoords[0] * 1000;
                const cy = sys.galaxyCoords[1] * 640;
                const fColor = FACTIONS[sys.factionId].color;
                const isSel = sys.id === selectedSystem.id;
                const isCur = sys.id === currentSystemId;
                const hasOwnedPlanet = sys.planets.some((p) => Boolean(ownedPlanets[p.id]));
                const hasStation = stations.some((st) => st.systemId === sys.id);

                return (
                  <g key={sys.id} onClick={() => setSelectedId(sys.id)} className="cursor-pointer">
                    <circle cx={cx} cy={cy} r={isSel ? 34 : 24} fill={fColor} opacity={isSel ? 0.2 : 0.09} />
                    {isCur && <circle cx={cx} cy={cy} r={17} fill="none" stroke="#38bdf8" strokeWidth="2" />}
                    {isSel && (
                      <circle cx={cx} cy={cy} r={22} fill="none" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="3 3" />
                    )}
                    <circle cx={cx} cy={cy} r={7.5} fill={sys.starColor} stroke={fColor} strokeWidth="2.5" />
                    {hasStation && <rect x={cx + 8} y={cy - 12} width="6" height="6" fill="#10b981" rx="1" />}
                    {hasOwnedPlanet && <circle cx={cx - 10} cy={cy - 10} r="4.5" fill="#fbbf24" />}
                    <text
                      x={cx}
                      y={cy + 24}
                      textAnchor="middle"
                      fill={isSel || isCur ? '#f8fafc' : '#94a3b8'}
                      fontSize="12"
                      fontFamily="Chakra Petch, sans-serif"
                      fontWeight={isSel || isCur ? '600' : '500'}
                    >
                      {sys.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="px-4 py-3 border-t border-slate-800 bg-[#080d1a] grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(Object.keys(FACTIONS) as FactionId[]).map((fid) => {
                const f = FACTIONS[fid];
                const pct = Math.round((factionTotals[fid] / systems.length) * 100);
                return (
                  <div key={fid} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200 truncate">{f.name.split(' ')[0]}</span>
                      <span className="font-mono-tabular text-slate-400">{pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: f.color }} />
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono-tabular">Rep {factionRep[fid] || 0}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Selected Star System Details & Purchasable Planets */}
          <div className="lg:col-span-6 flex flex-col min-h-0 lg:overflow-y-auto p-4 sm:p-5 space-y-5">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-white">{selectedSystem.name}</h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-1">
                    <span>{selectedSystem.starType}</span>
                    <span aria-hidden="true">·</span>
                    <span style={{ color: FACTIONS[selectedSystem.factionId].color }}>
                      {FACTIONS[selectedSystem.factionId].name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{selectedSystem.economyType.replace('_', ' ')}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular mt-1.5">
                    <span className="text-emerald-400">
                      Sector GDP {formatCredits(selectedSystem.sectorGdp)} CR ({selectedSystem.growthMultiplier.toFixed(2)}x)
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-slate-300">Market Tax {selectedSystem.salesTaxRate}%</span>
                  </div>
                </div>
                {!isCurrent ? (
                  <button
                    onClick={() => {
                      onWarpToSystem(selectedSystem.id);
                      onClose();
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Warp Jump
                  </button>
                ) : (
                  <span className="text-xs font-mono-tabular text-cyan-400 font-medium pt-1 shrink-0">Current Sector</span>
                )}
              </div>
            </div>

            {/* Planets List (Purchasable from 50M CR!) */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Planetary Estates ({selectedSystem.planets.length}) · From 50M CR
              </h4>

              <div className="divide-y divide-slate-800/80 border border-slate-800/80 rounded-lg bg-[#0c1324]">
                {selectedSystem.planets.map((planet) => {
                  const surveyed = discoveredPlanets.includes(planet.id);
                  const owned = ownedPlanets[planet.id];
                  const previewTerms: OwnedAssetTerms = owned || {
                    id: planet.id,
                    name: planet.name,
                    systemId: planet.systemId,
                    purchasePrice: planet.purchasePrice,
                    taxRate: 10,
                    reinvestLevel: 0,
                    baseMiningOutput: planet.baseMiningOutput,
                    baseTradeOutput: planet.baseTradeOutput,
                  };
                  const yieldStats = calculateAssetYieldPerMin(previewTerms, reinvestBonus);
                  const upgradeCost = getReinvestUpgradeCost(previewTerms);

                  return (
                    <div key={planet.id} className="p-3.5 sm:p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-8 h-8 rounded-full shrink-0 border border-white/15"
                            style={{
                              background: `radial-gradient(circle at 30% 30%, ${planet.secondaryColor}, ${planet.primaryColor})`,
                            }}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display text-sm font-semibold text-white truncate">
                                {planet.name}
                              </span>
                              {owned && <span className="text-[11px] font-mono-tabular text-amber-400 font-semibold">OWNED</span>}
                              {surveyed && !owned && <span className="text-[11px] text-emerald-400">Surveyed</span>}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono-tabular">
                              {planet.biomeLabel} · Pop {(planet.population || 0).toLocaleString()} · {planet.growthMultiplier.toFixed(2)}x
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {isCurrent && (
                            <>
                              <button
                                onClick={() => {
                                  onAutopilotPlanet(planet);
                                  onClose();
                                }}
                                className="px-2.5 py-1.5 rounded-md bg-slate-800 text-slate-200 text-xs font-medium hover:bg-slate-700 transition-colors cursor-pointer"
                              >
                                Fly To
                              </button>
                              <button
                                onClick={() => {
                                  onLaunchPlanetSurface(planet);
                                  onClose();
                                }}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors cursor-pointer"
                              >
                                <Compass className="w-3 h-3" />
                                Land
                              </button>
                            </>
                          )}
                          {onInspectPlanetCitizens && (
                            <button
                              onClick={() => onInspectPlanetCitizens(planet.id)}
                              className="px-2.5 py-1.5 rounded-md bg-slate-800 border border-slate-700 text-cyan-300 text-xs font-medium hover:bg-slate-700 transition-colors cursor-pointer"
                            >
                              Citizens
                            </button>
                          )}
                          {!owned && (
                            <button
                              disabled={credits < planet.purchasePrice}
                              onClick={() => onBuyPlanet(planet)}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors cursor-pointer"
                            >
                              <Coins className="w-3 h-3" />
                              Buy ({formatCredits(planet.purchasePrice)})
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Precious Metal Richness Bars */}
                      <div className="grid grid-cols-3 gap-2 text-[10px] font-mono-tabular">
                        <div>
                          <div className="flex justify-between text-slate-300">
                            <span>Silver</span>
                            <span>{planet.metalDeposits.silver}%</span>
                          </div>
                          <div className="h-1 rounded-full bg-slate-800 overflow-hidden mt-0.5">
                            <div className="h-full bg-slate-200" style={{ width: `${planet.metalDeposits.silver}%` }} />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-amber-300">
                            <span>Gold</span>
                            <span>{planet.metalDeposits.gold}%</span>
                          </div>
                          <div className="h-1 rounded-full bg-slate-800 overflow-hidden mt-0.5">
                            <div className="h-full bg-amber-400" style={{ width: `${planet.metalDeposits.gold}%` }} />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-violet-300">
                            <span>Platinum</span>
                            <span>{planet.metalDeposits.platinum}%</span>
                          </div>
                          <div className="h-1 rounded-full bg-slate-800 overflow-hidden mt-0.5">
                            <div className="h-full bg-violet-400" style={{ width: `${planet.metalDeposits.platinum}%` }} />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-slate-400">
                        <span>
                          Est. Tax Yield:{' '}
                          <strong className="text-emerald-400">+{formatCredits(yieldStats.total)} CR/min</strong>{' '}
                          (Mining {formatCredits(yieldStats.miningTax)} · Trade {formatCredits(yieldStats.tradeTax)})
                        </span>
                        <span className="text-slate-500">
                          {planet.resources.map((r) => RESOURCES[r].name.split(' ')[0]).join(' · ')}
                        </span>
                      </div>

                      {/* Owner Tax Rate & Reinvestment Controls */}
                      {owned && (
                        <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <label className="flex items-center gap-2.5 text-[11px] font-mono-tabular text-slate-300 flex-1">
                            <span className="whitespace-nowrap">Tax Rate: {owned.taxRate}%</span>
                            <input
                              type="range"
                              min={1}
                              max={20}
                              step={1}
                              value={owned.taxRate}
                              onChange={(e) => onUpdatePlanetTax(planet.id, Number(e.target.value))}
                              className="w-full max-w-[140px] accent-amber-400 cursor-pointer"
                            />
                          </label>
                          <button
                            disabled={credits < upgradeCost || owned.reinvestLevel >= 10}
                            onClick={() => onReinvestPlanet(planet.id)}
                            className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/30 disabled:opacity-40 transition-colors cursor-pointer"
                          >
                            <TrendingUp className="w-3 h-3" />
                            {owned.reinvestLevel >= 10
                              ? 'Max Reinvested'
                              : `Reinvest Lv.${owned.reinvestLevel + 1} (${formatCredits(upgradeCost)})`}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
