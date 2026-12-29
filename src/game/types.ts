export type GameScreenState =
  | 'TITLE_MENU'
  | 'STAGE_INTRO'
  | 'PLAYING'
  | 'PAUSED'
  | 'STAGE_CLEAR'
  | 'GAME_OVER';

export type LandmarkTheme =
  | 'new_york'
  | 'london'
  | 'paris'
  | 'tokyo'
  | 'cairo'
  | 'barcelona';

export interface RoadSegmentDef {
  tier: number; // 0 (bottom) to 3 (top)
  startTile: number; // inclusive tile index
  endTile: number; // exclusive tile index
}

export interface StageConfig {
  id: number;
  name: string;
  country: string;
  theme: LandmarkTheme;
  worldTiles: number; // total horizontal tiles in wrap-around loop
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  horizonColor: string;
  buildingFar: string;
  buildingNear: string;
  roadBase: string;
  roadBorder: string;
  paintColor: string;
  paintGlow: string;
  policePrimary: string;
  policeSecondary: string;
  policeLightLeft: string;
  policeLightRight: string;
  policeCount: number;
  policeSpeed: number;
  policeJumpChance: number;
  catInterval: number; // seconds between cat spawns
  spikesEnabled: boolean;
  segments: RoadSegmentDef[];
}

export interface HudSnapshot {
  score: number;
  highScore: number;
  bestStage: number;
  lives: number;
  oilCans: number;
  balloons: number;
  stageIndex: number;
  loopNumber: number;
  stageName: string;
  stageCountry: string;
  paintPercent: number;
  paintedTiles: number;
  totalTiles: number;
  combo: number;
  timeBonus: number;
  lastStageClearBonus: number;
  lastStageName: string;
  lastStageClearReason: 'PAINT' | 'WARP';
  statusMessage: string | null;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  fire: boolean;
  jumpJustPressed: boolean;
  dropJustPressed: boolean;
  fireJustPressed: boolean;
}
