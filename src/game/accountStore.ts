import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
  signInWithGoogle,
  signOutAccount,
} from '../firebase.ts';
import {
  ARMOR_PRESETS,
  DEFAULT_CUSTOM_HERO,
  DEFAULT_GAME_SETTINGS,
  DEFAULT_UPGRADES,
  HERO_PRESETS,
  HOOK_UPGRADES,
  MYSTIC_POWERS,
  PET_MAX_LEVEL,
  PET_PRESETS,
  SHOP_SKINS,
  SPECIAL_WEAPONS,
  type ArmorId,
  type CustomHeroConfig,
  type GameSettings,
  type HeroStyle,
  type HeroUpgradeLevels,
  type HookUpgradeId,
  type MysticPowerId,
  type PetId,
  type PetLevelsMap,
  type SkinId,
  type SpecialWeaponId,
} from '../shared/types.ts';

export interface PlayerCareerStats {
  matches: number;
  wins: number;
  kills: number;
}

export interface PlayerAccountData {
  username: string;
  bankSudo: number;
  unlockedHeroes: HeroStyle[];
  unlockedSkins: SkinId[];
  equippedSkin: SkinId | 'none';
  unlockedWeapons: SpecialWeaponId[];
  equippedWeapon: SpecialWeaponId | 'none';
  unlockedHooks: Array<Exclude<HookUpgradeId, 'standard'>>;
  equippedHook: HookUpgradeId;
  unlockedArmors: ArmorId[];
  equippedArmor: ArmorId | 'none';
  unlockedPets: PetId[];
  equippedPet: PetId | 'none';
  petLevels: PetLevelsMap;
  upgrades: HeroUpgradeLevels;
  customHero: CustomHeroConfig;
  settings: GameSettings;
  tutorialDismissed: boolean;
  stats: PlayerCareerStats;
}

const LOCAL_STORAGE_KEY = 'chogan_yakhi_account_v3';

export function createDefaultAccount(username = 'پهلوان جهنمی'): PlayerAccountData {
  return {
    username: sanitizeUsername(username),
    bankSudo: 60, // Balanced starter Sudo bonus (1/10th scale)
    unlockedHeroes: [],
    unlockedSkins: [],
    equippedSkin: 'none',
    unlockedWeapons: [],
    equippedWeapon: 'none',
    unlockedHooks: [],
    equippedHook: 'standard',
    unlockedArmors: [],
    equippedArmor: 'none',
    unlockedPets: [],
    equippedPet: 'none',
    petLevels: {},
    upgrades: { ...DEFAULT_UPGRADES },
    customHero: { ...DEFAULT_CUSTOM_HERO },
    settings: { ...DEFAULT_GAME_SETTINGS },
    tutorialDismissed: false,
    stats: { matches: 0, wins: 0, kills: 0 },
  };
}

function sanitizeUsername(name: string): string {
  const trimmed = (name || '').trim().slice(0, 24);
  return trimmed.length > 0 ? trimmed : 'پهلوان یخی';
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeAccountData(raw: Partial<PlayerAccountData> | null | undefined): PlayerAccountData {
  const base = createDefaultAccount();
  if (!raw || typeof raw !== 'object') return base;

  const validHeroIds = new Set<string>(HERO_PRESETS.filter((h) => (h.price ?? 0) > 0).map((h) => h.style));
  const validSkinIds = new Set<string>(SHOP_SKINS.map((s) => s.id));
  const validWeaponIds = new Set<string>(SPECIAL_WEAPONS.map((w) => w.id));
  const validHookIds = new Set<string>(HOOK_UPGRADES.map((h) => h.id));
  const validArmorIds = new Set<string>(ARMOR_PRESETS.map((a) => a.id));
  const validPetIds = new Set<string>(PET_PRESETS.map((p) => p.id));
  const validMysticIds = new Set<string>(MYSTIC_POWERS.map((m) => m.id));

  const unlockedHeroes = Array.isArray(raw.unlockedHeroes)
    ? Array.from(new Set(raw.unlockedHeroes.filter((id): id is HeroStyle => validHeroIds.has(id)))).slice(0, 32)
    : [];

  const unlockedSkins = Array.isArray(raw.unlockedSkins)
    ? Array.from(new Set(raw.unlockedSkins.filter((id): id is SkinId => validSkinIds.has(id)))).slice(0, 16)
    : [];
  const equippedSkin: SkinId | 'none' =
    typeof raw.equippedSkin === 'string' &&
    raw.equippedSkin !== 'none' &&
    unlockedSkins.includes(raw.equippedSkin as SkinId)
      ? (raw.equippedSkin as SkinId)
      : 'none';

  const unlockedWeapons = Array.isArray(raw.unlockedWeapons)
    ? Array.from(
        new Set(raw.unlockedWeapons.filter((id): id is SpecialWeaponId => validWeaponIds.has(id)))
      ).slice(0, 32)
    : [];
  const equippedWeapon: SpecialWeaponId | 'none' =
    typeof raw.equippedWeapon === 'string' &&
    raw.equippedWeapon !== 'none' &&
    unlockedWeapons.includes(raw.equippedWeapon as SpecialWeaponId)
      ? (raw.equippedWeapon as SpecialWeaponId)
      : 'none';

  const unlockedHooks = Array.isArray(raw.unlockedHooks)
    ? Array.from(
        new Set(
          raw.unlockedHooks.filter(
            (id): id is Exclude<HookUpgradeId, 'standard'> => validHookIds.has(id)
          )
        )
      ).slice(0, 12)
    : [];
  const equippedHook: HookUpgradeId =
    typeof raw.equippedHook === 'string' &&
    raw.equippedHook !== 'standard' &&
    unlockedHooks.includes(raw.equippedHook as Exclude<HookUpgradeId, 'standard'>)
      ? (raw.equippedHook as HookUpgradeId)
      : 'standard';

  const unlockedArmors = Array.isArray(raw.unlockedArmors)
    ? Array.from(new Set(raw.unlockedArmors.filter((id): id is ArmorId => validArmorIds.has(id)))).slice(0, 14)
    : [];
  const equippedArmor: ArmorId | 'none' =
    typeof raw.equippedArmor === 'string' &&
    raw.equippedArmor !== 'none' &&
    unlockedArmors.includes(raw.equippedArmor as ArmorId)
      ? (raw.equippedArmor as ArmorId)
      : 'none';

  const unlockedPets = Array.isArray(raw.unlockedPets)
    ? Array.from(new Set(raw.unlockedPets.filter((id): id is PetId => validPetIds.has(id)))).slice(0, 14)
    : [];
  const equippedPet: PetId | 'none' =
    typeof raw.equippedPet === 'string' &&
    raw.equippedPet !== 'none' &&
    unlockedPets.includes(raw.equippedPet as PetId)
      ? (raw.equippedPet as PetId)
      : 'none';

  const petLevels: PetLevelsMap = {};
  const rawPetLevels = raw.petLevels && typeof raw.petLevels === 'object' ? raw.petLevels : {};
  for (const pid of unlockedPets) {
    petLevels[pid] = clampInt((rawPetLevels as Record<string, unknown>)[pid], 1, PET_MAX_LEVEL, 1);
  }

  const up = raw.upgrades ?? base.upgrades;
  const upgrades: HeroUpgradeLevels = {
    hp: clampInt(up.hp, 0, 10, 0),
    stamina: clampInt(up.stamina, 0, 10, 0),
    attack: clampInt(up.attack, 0, 10, 0),
    speed: clampInt(up.speed, 0, 10, 0),
    cooldown: clampInt(up.cooldown, 0, 10, 0),
  };

  const ch = raw.customHero ?? base.customHero;
  const customMystic: MysticPowerId =
    typeof ch.mysticPower === 'string' && validMysticIds.has(ch.mysticPower)
      ? (ch.mysticPower as MysticPowerId)
      : DEFAULT_CUSTOM_HERO.mysticPower;
  const customHook: HookUpgradeId =
    typeof ch.hookUpgrade === 'string' &&
    (ch.hookUpgrade === 'standard' || validHookIds.has(ch.hookUpgrade))
      ? (ch.hookUpgrade as HookUpgradeId)
      : DEFAULT_CUSTOM_HERO.hookUpgrade;

  const customHero: CustomHeroConfig = {
    name: sanitizeUsername(ch.name || DEFAULT_CUSTOM_HERO.name),
    skinHex: typeof ch.skinHex === 'string' ? ch.skinHex.slice(0, 12) : DEFAULT_CUSTOM_HERO.skinHex,
    primaryHex:
      typeof ch.primaryHex === 'string' ? ch.primaryHex.slice(0, 12) : DEFAULT_CUSTOM_HERO.primaryHex,
    accentHex:
      typeof ch.accentHex === 'string' ? ch.accentHex.slice(0, 12) : DEFAULT_CUSTOM_HERO.accentHex,
    headgear: ch.headgear || DEFAULT_CUSTOM_HERO.headgear,
    facialHair: ch.facialHair || DEFAULT_CUSTOM_HERO.facialHair,
    capeHex: typeof ch.capeHex === 'string' ? ch.capeHex.slice(0, 12) : DEFAULT_CUSTOM_HERO.capeHex,
    weapon: ch.weapon || DEFAULT_CUSTOM_HERO.weapon,
    specialStyle: ch.specialStyle || DEFAULT_CUSTOM_HERO.specialStyle,
    mysticPower: customMystic,
    hookUpgrade: customHook,
  };

  const st = raw.settings ?? base.settings;
  const settings: GameSettings = {
    quality: st.quality === 'high' || st.quality === 'medium' || st.quality === 'fast' ? st.quality : 'high',
    bloom: typeof st.bloom === 'boolean' ? st.bloom : DEFAULT_GAME_SETTINGS.bloom,
    cameraZoom: clampNum(st.cameraZoom, 20, 34, DEFAULT_GAME_SETTINGS.cameraZoom),
    musicVolume: clampNum(st.musicVolume, 0, 1, DEFAULT_GAME_SETTINGS.musicVolume),
    sfxVolume: clampNum(st.sfxVolume, 0, 1, DEFAULT_GAME_SETTINGS.sfxVolume),
    trackIndex: clampInt(st.trackIndex, 0, 7, DEFAULT_GAME_SETTINGS.trackIndex),
    vibration: typeof st.vibration === 'boolean' ? st.vibration : DEFAULT_GAME_SETTINGS.vibration,
    showMinimap: typeof st.showMinimap === 'boolean' ? st.showMinimap : DEFAULT_GAME_SETTINGS.showMinimap,
    showIndicators:
      typeof st.showIndicators === 'boolean' ? st.showIndicators : DEFAULT_GAME_SETTINGS.showIndicators,
  };

  const statsRaw = raw.stats ?? base.stats;
  const stats: PlayerCareerStats = {
    matches: clampInt(statsRaw.matches, 0, 1000000, 0),
    wins: clampInt(statsRaw.wins, 0, 1000000, 0),
    kills: clampInt(statsRaw.kills, 0, 10000000, 0),
  };

  return {
    username: sanitizeUsername(raw.username || base.username),
    bankSudo: clampInt(raw.bankSudo, 0, 10000000, base.bankSudo),
    unlockedHeroes,
    unlockedSkins,
    equippedSkin,
    unlockedWeapons,
    equippedWeapon,
    unlockedHooks,
    equippedHook,
    unlockedArmors,
    equippedArmor,
    unlockedPets,
    equippedPet,
    petLevels,
    upgrades,
    customHero,
    settings,
    tutorialDismissed: Boolean(raw.tutorialDismissed),
    stats,
  };
}

export function loadLocalAccount(): PlayerAccountData {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      return sanitizeAccountData(JSON.parse(raw) as Partial<PlayerAccountData>);
    }
  } catch {
    // ignore storage errors
  }
  return createDefaultAccount();
}

export function saveLocalAccount(data: PlayerAccountData): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function mergeAccounts(localAcc: PlayerAccountData, cloudAcc: PlayerAccountData): PlayerAccountData {
  const unlockedHeroes = Array.from(
    new Set([...(cloudAcc.unlockedHeroes ?? []), ...(localAcc.unlockedHeroes ?? [])])
  ).slice(0, 32);
  const unlockedSkins = Array.from(
    new Set([...cloudAcc.unlockedSkins, ...localAcc.unlockedSkins])
  ).slice(0, 16);
  const unlockedWeapons = Array.from(
    new Set([...cloudAcc.unlockedWeapons, ...localAcc.unlockedWeapons])
  ).slice(0, 32);
  const unlockedHooks = Array.from(
    new Set([...cloudAcc.unlockedHooks, ...localAcc.unlockedHooks])
  ).slice(0, 12);
  const unlockedArmors = Array.from(
    new Set([...cloudAcc.unlockedArmors, ...localAcc.unlockedArmors])
  ).slice(0, 14);
  const unlockedPets = Array.from(
    new Set([...cloudAcc.unlockedPets, ...localAcc.unlockedPets])
  ).slice(0, 14);
  const petLevels: PetLevelsMap = {};
  for (const pid of unlockedPets) {
    petLevels[pid] = Math.max(cloudAcc.petLevels[pid] ?? 1, localAcc.petLevels[pid] ?? 1);
  }

  return sanitizeAccountData({
    username: cloudAcc.username || localAcc.username,
    bankSudo: Math.max(cloudAcc.bankSudo, localAcc.bankSudo),
    unlockedHeroes,
    unlockedSkins,
    equippedSkin:
      cloudAcc.equippedSkin !== 'none' ? cloudAcc.equippedSkin : localAcc.equippedSkin,
    unlockedWeapons,
    equippedWeapon:
      cloudAcc.equippedWeapon !== 'none' ? cloudAcc.equippedWeapon : localAcc.equippedWeapon,
    unlockedHooks,
    equippedHook:
      cloudAcc.equippedHook !== 'standard' ? cloudAcc.equippedHook : localAcc.equippedHook,
    unlockedArmors,
    equippedArmor:
      cloudAcc.equippedArmor !== 'none' ? cloudAcc.equippedArmor : localAcc.equippedArmor,
    unlockedPets,
    equippedPet:
      cloudAcc.equippedPet !== 'none' ? cloudAcc.equippedPet : localAcc.equippedPet,
    petLevels,
    upgrades: {
      hp: Math.max(cloudAcc.upgrades.hp, localAcc.upgrades.hp),
      stamina: Math.max(cloudAcc.upgrades.stamina, localAcc.upgrades.stamina),
      attack: Math.max(cloudAcc.upgrades.attack, localAcc.upgrades.attack),
      speed: Math.max(cloudAcc.upgrades.speed, localAcc.upgrades.speed),
      cooldown: Math.max(cloudAcc.upgrades.cooldown, localAcc.upgrades.cooldown),
    },
    customHero: cloudAcc.customHero,
    settings: localAcc.settings,
    tutorialDismissed: cloudAcc.tutorialDismissed || localAcc.tutorialDismissed,
    stats: {
      matches: Math.max(cloudAcc.stats.matches, localAcc.stats.matches),
      wins: Math.max(cloudAcc.stats.wins, localAcc.stats.wins),
      kills: Math.max(cloudAcc.stats.kills, localAcc.stats.kills),
    },
  });
}

let cloudDocExists = false;
let pendingSyncTimer: number | null = null;

export async function loadOrInitCloudAccount(
  user: User,
  localAcc: PlayerAccountData
): Promise<PlayerAccountData> {
  const path = `players/${user.uid}`;
  const ref = doc(db, 'players', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      cloudDocExists = true;
      const cloudData = sanitizeAccountData(snap.data() as Partial<PlayerAccountData>);
      const merged = mergeAccounts(localAcc, cloudData);
      saveLocalAccount(merged);
      return merged;
    } else {
      cloudDocExists = false;
      const initial = sanitizeAccountData({
        ...localAcc,
        username: localAcc.username || user.displayName || 'پهلوان یخی',
      });
      await setDoc(ref, {
        ownerId: user.uid,
        ...initial,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cloudDocExists = true;
      saveLocalAccount(initial);
      return initial;
    }
  } catch (err) {
    if (isFirestoreOfflineError(err)) {
      console.warn('Firestore offline during account load; using local save.');
      return localAcc;
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function scheduleCloudAccountSave(user: User | null, data: PlayerAccountData): void {
  saveLocalAccount(data);
  if (!user || !user.emailVerified) return;

  if (pendingSyncTimer !== null) {
    window.clearTimeout(pendingSyncTimer);
  }
  pendingSyncTimer = window.setTimeout(() => {
    pendingSyncTimer = null;
    void writeCloudAccountNow(user, data);
  }, 1500);
}

export async function writeCloudAccountNow(
  user: User,
  data: PlayerAccountData
): Promise<void> {
  if (!user.emailVerified) return;
  const clean = sanitizeAccountData(data);
  const path = `players/${user.uid}`;
  const ref = doc(db, 'players', user.uid);
  try {
    if (cloudDocExists) {
      await updateDoc(ref, {
        username: clean.username,
        bankSudo: clean.bankSudo,
        unlockedHeroes: clean.unlockedHeroes,
        unlockedSkins: clean.unlockedSkins,
        equippedSkin: clean.equippedSkin,
        unlockedWeapons: clean.unlockedWeapons,
        equippedWeapon: clean.equippedWeapon,
        unlockedHooks: clean.unlockedHooks,
        equippedHook: clean.equippedHook,
        unlockedArmors: clean.unlockedArmors,
        equippedArmor: clean.equippedArmor,
        unlockedPets: clean.unlockedPets,
        equippedPet: clean.equippedPet,
        petLevels: clean.petLevels,
        upgrades: clean.upgrades,
        customHero: clean.customHero,
        settings: clean.settings,
        tutorialDismissed: clean.tutorialDismissed,
        stats: clean.stats,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cloudDocExists = true;
    }
  } catch (err) {
    if (isFirestoreOfflineError(err)) {
      console.warn('Firestore offline during sync; saved locally.');
      return;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export { signInWithGoogle, signOutAccount };
