import React, { useState } from 'react';
import { Building2, Coins, Link2, Plus, Trash2, TrendingUp, X } from 'lucide-react';
import type {
  FactionId,
  OwnedAssetTerms,
  ResourceId,
  SpaceStation,
  StarSystem,
  StationModuleId,
  TradeRoute,
} from '../types/game';
import {
  calculateAssetYieldPerMin,
  FACTIONS,
  formatCredits,
  getReinvestUpgradeCost,
  RESOURCES,
  STATION_BASE_PRICE,
  STATION_MODULES,
} from '../game/crafting';

interface StationsTradeModalProps {
  currentSystem: StarSystem;
  systems: StarSystem[];
  stations: SpaceStation[];
  tradeRoutes: TradeRoute[];
  credits: number;
  inventory: Record<ResourceId, number>;
  ownerUid: string;
  ownedStations: Record<string, OwnedAssetTerms>;
  ownedPlanets: Record<string, OwnedAssetTerms>;
  reinvestBonus: number;
  onBuildStation: (name: string, factionId: FactionId) => void;
  onBuyStation: (station: SpaceStation) => void;
  onUpdateStationTax: (stationId: string, taxRate: number) => void;
  onReinvestStation: (stationId: string) => void;
  onAddModule: (stationId: string, moduleId: StationModuleId) => void;
  onCreateTradeRoute: (fromStationId: string, toStationId: string, commodity: ResourceId) => void;
  onDeleteTradeRoute: (routeId: string) => void;
  onAutopilotStation: (stationId: string) => void;
  onClose: () => void;
}

export const StationsTradeModal: React.FC<StationsTradeModalProps> = ({
  currentSystem,
  systems,
  stations,
  tradeRoutes,
  credits,
  inventory,
  ownerUid,
  ownedStations,
  ownedPlanets,
  reinvestBonus,
  onBuildStation,
  onBuyStation,
  onUpdateStationTax,
  onReinvestStation,
  onAddModule,
  onCreateTradeRoute,
  onDeleteTradeRoute,
  onAutopilotStation,
  onClose,
}) => {
  const [stationName, setStationName] = useState(`${currentSystem.name.split(' ')[0]} Starport`);
  const [stationFaction, setStationFaction] = useState<FactionId>(currentSystem.factionId);
  const [fromStationId, setFromStationId] = useState(stations[0]?.id || '');
  const [toStationId, setToStationId] = useState(stations[1]?.id || stations[0]?.id || '');
  const [commodity, setCommodity] = useState<ResourceId>('gold');

  const canBuildNew = credits >= STATION_BASE_PRICE;
  const routeYield = tradeRoutes.reduce((acc, r) => acc + (r.active ? r.profitPerMinute : 0), 0);
  const stationTaxYield = Object.values(ownedStations).reduce(
    (sum, s) => sum + calculateAssetYieldPerMin(s, reinvestBonus).total,
    0,
  );
  const planetTaxYield = Object.values(ownedPlanets).reduce(
    (sum, p) => sum + calculateAssetYieldPerMin(p, reinvestBonus).total,
    0,
  );
  const totalPassiveIncome = routeYield + stationTaxYield + planetTaxYield;

  const customStations = stations.filter((s) => s.ownerId === ownerUid || s.ownerId === 'local');
  const purchasableHubs = stations.filter(
    (s) => s.ownerId.startsWith('faction-') && !ownedStations[s.id],
  );
  const ownedHubStations = stations.filter((s) => Boolean(ownedStations[s.id]));

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040710]/88 p-2 sm:p-4 md:p-6">
      <div className="w-full max-w-6xl max-h-[92dvh] rounded-xl bg-[#090f1d] border border-slate-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-800">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              Stations, Estates &amp; Tax Network
            </h2>
            <div className="flex items-center gap-2 text-[11px] sm:text-xs font-mono-tabular text-slate-400">
              <span className="text-amber-400">{formatCredits(credits)} CR</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400">+{formatCredits(totalPassiveIncome)} CR/min Total</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close stations and trade"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-7">
          {/* Passive Income Breakdown */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Station Tax Income</div>
              <div className="font-mono-tabular text-lg font-bold text-emerald-400 mt-0.5">
                +{formatCredits(stationTaxYield)} <span className="text-xs text-slate-400">CR/m</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {Object.keys(ownedStations).length} stations owned · 1% to Admin fund
              </div>
            </div>
            <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Planet Tax Income</div>
              <div className="font-mono-tabular text-lg font-bold text-amber-400 mt-0.5">
                +{formatCredits(planetTaxYield)} <span className="text-xs text-slate-400">CR/m</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {Object.keys(ownedPlanets).length} planets owned (manage in Galaxy Map)
              </div>
            </div>
            <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Trade Route Income</div>
              <div className="font-mono-tabular text-lg font-bold text-cyan-400 mt-0.5">
                +{formatCredits(routeYield)} <span className="text-xs text-slate-400">CR/m</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {tradeRoutes.length} active shipping lanes
              </div>
            </div>
          </section>

          {/* Buy Existing Faction Orbital Hubs (~1M+ CR) */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Acquire Existing Space Stations ({purchasableHubs.length} For Sale)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {purchasableHubs.slice(0, 9).map((st) => {
                const price = st.purchasePrice || STATION_BASE_PRICE;
                const sysName = systems.find((s) => s.id === st.systemId)?.name || st.systemId;
                const est = calculateAssetYieldPerMin(
                  {
                    id: st.id,
                    name: st.name,
                    systemId: st.systemId,
                    purchasePrice: price,
                    taxRate: 10,
                    reinvestLevel: 0,
                    baseMiningOutput: Math.round(price * 0.09),
                    baseTradeOutput: Math.round(price * 0.14),
                  },
                  reinvestBonus,
                );
                return (
                  <div
                    key={st.id}
                    className="rounded-lg border border-slate-800 bg-[#0c1324] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-white truncate">{st.name}</span>
                        <span className="text-[11px] font-mono-tabular text-slate-400">{sysName}</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        {FACTIONS[st.factionId].name} · {st.modules.length} modules
                      </div>
                      <div className="text-[11px] font-mono-tabular text-emerald-400 mt-1.5">
                        Est. Tax Yield: +{formatCredits(est.total)} CR/min
                      </div>
                    </div>
                    <button
                      disabled={credits < price}
                      onClick={() => onBuyStation(st)}
                      className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors cursor-pointer"
                    >
                      <Coins className="w-3.5 h-3.5" />
                      Buy Station ({formatCredits(price)} CR)
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Construct New Custom Station (1,000,000 CR) */}
          <section className="rounded-lg bg-[#0c1324] border border-slate-800 p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Commission New Orbital Station in {currentSystem.name}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Deploys a persistent 3D station near your ship that collects mining and trade taxes. Cost:{' '}
                <strong className="text-amber-300">{formatCredits(STATION_BASE_PRICE)} CR</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
                maxLength={36}
                placeholder="Station designation"
                className="md:col-span-5 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
              <select
                value={stationFaction}
                onChange={(e) => setStationFaction(e.target.value as FactionId)}
                className="md:col-span-4 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
              >
                {(Object.keys(FACTIONS) as FactionId[]).map((fid) => (
                  <option key={fid} value={fid}>
                    Align with {FACTIONS[fid].name}
                  </option>
                ))}
              </select>
              <button
                disabled={!canBuildNew || !stationName.trim()}
                onClick={() => onBuildStation(stationName.trim(), stationFaction)}
                className="md:col-span-3 flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5" />
                Build ({formatCredits(STATION_BASE_PRICE)})
              </button>
            </div>
          </section>

          {/* Owned Stations: Tax Rate, Reinvestment & Modules */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Your Owned Stations ({ownedHubStations.length})
            </h3>
            {ownedHubStations.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-[#0c1324] p-4 text-xs text-slate-400">
                You don&apos;t own any space stations yet. Purchase one above or commission your own for 1M CR to start earning tax income.
              </div>
            ) : (
              <div className="space-y-4">
                {ownedHubStations.map((st) => {
                  const terms = ownedStations[st.id];
                  const stats = calculateAssetYieldPerMin(terms, reinvestBonus);
                  const upgradeCost = getReinvestUpgradeCost(terms);
                  const sysName = systems.find((s) => s.id === st.systemId)?.name || st.systemId;
                  const isCustom = customStations.some((cs) => cs.id === st.id);

                  return (
                    <div key={st.id} className="rounded-lg border border-slate-800 bg-[#0c1324] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-display text-sm font-bold text-white">{st.name}</span>
                          <span className="ml-2 text-xs text-slate-400">
                            {sysName} · <strong className="text-emerald-400">+{formatCredits(stats.total)} CR/m</strong>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-2 text-xs font-mono-tabular text-slate-300">
                            <span>Tax {terms.taxRate}%</span>
                            <input
                              type="range"
                              min={1}
                              max={20}
                              value={terms.taxRate}
                              onChange={(e) => onUpdateStationTax(st.id, Number(e.target.value))}
                              className="w-24 accent-amber-400 cursor-pointer"
                            />
                          </label>
                          <button
                            disabled={credits < upgradeCost || terms.reinvestLevel >= 10}
                            onClick={() => onReinvestStation(st.id)}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/30 disabled:opacity-40 cursor-pointer"
                          >
                            <TrendingUp className="w-3 h-3" />
                            {terms.reinvestLevel >= 10
                              ? 'Max'
                              : `Reinvest Lv.${terms.reinvestLevel + 1} (${formatCredits(upgradeCost)})`}
                          </button>
                          {st.systemId === currentSystem.id && (
                            <button
                              onClick={() => {
                                onAutopilotStation(st.id);
                                onClose();
                              }}
                              className="px-2.5 py-1.5 rounded-md bg-slate-800 text-xs text-cyan-300 hover:bg-slate-700 cursor-pointer"
                            >
                              Fly To
                            </button>
                          )}
                        </div>
                      </div>

                      {isCustom && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                          {(Object.keys(STATION_MODULES) as StationModuleId[]).map((mid) => {
                            const mod = STATION_MODULES[mid];
                            const installed = st.modules.includes(mid);
                            const affordable =
                              credits >= mod.costCredits &&
                              Object.entries(mod.ingredients).every(
                                ([r, q]) => (inventory[r as ResourceId] || 0) >= (q || 0),
                              );
                            return (
                              <div
                                key={mid}
                                className={`p-3 rounded-md border text-xs flex flex-col justify-between gap-2 ${
                                  installed ? 'bg-slate-900 border-emerald-500/40' : 'bg-slate-950/60 border-slate-800'
                                }`}
                              >
                                <div>
                                  <div className="font-semibold text-slate-100">{mod.name}</div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">{mod.description}</div>
                                </div>
                                {installed ? (
                                  <span className="text-[11px] font-mono-tabular text-emerald-400">
                                    Active (+{formatCredits(mod.incomeBonus)} CR/m)
                                  </span>
                                ) : (
                                  <button
                                    disabled={!affordable}
                                    onClick={() => onAddModule(st.id, mid)}
                                    className="flex items-center justify-center gap-1 py-1.5 rounded bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                    Build ({formatCredits(mod.costCredits)})
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Interstellar Trade Network */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Interstellar Trade Network ({tradeRoutes.length} Active Links)
            </h3>

            <div className="rounded-lg border border-slate-800 bg-[#0c1324] p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-2.5">
              <select
                value={fromStationId}
                onChange={(e) => setFromStationId(e.target.value)}
                className="md:col-span-3 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200"
              >
                {stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    From: {s.name}
                  </option>
                ))}
              </select>
              <select
                value={toStationId}
                onChange={(e) => setToStationId(e.target.value)}
                className="md:col-span-3 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200"
              >
                {stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    To: {s.name}
                  </option>
                ))}
              </select>
              <select
                value={commodity}
                onChange={(e) => setCommodity(e.target.value as ResourceId)}
                className="md:col-span-3 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200"
              >
                {Object.values(RESOURCES).map((r) => (
                  <option key={r.id} value={r.id}>
                    Cargo: {r.name}
                  </option>
                ))}
              </select>
              <button
                disabled={!fromStationId || !toStationId || fromStationId === toStationId}
                onClick={() => onCreateTradeRoute(fromStationId, toStationId, commodity)}
                className="md:col-span-3 flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                Link Route
              </button>
            </div>

            {tradeRoutes.length > 0 && (
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0c1324]">
                {tradeRoutes.map((r) => {
                  const sA = stations.find((s) => s.id === r.fromStationId)?.name || r.fromStationId;
                  const sB = stations.find((s) => s.id === r.toStationId)?.name || r.toStationId;
                  return (
                    <div key={r.id} className="px-4 py-3 flex items-center justify-between gap-4 text-xs">
                      <div>
                        <div className="font-medium text-white">
                          {sA} &rarr; {sB}
                        </div>
                        <div className="text-slate-400 font-mono-tabular">
                          Cargo: {RESOURCES[r.commodity]?.name || r.commodity} · +{formatCredits(r.profitPerMinute)} CR/min
                        </div>
                      </div>
                      <button
                        onClick={() => onDeleteTradeRoute(r.id)}
                        className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                        title="Decommission route"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
