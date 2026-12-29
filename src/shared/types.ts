export type TeamId = 'blue' | 'red';

export type HeroStyle =
  | 'viking'
  | 'ushanka'
  | 'crown'
  | 'beanie'
  | 'commander'
  | 'butcher'
  | 'zoleikha'
  | 'custom';

export type RealmId =
  | 'glacier'
  | 'volcano'
  | 'crystal_forest'
  | 'citadel'
  | 'candy_land'
  | 'graveyard'
  | 'desert';

export type Difficulty = 'easy' | 'normal' | 'epic';

export type GameMode = 'offline' | 'online';

export type NpcKind =
  | 'penguin'
  | 'snowman'
  | 'yeti'
  | 'demon'
  | 'lion'
  | 'grizzly'
  | 'polar_bear'
  | 'skeleton'
  | 'gingerbread'
  | 'sand_golem';

export type ResourceKind = 'tree' | 'iron' | 'crystal';

export type AnimalKind = 'polar_bear' | 'fox' | 'rabbit' | 'deer' | 'lion' | 'grizzly' | 'lava_imp';

export type WeaponKind = 'mace' | 'pistol' | 'chogan' | 'sword' | 'knife' | 'cleaver' | 'scissors';

export type SkinId =
  | 'obsidian_king'
  | 'solar_gold'
  | 'neon_cyber'
  | 'crimson_demon'
  | 'emerald_phantom'
  | 'arctic_diamond'
  | 'magma_lord'
  | 'royal_purple'
  | 'desert_viper'
  | 'void_galaxy';

export type SpecialWeaponId =
  | 'thunder_hammer'
  | 'plasma_katana'
  | 'dragon_flamethrower'
  | 'vampire_scythe'
  | 'frost_minigun';

export type CustomHeadgear =
  | 'viking_horns'
  | 'golden_crown'
  | 'cyber_visor'
  | 'samurai_helm'
  | 'ushanka_hat'
  | 'beret_cap'
  | 'beanie_hat';

export type CustomFacialHair = 'none' | 'mustache' | 'full_beard' | 'mask' | 'sunglasses';

export type MysticPowerId =
  | 'invisibility'
  | 'team_heal'
  | 'fiery_slap'
  | 'cripple_enemies'
  | 'hyper_speed'
  | 'angel_wings'
  | 'blood_berserk';

export type HookUpgradeId =
  | 'standard'
  | 'electric'
  | 'fire'
  | 'magic'
  | 'bladed'
  | 'stone';

export interface CustomHeroConfig {
  name: string;
  skinHex: string;
  primaryHex: string;
  accentHex: string;
  headgear: CustomHeadgear;
  facialHair: CustomFacialHair;
  capeHex: string;
  weapon: WeaponKind;
  specialStyle: Exclude<HeroStyle, 'custom'>;
  mysticPower: MysticPowerId;
  hookUpgrade: HookUpgradeId;
}

export const DEFAULT_CUSTOM_HERO: CustomHeroConfig = {
  name: 'قهرمان من',
  skinHex: '#f1c29b',
  primaryHex: '#0284c7',
  accentHex: '#fbbf24',
  headgear: 'cyber_visor',
  facialHair: 'mustache',
  capeHex: '#dc2626',
  weapon: 'sword',
  specialStyle: 'viking',
  mysticPower: 'angel_wings',
  hookUpgrade: 'electric',
};

export interface HeroUpgradeLevels {
  hp: number;
  stamina: number;
  attack: number;
  speed: number;
  cooldown: number;
}

export const DEFAULT_UPGRADES: HeroUpgradeLevels = {
  hp: 0,
  stamina: 0,
  attack: 0,
  speed: 0,
  cooldown: 0,
};

export type GraphicsQuality = 'high' | 'medium' | 'fast';

export interface GameSettings {
  quality: GraphicsQuality;
  bloom: boolean;
  cameraZoom: number; // 20..34, default 25.5 (15% further back than old 22)
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  trackIndex: number; // 0..5
  vibration: boolean;
  showMinimap: boolean;
  showIndicators: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  quality: 'medium',
  bloom: true,
  cameraZoom: 25.5,
  musicVolume: 0.72,
  sfxVolume: 0.85,
  trackIndex: 0,
  vibration: true,
  showMinimap: true,
  showIndicators: true,
};

export interface PlayerLoadout {
  skinId?: SkinId | 'none';
  specialWeaponId?: SpecialWeaponId | 'none';
  hookUpgradeId?: HookUpgradeId;
  customHero?: CustomHeroConfig;
  upgrades?: HeroUpgradeLevels;
}

export interface ShopSkinPreset {
  id: SkinId;
  titleFa: string;
  rarityFa: 'کمیاب' | 'حماسی' | 'افسانه‌ای';
  price: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  glowHex: string;
  capeHex: string;
}

export const RANDOM_SKIN_BOX_PRICE = 350;

export const SHOP_SKINS: ShopSkinPreset[] = [
  {
    id: 'obsidian_king',
    titleFa: 'پادشاه ابسیدین',
    rarityFa: 'حماسی',
    price: 450,
    primaryHex: '#1e1b4b',
    secondaryHex: '#0f172a',
    accentHex: '#a855f7',
    glowHex: '#c084fc',
    capeHex: '#581c87',
  },
  {
    id: 'solar_gold',
    titleFa: 'زرّین خورشید',
    rarityFa: 'افسانه‌ای',
    price: 550,
    primaryHex: '#d97706',
    secondaryHex: '#78350f',
    accentHex: '#fde047',
    glowHex: '#facc15',
    capeHex: '#b45309',
  },
  {
    id: 'neon_cyber',
    titleFa: 'سایبر نئون',
    rarityFa: 'افسانه‌ای',
    price: 600,
    primaryHex: '#0f172a',
    secondaryHex: '#1e293b',
    accentHex: '#22d3ee',
    glowHex: '#06b6d4',
    capeHex: '#ec4899',
  },
  {
    id: 'crimson_demon',
    titleFa: 'اهریمن خونین',
    rarityFa: 'حماسی',
    price: 520,
    primaryHex: '#7f1d1d',
    secondaryHex: '#18181b',
    accentHex: '#f43f5e',
    glowHex: '#fb7185',
    capeHex: '#991b1b',
  },
  {
    id: 'emerald_phantom',
    titleFa: 'شبح زمردین',
    rarityFa: 'کمیاب',
    price: 420,
    primaryHex: '#065f46',
    secondaryHex: '#022c22',
    accentHex: '#34d399',
    glowHex: '#10b981',
    capeHex: '#047857',
  },
  {
    id: 'arctic_diamond',
    titleFa: 'الماس قطبی',
    rarityFa: 'افسانه‌ای',
    price: 650,
    primaryHex: '#0284c7',
    secondaryHex: '#0c4a6e',
    accentHex: '#bae6fd',
    glowHex: '#38bdf8',
    capeHex: '#e0f2fe',
  },
  {
    id: 'magma_lord',
    titleFa: 'ارباب گدازه',
    rarityFa: 'افسانه‌ای',
    price: 700,
    primaryHex: '#431407',
    secondaryHex: '#1c1917',
    accentHex: '#f97316',
    glowHex: '#fb923c',
    capeHex: '#ea580c',
  },
  {
    id: 'royal_purple',
    titleFa: 'سلطان بنفش',
    rarityFa: 'کمیاب',
    price: 400,
    primaryHex: '#6b21a8',
    secondaryHex: '#3b0764',
    accentHex: '#fbbf24',
    glowHex: '#e879f9',
    capeHex: '#4c1d95',
  },
  {
    id: 'desert_viper',
    titleFa: 'افعی صحرا',
    rarityFa: 'کمیاب',
    price: 380,
    primaryHex: '#92400e',
    secondaryHex: '#451a03',
    accentHex: '#84cc16',
    glowHex: '#a3e635',
    capeHex: '#713f12',
  },
  {
    id: 'void_galaxy',
    titleFa: 'کهکشان تاریک',
    rarityFa: 'افسانه‌ای',
    price: 850,
    primaryHex: '#09090b',
    secondaryHex: '#312e81',
    accentHex: '#f472b6',
    glowHex: '#818cf8',
    capeHex: '#1e1b4b',
  },
];

export function getSkinPreset(id?: SkinId | 'none'): ShopSkinPreset | null {
  if (!id || id === 'none') return null;
  return SHOP_SKINS.find((s) => s.id === id) ?? null;
}

export interface SpecialWeaponPreset {
  id: SpecialWeaponId;
  titleFa: string;
  shortNameFa: string;
  perkFa: string;
  price: number;
  damageMultiplier: number;
  rangeBonus: number;
  cooldownMultiplier: number;
  badgeColor: string;
}

export const SPECIAL_WEAPONS: SpecialWeaponPreset[] = [
  {
    id: 'thunder_hammer',
    titleFa: 'پتک رعد و برق',
    shortNameFa: 'پتک رعد',
    perkFa: '+۳۵٪ قدرت ضربه + هر سومین ضربه صاعقه انفجاری و گیج‌کننده می‌زند',
    price: 650,
    damageMultiplier: 1.35,
    rangeBonus: 0.7,
    cooldownMultiplier: 1.0,
    badgeColor: '#38bdf8',
  },
  {
    id: 'plasma_katana',
    titleFa: 'کاتانای پلاسما',
    shortNameFa: 'کاتانا',
    perkFa: 'سرعت حمله فوق‌العاده + پرتاب موج پلاسمای بُرنده در هر ضربه',
    price: 750,
    damageMultiplier: 1.25,
    rangeBonus: 0.8,
    cooldownMultiplier: 0.72,
    badgeColor: '#e879f9',
  },
  {
    id: 'dragon_flamethrower',
    titleFa: 'آتش‌افکن اژدها',
    shortNameFa: 'آتش‌افکن',
    perkFa: 'شلیک گلوله‌های آتشین انفجاری با برد زیاد و دمیج منطقه‌ای',
    price: 850,
    damageMultiplier: 1.3,
    rangeBonus: 0,
    cooldownMultiplier: 0.68,
    badgeColor: '#f97316',
  },
  {
    id: 'vampire_scythe',
    titleFa: 'داس خون‌آشام',
    shortNameFa: 'داس خون',
    perkFa: 'برد بلند + ۲۵٪ از آسیب هر ضربه به جان خودت برمی‌گردد',
    price: 800,
    damageMultiplier: 1.3,
    rangeBonus: 1.3,
    cooldownMultiplier: 0.92,
    badgeColor: '#f43f5e',
  },
  {
    id: 'frost_minigun',
    titleFa: 'مینی‌گان یخ‌شکن',
    shortNameFa: 'مینی‌گان',
    perkFa: 'رگبار سریع تیرهای یخی که سرعت دشمنان را ۴۵٪ کم می‌کند',
    price: 900,
    damageMultiplier: 1.15,
    rangeBonus: 0,
    cooldownMultiplier: 0.52,
    badgeColor: '#22d3ee',
  },
];

export function getSpecialWeaponPreset(
  id?: SpecialWeaponId | 'none'
): SpecialWeaponPreset | null {
  if (!id || id === 'none') return null;
  return SPECIAL_WEAPONS.find((w) => w.id === id) ?? null;
}

export interface MysticPowerPreset {
  id: MysticPowerId;
  titleFa: string;
  shortNameFa: string;
  descFa: string;
  phraseFa: string;
  cooldownSec: number;
  durationSec: number;
  badgeColor: string;
}

export const MYSTIC_POWERS: MysticPowerPreset[] = [
  {
    id: 'invisibility',
    titleFa: 'نامرئی شدن شبحی',
    shortNameFa: 'نامرئی',
    descFa: 'به مدت ۴.۵ ثانیه نامرئی می‌شوی، دشمنان تو را نمی‌بینند و ضربه بعدی‌ات ۵۰٪ قوی‌تر است',
    phraseFa: 'غیب شدم!',
    cooldownSec: 13,
    durationSec: 4.5,
    badgeColor: '#a78bfa',
  },
  {
    id: 'team_heal',
    titleFa: 'شفای الهی تیمی',
    shortNameFa: 'شفای تیم',
    descFa: '۴۵٪ جان خودت و هم‌تیمی‌ات را فوراً پر می‌کند و تمام سوختگی، خونریزی و کندی را پاک می‌کند',
    phraseFa: 'جانِ تازه!',
    cooldownSec: 14,
    durationSec: 1.5,
    badgeColor: '#34d399',
  },
  {
    id: 'fiery_slap',
    titleFa: 'سیلی آتشین',
    shortNameFa: 'سیلی آتش',
    descFa: 'موج سیلی آتشین مقابل تو که ۲۲۰٪ دمیج می‌زند، دشمنان را پرتاب و ۱ ثانیه گیج و سوزان می‌کند',
    phraseFa: 'سیلی آتشین!',
    cooldownSec: 11,
    durationSec: 0.8,
    badgeColor: '#f97316',
  },
  {
    id: 'cripple_enemies',
    titleFa: 'نفرین کندکردن رقیب',
    shortNameFa: 'کندساز',
    descFa: 'موج بنفش اسرارآمیز که سرعت و قدرت ضربات رقبای اطراف را ۴۵٪ به مدت ۵ ثانیه کم می‌کند',
    phraseFa: 'ضعیف شدی!',
    cooldownSec: 13,
    durationSec: 5.0,
    badgeColor: '#e879f9',
  },
  {
    id: 'hyper_speed',
    titleFa: 'سرعت صاعقه',
    shortNameFa: 'صاعقه',
    descFa: 'به مدت ۵.۵ ثانیه سرعت دویدن را ۶۵٪ و سرعت ضربه‌زدن را ۴۰٪ افزایش می‌دهد',
    phraseFa: 'مثل برق!',
    cooldownSec: 12,
    durationSec: 5.5,
    badgeColor: '#38bdf8',
  },
  {
    id: 'angel_wings',
    titleFa: 'بال درآوردن و پرواز',
    shortNameFa: 'پرواز',
    descFa: 'بال‌های نورانی درمی‌آوری و ۴.۵ ثانیه با سرعت بالا بر فراز میدان پرواز و از خطر فرار می‌کنی',
    phraseFa: 'پرواز کن!',
    cooldownSec: 14,
    durationSec: 4.5,
    badgeColor: '#fbbf24',
  },
  {
    id: 'blood_berserk',
    titleFa: 'خشم اهریمنی و زره',
    shortNameFa: 'خشم',
    descFa: '۵.۵ ثانیه قدرت ضربه را ۴۵٪ زیاد، آسیب دریافتی را ۴۰٪ کم و تو را ضدگیجی می‌کند',
    phraseFa: 'خشم قصاب!',
    cooldownSec: 13,
    durationSec: 5.5,
    badgeColor: '#f43f5e',
  },
];

export function getMysticPowerPreset(id?: MysticPowerId): MysticPowerPreset {
  return MYSTIC_POWERS.find((m) => m.id === id) ?? MYSTIC_POWERS[0];
}

export interface HookUpgradePreset {
  id: Exclude<HookUpgradeId, 'standard'>;
  titleFa: string;
  shortNameFa: string;
  perkFa: string;
  price: number;
  damageMult: number;
  stunSec: number;
  rangeMult: number;
  badgeColor: string;
  hexColor: number;
}

export const HOOK_UPGRADES: HookUpgradePreset[] = [
  {
    id: 'electric',
    titleFa: 'قلاب برقی',
    shortNameFa: 'برقی',
    perkFa: 'شوک الکتریکی قوی! حریف را ۱.۸ ثانیه متوقف و فلج می‌کند + دمیج برق بالا',
    price: 420,
    damageMult: 1.15,
    stunSec: 1.8,
    rangeMult: 1.05,
    badgeColor: '#38bdf8',
    hexColor: 0x38bdf8,
  },
  {
    id: 'fire',
    titleFa: 'قلاب آتشین',
    shortNameFa: 'آتشین',
    perkFa: 'انفجار آتش در لحظه برخورد + ۳.۵ ثانیه سوختگی مداوم روی حریف',
    price: 480,
    damageMult: 1.25,
    stunSec: 0.9,
    rangeMult: 1.05,
    badgeColor: '#f97316',
    hexColor: 0xf97316,
  },
  {
    id: 'magic',
    titleFa: 'قلاب جادویی',
    shortNameFa: 'جادویی',
    perkFa: '+۳۵٪ برد و سرعت بیشتر + کند کردن دشمن و بازگردانی ۱۰٪ جان خودت',
    price: 540,
    damageMult: 1.1,
    stunSec: 1.1,
    rangeMult: 1.35,
    badgeColor: '#c084fc',
    hexColor: 0xc084fc,
  },
  {
    id: 'bladed',
    titleFa: 'قلاب تیغ‌دار',
    shortNameFa: 'تیغ‌دار',
    perkFa: 'تیغ‌های بُرنده که باعث خونریزی ۵ ثانیه‌ای و کاهش تدریجی جان رقیب می‌شود',
    price: 520,
    damageMult: 1.05,
    stunSec: 0.85,
    rangeMult: 1.05,
    badgeColor: '#f43f5e',
    hexColor: 0xe11d48,
  },
  {
    id: 'stone',
    titleFa: 'قلاب سنگی',
    shortNameFa: 'سنگی',
    perkFa: 'سنگ گرانیتی سنگین با دمیج فوق‌العاده بالا (۱۸۵٪ قدرت) و ضربه لرزه‌ای',
    price: 560,
    damageMult: 1.85,
    stunSec: 1.25,
    rangeMult: 0.98,
    badgeColor: '#a8a29e',
    hexColor: 0x78716c,
  },
];

export function getHookUpgradePreset(id?: HookUpgradeId): HookUpgradePreset | null {
  if (!id || id === 'standard') return null;
  return HOOK_UPGRADES.find((h) => h.id === id) ?? null;
}

export const BASE_PLAYER_HP = 700;
export const BASE_PLAYER_ATTACK = 70;
export const HP_LEVEL_GAINS = [100, 170, 340, 590, 850] as const;
export const ATTACK_BY_LEVEL = [70, 120, 210, 390, 500] as const;

export function getLevelHpGain(newLevel: number): number {
  if (newLevel <= 1) return 0;
  const idx = newLevel - 2;
  if (idx < HP_LEVEL_GAINS.length) return HP_LEVEL_GAINS[idx];
  return 850 + (newLevel - 6) * 260;
}

export function getTotalLevelHp(level: number): number {
  let total = BASE_PLAYER_HP;
  for (let lv = 2; lv <= level; lv++) {
    total += getLevelHpGain(lv);
  }
  return total;
}

export function getAttackForLevel(level: number): number {
  if (level <= 1) return ATTACK_BY_LEVEL[0];
  const idx = level - 1;
  if (idx < ATTACK_BY_LEVEL.length) return ATTACK_BY_LEVEL[idx];
  return 500 + (level - 5) * 120;
}

export function getLevelAttackGain(newLevel: number): number {
  if (newLevel <= 1) return 0;
  return getAttackForLevel(newLevel) - getAttackForLevel(newLevel - 1);
}

export interface UpgradeDef {
  key: keyof HeroUpgradeLevels;
  titleFa: string;
  descFa: string;
  perLevelFa: string;
  baseCost: number;
  stepCost: number;
  maxLevel: number;
}

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    key: 'hp',
    titleFa: 'جان و مقاومت',
    descFa: 'حداکثر جان کاراکتر در نبرد',
    perLevelFa: '+۷۵ جان در هر سطح',
    baseCost: 140,
    stepCost: 90,
    maxLevel: 10,
  },
  {
    key: 'attack',
    titleFa: 'قدرت ضربه',
    descFa: 'آسیب ضربات سلاح و جادو',
    perLevelFa: '+۱۴ قدرت در هر سطح',
    baseCost: 160,
    stepCost: 110,
    maxLevel: 10,
  },
  {
    key: 'speed',
    titleFa: 'سرعت حرکت',
    descFa: 'سرعت دویدن و جاخالی دادن',
    perLevelFa: '+۳٪ سرعت در هر سطح',
    baseCost: 150,
    stepCost: 95,
    maxLevel: 10,
  },
  {
    key: 'stamina',
    titleFa: 'انرژی و نفس',
    descFa: 'ظرفیت و شارژ سریع‌تر دَش و جادو',
    perLevelFa: '+۱۴ انرژی در هر سطح',
    baseCost: 130,
    stepCost: 85,
    maxLevel: 10,
  },
  {
    key: 'cooldown',
    titleFa: 'کول‌داون سریع',
    descFa: 'آماده‌شدن سریع‌تر قلاب، دَش و جادو',
    perLevelFa: '۴٪ سریع‌تر در هر سطح',
    baseCost: 170,
    stepCost: 115,
    maxLevel: 10,
  },
];

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  return def.baseCost + currentLevel * def.stepCost;
}

export type ProjectileKind =
  | 'fireball'
  | 'brick'
  | 'bullet'
  | 'pigeon'
  | 'dagger'
  | 'cleaver_proj'
  | 'scissor_wave'
  | 'turret_bullet'
  | 'flame_bolt'
  | 'frost_bullet'
  | 'plasma_wave';

export type VoiceEmote = 'laugh' | 'oh_yes' | 'help';

export const PERSIAN_CHEER_LINES = [
  'ایول!',
  'مرسی!',
  'مشتی هستی!',
  'دمت گرم!',
] as const;

export const ROCK_TRACK_NAMES = [
  'راک یخ‌شکن',
  'متال آتشفشان',
  'طوفان گیتار',
  'تندر فولادی',
  'خشم اژدها',
  'نبرد وایکینگ‌ها',
] as const;

export interface RealmPreset {
  id: RealmId;
  titleFa: string;
  subtitleFa: string;
  badgeColor: string;
  skyTopHex: number;
  skyHorizonHex: number;
  fogHex: number;
  auroraHex1: number;
  auroraHex2: number;
  seaHex: number;
  cliffHex: number;
  keyLightHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  ambientParticleHex: number;
  isEmberRising?: boolean;
}

export const REALM_PRESETS: RealmPreset[] = [
  {
    id: 'glacier',
    titleFa: 'دشت یخی',
    subtitleFa: 'یخچال درخشان و شفق قطبی',
    badgeColor: '#38bdf8',
    skyTopHex: 0x06162e,
    skyHorizonHex: 0x16406b,
    fogHex: 0x123359,
    auroraHex1: 0x2dd4bf,
    auroraHex2: 0x38bdf8,
    seaHex: 0x0b2545,
    cliffHex: 0x3b82c4,
    keyLightHex: 0xfff1d6,
    hemiSkyHex: 0xa5d8ff,
    hemiGroundHex: 0x1e3a5f,
    ambientParticleHex: 0xf0f9ff,
  },
  {
    id: 'volcano',
    titleFa: 'آتشفشان یخ‌زده',
    subtitleFa: 'رود آتشفشانی و تله‌های گدازه',
    badgeColor: '#f97316',
    skyTopHex: 0x1b0b12,
    skyHorizonHex: 0x4c1d1b,
    fogHex: 0x351417,
    auroraHex1: 0xf97316,
    auroraHex2: 0xfacc15,
    seaHex: 0xb91c1c,
    cliffHex: 0x292524,
    keyLightHex: 0xffe4c4,
    hemiSkyHex: 0xfed7aa,
    hemiGroundHex: 0x7c2d12,
    ambientParticleHex: 0xfb923c,
    isEmberRising: true,
  },
  {
    id: 'crystal_forest',
    titleFa: 'جنگل طبیعی',
    subtitleFa: 'دشت سرسبز با مرداب، شیر و خرس',
    badgeColor: '#22c55e',
    skyTopHex: 0x1d6fa5,
    skyHorizonHex: 0x87ceeb,
    fogHex: 0x3b7a57,
    auroraHex1: 0x86efac,
    auroraHex2: 0xfde047,
    seaHex: 0x155e75,
    cliffHex: 0x5c4033,
    keyLightHex: 0xfff7d6,
    hemiSkyHex: 0xd9f99d,
    hemiGroundHex: 0x2f5233,
    ambientParticleHex: 0xbef264,
  },
  {
    id: 'citadel',
    titleFa: 'قلعه باستانی برفی',
    subtitleFa: 'صحن سنگی باستانی زیر آفتاب طلایی',
    badgeColor: '#fbbf24',
    skyTopHex: 0x0f2544,
    skyHorizonHex: 0x3d5a80,
    fogHex: 0x2a4569,
    auroraHex1: 0xfde047,
    auroraHex2: 0x7dd3fc,
    seaHex: 0x16324f,
    cliffHex: 0x64748b,
    keyLightHex: 0xffe8a3,
    hemiSkyHex: 0xbae6fd,
    hemiGroundHex: 0x334155,
    ambientParticleHex: 0xfffbeb,
  },
  {
    id: 'candy_land',
    titleFa: 'سرزمین شیرینی‌ها',
    subtitleFa: 'دشت شکلاتی، تله کارامل و غول شیرینی',
    badgeColor: '#f472b6',
    skyTopHex: 0x3b1d5e,
    skyHorizonHex: 0xf9a8d4,
    fogHex: 0x8b4675,
    auroraHex1: 0xfde047,
    auroraHex2: 0x67e8f9,
    seaHex: 0xdb2777,
    cliffHex: 0xf472b6,
    keyLightHex: 0xfff5e4,
    hemiSkyHex: 0xfbcfe8,
    hemiGroundHex: 0x6b2152,
    ambientParticleHex: 0xfef08a,
  },
  {
    id: 'graveyard',
    titleFa: 'گورستان ارواح',
    subtitleFa: 'تله‌های قبر نفرین‌شده و اسکلت سرگردان',
    badgeColor: '#a855f7',
    skyTopHex: 0x090814,
    skyHorizonHex: 0x241d38,
    fogHex: 0x1a162b,
    auroraHex1: 0x34d399,
    auroraHex2: 0xa855f7,
    seaHex: 0x111827,
    cliffHex: 0x475569,
    keyLightHex: 0xf3e8ff,
    hemiSkyHex: 0xc4b5fd,
    hemiGroundHex: 0x334155,
    ambientParticleHex: 0x6ee7b7,
    isEmberRising: true,
  },
  {
    id: 'desert',
    titleFa: 'صحرای باستانی',
    subtitleFa: 'شن‌های روان، ابلیسک طلایی و نگهبان شن',
    badgeColor: '#eab308',
    skyTopHex: 0x1d4ed8,
    skyHorizonHex: 0xfde68a,
    fogHex: 0xb45309,
    auroraHex1: 0xfef08a,
    auroraHex2: 0xfb923c,
    seaHex: 0x92400e,
    cliffHex: 0xd97706,
    keyLightHex: 0xfff7cc,
    hemiSkyHex: 0xfef3c7,
    hemiGroundHex: 0x78350f,
    ambientParticleHex: 0xfde68a,
  },
];

export interface HeroPreset {
  style: HeroStyle;
  titleFa: string;
  subtitleFa: string;
  weapon: WeaponKind;
  weaponNameFa: string;
  specialNameFa: string;
  specialPhraseFa: string;
  mysticPower: MysticPowerId;
  speedMultiplier: number;
  portraitUrl: string;
  accentHex: string;
  malletWoodHex: string;
}

export const HERO_PRESETS: HeroPreset[] = [
  {
    style: 'viking',
    titleFa: 'میرقلی',
    subtitleFa: 'گرز سنگین · آجر انفجاری · اسرار: سیلی آتشین',
    weapon: 'mace',
    weaponNameFa: 'گرز',
    specialNameFa: 'آجر انفجاری',
    specialPhraseFa: 'جونِ مِنی!',
    mysticPower: 'fiery_slap',
    speedMultiplier: 1.0,
    portraitUrl: '/src/assets/images/portrait_mirgholi_1798513474056.jpg',
    accentHex: '#38bdf8',
    malletWoodHex: '#64748b',
  },
  {
    style: 'crown',
    titleFa: 'عقاب‌علی',
    subtitleFa: 'تپانچه · تیربار عقاب · اسرار: بال درآوردن و پرواز',
    weapon: 'pistol',
    weaponNameFa: 'تپانچه',
    specialNameFa: 'تیربار عقاب',
    specialPhraseFa: 'عقاب‌علی!',
    mysticPower: 'angel_wings',
    speedMultiplier: 1.2,
    portraitUrl: '/src/assets/images/portrait_oghabali_1798513441079.jpg',
    accentHex: '#fbbf24',
    malletWoodHex: '#92400e',
  },
  {
    style: 'beanie',
    titleFa: 'پیتر',
    subtitleFa: 'چوگان · تندباد چوگان · اسرار: سرعت صاعقه',
    weapon: 'chogan',
    weaponNameFa: 'چوگان',
    specialNameFa: 'تندباد چوگان',
    specialPhraseFa: 'برو کنار بزار باد بیاد!',
    mysticPower: 'hyper_speed',
    speedMultiplier: 1.03,
    portraitUrl: '/src/assets/images/portrait_peter_1798513443801.jpg',
    accentHex: '#60a5fa',
    malletWoodHex: '#b45309',
  },
  {
    style: 'ushanka',
    titleFa: 'وثوق‌علی',
    subtitleFa: 'شمشیر · کبوتر جادویی · اسرار: شفای الهی تیمی',
    weapon: 'sword',
    weaponNameFa: 'شمشیر',
    specialNameFa: 'پرتاب کبوتر',
    specialPhraseFa: 'داش ما خودمون اینکاره‌ایم!',
    mysticPower: 'team_heal',
    speedMultiplier: 1.05,
    portraitUrl: '/src/assets/images/portrait_vosoughali_1798513448462.jpg',
    accentHex: '#34d399',
    malletWoodHex: '#cbd5e1',
  },
  {
    style: 'commander',
    titleFa: 'فرمانده سفیر',
    subtitleFa: 'چاقو تاکتیکال · باران چاقو · اسرار: نامرئی شدن',
    weapon: 'knife',
    weaponNameFa: 'چاقوی تاکتیکال',
    specialNameFa: 'باران چاقو',
    specialPhraseFa: 'حمله تاکتیکال!',
    mysticPower: 'invisibility',
    speedMultiplier: 1.12,
    portraitUrl: '/src/assets/images/portrait_safir_1798519486343.jpg',
    accentHex: '#4ade80',
    malletWoodHex: '#1f2937',
  },
  {
    style: 'butcher',
    titleFa: 'قصاب',
    subtitleFa: 'ساطور سنگین · ساطور چرخشی · اسرار: خشم اهریمنی',
    weapon: 'cleaver',
    weaponNameFa: 'ساطور',
    specialNameFa: 'ساطور چرخشی',
    specialPhraseFa: 'گوشتت با منه!',
    mysticPower: 'blood_berserk',
    speedMultiplier: 0.98,
    portraitUrl: '/src/assets/images/portrait_butcher_1798519485424.jpg',
    accentHex: '#f87171',
    malletWoodHex: '#991b1b',
  },
  {
    style: 'zoleikha',
    titleFa: 'زلیخا',
    subtitleFa: 'قیچی طلایی · قیچی رعدآسا · اسرار: کندکردن رقیب',
    weapon: 'scissors',
    weaponNameFa: 'قیچی',
    specialNameFa: 'قیچیِ رعدآسا',
    specialPhraseFa: 'بُریدمت رفت!',
    mysticPower: 'cripple_enemies',
    speedMultiplier: 1.14,
    portraitUrl: '/src/assets/images/portrait_zoleikha_1798519486962.jpg',
    accentHex: '#f472b6',
    malletWoodHex: '#be185d',
  },
  {
    style: 'custom',
    titleFa: 'قهرمان شخصی',
    subtitleFa: 'ساخته‌شده با ظاهر، اسلحه، قلاب و قدرت اسرارآمیز دلخواه!',
    weapon: 'sword',
    weaponNameFa: 'سفارشی',
    specialNameFa: 'جادوی شخصی',
    specialPhraseFa: 'بزن بریم!',
    mysticPower: 'angel_wings',
    speedMultiplier: 1.08,
    portraitUrl: '/src/assets/images/portrait_mirgholi_1798513474056.jpg',
    accentHex: '#38bdf8',
    malletWoodHex: '#fbbf24',
  },
];

export function getHeroPreset(style: HeroStyle, customHero?: CustomHeroConfig): HeroPreset {
  if (style === 'custom') {
    const cfg = customHero ?? DEFAULT_CUSTOM_HERO;
    const specialBase =
      HERO_PRESETS.find((h) => h.style === cfg.specialStyle) ?? HERO_PRESETS[0];
    const mystic = getMysticPowerPreset(cfg.mysticPower || DEFAULT_CUSTOM_HERO.mysticPower);
    const weaponNames: Record<WeaponKind, string> = {
      mace: 'گرز',
      pistol: 'تپانچه',
      chogan: 'چوگان',
      sword: 'شمشیر',
      knife: 'چاقو',
      cleaver: 'ساطور',
      scissors: 'قیچی',
    };
    return {
      style: 'custom',
      titleFa: cfg.name || 'قهرمان من',
      subtitleFa: `${weaponNames[cfg.weapon]} · ${specialBase.specialNameFa} · ${mystic.shortNameFa}`,
      weapon: cfg.weapon,
      weaponNameFa: weaponNames[cfg.weapon],
      specialNameFa: specialBase.specialNameFa,
      specialPhraseFa: specialBase.specialPhraseFa,
      mysticPower: cfg.mysticPower || DEFAULT_CUSTOM_HERO.mysticPower,
      speedMultiplier: 1.08,
      portraitUrl: specialBase.portraitUrl,
      accentHex: cfg.accentHex,
      malletWoodHex: cfg.primaryHex,
    };
  }
  return HERO_PRESETS.find((h) => h.style === style) ?? HERO_PRESETS[0];
}

export const ARENA_RADIUS = 72;
export const WIN_SUDO_GOAL = 3000;
export const MATCH_DURATION_SEC = 630; // 10:30 (3x longer battle!)
export const SUDO_PER_LEVEL = 100;
export const MAX_PLAYERS_PER_TEAM = 5;
export const MAX_ROOM_PLAYERS = MAX_PLAYERS_PER_TEAM * 2;

export const TEAM_META: Record<
  TeamId,
  {
    nameFa: string;
    primaryHex: string;
    lightHex: string;
    baseX: number;
    baseZ: number;
  }
> = {
  blue: {
    nameFa: 'تیم یخ‌شکن',
    primaryHex: '#0ea5e9',
    lightHex: '#7dd3fc',
    baseX: -48,
    baseZ: 0,
  },
  red: {
    nameFa: 'تیم آتشفشان',
    primaryHex: '#f43f5e',
    lightHex: '#fda4af',
    baseX: 48,
    baseZ: 0,
  },
};

export interface FighterInput {
  moveX: number; // -1..1
  moveZ: number; // -1..1
  aimAngle?: number; // radians, optional
  swing: boolean;
  smash: boolean;
  dash: boolean;
  hook: boolean;
  mystic?: boolean;
  rally: boolean;
  emote?: VoiceEmote;
}

export interface FighterState {
  id: string;
  name: string;
  team: TeamId;
  style: HeroStyle;
  isBot: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  attackPower: number;
  level: number;
  sudo: number;
  totalSudoEarned: number;
  kills: number;
  npcKills: number;
  alive: boolean;
  respawnTimer: number;
  swingTimer: number;
  swingCombo: number;
  swingCooldown: number;
  smashTimer: number;
  smashCooldown: number;
  dashTimer: number;
  dashCooldown: number;
  dashStrikeTimer?: number;
  hookCooldown: number;
  mysticCooldown: number;
  mysticActiveTimer: number;
  invisTimer: number;
  flyTimer: number;
  crippledTimer: number;
  hasteTimer: number;
  berserkTimer: number;
  bleedTimer: number;
  burnTimer: number;
  stunTimer: number;
  hitFlashTimer: number;
  invulnTimer: number;
  rallyTimer: number;
  skinId?: SkinId | 'none';
  specialWeaponId?: SpecialWeaponId | 'none';
  hookUpgrade?: HookUpgradeId;
  mysticPower?: MysticPowerId;
  customHero?: CustomHeroConfig;
  mountedTurretId?: string | null;
  slowTimer?: number;
  hitCounter?: number;
  speedBonusMult?: number;
  cooldownBonusMult?: number;
}

export interface TurretState {
  id: string;
  x: number;
  z: number;
  facing: number;
  active: boolean;
  mountedById: string | null;
  remainingTime: number; // max 6.0s once mounted
  maxTime: number;
  fireCooldown: number;
  respawnTimer: number;
}

export interface OffscreenIndicator {
  id: string;
  label: string;
  kind: 'enemy' | 'teammate' | 'turret';
  xPct: number; // 0..100
  yPct: number; // 0..100
  angleRad: number;
  distance: number;
  onScreen: boolean;
  hpRatio?: number;
}

export interface HookState {
  id: string;
  ownerId: string;
  team: TeamId;
  hookKind: HookUpgradeId;
  x: number;
  z: number;
  vx: number;
  vz: number;
  returning: boolean;
  hookedTargetId: string | null;
  hookedIsNpc: boolean;
  life: number;
}

export interface AnimalState {
  id: string;
  kind: AnimalKind;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  vx: number;
  vz: number;
  facing: number;
  scaredTimer: number;
  wanderTimer: number;
}

export type TrapKind =
  | 'volcano_mine'
  | 'lava_river'
  | 'swamp'
  | 'grave'
  | 'caramel'
  | 'quicksand';

export interface TrapState {
  id: string;
  kind: TrapKind;
  x: number;
  z: number;
  armed: boolean;
  cooldown: number;
  radius: number;
}

export interface ProjectileState {
  id: string;
  ownerId: string;
  kind: ProjectileKind;
  team?: TeamId;
  x: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  life: number;
  splashRadius?: number;
  facing?: number;
}

export interface NpcState {
  id: string;
  kind: NpcKind;
  nameFa: string;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  maxHp: number;
  attackPower: number;
  sudoReward: number;
  radius: number;
  alive: boolean;
  respawnTimer: number;
  windupTimer: number;
  attackCooldown: number;
  hitFlashTimer: number;
}

export interface ResourceNodeState {
  id: string;
  kind: ResourceKind;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  sudoReward: number;
  radius: number;
  scale: number;
  rotation: number;
  alive: boolean;
  respawnTimer: number;
  hitWobble: number;
}

export interface SudoDropState {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  amount: number;
  age: number;
  fromTeam?: TeamId;
}

export type GameEventType =
  | 'hit'
  | 'smash'
  | 'hero_special'
  | 'pistol_shot'
  | 'brick_explode'
  | 'pigeon_hit'
  | 'dash'
  | 'dash_super_attack'
  | 'hook_cast'
  | 'hook_hit'
  | 'fireball_cast'
  | 'fireball_hit'
  | 'trap_explode'
  | 'level_up'
  | 'npc_killed'
  | 'player_killed'
  | 'resource_broken'
  | 'sudo_pickup'
  | 'rally'
  | 'emote'
  | 'yeti_slam'
  | 'turret_mount'
  | 'turret_dismount'
  | 'turret_shot'
  | 'thunder_strike'
  | 'lifesteal'
  | 'mystic_cast'
  | 'team_heal'
  | 'fiery_slap'
  | 'cripple_pulse'
  | 'bleed_tick'
  | 'burn_tick';

export interface GameEvent {
  id: number;
  type: GameEventType;
  x: number;
  z: number;
  actorId?: string;
  targetId?: string;
  teammateId?: string;
  amount?: number;
  teammateAmount?: number;
  damage?: number;
  level?: number;
  resourceKind?: ResourceKind;
  npcKind?: NpcKind;
  trapKind?: TrapKind;
  heroStyle?: HeroStyle;
  mysticPower?: MysticPowerId;
  hookKind?: HookUpgradeId;
  phraseFa?: string;
  comicWord?: string;
  team?: TeamId;
  emote?: VoiceEmote;
}

export interface MatchSnapshot {
  tick: number;
  realm: RealmId;
  timeRemaining: number;
  teamSudo: Record<TeamId, number>;
  centerControlTeam: TeamId | null;
  winner: TeamId | 'draw' | null;
  fighters: FighterState[];
  npcs: NpcState[];
  resources: ResourceNodeState[];
  drops: SudoDropState[];
  hooks: HookState[];
  animals: AnimalState[];
  traps: TrapState[];
  projectiles: ProjectileState[];
  turret: TurretState | null;
  events: GameEvent[];
}

export interface LobbyPlayer {
  id: string;
  name: string;
  team: TeamId;
  style: HeroStyle;
  isHost: boolean;
}

export interface RoomState {
  code: string;
  status: 'lobby' | 'playing';
  realm: RealmId;
  teamSize: number; // 1..5 players per team (up to 5v5)
  players: LobbyPlayer[];
  hostId: string;
}

export type ClientMessage =
  | { type: 'create_room'; name: string; style: HeroStyle; realm: RealmId; teamSize?: number }
  | { type: 'join_room'; code: string; name: string; style: HeroStyle }
  | { type: 'switch_team'; team: TeamId }
  | { type: 'change_style'; style: HeroStyle }
  | { type: 'change_realm'; realm: RealmId }
  | { type: 'change_team_size'; teamSize: number }
  | { type: 'start_match' }
  | { type: 'leave_room' }
  | { type: 'input'; input: FighterInput };

export type ServerMessage =
  | { type: 'welcome'; playerId: string }
  | { type: 'room_state'; room: RoomState }
  | { type: 'match_started'; playerId: string; snapshot: MatchSnapshot }
  | { type: 'snapshot'; snapshot: MatchSnapshot }
  | { type: 'error'; message: string };

export const COMIC_HIT_WORDS = [
  'بنگ!',
  'تلق!',
  'بوم!',
  'خوردی!',
  'پخ!',
  'اوه!',
  'شَتَلق!',
  'تق!',
];

export const COMIC_SMASH_WORDS = [
  'چرخ‌چوگان!',
  'بوووم!',
  'پرت شدی!',
  'واویلا!',
  'طوفان یخ!',
];

export function formatPersianNumber(n: number): string {
  const digits = '۰۱۲۳۴۵۶۷۸۹';
  return Math.round(n)
    .toString()
    .replace(/\d/g, (d) => digits[Number(d)]);
}
