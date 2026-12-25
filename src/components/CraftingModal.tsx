import React, { useState } from 'react';
import { Hammer, Lock, ShoppingBag, Sparkles, X } from 'lucide-react';
import type { ResourceId, StarSystem } from '../types/game';
import { CRAFTING_RECIPES, DOCS_VAPE_PRICE, formatCredits, RESOURCES } from '../game/crafting';
import { getMarketCondition } from '../game/economy';

interface CraftingModalProps {
  inventory: Record<ResourceId, number>;
  credits: number;
  currentSystem: StarSystem;
  docsVapeOwned: boolean;
  onBuyDocsVape: () => void;
  onCraft: (
    output: ResourceId,
    outputQty: number,
    ingredients: Partial<Record<ResourceId, number>>,
    creditCost: number,
  ) => void;
  onTradeCommodity: (resource: ResourceId, deltaQty: number, unitPrice: number) => void;
  onClose: () => void;
}

export const CraftingModal: React.FC<CraftingModalProps> = ({
  inventory,
  credits,
  currentSystem,
  docsVapeOwned,
  onBuyDocsVape,
  onCraft,
  onTradeCommodity,
  onClose,
}) => {
  const [tab, setTab] = useState<'market' | 'craft'>('market');
  const [tierFilter, setTierFilter] = useState<'all' | 'food' | 'raw' | 'precious' | 'refined'>('all');
  const [search, setSearch] = useState('');
  const [showUnlisted, setShowUnlisted] = useState(false);

  const normalizedQuery = search.trim().toLowerCase();
  const revealsSecret =
    showUnlisted || normalizedQuery.includes('doc') || normalizedQuery.includes('vape');

  const filteredResources = Object.values(RESOURCES).filter((res) => {
    if (tierFilter === 'refined' && res.tier !== 'refined' && res.tier !== 'advanced') return false;
    if (tierFilter !== 'all' && tierFilter !== 'refined' && res.tier !== tierFilter) return false;
    return !normalizedQuery || res.name.toLowerCase().includes(normalizedQuery) || res.tier.includes(normalizedQuery);
  });

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040710]/88 p-2 sm:p-4 md:p-6">
      <div className="w-full max-w-5xl max-h-[92dvh] rounded-xl bg-[#090f1d] border border-slate-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">Market &amp; Forge</h2>
            <span className="text-xs font-mono-tabular text-amber-400">{formatCredits(credits)} CR</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
              <button
                onClick={() => setTab('market')}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  tab === 'market' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Market
              </button>
              <button
                onClick={() => setTab('craft')}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  tab === 'craft' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Hammer className="w-3.5 h-3.5" />
                Forge
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close market and crafting"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {tab === 'craft' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Blueprints &amp; Metallurgy
                </h3>
                <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0c1324]">
                  {CRAFTING_RECIPES.map((rec) => {
                    const outMeta = RESOURCES[rec.output];
                    const hasAll =
                      credits >= rec.creditCost &&
                      Object.entries(rec.ingredients).every(
                        ([res, qty]) => (inventory[res as ResourceId] || 0) >= (qty || 0),
                      );
                    return (
                      <div key={rec.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: outMeta.color }} />
                            <span className="font-display text-sm font-semibold text-white">
                              {outMeta.name} ×{rec.outputQty}
                            </span>
                            <span className="text-xs font-mono-tabular text-slate-400">
                              In Hold: {inventory[rec.output] || 0}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">{rec.description}</p>
                          <div className="text-[11px] font-mono-tabular text-slate-400">
                            {formatCredits(rec.creditCost)} CR ·{' '}
                            {Object.entries(rec.ingredients)
                              .map(([r, q]) => {
                                const have = inventory[r as ResourceId] || 0;
                                return `${q}× ${RESOURCES[r as ResourceId].name} (${have})`;
                              })
                              .join(' · ')}
                          </div>
                        </div>

                        <button
                          disabled={!hasAll}
                          onClick={() => onCraft(rec.output, rec.outputQty, rec.ingredients, rec.creditCost)}
                          className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Fabricate
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Ship Cargo Hold</h3>
                <div className="border border-slate-800 rounded-lg bg-[#0c1324] divide-y divide-slate-800/70">
                  {Object.values(RESOURCES).map((res) => (
                    <div key={res.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: res.color }} />
                        <span className="text-slate-200 truncate">{res.name}</span>
                      </div>
                      <span className="font-mono-tabular text-slate-300 font-medium">
                        {inventory[res.id] || 0}
                      </span>
                    </div>
                  ))}
                  {docsVapeOwned && (
                    <div className="px-4 py-2.5 flex items-center justify-between text-xs bg-amber-500/10">
                      <div className="flex items-center gap-2 text-amber-300 font-semibold">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Doc&apos;s vape</span>
                      </div>
                      <span className="font-mono-tabular text-amber-300">1</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', 'All Goods'],
                      ['food', 'Food & Crops'],
                      ['raw', 'Minerals'],
                      ['precious', 'Gold / Silver / Pt'],
                      ['refined', 'Refined'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setTierFilter(key)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        tierFilter === key
                          ? 'bg-cyan-500 text-slate-950 font-semibold'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter manifest..."
                  className="w-full sm:w-48 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div className="text-xs text-slate-400 font-mono-tabular">
                {currentSystem.name} ·{' '}
                <strong className="text-slate-200 capitalize">{currentSystem.economyType.replace('_', ' ')}</strong> ·{' '}
                GDP {formatCredits(currentSystem.sectorGdp)} ({currentSystem.growthMultiplier.toFixed(2)}x) · Tax{' '}
                {currentSystem.salesTaxRate}%
              </div>

              <div className="border border-slate-800 rounded-lg overflow-hidden bg-[#0c1324]">
                <div className="divide-y divide-slate-800/70">
                  {filteredResources.map((res) => {
                    const mState = currentSystem.marketState?.[res.id];
                    const price = mState?.price || currentSystem.marketPrices[res.id] || res.basePrice;
                    const supply = mState?.supply ?? 180;
                    const demand = mState?.demand ?? 180;
                    const tickDelta = mState?.priceChangePct ?? 0;
                    const cond = getMarketCondition(supply, demand);
                    const diffPct = Math.round(((price - res.basePrice) / res.basePrice) * 100);
                    const owned = inventory[res.id] || 0;
                    const sellBonus = docsVapeOwned ? 1.1 : 1;
                    const sellUnit = Math.round(price * sellBonus);
                    const demandSharePct = Math.min(92, Math.max(8, Math.round((demand / Math.max(1, supply + demand)) * 100)));

                    const condColor =
                      cond.tone === 'rose'
                        ? 'text-rose-400'
                        : cond.tone === 'amber'
                          ? 'text-amber-300'
                          : cond.tone === 'emerald'
                            ? 'text-emerald-400'
                            : 'text-slate-400';

                    return (
                      <div
                        key={res.id}
                        className="p-3 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs"
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span className="w-2.5 h-2.5 rounded-sm shrink-0 mt-1" style={{ backgroundColor: res.color }} />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-slate-100 truncate">{res.name}</span>
                              {res.tier === 'precious' && (
                                <span className="text-[10px] font-mono-tabular text-amber-300 uppercase">Bullion</span>
                              )}
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className={`text-[11px] font-mono-tabular font-semibold ${condColor}`}>
                                {cond.label}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 font-mono-tabular">
                              <span className="text-white font-semibold">{formatCredits(price)} CR</span>
                              <span className={diffPct >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
                                ({diffPct >= 0 ? `+${diffPct}%` : `${diffPct}%`} vs base)
                              </span>
                              {tickDelta !== 0 && (
                                <span className={tickDelta > 0 ? 'text-emerald-300' : 'text-rose-300'}>
                                  {tickDelta > 0 ? `▲${tickDelta}%` : `▼${Math.abs(tickDelta)}%`}
                                </span>
                              )}
                              <span>· Hold: {owned}</span>
                            </div>
                            <div className="flex items-center gap-2 max-w-xs">
                              <span className="text-[10px] font-mono-tabular text-slate-500 whitespace-nowrap">
                                Sup {supply}
                              </span>
                              <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden flex">
                                <div className="h-full bg-cyan-400/80" style={{ width: `${100 - demandSharePct}%` }} />
                                <div className="h-full bg-amber-400/90" style={{ width: `${demandSharePct}%` }} />
                              </div>
                              <span className="text-[10px] font-mono-tabular text-slate-500 whitespace-nowrap">
                                Dem {demand}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            disabled={credits < price}
                            onClick={() => onTradeCommodity(res.id, 1, price)}
                            className="px-2.5 py-1.5 rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                          >
                            +1
                          </button>
                          <button
                            disabled={credits < price * 10}
                            onClick={() => onTradeCommodity(res.id, 10, price)}
                            className="px-2.5 py-1.5 rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                          >
                            +10
                          </button>
                          <button
                            disabled={credits < price * 100}
                            onClick={() => onTradeCommodity(res.id, 100, price)}
                            className="px-2.5 py-1.5 rounded-md bg-slate-800 text-cyan-300 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                          >
                            +100
                          </button>
                          <button
                            disabled={owned <= 0}
                            onClick={() => onTradeCommodity(res.id, -1, sellUnit)}
                            className="px-2.5 py-1.5 rounded-md bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 disabled:opacity-35 cursor-pointer"
                          >
                            Sell 1
                          </button>
                          <button
                            disabled={owned < 10}
                            onClick={() => onTradeCommodity(res.id, -10, sellUnit)}
                            className="px-2.5 py-1.5 rounded-md bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 disabled:opacity-35 cursor-pointer"
                          >
                            Sell 10
                          </button>
                          <button
                            disabled={owned <= 0}
                            onClick={() => onTradeCommodity(res.id, -owned, sellUnit)}
                            className="px-2.5 py-1.5 rounded-md bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-35 cursor-pointer"
                          >
                            Sell All
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* Hidden Easter-Egg Item (revealed only via search "doc"/"vape" or quiet footer button) */}
                  {revealsSecret && (
                    <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-amber-500/10 to-violet-500/10 border-t border-amber-500/30">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-amber-400" />
                          <span className="font-display text-sm font-bold text-amber-200">Doc&apos;s vape</span>
                          <span className="text-[10px] font-mono-tabular uppercase text-violet-300">Unlisted Relic</span>
                        </div>
                        <p className="text-xs text-slate-300">
                          A legendary contraband relic whispered across frontier docks. Grants permanent +10% sell price prestige across every sector market.
                        </p>
                      </div>
                      {docsVapeOwned ? (
                        <span className="text-xs font-mono-tabular font-semibold text-emerald-400 whitespace-nowrap">
                          Owned in Vault
                        </span>
                      ) : (
                        <button
                          disabled={credits < DOCS_VAPE_PRICE}
                          onClick={onBuyDocsVape}
                          className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Acquire ({DOCS_VAPE_PRICE.toLocaleString()} CR)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Subtle quiet toggle for unlisted lot */}
              {!revealsSecret && (
                <div className="flex justify-end pt-1">
                  <button
                    onClick={() => setShowUnlisted(true)}
                    className="flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-400 transition-colors cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    Unlisted manifest lot
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
