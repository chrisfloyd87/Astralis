import React, { useEffect, useMemo, useState } from 'react';
import { Coins, Compass, Package, RefreshCw, Shield, TrendingUp, Wrench, X } from 'lucide-react';
import type { CloudPilotSummary, PilotProfile, StockListing } from '../types/game';
import { ADMIN_STARTING_CREDITS, adminUpdatePilotCredits, listAllCloudPilots } from '../firebase';
import { ADMIN_TAX_SHARE, formatCredits } from '../game/crafting';
import { AdminAssetForge, type CreateCustomAssetPayload } from './AdminAssetForge';

interface AdminPanelModalProps {
  adminEmail: string;
  currentUid: string;
  profile: PilotProfile;
  reinvestBonus: number;
  stocks: StockListing[];
  onSetCredits: (credits: number) => void;
  onClaimTaxPool: () => void;
  onReinvestTaxPool: (extraAmount?: number) => void;
  onGrantAllResources: (amount: number) => void;
  onMaxOutShip: () => void;
  onUnlockGalaxy: () => void;
  onCreateCustomAsset: (payload: CreateCustomAssetPayload) => Promise<string | null> | string | null;
  onDeleteCustomAsset: (assetId: string, ticker: string) => void;
  onTriggerCatalyst: (ticker: string, pctDelta: number) => void;
  onClose: () => void;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  adminEmail,
  currentUid,
  profile,
  reinvestBonus,
  stocks,
  onSetCredits,
  onClaimTaxPool,
  onReinvestTaxPool,
  onGrantAllResources,
  onMaxOutShip,
  onUnlockGalaxy,
  onCreateCustomAsset,
  onDeleteCustomAsset,
  onTriggerCatalyst,
  onClose,
}) => {
  const [customCredits, setCustomCredits] = useState(String(ADMIN_STARTING_CREDITS));
  const [pilots, setPilots] = useState<CloudPilotSummary[]>([]);
  const [loadingPilots, setLoadingPilots] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadPilots = async () => {
    setLoadingPilots(true);
    try {
      const list = await listAllCloudPilots();
      setPilots(list);
    } catch {
      setStatusMsg('Could not load cloud pilot registry.');
    } finally {
      setLoadingPilots(false);
    }
  };

  useEffect(() => {
    void loadPilots();
  }, []);

  const networkTaxesCollected = useMemo(() => {
    const othersSum = pilots
      .filter((p) => p.uid !== currentUid)
      .reduce((sum, p) => sum + (p.taxesCollected || 0), 0);
    return (profile.taxesCollected || 0) + othersSum;
  }, [pilots, currentUid, profile.taxesCollected]);

  const adminPool = Math.max(0, Math.round(profile.adminTaxPool || 0));
  const reinvestedTotal = Math.max(0, Math.round(profile.reinvestedTotal || 0));
  const lifetimeShare = Math.round(networkTaxesCollected * ADMIN_TAX_SHARE);

  const handleBoostPilot = async (pilot: CloudPilotSummary, delta: number) => {
    const updated = Math.max(0, pilot.credits + delta);
    try {
      await adminUpdatePilotCredits(pilot.uid, updated);
      setPilots((prev) => prev.map((p) => (p.uid === pilot.uid ? { ...p, credits: updated } : p)));
      if (pilot.uid === currentUid) {
        onSetCredits(updated);
      }
      setStatusMsg(`Updated ${pilot.callsign} to ${formatCredits(updated)} CR`);
    } catch {
      setStatusMsg('Failed to update pilot credits.');
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040710]/85 p-2 sm:p-4 md:p-6">
      <div className="w-full max-w-4xl max-h-[92dvh] rounded-xl bg-[#090f1d] border border-amber-500/40 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <Shield className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white">Fleet Admin Console</h2>
              <div className="text-xs font-mono-tabular text-amber-300/90 truncate">
                Verified Administrator · {adminEmail}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close admin console"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
          {statusMsg && (
            <div className="px-4 py-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
              {statusMsg}
            </div>
          )}

          {/* 1% Admin Tax & Reinvestment Pool */}
          <section className="rounded-lg bg-[#0c1324] border border-emerald-500/35 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-display font-semibold text-white">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span>1% Galactic Tax Share &amp; Reinvestment Fund</span>
              </div>
              <span className="font-mono-tabular text-xs text-emerald-300 font-semibold">
                Global Yield Multiplier: {reinvestBonus.toFixed(2)}x
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400">Available 1% Pool</div>
                <div className="font-mono-tabular text-base font-semibold text-emerald-400 mt-0.5">
                  {formatCredits(adminPool)} CR
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400">Total Taxes Collected</div>
                <div className="font-mono-tabular text-base font-semibold text-white mt-0.5">
                  {formatCredits(networkTaxesCollected)} CR
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400">Lifetime 1% Share</div>
                <div className="font-mono-tabular text-base font-semibold text-amber-300 mt-0.5">
                  {formatCredits(lifetimeShare)} CR
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400">Total Reinvested</div>
                <div className="font-mono-tabular text-base font-semibold text-cyan-300 mt-0.5">
                  {formatCredits(reinvestedTotal)} CR
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onClaimTaxPool}
                disabled={adminPool <= 0}
                className="px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                Claim 1% Pool to Treasury
              </button>
              <button
                onClick={() => onReinvestTaxPool()}
                disabled={adminPool <= 0}
                className="px-3.5 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                Reinvest Pool into Galaxy
              </button>
              <button
                onClick={() => onReinvestTaxPool(1_000_000)}
                disabled={profile.credits < 1_000_000}
                className="px-3.5 py-2 rounded-lg bg-slate-800 border border-slate-700 text-cyan-200 text-xs font-medium hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                Reinvest 1M from Treasury
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Every station tax, planet tax, mining levy, and market sales tax contributes 1% to this pool. Reinvesting boosts tax yield across all stations and planets up to 3.00x.
            </p>
          </section>

          {/* Treasury Controls */}
          <section className="rounded-lg bg-[#0c1324] border border-slate-800 p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-display font-semibold text-white">
                <Coins className="w-4 h-4 text-amber-400" />
                <span>Admin Treasury</span>
              </div>
              <div className="font-mono-tabular text-sm font-semibold text-amber-400">
                {formatCredits(profile.credits)} CR
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => onSetCredits(profile.credits + 1_000_000)}
                className="px-3 py-2 rounded-lg bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors cursor-pointer"
              >
                +1M CR
              </button>
              <button
                onClick={() => onSetCredits(profile.credits + 50_000_000)}
                className="px-3 py-2 rounded-lg bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors cursor-pointer"
              >
                +50M CR
              </button>
              <button
                onClick={() => onSetCredits(ADMIN_STARTING_CREDITS)}
                className="px-3 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Reset to 10M CR
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Math.max(0, Math.round(Number(customCredits) || 0));
                  onSetCredits(parsed);
                }}
                className="flex items-center gap-1.5 sm:ml-auto"
              >
                <input
                  type="number"
                  min={0}
                  max={100000000000000}
                  value={customCredits}
                  onChange={(e) => setCustomCredits(e.target.value)}
                  className="w-36 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-medium text-amber-300 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Set Credits
                </button>
              </form>
            </div>
          </section>

          {/* Quick Fleet & Galaxy Overrides */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              onClick={() => onGrantAllResources(50)}
              className="flex items-center gap-2.5 p-4 rounded-lg bg-[#0c1324] border border-slate-800 hover:border-cyan-500/50 text-left transition-colors cursor-pointer"
            >
              <Package className="w-4 h-4 text-cyan-400 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-white">+50 All Materials</div>
                <div className="text-[11px] text-slate-400">Includes Gold, Silver &amp; Platinum</div>
              </div>
            </button>

            <button
              onClick={onMaxOutShip}
              className="flex items-center gap-2.5 p-4 rounded-lg bg-[#0c1324] border border-slate-800 hover:border-amber-500/50 text-left transition-colors cursor-pointer"
            >
              <Wrench className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-white">Max Ship Systems</div>
                <div className="text-[11px] text-slate-400">Tier 5 shields, cargo &amp; drive</div>
              </div>
            </button>

            <button
              onClick={onUnlockGalaxy}
              className="flex items-center gap-2.5 p-4 rounded-lg bg-[#0c1324] border border-slate-800 hover:border-emerald-500/50 text-left transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-white">Chart Full Galaxy</div>
                <div className="text-[11px] text-slate-400">Survey all 18 systems &amp; worlds</div>
              </div>
            </button>
          </section>

          {/* Admin Market Asset Forge (Coins, Stocks, ETFs & Catalysts) */}
          <AdminAssetForge
            listings={stocks}
            onCreateAsset={onCreateCustomAsset}
            onDeleteCustomAsset={onDeleteCustomAsset}
            onTriggerCatalyst={onTriggerCatalyst}
          />

          {/* Cloud Pilots Registry (Firestore Admin Access) */}
          <section className="rounded-lg bg-[#0c1324] border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Registered Cloud Pilots ({pilots.length})
              </h3>
              <button
                onClick={() => void loadPilots()}
                disabled={loadingPilots}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 text-xs text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${loadingPilots ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {pilots.length === 0 ? (
              <div className="text-xs text-slate-500 py-3">No cloud pilot profiles found yet.</div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {pilots.map((pilot) => (
                  <div key={pilot.uid} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{pilot.callsign}</span>
                        {pilot.role === 'admin' && (
                          <span className="font-mono-tabular text-[11px] text-amber-400 uppercase">Admin</span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-slate-400">
                        Seed {pilot.universeSeed} · Taxes {formatCredits(pilot.taxesCollected || 0)} CR
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-amber-300 font-medium">
                        {formatCredits(pilot.credits)} CR
                      </span>
                      <button
                        onClick={() => void handleBoostPilot(pilot, 1_000_000)}
                        className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        +1M CR
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
