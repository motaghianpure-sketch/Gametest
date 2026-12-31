import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Anchor,
  ArrowUp,
  Camera,
  CloudRain,
  Coins,
  Crosshair,
  Flag,
  Flame,
  Heart,
  LifeBuoy,
  Maximize2,
  Music,
  Pause,
  Rocket,
  ShieldCheck,
  Skull,
  Smile,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { HudUpdatePayload, TrackedSpeechCloud } from '../game/IceArenaEngine.ts';
import {
  ARENA_RADIUS,
  CameraMode,
  GameSettings,
  HeroStyle,
  SUDO_PER_LEVEL,
  TARGET_FLAG_CAPTURES,
  TEAM_META,
  WIN_SUDO_GOAL,
  VoiceEmote,
  formatPersianNumber,
  getHeroPreset,
  getHookUpgradePreset,
  getMysticPowerPreset,
  getSpecialWeaponPreset,
} from '../shared/types.ts';

interface GameHudProps {
  hud: HudUpdatePayload;
  speechClouds: TrackedSpeechCloud[];
  cloudElsRef: React.MutableRefObject<Map<number, HTMLDivElement>>;
  settings: GameSettings;
  cameraMode: CameraMode;
  musicMuted: boolean;
  sfxMuted: boolean;
  onToggleCameraMode: () => void;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onPause: () => void;
  onTouchMove: (x: number, z: number) => void;
  onAimStick: (x: number, z: number, active: boolean, tapSwing?: boolean) => void;
  onAction: (action: 'swing' | 'smash' | 'dash' | 'hook' | 'mystic' | 'rally' | 'jump') => void;
  onBoostHeld: (held: boolean) => void;
  onOrbitCamera?: (deltaYaw: number, deltaPitch: number) => void;
  onEmote: (emote: VoiceEmote) => void;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${formatPersianNumber(m)}:${rem < 10 ? '۰' : ''}${formatPersianNumber(rem)}`;
}

function getSpecialShortLabel(style: HeroStyle, customSpecial?: Exclude<HeroStyle, 'custom'>): string {
  const eff = style === 'custom' ? customSpecial ?? 'viking' : style;
  if (eff === 'viking') return 'آجر';
  if (eff === 'crown') return 'عقاب';
  if (eff === 'beanie') return 'تندباد';
  if (eff === 'commander') return 'چاقو';
  if (eff === 'butcher') return 'ساطور';
  if (eff === 'zoleikha') return 'قیچی';
  if (eff === 'rostam') return 'شعله';
  if (eff === 'shahin') return 'تک‌تیر';
  if (eff === 'gholam') return 'مذاب';
  if (eff === 'parisa') return 'سایه';
  if (eff === 'pir_jadoo') return 'آذرخش';
  if (eff === 'cyrus') return 'طوفان';
  if (eff === 'bahram') return 'شکار';
  if (eff === 'soghra') return 'گردباد';
  if (eff === 'simorgh') return 'سیمرغ';
  if (eff === 'zahhak') return 'مارها';
  if (eff === 'arash') return 'تیرنور';
  if (eff === 'farhad_kuh') return 'پتک';
  if (eff === 'kaveh_ahan') return 'سندان';
  if (eff === 'gordafarid') return 'نیزه';
  if (eff === 'esfandiar') return 'رویین';
  if (eff === 'sohrab') return 'رعد';
  if (eff === 'div_sefid') return 'تاریکی';
  return 'کبوتر';
}

export function GameHud({
  hud,
  speechClouds,
  cloudElsRef,
  settings,
  cameraMode,
  musicMuted,
  sfxMuted,
  onToggleCameraMode,
  onToggleMusic,
  onToggleSfx,
  onPause,
  onTouchMove,
  onAimStick,
  onAction,
  onBoostHeld,
  onOrbitCamera,
  onEmote,
}: GameHudProps) {
  const { snapshot, localPlayerId, heartPulse, indicators, speakerFeed = [] } = hud;
  const ruleMode = snapshot.ruleMode ?? 'classic';
  const me = snapshot.fighters.find((f) => f.id === localPlayerId);
  const myPreset = me ? getHeroPreset(me.style, me.customHero) : null;
  const mySpecialWeapon = me ? getSpecialWeaponPreset(me.specialWeaponId) : null;
  const myHookPreset = me ? getHookUpgradePreset(me.hookUpgrade) : null;
  const myMysticPreset = me ? getMysticPowerPreset(me.mysticPower ?? myPreset?.mysticPower) : null;
  const mountedTurret =
    me?.mountedTurretId && snapshot.turret?.active && snapshot.turret.mountedById === me.id
      ? snapshot.turret
      : null;

  const isNativeAndroid = Boolean(
    (window as unknown as { NativeApp?: { isNativeAndroid?: () => boolean } }).NativeApp?.isNativeAndroid?.()
  );

  const handleToggleFullscreen = () => {
    try {
      const docEl = document.documentElement;
      if (!document.fullscreenElement) {
        void docEl.requestFullscreen?.().catch(() => {});
      } else {
        void document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // Optional on desktop/iOS
    }
  };

  const hpRatio = me ? Math.max(0, Math.min(1, me.hp / Math.max(1, me.maxHp))) : 1;
  const staRatio = me ? Math.max(0, Math.min(1, me.stamina / Math.max(1, me.maxStamina))) : 1;
  const sudoTowardNext = me ? me.totalSudoEarned % SUDO_PER_LEVEL : 0;
  const sudoProgress = (sudoTowardNext / SUDO_PER_LEVEL) * 100;
  const isLowHp = me ? me.alive && hpRatio < 0.36 : false;

  // Left Movement Joystick state + 3-second auto-hide inactivity timer
  const moveOrigin = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const [moveKnob, setMoveKnob] = useState({ x: 0, y: 0, active: false });
  const [moveHidden, setMoveHidden] = useState(false);
  const moveIdleTimer = useRef<number | null>(null);

  // Right Directional Attack Joystick state + 3-second auto-hide inactivity timer
  const aimOrigin = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const [aimKnob, setAimKnob] = useState({ x: 0, y: 0, active: false, angleDeg: 0 });
  const [aimHidden, setAimHidden] = useState(false);
  const aimIdleTimer = useRef<number | null>(null);

  const scheduleMoveHide = useCallback(() => {
    if (moveIdleTimer.current !== null) window.clearTimeout(moveIdleTimer.current);
    moveIdleTimer.current = window.setTimeout(() => {
      if (!moveOrigin.current) setMoveHidden(true);
    }, 3000);
  }, []);

  const scheduleAimHide = useCallback(() => {
    if (aimIdleTimer.current !== null) window.clearTimeout(aimIdleTimer.current);
    aimIdleTimer.current = window.setTimeout(() => {
      if (!aimOrigin.current) setAimHidden(true);
    }, 3000);
  }, []);

  useEffect(() => {
    scheduleMoveHide();
    scheduleAimHide();
    return () => {
      if (moveIdleTimer.current !== null) window.clearTimeout(moveIdleTimer.current);
      if (aimIdleTimer.current !== null) window.clearTimeout(aimIdleTimer.current);
    };
  }, [scheduleMoveHide, scheduleAimHide]);

  const handleMoveStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (moveIdleTimer.current !== null) window.clearTimeout(moveIdleTimer.current);
    setMoveHidden(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    moveOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      pointerId: e.pointerId,
    };
    updateMoveStick(e.clientX, e.clientY);
  };

  const updateMoveStick = (cx: number, cy: number) => {
    if (!moveOrigin.current) return;
    const dx = cx - moveOrigin.current.x;
    const dy = cy - moveOrigin.current.y;
    const maxR = 48;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const kx = dist > 1 ? (dx / dist) * clamped : 0;
    const ky = dist > 1 ? (dy / dist) * clamped : 0;
    setMoveKnob({ x: kx, y: ky, active: true });
    onTouchMove(kx / maxR, ky / maxR);
  };

  const handleMoveMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!moveOrigin.current || moveOrigin.current.pointerId !== e.pointerId) return;
    e.stopPropagation();
    updateMoveStick(e.clientX, e.clientY);
  };

  const handleMoveEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!moveOrigin.current || moveOrigin.current.pointerId !== e.pointerId) return;
    moveOrigin.current = null;
    setMoveKnob({ x: 0, y: 0, active: false });
    onTouchMove(0, 0);
    scheduleMoveHide();
  };

  const handleAimStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (aimIdleTimer.current !== null) window.clearTimeout(aimIdleTimer.current);
    setAimHidden(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    aimOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      pointerId: e.pointerId,
    };
    updateAimStick(e.clientX, e.clientY, true);
  };

  const updateAimStick = (cx: number, cy: number, tapSwing = false) => {
    if (!aimOrigin.current) return;
    const dx = cx - aimOrigin.current.x;
    const dy = cy - aimOrigin.current.y;
    const maxR = 46;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const kx = dist > 1 ? (dx / dist) * clamped : 0;
    const ky = dist > 1 ? (dy / dist) * clamped : 0;
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    setAimKnob({ x: kx, y: ky, active: true, angleDeg });
    onAimStick(kx / maxR, ky / maxR, true, tapSwing);
  };

  const handleAimMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!aimOrigin.current || aimOrigin.current.pointerId !== e.pointerId) return;
    e.stopPropagation();
    updateAimStick(e.clientX, e.clientY, false);
  };

  const handleAimEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!aimOrigin.current || aimOrigin.current.pointerId !== e.pointerId) return;
    aimOrigin.current = null;
    setAimKnob({ x: 0, y: 0, active: false, angleDeg: 0 });
    onAimStick(0, 0, false, false);
    scheduleAimHide();
  };

  // Opposite-finger / multi-touch 3D Camera Orbit Layer (active in third_person mode!)
  const camDragRef = useRef<{ pointerId: number; lastX: number; lastY: number } | null>(null);
  const handleCamDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camDragRef.current) return;
    if (
      moveOrigin.current?.pointerId === e.pointerId ||
      aimOrigin.current?.pointerId === e.pointerId
    ) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    camDragRef.current = {
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
    };
  };
  const handleCamDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!camDragRef.current || camDragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - camDragRef.current.lastX;
    const dy = e.clientY - camDragRef.current.lastY;
    camDragRef.current.lastX = e.clientX;
    camDragRef.current.lastY = e.clientY;
    onOrbitCamera?.(dx * 0.0072, dy * 0.0044);
  };
  const handleCamDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!camDragRef.current || camDragRef.current.pointerId !== e.pointerId) return;
    camDragRef.current = null;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none">
      {/* Full-Screen Opposite-Finger Touch-Drag Camera Orbit Surface (Third-Person 3D Only) */}
      {cameraMode === 'third_person' && !snapshot.winner && !mountedTurret && (
        <div
          onPointerDown={handleCamDragStart}
          onPointerMove={handleCamDragMove}
          onPointerUp={handleCamDragEnd}
          onPointerCancel={handleCamDragEnd}
          style={{ touchAction: 'none' }}
          className="pointer-events-auto fixed inset-0 z-0"
          aria-label="کشیدن برای چرخش دوربین سه‌بعدی"
        />
      )}

      {/* Subtle Dreamy Ambient Frost/Glow Rim Vignette (GPU-free radial gradient) */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            snapshot.realm === 'volcano'
              ? 'radial-gradient(ellipse at center, rgba(0,0,0,0) 64%, rgba(249,115,22,0.14) 92%, rgba(251,146,60,0.24) 100%)'
              : snapshot.realm === 'crystal_forest'
                ? 'radial-gradient(ellipse at center, rgba(0,0,0,0) 64%, rgba(74,222,128,0.12) 92%, rgba(167,243,208,0.22) 100%)'
                : snapshot.realm === 'candy_land'
                  ? 'radial-gradient(ellipse at center, rgba(0,0,0,0) 64%, rgba(244,114,182,0.14) 92%, rgba(251,207,232,0.24) 100%)'
                  : snapshot.realm === 'graveyard'
                    ? 'radial-gradient(ellipse at center, rgba(0,0,0,0) 60%, rgba(168,85,247,0.16) 91%, rgba(88,28,135,0.28) 100%)'
                    : snapshot.realm === 'desert'
                      ? 'radial-gradient(ellipse at center, rgba(0,0,0,0) 64%, rgba(234,179,8,0.14) 92%, rgba(253,224,71,0.24) 100%)'
                      : snapshot.realm === 'storm_temple'
                        ? 'radial-gradient(ellipse at center, rgba(0,0,0,0) 60%, rgba(56,189,248,0.16) 90%, rgba(14,116,144,0.3) 100%)'
                        : snapshot.realm === 'world_war'
                          ? 'radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(239,68,68,0.15) 90%, rgba(120,53,15,0.32) 100%)'
                          : 'radial-gradient(ellipse at center, rgba(0,0,0,0) 62%, rgba(125,211,252,0.16) 91%, rgba(186,230,253,0.3) 100%)',
        }}
      />

      {/* Crisp Pixel Frost Corner Crystals */}
      <svg
        className="pointer-events-none fixed top-0 left-0 w-32 h-32 opacity-30"
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M0 24 L26 24 L40 10 M18 0 L18 42 L6 54 M0 52 L14 38 M34 0 L22 12 M48 0 L34 14 L52 14"
          stroke="#bae6fd"
          strokeWidth="1.5"
          strokeLinecap="square"
        />
      </svg>
      <svg
        className="pointer-events-none fixed top-0 right-0 w-32 h-32 opacity-30 scale-x-[-1]"
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M0 24 L26 24 L40 10 M18 0 L18 42 L6 54 M0 52 L14 38 M34 0 L22 12 M48 0 L34 14 L52 14"
          stroke="#bae6fd"
          strokeWidth="1.5"
          strokeLinecap="square"
        />
      </svg>

      {/* Synchronized Low-HP Crimson Heartbeat Vignette */}
      {heartPulse > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 transition-opacity duration-75"
          style={{
            opacity: Math.min(0.92, heartPulse * 0.9),
            background:
              'radial-gradient(circle at center, rgba(220,38,38,0) 42%, rgba(185,28,28,0.48) 78%, rgba(153,27,27,0.88) 100%)',
          }}
        />
      )}

      {/* On-Screen Plain Name & Distance Indicators (No Box/Frame) */}
      {settings.showIndicators &&
        !snapshot.winner &&
        indicators.map((ind) => {
          const deg = (ind.angleRad * 180) / Math.PI;
          const isEnemy = ind.kind === 'enemy';
          const isTurret = ind.kind === 'turret';
          const textClass = isEnemy
            ? 'text-rose-200'
            : isTurret
              ? 'text-amber-200'
              : 'text-teal-200';
          const arrowColor = isEnemy ? '#fb7185' : isTurret ? '#fbbf24' : '#2dd4bf';
          return (
            <div
              key={ind.id}
              style={{
                left: `${ind.xPct}%`,
                top: `${ind.yPct}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className="pointer-events-none fixed z-20 flex flex-col items-center gap-0.5"
            >
              <div
                className={`flex items-center gap-1 text-[11px] font-black whitespace-nowrap tabular-nums-fa [text-shadow:0_1px_0_#000,0_-1px_0_#000,1px_0_0_#000,-1px_0_0_#000,0_2px_4px_rgba(0,0,0,0.95)] ${textClass}`}
              >
                {isTurret && <Crosshair className="h-3 w-3 text-amber-300 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]" />}
                <span className="max-w-[82px] truncate">{ind.label}</span>
                <span className="opacity-90">{formatPersianNumber(ind.distance)}م</span>
              </div>
              {/* Crisp Directional Pointer Triangle */}
              <div
                style={{ transform: `rotate(${deg}deg)` }}
                className="flex items-center justify-center h-3 w-3 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
              >
                <div
                  style={{
                    width: 0,
                    height: 0,
                    borderTop: '4px solid transparent',
                    borderBottom: '4px solid transparent',
                    borderLeft: `8px solid ${arrowColor}`,
                  }}
                />
              </div>
            </div>
          );
        })}

      {/* Head-Tracked Non-Overlapping Pixel-Art Speech Clouds (ONLY in-game notification style!) */}
      {speechClouds.map((c) => (
        <div
          key={c.id}
          ref={(el) => {
            if (el) cloudElsRef.current.set(c.id, el);
            else cloudElsRef.current.delete(c.id);
          }}
          className="speech-cloud-tracked z-30 flex flex-col items-center"
          style={{
            transform: `translate3d(${c.sx}px, ${c.sy}px, 0) translate(-50%, -100%) scale(${c.scale})`,
            opacity: c.visible ? c.opacity : 0,
          }}
        >
          {/* Fluffy Pixel-Art Cloud Top Puffs */}
          <div className="flex items-end justify-center gap-1 -mb-[2px]">
            <span className="block h-[5px] w-3 bg-[#f8fbff] border-t-2 border-x-2 border-slate-900" />
            <span className="block h-[8px] w-5 bg-[#f8fbff] border-t-2 border-x-2 border-slate-900" />
            <span className="block h-[5px] w-3 bg-[#f8fbff] border-t-2 border-x-2 border-slate-900" />
          </div>

          {/* Crisp Stepped Pixel Cloud Body with Pixel Font */}
          <div
            className="relative flex items-center gap-1.5 bg-[#f8fbff] px-2.5 py-1 text-slate-950 whitespace-nowrap"
            style={{
              boxShadow:
                '0 -2px 0 0 #0f172a, 0 2px 0 0 #0f172a, -2px 0 0 0 #0f172a, 2px 0 0 0 #0f172a, -4px 2px 0 0 #f8fbff, 4px 2px 0 0 #f8fbff, -6px 2px 0 0 #0f172a, 6px 2px 0 0 #0f172a, 0 5px 0 0 rgba(15,23,42,0.38)',
            }}
          >
            <span
              className="inline-block h-2 w-2 shrink-0 border border-slate-900"
              style={{ backgroundColor: c.color }}
            />
            <span className="font-pixel-fa text-[17px] sm:text-[19px] font-bold leading-none text-slate-950">
              {c.text}
            </span>
          </div>

          {/* Pixel Cloud Tail Stepping Down to Speaker's Head */}
          <div className="flex flex-col items-center mt-[2px]">
            <span className="block h-[5px] w-[10px] bg-[#f8fbff] border-x-2 border-b-2 border-slate-900" />
            <span className="block h-[4px] w-[5px] mt-[2px] bg-[#f8fbff] border-2 border-slate-900" />
          </div>
        </div>
      ))}

      {/* TOP EDGE: Minimal Icon-Based Vitals (Right), Compact Scoreboard (Center), Mini-Radar (Left) */}
      <div className="hud-top-bar relative z-10 flex items-start justify-between gap-2 p-2.5 sm:p-3.5">
        {/* Top-Right in RTL: Minimal Icon-Based Player Vitals + Tiny Menu/Audio Icons */}
        <div className="flex flex-col gap-1.5 items-start">
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              onClick={onPause}
              aria-label="توقف بازی"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/65 border border-sky-200/20 text-sky-100 hover:bg-sky-900/80 transition cursor-pointer"
            >
              <Pause className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleMusic}
              aria-label="موسیقی بازی"
              title="قطع/وصل موسیقی بازی"
              className={`flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/65 border border-sky-200/20 transition cursor-pointer ${
                musicMuted ? 'text-slate-500' : 'text-amber-300 hover:bg-sky-900/80'
              }`}
            >
              <Music className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleSfx}
              aria-label="افکت صوتی"
              className={`flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/65 border border-sky-200/20 transition cursor-pointer ${
                sfxMuted ? 'text-slate-500' : 'text-sky-200 hover:bg-sky-900/80'
              }`}
            >
              {sfxMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onToggleCameraMode}
              title="تغییر دوربین: سه‌بعدی سوم‌شخص / نمای بالا (کلید V)"
              aria-label="تغییر حالت دوربین"
              className={`flex h-8 items-center gap-1 rounded-full border px-2.5 text-[10px] font-black transition cursor-pointer ${
                cameraMode === 'third_person'
                  ? 'bg-sky-400/90 border-white text-slate-950 shadow-[0_2px_10px_rgba(56,189,248,0.45)]'
                  : 'bg-slate-950/65 border-sky-200/25 text-sky-200 hover:bg-sky-900/80'
              }`}
            >
              <Camera className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xs:inline">
                {cameraMode === 'third_person' ? 'سوم‌شخص' : 'دوربین ۳بعدی'}
              </span>
            </button>
            {!isNativeAndroid && (
              <button
                type="button"
                onClick={handleToggleFullscreen}
                aria-label="تمام‌صفحه"
                title="حالت تمام‌صفحه"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/65 border border-sky-200/20 text-sky-200 hover:bg-sky-900/80 transition cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {me && myPreset && (
            <div className="flex items-start gap-2 pt-0.5 tabular-nums-fa drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
              {/* Active Hero Mini Portrait (tap to pause & switch hero anytime!) */}
              <button
                type="button"
                onClick={onPause}
                title={`قهرمان فعال: ${myPreset.titleFa} (برای تغییر کاراکتر بزنید)`}
                className="pointer-events-auto relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border-2 border-amber-300/75 bg-slate-950/80 shadow-[0_0_12px_rgba(56,189,248,0.35)] hover:scale-105 transition cursor-pointer"
              >
                <img
                  src={myPreset.portraitUrl}
                  alt={myPreset.titleFa}
                  referrerPolicy="no-referrer"
                  className={`h-full w-full object-cover object-top ${!me.alive ? 'opacity-45 grayscale' : ''}`}
                />
                {!me.alive && !snapshot.winner && (
                  <span className="absolute inset-0 flex items-center justify-center bg-slate-950/65 text-base font-black text-rose-300">
                    {formatPersianNumber(Math.ceil(me.respawnTimer))}
                  </span>
                )}
                <span className="absolute inset-x-0 bottom-0 bg-slate-950/80 text-[8px] font-black text-amber-200 leading-tight py-0.5 truncate px-0.5">
                  {myPreset.titleFa.split(' ')[0]}
                </span>
              </button>

              <div className="flex flex-col gap-1">
              {/* HP Icon + Slim Bar */}
              <div className="flex items-center gap-1.5">
                <Heart
                  className={`h-4 w-4 shrink-0 ${
                    isLowHp ? 'text-red-400 fill-red-500' : 'text-emerald-400 fill-emerald-400/80'
                  }`}
                />
                <div className="h-2 w-24 sm:w-28 overflow-hidden rounded-full bg-slate-950/75 border border-white/15">
                  <div
                    className={`h-full transition-all duration-100 ${
                      isLowHp ? 'bg-red-500' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${hpRatio * 100}%` }}
                  />
                </div>
                <span className="text-[11px] font-bold text-white/95">
                  {formatPersianNumber(Math.ceil(me.hp))}
                </span>
              </div>

              {/* Stamina Icon + Slim Bar */}
              <div className="flex items-center gap-1.5">
                <Zap className="h-4 w-4 shrink-0 text-sky-300 fill-sky-300/75" />
                <div className="h-1.5 w-24 sm:w-28 overflow-hidden rounded-full bg-slate-950/75 border border-white/15">
                  <div
                    className="h-full bg-sky-400 transition-all duration-75"
                    style={{ width: `${staRatio * 100}%` }}
                  />
                </div>
                <span className="text-[11px] font-bold text-sky-200">
                  {formatPersianNumber(Math.floor(me.stamina))}
                </span>
              </div>

              {/* Sudo / Level / Attack Compact Icon Row */}
              <div className="flex items-center gap-2.5 text-[11px] font-bold pt-0.5">
                <span className="flex items-center gap-1 text-amber-300" title="سطح و سودو">
                  <Coins className="h-3.5 w-3.5" />
                  <span>{formatPersianNumber(me.totalSudoEarned)}</span>
                  <span className="text-white/60">·</span>
                  <span>س{formatPersianNumber(me.level)}</span>
                </span>
                <div
                  className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-950/75 border border-amber-300/25"
                  title={`${sudoTowardNext} از ۱۰۰ سودو تا سطح بعد`}
                >
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{ width: `${sudoProgress}%` }}
                  />
                </div>
                <span className="flex items-center gap-1 text-emerald-300" title="قدرت حمله">
                  <Swords className="h-3.5 w-3.5" />
                  <span>{formatPersianNumber(me.attackPower)}</span>
                </span>
              </div>
              </div>
            </div>
          )}
        </div>

        {/* TOP-CENTER INTENTIONALLY OPEN (ZERO NOTCH / SELFIE PUNCH-HOLE OBSTRUCTION!) */}

        {/* Top-Left in RTL: Scoreboard + Weather Indicator neatly placed on the open left flank beside Mini-Radar */}
        <div className="flex items-start gap-2 shrink-0">
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-2 sm:gap-2.5 rounded-full bg-slate-950/78 border border-sky-200/25 px-3 sm:px-3.5 py-1.5 tabular-nums-fa shadow-md">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-teal-400" />
                <div className="flex flex-col items-start leading-none">
                  {ruleMode === 'capture_flag' ? (
                    <>
                      <span className="text-xs sm:text-sm font-black text-teal-300">
                        🚩 {formatPersianNumber(snapshot.teamFlagCaptures?.blue ?? 0)}/{formatPersianNumber(TARGET_FLAG_CAPTURES)}
                      </span>
                      <span className="text-[9px] font-bold text-sky-200/75">
                        {formatPersianNumber(snapshot.teamKills?.blue ?? 0)} کیل
                      </span>
                    </>
                  ) : ruleMode === 'gol_koochik' ? (
                    <>
                      <span className="text-xs sm:text-sm font-black text-amber-300">
                        ⚽ {formatPersianNumber(snapshot.teamGoals?.blue ?? 0)}
                      </span>
                      <span className="text-[9px] font-bold text-teal-300/80">
                        {formatPersianNumber(snapshot.teamSudo.blue)} سودو
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-xs sm:text-sm font-black text-white">
                        {formatPersianNumber(snapshot.teamSudo.blue)}
                      </span>
                      <span className="flex items-center gap-0.5 text-[9px] font-bold text-teal-300">
                        <Skull className="h-2.5 w-2.5" />
                        {formatPersianNumber(snapshot.teamKills?.blue ?? 0)}/{formatPersianNumber(snapshot.killGoal ?? 20)}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-center border-x border-white/15 px-2 sm:px-2.5 leading-tight">
                <span className="text-xs sm:text-sm font-black text-amber-300">
                  {formatTimer(snapshot.timeRemaining)}
                </span>
                <span className="hidden sm:inline text-[9px] font-bold text-sky-200/65">
                  {ruleMode === 'capture_flag'
                    ? `فتح پرچم · هدف ${formatPersianNumber(TARGET_FLAG_CAPTURES)}`
                    : ruleMode === 'gol_koochik'
                      ? 'گل کوچیک · هدف ۱۵ گل'
                      : `هدف ${formatPersianNumber(WIN_SUDO_GOAL)} سودو`}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex flex-col items-end leading-none">
                  {ruleMode === 'capture_flag' ? (
                    <>
                      <span className="text-xs sm:text-sm font-black text-rose-300">
                        {formatPersianNumber(snapshot.teamFlagCaptures?.red ?? 0)}/{formatPersianNumber(TARGET_FLAG_CAPTURES)} 🚩
                      </span>
                      <span className="text-[9px] font-bold text-sky-200/75">
                        {formatPersianNumber(snapshot.teamKills?.red ?? 0)} کیل
                      </span>
                    </>
                  ) : ruleMode === 'gol_koochik' ? (
                    <>
                      <span className="text-xs sm:text-sm font-black text-amber-300">
                        {formatPersianNumber(snapshot.teamGoals?.red ?? 0)} ⚽
                      </span>
                      <span className="text-[9px] font-bold text-rose-300/80">
                        {formatPersianNumber(snapshot.teamSudo.red)} سودو
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-xs sm:text-sm font-black text-white">
                        {formatPersianNumber(snapshot.teamSudo.red)}
                      </span>
                      <span className="flex items-center gap-0.5 text-[9px] font-bold text-rose-300">
                        {formatPersianNumber(snapshot.teamKills?.red ?? 0)}/{formatPersianNumber(snapshot.killGoal ?? 20)}
                        <Skull className="h-2.5 w-2.5" />
                      </span>
                    </>
                  )}
                </div>
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
              </div>
            </div>

            {/* Capture the Flag Live Flag Status Pill */}
            {ruleMode === 'capture_flag' && snapshot.teamFlags && (() => {
              const bf = snapshot.teamFlags.blue;
              const rf = snapshot.teamFlags.red;
              const alerts: Array<{ text: string; cls: string }> = [];
              if (bf.carrierId) {
                const isMeCarrier = bf.carrierId === localPlayerId;
                alerts.push({
                  text: isMeCarrier ? '🚩 پرچم آبی دست توئه! برگرد مقر!' : '⚠️ پرچم آبی در دست دشمن!',
                  cls: 'bg-teal-950/90 border-teal-400/70 text-teal-100',
                });
              } else if (bf.status === 'dropped') {
                alerts.push({
                  text: '🚩 پرچم آبی روی زمین افتاده!',
                  cls: 'bg-amber-950/90 border-amber-400/65 text-amber-200',
                });
              }
              if (rf.carrierId) {
                const isMeCarrier = rf.carrierId === localPlayerId;
                alerts.push({
                  text: isMeCarrier ? '🚩 پرچم قرمز دست توئه! سریع برگرد مقر!' : '🔥 پرچم قرمز در دست تیم آبی!',
                  cls: 'bg-rose-950/90 border-rose-400/70 text-rose-100',
                });
              } else if (rf.status === 'dropped') {
                alerts.push({
                  text: '🚩 پرچم قرمز روی زمین افتاده!',
                  cls: 'bg-amber-950/90 border-amber-400/65 text-amber-200',
                });
              }
              if (alerts.length === 0) return null;
              return (
                <div className="flex flex-col items-end gap-1">
                  {alerts.map((al, idx) => (
                    <div
                      key={idx}
                      className={`flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black shadow-sm ${al.cls}`}
                    >
                      <Flag className="h-3 w-3 shrink-0" />
                      <span>{al.text}</span>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* Active Temporary Weather Status Pill */}
            {snapshot.weather && snapshot.weather.kind !== 'clear' && (() => {
              const w = snapshot.weather;
              const inNeutralSafe = me
                ? (snapshot.safeZones ?? []).some((sz) => {
                    const dx = me.x - sz.x;
                    const dz = me.z - sz.z;
                    return dx * dx + dz * dz <= sz.radius * sz.radius;
                  })
                : false;
              const meta =
                w.kind === 'acid_rain'
                  ? {
                      label: inNeutralSafe
                        ? 'باران اسیدی · زمین بی‌طرف (امن)'
                        : 'باران اسیدی · برو به زمین بی‌طرف!',
                      cls: inNeutralSafe
                        ? 'bg-emerald-950/75 border-emerald-400/50 text-emerald-200'
                        : 'bg-lime-950/80 border-lime-400/60 text-lime-200',
                      icon: inNeutralSafe ? ShieldCheck : CloudRain,
                    }
                  : w.kind === 'ash_rain'
                    ? {
                        label: inNeutralSafe
                          ? 'باران خاکستر · زمین بی‌طرف (امن)'
                          : 'باران خاکستر · برو به زمین بی‌طرف!',
                        cls: inNeutralSafe
                          ? 'bg-emerald-950/75 border-emerald-400/50 text-emerald-200'
                          : 'bg-orange-950/80 border-orange-400/60 text-orange-200',
                        icon: inNeutralSafe ? ShieldCheck : Flame,
                      }
                    : w.kind === 'rain'
                      ? {
                          label: 'باران شفابخش (+جان)',
                          cls: 'bg-sky-950/75 border-sky-400/50 text-sky-200',
                          icon: CloudRain,
                        }
                      : w.kind === 'sandstorm'
                        ? {
                            label: 'طوفان گرد و غبار',
                            cls: 'bg-amber-950/80 border-amber-400/55 text-amber-200',
                            icon: Wind,
                          }
                        : w.kind === 'thunderstorm'
                          ? {
                              label: inNeutralSafe
                                ? 'طوفان آذرخش · زمین بی‌طرف (امن)'
                                : 'طوفان آذرخش (+انرژی · صاعقه)',
                              cls: inNeutralSafe
                                ? 'bg-emerald-950/85 border-emerald-400/50 text-emerald-200'
                                : 'bg-sky-950/88 border-cyan-300/65 text-cyan-100',
                              icon: inNeutralSafe ? ShieldCheck : Zap,
                            }
                          : {
                              label: 'هوای بادی شدید',
                              cls: 'bg-cyan-950/82 border-cyan-300/45 text-cyan-200',
                              icon: Wind,
                            };
              const WIcon = meta.icon;
              return (
                <div
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-black shadow-sm tabular-nums-fa ${meta.cls}`}
                >
                  <WIcon className="h-3 w-3 shrink-0" />
                  <span>{meta.label}</span>
                  <span className="opacity-80">({formatPersianNumber(Math.ceil(w.timeLeft))}ث)</span>
                </div>
              );
            })()}
            {/* World War Bombardment / Airstrike Urgent Warning (Notch-safe left column) */}
            {(snapshot.airRaidWave?.active || (snapshot.strikes?.length ?? 0) > 0) && (
              <div className="flex items-center gap-1.5 rounded-full border border-red-400/80 bg-red-950/90 px-2.5 py-0.5 text-[10px] font-black text-red-100 shadow-md animate-pulse">
                <Flame className="h-3 w-3 text-amber-300 shrink-0" />
                <span>
                  {snapshot.airRaidWave?.active
                    ? `بمباران موج ${snapshot.airRaidWave.wave === 2 ? 'دوم' : 'اول'} · از دایره‌های قرمز دور شوید!`
                    : 'هشدار خمپاره · از دایره قرمز فاصله بگیرید!'}
                </span>
              </div>
            )}
          </div>

          {settings.showMinimap && (
            <div className="shrink-0">
              {(() => {
                const bgFill =
                  snapshot.realm === 'volcano'
                    ? 'rgba(42, 17, 15, 0.88)'
                  : snapshot.realm === 'crystal_forest'
                    ? 'rgba(20, 48, 28, 0.88)'
                    : snapshot.realm === 'citadel'
                      ? 'rgba(30, 41, 59, 0.88)'
                      : snapshot.realm === 'candy_land'
                        ? 'rgba(78, 26, 56, 0.88)'
                        : snapshot.realm === 'graveyard'
                          ? 'rgba(18, 16, 34, 0.92)'
                          : snapshot.realm === 'desert'
                            ? 'rgba(92, 52, 14, 0.88)'
                            : snapshot.realm === 'storm_temple'
                              ? 'rgba(13, 27, 48, 0.92)'
                              : snapshot.realm === 'world_war'
                                ? 'rgba(46, 39, 31, 0.92)'
                                : 'rgba(10, 32, 54, 0.86)';
              const rimStroke =
                snapshot.realm === 'volcano'
                  ? 'rgba(249, 115, 22, 0.55)'
                  : snapshot.realm === 'crystal_forest'
                    ? 'rgba(74, 222, 128, 0.5)'
                    : snapshot.realm === 'citadel'
                      ? 'rgba(251, 191, 36, 0.5)'
                      : snapshot.realm === 'candy_land'
                        ? 'rgba(244, 114, 182, 0.6)'
                        : snapshot.realm === 'graveyard'
                          ? 'rgba(168, 85, 247, 0.58)'
                          : snapshot.realm === 'desert'
                            ? 'rgba(250, 204, 21, 0.58)'
                            : snapshot.realm === 'storm_temple'
                              ? 'rgba(34, 211, 238, 0.72)'
                              : snapshot.realm === 'world_war'
                                ? 'rgba(239, 68, 68, 0.7)'
                                : 'rgba(125, 211, 252, 0.45)';
              const laneStroke =
                snapshot.realm === 'volcano'
                  ? 'rgba(251, 146, 60, 0.25)'
                  : snapshot.realm === 'crystal_forest'
                    ? 'rgba(180, 140, 80, 0.35)'
                    : snapshot.realm === 'candy_land'
                      ? 'rgba(251, 207, 232, 0.28)'
                      : snapshot.realm === 'graveyard'
                        ? 'rgba(148, 163, 184, 0.22)'
                        : snapshot.realm === 'desert'
                          ? 'rgba(253, 224, 71, 0.28)'
                          : snapshot.realm === 'storm_temple'
                            ? 'rgba(56, 189, 248, 0.36)'
                            : snapshot.realm === 'world_war'
                              ? 'rgba(214, 211, 209, 0.26)'
                              : 'rgba(186, 230, 253, 0.22)';
              return (
                <div className="hud-minimap-box relative h-[78px] w-[78px] sm:h-[104px] sm:w-[104px] rounded-full bg-slate-950/82 border border-sky-200/30 p-1 shadow-[0_4px_16px_rgba(0,0,0,0.55)]">
                  <svg viewBox="-50 -50 100 100" className="h-full w-full">
                    <circle cx="0" cy="0" r="46" fill={bgFill} stroke={rimStroke} strokeWidth="2" />
                  {/* Causeway cross lanes */}
                  <line x1="-38" y1="0" x2="38" y2="0" stroke={laneStroke} strokeWidth="3.5" />
                  <line x1="0" y1="-38" x2="0" y2="38" stroke={laneStroke} strokeWidth="2.5" />
                  {/* Environmental Hazards (Lava River, Swamp, Grave Traps, Caramel, Quicksand, Lightning Coils, Mortar Mines) */}
                  {(snapshot.traps ?? []).map((t) => {
                    const fill =
                      t.kind === 'lava_river'
                        ? 'rgba(249, 115, 22, 0.72)'
                        : t.kind === 'swamp'
                          ? 'rgba(132, 204, 22, 0.55)'
                          : t.kind === 'grave'
                            ? 'rgba(168, 85, 247, 0.62)'
                            : t.kind === 'caramel'
                              ? 'rgba(245, 158, 11, 0.55)'
                              : t.kind === 'quicksand'
                                ? 'rgba(217, 119, 6, 0.58)'
                                : t.kind === 'lightning_coil'
                                  ? 'rgba(34, 211, 238, 0.72)'
                                  : t.kind === 'mortar_mine'
                                    ? 'rgba(248, 113, 113, 0.78)'
                                    : 'rgba(239, 68, 68, 0.45)';
                    return (
                      <circle
                        key={t.id}
                        cx={(t.x / ARENA_RADIUS) * 43}
                        cy={(t.z / ARENA_RADIUS) * 43}
                        r={Math.max(1.5, (t.radius / ARENA_RADIUS) * 43)}
                        fill={fill}
                      />
                    );
                  })}
                  {/* Active Incoming Mortar & Fighter Jet Bombing Target Zones */}
                  {(snapshot.strikes ?? []).map((st) => {
                    const ratio = Math.max(0.15, st.delay / Math.max(0.1, st.maxDelay));
                    return (
                      <g key={st.id}>
                        <circle
                          cx={(st.x / ARENA_RADIUS) * 43}
                          cy={(st.z / ARENA_RADIUS) * 43}
                          r={Math.max(2.6, (st.radius / ARENA_RADIUS) * 43)}
                          fill={st.kind === 'airstrike' ? 'rgba(249, 115, 22, 0.35)' : 'rgba(239, 68, 68, 0.35)'}
                          stroke={st.kind === 'airstrike' ? '#fb923c' : '#ef4444'}
                          strokeWidth="1.2"
                        />
                        <circle
                          cx={(st.x / ARENA_RADIUS) * 43}
                          cy={(st.z / ARENA_RADIUS) * 43}
                          r={Math.max(1.2, (st.radius / ARENA_RADIUS) * 43 * ratio)}
                          fill="none"
                          stroke="#fef08a"
                          strokeWidth="1"
                        />
                      </g>
                    );
                  })}
                  {/* Neutral Safe Grounds (Neutralize Damaging Acid/Ash Rains & Thunderstorms) */}
                  {(snapshot.safeZones ?? []).map((sz) => {
                    const isDangerRain =
                      snapshot.weather?.kind === 'acid_rain' ||
                      snapshot.weather?.kind === 'ash_rain' ||
                      snapshot.weather?.kind === 'thunderstorm';
                    return (
                      <circle
                        key={sz.id}
                        cx={(sz.x / ARENA_RADIUS) * 43}
                        cy={(sz.z / ARENA_RADIUS) * 43}
                        r={Math.max(3.6, (sz.radius / ARENA_RADIUS) * 43)}
                        fill={
                          isDangerRain
                            ? 'rgba(52, 211, 153, 0.38)'
                            : 'rgba(226, 232, 240, 0.16)'
                        }
                        stroke={isDangerRain ? '#34d399' : '#cbd5e1'}
                        strokeWidth={isDangerRain ? '1.3' : '0.8'}
                        strokeDasharray="2 1.4"
                      />
                    );
                  })}
                  {/* Team Base Camp Markers */}
                  <circle
                    cx={(TEAM_META.blue.baseX / ARENA_RADIUS) * 43}
                    cy={(TEAM_META.blue.baseZ / ARENA_RADIUS) * 43}
                    r="5.2"
                    fill="rgba(45, 212, 191, 0.28)"
                    stroke="#2dd4bf"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx={(TEAM_META.red.baseX / ARENA_RADIUS) * 43}
                    cy={(TEAM_META.red.baseZ / ARENA_RADIUS) * 43}
                    r="5.2"
                    fill="rgba(251, 113, 133, 0.28)"
                    stroke="#fb7185"
                    strokeWidth="1.2"
                  />
                  {/* Center Control Crown Ring */}
                  <circle
                    cx="0"
                    cy="0"
                    r="7.5"
                    fill={
                      snapshot.centerControlTeam === 'blue'
                        ? 'rgba(56,189,248,0.28)'
                        : snapshot.centerControlTeam === 'red'
                          ? 'rgba(244,63,94,0.28)'
                          : 'rgba(251,191,36,0.18)'
                    }
                    stroke="#fbbf24"
                    strokeWidth="1.3"
                  />
                  {/* Iron Ore Nodes */}
                  {snapshot.resources
                    .filter((r) => r.alive && r.kind === 'iron')
                    .map((r) => (
                      <circle
                        key={r.id}
                        cx={(r.x / ARENA_RADIUS) * 43}
                        cy={(r.z / ARENA_RADIUS) * 43}
                        r={1.3}
                        fill="#94a3b8"
                      />
                    ))}
                  {/* Gold Sudo Crystals */}
                  {snapshot.resources
                    .filter((r) => r.alive && r.kind === 'crystal')
                    .map((r) => (
                      <rect
                        key={r.id}
                        x={(r.x / ARENA_RADIUS) * 43 - 1.8}
                        y={(r.z / ARENA_RADIUS) * 43 - 1.8}
                        width="3.6"
                        height="3.6"
                        transform={`rotate(45 ${(r.x / ARENA_RADIUS) * 43} ${(r.z / ARENA_RADIUS) * 43})`}
                        fill="#fbbf24"
                      />
                    ))}
                  {/* Armed Volcano & Lightning Coil Traps */}
                  {(snapshot.traps ?? [])
                    .filter((t) => t.armed)
                    .map((t) => (
                      <circle
                        key={t.id}
                        cx={(t.x / ARENA_RADIUS) * 43}
                        cy={(t.z / ARENA_RADIUS) * 43}
                        r={1.7}
                        fill={t.kind === 'lightning_coil' ? '#22d3ee' : '#f97316'}
                      />
                    ))}
                  {/* NPCs */}
                  {snapshot.npcs
                    .filter((n) => n.alive)
                    .map((n) => (
                      <circle
                        key={n.id}
                        cx={(n.x / ARENA_RADIUS) * 43}
                        cy={(n.z / ARENA_RADIUS) * 43}
                        r={n.kind === 'yeti' || n.kind === 'grizzly' || n.kind === 'storm_golem' ? 2.9 : 1.9}
                        fill={n.kind === 'demon' ? '#ef4444' : n.kind === 'storm_golem' ? '#38bdf8' : '#fb923c'}
                      />
                    ))}
                  {/* Active Stationary Random Machine Gun Turret Marker */}
                  {snapshot.turret && snapshot.turret.active && (
                    <g
                      transform={`translate(${(snapshot.turret.x / ARENA_RADIUS) * 43} ${(snapshot.turret.z / ARENA_RADIUS) * 43})`}
                    >
                      <circle
                        cx="0"
                        cy="0"
                        r="4.5"
                        fill="rgba(251, 191, 36, 0.35)"
                        stroke="#fbbf24"
                        strokeWidth="1.4"
                      />
                      <circle cx="0" cy="0" r="1.8" fill="#fef08a" />
                    </g>
                  )}
                  {/* Rocket League Team Goals, Boost Pads & Ball (Gol Koochik Mode Only!) */}
                  {ruleMode === 'gol_koochik' && (
                    <>
                      <rect
                        x={(-57 / ARENA_RADIUS) * 43 - 1.5}
                        y={-4.2}
                        width="3"
                        height="8.4"
                        rx="1"
                        fill="#22d3ee"
                      />
                      <rect
                        x={(57 / ARENA_RADIUS) * 43 - 1.5}
                        y={-4.2}
                        width="3"
                        height="8.4"
                        rx="1"
                        fill="#f43f5e"
                      />
                      {(snapshot.boostPads ?? [])
                        .filter((b) => b.active)
                        .map((b) => (
                          <circle
                            key={b.id}
                            cx={(b.x / ARENA_RADIUS) * 43}
                            cy={(b.z / ARENA_RADIUS) * 43}
                            r="1.9"
                            fill="#f97316"
                            stroke="#fef08a"
                            strokeWidth="0.6"
                          />
                        ))}
                      {snapshot.rocketBall && snapshot.rocketBall.respawnTimer <= 0 && (
                        <circle
                          cx={(snapshot.rocketBall.x / ARENA_RADIUS) * 43}
                          cy={(snapshot.rocketBall.z / ARENA_RADIUS) * 43}
                          r="3.2"
                          fill="#ffffff"
                          stroke={
                            snapshot.rocketBall.lastTouchTeam === 'blue'
                              ? '#22d3ee'
                              : snapshot.rocketBall.lastTouchTeam === 'red'
                                ? '#f43f5e'
                                : '#facc15'
                          }
                          strokeWidth="1.4"
                        />
                      )}
                    </>
                  )}
                  {/* Capture the Flag Live Flag Markers (CTF Mode Only!) */}
                  {ruleMode === 'capture_flag' && snapshot.teamFlags && (
                    <>
                      {(['blue', 'red'] as const).map((t) => {
                        const fl = snapshot.teamFlags![t];
                        const fx = (fl.x / ARENA_RADIUS) * 43;
                        const fz = (fl.z / ARENA_RADIUS) * 43;
                        const activeAlert = Boolean(fl.carrierId || fl.status === 'dropped');
                        return (
                          <g key={`flag_${t}`} transform={`translate(${fx} ${fz})`}>
                            {activeAlert && (
                              <circle
                                cx="0"
                                cy="0"
                                r="5.4"
                                fill="none"
                                stroke="#facc15"
                                strokeWidth="1.2"
                              />
                            )}
                            <polygon
                              points="-1.6,-3.8 3.6,-1.6 -1.6,0.8"
                              fill={t === 'blue' ? '#22d3ee' : '#fb7185'}
                              stroke="#ffffff"
                              strokeWidth="0.7"
                            />
                            <line
                              x1="-1.6"
                              y1="-4"
                              x2="-1.6"
                              y2="3.5"
                              stroke="#ffffff"
                              strokeWidth="1"
                            />
                          </g>
                        );
                      })}
                    </>
                  )}
                  {/* Fighters + Local Player Directional Arrow */}
                  {snapshot.fighters
                    .filter((f) => f.alive)
                    .map((f) => {
                      const isMe = f.id === localPlayerId;
                      const mx = (f.x / ARENA_RADIUS) * 43;
                      const mz = (f.z / ARENA_RADIUS) * 43;
                      if (isMe) {
                        const deg = (Math.atan2(Math.sin(f.facing), Math.cos(f.facing)) * 180) / Math.PI;
                        return (
                          <g key={f.id} transform={`translate(${mx} ${mz}) rotate(${-deg})`}>
                            <polygon
                              points="0,5.8 -3.8,-3.8 0,-1.8 3.8,-3.8"
                              fill={f.team === 'blue' ? '#2dd4bf' : '#fb7185'}
                              stroke="#ffffff"
                              strokeWidth="1.2"
                            />
                          </g>
                        );
                      }
                      return (
                        <circle
                          key={f.id}
                          cx={mx}
                          cy={mz}
                          r={3.2}
                          fill={f.team === 'blue' ? '#2dd4bf' : '#fb7185'}
                          stroke="#ffffff"
                          strokeWidth="0.9"
                        />
                      );
                    })}
                  </svg>
                </div>
              );
            })()}
          </div>
        )}
        </div>
      </div>

      {/* TOP-LEFT COMPACT SPEAKER PORTRAIT + CLOUD DIALOGUE FEED (Visible, translucent, never blocks gameplay focus) */}
      {!snapshot.winner && speakerFeed.length > 0 && (
        <div
          dir="ltr"
          className={`pointer-events-none fixed left-2.5 z-30 flex flex-col items-start gap-1.5 max-w-[205px] sm:max-w-[248px] ${
            settings.showMinimap ? 'top-[98px] sm:top-[126px]' : 'top-[76px] sm:top-[84px]'
          }`}
        >
          {speakerFeed.slice(-2).map((msg) => {
            const fadeOpacity = msg.life < 0.7 ? Math.max(0.15, msg.life / 0.7) : 1;
            const ringCls =
              msg.team === 'blue'
                ? 'border-teal-300/85'
                : msg.team === 'red'
                  ? 'border-rose-400/85'
                  : 'border-amber-300/85';
            return (
              <div
                key={msg.id}
                style={{ opacity: fadeOpacity * 0.92 }}
                className="flex items-center gap-1.5 transition-opacity duration-200"
              >
                {/* Small Speaker Portrait */}
                <div
                  className={`relative h-8 w-8 sm:h-9 sm:w-9 shrink-0 overflow-hidden rounded-full border-2 bg-slate-950/85 shadow-[0_2px_8px_rgba(0,0,0,0.65)] ${ringCls}`}
                >
                  {msg.portraitUrl ? (
                    <img
                      src={msg.portraitUrl}
                      alt={msg.speakerName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-slate-900 text-amber-300">
                      <CloudRain className="h-4 w-4" />
                    </div>
                  )}
                </div>

                {/* Crisp Translucent Cloud Dialogue Bubble (zero backdrop-blur for smooth WebGL compositing) */}
                <div
                  dir="rtl"
                  className="relative rounded-2xl rounded-tl-sm bg-white/95 border border-slate-900/70 px-2.5 py-1 shadow-[0_3px_10px_rgba(15,23,42,0.42)]"
                >
                  <div className="flex items-center gap-1 text-[9px] font-black leading-none text-slate-600 mb-0.5">
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: msg.color }}
                    />
                    <span className="truncate max-w-[115px]">{msg.speakerName}</span>
                  </div>
                  <div className="text-[11px] sm:text-xs font-black leading-snug text-slate-950">
                    {msg.text}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Zero center/dark knockout notification boxes — respawn timer shows subtly on player portrait */}

      {/* BOTTOM-LEFT (FAR EDGE): Quick Emotes + Upgraded Hook directly ABOVE Left Movement Joystick */}
      {me && !snapshot.winner && (
        <div className="hud-bottom-dock pointer-events-auto fixed bottom-5 left-4 sm:left-[12%] md:left-[16%] z-10 flex flex-col items-center gap-2">
          {/* Quick Expressive Text Emote Icons */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onEmote('laugh')}
              title="متن خنده (کلید 1)"
              aria-label="خندیدن"
              className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-slate-950/75 border border-amber-300/45 text-amber-300 hover:bg-amber-900/60 active:scale-90 transition cursor-pointer"
            >
              <Smile className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              onClick={() => onEmote('oh_yes')}
              title="ایول / مرسی / مشتی هستی / دمت گرم (کلید 2)"
              aria-label="ایول"
              className="flex h-7 sm:h-8 px-2 items-center justify-center rounded-full bg-slate-950/75 border border-sky-300/45 text-[10px] sm:text-[11px] font-black text-sky-200 hover:bg-sky-900/60 active:scale-90 transition cursor-pointer"
            >
              ایول!
            </button>
            <button
              type="button"
              onClick={() => onEmote('help')}
              title="کمکم کن! (کلید 3 یا F)"
              aria-label="کمکم کن"
              className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-rose-950/80 border border-rose-400/55 text-rose-200 hover:bg-rose-800/75 active:scale-90 transition cursor-pointer"
            >
              <LifeBuoy className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>

          {/* Grappling Hook (قلاب) — Positioned directly ABOVE Left Movement Joystick */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onAction('hook');
            }}
            title={`${myHookPreset ? myHookPreset.titleFa : 'قلاب کشیدن حریف'} (Q)`}
            aria-label="قلاب"
            style={
              me.hookCooldown <= 0 && myHookPreset
                ? {
                    borderColor: myHookPreset.badgeColor,
                    boxShadow: `0 4px 16px ${myHookPreset.badgeColor}66`,
                  }
                : undefined
            }
            className={`hud-skill-btn flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 transition active:scale-90 cursor-pointer tabular-nums-fa ${
              me.hookCooldown > 0
                ? 'bg-slate-950/75 border-white/15 text-slate-400'
                : 'bg-gradient-to-br from-emerald-500 to-teal-700 border-emerald-200/80 text-white shadow-[0_4px_16px_rgba(16,185,129,0.45)] hover:from-emerald-400'
            }`}
          >
            {me.hookCooldown > 0 ? (
              <span className="text-sm font-black">
                {formatPersianNumber(Math.ceil(me.hookCooldown))}
              </span>
            ) : (
              <>
                <Anchor className="h-4 w-4 sm:h-5 sm:w-5" />
                <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5">
                  {myHookPreset ? myHookPreset.shortNameFa : 'قلاب'}
                </span>
              </>
            )}
          </button>

          {/* Left Movement Joystick (Auto-hides slowly after 3s without touch; touch area remains live!) */}
          <div
            onPointerDown={handleMoveStart}
            onPointerMove={handleMoveMove}
            onPointerUp={handleMoveEnd}
            onPointerCancel={handleMoveEnd}
            style={{ touchAction: 'none' }}
            className={`hud-joystick-outer relative flex h-[124px] w-[124px] sm:h-36 sm:w-36 items-center justify-center rounded-full border-2 border-sky-300/50 bg-slate-950/48 shadow-[0_6px_24px_rgba(0,0,0,0.48)] cursor-grab active:cursor-grabbing ${
              moveHidden
                ? 'opacity-0 scale-90 transition-all duration-1000 ease-out'
                : 'opacity-100 scale-100 transition-all duration-200 ease-out'
            }`}
          >
            <span className="pointer-events-none absolute top-2.5 h-2 w-2 rounded-full bg-sky-200/45" />
            <span className="pointer-events-none absolute bottom-2.5 h-2 w-2 rounded-full bg-sky-200/45" />
            <span className="pointer-events-none absolute left-2.5 h-2 w-2 rounded-full bg-sky-200/45" />
            <span className="pointer-events-none absolute right-2.5 h-2 w-2 rounded-full bg-sky-200/45" />

            <div
              className={`hud-joystick-knob pointer-events-none flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full border-2 transition-colors ${
                moveKnob.active
                  ? 'bg-sky-400/90 border-white shadow-[0_0_18px_rgba(56,189,248,0.8)]'
                  : 'bg-sky-300/72 border-white/75'
              }`}
              style={{
                transform: `translate(${moveKnob.x}px, ${moveKnob.y}px)`,
              }}
            >
              <span className="text-[11px] sm:text-xs font-black text-slate-950">حرکت</span>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM-CENTER: Hero Magic Special (E) + Hero Mystical Power (R) + Gol Koochik Rocket Controls */}
      {me && !snapshot.winner && (
        <div className="hud-bottom-dock pointer-events-auto fixed bottom-5 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1.5">
          {cameraMode === 'third_person' && !mountedTurret && (
            <div className="pointer-events-none rounded-full bg-slate-950/65 border border-sky-300/30 px-2.5 py-0.5 text-[9px] font-bold text-sky-200/85 whitespace-nowrap">
              کشیدن انگشت روی صفحه = چرخش دوربین ۳بعدی
            </div>
          )}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
          {/* Rocket Aerial Jump (پرش هوایی - J, Gol Koochik Mode Only) */}
          {ruleMode === 'gol_koochik' && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onAction('jump');
              }}
              title="پرش هوایی گل کوچیک (کلید J)"
              aria-label="پرش"
              className={`hud-skill-btn flex h-11 w-11 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 transition active:scale-90 cursor-pointer ${
                (me.jumpY ?? 0) > 0.05
                  ? 'bg-sky-400 border-white text-slate-950'
                  : 'bg-sky-950/90 border-sky-300/70 text-sky-200 hover:bg-sky-800/90 shadow-[0_4px_14px_rgba(56,189,248,0.35)]'
              }`}
            >
              <ArrowUp className="h-4 w-4 sm:h-5 sm:w-5" />
              <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5">پرش</span>
            </button>
          )}

          {/* Hero Magic Special (ضربه جادویی - E) */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onAction('smash');
            }}
            title={`${myPreset?.specialNameFa ?? 'ضربه جادویی'} (E یا کلیک راست)`}
            aria-label={myPreset?.specialNameFa ?? 'ضربه جادویی'}
            className={`hud-skill-btn flex h-11 w-11 sm:h-15 sm:w-15 flex-col items-center justify-center rounded-full border-2 transition active:scale-90 cursor-pointer tabular-nums-fa ${
              me.smashCooldown > 0
                ? 'bg-slate-950/75 border-white/15 text-slate-400'
                : 'bg-gradient-to-br from-amber-500 to-orange-600 border-amber-200/85 text-white hover:from-amber-400 shadow-[0_4px_18px_rgba(245,158,11,0.45)]'
            }`}
          >
            {me.smashCooldown > 0 ? (
              <span className="text-sm font-black">
                {formatPersianNumber(Math.ceil(me.smashCooldown))}
              </span>
            ) : (
              <>
                <Flame className="h-4 w-4 sm:h-5 sm:w-5" />
                <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5">
                  {getSpecialShortLabel(me.style, me.customHero?.specialStyle)}
                </span>
              </>
            )}
          </button>

          {/* Hero Mystical Arcane Power (قدرت اسرارآمیز - R) */}
          {myMysticPreset && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onAction('mystic');
              }}
              title={`${myMysticPreset.titleFa}: ${myMysticPreset.descFa} (کلید R)`}
              aria-label={myMysticPreset.titleFa}
              style={
                (me.mysticCooldown ?? 0) <= 0
                  ? {
                      borderColor: myMysticPreset.badgeColor,
                      boxShadow: `0 4px 20px ${myMysticPreset.badgeColor}77`,
                    }
                  : undefined
              }
              className={`hud-skill-btn flex h-11 w-11 sm:h-15 sm:w-15 flex-col items-center justify-center rounded-full border-2 transition active:scale-90 cursor-pointer tabular-nums-fa ${
                (me.mysticActiveTimer ?? 0) > 0
                  ? 'bg-gradient-to-br from-fuchsia-500 to-amber-400 border-white text-slate-950'
                  : (me.mysticCooldown ?? 0) > 0
                    ? 'bg-slate-950/75 border-white/15 text-slate-400'
                    : 'bg-gradient-to-br from-indigo-600 via-purple-600 to-fuchsia-600 text-white hover:brightness-110'
              }`}
            >
              {(me.mysticActiveTimer ?? 0) > 0 ? (
                <span className="text-xs font-black">
                  {formatPersianNumber(Math.ceil(me.mysticActiveTimer))}ث
                </span>
              ) : (me.mysticCooldown ?? 0) > 0 ? (
                <span className="text-sm font-black">
                  {formatPersianNumber(Math.ceil(me.mysticCooldown))}
                </span>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 sm:h-5 sm:w-5" />
                  <span className="text-[8.5px] sm:text-[9.5px] font-black leading-none mt-0.5 max-w-[46px] truncate">
                    {myMysticPreset.shortNameFa}
                  </span>
                </>
              )}
            </button>
          )}

          {/* Rocket League Supersonic Turbo Boost (نگه‌دار برای توربو - B, Gol Koochik Mode Only) */}
          {ruleMode === 'gol_koochik' && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                onBoostHeld(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onBoostHeld(false);
              }}
              onPointerCancel={() => onBoostHeld(false)}
              onLostPointerCapture={() => onBoostHeld(false)}
              style={{ touchAction: 'none' }}
              title="توربو موشکی گل کوچیک · نگه دار برای سرعت سوپرسونیک و تخریب دشمن! (کلید B یا C)"
              aria-label="توربو موشکی"
              className={`hud-skill-btn relative flex h-11 w-11 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 transition active:scale-95 cursor-pointer tabular-nums-fa select-none ${
                me.boosting
                  ? 'bg-gradient-to-br from-orange-400 via-amber-400 to-yellow-300 border-white text-slate-950 shadow-[0_0_22px_rgba(249,115,22,0.85)]'
                  : (me.boost ?? 0) > 5
                    ? 'bg-gradient-to-br from-orange-600 to-rose-600 border-amber-300/80 text-white shadow-[0_4px_16px_rgba(249,115,22,0.45)]'
                    : 'bg-slate-950/75 border-white/15 text-slate-400'
              }`}
            >
              <Rocket className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5">
                {formatPersianNumber(Math.round(me.boost ?? 0))}
              </span>
            </button>
          )}
          </div>
        </div>
      )}

      {/* BOTTOM-RIGHT (FAR EDGE): Dash directly ABOVE Right Directional Attack Joystick (Auto-Attack Active!) */}
      {me && !snapshot.winner && (
        <div className="hud-bottom-dock pointer-events-auto fixed bottom-5 right-4 sm:right-[12%] md:right-[16%] z-10 flex flex-col items-center gap-2">
          {/* Dash (دَش) — Positioned directly ABOVE Right Attack Joystick */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onAction('dash');
            }}
            title={mountedTurret ? 'خروج سریع از پشت تیربار (Shift)' : 'دَش سریع (Shift)'}
            aria-label="دش"
            className={`hud-skill-btn flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 transition active:scale-90 cursor-pointer tabular-nums-fa ${
              mountedTurret
                ? 'bg-amber-500 border-white text-slate-950 shadow-[0_4px_18px_rgba(251,191,36,0.55)]'
                : me.dashCooldown > 0
                  ? 'bg-slate-950/75 border-white/15 text-slate-400'
                  : 'bg-cyan-950/90 border-cyan-300/70 text-cyan-200 hover:bg-cyan-800/90 shadow-[0_4px_16px_rgba(34,211,238,0.35)]'
            }`}
          >
            {mountedTurret ? (
              <>
                <Wind className="h-4 w-4 sm:h-5 sm:w-5" />
                <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5">
                  خروج {formatPersianNumber(Math.ceil(mountedTurret.remainingTime))}ث
                </span>
              </>
            ) : me.dashCooldown > 0 ? (
              <span className="text-sm font-black">
                {formatPersianNumber(Math.ceil(me.dashCooldown))}
              </span>
            ) : (
              <>
                <Wind className="h-4 w-4 sm:h-5 sm:w-5" />
                <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5">دَش</span>
              </>
            )}
          </button>

          {/* Right Directional Attack Joystick (Auto-hides slowly after 3s without touch; auto-attacks in range!) */}
          <div
            onPointerDown={handleAimStart}
            onPointerMove={handleAimMove}
            onPointerUp={handleAimEnd}
            onPointerCancel={handleAimEnd}
            style={{ touchAction: 'none' }}
            title={`حمله خودکار در برد مؤثر فعال است · برای هدف‌گیری دستی بکش`}
            className={`hud-joystick-outer relative flex h-[124px] w-[124px] sm:h-36 sm:w-36 items-center justify-center rounded-full border-2 border-rose-300/65 bg-slate-950/52 shadow-[0_6px_26px_rgba(244,63,94,0.34)] cursor-crosshair ${
              aimHidden
                ? 'opacity-0 scale-90 transition-all duration-1000 ease-out'
                : 'opacity-100 scale-100 transition-all duration-200 ease-out'
            }`}
          >
            <span className="pointer-events-none absolute -top-2.5 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[9px] font-black text-slate-950 shadow">
              خودکار
            </span>
            {aimKnob.active && (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-end pr-0.5"
                style={{ transform: `rotate(${aimKnob.angleDeg}deg)` }}
              >
                <div className="h-0 w-0 border-y-[8px] border-l-[12px] border-y-transparent border-l-amber-300 drop-shadow-[0_0_6px_rgba(253,224,71,0.9)]" />
              </div>
            )}

            <div
              className={`hud-joystick-knob pointer-events-none flex h-14 w-14 sm:h-16 sm:w-16 flex-col items-center justify-center rounded-full border-2 transition-colors ${
                aimKnob.active
                  ? 'bg-gradient-to-br from-rose-400 to-red-600 border-amber-200 text-white shadow-[0_0_22px_rgba(244,63,94,0.88)]'
                  : 'bg-gradient-to-br from-sky-400 to-rose-500 border-white/80 text-slate-950'
              }`}
              style={{
                transform: `translate(${aimKnob.x}px, ${aimKnob.y}px)`,
              }}
            >
              {mountedTurret ? (
                <Crosshair className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.5]" />
              ) : (
                <Swords className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.5]" />
              )}
              <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5">
                {mountedTurret ? 'رگبار' : mySpecialWeapon?.shortNameFa ?? myPreset?.weaponNameFa ?? 'ضربه'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
