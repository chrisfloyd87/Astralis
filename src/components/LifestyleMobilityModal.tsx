import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Coins,
  Dice5,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { PilotProfile, StarSystem, StockListing } from '../types/game';
import { formatCredits, RESOURCES } from '../game/crafting';
import {
  calculateNetWorthAndMobility,
  calculateRecurringExpensesPerMin,
  LIFESTYLE_TEMPTATIONS,
  LOCAL_GIGS,
  ORBITAL_SPIN_COST,
} from '../game/sandboxEconomy';

interface LifestyleMobilityModalProps {
  profile: PilotProfile;
  systems: StarSystem[];
  stocks: StockListing[];
  reinvestBonus: number;
  gigCooldowns: Record<string, number>; // gigId -> epoch ms ready at
  lastSpinResult: { payout: number; label: string } | null;
  onWorkGig: (gigId: string) => void;
  onToggleSubscription: (subId: string) => void;
  onBuyTemptation: (itemId: string) => void;
  onPlayOrbitalSpin: () => void;
  onPayUnpaidBills: () => void;
  onOpenGlossary: () => void;
  onClose: () => void;
}

export const LifestyleMobilityModal: React.FC<LifestyleMobilityModalProps> = ({
  profile,
  systems,
  stocks,
  reinvestBonus,
  gigCooldowns,
  lastSpinResult,
  onWorkGig,
  onToggleSubscription,
  onBuyTemptation,
  onPlayOrbitalSpin,
  onPayUnpaidBills,
  onOpenGlossary,
  onClose,
}) => {
  const [tab, setTab] = useState<'cashflow' | 'gigs' | 'temptations'>('cashflow');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const mobility = useMemo(
    () => calculateNetWorthAndMobility(profile, systems, stocks, reinvestBonus),
    [profile, systems, stocks, reinvestBonus],
  );

  const expenses = useMemo(() => calculateRecurringExpensesPerMin(profile), [profile]);
  const lifestyle = profile.lifestyle;
  const activeSubs = lifestyle?.activeSubscriptions || [];
  const ownedTemptations = lifestyle?.ownedTemptations || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-white/15 bg-[#060b16] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <TrendingUp className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-semibold tracking-wide text-white sm:text-lg">
                Economic Mobility, Cash Flow &amp; Temptations
              </h2>
              <p className="text-xs text-slate-400">
                Climb from 0 CR to Planetary Sovereign — balance wages, recurring bills, and lifestyle temptations
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenGlossary}
              className="text-xs text-cyan-300 underline-offset-2 hover:text-cyan-200 hover:underline"
            >
              Personal Finance Glossary
            </button>
            <div className="text-right font-mono text-xs tabular-nums">
              <div className="text-slate-400">Cash on Hand</div>
              <div className="text-sm font-semibold text-amber-300">
                {formatCredits(profile.credits)} CR
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close mobility panel"
              className="rounded border border-white/15 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mobility Banner */}
        <div className="border-b border-white/10 bg-[#091122] px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="uppercase tracking-wider text-slate-400">Mobility Stage:</span>
              <span className="font-semibold text-white">{mobility.stageName}</span>
              {mobility.financiallyIndependent && (
                <span className="font-semibold text-emerald-400">· Financially Independent</span>
              )}
            </div>
            <div className="font-mono tabular-nums">
              <span className="text-slate-400">Net Worth: </span>
              <span className="text-sm font-semibold text-white">
                {formatCredits(mobility.netWorth)} CR
              </span>
              {mobility.nextStageName && mobility.nextStageTarget && (
                <span className="ml-2 text-slate-400">
                  → Next: {mobility.nextStageName} ({formatCredits(mobility.nextStageTarget)} CR)
                </span>
              )}
            </div>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-amber-400 via-emerald-400 to-cyan-400 transition-all"
              style={{ width: `${mobility.stageProgressPct}%` }}
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-white/10 px-4 pt-2 sm:px-6">
          <button
            onClick={() => setTab('cashflow')}
            className={`flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
              tab === 'cashflow'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            Cash Flow &amp; Net Worth
          </button>
          <button
            onClick={() => setTab('gigs')}
            className={`flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
              tab === 'gigs'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            Zero-Capital Gigs
          </button>
          <button
            onClick={() => setTab('temptations')}
            className={`flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
              tab === 'temptations'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Temptations &amp; Lifestyle
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {tab === 'cashflow' && (
            <div className="space-y-5">
              {/* Unpaid bills alert */}
              {mobility.unpaidBills > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-950/30 p-3.5">
                  <div className="flex items-center gap-2.5 text-xs">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                    <div>
                      <div className="font-semibold text-rose-200">
                        Unpaid Living &amp; Operating Bills: {formatCredits(mobility.unpaidBills)} CR
                      </div>
                      <div className="text-rose-300/80">
                        You are never soft-locked at 0 CR—bills accrue gently until you pay them down from gigs, crops, or sales.
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={onPayUnpaidBills}
                    disabled={profile.credits <= 0}
                    className="rounded bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    Pay Down Bills
                  </button>
                </div>
              )}

              {/* Cash Flow Statement vs Balance Sheet */}
              <div className="grid gap-4 md:grid-cols-2">
                {/* Cash Flow Card */}
                <div className="rounded-lg border border-white/10 bg-[#0b1325] p-4">
                  <h3 className="text-sm font-semibold text-white">Monthly Cash Flow Statement (per min)</h3>
                  <div className="mt-3 space-y-2 font-mono text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-300">Passive Income (Rent, Dividends, Taxes)</span>
                      <span className="font-semibold text-emerald-400">
                        +{formatCredits(mobility.passiveIncomePerMin)} CR/m
                      </span>
                    </div>
                    <div className="border-t border-white/10 pt-2 text-[11px] uppercase tracking-wider text-slate-500">
                      Recurring Expenses
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Pod Utilities / Quarters</span>
                      <span className="text-rose-300">-{formatCredits(expenses.podUtilities)} CR/m</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">
                        Food Rations{' '}
                        {expenses.selfSufficientFood && (
                          <span className="text-emerald-400">(Self-Sufficient!)</span>
                        )}
                      </span>
                      <span className={expenses.foodRations === 0 ? 'text-emerald-400' : 'text-rose-300'}>
                        -{formatCredits(expenses.foodRations)} CR/m
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Ship Maintenance</span>
                      <span className="text-rose-300">-{formatCredits(expenses.shipMaintenance)} CR/m</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Real Estate Upkeep</span>
                      <span className="text-rose-300">-{formatCredits(expenses.realEstateUpkeep)} CR/m</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Lifestyle Subscriptions ({activeSubs.length})</span>
                      <span className="text-rose-300">-{formatCredits(expenses.subscriptions)} CR/m</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Mercenary Payroll</span>
                      <span className="text-rose-300">-{formatCredits(expenses.mercenaryPayroll)} CR/m</span>
                    </div>
                    <div className="flex justify-between border-t border-white/15 pt-2.5 text-sm font-semibold">
                      <span className="text-white">Net Passive Cash Flow</span>
                      <span
                        className={
                          mobility.netCashFlowPerMin >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }
                      >
                        {mobility.netCashFlowPerMin >= 0 ? '+' : ''}
                        {formatCredits(mobility.netCashFlowPerMin)} CR/m
                      </span>
                    </div>
                  </div>
                </div>

                {/* Net Worth Balance Sheet */}
                <div className="rounded-lg border border-white/10 bg-[#0b1325] p-4">
                  <h3 className="text-sm font-semibold text-white">Personal Balance Sheet</h3>
                  <div className="mt-3 space-y-2 font-mono text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Liquid Cash</span>
                      <span className="text-amber-300">{formatCredits(mobility.cash)} CR</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Cargo Inventory Value</span>
                      <span className="text-slate-200">{formatCredits(mobility.inventoryValue)} CR</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Stock Portfolio Equities</span>
                      <span className="text-cyan-300">{formatCredits(mobility.stocksValue)} CR</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Home Pod &amp; Real Estate</span>
                      <span className="text-emerald-300">{formatCredits(mobility.realEstateValue)} CR</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Active AI Loans Receivable</span>
                      <span className="text-indigo-300">{formatCredits(mobility.loansValue)} CR</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Stations &amp; Planets</span>
                      <span className="text-amber-200">{formatCredits(mobility.macroAssetsValue)} CR</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Unpaid Bills Liability</span>
                      <span className="text-rose-400">-{formatCredits(mobility.unpaidBills)} CR</span>
                    </div>
                    <div className="flex justify-between border-t border-white/15 pt-2.5 text-sm font-semibold">
                      <span className="text-white">Total Net Worth</span>
                      <span className="text-white">{formatCredits(mobility.netWorth)} CR</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Practical Tips for Climbing from 0 CR */}
              <div className="rounded-lg border border-white/10 bg-[#0a1222] p-4 text-xs text-slate-300">
                <div className="font-semibold text-white">Upward Mobility Playbook (0 CR → 1B CR Planet)</div>
                <p className="mt-1 leading-relaxed text-slate-400">
                  1) Start with zero-capital gigs, forage food/minerals around your Home Pod, and harvest your free starter yard crops.
                  2) Install the Roof Solar Array (3,200 CR) to slash utilities by 60% and avoid lifestyle subscriptions early.
                  3) Roll savings into high-dividend stocks (SLRG, HOME), planetary real estate parcels, and collateralized AI loans until passive cash flow exceeds expenses.
                </p>
              </div>
            </div>
          )}

          {tab === 'gigs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>
                  Zero capital required. Work local colony shifts to earn immediate wages and starter commodities.
                </span>
                <span className="font-mono text-slate-300 tabular-nums">
                  Shifts Completed: {lifestyle?.gigsCompleted || 0}
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {LOCAL_GIGS.map((gig) => {
                  const readyAt = gigCooldowns[gig.id] || 0;
                  const remainingSec = Math.max(0, Math.ceil((readyAt - nowMs) / 1000));
                  const onCooldown = remainingSec > 0;
                  return (
                    <div
                      key={gig.id}
                      className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#0b1325] p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] uppercase tracking-wider text-cyan-400">
                              {gig.category} · {gig.cooldownSec}s shift
                            </div>
                            <h3 className="text-sm font-semibold text-white">{gig.title}</h3>
                          </div>
                          <div className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                            +{formatCredits(gig.payCredits)} CR
                          </div>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-400">{gig.description}</p>
                        {gig.bonusResource && (
                          <div className="mt-2 text-[11px] text-amber-300">
                            Bonus: +1 {RESOURCES[gig.bonusResource].name}
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex justify-end border-t border-white/10 pt-3">
                        <button
                          onClick={() => onWorkGig(gig.id)}
                          disabled={onCooldown}
                          className="rounded bg-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-400"
                        >
                          {onCooldown ? `Next Shift in ${remainingSec}s` : 'Work Shift Now'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'temptations' && (
            <div className="space-y-5">
              {/* Opportunity Cost Tracker */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-amber-500/25 bg-[#0b1325] p-3.5">
                  <div className="text-xs text-slate-400">Total Spent on Temptations</div>
                  <div className="mt-1 font-mono text-base font-semibold text-amber-300 tabular-nums">
                    {formatCredits(lifestyle?.totalTemptationSpent || 0)} CR
                  </div>
                </div>
                <div className="rounded-lg border border-rose-500/25 bg-[#0b1325] p-3.5">
                  <div className="text-xs text-slate-400">Estimated Opportunity Cost</div>
                  <div className="mt-1 font-mono text-base font-semibold text-rose-400 tabular-nums">
                    {formatCredits(Math.round(lifestyle?.opportunityCostEstimate || 0))} CR
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    What that cash would be worth compounded in equities
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-[#0b1325] p-3.5">
                  <div className="text-xs text-slate-400">Recurring Want Burn</div>
                  <div className="mt-1 font-mono text-base font-semibold text-rose-300 tabular-nums">
                    -{formatCredits(expenses.subscriptions)} CR/min
                  </div>
                </div>
              </div>

              {/* Negative-EV Orbital Spin Crate */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-amber-500/30 bg-[#12101f] p-4">
                <div className="flex items-start gap-3">
                  <Dice5 className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Orbital Spin Mystery Crate · {formatCredits(ORBITAL_SPIN_COST)} CR
                    </div>
                    <p className="mt-0.5 text-xs text-slate-300">
                      Win up to 3,200 CR instantly! (Average return ~76% — classic negative expected value temptation.)
                    </p>
                    {lastSpinResult && (
                      <div
                        className={`mt-1.5 font-mono text-xs font-semibold ${
                          lastSpinResult.payout > ORBITAL_SPIN_COST
                            ? 'text-emerald-400'
                            : lastSpinResult.payout > 0
                              ? 'text-amber-300'
                              : 'text-rose-400'
                        }`}
                      >
                        Last Spin: {lastSpinResult.label}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  onClick={onPlayOrbitalSpin}
                  disabled={profile.credits < ORBITAL_SPIN_COST}
                  className="shrink-0 rounded bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500"
                >
                  Spin ({formatCredits(ORBITAL_SPIN_COST)} CR)
                </button>
              </div>

              {/* Recurring Subscriptions & Impulse Luxuries */}
              <div className="grid gap-3 md:grid-cols-2">
                {LIFESTYLE_TEMPTATIONS.map((item) => {
                  const isSub = item.kind === 'subscription';
                  const isActiveSub = activeSubs.includes(item.id);
                  const isOwned = ownedTemptations.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#0b1325] p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] uppercase tracking-wider text-amber-400">
                              {item.tag} · {isSub ? 'Recurring Subscription' : 'One-Time Impulse'}
                            </div>
                            <h4 className="text-sm font-semibold text-white">{item.name}</h4>
                          </div>
                          <div className="text-right font-mono text-xs tabular-nums">
                            <div className="font-semibold text-amber-300">
                              {formatCredits(item.cost)} CR
                            </div>
                            {isSub && (
                              <div className="text-rose-300">-{item.recurringPerMin} CR/m</div>
                            )}
                          </div>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-400">{item.description}</p>
                        <p className="mt-2 border-l-2 border-cyan-500/40 pl-2 text-[11px] text-cyan-200/85">
                          Lesson: {item.econLesson}
                        </p>
                      </div>

                      <div className="mt-3 flex justify-end border-t border-white/10 pt-3">
                        {isSub ? (
                          <button
                            onClick={() => onToggleSubscription(item.id)}
                            disabled={!isActiveSub && profile.credits < item.cost}
                            className={`rounded px-3 py-1.5 text-xs font-semibold transition ${
                              isActiveSub
                                ? 'border border-rose-500/40 text-rose-300 hover:bg-rose-500/15'
                                : 'bg-amber-600 text-white hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500'
                            }`}
                          >
                            {isActiveSub ? 'Cancel Subscription' : `Subscribe (${formatCredits(item.cost)} CR)`}
                          </button>
                        ) : isOwned ? (
                          <span className="flex items-center gap-1 text-xs font-semibold text-slate-400">
                            <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" />
                            Purchased (0 CR Resale)
                          </span>
                        ) : (
                          <button
                            onClick={() => onBuyTemptation(item.id)}
                            disabled={profile.credits < item.cost}
                            className="flex items-center gap-1.5 rounded bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500"
                          >
                            <Coins className="h-3.5 w-3.5" />
                            Splurge ({formatCredits(item.cost)} CR)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
