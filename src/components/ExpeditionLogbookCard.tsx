import React, { useState } from 'react';
import {
  BookMarked,
  Check,
  Compass,
  Copy,
  Fuel,
  RefreshCw,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import type { ExpeditionLogbook } from '../types/game';
import { buildShareableSeedUrl, computeFuelEfficiencyPct, sanitizeSeedCode } from '../game/expedition';
import { formatCredits } from '../game/crafting';

interface ExpeditionLogbookCardProps {
  logbook: ExpeditionLogbook;
  currentSystemName: string;
  currentFuel: number;
  refuelCost: number;
  onBuyFuel: () => void;
  onCopySeed: (shareUrl: string) => void;
  onRetrySameSeed: () => void;
  onRollNewSeed: () => void;
  onLoadSeed: (seed: string) => void;
  onClose: () => void;
}

export const ExpeditionLogbookCard: React.FC<ExpeditionLogbookCardProps> = ({
  logbook,
  currentSystemName,
  currentFuel,
  refuelCost,
  onBuyFuel,
  onCopySeed,
  onRetrySameSeed,
  onRollNewSeed,
  onLoadSeed,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [seedInput, setSeedInput] = useState('');

  const fuelEfficiency = computeFuelEfficiencyPct(logbook);
  const shareUrl = buildShareableSeedUrl(logbook.seed);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // ignore
      }
      document.body.removeChild(ta);
    }
    setCopied(true);
    onCopySeed(shareUrl);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const handleLoadSubmittedSeed = (e: React.FormEvent) => {
    e.preventDefault();
    if (!seedInput.trim()) return;
    const clean = sanitizeSeedCode(seedInput);
    setSeedInput('');
    onLoadSeed(clean);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 bg-[#03060e]/75">
      <div className="w-full max-w-md rounded-xl bg-[#070d1b] border border-slate-700/90 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b bg-slate-900/70 border-slate-800">
          <div className="flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-cyan-400" />
            <div>
              <h2 className="font-display text-sm font-bold tracking-wider text-white uppercase">
                Seed Logbook
              </h2>
              <p className="text-[11px] font-mono-tabular text-slate-400">
                {currentSystemName} · Fuel {Math.round(currentFuel)}%
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close Logbook"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          {/* Seed Code + Single Copy Seed Action */}
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-slate-900/90 border border-slate-800">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">World Seed</div>
              <div className="font-mono-tabular text-sm font-bold text-cyan-300 truncate">
                {logbook.seed}
              </div>
              <div className="text-[10px] font-mono-tabular text-slate-500 truncate">
                ?seed={logbook.seed}
              </div>
            </div>
            <button
              onClick={() => void handleCopy()}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                copied
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Seed'}
            </button>
          </div>

          {/* Core Expedition Stats Grid */}
          <div className="grid grid-cols-3 gap-2">
            <div className="px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800/90">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Sectors</div>
              <div className="font-mono-tabular text-sm font-bold text-white">
                {logbook.sectorsCleared.length}
                <span className="text-[11px] font-normal text-slate-400">
                  {' '}
                  / {Math.max(1, logbook.sectorsVisited.length)}
                </span>
              </div>
            </div>
            <div className="px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800/90">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Beacons</div>
              <div className="font-mono-tabular text-sm font-bold text-cyan-300">
                {logbook.beaconsResolved}
              </div>
            </div>
            <div className="px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800/90">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Distance</div>
              <div className="font-mono-tabular text-sm font-bold text-white">
                {logbook.distanceKm.toFixed(1)} <span className="text-[10px] text-slate-400">km</span>
              </div>
            </div>
            <div className="px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800/90">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Fuel Eff.</div>
              <div className="font-mono-tabular text-sm font-bold text-emerald-400">
                {fuelEfficiency}%
              </div>
            </div>
            <div className="px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800/90">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Shards</div>
              <div className="font-mono-tabular text-sm font-bold text-amber-400">
                {logbook.dataShards}
              </div>
            </div>
            <div className="px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800/90">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Score</div>
              <div className="font-mono-tabular text-sm font-bold text-white">
                {logbook.discoveryScore.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Named Landmarks Discovered */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              <Compass className="w-3.5 h-3.5 text-amber-400" />
              Named Landmarks Discovered
            </div>
            {logbook.landmarksDiscovered.length === 0 ? (
              <p className="text-xs text-slate-400 px-2.5 py-2 rounded-lg bg-slate-900/50 border border-slate-800/80">
                Press <span className="text-cyan-300 font-mono-tabular">X</span> in space to scan for nearby anomaly beacons and chart landmarks.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {logbook.landmarksDiscovered.slice(0, 6).map((lm) => (
                  <span
                    key={lm}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700/80 text-[11px] font-mono-tabular text-slate-200"
                  >
                    {lm}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Collected 1-Sentence Captain's Log Entries */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              Captain&apos;s Log ({logbook.captainsLogs.length})
            </div>
            {logbook.captainsLogs.length === 0 ? (
              <p className="text-xs text-slate-400 px-2.5 py-2 rounded-lg bg-slate-900/50 border border-slate-800/80">
                Resolve anomaly beacons at close range to record expedition log entries.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {logbook.captainsLogs.slice(0, 8).map((entry) => (
                  <div
                    key={entry.id}
                    className="px-2.5 py-2 rounded-lg bg-slate-900/75 border border-slate-800 text-xs text-slate-200 leading-relaxed"
                  >
                    <div className="text-[10px] font-mono-tabular text-cyan-400 mb-0.5">
                      {entry.sectorName} · {entry.beaconName}
                    </div>
                    <p>{entry.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Enter a Shared Seed Code */}
          <form onSubmit={handleLoadSubmittedSeed} className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              placeholder="Enter seed code (e.g. VEGA-2048)"
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono-tabular text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={!seedInput.trim()}
              className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
            >
              Load Seed
            </button>
          </form>
        </div>

        {/* Footer Actions: Buy Fuel / Optional Seed Switch */}
        <div className="px-4 py-3 bg-slate-900/80 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          {currentFuel < 98 ? (
            <button
              onClick={onBuyFuel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors cursor-pointer"
            >
              <Fuel className="w-3.5 h-3.5" />
              Buy Full Tank ({formatCredits(refuelCost)} CR)
            </button>
          ) : (
            <span className="text-[11px] font-mono-tabular text-emerald-400">Tanks Full (100%)</span>
          )}

          <div className="flex items-center gap-1.5">
            <button
              onClick={onRetrySameSeed}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 text-xs hover:bg-slate-700 transition-colors cursor-pointer"
              title="Re-enter this seed cleanly"
            >
              <RefreshCw className="w-3 h-3" />
              Reload Seed
            </button>
            <button
              onClick={onRollNewSeed}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 text-xs hover:bg-slate-700 transition-colors cursor-pointer"
              title="Generate a new galaxy seed"
            >
              <Shuffle className="w-3 h-3 text-cyan-400" />
              New Seed
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
