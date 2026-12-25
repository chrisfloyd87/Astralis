import React, { useMemo } from 'react';
import { Shield, ShieldAlert, ShieldCheck, Swords, X } from 'lucide-react';
import type { MercenaryState, MercenaryUnitId } from '../types/game';
import { formatCredits } from '../game/crafting';
import { calculateMercenaryTotals, MERCENARY_UNITS } from '../game/sandboxEconomy';

interface MercenaryDefenseModalProps {
  credits: number;
  mercenaries: MercenaryState;
  currentSystemName: string;
  currentSystemDanger: number;
  onHireUnit: (unitId: MercenaryUnitId, count: number) => void;
  onDismissUnit: (unitId: MercenaryUnitId) => void;
  onSetCargoAllocation: (pct: number) => void;
  onOpenGlossary: () => void;
  onClose: () => void;
}

export const MercenaryDefenseModal: React.FC<MercenaryDefenseModalProps> = ({
  credits,
  mercenaries,
  currentSystemName,
  currentSystemDanger,
  onHireUnit,
  onDismissUnit,
  onSetCargoAllocation,
  onOpenGlossary,
  onClose,
}) => {
  const totals = useMemo(() => calculateMercenaryTotals(mercenaries), [mercenaries]);
  const unitSpecs = Object.values(MERCENARY_UNITS);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-white/15 bg-[#060b16] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="text-base font-semibold tracking-wide text-white sm:text-lg">
                Mercenary Armies &amp; Pirate Defense
              </h2>
              <p className="text-xs text-slate-400">
                Hire automated security forces to protect your cargo lanes and planets from space pirate raids
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenGlossary}
              className="text-xs text-cyan-300 underline-offset-2 hover:text-cyan-200 hover:underline"
            >
              Risk &amp; Insurance Economics
            </button>
            <div className="text-right font-mono text-xs tabular-nums">
              <div className="text-slate-400">Cash Balance</div>
              <div className="text-sm font-semibold text-amber-300">{formatCredits(credits)} CR</div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close defense panel"
              className="rounded border border-white/15 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-white/10 bg-[#091122] px-4 py-2.5 text-xs sm:grid-cols-5 sm:px-6">
          <div>
            <div className="text-slate-400">Total Force Power</div>
            <div className="font-mono text-sm font-semibold text-white tabular-nums">
              {totals.totalPower.toLocaleString()} PWR
            </div>
          </div>
          <div>
            <div className="text-slate-400">Cargo Escorts</div>
            <div className="font-mono text-sm font-semibold text-cyan-300 tabular-nums">
              {totals.cargoPower.toLocaleString()} PWR
            </div>
          </div>
          <div>
            <div className="text-slate-400">Planet Garrisons</div>
            <div className="font-mono text-sm font-semibold text-emerald-300 tabular-nums">
              {totals.planetPower.toLocaleString()} PWR
            </div>
          </div>
          <div>
            <div className="text-slate-400">Mercenary Payroll</div>
            <div className="font-mono text-sm font-semibold text-rose-300 tabular-nums">
              -{formatCredits(totals.upkeepPerMin)} CR/min
            </div>
          </div>
          <div>
            <div className="text-slate-400">Raid Record</div>
            <div className="font-mono text-sm font-semibold text-amber-300 tabular-nums">
              {mercenaries.raidsRepelled}W / {mercenaries.raidsSuffered}L
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {/* Deployment Split Slider */}
          <div className="rounded-lg border border-white/10 bg-[#0b1325] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-white">Automated Defense Allocation</div>
                <div className="text-slate-400">
                  Sector {currentSystemName} Threat Level {currentSystemDanger}/5 · Split forces between Cargo Escort &amp; Planetary Garrisons
                </div>
              </div>
              <div className="font-mono tabular-nums">
                <span className="text-cyan-300">Cargo {mercenaries.cargoAllocationPct}%</span>
                <span className="mx-2 text-slate-600">|</span>
                <span className="text-emerald-300">
                  Planets {100 - mercenaries.cargoAllocationPct}%
                </span>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={mercenaries.cargoAllocationPct}
              onChange={(e) => onSetCargoAllocation(Number(e.target.value))}
              className="mt-3 w-full accent-cyan-400"
            />
          </div>

          {/* Mercenary Recruitment Roster */}
          <div>
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Recruit Mercenary Divisions
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              {unitSpecs.map((unit) => {
                const owned = mercenaries.units[unit.id] || 0;
                return (
                  <div
                    key={unit.id}
                    className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#0b1325] p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] uppercase tracking-wider text-cyan-400">
                            {unit.role} · +{unit.defensePower.toLocaleString()} PWR
                          </div>
                          <h4 className="text-sm font-semibold text-white">{unit.name}</h4>
                        </div>
                        <div className="text-right font-mono text-xs tabular-nums">
                          <div className="text-slate-400">Active</div>
                          <div className="text-sm font-semibold text-white">{owned}</div>
                        </div>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-400">{unit.description}</p>
                      <div className="mt-2.5 flex flex-wrap gap-x-4 font-mono text-xs tabular-nums">
                        <span className="text-amber-300">
                          Hire: {formatCredits(unit.hireCost)} CR
                        </span>
                        <span className="text-rose-300">
                          Payroll: -{formatCredits(unit.upkeepPerMin)} CR/min
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                      <button
                        onClick={() => onDismissUnit(unit.id)}
                        disabled={owned <= 0}
                        className="rounded border border-white/15 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-40"
                      >
                        Dismiss 1
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onHireUnit(unit.id, 1)}
                          disabled={credits < unit.hireCost}
                          className="rounded bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-500"
                        >
                          Hire 1
                        </button>
                        <button
                          onClick={() => onHireUnit(unit.id, 5)}
                          disabled={credits < unit.hireCost * 5}
                          className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500"
                        >
                          Hire 5
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Automated Pirate Raid Event Log */}
          <div>
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Swords className="h-3.5 w-3.5 text-amber-400" />
              Automated Space Pirate Raid Log
            </h3>
            {mercenaries.raidLog.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/15 p-5 text-center text-xs text-slate-400">
                No pirate raids logged yet. Raiders ignore new 0-CR pilots and begin targeting trade lanes once your exposed wealth exceeds 8,000 CR.
              </div>
            ) : (
              <div className="space-y-2">
                {mercenaries.raidLog.map((ev) => {
                  const Icon = ev.outcome === 'repelled' ? ShieldCheck : ShieldAlert;
                  const tone =
                    ev.outcome === 'repelled'
                      ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-300'
                      : ev.outcome === 'mitigated'
                        ? 'border-amber-500/30 bg-amber-950/20 text-amber-300'
                        : 'border-rose-500/35 bg-rose-950/25 text-rose-300';
                  return (
                    <div
                      key={ev.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${tone}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0" />
                        <div>
                          <div className="font-semibold text-white">{ev.summary}</div>
                          <div className="font-mono text-[11px] opacity-80 tabular-nums">
                            {ev.targetType.toUpperCase()} · Defense {ev.defenseStrength} vs Pirates{' '}
                            {ev.pirateStrength}
                          </div>
                        </div>
                      </div>
                      <div className="font-mono font-semibold tabular-nums">
                        {ev.creditImpact >= 0 ? '+' : ''}
                        {formatCredits(ev.creditImpact)} CR
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
