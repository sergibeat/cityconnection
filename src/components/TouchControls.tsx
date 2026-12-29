import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUp, Droplet } from 'lucide-react';

type TouchControlKey = 'left' | 'right' | 'up' | 'fire';

interface TouchControlsProps {
  oilCans: number;
  onControlChange: (control: 'left' | 'right' | 'up' | 'down' | 'fire', pressed: boolean) => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({ oilCans, onControlChange }) => {
  const [activeKeys, setActiveKeys] = useState<Record<TouchControlKey, boolean>>({
    left: false,
    right: false,
    up: false,
    fire: false,
  });

  const setKeyState = (control: TouchControlKey, pressed: boolean) => {
    setActiveKeys((prev) => (prev[control] === pressed ? prev : { ...prev, [control]: pressed }));
    onControlChange(control, pressed);
  };

  const bindControl = (control: TouchControlKey) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(10);
        } catch {
          // Ignore unsupported haptics
        }
      }
      setKeyState(control, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setKeyState(control, false);
    },
    onPointerCancel: () => {
      setKeyState(control, false);
    },
    onLostPointerCapture: () => {
      setKeyState(control, false);
    },
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
    },
  });

  return (
    <div
      className="mt-3 rounded-xl border border-slate-800 bg-[#111827]/95 p-3 sm:p-4 select-none touch-none"
      aria-label="Mobile arcade controls"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="flex items-center justify-between gap-3">
        {/* Left thumb: Steering Pad */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            {...bindControl('left')}
            aria-label="Turn left"
            className={`flex h-16 w-16 sm:h-[68px] sm:w-20 flex-col items-center justify-center gap-0.5 rounded-xl border text-slate-100 transition-transform duration-75 touch-none cursor-pointer ${
              activeKeys.left
                ? 'translate-y-0.5 scale-[0.97] border-amber-400/70 bg-slate-700 text-amber-300 shadow-none'
                : 'border-slate-700 bg-slate-800 shadow-[0_4px_0_#0F172A] hover:bg-slate-700/90'
            }`}
          >
            <ArrowLeft className="h-7 w-7" />
            <span className="font-mono-tabular text-[10px] text-slate-400">LEFT</span>
          </button>

          <button
            type="button"
            {...bindControl('right')}
            aria-label="Turn right"
            className={`flex h-16 w-16 sm:h-[68px] sm:w-20 flex-col items-center justify-center gap-0.5 rounded-xl border text-slate-100 transition-transform duration-75 touch-none cursor-pointer ${
              activeKeys.right
                ? 'translate-y-0.5 scale-[0.97] border-amber-400/70 bg-slate-700 text-amber-300 shadow-none'
                : 'border-slate-700 bg-slate-800 shadow-[0_4px_0_#0F172A] hover:bg-slate-700/90'
            }`}
          >
            <ArrowRight className="h-7 w-7" />
            <span className="font-mono-tabular text-[10px] text-slate-400">RIGHT</span>
          </button>
        </div>

        {/* Right thumb: Oil & Jump Arcade Action Buttons */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            {...bindControl('fire')}
            aria-label={`Throw oil can (${oilCans} left)`}
            className={`flex h-16 min-w-[74px] sm:h-[68px] sm:min-w-[88px] flex-col items-center justify-center gap-0.5 rounded-xl border px-3 transition-transform duration-75 touch-none whitespace-nowrap shrink-0 cursor-pointer ${
              oilCans === 0
                ? 'border-slate-800 bg-slate-900/70 text-slate-500 shadow-none'
                : activeKeys.fire
                  ? 'translate-y-0.5 scale-[0.97] border-amber-300 bg-amber-500/35 text-amber-200 shadow-none'
                  : 'border-amber-500/50 bg-amber-500/20 text-amber-300 shadow-[0_4px_0_#451A03] hover:bg-amber-500/25'
            }`}
          >
            <div className="flex items-center gap-1">
              <Droplet className="h-5 w-5 fill-current" />
              <span className="font-mono-tabular text-xs font-bold">{oilCans}</span>
            </div>
            <span className="font-mono-tabular text-[10px]">OIL</span>
          </button>

          <button
            type="button"
            {...bindControl('up')}
            aria-label="Jump"
            className={`flex h-16 min-w-[82px] sm:h-[68px] sm:min-w-[98px] flex-col items-center justify-center gap-0.5 rounded-xl px-4 text-white transition-transform duration-75 touch-none whitespace-nowrap shrink-0 cursor-pointer ${
              activeKeys.up
                ? 'translate-y-0.5 scale-[0.97] bg-red-500 shadow-none'
                : 'bg-red-600 shadow-[0_4px_0_#7F1D1D] hover:bg-red-500'
            }`}
          >
            <ArrowUp className="h-6 w-6" />
            <span className="font-mono-tabular text-[11px] font-bold">JUMP</span>
          </button>
        </div>
      </div>
    </div>
  );
};
