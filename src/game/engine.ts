import { arcadeAudio } from './audio';
import {
  BalloonBonus,
  CatHazard,
  FloatingText,
  OilPickup,
  OilProjectile,
  Particle,
  PlayerCar,
  PoliceCar,
  RoadGrid,
  SpikeHazard,
} from './entities';
import { renderGameFrame, wrapCoord } from './renderer';
import { ROAD_THICKNESS, STAGES, TIER_COUNT, TIER_Y, TILE_SIZE } from './stages';
import { GameScreenState, HudSnapshot, InputState, StageConfig } from './types';

const STORAGE_HIGH_SCORE = 'city_connection_highscore_v1';
const STORAGE_BEST_STAGE = 'city_connection_best_stage_v1';

const GRAVITY = 1420;
const JUMP_VELOCITY = -605;
const BASE_CAR_SPEED = 200;
const OIL_THROW_SPEED_X = 410;
const OIL_THROW_SPEED_Y = -205;
const CAR_ROOF_HEIGHT = 28;

function wrappedDelta(from: number, to: number, worldWidth: number): number {
  let d = to - from;
  if (d > worldWidth / 2) d -= worldWidth;
  if (d < -worldWidth / 2) d += worldWidth;
  return d;
}

export class CityConnectionEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onScreenStateChange: (state: GameScreenState) => void;

  private screenState: GameScreenState = 'TITLE_MENU';
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsed = 0;

  private stageIndex = 0; // 0..STAGES.length-1
  private loopNumber = 1;
  private score = 0;
  private highScore = 0;
  private bestStage = 1;
  private lives = 3;
  private oilCans = 3;
  private balloonsCollected = 0;
  private combo = 0;
  private timeBonus = 5000;
  private lastStageClearBonus = 0;
  private lastStageName = '';
  private lastStageClearReason: 'PAINT' | 'WARP' = 'PAINT';
  private statusMessage: string | null = null;
  private statusMessageTimer = 0;

  private grid!: RoadGrid;
  private player!: PlayerCar;
  private police: PoliceCar[] = [];
  private oilPickups: OilPickup[] = [];
  private oilProjectiles: OilProjectile[] = [];
  private cats: CatHazard[] = [];
  private balloons: BalloonBonus[] = [];
  private spikes: SpikeHazard[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];

  private nextEntityId = 1;
  private cameraX = 0;
  private shakeTimer = 0;
  private introTimer = 0;
  private catSpawnTimer = 8;
  private oilSpawnTimer = 5;
  private balloonSpawnTimer = 14;
  private spikeSpawnTimer = 7;
  private lastHudPushAt = 0;

  private input: InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    fire: false,
    jumpJustPressed: false,
    dropJustPressed: false,
    fireJustPressed: false,
  };

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onScreenStateChange: (state: GameScreenState) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Cannot initialize 2D canvas context');
    }
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;
    this.onScreenStateChange = onScreenStateChange;

    this.loadPersistence();
    this.setupStage(0, 1);
  }

  private loadPersistence(): void {
    try {
      const savedHigh = window.localStorage.getItem(STORAGE_HIGH_SCORE);
      const savedStage = window.localStorage.getItem(STORAGE_BEST_STAGE);
      if (savedHigh) this.highScore = Math.max(0, parseInt(savedHigh, 10) || 0);
      if (savedStage) this.bestStage = Math.max(1, parseInt(savedStage, 10) || 1);
    } catch {
      // Ignore storage access errors in private iframes
    }
  }

  private savePersistence(): void {
    try {
      window.localStorage.setItem(STORAGE_HIGH_SCORE, String(this.highScore));
      window.localStorage.setItem(STORAGE_BEST_STAGE, String(this.bestStage));
    } catch {
      // Ignore storage access errors
    }
  }

  private currentStage(): StageConfig {
    return STAGES[this.stageIndex % STAGES.length];
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;
      this.update(dt, now);
      this.render();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    arcadeAudio.stopMusic();
  }

  public startNewGame(): void {
    arcadeAudio.unlock();
    this.score = 0;
    this.lives = 3;
    this.oilCans = 3;
    this.balloonsCollected = 0;
    this.combo = 0;
    this.loopNumber = 1;
    this.setupStage(0, 1);
    this.setScreenState('STAGE_INTRO');
    this.introTimer = 1.65;
    this.pushHud(true);
  }

  public advanceToNextStage(): void {
    arcadeAudio.unlock();
    let nextIdx = this.stageIndex + 1;
    let nextLoop = this.loopNumber;
    if (nextIdx >= STAGES.length) {
      nextIdx = 0;
      nextLoop += 1;
    }
    const overallStage = (nextLoop - 1) * STAGES.length + nextIdx + 1;
    if (overallStage > this.bestStage) {
      this.bestStage = overallStage;
      this.savePersistence();
    }
    this.oilCans = Math.max(3, this.oilCans);
    this.setupStage(nextIdx, nextLoop);
    this.setScreenState('STAGE_INTRO');
    this.introTimer = 1.65;
    this.pushHud(true);
  }

  public togglePause(): void {
    if (this.screenState === 'PLAYING') {
      this.setScreenState('PAUSED');
      arcadeAudio.stopMusic();
    } else if (this.screenState === 'PAUSED') {
      this.setScreenState('PLAYING');
      arcadeAudio.startMusic(this.stageIndex + (this.loopNumber - 1) * 2);
    }
  }

  public returnToTitle(): void {
    arcadeAudio.stopMusic();
    this.setupStage(0, 1);
    this.setScreenState('TITLE_MENU');
    this.pushHud(true);
  }

  public setControl(control: 'left' | 'right' | 'up' | 'down' | 'fire', pressed: boolean): void {
    if (pressed) {
      if (control === 'up' && !this.input.up) {
        this.input.jumpJustPressed = true;
      }
      if (control === 'down' && !this.input.down) {
        this.input.dropJustPressed = true;
      }
      if (control === 'fire' && !this.input.fire) {
        this.input.fireJustPressed = true;
      }
    }
    this.input[control] = pressed;
  }

  public clearControls(): void {
    this.input.left = false;
    this.input.right = false;
    this.input.up = false;
    this.input.down = false;
    this.input.fire = false;
    this.input.jumpJustPressed = false;
    this.input.dropJustPressed = false;
    this.input.fireJustPressed = false;
  }

  private setScreenState(next: GameScreenState): void {
    this.screenState = next;
    this.onScreenStateChange(next);
  }

  private buildRoadGrid(stage: StageConfig): RoadGrid {
    const tiles: Uint8Array[] = [];
    for (let t = 0; t < TIER_COUNT; t++) {
      tiles.push(new Uint8Array(stage.worldTiles));
    }
    let totalPaintable = 0;
    for (const seg of stage.segments) {
      for (let col = seg.startTile; col < seg.endTile; col++) {
        const wrapped = ((col % stage.worldTiles) + stage.worldTiles) % stage.worldTiles;
        if (tiles[seg.tier][wrapped] === 0) {
          tiles[seg.tier][wrapped] = 1;
          totalPaintable++;
        }
      }
    }
    return {
      worldTiles: stage.worldTiles,
      worldWidth: stage.worldTiles * TILE_SIZE,
      tiles,
      totalPaintable,
      paintedCount: 0,
    };
  }

  private setupStage(stageIdx: number, loopNum: number): void {
    this.stageIndex = stageIdx % STAGES.length;
    this.loopNumber = loopNum;
    const stage = this.currentStage();
    this.grid = this.buildRoadGrid(stage);

    this.player = {
      x: TILE_SIZE * 6,
      y: TIER_Y[0],
      vx: BASE_CAR_SPEED,
      vy: 0,
      facing: 1,
      grounded: true,
      currentTier: 0,
      dropThroughTimer: 0,
      invulnTimer: 1.5,
      turnTimer: 0,
      wheelAngle: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      crashed: false,
      crashTimer: 0,
      crashSpin: 0,
    };

    this.cameraX = this.player.x;
    this.police = [];
    this.oilPickups = [];
    this.oilProjectiles = [];
    this.cats = [];
    this.balloons = [];
    this.spikes = [];
    this.particles = [];
    this.floatingTexts = [];
    this.timeBonus = 5000;
    this.combo = 0;
    this.statusMessage = null;
    this.statusMessageTimer = 0;

    // Spawn initial police cars well spaced away from player start
    const totalPolice = Math.min(7, stage.policeCount + (this.loopNumber - 1));
    for (let i = 0; i < totalPolice; i++) {
      this.spawnPoliceCar(i, totalPolice);
    }

    // Spawn 3 initial oil pickups across upper/mid tiers
    for (let i = 0; i < 3; i++) {
      this.spawnOilPickup();
    }

    this.catSpawnTimer = stage.catInterval * 0.75;
    this.oilSpawnTimer = 6;
    this.balloonSpawnTimer = 24 + Math.random() * 8;
    this.spikeSpawnTimer = 6.5;

    // Paint initial tiles right underneath starting car
    this.paintTilesUnderPlayer(false);
  }

  private spawnPoliceCar(index: number, total: number): void {
    const stage = this.currentStage();
    const frac = (index + 1) / (total + 1);
    const spawnX = wrapCoord(this.player.x + this.grid.worldWidth * (0.28 + frac * 0.6), this.grid.worldWidth);
    const tier = index % 2 === 0 ? 0 : this.findValidTierAtX(spawnX, 1);
    const facing: 1 | -1 = index % 2 === 0 ? -1 : 1;
    const speed = (stage.policeSpeed + (this.loopNumber - 1) * 18) * (0.94 + Math.random() * 0.14);

    this.police.push({
      id: this.nextEntityId++,
      x: spawnX,
      y: TIER_Y[tier],
      vx: facing * speed,
      vy: 0,
      facing,
      grounded: true,
      state: 'PATROL',
      spinTimer: 0,
      spinAngle: 0,
      aiDecisionTimer: 1.5 + Math.random() * 2,
      dropThroughTimer: 0,
      sirenPhase: Math.random() * 10,
    });
  }

  private findValidTierAtX(x: number, preferredMinTier = 0): number {
    const col = this.worldXToTile(x);
    for (let t = Math.min(TIER_COUNT - 1, preferredMinTier + 1); t >= preferredMinTier; t--) {
      if (this.grid.tiles[t][col] > 0) return t;
    }
    return 0;
  }

  private worldXToTile(x: number): number {
    const wx = wrapCoord(x, this.grid.worldWidth);
    return Math.floor(wx / TILE_SIZE) % this.grid.worldTiles;
  }

  private hasRoadAt(tier: number, x: number): boolean {
    if (tier < 0 || tier >= TIER_COUNT) return false;
    const col = this.worldXToTile(x);
    return this.grid.tiles[tier][col] > 0;
  }

  private addScore(points: number, popupX?: number, popupY?: number, color = '#FACC15'): void {
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.savePersistence();
    }
    if (popupX !== undefined && popupY !== undefined) {
      this.floatingTexts.push({
        x: popupX,
        y: popupY,
        text: `+${points}`,
        color,
        life: 0.95,
        maxLife: 0.95,
      });
    }
  }

  private showStatus(msg: string, duration = 2.0): void {
    this.statusMessage = msg;
    this.statusMessageTimer = duration;
  }

  private update(dt: number, now: number): void {
    this.elapsed += dt;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (this.statusMessageTimer > 0) {
      this.statusMessageTimer -= dt;
      if (this.statusMessageTimer <= 0) {
        this.statusMessage = null;
      }
    }

    // Gentle attract-mode background cruise on Title Menu
    if (this.screenState === 'TITLE_MENU') {
      this.cameraX = wrapCoord(this.cameraX + 65 * dt, this.grid.worldWidth);
      this.player.x = wrapCoord(this.cameraX - 110, this.grid.worldWidth);
      this.player.wheelAngle += 10 * dt;
      return;
    }

    if (this.screenState === 'STAGE_INTRO') {
      this.introTimer -= dt;
      if (this.introTimer <= 0) {
        this.setScreenState('PLAYING');
        arcadeAudio.startMusic(this.stageIndex + (this.loopNumber - 1) * 2);
      }
      this.pushHud(false, now);
      return;
    }

    if (this.screenState === 'PAUSED' || this.screenState === 'GAME_OVER') {
      return;
    }

    if (this.screenState === 'STAGE_CLEAR') {
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      // Celebratory fireworks particles
      if (Math.random() < 0.14) {
        const fx = wrapCoord(this.cameraX + (Math.random() - 0.5) * 650, this.grid.worldWidth);
        const fy = 110 + Math.random() * 190;
        const colors = ['#FACC15', '#EF4444', '#34D399', '#60A5FA', '#F472B6'];
        const c = colors[Math.floor(Math.random() * colors.length)];
        this.spawnBurst(fx, fy, c, 14, 180);
      }
      return;
    }

    // PLAYING state
    this.timeBonus = Math.max(0, this.timeBonus - 38 * dt);

    this.updatePlayer(dt);
    this.updatePolice(dt);
    this.updateOilPickups(dt);
    this.updateOilProjectiles(dt);
    this.updateCats(dt);
    this.updateBalloons(dt);
    this.updateSpikes(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    // Smooth look-ahead camera following player across wrap-around world
    const lookAhead = this.player.facing * 92;
    const targetCamX = wrapCoord(this.player.x + lookAhead, this.grid.worldWidth);
    const camDelta = wrappedDelta(this.cameraX, targetCamX, this.grid.worldWidth);
    this.cameraX = wrapCoord(this.cameraX + camDelta * Math.min(1, dt * 7.5), this.grid.worldWidth);

    // Reset one-frame edge triggers
    this.input.jumpJustPressed = false;
    this.input.dropJustPressed = false;
    this.input.fireJustPressed = false;

    this.pushHud(false, now);
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const stage = this.currentStage();
    const cruiseSpeed = BASE_CAR_SPEED + Math.min(44, this.stageIndex * 6 + (this.loopNumber - 1) * 14);

    if (p.crashed) {
      p.crashTimer -= dt;
      p.crashSpin += dt * 14;
      p.y += p.vy * dt;
      p.vy += GRAVITY * 0.7 * dt;
      if (p.crashTimer <= 0) {
        if (this.lives <= 0) {
          arcadeAudio.stopMusic();
          arcadeAudio.playGameOver();
          this.setScreenState('GAME_OVER');
          this.pushHud(true);
          return;
        }
        // Respawn Clarice safely on Tier 0 with invulnerability
        p.crashed = false;
        p.y = TIER_Y[0];
        p.vy = 0;
        p.grounded = true;
        p.currentTier = 0;
        p.invulnTimer = 2.6;
        p.crashSpin = 0;
        this.combo = 0;
        this.clearImmediateHazardsNearPlayer();
      }
      return;
    }

    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.turnTimer > 0) p.turnTimer = Math.max(0, p.turnTimer - dt);
    if (p.dropThroughTimer > 0) p.dropThroughTimer = Math.max(0, p.dropThroughTimer - dt);

    // Direction turning (classic City Connection always-moving car with crisp 180° U-turn)
    if (this.input.left && p.facing !== -1) {
      p.facing = -1;
      p.turnTimer = 0.16;
      arcadeAudio.playTurn();
      this.spawnBurst(p.x, p.y - 4, '#E2E8F0', 6, 95);
    } else if (this.input.right && p.facing !== 1) {
      p.facing = 1;
      p.turnTimer = 0.16;
      arcadeAudio.playTurn();
      this.spawnBurst(p.x, p.y - 4, '#E2E8F0', 6, 95);
    }

    // Slight boost when actively holding facing direction
    const holdingForward = (p.facing === 1 && this.input.right) || (p.facing === -1 && this.input.left);
    p.vx = p.facing * (holdingForward ? cruiseSpeed * 1.1 : cruiseSpeed);

    // Coyote time & Jump buffer
    if (p.grounded) {
      p.coyoteTimer = 0.095;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (this.input.jumpJustPressed) {
      p.jumpBufferTimer = 0.115;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    // Execute jump
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = JUMP_VELOCITY;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      arcadeAudio.playJump(true);
      this.spawnBurst(p.x - p.facing * 12, p.y, '#FEF08A', 7, 110);
    }

    // Gentle short-hop trim only near initial launch; every jump still reliably clears the next tier
    if (!this.input.up && p.vy < -520) {
      p.vy += GRAVITY * 0.22 * dt;
    }

    // Throw Oil Can
    if (this.input.fireJustPressed) {
      this.throwOilCan();
    }

    // Integrate horizontal & vertical motion
    const prevY = p.y;
    p.x = wrapCoord(p.x + p.vx * dt, this.grid.worldWidth);
    p.wheelAngle += (p.vx * dt) / 9;

    if (!p.grounded) {
      p.vy += GRAVITY * dt;
      p.y += p.vy * dt;
    }

    // Authentic solid highway ceiling collision: must jump up through open gaps!
    if (p.vy < 0) {
      const prevTop = prevY - CAR_ROOF_HEIGHT;
      const newTop = p.y - CAR_ROOF_HEIGHT;
      for (let tier = 1; tier < TIER_COUNT; tier++) {
        const ceilingY = TIER_Y[tier] + ROAD_THICKNESS;
        if (prevTop >= ceilingY - 6 && newTop <= ceilingY) {
          if (
            this.hasRoadAt(tier, p.x - 9) ||
            this.hasRoadAt(tier, p.x) ||
            this.hasRoadAt(tier, p.x + 9)
          ) {
            p.y = ceilingY + CAR_ROOF_HEIGHT;
            p.vy = 135;
            arcadeAudio.playCeilingBonk();
            this.spawnBurst(p.x, ceilingY + 2, '#E2E8F0', 6, 100);
            break;
          }
        }
      }
    }

    // Check highway tier landing / staying grounded
    let landedTier = -1;
    if (p.vy >= 0) {
      for (let tier = TIER_COUNT - 1; tier >= 0; tier--) {
        const ty = TIER_Y[tier];
        // Crossed or sitting on this tier surface
        if (prevY <= ty + 8 && p.y >= ty - 2) {
          if (this.hasRoadAt(tier, p.x - 14) || this.hasRoadAt(tier, p.x) || this.hasRoadAt(tier, p.x + 14)) {
            landedTier = tier;
            break;
          }
        }
      }
    }

    if (landedTier !== -1) {
      p.y = TIER_Y[landedTier];
      p.vy = 0;
      p.grounded = true;
      p.currentTier = landedTier;
    } else if (p.grounded) {
      // Verify road still exists beneath car; if drove off edge into a gap, drop down!
      if (
        !this.hasRoadAt(p.currentTier, p.x - 12) &&
        !this.hasRoadAt(p.currentTier, p.x) &&
        !this.hasRoadAt(p.currentTier, p.x + 12)
      ) {
        p.grounded = false;
      }
    }

    // Floor safety clamp (Tier 0 is continuous)
    if (p.y > TIER_Y[0]) {
      p.y = TIER_Y[0];
      p.vy = 0;
      p.grounded = true;
      p.currentTier = 0;
    }

    // Paint road tiles under grounded car!
    if (p.grounded) {
      this.paintTilesUnderPlayer(true);
    }

    // Subtle exhaust/paint sparkle when moving
    if (p.grounded && Math.random() < 0.35) {
      this.particles.push({
        x: wrapCoord(p.x - p.facing * 20, this.grid.worldWidth),
        y: p.y - 2,
        vx: -p.facing * (40 + Math.random() * 45),
        vy: -15 - Math.random() * 25,
        size: 3.5,
        color: stage.paintColor,
        life: 0.28,
        maxLife: 0.28,
        gravity: 90,
      });
    }
  }

  private paintTilesUnderPlayer(withEffects: boolean): void {
    const p = this.player;
    const stage = this.currentStage();
    const row = this.grid.tiles[p.currentTier];
    const offsets = [-12, 0, 12];
    let newlyPainted = false;

    for (const off of offsets) {
      const col = this.worldXToTile(p.x + off);
      if (row[col] === 1) {
        row[col] = 2;
        this.grid.paintedCount++;
        newlyPainted = true;
        this.addScore(10);
      }
    }

    if (newlyPainted && withEffects) {
      arcadeAudio.playPaintTick();
      this.spawnBurst(p.x - p.facing * 14, p.y, stage.paintGlow, 3, 70);

      // Check Stage Clear!
      if (this.grid.paintedCount >= this.grid.totalPaintable) {
        this.handleStageClear();
      }
    }
  }

  private handleStageClear(reason: 'PAINT' | 'WARP' = 'PAINT'): void {
    arcadeAudio.stopMusic();
    arcadeAudio.playStageClear();

    const clearBonus =
      reason === 'WARP'
        ? 2000
        : Math.round(this.timeBonus / 10) * 10 + this.oilCans * 200;
    this.lastStageClearBonus = clearBonus;
    this.lastStageName = this.currentStage().name;
    this.lastStageClearReason = reason;
    this.addScore(clearBonus, this.player.x, this.player.y - 52, '#34D399');

    // Immediately unlock the next city upon completing or warping past the current one
    const nextOverallStage = (this.loopNumber - 1) * STAGES.length + this.stageIndex + 2;
    if (nextOverallStage > this.bestStage) {
      this.bestStage = nextOverallStage;
      this.savePersistence();
    }

    this.setScreenState('STAGE_CLEAR');
    this.pushHud(true);
  }

  private throwOilCan(): void {
    if (this.oilCans <= 0) return;
    this.oilCans--;
    arcadeAudio.playOilThrow();
    this.oilProjectiles.push({
      id: this.nextEntityId++,
      x: wrapCoord(this.player.x + this.player.facing * 24, this.grid.worldWidth),
      y: this.player.y - 18,
      vx: this.player.facing * OIL_THROW_SPEED_X,
      vy: OIL_THROW_SPEED_Y,
      angle: 0,
      life: 1.5,
    });
  }

  private triggerPlayerCrash(reasonText: string): void {
    if (this.player.invulnTimer > 0 || this.player.crashed) return;
    this.lives--;
    this.player.crashed = true;
    this.player.crashTimer = 1.45;
    this.player.vy = -340;
    this.shakeTimer = 0.35;
    arcadeAudio.playCrash();
    this.spawnBurst(this.player.x, this.player.y - 14, '#EF4444', 18, 220);
    this.spawnBurst(this.player.x, this.player.y - 14, '#FACC15', 12, 160);
    this.floatingTexts.push({
      x: this.player.x,
      y: this.player.y - 44,
      text: reasonText,
      color: '#FCA5A5',
      life: 1.2,
      maxLife: 1.2,
    });
    this.pushHud(true);
  }

  private clearImmediateHazardsNearPlayer(): void {
    // Give player breathing room on respawn
    this.cats = this.cats.filter((c) => Math.abs(wrappedDelta(this.player.x, c.x, this.grid.worldWidth)) > 260);
    this.spikes = this.spikes.filter((s) => Math.abs(wrappedDelta(this.player.x, s.x, this.grid.worldWidth)) > 220);
    for (const cop of this.police) {
      if (Math.abs(wrappedDelta(this.player.x, cop.x, this.grid.worldWidth)) < 260) {
        cop.x = wrapCoord(this.player.x + 420, this.grid.worldWidth);
      }
    }
  }

  private updatePolice(dt: number): void {
    const stage = this.currentStage();
    const targetSpeed = stage.policeSpeed + (this.loopNumber - 1) * 18;

    for (let i = this.police.length - 1; i >= 0; i--) {
      const cop = this.police[i];

      if (cop.state === 'LAUNCHED') {
        cop.x = wrapCoord(cop.x + cop.vx * dt, this.grid.worldWidth);
        cop.y += cop.vy * dt;
        cop.vy += GRAVITY * 0.7 * dt;
        cop.spinAngle += dt * 16;
        if (cop.y > 680 || cop.y < -220) {
          // Respawn police cruiser far away after being launched
          this.police.splice(i, 1);
          this.spawnPoliceCar(Math.floor(Math.random() * 5), 5);
        }
        continue;
      }

      if (cop.state === 'SPINNING') {
        cop.spinTimer -= dt;
        cop.spinAngle += dt * 15;
        if (cop.spinTimer <= 0) {
          cop.state = 'PATROL';
          cop.spinAngle = 0;
        }
      } else {
        // PATROL AI
        cop.aiDecisionTimer -= dt;

        const dxToPlayer = wrappedDelta(cop.x, this.player.x, this.grid.worldWidth);
        const dyToPlayer = this.player.y - cop.y;
        const curTier = TIER_Y.findIndex((ty) => Math.abs(ty - cop.y) < 10);

        if (cop.aiDecisionTimer <= 0 && cop.grounded) {
          cop.aiDecisionTimer = 0.9 + Math.random() * 1.2;
          // Gently steer toward player if reasonably close
          if (Math.abs(dxToPlayer) < 460 && Math.random() < 0.72) {
            cop.facing = dxToPlayer >= 0 ? 1 : -1;
          } else if (Math.random() < 0.25) {
            cop.facing = cop.facing === 1 ? -1 : 1;
          }

          // Only jump up toward player if there is an open ceiling gap ahead!
          if (
            dyToPlayer < -45 &&
            curTier >= 0 &&
            curTier < TIER_COUNT - 1 &&
            !this.hasRoadAt(curTier + 1, cop.x + cop.facing * 24) &&
            Math.random() < stage.policeJumpChance
          ) {
            cop.vy = JUMP_VELOCITY * 0.96;
            cop.grounded = false;
          }
        }

        cop.vx = cop.facing * targetSpeed;
        const prevY = cop.y;
        cop.x = wrapCoord(cop.x + cop.vx * dt, this.grid.worldWidth);

        if (!cop.grounded) {
          cop.vy += GRAVITY * dt;
          cop.y += cop.vy * dt;
        }

        // Solid ceiling check for police cars as well
        if (cop.vy < 0) {
          const prevTop = prevY - CAR_ROOF_HEIGHT;
          const newTop = cop.y - CAR_ROOF_HEIGHT;
          for (let tier = 1; tier < TIER_COUNT; tier++) {
            const ceilingY = TIER_Y[tier] + ROAD_THICKNESS;
            if (prevTop >= ceilingY - 6 && newTop <= ceilingY) {
              if (this.hasRoadAt(tier, cop.x)) {
                cop.y = ceilingY + CAR_ROOF_HEIGHT;
                cop.vy = 110;
                break;
              }
            }
          }
        }

        // Tier landing for police car
        let landed = -1;
        if (cop.vy >= 0) {
          for (let tier = TIER_COUNT - 1; tier >= 0; tier--) {
            const ty = TIER_Y[tier];
            if (prevY <= ty + 8 && cop.y >= ty - 2) {
              if (this.hasRoadAt(tier, cop.x)) {
                landed = tier;
                break;
              }
            }
          }
        }

        if (landed !== -1) {
          cop.y = TIER_Y[landed];
          cop.vy = 0;
          cop.grounded = true;
        } else if (cop.grounded) {
          if (curTier > 0 && !this.hasRoadAt(curTier, cop.x + cop.facing * 18)) {
            // Drop off edges into open gaps when chasing a lower player, otherwise sometimes turn around
            const dropChance = dyToPlayer > 40 ? 0.78 : 0.35;
            if (Math.random() < dropChance) {
              cop.grounded = false;
            } else {
              cop.facing = cop.facing === 1 ? -1 : 1;
            }
          }
        }

        if (cop.y > TIER_Y[0]) {
          cop.y = TIER_Y[0];
          cop.vy = 0;
          cop.grounded = true;
        }
      }

      // Collision with Player
      if (!this.player.crashed) {
        const dx = Math.abs(wrappedDelta(this.player.x, cop.x, this.grid.worldWidth));
        const dy = Math.abs(this.player.y - cop.y);
        if (dx < 36 && dy < 22) {
          if (cop.state === 'SPINNING') {
            // Iconic City Connection RAM! Launch spinning police car off screen!
            cop.state = 'LAUNCHED';
            cop.vx = this.player.facing * 520;
            cop.vy = -480;
            this.combo++;
            const bonus = Math.min(3000, 500 * this.combo);
            this.shakeTimer = 0.22;
            arcadeAudio.playPoliceLaunch();
            this.addScore(bonus, cop.x, cop.y - 36, '#34D399');
            this.spawnBurst(cop.x, cop.y - 14, '#FACC15', 16, 200);
            this.showStatus(`Police launched! Combo x${this.combo}`, 1.6);
          } else {
            this.triggerPlayerCrash('CRASH!');
          }
        }
      }
    }
  }

  private spawnOilPickup(): void {
    const stage = this.currentStage();
    if (this.oilPickups.length >= 4) return;
    // Pick a random road segment
    const seg = stage.segments[Math.floor(Math.random() * stage.segments.length)];
    const tile = seg.startTile + Math.floor(Math.random() * (seg.endTile - seg.startTile));
    const wx = wrapCoord(tile * TILE_SIZE + TILE_SIZE / 2, this.grid.worldWidth);
    // Avoid spawning directly on top of player
    if (Math.abs(wrappedDelta(this.player.x, wx, this.grid.worldWidth)) < 220) return;

    this.oilPickups.push({
      id: this.nextEntityId++,
      x: wx,
      y: TIER_Y[seg.tier],
      tier: seg.tier,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private updateOilPickups(dt: number): void {
    this.oilSpawnTimer -= dt;
    if (this.oilSpawnTimer <= 0) {
      this.oilSpawnTimer = 6.5;
      this.spawnOilPickup();
    }

    for (let i = this.oilPickups.length - 1; i >= 0; i--) {
      const oil = this.oilPickups[i];
      oil.bobPhase += dt * 4.5;

      if (!this.player.crashed) {
        const dx = Math.abs(wrappedDelta(this.player.x, oil.x, this.grid.worldWidth));
        const dy = Math.abs(this.player.y - oil.y);
        if (dx < 30 && dy < 28) {
          this.oilPickups.splice(i, 1);
          this.oilCans = Math.min(9, this.oilCans + 1);
          arcadeAudio.playOilPickup();
          this.addScore(300, oil.x, oil.y - 30, '#FACC15');
          this.spawnBurst(oil.x, oil.y - 12, '#FACC15', 8, 120);
        }
      }
    }
  }

  private updateOilProjectiles(dt: number): void {
    for (let i = this.oilProjectiles.length - 1; i >= 0; i--) {
      const proj = this.oilProjectiles[i];
      proj.life -= dt;
      proj.x = wrapCoord(proj.x + proj.vx * dt, this.grid.worldWidth);
      proj.y += proj.vy * dt;
      proj.vy += GRAVITY * 0.62 * dt;
      proj.angle += dt * 16;

      // Oil droplet trail
      if (Math.random() < 0.4) {
        this.particles.push({
          x: proj.x,
          y: proj.y,
          vx: 0,
          vy: 20,
          size: 3,
          color: '#1E293B',
          life: 0.25,
          maxLife: 0.25,
          gravity: 100,
        });
      }

      let hit = false;
      for (const cop of this.police) {
        if (cop.state !== 'PATROL') continue;
        const dx = Math.abs(wrappedDelta(proj.x, cop.x, this.grid.worldWidth));
        const dy = Math.abs(proj.y - (cop.y - 16));
        if (dx < 32 && dy < 26) {
          cop.state = 'SPINNING';
          cop.spinTimer = 3.8;
          cop.spinAngle = 0;
          hit = true;
          arcadeAudio.playPoliceSpin();
          this.addScore(100, cop.x, cop.y - 38, '#60A5FA');
          this.spawnBurst(cop.x, cop.y - 14, '#E2E8F0', 10, 140);
          this.showStatus('Police spinning! Ram them!', 1.8);
          break;
        }
      }

      if (hit || proj.life <= 0 || proj.y > TIER_Y[0] + 30) {
        this.oilProjectiles.splice(i, 1);
      }
    }
  }

  private updateCats(dt: number): void {
    const stage = this.currentStage();
    this.catSpawnTimer -= dt;
    if (this.catSpawnTimer <= 0 && this.cats.length < 2 && !this.player.crashed) {
      this.catSpawnTimer = Math.max(5.5, stage.catInterval - (this.loopNumber - 1) * 0.8);
      const aheadX = wrapCoord(this.player.x + this.player.facing * (350 + Math.random() * 90), this.grid.worldWidth);
      const tier = this.player.currentTier;
      if (this.hasRoadAt(tier, aheadX)) {
        arcadeAudio.playCatAlert();
        this.cats.push({
          id: this.nextEntityId++,
          x: aheadX,
          y: TIER_Y[tier],
          tier,
          phase: 'WARNING',
          timer: 0.72,
          flagWave: 0,
          clearedByPlayer: false,
        });
      }
    }

    for (let i = this.cats.length - 1; i >= 0; i--) {
      const cat = this.cats[i];
      cat.timer -= dt;
      cat.flagWave += dt * 11;

      if (cat.phase === 'WARNING' && cat.timer <= 0) {
        cat.phase = 'ACTIVE';
        cat.timer = 4.6;
      } else if (cat.phase === 'ACTIVE') {
        if (!this.player.crashed) {
          const dx = Math.abs(wrappedDelta(this.player.x, cat.x, this.grid.worldWidth));
          const dy = this.player.y - cat.y;
          // Hit the cat on the road!
          if (dx < 24 && Math.abs(dy) < 22) {
            this.cats.splice(i, 1);
            this.triggerPlayerCrash('CAT!');
            continue;
          }
          // Reward cleanly jumping over the cat!
          if (!cat.clearedByPlayer && dx < 20 && dy < -26 && dy > -130) {
            cat.clearedByPlayer = true;
            this.addScore(200, cat.x, cat.y - 48, '#FDE047');
          }
        }
        if (cat.timer <= 0) {
          this.cats.splice(i, 1);
        }
      }
    }
  }

  private updateBalloons(dt: number): void {
    this.balloonSpawnTimer -= dt;
    if (this.balloonSpawnTimer <= 0 && this.balloons.length < 1) {
      this.balloonSpawnTimer = 30 + Math.random() * 12;
      const tier = 1 + Math.floor(Math.random() * 2);
      const baseY = TIER_Y[tier] - 34;
      this.balloons.push({
        id: this.nextEntityId++,
        x: wrapCoord(this.player.x + this.player.facing * 520, this.grid.worldWidth),
        y: baseY,
        baseY,
        vx: -this.player.facing * 48,
        phase: Math.random() * Math.PI * 2,
        life: 16,
      });
    }

    for (let i = this.balloons.length - 1; i >= 0; i--) {
      const b = this.balloons[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.balloons.splice(i, 1);
        continue;
      }

      b.phase += dt * 3.2;
      b.x = wrapCoord(b.x + b.vx * dt, this.grid.worldWidth);
      b.y = b.baseY + Math.sin(b.phase) * 14;

      if (!this.player.crashed) {
        const dx = Math.abs(wrappedDelta(this.player.x, b.x, this.grid.worldWidth));
        const dy = Math.abs(this.player.y - 16 - b.y);
        if (dx < 30 && dy < 30) {
          this.balloons.splice(i, 1);
          this.balloonsCollected++;
          arcadeAudio.playBalloon();
          this.spawnBurst(b.x, b.y, '#EF4444', 12, 150);

          if (this.balloonsCollected >= 3) {
            this.balloonsCollected = 0;
            this.showStatus('3 Balloons! City Warp!', 2.5);
            this.handleStageClear('WARP');
            return;
          } else {
            this.addScore(500, b.x, b.y - 20, '#FCA5A5');
          }
        }
      }
    }
  }

  private updateSpikes(dt: number): void {
    const stage = this.currentStage();
    if (!stage.spikesEnabled && this.loopNumber === 1) return;

    this.spikeSpawnTimer -= dt;
    if (this.spikeSpawnTimer <= 0 && this.spikes.length < 2 && !this.player.crashed) {
      this.spikeSpawnTimer = Math.max(4.5, 8.5 - this.stageIndex * 0.6);
      const aheadX = wrapCoord(this.player.x + this.player.facing * (300 + Math.random() * 140), this.grid.worldWidth);
      const tier = this.player.currentTier;
      if (this.hasRoadAt(tier, aheadX)) {
        this.spikes.push({
          id: this.nextEntityId++,
          x: aheadX,
          y: TIER_Y[tier],
          tier,
          phase: 'WARNING',
          timer: 1.1,
        });
      }
    }

    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i];
      s.timer -= dt;
      if (s.phase === 'WARNING' && s.timer <= 0) {
        s.phase = 'ACTIVE';
        s.timer = 3.8;
      } else if (s.phase === 'ACTIVE') {
        if (!this.player.crashed) {
          const dx = Math.abs(wrappedDelta(this.player.x, s.x, this.grid.worldWidth));
          const dy = Math.abs(this.player.y - s.y);
          if (dx < 22 && dy < 16) {
            this.spikes.splice(i, 1);
            this.triggerPlayerCrash('FLAT TIRE!');
            continue;
          }
        }
        if (s.timer <= 0) {
          this.spikes.splice(i, 1);
        }
      }
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.3 + Math.random() * 0.7) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 40,
        size: 3 + Math.random() * 3.5,
        color,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        gravity: 340,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x = wrapCoord(p.x + p.vx * dt, this.grid.worldWidth);
      p.vy += p.gravity * dt;
      p.y += p.vy * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 36 * dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private render(): void {
    renderGameFrame(this.ctx, {
      stage: this.currentStage(),
      grid: this.grid,
      player: this.player,
      police: this.police,
      oilPickups: this.oilPickups,
      oilProjectiles: this.oilProjectiles,
      cats: this.cats,
      balloons: this.balloons,
      spikes: this.spikes,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      cameraX: this.cameraX,
      elapsed: this.elapsed,
      shakeTimer: this.shakeTimer,
    });
  }

  public getHudSnapshot(): HudSnapshot {
    const stage = this.currentStage();
    const paintPercent =
      this.grid.totalPaintable > 0
        ? Math.min(100, Math.round((this.grid.paintedCount / this.grid.totalPaintable) * 100))
        : 0;
    return {
      score: this.score,
      highScore: this.highScore,
      bestStage: this.bestStage,
      lives: this.lives,
      oilCans: this.oilCans,
      balloons: this.balloonsCollected,
      stageIndex: this.stageIndex,
      loopNumber: this.loopNumber,
      stageName: stage.name,
      stageCountry: stage.country,
      paintPercent,
      paintedTiles: this.grid.paintedCount,
      totalTiles: this.grid.totalPaintable,
      combo: this.combo,
      timeBonus: Math.round(this.timeBonus / 10) * 10,
      lastStageClearBonus: this.lastStageClearBonus,
      lastStageName: this.lastStageName,
      lastStageClearReason: this.lastStageClearReason,
      statusMessage: this.statusMessage,
    };
  }

  private pushHud(force: boolean, now = performance.now()): void {
    if (!force && now - this.lastHudPushAt < 80) return;
    this.lastHudPushAt = now;
    this.onHudUpdate(this.getHudSnapshot());
  }
}
