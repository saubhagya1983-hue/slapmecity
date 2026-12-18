import { GameSaveData, GameSettings } from './types';

const STORAGE_KEY = 'slap_me_city_challenge_save_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  musicEnabled: true,
  ambientEnabled: true,
  touchSensitivity: 1.0,
  highQuality: true,
};

export const DEFAULT_SAVE: GameSaveData = {
  coins: 0,
  currentLevel: 1,
  highestLevelUnlocked: 1,
  selectedCityId: 'new_york',
  totalSuccessfulSlaps: 0,
  totalWrongSlaps: 0,
  levelsCompleted: 0,
  settings: { ...DEFAULT_SETTINGS },
};

export function loadGameSave(): GameSaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, settings: { ...DEFAULT_SETTINGS } };
    const parsed = JSON.parse(raw) as Partial<GameSaveData>;
    return {
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : 0,
      currentLevel: typeof parsed.currentLevel === 'number' && parsed.currentLevel >= 1 ? Math.floor(parsed.currentLevel) : 1,
      highestLevelUnlocked:
        typeof parsed.highestLevelUnlocked === 'number' && parsed.highestLevelUnlocked >= 1
          ? Math.floor(parsed.highestLevelUnlocked)
          : 1,
      selectedCityId: typeof parsed.selectedCityId === 'string' && parsed.selectedCityId ? parsed.selectedCityId : 'new_york',
      totalSuccessfulSlaps:
        typeof parsed.totalSuccessfulSlaps === 'number' && parsed.totalSuccessfulSlaps >= 0
          ? Math.floor(parsed.totalSuccessfulSlaps)
          : 0,
      totalWrongSlaps:
        typeof parsed.totalWrongSlaps === 'number' && parsed.totalWrongSlaps >= 0
          ? Math.floor(parsed.totalWrongSlaps)
          : 0,
      levelsCompleted:
        typeof parsed.levelsCompleted === 'number' && parsed.levelsCompleted >= 0
          ? Math.floor(parsed.levelsCompleted)
          : 0,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_SAVE, settings: { ...DEFAULT_SETTINGS } };
  }
}

export function persistGameSave(data: GameSaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
