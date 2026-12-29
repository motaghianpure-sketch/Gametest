import React, { useRef, useState } from 'react';
import {
  Anchor,
  Coins,
  Disc3,
  Flame,
  Heart,
  LifeBuoy,
  Music,
  Pause,
  Smile,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { FloatingCallout, HudUpdatePayload } from '../game/IceArenaEngine.ts';
import {
  ARENA_RADIUS,
  HeroStyle,
  ROCK_TRACK_NAMES,
  SUDO_PER_LEVEL,
  TEAM_META,
  WIN_SUDO_GOAL,
  VoiceEmote,
  formatPersianNumber,
  getHeroPreset,
} from '../shared/types.ts';

interface GameHudProps {
  hud: HudUpdatePayload;
  callouts: FloatingCallout[];
  musicMuted: boolean;
  sfxMuted: boolean;
  rockTrackIndex: number;
  onToggleMusic: () => void;
  onCycleTrack: () => void;
  onToggleSfx: () => void;
  onPause: () => void;
  onTouchMove: (x: number, z: number) => void;
  onAimStick: (x: number, z: number, active: boolean, tapSwing?: boolean) => void;
  onAction: (action: 'swing' | 'smash' | 'dash' | 'hook' | 'rally') => void;
  onEmote: (emote: VoiceEmote) => void;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${formatPersianNumber(m)}:${rem < 10 ? '۰' : ''}${formatPersianNumber(rem)}`;
}

function getSpecialShortLabel(style: HeroStyle): string {
  if (style === 'viking') return 'آجر';
  if (style === 'crown') return 'عقاب';
  if (style === 'beanie') return 'تندباد';
  if (style === 'commander') return 'چاقو';
  if (style === 'butcher') return 'ساطور';
  if (style === 'zoleikha') return 'قیچی';
  return 'کبوتر';
}

export function GameHud({
  hud,
  callouts,
  musicMuted,
  sfxMuted,
  rockTrackIndex,
  onToggleMusic,
  onCycleTrack,
  onToggleSfx,
  onPause,
  onTouchMove,
  onAimStick,
  onAction,
  onEmote,
}: GameHudProps) {
  const { snapshot, localPlayerId, heartPulse, toast, levelUpBanner } = hud;
  const me = snapshot.fighters.find((f) => f.id === localPlayerId);
  const myPreset = me ? getHeroPreset(me.style) : null;

  const hpRatio = me ? Math.max(0, Math.min(1, me.hp / Math.max(1, me.maxHp))) : 1;
  const staRatio = me ? Math.max(0, Math.min(1, me.stamina / Math.max(1, me.maxStamina))) : 1;
  const sudoTowardNext = me ? me.totalSudoEarned % SUDO_PER_LEVEL : 0;
  const sudoProgress = (sudoTowardNext / SUDO_PER_LEVEL) * 100;
  const isLowHp = me ? me.alive && hpRatio < 0.36 : false;

  // Left Movement Joystick state
  const moveOrigin = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const [moveKnob, setMoveKnob] = useState({ x: 0, y: 0, active: false });

  // Right Directional Attack Joystick state
  const aimOrigin = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const [aimKnob, setAimKnob] = useState({ x: 0, y: 0, active: false, angleDeg: 0 });

  const handleMoveStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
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
    const maxR = 38;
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
  };

  const handleAimStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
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
    const maxR = 36;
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
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none">
      {/* Subtle Dreamy Ambient Frost/Glow Rim Vignette (GPU-free radial gradient) */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            snapshot.realm === 'volcano'
              ? 'radial-gradient(ellipse at center, rgba(0,0,0,0) 64%, rgba(249,115,22,0.14) 92%, rgba(251,146,60,0.24) 100%)'
              : snapshot.realm === 'crystal_forest'
                ? 'radial-gradient(ellipse at center, rgba(0,0,0,0) 64%, rgba(74,222,128,0.12) 92%, rgba(167,243,208,0.22) 100%)'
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

      {/* Low-HP Compact Warning */}
      {isLowHp && (
        <div
          className="fixed top-20 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-lg bg-red-950/90 border border-red-400/55 px-3 py-1 text-xs font-bold text-red-100"
          style={{ opacity: 0.72 + heartPulse * 0.28 }}
        >
          <Heart className="w-3.5 h-3.5 text-red-400 fill-red-500" />
          <span>جان کم است! به کمپ عقب‌نشینی کن</span>
        </div>
      )}

      {/* Floating Comic Hit Words, Character Catchphrases & Sudo Splits (Crisp Text-Only) */}
      {callouts.map((c) => (
        <div
          key={c.id}
          className={`animate-float-comic fixed whitespace-nowrap font-black ${
            c.big
              ? 'rounded-xl bg-slate-950/82 border border-white/20 px-3 py-1 text-base sm:text-xl shadow-[0_4px_16px_rgba(0,0,0,0.75)]'
              : 'text-sm sm:text-base drop-shadow-[0_2px_5px_rgba(0,0,0,0.95)]'
          }`}
          style={{
            left: c.x,
            top: c.y,
            color: c.color,
            textShadow: '0 2px 6px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)',
          }}
        >
          {c.text}
        </div>
      ))}

      {/* Level-Up Celebration Banner */}
      {levelUpBanner && (
        <div
          key={levelUpBanner.id}
          className="animate-level-pop fixed top-24 left-1/2 z-30 flex flex-col items-center rounded-xl bg-amber-950/95 border border-amber-400/70 px-5 py-2.5 shadow-2xl"
        >
          <div className="flex items-center gap-2 text-amber-300 font-black text-base">
            <Sparkles className="w-4 h-4" />
            <span>ارتقای سطح {formatPersianNumber(levelUpBanner.level)}!</span>
          </div>
          <div className="mt-0.5 flex items-center gap-2.5 text-[11px] font-bold text-amber-100 tabular-nums-fa">
            <span>+۱۰ جان</span>
            <span>·</span>
            <span>+۱۰ استامینا</span>
            <span>·</span>
            <span>+۱۰ قدرت</span>
          </div>
        </div>
      )}

      {/* Event Toast */}
      {toast && !levelUpBanner && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 rounded-lg bg-slate-950/82 border border-sky-300/20 px-3.5 py-1 text-xs font-semibold text-sky-100 whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* TOP EDGE: Minimal Icon-Based Vitals (Right), Compact Scoreboard (Center), Mini-Radar (Left) */}
      <div className="flex items-start justify-between gap-2 p-2.5 sm:p-3.5">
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
              aria-label="موسیقی راک"
              title="قطع/وصل موسیقی راک"
              className={`flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/65 border border-sky-200/20 transition cursor-pointer ${
                musicMuted ? 'text-slate-500' : 'text-amber-300 hover:bg-sky-900/80'
              }`}
            >
              <Music className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onCycleTrack}
              aria-label="تعویض آهنگ هارد متال"
              title={`تعویض آهنگ هارد متال: ${ROCK_TRACK_NAMES[rockTrackIndex]}`}
              className="flex h-8 items-center gap-1 rounded-full bg-slate-950/65 border border-amber-300/30 px-2.5 text-[10px] font-black text-amber-200 hover:bg-amber-900/60 transition cursor-pointer tabular-nums-fa"
            >
              <Disc3 className="h-3.5 w-3.5 text-amber-300" />
              <span>
                متال {formatPersianNumber(rockTrackIndex + 1)}/{formatPersianNumber(ROCK_TRACK_NAMES.length)}
              </span>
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
                  className="h-full w-full object-cover object-top"
                />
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

        {/* Top-Center: Sleek Compact 2v2 Scoreboard & Timer */}
        <div className="flex items-center gap-3 rounded-full bg-slate-950/72 border border-sky-200/20 px-4 py-1.5 tabular-nums-fa">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-400" />
            <span className="text-sm sm:text-base font-black text-white">
              {formatPersianNumber(snapshot.teamSudo.blue)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 border-x border-white/15 px-3 text-xs font-black text-amber-300">
            <span>{formatTimer(snapshot.timeRemaining)}</span>
            <span className="hidden sm:inline text-[10px] font-normal text-sky-200/65">
              / {formatPersianNumber(WIN_SUDO_GOAL)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-sm sm:text-base font-black text-white">
              {formatPersianNumber(snapshot.teamSudo.red)}
            </span>
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
          </div>
        </div>

        {/* Top-Left in RTL: Upgraded Biome-Styled Circular Mini-Radar */}
        <div className="hidden sm:block">
          {(() => {
            const bgFill =
              snapshot.realm === 'volcano'
                ? 'rgba(42, 17, 15, 0.88)'
                : snapshot.realm === 'crystal_forest'
                  ? 'rgba(20, 48, 28, 0.88)'
                  : snapshot.realm === 'citadel'
                    ? 'rgba(30, 41, 59, 0.88)'
                    : 'rgba(10, 32, 54, 0.86)';
            const rimStroke =
              snapshot.realm === 'volcano'
                ? 'rgba(249, 115, 22, 0.55)'
                : snapshot.realm === 'crystal_forest'
                  ? 'rgba(74, 222, 128, 0.5)'
                  : snapshot.realm === 'citadel'
                    ? 'rgba(251, 191, 36, 0.5)'
                    : 'rgba(125, 211, 252, 0.45)';
            const laneStroke =
              snapshot.realm === 'volcano'
                ? 'rgba(251, 146, 60, 0.25)'
                : snapshot.realm === 'crystal_forest'
                  ? 'rgba(180, 140, 80, 0.35)'
                  : 'rgba(186, 230, 253, 0.22)';
            return (
              <div className="relative h-[104px] w-[104px] rounded-full bg-slate-950/78 border border-sky-200/25 p-1 shadow-[0_4px_16px_rgba(0,0,0,0.5)]">
                <svg viewBox="-50 -50 100 100" className="h-full w-full">
                  <circle cx="0" cy="0" r="46" fill={bgFill} stroke={rimStroke} strokeWidth="2" />
                  {/* Causeway cross lanes */}
                  <line x1="-38" y1="0" x2="38" y2="0" stroke={laneStroke} strokeWidth="3.5" />
                  <line x1="0" y1="-38" x2="0" y2="38" stroke={laneStroke} strokeWidth="2.5" />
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
                  {/* Armed Volcano Traps */}
                  {(snapshot.traps ?? [])
                    .filter((t) => t.armed)
                    .map((t) => (
                      <circle
                        key={t.id}
                        cx={(t.x / ARENA_RADIUS) * 43}
                        cy={(t.z / ARENA_RADIUS) * 43}
                        r={1.7}
                        fill="#f97316"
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
                        r={n.kind === 'yeti' || n.kind === 'grizzly' ? 2.9 : 1.9}
                        fill={n.kind === 'demon' ? '#ef4444' : '#fb923c'}
                      />
                    ))}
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
                          r={3.0}
                          fill={f.team === 'blue' ? '#2dd4bf' : '#fb7185'}
                          stroke="rgba(15,23,42,0.85)"
                          strokeWidth="0.9"
                        />
                      );
                    })}
                </svg>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Respawn Countdown Banner when knocked out */}
      {me && !me.alive && !snapshot.winner && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-slate-950/85 border border-rose-400/35 px-6 py-4 text-center">
          <div className="text-lg font-black text-rose-300">ناک‌اوت شدی!</div>
          <div className="mt-1 text-sm text-sky-100 tabular-nums-fa">
            بازگشت به میدان تا {formatPersianNumber(Math.ceil(me.respawnTimer))} ثانیه دیگر...
          </div>
        </div>
      )}

      {/* BOTTOM-LEFT (FAR EDGE): Quick Emotes + Hook directly ABOVE Left Movement Joystick */}
      {me && !snapshot.winner && (
        <div className="pointer-events-auto fixed bottom-4 left-2 sm:left-4 flex flex-col items-center gap-2">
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
            title="قلاب کشیدن حریف در حال فرار (Q)"
            aria-label="قلاب"
            className={`flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 transition active:scale-90 cursor-pointer tabular-nums-fa ${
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
                <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5">قلاب</span>
              </>
            )}
          </button>

          {/* Left Movement Joystick */}
          <div
            onPointerDown={handleMoveStart}
            onPointerMove={handleMoveMove}
            onPointerUp={handleMoveEnd}
            onPointerCancel={handleMoveEnd}
            style={{ touchAction: 'none' }}
            className="relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-full border-2 border-sky-300/45 bg-slate-950/48 shadow-[0_6px_22px_rgba(0,0,0,0.45)] cursor-grab active:cursor-grabbing"
          >
            <span className="pointer-events-none absolute top-2 h-1.5 w-1.5 rounded-full bg-sky-200/40" />
            <span className="pointer-events-none absolute bottom-2 h-1.5 w-1.5 rounded-full bg-sky-200/40" />
            <span className="pointer-events-none absolute left-2 h-1.5 w-1.5 rounded-full bg-sky-200/40" />
            <span className="pointer-events-none absolute right-2 h-1.5 w-1.5 rounded-full bg-sky-200/40" />

            <div
              className={`pointer-events-none flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 transition-colors ${
                moveKnob.active
                  ? 'bg-sky-400/90 border-white shadow-[0_0_16px_rgba(56,189,248,0.75)]'
                  : 'bg-sky-300/70 border-white/70'
              }`}
              style={{
                transform: `translate(${moveKnob.x}px, ${moveKnob.y}px)`,
              }}
            >
              <span className="text-[10px] font-black text-slate-950">حرکت</span>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM-CENTER: Clean Hero Magic Special (ضربه جادویی) keeping maximum width between joysticks */}
      {me && !snapshot.winner && (
        <div className="pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 flex items-center">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onAction('smash');
            }}
            title={`${myPreset?.specialNameFa ?? 'ضربه جادویی'} (E یا کلیک راست)`}
            aria-label={myPreset?.specialNameFa ?? 'ضربه جادویی'}
            className={`flex h-13 w-13 sm:h-15 sm:w-15 flex-col items-center justify-center rounded-full border-2 transition active:scale-90 cursor-pointer tabular-nums-fa ${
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
                  {getSpecialShortLabel(me.style)}
                </span>
              </>
            )}
          </button>
        </div>
      )}

      {/* BOTTOM-RIGHT (FAR EDGE): Dash directly ABOVE Right Directional Attack Joystick */}
      {me && !snapshot.winner && (
        <div className="pointer-events-auto fixed bottom-4 right-2 sm:right-4 flex flex-col items-center gap-2">
          {/* Dash (دَش) — Positioned directly ABOVE Right Attack Joystick */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onAction('dash');
            }}
            title="دَش سریع (Shift)"
            aria-label="دش"
            className={`flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 transition active:scale-90 cursor-pointer tabular-nums-fa ${
              me.dashCooldown > 0
                ? 'bg-slate-950/75 border-white/15 text-slate-400'
                : 'bg-cyan-950/90 border-cyan-300/70 text-cyan-200 hover:bg-cyan-800/90 shadow-[0_4px_16px_rgba(34,211,238,0.35)]'
            }`}
          >
            {me.dashCooldown > 0 ? (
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

          {/* Right Directional Attack Joystick */}
          <div
            onPointerDown={handleAimStart}
            onPointerMove={handleAimMove}
            onPointerUp={handleAimEnd}
            onPointerCancel={handleAimEnd}
            style={{ touchAction: 'none' }}
            title={`بکش برای جهت‌گیری و حمله با ${myPreset?.weaponNameFa ?? 'اسلحه'} (یا کلیک/Space)`}
            className="relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-full border-2 border-rose-300/60 bg-slate-950/52 shadow-[0_6px_24px_rgba(244,63,94,0.3)] cursor-crosshair"
          >
            {aimKnob.active && (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-end pr-0.5"
                style={{ transform: `rotate(${aimKnob.angleDeg}deg)` }}
              >
                <div className="h-0 w-0 border-y-[7px] border-l-[11px] border-y-transparent border-l-amber-300 drop-shadow-[0_0_6px_rgba(253,224,71,0.9)]" />
              </div>
            )}

            <div
              className={`pointer-events-none flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 transition-colors ${
                aimKnob.active
                  ? 'bg-gradient-to-br from-rose-400 to-red-600 border-amber-200 text-white shadow-[0_0_20px_rgba(244,63,94,0.85)]'
                  : 'bg-gradient-to-br from-sky-400 to-rose-500 border-white/80 text-slate-950'
              }`}
              style={{
                transform: `translate(${aimKnob.x}px, ${aimKnob.y}px)`,
              }}
            >
              <Swords className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2.5]" />
              <span className="text-[9px] sm:text-[10px] font-black leading-none mt-0.5">
                {myPreset?.weaponNameFa ?? 'ضربه'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
