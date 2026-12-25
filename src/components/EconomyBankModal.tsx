import React, { useMemo, useState } from 'react';
import { AlertTriangle, Building2, Coins, Landmark, ShieldAlert, TrendingUp, Users, X } from 'lucide-react';
import type {
  ActiveLoan,
  LoanOffer,
  PlanetaryCitizen,
  SeizedEnterprise,
  StarSystem,
} from '../types/game';
import { formatCredits, RESOURCES } from '../game/crafting';
import {
  computeEffectiveDefaultRisk,
  getCitizenRoleLabel,
  MAX_LOAN_INTEREST_PCT,
} from '../game/economy';

interface EconomyBankModalProps {
  systems: StarSystem[];
  currentSystem: StarSystem;
  initialPlanetId?: string | null;
  credits: number;
  citizens: PlanetaryCitizen[];
  loanOffers: LoanOffer[];
  activeLoans: ActiveLoan[];
  seizedEnterprises: SeizedEnterprise[];
  reinvestBonus: number;
  onApproveLoan: (offer: LoanOffer, interestRate: number) => void;
  onSeizeCollateral: (loanId: string) => void;
  onClose: () => void;
}

export const EconomyBankModal: React.FC<EconomyBankModalProps> = ({
  systems,
  currentSystem,
  initialPlanetId,
  credits,
  citizens,
  loanOffers,
  activeLoans,
  seizedEnterprises,
  reinvestBonus,
  onApproveLoan,
  onSeizeCollateral,
  onClose,
}) => {
  const [tab, setTab] = useState<'requests' | 'active' | 'citizens'>(
    initialPlanetId ? 'citizens' : 'requests',
  );
  const [scope, setScope] = useState<'sector' | 'galaxy'>('sector');
  const [selectedPlanetId, setSelectedPlanetId] = useState<string>(
    initialPlanetId || currentSystem.planets[0]?.id || '',
  );
  const [ratesByOffer, setRatesByOffer] = useState<Record<string, number>>({});

  const totalGalaxyGdp = useMemo(
    () => systems.reduce((sum, s) => sum + (s.sectorGdp || 0), 0),
    [systems],
  );
  const baseGalaxyGdp = useMemo(
    () => systems.reduce((sum, s) => sum + (s.baseSectorGdp || s.sectorGdp || 0), 0),
    [systems],
  );
  const gdpGrowthPct = baseGalaxyGdp > 0 ? ((totalGalaxyGdp - baseGalaxyGdp) / baseGalaxyGdp) * 100 : 0;

  const visibleOffers = useMemo(
    () =>
      scope === 'sector'
        ? loanOffers.filter((o) => o.systemId === currentSystem.id)
        : loanOffers,
    [loanOffers, scope, currentSystem.id],
  );

  const defaultedCount = useMemo(
    () => activeLoans.filter((l) => l.status === 'defaulted').length,
    [activeLoans],
  );
  const activeOutstanding = useMemo(
    () =>
      activeLoans
        .filter((l) => l.status === 'active')
        .reduce((sum, l) => sum + l.remainingBalance, 0),
    [activeLoans],
  );
  const seizedPerMin = useMemo(
    () => Math.round(seizedEnterprises.reduce((sum, e) => sum + e.incomePerMin, 0) * reinvestBonus),
    [seizedEnterprises, reinvestBonus],
  );

  const selectedPlanet = useMemo(() => {
    for (const sys of systems) {
      const match = sys.planets.find((p) => p.id === selectedPlanetId);
      if (match) return match;
    }
    return currentSystem.planets[0] || null;
  }, [systems, selectedPlanetId, currentSystem]);

  const planetCitizens = useMemo(
    () => (selectedPlanet ? citizens.filter((c) => c.planetId === selectedPlanet.id) : []),
    [citizens, selectedPlanet],
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040710]/88 p-2 sm:p-4 md:p-6">
      <div className="w-full max-w-5xl max-h-[92dvh] rounded-xl bg-[#090f1d] border border-slate-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <Landmark className="w-4 h-4 text-amber-400 shrink-0" />
              <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                Galactic Bank &amp; Citizens
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs font-mono-tabular text-slate-400 mt-0.5">
              <span className="text-amber-400">{formatCredits(credits)} CR</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400">
                GDP {formatCredits(totalGalaxyGdp)} CR (+{gdpGrowthPct.toFixed(2)}%)
              </span>
              <span aria-hidden="true">·</span>
              <span>{citizens.length} Active Citizens</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800 overflow-x-auto">
              <button
                onClick={() => setTab('requests')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === 'requests' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Loan Requests ({loanOffers.length})
              </button>
              <button
                onClick={() => setTab('active')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === 'active' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Portfolio ({activeLoans.length}){defaultedCount > 0 ? ` · ${defaultedCount} Default` : ''}
              </button>
              <button
                onClick={() => setTab('citizens')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === 'citizens' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Citizens &amp; Assets
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              aria-label="Close galactic bank and citizens"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Max Interest Cap</div>
              <div className="font-mono-tabular text-base font-semibold text-amber-400 mt-0.5">
                Up to {MAX_LOAN_INTEREST_PCT}% APR
              </div>
            </div>
            <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Active Loan Book</div>
              <div className="font-mono-tabular text-base font-semibold text-white mt-0.5">
                {formatCredits(activeOutstanding)} CR
              </div>
            </div>
            <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Defaulted / Seizable</div>
              <div
                className={`font-mono-tabular text-base font-semibold mt-0.5 ${
                  defaultedCount > 0 ? 'text-rose-400' : 'text-slate-300'
                }`}
              >
                {defaultedCount} {defaultedCount === 1 ? 'Loan' : 'Loans'}
              </div>
            </div>
            <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Seized Enterprise Yield</div>
              <div className="font-mono-tabular text-base font-semibold text-emerald-400 mt-0.5">
                +{formatCredits(seizedPerMin)} CR/min
              </div>
            </div>
          </div>

          {tab === 'requests' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-400">
                  Lend credits to AI citizens up to 10% interest. Funded enterprises expand planetary GDP; defaults unlock collateral seizure.
                </p>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
                  <button
                    onClick={() => setScope('sector')}
                    className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                      scope === 'sector' ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {currentSystem.name}
                  </button>
                  <button
                    onClick={() => setScope('galaxy')}
                    className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                      scope === 'galaxy' ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    All Sectors
                  </button>
                </div>
              </div>

              {visibleOffers.length === 0 ? (
                <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-6 text-center text-xs text-slate-400">
                  No open loan applications in this scope right now. Switch to All Sectors or wait for the next 20s economic cycle.
                </div>
              ) : (
                <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0c1324]">
                  {visibleOffers.map((offer) => {
                    const rate = ratesByOffer[offer.id] ?? 7;
                    const totalReturn = Math.round(offer.requestedPrincipal * (1 + rate / 100));
                    const interestProfit = totalReturn - offer.requestedPrincipal;
                    const effRisk = computeEffectiveDefaultRisk(offer.baseDefaultRiskPct, rate);
                    const canAfford = credits >= offer.requestedPrincipal;

                    return (
                      <div key={offer.id} className="p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="font-display font-semibold text-white">{offer.borrowerName}</span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className="text-xs text-cyan-300">{getCitizenRoleLabel(offer.borrowerRole)}</span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className="text-xs font-mono-tabular text-amber-300">
                                Credit {offer.creditRating}
                              </span>
                            </div>
                            <div className="text-xs text-slate-400">
                              {offer.businessName} on <strong className="text-slate-200">{offer.planetName}</strong> — {offer.purpose}
                            </div>
                            <div className="text-[11px] font-mono-tabular text-slate-300">
                              Pledged Collateral:{' '}
                              <span className="text-emerald-400 font-semibold">{offer.collateral.label}</span>
                              {' · '}Est. Value {formatCredits(offer.collateral.estimatedValue)} CR
                              {offer.collateral.type === 'enterprise' && offer.collateral.incomePerMin
                                ? ` (+${formatCredits(offer.collateral.incomePerMin)} CR/min)`
                                : ''}
                            </div>
                          </div>

                          <div className="text-right font-mono-tabular shrink-0">
                            <div className="text-sm font-semibold text-amber-400">
                              {formatCredits(offer.requestedPrincipal)} CR
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {offer.termInstallments} installments · +{formatCredits(interestProfit)} interest
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                          <label className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular text-slate-200 flex-1">
                            <span className="whitespace-nowrap">
                              Interest: <strong className="text-amber-300">{rate}%</strong>
                            </span>
                            <input
                              type="range"
                              min={1}
                              max={MAX_LOAN_INTEREST_PCT}
                              step={0.5}
                              value={rate}
                              onChange={(e) =>
                                setRatesByOffer((prev) => ({
                                  ...prev,
                                  [offer.id]: Number(e.target.value),
                                }))
                              }
                              className="w-36 sm:w-44 accent-amber-400 cursor-pointer"
                            />
                            <span
                              className={`text-[11px] whitespace-nowrap ${
                                effRisk >= 24
                                  ? 'text-rose-400'
                                  : effRisk >= 14
                                    ? 'text-amber-300'
                                    : 'text-emerald-400'
                              }`}
                            >
                              Default Risk: {effRisk}%
                            </span>
                          </label>

                          <button
                            disabled={!canAfford}
                            onClick={() => onApproveLoan(offer, rate)}
                            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Coins className="w-3.5 h-3.5" />
                            Approve Loan ({formatCredits(offer.requestedPrincipal)})
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'active' && (
            <div className="space-y-4">
              {activeLoans.length === 0 ? (
                <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-6 text-center text-xs text-slate-400">
                  No issued loans yet. Open Loan Requests to fund AI entrepreneurs for up to 10% interest.
                </div>
              ) : (
                <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0c1324]">
                  {activeLoans.map((loan) => {
                    const progressPct = Math.min(
                      100,
                      Math.round((loan.installmentsPaid / Math.max(1, loan.installmentsTotal)) * 100),
                    );
                    const statusLabel =
                      loan.status === 'defaulted'
                        ? 'Defaulted — Ready to Seize'
                        : loan.status === 'repaid'
                          ? 'Paid in Full'
                          : loan.status === 'seized'
                            ? 'Collateral Seized'
                            : loan.missedPayments > 0
                              ? 'Late (1 Missed)'
                              : 'Performing';

                    const statusColor =
                      loan.status === 'defaulted'
                        ? 'text-rose-400'
                        : loan.status === 'repaid' || loan.status === 'seized'
                          ? 'text-emerald-400'
                          : loan.missedPayments > 0
                            ? 'text-amber-300'
                            : 'text-cyan-300';

                    return (
                      <div key={loan.id} className="p-4 space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="font-display font-semibold text-white">{loan.borrowerName}</span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className="text-xs text-slate-400">{loan.planetName}</span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className={`text-xs font-mono-tabular font-semibold ${statusColor}`}>
                                {statusLabel}
                              </span>
                            </div>
                            <div className="text-xs font-mono-tabular text-slate-400">
                              Principal {formatCredits(loan.principal)} CR at {loan.interestRate}% · Remaining{' '}
                              <strong className="text-slate-200">{formatCredits(loan.remainingBalance)} CR</strong> ·
                              Installments {loan.installmentsPaid}/{loan.installmentsTotal}
                            </div>
                            <div className="text-[11px] font-mono-tabular text-slate-300">
                              Collateral: <span className="text-amber-300">{loan.collateral.label}</span> (
                              {formatCredits(loan.collateral.estimatedValue)} CR)
                            </div>
                          </div>

                          {loan.status === 'defaulted' && (
                            <button
                              onClick={() => onSeizeCollateral(loan.id)}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              Seize Collateral
                            </button>
                          )}
                        </div>

                        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full ${
                              loan.status === 'defaulted'
                                ? 'bg-rose-500'
                                : loan.status === 'repaid' || loan.status === 'seized'
                                  ? 'bg-emerald-400'
                                  : 'bg-cyan-400'
                            }`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'citizens' && (
            <div className="space-y-6">
              {/* Planet Selector */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <Users className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>
                    {selectedPlanet
                      ? `${selectedPlanet.name} · Population ${selectedPlanet.population.toLocaleString()} · Growth ${selectedPlanet.growthMultiplier.toFixed(2)}x`
                      : 'Select a planet to inspect inhabitants'}
                  </span>
                </div>

                <select
                  value={selectedPlanet?.id || ''}
                  onChange={(e) => setSelectedPlanetId(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                >
                  {systems.map((sys) => (
                    <optgroup key={sys.id} label={sys.name}>
                      {sys.planets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.biomeLabel})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {/* Citizens Roster on Selected Planet */}
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0c1324]">
                {planetCitizens.map((c) => {
                  const activeForNpc = activeLoans.find(
                    (l) => l.borrowerId === c.id && (l.status === 'active' || l.status === 'defaulted'),
                  );
                  return (
                    <div
                      key={c.id}
                      className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className="w-2.5 h-8 rounded-sm shrink-0 mt-0.5"
                          style={{ backgroundColor: c.suitColor }}
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-semibold text-white">{c.name}</span>
                            <span className="text-slate-600" aria-hidden="true">·</span>
                            <span className="text-cyan-300">{getCitizenRoleLabel(c.role)}</span>
                            <span className="text-slate-600" aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-amber-300">Rating {c.creditRating}</span>
                          </div>
                          <div className="text-slate-400">
                            {c.businessName} · Produces{' '}
                            <strong className="text-emerald-300">{RESOURCES[c.specialtyResource].name}</strong> · Buys{' '}
                            <strong className="text-slate-200">{RESOURCES[c.consumesResource].name}</strong>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 font-mono-tabular shrink-0">
                        <div className="text-right">
                          <div className="text-emerald-400">+{formatCredits(c.outputPerMin)} CR/min</div>
                          <div className="text-[11px] text-slate-400">Capital {formatCredits(c.capital)}</div>
                        </div>
                        {activeForNpc && (
                          <span
                            className={`text-[11px] font-semibold ${
                              activeForNpc.status === 'defaulted' ? 'text-rose-400' : 'text-cyan-300'
                            }`}
                          >
                            {activeForNpc.status === 'defaulted' ? 'Defaulted' : 'Funded'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Seized Collateral Enterprises */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Building2 className="w-3.5 h-3.5 text-amber-400" />
                    <span>Seized Enterprises ({seizedEnterprises.length})</span>
                  </div>
                  {seizedPerMin > 0 && (
                    <span className="text-xs font-mono-tabular text-emerald-400 flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5" />+{formatCredits(seizedPerMin)} CR/min
                    </span>
                  )}
                </div>

                {seizedEnterprises.length === 0 ? (
                  <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-4 text-xs text-slate-500 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>No enterprises seized yet. Any defaulted borrower&apos;s pledged business will appear here earning recurring income.</span>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0c1324]">
                    {seizedEnterprises.map((ent) => (
                      <div key={ent.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-display font-semibold text-white">{ent.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {ent.planetName} · Seized from {ent.seizedFrom} · {RESOURCES[ent.specialtyResource].name}
                          </div>
                        </div>
                        <div className="font-mono-tabular text-emerald-400 font-semibold">
                          +{formatCredits(Math.round(ent.incomePerMin * reinvestBonus))} CR/min
                        </div>
                      </div>
                    ))}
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
