import React from 'react';
import { Gamepad2, Keyboard, RotateCcw, Smartphone, Volume2, VolumeX, X } from 'lucide-react';

interface ControlsAudioModalProps {
  controllerConnected: boolean;
  controllerName: string;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  ecoGraphics: boolean;
  touchControlsMode: 'auto' | 'on' | 'off';
  onTouchControlsMode: (mode: 'auto' | 'on' | 'off') => void;
  onToggleEcoGraphics: () => void;
  onToggleMute: () => void;
  onMusicVolume: (v: number) => void;
  onSfxVolume: (v: number) => void;
  onOpenNewCharacter: () => void;
  onClose: () => void;
}

export const ControlsAudioModal: React.FC<ControlsAudioModalProps> = ({
  controllerConnected,
  controllerName,
  muted,
  musicVolume,
  sfxVolume,
  ecoGraphics,
  touchControlsMode,
  onTouchControlsMode,
  onToggleEcoGraphics,
  onToggleMute,
  onMusicVolume,
  onSfxVolume,
  onOpenNewCharacter,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040710]/85 p-2 sm:p-4 md:p-6">
      <div className="w-full max-w-3xl max-h-[92dvh] rounded-xl bg-[#090f1d] border border-slate-800 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800">
          <h2 className="font-display text-base sm:text-lg font-bold text-white">Controls, Mobile &amp; Audio</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close controls and audio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Mobile Touch Controls Selector */}
          <section className="rounded-lg bg-[#0c1324] border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-display font-semibold text-white">
                <Smartphone className="w-4 h-4 text-cyan-400" />
                <span>Mobile Touch Controls</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                On-screen virtual thumbstick, thrust, boost, mining beam, and landing/docking buttons. Auto enables on phones and tablets.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800 shrink-0">
              {(['auto', 'on', 'off'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => onTouchControlsMode(mode)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold uppercase transition-colors cursor-pointer ${
                    touchControlsMode === mode
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </section>

          {/* Cost & Power Efficiency Controls */}
          <section className="rounded-lg bg-[#0c1324] border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-display font-semibold text-white">Economic Sandbox &amp; Power Saver</div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Start from 0 CR in a 100B CR growing galaxy with automated pirate raid defense, live stocks, real estate, and home farming. Runs locally with zero paid AI API cost.
              </p>
            </div>
            <button
              onClick={onToggleEcoGraphics}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                ecoGraphics
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {ecoGraphics ? 'Eco GPU: ON (30 FPS)' : 'Eco GPU: OFF'}
            </button>
          </section>

          {/* Character & Save Reset */}
          <section className="rounded-lg bg-[#0c1324] border border-rose-500/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-display font-semibold text-white">
                New Character / Start Over
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Start fresh at 0 CR with a new pilot callsign, ship paint, and starter Living Pod on your Home Planet.
              </p>
            </div>
            <button
              onClick={onOpenNewCharacter}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-500/40 bg-rose-600/20 text-xs font-semibold text-rose-200 hover:bg-rose-600/35 whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New Character
            </button>
          </section>

          {/* Audio Mixer */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Orchestral Soundtrack &amp; Sound Design
              </h3>
              <button
                onClick={onToggleMute}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-400" />}
                {muted ? 'Unmute Audio' : 'Mute Audio'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg bg-[#0c1324] border border-slate-800 p-4">
              <label className="space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-300">
                  <span>Orchestral Score</span>
                  <span className="font-mono-tabular text-cyan-400">{Math.round(musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={musicVolume}
                  onChange={(e) => onMusicVolume(Number(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>

              <label className="space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-300">
                  <span>Thrusters &amp; Mining SFX</span>
                  <span className="font-mono-tabular text-amber-400">{Math.round(sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={sfxVolume}
                  onChange={(e) => onSfxVolume(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>
            </div>
          </section>

          {/* Controls Grid */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* PC Controller */}
            <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-display font-semibold text-white">
                  <Gamepad2 className="w-4 h-4 text-cyan-400" />
                  <span>GTA-Style Controller (Xbox / PlayStation)</span>
                </div>
              </div>
              <div className="text-xs font-mono-tabular text-slate-400">
                {controllerConnected ? `Detected: ${controllerName}` : 'Connect any USB or Bluetooth controller and press a button'}
              </div>
              <div className="divide-y divide-slate-800/70 text-xs">
                {[
                  ['Left Stick', 'Steer Ship / Drive & Steer on Planet'],
                  ['Right Stick', 'Roll / Camera Fine Aim'],
                  ['RT / R2', 'Accelerate / Main Thrust'],
                  ['LT / L2', 'Brake / Reverse Thrust'],
                  ['X / Square (or RB)', 'Shoot & Mine Asteroids / Harvest Nodes'],
                  ['Y / Triangle', 'Enter/Exit Orbit · Land on Planet / Dock'],
                  ['A / Cross (or L3)', 'Afterburner Boost / Surface Sprint'],
                  ['B / Circle', 'Handbrake / Flight Assist Toggle'],
                  ['LB / Start / D-Pad', 'Target / Galaxy Map / Power & Camera'],
                ].map(([btn, desc]) => (
                  <div key={btn} className="py-1.5 flex items-center justify-between gap-3">
                    <span className="font-mono-tabular text-cyan-300">{btn}</span>
                    <span className="text-slate-300 text-right">{desc}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Keyboard & Mouse */}
            <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-display font-semibold text-white">
                <Keyboard className="w-4 h-4 text-amber-400" />
                <span>Keyboard &amp; Mouse</span>
              </div>
              <div className="text-xs text-slate-400">Drag on viewport to steer smoothly with mouse or touch.</div>
              <div className="divide-y divide-slate-800/70 text-xs">
                {[
                  ['W / S', 'Main Thrust / Reverse'],
                  ['A / D / Arrows', 'Yaw & Pitch Steering'],
                  ['Q / E', 'Roll Left / Right'],
                  ['R / F', 'Vertical Thrusters Up / Down'],
                  ['Shift', 'Quantum Afterburner'],
                  ['Space / Right-Click', 'Mine Asteroids (Gold / Silver / Pt)'],
                  ['L', 'Land on Planet / Dock / Harvest'],
                  ['V / B / P', 'Camera / Flight Assist / Power Mode'],
                  ['M / H / C / N / U', 'Map / Hangar / Market / Stations / Co-Op'],
                ].map(([key, desc]) => (
                  <div key={key} className="py-1.5 flex items-center justify-between gap-3">
                    <span className="font-mono-tabular text-amber-300">{key}</span>
                    <span className="text-slate-300 text-right">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
