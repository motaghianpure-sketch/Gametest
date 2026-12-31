export type TeamId = 'blue' | 'red';

export type HeroStyle =
  | 'viking'
  | 'ushanka'
  | 'crown'
  | 'beanie'
  | 'commander'
  | 'butcher'
  | 'zoleikha'
  | 'rostam'
  | 'shahin'
  | 'gholam'
  | 'parisa'
  | 'pir_jadoo'
  | 'cyrus'
  | 'bahram'
  | 'soghra'
  | 'simorgh'
  | 'zahhak'
  | 'arash'
  | 'farhad_kuh'
  | 'kaveh_ahan'
  | 'gordafarid'
  | 'esfandiar'
  | 'sohrab'
  | 'div_sefid'
  | 'custom';

export type RealmId =
  | 'glacier'
  | 'volcano'
  | 'crystal_forest'
  | 'citadel'
  | 'candy_land'
  | 'graveyard'
  | 'desert'
  | 'storm_temple'
  | 'world_war';

export type Difficulty = 'easy' | 'normal' | 'epic';

export type GameMode = 'offline' | 'online';

export type MatchRuleMode = 'classic' | 'gol_koochik' | 'capture_flag';

export interface MatchRulePreset {
  id: MatchRuleMode;
  titleFa: string;
  shortTitleFa: string;
  subtitleFa: string;
  badgeColor: string;
  emoji: string;
}

export const TARGET_FLAG_CAPTURES = 20;

export const MATCH_RULE_PRESETS: MatchRulePreset[] = [
  {
    id: 'classic',
    titleFa: 'نبرد آزاد',
    shortTitleFa: 'نبرد آزاد',
    subtitleFa: 'جمع‌آوری سودو، نبرد تیمی و ناک‌اوت حریفان',
    badgeColor: '#38bdf8',
    emoji: '⚔️',
  },
  {
    id: 'gol_koochik',
    titleFa: 'گل کوچیک',
    shortTitleFa: 'گل کوچیک',
    subtitleFa: 'سبک راکت‌لیگ: توپ غول‌پیکر، دروازه‌های نئونی، توربو و پرش هوایی!',
    badgeColor: '#f59e0b',
    emoji: '⚽',
  },
  {
    id: 'capture_flag',
    titleFa: 'فتح پرچم',
    shortTitleFa: 'فتح پرچم',
    subtitleFa: '۶ دقیقه سرعتی · اولین تیم با ۲۰ فتح مقر حریف برنده است!',
    badgeColor: '#ec4899',
    emoji: '🚩',
  },
];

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
  | 'sand_golem'
  | 'storm_golem'
  | 'war_soldier';

export type ResourceKind = 'tree' | 'iron' | 'crystal';

export type AnimalKind = 'polar_bear' | 'fox' | 'rabbit' | 'deer' | 'lion' | 'grizzly' | 'lava_imp';

export type WeaponKind =
  | 'mace'
  | 'pistol'
  | 'chogan'
  | 'sword'
  | 'knife'
  | 'cleaver'
  | 'scissors'
  | 'rifle'
  | 'staff';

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
  | 'frost_minigun'
  | 'hell_shotgun'
  | 'laser_sniper'
  | 'plasma_rpg'
  | 'inferno_blade'
  | 'frostbite_claymore'
  | 'shadow_scimitar'
  | 'solar_halberd'
  | 'railgun_x'
  | 'void_greatsword'
  | 'tesla_cannon'
  | 'cyber_chainsaw'
  | 'storm_axe'
  | 'venom_crossbow'
  | 'chrono_blade'
  | 'phoenix_cannon'
  | 'dragon_glaive'
  | 'astral_katana';

export type ArmorId =
  | 'wooden_buckler'
  | 'iron_kite_shield'
  | 'viking_round_shield'
  | 'glacier_aegis'
  | 'crimson_plate'
  | 'obsidian_bulwark'
  | 'dragon_scale_armor'
  | 'emerald_bio_suit'
  | 'golden_sun_aegis'
  | 'hellfire_titan_armor';

export type PetId =
  | 'wolf_pup'
  | 'golden_hound'
  | 'venom_cat'
  | 'frost_owl'
  | 'shadow_raven'
  | 'cyber_falcon'
  | 'phoenix_chick'
  | 'hell_hound'
  | 'ice_dragon'
  | 'fire_dragon';

export type PetSpecies = 'dog' | 'cat' | 'bird' | 'dragon';

export type PetAttackKind =
  | 'bleed_bite'
  | 'sonic_bark'
  | 'venom_claw'
  | 'frost_feather'
  | 'curse_beak'
  | 'lightning_zap'
  | 'heal_flame'
  | 'magma_burst'
  | 'frost_breath'
  | 'dragon_fire';

export type PetLevelsMap = Partial<Record<PetId, number>>;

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
  | 'stone'
  | 'frost_hook'
  | 'venom_hook'
  | 'vortex_hook'
  | 'gravity_hook'
  | 'solar_hook'
  | 'phantom_hook';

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

export type CameraMode = 'topdown' | 'third_person';

export interface GameSettings {
  quality: GraphicsQuality;
  bloom: boolean;
  cameraZoom: number; // 20..34, default 25.5 (15% further back than old 22)
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  trackIndex: number; // 0..7
  vibration: boolean;
  showMinimap: boolean;
  showIndicators: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  quality: 'medium',
  bloom: false,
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
  armorId?: ArmorId | 'none';
  petId?: PetId | 'none';
  petLevel?: number;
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

export const RANDOM_SKIN_BOX_PRICE = 7000;

export const SHOP_SKINS: ShopSkinPreset[] = [
  {
    id: 'obsidian_king',
    titleFa: 'پادشاه ابسیدین',
    rarityFa: 'حماسی',
    price: 9000,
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
    price: 11000,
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
    price: 12000,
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
    price: 10400,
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
    price: 8400,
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
    price: 13000,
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
    price: 14000,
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
    price: 8000,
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
    price: 7600,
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
    price: 17000,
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
  category: 'gun' | 'sword' | 'heavy';
  rarityFa?: 'کمیاب' | 'حماسی' | 'افسانه‌ای';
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
    category: 'heavy',
    perkFa: 'قدرت متعادل · هر سومین ضربه جرقه صاعقه و گیجی کوتاه می‌زند',
    price: 13000,
    damageMultiplier: 1.0,
    rangeBonus: 0.45,
    cooldownMultiplier: 1.05,
    badgeColor: '#38bdf8',
  },
  {
    id: 'plasma_katana',
    titleFa: 'کاتانای پلاسما',
    shortNameFa: 'کاتانا',
    category: 'sword',
    perkFa: 'ضربه سریع و متعادل + موج سبک پلاسما در هر برش',
    price: 15000,
    damageMultiplier: 0.85,
    rangeBonus: 0.4,
    cooldownMultiplier: 0.85,
    badgeColor: '#e879f9',
  },
  {
    id: 'dragon_flamethrower',
    titleFa: 'آتش‌افکن اژدها',
    shortNameFa: 'آتش‌افکن',
    category: 'gun',
    perkFa: 'شلیک گلوله‌های آتشین متعادل با برد متوسط و جرقه انفجاری',
    price: 17000,
    damageMultiplier: 0.82,
    rangeBonus: 0,
    cooldownMultiplier: 0.82,
    badgeColor: '#f97316',
  },
  {
    id: 'vampire_scythe',
    titleFa: 'داس خون‌آشام',
    shortNameFa: 'داس خون',
    category: 'heavy',
    perkFa: 'قدرت متعادل + ۱۴٪ از آسیب هر ضربه به جان خودت برمی‌گردد',
    price: 16000,
    damageMultiplier: 0.96,
    rangeBonus: 0.6,
    cooldownMultiplier: 1.0,
    badgeColor: '#f43f5e',
  },
  {
    id: 'frost_minigun',
    titleFa: 'مینی‌گان یخ‌شکن',
    shortNameFa: 'مینی‌گان',
    category: 'gun',
    perkFa: 'رگبار سریع با آسیب متعادل که دشمنان را لحظه‌ای کند می‌کند',
    price: 18000,
    damageMultiplier: 0.62,
    rangeBonus: 0,
    cooldownMultiplier: 0.62,
    badgeColor: '#22d3ee',
  },
  // 3 GUNS
  {
    id: 'hell_shotgun',
    titleFa: 'شاتگان جهنمی',
    shortNameFa: 'شاتگان',
    category: 'gun',
    perkFa: 'شلیک همزمان ۵ تیر پراکنده با مجموع آسیب متعادل در برد نزدیک',
    price: 15600,
    damageMultiplier: 1.0,
    rangeBonus: 0,
    cooldownMultiplier: 1.0,
    badgeColor: '#ef4444',
  },
  {
    id: 'laser_sniper',
    titleFa: 'اسنایپر لیزری',
    shortNameFa: 'اسنایپر',
    category: 'gun',
    perkFa: 'پرتو لیزری سریع و دقیق با آسیب متعادل و برد بلند',
    price: 18400,
    damageMultiplier: 1.05,
    rangeBonus: 0,
    cooldownMultiplier: 1.08,
    badgeColor: '#38bdf8',
  },
  {
    id: 'plasma_rpg',
    titleFa: 'موشک‌انداز پلاسما',
    shortNameFa: 'آرپی‌جی',
    category: 'gun',
    perkFa: 'موشک انفجاری با آسیب متعادل و موج کوبنده در اطراف هدف',
    price: 19600,
    damageMultiplier: 1.08,
    rangeBonus: 0,
    cooldownMultiplier: 1.12,
    badgeColor: '#a855f7',
  },
  // 3 SWORDS
  {
    id: 'inferno_blade',
    titleFa: 'شمشیر جهنمی',
    shortNameFa: 'شمشیر آتش',
    category: 'sword',
    perkFa: 'تیغه شعله‌ور با قدرت متعادل + اثر سوختگی خفیف روی هدف',
    price: 14400,
    damageMultiplier: 0.94,
    rangeBonus: 0.5,
    cooldownMultiplier: 0.96,
    badgeColor: '#f97316',
  },
  {
    id: 'frostbite_claymore',
    titleFa: 'شمشیر دودستی یخی',
    shortNameFa: 'شمشیر یخ',
    category: 'sword',
    perkFa: 'قدرت متعادل + موج برفی که دشمن را برای لحظه‌ای کند می‌کند',
    price: 15200,
    damageMultiplier: 0.96,
    rangeBonus: 0.6,
    cooldownMultiplier: 1.0,
    badgeColor: '#67e8f9',
  },
  {
    id: 'shadow_scimitar',
    titleFa: 'شمشیر کج سایه',
    shortNameFa: 'شمشیر سایه',
    category: 'sword',
    perkFa: 'ضربه سریع و متعادل + هر ۴ ضربه برش بحرانی و خونریزی سبک',
    price: 16400,
    damageMultiplier: 0.86,
    rangeBonus: 0.4,
    cooldownMultiplier: 0.86,
    badgeColor: '#c084fc',
  },
  // 5 NEW SPECIAL WEAPONS
  {
    id: 'solar_halberd',
    titleFa: 'تبرزین خورشیدی',
    shortNameFa: 'تبرزین خورشید',
    category: 'heavy',
    perkFa: 'برد بلند متعادل + موج نورانی که دشمنان روبه‌رو را می‌سوزاند',
    price: 17600,
    damageMultiplier: 0.95,
    rangeBonus: 0.65,
    cooldownMultiplier: 0.98,
    badgeColor: '#f59e0b',
  },
  {
    id: 'railgun_x',
    titleFa: 'ریل‌گان کوانتومی',
    shortNameFa: 'ریل‌گان',
    category: 'gun',
    perkFa: 'پرتوی الکترومغناطیسی فوق‌سریع با قدرت متعادل که از صف دشمنان رد می‌شود',
    price: 21000,
    damageMultiplier: 1.04,
    rangeBonus: 0,
    cooldownMultiplier: 1.04,
    badgeColor: '#06b6d4',
  },
  {
    id: 'void_greatsword',
    titleFa: 'شمشیر کهکشانی',
    shortNameFa: 'شمشیر کهکشان',
    category: 'sword',
    perkFa: 'شمشیر ماده تاریک با برد بالا و موج جاذبه بنفش در هر ضربه',
    price: 19000,
    damageMultiplier: 0.98,
    rangeBonus: 0.62,
    cooldownMultiplier: 1.0,
    badgeColor: '#8b5cf6',
  },
  {
    id: 'tesla_cannon',
    titleFa: 'توپ تسلای برقی',
    shortNameFa: 'توپ تسلا',
    category: 'gun',
    perkFa: 'گوی آذرخش پرانرژی با آسیب متعادل که دشمنان اطراف هدف را شوک و کند می‌کند',
    price: 20400,
    damageMultiplier: 0.96,
    rangeBonus: 0,
    cooldownMultiplier: 0.98,
    badgeColor: '#38bdf8',
  },
  {
    id: 'cyber_chainsaw',
    titleFa: 'اره‌برقی سایبری',
    shortNameFa: 'اره‌برقی',
    category: 'heavy',
    rarityFa: 'حماسی',
    perkFa: 'ضربات سریع پیاپی با خونریزی مداوم و ۱۰٪ بازگشت جان به خودت',
    price: 18800,
    damageMultiplier: 0.84,
    rangeBonus: 0.42,
    cooldownMultiplier: 0.82,
    badgeColor: '#ef4444',
  },
  // 6 NEW PAID EPIC & LEGENDARY SPECIAL WEAPONS (3 EPIC + 3 LEGENDARY — LOCKED UNTIL PURCHASED!)
  {
    id: 'storm_axe',
    titleFa: 'تبر طوفان',
    shortNameFa: 'تبر طوفان',
    category: 'heavy',
    rarityFa: 'حماسی',
    perkFa: '★ حماسی · تبر سنگین بادی با شوک صاعقه‌ای و کندکردن حریفان نزدیک',
    price: 17500,
    damageMultiplier: 0.98,
    rangeBonus: 0.58,
    cooldownMultiplier: 0.98,
    badgeColor: '#0ea5e9',
  },
  {
    id: 'venom_crossbow',
    titleFa: 'کمان زنبورکی سمی',
    shortNameFa: 'کمان سمی',
    category: 'gun',
    rarityFa: 'حماسی',
    perkFa: '★ حماسی · تیر زهرآگین سریع با آسیب مداوم خونریزی و زهر روی هدف',
    price: 18600,
    damageMultiplier: 0.92,
    rangeBonus: 0,
    cooldownMultiplier: 0.9,
    badgeColor: '#84cc16',
  },
  {
    id: 'chrono_blade',
    titleFa: 'تیغه زمان',
    shortNameFa: 'تیغه زمان',
    category: 'sword',
    rarityFa: 'حماسی',
    perkFa: '★ حماسی · برش‌های برق‌آسا با موج زمان که سرعت حریف را قفل و کند می‌کند',
    price: 19800,
    damageMultiplier: 0.88,
    rangeBonus: 0.52,
    cooldownMultiplier: 0.84,
    badgeColor: '#22d3ee',
  },
  {
    id: 'phoenix_cannon',
    titleFa: 'توپ ققنوس افسانه‌ای',
    shortNameFa: 'توپ ققنوس',
    category: 'gun',
    rarityFa: 'افسانه‌ای',
    perkFa: '★ افسانه‌ای · شلیک گوی خورشیدی ققنوس با انفجار آتشین و سوختگی گسترده',
    price: 24000,
    damageMultiplier: 1.06,
    rangeBonus: 0,
    cooldownMultiplier: 1.04,
    badgeColor: '#f97316',
  },
  {
    id: 'dragon_glaive',
    titleFa: 'نیزه اژدهاکش',
    shortNameFa: 'اژدهاکش',
    category: 'heavy',
    rarityFa: 'افسانه‌ای',
    perkFa: '★ افسانه‌ای · برد بلند اژدهایی با موج آتش و ۱۲٪ بازگشت جان در هر ضربه',
    price: 26200,
    damageMultiplier: 1.0,
    rangeBonus: 0.72,
    cooldownMultiplier: 0.96,
    badgeColor: '#f43f5e',
  },
  {
    id: 'astral_katana',
    titleFa: 'کاتانای اخترشکن',
    shortNameFa: 'اخترشکن',
    category: 'sword',
    rarityFa: 'افسانه‌ای',
    perkFa: '★ افسانه‌ای · برش ستاره‌ای پرسرعت با موج کهکشانی و ضربه بحرانی هر ۳ ضربه',
    price: 28500,
    damageMultiplier: 0.92,
    rangeBonus: 0.58,
    cooldownMultiplier: 0.84,
    badgeColor: '#fbbf24',
  },
];

export function getSpecialWeaponPreset(
  id?: SpecialWeaponId | 'none'
): SpecialWeaponPreset | null {
  if (!id || id === 'none') return null;
  return SPECIAL_WEAPONS.find((w) => w.id === id) ?? null;
}

export interface ArmorPreset {
  id: ArmorId;
  titleFa: string;
  shortNameFa: string;
  kind: 'shield' | 'armor';
  rarityFa: 'کمیاب' | 'حماسی' | 'افسانه‌ای';
  perkFa: string;
  price: number;
  hpBonus: number;
  damageReduction: number; // 0.06..0.28
  thornsPct: number; // 0..0.15
  weatherResist: number; // 0..0.75 (reduces acid/ash rain dmg)
  primaryHex: string;
  accentHex: string;
  badgeColor: string;
}

export const ARMOR_PRESETS: ArmorPreset[] = [
  {
    id: 'wooden_buckler',
    titleFa: 'سپر چوبی پهلوانی',
    shortNameFa: 'سپر چوبی',
    kind: 'shield',
    rarityFa: 'کمیاب',
    perkFa: '+۸۰ جان پایه + ۶٪ کاهش آسیب دریافتی',
    price: 5200,
    hpBonus: 80,
    damageReduction: 0.06,
    thornsPct: 0,
    weatherResist: 0.1,
    primaryHex: '#92400e',
    accentHex: '#d97706',
    badgeColor: '#d97706',
  },
  {
    id: 'iron_kite_shield',
    titleFa: 'سپر فولادی شوالیه',
    shortNameFa: 'سپر فولادی',
    kind: 'shield',
    rarityFa: 'کمیاب',
    perkFa: '+۱۳۰ جان پایه + ۱۰٪ کاهش آسیب دریافتی',
    price: 7600,
    hpBonus: 130,
    damageReduction: 0.1,
    thornsPct: 0,
    weatherResist: 0.15,
    primaryHex: '#64748b',
    accentHex: '#e2e8f0',
    badgeColor: '#94a3b8',
  },
  {
    id: 'viking_round_shield',
    titleFa: 'سپر گرد وایکینگ',
    shortNameFa: 'سپر وایکینگ',
    kind: 'shield',
    rarityFa: 'کمیاب',
    perkFa: '+۱۶۰ جان + ۱۲٪ کاهش آسیب + ۸٪ بازگرداندن ضربه به دشمن',
    price: 9200,
    hpBonus: 160,
    damageReduction: 0.12,
    thornsPct: 0.08,
    weatherResist: 0.15,
    primaryHex: '#7c2d12',
    accentHex: '#fbbf24',
    badgeColor: '#f59e0b',
  },
  {
    id: 'glacier_aegis',
    titleFa: 'سپر یخچالی قطبی',
    shortNameFa: 'سپر یخی',
    kind: 'shield',
    rarityFa: 'حماسی',
    perkFa: '+۲۰۰ جان + ۱۴٪ کاهش آسیب + ۳۵٪ مقاومت در برابر آب‌وهوای خطرناک',
    price: 10800,
    hpBonus: 200,
    damageReduction: 0.14,
    thornsPct: 0.05,
    weatherResist: 0.35,
    primaryHex: '#0284c7',
    accentHex: '#bae6fd',
    badgeColor: '#38bdf8',
  },
  {
    id: 'crimson_plate',
    titleFa: 'زره پولادین سرخ',
    shortNameFa: 'زره سرخ',
    kind: 'armor',
    rarityFa: 'حماسی',
    perkFa: '+۲۵۰ جان + ۱۷٪ کاهش آسیب همه ضربات و گلوله‌ها',
    price: 12400,
    hpBonus: 250,
    damageReduction: 0.17,
    thornsPct: 0.05,
    weatherResist: 0.25,
    primaryHex: '#991b1b',
    accentHex: '#fca5a5',
    badgeColor: '#f43f5e',
  },
  {
    id: 'obsidian_bulwark',
    titleFa: 'زره سنگ ابسیدین',
    shortNameFa: 'زره ابسیدین',
    kind: 'armor',
    rarityFa: 'حماسی',
    perkFa: '+۲۹۰ جان + ۱۹٪ کاهش آسیب + ۱۰٪ بازگشت دمیج به مهاجم',
    price: 14000,
    hpBonus: 290,
    damageReduction: 0.19,
    thornsPct: 0.1,
    weatherResist: 0.3,
    primaryHex: '#1e1b4b',
    accentHex: '#a855f7',
    badgeColor: '#a855f7',
  },
  {
    id: 'emerald_bio_suit',
    titleFa: 'زره ضداسید زمردین',
    shortNameFa: 'زره ضداسید',
    kind: 'armor',
    rarityFa: 'حماسی',
    perkFa: '+۳۲۰ جان + ۲۰٪ کاهش آسیب + ۷۵٪ مقاومت در برابر باران اسیدی و خاکستر',
    price: 14800,
    hpBonus: 320,
    damageReduction: 0.2,
    thornsPct: 0.06,
    weatherResist: 0.75,
    primaryHex: '#065f46',
    accentHex: '#34d399',
    badgeColor: '#10b981',
  },
  {
    id: 'dragon_scale_armor',
    titleFa: 'زره پولک اژدها',
    shortNameFa: 'پولک اژدها',
    kind: 'armor',
    rarityFa: 'افسانه‌ای',
    perkFa: '+۳۵۰ جان + ۲۲٪ کاهش آسیب + ۵۵٪ مقاومت آتش، خاکستر و اسید',
    price: 16400,
    hpBonus: 350,
    damageReduction: 0.22,
    thornsPct: 0.1,
    weatherResist: 0.55,
    primaryHex: '#7f1d1d',
    accentHex: '#fb923c',
    badgeColor: '#f97316',
  },
  {
    id: 'golden_sun_aegis',
    titleFa: 'سپر و زره خورشید طلایی',
    shortNameFa: 'زره خورشید',
    kind: 'shield',
    rarityFa: 'افسانه‌ای',
    perkFa: '+۴۱۰ جان + ۲۵٪ کاهش آسیب + ۱۲٪ بازگشت ضربه نورانی',
    price: 18400,
    hpBonus: 410,
    damageReduction: 0.25,
    thornsPct: 0.12,
    weatherResist: 0.45,
    primaryHex: '#d97706',
    accentHex: '#fef08a',
    badgeColor: '#eab308',
  },
  {
    id: 'hellfire_titan_armor',
    titleFa: 'زره تایتان جهنمی',
    shortNameFa: 'تایتان جهنم',
    kind: 'armor',
    rarityFa: 'افسانه‌ای',
    perkFa: '+۴۸۰ جان + ۲۸٪ کاهش آسیب + ۱۵٪ بازگشت ضربه + ۶۰٪ مقاومت آب‌وهوا',
    price: 22000,
    hpBonus: 480,
    damageReduction: 0.28,
    thornsPct: 0.15,
    weatherResist: 0.6,
    primaryHex: '#431407',
    accentHex: '#fde047',
    badgeColor: '#ea580c',
  },
];

export function getArmorPreset(id?: ArmorId | 'none'): ArmorPreset | null {
  if (!id || id === 'none') return null;
  return ARMOR_PRESETS.find((a) => a.id === id) ?? null;
}

export const PET_BASE_DAMAGE = 10;
export const PET_DAMAGE_PER_UPGRADE = 30;
export const PET_MAX_LEVEL = 10;

export function getPetDamage(level: number): number {
  const clamped = Math.max(1, Math.min(PET_MAX_LEVEL, Math.round(level || 1)));
  return PET_BASE_DAMAGE + (clamped - 1) * PET_DAMAGE_PER_UPGRADE;
}

export function getPetUpgradeCost(currentLevel: number): number {
  const lv = Math.max(1, Math.round(currentLevel || 1));
  return 2200 + (lv - 1) * 1700;
}

export interface PetPreset {
  id: PetId;
  titleFa: string;
  shortNameFa: string;
  species: PetSpecies;
  speciesFa: string;
  flying: boolean;
  rarityFa: 'کمیاب' | 'حماسی' | 'افسانه‌ای';
  attackKind: PetAttackKind;
  attackNameFa: string;
  perkFa: string;
  comicWordFa: string;
  price: number;
  cooldownSec: number;
  range: number;
  splashRadius: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  badgeColor: string;
  emoji: string;
}

export const PET_PRESETS: PetPreset[] = [
  {
    id: 'wolf_pup',
    titleFa: 'توله‌گرگ وفادار',
    shortNameFa: 'توله‌گرگ',
    species: 'dog',
    speciesFa: 'سگ‌سان کوچولو',
    flying: false,
    rarityFa: 'کمیاب',
    attackKind: 'bleed_bite',
    attackNameFa: 'گاز سریع',
    perkFa: 'به سمت دشمن یورش می‌برد و با گاز تیز باعث خونریزی دشمن می‌شود',
    comicWordFa: 'هاپ! گاز!',
    price: 1100,
    cooldownSec: 2.3,
    range: 14,
    splashRadius: 0,
    primaryHex: '#94a3b8',
    secondaryHex: '#f1f5f9',
    accentHex: '#38bdf8',
    badgeColor: '#60a5fa',
    emoji: '🐺',
  },
  {
    id: 'golden_hound',
    titleFa: 'سگ نگهبان طلایی',
    shortNameFa: 'سگ طلایی',
    species: 'dog',
    speciesFa: 'سگ کوچولو',
    flying: false,
    rarityFa: 'کمیاب',
    attackKind: 'sonic_bark',
    attackNameFa: 'پارس موجی',
    perkFa: 'موج صوتی طلایی پرتاب می‌کند که دشمنان نزدیک را پرتاب و آسیب می‌زند',
    comicWordFa: 'واق‌واق موجی!',
    price: 4800,
    cooldownSec: 2.6,
    range: 15,
    splashRadius: 3.4,
    primaryHex: '#d97706',
    secondaryHex: '#fef3c7',
    accentHex: '#fbbf24',
    badgeColor: '#f59e0b',
    emoji: '🐕',
  },
  {
    id: 'venom_cat',
    titleFa: 'بچه‌گربه سمی',
    shortNameFa: 'گربه سمی',
    species: 'cat',
    speciesFa: 'گربه کوچولو',
    flying: false,
    rarityFa: 'کمیاب',
    attackKind: 'venom_claw',
    attackNameFa: 'پنجه زهرآلود',
    perkFa: 'تیر زهرآلود سبز می‌زند که دشمن را مسموم (خونریزی) و کند می‌کند',
    comicWordFa: 'میو سمی!',
    price: 6400,
    cooldownSec: 2.2,
    range: 15.5,
    splashRadius: 0,
    primaryHex: '#10b981',
    secondaryHex: '#0f172a',
    accentHex: '#a3e635',
    badgeColor: '#22c55e',
    emoji: '🐱',
  },
  {
    id: 'frost_owl',
    titleFa: 'جغد کوچولوی یخی',
    shortNameFa: 'جغد یخی',
    species: 'bird',
    speciesFa: 'پرنده کوچولو',
    flying: true,
    rarityFa: 'کمیاب',
    attackKind: 'frost_feather',
    attackNameFa: 'پَر یخ‌ساز',
    perkFa: 'کنار سرت پرواز می‌کند و با پرِ یخی سرعت دشمن را ۴۵٪ کم می‌کند',
    comicWordFa: 'پَر یخی! ❄️',
    price: 7200,
    cooldownSec: 2.35,
    range: 17,
    splashRadius: 0,
    primaryHex: '#e0f2fe',
    secondaryHex: '#0284c7',
    accentHex: '#22d3ee',
    badgeColor: '#38bdf8',
    emoji: '🦉',
  },
  {
    id: 'shadow_raven',
    titleFa: 'کلاغ سایه',
    shortNameFa: 'کلاغ سایه',
    species: 'bird',
    speciesFa: 'پرنده کوچولو',
    flying: true,
    rarityFa: 'حماسی',
    attackKind: 'curse_beak',
    attackNameFa: 'منقار نفرین',
    perkFa: 'پرتوی سایه می‌زند که قدرت ضربه دشمن را به مدت ۳ ثانیه تضعیف می‌کند',
    comicWordFa: 'قارقار نفرین!',
    price: 8400,
    cooldownSec: 2.4,
    range: 17.5,
    splashRadius: 0,
    primaryHex: '#312e81',
    secondaryHex: '#09090b',
    accentHex: '#c084fc',
    badgeColor: '#a855f7',
    emoji: '🐦‍⬛',
  },
  {
    id: 'cyber_falcon',
    titleFa: 'شاهین برقی',
    shortNameFa: 'شاهین برقی',
    species: 'bird',
    speciesFa: 'پرنده شکاری',
    flying: true,
    rarityFa: 'حماسی',
    attackKind: 'lightning_zap',
    attackNameFa: 'صاعقه آسمانی',
    perkFa: 'تیر آذرخش فوق‌سریع شلیک می‌کند و دشمن را لحظه‌ای شوک و گیج می‌کند',
    comicWordFa: 'بزززت! برق!',
    price: 9600,
    cooldownSec: 2.5,
    range: 18.5,
    splashRadius: 0,
    primaryHex: '#0369a1',
    secondaryHex: '#fde047',
    accentHex: '#38bdf8',
    badgeColor: '#0ea5e9',
    emoji: '🦅',
  },
  {
    id: 'phoenix_chick',
    titleFa: 'جوجه ققنوس',
    shortNameFa: 'ققنوس',
    species: 'bird',
    speciesFa: 'پرنده افسانه‌ای',
    flying: true,
    rarityFa: 'افسانه‌ای',
    attackKind: 'heal_flame',
    attackNameFa: 'شعله شفا',
    perkFa: 'شعله طلایی به دشمن می‌زند و ۳۵٪ آسیب آن را به جان خودت اضافه می‌کند!',
    comicWordFa: 'شعله شفا! ✨',
    price: 11200,
    cooldownSec: 2.45,
    range: 17,
    splashRadius: 0,
    primaryHex: '#f97316',
    secondaryHex: '#fef08a',
    accentHex: '#fbbf24',
    badgeColor: '#f97316',
    emoji: '🔥',
  },
  {
    id: 'hell_hound',
    titleFa: 'توله‌سگ جهنمی',
    shortNameFa: 'سگ جهنمی',
    species: 'dog',
    speciesFa: 'سگ آتشفشانی',
    flying: false,
    rarityFa: 'حماسی',
    attackKind: 'magma_burst',
    attackNameFa: 'آرواره مذاب',
    perkFa: 'گلوله مذاب انفجاری پرتاب می‌کند که دشمنان اطراف را می‌سوزاند',
    comicWordFa: 'پارس جهنمی! 🔥',
    price: 12400,
    cooldownSec: 2.55,
    range: 16,
    splashRadius: 3.6,
    primaryHex: '#7f1d1d',
    secondaryHex: '#1c1917',
    accentHex: '#f97316',
    badgeColor: '#ef4444',
    emoji: '🐶',
  },
  {
    id: 'ice_dragon',
    titleFa: 'بچه‌اژدهای یخی',
    shortNameFa: 'اژدهای یخی',
    species: 'dragon',
    speciesFa: 'اژدهای کوچولو',
    flying: true,
    rarityFa: 'افسانه‌ای',
    attackKind: 'frost_breath',
    attackNameFa: 'نفس یخبندان',
    perkFa: 'نفس بلورین یخی با آسیب منطقه‌ای و انجماد همه دشمنان اطراف هدف',
    comicWordFa: 'نفس یخی! 🐉',
    price: 14400,
    cooldownSec: 2.6,
    range: 18,
    splashRadius: 4.0,
    primaryHex: '#0284c7',
    secondaryHex: '#bae6fd',
    accentHex: '#67e8f9',
    badgeColor: '#06b6d4',
    emoji: '🐉',
  },
  {
    id: 'fire_dragon',
    titleFa: 'بچه‌اژدهای آتشین',
    shortNameFa: 'اژدهای آتش',
    species: 'dragon',
    speciesFa: 'اژدهای کوچولو',
    flying: true,
    rarityFa: 'افسانه‌ای',
    attackKind: 'dragon_fire',
    attackNameFa: 'نفس اژدها',
    perkFa: 'گوی آتشین انفجاری پرتاب می‌کند با موج ضربه منطقه‌ای و سوختگی شدید!',
    comicWordFa: 'نفس اژدها! 🔥🐉',
    price: 16400,
    cooldownSec: 2.5,
    range: 18.5,
    splashRadius: 4.2,
    primaryHex: '#dc2626',
    secondaryHex: '#f59e0b',
    accentHex: '#fde047',
    badgeColor: '#ea580c',
    emoji: '🐲',
  },
];

export function getPetPreset(id?: PetId | 'none'): PetPreset | null {
  if (!id || id === 'none') return null;
  return PET_PRESETS.find((p) => p.id === id) ?? null;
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
    price: 8400,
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
    price: 9600,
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
    price: 10800,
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
    price: 10400,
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
    price: 11200,
    damageMult: 1.85,
    stunSec: 1.25,
    rangeMult: 0.98,
    badgeColor: '#a8a29e',
    hexColor: 0x78716c,
  },
  // 3 NEW HOOKS
  {
    id: 'frost_hook',
    titleFa: 'قلاب یخی',
    shortNameFa: 'یخی',
    perkFa: 'حریف را درجا منجمد می‌کند و سرعتش را ۳.۵ ثانیه ۵۵٪ کاهش می‌دهد',
    price: 11600,
    damageMult: 1.2,
    stunSec: 1.5,
    rangeMult: 1.12,
    badgeColor: '#67e8f9',
    hexColor: 0x22d3ee,
  },
  {
    id: 'venom_hook',
    titleFa: 'قلاب سمی',
    shortNameFa: 'سمی',
    perkFa: 'زهر اسیدی ۶ ثانیه‌ای + تضعیف ۴۰٪ قدرت ضربه دشمن پس از کشیدن',
    price: 12400,
    damageMult: 1.22,
    stunSec: 1.0,
    rangeMult: 1.15,
    badgeColor: '#84cc16',
    hexColor: 0x84cc16,
  },
  {
    id: 'vortex_hook',
    titleFa: 'قلاب گردباد',
    shortNameFa: 'گردباد',
    perkFa: '+۴۵٪ برد بلندتر + مکش و کشیدن همه دشمنان نزدیک نقطه برخورد!',
    price: 13800,
    damageMult: 1.35,
    stunSec: 1.35,
    rangeMult: 1.45,
    badgeColor: '#f59e0b',
    hexColor: 0xf59e0b,
  },
  // 3 NEW ELEMENTAL HOOKS
  {
    id: 'gravity_hook',
    titleFa: 'قلاب جاذبه',
    shortNameFa: 'جاذبه',
    perkFa: 'سیاه‌چاله فشرده! دشمنان اطراف هدف را به مرکز می‌کشد و ۱.۵ ثانیه گیج می‌کند',
    price: 14600,
    damageMult: 1.42,
    stunSec: 1.5,
    rangeMult: 1.25,
    badgeColor: '#818cf8',
    hexColor: 0x6366f1,
  },
  {
    id: 'solar_hook',
    titleFa: 'قلاب خورشیدی',
    shortNameFa: 'خورشیدی',
    perkFa: 'نیزه نورانی! حریف را می‌سوزاند، گیج می‌کند و ۱۲٪ جان خودت را برمی‌گرداند',
    price: 15400,
    damageMult: 1.32,
    stunSec: 1.4,
    rangeMult: 1.3,
    badgeColor: '#facc15',
    hexColor: 0xf59e0b,
  },
  {
    id: 'phantom_hook',
    titleFa: 'قلاب شبح',
    shortNameFa: 'شبح',
    perkFa: '+۵۵٪ برد فوق‌العاده بلند! حریف را از دور شکار کرده، زخمی و ضعیف می‌کند',
    price: 16200,
    damageMult: 1.28,
    stunSec: 1.2,
    rangeMult: 1.55,
    badgeColor: '#2dd4bf',
    hexColor: 0x14b8a6,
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
    baseCost: 2800,
    stepCost: 1800,
    maxLevel: 10,
  },
  {
    key: 'attack',
    titleFa: 'قدرت ضربه',
    descFa: 'آسیب ضربات سلاح و جادو',
    perLevelFa: '+۱۴ قدرت در هر سطح',
    baseCost: 3200,
    stepCost: 2200,
    maxLevel: 10,
  },
  {
    key: 'speed',
    titleFa: 'سرعت حرکت',
    descFa: 'سرعت دویدن و جاخالی دادن',
    perLevelFa: '+۳٪ سرعت در هر سطح',
    baseCost: 3000,
    stepCost: 1900,
    maxLevel: 10,
  },
  {
    key: 'stamina',
    titleFa: 'انرژی و نفس',
    descFa: 'ظرفیت و شارژ سریع‌تر دَش و جادو',
    perLevelFa: '+۱۴ انرژی در هر سطح',
    baseCost: 2600,
    stepCost: 1700,
    maxLevel: 10,
  },
  {
    key: 'cooldown',
    titleFa: 'کول‌داون سریع',
    descFa: 'آماده‌شدن سریع‌تر قلاب، دَش و جادو',
    perLevelFa: '۴٪ سریع‌تر در هر سطح',
    baseCost: 3400,
    stepCost: 2300,
    maxLevel: 10,
  },
];

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  return def.baseCost + currentLevel * def.stepCost;
}

export type SudoPackId = 'sudo_pack_3k' | 'sudo_pack_10k' | 'sudo_pack_30k';

export interface SudoPackPreset {
  sku: SudoPackId;
  titleFa: string;
  subtitleFa: string;
  sudoAmount: number;
  priceToman: number;
  priceRial: number;
  badgeFa?: string;
  accentHex: string;
  highlight?: boolean;
}

export const SUDO_PACKS: SudoPackPreset[] = [
  {
    sku: 'sudo_pack_3k',
    titleFa: '۳,۰۰۰ سودو',
    subtitleFa: 'بسته اقتصادی شروع برای ارتقا و حیوان همراه',
    sudoAmount: 3000,
    priceToman: 5000,
    priceRial: 50000,
    badgeFa: 'بسته شروع',
    accentHex: '#38bdf8',
  },
  {
    sku: 'sudo_pack_10k',
    titleFa: '۱۰,۰۰۰ سودو',
    subtitleFa: 'مناسب خرید اسکین حماسی، قلاب ویژه و زره',
    sudoAmount: 10000,
    priceToman: 45000,
    priceRial: 450000,
    badgeFa: 'پرفروش',
    accentHex: '#fbbf24',
    highlight: true,
  },
  {
    sku: 'sudo_pack_30k',
    titleFa: '۳۰,۰۰۰ سودو',
    subtitleFa: 'بسته ویژه قهرمانان برای سلاح‌های افسانه‌ای و اژدها',
    sudoAmount: 30000,
    priceToman: 110000,
    priceRial: 1100000,
    badgeFa: 'به‌صرفه‌ترین',
    accentHex: '#a855f7',
  },
];

export function getSudoPackPreset(sku: string): SudoPackPreset | null {
  return SUDO_PACKS.find((p) => p.sku === sku) ?? null;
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
  | 'plasma_wave'
  | 'sniper_beam'
  | 'shotgun_pellet'
  | 'rpg_rocket'
  | 'magma_ball'
  | 'arcane_bolt'
  | 'pet_bolt';

export type WeatherKind =
  | 'clear'
  | 'rain'
  | 'acid_rain'
  | 'ash_rain'
  | 'wind'
  | 'sandstorm'
  | 'thunderstorm';

export interface WeatherState {
  kind: WeatherKind;
  timeLeft: number;
  duration: number;
  intensity: number; // 0..1 smooth fade
  windDirX: number;
  windDirZ: number;
}

export type VoiceEmote = 'laugh' | 'oh_yes' | 'help';

export const PERSIAN_CHEER_LINES = [
  'ایول!',
  'مرسی!',
  'مشتی هستی!',
  'دمت گرم!',
] as const;

export const ROCK_TRACK_NAMES = [
  'track_1',
  'track_2',
  'track_3',
  'track_4',
  'track_5',
  'track_6',
  'track_7',
  'track_8',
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
  {
    id: 'storm_temple',
    titleFa: 'معبد آذرخش',
    subtitleFa: 'ستون‌های تسلا، طوفان رعدوبرق و گولم آذرخش',
    badgeColor: '#06b6d4',
    skyTopHex: 0x070d1f,
    skyHorizonHex: 0x164e63,
    fogHex: 0x0f2c42,
    auroraHex1: 0x22d3ee,
    auroraHex2: 0xfacc15,
    seaHex: 0x082f49,
    cliffHex: 0x334155,
    keyLightHex: 0xe0f2fe,
    hemiSkyHex: 0x67e8f9,
    hemiGroundHex: 0x1e293b,
    ambientParticleHex: 0x38bdf8,
    isEmberRising: true,
  },
  {
    id: 'world_war',
    titleFa: 'میدان جنگ جهانی',
    subtitleFa: 'بمباران جنگنده‌ها، خمپاره خط مقدم و ۲ موج حمله هوایی',
    badgeColor: '#84cc16',
    skyTopHex: 0x1c1f24,
    skyHorizonHex: 0x574c3e,
    fogHex: 0x3a342c,
    auroraHex1: 0xf97316,
    auroraHex2: 0xfacc15,
    seaHex: 0x1f2421,
    cliffHex: 0x44403c,
    keyLightHex: 0xffe4b5,
    hemiSkyHex: 0xd6cfc2,
    hemiGroundHex: 0x3f372d,
    ambientParticleHex: 0xfb923c,
    isEmberRising: true,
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
  rarity?: 'epic' | 'legendary';
  price?: number; // > 0 means PAID hero (must be unlocked with Sudo!)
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
  // 5 NEW PLAYABLE HEROES
  {
    style: 'rostam',
    titleFa: 'رستم آتشین',
    subtitleFa: 'شمشیر بزرگ · ضربه آتشفشانی · اسرار: خشم اهریمنی',
    weapon: 'sword',
    weaponNameFa: 'شمشیر آتشین',
    specialNameFa: 'موج شعله رستم',
    specialPhraseFa: 'بیا جلو ببینم!',
    mysticPower: 'blood_berserk',
    speedMultiplier: 1.04,
    portraitUrl: '/src/assets/images/portrait_rostam_1798625209886.jpg',
    accentHex: '#f97316',
    malletWoodHex: '#b45309',
  },
  {
    style: 'shahin',
    titleFa: 'شاهین تک‌تیرانداز',
    subtitleFa: 'تفنگ تک‌تیر متعادل · شلیک دقیق شاهین · اسرار: نامرئی شدن',
    weapon: 'rifle',
    weaponNameFa: 'تک‌تیرانداز',
    specialNameFa: 'شکار شاهین',
    specialPhraseFa: 'از دور زدمت!',
    mysticPower: 'invisibility',
    speedMultiplier: 1.16,
    portraitUrl: '/src/assets/images/portrait_shahin_1798625211945.jpg',
    accentHex: '#eab308',
    malletWoodHex: '#4d7c0f',
  },
  {
    style: 'gholam',
    titleFa: 'غلام آهنگر',
    subtitleFa: 'پتک گداخته · توپ مذاب · اسرار: سیلی آتشین',
    weapon: 'mace',
    weaponNameFa: 'پتک مذاب',
    specialNameFa: 'توپ جهنمی',
    specialPhraseFa: 'داغِ داغ برات آوردم!',
    mysticPower: 'fiery_slap',
    speedMultiplier: 1.02,
    portraitUrl: '/src/assets/images/portrait_gholam_1798625209567.jpg',
    accentHex: '#ea580c',
    malletWoodHex: '#78350f',
  },
  {
    style: 'parisa',
    titleFa: 'پریسا شمشیرزن',
    subtitleFa: 'شمشیر سایه · برش طوفانی · اسرار: سرعت صاعقه',
    weapon: 'sword',
    weaponNameFa: 'شمشیر سایه',
    specialNameFa: 'برش طوفانی',
    specialPhraseFa: 'حتی ندیدیم!',
    mysticPower: 'hyper_speed',
    speedMultiplier: 1.22,
    portraitUrl: '/src/assets/images/portrait_parisa_1798625248364.jpg',
    accentHex: '#a855f7',
    malletWoodHex: '#312e81',
  },
  {
    style: 'pir_jadoo',
    titleFa: 'پیر جادوگر',
    subtitleFa: 'عصای طوفان · رگبار آذرخش · اسرار: شفای تیمی',
    weapon: 'staff',
    weaponNameFa: 'عصای طوفان',
    specialNameFa: 'طوفان آذرخش',
    specialPhraseFa: 'جادوی کهن!',
    mysticPower: 'team_heal',
    speedMultiplier: 1.08,
    portraitUrl: '/src/assets/images/portrait_pirjadoo_1798625248671.jpg',
    accentHex: '#22d3ee',
    malletWoodHex: '#0f766e',
  },
  // 6 NEW HEROES (3 AWESOME HEROES + 3 LEGENDARY HEROES)
  {
    style: 'cyrus',
    titleFa: 'کوروش هخامنشی',
    subtitleFa: 'شمشیر هخامنشی · موج طوفان طلایی · اسرار: شفای الهی تیمی',
    weapon: 'sword',
    weaponNameFa: 'شمشیر طلایی',
    specialNameFa: 'طوفان طلایی',
    specialPhraseFa: 'به نام ایران!',
    mysticPower: 'team_heal',
    speedMultiplier: 1.08,
    portraitUrl: '/src/assets/images/portrait_cyrus_1798721964336.jpg',
    accentHex: '#f59e0b',
    malletWoodHex: '#b45309',
  },
  {
    style: 'bahram',
    titleFa: 'بهرام گور',
    subtitleFa: 'تک‌تیر شکاری · رگبار شاهنشاهی · اسرار: سرعت صاعقه',
    weapon: 'rifle',
    weaponNameFa: 'تک‌تیر بهرام',
    specialNameFa: 'رگبار شاهی',
    specialPhraseFa: 'فرار نداره!',
    mysticPower: 'hyper_speed',
    speedMultiplier: 1.15,
    portraitUrl: '/src/assets/images/portrait_bahram_1798721966351.jpg',
    accentHex: '#14b8a6',
    malletWoodHex: '#0f766e',
  },
  {
    style: 'soghra',
    titleFa: 'صغرا آتشین',
    subtitleFa: 'ساطور دوقلو · گردباد آتشین · اسرار: سیلی آتشین',
    weapon: 'cleaver',
    weaponNameFa: 'ساطور آتشین',
    specialNameFa: 'گردباد ساطور',
    specialPhraseFa: 'حسابتو می‌رسم!',
    mysticPower: 'fiery_slap',
    speedMultiplier: 1.06,
    portraitUrl: '/src/assets/images/portrait_soghra_1798721975023.jpg',
    accentHex: '#fb7185',
    malletWoodHex: '#9f1239',
  },
  {
    style: 'simorgh',
    titleFa: 'سیمرغ جاودان',
    subtitleFa: '★ لجندری · عصای پَر آتشین · انفجار خورشیدی · اسرار: پرواز',
    weapon: 'staff',
    weaponNameFa: 'عصای سیمرغ',
    specialNameFa: 'انفجار سیمرغ',
    specialPhraseFa: 'پَرِ جاودانگی!',
    mysticPower: 'angel_wings',
    speedMultiplier: 1.14,
    portraitUrl: '/src/assets/images/portrait_simorgh_1798721977782.jpg',
    accentHex: '#fbbf24',
    malletWoodHex: '#047857',
    rarity: 'legendary',
  },
  {
    style: 'zahhak',
    titleFa: 'ضحاک ماردوش',
    subtitleFa: '★ لجندری · گرز ابسیدین · طوفان مارهای سیاه · اسرار: خشم اهریمنی',
    weapon: 'mace',
    weaponNameFa: 'گرز اژدها',
    specialNameFa: 'طوفان مارها',
    specialPhraseFa: 'مارها گرسنه‌اند!',
    mysticPower: 'blood_berserk',
    speedMultiplier: 1.04,
    portraitUrl: '/src/assets/images/portrait_zahhak_1798721968374.jpg',
    accentHex: '#f43f5e',
    malletWoodHex: '#1e1b4b',
    rarity: 'legendary',
  },
  {
    style: 'arash',
    titleFa: 'آرش کمانگیر',
    subtitleFa: '★ لجندری · کمان نورانی · تیر مرزآفرین · اسرار: نامرئی شدن',
    weapon: 'rifle',
    weaponNameFa: 'کمان نورانی',
    specialNameFa: 'تیر مرزآفرین',
    specialPhraseFa: 'تا مرز آسمان!',
    mysticPower: 'invisibility',
    speedMultiplier: 1.18,
    portraitUrl: '/src/assets/images/portrait_arash_1798721977108.jpg',
    accentHex: '#38bdf8',
    malletWoodHex: '#1d4ed8',
    rarity: 'legendary',
  },
  // 6 NEW PAID EPIC & LEGENDARY HEROES (3 EPIC + 3 LEGENDARY — PAID WITH SUDO, NOT FREE!)
  {
    style: 'farhad_kuh',
    titleFa: 'فرهاد کوه‌کن',
    subtitleFa: '★ حماسی · تیشه کوه‌شکن · زمین‌لرزه بیستون · اسرار: سیلی آتشین',
    weapon: 'mace',
    weaponNameFa: 'تیشه کوه‌شکن',
    specialNameFa: 'لرزش بیستون',
    specialPhraseFa: 'کوه رو می‌شکافم!',
    mysticPower: 'fiery_slap',
    speedMultiplier: 1.05,
    portraitUrl: '/src/assets/images/portrait_farhad_kuh_1798740069307.jpg',
    accentHex: '#38bdf8',
    malletWoodHex: '#b45309',
    rarity: 'epic',
    price: 15500,
  },
  {
    style: 'kaveh_ahan',
    titleFa: 'کاوه آهنگر',
    subtitleFa: '★ حماسی · پتک درفش کاویانی · موج کوره آتش · اسرار: خشم اهریمنی',
    weapon: 'cleaver',
    weaponNameFa: 'پتک کاوه',
    specialNameFa: 'موج درفش',
    specialPhraseFa: 'درفش کاویانی بالاست!',
    mysticPower: 'blood_berserk',
    speedMultiplier: 1.06,
    portraitUrl: '/src/assets/images/portrait_kaveh_ahan_1798740071171.jpg',
    accentHex: '#f97316',
    malletWoodHex: '#991b1b',
    rarity: 'epic',
    price: 16800,
  },
  {
    style: 'gordafarid',
    titleFa: 'گردآفرید',
    subtitleFa: '★ حماسی · شمشیر دوقلو پارسی · گردباد تیغه‌ها · اسرار: سرعت صاعقه',
    weapon: 'sword',
    weaponNameFa: 'شمشیر پارسی',
    specialNameFa: 'گردباد تیغه‌ها',
    specialPhraseFa: 'آماده نبرد باش!',
    mysticPower: 'hyper_speed',
    speedMultiplier: 1.2,
    portraitUrl: '/src/assets/images/portrait_gordafarid_1798740070846.jpg',
    accentHex: '#a855f7',
    malletWoodHex: '#047857',
    rarity: 'epic',
    price: 17900,
  },
  {
    style: 'esfandiar',
    titleFa: 'اسفندیار رویین‌تن',
    subtitleFa: '★ لجندری · شمشیر خورشیدی رویین · پرتو رویین‌تنی · اسرار: شفای تیمی',
    weapon: 'sword',
    weaponNameFa: 'شمشیر رویین',
    specialNameFa: 'پرتو رویین‌تن',
    specialPhraseFa: 'هیچ تیغی بر من کارگر نیست!',
    mysticPower: 'team_heal',
    speedMultiplier: 1.1,
    portraitUrl: '/src/assets/images/portrait_esfandiar_1798740072410.jpg',
    accentHex: '#fbbf24',
    malletWoodHex: '#d97706',
    rarity: 'legendary',
    price: 24000,
  },
  {
    style: 'sohrab',
    titleFa: 'سهراب پهلوان',
    subtitleFa: '★ لجندری · نیزه آذرخش تهمتن · طوفان پهلوانی · اسرار: بال پرواز',
    weapon: 'chogan',
    weaponNameFa: 'نیزه آذرخش',
    specialNameFa: 'طوفان سهراب',
    specialPhraseFa: 'پرواز تهمتن!',
    mysticPower: 'angel_wings',
    speedMultiplier: 1.18,
    portraitUrl: '/src/assets/images/portrait_sohrab_1798740072818.jpg',
    accentHex: '#38bdf8',
    malletWoodHex: '#1d4ed8',
    rarity: 'legendary',
    price: 26500,
  },
  {
    style: 'div_sefid',
    titleFa: 'دیو سپید مازندران',
    subtitleFa: '★ لجندری · گرز یخی اهریمنی · کولاک تاریکی · اسرار: کندکردن رقیب',
    weapon: 'mace',
    weaponNameFa: 'گرز یخی دیو',
    specialNameFa: 'کولاک مازندران',
    specialPhraseFa: 'یخ می‌زنی در تاریکی!',
    mysticPower: 'cripple_enemies',
    speedMultiplier: 1.04,
    portraitUrl: '/src/assets/images/portrait_div_sefid_1798740072524.jpg',
    accentHex: '#67e8f9',
    malletWoodHex: '#1e1b4b',
    rarity: 'legendary',
    price: 29000,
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

export function isHeroPaidLocked(style: HeroStyle, unlockedHeroes: HeroStyle[] = []): boolean {
  const preset = HERO_PRESETS.find((h) => h.style === style);
  if (!preset || !preset.price || preset.price <= 0) return false;
  return !unlockedHeroes.includes(style);
}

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
      rifle: 'تک‌تیرانداز',
      staff: 'عصای جادو',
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
export const MATCH_DURATION_SEC = 360; // 6:00 minutes
export const KILLS_PER_PLAYER_TO_WIN = 10; // Early victory at 10 kills per team player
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
  boost?: boolean;
  jump?: boolean;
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
  armorId?: ArmorId | 'none';
  petId?: PetId | 'none';
  petLevel?: number;
  mysticPower?: MysticPowerId;
  customHero?: CustomHeroConfig;
  mountedTurretId?: string | null;
  slowTimer?: number;
  hitCounter?: number;
  speedBonusMult?: number;
  cooldownBonusMult?: number;
  boost?: number; // 0..100 Rocket Turbo tank
  boosting?: boolean;
  jumpY?: number; // Vertical height for Rocket Aerial Jump
  jumpVy?: number;
}

export interface RocketBallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  spinX: number;
  spinZ: number;
  lastTouchTeam: TeamId | null;
  lastTouchId: string | null;
  lastTouchName: string | null;
  respawnTimer: number;
}

export interface BoostPadState {
  id: string;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

export interface TeamFlagState {
  team: TeamId;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  status: 'home' | 'carried' | 'dropped';
  carrierId: string | null;
  dropTimer: number;
}

export interface PetState {
  id: string;
  ownerId: string;
  petId: PetId;
  team: TeamId;
  level: number;
  x: number;
  z: number;
  facing: number;
  attackTimer: number;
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
  | 'quicksand'
  | 'lightning_coil'
  | 'mortar_mine';

export interface BombardmentStrikeState {
  id: string;
  kind: 'mortar' | 'airstrike';
  x: number;
  z: number;
  radius: number;
  delay: number; // Counts down from 2.0 -> 0.0 seconds before impact!
  maxDelay: number; // 2.0s warning telegraph
  waveNumber: 1 | 2;
}

export interface AirRaidWaveState {
  wave: 1 | 2;
  active: boolean;
  jetX: number;
  jetZ: number;
  jetAngle: number;
  jetY: number;
  progress: number; // 0..1 flight across arena
}

export interface TrapState {
  id: string;
  kind: TrapKind;
  x: number;
  z: number;
  armed: boolean;
  cooldown: number;
  radius: number;
}

export interface SafeZoneState {
  id: string;
  x: number;
  z: number;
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
  halfHealthSpecial?: boolean;
  piercing?: boolean;
  petId?: PetId;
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
  | 'burn_tick'
  | 'weather_change'
  | 'weather_damage'
  | 'weather_heal'
  | 'pet_attack'
  | 'air_raid_wave'
  | 'bomb_impact'
  | 'goal_scored'
  | 'ball_hit'
  | 'boost_pickup'
  | 'supersonic_demo'
  | 'rocket_jump'
  | 'flag_pickup'
  | 'flag_drop'
  | 'flag_return'
  | 'flag_capture';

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
  weatherKind?: WeatherKind;
  petId?: PetId;
  bombKind?: 'mortar' | 'airstrike';
  waveNumber?: 1 | 2;
  radius?: number;
  phraseFa?: string;
  comicWord?: string;
  scorerName?: string;
  team?: TeamId;
  emote?: VoiceEmote;
}

export interface MatchSnapshot {
  tick: number;
  realm: RealmId;
  ruleMode?: MatchRuleMode;
  timeRemaining: number;
  teamSudo: Record<TeamId, number>;
  teamKills: Record<TeamId, number>;
  teamGoals?: Record<TeamId, number>;
  teamFlagCaptures?: Record<TeamId, number>;
  targetFlagCaptures?: number;
  teamFlags?: Record<TeamId, TeamFlagState> | null;
  killGoal: number;
  weather: WeatherState;
  centerControlTeam: TeamId | null;
  winner: TeamId | 'draw' | null;
  fighters: FighterState[];
  pets?: PetState[];
  npcs: NpcState[];
  resources: ResourceNodeState[];
  drops: SudoDropState[];
  hooks: HookState[];
  animals: AnimalState[];
  traps: TrapState[];
  safeZones?: SafeZoneState[];
  projectiles: ProjectileState[];
  turret: TurretState | null;
  strikes?: BombardmentStrikeState[];
  airRaidWave?: AirRaidWaveState | null;
  rocketBall?: RocketBallState | null;
  boostPads?: BoostPadState[];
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
  ruleMode?: MatchRuleMode;
  teamSize: number; // 1..5 players per team (up to 5v5)
  players: LobbyPlayer[];
  hostId: string;
}

export type ClientMessage =
  | { type: 'create_room'; name: string; style: HeroStyle; realm: RealmId; teamSize?: number; ruleMode?: MatchRuleMode }
  | { type: 'join_room'; code: string; name: string; style: HeroStyle }
  | { type: 'switch_team'; team: TeamId }
  | { type: 'change_style'; style: HeroStyle }
  | { type: 'change_realm'; realm: RealmId }
  | { type: 'change_rule_mode'; ruleMode: MatchRuleMode }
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
