export type TeamId = 'blue' | 'red';

export type HeroStyle =
  | 'viking'
  | 'ushanka'
  | 'crown'
  | 'beanie'
  | 'commander'
  | 'butcher'
  | 'zoleikha';

export type RealmId = 'glacier' | 'volcano' | 'crystal_forest' | 'citadel';

export type Difficulty = 'easy' | 'normal' | 'epic';

export type GameMode = 'offline' | 'online';

export type NpcKind = 'penguin' | 'snowman' | 'yeti' | 'demon' | 'lion' | 'grizzly' | 'polar_bear';

export type ResourceKind = 'tree' | 'iron' | 'crystal';

export type AnimalKind = 'polar_bear' | 'fox' | 'rabbit' | 'deer' | 'lion' | 'grizzly' | 'lava_imp';

export type WeaponKind = 'mace' | 'pistol' | 'chogan' | 'sword' | 'knife' | 'cleaver' | 'scissors';

export type ProjectileKind =
  | 'fireball'
  | 'brick'
  | 'bullet'
  | 'pigeon'
  | 'dagger'
  | 'cleaver_proj'
  | 'scissor_wave';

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
    subtitleFa: 'یخ سیاه در محاصره گدازه‌ها',
    badgeColor: '#f97316',
    skyTopHex: 0x1b0b12,
    skyHorizonHex: 0x4c1d1b,
    fogHex: 0x351417,
    auroraHex1: 0xf97316,
    auroraHex2: 0xfacc15,
    seaHex: 0xb91c1c,
    cliffHex: 0x292524,
    keyLightHex: 0xffd7b3,
    hemiSkyHex: 0xfdba74,
    hemiGroundHex: 0x451a03,
    ambientParticleHex: 0xfb923c,
    isEmberRising: true,
  },
  {
    id: 'crystal_forest',
    titleFa: 'جنگل طبیعی',
    subtitleFa: 'دشت سرسبز با شیر و خرس گریزلی',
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
];

export interface HeroPreset {
  style: HeroStyle;
  titleFa: string;
  subtitleFa: string;
  weapon: WeaponKind;
  weaponNameFa: string;
  specialNameFa: string;
  specialPhraseFa: string;
  speedMultiplier: number;
  portraitUrl: string;
  accentHex: string;
  malletWoodHex: string;
}

export const HERO_PRESETS: HeroPreset[] = [
  {
    style: 'viking',
    titleFa: 'میرقلی',
    subtitleFa: 'گرز سنگین · پرتاب آجر انفجاری (۲×)',
    weapon: 'mace',
    weaponNameFa: 'گرز',
    specialNameFa: 'آجر انفجاری',
    specialPhraseFa: 'جونِ مِنی!',
    speedMultiplier: 1.0,
    portraitUrl: '/src/assets/images/portrait_mirgholi_1798513474056.jpg',
    accentHex: '#38bdf8',
    malletWoodHex: '#64748b',
  },
  {
    style: 'crown',
    titleFa: 'عقاب‌علی',
    subtitleFa: 'تپانچه · تیربار چرخشی ۳۶۰° + سرعت بالا',
    weapon: 'pistol',
    weaponNameFa: 'تپانچه',
    specialNameFa: 'تیربار عقاب',
    specialPhraseFa: 'عقاب‌علی!',
    speedMultiplier: 1.2,
    portraitUrl: '/src/assets/images/portrait_oghabali_1798513441079.jpg',
    accentHex: '#fbbf24',
    malletWoodHex: '#92400e',
  },
  {
    style: 'beanie',
    titleFa: 'پیتر',
    subtitleFa: 'چوگان · چرخ‌چوگان تندباد',
    weapon: 'chogan',
    weaponNameFa: 'چوگان',
    specialNameFa: 'تندباد چوگان',
    specialPhraseFa: 'برو کنار بزار باد بیاد!',
    speedMultiplier: 1.03,
    portraitUrl: '/src/assets/images/portrait_peter_1798513443801.jpg',
    accentHex: '#60a5fa',
    malletWoodHex: '#b45309',
  },
  {
    style: 'ushanka',
    titleFa: 'وثوق‌علی',
    subtitleFa: 'شمشیر · پرتاب کبوتر جادویی',
    weapon: 'sword',
    weaponNameFa: 'شمشیر',
    specialNameFa: 'پرتاب کبوتر',
    specialPhraseFa: 'داش ما خودمون اینکاره‌ایم!',
    speedMultiplier: 1.05,
    portraitUrl: '/src/assets/images/portrait_vosoughali_1798513448462.jpg',
    accentHex: '#34d399',
    malletWoodHex: '#cbd5e1',
  },
  {
    style: 'commander',
    titleFa: 'فرمانده سفیر',
    subtitleFa: 'چاقوی تاکتیکال · پرتاب ۳ چاقوی سریع و کوماندویی',
    weapon: 'knife',
    weaponNameFa: 'چاقوی تاکتیکال',
    specialNameFa: 'باران چاقو',
    specialPhraseFa: 'حمله تاکتیکال!',
    speedMultiplier: 1.12,
    portraitUrl: '/src/assets/images/portrait_safir_1798519486343.jpg',
    accentHex: '#4ade80',
    malletWoodHex: '#1f2937',
  },
  {
    style: 'butcher',
    titleFa: 'قصاب',
    subtitleFa: 'ساطور سنگین · پرتاب ساطور چرخشی پرقدرت',
    weapon: 'cleaver',
    weaponNameFa: 'ساطور',
    specialNameFa: 'ساطور چرخشی',
    specialPhraseFa: 'گوشتت با منه!',
    speedMultiplier: 0.98,
    portraitUrl: '/src/assets/images/portrait_butcher_1798519485424.jpg',
    accentHex: '#f87171',
    malletWoodHex: '#991b1b',
  },
  {
    style: 'zoleikha',
    titleFa: 'زلیخا',
    subtitleFa: 'قیچی طلایی · موج قیچیِ رعدآسا و سرعت بالا',
    weapon: 'scissors',
    weaponNameFa: 'قیچی',
    specialNameFa: 'قیچیِ رعدآسا',
    specialPhraseFa: 'بُریدمت رفت!',
    speedMultiplier: 1.14,
    portraitUrl: '/src/assets/images/portrait_zoleikha_1798519486962.jpg',
    accentHex: '#f472b6',
    malletWoodHex: '#be185d',
  },
];

export function getHeroPreset(style: HeroStyle): HeroPreset {
  return HERO_PRESETS.find((h) => h.style === style) ?? HERO_PRESETS[0];
}

export const ARENA_RADIUS = 72;
export const WIN_SUDO_GOAL = 1200;
export const MATCH_DURATION_SEC = 210; // 3.5 minutes on bigger map
export const SUDO_PER_LEVEL = 100;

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
  sudo: number; // carried/earned Sudo contributing to team & level
  totalSudoEarned: number;
  kills: number;
  npcKills: number;
  alive: boolean;
  respawnTimer: number;
  swingTimer: number; // >0 while swinging
  swingCombo: number; // 0, 1, 2
  swingCooldown: number;
  smashTimer: number; // >0 while spinning
  smashCooldown: number;
  dashTimer: number;
  dashCooldown: number;
  hookCooldown: number;
  stunTimer: number;
  hitFlashTimer: number;
  invulnTimer: number;
  rallyTimer: number;
}

export interface HookState {
  id: string;
  ownerId: string;
  team: TeamId;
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

export interface TrapState {
  id: string;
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
  windupTimer: number; // >0 telegraphed attack windup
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
  | 'yeti_slam';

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
  heroStyle?: HeroStyle;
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
  players: LobbyPlayer[];
  hostId: string;
}

// WebSocket protocol
export type ClientMessage =
  | { type: 'create_room'; name: string; style: HeroStyle; realm: RealmId }
  | { type: 'join_room'; code: string; name: string; style: HeroStyle }
  | { type: 'switch_team'; team: TeamId }
  | { type: 'change_style'; style: HeroStyle }
  | { type: 'change_realm'; realm: RealmId }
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
