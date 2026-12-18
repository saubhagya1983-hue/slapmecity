import React, { useState } from 'react';
import {
  Play,
  Globe,
  Layers,
  Settings as SettingsIcon,
  HelpCircle,
  ArrowLeft,
  Check,
  RotateCcw,
  Trophy,
  ArrowRight,
  Building2,
} from 'lucide-react';
import { CITIES, getCityById } from '../game/cities';
import { GameSaveData, GameSettings, ScreenMode } from '../game/types';

interface MenuScreensProps {
  mode: ScreenMode;
  saveData: GameSaveData;
  levelSummary: {
    level: number;
    successfulSlaps: number;
    wrongSlaps: number;
    coinsEarned: number;
  } | null;
  onNavigate: (mode: ScreenMode) => void;
  onPlayGame: () => void;
  onSelectCity: (cityId: string) => void;
  onSelectLevel: (level: number) => void;
  onUpdateSettings: (settings: GameSettings) => void;
  onResetProgress: () => void;
  onResumeGame: () => void;
  onRestartLevel: () => void;
  onNextLevel: () => void;
  onReturnToCity: () => void;
}

export const MenuScreens: React.FC<MenuScreensProps> = ({
  mode,
  saveData,
  levelSummary,
  onNavigate,
  onPlayGame,
  onSelectCity,
  onSelectLevel,
  onUpdateSettings,
  onResetProgress,
  onResumeGame,
  onRestartLevel,
  onNextLevel,
  onReturnToCity,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [customLevelInput, setCustomLevelInput] = useState(String(saveData.highestLevelUnlocked));
  const activeCity = getCityById(saveData.selectedCityId);

  if (mode === 'playing') return null;

  // Main Menu: Sleek left-anchored or centered floating panel over live 3D city showcase
  if (mode === 'menu') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-8 bg-slate-950/45">
        <div className="w-full max-w-xl bg-slate-950/92 border border-white/15 rounded-2xl p-6 sm:p-8 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 mb-3">
            <span>{activeCity.name}, {activeCity.country}</span>
            <span className="font-mono-num text-amber-400 font-semibold">
              {saveData.coins.toLocaleString()} Coins · Level {saveData.currentLevel}
            </span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white text-balance">
            SLAP ME
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-300">
            The Ultimate Open-World 3D City Challenge. Spot valid targets, avoid decoys, and conquer infinite levels across 20 global cities.
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onPlayGame}
              className="w-full py-3.5 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-display text-lg font-extrabold tracking-wide flex items-center justify-center gap-2.5 transition-all cursor-pointer whitespace-nowrap"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>PLAY GAME (LEVEL {saveData.currentLevel})</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('city_select')}
                className="py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-4 h-4 text-sky-400" />
                <span>SELECT CITY</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCustomLevelInput(String(saveData.currentLevel));
                  onNavigate('level_select');
                }}
                className="py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-4 h-4 text-emerald-400" />
                <span>LEVEL SELECT</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <SettingsIcon className="w-4 h-4 text-slate-300" />
                <span>SETTINGS</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('how_to_play')}
                className="py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <HelpCircle className="w-4 h-4 text-amber-400" />
                <span>HOW TO PLAY</span>
              </button>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 grid grid-cols-3 gap-3 text-center">
            <div>
              <div className="text-[11px] text-slate-400">Highest Level</div>
              <div className="font-mono-num text-base font-bold text-white">{saveData.highestLevelUnlocked}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Total Slaps</div>
              <div className="font-mono-num text-base font-bold text-emerald-400">{saveData.totalSuccessfulSlaps}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">City Active</div>
              <div className="text-sm font-semibold text-sky-300 truncate">{activeCity.name}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // City Select Modal (20 Cities)
  if (mode === 'city_select') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75">
        <div className="w-full max-w-5xl max-h-[90vh] bg-slate-950 border border-white/15 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Select City (20 Global Cities)</h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Switching cities preserves your level ({saveData.currentLevel}) and coins ({saveData.coins.toLocaleString()}).
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="py-2 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-sm font-semibold text-white flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          </div>

          <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {CITIES.map((city, idx) => {
              const selected = city.id === saveData.selectedCityId;
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => onSelectCity(city.id)}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    selected
                      ? 'bg-amber-400/15 border-amber-400 text-white'
                      : 'bg-slate-900/80 border-white/10 hover:border-white/30 text-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono-num text-slate-400">
                        {String(idx + 1).padStart(2, '0')} · {city.timeOfDay.toUpperCase()}
                      </span>
                      {selected && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                    </div>
                    <div className="mt-1 font-display text-lg font-bold text-white">{city.name}</div>
                    <div className="text-xs text-sky-300">{city.country}</div>
                    <p className="mt-1.5 text-xs text-slate-400 line-clamp-2">{city.tagline}</p>
                  </div>

                  <div className="pt-2 border-t border-white/10 flex items-center gap-1.5 text-[11px] text-slate-300">
                    <Building2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">{city.landmarkName}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-between gap-4 bg-slate-900/60">
            <span className="text-xs sm:text-sm text-slate-300 truncate">
              Selected: <strong className="text-amber-400">{activeCity.name}</strong> ({activeCity.landmarkName})
            </span>
            <button
              type="button"
              onClick={onPlayGame}
              className="py-2.5 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play in {activeCity.name}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Level Select Modal (Infinite Procedural Levels)
  if (mode === 'level_select') {
    const maxDisplay = Math.max(12, saveData.highestLevelUnlocked + 4);
    const levels = Array.from({ length: maxDisplay }, (_, i) => i + 1);
    const parsedCustom = Math.max(1, Math.floor(Number(customLevelInput) || 1));

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/75">
        <div className="w-full max-w-3xl max-h-[88vh] bg-slate-950 border border-white/15 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Infinite Level Select</h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Every level N generates 10 × N SLAP ME targets and denser city challenges. No level cap!
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="py-2 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-sm font-semibold text-white flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          </div>

          <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-3">
            {levels.map((lvl) => {
              const unlocked = lvl <= saveData.highestLevelUnlocked;
              const isCurrent = lvl === saveData.currentLevel;
              return (
                <button
                  key={lvl}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onSelectLevel(lvl)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    !unlocked
                      ? 'bg-slate-900/40 border-white/5 text-slate-600 cursor-not-allowed'
                      : isCurrent
                        ? 'bg-emerald-500/20 border-emerald-400 text-white cursor-pointer'
                        : 'bg-slate-900 hover:bg-slate-800 border-white/15 text-white cursor-pointer'
                  }`}
                >
                  <div className="font-display text-lg font-bold">Level {lvl}</div>
                  <div className="text-xs font-mono-num text-slate-400 mt-0.5">
                    {lvl * 10} Targets
                  </div>
                  <div className="text-[11px] mt-1.5 font-medium text-emerald-400">
                    {unlocked ? (isCurrent ? 'Current' : 'Unlocked') : 'Locked'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="px-5 py-3.5 border-t border-white/10 bg-slate-900/60 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-400">
              Highest Unlocked: <strong className="text-white font-mono-num">Level {saveData.highestLevelUnlocked}</strong>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-300">Jump to unlocked:</label>
              <input
                type="number"
                min={1}
                max={saveData.highestLevelUnlocked}
                value={customLevelInput}
                onChange={(e) => setCustomLevelInput(e.target.value)}
                className="w-20 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/20 text-white text-sm font-mono-num"
              />
              <button
                type="button"
                onClick={() => onSelectLevel(Math.min(saveData.highestLevelUnlocked, parsedCustom))}
                className="py-1.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm cursor-pointer whitespace-nowrap"
              >
                Go
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Settings Modal
  if (mode === 'settings') {
    const s = saveData.settings;
    const toggle = (key: keyof Pick<GameSettings, 'soundEnabled' | 'musicEnabled' | 'ambientEnabled' | 'highQuality'>) => {
      onUpdateSettings({ ...s, [key]: !s[key] });
    };

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/75">
        <div className="w-full max-w-lg bg-slate-950 border border-white/15 rounded-2xl p-6 shadow-2xl">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-2xl font-bold text-white">Settings</h2>
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="py-2 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-sm font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          </div>

          <div className="space-y-3.5">
            {[
              { key: 'soundEnabled' as const, label: 'Master Sound & Slap Effects', desc: 'Crisp slap, coin chime, and penalty audio' },
              { key: 'musicEnabled' as const, label: 'City Groove Music', desc: 'Procedural background rhythm track' },
              { key: 'ambientEnabled' as const, label: 'Ambient Traffic Audio', desc: 'Distant city street & wind atmosphere' },
              { key: 'highQuality' as const, label: 'High Graphics & Shadows', desc: 'Disable for extra battery life on older phones' },
            ].map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-900 border border-white/10">
                <div>
                  <div className="text-sm font-semibold text-white">{item.label}</div>
                  <div className="text-xs text-slate-400">{item.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => toggle(item.key)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                    s[item.key] ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {s[item.key] ? 'ON' : 'OFF'}
                </button>
              </div>
            ))}

            <div className="p-3 rounded-xl bg-slate-900 border border-white/10">
              <div className="flex items-center justify-between text-sm font-semibold text-white mb-2">
                <span>Camera Sensitivity</span>
                <span className="font-mono-num text-amber-400">{s.touchSensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={s.touchSensitivity}
                onChange={(e) => onUpdateSettings({ ...s, touchSensitivity: parseFloat(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="py-2 px-3.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Saved Progress</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 w-full justify-between">
                  <span className="text-xs text-rose-300">Erase all coins & levels?</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="py-1.5 px-3 rounded-lg bg-slate-800 text-xs text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        onResetProgress();
                      }}
                      className="py-1.5 px-3 rounded-lg bg-rose-600 text-xs font-bold text-white cursor-pointer"
                    >
                      Confirm Reset
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // How To Play Modal
  if (mode === 'how_to_play') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/75">
        <div className="w-full max-w-xl max-h-[88vh] overflow-y-auto bg-slate-950 border border-white/15 rounded-2xl p-6 shadow-2xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-2xl font-bold text-white">How To Play</h2>
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="py-2 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-sm font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          </div>

          <div className="space-y-4 text-sm text-slate-300">
            <div className="p-4 rounded-xl bg-slate-900 border border-white/10">
              <div className="font-display font-bold text-emerald-400 mb-1">1. Spot Floating Labels</div>
              <p>
                Walk freely through the 3D city. Pedestrians carrying a green or yellow <strong className="text-emerald-300">SLAP ME</strong> sign award <strong className="text-amber-300">+100 Coins</strong> when slapped.
              </p>
              <p className="mt-2">
                Avoid anyone with a red <strong className="text-rose-400">DO NOT SLAP ME</strong> sign — slapping them deducts <strong className="text-rose-300">200 Coins</strong>!
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-900 border border-white/10">
              <div className="font-display font-bold text-sky-400 mb-1">2. Manual Slap & Line of Sight</div>
              <p>
                Nothing is automatic — get close to a pedestrian with a clear path (you cannot slap through buildings or vehicles) until the target ring glows and press <strong className="text-white">SLAP</strong> (or Space / E).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-900 border border-white/10">
                <div className="font-semibold text-white mb-1.5">Desktop Controls</div>
                <ul className="space-y-1 text-xs text-slate-300">
                  <li>WASD / Arrow Keys: Walk</li>
                  <li>Shift: Sprint / Run</li>
                  <li>Mouse Drag: Rotate Camera</li>
                  <li>Scroll Wheel: Zoom Camera</li>
                  <li>Space or E: Slap Pedestrian</li>
                </ul>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900 border border-white/10">
                <div className="font-semibold text-white mb-1.5">Mobile / Touch Controls</div>
                <ul className="space-y-1 text-xs text-slate-300">
                  <li>Left Joystick: Walk & Steer</li>
                  <li>Swipe Screen: Rotate Camera</li>
                  <li>RUN Button: Sprint Faster</li>
                  <li>SLAP Button: Slap When Close</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Pause Screen
  if (mode === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/75">
        <div className="w-full max-w-sm bg-slate-950 border border-white/15 rounded-2xl p-6 shadow-2xl text-center">
          <h2 className="font-display text-2xl font-extrabold text-white">Game Paused</h2>
          <p className="mt-1 text-xs text-slate-400">
            Level {saveData.currentLevel} · {activeCity.name} · {saveData.coins.toLocaleString()} Coins
          </p>

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResumeGame}
              className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-base cursor-pointer"
            >
              RESUME GAME
            </button>
            <button
              type="button"
              onClick={() => onNavigate('city_select')}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-white font-semibold text-sm cursor-pointer"
            >
              SWITCH CITY (KEEP PROGRESS)
            </button>
            <button
              type="button"
              onClick={onRestartLevel}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-white font-semibold text-sm cursor-pointer"
            >
              RESTART LEVEL {saveData.currentLevel}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-300 font-semibold text-sm cursor-pointer"
            >
              MAIN MENU
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Level Completion Screen
  if (mode === 'level_complete' && levelSummary) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/80">
        <div className="w-full max-w-md bg-slate-950 border border-amber-400/50 rounded-2xl p-6 sm:p-7 shadow-2xl text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-400/15 border border-amber-400/50 flex items-center justify-center mb-3">
            <Trophy className="w-7 h-7 text-amber-400" />
          </div>
          <div className="text-xs font-semibold tracking-wider text-emerald-400 uppercase">
            {activeCity.name} Challenge Cleared
          </div>
          <h2 className="mt-1 font-display text-3xl font-extrabold text-white">
            Level {levelSummary.level} Completed!
          </h2>

          <div className="mt-5 grid grid-cols-3 gap-2.5 p-3.5 rounded-xl bg-slate-900 border border-white/10">
            <div>
              <div className="text-[11px] text-slate-400">Successful</div>
              <div className="font-mono-num text-lg font-bold text-emerald-400">
                {levelSummary.successfulSlaps}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Wrong Slaps</div>
              <div className="font-mono-num text-lg font-bold text-rose-400">
                {levelSummary.wrongSlaps}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Coins Earned</div>
              <div className="font-mono-num text-lg font-bold text-amber-400">
                {levelSummary.coinsEarned >= 0 ? `+${levelSummary.coinsEarned}` : levelSummary.coinsEarned}
              </div>
            </div>
          </div>

          <div className="mt-3 text-sm text-slate-300 font-mono-num">
            Total Balance: <strong className="text-amber-400">{saveData.coins.toLocaleString()} Coins</strong>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onNextLevel}
              className="w-full py-3.5 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>NEXT LEVEL (LEVEL {levelSummary.level + 1} · {(levelSummary.level + 1) * 10} TARGETS)</span>
              <ArrowRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onReturnToCity}
              className="w-full py-3 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-white font-semibold text-sm cursor-pointer"
            >
              RETURN TO CITY
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
