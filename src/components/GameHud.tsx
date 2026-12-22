import React from 'react';
import {
  Pause,
  Volume2,
  VolumeX,
  ArrowUp,
  Hand,
  Zap,
  LogOut,
} from 'lucide-react';
import { FeedbackEvent, HudSnapshot } from '../game/types';
import { VirtualJoystick } from './VirtualJoystick';

interface GameHudProps {
  hud: HudSnapshot;
  feedbacks: FeedbackEvent[];
  soundEnabled: boolean;
  onToggleSound: () => void;
  onPause: () => void;
  onExit: () => void;
  onJoystickChange: (x: number, y: number) => void;
  onRunChange: (running: boolean) => void;
  onSlap: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  feedbacks,
  soundEnabled,
  onToggleSound,
  onPause,
  onExit,
  onJoystickChange,
  onRunChange,
  onSlap,
}) => {
  const canSlap = hud.nearbyTarget !== null;
  const isDangerTarget = hud.nearbyTarget?.labelType === 'DO_NOT_SLAP_ME';
  const progressPct = Math.min(100, (hud.successfulSlaps / Math.max(1, hud.targetGoal)) * 100);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top HUD Row */}
      <div className="flex flex-wrap items-start justify-between gap-1.5 sm:gap-4">
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Level, City & Target Progress */}
        <div className="pointer-events-auto bg-slate-950/85 border border-white/15 rounded-xl px-3.5 py-2.5 shadow-xl min-w-[175px] sm:min-w-[230px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-display text-sm sm:text-base font-bold text-amber-400 tracking-wide">
              LEVEL {hud.level}
            </span>
            <span className="text-xs text-slate-300 truncate max-w-[130px]">
              {hud.cityName}
            </span>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-200 font-mono-num">
            <span>
              Targets: <strong className="text-emerald-400">{hud.successfulSlaps}</strong> / {hud.targetGoal}
            </span>
            <span className="text-slate-400">
              Left: <strong className="text-white">{hud.remainingTargets}</strong>
            </span>
          </div>

          <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Top-Center: Target Compass */}
        {hud.nearestTargetDist !== null && hud.nearestTargetAngle !== null && (
          <div className="hidden sm:flex items-center gap-2.5 bg-slate-950/85 border border-white/15 rounded-xl px-3.5 py-2 shadow-xl">
            <div
              className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-400/60 flex items-center justify-center transition-transform duration-100"
              style={{ transform: `rotate(${hud.nearestTargetAngle}rad)` }}
              title="Direction to nearest SLAP ME target"
            >
              <ArrowUp className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-xs leading-tight">
              <div className="text-slate-400">Nearest Target</div>
              <div className="font-mono-num font-bold text-white">
                {Math.round(hud.nearestTargetDist)}m
              </div>
            </div>
          </div>
        )}

        {/* Top-Right: Coins, Slap Stats, Audio & Pause */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="bg-slate-950/85 border border-white/15 rounded-xl px-3.5 py-2 shadow-xl flex items-center gap-4">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Coins</div>
              <div className="font-display text-base sm:text-lg font-bold text-amber-400 font-mono-num">
                {hud.coins.toLocaleString()}
              </div>
            </div>
            <div className="hidden md:block h-7 w-px bg-white/10" />
            <div className="hidden md:flex items-center gap-3 text-xs font-mono-num">
              <div>
                <div className="text-[10px] text-slate-400">Good</div>
                <div className="font-bold text-emerald-400">{hud.successfulSlaps}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Wrong</div>
                <div className="font-bold text-rose-400">{hud.wrongSlaps}</div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
            className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-slate-950/85 border border-white/15 text-slate-100 hover:bg-slate-900 active:scale-95 flex items-center justify-center transition-all cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" /> : <VolumeX className="w-5 h-5 text-slate-400" />}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-slate-950/85 border border-white/15 text-slate-100 hover:bg-slate-900 active:scale-95 flex items-center justify-center transition-all cursor-pointer"
          >
            <Pause className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
                  <button
          type="button"
          onClick={onExit}
          aria-label="Exit game"
          className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-rose-950/90 border border-rose-400/40 flex items-center justify-center text-rose-200 hover:bg-rose-900 active:scale-95 transition"
        >
          <LogOut className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
        </div>
      </div>

      {/* Floating Feedback Toasts (upper-center, never blocking player avatar) */}
      <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 z-30">
        {feedbacks.map((fb) => (
          <div
            key={fb.id}
            className={`animate-float-feedback px-4 py-2 rounded-xl border shadow-2xl text-center whitespace-nowrap ${
              fb.type === 'reward'
                ? 'bg-emerald-950/95 border-emerald-400 text-emerald-200'
                : fb.type === 'penalty'
                  ? 'bg-rose-950/95 border-rose-400 text-rose-200'
                  : 'bg-slate-950/95 border-white/20 text-white'
            }`}
          >
            <div className="font-display text-base font-extrabold tracking-wide">{fb.title}</div>
            <div className="text-xs opacity-90">{fb.subtitle}</div>
          </div>
        ))}
      </div>

      {/* Bottom Controls Row: Joystick (Left), Hint (Center), Run + Slap (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Left: Virtual Joystick */}
        <div className="pointer-events-auto">
          <VirtualJoystick onChange={onJoystickChange} />
        </div>

        {/* Bottom-Center: Compact Control Hint & Mobile Compass */}
        <div className="flex flex-col items-center gap-1.5 mb-1">
          {hud.nearestTargetDist !== null && hud.nearestTargetAngle !== null && (
            <div className="sm:hidden flex items-center gap-1.5 bg-slate-950/85 border border-white/15 rounded-lg px-2.5 py-1 text-xs">
              <ArrowUp
                className="w-3.5 h-3.5 text-emerald-400"
                style={{ transform: `rotate(${hud.nearestTargetAngle}rad)` }}
              />
              <span className="font-mono-num text-white font-semibold">
                {Math.round(hud.nearestTargetDist)}m
              </span>
            </div>
          )}

          <div className="hidden lg:flex items-center gap-3 bg-slate-950/80 border border-white/10 rounded-lg px-3.5 py-1.5 text-xs text-slate-300">
            <span>WASD / Arrows: Move</span>
            <span aria-hidden="true">·</span>
            <span>Shift: Run</span>
            <span aria-hidden="true">·</span>
            <span>Drag: Rotate Camera</span>
            <span aria-hidden="true">·</span>
            <span>Space / E: Slap</span>
          </div>
        </div>

        {/* Right: Run & Slap Action Buttons */}
        <div className="pointer-events-auto flex items-end gap-3">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onRunChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onRunChange(false);
            }}
            onPointerLeave={() => onRunChange(false)}
            onPointerCancel={() => onRunChange(false)}
            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 font-display text-xs font-bold flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer touch-none ${
              hud.isRunning
                ? 'bg-amber-500 border-white text-slate-950 scale-95'
                : 'bg-slate-950/80 border-white/25 text-slate-100 hover:bg-slate-900'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>RUN</span>
          </button>

          <button
            type="button"
            disabled={!canSlap}
            onPointerDown={(e) => {
              e.stopPropagation();
              onSlap();
            }}
            className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 font-display text-sm sm:text-base font-extrabold flex flex-col items-center justify-center gap-1 shadow-2xl transition-all touch-none ${
              !canSlap
                ? 'bg-slate-900/75 border-white/15 text-slate-500 cursor-not-allowed'
                : isDangerTarget
                  ? 'bg-rose-600 border-rose-200 text-white hover:bg-rose-500 active:scale-90 cursor-pointer'
                  : 'bg-emerald-500 border-white text-slate-950 hover:bg-emerald-400 active:scale-90 cursor-pointer'
            }`}
          >
            <Hand className="w-6 h-6 sm:w-7 sm:h-7" />
            <span>SLAP</span>
          </button>
        </div>
      </div>
    </div>
  );
};
