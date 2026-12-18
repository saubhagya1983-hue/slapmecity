export type TimeOfDay = 'day' | 'golden' | 'dusk' | 'night';

export type RoofStyle = 'flat' | 'spire' | 'pagoda' | 'mansard' | 'dome' | 'terraced';
export type WindowStyle = 'grid' | 'curtain' | 'arched' | 'neon';
export type TreeStyle = 'oak' | 'palm' | 'sakura' | 'pine' | 'cypress';

export type LandmarkType =
  | 'empire_state'
  | 'big_ben'
  | 'eiffel'
  | 'tokyo_tower'
  | 'burj_khalifa'
  | 'marina_bay'
  | 'seoul_tower'
  | 'ifc_hk'
  | 'opera_house'
  | 'cn_tower'
  | 'palm_observatory'
  | 'willis_tower'
  | 'tv_tower_berlin'
  | 'canal_windmill'
  | 'colosseum'
  | 'sagrada'
  | 'galata_mosque'
  | 'wat_arun'
  | 'stupa_pagoda'
  | 'gateway_india';

export interface CityTheme {
  id: string;
  name: string;
  country: string;
  tagline: string;
  timeOfDay: TimeOfDay;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  asphaltColor: string;
  laneColor: string;
  crosswalkColor: string;
  sidewalkColor: string;
  curbColor: string;
  parkGrassColor: string;
  buildingWalls: string[];
  buildingGlass: string;
  buildingAccents: string[];
  roofStyle: RoofStyle;
  windowStyle: WindowStyle;
  treeStyle: TreeStyle;
  taxiColor: string;
  busColor: string;
  landmarkType: LandmarkType;
  landmarkName: string;
}

export type PedestrianLabelType = 'SLAP_ME' | 'DO_NOT_SLAP_ME';

export type VehicleType = 'car' | 'taxi' | 'bus' | 'motorcycle' | 'scooter' | 'bicycle';
export type AnimalType = 'dog' | 'cat';

export interface GameSettings {
  soundEnabled: boolean;
  musicEnabled: boolean;
  ambientEnabled: boolean;
  touchSensitivity: number;
  highQuality: boolean;
}

export interface GameSaveData {
  coins: number;
  currentLevel: number;
  highestLevelUnlocked: number;
  selectedCityId: string;
  totalSuccessfulSlaps: number;
  totalWrongSlaps: number;
  levelsCompleted: number;
  settings: GameSettings;
}

export interface NearbyTargetInfo {
  id: string;
  labelType: PedestrianLabelType;
  distance: number;
}

export interface HudSnapshot {
  level: number;
  coins: number;
  successfulSlaps: number;
  wrongSlaps: number;
  targetGoal: number;
  remainingTargets: number;
  cityName: string;
  cityCountry: string;
  landmarkName: string;
  nearbyTarget: NearbyTargetInfo | null;
  nearestTargetAngle: number | null; // radians relative to camera forward
  nearestTargetDist: number | null;
  isRunning: boolean;
  levelCoinsEarned: number;
}

export interface FeedbackEvent {
  id: number;
  type: 'reward' | 'penalty' | 'info';
  title: string;
  subtitle: string;
}

export type ScreenMode =
  | 'menu'
  | 'city_select'
  | 'level_select'
  | 'settings'
  | 'how_to_play'
  | 'playing'
  | 'paused'
  | 'level_complete';
