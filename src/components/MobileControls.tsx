import React, { useRef, useState } from 'react';
import { Compass, Flame, Pickaxe, Radar, Rocket } from 'lucide-react';
import type { TouchInputState } from '../game/SpaceEngine';

interface MobileControlsProps {
  surfaceMode: boolean;
  canLand: boolean;
  canDock: boolean;
  onTouchChange: (partial: Partial<TouchInputState>) => void;
  onInteract: () => void;
  onScan: () => void;
  onExitSurface: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  surfaceMode,
  canLand,
  canDock,
  onTouchChange,
  onInteract,
  onScan,
  onExitSurface,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [thrustActive, setThrustActive] = useState(false);
  const [boostActive, setBoostActive] = useState(false);
  const [mineActive, setMineActive] = useState(false);

  const MAX_RADIUS = 38;

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_RADIUS, dist);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0 ? Math.sin(angle) * clamped : 0;
    setKnob({ x: kx, y: ky });
    onTouchChange({
      steerX: Number((kx / MAX_RADIUS).toFixed(2)),
      steerY: Number((ky / MAX_RADIUS).toFixed(2)),
    });
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onTouchChange({ steerX: 0, steerY: 0 });
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-36 sm:bottom-28 z-10 flex items-end justify-between px-4 sm:px-6 select-none">
      {/* Left Virtual Steering Thumbstick */}
      <div
        ref={padRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          pointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative w-28 h-28 rounded-full bg-[#070d1b]/65 border border-cyan-500/35 flex items-center justify-center touch-none"
        aria-label="Flight steering joystick"
      >
        <div
          className="w-11 h-11 rounded-full bg-cyan-400/35 border border-cyan-300/70"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
        <span className="pointer-events-none absolute -top-5 text-[10px] font-mono-tabular tracking-wider uppercase text-slate-400">
          {surfaceMode ? 'Drive' : 'Steer'}
        </span>
      </div>

      {/* Right Touch Action Cluster */}
      <div className="pointer-events-auto flex flex-col items-end gap-2.5 touch-none">
        {!surfaceMode && (
          <div className="flex items-center gap-2">
            <button
              onClick={onScan}
              className="flex items-center gap-1 px-3 py-2 rounded-full bg-cyan-500 text-slate-950 text-xs font-semibold active:scale-95"
            >
              <Radar className="w-4 h-4" />
              Scan
            </button>
            {(canLand || canDock) && (
              <button
                onClick={onInteract}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-500 text-slate-950 text-xs font-semibold active:scale-95 transition-transform"
              >
                <Compass className="w-4 h-4" />
                {canDock ? 'Dock' : 'Land'}
              </button>
            )}
          </div>
        )}

        {surfaceMode && (
          <div className="flex items-center gap-2">
            <button
              onClick={onScan}
              className="flex items-center gap-1 px-3 py-2 rounded-full bg-cyan-500 text-slate-950 text-xs font-semibold active:scale-95"
            >
              <Radar className="w-4 h-4" />
              Scan
            </button>
            <button
              onClick={onExitSurface}
              className="flex items-center gap-1 px-3 py-2 rounded-full bg-amber-500 text-slate-950 text-xs font-semibold active:scale-95"
            >
              <Rocket className="w-4 h-4" />
              Orbit
            </button>
          </div>
        )}

        <div className="flex items-center gap-2.5">
          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              setMineActive(true);
              onTouchChange({ fire: true });
            }}
            onPointerUp={() => {
              setMineActive(false);
              onTouchChange({ fire: false });
            }}
            onPointerLeave={() => {
              setMineActive(false);
              onTouchChange({ fire: false });
            }}
            onPointerCancel={() => {
              setMineActive(false);
              onTouchChange({ fire: false });
            }}
            className={`w-14 h-14 rounded-full border flex flex-col items-center justify-center text-[10px] font-semibold transition-colors ${
              mineActive
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-[#070d1b]/75 text-amber-300 border-amber-500/40'
            }`}
          >
            <Pickaxe className="w-4 h-4" />
            <span>Mine</span>
          </button>

          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              setBoostActive(true);
              onTouchChange({ boost: true, thrust: 1 });
            }}
            onPointerUp={() => {
              setBoostActive(false);
              onTouchChange({ boost: false, thrust: thrustActive ? 1 : 0 });
            }}
            onPointerLeave={() => {
              setBoostActive(false);
              onTouchChange({ boost: false, thrust: thrustActive ? 1 : 0 });
            }}
            onPointerCancel={() => {
              setBoostActive(false);
              onTouchChange({ boost: false, thrust: thrustActive ? 1 : 0 });
            }}
            className={`w-14 h-14 rounded-full border flex flex-col items-center justify-center text-[10px] font-semibold transition-colors ${
              boostActive
                ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                : 'bg-[#070d1b]/75 text-cyan-300 border-cyan-500/40'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>Boost</span>
          </button>

          {!surfaceMode && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                setThrustActive(true);
                onTouchChange({ thrust: 1 });
              }}
              onPointerUp={() => {
                setThrustActive(false);
                onTouchChange({ thrust: boostActive ? 1 : 0 });
              }}
              onPointerLeave={() => {
                setThrustActive(false);
                onTouchChange({ thrust: boostActive ? 1 : 0 });
              }}
              onPointerCancel={() => {
                setThrustActive(false);
                onTouchChange({ thrust: boostActive ? 1 : 0 });
              }}
              className={`w-16 h-16 rounded-full border flex flex-col items-center justify-center text-[11px] font-semibold transition-colors ${
                thrustActive
                  ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                  : 'bg-[#070d1b]/80 text-emerald-300 border-emerald-500/45'
              }`}
            >
              <Rocket className="w-5 h-5" />
              <span>Thrust</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
