import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Flame,
  Fuel,
  Radio,
  Radar,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { FlightTelemetry } from '../types/game';
import { formatCredits } from '../game/crafting';

interface FlightDiegeticHudProps {
  telemetry: FlightTelemetry;
  muted: boolean;
  hideFlightOverlays: boolean;
  fuelUnitPrice: number;
  buoyRefuelCost: number;
  remoteRefuelCost: number;
  onToggleMute: () => void;
  onDeepScan: () => void;
  onResolveBeacon: () => void;
  onBuyFuelAtBuoy: () => void;
  onBuyFuelRemote: () => void;
  onOpenLogbook: () => void;
}

export const FlightDiegeticHud: React.FC<FlightDiegeticHudProps> = ({
  telemetry,
  muted,
  hideFlightOverlays,
  buoyRefuelCost,
  remoteRefuelCost,
  onToggleMute,
  onDeepScan,
  onResolveBeacon,
  onBuyFuelAtBuoy,
  onBuyFuelRemote,
  onOpenLogbook,
}) => {
  const [pingFlash, setPingFlash] = useState(false);

  const pingTick = telemetry.nearestBeacon?.pingPulseTick || 0;
  useEffect(() => {
    if (pingTick === 0) return;
    setPingFlash(true);
    const t = window.setTimeout(() => setPingFlash(false), 180);
    return () => clearTimeout(t);
  }, [pingTick]);

  const beacon = telemetry.nearestBeacon;
  const alignmentBars = beacon ? Math.max(1, Math.min(5, Math.ceil(beacon.alignment * 5))) : 0;

  let bearingCue = '◆';
  if (beacon) {
    if (beacon.bearingDeg < -45) bearingCue = '◀◀';
    else if (beacon.bearingDeg < -10) bearingCue = '◀';
    else if (beacon.bearingDeg > 45) bearingCue = '▶▶';
    else if (beacon.bearingDeg > 10) bearingCue = '▶';
    else bearingCue = '◆';
  }

  let elevCue = '';
  if (beacon) {
    if (beacon.elevationDeg > 14) elevCue = '▲';
    else if (beacon.elevationDeg < -14) elevCue = '▼';
  }

  const showFuelPrompt = !telemetry.surfaceMode && telemetry.fuel < 30;

  return (
    <>
      {/* Minimal Corner Audio Mute Toggle + Compact Logbook Trigger (top-right below header) */}
      <div className="fixed top-14 sm:top-16 right-3 sm:right-4 z-30 flex items-center gap-1.5">
        <button
          onClick={onOpenLogbook}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#070d1b]/90 border border-slate-700/90 text-[11px] font-mono-tabular text-slate-200 hover:border-cyan-500/60 hover:text-white transition-colors cursor-pointer"
          title="Open Expedition Seed Logbook (J)"
        >
          <BookMarked className="w-3.5 h-3.5 text-cyan-400" />
          <span className="hidden sm:inline">Logbook</span>
        </button>
        <button
          onClick={onToggleMute}
          className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
            muted
              ? 'bg-rose-950/85 border-rose-500/50 text-rose-300 hover:bg-rose-900/80'
              : 'bg-[#070d1b]/90 border-slate-700/90 text-slate-200 hover:border-cyan-500/60 hover:text-white'
          }`}
          title={muted ? 'Unmute Audio' : 'Mute Audio'}
          aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
        </button>
      </div>

      {/* Minimal Diegetic Flight Telemetry Overlay (Space Mode Only, Non-Occluding) */}
      {!telemetry.surfaceMode && !hideFlightOverlays && (
        <>
          {/* Top-Center Directional Beacon Bearing Strip */}
          <div className="pointer-events-none fixed top-14 sm:top-16 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[92vw]">
            {beacon ? (
              <div
                className={`pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 px-3 py-1.5 rounded-lg bg-[#070d1b]/90 border text-[11px] font-mono-tabular transition-colors ${
                  beacon.canResolve
                    ? 'border-emerald-400/75 text-emerald-100'
                    : beacon.highYield
                      ? 'border-amber-500/55 text-amber-100'
                      : 'border-cyan-500/45 text-cyan-100'
                }`}
              >
                <span
                  className={`inline-flex items-center gap-1 font-semibold tracking-wide transition-opacity duration-150 ${
                    pingFlash ? 'opacity-100 text-white' : 'opacity-80'
                  }`}
                >
                  <Radio
                    className={`w-3.5 h-3.5 ${
                      beacon.canResolve
                        ? 'text-emerald-400'
                        : beacon.highYield
                          ? 'text-amber-400'
                          : 'text-cyan-400'
                    }`}
                  />
                  <span>{bearingCue}</span>
                  <span>
                    {beacon.bearingDeg > 0 ? `+${beacon.bearingDeg}°` : `${beacon.bearingDeg}°`}
                  </span>
                  {elevCue && <span className="text-slate-300">{elevCue}</span>}
                </span>

                <span className="text-slate-600" aria-hidden="true">|</span>

                <span className="text-slate-100 font-medium truncate max-w-[140px] sm:max-w-[200px]">
                  {beacon.name}
                </span>

                <span className="text-slate-300">{beacon.distance}m</span>

                {/* Signal Alignment Meter */}
                <div className="flex items-end gap-0.5 h-3" aria-label="Signal alignment">
                  {[1, 2, 3, 4, 5].map((bar) => (
                    <span
                      key={bar}
                      className={`w-1 rounded-[1px] transition-colors ${
                        bar <= alignmentBars
                          ? beacon.canResolve
                            ? 'bg-emerald-400'
                            : beacon.highYield
                              ? 'bg-amber-400'
                              : 'bg-cyan-400'
                          : 'bg-slate-700'
                      }`}
                      style={{ height: `${4 + bar * 2}px` }}
                    />
                  ))}
                </div>

                {beacon.highYield && (
                  <span className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
                    High-Yield
                  </span>
                )}

                {beacon.canResolve ? (
                  <button
                    onClick={onResolveBeacon}
                    className="px-2.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 transition-colors cursor-pointer"
                  >
                    Resolve (X / L)
                  </button>
                ) : (
                  <button
                    onClick={onDeepScan}
                    className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-cyan-200 hover:bg-slate-700 transition-colors cursor-pointer"
                    title="Emit Deep Scan pulse (X)"
                  >
                    Scan (X)
                  </button>
                )}
              </div>
            ) : (
              <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-1 rounded-lg bg-[#070d1b]/85 border border-slate-800 text-[11px] font-mono-tabular text-slate-300">
                <Radar className="w-3.5 h-3.5 text-cyan-400" />
                {telemetry.remainingSectorBeacons > 0 ? (
                  <>
                    <span>
                      {telemetry.remainingSectorBeacons}/{telemetry.totalSectorBeacons} signals in sector
                    </span>
                    <button
                      onClick={onDeepScan}
                      className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-cyan-200 hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      Deep Scan (X)
                    </button>
                  </>
                ) : (
                  <span className="text-emerald-300">
                    Sector anomalies cleared ({telemetry.totalSectorBeacons}/{telemetry.totalSectorBeacons})
                  </span>
                )}
              </div>
            )}

            {/* Quiet Hazard / Thermal / Buy Fuel Strip */}
            {(telemetry.inHazardZone || telemetry.overheated || showFuelPrompt) && (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono-tabular">
                {telemetry.inHazardZone && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-amber-950/90 border border-amber-500/45 text-amber-200">
                    <AlertTriangle className="w-3 h-3 text-amber-400" />
                    {telemetry.inHazardZone}
                  </span>
                )}
                {telemetry.overheated && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-rose-950/90 border border-rose-500/50 text-rose-200">
                    <Flame className="w-3 h-3 text-rose-400" />
                    Core Cooling
                  </span>
                )}
                {showFuelPrompt && (
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#0a1224]/95 border border-amber-500/50 text-amber-100">
                    <Fuel className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {telemetry.fuel <= 0.5
                        ? 'Reserve Thrusters (0%)'
                        : `Low Fuel ${Math.ceil(telemetry.fuel)}%`}
                    </span>
                    <button
                      onClick={onBuyFuelRemote}
                      className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 transition-colors cursor-pointer"
                    >
                      Buy Fuel ({formatCredits(remoteRefuelCost)} CR)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Close Refuel Buoy Prompt (discounted fuel purchase at buoy) */}
          {telemetry.canRefuelAtBuoy && telemetry.nearestBuoyName && telemetry.fuel < 99 && (
            <div className="fixed bottom-36 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#070d1b]/95 border border-amber-500/55 text-xs">
              <Fuel className="w-4 h-4 text-amber-400" />
              <span className="font-mono-tabular text-slate-100">{telemetry.nearestBuoyName}</span>
              <button
                onClick={onBuyFuelAtBuoy}
                className="px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Buy Full Tank ({formatCredits(buoyRefuelCost)} CR)
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
};
