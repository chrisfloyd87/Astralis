import React from 'react';
import { Shield, Wrench, X, Zap } from 'lucide-react';
import type { ResourceId, ShipChassisId, ShipConfig, WeaponTypeId } from '../types/game';
import { getUpgradeCost, RESOURCES, SHIP_CHASSIS, WEAPONS } from '../game/crafting';

interface ShipHangarModalProps {
  ship: ShipConfig;
  credits: number;
  inventory: Record<ResourceId, number>;
  hull: number;
  maxHull: number;
  onUpdateShip: (next: ShipConfig, creditDelta: number, spentResources?: Partial<Record<ResourceId, number>>) => void;
  onRepairHull: () => void;
  onClose: () => void;
}

const HULL_SWATCHES = ['#38bdf8', '#e2e8f0', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#334155'];
const THRUSTER_SWATCHES = ['#06b6d4', '#f59e0b', '#34d399', '#a78bfa', '#fb7185', '#38bdf8'];

export const ShipHangarModal: React.FC<ShipHangarModalProps> = ({
  ship,
  credits,
  inventory,
  hull,
  maxHull,
  onUpdateShip,
  onRepairHull,
  onClose,
}) => {
  const canAffordIngredients = (ingredients: Partial<Record<ResourceId, number>>) =>
    Object.entries(ingredients).every(([res, qty]) => (inventory[res as ResourceId] || 0) >= (qty || 0));

  const upgradeTracks: Array<{
    key: 'weaponLevel' | 'shieldLevel' | 'engineLevel' | 'hullLevel' | 'cargoLevel';
    label: string;
    detail: string;
  }> = [
    { key: 'weaponLevel', label: 'Weapon Capacitors', detail: '+34% damage output per tier' },
    { key: 'shieldLevel', label: 'Deflector Matrix', detail: '+32% shield capacity & faster recharge' },
    { key: 'engineLevel', label: 'Ion Thrusters', detail: '+22% top cruise & boost velocity' },
    { key: 'hullLevel', label: 'Composite Armor', detail: '+28% structural hull integrity' },
    { key: 'cargoLevel', label: 'Cargo Expansion', detail: '+45% mineral & commodity storage' },
  ];

  const needsRepair = hull < maxHull;
  const repairCost = Math.max(50, Math.round((maxHull - hull) * 3));

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040710]/85 p-4 md:p-6">
      <div className="w-full max-w-5xl max-h-[88vh] rounded-xl bg-[#090f1d] border border-slate-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-lg font-bold text-white">Ship Hangar &amp; Refit</h2>
            <span className="text-xs font-mono-tabular text-amber-400">{credits.toLocaleString()} CR</span>
          </div>
          <div className="flex items-center gap-3">
            {needsRepair && (
              <button
                disabled={credits < repairCost}
                onClick={onRepairHull}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                Repair Hull ({repairCost} CR)
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close ship hangar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {/* Section 1: Hull Chassis Classes */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Starship Chassis</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(Object.keys(SHIP_CHASSIS) as ShipChassisId[]).map((cid) => {
                const spec = SHIP_CHASSIS[cid];
                const equipped = ship.chassis === cid;
                const affordable = credits >= spec.cost;
                return (
                  <div
                    key={cid}
                    className={`rounded-lg p-4 border flex flex-col justify-between gap-3 ${
                      equipped
                        ? 'bg-slate-900 border-cyan-500/70'
                        : 'bg-[#0c1324] border-slate-800'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-white">{spec.name}</span>
                        <span className="text-[11px] text-slate-400">{spec.role}</span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{spec.description}</p>
                      <div className="pt-2 grid grid-cols-2 gap-1 text-[11px] font-mono-tabular text-slate-300">
                        <span>Speed {spec.baseSpeed}</span>
                        <span>Hull {spec.baseHull}</span>
                        <span>Shield {spec.baseShield}</span>
                        <span>Cargo {spec.baseCargo}</span>
                      </div>
                    </div>

                    <button
                      disabled={equipped || !affordable}
                      onClick={() => onUpdateShip({ ...ship, chassis: cid }, -spec.cost)}
                      className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        equipped
                          ? 'bg-cyan-500/20 text-cyan-300 cursor-default'
                          : 'bg-slate-100 text-slate-950 hover:bg-white disabled:opacity-35'
                      }`}
                    >
                      {equipped ? 'Equipped' : spec.cost === 0 ? 'Select Chassis' : `Acquire (${spec.cost.toLocaleString()} CR)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 2: Weapons Systems */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Primary Armament</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(Object.keys(WEAPONS) as WeaponTypeId[]).map((wid) => {
                const w = WEAPONS[wid];
                const equipped = ship.weaponType === wid;
                const affordable = credits >= w.cost;
                return (
                  <div
                    key={wid}
                    className={`rounded-lg p-4 border flex flex-col justify-between gap-3 ${
                      equipped ? 'bg-slate-900 border-amber-500/70' : 'bg-[#0c1324] border-slate-800'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-white">{w.name}</span>
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: w.color }} />
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{w.description}</p>
                      <div className="pt-1 text-[11px] font-mono-tabular text-slate-300">
                        DMG {w.damage} · Velocity {w.projectileSpeed} m/s
                      </div>
                    </div>
                    <button
                      disabled={equipped || !affordable}
                      onClick={() => onUpdateShip({ ...ship, weaponType: wid }, -w.cost)}
                      className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        equipped
                          ? 'bg-amber-500/20 text-amber-300 cursor-default'
                          : 'bg-slate-800 text-slate-100 hover:bg-slate-700 disabled:opacity-35'
                      }`}
                    >
                      {equipped ? 'Installed' : w.cost === 0 ? 'Equip' : `Install (${w.cost.toLocaleString()} CR)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 3: Subsystem Engineering Upgrades */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Subsystem Upgrades (Tier 1 to Tier 5)
            </h3>
            <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0c1324]">
              {upgradeTracks.map((track) => {
                const level = ship[track.key];
                const maxed = level >= 5;
                const cost = getUpgradeCost(level);
                const canUpgrade = !maxed && credits >= cost.credits && canAffordIngredients(cost.ingredients);

                return (
                  <div
                    key={track.key}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-3">
                        <span className="font-display text-sm font-semibold text-white">{track.label}</span>
                        <span className="font-mono-tabular text-xs text-cyan-400">Tier {level} / 5</span>
                      </div>
                      <p className="text-xs text-slate-400">{track.detail}</p>
                      {!maxed && (
                        <div className="text-[11px] font-mono-tabular text-slate-400">
                          Requires: {cost.credits.toLocaleString()} CR ·{' '}
                          {Object.entries(cost.ingredients)
                            .map(([r, q]) => `${q}× ${RESOURCES[r as ResourceId].name} (${inventory[r as ResourceId] || 0})`)
                            .join(' · ')}
                        </div>
                      )}
                    </div>

                    <button
                      disabled={!canUpgrade}
                      onClick={() =>
                        onUpdateShip({ ...ship, [track.key]: level + 1 }, -cost.credits, cost.ingredients)
                      }
                      className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {maxed ? (
                        <>
                          <Shield className="w-3.5 h-3.5" />
                          Max Tier
                        </>
                      ) : (
                        <>
                          <Zap className="w-3.5 h-3.5" />
                          Upgrade to T{level + 1}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 4: Hull Livery & Thruster Plasma */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Hull Coat Finish</h3>
              <div className="flex flex-wrap items-center gap-2.5">
                {HULL_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => onUpdateShip({ ...ship, hullColor: hex }, 0)}
                    className={`w-9 h-9 rounded-lg border-2 transition-transform hover:scale-105 cursor-pointer ${
                      ship.hullColor === hex ? 'border-white' : 'border-slate-700'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select hull color ${hex}`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Thruster &amp; Shield Harmonics
              </h3>
              <div className="flex flex-wrap items-center gap-2.5">
                {THRUSTER_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => onUpdateShip({ ...ship, thrusterColor: hex, accentColor: hex }, 0)}
                    className={`w-9 h-9 rounded-lg border-2 transition-transform hover:scale-105 cursor-pointer ${
                      ship.thrusterColor === hex ? 'border-white' : 'border-slate-700'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select thruster color ${hex}`}
                  />
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
