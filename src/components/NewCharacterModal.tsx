import React, { useState } from 'react';
import { AlertTriangle, Dices, RotateCcw, UserPlus, X } from 'lucide-react';
import { formatCredits } from '../game/crafting';
import { generateRandomUniverseSeed } from '../game/universe';

interface NewCharacterModalProps {
  currentCallsign: string;
  currentCredits: number;
  currentUniverseSeed: string;
  cloudSignedIn: boolean;
  isAdmin: boolean;
  isResetting: boolean;
  onConfirmNewCharacter: (options: {
    callsign: string;
    hullColor: string;
    accentColor: string;
    thrusterColor: string;
    universeSeed: string;
  }) => Promise<void> | void;
  onClose: () => void;
}

const CALLSIGN_PREFIXES = [
  'Nova',
  'Vanguard',
  'Drifter',
  'Solstice',
  'Meridian',
  'Horizon',
  'Orion',
  'Kestrel',
  'Aegis',
  'Atlas',
];

const SHIP_THEMES = [
  { name: 'Cobalt Sky', hull: '#38bdf8', accent: '#06b6d4', thruster: '#06b6d4' },
  { name: 'Emerald Frontier', hull: '#34d399', accent: '#10b981', thruster: '#2dd4bf' },
  { name: 'Solar Amber', hull: '#fbbf24', accent: '#f59e0b', thruster: '#fb923c' },
  { name: 'Crimson Corsair', hull: '#f43f5e', accent: '#e11d48', thruster: '#fb7185' },
  { name: 'Nebula Violet', hull: '#a78bfa', accent: '#8b5cf6', thruster: '#c084fc' },
  { name: 'Arctic Pearl', hull: '#e2e8f0', accent: '#94a3b8', thruster: '#38bdf8' },
];

function randomCallsign(): string {
  const prefix = CALLSIGN_PREFIXES[Math.floor(Math.random() * CALLSIGN_PREFIXES.length)];
  const num = String(Math.floor(10 + Math.random() * 89));
  return `${prefix}-${num}`;
}

export const NewCharacterModal: React.FC<NewCharacterModalProps> = ({
  currentCallsign,
  currentCredits,
  currentUniverseSeed,
  cloudSignedIn,
  isAdmin,
  isResetting,
  onConfirmNewCharacter,
  onClose,
}) => {
  const [callsign, setCallsign] = useState(() => randomCallsign());
  const [themeIndex, setThemeIndex] = useState(0);
  const [universeMode, setUniverseMode] = useState<'new' | 'keep'>('new');
  const [customSeed, setCustomSeed] = useState(() => generateRandomUniverseSeed());
  const [confirmedWipe, setConfirmedWipe] = useState(false);

  const selectedTheme = SHIP_THEMES[themeIndex] || SHIP_THEMES[0];
  const cleanCallsign = callsign.trim().slice(0, 24);
  const finalSeed =
    universeMode === 'keep'
      ? currentUniverseSeed
      : customSeed.trim().slice(0, 48) || generateRandomUniverseSeed();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanCallsign || !confirmedWipe || isResetting) return;
    void onConfirmNewCharacter({
      callsign: cleanCallsign,
      hullColor: selectedTheme.hull,
      accentColor: selectedTheme.accent,
      thrusterColor: selectedTheme.thruster,
      universeSeed: finalSeed,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#060b16] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <UserPlus className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="font-display text-base font-bold text-white sm:text-lg">
                New Character / Start Over
              </h2>
              <p className="text-xs text-slate-400">
                Begin a fresh 0 CR career on your Home Planet with a Starter Living Pod &amp; Yard
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isResetting}
            aria-label="Close new character dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {/* Current Character Notice */}
          <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3.5 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="space-y-1">
                <div className="font-semibold text-amber-200">
                  Replacing Current Pilot: {currentCallsign} ({formatCredits(currentCredits)} CR)
                </div>
                <p className="text-amber-200/80 leading-relaxed">
                  Starting over resets your cash to 0 CR, cargo, ship upgrades, stocks, real estate, stations, trade routes, AI loans, mercenaries, and bills
                  {cloudSignedIn ? ' on both this device and your cloud save.' : ' on this device.'}
                  {isAdmin && ' Your Admin Console access remains active.'}
                </p>
              </div>
            </div>
          </div>

          {/* Pilot Callsign */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              New Pilot Callsign
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={callsign}
                onChange={(e) => setCallsign(e.target.value.slice(0, 24))}
                maxLength={24}
                required
                placeholder="Enter callsign..."
                className="flex-1 rounded-lg border border-slate-700 bg-[#0b1325] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCallsign(randomCallsign())}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
                title="Generate random callsign"
              >
                <Dices className="h-3.5 w-3.5 text-cyan-400" />
                Random
              </button>
            </div>
          </div>

          {/* Starter Ship Paint */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-slate-300">
                Starter Ship Finish
              </span>
              <span className="text-slate-400">{selectedTheme.name}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {SHIP_THEMES.map((theme, idx) => (
                <button
                  key={theme.name}
                  type="button"
                  onClick={() => setThemeIndex(idx)}
                  className={`flex flex-col items-center gap-1.5 rounded-lg border p-2 text-[11px] transition cursor-pointer ${
                    themeIndex === idx
                      ? 'border-cyan-400 bg-cyan-500/10 text-white'
                      : 'border-slate-800 bg-[#0b1325] text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <span
                    className="h-5 w-5 rounded-full border border-white/25"
                    style={{ backgroundColor: theme.hull }}
                  />
                  <span className="truncate w-full text-center">{theme.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Universe Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Galaxy Economy Seed
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setUniverseMode('new')}
                className={`rounded-lg border p-3 text-left transition cursor-pointer ${
                  universeMode === 'new'
                    ? 'border-cyan-400 bg-cyan-500/10'
                    : 'border-slate-800 bg-[#0b1325] hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-semibold text-white">Fresh 100B CR Universe</div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Generate brand-new star systems, planets, and stock markets.
                </div>
              </button>
              <button
                type="button"
                onClick={() => setUniverseMode('keep')}
                className={`rounded-lg border p-3 text-left transition cursor-pointer ${
                  universeMode === 'keep'
                    ? 'border-cyan-400 bg-cyan-500/10'
                    : 'border-slate-800 bg-[#0b1325] hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-semibold text-white">Same Universe Seed</div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-400 truncate">
                  Restart in {currentUniverseSeed}
                </div>
              </button>
            </div>

            {universeMode === 'new' && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={customSeed}
                  onChange={(e) => setCustomSeed(e.target.value.toUpperCase().slice(0, 48))}
                  maxLength={48}
                  placeholder="Custom universe seed..."
                  className="flex-1 rounded-lg border border-slate-700 bg-[#0b1325] px-3 py-1.5 font-mono text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCustomSeed(generateRandomUniverseSeed())}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  New Seed
                </button>
              </div>
            )}
          </div>

          {/* Explicit Confirmation Checkbox */}
          <label className="flex items-start gap-2.5 rounded-lg border border-slate-800 bg-[#0b1325] p-3 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmedWipe}
              onChange={(e) => setConfirmedWipe(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-rose-500 cursor-pointer"
            />
            <span>
              I understand my current pilot progress will be permanently replaced with a new 0 CR character.
            </span>
          </label>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isResetting}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!cleanCallsign || !confirmedWipe || isResetting}
              className="flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isResetting ? 'Creating Character...' : 'Start New Character (0 CR)'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
