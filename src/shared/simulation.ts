import {
  ARENA_RADIUS,
  BASE_PLAYER_ATTACK,
  BASE_PLAYER_HP,
  COMIC_HIT_WORDS,
  COMIC_SMASH_WORDS,
  HERO_PRESETS,
  KILLS_PER_PLAYER_TO_WIN,
  MATCH_DURATION_SEC,
  MAX_PLAYERS_PER_TEAM,
  SUDO_PER_LEVEL,
  TARGET_FLAG_CAPTURES,
  TEAM_META,
  WIN_SUDO_GOAL,
  getArmorPreset,
  getAttackForLevel,
  getHeroPreset,
  getHookUpgradePreset,
  getLevelAttackGain,
  getLevelHpGain,
  getMysticPowerPreset,
  getPetDamage,
  getPetPreset,
  getSpecialWeaponPreset,
  getTotalLevelHp,
} from './types.ts';
import type {
  AirRaidWaveState,
  AnimalKind,
  AnimalState,
  BombardmentStrikeState,
  BoostPadState,
  Difficulty,
  FighterInput,
  FighterState,
  GameEvent,
  HeroStyle,
  HookState,
  HookUpgradeId,
  LobbyPlayer,
  MatchRuleMode,
  MatchSnapshot,
  NpcKind,
  NpcState,
  PetState,
  PlayerLoadout,
  ProjectileState,
  RealmId,
  ResourceKind,
  ResourceNodeState,
  RocketBallState,
  SafeZoneState,
  SudoDropState,
  TeamFlagState,
  TeamId,
  TrapState,
  TurretState,
  WeatherKind,
  WeatherState,
} from './types.ts';

const ALL_HERO_STYLES: HeroStyle[] = [
  'viking',
  'crown',
  'beanie',
  'ushanka',
  'commander',
  'butcher',
  'zoleikha',
  'rostam',
  'shahin',
  'gholam',
  'parisa',
  'pir_jadoo',
  'cyrus',
  'bahram',
  'soghra',
  'simorgh',
  'zahhak',
  'arash',
];

const BASE_HP = BASE_PLAYER_HP;
const BASE_STAMINA = 110;
const BASE_ATTACK = BASE_PLAYER_ATTACK;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function distSq(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function angleDiff(a: number, b: number): number {
  return normalizeAngle(a - b);
}

export class GameSimulation {
  public tick = 0;
  public realm: RealmId = 'glacier';
  public ruleMode: MatchRuleMode = 'classic';
  public timeRemaining = MATCH_DURATION_SEC;
  public teamSudo: Record<TeamId, number> = { blue: 0, red: 0 };
  public teamKills: Record<TeamId, number> = { blue: 0, red: 0 };
  public teamGoals: Record<TeamId, number> = { blue: 0, red: 0 };
  public teamFlagCaptures: Record<TeamId, number> = { blue: 0, red: 0 };
  public teamFlags: Record<TeamId, TeamFlagState> | null = null;
  public killGoal = 20;
  public weather: WeatherState = {
    kind: 'clear',
    timeLeft: 18,
    duration: 18,
    intensity: 0,
    windDirX: 1,
    windDirZ: 0.3,
  };
  public centerControlTeam: TeamId | null = null;
  public winner: TeamId | 'draw' | null = null;
  public fighters: FighterState[] = [];
  public pets: PetState[] = [];
  public npcs: NpcState[] = [];
  public resources: ResourceNodeState[] = [];
  public drops: SudoDropState[] = [];
  public hooks: HookState[] = [];
  public animals: AnimalState[] = [];
  public traps: TrapState[] = [];
  public safeZones: SafeZoneState[] = [];
  public projectiles: ProjectileState[] = [];
  public turret: TurretState | null = null;
  public strikes: BombardmentStrikeState[] = [];
  public airRaidWave: AirRaidWaveState | null = null;
  public rocketBall: RocketBallState | null = null;
  public boostPads: BoostPadState[] = [];
  private supersonicDemoCooldown = new Map<string, number>();

  private pendingEvents: GameEvent[] = [];
  private nextEventId = 1;
  private nextDropId = 1;
  private nextHookId = 1;
  private nextProjId = 1;
  private nextTurretId = 1;
  private nextStrikeId = 1;
  private airRaidWaveTriggered: [boolean, boolean] = [false, false];
  private jetBombQueue: Array<{
    fireAtProgress: number;
    x: number;
    z: number;
    waveNumber: 1 | 2;
  }> = [];
  private mortarQueue: Array<{
    delayBeforeLaunch: number;
    x: number;
    z: number;
    waveNumber: 1 | 2;
  }> = [];
  private jetStartX = -96;
  private jetStartZ = -24;
  private jetEndX = 96;
  private jetEndZ = 24;
  private inputs = new Map<string, FighterInput>();
  private bleedState = new Map<string, { ownerId: string; accum: number }>();
  private burnState = new Map<string, { ownerId: string; accum: number }>();
  private upgradeAttackBonus = new Map<string, number>();
  private upgradeHpBonus = new Map<string, number>();
  private botActionPause = new Map<string, number>();
  private hazardTickAccum = new Map<string, number>();
  private weatherTickAccum = new Map<string, number>();
  private skeletonWander = new Map<string, { angle: number; timer: number }>();
  private dashPrime = new Map<string, { timer: number; targetId: string | null }>();
  private projHitTargets = new Map<string, Set<string>>();
  private petCooldowns = new Map<string, number>();
  private difficulty: Difficulty = 'normal';
  private centerTickAccum = 0;
  private rallyPoints: Record<TeamId, { x: number; z: number; timer: number }> = {
    blue: { x: 0, z: 0, timer: 0 },
    red: { x: 0, z: 0, timer: 0 },
  };
  private rngSeed = 1337;

  constructor(difficulty: Difficulty = 'normal') {
    this.difficulty = difficulty;
  }

  private rand(): number {
    this.rngSeed = (this.rngSeed * 1664525 + 1013904223) >>> 0;
    return this.rngSeed / 4294967296;
  }

  private emitEvent(ev: Omit<GameEvent, 'id'>): void {
    this.pendingEvents.push({ ...ev, id: this.nextEventId++ });
  }

  public initOffline(
    playerName: string,
    playerStyle: HeroStyle,
    difficulty: Difficulty = 'normal',
    realm: RealmId = 'glacier',
    loadout?: PlayerLoadout,
    teamSize = 4,
    ruleMode: MatchRuleMode = 'classic'
  ): string {
    this.difficulty = difficulty;
    const preset = getHeroPreset(playerStyle, loadout?.customHero);
    const human: LobbyPlayer = {
      id: 'local_player',
      name: playerName.trim() || preset.titleFa,
      team: 'blue',
      style: playerStyle,
      isHost: true,
    };
    this.initMatch([human], realm, teamSize, ruleMode);
    if (loadout) {
      this.applyFighterLoadout(human.id, playerStyle, human.name, loadout, true);
    }
    return human.id;
  }

  public initMatch(
    humanPlayers: LobbyPlayer[],
    realm: RealmId = 'glacier',
    teamSize = 4,
    ruleMode: MatchRuleMode = 'classic'
  ): void {
    this.tick = 0;
    this.realm = realm;
    this.ruleMode = ruleMode;
    this.timeRemaining = ruleMode === 'capture_flag' ? 360 : MATCH_DURATION_SEC;
    this.teamSudo = { blue: 0, red: 0 };
    this.teamKills = { blue: 0, red: 0 };
    this.teamGoals = { blue: 0, red: 0 };
    this.teamFlagCaptures = { blue: 0, red: 0 };
    this.teamFlags =
      ruleMode === 'capture_flag'
        ? {
            blue: {
              team: 'blue',
              homeX: -45,
              homeZ: 0,
              x: -45,
              z: 0,
              status: 'home',
              carrierId: null,
              dropTimer: 0,
            },
            red: {
              team: 'red',
              homeX: 45,
              homeZ: 0,
              x: 45,
              z: 0,
              status: 'home',
              carrierId: null,
              dropTimer: 0,
            },
          }
        : null;
    this.centerControlTeam = null;
    this.winner = null;
    this.fighters = [];
    this.pets = [];
    this.npcs = [];
    this.resources = [];
    this.drops = [];
    this.hooks = [];
    this.animals = [];
    this.traps = [];
    this.strikes = [];
    this.airRaidWave = null;
    this.airRaidWaveTriggered = [false, false];
    this.jetBombQueue = [];
    this.mortarQueue = [];
    this.rocketBall =
      ruleMode === 'gol_koochik'
        ? {
            x: 0,
            y: 2.2,
            z: 0,
            vx: 0,
            vy: 0,
            vz: 0,
            radius: 1.55,
            spinX: 0,
            spinZ: 0,
            lastTouchTeam: null,
            lastTouchId: null,
            lastTouchName: null,
            respawnTimer: 0,
          }
        : null;
    this.boostPads =
      ruleMode === 'gol_koochik'
        ? [
            { id: 'boost_nw', x: -25, z: -25, active: true, respawnTimer: 0 },
            { id: 'boost_ne', x: 25, z: -25, active: true, respawnTimer: 0 },
            { id: 'boost_sw', x: -25, z: 25, active: true, respawnTimer: 0 },
            { id: 'boost_se', x: 25, z: 25, active: true, respawnTimer: 0 },
            { id: 'boost_n', x: 0, z: -34, active: true, respawnTimer: 0 },
            { id: 'boost_s', x: 0, z: 34, active: true, respawnTimer: 0 },
          ]
        : [];
    this.supersonicDemoCooldown.clear();
    this.safeZones = [
      { id: 'safe_n', x: 0, z: -30, radius: 9.5 },
      { id: 'safe_s', x: 0, z: 30, radius: 9.5 },
      { id: 'safe_w', x: -30, z: 0, radius: 9.5 },
      { id: 'safe_e', x: 30, z: 0, radius: 9.5 },
    ];
    this.projectiles = [];
    this.turret = null;
    this.pendingEvents = [];
    this.inputs.clear();
    this.bleedState.clear();
    this.burnState.clear();
    this.upgradeAttackBonus.clear();
    this.upgradeHpBonus.clear();
    this.botActionPause.clear();
    this.hazardTickAccum.clear();
    this.weatherTickAccum.clear();
    this.skeletonWander.clear();
    this.dashPrime.clear();
    this.projHitTargets.clear();
    this.petCooldowns.clear();
    this.centerTickAccum = 0;
    this.rngSeed = (Date.now() & 0xfffffff) || 4242;

    const initClearDur = realm === 'world_war' ? 10 : 12 + Math.floor(this.rand() * 7);
    this.weather = {
      kind: 'clear',
      timeLeft: initClearDur,
      duration: initClearDur,
      intensity: 0,
      windDirX: 0.85,
      windDirZ: 0.52,
    };

    const safeTeamSize = Math.max(
      1,
      Math.min(MAX_PLAYERS_PER_TEAM, Math.floor(teamSize || 4))
    );
    this.killGoal = safeTeamSize * KILLS_PER_PLAYER_TO_WIN;
    const bluePlayers = humanPlayers.filter((p) => p.team === 'blue').slice(0, safeTeamSize);
    const redPlayers = humanPlayers.filter((p) => p.team === 'red').slice(0, safeTeamSize);

    // Ensure human heroes are guaranteed and fill bot slots with diverse mixes (supports up to 5v5!)
    const usedStyles = new Set<HeroStyle>(humanPlayers.map((p) => p.style));
    const availableBotPresets = HERO_PRESETS.filter(
      (h) => h.style !== 'custom' && !usedStyles.has(h.style)
    );
    for (let i = availableBotPresets.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      const tmp = availableBotPresets[i];
      availableBotPresets[i] = availableBotPresets[j];
      availableBotPresets[j] = tmp;
    }
    const styleUsageCount = new Map<string, number>();
    for (const hp of humanPlayers) {
      styleUsageCount.set(hp.style, (styleUsageCount.get(hp.style) ?? 0) + 1);
    }
    let fallbackIdx = 0;
    const pickBotPreset = () => {
      const next = availableBotPresets.shift();
      const preset =
        next ?? getHeroPreset(ALL_HERO_STYLES[fallbackIdx++ % ALL_HERO_STYLES.length]);
      const count = (styleUsageCount.get(preset.style) ?? 0) + 1;
      styleUsageCount.set(preset.style, count);
      const botName = count > 1 ? `${preset.titleFa} ${count}` : preset.titleFa;
      return { preset, botName };
    };

    const getSpawnOffset = (slot: number, total: number, isBlue: boolean) => {
      const spreadZ = total <= 2 ? 4.2 : 3.6;
      const spawnZ = (slot - (total - 1) / 2) * spreadZ;
      const staggerX = (slot % 2 === 0 ? 1 : -1) * (total > 2 ? 2.4 : 2.0);
      const baseX = isBlue ? TEAM_META.blue.baseX : TEAM_META.red.baseX;
      return {
        x: baseX + (isBlue ? staggerX : -staggerX),
        z: spawnZ,
      };
    };

    // Build up to 5 blue fighters (humans + AI fill)
    for (let slot = 0; slot < safeTeamSize; slot++) {
      const hp = bluePlayers[slot];
      const { x: spawnX, z: spawnZ } = getSpawnOffset(slot, safeTeamSize, true);
      if (hp) {
        this.fighters.push(
          this.createFighter(hp.id, hp.name, 'blue', hp.style, false, spawnX, spawnZ, 0)
        );
      } else {
        const { preset, botName } = pickBotPreset();
        this.fighters.push(
          this.createFighter(
            `bot_blue_${slot}`,
            botName,
            'blue',
            preset.style,
            true,
            spawnX,
            spawnZ,
            0
          )
        );
      }
    }

    // Build up to 5 red fighters (humans + AI fill)
    for (let slot = 0; slot < safeTeamSize; slot++) {
      const hp = redPlayers[slot];
      const { x: spawnX, z: spawnZ } = getSpawnOffset(slot, safeTeamSize, false);
      if (hp) {
        this.fighters.push(
          this.createFighter(hp.id, hp.name, 'red', hp.style, false, spawnX, spawnZ, Math.PI)
        );
      } else {
        const { preset, botName } = pickBotPreset();
        this.fighters.push(
          this.createFighter(
            `bot_red_${slot}`,
            botName,
            'red',
            preset.style,
            true,
            spawnX,
            spawnZ,
            Math.PI
          )
        );
      }
    }

    this.spawnInitialNpcs();
    this.spawnInitialResources();
    this.spawnInitialAnimals();
    this.spawnInitialTraps();
    this.spawnRandomTurret(true);
  }

  private spawnRandomTurret(initial = false): void {
    // Pick a random open spot away from bases and center crystal
    let tx = 0;
    let tz = 18;
    for (let attempt = 0; attempt < 24; attempt++) {
      const ang = this.rand() * Math.PI * 2;
      const dist = initial ? 14 + this.rand() * 14 : 15 + this.rand() * 24;
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      const clearOfRes = this.resources.every(
        (r) => !r.alive || distSq(cx, cz, r.x, r.z) > (r.radius + 3.2) ** 2
      );
      if (clearOfRes) {
        tx = cx;
        tz = cz;
        break;
      }
    }
    this.turret = {
      id: `turret_${this.nextTurretId++}`,
      x: tx,
      z: tz,
      facing: this.rand() * Math.PI * 2,
      active: true,
      mountedById: null,
      remainingTime: 6.0,
      maxTime: 6.0,
      fireCooldown: 0,
      respawnTimer: 0,
    };
  }

  public switchFighterStyle(fighterId: string, newStyle: HeroStyle, newName?: string): boolean {
    const f = this.fighters.find((item) => item.id === fighterId);
    if (!f) return false;
    f.style = newStyle;
    f.mysticPower = getHeroPreset(newStyle, f.customHero).mysticPower;
    if (newName && newName.trim()) {
      f.name = newName.trim().slice(0, 24);
    }
    return true;
  }

  public applyFighterLoadout(
    fighterId: string,
    newStyle: HeroStyle,
    newName: string | undefined,
    loadout: PlayerLoadout,
    resetVitals = false
  ): boolean {
    const f = this.fighters.find((item) => item.id === fighterId);
    if (!f) return false;
    f.style = newStyle;
    if (newName && newName.trim()) {
      f.name = newName.trim().slice(0, 24);
    }
    f.skinId = loadout.skinId ?? 'none';
    f.specialWeaponId = loadout.specialWeaponId ?? 'none';
    f.armorId = loadout.armorId ?? 'none';
    f.petId = loadout.petId ?? 'none';
    f.petLevel = Math.max(1, Math.min(10, Math.round(loadout.petLevel ?? 1)));
    f.customHero = loadout.customHero ? { ...loadout.customHero } : undefined;
    f.mysticPower = getHeroPreset(newStyle, f.customHero).mysticPower;
    const customHook =
      newStyle === 'custom' && f.customHero?.hookUpgrade && f.customHero.hookUpgrade !== 'standard'
        ? f.customHero.hookUpgrade
        : undefined;
    f.hookUpgrade = customHook ?? loadout.hookUpgradeId ?? 'standard';
    const armorBonusHp = getArmorPreset(f.armorId)?.hpBonus ?? 0;
    if (loadout.upgrades) {
      const hpBonus = loadout.upgrades.hp * 75;
      const atkBonus = loadout.upgrades.attack * 14;
      this.upgradeHpBonus.set(f.id, hpBonus);
      this.upgradeAttackBonus.set(f.id, atkBonus);
      const levelFraction = f.level > 1 ? Math.min(1, (f.level - 1) / 2) : 0;
      const newMaxHp =
        getTotalLevelHp(f.level) + Math.round(hpBonus * levelFraction) + armorBonusHp;
      const newMaxStamina = BASE_STAMINA + (f.level - 1) * 12 + loadout.upgrades.stamina * 14;
      const newAttack = getAttackForLevel(f.level) + Math.round(atkBonus * levelFraction);
      const hpRatio = f.maxHp > 0 ? f.hp / f.maxHp : 1;
      f.maxHp = newMaxHp;
      f.hp = resetVitals ? newMaxHp : Math.min(newMaxHp, Math.max(1, Math.round(newMaxHp * hpRatio)));
      f.maxStamina = newMaxStamina;
      f.stamina = resetVitals ? newMaxStamina : Math.min(newMaxStamina, f.stamina);
      f.attackPower = newAttack;
      f.speedBonusMult = 1 + loadout.upgrades.speed * 0.03;
      f.cooldownBonusMult = Math.max(0.55, 1 - loadout.upgrades.cooldown * 0.04);
    } else if (armorBonusHp > 0) {
      const baseMax = getTotalLevelHp(f.level) + armorBonusHp;
      f.maxHp = baseMax;
      if (resetVitals) f.hp = baseMax;
    }
    this.syncFighterPet(f);
    return true;
  }

  private syncFighterPet(f: FighterState): void {
    const existingIdx = this.pets.findIndex((p) => p.ownerId === f.id);
    if (!f.petId || f.petId === 'none') {
      if (existingIdx >= 0) {
        this.pets.splice(existingIdx, 1);
      }
      this.petCooldowns.delete(f.id);
      return;
    }
    const sideAng = f.facing + Math.PI * 0.65;
    const px = f.x + Math.sin(sideAng) * 1.85;
    const pz = f.z + Math.cos(sideAng) * 1.85;
    const lv = Math.max(1, Math.min(10, Math.round(f.petLevel ?? 1)));
    if (existingIdx >= 0) {
      this.pets[existingIdx].petId = f.petId;
      this.pets[existingIdx].level = lv;
      this.pets[existingIdx].team = f.team;
    } else {
      this.pets.push({
        id: `pet_${f.id}`,
        ownerId: f.id,
        petId: f.petId,
        team: f.team,
        level: lv,
        x: px,
        z: pz,
        facing: f.facing,
        attackTimer: 0,
      });
      this.petCooldowns.set(f.id, 0.9);
    }
  }

  private getEnemyDurabilityMult(isBot: boolean, team: TeamId): number {
    // Make killing enemy bots 20% tougher for engaging battles!
    return isBot && team === 'red' ? 1.2 : 1.0;
  }

  private applyArmorDefense(
    target: FighterState,
    rawDmg: number,
    attacker?: FighterState
  ): number {
    let dmg = rawDmg;
    if (target.berserkTimer > 0) {
      dmg = Math.max(1, Math.round(dmg * 0.6));
    }
    const armor = getArmorPreset(target.armorId);
    if (armor) {
      dmg = Math.max(1, Math.round(dmg * (1 - armor.damageReduction)));
      if (
        armor.thornsPct > 0 &&
        attacker &&
        attacker.alive &&
        attacker.id !== target.id &&
        attacker.invulnTimer <= 0
      ) {
        const reflect = Math.max(1, Math.round(dmg * armor.thornsPct));
        attacker.hp = Math.max(1, attacker.hp - reflect);
      }
    }
    return dmg;
  }

  private createFighter(
    id: string,
    name: string,
    team: TeamId,
    style: HeroStyle,
    isBot: boolean,
    x: number,
    z: number,
    facing: number
  ): FighterState {
    const startHp = Math.round(BASE_HP * this.getEnemyDurabilityMult(isBot, team));
    return {
      id,
      name,
      team,
      style,
      isBot,
      x,
      z,
      vx: 0,
      vz: 0,
      facing,
      hp: startHp,
      maxHp: startHp,
      stamina: BASE_STAMINA,
      maxStamina: BASE_STAMINA,
      attackPower: BASE_ATTACK,
      level: 1,
      sudo: 0,
      totalSudoEarned: 0,
      kills: 0,
      npcKills: 0,
      alive: true,
      respawnTimer: 0,
      swingTimer: 0,
      swingCombo: 0,
      swingCooldown: 0,
      smashTimer: 0,
      smashCooldown: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashStrikeTimer: 0,
      hookCooldown: 0,
      mysticCooldown: 0,
      mysticActiveTimer: 0,
      invisTimer: 0,
      flyTimer: 0,
      crippledTimer: 0,
      hasteTimer: 0,
      berserkTimer: 0,
      bleedTimer: 0,
      burnTimer: 0,
      stunTimer: 0,
      hitFlashTimer: 0,
      invulnTimer: 0,
      rallyTimer: 0,
      skinId: 'none',
      specialWeaponId: 'none',
      hookUpgrade: 'standard',
      armorId: 'none',
      mysticPower: getHeroPreset(style).mysticPower,
      mountedTurretId: null,
      slowTimer: 0,
      hitCounter: 0,
      speedBonusMult: 1,
      cooldownBonusMult: 1,
      boost: 60,
      boosting: false,
      jumpY: 0,
      jumpVy: 0,
    };
  }

  private spawnInitialNpcs(): void {
    let spots: Array<{ kind: NpcKind; x: number; z: number }>;

    if (this.realm === 'volcano') {
      // Volcano Realm: Fire-shooting Demons & Infernal Demon Bosses!
      spots = [
        { kind: 'demon', x: -26, z: -24 },
        { kind: 'demon', x: -26, z: 24 },
        { kind: 'demon', x: 26, z: -24 },
        { kind: 'demon', x: 26, z: 24 },
        { kind: 'demon', x: -16, z: 40 },
        { kind: 'demon', x: 16, z: -40 },
        { kind: 'demon', x: -34, z: 12 },
        { kind: 'demon', x: 34, z: -12 },
        { kind: 'demon', x: 0, z: -32 },
        { kind: 'demon', x: 0, z: 32 },
      ];
    } else if (this.realm === 'crystal_forest') {
      // Natural Forest Realm: Fierce Lions & Giant Grizzly Bears!
      spots = [
        { kind: 'lion', x: -26, z: -24 },
        { kind: 'lion', x: 26, z: 24 },
        { kind: 'lion', x: -18, z: 40 },
        { kind: 'lion', x: 18, z: -40 },
        { kind: 'lion', x: -34, z: 10 },
        { kind: 'lion', x: 34, z: -10 },
        { kind: 'grizzly', x: -24, z: 24 },
        { kind: 'grizzly', x: 24, z: -24 },
        { kind: 'grizzly', x: 0, z: -33 },
        { kind: 'grizzly', x: 0, z: 33 },
      ];
    } else if (this.realm === 'candy_land') {
      // Candy Land: Festive Gingerbread Guardians patrolling the frosted plains!
      spots = [
        { kind: 'gingerbread', x: -26, z: -24 },
        { kind: 'gingerbread', x: 26, z: 24 },
        { kind: 'gingerbread', x: -24, z: 24 },
        { kind: 'gingerbread', x: 24, z: -24 },
        { kind: 'gingerbread', x: -16, z: 40 },
        { kind: 'gingerbread', x: 16, z: -40 },
        { kind: 'gingerbread', x: -36, z: 8 },
        { kind: 'gingerbread', x: 36, z: -8 },
        { kind: 'gingerbread', x: 0, z: -34 },
        { kind: 'gingerbread', x: 0, z: 34 },
      ];
    } else if (this.realm === 'graveyard') {
      // Graveyard: Wandering Skeletons roaming around the cursed tombs!
      spots = [
        { kind: 'skeleton', x: -24, z: -22 },
        { kind: 'skeleton', x: 24, z: 22 },
        { kind: 'skeleton', x: -24, z: 22 },
        { kind: 'skeleton', x: 24, z: -22 },
        { kind: 'skeleton', x: -14, z: -38 },
        { kind: 'skeleton', x: 14, z: 38 },
        { kind: 'skeleton', x: -36, z: -8 },
        { kind: 'skeleton', x: 36, z: 8 },
        { kind: 'skeleton', x: 0, z: -30 },
        { kind: 'skeleton', x: 0, z: 30 },
        { kind: 'skeleton', x: -10, z: 14 },
        { kind: 'skeleton', x: 10, z: -14 },
      ];
    } else if (this.realm === 'desert') {
      // Ancient Desert: Sandstone Golem Guardians!
      spots = [
        { kind: 'sand_golem', x: -26, z: -24 },
        { kind: 'sand_golem', x: 26, z: 24 },
        { kind: 'sand_golem', x: -26, z: 24 },
        { kind: 'sand_golem', x: 26, z: -24 },
        { kind: 'sand_golem', x: -18, z: 40 },
        { kind: 'sand_golem', x: 18, z: -40 },
        { kind: 'sand_golem', x: -36, z: 10 },
        { kind: 'sand_golem', x: 36, z: -10 },
        { kind: 'sand_golem', x: 0, z: -34 },
        { kind: 'sand_golem', x: 0, z: 34 },
      ];
    } else if (this.realm === 'storm_temple') {
      // Storm Temple: Armored Electric Storm Golem Guardians!
      spots = [
        { kind: 'storm_golem', x: -26, z: -24 },
        { kind: 'storm_golem', x: 26, z: 24 },
        { kind: 'storm_golem', x: -26, z: 24 },
        { kind: 'storm_golem', x: 26, z: -24 },
        { kind: 'storm_golem', x: -18, z: 40 },
        { kind: 'storm_golem', x: 18, z: -40 },
        { kind: 'storm_golem', x: -36, z: 10 },
        { kind: 'storm_golem', x: 36, z: -10 },
        { kind: 'storm_golem', x: 0, z: -34 },
        { kind: 'storm_golem', x: 0, z: 34 },
      ];
    } else if (this.realm === 'world_war') {
      // World War Frontline: Crowded squad of Armored Frontline Soldiers patrolling trenches!
      spots = [
        { kind: 'war_soldier', x: -26, z: -22 },
        { kind: 'war_soldier', x: 26, z: 22 },
        { kind: 'war_soldier', x: -26, z: 22 },
        { kind: 'war_soldier', x: 26, z: -22 },
        { kind: 'war_soldier', x: -18, z: 38 },
        { kind: 'war_soldier', x: 18, z: -38 },
        { kind: 'war_soldier', x: -36, z: 10 },
        { kind: 'war_soldier', x: 36, z: -10 },
        { kind: 'war_soldier', x: 0, z: -34 },
        { kind: 'war_soldier', x: 0, z: 34 },
        { kind: 'war_soldier', x: -14, z: -12 },
        { kind: 'war_soldier', x: 14, z: 12 },
        { kind: 'war_soldier', x: -14, z: 12 },
        { kind: 'war_soldier', x: 14, z: -12 },
        { kind: 'war_soldier', x: -42, z: -24 },
        { kind: 'war_soldier', x: 42, z: 24 },
      ];
    } else {
      // Winter Realms (Glacier & Citadel): Polar Bears, Bully Penguins, Snowmen & Yetis!
      spots = [
        { kind: 'polar_bear', x: -26, z: -24 },
        { kind: 'polar_bear', x: 26, z: 24 },
        { kind: 'polar_bear', x: -18, z: 40 },
        { kind: 'polar_bear', x: 18, z: -40 },
        { kind: 'penguin', x: -28, z: 24 },
        { kind: 'penguin', x: 28, z: -24 },
        { kind: 'snowman', x: -34, z: 12 },
        { kind: 'snowman', x: 34, z: -12 },
        { kind: 'yeti', x: 0, z: -34 },
        { kind: 'yeti', x: 0, z: 34 },
      ];
    }

    // Add 4 extra high-action flank guards on non-world_war realms so every battlefield feels lively & crowded!
    if (this.realm !== 'world_war') {
      const extraKind = spots[0].kind;
      const altKind = spots[Math.min(spots.length - 1, 6)].kind;
      spots.push(
        { kind: extraKind, x: -15, z: -14 },
        { kind: extraKind, x: 15, z: 14 },
        { kind: altKind, x: -42, z: -26 },
        { kind: altKind, x: 42, z: 26 }
      );
    }

    spots.forEach((spot, idx) => {
      const cfg = this.getNpcConfig(spot.kind);
      const toughHp = Math.round(cfg.maxHp * 1.2); // 20% tougher enemies
      this.npcs.push({
        id: `npc_${idx}`,
        kind: spot.kind,
        nameFa: cfg.nameFa,
        x: spot.x,
        z: spot.z,
        homeX: spot.x,
        homeZ: spot.z,
        vx: 0,
        vz: 0,
        facing: this.rand() * Math.PI * 2,
        hp: toughHp,
        maxHp: toughHp,
        attackPower: cfg.attackPower,
        sudoReward: cfg.sudoReward,
        radius: cfg.radius,
        alive: true,
        respawnTimer: 0,
        windupTimer: 0,
        attackCooldown: 0,
        hitFlashTimer: 0,
      });
    });
  }

  private getNpcConfig(kind: NpcKind): {
    nameFa: string;
    maxHp: number;
    attackPower: number;
    sudoReward: number;
    radius: number;
  } {
    switch (kind) {
      case 'penguin':
        return {
          nameFa: 'پنگوئن قلدر',
          maxHp: 175,
          attackPower: 18,
          sudoReward: 34,
          radius: 1.05,
        };
      case 'snowman':
        return {
          nameFa: 'آدم‌برفی عصبانی',
          maxHp: 310,
          attackPower: 26,
          sudoReward: 56,
          radius: 1.35,
        };
      case 'polar_bear':
        return {
          nameFa: 'خرس قطبی',
          maxHp: 390,
          attackPower: 32,
          sudoReward: 68,
          radius: 1.5,
        };
      case 'lion':
        return {
          nameFa: 'شیر جنگل',
          maxHp: 360,
          attackPower: 34,
          sudoReward: 66,
          radius: 1.4,
        };
      case 'grizzly':
        return {
          nameFa: 'خرس گریزلی',
          maxHp: 490,
          attackPower: 40,
          sudoReward: 88,
          radius: 1.65,
        };
      case 'demon':
        return {
          nameFa: 'شیطان آتشین',
          maxHp: 370,
          attackPower: 34,
          sudoReward: 74,
          radius: 1.35,
        };
      case 'skeleton':
        return {
          nameFa: 'اسکلت سرگردان',
          maxHp: 260,
          attackPower: 26,
          sudoReward: 54,
          radius: 1.15,
        };
      case 'gingerbread':
        return {
          nameFa: 'غول شیرینی',
          maxHp: 340,
          attackPower: 29,
          sudoReward: 64,
          radius: 1.38,
        };
      case 'sand_golem':
        return {
          nameFa: 'نگهبان شن',
          maxHp: 470,
          attackPower: 38,
          sudoReward: 86,
          radius: 1.62,
        };
      case 'storm_golem':
        return {
          nameFa: 'گولم آذرخش',
          maxHp: 485,
          attackPower: 39,
          sudoReward: 92,
          radius: 1.65,
        };
      case 'war_soldier':
        return {
          nameFa: 'سرباز خط مقدم',
          maxHp: 355,
          attackPower: 33,
          sudoReward: 78,
          radius: 1.28,
        };
      case 'yeti':
        return {
          nameFa: 'غارنشین یخی',
          maxHp: 640,
          attackPower: 46,
          sudoReward: 130,
          radius: 1.9,
        };
    }
  }

  private spawnInitialResources(): void {
    const layout: Array<{ kind: ResourceKind; x: number; z: number; scale?: number }> = [
      // Strategic Golden Sudo Crystals (center + 6 groves across the big arena)
      { kind: 'crystal', x: 0, z: 0, scale: 1.35 },
      { kind: 'crystal', x: -20, z: -16, scale: 1.05 },
      { kind: 'crystal', x: 20, z: -16, scale: 1.05 },
      { kind: 'crystal', x: -20, z: 16, scale: 1.05 },
      { kind: 'crystal', x: 20, z: 16, scale: 1.05 },
      { kind: 'crystal', x: 0, z: -50, scale: 1.15 },
      { kind: 'crystal', x: 0, z: 50, scale: 1.15 },

      // Iron Ore Rocks (سنگ آهن)
      { kind: 'iron', x: -35, z: -18 },
      { kind: 'iron', x: -35, z: 18 },
      { kind: 'iron', x: 35, z: -18 },
      { kind: 'iron', x: 35, z: 18 },
      { kind: 'iron', x: -10, z: -20 },
      { kind: 'iron', x: 10, z: -20 },
      { kind: 'iron', x: -10, z: 20 },
      { kind: 'iron', x: 10, z: 20 },
      { kind: 'iron', x: -26, z: -42 },
      { kind: 'iron', x: 26, z: -42 },
      { kind: 'iron', x: -26, z: 42 },
      { kind: 'iron', x: 26, z: 42 },
      { kind: 'iron', x: -56, z: -20 },
      { kind: 'iron', x: 56, z: 20 },

      // Snowy Voxel Pine Trees (درخت کاج برفی)
      { kind: 'tree', x: -55, z: -28 },
      { kind: 'tree', x: -55, z: 28 },
      { kind: 'tree', x: 55, z: -28 },
      { kind: 'tree', x: 55, z: 28 },
      { kind: 'tree', x: -40, z: -40 },
      { kind: 'tree', x: 40, z: -40 },
      { kind: 'tree', x: -40, z: 40 },
      { kind: 'tree', x: 40, z: 40 },
      { kind: 'tree', x: -30, z: 0 },
      { kind: 'tree', x: 30, z: 0 },
      { kind: 'tree', x: -15, z: -48 },
      { kind: 'tree', x: 15, z: -48 },
      { kind: 'tree', x: -15, z: 48 },
      { kind: 'tree', x: 15, z: 48 },
      { kind: 'tree', x: -44, z: -16 },
      { kind: 'tree', x: 44, z: 16 },
      { kind: 'tree', x: -12, z: -58 },
      { kind: 'tree', x: 12, z: 58 },
      { kind: 'tree', x: -58, z: 10 },
      { kind: 'tree', x: 58, z: -10 },
      { kind: 'tree', x: -34, z: -52 },
      { kind: 'tree', x: 34, z: 52 },
    ];

    layout.forEach((item, idx) => {
      const cfg =
        item.kind === 'crystal'
          ? { hp: 260, sudo: 44, radius: 1.35 }
          : item.kind === 'iron'
            ? { hp: 200, sudo: 26, radius: 1.3 }
            : { hp: 140, sudo: 16, radius: 1.2 };

      this.resources.push({
        id: `res_${idx}`,
        kind: item.kind,
        x: item.x,
        z: item.z,
        hp: cfg.hp,
        maxHp: cfg.hp,
        sudoReward: cfg.sudo,
        radius: cfg.radius,
        scale: item.scale ?? 0.9 + this.rand() * 0.25,
        rotation: this.rand() * Math.PI * 2,
        alive: true,
        respawnTimer: 0,
        hitWobble: 0,
      });
    });
  }

  private spawnInitialAnimals(): void {
    let spots: Array<{ kind: AnimalKind; x: number; z: number }>;

    if (this.realm === 'volcano') {
      // Volcanic Realm: playful Lava Imps darting around magma fissures!
      spots = [
        { kind: 'lava_imp', x: -24, z: -10 },
        { kind: 'lava_imp', x: 24, z: 10 },
        { kind: 'lava_imp', x: -8, z: 30 },
        { kind: 'lava_imp', x: 12, z: -28 },
        { kind: 'lava_imp', x: -42, z: -20 },
        { kind: 'lava_imp', x: 42, z: 20 },
        { kind: 'lava_imp', x: -38, z: 24 },
        { kind: 'lava_imp', x: 38, z: -24 },
        { kind: 'lava_imp', x: -16, z: -48 },
        { kind: 'lava_imp', x: 16, z: 48 },
      ];
    } else if (this.realm === 'crystal_forest') {
      // Natural Forest Realm: Roaming Lions, Grizzly Cubs, Deer & Forest Rabbits!
      spots = [
        { kind: 'lion', x: -20, z: -12 },
        { kind: 'lion', x: 22, z: 12 },
        { kind: 'grizzly', x: -12, z: 28 },
        { kind: 'grizzly', x: 14, z: -26 },
        { kind: 'deer', x: -44, z: -30 },
        { kind: 'deer', x: 44, z: 30 },
        { kind: 'deer', x: -34, z: 36 },
        { kind: 'deer', x: 34, z: -36 },
        { kind: 'rabbit', x: -40, z: -18 },
        { kind: 'rabbit', x: 40, z: 18 },
        { kind: 'rabbit', x: -8, z: -44 },
        { kind: 'rabbit', x: 8, z: 44 },
      ];
    } else if (this.realm === 'candy_land') {
      // Candy Land: Playful sweet-hopping bunnies & foxes
      spots = [
        { kind: 'rabbit', x: -24, z: -14 },
        { kind: 'rabbit', x: 24, z: 14 },
        { kind: 'rabbit', x: -12, z: 32 },
        { kind: 'rabbit', x: 12, z: -32 },
        { kind: 'fox', x: -38, z: -20 },
        { kind: 'fox', x: 38, z: 20 },
        { kind: 'deer', x: -42, z: 26 },
        { kind: 'deer', x: 42, z: -26 },
      ];
    } else if (this.realm === 'graveyard') {
      // Graveyard: Silent prowling foxes near outer tombstones
      spots = [
        { kind: 'fox', x: -34, z: -26 },
        { kind: 'fox', x: 34, z: 26 },
        { kind: 'fox', x: -38, z: 22 },
        { kind: 'fox', x: 38, z: -22 },
        { kind: 'rabbit', x: -16, z: -46 },
        { kind: 'rabbit', x: 16, z: 46 },
      ];
    } else if (this.realm === 'desert') {
      // Ancient Desert: Desert foxes, lions & darting hares
      spots = [
        { kind: 'fox', x: -26, z: -14 },
        { kind: 'fox', x: 26, z: 14 },
        { kind: 'fox', x: -14, z: 34 },
        { kind: 'fox', x: 14, z: -34 },
        { kind: 'lion', x: -40, z: -22 },
        { kind: 'lion', x: 40, z: 22 },
        { kind: 'rabbit', x: -36, z: 28 },
        { kind: 'rabbit', x: 36, z: -28 },
      ];
    } else if (this.realm === 'storm_temple') {
      // Storm Temple: Swift temple foxes & bounding mountain deer
      spots = [
        { kind: 'fox', x: -24, z: -18 },
        { kind: 'fox', x: 24, z: 18 },
        { kind: 'fox', x: -16, z: 36 },
        { kind: 'fox', x: 16, z: -36 },
        { kind: 'deer', x: -42, z: -26 },
        { kind: 'deer', x: 42, z: 26 },
        { kind: 'rabbit', x: -34, z: 24 },
        { kind: 'rabbit', x: 34, z: -24 },
      ];
    } else if (this.realm === 'world_war') {
      // World War Battlefield: Battlefield scout foxes & scurrying hares near trenches
      spots = [
        { kind: 'fox', x: -30, z: -22 },
        { kind: 'fox', x: 30, z: 22 },
        { kind: 'fox', x: -26, z: 26 },
        { kind: 'fox', x: 26, z: -26 },
        { kind: 'rabbit', x: -42, z: 12 },
        { kind: 'rabbit', x: 42, z: -12 },
      ];
    } else {
      // Winter Realms (Glacier & Citadel): Polar Bears, Arctic Foxes, Snow Rabbits & Reindeer!
      spots = [
        { kind: 'polar_bear', x: -22, z: -12 },
        { kind: 'polar_bear', x: 22, z: 12 },
        { kind: 'polar_bear', x: -14, z: 48 },
        { kind: 'polar_bear', x: 14, z: -48 },
        { kind: 'fox', x: -10, z: 28 },
        { kind: 'fox', x: 12, z: -28 },
        { kind: 'fox', x: -44, z: 16 },
        { kind: 'fox', x: 44, z: -16 },
        { kind: 'rabbit', x: -40, z: -22 },
        { kind: 'rabbit', x: 40, z: 22 },
        { kind: 'deer', x: -46, z: -34 },
        { kind: 'deer', x: 46, z: 34 },
      ];
    }

    spots.forEach((s, idx) => {
      this.animals.push({
        id: `ani_${idx}`,
        kind: s.kind,
        x: s.x,
        z: s.z,
        homeX: s.x,
        homeZ: s.z,
        vx: 0,
        vz: 0,
        facing: this.rand() * Math.PI * 2,
        scaredTimer: 0,
        wanderTimer: 1 + this.rand() * 3,
      });
    });
  }

  private spawnInitialTraps(): void {
    let idx = 0;
    const pushTrap = (kind: TrapState['kind'], x: number, z: number, radius: number) => {
      this.traps.push({
        id: `trap_${idx++}`,
        kind,
        x,
        z,
        armed: true,
        cooldown: 0,
        radius,
      });
    };

    if (this.realm === 'volcano') {
      // Flowing Molten Lava River cutting across Hell/Volcano (with safe center crossing!)
      const lavaRiverCoords: Array<[number, number, number]> = [
        // North volcanic river channel
        [-13, -44, 4.1],
        [-9, -37, 4.1],
        [-6, -30, 4.1],
        [-5, -22, 4.1],
        [-6, -14, 4.0],
        // South volcanic river channel
        [6, 14, 4.0],
        [5, 22, 4.1],
        [6, 30, 4.1],
        [9, 37, 4.1],
        [13, 44, 4.1],
        // Glowing magma tributaries on the flanks
        [-25, -9, 3.7],
        [-32, -13, 3.7],
        [25, 9, 3.7],
        [32, 13, 3.7],
      ];
      lavaRiverCoords.forEach(([x, z, r]) => pushTrap('lava_river', x, z, r));

      // Explosive Volcano Mines
      const mineCoords: Array<[number, number]> = [
        [-16, 10],
        [16, -10],
        [-22, -32],
        [22, 32],
        [-22, 32],
        [22, -32],
        [-38, 4],
        [38, -4],
        [-14, -2],
        [14, 2],
      ];
      mineCoords.forEach(([x, z]) => pushTrap('volcano_mine', x, z, 2.35));
    } else if (this.realm === 'crystal_forest') {
      // Bubbling murky Swamp Pools in the Natural Forest!
      const swampCoords: Array<[number, number, number]> = [
        [-22, -10, 4.8],
        [22, 10, 4.8],
        [-16, 26, 4.7],
        [16, -26, 4.7],
        [-38, 12, 4.5],
        [38, -12, 4.5],
        [0, -24, 4.4],
      ];
      swampCoords.forEach(([x, z, r]) => pushTrap('swamp', x, z, r));
    } else if (this.realm === 'graveyard') {
      // Cursed Grave-shaped Traps scattered throughout the Cemetery!
      const graveCoords: Array<[number, number]> = [
        [-16, -12],
        [16, 12],
        [-16, 12],
        [16, -12],
        [0, -18],
        [0, 18],
        [-30, -6],
        [30, 6],
        [-24, -30],
        [24, 30],
        [-24, 30],
        [24, -30],
      ];
      graveCoords.forEach(([x, z]) => pushTrap('grave', x, z, 2.75));
    } else if (this.realm === 'candy_land') {
      // Sticky Golden Caramel Pools in Candy Land!
      const caramelCoords: Array<[number, number, number]> = [
        [-20, -12, 4.2],
        [20, 12, 4.2],
        [-14, 22, 4.0],
        [14, -22, 4.0],
        [-34, 4, 4.0],
        [34, -4, 4.0],
        [0, 26, 4.1],
      ];
      caramelCoords.forEach(([x, z, r]) => pushTrap('caramel', x, z, r));
    } else if (this.realm === 'desert') {
      // Swirling Quicksand Vortex Pits in the Ancient Desert!
      const quicksandCoords: Array<[number, number, number]> = [
        [-20, -14, 4.6],
        [20, 14, 4.6],
        [-18, 22, 4.5],
        [18, -22, 4.5],
        [0, -26, 4.4],
        [0, 26, 4.4],
      ];
      quicksandCoords.forEach(([x, z, r]) => pushTrap('quicksand', x, z, r));
    } else if (this.realm === 'storm_temple') {
      // Crackling Tesla Lightning Coils across the Storm Temple!
      const coilCoords: Array<[number, number]> = [
        [-16, -12],
        [16, 12],
        [-16, 12],
        [16, -12],
        [0, -20],
        [0, 20],
        [-30, -4],
        [30, 4],
        [-22, -32],
        [22, 32],
      ];
      coilCoords.forEach(([x, z]) => pushTrap('lightning_coil', x, z, 2.75));
    } else if (this.realm === 'world_war') {
      // Tactical Frontline Mortar Beacons — stepping near locks a 2.0-second mortar strike!
      const mortarMineCoords: Array<[number, number]> = [
        [-16, -12],
        [16, 12],
        [-16, 12],
        [16, -12],
        [0, -22],
        [0, 22],
        [-30, -6],
        [30, 6],
        [-22, -32],
        [22, 32],
      ];
      mortarMineCoords.forEach(([x, z]) => pushTrap('mortar_mine', x, z, 3.2));
    }
  }

  public setInput(fighterId: string, input: FighterInput): void {
    const prev = this.inputs.get(fighterId);
    // Preserve edge-triggered actions until consumed by step()
    this.inputs.set(fighterId, {
      moveX: clamp(input.moveX, -1, 1),
      moveZ: clamp(input.moveZ, -1, 1),
      aimAngle: input.aimAngle,
      swing: input.swing || Boolean(prev?.swing),
      smash: input.smash || Boolean(prev?.smash),
      dash: input.dash || Boolean(prev?.dash),
      hook: input.hook || Boolean(prev?.hook),
      mystic: Boolean(input.mystic) || Boolean(prev?.mystic),
      rally: input.rally || Boolean(prev?.rally),
      boost: Boolean(input.boost),
      jump: Boolean(input.jump) || Boolean(prev?.jump),
      emote: input.emote ?? prev?.emote,
    });
  }

  public step(dt: number): MatchSnapshot {
    const clampedDt = Math.min(dt, 0.05);
    this.tick++;

    if (this.winner) {
      return this.getSnapshot(true);
    }

    this.timeRemaining = Math.max(0, this.timeRemaining - clampedDt);

    // Decay rally beacons & supersonic demo cooldowns
    (['blue', 'red'] as TeamId[]).forEach((t) => {
      if (this.rallyPoints[t].timer > 0) {
        this.rallyPoints[t].timer = Math.max(0, this.rallyPoints[t].timer - clampedDt);
      }
    });
    for (const [k, rem] of this.supersonicDemoCooldown.entries()) {
      const nextRem = rem - clampedDt;
      if (nextRem <= 0) this.supersonicDemoCooldown.delete(k);
      else this.supersonicDemoCooldown.set(k, nextRem);
    }

    // Update fighters
    for (const fighter of this.fighters) {
      let input: FighterInput;
      if (fighter.isBot) {
        input = this.computeBotInput(fighter, clampedDt);
      } else {
        input = this.inputs.get(fighter.id) ?? {
          moveX: 0,
          moveZ: 0,
          swing: false,
          smash: false,
          dash: false,
          hook: false,
          mystic: false,
          rally: false,
          boost: false,
          jump: false,
        };
        // Clear edge flags after reading (keep continuous boost held state)
        this.inputs.set(fighter.id, {
          ...input,
          swing: false,
          smash: false,
          dash: false,
          hook: false,
          mystic: false,
          rally: false,
          jump: false,
          emote: undefined,
        });
      }
      this.updateFighter(fighter, input, clampedDt);
    }

    // Fighter-fighter soft body separation & Rocket League Supersonic Demolition!
    for (let i = 0; i < this.fighters.length; i++) {
      const a = this.fighters[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.fighters.length; j++) {
        const b = this.fighters[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        const dy = Math.abs((a.jumpY ?? 0) - (b.jumpY ?? 0));
        if (
          this.ruleMode === 'gol_koochik' &&
          d2 < 2.25 * 2.25 &&
          dy < 2.1 &&
          a.team !== b.team
        ) {
          const speedA = Math.hypot(a.vx, a.vz);
          const speedB = Math.hypot(b.vx, b.vz);
          if (a.boosting && speedA > 14.0 && b.invulnTimer <= 0) {
            this.trySupersonicDemo(a, b);
          }
          if (b.alive && b.boosting && speedB > 14.0 && a.invulnTimer <= 0) {
            this.trySupersonicDemo(b, a);
          }
        }
        const minD = 1.65;
        if (a.alive && b.alive && d2 > 0.0001 && d2 < minD * minD && dy < 1.8) {
          const d = Math.sqrt(d2);
          const push = (minD - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
        }
      }
    }

    // Update NPCs
    for (const npc of this.npcs) {
      this.updateNpc(npc, clampedDt);
    }

    // Update Resources (respawn & wobble decay)
    for (const res of this.resources) {
      if (res.hitWobble > 0) {
        res.hitWobble = Math.max(0, res.hitWobble - clampedDt * 4.5);
      }
      if (!res.alive) {
        res.respawnTimer -= clampedDt;
        if (res.respawnTimer <= 0) {
          res.alive = true;
          res.hp = res.maxHp;
          res.hitWobble = 0.7;
        }
      }
    }

    // Update Grappling Hooks
    this.updateHooks(clampedDt);

    // Update Stationary Mounted Machine Gun Turret (6-second limit)
    this.updateTurret(clampedDt);

    // Update Mini Companion Pets (follow owners & fire unique pet attacks)
    this.updatePets(clampedDt);

    // Update Projectiles & Volcano Explosive Traps
    this.updateProjectiles(clampedDt);
    this.updateTraps(clampedDt);

    // Update Ambient Roaming Wildlife Animals
    this.updateAnimals(clampedDt);

    // Update Sudo drops & pickup
    this.updateDrops(clampedDt);

    // Update mode-specific objectives: Gol Koochik (Rocket Ball & Boost) or Capture the Flag
    if (this.ruleMode === 'gol_koochik') {
      this.updateBoostPads(clampedDt);
      this.updateRocketBall(clampedDt);
    } else if (this.ruleMode === 'capture_flag') {
      this.updateCaptureFlags(clampedDt);
    }

    // Center Frozen Crown Ring strategic control
    this.updateCenterControl(clampedDt);

    // Dynamic Temporary Weather System (Acid Rain, Ash Rain, Healing Rain, Wind, Sandstorm)
    this.updateWeather(clampedDt);

    // World War 2-Wave Fighter Jet Carpet Bombing & Mortar Barrages!
    this.updateBombardment(clampedDt);

    // Check mode-specific win conditions!
    if (this.ruleMode === 'capture_flag') {
      if (this.teamFlagCaptures.blue >= TARGET_FLAG_CAPTURES) {
        this.winner = 'blue';
      } else if (this.teamFlagCaptures.red >= TARGET_FLAG_CAPTURES) {
        this.winner = 'red';
      } else if (this.timeRemaining <= 0) {
        if (this.teamFlagCaptures.blue > this.teamFlagCaptures.red) this.winner = 'blue';
        else if (this.teamFlagCaptures.red > this.teamFlagCaptures.blue) this.winner = 'red';
        else if (this.teamKills.blue > this.teamKills.red) this.winner = 'blue';
        else if (this.teamKills.red > this.teamKills.blue) this.winner = 'red';
        else if (this.teamSudo.blue > this.teamSudo.red) this.winner = 'blue';
        else if (this.teamSudo.red > this.teamSudo.blue) this.winner = 'red';
        else this.winner = 'draw';
      }
    } else if (this.ruleMode === 'gol_koochik') {
      if (this.teamGoals.blue >= 15) {
        this.winner = 'blue';
      } else if (this.teamGoals.red >= 15) {
        this.winner = 'red';
      } else if (this.timeRemaining <= 0) {
        if (this.teamGoals.blue > this.teamGoals.red) this.winner = 'blue';
        else if (this.teamGoals.red > this.teamGoals.blue) this.winner = 'red';
        else if (this.teamKills.blue > this.teamKills.red) this.winner = 'blue';
        else if (this.teamKills.red > this.teamKills.blue) this.winner = 'red';
        else if (this.teamSudo.blue > this.teamSudo.red) this.winner = 'blue';
        else if (this.teamSudo.red > this.teamSudo.blue) this.winner = 'red';
        else this.winner = 'draw';
      }
    } else {
      // Classic Free Brawl: Early Victory at killGoal, or Sudo goal, or 6:00 timer!
      if (this.teamKills.blue >= this.killGoal || this.teamSudo.blue >= WIN_SUDO_GOAL) {
        this.winner = 'blue';
      } else if (this.teamKills.red >= this.killGoal || this.teamSudo.red >= WIN_SUDO_GOAL) {
        this.winner = 'red';
      } else if (this.timeRemaining <= 0) {
        if (this.teamKills.blue > this.teamKills.red) this.winner = 'blue';
        else if (this.teamKills.red > this.teamKills.blue) this.winner = 'red';
        else if (this.teamSudo.blue > this.teamSudo.red) this.winner = 'blue';
        else if (this.teamSudo.red > this.teamSudo.blue) this.winner = 'red';
        else this.winner = 'draw';
      }
    }

    return this.getSnapshot(true);
  }

  private pickRealmWeather(): WeatherKind {
    if (this.realm === 'graveyard') return 'acid_rain';
    if (this.realm === 'volcano') return 'ash_rain';
    if (this.realm === 'desert') return 'sandstorm';
    if (this.realm === 'storm_temple') return 'thunderstorm';
    if (this.realm === 'world_war') {
      const r = this.rand();
      return r < 0.55 ? 'rain' : r < 0.85 ? 'thunderstorm' : 'ash_rain';
    }
    if (this.realm === 'crystal_forest') return this.rand() < 0.78 ? 'rain' : 'wind';
    // Glacier, Citadel, Candy Land alternate wind gusts & occasional healing rain
    return this.rand() < 0.52 ? 'rain' : 'wind';
  }

  private updateWeather(dt: number): void {
    this.weather.timeLeft -= dt;
    if (this.weather.timeLeft <= 0) {
      if (this.weather.kind === 'clear') {
        const nextKind = this.pickRealmWeather();
        const dur = 16 + Math.floor(this.rand() * 9);
        const wAng = this.rand() * Math.PI * 2;
        this.weather = {
          kind: nextKind,
          timeLeft: dur,
          duration: dur,
          intensity: 0.15,
          windDirX: Math.cos(wAng),
          windDirZ: Math.sin(wAng),
        };
        const labelMap: Record<WeatherKind, string> = {
          clear: 'آسمان صاف شد',
          rain: 'باران بهاری! (+شفا) 🌧️',
          acid_rain: 'باران اسیدی! وارد زمین بی‌طرف شوید! ☢️',
          ash_rain: 'باران خاکستر! وارد زمین بی‌طرف شوید! 🌋',
          wind: 'تندباد شدید! 💨',
          sandstorm: 'طوفان گرد و غبار! 🏜️',
          thunderstorm: 'طوفان آذرخش! پناه بگیرید یا سرعت بگیرید! ⚡',
        };
        this.emitEvent({
          type: 'weather_change',
          x: 0,
          z: 0,
          weatherKind: nextKind,
          comicWord: labelMap[nextKind],
        });
      } else {
        const clearDur = 18 + Math.floor(this.rand() * 12);
        this.weather = {
          kind: 'clear',
          timeLeft: clearDur,
          duration: clearDur,
          intensity: 0,
          windDirX: this.weather.windDirX,
          windDirZ: this.weather.windDirZ,
        };
      }
    }

    if (this.weather.kind === 'clear') {
      this.weather.intensity = Math.max(0, this.weather.intensity - dt * 0.9);
      return;
    }

    // Smooth intensity ramp-in / ramp-out
    const elapsed = this.weather.duration - this.weather.timeLeft;
    const fadeIn = Math.min(1, elapsed / 2.2);
    const fadeOut = Math.min(1, this.weather.timeLeft / 2.2);
    this.weather.intensity = Math.max(0.1, Math.min(fadeIn, fadeOut));

    const kind = this.weather.kind;

    for (const f of this.fighters) {
      if (!f.alive) continue;

      // Wind & Sandstorm apply genuine physical wind drift!
      if (kind === 'wind' || kind === 'sandstorm') {
        const pushForce = kind === 'wind' ? 4.4 : 3.2;
        if (!f.mountedTurretId) {
          f.vx += this.weather.windDirX * pushForce * this.weather.intensity * dt;
          f.vz += this.weather.windDirZ * pushForce * this.weather.intensity * dt;
        }
        continue;
      }

      // Tick-based Healing Rain / Acid Rain / Ash Rain every 0.85s
      const acc = (this.weatherTickAccum.get(f.id) ?? 0) + dt;
      if (acc < 0.85) {
        this.weatherTickAccum.set(f.id, acc);
        continue;
      }
      this.weatherTickAccum.set(f.id, 0);

      if (kind === 'rain') {
        if (f.hp < f.maxHp) {
          const heal = 15;
          f.hp = Math.min(f.maxHp, f.hp + heal);
          this.emitEvent({
            type: 'weather_heal',
            x: f.x,
            z: f.z,
            actorId: f.id,
            amount: heal,
            weatherKind: 'rain',
            team: f.team,
          });
        }
      } else if (kind === 'acid_rain' || kind === 'ash_rain' || kind === 'thunderstorm') {
        // Damaging rains & storm bolts are neutralized inside any Neutral Safe Ground zone!
        const inNeutralSafe = this.isInNeutralSafeZone(f.x, f.z);
        if (inNeutralSafe || f.invulnTimer > 0) continue;

        const armor = getArmorPreset(f.armorId);
        const resist = armor?.weatherResist ?? 0;
        const baseTick = kind === 'thunderstorm' ? 9 : 11;
        const dmg = Math.max(2, Math.round(baseTick * (1 - resist)));
        f.hp = Math.max(1, f.hp - dmg); // Gentle hazard damage that pressures players without unfair cheap deaths
        f.hitFlashTimer = Math.max(f.hitFlashTimer, 0.14);
        if (kind === 'thunderstorm') {
          // Electric charge grants a tiny surge of stamina regen while braving the storm!
          f.stamina = Math.min(f.maxStamina, f.stamina + 8);
        }
        this.emitEvent({
          type: 'weather_damage',
          x: f.x,
          z: f.z,
          targetId: f.id,
          damage: dmg,
          weatherKind: kind,
          team: f.team,
        });
      }
    }
  }

  private isInNeutralSafeZone(x: number, z: number): boolean {
    for (const sz of this.safeZones) {
      if (distSq(x, z, sz.x, sz.z) <= sz.radius * sz.radius) {
        return true;
      }
    }
    return false;
  }

  private findSafeRespawnPoint(team: TeamId): { x: number; z: number } {
    const base = TEAM_META[team];
    const maxR = ARENA_RADIUS - 8;
    const candidates: Array<{ x: number; z: number; isHome: boolean }> = [
      { x: base.baseX, z: base.baseZ, isHome: true },
      { x: base.baseX + (team === 'blue' ? 4 : -4), z: base.baseZ + 7, isHome: true },
      { x: base.baseX + (team === 'blue' ? 4 : -4), z: base.baseZ - 7, isHome: true },
      { x: base.baseX + (team === 'blue' ? 8 : -8), z: base.baseZ + 14, isHome: true },
      { x: base.baseX + (team === 'blue' ? 8 : -8), z: base.baseZ - 14, isHome: true },
    ];

    // 16 perimeter/flank fallback points so even if enemies camp the team base,
    // a revived fighter NEVER spawns near any enemy!
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const r = i % 2 === 0 ? maxR : maxR * 0.76;
      candidates.push({
        x: Math.cos(ang) * r,
        z: Math.sin(ang) * r,
        isHome: false,
      });
    }

    const aliveEnemies = this.fighters.filter((e) => e.alive && e.team !== team);
    let best = { x: base.baseX, z: base.baseZ };
    let bestScore = -1e9;

    for (const c of candidates) {
      const r = Math.hypot(c.x, c.z);
      const cx = r > maxR ? (c.x / r) * maxR : c.x;
      const cz = r > maxR ? (c.z / r) * maxR : c.z;

      let minEnemyDist = 999;
      for (const e of aliveEnemies) {
        const d = Math.hypot(e.x - cx, e.z - cz);
        if (d < minEnemyDist) minEnemyDist = d;
      }

      let minNpcDist = 999;
      for (const npc of this.npcs) {
        if (!npc.alive) continue;
        const d = Math.hypot(npc.x - cx, npc.z - cz);
        if (d < minNpcDist) minNpcDist = d;
      }

      let hazardPenalty = 0;
      for (const trap of this.traps) {
        if (Math.hypot(trap.x - cx, trap.z - cz) < trap.radius + 3.5) {
          hazardPenalty += 60;
        }
      }
      for (const res of this.resources) {
        if (res.alive && Math.hypot(res.x - cx, res.z - cz) < res.radius + 2.2) {
          hazardPenalty += 40;
        }
      }

      // Strongly prioritize staying far away from enemy fighters;
      // once safely >= 28m away from all enemies, gently favor home-side positions.
      const enemySafety = Math.min(minEnemyDist, 32) * 3.0 + (minEnemyDist < 18 ? -120 : 0);
      const npcSafety = Math.min(minNpcDist, 14) * 1.1;
      const homeBias = c.isHome && minEnemyDist >= 24 ? 14 : 0;
      const jitter = (this.rand() - 0.5) * 1.5;
      const score = enemySafety + npcSafety + homeBias - hazardPenalty + jitter;

      if (score > bestScore) {
        bestScore = score;
        best = { x: cx, z: cz };
      }
    }

    return best;
  }

  private updateFighter(f: FighterState, input: FighterInput, dt: number): void {
    f.swingTimer = Math.max(0, f.swingTimer - dt);
    f.swingCooldown = Math.max(0, f.swingCooldown - dt);
    f.smashTimer = Math.max(0, f.smashTimer - dt);
    f.smashCooldown = Math.max(0, f.smashCooldown - dt);
    f.dashTimer = Math.max(0, f.dashTimer - dt);
    f.dashCooldown = Math.max(0, f.dashCooldown - dt);
    f.dashStrikeTimer = Math.max(0, (f.dashStrikeTimer ?? 0) - dt);
    f.hookCooldown = Math.max(0, f.hookCooldown - dt);
    f.mysticCooldown = Math.max(0, (f.mysticCooldown ?? 0) - dt);
    f.mysticActiveTimer = Math.max(0, (f.mysticActiveTimer ?? 0) - dt);
    f.invisTimer = Math.max(0, (f.invisTimer ?? 0) - dt);
    f.flyTimer = Math.max(0, (f.flyTimer ?? 0) - dt);
    f.crippledTimer = Math.max(0, (f.crippledTimer ?? 0) - dt);
    f.hasteTimer = Math.max(0, (f.hasteTimer ?? 0) - dt);
    f.berserkTimer = Math.max(0, (f.berserkTimer ?? 0) - dt);
    f.bleedTimer = Math.max(0, (f.bleedTimer ?? 0) - dt);
    f.burnTimer = Math.max(0, (f.burnTimer ?? 0) - dt);
    f.stunTimer = Math.max(0, f.stunTimer - dt);
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    f.rallyTimer = Math.max(0, f.rallyTimer - dt);
    f.slowTimer = Math.max(0, (f.slowTimer ?? 0) - dt);

    if (!f.alive) {
      if (f.mountedTurretId && this.turret && this.turret.mountedById === f.id) {
        this.turret.mountedById = null;
      }
      f.mountedTurretId = null;
      f.bleedTimer = 0;
      f.burnTimer = 0;
      f.invisTimer = 0;
      f.flyTimer = 0;
      f.dashStrikeTimer = 0;
      f.boosting = false;
      f.jumpY = 0;
      f.jumpVy = 0;
      this.dashPrime.delete(f.id);
      f.respawnTimer -= dt;
      if (f.respawnTimer <= 0) {
        const spawn = this.findSafeRespawnPoint(f.team);
        f.alive = true;
        f.hp = f.maxHp;
        f.stamina = f.maxStamina;
        f.boost = 60;
        f.boosting = false;
        f.jumpY = 0;
        f.jumpVy = 0;
        f.x = spawn.x;
        f.z = spawn.z;
        f.vx = 0;
        f.vz = 0;
        f.facing = Math.atan2(-spawn.x, -spawn.z);
        f.invisTimer = 2.0;
        f.invulnTimer = 2.0;
      }
      return;
    }

    // Bleed DoT (from Bladed Hook)
    if (f.bleedTimer > 0) {
      const bs = this.bleedState.get(f.id);
      if (bs) {
        bs.accum += dt;
        if (bs.accum >= 0.55) {
          bs.accum -= 0.55;
          const bDmg = Math.max(20, Math.round(f.maxHp * 0.035));
          f.hp -= bDmg;
          f.hitFlashTimer = 0.12;
          this.emitEvent({
            type: 'bleed_tick',
            x: f.x,
            z: f.z,
            actorId: bs.ownerId,
            targetId: f.id,
            damage: bDmg,
            comicWord: 'خونریزی!',
          });
          if (f.hp <= 0) {
            const killer = this.fighters.find((item) => item.id === bs.ownerId);
            if (killer) this.handleFighterDefeated(killer, f);
            else {
              f.alive = false;
              f.hp = 0;
              f.respawnTimer = 4.2;
            }
            return;
          }
        }
      }
    } else {
      this.bleedState.delete(f.id);
    }

    // Burn DoT (from Fire Hook / Fiery Slap)
    if (f.burnTimer > 0) {
      const burn = this.burnState.get(f.id);
      if (burn) {
        burn.accum += dt;
        if (burn.accum >= 0.55) {
          burn.accum -= 0.55;
          const burnDmg = Math.max(24, Math.round(f.maxHp * 0.04));
          f.hp -= burnDmg;
          f.hitFlashTimer = 0.12;
          this.emitEvent({
            type: 'burn_tick',
            x: f.x,
            z: f.z,
            actorId: burn.ownerId,
            targetId: f.id,
            damage: burnDmg,
            comicWord: 'آتش!',
          });
          if (f.hp <= 0) {
            const killer = this.fighters.find((item) => item.id === burn.ownerId);
            if (killer) this.handleFighterDefeated(killer, f);
            else {
              f.alive = false;
              f.hp = 0;
              f.respawnTimer = 4.2;
            }
            return;
          }
        }
      }
    } else {
      this.burnState.delete(f.id);
    }

    // Regenerate stamina smoothly
    const staminaRegen = f.stunTimer > 0 ? 10 : 24 + (f.level - 1) * 1.5;
    f.stamina = Math.min(f.maxStamina, f.stamina + staminaRegen * dt);

    // Passive warm hearth healing at own team camp (~9.5% maxHp/sec for 700+ HP scale!)
    const base = TEAM_META[f.team];
    if (distSq(f.x, f.z, base.baseX, base.baseZ) < 6.5 * 6.5) {
      f.hp = Math.min(f.maxHp, f.hp + Math.max(55, f.maxHp * 0.095) * dt);
    }

    // Voice Emotes (Laugh / Persian Cheer / Help Me!)
    if (input.emote) {
      this.emitEvent({
        type: 'emote',
        x: f.x,
        z: f.z,
        actorId: f.id,
        team: f.team,
        emote: input.emote,
      });
      if (input.emote === 'help') {
        this.rallyPoints[f.team] = { x: f.x, z: f.z, timer: 8.5 };
      }
    }

    // Rally ping for teammate
    if (input.rally && f.rallyTimer <= 0) {
      f.rallyTimer = 4.5;
      this.rallyPoints[f.team] = { x: f.x, z: f.z, timer: 8.5 };
      this.emitEvent({
        type: 'rally',
        x: f.x,
        z: f.z,
        actorId: f.id,
        team: f.team,
      });
    }

    const moveLen = Math.hypot(input.moveX, input.moveZ);
    const mx = moveLen > 0.01 ? input.moveX / Math.max(1, moveLen) : 0;
    const mz = moveLen > 0.01 ? input.moveZ / Math.max(1, moveLen) : 0;

    // Stationary Mounted Machine Gun Turret Control (6-second limit!)
    if (f.mountedTurretId && this.turret && this.turret.active && this.turret.mountedById === f.id) {
      const turret = this.turret;
      if (input.dash) {
        // Early dismount via Dash!
        f.mountedTurretId = null;
        turret.mountedById = null;
        turret.active = false;
        turret.respawnTimer = 16;
        f.vx = Math.sin(f.facing) * 14;
        f.vz = Math.cos(f.facing) * 14;
        this.emitEvent({
          type: 'turret_dismount',
          x: turret.x,
          z: turret.z,
          actorId: f.id,
          team: f.team,
        });
      } else {
        if (typeof input.aimAngle === 'number' && !Number.isNaN(input.aimAngle)) {
          const diff = angleDiff(input.aimAngle, turret.facing);
          turret.facing = normalizeAngle(turret.facing + diff * Math.min(1, dt * 16));
        } else if (moveLen > 0.15) {
          const targetAngle = Math.atan2(mx, mz);
          const diff = angleDiff(targetAngle, turret.facing);
          turret.facing = normalizeAngle(turret.facing + diff * Math.min(1, dt * 14));
        }
        f.facing = turret.facing;
        f.x = turret.x - Math.sin(turret.facing) * 1.15;
        f.z = turret.z - Math.cos(turret.facing) * 1.15;
        f.vx = 0;
        f.vz = 0;

        const wantsFire =
          input.swing ||
          input.smash ||
          typeof input.aimAngle === 'number' ||
          moveLen > 0.25;
        if (wantsFire && turret.fireCooldown <= 0) {
          turret.fireCooldown = 0.11;
          const spread = (this.rand() - 0.5) * 0.075;
          const ang = turret.facing + spread;
          const bx = Math.sin(ang);
          const bz = Math.cos(ang);
          // Turret bullets travel 70% of the circular arena (~101m out of 144m diameter)!
          const spd = 60;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'turret_bullet',
            team: f.team,
            x: turret.x + bx * 1.75,
            z: turret.z + bz * 1.75,
            vx: bx * spd,
            vz: bz * spd,
            damage: Math.round(f.attackPower * 0.92),
            life: 1.68,
            facing: ang,
          });
          this.emitEvent({
            type: 'turret_shot',
            x: turret.x + bx * 1.75,
            z: turret.z + bz * 1.75,
            actorId: f.id,
            team: f.team,
          });
        }
        return;
      }
    }

    const cdMul = f.cooldownBonusMult ?? 1;

    // Rocket League Aerial Jump & Supersonic Boost (ONLY in Gol Koochik mode!)
    if (this.ruleMode === 'gol_koochik') {
      let jumpY = f.jumpY ?? 0;
      let jumpVy = f.jumpVy ?? 0;
      if (f.stunTimer <= 0 && input.jump && jumpY <= 0.02) {
        jumpVy = 12.8;
        const hopX = moveLen > 0.12 ? mx : Math.sin(f.facing);
        const hopZ = moveLen > 0.12 ? mz : Math.cos(f.facing);
        f.vx += hopX * 5.2;
        f.vz += hopZ * 5.2;
        this.emitEvent({
          type: 'rocket_jump',
          x: f.x,
          z: f.z,
          actorId: f.id,
          team: f.team,
        });
      }
      if (jumpY > 0 || jumpVy !== 0) {
        jumpVy -= 31.0 * dt;
        jumpY += jumpVy * dt;
        if (jumpY <= 0) {
          jumpY = 0;
          jumpVy = 0;
        }
      }
      f.jumpY = jumpY;
      f.jumpVy = jumpVy;

      const currentBoost = f.boost ?? 60;
      const wantsBoost = Boolean(input.boost) && f.stunTimer <= 0 && currentBoost > 1.5;
      if (wantsBoost) {
        f.boosting = true;
        f.boost = Math.max(0, currentBoost - 32 * dt);
      } else {
        f.boosting = false;
        f.boost = Math.min(100, currentBoost + 4.5 * dt);
      }
    } else {
      f.jumpY = 0;
      f.jumpVy = 0;
      f.boosting = false;
    }

    if (f.stunTimer <= 0) {
      const heroPreset = getHeroPreset(f.style, f.customHero);
      const slowMul =
        f.flyTimer > 0
          ? 1.52
          : (f.slowTimer ?? 0) > 0 || f.crippledTimer > 0
            ? 0.6
            : 1;
      const hasteMul = f.hasteTimer > 0 ? 1.65 : f.invisTimer > 0 ? 1.2 : 1;
      const boostMul = f.boosting ? 1.62 : 1;
      const ctfSpeedMul = this.ruleMode === 'capture_flag' ? 1.18 : 1;
      const moveSpeed =
        (10.8 + Math.min(2.4, (f.level - 1) * 0.22)) *
        heroPreset.speedMultiplier *
        (f.speedBonusMult ?? 1) *
        slowMul *
        hasteMul *
        boostMul *
        ctfSpeedMul;
      const accel = f.dashTimer > 0 ? 12 : f.boosting ? 32 : 42;
      const driveX = moveLen > 0.05 ? mx : f.boosting ? Math.sin(f.facing) : 0;
      const driveZ = moveLen > 0.05 ? mz : f.boosting ? Math.cos(f.facing) : 0;
      f.vx += (driveX * moveSpeed - f.vx) * Math.min(1, accel * dt * 0.22);
      f.vz += (driveZ * moveSpeed - f.vz) * Math.min(1, accel * dt * 0.22);

      // Update facing
      if (typeof input.aimAngle === 'number' && !Number.isNaN(input.aimAngle)) {
        const diff = angleDiff(input.aimAngle, f.facing);
        f.facing = normalizeAngle(f.facing + diff * Math.min(1, dt * 18));
      } else if (moveLen > 0.15) {
        const targetAngle = Math.atan2(mx, mz);
        const diff = angleDiff(targetAngle, f.facing);
        f.facing = normalizeAngle(f.facing + diff * Math.min(1, dt * 14));
      }

      // Ice Dash (Shift) — if an enemy is within dash-closing range, lunges straight toward them and primes Dash-Strike Super Attack!
      if (input.dash && f.dashCooldown <= 0 && f.stamina >= 20) {
        f.stamina -= 20;
        f.dashCooldown = 1.65 * cdMul;
        f.dashTimer = 0.25;
        f.invulnTimer = Math.max(f.invulnTimer, 0.24);

        let dirX = moveLen > 0.15 ? mx : Math.sin(f.facing);
        let dirZ = moveLen > 0.15 ? mz : Math.cos(f.facing);

        // Detect closest living enemy fighter or NPC within dash-closing sweet spot (3.0m .. 16.0m)
        let lockTarget: { id: string; x: number; z: number } | null = null;
        let bestScore = Infinity;
        for (const other of this.fighters) {
          if (!other.alive || other.team === f.team || other.invisTimer > 0) continue;
          const dx = other.x - f.x;
          const dz = other.z - f.z;
          const d = Math.hypot(dx, dz);
          if (d >= 2.8 && d <= 16.0) {
            const dot = (dx * dirX + dz * dirZ) / Math.max(0.01, d);
            // Favor enemies roughly in front, or any enemy within 11m for snappy mobile play
            if (dot > -0.15 || d <= 11.0) {
              const score = d - dot * 3.2;
              if (score < bestScore) {
                bestScore = score;
                lockTarget = other;
              }
            }
          }
        }
        if (!lockTarget) {
          for (const npc of this.npcs) {
            if (!npc.alive) continue;
            const dx = npc.x - f.x;
            const dz = npc.z - f.z;
            const d = Math.hypot(dx, dz);
            if (d >= 2.8 && d <= 14.5) {
              const dot = (dx * dirX + dz * dirZ) / Math.max(0.01, d);
              if (dot > 0.05 || d <= 9.5) {
                const score = d - dot * 2.5;
                if (score < bestScore) {
                  bestScore = score;
                  lockTarget = npc;
                }
              }
            }
          }
        }

        const dashSpeedBase = lockTarget ? 32 : 26;
        if (lockTarget) {
          const ldx = lockTarget.x - f.x;
          const ldz = lockTarget.z - f.z;
          const ld = Math.max(0.01, Math.hypot(ldx, ldz));
          dirX = ldx / ld;
          dirZ = ldz / ld;
          f.facing = Math.atan2(dirX, dirZ);
          this.dashPrime.set(f.id, { timer: 0.65, targetId: lockTarget.id });
        }

        f.vx = dirX * (dashSpeedBase * heroPreset.speedMultiplier * (f.speedBonusMult ?? 1));
        f.vz = dirZ * (dashSpeedBase * heroPreset.speedMultiplier * (f.speedBonusMult ?? 1));
        this.emitEvent({
          type: 'dash',
          x: f.x,
          z: f.z,
          actorId: f.id,
          team: f.team,
        });
      }

      // Check active Dash-Strike Super Attack prime window!
      let executedDashSuper = false;
      const prime = this.dashPrime.get(f.id);
      if (prime) {
        prime.timer -= dt;
        if (prime.timer <= 0) {
          this.dashPrime.delete(f.id);
        } else {
          // Check if an enemy is now within super-strike impact reach (5.4m on active swing, or 3.7m during dash collision!)
          const checkReach = input.swing ? 5.6 : 3.7;
          let enemyInReach = false;
          for (const other of this.fighters) {
            if (!other.alive || other.team === f.team || other.invulnTimer > 0) continue;
            if (distSq(f.x, f.z, other.x, other.z) <= checkReach * checkReach) {
              enemyInReach = true;
              break;
            }
          }
          if (!enemyInReach) {
            for (const npc of this.npcs) {
              if (!npc.alive) continue;
              if (distSq(f.x, f.z, npc.x, npc.z) <= (checkReach + npc.radius * 0.5) ** 2) {
                enemyInReach = true;
                break;
              }
            }
          }
          if (enemyInReach && (input.swing || f.dashTimer > 0)) {
            this.dashPrime.delete(f.id);
            this.executeDashSuperAttack(f);
            executedDashSuper = true;
          }
        }
      }

      // Hero Unique Mystical Power (R / Mystic Button)
      if (input.mystic && f.mysticCooldown <= 0) {
        this.performMysticPower(f);
      }

      // Grappling Hook (Q / Hook Button) with Elemental Hook Upgrades!
      if (input.hook && f.hookCooldown <= 0 && f.stamina >= 16) {
        f.stamina -= 16;
        f.hookCooldown = 3.8 * cdMul;
        const hookKind: HookUpgradeId = f.hookUpgrade ?? 'standard';
        const hPreset = getHookUpgradePreset(hookKind);
        const speed = hookKind === 'magic' ? 56 : hookKind === 'stone' ? 42 : 46;
        const rangeMult = hPreset?.rangeMult ?? 1;
        const fx = Math.sin(f.facing);
        const fz = Math.cos(f.facing);
        this.hooks.push({
          id: `hook_${this.nextHookId++}`,
          ownerId: f.id,
          team: f.team,
          hookKind,
          x: f.x + fx * 1.2,
          z: f.z + fz * 1.2,
          vx: fx * speed,
          vz: fz * speed,
          returning: false,
          hookedTargetId: null,
          hookedIsNpc: false,
          life: 0.52 * rangeMult,
        });
        this.emitEvent({
          type: 'hook_cast',
          x: f.x,
          z: f.z,
          actorId: f.id,
          team: f.team,
          hookKind,
        });
      }

      // Hero Unique Magic Special Attack (E / Right Click / Special Button)
      if (input.smash && f.smashCooldown <= 0 && f.stamina >= 28) {
        f.stamina -= 28;
        f.smashCooldown = 2.4 * cdMul;
        f.swingCooldown = Math.max(f.swingCooldown, 0.36);
        this.performHeroSpecial(f);
        this.strikeRocketBallFromAttack(f, true);
      }
      // Basic Weapon / Special Shop Weapon Attack
      else if (!executedDashSuper && input.swing && f.swingCooldown <= 0 && f.stamina >= 9) {
        const sw = getSpecialWeaponPreset(f.specialWeaponId);
        f.stamina -= sw ? 8 : 10;
        const weapon = heroPreset.weapon;
        const baseCd =
          weapon === 'knife'
            ? 0.26
            : weapon === 'scissors'
              ? 0.29
              : weapon === 'sword'
                ? 0.3
                : weapon === 'pistol'
                  ? 0.34
                  : weapon === 'rifle'
                    ? 0.36
                    : weapon === 'cleaver'
                      ? 0.38
                      : 0.35;
        const atkSpeedMult =
          f.hasteTimer > 0 ? 0.62 : f.crippledTimer > 0 ? 1.55 : 1.0;
        f.swingCooldown = (sw ? baseCd * sw.cooldownMultiplier : baseCd) * cdMul * atkSpeedMult;
        f.swingTimer =
          sw?.category === 'gun' || weapon === 'rifle' || weapon === 'pistol' ? 0.22 : 0.32;
        f.swingCombo = (f.swingCombo + 1) % 3;

        const fx = Math.sin(f.facing);
        const fz = Math.cos(f.facing);

        if (sw?.id === 'dragon_flamethrower') {
          const spd = 29;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'flame_bolt',
            team: f.team,
            x: f.x + fx * 1.2,
            z: f.z + fz * 1.2,
            vx: fx * spd,
            vz: fz * spd,
            damage: Math.round(f.attackPower * sw.damageMultiplier),
            life: 0.45,
            splashRadius: 2.2,
            facing: f.facing,
          });
          this.emitEvent({
            type: 'fireball_cast',
            x: f.x + fx * 1.2,
            z: f.z + fz * 1.2,
            actorId: f.id,
            team: f.team,
          });
        } else if (sw?.id === 'frost_minigun') {
          const spread = (this.rand() - 0.5) * 0.1;
          const ang = f.facing + spread;
          const bx = Math.sin(ang);
          const bz = Math.cos(ang);
          const spd = 38;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'frost_bullet',
            team: f.team,
            x: f.x + bx * 1.2,
            z: f.z + bz * 1.2,
            vx: bx * spd,
            vz: bz * spd,
            damage: Math.round(f.attackPower * sw.damageMultiplier),
            life: 0.36,
            facing: ang,
          });
          this.emitEvent({
            type: 'pistol_shot',
            x: f.x + bx * 1.2,
            z: f.z + bz * 1.2,
            actorId: f.id,
            team: f.team,
          });
        } else if (sw?.id === 'hell_shotgun') {
          // 5-pellet balanced buckshot blast (total ~1.05x if all 5 connect point-blank!)
          const pelletOffsets = [-0.26, -0.13, 0, 0.13, 0.26];
          const spd = 34;
          const perPelletDmg = Math.max(4, Math.round(f.attackPower * sw.damageMultiplier * 0.21));
          for (const off of pelletOffsets) {
            const ang = f.facing + off;
            const bx = Math.sin(ang);
            const bz = Math.cos(ang);
            this.projectiles.push({
              id: `proj_${this.nextProjId++}`,
              ownerId: f.id,
              kind: 'shotgun_pellet',
              team: f.team,
              x: f.x + bx * 1.2,
              z: f.z + bz * 1.2,
              vx: bx * spd,
              vz: bz * spd,
              damage: perPelletDmg,
              life: 0.32,
              facing: ang,
            });
          }
          this.emitEvent({
            type: 'pistol_shot',
            x: f.x + fx * 1.2,
            z: f.z + fz * 1.2,
            actorId: f.id,
            team: f.team,
          });
        } else if (sw?.id === 'laser_sniper') {
          const spd = 56;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'sniper_beam',
            team: f.team,
            x: f.x + fx * 1.4,
            z: f.z + fz * 1.4,
            vx: fx * spd,
            vz: fz * spd,
            damage: Math.round(f.attackPower * sw.damageMultiplier),
            life: 0.56,
            facing: f.facing,
            piercing: true,
          });
          this.emitEvent({
            type: 'pistol_shot',
            x: f.x + fx * 1.3,
            z: f.z + fz * 1.3,
            actorId: f.id,
            team: f.team,
          });
        } else if (sw?.id === 'plasma_rpg') {
          const spd = 28;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'rpg_rocket',
            team: f.team,
            x: f.x + fx * 1.4,
            z: f.z + fz * 1.4,
            vx: fx * spd,
            vz: fz * spd,
            damage: Math.round(f.attackPower * sw.damageMultiplier),
            life: 0.78,
            splashRadius: 3.8,
            facing: f.facing,
          });
          this.emitEvent({
            type: 'fireball_cast',
            x: f.x + fx * 1.4,
            z: f.z + fz * 1.4,
            actorId: f.id,
            team: f.team,
          });
        } else if (sw?.id === 'railgun_x') {
          const spd = 62;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'sniper_beam',
            team: f.team,
            x: f.x + fx * 1.45,
            z: f.z + fz * 1.45,
            vx: fx * spd,
            vz: fz * spd,
            damage: Math.round(f.attackPower * sw.damageMultiplier),
            life: 0.6,
            facing: f.facing,
            piercing: true,
          });
          this.emitEvent({
            type: 'thunder_strike',
            x: f.x + fx * 1.35,
            z: f.z + fz * 1.35,
            actorId: f.id,
            team: f.team,
          });
        } else if (sw?.id === 'tesla_cannon') {
          const spd = 34;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'arcane_bolt',
            team: f.team,
            x: f.x + fx * 1.35,
            z: f.z + fz * 1.35,
            vx: fx * spd,
            vz: fz * spd,
            damage: Math.round(f.attackPower * sw.damageMultiplier),
            life: 0.64,
            splashRadius: 3.4,
            facing: f.facing,
          });
          this.emitEvent({
            type: 'thunder_strike',
            x: f.x + fx * 1.35,
            z: f.z + fz * 1.35,
            actorId: f.id,
            team: f.team,
          });
        } else if (sw?.id === 'venom_crossbow') {
          // Epic Venom Crossbow: rapid venomous bolt
          const spd = 48;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'frost_bullet',
            team: f.team,
            x: f.x + fx * 1.3,
            z: f.z + fz * 1.3,
            vx: fx * spd,
            vz: fz * spd,
            damage: Math.round(f.attackPower * sw.damageMultiplier),
            life: 0.54,
            facing: f.facing,
          });
          this.emitEvent({
            type: 'pistol_shot',
            x: f.x + fx * 1.25,
            z: f.z + fz * 1.25,
            actorId: f.id,
            team: f.team,
          });
        } else if (sw?.id === 'phoenix_cannon') {
          // Legendary Phoenix Cannon: blazing solar mortar shell with massive splash!
          const spd = 31;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'magma_ball',
            team: f.team,
            x: f.x + fx * 1.45,
            z: f.z + fz * 1.45,
            vx: fx * spd,
            vz: fz * spd,
            damage: Math.round(f.attackPower * sw.damageMultiplier),
            life: 0.78,
            splashRadius: 4.1,
            facing: f.facing,
          });
          this.emitEvent({
            type: 'fireball_cast',
            x: f.x + fx * 1.4,
            z: f.z + fz * 1.4,
            actorId: f.id,
            team: f.team,
          });
        } else if (!sw && weapon === 'rifle') {
          // Equalized normal rifle shot: same 1.0x damage as every other hero, single-target hit!
          const spd = 44;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'sniper_beam',
            team: f.team,
            x: f.x + fx * 1.3,
            z: f.z + fz * 1.3,
            vx: fx * spd,
            vz: fz * spd,
            damage: Math.round(f.attackPower * 1.0),
            life: 0.48,
            facing: f.facing,
            piercing: false,
          });
          this.emitEvent({
            type: 'pistol_shot',
            x: f.x + fx * 1.2,
            z: f.z + fz * 1.2,
            actorId: f.id,
            team: f.team,
          });
        } else if (!sw && weapon === 'staff') {
          const spd = 34;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'arcane_bolt',
            team: f.team,
            x: f.x + fx * 1.3,
            z: f.z + fz * 1.3,
            vx: fx * spd,
            vz: fz * spd,
            damage: Math.round(f.attackPower * 1.0),
            life: 0.44,
            facing: f.facing,
          });
          this.emitEvent({
            type: 'fireball_cast',
            x: f.x + fx * 1.3,
            z: f.z + fz * 1.3,
            actorId: f.id,
            team: f.team,
          });
        } else if (!sw && weapon === 'pistol') {
          const bulletSpd = 30;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: f.id,
            kind: 'bullet',
            team: f.team,
            x: f.x + fx * 1.0,
            z: f.z + fz * 1.0,
            vx: fx * bulletSpd,
            vz: fz * bulletSpd,
            damage: Math.round(f.attackPower * 1.0),
            life: 0.145,
            facing: f.facing,
          });
          this.emitEvent({
            type: 'pistol_shot',
            x: f.x + fx * 1.1,
            z: f.z + fz * 1.1,
            actorId: f.id,
            team: f.team,
          });
        } else {
          f.vx += fx * 4.4;
          f.vz += fz * 4.4;
          this.performAttack(f, false);
          this.strikeRocketBallFromAttack(f, false);

          if (sw?.id === 'plasma_katana' || sw?.id === 'frostbite_claymore') {
            const waveSpd = 32;
            this.projectiles.push({
              id: `proj_${this.nextProjId++}`,
              ownerId: f.id,
              kind: sw.id === 'frostbite_claymore' ? 'frost_bullet' : 'plasma_wave',
              team: f.team,
              x: f.x + fx * 1.4,
              z: f.z + fz * 1.4,
              vx: fx * waveSpd,
              vz: fz * waveSpd,
              damage: Math.round(f.attackPower * 0.28),
              life: 0.34,
              facing: f.facing,
            });
          }
        }
      }
    } else {
      // Ice friction while sliding stunned
      const friction = Math.exp(-3.6 * dt);
      f.vx *= friction;
      f.vz *= friction;
    }

    // Subtle ice drag when idle (skip while Rocket Boosting)
    if (moveLen < 0.05 && f.dashTimer <= 0 && !f.boosting) {
      const drag = Math.exp(-5.4 * dt);
      f.vx *= drag;
      f.vz *= drag;
    }

    f.x += f.vx * dt;
    f.z += f.vz * dt;

    // Collide against alive resource nodes
    for (const res of this.resources) {
      if (!res.alive) continue;
      const dx = f.x - res.x;
      const dz = f.z - res.z;
      const minD = res.radius + 0.72;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        f.x = res.x + (dx / d) * minD;
        f.z = res.z + (dz / d) * minD;
      }
    }

    // Clamp to circular icy arena plateau
    const r = Math.hypot(f.x, f.z);
    if (r > ARENA_RADIUS - 1.2) {
      const scale = (ARENA_RADIUS - 1.2) / r;
      f.x *= scale;
      f.z *= scale;
      f.vx *= -0.3;
      f.vz *= -0.3;
    }
  }

  private performHeroSpecial(f: FighterState): void {
    const preset = getHeroPreset(f.style, f.customHero);
    const effectiveStyle =
      f.style === 'custom' ? (f.customHero?.specialStyle ?? 'viking') : f.style;
    const fx = Math.sin(f.facing);
    const fz = Math.cos(f.facing);

    this.emitEvent({
      type: 'hero_special',
      x: f.x,
      z: f.z,
      actorId: f.id,
      team: f.team,
      heroStyle: effectiveStyle,
      phraseFa: preset.specialPhraseFa,
    });

    if (effectiveStyle === 'viking') {
      f.swingTimer = 0.36;
      f.swingCombo = 2;
      const spd = 27;
      this.projectiles.push({
        id: `proj_${this.nextProjId++}`,
        ownerId: f.id,
        kind: 'brick',
        team: f.team,
        x: f.x + fx * 1.3,
        z: f.z + fz * 1.3,
        vx: fx * spd,
        vz: fz * spd,
        damage: Math.round(f.attackPower * 2.0),
        life: 0.72,
        splashRadius: 5.0,
        facing: f.facing,
      });
    } else if (effectiveStyle === 'crown') {
      f.smashTimer = 0.56;
      const bulletCount = 12;
      const spd = 28;
      const dmg = Math.round(f.attackPower * 1.1);
      for (let i = 0; i < bulletCount; i++) {
        const ang = f.facing + (i / bulletCount) * Math.PI * 2;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'bullet',
          team: f.team,
          x: f.x + bx * 1.1,
          z: f.z + bz * 1.1,
          vx: bx * spd,
          vz: bz * spd,
          damage: dmg,
          life: 0.24,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'ushanka') {
      f.swingTimer = 0.36;
      f.swingCombo = 0;
      const spd = 25;
      this.projectiles.push({
        id: `proj_${this.nextProjId++}`,
        ownerId: f.id,
        kind: 'pigeon',
        team: f.team,
        x: f.x + fx * 1.3,
        z: f.z + fz * 1.3,
        vx: fx * spd,
        vz: fz * spd,
        damage: Math.round(f.attackPower * 1.85),
        life: 0.82,
        splashRadius: 3.4,
        facing: f.facing,
      });
    } else if (effectiveStyle === 'commander') {
      f.swingTimer = 0.34;
      f.swingCombo = 1;
      const spd = 34;
      const angles = [-0.22, 0, 0.22];
      const dmg = Math.round(f.attackPower * 1.35);
      for (const offset of angles) {
        const ang = f.facing + offset;
        const dx = Math.sin(ang);
        const dz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'dagger',
          team: f.team,
          x: f.x + dx * 1.2,
          z: f.z + dz * 1.2,
          vx: dx * spd,
          vz: dz * spd,
          damage: dmg,
          life: 0.48,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'butcher') {
      f.swingTimer = 0.38;
      f.swingCombo = 2;
      const spd = 24;
      this.projectiles.push({
        id: `proj_${this.nextProjId++}`,
        ownerId: f.id,
        kind: 'cleaver_proj',
        team: f.team,
        x: f.x + fx * 1.35,
        z: f.z + fz * 1.35,
        vx: fx * spd,
        vz: fz * spd,
        damage: Math.round(f.attackPower * 2.0),
        life: 0.72,
        splashRadius: 4.6,
        facing: f.facing,
      });
    } else if (effectiveStyle === 'zoleikha') {
      f.swingTimer = 0.34;
      f.swingCombo = 0;
      const spd = 29;
      this.projectiles.push({
        id: `proj_${this.nextProjId++}`,
        ownerId: f.id,
        kind: 'scissor_wave',
        team: f.team,
        x: f.x + fx * 1.3,
        z: f.z + fz * 1.3,
        vx: fx * spd,
        vz: fz * spd,
        damage: Math.round(f.attackPower * 1.85),
        life: 0.65,
        splashRadius: 3.8,
        facing: f.facing,
      });
    } else if (effectiveStyle === 'rostam') {
      // Rostam's Volcanic Triple Flame Wave!
      f.swingTimer = 0.4;
      f.swingCombo = 2;
      const spd = 29;
      for (const off of [-0.24, 0, 0.24]) {
        const ang = f.facing + off;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'flame_bolt',
          team: f.team,
          x: f.x + bx * 1.4,
          z: f.z + bz * 1.4,
          vx: bx * spd,
          vz: bz * spd,
          damage: Math.round(f.attackPower * 1.5),
          life: 0.58,
          splashRadius: 3.4,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'shahin') {
      // Equalized Precision Shot: balanced 1.9x attackPower matching all other heroes' specials!
      f.swingTimer = 0.36;
      const spd = 56;
      this.projectiles.push({
        id: `proj_${this.nextProjId++}`,
        ownerId: f.id,
        kind: 'sniper_beam',
        team: f.team,
        x: f.x + fx * 1.4,
        z: f.z + fz * 1.4,
        vx: fx * spd,
        vz: fz * spd,
        damage: Math.round(f.attackPower * 1.9),
        life: 0.72,
        facing: f.facing,
        halfHealthSpecial: false,
        piercing: false,
      });
    } else if (effectiveStyle === 'gholam') {
      // Gholam's Giant Explosive Hellfire Magma Ball!
      f.swingTimer = 0.42;
      f.swingCombo = 2;
      const spd = 25;
      this.projectiles.push({
        id: `proj_${this.nextProjId++}`,
        ownerId: f.id,
        kind: 'magma_ball',
        team: f.team,
        x: f.x + fx * 1.5,
        z: f.z + fz * 1.5,
        vx: fx * spd,
        vz: fz * spd,
        damage: Math.round(f.attackPower * 2.1),
        life: 0.82,
        splashRadius: 5.5,
        facing: f.facing,
      });
    } else if (effectiveStyle === 'parisa') {
      // Parisa's Phantom Triple Shadow Slash + Speed Dash!
      f.swingTimer = 0.34;
      f.hasteTimer = Math.max(f.hasteTimer, 2.5);
      const spd = 35;
      for (const off of [-0.26, 0, 0.26]) {
        const ang = f.facing + off;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'plasma_wave',
          team: f.team,
          x: f.x + bx * 1.3,
          z: f.z + bz * 1.3,
          vx: bx * spd,
          vz: bz * spd,
          damage: Math.round(f.attackPower * 1.4),
          life: 0.45,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'pir_jadoo') {
      // Pir Jadoogar's 6-Way Arcane Storm Bolts!
      f.smashTimer = 0.52;
      const spd = 32;
      for (let i = 0; i < 6; i++) {
        const ang = f.facing + (i / 6) * Math.PI * 2;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'arcane_bolt',
          team: f.team,
          x: f.x + bx * 1.3,
          z: f.z + bz * 1.3,
          vx: bx * spd,
          vz: bz * spd,
          damage: Math.round(f.attackPower * 1.55),
          life: 0.58,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'cyrus') {
      // Cyrus the Great: Golden Achaemenid Triple Wave + Royal Stamina Surge!
      f.swingTimer = 0.4;
      f.swingCombo = 2;
      f.stamina = Math.min(f.maxStamina, f.stamina + 25);
      const spd = 33;
      for (const off of [-0.25, 0, 0.25]) {
        const ang = f.facing + off;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'plasma_wave',
          team: f.team,
          x: f.x + bx * 1.4,
          z: f.z + bz * 1.4,
          vx: bx * spd,
          vz: bz * spd,
          damage: Math.round(f.attackPower * 1.55),
          life: 0.55,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'bahram') {
      // Bahram Gur: Royal Triple Precision Volley + Hunter Haste!
      f.swingTimer = 0.34;
      f.hasteTimer = Math.max(f.hasteTimer, 2.2);
      const spd = 54;
      for (const off of [-0.14, 0, 0.14]) {
        const ang = f.facing + off;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'sniper_beam',
          team: f.team,
          x: f.x + bx * 1.4,
          z: f.z + bz * 1.4,
          vx: bx * spd,
          vz: bz * spd,
          damage: Math.round(f.attackPower * 1.35),
          life: 0.62,
          facing: ang,
          piercing: false,
        });
      }
    } else if (effectiveStyle === 'soghra') {
      // Soghra: Twin Fiery Cleavers Whirlwind!
      f.smashTimer = 0.5;
      const spd = 30;
      for (const off of [-0.22, 0.22]) {
        const ang = f.facing + off;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'cleaver_proj',
          team: f.team,
          x: f.x + bx * 1.35,
          z: f.z + bz * 1.35,
          vx: bx * spd,
          vz: bz * spd,
          damage: Math.round(f.attackPower * 1.7),
          life: 0.68,
          splashRadius: 3.8,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'simorgh') {
      // LEGENDARY Simorgh: 6-Way Solar Phoenix Nova + Self-Renewal!
      f.smashTimer = 0.56;
      f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.12));
      const spd = 33;
      for (let i = 0; i < 6; i++) {
        const ang = f.facing + (i / 6) * Math.PI * 2;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'flame_bolt',
          team: f.team,
          x: f.x + bx * 1.4,
          z: f.z + bz * 1.4,
          vx: bx * spd,
          vz: bz * spd,
          damage: Math.round(f.attackPower * 1.65),
          life: 0.62,
          splashRadius: 3.4,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'zahhak') {
      // LEGENDARY Zahhak: Giant Obsidian Core + Twin Flanking Shadow Serpents!
      f.swingTimer = 0.44;
      f.swingCombo = 2;
      this.projectiles.push({
        id: `proj_${this.nextProjId++}`,
        ownerId: f.id,
        kind: 'magma_ball',
        team: f.team,
        x: f.x + fx * 1.5,
        z: f.z + fz * 1.5,
        vx: fx * 26,
        vz: fz * 26,
        damage: Math.round(f.attackPower * 1.85),
        life: 0.78,
        splashRadius: 5.0,
        facing: f.facing,
      });
      for (const off of [-0.32, 0.32]) {
        const ang = f.facing + off;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'arcane_bolt',
          team: f.team,
          x: f.x + bx * 1.35,
          z: f.z + bz * 1.35,
          vx: bx * 34,
          vz: bz * 34,
          damage: Math.round(f.attackPower * 1.25),
          life: 0.64,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'arash') {
      // LEGENDARY Arash the Archer: Piercing Celestial Border-Forging Arrow + Flanking Starlight Bolts!
      f.swingTimer = 0.36;
      const spd = 62;
      this.projectiles.push({
        id: `proj_${this.nextProjId++}`,
        ownerId: f.id,
        kind: 'sniper_beam',
        team: f.team,
        x: f.x + fx * 1.45,
        z: f.z + fz * 1.45,
        vx: fx * spd,
        vz: fz * spd,
        damage: Math.round(f.attackPower * 2.05),
        life: 0.78,
        facing: f.facing,
        piercing: true,
      });
      for (const off of [-0.18, 0.18]) {
        const ang = f.facing + off;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'arcane_bolt',
          team: f.team,
          x: f.x + bx * 1.3,
          z: f.z + bz * 1.3,
          vx: bx * 44,
          vz: bz * 44,
          damage: Math.round(f.attackPower * 1.15),
          life: 0.56,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'farhad_kuh') {
      // EPIC Farhad the Mountain-Carver: Seismic Ground Shatter + Triple Boulder Burst!
      f.smashTimer = 0.62;
      this.performAttack(f, true);
      for (const off of [-0.34, 0, 0.34]) {
        const ang = f.facing + off;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'magma_ball',
          team: f.team,
          x: f.x + bx * 1.4,
          z: f.z + bz * 1.4,
          vx: bx * 27,
          vz: bz * 27,
          damage: Math.round(f.attackPower * 1.45),
          life: 0.62,
          splashRadius: 3.4,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'kaveh_ahan') {
      // EPIC Kaveh the Blacksmith: Molten Anvil Slam + 4-Way Forge Flame Sparks + Fury!
      f.smashTimer = 0.58;
      f.berserkTimer = Math.max(f.berserkTimer, 2.2);
      this.performAttack(f, true);
      for (let i = 0; i < 4; i++) {
        const ang = f.facing + (i * Math.PI) / 2;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'flame_bolt',
          team: f.team,
          x: f.x + bx * 1.35,
          z: f.z + bz * 1.35,
          vx: bx * 32,
          vz: bz * 32,
          damage: Math.round(f.attackPower * 1.4),
          life: 0.56,
          splashRadius: 2.8,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'gordafarid') {
      // EPIC Gordafarid: Swift Crimson Spear Lunge + Triple Piercing Javelins!
      f.swingTimer = 0.36;
      f.hasteTimer = Math.max(f.hasteTimer, 2.4);
      f.vx += fx * 15;
      f.vz += fz * 15;
      for (const off of [-0.22, 0, 0.22]) {
        const ang = f.facing + off;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'sniper_beam',
          team: f.team,
          x: f.x + bx * 1.35,
          z: f.z + bz * 1.35,
          vx: bx * 52,
          vz: bz * 52,
          damage: Math.round(f.attackPower * 1.45),
          life: 0.58,
          facing: ang,
          piercing: true,
        });
      }
    } else if (effectiveStyle === 'esfandiar') {
      // LEGENDARY Esfandiar the Invincible: Golden Brass Shield Invulnerability + 6-Way Solar Radiance!
      f.smashTimer = 0.55;
      f.invulnTimer = Math.max(f.invulnTimer, 1.5);
      f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.14));
      for (let i = 0; i < 6; i++) {
        const ang = f.facing + (i / 6) * Math.PI * 2;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'arcane_bolt',
          team: f.team,
          x: f.x + bx * 1.4,
          z: f.z + bz * 1.4,
          vx: bx * 36,
          vz: bz * 36,
          damage: Math.round(f.attackPower * 1.6),
          life: 0.62,
          splashRadius: 3.1,
          facing: ang,
        });
      }
    } else if (effectiveStyle === 'sohrab') {
      // LEGENDARY Sohrab: Twin Piercing Crescent Waves + Lightning Sprint!
      f.swingTimer = 0.36;
      f.hasteTimer = Math.max(f.hasteTimer, 2.5);
      for (const off of [-0.14, 0.14]) {
        const ang = f.facing + off;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'sniper_beam',
          team: f.team,
          x: f.x + bx * 1.4,
          z: f.z + bz * 1.4,
          vx: bx * 58,
          vz: bz * 58,
          damage: Math.round(f.attackPower * 1.8),
          life: 0.68,
          facing: ang,
          piercing: true,
        });
      }
    } else if (effectiveStyle === 'div_sefid') {
      // LEGENDARY White Demon of Mazandaran: Colossal Frost Quake + 8-Way Blizzard Nova!
      f.smashTimer = 0.64;
      f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.1));
      this.performAttack(f, true);
      for (let i = 0; i < 8; i++) {
        const ang = f.facing + (i / 8) * Math.PI * 2;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        this.projectiles.push({
          id: `proj_${this.nextProjId++}`,
          ownerId: f.id,
          kind: 'frost_bullet',
          team: f.team,
          x: f.x + bx * 1.45,
          z: f.z + bz * 1.45,
          vx: bx * 38,
          vz: bz * 38,
          damage: Math.round(f.attackPower * 1.55),
          life: 0.6,
          splashRadius: 2.6,
          facing: ang,
        });
      }
    } else {
      f.smashTimer = 0.62;
      this.performAttack(f, true);
    }
  }

  private performAttack(attacker: FighterState, isSmash: boolean): void {
    const weapon = getHeroPreset(attacker.style, attacker.customHero).weapon;
    const sw = getSpecialWeaponPreset(attacker.specialWeaponId);
    const reach =
      (isSmash ? 4.35 : weapon === 'cleaver' ? 3.95 : weapon === 'knife' ? 3.45 : 3.75) +
      (sw?.rangeBonus ?? 0);
    const baseMul =
      isSmash ? 1.75 : weapon === 'cleaver' ? 1.04 : weapon === 'scissors' ? 1.0 : weapon === 'knife' ? 0.98 : 1.0;
    const weaponMul = isSmash ? baseMul : sw ? sw.damageMultiplier : baseMul;
    const damage = Math.round(attacker.attackPower * weaponMul);
    const knockback = isSmash ? 23 : sw?.id === 'thunder_hammer' ? 15 : weapon === 'cleaver' ? 13.5 : 12.5;
    const fx = Math.sin(attacker.facing);
    const fz = Math.cos(attacker.facing);

    if (isSmash) {
      this.emitEvent({
        type: 'smash',
        x: attacker.x,
        z: attacker.z,
        actorId: attacker.id,
        team: attacker.team,
      });
    }

    const hitConeDot = isSmash ? -1.1 : 0.12;
    let totalLifesteal = 0;
    let landedAny = false;

    // Mystic damage modifiers (Invisibility Backstab Crit, Berserk Fury, Crippled Weakness)
    let atkMod = 1.0;
    if (attacker.invisTimer > 0) {
      atkMod *= 1.5;
      attacker.invisTimer = 0;
    }
    if (attacker.berserkTimer > 0) {
      atkMod *= 1.45;
    }
    if (attacker.crippledTimer > 0) {
      atkMod *= 0.55;
    }
    const effectiveDamage = Math.max(1, Math.round(damage * atkMod));

    // 1. Hit enemy fighters
    for (const target of this.fighters) {
      if (
        !target.alive ||
        target.team === attacker.team ||
        target.invulnTimer > 0 ||
        target.flyTimer > 0
      ) {
        continue;
      }
      const dx = target.x - attacker.x;
      const dz = target.z - attacker.z;
      const d = Math.hypot(dx, dz);
      if (d > reach + 0.75) continue;
      const nx = d > 0.01 ? dx / d : fx;
      const nz = d > 0.01 ? dz / d : fz;
      const dot = nx * fx + nz * fz;
      if (dot < hitConeDot && d > 1.35) continue;

      // Apply Berserk & Equipped Shield/Armor defense + thorns reflect!
      let rawHit = effectiveDamage;
      if (sw?.id === 'shadow_scimitar' && ((attacker.hitCounter ?? 0) + 1) % 4 === 0) {
        rawHit = Math.round(rawHit * 1.35);
      } else if (sw?.id === 'astral_katana' && ((attacker.hitCounter ?? 0) + 1) % 3 === 0) {
        rawHit = Math.round(rawHit * 1.4);
      }
      const dealtDamage = this.applyArmorDefense(target, rawHit, attacker);
      target.hp -= dealtDamage;
      target.hitFlashTimer = 0.18;
      if (target.berserkTimer <= 0) {
        target.vx += nx * knockback;
        target.vz += nz * knockback;
        if (isSmash) {
          target.stunTimer = Math.max(target.stunTimer, 0.55);
        }
      }
      // Special Sword & Heavy on-hit perks
      if (sw?.id === 'inferno_blade' || sw?.id === 'solar_halberd' || sw?.id === 'dragon_glaive') {
        target.burnTimer = Math.max(target.burnTimer, 2.7);
        this.burnState.set(target.id, { ownerId: attacker.id, accum: 0 });
      } else if (sw?.id === 'frostbite_claymore' || sw?.id === 'storm_axe') {
        target.slowTimer = Math.max(target.slowTimer ?? 0, 2.2);
        if (sw?.id === 'storm_axe') {
          this.emitEvent({
            type: 'thunder_strike',
            x: target.x,
            z: target.z,
            actorId: attacker.id,
            targetId: target.id,
            team: attacker.team,
          });
        }
      } else if (sw?.id === 'chrono_blade') {
        target.slowTimer = Math.max(target.slowTimer ?? 0, 2.5);
        attacker.hasteTimer = Math.max(attacker.hasteTimer, 1.15);
      } else if (sw?.id === 'void_greatsword') {
        target.slowTimer = Math.max(target.slowTimer ?? 0, 2.2);
        if (target.berserkTimer <= 0) {
          target.vx -= nx * 6.5;
          target.vz -= nz * 6.5;
        }
      } else if (
        sw?.id === 'shadow_scimitar' ||
        sw?.id === 'cyber_chainsaw' ||
        sw?.id === 'astral_katana'
      ) {
        target.bleedTimer = Math.max(target.bleedTimer, 2.6);
        this.bleedState.set(target.id, { ownerId: attacker.id, accum: 0 });
      }
      landedAny = true;
      if (sw?.id === 'vampire_scythe') {
        totalLifesteal += Math.max(6, Math.round(dealtDamage * 0.14));
      } else if (sw?.id === 'dragon_glaive') {
        totalLifesteal += Math.max(5, Math.round(dealtDamage * 0.12));
      } else if (sw?.id === 'cyber_chainsaw') {
        totalLifesteal += Math.max(5, Math.round(dealtDamage * 0.1));
      }

      const word = isSmash
        ? COMIC_SMASH_WORDS[Math.floor(this.rand() * COMIC_SMASH_WORDS.length)]
        : COMIC_HIT_WORDS[Math.floor(this.rand() * COMIC_HIT_WORDS.length)];

      this.emitEvent({
        type: 'hit',
        x: target.x,
        z: target.z,
        actorId: attacker.id,
        targetId: target.id,
        damage: dealtDamage,
        comicWord: word,
        team: attacker.team,
      });

      if (target.hp <= 0) {
        this.handleFighterDefeated(attacker, target);
      }
    }

    // 2. Hit NPCs
    for (const npc of this.npcs) {
      if (!npc.alive) continue;
      const dx = npc.x - attacker.x;
      const dz = npc.z - attacker.z;
      const d = Math.hypot(dx, dz);
      if (d > reach + npc.radius) continue;
      const nx = d > 0.01 ? dx / d : fx;
      const nz = d > 0.01 ? dz / d : fz;
      const dot = nx * fx + nz * fz;
      if (dot < hitConeDot && d > npc.radius + 0.9) continue;

      npc.hp -= damage;
      npc.hitFlashTimer = 0.18;
      npc.vx += nx * (knockback * 0.75);
      npc.vz += nz * (knockback * 0.75);
      landedAny = true;
      if (sw?.id === 'vampire_scythe') {
        totalLifesteal += Math.max(3, Math.round(damage * 0.22));
      }

      const word = COMIC_HIT_WORDS[Math.floor(this.rand() * COMIC_HIT_WORDS.length)];
      this.emitEvent({
        type: 'hit',
        x: npc.x,
        z: npc.z,
        actorId: attacker.id,
        targetId: npc.id,
        damage,
        comicWord: word,
        npcKind: npc.kind,
        team: attacker.team,
      });

      if (npc.hp <= 0) {
        this.handleNpcDefeated(attacker, npc);
      }
    }

    // Vampire Scythe Lifesteal heal
    if (totalLifesteal > 0 && attacker.alive) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + totalLifesteal);
      this.emitEvent({
        type: 'lifesteal',
        x: attacker.x,
        z: attacker.z,
        actorId: attacker.id,
        amount: totalLifesteal,
        team: attacker.team,
      });
    }

    // Thunder Hammer every-3rd-hit Chain Lightning AoE!
    if (sw?.id === 'thunder_hammer' && !isSmash && landedAny) {
      attacker.hitCounter = (attacker.hitCounter ?? 0) + 1;
      if (attacker.hitCounter >= 3) {
        attacker.hitCounter = 0;
        const strikeX = attacker.x + fx * 2.4;
        const strikeZ = attacker.z + fz * 2.4;
        const boltDmg = Math.round(attacker.attackPower * 0.35);
        this.emitEvent({
          type: 'thunder_strike',
          x: strikeX,
          z: strikeZ,
          actorId: attacker.id,
          damage: boltDmg,
          comicWord: 'صاعقه!',
          team: attacker.team,
        });
        for (const target of this.fighters) {
          if (!target.alive || target.team === attacker.team || target.invulnTimer > 0) continue;
          if (distSq(strikeX, strikeZ, target.x, target.z) <= 4.4 * 4.4) {
            target.hp -= boltDmg;
            target.stunTimer = Math.max(target.stunTimer, 0.45);
            target.hitFlashTimer = 0.24;
            if (target.hp <= 0) this.handleFighterDefeated(attacker, target);
          }
        }
        for (const npc of this.npcs) {
          if (!npc.alive) continue;
          if (distSq(strikeX, strikeZ, npc.x, npc.z) <= (5.4 + npc.radius) ** 2) {
            npc.hp -= boltDmg;
            npc.hitFlashTimer = 0.25;
            if (npc.hp <= 0) this.handleNpcDefeated(attacker, npc);
          }
        }
      }
    }

    // 3. Whack map resources (Trees, Iron Ore Rocks, Sudo Crystals)
    for (const res of this.resources) {
      if (!res.alive) continue;
      const dx = res.x - attacker.x;
      const dz = res.z - attacker.z;
      const d = Math.hypot(dx, dz);
      if (d > reach + res.radius) continue;
      const nx = d > 0.01 ? dx / d : fx;
      const nz = d > 0.01 ? dz / d : fz;
      const dot = nx * fx + nz * fz;
      if (dot < hitConeDot && d > res.radius + 0.9) continue;

      res.hp -= damage;
      res.hitWobble = 1.0;

      // Immediate small chip Sudo on each hit
      const chipSudo = res.kind === 'crystal' ? 5 : res.kind === 'iron' ? 3 : 2;
      this.grantSudo(attacker, chipSudo);

      this.emitEvent({
        type: 'hit',
        x: res.x,
        z: res.z,
        actorId: attacker.id,
        targetId: res.id,
        damage,
        amount: chipSudo,
        resourceKind: res.kind,
        team: attacker.team,
      });

      if (res.hp <= 0) {
        res.alive = false;
        res.respawnTimer = res.kind === 'crystal' ? 28 : res.kind === 'iron' ? 24 : 20;
        this.grantSplitSudo(attacker, res.sudoReward, 'resource_broken', res.x, res.z, {
          resourceKind: res.kind,
        });
      }
    }
  }

  private executeDashSuperAttack(attacker: FighterState): void {
    attacker.dashStrikeTimer = 0.58;
    attacker.swingCooldown = Math.max(attacker.swingCooldown, 0.42);
    attacker.invulnTimer = Math.max(attacker.invulnTimer, 0.35);

    const fx = Math.sin(attacker.facing);
    const fz = Math.cos(attacker.facing);
    const hitX = attacker.x + fx * 1.5;
    const hitZ = attacker.z + fz * 1.5;
    const impactRadius = 5.4;
    const dmg = Math.round(attacker.attackPower * 1.9 * (attacker.berserkTimer > 0 ? 1.45 : 1));

    let primaryTargetId: string | undefined;
    let bestTargetDistSq = Infinity;

    for (const target of this.fighters) {
      if (!target.alive || target.team === attacker.team || target.invulnTimer > 0) continue;
      const dSq = distSq(hitX, hitZ, target.x, target.z);
      if (dSq > impactRadius * impactRadius) continue;

      target.hp -= dmg;
      target.hitFlashTimer = 0.28;
      target.stunTimer = Math.max(target.stunTimer, 0.6);

      const dx = target.x - attacker.x;
      const dz = target.z - attacker.z;
      const d = Math.max(0.01, Math.hypot(dx, dz));
      const kb = 23;
      target.vx += (dx / d) * kb;
      target.vz += (dz / d) * kb;

      if (dSq < bestTargetDistSq) {
        bestTargetDistSq = dSq;
        primaryTargetId = target.id;
      }

      if (target.hp <= 0) {
        this.handleFighterDefeated(attacker, target);
      }
    }

    for (const npc of this.npcs) {
      if (!npc.alive) continue;
      const dSq = distSq(hitX, hitZ, npc.x, npc.z);
      const r = impactRadius + npc.radius;
      if (dSq > r * r) continue;

      npc.hp -= dmg;
      npc.hitFlashTimer = 0.26;

      const dx = npc.x - attacker.x;
      const dz = npc.z - attacker.z;
      const d = Math.max(0.01, Math.hypot(dx, dz));
      npc.vx += (dx / d) * 18;
      npc.vz += (dz / d) * 18;

      if (!primaryTargetId) {
        primaryTargetId = npc.id;
      }

      if (npc.hp <= 0) {
        this.handleNpcDefeated(attacker, npc);
      }
    }

    this.emitEvent({
      type: 'dash_super_attack',
      x: hitX,
      z: hitZ,
      actorId: attacker.id,
      targetId: primaryTargetId,
      damage: dmg,
      team: attacker.team,
      comicWord: 'سوپر اتک! ⚡',
    });
  }

  private getTeammates(f: FighterState): FighterState[] {
    return this.fighters.filter((other) => other.team === f.team && other.id !== f.id);
  }

  private performMysticPower(f: FighterState): void {
    const heroPreset = getHeroPreset(f.style, f.customHero);
    const powerId = f.mysticPower ?? heroPreset.mysticPower;
    const preset = getMysticPowerPreset(powerId);
    const cdMul = f.cooldownBonusMult ?? 1;
    f.mysticCooldown = preset.cooldownSec * cdMul;
    f.mysticActiveTimer = preset.durationSec;

    this.emitEvent({
      type: 'mystic_cast',
      x: f.x,
      z: f.z,
      actorId: f.id,
      team: f.team,
      mysticPower: powerId,
      phraseFa: preset.phraseFa,
      comicWord: preset.shortNameFa,
    });

    if (powerId === 'invisibility') {
      f.invisTimer = preset.durationSec;
      return;
    }

    if (powerId === 'team_heal') {
      const selfHeal = Math.round(f.maxHp * 0.45);
      f.hp = Math.min(f.maxHp, f.hp + selfHeal);
      f.bleedTimer = 0;
      f.burnTimer = 0;
      f.crippledTimer = 0;
      f.slowTimer = 0;
      f.stunTimer = 0;
      this.emitEvent({
        type: 'team_heal',
        x: f.x,
        z: f.z,
        actorId: f.id,
        targetId: f.id,
        amount: selfHeal,
        team: f.team,
      });
      for (const mate of this.getTeammates(f)) {
        if (!mate.alive) continue;
        const mateHeal = Math.round(mate.maxHp * 0.45);
        mate.hp = Math.min(mate.maxHp, mate.hp + mateHeal);
        mate.bleedTimer = 0;
        mate.burnTimer = 0;
        mate.crippledTimer = 0;
        mate.slowTimer = 0;
        mate.stunTimer = 0;
        this.emitEvent({
          type: 'team_heal',
          x: mate.x,
          z: mate.z,
          actorId: f.id,
          targetId: mate.id,
          amount: mateHeal,
          team: f.team,
        });
      }
      return;
    }

    if (powerId === 'fiery_slap') {
      const fx = Math.sin(f.facing);
      const fz = Math.cos(f.facing);
      const slapDmg = Math.round(f.attackPower * 2.2);
      const reach = 7.8;
      this.emitEvent({
        type: 'fiery_slap',
        x: f.x + fx * 2.8,
        z: f.z + fz * 2.8,
        actorId: f.id,
        team: f.team,
        damage: slapDmg,
        comicWord: 'سیلی آتشین!',
      });
      for (const target of this.fighters) {
        if (!target.alive || target.team === f.team || target.invulnTimer > 0 || target.flyTimer > 0) continue;
        const dx = target.x - f.x;
        const dz = target.z - f.z;
        const d = Math.hypot(dx, dz);
        if (d > reach) continue;
        const nx = d > 0.05 ? dx / d : fx;
        const nz = d > 0.05 ? dz / d : fz;
        if (nx * fx + nz * fz < -0.15 && d > 2.2) continue;
        const dealt = target.berserkTimer > 0 ? Math.max(1, Math.round(slapDmg * 0.6)) : slapDmg;
        target.hp -= dealt;
        target.hitFlashTimer = 0.35;
        target.stunTimer = Math.max(target.stunTimer, 1.0);
        target.burnTimer = Math.max(target.burnTimer, 3.0);
        this.burnState.set(target.id, { ownerId: f.id, accum: 0 });
        target.vx += nx * 24;
        target.vz += nz * 24;
        if (target.hp <= 0) this.handleFighterDefeated(f, target);
      }
      for (const npc of this.npcs) {
        if (!npc.alive) continue;
        const dx = npc.x - f.x;
        const dz = npc.z - f.z;
        const d = Math.hypot(dx, dz);
        if (d > reach + npc.radius) continue;
        const nx = d > 0.05 ? dx / d : fx;
        const nz = d > 0.05 ? dz / d : fz;
        if (nx * fx + nz * fz < -0.15 && d > 2.4) continue;
        npc.hp -= slapDmg;
        npc.hitFlashTimer = 0.3;
        npc.vx += nx * 18;
        npc.vz += nz * 18;
        if (npc.hp <= 0) this.handleNpcDefeated(f, npc);
      }
      return;
    }

    if (powerId === 'cripple_enemies') {
      const pulseR = 15.5;
      const pulseDmg = Math.round(f.attackPower * 0.6);
      this.emitEvent({
        type: 'cripple_pulse',
        x: f.x,
        z: f.z,
        actorId: f.id,
        team: f.team,
        comicWord: 'کند شدی!',
      });
      for (const target of this.fighters) {
        if (!target.alive || target.team === f.team || target.invulnTimer > 0) continue;
        if (distSq(f.x, f.z, target.x, target.z) <= pulseR * pulseR) {
          target.crippledTimer = Math.max(target.crippledTimer, preset.durationSec);
          target.slowTimer = Math.max(target.slowTimer ?? 0, preset.durationSec);
          const dealt = target.berserkTimer > 0 ? Math.max(1, Math.round(pulseDmg * 0.6)) : pulseDmg;
          target.hp -= dealt;
          target.hitFlashTimer = 0.25;
          if (target.hp <= 0) this.handleFighterDefeated(f, target);
        }
      }
      return;
    }

    if (powerId === 'hyper_speed') {
      f.hasteTimer = preset.durationSec;
      f.slowTimer = 0;
      f.crippledTimer = 0;
      return;
    }

    if (powerId === 'angel_wings') {
      f.flyTimer = preset.durationSec;
      f.slowTimer = 0;
      f.stunTimer = 0;
      f.crippledTimer = 0;
      const fx = Math.sin(f.facing);
      const fz = Math.cos(f.facing);
      f.vx += fx * 14;
      f.vz += fz * 14;
      return;
    }

    if (powerId === 'blood_berserk') {
      f.berserkTimer = preset.durationSec;
      f.stunTimer = 0;
      f.slowTimer = 0;
      return;
    }
  }

  private grantSudo(fighter: FighterState, amount: number): void {
    if (amount <= 0) return;
    fighter.sudo += amount;
    fighter.totalSudoEarned += amount;
    this.teamSudo[fighter.team] += amount;

    // Every 100 Sudo -> Level Up with identical stepped HP & Attack progression for player and enemies!
    const targetLevel = 1 + Math.floor(fighter.totalSudoEarned / SUDO_PER_LEVEL);
    while (fighter.level < targetLevel) {
      fighter.level++;
      const prevMaxHp = fighter.maxHp;
      const hpUpgrade = this.upgradeHpBonus.get(fighter.id) ?? 0;
      const atkUpgrade = this.upgradeAttackBonus.get(fighter.id) ?? 0;
      const armorBonusHp = getArmorPreset(fighter.armorId)?.hpBonus ?? 0;
      const durMult = this.getEnemyDurabilityMult(fighter.isBot, fighter.team);
      const levelFraction = fighter.level > 1 ? Math.min(1, (fighter.level - 1) / 2) : 0;
      fighter.maxHp =
        Math.round((getTotalLevelHp(fighter.level) + Math.round(hpUpgrade * levelFraction)) * durMult) +
        armorBonusHp;
      const hpDelta = Math.max(getLevelHpGain(fighter.level), fighter.maxHp - prevMaxHp);
      fighter.maxStamina += 12;
      fighter.attackPower = getAttackForLevel(fighter.level) + Math.round(atkUpgrade * levelFraction);
      if (fighter.alive) {
        fighter.hp = Math.min(fighter.maxHp, fighter.hp + hpDelta + 120);
        fighter.stamina = Math.min(fighter.maxStamina, fighter.stamina + 45);
      }
      this.emitEvent({
        type: 'level_up',
        x: fighter.x,
        z: fighter.z,
        actorId: fighter.id,
        level: fighter.level,
        team: fighter.team,
      });
    }
  }

  private grantSplitSudo(
    killer: FighterState,
    totalReward: number,
    eventType: 'npc_killed' | 'resource_broken' | 'player_killed',
    x: number,
    z: number,
    extra: Partial<GameEvent> = {}
  ): void {
    const mates = this.getTeammates(killer);
    const totalTeammatePool = mates.length > 0 ? Math.floor(totalReward * 0.45) : 0;
    const eachMateShare = mates.length > 0 ? Math.max(1, Math.floor(totalTeammatePool / mates.length)) : 0;
    const killerShare = Math.max(1, totalReward - eachMateShare * mates.length);

    this.grantSudo(killer, killerShare);
    for (const mate of mates) {
      if (eachMateShare > 0) {
        this.grantSudo(mate, eachMateShare);
      }
    }

    const firstMate = mates[0];
    this.emitEvent({
      type: eventType,
      x,
      z,
      actorId: killer.id,
      teammateId: firstMate?.id,
      amount: killerShare,
      teammateAmount: eachMateShare,
      team: killer.team,
      ...extra,
    });
  }

  private handleNpcDefeated(killer: FighterState, npc: NpcState): void {
    npc.alive = false;
    npc.windupTimer = 0;
    npc.respawnTimer = npc.kind === 'yeti' ? 18 : npc.kind === 'snowman' ? 13 : 9.5;
    killer.npcKills++;

    // Exact 50/50 split between killer and teammate!
    this.grantSplitSudo(killer, npc.sudoReward, 'npc_killed', npc.x, npc.z, {
      targetId: npc.id,
      npcKind: npc.kind,
    });
  }

  private handleFighterDefeated(killer: FighterState, victim: FighterState): void {
    victim.alive = false;
    victim.hp = 0;
    victim.respawnTimer = this.ruleMode === 'capture_flag' ? 2.8 : 3.2;
    victim.stunTimer = 0;
    this.dropCarriedFlag(victim);
    killer.kills++;
    this.teamKills[killer.team]++;

    // Steal 35% of victim's carried Sudo (minimum 30 bounty)
    const stolen = Math.min(victim.sudo, Math.floor(victim.sudo * 0.35));
    victim.sudo = Math.max(0, victim.sudo - stolen);
    this.teamSudo[victim.team] = Math.max(0, this.teamSudo[victim.team] - Math.floor(stolen * 0.5));

    const instantBounty = 34 + Math.floor(stolen * 0.45);
    this.grantSplitSudo(killer, instantBounty, 'player_killed', victim.x, victim.z, {
      targetId: victim.id,
    });

    // Scatter remaining stolen Sudo as gleaming collectible coins on the battlefield!
    const coinCount = 5;
    const perCoin = Math.max(8, Math.floor((stolen * 0.55 + 24) / coinCount));
    for (let i = 0; i < coinCount; i++) {
      const a = (Math.PI * 2 * i) / coinCount + this.rand() * 0.6;
      this.drops.push({
        id: `drop_${this.nextDropId++}`,
        x: victim.x,
        z: victim.z,
        vx: Math.cos(a) * (8.5 + this.rand() * 4.5),
        vz: Math.sin(a) * (8.5 + this.rand() * 4.5),
        amount: perCoin,
        age: 0,
        fromTeam: victim.team,
      });
    }
  }

  private updateNpc(npc: NpcState, dt: number): void {
    npc.hitFlashTimer = Math.max(0, npc.hitFlashTimer - dt);
    npc.attackCooldown = Math.max(0, npc.attackCooldown - dt);

    if (!npc.alive) {
      npc.respawnTimer -= dt;
      if (npc.respawnTimer <= 0) {
        npc.alive = true;
        npc.hp = npc.maxHp;
        npc.x = npc.homeX;
        npc.z = npc.homeZ;
        npc.vx = 0;
        npc.vz = 0;
        npc.windupTimer = 0;
      }
      return;
    }

    // Find closest living fighter within aggro range
    const isHeavyNpc =
      npc.kind === 'yeti' ||
      npc.kind === 'grizzly' ||
      npc.kind === 'sand_golem' ||
      npc.kind === 'storm_golem';
    const aggroRange =
      npc.kind === 'demon'
        ? 18.5
        : isHeavyNpc
          ? 13.5
          : npc.kind === 'lion' || npc.kind === 'polar_bear' || npc.kind === 'skeleton'
            ? 12.8
            : 10.6;
    let target: FighterState | null = null;
    let bestD2 = aggroRange * aggroRange;
    for (const f of this.fighters) {
      if (!f.alive || f.invisTimer > 0) continue;
      const d2 = distSq(npc.x, npc.z, f.x, f.z);
      if (d2 < bestD2) {
        bestD2 = d2;
        target = f;
      }
    }

    // If winding up a telegraphed attack
    if (npc.windupTimer > 0) {
      npc.windupTimer -= dt;
      npc.vx *= Math.exp(-8 * dt);
      npc.vz *= Math.exp(-8 * dt);
      if (npc.windupTimer <= 0) {
        // Demon shoots fiery fireball toward target!
        if (npc.kind === 'demon') {
          const fx = Math.sin(npc.facing);
          const fz = Math.cos(npc.facing);
          const spd = 22;
          this.projectiles.push({
            id: `proj_${this.nextProjId++}`,
            ownerId: npc.id,
            kind: 'fireball',
            x: npc.x + fx * 1.4,
            z: npc.z + fz * 1.4,
            vx: fx * spd,
            vz: fz * spd,
            damage: npc.attackPower,
            life: 1.5,
            facing: npc.facing,
          });
          this.emitEvent({
            type: 'fireball_cast',
            x: npc.x,
            z: npc.z,
            actorId: npc.id,
          });
          npc.attackCooldown = 2.5;
        } else {
          // Melee NPC strike!
          const hitRadius = isHeavyNpc ? 4.8 : npc.radius + 2.2;
          if (isHeavyNpc) {
            this.emitEvent({ type: 'yeti_slam', x: npc.x, z: npc.z, actorId: npc.id });
          }
          for (const f of this.fighters) {
            if (!f.alive || f.invulnTimer > 0) continue;
            const dx = f.x - npc.x;
            const dz = f.z - npc.z;
            const d = Math.hypot(dx, dz);
            if (d <= hitRadius) {
              f.hp -= npc.attackPower;
              f.hitFlashTimer = 0.22;
              const nx = d > 0.01 ? dx / d : Math.sin(npc.facing);
              const nz = d > 0.01 ? dz / d : Math.cos(npc.facing);
              f.vx += nx * (isHeavyNpc ? 19 : 12);
              f.vz += nz * (isHeavyNpc ? 19 : 12);
              if (isHeavyNpc) {
                f.stunTimer = Math.max(f.stunTimer, 0.4);
              }
              this.emitEvent({
                type: 'hit',
                x: f.x,
                z: f.z,
                actorId: npc.id,
                targetId: f.id,
                damage: npc.attackPower,
                comicWord: 'آخ!',
              });
              if (f.hp <= 0) {
                f.alive = false;
                f.hp = 0;
                f.respawnTimer = 4.2;
                this.emitEvent({
                  type: 'player_killed',
                  x: f.x,
                  z: f.z,
                  actorId: npc.id,
                  targetId: f.id,
                });
              }
            }
          }
          npc.attackCooldown = isHeavyNpc ? 2.65 : 1.85;
        }
      }
    } else if (target) {
      const dx = target.x - npc.x;
      const dz = target.z - npc.z;
      const d = Math.hypot(dx, dz);
      npc.facing = Math.atan2(dx, dz);

      const attackRange =
        npc.kind === 'demon'
          ? 13.5
          : isHeavyNpc
            ? 3.5
            : npc.radius + 1.6;
      if (d <= attackRange && npc.attackCooldown <= 0) {
        npc.windupTimer = npc.kind === 'demon' ? 0.68 : isHeavyNpc ? 0.85 : 0.56;
      } else if (d > (npc.kind === 'demon' ? 9.5 : attackRange * 0.85)) {
        const speed =
          npc.kind === 'lion'
            ? 6.3
            : npc.kind === 'skeleton'
              ? 5.6
              : npc.kind === 'penguin'
                ? 5.3
                : npc.kind === 'gingerbread'
                  ? 5.1
                  : npc.kind === 'demon'
                    ? 4.9
                    : npc.kind === 'polar_bear'
                      ? 5.1
                      : 4.3;
        npc.vx += ((dx / Math.max(0.1, d)) * speed - npc.vx) * Math.min(1, dt * 6);
        npc.vz += ((dz / Math.max(0.1, d)) * speed - npc.vz) * Math.min(1, dt * 6);
      }
    } else if (npc.kind === 'skeleton') {
      // Wandering Skeletons patrol continuously across the graveyard!
      let w = this.skeletonWander.get(npc.id);
      if (!w) {
        w = { angle: this.rand() * Math.PI * 2, timer: 1.5 + this.rand() * 2.5 };
        this.skeletonWander.set(npc.id, w);
      }
      w.timer -= dt;
      const distHome = Math.hypot(npc.x - npc.homeX, npc.z - npc.homeZ);
      if (distHome > 16) {
        w.angle = Math.atan2(npc.homeX - npc.x, npc.homeZ - npc.z) + (this.rand() - 0.5) * 0.6;
        w.timer = 2.0 + this.rand() * 2.0;
      } else if (w.timer <= 0) {
        w.angle = this.rand() * Math.PI * 2;
        w.timer = 2.0 + this.rand() * 2.8;
      }
      const roamSpeed = 3.2;
      const targetVx = Math.sin(w.angle) * roamSpeed;
      const targetVz = Math.cos(w.angle) * roamSpeed;
      npc.vx += (targetVx - npc.vx) * Math.min(1, dt * 4);
      npc.vz += (targetVz - npc.vz) * Math.min(1, dt * 4);
      npc.facing = w.angle;
    } else {
      // Return gently toward home camp
      const dx = npc.homeX - npc.x;
      const dz = npc.homeZ - npc.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.2) {
        npc.facing = Math.atan2(dx, dz);
        npc.vx += ((dx / d) * 3.8 - npc.vx) * Math.min(1, dt * 4);
        npc.vz += ((dz / d) * 3.8 - npc.vz) * Math.min(1, dt * 4);
      } else {
        npc.vx *= Math.exp(-6 * dt);
        npc.vz *= Math.exp(-6 * dt);
      }
    }

    npc.x += npc.vx * dt;
    npc.z += npc.vz * dt;

    // Leash near home camp (wandering skeletons enjoy a wider graveyard patrol radius!)
    const maxLeash = npc.kind === 'skeleton' ? 21 : 15;
    const hd = Math.hypot(npc.x - npc.homeX, npc.z - npc.homeZ);
    if (hd > maxLeash) {
      npc.x = npc.homeX + ((npc.x - npc.homeX) / hd) * maxLeash;
      npc.z = npc.homeZ + ((npc.z - npc.homeZ) / hd) * maxLeash;
    }
  }

  private updateHooks(dt: number): void {
    for (let i = this.hooks.length - 1; i >= 0; i--) {
      const h = this.hooks[i];
      const owner = this.fighters.find((f) => f.id === h.ownerId);
      if (!owner || !owner.alive) {
        this.hooks.splice(i, 1);
        continue;
      }

      if (!h.returning) {
        h.life -= dt;
        h.x += h.vx * dt;
        h.z += h.vz * dt;

        // Check enemy fighter catch (generous catch radius + Elemental Hook Upgrade effects!)
        const hPreset = getHookUpgradePreset(h.hookKind);
        const dmgMult = hPreset?.damageMult ?? 0.65;
        const stunDur = hPreset?.stunSec ?? 0.7;

        let caught = false;
        for (const target of this.fighters) {
          if (
            !target.alive ||
            target.team === h.team ||
            target.invulnTimer > 0 ||
            target.flyTimer > 0
          ) {
            continue;
          }
          const catchR = h.hookKind === 'magic' ? 2.25 : 1.9;
          if (distSq(h.x, h.z, target.x, target.z) <= catchR * catchR) {
            h.returning = true;
            h.hookedTargetId = target.id;
            h.hookedIsNpc = false;
            h.life = 0.88;
            const dmg = this.applyArmorDefense(target, Math.round(owner.attackPower * dmgMult), owner);
            target.hp -= dmg;
            target.hitFlashTimer = 0.28;
            if (target.berserkTimer <= 0) {
              target.stunTimer = Math.max(target.stunTimer, stunDur);
            }

            let comic = 'گرفتمت!';
            if (h.hookKind === 'electric') {
              comic = 'شوک برقی!';
            } else if (h.hookKind === 'fire') {
              comic = 'قلاب آتشین!';
              target.burnTimer = Math.max(target.burnTimer, 3.5);
              this.burnState.set(target.id, { ownerId: owner.id, accum: 0 });
              const fireSplash = Math.round(owner.attackPower * 0.65);
              for (const other of this.fighters) {
                if (other.id === target.id || !other.alive || other.team === h.team || other.invulnTimer > 0) continue;
                if (distSq(target.x, target.z, other.x, other.z) <= 4.2 * 4.2) {
                  other.hp -= this.applyArmorDefense(other, fireSplash, owner);
                  other.burnTimer = Math.max(other.burnTimer, 2.5);
                  this.burnState.set(other.id, { ownerId: owner.id, accum: 0 });
                  if (other.hp <= 0) this.handleFighterDefeated(owner, other);
                }
              }
            } else if (h.hookKind === 'magic') {
              comic = 'قلاب جادویی!';
              target.slowTimer = Math.max(target.slowTimer ?? 0, 3.0);
              const healAmt = Math.round(owner.maxHp * 0.1);
              owner.hp = Math.min(owner.maxHp, owner.hp + healAmt);
              this.grantSudo(owner, 18);
            } else if (h.hookKind === 'bladed') {
              comic = 'خونریزی!';
              target.bleedTimer = Math.max(target.bleedTimer, 5.0);
              this.bleedState.set(target.id, { ownerId: owner.id, accum: 0 });
            } else if (h.hookKind === 'stone') {
              comic = 'سنگِ سنگین!';
            } else if (h.hookKind === 'frost_hook') {
              comic = 'یخ زدی! ❄️';
              target.slowTimer = Math.max(target.slowTimer ?? 0, 3.5);
            } else if (h.hookKind === 'venom_hook') {
              comic = 'زهر اسیدی! ☠️';
              target.bleedTimer = Math.max(target.bleedTimer, 6.0);
              target.crippledTimer = Math.max(target.crippledTimer, 4.0);
              this.bleedState.set(target.id, { ownerId: owner.id, accum: 0 });
            } else if (h.hookKind === 'vortex_hook') {
              comic = 'گردباد! 🌪️';
              // Vacuum-pull nearby enemies within 6.8m toward the caster!
              for (const other of this.fighters) {
                if (other.id === target.id || !other.alive || other.team === h.team || other.invulnTimer > 0) continue;
                if (distSq(target.x, target.z, other.x, other.z) <= 6.8 * 6.8) {
                  const pdx = owner.x - other.x;
                  const pdz = owner.z - other.z;
                  const pd = Math.max(0.1, Math.hypot(pdx, pdz));
                  other.vx += (pdx / pd) * 24;
                  other.vz += (pdz / pd) * 24;
                  other.stunTimer = Math.max(other.stunTimer, 0.7);
                }
              }
            } else if (h.hookKind === 'gravity_hook') {
              comic = 'سیاه‌چاله! 🌌';
              const crushDmg = Math.round(owner.attackPower * 0.55);
              for (const other of this.fighters) {
                if (other.id === target.id || !other.alive || other.team === h.team || other.invulnTimer > 0) continue;
                if (distSq(target.x, target.z, other.x, other.z) <= 6.4 * 6.4) {
                  const pdx = target.x - other.x;
                  const pdz = target.z - other.z;
                  const pd = Math.max(0.1, Math.hypot(pdx, pdz));
                  other.vx += (pdx / pd) * 22;
                  other.vz += (pdz / pd) * 22;
                  other.hp -= this.applyArmorDefense(other, crushDmg, owner);
                  other.stunTimer = Math.max(other.stunTimer, 1.0);
                  if (other.hp <= 0) this.handleFighterDefeated(owner, other);
                }
              }
            } else if (h.hookKind === 'solar_hook') {
              comic = 'نیزه خورشید! ☀️';
              target.burnTimer = Math.max(target.burnTimer, 4.0);
              this.burnState.set(target.id, { ownerId: owner.id, accum: 0 });
              const healAmt = Math.round(owner.maxHp * 0.12);
              owner.hp = Math.min(owner.maxHp, owner.hp + healAmt);
            } else if (h.hookKind === 'phantom_hook') {
              comic = 'شکار شبح! 👻';
              target.bleedTimer = Math.max(target.bleedTimer, 4.5);
              target.crippledTimer = Math.max(target.crippledTimer, 3.5);
              this.bleedState.set(target.id, { ownerId: owner.id, accum: 0 });
              owner.hasteTimer = Math.max(owner.hasteTimer, 2.2);
            }

            this.emitEvent({
              type: 'hook_hit',
              x: target.x,
              z: target.z,
              actorId: owner.id,
              targetId: target.id,
              damage: dmg,
              comicWord: comic,
              hookKind: h.hookKind,
              team: owner.team,
            });
            if (target.hp <= 0) {
              this.handleFighterDefeated(owner, target);
              h.hookedTargetId = null;
            }
            caught = true;
            break;
          }
        }

        // Also allow hooking NPCs to drag them into a 2v1 ambush!
        if (!caught) {
          for (const npc of this.npcs) {
            if (!npc.alive) continue;
            const hitR = npc.radius + (h.hookKind === 'magic' ? 1.45 : 1.15);
            if (distSq(h.x, h.z, npc.x, npc.z) <= hitR * hitR) {
              h.returning = true;
              h.hookedTargetId = npc.id;
              h.hookedIsNpc = true;
              h.life = 0.85;
              const dmg = Math.round(owner.attackPower * dmgMult);
              npc.hp -= dmg;
              npc.hitFlashTimer = 0.24;
              this.emitEvent({
                type: 'hook_hit',
                x: npc.x,
                z: npc.z,
                actorId: owner.id,
                targetId: npc.id,
                damage: dmg,
                comicWord: hPreset ? hPreset.titleFa : 'بیا اینجا!',
                npcKind: npc.kind,
                hookKind: h.hookKind,
                team: owner.team,
              });
              if (npc.hp <= 0) {
                this.handleNpcDefeated(owner, npc);
                h.hookedTargetId = null;
              }
              caught = true;
              break;
            }
          }
        }

        if (!caught && (h.life <= 0 || Math.hypot(h.x, h.z) > ARENA_RADIUS - 1)) {
          h.returning = true;
          h.life = 0.5;
        }
      } else {
        // Pull hook (and hooked target!) rapidly back toward caster
        h.life -= dt;
        const dx = owner.x - h.x;
        const dz = owner.z - h.z;
        const dist = Math.hypot(dx, dz);
        const pullSpeed = h.hookedTargetId
          ? h.hookKind === 'magic'
            ? 48
            : 38
          : 54;
        if (dist <= 2.35 || h.life <= 0) {
          this.hooks.splice(i, 1);
          continue;
        }
        const nx = dx / dist;
        const nz = dz / dist;
        h.x += nx * pullSpeed * dt;
        h.z += nz * pullSpeed * dt;

        if (h.hookedTargetId) {
          if (!h.hookedIsNpc) {
            const target = this.fighters.find((f) => f.id === h.hookedTargetId);
            if (target && target.alive) {
              target.x = h.x;
              target.z = h.z;
              target.vx = nx * 10;
              target.vz = nz * 10;
            }
          } else {
            const npc = this.npcs.find((n) => n.id === h.hookedTargetId);
            if (npc && npc.alive) {
              npc.x = h.x;
              npc.z = h.z;
              npc.vx = nx * 8;
              npc.vz = nz * 8;
            }
          }
        }
      }
    }
  }

  private updateTurret(dt: number): void {
    if (!this.turret) return;
    const t = this.turret;

    if (!t.active) {
      t.respawnTimer -= dt;
      if (t.respawnTimer <= 0) {
        this.spawnRandomTurret(false);
      }
      return;
    }

    t.fireCooldown = Math.max(0, t.fireCooldown - dt);

    if (t.mountedById) {
      const op = this.fighters.find((f) => f.id === t.mountedById);
      if (!op || !op.alive || op.mountedTurretId !== t.id) {
        t.mountedById = null;
        t.active = false;
        t.respawnTimer = 18;
        return;
      }
      t.remainingTime = Math.max(0, t.remainingTime - dt);
      if (t.remainingTime <= 0) {
        op.mountedTurretId = null;
        t.mountedById = null;
        t.active = false;
        t.respawnTimer = 18;
        this.emitEvent({
          type: 'turret_dismount',
          x: t.x,
          z: t.z,
          actorId: op.id,
          team: op.team,
        });
      }
    } else {
      // Any living fighter (human players prioritized!) walking close hops right behind the stationary machine gun!
      const ordered = [...this.fighters].sort((a, b) => Number(a.isBot) - Number(b.isBot));
      for (const f of ordered) {
        if (!f.alive || f.stunTimer > 0) continue;
        // Enemy bots don't rush the turret unless literally stumbling onto it
        const mountR = f.isBot && f.team === 'red' ? 1.55 : 2.65;
        if (distSq(f.x, f.z, t.x, t.z) <= mountR * mountR) {
          t.mountedById = f.id;
          t.remainingTime = t.maxTime;
          t.facing = f.facing;
          f.mountedTurretId = t.id;
          f.vx = 0;
          f.vz = 0;
          this.emitEvent({
            type: 'turret_mount',
            x: t.x,
            z: t.z,
            actorId: f.id,
            team: f.team,
            comicWord: 'تیربار ۶ ثانیه‌ای!',
          });
          break;
        }
      }
    }
  }

  private triggerProjectileAoE(
    p: ProjectileState,
    attacker: FighterState | undefined,
    radius: number,
    eventType: 'brick_explode' | 'pigeon_hit',
    comicWord: string,
    heroStyle?: HeroStyle
  ): void {
    this.emitEvent({
      type: eventType,
      x: p.x,
      z: p.z,
      actorId: p.ownerId,
      team: p.team,
      damage: p.damage,
      comicWord,
      heroStyle,
    });

    // Damage enemy fighters in splash radius
    for (const target of this.fighters) {
      if (!target.alive || target.invulnTimer > 0) continue;
      if (p.team && target.team === p.team) continue;
      const dx = target.x - p.x;
      const dz = target.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d <= radius) {
        const dealt = target.berserkTimer > 0 ? Math.max(1, Math.round(p.damage * 0.6)) : p.damage;
        target.hp -= dealt;
        target.hitFlashTimer = 0.28;
        target.stunTimer = Math.max(target.stunTimer, eventType === 'brick_explode' ? 0.65 : 0.45);
        const nx = d > 0.05 ? dx / d : Math.sin(p.facing ?? 0);
        const nz = d > 0.05 ? dz / d : Math.cos(p.facing ?? 0);
        const kb = eventType === 'brick_explode' ? 24 : 18;
        target.vx += nx * kb;
        target.vz += nz * kb;
        this.emitEvent({
          type: 'hit',
          x: target.x,
          z: target.z,
          actorId: p.ownerId,
          targetId: target.id,
          damage: dealt,
          comicWord,
          team: p.team,
        });
        if (target.hp <= 0 && attacker) {
          this.handleFighterDefeated(attacker, target);
        }
      }
    }

    // Damage NPCs in splash radius
    for (const npc of this.npcs) {
      if (!npc.alive) continue;
      const dx = npc.x - p.x;
      const dz = npc.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d <= radius + npc.radius * 0.6) {
        npc.hp -= p.damage;
        npc.hitFlashTimer = 0.24;
        const nx = d > 0.05 ? dx / d : Math.sin(p.facing ?? 0);
        const nz = d > 0.05 ? dz / d : Math.cos(p.facing ?? 0);
        npc.vx += nx * 16;
        npc.vz += nz * 16;
        this.emitEvent({
          type: 'hit',
          x: npc.x,
          z: npc.z,
          actorId: p.ownerId,
          targetId: npc.id,
          damage: p.damage,
          comicWord,
          npcKind: npc.kind,
          team: p.team,
        });
        if (npc.hp <= 0 && attacker) {
          this.handleNpcDefeated(attacker, npc);
        }
      }
    }

    // Damage map resources in splash radius
    for (const res of this.resources) {
      if (!res.alive) continue;
      const d = Math.hypot(res.x - p.x, res.z - p.z);
      if (d <= radius + res.radius * 0.5) {
        res.hp -= p.damage;
        res.hitWobble = 1.0;
        if (res.hp <= 0 && attacker) {
          res.alive = false;
          res.respawnTimer = res.kind === 'crystal' ? 28 : res.kind === 'iron' ? 24 : 20;
          this.grantSplitSudo(attacker, res.sudoReward, 'resource_broken', res.x, res.z, {
            resourceKind: res.kind,
          });
        }
      }
    }
  }

  private updatePets(dt: number): void {
    for (const pet of this.pets) {
      const owner = this.fighters.find((f) => f.id === pet.ownerId);
      if (!owner) continue;
      pet.attackTimer = Math.max(0, pet.attackTimer - dt);

      const preset = getPetPreset(pet.petId);
      if (!preset) continue;

      // Stay tightly beside owner's shoulder (cute little companion)
      const sideAngle = owner.facing + Math.PI * 0.62;
      const desiredX = owner.x + Math.sin(sideAngle) * 1.9;
      const desiredZ = owner.z + Math.cos(sideAngle) * 1.9;
      const followRate = Math.min(1, dt * 8.5);
      pet.x += (desiredX - pet.x) * followRate;
      pet.z += (desiredZ - pet.z) * followRate;
      const rDist = Math.hypot(pet.x, pet.z);
      if (rDist > ARENA_RADIUS - 2) {
        pet.x = (pet.x / rDist) * (ARENA_RADIUS - 2);
        pet.z = (pet.z / rDist) * (ARENA_RADIUS - 2);
      }

      if (!owner.alive) continue;

      let cd = (this.petCooldowns.get(owner.id) ?? 0) - dt;
      if (cd > 0) {
        this.petCooldowns.set(owner.id, cd);
        pet.facing = owner.facing;
        continue;
      }

      // Find nearest visible enemy fighter within pet range, else nearest living NPC
      let bestTarget: { x: number; z: number } | null = null;
      let bestDistSq = preset.range * preset.range;

      for (const enemy of this.fighters) {
        if (!enemy.alive || enemy.team === owner.team || enemy.invulnTimer > 0) continue;
        if (enemy.invisTimer > 0) continue;
        const d2 = distSq(pet.x, pet.z, enemy.x, enemy.z);
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestTarget = enemy;
        }
      }

      if (!bestTarget) {
        for (const npc of this.npcs) {
          if (!npc.alive) continue;
          const d2 = distSq(pet.x, pet.z, npc.x, npc.z);
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestTarget = npc;
          }
        }
      }

      if (!bestTarget) {
        pet.facing = owner.facing;
        this.petCooldowns.set(owner.id, 0.2);
        continue;
      }

      const dx = bestTarget.x - pet.x;
      const dz = bestTarget.z - pet.z;
      const dist = Math.max(0.1, Math.hypot(dx, dz));
      const ang = Math.atan2(dx, dz);
      pet.facing = ang;
      pet.attackTimer = 0.42;

      const petDmg = getPetDamage(pet.level);
      const speed =
        preset.attackKind === 'lightning_zap'
          ? 42
          : preset.attackKind === 'frost_feather' || preset.attackKind === 'venom_claw'
            ? 32
            : 27;

      this.projectiles.push({
        id: `proj_${this.nextProjId++}`,
        ownerId: owner.id,
        kind: 'pet_bolt',
        petId: pet.petId,
        team: owner.team,
        x: pet.x + (dx / dist) * 0.55,
        z: pet.z + (dz / dist) * 0.55,
        vx: (dx / dist) * speed,
        vz: (dz / dist) * speed,
        damage: petDmg,
        life: Math.min(1.4, (preset.range + 4) / speed),
        splashRadius: preset.splashRadius > 0 ? preset.splashRadius : undefined,
        facing: ang,
      });

      this.emitEvent({
        type: 'pet_attack',
        x: pet.x,
        z: pet.z,
        actorId: owner.id,
        petId: pet.petId,
        damage: petDmg,
        team: owner.team,
      });

      cd = preset.cooldownSec * (owner.cooldownBonusMult ?? 1);
      this.petCooldowns.set(owner.id, cd);
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;

      const attacker = this.fighters.find((f) => f.id === p.ownerId);
      const expired = p.life <= 0 || Math.hypot(p.x, p.z) > ARENA_RADIUS - 1;

      // Companion Pet Attacks (10 unique pet attack types!)
      if (p.kind === 'pet_bolt') {
        const petPreset = getPetPreset(p.petId);
        const splash = p.splashRadius ?? 0;
        let hitEnemy: FighterState | null = null;
        let hitNpc: NpcState | null = null;

        if (!expired) {
          for (const target of this.fighters) {
            if (!target.alive || target.team === p.team || target.invulnTimer > 0) continue;
            if (distSq(p.x, p.z, target.x, target.z) <= 1.65 * 1.65) {
              hitEnemy = target;
              break;
            }
          }
          if (!hitEnemy) {
            for (const npc of this.npcs) {
              if (!npc.alive) continue;
              const r = npc.radius + 0.9;
              if (distSq(p.x, p.z, npc.x, npc.z) <= r * r) {
                hitNpc = npc;
                break;
              }
            }
          }
        }

        if (hitEnemy || hitNpc || (expired && splash > 0)) {
          const spd = Math.max(1, Math.hypot(p.vx, p.vz));
          const nx = p.vx / spd;
          const nz = p.vz / spd;
          const atkKind = petPreset?.attackKind ?? 'bleed_bite';
          const comicWord = petPreset?.comicWordFa ?? 'حیوان!';
          const applyPetStatus = (target: FighterState, dealt: number) => {
            if (atkKind === 'bleed_bite') {
              target.bleedTimer = Math.max(target.bleedTimer, 3.5);
              if (attacker) this.bleedState.set(target.id, { ownerId: attacker.id, accum: 0 });
            } else if (atkKind === 'sonic_bark') {
              const kdx = target.x - p.x;
              const kdz = target.z - p.z;
              const kd = Math.max(0.2, Math.hypot(kdx, kdz));
              target.vx += (kdx / kd) * 18;
              target.vz += (kdz / kd) * 18;
            } else if (atkKind === 'venom_claw') {
              target.bleedTimer = Math.max(target.bleedTimer, 4.0);
              target.slowTimer = Math.max(target.slowTimer ?? 0, 2.4);
              if (attacker) this.bleedState.set(target.id, { ownerId: attacker.id, accum: 0 });
            } else if (atkKind === 'frost_feather' || atkKind === 'frost_breath') {
              target.slowTimer = Math.max(target.slowTimer ?? 0, 2.8);
            } else if (atkKind === 'curse_beak') {
              target.crippledTimer = Math.max(target.crippledTimer, 3.2);
            } else if (atkKind === 'lightning_zap') {
              target.stunTimer = Math.max(target.stunTimer, 0.65);
            } else if (atkKind === 'heal_flame') {
              if (attacker && attacker.alive) {
                const healAmt = Math.max(4, Math.round(dealt * 0.35));
                attacker.hp = Math.min(attacker.maxHp, attacker.hp + healAmt);
                this.emitEvent({
                  type: 'lifesteal',
                  x: attacker.x,
                  z: attacker.z,
                  actorId: attacker.id,
                  amount: healAmt,
                  comicWord: `+${healAmt} شفا ✨`,
                  team: attacker.team,
                });
              }
            } else if (atkKind === 'magma_burst' || atkKind === 'dragon_fire') {
              target.burnTimer = Math.max(target.burnTimer, atkKind === 'dragon_fire' ? 3.8 : 3.2);
              if (attacker) this.burnState.set(target.id, { ownerId: attacker.id, accum: 0 });
            }
          };

          if (splash > 0) {
            const impactX = hitEnemy ? hitEnemy.x : hitNpc ? hitNpc.x : p.x;
            const impactZ = hitEnemy ? hitEnemy.z : hitNpc ? hitNpc.z : p.z;
            for (const target of this.fighters) {
              if (!target.alive || target.team === p.team || target.invulnTimer > 0) continue;
              if (distSq(impactX, impactZ, target.x, target.z) <= splash * splash) {
                const dealt = this.applyArmorDefense(target, p.damage, attacker);
                target.hp -= dealt;
                target.hitFlashTimer = 0.22;
                target.vx += nx * 10;
                target.vz += nz * 10;
                applyPetStatus(target, dealt);
                this.emitEvent({
                  type: 'hit',
                  x: target.x,
                  z: target.z,
                  actorId: p.ownerId,
                  targetId: target.id,
                  damage: dealt,
                  petId: p.petId,
                  comicWord,
                  team: p.team,
                });
                if (target.hp <= 0 && attacker) {
                  this.handleFighterDefeated(attacker, target);
                }
              }
            }
            for (const npc of this.npcs) {
              if (!npc.alive) continue;
              const r = splash + npc.radius * 0.6;
              if (distSq(impactX, impactZ, npc.x, npc.z) <= r * r) {
                npc.hp -= p.damage;
                npc.hitFlashTimer = 0.18;
                this.emitEvent({
                  type: 'hit',
                  x: npc.x,
                  z: npc.z,
                  actorId: p.ownerId,
                  targetId: npc.id,
                  damage: p.damage,
                  petId: p.petId,
                  comicWord,
                  npcKind: npc.kind,
                  team: p.team,
                });
                if (npc.hp <= 0 && attacker) {
                  this.handleNpcDefeated(attacker, npc);
                }
              }
            }
          } else if (hitEnemy) {
            const dealt = this.applyArmorDefense(hitEnemy, p.damage, attacker);
            hitEnemy.hp -= dealt;
            hitEnemy.hitFlashTimer = 0.22;
            hitEnemy.vx += nx * 8.5;
            hitEnemy.vz += nz * 8.5;
            applyPetStatus(hitEnemy, dealt);
            this.emitEvent({
              type: 'hit',
              x: hitEnemy.x,
              z: hitEnemy.z,
              actorId: p.ownerId,
              targetId: hitEnemy.id,
              damage: dealt,
              petId: p.petId,
              comicWord,
              team: p.team,
            });
            if (hitEnemy.hp <= 0 && attacker) {
              this.handleFighterDefeated(attacker, hitEnemy);
            }
          } else if (hitNpc) {
            hitNpc.hp -= p.damage;
            hitNpc.hitFlashTimer = 0.18;
            hitNpc.vx += nx * 7;
            hitNpc.vz += nz * 7;
            if (atkKind === 'heal_flame' && attacker && attacker.alive) {
              const healAmt = Math.max(4, Math.round(p.damage * 0.35));
              attacker.hp = Math.min(attacker.maxHp, attacker.hp + healAmt);
            }
            this.emitEvent({
              type: 'hit',
              x: hitNpc.x,
              z: hitNpc.z,
              actorId: p.ownerId,
              targetId: hitNpc.id,
              damage: p.damage,
              petId: p.petId,
              comicWord,
              npcKind: hitNpc.kind,
              team: p.team,
            });
            if (hitNpc.hp <= 0 && attacker) {
              this.handleNpcDefeated(attacker, hitNpc);
            }
          }

          this.projectiles.splice(i, 1);
          continue;
        }

        if (expired) {
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // Demon Fireball (hostile to all fighters)
      if (p.kind === 'fireball') {
        if (expired) {
          this.projectiles.splice(i, 1);
          continue;
        }
        let hit = false;
        for (const f of this.fighters) {
          if (!f.alive || f.invulnTimer > 0) continue;
          if (distSq(p.x, p.z, f.x, f.z) <= 1.65 * 1.65) {
            f.hp -= p.damage;
            f.hitFlashTimer = 0.25;
            const spd = Math.max(1, Math.hypot(p.vx, p.vz));
            f.vx += (p.vx / spd) * 14;
            f.vz += (p.vz / spd) * 14;
            this.emitEvent({
              type: 'fireball_hit',
              x: f.x,
              z: f.z,
              actorId: p.ownerId,
              targetId: f.id,
              damage: p.damage,
              comicWord: 'آخ سوختم!',
            });
            if (f.hp <= 0) {
              f.alive = false;
              f.hp = 0;
              f.respawnTimer = 4.2;
              this.emitEvent({
                type: 'player_killed',
                x: f.x,
                z: f.z,
                actorId: p.ownerId,
                targetId: f.id,
              });
            }
            hit = true;
            break;
          }
        }
        if (hit) this.projectiles.splice(i, 1);
        continue;
      }

      // AoE Magic Specials, Dragon Flamethrower Bolts, Plasma RPG Rockets, and Gholam's Magma Ball
      if (
        p.kind === 'brick' ||
        p.kind === 'pigeon' ||
        p.kind === 'cleaver_proj' ||
        p.kind === 'scissor_wave' ||
        p.kind === 'flame_bolt' ||
        p.kind === 'rpg_rocket' ||
        p.kind === 'magma_ball'
      ) {
        let impacted = expired;
        if (!impacted) {
          for (const target of this.fighters) {
            if (!target.alive || target.team === p.team || target.invulnTimer > 0) continue;
            if (distSq(p.x, p.z, target.x, target.z) <= 1.95 * 1.95) {
              impacted = true;
              break;
            }
          }
        }
        if (!impacted) {
          for (const npc of this.npcs) {
            if (!npc.alive) continue;
            const r = npc.radius + 1.05;
            if (distSq(p.x, p.z, npc.x, npc.z) <= r * r) {
              impacted = true;
              break;
            }
          }
        }
        if (!impacted) {
          for (const res of this.resources) {
            if (!res.alive) continue;
            const r = res.radius + 0.85;
            if (distSq(p.x, p.z, res.x, res.z) <= r * r) {
              impacted = true;
              break;
            }
          }
        }

        if (impacted) {
          const isBrick = p.kind === 'brick';
          const isFlame = p.kind === 'flame_bolt';
          const isCleaver = p.kind === 'cleaver_proj';
          const isScissor = p.kind === 'scissor_wave';
          const isRpg = p.kind === 'rpg_rocket';
          const isMagma = p.kind === 'magma_ball';
          this.triggerProjectileAoE(
            p,
            attacker,
            p.splashRadius ??
              (isRpg || isMagma
                ? 5.5
                : isBrick
                  ? 5.0
                  : isFlame
                    ? 2.9
                    : isCleaver
                      ? 4.6
                      : isScissor
                        ? 3.8
                        : 3.4),
            isBrick || isFlame || isRpg || isMagma ? 'brick_explode' : 'pigeon_hit',
            isRpg
              ? 'بووووم! موشک! 🚀'
              : isMagma
                ? 'توپ مذاب! 🔥'
                : isBrick
                  ? 'بووووم! آجر!'
                  : isFlame
                    ? 'آتش اژدها!'
                    : isCleaver
                      ? 'ساطورِ قصاب!'
                      : isScissor
                        ? 'چیک‌چیک! قیچی!'
                        : 'پَرپَر شدی!',
            isCleaver ? 'butcher' : isScissor ? 'zoleikha' : isBrick ? 'viking' : 'ushanka'
          );
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // Fast projectiles: Pistol, Sniper, Shotgun, Arcane Bolt, Daggers, Turret, Frost Minigun, Plasma Wave!
      if (expired) {
        this.projHitTargets.delete(p.id);
        this.projectiles.splice(i, 1);
        continue;
      }

      let hitBullet = false;
      const spd = Math.max(1, Math.hypot(p.vx, p.vz));
      const nx = p.vx / spd;
      const nz = p.vz / spd;
      const isDagger = p.kind === 'dagger';
      const isPlasma = p.kind === 'plasma_wave';
      const isFrost = p.kind === 'frost_bullet';
      const isTurret = p.kind === 'turret_bullet';
      const isSniper = p.kind === 'sniper_beam';
      const isShotgun = p.kind === 'shotgun_pellet';
      const isArcane = p.kind === 'arcane_bolt';
      const canPierce = isPlasma || Boolean(p.piercing);
      let hitSet = this.projHitTargets.get(p.id);

      for (const target of this.fighters) {
        if (!target.alive || target.team === p.team || target.invulnTimer > 0) continue;
        if (hitSet?.has(target.id)) continue;
        const hitR = isPlasma ? 2.15 : isDagger || isTurret || isSniper || isArcane ? 1.65 : 1.45;
        if (distSq(p.x, p.z, target.x, target.z) <= hitR * hitR) {
          if (canPierce) {
            if (!hitSet) {
              hitSet = new Set<string>();
              this.projHitTargets.set(p.id, hitSet);
            }
            hitSet.add(target.id);
          }
          const dealt = p.halfHealthSpecial
            ? Math.max(1, Math.round(target.hp * 0.5))
            : this.applyArmorDefense(target, p.damage, attacker);
          target.hp -= dealt;
          target.hitFlashTimer = 0.2;
          target.vx += nx * (isShotgun ? 14 : isTurret ? 7.5 : isDagger ? 12 : 9.5);
          target.vz += nz * (isShotgun ? 14 : isTurret ? 7.5 : isDagger ? 12 : 9.5);
          if (isFrost) {
            target.slowTimer = Math.max(target.slowTimer ?? 0, 1.8);
          } else if (isShotgun) {
            target.burnTimer = Math.max(target.burnTimer, 2.2);
            if (attacker) this.burnState.set(target.id, { ownerId: attacker.id, accum: 0 });
          }
          this.emitEvent({
            type: 'hit',
            x: target.x,
            z: target.z,
            actorId: p.ownerId,
            targetId: target.id,
            damage: dealt,
            comicWord: p.halfHealthSpecial
              ? 'نصف جان! 🎯'
              : isFrost
                ? 'یخ زدی!'
                : isSniper
                  ? 'تک‌تیر!'
                  : isShotgun
                    ? 'شاتگان! 💥'
                    : isArcane
                      ? 'آذرخش! ⚡'
                      : isPlasma
                        ? 'پلاسما!'
                        : isTurret
                          ? 'رگبار!'
                          : isDagger
                            ? 'چاقو!'
                            : 'بنگ!',
            team: p.team,
          });
          if (target.hp <= 0 && attacker) {
            this.handleFighterDefeated(attacker, target);
          }
          if (!canPierce) {
            hitBullet = true;
            break;
          }
        }
      }

      if (!hitBullet) {
        for (const npc of this.npcs) {
          if (!npc.alive) continue;
          if (hitSet?.has(npc.id)) continue;
          const r = npc.radius + 0.85;
          if (distSq(p.x, p.z, npc.x, npc.z) <= r * r) {
            const npcDealt = p.halfHealthSpecial
              ? Math.max(1, Math.round(npc.hp * 0.5))
              : p.damage;
            npc.hp -= npcDealt;
            npc.hitFlashTimer = 0.18;
            npc.vx += nx * 8;
            npc.vz += nz * 8;
            this.emitEvent({
              type: 'hit',
              x: npc.x,
              z: npc.z,
              actorId: p.ownerId,
              targetId: npc.id,
              damage: npcDealt,
              comicWord: p.halfHealthSpecial ? 'نصف جان! 🎯' : 'تق!',
              npcKind: npc.kind,
              team: p.team,
            });
            if (npc.hp <= 0 && attacker) {
              this.handleNpcDefeated(attacker, npc);
            }
            hitBullet = true;
            break;
          }
        }
      }

      if (!hitBullet && attacker) {
        for (const res of this.resources) {
          if (!res.alive) continue;
          const r = res.radius + 0.7;
          if (distSq(p.x, p.z, res.x, res.z) <= r * r) {
            res.hp -= p.damage;
            res.hitWobble = 1.0;
            const chipSudo = res.kind === 'crystal' ? 5 : res.kind === 'iron' ? 3 : 2;
            this.grantSudo(attacker, chipSudo);
            this.emitEvent({
              type: 'hit',
              x: res.x,
              z: res.z,
              actorId: p.ownerId,
              targetId: res.id,
              damage: p.damage,
              amount: chipSudo,
              resourceKind: res.kind,
              team: p.team,
            });
            if (res.hp <= 0) {
              res.alive = false;
              res.respawnTimer = res.kind === 'crystal' ? 28 : res.kind === 'iron' ? 24 : 20;
              this.grantSplitSudo(attacker, res.sudoReward, 'resource_broken', res.x, res.z, {
                resourceKind: res.kind,
              });
            }
            hitBullet = true;
            break;
          }
        }
      }

      if (hitBullet) {
        this.projHitTargets.delete(p.id);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateTraps(dt: number): void {
    // Decrement per-fighter continuous environmental hazard cooldowns
    for (const [fid, rem] of this.hazardTickAccum.entries()) {
      const next = rem - dt;
      if (next <= 0) this.hazardTickAccum.delete(fid);
      else this.hazardTickAccum.set(fid, next);
    }

    for (const trap of this.traps) {
      // Continuous Environmental Hazards: Lava River, Swamp, Caramel, Quicksand
      if (
        trap.kind === 'lava_river' ||
        trap.kind === 'swamp' ||
        trap.kind === 'caramel' ||
        trap.kind === 'quicksand'
      ) {
        trap.armed = true;
        const r2 = trap.radius * trap.radius;
        for (const f of this.fighters) {
          if (!f.alive || f.flyTimer > 0) continue;
          const dx = f.x - trap.x;
          const dz = f.z - trap.z;
          const d2 = dx * dx + dz * dz;
          if (d2 > r2) continue;

          // Dashing lets players skim swiftly over continuous floor hazards!
          if (f.dashTimer > 0) continue;

          if (trap.kind === 'swamp') {
            f.slowTimer = Math.max(f.slowTimer ?? 0, 0.55);
            const drag = Math.exp(-5.0 * dt);
            f.vx *= drag;
            f.vz *= drag;
            if (f.invulnTimer <= 0 && !this.hazardTickAccum.has(f.id)) {
              this.hazardTickAccum.set(f.id, 0.95);
              const dmg = 18;
              f.hp -= dmg;
              f.hitFlashTimer = 0.16;
              this.emitEvent({
                type: 'trap_explode',
                trapKind: 'swamp',
                x: f.x,
                z: f.z,
                targetId: f.id,
                damage: dmg,
                comicWord: 'مرداب!',
              });
              if (f.hp <= 0) {
                f.alive = false;
                f.hp = 0;
                f.respawnTimer = 4.2;
                this.emitEvent({ type: 'player_killed', x: f.x, z: f.z, targetId: f.id });
              }
            }
          } else if (trap.kind === 'lava_river') {
            f.burnTimer = Math.max(f.burnTimer ?? 0, 1.4);
            if (f.invulnTimer <= 0 && !this.hazardTickAccum.has(f.id)) {
              this.hazardTickAccum.set(f.id, 0.45);
              const dmg = 34;
              f.hp -= dmg;
              f.hitFlashTimer = 0.22;
              const d = Math.hypot(dx, dz);
              const nx = d > 0.05 ? dx / d : 1;
              const nz = d > 0.05 ? dz / d : 0;
              f.vx += nx * 7.5;
              f.vz += nz * 7.5;
              this.emitEvent({
                type: 'trap_explode',
                trapKind: 'lava_river',
                x: f.x,
                z: f.z,
                targetId: f.id,
                damage: dmg,
                comicWord: 'گدازه!',
              });
              if (f.hp <= 0) {
                f.alive = false;
                f.hp = 0;
                f.respawnTimer = 4.2;
                this.emitEvent({ type: 'player_killed', x: f.x, z: f.z, targetId: f.id });
              }
            }
          } else if (trap.kind === 'caramel') {
            f.slowTimer = Math.max(f.slowTimer ?? 0, 0.65);
            const drag = Math.exp(-6.2 * dt);
            f.vx *= drag;
            f.vz *= drag;
            if (f.invulnTimer <= 0 && !this.hazardTickAccum.has(f.id)) {
              this.hazardTickAccum.set(f.id, 1.15);
              const dmg = 12;
              f.hp -= dmg;
              f.hitFlashTimer = 0.14;
              this.emitEvent({
                type: 'trap_explode',
                trapKind: 'caramel',
                x: f.x,
                z: f.z,
                targetId: f.id,
                damage: dmg,
                comicWord: 'چسبناک!',
              });
              if (f.hp <= 0) {
                f.alive = false;
                f.hp = 0;
                f.respawnTimer = 4.2;
                this.emitEvent({ type: 'player_killed', x: f.x, z: f.z, targetId: f.id });
              }
            }
          } else if (trap.kind === 'quicksand') {
            f.slowTimer = Math.max(f.slowTimer ?? 0, 0.55);
            const d = Math.hypot(dx, dz);
            if (d > 0.35) {
              // Gentle vortex pull toward center of quicksand pit
              f.vx -= (dx / d) * 11 * dt;
              f.vz -= (dz / d) * 11 * dt;
            }
            const drag = Math.exp(-4.2 * dt);
            f.vx *= drag;
            f.vz *= drag;
            if (f.invulnTimer <= 0 && !this.hazardTickAccum.has(f.id)) {
              this.hazardTickAccum.set(f.id, 1.0);
              const dmg = 16;
              f.hp -= dmg;
              f.hitFlashTimer = 0.16;
              this.emitEvent({
                type: 'trap_explode',
                trapKind: 'quicksand',
                x: f.x,
                z: f.z,
                targetId: f.id,
                damage: dmg,
                comicWord: 'شن روان!',
              });
              if (f.hp <= 0) {
                f.alive = false;
                f.hp = 0;
                f.respawnTimer = 4.2;
                this.emitEvent({ type: 'player_killed', x: f.x, z: f.z, targetId: f.id });
              }
            }
          }
        }
        continue;
      }

      // Triggered Traps: Volcano Explosive Mines & Cursed Grave Traps
      if (!trap.armed) {
        trap.cooldown -= dt;
        if (trap.cooldown <= 0) {
          trap.armed = true;
        }
        continue;
      }

      let triggered = false;
      for (const f of this.fighters) {
        if (!f.alive || f.invulnTimer > 0 || f.flyTimer > 0) continue;
        if (distSq(f.x, f.z, trap.x, trap.z) <= trap.radius * trap.radius) {
          triggered = true;
          break;
        }
      }

      if (triggered) {
        if (trap.kind === 'mortar_mine') {
          // Frontline Mortar Trip-Beacon: locks on and calls an incoming mortar shell with a 2.0s shrinking danger ring!
          trap.armed = false;
          trap.cooldown = 12;
          this.strikes.push({
            id: `strike_${this.nextStrikeId++}`,
            kind: 'mortar',
            x: trap.x,
            z: trap.z,
            radius: 4.3,
            delay: 2.0,
            maxDelay: 2.0,
            waveNumber: this.airRaidWaveTriggered[1] ? 2 : 1,
          });
          continue;
        }
        const isGrave = trap.kind === 'grave';
        const isCoil = trap.kind === 'lightning_coil';
        trap.armed = false;
        trap.cooldown = isCoil ? 9 : isGrave ? 10 : 14;
        const blastR = isCoil ? 4.8 : isGrave ? 4.4 : 5.4;
        for (const f of this.fighters) {
          if (!f.alive || f.invulnTimer > 0 || f.flyTimer > 0) continue;
          const dx = f.x - trap.x;
          const dz = f.z - trap.z;
          const d = Math.hypot(dx, dz);
          if (d <= blastR) {
            const dmg = isCoil ? 85 : isGrave ? 95 : 120;
            f.hp -= dmg;
            f.hitFlashTimer = 0.3;
            f.stunTimer = Math.max(f.stunTimer, isCoil ? 0.75 : isGrave ? 0.65 : 0.45);
            if (isGrave) {
              f.slowTimer = Math.max(f.slowTimer ?? 0, 1.8);
              f.crippledTimer = Math.max(f.crippledTimer ?? 0, 1.8);
            }
            const nx = d > 0.05 ? dx / d : 1;
            const nz = d > 0.05 ? dz / d : 0;
            f.vx += nx * (isCoil ? 15 : isGrave ? 10 : 21);
            f.vz += nz * (isCoil ? 15 : isGrave ? 10 : 21);
            this.emitEvent({
              type: 'trap_explode',
              trapKind: trap.kind,
              x: trap.x,
              z: trap.z,
              targetId: f.id,
              damage: dmg,
              comicWord: isCoil ? 'برق گرفت! ⚡' : isGrave ? 'قبر نفرین!' : 'بووووم!',
            });
            if (f.hp <= 0) {
              f.alive = false;
              f.hp = 0;
              f.respawnTimer = 3.2;
              this.emitEvent({
                type: 'player_killed',
                x: f.x,
                z: f.z,
                targetId: f.id,
              });
            }
          }
        }
      }
    }
  }

  private launchWorldWarWave(waveNumber: 1 | 2): void {
    // Pick a dramatic diagonal fighter-jet flight corridor across the arena
    const angle = waveNumber === 1 ? 0.32 : Math.PI - 0.38;
    const span = 104;
    this.jetStartX = -Math.cos(angle) * span;
    this.jetStartZ = -Math.sin(angle) * span;
    this.jetEndX = Math.cos(angle) * span;
    this.jetEndZ = Math.sin(angle) * span;
    const jetFacing = Math.atan2(this.jetEndX - this.jetStartX, this.jetEndZ - this.jetStartZ);

    this.airRaidWave = {
      wave: waveNumber,
      active: true,
      jetX: this.jetStartX,
      jetZ: this.jetStartZ,
      jetAngle: jetFacing,
      jetY: 22,
      progress: 0,
    };

    // Emit dramatic air-raid siren announcement!
    this.emitEvent({
      type: 'air_raid_wave',
      x: 0,
      z: 0,
      waveNumber,
      comicWord:
        waveNumber === 1
          ? 'موج اول بمباران جنگنده و خمپاره! ✈️💣'
          : 'موج دوم بمباران سنگین جنگنده‌ها! ✈️🔥',
    });

    // 1. Schedule 6 carpet-bombing airstrike points along the fighter jet's path (each shows a 2.0s shrinking ring!)
    this.jetBombQueue = [];
    const carpetCount = 6;
    for (let i = 0; i < carpetCount; i++) {
      const p = 0.24 + (i / (carpetCount - 1)) * 0.52;
      const lateral = (this.rand() - 0.5) * 14;
      const perpX = -Math.sin(angle);
      const perpZ = Math.cos(angle);
      const bx = this.jetStartX + (this.jetEndX - this.jetStartX) * p + perpX * lateral;
      const bz = this.jetStartZ + (this.jetEndZ - this.jetStartZ) * p + perpZ * lateral;
      this.jetBombQueue.push({
        fireAtProgress: p - 0.04,
        x: clamp(bx, -54, 54),
        z: clamp(bz, -54, 54),
        waveNumber,
      });
    }

    // 2. Schedule 9 staggered Mortar strikes targeting active combat zones & frontline lanes (each warns for 2.0s!)
    const livingFighters = this.fighters.filter((f) => f.alive);
    const mortarCount = 9;
    for (let i = 0; i < mortarCount; i++) {
      let mx = (this.rand() - 0.5) * 76;
      let mz = (this.rand() - 0.5) * 76;
      if (livingFighters.length > 0 && i < 6) {
        const focus = livingFighters[i % livingFighters.length];
        mx = focus.x + (this.rand() - 0.5) * 14;
        mz = focus.z + (this.rand() - 0.5) * 14;
      }
      const dist = Math.hypot(mx, mz);
      if (dist > ARENA_RADIUS - 10) {
        const sc = (ARENA_RADIUS - 10) / dist;
        mx *= sc;
        mz *= sc;
      }
      this.mortarQueue.push({
        delayBeforeLaunch: 0.4 + i * 0.65,
        x: mx,
        z: mz,
        waveNumber,
      });
    }
  }

  private updateBombardment(dt: number): void {
    // Trigger exactly 2 Waves on the World War Battlefield!
    if (this.realm === 'world_war') {
      const elapsed = MATCH_DURATION_SEC - this.timeRemaining;
      if (!this.airRaidWaveTriggered[0] && elapsed >= 28) {
        this.airRaidWaveTriggered[0] = true;
        this.launchWorldWarWave(1);
      } else if (!this.airRaidWaveTriggered[1] && elapsed >= 120) {
        this.airRaidWaveTriggered[1] = true;
        this.launchWorldWarWave(2);
      }
    }

    // Advance fighter jet flyover & release carpet-bomb 2.0s warning circles
    if (this.airRaidWave && this.airRaidWave.active) {
      this.airRaidWave.progress += dt * 0.145; // ~6.9s dramatic flyover across the battlefield
      const p = this.airRaidWave.progress;
      this.airRaidWave.jetX = this.jetStartX + (this.jetEndX - this.jetStartX) * p;
      this.airRaidWave.jetZ = this.jetStartZ + (this.jetEndZ - this.jetStartZ) * p;
      // Swoop down slightly near the middle of the pass
      this.airRaidWave.jetY = 23 - Math.sin(Math.min(1, p) * Math.PI) * 5.5;

      for (let i = this.jetBombQueue.length - 1; i >= 0; i--) {
        const b = this.jetBombQueue[i];
        if (p >= b.fireAtProgress) {
          this.strikes.push({
            id: `strike_${this.nextStrikeId++}`,
            kind: 'airstrike',
            x: b.x,
            z: b.z,
            radius: 5.0,
            delay: 2.0,
            maxDelay: 2.0,
            waveNumber: b.waveNumber,
          });
          this.jetBombQueue.splice(i, 1);
        }
      }

      if (p >= 1.08) {
        this.airRaidWave.active = false;
        this.airRaidWave = null;
      }
    }

    // Release staggered Mortar strike 2.0s warning circles
    for (let i = this.mortarQueue.length - 1; i >= 0; i--) {
      const m = this.mortarQueue[i];
      m.delayBeforeLaunch -= dt;
      if (m.delayBeforeLaunch <= 0) {
        this.strikes.push({
          id: `strike_${this.nextStrikeId++}`,
          kind: 'mortar',
          x: m.x,
          z: m.z,
          radius: 4.1,
          delay: 2.0,
          maxDelay: 2.0,
          waveNumber: m.waveNumber,
        });
        this.mortarQueue.splice(i, 1);
      }
    }

    // Count down active 2.0-second shrinking danger rings -> detonate on impact!
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.delay -= dt;
      if (s.delay > 0) continue;

      const isAirstrike = s.kind === 'airstrike';
      const baseDmg = isAirstrike ? 148 : 118;
      const knockForce = isAirstrike ? 24 : 18;

      // Damage & knockback fighters inside impact radius
      for (const f of this.fighters) {
        if (!f.alive || f.invulnTimer > 0 || f.flyTimer > 0) continue;
        const dx = f.x - s.x;
        const dz = f.z - s.z;
        const d = Math.hypot(dx, dz);
        if (d <= s.radius) {
          const falloff = 1 - (d / s.radius) * 0.35;
          const dealt = this.applyArmorDefense(f, Math.round(baseDmg * falloff));
          f.hp -= dealt;
          f.hitFlashTimer = 0.34;
          f.stunTimer = Math.max(f.stunTimer, isAirstrike ? 0.65 : 0.45);
          const nx = d > 0.05 ? dx / d : 1;
          const nz = d > 0.05 ? dz / d : 0;
          f.vx += nx * knockForce * falloff;
          f.vz += nz * knockForce * falloff;
          if (f.hp <= 0) {
            f.alive = false;
            f.hp = 0;
            f.respawnTimer = 3.2;
            this.emitEvent({
              type: 'player_killed',
              x: f.x,
              z: f.z,
              targetId: f.id,
            });
          }
        }
      }

      // Also blast NPCs caught in the bombardment!
      for (const npc of this.npcs) {
        if (!npc.alive) continue;
        const dx = npc.x - s.x;
        const dz = npc.z - s.z;
        const d = Math.hypot(dx, dz);
        if (d <= s.radius + npc.radius * 0.5) {
          npc.hp -= Math.round(baseDmg * 1.15);
          npc.hitFlashTimer = 0.25;
          if (npc.hp <= 0) {
            npc.alive = false;
            npc.respawnTimer = 9.5;
          }
        }
      }

      this.emitEvent({
        type: 'bomb_impact',
        x: s.x,
        z: s.z,
        bombKind: s.kind,
        waveNumber: s.waveNumber,
        radius: s.radius,
        comicWord: isAirstrike ? 'بمباران! 💥' : 'خمپاره! 💣',
      });

      this.strikes.splice(i, 1);
    }
  }

  private updateAnimals(dt: number): void {
    for (const a of this.animals) {
      a.scaredTimer = Math.max(0, a.scaredTimer - dt);
      a.wanderTimer -= dt;

      // Scurry away comically if any fighter comes close!
      let closestF: FighterState | null = null;
      let closestD2 = 8.5 * 8.5;
      for (const f of this.fighters) {
        if (!f.alive) continue;
        const d2 = distSq(a.x, a.z, f.x, f.z);
        if (d2 < closestD2) {
          closestD2 = d2;
          closestF = f;
        }
      }

      if (closestF) {
        a.scaredTimer = 1.6;
        const dx = a.x - closestF.x;
        const dz = a.z - closestF.z;
        const d = Math.max(0.1, Math.hypot(dx, dz));
        const runSpd = a.kind === 'rabbit' ? 10.5 : a.kind === 'fox' ? 9.5 : 7.6;
        a.vx += ((dx / d) * runSpd - a.vx) * Math.min(1, dt * 8);
        a.vz += ((dz / d) * runSpd - a.vz) * Math.min(1, dt * 8);
        a.facing = Math.atan2(a.vx, a.vz);
      } else if (a.wanderTimer <= 0) {
        a.wanderTimer = 1.8 + this.rand() * 3.5;
        // Gently wander near home territory
        const ang = this.rand() * Math.PI * 2;
        const homeDist = Math.hypot(a.homeX - a.x, a.homeZ - a.z);
        if (homeDist > 16) {
          const toHome = Math.atan2(a.homeX - a.x, a.homeZ - a.z);
          a.vx = Math.sin(toHome) * 3.2;
          a.vz = Math.cos(toHome) * 3.2;
          a.facing = toHome;
        } else if (this.rand() < 0.65) {
          const spd = a.kind === 'rabbit' ? 3.8 : 2.6;
          a.vx = Math.sin(ang) * spd;
          a.vz = Math.cos(ang) * spd;
          a.facing = ang;
        } else {
          a.vx *= 0.2;
          a.vz *= 0.2;
        }
      } else if (a.scaredTimer <= 0) {
        a.vx *= Math.exp(-1.2 * dt);
        a.vz *= Math.exp(-1.2 * dt);
      }

      a.x += a.vx * dt;
      a.z += a.vz * dt;

      const r = Math.hypot(a.x, a.z);
      if (r > ARENA_RADIUS - 3.5) {
        const sc = (ARENA_RADIUS - 3.5) / r;
        a.x *= sc;
        a.z *= sc;
        a.vx *= -0.7;
        a.vz *= -0.7;
      }
    }
  }

  private updateDrops(dt: number): void {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      drop.age += dt;
      drop.x += drop.vx * dt;
      drop.z += drop.vz * dt;
      const drag = Math.exp(-4.5 * dt);
      drop.vx *= drag;
      drop.vz *= drag;

      // Despawn after 22s
      if (drop.age > 22) {
        this.drops.splice(i, 1);
        continue;
      }

      // Pickup by any nearby living fighter
      if (drop.age > 0.28) {
        let picked = false;
        for (const f of this.fighters) {
          if (!f.alive) continue;
          if (distSq(f.x, f.z, drop.x, drop.z) < 2.3 * 2.3) {
            this.grantSudo(f, drop.amount);
            this.emitEvent({
              type: 'sudo_pickup',
              x: drop.x,
              z: drop.z,
              actorId: f.id,
              amount: drop.amount,
              team: f.team,
            });
            this.drops.splice(i, 1);
            picked = true;
            break;
          }
        }
        if (picked) continue;
      }
    }
  }

  private updateCenterControl(dt: number): void {
    const ringR2 = 8.5 * 8.5;
    let blueCount = 0;
    let redCount = 0;
    for (const f of this.fighters) {
      if (!f.alive) continue;
      if (distSq(f.x, f.z, 0, 0) <= ringR2) {
        if (f.team === 'blue') blueCount++;
        else redCount++;
      }
    }

    if (blueCount > 0 && redCount === 0) {
      this.centerControlTeam = 'blue';
    } else if (redCount > 0 && blueCount === 0) {
      this.centerControlTeam = 'red';
    } else {
      this.centerControlTeam = null;
    }

    if (this.centerControlTeam) {
      this.centerTickAccum += dt;
      if (this.centerTickAccum >= 2.2) {
        this.centerTickAccum -= 2.2;
        const holders = this.fighters.filter(
          (f) => f.alive && f.team === this.centerControlTeam && distSq(f.x, f.z, 0, 0) <= ringR2
        );
        if (holders.length > 0) {
          this.grantSudo(holders[0], 6);
        }
      }
    } else {
      this.centerTickAccum = 0;
    }
  }

  private trySupersonicDemo(attacker: FighterState, victim: FighterState): void {
    const pairKey = `${attacker.id}->${victim.id}`;
    if ((this.supersonicDemoCooldown.get(pairKey) ?? 0) > 0) return;
    this.supersonicDemoCooldown.set(pairKey, 1.4);

    const dx = victim.x - attacker.x;
    const dz = victim.z - attacker.z;
    const d = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / d;
    const nz = dz / d;

    const demoDmg = Math.max(85, Math.round(attacker.attackPower * 1.35));
    victim.hp -= demoDmg;
    victim.hitFlashTimer = 0.24;
    victim.stunTimer = Math.max(victim.stunTimer, 0.55);
    victim.vx += nx * 24;
    victim.vz += nz * 24;
    victim.jumpVy = Math.max(victim.jumpVy ?? 0, 8.5);

    this.emitEvent({
      type: 'supersonic_demo',
      x: victim.x,
      z: victim.z,
      actorId: attacker.id,
      targetId: victim.id,
      damage: demoDmg,
      team: attacker.team,
      comicWord: 'تخریب سوپرسونیک! 💥',
    });

    if (victim.hp <= 0) {
      this.handleFighterDefeated(attacker, victim);
    }
  }

  private strikeRocketBallFromAttack(f: FighterState, isSmash: boolean): void {
    const ball = this.rocketBall;
    if (!ball || ball.respawnTimer > 0) return;
    const dx = ball.x - f.x;
    const dz = ball.z - f.z;
    const dist = Math.hypot(dx, dz);
    const reach = isSmash ? 6.4 : 4.7;
    if (dist > reach) return;
    const dy = Math.abs(ball.y - ((f.jumpY ?? 0) + 1.1));
    if (dy > 3.6) return;

    const fx = Math.sin(f.facing);
    const fz = Math.cos(f.facing);
    const dirX = dist > 0.25 ? (dx / dist) * 0.45 + fx * 0.55 : fx;
    const dirZ = dist > 0.25 ? (dz / dist) * 0.45 + fz * 0.55 : fz;
    const len = Math.max(0.01, Math.hypot(dirX, dirZ));
    const aerialBonus = (f.jumpY ?? 0) > 0.35 ? 1.24 : 1.0;
    const boostBonus = f.boosting ? 1.28 : 1.0;
    const power = (isSmash ? 34 : 25) * aerialBonus * boostBonus;

    ball.vx = (dirX / len) * power + f.vx * 0.35;
    ball.vz = (dirZ / len) * power + f.vz * 0.35;
    ball.vy = Math.max(ball.vy, (isSmash ? 11.5 : 7.8) * aerialBonus);
    ball.lastTouchTeam = f.team;
    ball.lastTouchId = f.id;
    ball.lastTouchName = f.name;

    this.emitEvent({
      type: 'ball_hit',
      x: ball.x,
      z: ball.z,
      actorId: f.id,
      team: f.team,
      amount: Math.round(power),
      comicWord: isSmash ? 'شوت موشکی! 🚀' : (f.jumpY ?? 0) > 0.35 ? 'ضربه هوایی!' : undefined,
    });
  }

  private updateBoostPads(dt: number): void {
    for (const pad of this.boostPads) {
      if (!pad.active) {
        pad.respawnTimer -= dt;
        if (pad.respawnTimer <= 0) {
          pad.active = true;
          pad.respawnTimer = 0;
        }
        continue;
      }
      for (const f of this.fighters) {
        if (!f.alive) continue;
        if ((f.boost ?? 0) >= 99.5) continue;
        if (distSq(f.x, f.z, pad.x, pad.z) <= 2.35 * 2.35) {
          f.boost = Math.min(100, (f.boost ?? 0) + 55);
          pad.active = false;
          pad.respawnTimer = 9.5;
          this.emitEvent({
            type: 'boost_pickup',
            x: pad.x,
            z: pad.z,
            actorId: f.id,
            team: f.team,
            amount: 55,
          });
          break;
        }
      }
    }
  }

  private updateRocketBall(dt: number): void {
    const ball = this.rocketBall;
    if (!ball) return;

    if (ball.respawnTimer > 0) {
      ball.respawnTimer -= dt;
      if (ball.respawnTimer <= 0) {
        ball.respawnTimer = 0;
        ball.x = 0;
        ball.y = 5.2;
        ball.z = 0;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.spinX = 0;
        ball.spinZ = 0;
        ball.lastTouchTeam = null;
        ball.lastTouchId = null;
        ball.lastTouchName = null;
      }
      return;
    }

    // Gravity & 3D motion
    ball.vy -= 23.0 * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;

    // Ground bounce & rolling friction
    if (ball.y < ball.radius) {
      ball.y = ball.radius;
      if (Math.abs(ball.vy) > 2.2) {
        ball.vy = -ball.vy * 0.74;
      } else {
        ball.vy = 0;
      }
      const rollDrag = Math.exp(-0.55 * dt);
      ball.vx *= rollDrag;
      ball.vz *= rollDrag;
    } else {
      const airDrag = Math.exp(-0.18 * dt);
      ball.vx *= airDrag;
      ball.vz *= airDrag;
    }

    // Visual rolling spin angles
    ball.spinZ -= (ball.vx * dt) / Math.max(0.5, ball.radius);
    ball.spinX += (ball.vz * dt) / Math.max(0.5, ball.radius);

    // Fighter body collision / Ramming the Rocket Ball
    for (const f of this.fighters) {
      if (!f.alive) continue;
      const dx = ball.x - f.x;
      const dz = ball.z - f.z;
      const minD = ball.radius + 0.95;
      const d2 = dx * dx + dz * dz;
      const fy = (f.jumpY ?? 0) + 1.0;
      if (d2 < minD * minD && Math.abs(ball.y - fy) < 2.25) {
        const d = Math.max(0.01, Math.sqrt(d2));
        const nx = dx / d;
        const nz = dz / d;
        ball.x = f.x + nx * minD;
        ball.z = f.z + nz * minD;
        const fSpeed = Math.hypot(f.vx, f.vz);
        const kick = Math.max(12.5, fSpeed * (f.boosting ? 1.75 : 1.42));
        ball.vx = nx * kick + f.vx * 0.45;
        ball.vz = nz * kick + f.vz * 0.45;
        if (f.boosting || (f.jumpY ?? 0) > 0.25 || fSpeed > 10) {
          ball.vy = Math.max(ball.vy, f.boosting ? 9.5 : 6.0);
        }
        ball.lastTouchTeam = f.team;
        ball.lastTouchId = f.id;
        ball.lastTouchName = f.name;
        if (kick > 16) {
          this.emitEvent({
            type: 'ball_hit',
            x: ball.x,
            z: ball.z,
            actorId: f.id,
            team: f.team,
            amount: Math.round(kick),
          });
        }
      }
    }

    // Grappling Hooks can yank the Rocket Ball like Rocket League Plunger!
    for (const hook of this.hooks) {
      if (hook.returning || hook.hookedTargetId) continue;
      if (distSq(hook.x, hook.z, ball.x, ball.z) <= (ball.radius + 1.2) ** 2 && ball.y < 5.5) {
        const owner = this.fighters.find((item) => item.id === hook.ownerId);
        if (owner) {
          const dx = owner.x - ball.x;
          const dz = owner.z - ball.z;
          const d = Math.max(0.1, Math.hypot(dx, dz));
          ball.vx = (dx / d) * 26;
          ball.vz = (dz / d) * 26;
          ball.vy = Math.max(ball.vy, 7.5);
          ball.lastTouchTeam = owner.team;
          ball.lastTouchId = owner.id;
          ball.lastTouchName = owner.name;
          hook.returning = true;
          this.emitEvent({
            type: 'ball_hit',
            x: ball.x,
            z: ball.z,
            actorId: owner.id,
            team: owner.team,
            amount: 26,
            comicWord: 'قلاب توپ!',
          });
        }
      }
    }

    // Projectiles gently nudge the Rocket Ball
    for (const p of this.projectiles) {
      if (distSq(p.x, p.z, ball.x, ball.z) <= (ball.radius + 0.85) ** 2 && ball.y < 3.6) {
        const pSpd = Math.max(1, Math.hypot(p.vx, p.vz));
        ball.vx += (p.vx / pSpd) * 7.5;
        ball.vz += (p.vz / pSpd) * 7.5;
        ball.vy = Math.max(ball.vy, 3.2);
        const owner = this.fighters.find((item) => item.id === p.ownerId);
        if (owner) {
          ball.lastTouchTeam = owner.team;
          ball.lastTouchId = owner.id;
          ball.lastTouchName = owner.name;
        }
        p.life = 0;
      }
    }

    // Check Rocket League Team Goal Mouths!
    // Blue Goal sits at x = -57, z = 0 (Red Team scores by driving ball into x <= -56.5)
    // Red Goal sits at x = +57, z = 0 (Blue Team scores by driving ball into x >= +56.5)
    const GOAL_LINE_X = 56.5;
    const GOAL_HALF_W = 6.4;
    const GOAL_MAX_Y = 6.6;
    if (Math.abs(ball.z) <= GOAL_HALF_W && ball.y <= GOAL_MAX_Y) {
      if (ball.x >= GOAL_LINE_X || ball.x <= -GOAL_LINE_X) {
        const scoringTeam: TeamId = ball.x >= GOAL_LINE_X ? 'blue' : 'red';
        this.teamGoals[scoringTeam] = (this.teamGoals[scoringTeam] ?? 0) + 1;

        const goalReward = 120;
        const scorer =
          (ball.lastTouchTeam === scoringTeam && ball.lastTouchId
            ? this.fighters.find((f) => f.id === ball.lastTouchId)
            : null) ?? this.fighters.find((f) => f.team === scoringTeam && !f.isBot) ??
          this.fighters.find((f) => f.team === scoringTeam);

        if (scorer) {
          this.grantSudo(scorer, goalReward);
        } else {
          this.teamSudo[scoringTeam] += goalReward;
        }

        // Massive Rocket League Goal Explosion radial shockwave!
        const gx = ball.x >= GOAL_LINE_X ? 57 : -57;
        const gz = 0;
        for (const f of this.fighters) {
          if (!f.alive) continue;
          const dx = f.x - gx;
          const dz = f.z - gz;
          const dist = Math.hypot(dx, dz);
          if (dist < 28) {
            const nx = dist > 0.01 ? dx / dist : gx > 0 ? -1 : 1;
            const nz = dist > 0.01 ? dz / dist : 0;
            const impulse = (1 - dist / 28) * 32 + 10;
            f.vx += nx * impulse;
            f.vz += nz * impulse;
            f.jumpVy = Math.max(f.jumpVy ?? 0, 11.5);
          }
        }

        this.emitEvent({
          type: 'goal_scored',
          x: gx,
          z: gz,
          actorId: scorer?.id,
          team: scoringTeam,
          amount: goalReward,
          scorerName:
            ball.lastTouchTeam === scoringTeam && ball.lastTouchName
              ? ball.lastTouchName
              : scorer?.name ?? (scoringTeam === 'blue' ? 'تیم یخ‌شکن' : 'تیم آتشفشان'),
          comicWord: 'گُـــــل راکتی! ⚽🚀',
        });

        ball.respawnTimer = 2.4;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        return;
      }
    }

    // Bounce off circular arena rim
    const maxR = ARENA_RADIUS - 2.6;
    const distFromCenter = Math.hypot(ball.x, ball.z);
    if (distFromCenter > maxR) {
      const nx = ball.x / distFromCenter;
      const nz = ball.z / distFromCenter;
      ball.x = nx * maxR;
      ball.z = nz * maxR;
      const dot = ball.vx * nx + ball.vz * nz;
      if (dot > 0) {
        ball.vx -= 1.82 * dot * nx;
        ball.vz -= 1.82 * dot * nz;
      }
    }

    // Cap ball speed
    const spd = Math.hypot(ball.vx, ball.vz);
    if (spd > 44) {
      const sc = 44 / spd;
      ball.vx *= sc;
      ball.vz *= sc;
    }
  }

  private dropCarriedFlag(fighter: FighterState): void {
    if (!this.teamFlags) return;
    (['blue', 'red'] as TeamId[]).forEach((team) => {
      const flag = this.teamFlags![team];
      if (flag.status === 'carried' && flag.carrierId === fighter.id) {
        flag.status = 'dropped';
        flag.carrierId = null;
        flag.x = clamp(fighter.x, -ARENA_RADIUS + 4, ARENA_RADIUS - 4);
        flag.z = clamp(fighter.z, -ARENA_RADIUS + 4, ARENA_RADIUS - 4);
        flag.dropTimer = 10.0;
        this.emitEvent({
          type: 'flag_drop',
          x: flag.x,
          z: flag.z,
          actorId: fighter.id,
          team: flag.team,
          comicWord: 'پرچم افتاد!',
        });
      }
    });
  }

  private updateCaptureFlags(dt: number): void {
    if (!this.teamFlags) return;
    const teams: TeamId[] = ['blue', 'red'];

    for (const flagTeam of teams) {
      const flag = this.teamFlags[flagTeam];
      const enemyTeam: TeamId = flagTeam === 'blue' ? 'red' : 'blue';

      if (flag.status === 'carried') {
        const carrier = flag.carrierId
          ? this.fighters.find((f) => f.id === flag.carrierId)
          : undefined;
        if (!carrier || !carrier.alive) {
          flag.status = 'dropped';
          flag.carrierId = null;
          flag.dropTimer = 10.0;
          this.emitEvent({
            type: 'flag_drop',
            x: flag.x,
            z: flag.z,
            team: flag.team,
            comicWord: 'پرچم افتاد!',
          });
          continue;
        }

        // Flag tracks carrier smoothly
        flag.x = carrier.x;
        flag.z = carrier.z;

        // Check if carrier reached their OWN team base to score a Capture!
        const ownHome = this.teamFlags[carrier.team];
        if (distSq(carrier.x, carrier.z, ownHome.homeX, ownHome.homeZ) <= 5.6 * 5.6) {
          this.teamFlagCaptures[carrier.team] =
            (this.teamFlagCaptures[carrier.team] ?? 0) + 1;
          this.grantSudo(carrier, 80);

          // Immediately reset enemy flag to its home pedestal for fast-paced 20-capture sprints!
          flag.status = 'home';
          flag.carrierId = null;
          flag.x = flag.homeX;
          flag.z = flag.homeZ;
          flag.dropTimer = 0;

          this.emitEvent({
            type: 'flag_capture',
            x: ownHome.homeX,
            z: ownHome.homeZ,
            actorId: carrier.id,
            team: carrier.team,
            amount: 80,
            scorerName: carrier.name,
            comicWord: 'فتح پرچم! 🚩',
          });
        }
        continue;
      }

      if (flag.status === 'dropped') {
        flag.dropTimer -= dt;
        if (flag.dropTimer <= 0) {
          flag.status = 'home';
          flag.carrierId = null;
          flag.x = flag.homeX;
          flag.z = flag.homeZ;
          flag.dropTimer = 0;
          this.emitEvent({
            type: 'flag_return',
            x: flag.homeX,
            z: flag.homeZ,
            team: flag.team,
            comicWord: 'بازگشت پرچم!',
          });
          continue;
        }
        // Check friendly return or enemy pickup
        for (const f of this.fighters) {
          if (!f.alive) continue;
          if (distSq(f.x, f.z, flag.x, flag.z) > 2.65 * 2.65) continue;
          if (f.team === flagTeam) {
            flag.status = 'home';
            flag.carrierId = null;
            flag.x = flag.homeX;
            flag.z = flag.homeZ;
            flag.dropTimer = 0;
            this.grantSudo(f, 25);
            this.emitEvent({
              type: 'flag_return',
              x: flag.homeX,
              z: flag.homeZ,
              actorId: f.id,
              team: flag.team,
              scorerName: f.name,
              comicWord: 'پرچم برگشت!',
            });
            break;
          } else if (f.team === enemyTeam) {
            flag.status = 'carried';
            flag.carrierId = f.id;
            flag.dropTimer = 0;
            this.emitEvent({
              type: 'flag_pickup',
              x: f.x,
              z: f.z,
              actorId: f.id,
              team: f.team,
              scorerName: f.name,
              comicWord: 'پرچم گرفته شد! 🚩',
            });
            break;
          }
        }
        continue;
      }

      // status === 'home': Enemy touches pedestal to steal flag
      for (const f of this.fighters) {
        if (!f.alive || f.team !== enemyTeam) continue;
        if (distSq(f.x, f.z, flag.homeX, flag.homeZ) <= 2.85 * 2.85) {
          flag.status = 'carried';
          flag.carrierId = f.id;
          flag.x = f.x;
          flag.z = f.z;
          flag.dropTimer = 0;
          this.emitEvent({
            type: 'flag_pickup',
            x: flag.homeX,
            z: flag.homeZ,
            actorId: f.id,
            team: f.team,
            scorerName: f.name,
            comicWord: 'پرچم دزدیده شد! 🚩',
          });
          break;
        }
      }
    }
  }

  private computeBotInput(bot: FighterState, dt: number): FighterInput {
    const out: FighterInput = {
      moveX: 0,
      moveZ: 0,
      swing: false,
      smash: false,
      dash: false,
      hook: false,
      rally: false,
      boost: false,
      jump: false,
    };
    if (!bot.alive || bot.stunTimer > 0) return out;

    // Frame-rate-independent fair human-paced AI (prevents 60Hz frame-perfect bot spam!)
    const prevPause = this.botActionPause.get(bot.id) ?? 0;
    const actionPause = Math.max(0, prevPause - dt);
    this.botActionPause.set(bot.id, actionPause);

    const skillMul =
      this.difficulty === 'easy'
        ? 0.45
        : this.difficulty === 'epic'
          ? 0.88
          : 0.65;
    const moveScale =
      this.difficulty === 'easy' ? 0.80 : this.difficulty === 'epic' ? 0.96 : 0.88;
    const nextReactionDelay = () =>
      this.difficulty === 'easy'
        ? 0.56 + this.rand() * 0.42
        : this.difficulty === 'epic'
          ? 0.16 + this.rand() * 0.16
          : 0.34 + this.rand() * 0.30;

    // If mounted on turret, fire human-paced bursts with realistic aim spread
    if (bot.mountedTurretId && this.turret && this.turret.mountedById === bot.id) {
      let bestTarget: { x: number; z: number } | null = null;
      let bestD2 = 98 * 98;
      for (const e of this.fighters) {
        if (!e.alive || e.team === bot.team || e.invisTimer > 0 || e.flyTimer > 0) continue;
        const d2 = distSq(bot.x, bot.z, e.x, e.z);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestTarget = e;
        }
      }
      if (bestTarget) {
        const spread =
          this.difficulty === 'easy' ? 0.24 : this.difficulty === 'epic' ? 0.06 : 0.14;
        const jitter = (this.rand() - 0.5) * spread;
        out.aimAngle = Math.atan2(bestTarget.x - bot.x, bestTarget.z - bot.z) + jitter;
        if (actionPause <= 0) {
          out.swing = true;
          this.botActionPause.set(
            bot.id,
            this.difficulty === 'easy' ? 0.26 : this.difficulty === 'epic' ? 0.11 : 0.18
          );
        }
      }
      return out;
    }

    // 1. Retreat to team hearth if low HP
    if (bot.hp < bot.maxHp * 0.28) {
      if (bot.mysticCooldown <= 0 && this.rand() < dt * 0.55 * skillMul) {
        out.mystic = true;
      }
      const base = TEAM_META[bot.team];
      const dx = base.baseX - bot.x;
      const dz = base.baseZ - bot.z;
      const d = Math.hypot(dx, dz);
      if (d > 3.5) {
        out.moveX = (dx / d) * moveScale;
        out.moveZ = (dz / d) * moveScale;
        if (d > 11 && bot.dashCooldown <= 0 && bot.stamina > 35 && this.rand() < dt * 0.45 * skillMul) {
          out.dash = true;
        }
        return out;
      }
    }

    // Smart bots heal wounded teammates with team_heal mystic power (at human reaction speed)
    const teammates = this.getTeammates(bot);
    if (bot.mysticCooldown <= 0 && bot.mysticPower === 'team_heal') {
      const anyWoundedMate = teammates.some((m) => m.alive && m.hp < m.maxHp * 0.62);
      if ((anyWoundedMate || bot.hp < bot.maxHp * 0.55) && this.rand() < dt * 0.6 * skillMul) {
        out.mystic = true;
      }
    }

    // 2. Check if any human teammate issued a Rally command!
    const rally = this.rallyPoints[bot.team];
    const hasHumanMate = teammates.some((m) => !m.isBot);
    if (rally.timer > 0 && hasHumanMate) {
      const rd = Math.hypot(rally.x - bot.x, rally.z - bot.z);
      if (rd > 6.5) {
        out.moveX = (rally.x - bot.x) / rd;
        out.moveZ = (rally.z - bot.z) / rd;
        if (rd > 14 && bot.dashCooldown <= 0 && bot.stamina > 35 && this.rand() < dt * 0.65) {
          out.dash = true;
        }
        return out;
      }
    }

    // 3. Pick up nearby Sudo drops first
    let bestDrop: SudoDropState | null = null;
    let bestDropD2 = 13 * 13;
    for (const drop of this.drops) {
      if (drop.age < 0.25) continue;
      const d2 = distSq(bot.x, bot.z, drop.x, drop.z);
      if (d2 < bestDropD2) {
        bestDropD2 = d2;
        bestDrop = drop;
      }
    }
    if (bestDrop) {
      const dx = bestDrop.x - bot.x;
      const dz = bestDrop.z - bot.z;
      const d = Math.max(0.1, Math.hypot(dx, dz));
      out.moveX = (dx / d) * moveScale;
      out.moveZ = (dz / d) * moveScale;
      return out;
    }

    // 3a. Capture the Flag Dedicated Bot AI!
    if (this.ruleMode === 'capture_flag' && this.teamFlags) {
      const ownFlag = this.teamFlags[bot.team];
      const enemyTeam: TeamId = bot.team === 'blue' ? 'red' : 'blue';
      const enemyFlag = this.teamFlags[enemyTeam];

      // Priority 1: If this bot is carrying the enemy flag, SPRINT straight home!
      if (enemyFlag.status === 'carried' && enemyFlag.carrierId === bot.id) {
        const hdx = ownFlag.homeX - bot.x;
        const hdz = ownFlag.homeZ - bot.z;
        const hd = Math.max(0.1, Math.hypot(hdx, hdz));
        out.moveX = (hdx / hd) * moveScale;
        out.moveZ = (hdz / hd) * moveScale;
        out.aimAngle = Math.atan2(hdx, hdz);
        if (hd > 10 && bot.dashCooldown <= 0 && bot.stamina >= 25) {
          out.dash = true;
        }
        // Defend self if an enemy blocks right in front
        for (const e of this.fighters) {
          if (!e.alive || e.team === bot.team) continue;
          if (distSq(e.x, e.z, bot.x, bot.z) < 3.5 * 3.5 && actionPause <= 0 && bot.swingCooldown <= 0) {
            out.aimAngle = Math.atan2(e.x - bot.x, e.z - bot.z);
            out.swing = true;
            this.botActionPause.set(bot.id, nextReactionDelay());
            break;
          }
        }
        return out;
      }

      // Priority 2: If our own flag is dropped nearby, touch it to return immediately
      if (ownFlag.status === 'dropped') {
        const rdx = ownFlag.x - bot.x;
        const rdz = ownFlag.z - bot.z;
        const rd = Math.hypot(rdx, rdz);
        if (rd < 30) {
          out.moveX = (rdx / Math.max(0.1, rd)) * moveScale;
          out.moveZ = (rdz / Math.max(0.1, rd)) * moveScale;
          if (rd > 10 && bot.dashCooldown <= 0 && bot.stamina >= 30) out.dash = true;
          return out;
        }
      }

      // Priority 3: If enemy stole our flag and is closer than enemy base, hunt the carrier!
      if (ownFlag.status === 'carried' && ownFlag.carrierId) {
        const carrier = this.fighters.find((f) => f.id === ownFlag.carrierId && f.alive);
        if (carrier) {
          const cdx = carrier.x - bot.x;
          const cdz = carrier.z - bot.z;
          const cd = Math.hypot(cdx, cdz);
          if (cd < 26) {
            out.moveX = (cdx / Math.max(0.1, cd)) * moveScale;
            out.moveZ = (cdz / Math.max(0.1, cd)) * moveScale;
            out.aimAngle = Math.atan2(cdx, cdz);
            if (cd < 4.0 && actionPause <= 0 && bot.swingCooldown <= 0) {
              out.swing = true;
              this.botActionPause.set(bot.id, nextReactionDelay());
            } else if (cd > 7 && cd < 15 && bot.hookCooldown <= 0 && bot.stamina >= 28 && actionPause <= 0) {
              out.hook = true;
              this.botActionPause.set(bot.id, nextReactionDelay());
            } else if (cd > 11 && bot.dashCooldown <= 0 && bot.stamina >= 30) {
              out.dash = true;
            }
            return out;
          }
        }
      }

      // Priority 4: If enemy flag is available ('home' or 'dropped'), sprint to capture it!
      if (enemyFlag.status !== 'carried') {
        const fdx = enemyFlag.x - bot.x;
        const fdz = enemyFlag.z - bot.z;
        const fd = Math.max(0.1, Math.hypot(fdx, fdz));
        out.moveX = (fdx / fd) * moveScale;
        out.moveZ = (fdz / fd) * moveScale;
        out.aimAngle = Math.atan2(fdx, fdz);
        if (fd > 12 && bot.dashCooldown <= 0 && bot.stamina >= 32 && this.rand() < dt * 0.9) {
          out.dash = true;
        }
        // Strike enemies obstructing the path
        for (const e of this.fighters) {
          if (!e.alive || e.team === bot.team) continue;
          if (distSq(e.x, e.z, bot.x, bot.z) < 4.2 * 4.2 && actionPause <= 0 && bot.swingCooldown <= 0) {
            out.aimAngle = Math.atan2(e.x - bot.x, e.z - bot.z);
            out.swing = true;
            this.botActionPause.set(bot.id, nextReactionDelay());
            break;
          }
        }
        return out;
      }
    }

    // 3b. Gol Koochik (Rocket League) Striker AI!
    if (this.ruleMode === 'gol_koochik' && this.rocketBall && this.rocketBall.respawnTimer <= 0) {
      const ball = this.rocketBall;
      const ballDist = Math.hypot(ball.x - bot.x, ball.z - bot.z);
      if (ballDist < 48.0) {
        const enemyGoalX = bot.team === 'blue' ? 57 : -57;
        const gdx = enemyGoalX - ball.x;
        const gdz = 0 - ball.z;
        const gd = Math.max(0.1, Math.hypot(gdx, gdz));
        const approachX = ball.x - (gdx / gd) * 2.1;
        const approachZ = ball.z - (gdz / gd) * 2.1;
        const adx = (ballDist < 4.4 ? ball.x : approachX) - bot.x;
        const adz = (ballDist < 4.4 ? ball.z : approachZ) - bot.z;
        const ad = Math.max(0.1, Math.hypot(adx, adz));
        out.moveX = (adx / ad) * moveScale;
        out.moveZ = (adz / ad) * moveScale;
        out.aimAngle = Math.atan2(gdx, gdz);
        if ((bot.boost ?? 0) > 22 && ballDist < 16) {
          out.boost = true;
        }
        if (ballDist < 4.8 && ball.y > 2.4 && (bot.jumpY ?? 0) <= 0.02 && this.rand() < dt * 2.4) {
          out.jump = true;
        }
        if (ballDist < 4.6 && actionPause <= 0 && bot.swingCooldown <= 0) {
          out.swing = true;
          this.botActionPause.set(bot.id, nextReactionDelay());
        }
        return out;
      }
    }

    // 4. Score best target (balanced between farming crystals/NPCs and dueling so bots don't dogpile!)
    let targetX = 0;
    let targetZ = 0;
    let targetRadius = 1.0;
    let isCombatTarget = false;
    let bestScore = -1e9;

    for (const enemy of this.fighters) {
      if (
        !enemy.alive ||
        enemy.team === bot.team ||
        enemy.invisTimer > 0 ||
        enemy.flyTimer > 0
      ) {
        continue;
      }
      const d = Math.hypot(enemy.x - bot.x, enemy.z - bot.z);
      const score = 40 - d * 1.8 + (enemy.hp < enemy.maxHp * 0.45 ? 10 : 0);
      if (score > bestScore) {
        bestScore = score;
        targetX = enemy.x;
        targetZ = enemy.z;
        targetRadius = 0.9;
        isCombatTarget = true;
      }
    }

    for (const npc of this.npcs) {
      if (!npc.alive) continue;
      const d = Math.hypot(npc.x - bot.x, npc.z - bot.z);
      if (npc.kind === 'yeti' && bot.level < 2 && bot.hp < 260) continue;
      const score = 38 + npc.sudoReward * 0.28 - d * 1.5;
      if (score > bestScore) {
        bestScore = score;
        targetX = npc.x;
        targetZ = npc.z;
        targetRadius = npc.radius;
        isCombatTarget = true;
      }
    }

    for (const res of this.resources) {
      if (!res.alive) continue;
      const d = Math.hypot(res.x - bot.x, res.z - bot.z);
      const value = res.kind === 'crystal' ? 42 : res.kind === 'iron' ? 30 : 22;
      const score = value - d * 1.4;
      if (score > bestScore) {
        bestScore = score;
        targetX = res.x;
        targetZ = res.z;
        targetRadius = res.radius;
        isCombatTarget = false;
      }
    }

    const dx = targetX - bot.x;
    const dz = targetZ - bot.z;
    const d = Math.hypot(dx, dz);
    const aimJitter =
      this.difficulty === 'easy'
        ? (this.rand() - 0.5) * 0.28
        : this.difficulty === 'normal'
          ? (this.rand() - 0.5) * 0.14
          : (this.rand() - 0.5) * 0.05;

    const botWeapon = getHeroPreset(bot.style, bot.customHero).weapon;
    const botIsRanged =
      botWeapon === 'pistol' ||
      botWeapon === 'rifle' ||
      botWeapon === 'staff' ||
      bot.specialWeaponId === 'dragon_flamethrower' ||
      bot.specialWeaponId === 'frost_minigun' ||
      bot.specialWeaponId === 'hell_shotgun' ||
      bot.specialWeaponId === 'laser_sniper' ||
      bot.specialWeaponId === 'plasma_rpg' ||
      bot.specialWeaponId === 'railgun_x' ||
      bot.specialWeaponId === 'tesla_cannon' ||
      bot.specialWeaponId === 'venom_crossbow' ||
      bot.specialWeaponId === 'phoenix_cannon';
    const effectiveRange =
      bot.specialWeaponId === 'laser_sniper' ||
      bot.specialWeaponId === 'railgun_x' ||
      bot.specialWeaponId === 'venom_crossbow' ||
      botWeapon === 'rifle'
        ? 15.2
        : bot.specialWeaponId === 'hell_shotgun'
          ? 8.5
          : botIsRanged
            ? 11.4
            : targetRadius + 2.05;

    if (d > effectiveRange) {
      out.moveX = (dx / Math.max(0.1, d)) * moveScale;
      out.moveZ = (dz / Math.max(0.1, d)) * moveScale;
      out.aimAngle = Math.atan2(dx, dz) + aimJitter;
      if (
        actionPause <= 0 &&
        isCombatTarget &&
        d > 6.5 &&
        d < 15.5 &&
        bot.hookCooldown <= 0 &&
        bot.stamina >= 28 &&
        this.rand() < dt * 0.22 * skillMul
      ) {
        out.hook = true;
        this.botActionPause.set(bot.id, nextReactionDelay());
      } else if (
        d > 15 &&
        bot.dashCooldown <= 0 &&
        bot.stamina > 50 &&
        this.rand() < dt * 0.28 * skillMul
      ) {
        out.dash = true;
      } else if (d > 16 && (bot.boost ?? 0) > 35) {
        out.boost = true;
      }
    } else {
      out.aimAngle = Math.atan2(dx, dz) + aimJitter;
      // Ranged bots gently kite/strafe if too close
      if (botIsRanged && d < 5.0 && isCombatTarget) {
        out.moveX = -(dx / Math.max(0.1, d)) * 0.42 * moveScale;
        out.moveZ = -(dz / Math.max(0.1, d)) * 0.42 * moveScale;
      }
      if (actionPause <= 0) {
        if (
          isCombatTarget &&
          bot.mysticCooldown <= 0 &&
          this.rand() < dt * 0.18 * skillMul
        ) {
          out.mystic = true;
          this.botActionPause.set(bot.id, nextReactionDelay() + 0.18);
        } else if (
          isCombatTarget &&
          bot.smashCooldown <= 0 &&
          bot.stamina >= 40 &&
          this.rand() < dt * 0.38 * skillMul
        ) {
          out.smash = true;
          this.botActionPause.set(bot.id, nextReactionDelay() + 0.16);
        } else if (bot.swingCooldown <= 0) {
          out.swing = true;
          this.botActionPause.set(bot.id, nextReactionDelay());
        }
      }
    }

    return out;
  }

  public getSnapshot(flushEvents: boolean): MatchSnapshot {
    const events = flushEvents ? this.pendingEvents.splice(0) : [...this.pendingEvents];
    return {
      tick: this.tick,
      realm: this.realm,
      ruleMode: this.ruleMode,
      timeRemaining: this.timeRemaining,
      teamSudo: { ...this.teamSudo },
      teamKills: { ...this.teamKills },
      teamGoals: { ...this.teamGoals },
      teamFlagCaptures: { ...this.teamFlagCaptures },
      targetFlagCaptures: TARGET_FLAG_CAPTURES,
      teamFlags: this.teamFlags
        ? {
            blue: { ...this.teamFlags.blue },
            red: { ...this.teamFlags.red },
          }
        : null,
      killGoal: this.killGoal,
      weather: { ...this.weather },
      centerControlTeam: this.centerControlTeam,
      winner: this.winner,
      fighters: this.fighters.map((f) => ({ ...f })),
      pets: this.pets.map((p) => ({ ...p })),
      npcs: this.npcs.map((n) => ({ ...n })),
      resources: this.resources.map((r) => ({ ...r })),
      drops: this.drops.map((d) => ({ ...d })),
      hooks: this.hooks.map((h) => ({ ...h })),
      animals: this.animals.map((a) => ({ ...a })),
      traps: this.traps.map((t) => ({ ...t })),
      safeZones: this.safeZones.map((sz) => ({ ...sz })),
      projectiles: this.projectiles.map((p) => ({ ...p })),
      turret: this.turret ? { ...this.turret } : null,
      strikes: this.strikes.map((s) => ({ ...s })),
      airRaidWave: this.airRaidWave ? { ...this.airRaidWave } : null,
      rocketBall: this.rocketBall ? { ...this.rocketBall } : null,
      boostPads: this.boostPads.map((b) => ({ ...b })),
      events,
    };
  }
}
