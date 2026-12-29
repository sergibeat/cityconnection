import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Music,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Heart,
  Droplet,
  Lock,
} from 'lucide-react';
import { arcadeAudio } from './game/audio';
import { CityConnectionEngine } from './game/engine';
import { STAGES, VIEW_HEIGHT, VIEW_WIDTH } from './game/stages';
import { GameScreenState, HudSnapshot } from './game/types';
import { TouchControls } from './components/TouchControls';

const TITLE_ART_SRC = '/src/assets/images/barcelona_arcade_80s_art_1798483712598.jpg';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  highScore: 0,
  bestStage: 1,
  lives: 3,
  oilCans: 3,
  balloons: 0,
  stageIndex: 0,
  loopNumber: 1,
  stageName: STAGES[0].name,
  stageCountry: STAGES[0].country,
  paintPercent: 0,
  paintedTiles: 0,
  totalTiles: 1,
  combo: 0,
  timeBonus: 5000,
  lastStageClearBonus: 0,
  lastStageName: STAGES[0].name,
  lastStageClearReason: 'PAINT',
  statusMessage: null,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<CityConnectionEngine | null>(null);

  const [screenState, setScreenState] = useState<GameScreenState>('TITLE_MENU');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState<boolean>(false);
  const [musicOn, setMusicOn] = useState<boolean>(true);
  const [scanlines, setScanlines] = useState<boolean>(true);
  const [artLoadError, setArtLoadError] = useState<boolean>(false);
  const [showTouchPad, setShowTouchPad] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    return coarse || window.innerWidth < 1024;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new CityConnectionEngine(
      canvas,
      (snapshot) => setHud(snapshot),
      (nextState) => setScreenState(nextState)
    );
    engineRef.current = engine;
    setHud(engine.getHudSnapshot());
    engine.startLoop();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      arcadeAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleToggleMusic = useCallback(() => {
    setMusicOn((prev) => {
      const next = !prev;
      arcadeAudio.setMusicEnabled(next);
      if (next && screenState === 'PLAYING') {
        arcadeAudio.startMusic(hud.stageIndex + (hud.loopNumber - 1) * 2);
      }
      return next;
    });
  }, [screenState, hud.stageIndex, hud.loopNumber]);

  const handleStartGame = useCallback(() => {
    engineRef.current?.startNewGame();
  }, []);

  const handleNextStage = useCallback(() => {
    engineRef.current?.advanceToNextStage();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleControlChange = useCallback(
    (control: 'left' | 'right' | 'up' | 'down' | 'fire', pressed: boolean) => {
      engineRef.current?.setControl(control, pressed);
    },
    []
  );

  // Keyboard bindings
  useEffect(() => {
    const mapCodeToControl = (code: string): 'left' | 'right' | 'up' | 'down' | 'fire' | null => {
      switch (code) {
        case 'ArrowLeft':
        case 'KeyA':
          return 'left';
        case 'ArrowRight':
        case 'KeyD':
          return 'right';
        case 'ArrowUp':
        case 'KeyW':
        case 'Space':
          return 'up';
        case 'ArrowDown':
        case 'KeyS':
          return 'down';
        case 'KeyZ':
        case 'KeyX':
        case 'KeyF':
        case 'KeyK':
        case 'ShiftLeft':
        case 'ShiftRight':
          return 'fire';
        default:
          return null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (screenState === 'PLAYING' || screenState === 'PAUSED') {
          e.preventDefault();
          engineRef.current?.togglePause();
        }
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (e.code === 'Enter') {
        if (screenState === 'TITLE_MENU') {
          e.preventDefault();
          engineRef.current?.startNewGame();
          return;
        }
        if (screenState === 'STAGE_CLEAR') {
          e.preventDefault();
          engineRef.current?.advanceToNextStage();
          return;
        }
        if (screenState === 'GAME_OVER') {
          e.preventDefault();
          engineRef.current?.startNewGame();
          return;
        }
      }

      const control = mapCodeToControl(e.code);
      if (control) {
        if (screenState === 'PLAYING' || screenState === 'STAGE_INTRO') {
          e.preventDefault();
        }
        engineRef.current?.setControl(control, true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const control = mapCodeToControl(e.code);
      if (control) {
        engineRef.current?.setControl(control, false);
      }
    };

    const onBlur = () => {
      engineRef.current?.clearControls();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [screenState, handleToggleMute]);

  const currentStageColor = STAGES[hud.stageIndex % STAGES.length].paintColor;

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col">
      {/* Compact top bar: Brand + Live Arcade Meters + Utility Controls */}
      <header className="border-b border-slate-800/90 bg-[#0F172A]/95">
        <div className="mx-auto flex w-full max-w-[1160px] items-center justify-between gap-6 px-4 py-3 sm:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={handleReturnToTitle}
            className="font-display text-xs sm:text-sm tracking-wide text-amber-300 hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer"
          >
            City Connection
          </button>

          {/* Unboxed Tabular Score & Progress Summary */}
          <div className="hidden md:flex items-center gap-6 text-sm text-slate-300">
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-slate-400">Score</span>
              <span className="font-mono-tabular text-base font-bold text-white">
                {hud.score.toLocaleString('en-US')}
              </span>
            </div>
            <span className="text-slate-700" aria-hidden="true">·</span>
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-slate-400">High Score</span>
              <span className="font-mono-tabular text-base font-bold text-amber-400">
                {hud.highScore.toLocaleString('en-US')}
              </span>
            </div>
            <span className="text-slate-700" aria-hidden="true">·</span>
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-slate-400">City</span>
              <span className="font-medium text-slate-100 whitespace-nowrap">
                {hud.stageName}
                {hud.loopNumber > 1 ? ` (Loop ${hud.loopNumber})` : ''}
              </span>
            </div>
          </div>

          {/* Audio & Pause Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleMusic}
              title={musicOn ? 'Mute music' : 'Enable music'}
              aria-label={musicOn ? 'Mute music' : 'Enable music'}
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                musicOn && !muted
                  ? 'border-slate-700 bg-slate-800/80 text-slate-100 hover:bg-slate-700'
                  : 'border-slate-800 bg-slate-900 text-slate-500 hover:text-slate-300'
              }`}
            >
              <Music className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Music</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? 'Unmute audio' : 'Mute audio'}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 transition-colors shrink-0"
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4" />}
            </button>

            {(screenState === 'PLAYING' || screenState === 'PAUSED') && (
              <button
                type="button"
                onClick={handleTogglePause}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-3.5 text-xs font-semibold text-slate-950 hover:bg-white transition-colors whitespace-nowrap shrink-0"
              >
                {screenState === 'PAUSED' ? (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Centered Arcade Cabinet Stage */}
      <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col justify-center px-4 py-4 sm:px-6 sm:py-5">
        {/* Live In-Game Status Strip (Above Canvas so it NEVER covers active highways) */}
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-5">
            {/* Lives */}
            <div className="flex items-center gap-1.5" aria-label={`Lives remaining: ${hud.lives}`}>
              <span className="text-slate-400">Lives</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.max(0, hud.lives) }).map((_, i) => (
                  <Heart key={i} className="h-4 w-4 fill-red-500 text-red-500" />
                ))}
                {hud.lives === 0 && <span className="font-mono-tabular text-slate-500">0</span>}
              </div>
            </div>

            <span className="text-slate-700" aria-hidden="true">·</span>

            {/* Oil Cans */}
            <div className="flex items-center gap-1.5" aria-label={`Oil cans: ${hud.oilCans}`}>
              <Droplet className="h-4 w-4 fill-amber-400 text-amber-400" />
              <span className="text-slate-400">Oil</span>
              <span className="font-mono-tabular font-bold text-amber-300">{hud.oilCans}</span>
            </div>

            <span className="text-slate-700" aria-hidden="true">·</span>

            {/* Balloons progress toward City Warp */}
            <div className="hidden sm:flex items-center gap-1.5">
              <span className="text-slate-400">Balloons</span>
              <span className="font-mono-tabular font-semibold text-red-400">{hud.balloons}/3</span>
            </div>

            {/* Mobile Score */}
            <div className="flex md:hidden items-center gap-1.5">
              <span className="text-slate-400">Score</span>
              <span className="font-mono-tabular font-bold text-white">
                {hud.score.toLocaleString('en-US')}
              </span>
            </div>
          </div>

          {/* Highway Paint Progress Meter */}
          <div className="flex items-center gap-3">
            {hud.statusMessage && screenState === 'PLAYING' && (
              <span className="hidden lg:inline text-xs font-medium text-amber-300">
                {hud.statusMessage}
              </span>
            )}
            <div className="flex items-center gap-2.5">
              <span className="text-xs text-slate-400 whitespace-nowrap">Highway painted</span>
              <div className="h-2 w-28 sm:w-36 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${hud.paintPercent}%`,
                    backgroundColor: currentStageColor,
                  }}
                />
              </div>
              <span className="font-mono-tabular w-10 text-right font-bold text-slate-100">
                {hud.paintPercent}%
              </span>
            </div>
          </div>
        </div>

        {/* Arcade Screen Viewport */}
        <div className="relative w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-2xl shadow-black/50">
          <div
            className={`relative aspect-[16/9] w-full ${
              screenState !== 'PLAYING' && screenState !== 'STAGE_INTRO'
                ? 'min-h-[380px] sm:min-h-0'
                : ''
            }`}
          >
            <canvas
              ref={canvasRef}
              width={VIEW_WIDTH}
              height={VIEW_HEIGHT}
              className="block h-full w-full"
            />

            {/* Optional subtle CRT scanline overlay */}
            {scanlines && (
              <div
                className="arcade-scanlines pointer-events-none absolute inset-0 opacity-45"
                aria-hidden="true"
              />
            )}

            {/* TITLE MENU OVERLAY */}
            {screenState === 'TITLE_MENU' && (
              <div className="absolute inset-0 flex flex-col justify-between overflow-hidden bg-slate-950">
                {/* Generated retro arcade artwork with measured dark contrast scrim */}
                {!artLoadError ? (
                  <img
                    src={TITLE_ART_SRC}
                    alt="1980s arcade illustration of City Connection in Barcelona with a red hatchback leaping across highways before the Sagrada Familia sunset skyline"
                    referrerPolicy="no-referrer"
                    onError={() => setArtLoadError(true)}
                    className="absolute inset-0 h-full w-full scale-[1.03] object-cover object-center opacity-75"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-950 to-amber-950/60" />
                )}

                <div
                  className="absolute inset-0 bg-gradient-to-r from-[#0B1120]/95 via-[#0B1120]/80 to-[#0B1120]/45"
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#0B1120]/95 via-transparent to-[#0B1120]/50"
                  aria-hidden="true"
                />

                {/* Title Content */}
                <div className="relative z-10 flex h-full flex-col justify-between p-5 sm:p-8 lg:p-10">
                  <div className="max-w-2xl">
                    <p className="font-mono-tabular text-xs sm:text-sm text-amber-400">
                      1985 Arcade Classic · Web Edition
                    </p>
                    <h1
                      className="font-display arcade-title-shadow mt-2.5 text-2xl sm:text-4xl lg:text-[2.65rem] text-white leading-[1.24]"
                      style={{ textWrap: 'balance' }}
                    >
                      City Connection
                    </h1>
                    <p className="mt-3.5 max-w-md text-sm sm:text-base text-slate-200 leading-relaxed">
                      Race across elevated highways around the world and paint 100% of the asphalt.
                      Jump over cats, toss oil cans at police cruisers, and ram them while they spin.
                    </p>
                  </div>

                  {/* Sequential World Tour unlock progress + Start button */}
                  <div className="flex flex-col gap-4">
                    <div>
                      <p className="font-mono-tabular mb-1.5 text-[11px] text-slate-400">
                        World Tour · Unlock each city as you advance
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                        {STAGES.map((stage, idx) => {
                          const unlocked = idx + 1 <= hud.bestStage;
                          return (
                            <React.Fragment key={stage.id}>
                              {idx > 0 && (
                                <span aria-hidden="true" className="text-slate-600">
                                  →
                                </span>
                              )}
                              <span
                                className={`font-mono-tabular inline-flex items-center gap-1 whitespace-nowrap ${
                                  unlocked ? 'text-amber-200' : 'text-slate-500'
                                }`}
                              >
                                {!unlocked && <Lock className="h-3 w-3 text-slate-600" aria-hidden="true" />}
                                <span>
                                  {stage.id}. {unlocked ? stage.name : 'Locked'}
                                </span>
                              </span>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <button
                        type="button"
                        onClick={handleStartGame}
                        className="font-mono-tabular inline-flex h-11 items-center gap-2 rounded-lg bg-red-600 px-6 text-sm font-bold text-white shadow-lg shadow-red-950/50 hover:bg-red-500 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>Start Game</span>
                      </button>

                      <div className="flex items-center gap-3 text-xs text-slate-300">
                        <span>
                          High Score:{' '}
                          <strong className="font-mono-tabular text-amber-400">
                            {hud.highScore.toLocaleString('en-US')}
                          </strong>
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span>
                          Best Stage:{' '}
                          <strong className="font-mono-tabular text-white">{hud.bestStage}</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STAGE INTRO BANNER */}
            {screenState === 'STAGE_INTRO' && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px]">
                <div className="text-center px-6 py-5">
                  <p className="font-mono-tabular text-xs sm:text-sm text-amber-400">
                    Stage {(hud.loopNumber - 1) * STAGES.length + hud.stageIndex + 1} · {hud.stageCountry}
                  </p>
                  <h2 className="font-display arcade-title-shadow mt-3 text-2xl sm:text-4xl text-white">
                    {hud.stageName}
                  </h2>
                  <p className="font-mono-tabular mt-3 text-xs sm:text-sm text-slate-200">
                    Paint every highway. Get ready!
                  </p>
                </div>
              </div>
            )}

            {/* PAUSE MODAL */}
            {screenState === 'PAUSED' && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4">
                <div className="w-full max-w-sm rounded-xl border border-slate-800 bg-[#111827] p-6 text-center">
                  <h2 className="font-display text-lg sm:text-xl text-white">Game Paused</h2>
                  <p className="font-mono-tabular mt-2 text-xs text-slate-400">
                    {hud.stageName} · {hud.paintPercent}% painted
                  </p>
                  <div className="mt-6 flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={handleTogglePause}
                      className="font-mono-tabular inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-5 text-sm font-bold text-white hover:bg-red-500 transition-colors cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Resume</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStartGame}
                      className="font-mono-tabular inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-4 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Restart Game</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReturnToTitle}
                      className="font-mono-tabular inline-flex h-10 w-full items-center justify-center rounded-lg px-4 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      Main Menu
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STAGE CLEAR MODAL */}
            {screenState === 'STAGE_CLEAR' && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/75 backdrop-blur-[2px] p-4">
                <div className="w-full max-w-md rounded-xl border border-slate-700/80 bg-[#111827]/95 p-6 text-center">
                  <p className="font-mono-tabular text-xs text-emerald-400">
                    {hud.lastStageClearReason === 'WARP'
                      ? 'City Warp with 3 Balloons!'
                      : '100% highway painted'}
                  </p>
                  <h2 className="font-display mt-2.5 text-lg sm:text-2xl text-white leading-snug">
                    {hud.lastStageClearReason === 'WARP'
                      ? 'Warping to Next City!'
                      : `${hud.lastStageName} Cleared`}
                  </h2>

                  <div className="mt-5 grid grid-cols-2 gap-3 border-y border-slate-800 py-4 text-left">
                    <div>
                      <p className="text-xs text-slate-400">Stage Bonus</p>
                      <p className="font-mono-tabular mt-0.5 text-lg font-bold text-amber-400">
                        +{hud.lastStageClearBonus.toLocaleString('en-US')}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Total Score</p>
                      <p className="font-mono-tabular mt-0.5 text-lg font-bold text-white">
                        {hud.score.toLocaleString('en-US')}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleNextStage}
                      className="font-mono-tabular inline-flex h-11 items-center gap-2 rounded-lg bg-red-600 px-6 text-sm font-bold text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Next City</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* GAME OVER MODAL */}
            {screenState === 'GAME_OVER' && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/85 backdrop-blur-xs p-4">
                <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 text-center">
                  <p className="font-mono-tabular text-xs text-red-400">Game Over</p>
                  <h2 className="font-display mt-2.5 text-lg sm:text-2xl text-white leading-snug">
                    Busted by the Police
                  </h2>
                  <p className="mt-2 text-sm text-slate-400">
                    Reached {hud.stageName} ({hud.paintPercent}% painted)
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-3 border-y border-slate-800 py-4 text-left">
                    <div>
                      <p className="text-xs text-slate-400">Final Score</p>
                      <p className="font-mono-tabular mt-0.5 text-xl font-bold text-white">
                        {hud.score.toLocaleString('en-US')}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">High Score</p>
                      <p className="font-mono-tabular mt-0.5 text-xl font-bold text-amber-400">
                        {hud.highScore.toLocaleString('en-US')}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleStartGame}
                      className="font-mono-tabular inline-flex h-11 items-center gap-2 rounded-lg bg-red-600 px-6 text-sm font-bold text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Play Again</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReturnToTitle}
                      className="font-mono-tabular inline-flex h-11 items-center rounded-lg border border-slate-700 bg-slate-800/80 px-4 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Main Menu
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Ergonomic Touch Arcade Gamepad (auto-enabled on phones/tablets, toggleable on desktop) */}
        {showTouchPad && (screenState === 'PLAYING' || screenState === 'STAGE_INTRO') && (
          <TouchControls oilCans={hud.oilCans} onControlChange={handleControlChange} />
        )}

        {/* Concise Controls Reference & Utility Toggles */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
          <div className="hidden sm:flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span>
              <strong className="font-mono-tabular text-slate-200">← / →</strong> Turn
            </span>
            <span aria-hidden="true" className="text-slate-700">·</span>
            <span>
              <strong className="font-mono-tabular text-slate-200">↑ / Space</strong> Jump (through gaps)
            </span>
            <span aria-hidden="true" className="text-slate-700">·</span>
            <span>
              <strong className="font-mono-tabular text-slate-200">X / Z / Shift</strong> Throw Oil
            </span>
            <span aria-hidden="true" className="text-slate-700">·</span>
            <span>
              <strong className="font-mono-tabular text-slate-200">P</strong> Pause
            </span>
          </div>

          <div className="flex items-center gap-4 ml-auto">
            <button
              type="button"
              onClick={() => setShowTouchPad((prev) => !prev)}
              className="text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Touch Pad: {showTouchPad ? 'On' : 'Off'}
            </button>
            <span aria-hidden="true" className="text-slate-700">·</span>
            <button
              type="button"
              onClick={() => setScanlines((s) => !s)}
              className="text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              CRT Effect: {scanlines ? 'On' : 'Off'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
