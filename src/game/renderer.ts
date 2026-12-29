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
import { ROAD_THICKNESS, TIER_COUNT, TIER_Y, TILE_SIZE, VIEW_HEIGHT, VIEW_WIDTH } from './stages';
import { LandmarkTheme, StageConfig } from './types';

export interface RenderContextData {
  stage: StageConfig;
  grid: RoadGrid;
  player: PlayerCar;
  police: PoliceCar[];
  oilPickups: OilPickup[];
  oilProjectiles: OilProjectile[];
  cats: CatHazard[];
  balloons: BalloonBonus[];
  spikes: SpikeHazard[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  cameraX: number;
  elapsed: number;
  shakeTimer: number;
}

export function wrapCoord(val: number, max: number): number {
  const m = val % max;
  return m < 0 ? m + max : m;
}

// Compute screen X for a world object relative to cameraX, handling seamless wrap-around
function worldToScreenX(worldX: number, cameraX: number, worldWidth: number): number {
  let dx = worldX - cameraX;
  if (dx > worldWidth / 2) dx -= worldWidth;
  if (dx < -worldWidth / 2) dx += worldWidth;
  return dx + VIEW_WIDTH / 2;
}

export function renderGameFrame(ctx: CanvasRenderingContext2D, data: RenderContextData): void {
  const { stage, grid, player, police, oilPickups, oilProjectiles, cats, balloons, spikes, particles, floatingTexts, cameraX, elapsed, shakeTimer } = data;

  ctx.save();
  if (shakeTimer > 0) {
    const intensity = Math.min(7, shakeTimer * 28);
    ctx.translate((Math.random() - 0.5) * intensity, (Math.random() - 0.5) * intensity);
  }

  // 1. Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
  skyGrad.addColorStop(0, stage.skyTop);
  skyGrad.addColorStop(0.58, stage.skyMid);
  skyGrad.addColorStop(0.92, stage.skyBottom);
  skyGrad.addColorStop(1, stage.horizonColor);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  // 2. Stars & dusk celestial glow
  drawStarsAndMoon(ctx, cameraX, elapsed, stage.theme);

  // 3. Far & near parallax city landmarks
  drawCityParallax(ctx, stage, cameraX, elapsed);

  // 4. Highway structural pillars & road tiers
  drawHighways(ctx, stage, grid, cameraX, elapsed);

  // 5. Road spikes
  for (const spike of spikes) {
    const sx = worldToScreenX(spike.x, cameraX, grid.worldWidth);
    if (sx < -60 || sx > VIEW_WIDTH + 60) continue;
    drawSpikeHazard(ctx, sx, spike.y, spike, elapsed);
  }

  // 6. Oil pickups
  for (const oil of oilPickups) {
    const sx = worldToScreenX(oil.x, cameraX, grid.worldWidth);
    if (sx < -40 || sx > VIEW_WIDTH + 40) continue;
    drawOilCanPickup(ctx, sx, oil.y + Math.sin(oil.bobPhase) * 3.5);
  }

  // 7. Floating Red Balloons
  for (const b of balloons) {
    const sx = worldToScreenX(b.x, cameraX, grid.worldWidth);
    if (sx < -40 || sx > VIEW_WIDTH + 40) continue;
    drawBalloon(ctx, sx, b.y, b.phase);
  }

  // 8. Ojama Neko (Cat Hazards)
  for (const cat of cats) {
    const sx = worldToScreenX(cat.x, cameraX, grid.worldWidth);
    if (sx < -60 || sx > VIEW_WIDTH + 60) continue;
    drawCat(ctx, sx, cat.y, cat, elapsed);
  }

  // 9. Police Cars
  for (const cop of police) {
    const sx = worldToScreenX(cop.x, cameraX, grid.worldWidth);
    if (sx < -80 || sx > VIEW_WIDTH + 80) continue;
    drawPoliceCar(ctx, sx, cop.y, cop, stage, elapsed);
  }

  // 10. Oil projectiles
  for (const proj of oilProjectiles) {
    const sx = worldToScreenX(proj.x, cameraX, grid.worldWidth);
    if (sx < -40 || sx > VIEW_WIDTH + 40) continue;
    drawOilProjectile(ctx, sx, proj.y, proj.angle);
  }

  // 11. Player Car (Clarice #85)
  const playerSx = worldToScreenX(player.x, cameraX, grid.worldWidth);
  drawPlayerCar(ctx, playerSx, player.y, player, stage.paintColor, elapsed);

  // 12. Particles
  for (const p of particles) {
    const sx = worldToScreenX(p.x, cameraX, grid.worldWidth);
    if (sx < -20 || sx > VIEW_WIDTH + 20) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(sx - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // 13. Floating score popups
  ctx.font = '700 15px "Silkscreen", monospace';
  ctx.textAlign = 'center';
  for (const ft of floatingTexts) {
    const sx = worldToScreenX(ft.x, cameraX, grid.worldWidth);
    if (sx < -80 || sx > VIEW_WIDTH + 80) continue;
    ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.6);
    ctx.fillStyle = '#090D16';
    ctx.fillText(ft.text, sx + 1.5, ft.y + 1.5);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, sx, ft.y);
  }
  ctx.globalAlpha = 1;

  // 14. Authentic Top Highway Minimap Radar (compact, unobtrusive, top-center)
  drawMinimap(ctx, stage, grid, player, police, elapsed);

  ctx.restore();
}

function drawStarsAndMoon(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  elapsed: number,
  theme: LandmarkTheme
): void {
  // Subtle twinkling stars in upper sky
  for (let i = 0; i < 34; i++) {
    const sx = wrapCoord(i * 97 - cameraX * 0.04, VIEW_WIDTH);
    const sy = 56 + ((i * 53) % 140);
    const twinkle = 0.35 + 0.55 * Math.abs(Math.sin(elapsed * 1.4 + i * 1.7));
    ctx.fillStyle = `rgba(248, 250, 252, ${twinkle.toFixed(2)})`;
    const sz = i % 5 === 0 ? 2.5 : 1.5;
    ctx.fillRect(sx, sy, sz, sz);
  }

  // Setting sun / twilight moon
  const orbX = wrapCoord(740 - cameraX * 0.03, VIEW_WIDTH + 120) - 60;
  const orbY = theme === 'cairo' || theme === 'barcelona' ? 270 : 122;
  const orbR = theme === 'cairo' ? 42 : 24;

  const glow = ctx.createRadialGradient(orbX, orbY, orbR * 0.2, orbX, orbY, orbR * 2.5);
  if (theme === 'cairo' || theme === 'barcelona') {
    glow.addColorStop(0, 'rgba(253, 224, 71, 0.92)');
    glow.addColorStop(0.45, 'rgba(251, 146, 60, 0.32)');
    glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
  } else {
    glow.addColorStop(0, 'rgba(241, 245, 249, 0.85)');
    glow.addColorStop(0.4, 'rgba(226, 232, 240, 0.16)');
    glow.addColorStop(1, 'rgba(226, 232, 240, 0)');
  }
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR * 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = theme === 'cairo' || theme === 'barcelona' ? '#FDE047' : '#F8FAFC';
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fill();
}

function drawCityParallax(
  ctx: CanvasRenderingContext2D,
  stage: StageConfig,
  cameraX: number,
  elapsed: number
): void {
  const groundY = TIER_Y[0] + ROAD_THICKNESS;
  const farOffset = wrapCoord(cameraX * 0.16, 960);
  const nearOffset = wrapCoord(cameraX * 0.34, 960);

  // Far skyline loop (draw twice to wrap cleanly)
  for (let rep = -1; rep <= 1; rep++) {
    const baseX = rep * 960 - farOffset;
    drawCityLandmarksFar(ctx, stage, baseX, groundY, elapsed);
  }

  // Near buildings silhouette loop
  for (let rep = -1; rep <= 1; rep++) {
    const baseX = rep * 960 - nearOffset;
    drawCitySkylineNear(ctx, stage, baseX, groundY);
  }
}

function drawCityLandmarksFar(
  ctx: CanvasRenderingContext2D,
  stage: StageConfig,
  baseX: number,
  groundY: number,
  elapsed: number
): void {
  ctx.fillStyle = stage.buildingFar;

  if (stage.theme === 'new_york') {
    // Empire State Building
    const ex = baseX + 210;
    ctx.fillRect(ex - 28, groundY - 210, 56, 210);
    ctx.fillRect(ex - 20, groundY - 265, 40, 55);
    ctx.fillRect(ex - 11, groundY - 300, 22, 35);
    ctx.fillRect(ex - 2, groundY - 348, 4, 48);

    // Chrysler Building art-deco crown
    const cx = baseX + 470;
    ctx.fillRect(cx - 22, groundY - 220, 44, 220);
    ctx.beginPath();
    ctx.moveTo(cx - 22, groundY - 220);
    ctx.lineTo(cx, groundY - 295);
    ctx.lineTo(cx + 22, groundY - 220);
    ctx.fill();

    // Statue of Liberty silhouette
    const lx = baseX + 740;
    ctx.fillRect(lx - 18, groundY - 88, 36, 88);
    ctx.fillRect(lx - 10, groundY - 178, 20, 90);
    ctx.beginPath();
    ctx.arc(lx, groundY - 186, 9, 0, Math.PI * 2);
    ctx.fill();
    // Raised torch arm
    ctx.fillRect(lx + 7, groundY - 225, 5, 48);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(lx + 9.5, groundY - 230, 5 + Math.sin(elapsed * 8) * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = stage.buildingFar;
  } else if (stage.theme === 'london') {
    // Big Ben & Parliament
    const bx = baseX + 200;
    ctx.fillRect(bx - 16, groundY - 275, 32, 275);
    ctx.beginPath();
    ctx.moveTo(bx - 18, groundY - 275);
    ctx.lineTo(bx, groundY - 330);
    ctx.lineTo(bx + 18, groundY - 275);
    ctx.fill();
    // Illuminated clock face
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(bx, groundY - 245, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = stage.buildingFar;
    ctx.fillRect(bx + 16, groundY - 125, 130, 125);

    // London Eye Ferris Wheel
    const wx = baseX + 530;
    const wy = groundY - 175;
    ctx.strokeStyle = stage.buildingFar;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(wx, wy, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    for (let s = 0; s < 12; s++) {
      const a = (s / 12) * Math.PI * 2 + elapsed * 0.15;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + Math.cos(a) * 92, wy + Math.sin(a) * 92);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(wx - 45, groundY);
    ctx.lineTo(wx, wy);
    ctx.lineTo(wx + 45, groundY);
    ctx.stroke();

    // Tower Bridge twin towers
    const tx = baseX + 780;
    ctx.fillRect(tx - 60, groundY - 210, 26, 210);
    ctx.fillRect(tx + 34, groundY - 210, 26, 210);
    ctx.fillRect(tx - 60, groundY - 175, 120, 12);
    ctx.fillRect(tx - 105, groundY - 95, 210, 14);
  } else if (stage.theme === 'paris') {
    // Eiffel Tower
    const ex = baseX + 310;
    ctx.beginPath();
    ctx.moveTo(ex - 68, groundY);
    ctx.quadraticCurveTo(ex - 16, groundY - 140, ex - 6, groundY - 340);
    ctx.lineTo(ex + 6, groundY - 340);
    ctx.quadraticCurveTo(ex + 16, groundY - 140, ex + 68, groundY);
    ctx.lineTo(ex + 34, groundY);
    ctx.quadraticCurveTo(ex, groundY - 95, ex - 34, groundY);
    ctx.closePath();
    ctx.fill();
    // Observation decks
    ctx.fillRect(ex - 44, groundY - 115, 88, 10);
    ctx.fillRect(ex - 26, groundY - 195, 52, 8);
    // Beacon at top
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(ex, groundY - 344, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = stage.buildingFar;

    // Arc de Triomphe
    const ax = baseX + 700;
    ctx.fillRect(ax - 55, groundY - 145, 110, 145);
    ctx.fillStyle = stage.skyBottom;
    ctx.beginPath();
    ctx.arc(ax, groundY - 45, 26, Math.PI, 0);
    ctx.lineTo(ax + 26, groundY);
    ctx.lineTo(ax - 26, groundY);
    ctx.fill();
    ctx.fillStyle = stage.buildingFar;
  } else if (stage.theme === 'tokyo') {
    // Mount Fuji in the far distance
    const fx = baseX + 260;
    ctx.fillStyle = '#312E81';
    ctx.beginPath();
    ctx.moveTo(fx - 210, groundY);
    ctx.lineTo(fx - 45, groundY - 220);
    ctx.lineTo(fx + 45, groundY - 220);
    ctx.lineTo(fx + 210, groundY);
    ctx.closePath();
    ctx.fill();
    // Snow cap
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(fx - 45, groundY - 220);
    ctx.lineTo(fx + 45, groundY - 220);
    ctx.lineTo(fx + 82, groundY - 170);
    ctx.lineTo(fx + 35, groundY - 184);
    ctx.lineTo(fx, groundY - 165);
    ctx.lineTo(fx - 38, groundY - 184);
    ctx.lineTo(fx - 82, groundY - 170);
    ctx.closePath();
    ctx.fill();

    // Tokyo Tower (iconic red/white truss silhouette)
    const tx = baseX + 670;
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.moveTo(tx - 52, groundY);
    ctx.lineTo(tx - 6, groundY - 330);
    ctx.lineTo(tx + 6, groundY - 330);
    ctx.lineTo(tx + 52, groundY);
    ctx.lineTo(tx + 24, groundY);
    ctx.lineTo(tx, groundY - 75);
    ctx.lineTo(tx - 24, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(tx - 28, groundY - 140, 56, 12);
    ctx.fillRect(tx - 16, groundY - 230, 32, 10);
  } else if (stage.theme === 'cairo') {
    // Great Pyramids of Giza
    const drawPyramid = (px: number, w: number, h: number, light: string, dark: string) => {
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.moveTo(px - w / 2, groundY);
      ctx.lineTo(px, groundY - h);
      ctx.lineTo(px + w * 0.14, groundY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(px, groundY - h);
      ctx.lineTo(px + w / 2, groundY);
      ctx.lineTo(px + w * 0.14, groundY);
      ctx.closePath();
      ctx.fill();
    };
    drawPyramid(baseX + 240, 320, 235, '#92400E', '#451A03');
    drawPyramid(baseX + 510, 260, 195, '#B45309', '#451A03');
    drawPyramid(baseX + 740, 175, 130, '#92400E', '#451A03');
  } else if (stage.theme === 'barcelona') {
    // Sagrada Família iconic spires
    const sx = baseX + 280;
    const spires = [
      { dx: -56, h: 245, w: 16 },
      { dx: -26, h: 285, w: 18 },
      { dx: 0, h: 332, w: 24 },
      { dx: 28, h: 285, w: 18 },
      { dx: 58, h: 245, w: 16 },
    ];
    ctx.fillRect(sx - 75, groundY - 125, 150, 125);
    for (const sp of spires) {
      ctx.beginPath();
      ctx.moveTo(sx + sp.dx - sp.w / 2, groundY - 120);
      ctx.quadraticCurveTo(sx + sp.dx - sp.w * 0.35, groundY - sp.h * 0.78, sx + sp.dx, groundY - sp.h);
      ctx.quadraticCurveTo(sx + sp.dx + sp.w * 0.35, groundY - sp.h * 0.78, sx + sp.dx + sp.w / 2, groundY - 120);
      ctx.closePath();
      ctx.fill();
    }

    // Torre Glòries bullet silhouette
    const gx = baseX + 630;
    ctx.beginPath();
    ctx.moveTo(gx - 28, groundY);
    ctx.lineTo(gx - 28, groundY - 175);
    ctx.quadraticCurveTo(gx - 26, groundY - 265, gx, groundY - 275);
    ctx.quadraticCurveTo(gx + 26, groundY - 265, gx + 28, groundY - 175);
    ctx.lineTo(gx + 28, groundY);
    ctx.closePath();
    ctx.fill();
    // Subtle Mediterranean illumination bands on Torre Glòries
    ctx.fillStyle = 'rgba(251, 146, 60, 0.35)';
    for (let r = 0; r < 6; r++) {
      ctx.fillRect(gx - 22, groundY - 150 + r * 22, 44, 4);
    }
    ctx.fillStyle = stage.buildingFar;

    // Montjuïc hill silhouette
    ctx.beginPath();
    ctx.moveTo(baseX + 740, groundY);
    ctx.quadraticCurveTo(baseX + 850, groundY - 125, baseX + 960, groundY);
    ctx.fill();
  }
}

function drawCitySkylineNear(
  ctx: CanvasRenderingContext2D,
  stage: StageConfig,
  baseX: number,
  groundY: number
): void {
  const heights = [110, 155, 90, 175, 130, 82, 162, 118, 145, 95, 168, 120];
  const width = 80;

  for (let i = 0; i < heights.length; i++) {
    const bx = baseX + i * width;
    const h = stage.theme === 'cairo' ? Math.round(heights[i] * 0.52) : heights[i];

    ctx.fillStyle = stage.buildingNear;
    ctx.fillRect(bx + 4, groundY - h, width - 8, h);

    // Subtle warm lit windows
    ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
    const cols = 3;
    const rows = Math.floor((h - 24) / 18);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((i + r * 3 + c * 7) % 3 !== 0) {
          ctx.fillRect(bx + 14 + c * 18, groundY - h + 14 + r * 18, 9, 8);
        }
      }
    }
  }
}

function drawHighways(
  ctx: CanvasRenderingContext2D,
  stage: StageConfig,
  grid: RoadGrid,
  cameraX: number,
  elapsed: number
): void {
  const halfW = VIEW_WIDTH / 2;
  const startWorldX = cameraX - halfW - TILE_SIZE * 2;
  const visibleTileCount = Math.ceil(VIEW_WIDTH / TILE_SIZE) + 5;
  const firstTileIdx = Math.floor(startWorldX / TILE_SIZE);

  for (let tier = 0; tier < TIER_COUNT; tier++) {
    const y = TIER_Y[tier];
    const row = grid.tiles[tier];

    for (let i = 0; i < visibleTileCount; i++) {
      const rawTile = firstTileIdx + i;
      const tileCol = ((rawTile % grid.worldTiles) + grid.worldTiles) % grid.worldTiles;
      const state = row[tileCol];
      if (state === 0) continue;

      const worldX = rawTile * TILE_SIZE;
      const sx = Math.round(worldX - cameraX + halfW);

      // Structural support pillar every 6 tiles for elevated tiers
      if (tier > 0 && tileCol % 6 === 0) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
        ctx.fillRect(sx + 10, y + ROAD_THICKNESS, 12, TIER_Y[0] - (y + ROAD_THICKNESS));
        ctx.fillStyle = 'rgba(71, 85, 105, 0.45)';
        ctx.fillRect(sx + 12, y + ROAD_THICKNESS, 3, TIER_Y[0] - (y + ROAD_THICKNESS));
      }

      // Steel highway deck underside
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(sx, y + ROAD_THICKNESS - 5, TILE_SIZE + 1, 7);

      // Asphalt surface or painted surface
      if (state === 2) {
        // Painted highway tile!
        ctx.fillStyle = stage.paintColor;
        ctx.fillRect(sx, y, TILE_SIZE + 1, ROAD_THICKNESS - 4);
        // Glossy top highlight
        ctx.fillStyle = stage.paintGlow;
        ctx.fillRect(sx, y, TILE_SIZE + 1, 3);
        // Crisp dark lane dash
        ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
        ctx.fillRect(sx + 6, y + 6, 16, 3);
      } else {
        // Unpainted asphalt
        ctx.fillStyle = stage.roadBase;
        ctx.fillRect(sx, y, TILE_SIZE + 1, ROAD_THICKNESS - 4);
        ctx.fillStyle = stage.roadBorder;
        ctx.fillRect(sx, y, TILE_SIZE + 1, 2.5);
        // White highway dashes
        ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.fillRect(sx + 6, y + 6, 16, 2.5);

        // If > 85% painted, gently pulse remaining unpainted tiles so player spots them effortlessly
        if (grid.paintedCount / grid.totalPaintable > 0.85) {
          const pulse = 0.18 + 0.2 * Math.sin(elapsed * 8);
          ctx.fillStyle = `rgba(250, 204, 21, ${pulse.toFixed(2)})`;
          ctx.fillRect(sx, y, TILE_SIZE + 1, ROAD_THICKNESS - 4);
        }
      }

      // Left / Right edge guardrail caps
      const prevCol = (tileCol - 1 + grid.worldTiles) % grid.worldTiles;
      const nextCol = (tileCol + 1) % grid.worldTiles;
      if (row[prevCol] === 0) {
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(sx, y - 3, 4, ROAD_THICKNESS + 2);
      }
      if (row[nextCol] === 0) {
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(sx + TILE_SIZE - 3, y - 3, 4, ROAD_THICKNESS + 2);
      }
    }
  }
}

function drawPlayerCar(
  ctx: CanvasRenderingContext2D,
  sx: number,
  y: number,
  player: PlayerCar,
  paintColor: string,
  elapsed: number
): void {
  if (player.invulnTimer > 0 && Math.floor(elapsed * 18) % 2 === 0 && !player.crashed) {
    return;
  }

  ctx.save();
  ctx.translate(sx, y - 16);

  if (player.crashed) {
    ctx.rotate(player.crashSpin);
  } else {
    // Subtle wheelie tilt when jumping upward or descending
    const tilt = player.grounded ? 0 : Math.max(-0.26, Math.min(0.2, player.vy * 0.00038)) * player.facing;
    ctx.rotate(tilt);

    // Quick 180-degree spin visual squeeze during U-turn
    const turnScaleX =
      player.turnTimer > 0
        ? Math.cos((player.turnTimer / 0.16) * Math.PI) * player.facing
        : player.facing;
    ctx.scale(turnScaleX === 0 ? 0.1 : turnScaleX, 1);
  }

  // Headlight beam
  if (!player.crashed) {
    const beamGrad = ctx.createLinearGradient(22, 0, 108, 0);
    beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.38)');
    beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(108, -14);
    ctx.lineTo(108, 16);
    ctx.closePath();
    ctx.fill();
  }

  // Paint glow under rear tire when grounded
  if (player.grounded && !player.crashed) {
    ctx.fillStyle = paintColor;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(-26, 13, 24, 3);
    ctx.globalAlpha = 1;
  }

  // Iconic Clarice compact hatchback silhouette (Honda City Turbo inspired)
  // Lower body red chassis
  ctx.fillStyle = '#DC2626';
  ctx.beginPath();
  ctx.roundRect(-24, -4, 48, 15, [5, 8, 3, 3]);
  ctx.fill();

  // White racing stripe along side
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(-22, 2, 44, 4);

  // Upper cabin hatchback roof
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.moveTo(-20, -4);
  ctx.lineTo(-14, -17);
  ctx.lineTo(8, -17);
  ctx.lineTo(18, -4);
  ctx.closePath();
  ctx.fill();

  // Windshield & side glass
  ctx.fillStyle = '#BAE6FD';
  ctx.beginPath();
  ctx.moveTo(-12, -14);
  ctx.lineTo(6, -14);
  ctx.lineTo(14, -4);
  ctx.lineTo(-15, -4);
  ctx.closePath();
  ctx.fill();

  // Window pillar & Clarice driver silhouette
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-3, -14, 2.5, 10);
  // Clarice helmet/hair silhouette inside cabin
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.arc(3, -9, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // Racing number square
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-8, -1, 13, 8);
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 7px "Silkscreen", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('85', -1.5, 5.5);

  // Headlight & taillight
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(21, -2, 4, 5);
  ctx.fillStyle = '#991B1B';
  ctx.fillRect(-25, -1, 3, 5);

  // Front & rear bumpers
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(21, 6, 5, 4);
  ctx.fillRect(-26, 6, 5, 4);

  // Rotating wheels
  drawWheel(ctx, -14, 11, 7, player.wheelAngle);
  drawWheel(ctx, 14, 11, 7, player.wheelAngle);

  ctx.restore();
}

function drawWheel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  angle: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-r * 0.5, 0);
  ctx.lineTo(r * 0.5, 0);
  ctx.moveTo(0, -r * 0.5);
  ctx.lineTo(0, r * 0.5);
  ctx.stroke();
  ctx.restore();
}

function drawPoliceCar(
  ctx: CanvasRenderingContext2D,
  sx: number,
  y: number,
  cop: PoliceCar,
  stage: StageConfig,
  elapsed: number
): void {
  ctx.save();
  ctx.translate(sx, y - 16);

  if (cop.state === 'LAUNCHED') {
    ctx.rotate(cop.spinAngle);
  } else if (cop.state === 'SPINNING') {
    // Classic comical horizontal spin in place!
    const spinScale = Math.cos(cop.spinAngle);
    ctx.scale(Math.abs(spinScale) < 0.14 ? 0.14 : spinScale, 1);
  } else {
    ctx.scale(cop.facing, 1);
  }

  // Cruiser sedan body
  ctx.fillStyle = stage.policePrimary;
  ctx.beginPath();
  ctx.roundRect(-25, -4, 50, 15, [4, 6, 3, 3]);
  ctx.fill();

  // White doors / secondary livery
  ctx.fillStyle = stage.policeSecondary;
  ctx.fillRect(-12, -3, 24, 13);

  // Sedan roof
  ctx.fillStyle = stage.policeSecondary;
  ctx.beginPath();
  ctx.moveTo(-16, -4);
  ctx.lineTo(-10, -15);
  ctx.lineTo(10, -15);
  ctx.lineTo(16, -4);
  ctx.closePath();
  ctx.fill();

  // Windows
  ctx.fillStyle = '#93C5FD';
  ctx.fillRect(-10, -13, 9, 8);
  ctx.fillRect(1, -13, 9, 8);

  // Flashing police siren lightbar
  const flash = Math.floor(elapsed * 12 + cop.sirenPhase) % 2 === 0;
  ctx.fillStyle = flash ? stage.policeLightLeft : stage.policeLightRight;
  ctx.fillRect(-5, -20, 10, 5);
  // Siren glow
  ctx.fillStyle = flash ? 'rgba(239, 68, 68, 0.42)' : 'rgba(59, 130, 246, 0.42)';
  ctx.beginPath();
  ctx.arc(0, -18, 12, 0, Math.PI * 2);
  ctx.fill();

  // Headlight
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(22, -1, 4, 4);

  // Wheels
  const spinSpeed = cop.state === 'PATROL' ? elapsed * 14 : elapsed * 26;
  drawWheel(ctx, -15, 11, 6.5, spinSpeed);
  drawWheel(ctx, 15, 11, 6.5, spinSpeed);

  ctx.restore();

  // Dizzy stars & prompt above spinning police car ("XOCA'L!" affordance via clear icon)
  if (cop.state === 'SPINNING') {
    for (let i = 0; i < 3; i++) {
      const a = elapsed * 8 + (i * Math.PI * 2) / 3;
      const starX = sx + Math.cos(a) * 18;
      const starY = y - 44 + Math.sin(a) * 5;
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(starX, starY, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawOilCanPickup(ctx: CanvasRenderingContext2D, sx: number, y: number): void {
  ctx.save();
  ctx.translate(sx, y - 13);

  // Subtle glow
  ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fill();

  // Classic red oil can tin
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.roundRect(-9, -10, 18, 22, 3);
  ctx.fill();

  // Gold band & cap
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(-9, -2, 18, 8);
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(-4, -14, 8, 4);

  // Oil label text
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 7px "Silkscreen", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('OIL', 0, 4.5);

  ctx.restore();
}

function drawOilProjectile(
  ctx: CanvasRenderingContext2D,
  sx: number,
  y: number,
  angle: number
): void {
  ctx.save();
  ctx.translate(sx, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(-7, -8, 14, 16);
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(-7, -2, 14, 5);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(-3, -11, 6, 3);
  ctx.restore();
}

function drawCat(
  ctx: CanvasRenderingContext2D,
  sx: number,
  y: number,
  cat: CatHazard,
  elapsed: number
): void {
  ctx.save();
  ctx.translate(sx, y);

  if (cat.phase === 'WARNING') {
    // Clear flashing caution indicator before cat pops out
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 22);
    ctx.fillStyle = `rgba(239, 68, 68, ${(0.35 + pulse * 0.55).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(-14, -18);
    ctx.lineTo(14, -18);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 16px "Silkscreen", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, -22);
    ctx.restore();
    return;
  }

  // Classic City Connection tuxedo cat ("Ojama Neko") holding red flag!
  // Tail
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(8, -8);
  ctx.quadraticCurveTo(18, -14, 15, -24);
  ctx.stroke();

  // Body
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.roundRect(-9, -19, 18, 19, 6);
  ctx.fill();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Head
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(0, -24, 9, 0, Math.PI * 2);
  ctx.fill();

  // Cat ears
  ctx.beginPath();
  ctx.moveTo(-8, -29);
  ctx.lineTo(-9, -38);
  ctx.lineTo(-2, -32);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, -29);
  ctx.lineTo(9, -38);
  ctx.lineTo(2, -32);
  ctx.fill();

  // Expressive eyes
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(-5, -26, 3.5, 3.5);
  ctx.fillRect(1.5, -26, 3.5, 3.5);

  // Waving Red Flag!
  const wave = Math.sin(cat.flagWave) * 5;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, -14);
  ctx.lineTo(-18 + wave * 0.4, -38);
  ctx.stroke();

  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.moveTo(-18 + wave * 0.4, -38);
  ctx.lineTo(-34 + wave, -33);
  ctx.lineTo(-16 + wave * 0.4, -27);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawBalloon(
  ctx: CanvasRenderingContext2D,
  sx: number,
  y: number,
  phase: number
): void {
  ctx.save();
  ctx.translate(sx, y);

  // String
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.quadraticCurveTo(Math.sin(phase * 2) * 4, 22, 0, 30);
  ctx.stroke();

  // Red balloon body
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-4, -4, 3, 5, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawSpikeHazard(
  ctx: CanvasRenderingContext2D,
  sx: number,
  y: number,
  spike: SpikeHazard,
  elapsed: number
): void {
  ctx.save();
  ctx.translate(sx, y);

  if (spike.phase === 'WARNING') {
    const blink = Math.floor(elapsed * 14) % 2 === 0;
    ctx.fillStyle = blink ? '#F59E0B' : '#EF4444';
    ctx.fillRect(-16, -4, 32, 4);
    ctx.restore();
    return;
  }

  // Metallic road spikes (3 sharp cones)
  for (let i = -1; i <= 1; i++) {
    const ox = i * 11;
    ctx.fillStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(ox - 5, 0);
    ctx.lineTo(ox, -16);
    ctx.lineTo(ox + 5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(ox - 1.5, -14, 3, 5);
  }
  ctx.restore();
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  stage: StageConfig,
  grid: RoadGrid,
  player: PlayerCar,
  police: PoliceCar[],
  elapsed: number
): void {
  const mapW = 320;
  const mapH = 42;
  const mapX = (VIEW_WIDTH - mapW) / 2;
  const mapY = 12;

  // Translucent dark radar container
  ctx.fillStyle = 'rgba(11, 17, 32, 0.82)';
  ctx.beginPath();
  ctx.roundRect(mapX - 8, mapY - 4, mapW + 16, mapH + 8, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const tileW = mapW / grid.worldTiles;
  const tierSpacing = mapH / TIER_COUNT;

  for (let tier = 0; tier < TIER_COUNT; tier++) {
    const row = grid.tiles[tier];
    // Top tier (3) at top of minimap, bottom tier (0) at bottom
    const my = mapY + (TIER_COUNT - 1 - tier) * tierSpacing + 4;
    for (let col = 0; col < grid.worldTiles; col++) {
      const state = row[col];
      if (state === 0) continue;
      if (state === 2) {
        ctx.fillStyle = stage.paintColor;
      } else {
        // Blink remaining unpainted segments gently when almost finished
        const nearDone = grid.paintedCount / grid.totalPaintable > 0.85;
        ctx.fillStyle =
          nearDone && Math.floor(elapsed * 6) % 2 === 0 ? '#FFFFFF' : '#475569';
      }
      ctx.fillRect(mapX + col * tileW, my, Math.ceil(tileW) + 0.5, 3);
    }
  }

  // Police markers on minimap
  for (const cop of police) {
    if (cop.state === 'LAUNCHED') continue;
    const px = mapX + (wrapCoord(cop.x, grid.worldWidth) / grid.worldWidth) * mapW;
    const py = mapY + ((cop.y - 120) / (TIER_Y[0] - 100)) * mapH;
    ctx.fillStyle = cop.state === 'SPINNING' ? '#FACC15' : '#60A5FA';
    ctx.fillRect(px - 2, Math.max(mapY, Math.min(mapY + mapH - 4, py - 2)), 4, 4);
  }

  // Player Clarice car marker (bright red with white border)
  const carPx = mapX + (wrapCoord(player.x, grid.worldWidth) / grid.worldWidth) * mapW;
  const carPy = mapY + ((player.y - 120) / (TIER_Y[0] - 100)) * mapH;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(carPx - 3.5, Math.max(mapY - 1, Math.min(mapY + mapH - 5, carPy - 3.5)), 7, 7);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(carPx - 2.5, Math.max(mapY, Math.min(mapY + mapH - 4, carPy - 2.5)), 5, 5);
}
