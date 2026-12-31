import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  Cloud,
  Coins,
  Copy,
  Crown,
  Flag,
  Gamepad2,
  Lock,
  Map as MapIcon,
  Music,
  Palette,
  PawPrint,
  Play,
  RotateCcw,
  Settings,
  Shield,
  ShoppingBag,
  Skull,
  Sliders,
  Swords,
  Trophy,
  UserCircle2,
  UserCog,
  Users,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { PlayerAccountData } from '../game/accountStore.ts';
import {
  ARMOR_PRESETS,
  ArmorId,
  CameraMode,
  Difficulty,
  GameSettings,
  HERO_PRESETS,
  HeroStyle,
  MATCH_RULE_PRESETS,
  MatchRuleMode,
  MatchSnapshot,
  PET_PRESETS,
  PetId,
  REALM_PRESETS,
  RealmId,
  RoomState,
  SHOP_SKINS,
  SPECIAL_WEAPONS,
  SkinId,
  SpecialWeaponId,
  TARGET_FLAG_CAPTURES,
  TEAM_META,
  TeamId,
  formatPersianNumber,
  getArmorPreset,
  getHeroPreset,
  getPetDamage,
  getPetPreset,
  getSkinPreset,
  getSpecialWeaponPreset,
  isHeroPaidLocked,
} from '../shared/types.ts';
import { ShopTab } from './ShopModal.tsx';
import { TitleEmblem } from './TitleEmblem.tsx';

export type ScreenMode = 'title' | 'online_lobby' | 'playing' | 'paused' | 'gameover';

interface MenuOverlaysProps {
  screen: ScreenMode;
  playerName: string;
  heroStyle: HeroStyle;
  realm: RealmId;
  difficulty: Difficulty;
  teamSize: number;
  ruleMode: MatchRuleMode;
  musicMuted: boolean;
  sfxMuted: boolean;
  roomState: RoomState | null;
  onlinePlayerId: string | null;
  onlineError: string | null;
  onlineBusy: boolean;
  finalSnapshot: MatchSnapshot | null;
  liveSnapshot: MatchSnapshot | null;
  localPlayerId: string;
  account: PlayerAccountData;
  user: User | null;
  lastRewardSudo: number;
  onChangeName: (name: string) => void;
  onChangeStyle: (style: HeroStyle) => void;
  onChangeRealm: (realm: RealmId) => void;
  onChangeDifficulty: (diff: Difficulty) => void;
  onChangeTeamSize: (size: number) => void;
  onChangeRuleMode: (mode: MatchRuleMode) => void;
  onStartOffline: () => void;
  onOpenOnline: () => void;
  onOpenWifi: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onSwitchTeam: (team: TeamId) => void;
  onStartOnlineMatch: () => void;
  onLeaveOnline: () => void;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onOpenShop: (tab?: ShopTab) => void;
  onOpenSettings: () => void;
  onOpenAccount: () => void;
  onOpenTutorial: () => void;
  onEquipSkin: (skinId: SkinId | 'none') => void;
  onEquipArmor: (armorId: ArmorId | 'none') => void;
  onEquipWeapon: (weaponId: SpecialWeaponId | 'none') => void;
  onEquipPet: (petId: PetId | 'none') => void;
  onUpdateSettings: (next: GameSettings) => void;
  cameraMode: CameraMode;
  onChangeCameraMode: (mode: CameraMode) => void;
}

export function MenuOverlays({
  screen,
  playerName,
  heroStyle,
  realm,
  difficulty,
  teamSize,
  ruleMode,
  musicMuted,
  sfxMuted,
  roomState,
  onlinePlayerId,
  onlineError,
  onlineBusy,
  finalSnapshot,
  liveSnapshot,
  localPlayerId,
  account,
  user,
  lastRewardSudo,
  onChangeName,
  onChangeStyle,
  onChangeRealm,
  onChangeDifficulty,
  onChangeTeamSize,
  onChangeRuleMode,
  onStartOffline,
  onOpenOnline,
  onOpenWifi,
  onCreateRoom,
  onJoinRoom,
  onSwitchTeam,
  onStartOnlineMatch,
  onLeaveOnline,
  onResume,
  onRestart,
  onBackToTitle,
  onToggleMusic,
  onToggleSfx,
  onOpenShop,
  onOpenSettings,
  onOpenAccount,
  onOpenTutorial,
  onEquipSkin,
  onEquipArmor,
  onEquipWeapon,
  onEquipPet,
  onUpdateSettings,
  cameraMode,
  onChangeCameraMode,
}: MenuOverlaysProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [pauseTab, setPauseTab] = useState<'stats' | 'loadout' | 'quick'>('stats');

  if (screen === 'playing') return null;

  const activeSkin = getSkinPreset(account.equippedSkin);
  const activeArmor = getArmorPreset(account.equippedArmor);
  const activeSpecialWeapon = getSpecialWeaponPreset(account.equippedWeapon);
  const activePet = getPetPreset(account.equippedPet);
  const activePetLevel =
    account.equippedPet !== 'none' ? (account.petLevels[account.equippedPet] ?? 1) : 1;

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      style={{ touchAction: 'pan-y' }}
      className="fixed inset-0 z-30 flex flex-col bg-gradient-to-b from-slate-950/25 via-slate-950/15 to-slate-950/55 overflow-y-auto"
    >
      {/* Unified Responsive Top Bar: Zero overlap across all mobile & desktop screen widths */}
      <header className="sticky top-0 z-40 w-full shrink-0 bg-slate-950/82 border-b border-sky-200/15 px-2 sm:px-4 py-2">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          {/* Primary Account / Pet / Shop / Utility Group (Right in RTL) */}
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onOpenAccount}
              className="frost-glass-soft flex h-8 items-center gap-1.5 rounded-lg px-2 sm:px-2.5 text-[11px] sm:text-xs font-bold text-white hover:bg-sky-900/60 transition cursor-pointer shrink-0"
            >
              {user ? (
                <Cloud className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              ) : (
                <UserCircle2 className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              )}
              <span className="max-w-[60px] sm:max-w-[96px] truncate">{account.username}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenShop('pets')}
              className="frost-glass-soft flex h-8 items-center gap-1 rounded-lg px-2 sm:px-2.5 text-[11px] sm:text-xs font-black text-emerald-200 border border-emerald-300/40 hover:bg-emerald-900/45 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <PawPrint className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>حیوان</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenShop('sudo')}
              title="خرید سودو از کافه‌بازار"
              className="frost-glass-soft flex h-8 items-center gap-1 rounded-lg px-2 sm:px-2.5 text-[11px] sm:text-xs font-black text-amber-300 border border-amber-300/35 hover:bg-amber-900/40 transition cursor-pointer whitespace-nowrap tabular-nums-fa shrink-0"
            >
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span>{formatPersianNumber(account.bankSudo)}</span>
              <span className="text-[10px] font-black text-emerald-300">+</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="تنظیمات"
              title="تنظیمات"
              className="frost-glass-soft flex h-8 w-8 items-center justify-center rounded-lg text-sky-100 hover:bg-sky-900/60 transition cursor-pointer shrink-0"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenTutorial}
              aria-label="آموزش"
              title="آموزش"
              className="frost-glass-soft flex h-8 w-8 items-center justify-center rounded-lg text-amber-200 hover:bg-amber-900/50 transition cursor-pointer shrink-0"
            >
              <BookOpen className="w-4 h-4" />
            </button>
          </div>

          {/* Audio Controls Group (Left in RTL — Mute/Unmute Only) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleMusic}
              aria-label={musicMuted ? 'موسیقی خاموش' : 'موسیقی بازی'}
              title={musicMuted ? 'موسیقی خاموش' : 'موسیقی بازی'}
              className="frost-glass-soft flex h-8 items-center justify-center gap-1.5 rounded-lg px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold text-sky-100 hover:bg-sky-900/60 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Music className={`w-3.5 h-3.5 shrink-0 ${musicMuted ? 'text-slate-400' : 'text-amber-300'}`} />
              <span className="hidden lg:inline">{musicMuted ? 'موسیقی خاموش' : 'موسیقی'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleSfx}
              aria-label="افکت صوتی"
              title="افکت صوتی"
              className="frost-glass-soft flex h-8 w-8 items-center justify-center rounded-lg text-sky-100 hover:bg-sky-900/60 transition cursor-pointer shrink-0"
            >
              {sfxMuted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 text-sky-300" />}
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 w-full flex flex-col items-center justify-start sm:justify-center px-3 py-3 sm:p-4">
      {/* TITLE SCREEN */}
      {screen === 'title' && (
        <div className="w-full max-w-2xl flex flex-col items-center gap-3.5 my-auto">
          <TitleEmblem />

          <div className="frost-glass w-full rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5">
            {/* Player Name + Difficulty + Team Size (up to 5v5) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-sky-200/85 mb-1">
                  نام پهلوان شما
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={playerName}
                  onChange={(e) => onChangeName(e.target.value)}
                  placeholder="پهلوان یخی"
                  className="w-full rounded-xl bg-slate-950/60 border border-sky-200/20 px-3 py-2 text-sm font-bold text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-sky-200/85 mb-1">
                  درجه سختی آفلاین
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-950/55 p-1 border border-sky-200/15">
                  {([
                    { id: 'easy', label: 'آسان' },
                    { id: 'normal', label: 'معمولی' },
                    { id: 'epic', label: 'حماسی' },
                  ] as const).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onChangeDifficulty(d.id)}
                      className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                        difficulty === d.id
                          ? 'bg-sky-400 text-slate-950'
                          : 'text-sky-100/80 hover:bg-white/5'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-sky-200/85 mb-1">
                  اندازه تیم (تا ۵ نفر)
                </label>
                <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-950/55 p-1 border border-sky-200/15 tabular-nums-fa">
                  {[2, 3, 4, 5].map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onChangeTeamSize(sz)}
                      className={`rounded-lg py-1.5 text-xs font-black transition cursor-pointer whitespace-nowrap ${
                        teamSize === sz
                          ? 'bg-emerald-400 text-slate-950'
                          : 'text-sky-100/80 hover:bg-white/5'
                      }`}
                    >
                      {formatPersianNumber(sz)}×{formatPersianNumber(sz)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Match Style Selector: Classic, Gol Koochik (Rocket League), Capture the Flag */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-200/85 mb-1.5">
                <Gamepad2 className="w-3.5 h-3.5 text-amber-300" />
                <span>سبک بازی</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {MATCH_RULE_PRESETS.map((m) => {
                  const selected = ruleMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeRuleMode(m.id)}
                      className={`rounded-xl px-2.5 py-2 text-right transition cursor-pointer border-2 ${
                        selected
                          ? 'bg-white/15 border-amber-300 text-white'
                          : 'bg-slate-950/50 border-white/10 text-sky-100/80 hover:border-sky-300/45'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: m.badgeColor }}
                        />
                        <span className="text-xs sm:text-sm font-black truncate">{m.titleFa}</span>
                      </div>
                      <div className="text-[10px] text-sky-200/75 truncate mt-0.5">
                        {m.subtitleFa}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Playable Realms Selector (Live 3D Preview behind glass!) */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-200/85 mb-1.5">
                <MapIcon className="w-3.5 h-3.5 text-sky-300" />
                <span>انتخاب سرزمین نبرد ({formatPersianNumber(REALM_PRESETS.length)} سرزمین)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {REALM_PRESETS.map((r) => {
                  const selected = realm === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onChangeRealm(r.id)}
                      className={`rounded-xl px-2.5 py-2 text-right transition cursor-pointer border ${
                        selected
                          ? 'bg-white/15 border-sky-300 text-white'
                          : 'bg-slate-950/45 border-white/10 text-sky-100/80 hover:border-sky-300/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: r.badgeColor }}
                        />
                        <span className="text-xs font-bold truncate">{r.titleFa}</span>
                      </div>
                      <div className="text-[10px] text-sky-200/70 truncate mt-0.5">
                        {r.subtitleFa}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hero Characters + Paid Epic & Legendary + Custom Hero Creator Card */}
            <div>
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-sky-200/85 mb-1.5">
                <span>انتخاب کاراکتر ({formatPersianNumber(HERO_PRESETS.length)} قهرمان)</span>
                <button
                  type="button"
                  onClick={() => onOpenShop('heroes')}
                  className="text-[11px] font-black text-amber-300 hover:text-amber-200 cursor-pointer shrink-0"
                >
                  قهرمانان اپیک و لجندری ←
                </button>
              </div>
              <div className="max-h-[268px] sm:max-h-[296px] overflow-y-auto pr-0.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {HERO_PRESETS.filter((h) => h.style !== 'custom').map((preset) => {
                  const selected = heroStyle === preset.style;
                  const isLegendary = preset.rarity === 'legendary';
                  const isEpic = preset.rarity === 'epic';
                  const locked = isHeroPaidLocked(preset.style, account.unlockedHeroes);
                  return (
                    <button
                      key={preset.style}
                      type="button"
                      onClick={() =>
                        locked ? onOpenShop('heroes') : onChangeStyle(preset.style)
                      }
                      className={`group flex flex-col items-stretch overflow-hidden rounded-xl text-right transition cursor-pointer border-2 ${
                        selected
                          ? isLegendary
                            ? 'bg-amber-500/25 border-yellow-300 text-white'
                            : isEpic
                              ? 'bg-fuchsia-500/25 border-fuchsia-300 text-white'
                              : 'bg-sky-500/25 border-amber-300 text-white'
                          : isLegendary
                            ? 'bg-gradient-to-b from-amber-950/60 via-slate-950/75 to-slate-950/85 border-amber-400/75 text-amber-50 hover:border-yellow-300'
                            : isEpic
                              ? 'bg-gradient-to-b from-fuchsia-950/55 via-slate-950/75 to-slate-950/85 border-fuchsia-400/70 text-fuchsia-50 hover:border-fuchsia-300'
                              : 'bg-slate-950/55 border-white/10 text-sky-100/85 hover:border-sky-300/50'
                      }`}
                    >
                      <div className="relative aspect-[5/4] w-full overflow-hidden bg-slate-900">
                        <img
                          src={preset.portraitUrl}
                          alt={preset.titleFa}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className={`h-full w-full object-cover object-top ${locked ? 'opacity-70' : ''}`}
                        />
                        <div className="absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-slate-950/90 to-transparent" />
                        <span
                          className="absolute top-1.5 right-1.5 rounded-md bg-slate-950/85 border border-white/15 px-1.5 py-0.5 text-[10px] font-black"
                          style={{ color: preset.accentHex }}
                        >
                          {preset.weaponNameFa}
                        </span>
                        {isLegendary && (
                          <span className="absolute bottom-1 right-1.5 rounded bg-gradient-to-l from-amber-400 to-yellow-300 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                            ★ لجندری
                          </span>
                        )}
                        {isEpic && (
                          <span className="absolute bottom-1 right-1.5 rounded bg-gradient-to-l from-fuchsia-500 to-purple-500 px-1.5 py-0.5 text-[9px] font-black text-white">
                            ✦ اپیک
                          </span>
                        )}
                        {locked ? (
                          <span className="absolute top-1.5 left-1.5 flex items-center gap-0.5 rounded-md bg-slate-950/90 border border-amber-300/65 px-1.5 py-0.5 text-[9px] font-black text-amber-300 tabular-nums-fa">
                            <Lock className="h-2.5 w-2.5" />
                            <span>{formatPersianNumber(preset.price ?? 0)}</span>
                          </span>
                        ) : (
                          selected && (
                            <span className="absolute top-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                            </span>
                          )
                        )}
                      </div>
                      <div className="px-2 py-1.5 flex flex-col gap-0.5">
                        <div
                          className={`text-xs font-black truncate ${
                            isLegendary ? 'text-amber-300' : isEpic ? 'text-fuchsia-200' : 'text-white'
                          }`}
                        >
                          {preset.titleFa}
                        </div>
                        <div className="text-[10px] font-bold text-amber-200/90 truncate">
                          {locked
                            ? `پولی · ${formatPersianNumber(preset.price ?? 0)} سودو`
                            : `جادو: ${preset.specialNameFa}`}
                        </div>
                      </div>
                    </button>
                  );
                })}

                {/* Custom Player Hero Card */}
                <button
                  type="button"
                  onClick={() => onChangeStyle('custom')}
                  className={`group flex flex-col items-stretch overflow-hidden rounded-xl text-right transition cursor-pointer border-2 ${
                    heroStyle === 'custom'
                      ? 'bg-purple-500/25 border-amber-300 text-white'
                      : 'bg-slate-950/55 border-purple-300/30 text-sky-100/85 hover:border-purple-300/70'
                  }`}
                >
                  <div
                    className="relative aspect-[5/4] w-full overflow-hidden flex items-center justify-center"
                    style={{
                      background: `linear-gradient(135deg, ${account.customHero.primaryHex}, ${account.customHero.capeHex})`,
                    }}
                  >
                    <UserCog className="h-10 w-10 text-white/90" />
                    <span className="absolute top-1.5 right-1.5 rounded-md bg-slate-950/85 border border-white/15 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                      شخصی‌سازی
                    </span>
                    {heroStyle === 'custom' && (
                      <span className="absolute top-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="px-2 py-1.5 flex flex-col gap-0.5">
                    <div className="text-xs font-black text-white truncate">
                      {account.customHero.name || 'قهرمان شخصی'}
                    </div>
                    <div className="text-[10px] font-bold text-purple-200 truncate">
                      قابل ویرایش در فروشگاه
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Active Loadout Strip (Equipped Pet / Skin / Armor / Special Weapon) */}
            {(activePet || activeSkin || activeArmor || activeSpecialWeapon) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/55 border border-amber-300/25 px-3 py-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-2.5">
                  {activePet && (
                    <span className="flex items-center gap-1 font-bold text-emerald-200 tabular-nums-fa">
                      <PawPrint className="h-3.5 w-3.5 text-emerald-300" />
                      حیوان: {activePet.emoji} {activePet.shortNameFa} (قدرت {formatPersianNumber(getPetDamage(activePetLevel))})
                    </span>
                  )}
                  {activeSkin && (
                    <span className="flex items-center gap-1 font-bold text-purple-200">
                      <Palette className="h-3.5 w-3.5 text-purple-300" />
                      اسکین: {activeSkin.titleFa}
                    </span>
                  )}
                  {activeArmor && (
                    <span className="flex items-center gap-1 font-bold text-sky-200">
                      <Shield className="h-3.5 w-3.5 text-sky-300" />
                      زره: {activeArmor.titleFa}
                    </span>
                  )}
                  {activeSpecialWeapon && (
                    <span className="flex items-center gap-1 font-bold text-amber-200">
                      <Swords className="h-3.5 w-3.5 text-amber-300" />
                      سلاح ویژه: {activeSpecialWeapon.titleFa}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenShop(activePet ? 'pets' : 'armor')}
                  className="text-sky-300 hover:text-sky-200 font-black cursor-pointer"
                >
                  تغییر تجهیزات
                </button>
              </div>
            )}

            {/* Quick Feature Buttons Row: Pet, Shop/Upgrades, Custom Hero, Settings, Tutorial */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => onOpenShop('pets')}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-emerald-500/85 to-teal-500/85 hover:from-emerald-400 hover:to-teal-400 border border-emerald-300/50 py-2 text-xs font-black text-slate-950 transition cursor-pointer"
              >
                <PawPrint className="h-4 w-4" />
                <span>حیوان</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenShop('skins')}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-purple-500/80 to-indigo-500/80 hover:from-purple-400 hover:to-indigo-400 border border-purple-300/40 py-2 text-xs font-black text-white transition cursor-pointer"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>فروشگاه و ارتقا</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenShop('custom')}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-950/60 hover:bg-white/15 border border-sky-300/30 py-2 text-xs font-black text-sky-100 transition cursor-pointer"
              >
                <UserCog className="h-4 w-4 text-amber-300" />
                <span>ساخت قهرمان</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-950/60 hover:bg-white/15 border border-white/15 py-2 text-xs font-black text-sky-100 transition cursor-pointer"
              >
                <Settings className="h-4 w-4 text-sky-300" />
                <span>تنظیمات بازی</span>
              </button>
              <button
                type="button"
                onClick={onOpenTutorial}
                className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 rounded-xl bg-slate-950/60 hover:bg-white/15 border border-white/15 py-2 text-xs font-black text-amber-200 transition cursor-pointer"
              >
                <BookOpen className="h-4 w-4 text-amber-300" />
                <span>آموزش بازی</span>
              </button>
            </div>

            {/* Primary Offline, Wi-Fi LAN & Online Mode Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={onStartOffline}
                className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-sky-400 to-teal-400 hover:from-sky-300 hover:to-teal-300 active:scale-[0.98] px-4 py-3 text-sm sm:text-base font-black text-slate-950 shadow-lg shadow-sky-500/25 transition cursor-pointer whitespace-nowrap"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>آفلاین ({formatPersianNumber(teamSize)}×{formatPersianNumber(teamSize)})</span>
              </button>

              <button
                type="button"
                onClick={onOpenWifi}
                className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-emerald-400 to-lime-400 hover:from-emerald-300 hover:to-lime-300 active:scale-[0.98] px-4 py-3 text-sm sm:text-base font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition cursor-pointer whitespace-nowrap"
              >
                <Wifi className="w-5 h-5" />
                <span>هات‌اسپات و لن</span>
              </button>

              <button
                type="button"
                disabled
                aria-disabled="true"
                title="به‌زودی فعال می‌شود"
                className="flex items-center justify-center gap-2 rounded-xl bg-slate-800/60 border border-slate-500/35 px-4 py-3 text-sm sm:text-base font-bold text-slate-400 opacity-55 cursor-not-allowed whitespace-nowrap select-none"
              >
                <Users className="w-5 h-5 text-slate-400/80" />
                <span>بازی آنلاین (به‌زودی)</span>
              </button>
            </div>
          </div>

          <div className="text-xs text-sky-100/80 text-center px-3">
            حرکت: WASD · حمله: کلیک / Space · جادو: E · قدرت اسرارآمیز: R · قلاب: Q · دَش: Shift
          </div>
        </div>
      )}

      {/* ONLINE MULTIPLAYER LOBBY */}
      {screen === 'online_lobby' && (
        <div className="frost-glass w-full max-w-lg rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-black text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-300" />
              <span>اتاق بازی آنلاین با دوستان</span>
            </h2>
            <button
              type="button"
              onClick={onLeaveOnline}
              className="flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-bold text-sky-100 transition cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>بازگشت</span>
            </button>
          </div>

          {onlineError && (
            <div className="rounded-xl bg-rose-950/80 border border-rose-400/40 px-3.5 py-2 text-xs font-bold text-rose-100">
              {onlineError}
            </div>
          )}

          {/* Compact 7-Hero Picker inside Online Lobby so players can switch anytime! */}
          <div>
            <div className="text-xs font-semibold text-sky-200/80 mb-1.5">
              کاراکتر شما:{' '}
              <span className="text-amber-300 font-black">
                {HERO_PRESETS.find((h) => h.style === heroStyle)?.titleFa}
              </span>
            </div>
            <div className="max-h-[144px] overflow-y-auto grid grid-cols-4 sm:grid-cols-6 gap-1.5">
              {HERO_PRESETS.filter((h) => h.style !== 'custom').map((preset) => {
                const selected = heroStyle === preset.style;
                const locked = isHeroPaidLocked(preset.style, account.unlockedHeroes);
                return (
                  <button
                    key={preset.style}
                    type="button"
                    onClick={() => (locked ? onOpenShop('heroes') : onChangeStyle(preset.style))}
                    title={
                      locked
                        ? `${preset.titleFa} (قفل · ${formatPersianNumber(preset.price ?? 0)} سودو)`
                        : `${preset.titleFa} (${preset.weaponNameFa})`
                    }
                    className={`relative flex flex-col items-center overflow-hidden rounded-lg border-2 p-0.5 transition cursor-pointer ${
                      selected
                        ? 'bg-sky-500/25 border-amber-300'
                        : 'bg-slate-950/55 border-white/10 hover:border-sky-300/50'
                    }`}
                  >
                    <img
                      src={preset.portraitUrl}
                      alt={preset.titleFa}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className={`h-10 w-full rounded object-cover object-top ${locked ? 'opacity-55' : ''}`}
                    />
                    {locked && (
                      <Lock className="absolute top-1 left-1 h-3 w-3 text-amber-300" />
                    )}
                    <span className="text-[9px] font-black text-white truncate w-full text-center mt-0.5">
                      {preset.titleFa.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {!roomState ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-sky-100/85 leading-relaxed">
                اتاق بسازید و کد ۴ رقمی آن را برای دوستانتان بفرستید، یا کد اتاق دوستتان را وارد کنید. جایگاه‌های خالی (تا ۵ در برابر ۵) با هوش مصنوعی پر می‌شوند.
              </p>

              <button
                type="button"
                disabled={onlineBusy}
                onClick={onCreateRoom}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-sky-400 to-teal-400 hover:from-sky-300 hover:to-teal-300 py-3.5 text-base font-black text-slate-950 transition cursor-pointer disabled:opacity-60"
              >
                <Swords className="w-5 h-5" />
                <span>{onlineBusy ? 'در حال اتصال...' : 'ساخت اتاق جدید'}</span>
              </button>

              <div className="flex items-center gap-3 text-xs text-sky-200/60">
                <div className="h-px flex-1 bg-sky-200/15" />
                <span>یا ورود با کد اتاق</span>
                <div className="h-px flex-1 bg-sky-200/15" />
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  dir="ltr"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="کد اتاق (مثلاً A7K9)"
                  className="flex-1 rounded-xl bg-slate-950/65 border border-sky-200/20 px-4 py-2.5 text-center text-base font-black tracking-widest text-white placeholder:text-slate-400 placeholder:tracking-normal focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  disabled={onlineBusy || joinCode.trim().length < 3}
                  onClick={() => onJoinRoom(joinCode)}
                  className="rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-2.5 text-sm font-black text-slate-950 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  ورود به اتاق
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between rounded-xl bg-slate-950/60 border border-amber-300/30 px-4 py-3">
                <div>
                  <div className="text-xs text-sky-200/75">کد اتاق برای ارسال به دوستان</div>
                  <div dir="ltr" className="text-2xl font-black tracking-[0.22em] text-amber-300 mt-0.5">
                    {roomState.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyCode(roomState.code)}
                  className="flex items-center gap-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 px-3 py-2 text-xs font-bold text-amber-200 transition cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'کپی شد!' : 'کپی کد'}</span>
                </button>
              </div>

              {/* Match Style Picker inside Online Lobby */}
              <div>
                <div className="text-xs font-semibold text-sky-200/80 mb-1.5">
                  سبک مسابقه {roomState.hostId === onlinePlayerId ? '(قابل تغییر توسط میزبان)' : ''}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {MATCH_RULE_PRESETS.map((m) => {
                    const selected = (roomState.ruleMode ?? 'classic') === m.id;
                    const canPick = roomState.hostId === onlinePlayerId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={!canPick}
                        onClick={() => canPick && onChangeRuleMode(m.id)}
                        className={`rounded-lg px-2 py-1.5 text-xs font-black border transition ${
                          selected
                            ? 'bg-amber-400 border-amber-200 text-slate-950'
                            : 'bg-slate-950/45 border-white/10 text-sky-200/75'
                        } ${canPick ? 'cursor-pointer hover:border-amber-300/60' : 'cursor-default'}`}
                      >
                        {m.titleFa}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Realm Picker inside Online Lobby (Host can switch live!) */}
              <div>
                <div className="text-xs font-semibold text-sky-200/80 mb-1.5">
                  سرزمین مسابقه {roomState.hostId === onlinePlayerId ? '(قابل تغییر توسط میزبان)' : ''}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {REALM_PRESETS.map((r) => {
                    const selected = roomState.realm === r.id;
                    const canPick = roomState.hostId === onlinePlayerId;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={!canPick}
                        onClick={() => canPick && onChangeRealm(r.id)}
                        className={`rounded-lg px-2 py-1.5 text-xs font-bold border transition ${
                          selected
                            ? 'bg-sky-500/30 border-sky-300 text-white'
                            : 'bg-slate-950/45 border-white/10 text-sky-200/70'
                        } ${canPick ? 'cursor-pointer hover:border-sky-300/50' : 'cursor-default'}`}
                      >
                        {r.titleFa}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Team Size (2v2 .. 5v5) inside Online Lobby */}
              <div>
                <div className="text-xs font-semibold text-sky-200/80 mb-1.5">
                  تعداد بازیکن در هر تیم (حداکثر ۵ نفر){' '}
                  {roomState.hostId === onlinePlayerId ? '(قابل تغییر توسط میزبان)' : ''}
                </div>
                <div className="grid grid-cols-4 gap-1.5 tabular-nums-fa">
                  {[2, 3, 4, 5].map((sz) => {
                    const selected = (roomState.teamSize || 2) === sz;
                    const canPick = roomState.hostId === onlinePlayerId;
                    return (
                      <button
                        key={sz}
                        type="button"
                        disabled={!canPick}
                        onClick={() => canPick && onChangeTeamSize(sz)}
                        className={`rounded-lg py-1.5 text-xs font-black border transition ${
                          selected
                            ? 'bg-emerald-400 border-emerald-200 text-slate-950'
                            : 'bg-slate-950/45 border-white/10 text-sky-200/75'
                        } ${canPick ? 'cursor-pointer hover:border-emerald-300/50' : 'cursor-default'}`}
                      >
                        {formatPersianNumber(sz)}×{formatPersianNumber(sz)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Up to 5v5 Team Rosters */}
              <div className="grid grid-cols-2 gap-3">
                {(['blue', 'red'] as TeamId[]).map((team) => {
                  const members = roomState.players.filter((p) => p.team === team);
                  const isMyTeam = members.some((m) => m.id === onlinePlayerId);
                  const cap = roomState.teamSize || 2;
                  return (
                    <div
                      key={team}
                      className={`rounded-xl p-3 border ${
                        team === 'blue'
                          ? 'bg-teal-950/55 border-teal-400/35'
                          : 'bg-rose-950/55 border-rose-400/35'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span
                          className={`text-sm font-black ${
                            team === 'blue' ? 'text-teal-300' : 'text-rose-300'
                          }`}
                        >
                          {TEAM_META[team].nameFa} ({formatPersianNumber(members.length)}/
                          {formatPersianNumber(cap)})
                        </span>
                        {!isMyTeam && members.length < cap && (
                          <button
                            type="button"
                            onClick={() => onSwitchTeam(team)}
                            className="rounded-md bg-white/10 hover:bg-white/20 px-2 py-0.5 text-[11px] font-bold text-white cursor-pointer"
                          >
                            عضویت
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col gap-1.5">
                        {Array.from({ length: cap }).map((_, slot) => {
                          const p = members[slot];
                          return (
                            <div
                              key={slot}
                              className="flex items-center justify-between rounded-lg bg-slate-950/55 px-2.5 py-1.5 text-xs"
                            >
                              {p ? (
                                <>
                                  <span className="font-bold text-white truncate">
                                    {p.name}
                                    {p.id === onlinePlayerId ? ' (شما)' : ''}
                                  </span>
                                  {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                                </>
                              ) : (
                                <span className="text-slate-400">هوش مصنوعی (جایگاه خالی)</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {roomState.hostId === onlinePlayerId ? (
                <button
                  type="button"
                  onClick={onStartOnlineMatch}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-emerald-400 to-teal-500 hover:from-emerald-300 hover:to-teal-400 py-3.5 text-base font-black text-slate-950 transition cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>
                    شروع مسابقه ({formatPersianNumber(roomState.teamSize || 2)}×
                    {formatPersianNumber(roomState.teamSize || 2)} ·{' '}
                    {formatPersianNumber(roomState.players.length)} بازیکن)
                  </span>
                </button>
              ) : (
                <div className="rounded-xl bg-slate-950/50 py-3 text-center text-xs font-bold text-sky-200">
                  منتظر شروع مسابقه توسط میزبان اتاق...
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* PROFESSIONAL INTERACTIVE PAUSE COMMAND CENTER */}
      {screen === 'paused' && (
        <div className="frost-glass w-full max-w-2xl rounded-2xl overflow-hidden flex flex-col my-auto">
          {/* Top Command Bar */}
          <div className="flex items-center justify-between border-b border-sky-200/15 bg-slate-950/55 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/20 border border-sky-300/40 text-sky-300">
                <Sliders className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black text-white">مرکز فرماندهی نبرد</h2>
                <div className="text-[11px] text-sky-200/75">
                  بازی متوقف است · تجهیزات، آمار زنده و تنظیمات را کنترل کن
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onResume}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-sky-400 to-teal-400 hover:from-sky-300 hover:to-teal-300 px-4 py-2 text-xs sm:text-sm font-black text-slate-950 shadow transition cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>ادامه نبرد</span>
            </button>
          </div>

          {/* Interactive Tabs */}
          <div className="grid grid-cols-3 gap-1.5 border-b border-sky-200/15 bg-slate-950/40 p-2">
            {([
              { id: 'stats', label: 'آمار زنده نبرد', icon: BarChart3 },
              { id: 'loadout', label: 'قهرمان و تجهیزات', icon: Swords },
              { id: 'quick', label: 'تنظیمات سریع', icon: Settings },
            ] as const).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPauseTab(t.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition cursor-pointer ${
                    pauseTab === t.id
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-sky-100/80 hover:bg-white/10'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-4 sm:p-5 flex flex-col gap-4 max-h-[60vh] overflow-y-auto">
            {/* TAB 1: LIVE MATCH SCOREBOARD & VITALS */}
            {pauseTab === 'stats' && liveSnapshot && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2.5 tabular-nums-fa">
                  <div className="rounded-xl bg-teal-950/55 border border-teal-400/35 p-3 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-black text-teal-200">{TEAM_META.blue.nameFa}</div>
                      <div className="flex items-center gap-1 text-[10px] font-bold text-teal-300/90 mt-0.5">
                        {liveSnapshot.ruleMode === 'capture_flag' ? (
                          <>
                            <Flag className="h-3 w-3" />
                            <span>
                              {formatPersianNumber(liveSnapshot.teamFlagCaptures?.blue ?? 0)} / {formatPersianNumber(TARGET_FLAG_CAPTURES)} فتح پرچم
                            </span>
                          </>
                        ) : liveSnapshot.ruleMode === 'gol_koochik' ? (
                          <span>
                            ⚽ {formatPersianNumber(liveSnapshot.teamGoals?.blue ?? 0)} گل
                          </span>
                        ) : (
                          <>
                            <Skull className="h-3 w-3" />
                            <span>
                              {formatPersianNumber(liveSnapshot.teamKills?.blue ?? 0)} / {formatPersianNumber(liveSnapshot.killGoal ?? 20)} کیل
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="text-xl font-black text-white">
                      {liveSnapshot.ruleMode === 'capture_flag'
                        ? formatPersianNumber(liveSnapshot.teamFlagCaptures?.blue ?? 0)
                        : liveSnapshot.ruleMode === 'gol_koochik'
                          ? formatPersianNumber(liveSnapshot.teamGoals?.blue ?? 0)
                          : formatPersianNumber(liveSnapshot.teamSudo.blue)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-rose-950/55 border border-rose-400/35 p-3 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-black text-rose-200">{TEAM_META.red.nameFa}</div>
                      <div className="flex items-center gap-1 text-[10px] font-bold text-rose-300/90 mt-0.5">
                        {liveSnapshot.ruleMode === 'capture_flag' ? (
                          <>
                            <Flag className="h-3 w-3" />
                            <span>
                              {formatPersianNumber(liveSnapshot.teamFlagCaptures?.red ?? 0)} / {formatPersianNumber(TARGET_FLAG_CAPTURES)} فتح پرچم
                            </span>
                          </>
                        ) : liveSnapshot.ruleMode === 'gol_koochik' ? (
                          <span>
                            ⚽ {formatPersianNumber(liveSnapshot.teamGoals?.red ?? 0)} گل
                          </span>
                        ) : (
                          <>
                            <Skull className="h-3 w-3" />
                            <span>
                              {formatPersianNumber(liveSnapshot.teamKills?.red ?? 0)} / {formatPersianNumber(liveSnapshot.killGoal ?? 20)} کیل
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="text-xl font-black text-white">
                      {liveSnapshot.ruleMode === 'capture_flag'
                        ? formatPersianNumber(liveSnapshot.teamFlagCaptures?.red ?? 0)
                        : liveSnapshot.ruleMode === 'gol_koochik'
                          ? formatPersianNumber(liveSnapshot.teamGoals?.red ?? 0)
                          : formatPersianNumber(liveSnapshot.teamSudo.red)}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-950/60 border border-sky-200/15 overflow-hidden">
                  <div className="grid grid-cols-12 px-3 py-2 text-[11px] font-bold text-sky-200/75 border-b border-white/10">
                    <span className="col-span-5">پهلوان</span>
                    <span className="col-span-2 text-center">سطح</span>
                    <span className="col-span-3 text-center">سودو</span>
                    <span className="col-span-2 text-center">ناک‌اوت</span>
                  </div>
                  {liveSnapshot.fighters
                    .slice()
                    .sort((a, b) => b.totalSudoEarned - a.totalSudoEarned)
                    .map((f) => (
                      <div
                        key={f.id}
                        className={`grid grid-cols-12 items-center px-3 py-2 text-xs tabular-nums-fa border-b border-white/5 last:border-b-0 ${
                          f.id === localPlayerId ? 'bg-sky-500/20 font-black' : ''
                        }`}
                      >
                        <span className="col-span-5 flex items-center gap-1.5 truncate text-white">
                          <span
                            className={`h-2.5 w-2.5 rounded-sm shrink-0 ${
                              f.team === 'blue' ? 'bg-teal-400' : 'bg-rose-400'
                            }`}
                          />
                          <span className="truncate">{f.name}</span>
                        </span>
                        <span className="col-span-2 text-center text-amber-300 font-bold">
                          {formatPersianNumber(f.level)}
                        </span>
                        <span className="col-span-3 text-center text-sky-100">
                          {formatPersianNumber(f.totalSudoEarned)}
                        </span>
                        <span className="col-span-2 text-center text-emerald-300">
                          {formatPersianNumber(f.kills)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* TAB 2: LIVE HERO + SKIN + SPECIAL WEAPON SWITCHER */}
            {pauseTab === 'loadout' && (
              <div className="flex flex-col gap-3.5 text-right">
                <div>
                  <div className="text-xs font-bold text-sky-200/90 mb-1.5">
                    تغییر فوری کاراکتر:{' '}
                    <span className="text-amber-300 font-black">
                      {getHeroPreset(heroStyle, account.customHero).titleFa}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {HERO_PRESETS.filter((h) => h.style !== 'custom').map((preset) => {
                      const selected = heroStyle === preset.style;
                      const isLegendary = preset.rarity === 'legendary';
                      const isEpic = preset.rarity === 'epic';
                      const locked = isHeroPaidLocked(preset.style, account.unlockedHeroes);
                      return (
                        <button
                          key={preset.style}
                          type="button"
                          onClick={() =>
                            locked ? onOpenShop('heroes') : onChangeStyle(preset.style)
                          }
                          className={`relative flex flex-col items-center overflow-hidden rounded-lg border-2 p-1 transition cursor-pointer ${
                            selected
                              ? 'bg-sky-500/30 border-amber-300'
                              : isLegendary
                                ? 'bg-amber-950/50 border-amber-400/70 hover:border-yellow-300'
                                : isEpic
                                  ? 'bg-fuchsia-950/50 border-fuchsia-400/65 hover:border-fuchsia-300'
                                  : 'bg-slate-950/55 border-white/10 hover:border-sky-300/50'
                          }`}
                        >
                          <img
                            src={preset.portraitUrl}
                            alt={preset.titleFa}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className={`h-11 w-full rounded object-cover object-top ${locked ? 'opacity-55' : ''}`}
                          />
                          {locked ? (
                            <span className="absolute top-1 left-1 rounded bg-slate-950/90 p-0.5 text-amber-300">
                              <Lock className="h-2.5 w-2.5" />
                            </span>
                          ) : null}
                          {isLegendary && (
                            <span className="absolute top-1 right-1 rounded bg-amber-400 px-1 text-[8px] font-black text-slate-950">
                              ★
                            </span>
                          )}
                          {isEpic && (
                            <span className="absolute top-1 right-1 rounded bg-fuchsia-500 px-1 text-[8px] font-black text-white">
                              ✦
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-black truncate w-full text-center mt-0.5 ${
                              isLegendary ? 'text-amber-300' : isEpic ? 'text-fuchsia-200' : 'text-white'
                            }`}
                          >
                            {preset.titleFa}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => onChangeStyle('custom')}
                      className={`flex flex-col items-center justify-center rounded-lg border-2 p-1 transition cursor-pointer ${
                        heroStyle === 'custom'
                          ? 'bg-purple-500/30 border-amber-300'
                          : 'bg-slate-950/55 border-purple-300/35 hover:border-purple-300/70'
                      }`}
                    >
                      <UserCog className="h-6 w-6 text-purple-200 mb-1" />
                      <span className="text-[10px] font-black text-white truncate w-full text-center">
                        {account.customHero.name}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Quick Unlocked Skin Switcher */}
                <div>
                  <div className="text-xs font-bold text-sky-200/90 mb-1.5">اسکین‌های بازشده شما</div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEquipSkin('none')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                        account.equippedSkin === 'none'
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-slate-950/60 text-sky-100 border-white/10'
                      }`}
                    >
                      بدون اسکین
                    </button>
                    {account.unlockedSkins.map((sid) => {
                      const sk = SHOP_SKINS.find((s) => s.id === sid);
                      if (!sk) return null;
                      return (
                        <button
                          key={sid}
                          type="button"
                          onClick={() => onEquipSkin(sid)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                            account.equippedSkin === sid
                              ? 'bg-amber-400 text-slate-950 border-amber-200'
                              : 'bg-slate-950/60 text-sky-100 border-white/15'
                          }`}
                        >
                          {sk.titleFa}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Unlocked Armor Switcher */}
                <div>
                  <div className="text-xs font-bold text-sky-200/90 mb-1.5">سپر و زره‌های بازشده</div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEquipArmor('none')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                        account.equippedArmor === 'none'
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-slate-950/60 text-sky-100 border-white/10'
                      }`}
                    >
                      بدون سپر/زره
                    </button>
                    {account.unlockedArmors.map((aid) => {
                      const ar = ARMOR_PRESETS.find((a) => a.id === aid);
                      if (!ar) return null;
                      return (
                        <button
                          key={aid}
                          type="button"
                          onClick={() => onEquipArmor(aid)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                            account.equippedArmor === aid
                              ? 'bg-amber-400 text-slate-950 border-amber-200'
                              : 'bg-slate-950/60 text-sky-100 border-white/15'
                          }`}
                        >
                          {ar.titleFa}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Unlocked Special Weapon Switcher */}
                <div>
                  <div className="text-xs font-bold text-sky-200/90 mb-1.5">سلاح‌های ویژه بازشده</div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEquipWeapon('none')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                        account.equippedWeapon === 'none'
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-slate-950/60 text-sky-100 border-white/10'
                      }`}
                    >
                      سلاح پیش‌فرض قهرمان
                    </button>
                    {account.unlockedWeapons.map((wid) => {
                      const wp = SPECIAL_WEAPONS.find((w) => w.id === wid);
                      if (!wp) return null;
                      return (
                        <button
                          key={wid}
                          type="button"
                          onClick={() => onEquipWeapon(wid)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                            account.equippedWeapon === wid
                              ? 'bg-amber-400 text-slate-950 border-amber-200'
                              : 'bg-slate-950/60 text-sky-100 border-white/15'
                          }`}
                        >
                          {wp.titleFa}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Unlocked Companion Pet Switcher */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-emerald-200/95">حیوان‌های یار بازشده</span>
                    <button
                      type="button"
                      onClick={() => onOpenShop('pets')}
                      className="text-[11px] font-black text-emerald-300 hover:text-emerald-200 cursor-pointer"
                    >
                      خرید و ارتقای حیوان
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEquipPet('none')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                        account.equippedPet === 'none'
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-slate-950/60 text-sky-100 border-white/10'
                      }`}
                    >
                      بدون حیوان
                    </button>
                    {account.unlockedPets.map((pid) => {
                      const pt = PET_PRESETS.find((p) => p.id === pid);
                      if (!pt) return null;
                      const lv = account.petLevels[pid] ?? 1;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => onEquipPet(pid)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer tabular-nums-fa ${
                            account.equippedPet === pid
                              ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                              : 'bg-slate-950/60 text-sky-100 border-white/15'
                          }`}
                        >
                          {pt.emoji} {pt.shortNameFa} (قدرت {formatPersianNumber(getPetDamage(lv))})
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: QUICK IN-MATCH SETTINGS */}
            {pauseTab === 'quick' && (
              <div className="flex flex-col gap-3">
                <div className="rounded-xl bg-slate-950/55 border border-white/10 p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-sky-100 mb-2">
                    <span>زاویه دوربین</span>
                    <span className="text-[10px] text-sky-300/80">کلید V</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeCameraMode('topdown')}
                      className={`rounded-xl py-2 text-xs font-black transition cursor-pointer ${
                        cameraMode === 'topdown'
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-white/5 text-sky-100/80 hover:bg-white/10'
                      }`}
                    >
                      نمای بالا
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeCameraMode('third_person')}
                      className={`rounded-xl py-2 text-xs font-black transition cursor-pointer ${
                        cameraMode === 'third_person'
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-white/5 text-sky-100/80 hover:bg-white/10'
                      }`}
                    >
                      سوم‌شخص سه‌بعدی
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-950/55 border border-white/10 p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-sky-100 mb-1.5">
                    <span>فاصله دوربین</span>
                    <span className="text-amber-300 tabular-nums-fa">
                      {formatPersianNumber(Math.round(account.settings.cameraZoom))} متر
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={34}
                    step={0.5}
                    value={account.settings.cameraZoom}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...account.settings,
                        cameraZoom: Number(e.target.value),
                      })
                    }
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...account.settings,
                        showMinimap: !account.settings.showMinimap,
                      })
                    }
                    className={`rounded-xl py-2.5 px-3 text-xs font-bold border cursor-pointer ${
                      account.settings.showMinimap
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                        : 'bg-slate-950/60 border-white/10 text-slate-400'
                    }`}
                  >
                    مینی‌مپ: {account.settings.showMinimap ? 'روشن' : 'خاموش'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...account.settings,
                        showIndicators: !account.settings.showIndicators,
                      })
                    }
                    className={`rounded-xl py-2.5 px-3 text-xs font-bold border cursor-pointer ${
                      account.settings.showIndicators
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                        : 'bg-slate-950/60 border-white/10 text-slate-400'
                    }`}
                  >
                    فلش دشمنان: {account.settings.showIndicators ? 'روشن' : 'خاموش'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 py-2.5 text-xs font-black text-white transition cursor-pointer"
                  >
                    <Settings className="h-4 w-4 text-sky-300" />
                    <span>تنظیمات کامل</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenTutorial}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 py-2.5 text-xs font-black text-amber-200 transition cursor-pointer"
                  >
                    <BookOpen className="h-4 w-4 text-amber-300" />
                    <span>اسلایدهای آموزش</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Command Footer */}
          <div className="grid grid-cols-3 gap-2 border-t border-sky-200/15 bg-slate-950/50 p-3">
            <button
              type="button"
              onClick={onResume}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 py-2.5 text-xs sm:text-sm font-black text-slate-950 transition cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>ادامه</span>
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 py-2.5 text-xs sm:text-sm font-bold text-white transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>شروع مجدد</span>
            </button>
            <button
              type="button"
              onClick={onBackToTitle}
              className="rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 py-2.5 text-xs sm:text-sm font-bold text-rose-100 transition cursor-pointer"
            >
              منوی اصلی
            </button>
          </div>
        </div>
      )}

      {/* VICTORY / GAME OVER MODAL */}
      {screen === 'gameover' && finalSnapshot && (
        <div className="frost-glass w-full max-w-lg rounded-2xl p-6 flex flex-col gap-4">
          {(() => {
            const me = finalSnapshot.fighters.find((f) => f.id === localPlayerId);
            const won = me && finalSnapshot.winner === me.team;
            const draw = finalSnapshot.winner === 'draw';
            return (
              <>
                <div className="flex flex-col items-center text-center">
                  <div
                    className={`flex h-14 w-14 items-center justify-center rounded-2xl mb-2 ${
                      won
                        ? 'bg-amber-400/20 text-amber-300 border border-amber-300/40'
                        : draw
                          ? 'bg-sky-400/20 text-sky-200 border border-sky-300/40'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                    }`}
                  >
                    <Trophy className="w-8 h-8" />
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-white">
                    {draw
                      ? 'مسابقه مساوی شد!'
                      : won
                        ? 'پیروزی افتخارآمیز تیم شما!'
                        : `تیم ${TEAM_META[finalSnapshot.winner as TeamId].nameFa} پیروز شد!`}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-sm font-bold tabular-nums-fa">
                    {finalSnapshot.ruleMode === 'capture_flag' ? (
                      <>
                        <span className="text-teal-300">
                          {TEAM_META.blue.nameFa}: 🚩 {formatPersianNumber(finalSnapshot.teamFlagCaptures?.blue ?? 0)} فتح مقر
                        </span>
                        <span className="text-slate-400">در برابر</span>
                        <span className="text-rose-300">
                          {TEAM_META.red.nameFa}: 🚩 {formatPersianNumber(finalSnapshot.teamFlagCaptures?.red ?? 0)} فتح مقر
                        </span>
                      </>
                    ) : finalSnapshot.ruleMode === 'gol_koochik' ? (
                      <>
                        <span className="text-teal-300">
                          {TEAM_META.blue.nameFa}: ⚽ {formatPersianNumber(finalSnapshot.teamGoals?.blue ?? 0)} گل
                        </span>
                        <span className="text-slate-400">در برابر</span>
                        <span className="text-rose-300">
                          {TEAM_META.red.nameFa}: ⚽ {formatPersianNumber(finalSnapshot.teamGoals?.red ?? 0)} گل
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-teal-300">
                          {TEAM_META.blue.nameFa}: {formatPersianNumber(finalSnapshot.teamSudo.blue)} سودو ·{' '}
                          {formatPersianNumber(finalSnapshot.teamKills?.blue ?? 0)} کیل
                        </span>
                        <span className="text-slate-400">در برابر</span>
                        <span className="text-rose-300">
                          {TEAM_META.red.nameFa}: {formatPersianNumber(finalSnapshot.teamSudo.red)} سودو ·{' '}
                          {formatPersianNumber(finalSnapshot.teamKills?.red ?? 0)} کیل
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-950/60 border border-sky-200/15 overflow-hidden">
                  <div className="grid grid-cols-12 px-3 py-2 text-[11px] font-bold text-sky-200/70 border-b border-white/10">
                    <span className="col-span-5">پهلوان</span>
                    <span className="col-span-2 text-center">سطح</span>
                    <span className="col-span-3 text-center">سودو</span>
                    <span className="col-span-2 text-center">ناک‌اوت</span>
                  </div>
                  {finalSnapshot.fighters
                    .slice()
                    .sort((a, b) => b.totalSudoEarned - a.totalSudoEarned)
                    .map((f) => (
                      <div
                        key={f.id}
                        className={`grid grid-cols-12 items-center px-3 py-2 text-xs tabular-nums-fa border-b border-white/5 last:border-b-0 ${
                          f.id === localPlayerId ? 'bg-sky-500/15 font-bold' : ''
                        }`}
                      >
                        <span className="col-span-5 flex items-center gap-1.5 truncate text-white">
                          <span
                            className={`h-2.5 w-2.5 rounded-sm shrink-0 ${
                              f.team === 'blue' ? 'bg-teal-400' : 'bg-rose-400'
                            }`}
                          />
                          <span className="truncate">{f.name}</span>
                        </span>
                        <span className="col-span-2 text-center text-amber-300 font-bold">
                          {formatPersianNumber(f.level)}
                        </span>
                        <span className="col-span-3 text-center text-sky-100">
                          {formatPersianNumber(f.totalSudoEarned)}
                        </span>
                        <span className="col-span-2 text-center text-emerald-300">
                          {formatPersianNumber(f.kills)}
                        </span>
                      </div>
                    ))}
                </div>

                {lastRewardSudo > 0 && (
                  <div className="flex items-center justify-between rounded-xl bg-amber-500/15 border border-amber-300/40 px-4 py-2.5 text-xs font-black text-amber-200 tabular-nums-fa">
                    <span className="flex items-center gap-1.5">
                      <Coins className="h-4 w-4 text-amber-300" />
                      پاداش مسابقه: +{formatPersianNumber(lastRewardSudo)} سودو به بانک شما اضافه شد!
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenShop('skins')}
                      className="rounded-lg bg-amber-400 hover:bg-amber-300 px-2.5 py-1 text-[11px] font-black text-slate-950 cursor-pointer"
                    >
                      فروشگاه
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onRestart}
                    className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-sky-400 to-teal-400 hover:from-sky-300 hover:to-teal-300 py-3 text-sm font-black text-slate-950 transition cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>مسابقه دوباره</span>
                  </button>
                  <button
                    type="button"
                    onClick={onBackToTitle}
                    className="rounded-xl bg-white/10 hover:bg-white/15 py-3 text-sm font-bold text-white transition cursor-pointer"
                  >
                    منوی اصلی
                  </button>
                </div>
              </>
            );
          })()}
        </div>
      )}
      </div>
    </div>
  );
}
