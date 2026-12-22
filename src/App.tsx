import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { MenuScreens } from './components/MenuScreens';
import { soundEngine } from './game/audio';
import { getCityById } from './game/cities';
import { SlapGameEngine } from './game/SlapGameEngine';
import { DEFAULT_SAVE, DEFAULT_SETTINGS, loadGameSave, persistGameSave } from './game/storage';
import { FeedbackEvent, GameSaveData, GameSettings, HudSnapshot, ScreenMode } from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SlapGameEngine | null>(null);

  const [saveData, setSaveData] = useState<GameSaveData>(() => loadGameSave());
  const saveRef = useRef<GameSaveData>(saveData);

  const [mode, setMode] = useState<ScreenMode>('menu');
  const [loading, setLoading] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [feedbacks, setFeedbacks] = useState<FeedbackEvent[]>([]);
  const [levelSummary, setLevelSummary] = useState<{
    level: number;
    successfulSlaps: number;
    wrongSlaps: number;
    coinsEarned: number;
  } | null>(null);

  const initialCity = getCityById(saveData.selectedCityId);
  const [hud, setHud] = useState<HudSnapshot>({
    level: saveData.currentLevel,
    coins: saveData.coins,
    successfulSlaps: 0,
    wrongSlaps: 0,
    targetGoal: saveData.currentLevel * 10,
    remainingTargets: saveData.currentLevel * 10,
    cityName: initialCity.name,
    cityCountry: initialCity.country,
    landmarkName: initialCity.landmarkName,
    nearbyTarget: null,
    nearestTargetAngle: null,
    nearestTargetDist: null,
    isRunning: false,
    levelCoinsEarned: 0,
  });

  const updateSave = useCallback((updater: (prev: GameSaveData) => GameSaveData) => {
    setSaveData((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      persistGameSave(next);
      return next;
    });
  }, []);

  // Initialize Three.js WebGL engine once
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const initialSave = saveRef.current;
    const city = getCityById(initialSave.selectedCityId);
    soundEngine.applySettings(initialSave.settings);

    let engine: SlapGameEngine | null = null;
    try {
      engine = new SlapGameEngine(
        container,
        city,
        initialSave.currentLevel,
        initialSave.coins,
        initialSave.settings.highQuality,
        initialSave.settings.touchSensitivity,
        {
          onHudUpdate: (snapshot) => {
            setHud(snapshot);
          },
          onFeedback: (event) => {
            setFeedbacks((prev) => [...prev.slice(-2), event]);
            window.setTimeout(() => {
              setFeedbacks((prev) => prev.filter((item) => item.id !== event.id));
            }, 1200);
          },
          onCoinsChanged: (newCoins, _delta, isCorrect) => {
            updateSave((prev) => ({
              ...prev,
              coins: newCoins,
              totalSuccessfulSlaps: prev.totalSuccessfulSlaps + (isCorrect ? 1 : 0),
              totalWrongSlaps: prev.totalWrongSlaps + (isCorrect ? 0 : 1),
            }));
          },
          onLevelComplete: (summary) => {
            setLevelSummary(summary);
            updateSave((prev) => ({
              ...prev,
              highestLevelUnlocked: Math.max(prev.highestLevelUnlocked, summary.level + 1),
              levelsCompleted: prev.levelsCompleted + 1,
            }));
            setMode('level_complete');
          },
          onContextError: (msg) => {
            setWebglError(msg);
          },
        }
      );
      engine.setPaused(true);
      engineRef.current = engine;
      setLoading(false);
    } catch {
      setWebglError('Failed to initialize 3D WebGL engine. Please use a modern WebGL-enabled browser.');
      setLoading(false);
    }

    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setMode((curr) => {
          if (curr === 'playing') {
            engineRef.current?.setPaused(true);
            return 'paused';
          }
          if (curr === 'paused') {
            engineRef.current?.setPaused(false);
            return 'playing';
          }
          return curr;
        });
      }
    };
    window.addEventListener('keydown', onEsc);

    return () => {
      window.removeEventListener('keydown', onEsc);
      engine?.dispose();
      engineRef.current = null;
      soundEngine.dispose();
    };
  }, [updateSave]);

  const handlePlayGame = () => {
    soundEngine.unlock();
    const s = saveRef.current;
    const city = getCityById(s.selectedCityId);
    // If HUD level differs or world was cleared, ensure current level is loaded
    if (hud.level !== s.currentLevel || hud.cityName !== city.name) {
      engineRef.current?.loadLevel(city, s.currentLevel, s.coins);
    }
    engineRef.current?.setPaused(false);
    setMode('playing');
  };

  const handleSelectCity = (cityId: string) => {
    soundEngine.unlock();
    const city = getCityById(cityId);
    updateSave((prev) => ({
      ...prev,
      selectedCityId: city.id,
    }));
    // Switch city seamlessly without resetting coins or level
    engineRef.current?.switchCityKeepProgress(city);
  };

  const handleSelectLevel = (level: number) => {
    soundEngine.unlock();
    const s = saveRef.current;
    const city = getCityById(s.selectedCityId);
    updateSave((prev) => ({
      ...prev,
      currentLevel: level,
    }));
    engineRef.current?.loadLevel(city, level, s.coins);
    engineRef.current?.setPaused(false);
    setMode('playing');
  };

  const handleUpdateSettings = (nextSettings: GameSettings) => {
    soundEngine.unlock();
    soundEngine.applySettings(nextSettings);
    engineRef.current?.setTouchSensitivity(nextSettings.touchSensitivity);
    engineRef.current?.setHighQuality(nextSettings.highQuality);
    updateSave((prev) => ({
      ...prev,
      settings: nextSettings,
    }));
  };

  const handleResetProgress = () => {
    const fresh: GameSaveData = {
      ...DEFAULT_SAVE,
      settings: { ...DEFAULT_SETTINGS, ...saveRef.current.settings },
    };
    saveRef.current = fresh;
    setSaveData(fresh);
    persistGameSave(fresh);
    const city = getCityById(fresh.selectedCityId);
    engineRef.current?.loadLevel(city, fresh.currentLevel, fresh.coins);
  };

  const handleToggleSound = () => {
    soundEngine.unlock();
    const next = {
      ...saveRef.current.settings,
      soundEnabled: !saveRef.current.settings.soundEnabled,
    };
    handleUpdateSettings(next);
  };

  const handlePause = () => {
    engineRef.current?.setPaused(true);
    setMode('paused');
  };

  const handleResume = () => {
    soundEngine.unlock();
    engineRef.current?.setPaused(false);
    setMode('playing');
  };

  const handleRestartLevel = () => {
    soundEngine.unlock();
    const s = saveRef.current;
    const city = getCityById(s.selectedCityId);
    engineRef.current?.loadLevel(city, s.currentLevel, s.coins);
    engineRef.current?.setPaused(false);
    setMode('playing');
  };

  const handleNextLevel = () => {
    soundEngine.unlock();
    const nextLvl = (levelSummary?.level ?? saveRef.current.currentLevel) + 1;
    const city = getCityById(saveRef.current.selectedCityId);
    updateSave((prev) => ({
      ...prev,
      currentLevel: nextLvl,
      highestLevelUnlocked: Math.max(prev.highestLevelUnlocked, nextLvl),
    }));
    engineRef.current?.loadLevel(city, nextLvl, saveRef.current.coins);
    engineRef.current?.setPaused(false);
    setLevelSummary(null);
    setMode('playing');
  };

  const handleReturnToCity = () => {
    const nextLvl = (levelSummary?.level ?? saveRef.current.currentLevel) + 1;
    const city = getCityById(saveRef.current.selectedCityId);
    updateSave((prev) => ({
      ...prev,
      currentLevel: nextLvl,
      highestLevelUnlocked: Math.max(prev.highestLevelUnlocked, nextLvl),
    }));
    engineRef.current?.loadLevel(city, nextLvl, saveRef.current.coins);
    engineRef.current?.setPaused(true);
    setLevelSummary(null);
    setMode('menu');
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Dedicated WebGL Mount Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full z-0" />

      {/* Loading Backdrop */}
      {loading && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 text-white p-6">
          <div className="font-display text-3xl font-extrabold tracking-wide text-amber-400">
            SLAP ME
          </div>
          <p className="mt-2 text-sm text-slate-300">Building 3D open-world city...</p>
        </div>
      )}

      {/* WebGL Error State */}
      {webglError && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 text-white p-6 text-center">
          <div className="max-w-md bg-slate-900 border border-rose-500/40 rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-rose-400">3D Graphics Notice</h2>
            <p className="mt-2 text-sm text-slate-300">{webglError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 py-2 px-5 rounded-xl bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      )}

      {/* Active Gameplay HUD */}
      {mode === 'playing' && !loading && !webglError && (
        <GameHud
          hud={hud}
          feedbacks={feedbacks}
          soundEnabled={saveData.settings.soundEnabled}
          onToggleSound={handleToggleSound}
          onPause={handlePause}
                    onExit={() => {
            if (window.confirm('Game bata bahira niskine ho?')) {
              setMode('menu');
            }
          }}
          onJoystickChange={(x, y) => engineRef.current?.setJoystickInput(x, y)}
          onRunChange={(running) => engineRef.current?.setRunPressed(running)}
          onSlap={() => engineRef.current?.triggerSlap()}
        />
      )}

      {/* Menu, City Select, Level Select, Settings, Pause & Level Complete */}
      {!loading && !webglError && (
        <MenuScreens
          mode={mode}
          saveData={saveData}
          levelSummary={levelSummary}
          onNavigate={(next) => {
            if (next === 'menu') engineRef.current?.setPaused(true);
            setMode(next);
          }}
          onPlayGame={handlePlayGame}
          onSelectCity={handleSelectCity}
          onSelectLevel={handleSelectLevel}
          onUpdateSettings={handleUpdateSettings}
          onResetProgress={handleResetProgress}
          onResumeGame={handleResume}
          onRestartLevel={handleRestartLevel}
          onNextLevel={handleNextLevel}
          onReturnToCity={handleReturnToCity}
        />
      )}
    </div>
  );
}
