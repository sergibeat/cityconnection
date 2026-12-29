export interface PlayerCar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  currentTier: number;
  dropThroughTimer: number;
  invulnTimer: number;
  turnTimer: number;
  wheelAngle: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  crashed: boolean;
  crashTimer: number;
  crashSpin: number;
}

export type PoliceState = 'PATROL' | 'SPINNING' | 'LAUNCHED';

export interface PoliceCar {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  state: PoliceState;
  spinTimer: number;
  spinAngle: number;
  aiDecisionTimer: number;
  dropThroughTimer: number;
  sirenPhase: number;
}

export interface OilPickup {
  id: number;
  x: number;
  y: number;
  tier: number;
  bobPhase: number;
}

export interface OilProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  life: number;
}

export interface CatHazard {
  id: number;
  x: number;
  y: number;
  tier: number;
  phase: 'WARNING' | 'ACTIVE';
  timer: number;
  flagWave: number;
  clearedByPlayer: boolean;
}

export interface BalloonBonus {
  id: number;
  x: number;
  y: number;
  vx: number;
  baseY: number;
  phase: number;
  life: number;
}

export interface SpikeHazard {
  id: number;
  x: number;
  y: number;
  tier: number;
  phase: 'WARNING' | 'ACTIVE';
  timer: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface RoadGrid {
  worldTiles: number;
  worldWidth: number;
  // tiles[tier][col]: 0 = no road, 1 = unpainted road, 2 = painted road
  tiles: Uint8Array[];
  totalPaintable: number;
  paintedCount: number;
}
