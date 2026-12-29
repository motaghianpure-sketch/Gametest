import {
  ARENA_RADIUS,
  COMIC_HIT_WORDS,
  COMIC_SMASH_WORDS,
  HERO_PRESETS,
  MATCH_DURATION_SEC,
  SUDO_PER_LEVEL,
  TEAM_META,
  WIN_SUDO_GOAL,
  getHeroPreset,
} from './types.ts';
import type {
  AnimalKind,
  AnimalState,
  Difficulty,
  FighterInput,
  FighterState,
  GameEvent,
  HeroStyle,
  HookState,
  LobbyPlayer,
  MatchSnapshot,
  NpcKind,
  NpcState,
  ProjectileState,
  RealmId,
  ResourceKind,
  ResourceNodeState,
  SudoDropState,
  TeamId,
  TrapState,
} from './types.ts';

const ALL_HERO_STYLES: HeroStyle[] = [
  'viking',
  'crown',
  'beanie',
  'ushanka',
  'commander',
  'butcher',
  'zoleikha',
];

const BASE_HP = 200;
const BASE_STAMINA = 110;
const BASE_ATTACK = 20;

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
  public timeRemaining = MATCH_DURATION_SEC;
  public teamSudo: Record<TeamId, number> = { blue: 0, red: 0 };
  public centerControlTeam: TeamId | null = null;
  public winner: TeamId | 'draw' | null = null;
  public fighters: FighterState[] = [];
  public npcs: NpcState[] = [];
  public resources: ResourceNodeState[] = [];
  public drops: SudoDropState[] = [];
  public hooks: HookState[] = [];
  public animals: AnimalState[] = [];
  public traps: TrapState[] = [];
  public projectiles: ProjectileState[] = [];

  private pendingEvents: GameEvent[] = [];
  private nextEventId = 1;
  private nextDropId = 1;
  private nextHookId = 1;
  private nextProjId = 1;
  private inputs = new Map<string, FighterInput>();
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
    realm: RealmId = 'glacier'
  ): string {
    this.difficulty = difficulty;
    const preset = getHeroPreset(playerStyle);
    const human: LobbyPlayer = {
      id: 'local_player',
      name: playerName.trim() || preset.titleFa,
      team: 'blue',
      style: playerStyle,
      isHost: true,
    };
    this.initMatch([human], realm);
    return human.id;
  }

  public initMatch(humanPlayers: LobbyPlayer[], realm: RealmId = 'glacier'): void {
    this.tick = 0;
    this.realm = realm;
    this.timeRemaining = MATCH_DURATION_SEC;
    this.teamSudo = { blue: 0, red: 0 };
    this.centerControlTeam = null;
    this.winner = null;
    this.fighters = [];
    this.npcs = [];
    this.resources = [];
    this.drops = [];
    this.hooks = [];
    this.animals = [];
    this.traps = [];
    this.projectiles = [];
    this.pendingEvents = [];
    this.inputs.clear();
    this.centerTickAccum = 0;
    this.rngSeed = (Date.now() & 0xfffffff) || 4242;

    const bluePlayers = humanPlayers.filter((p) => p.team === 'blue').slice(0, 2);
    const redPlayers = humanPlayers.filter((p) => p.team === 'red').slice(0, 2);

    // Ensure the player's chosen hero is guaranteed, and fill bots with diverse mixes of all 7 heroes!
    const usedStyles = new Set<HeroStyle>(humanPlayers.map((p) => p.style));
    const availableBotPresets = HERO_PRESETS.filter((h) => !usedStyles.has(h.style));
    for (let i = availableBotPresets.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      const tmp = availableBotPresets[i];
      availableBotPresets[i] = availableBotPresets[j];
      availableBotPresets[j] = tmp;
    }
    let fallbackIdx = 0;
    const pickBotPreset = () => {
      const next = availableBotPresets.shift();
      if (next) return next;
      const st = ALL_HERO_STYLES[fallbackIdx++ % ALL_HERO_STYLES.length];
      return getHeroPreset(st);
    };

    // Build 2 blue fighters (humans + AI fill)
    for (let slot = 0; slot < 2; slot++) {
      const hp = bluePlayers[slot];
      const spawnX = TEAM_META.blue.baseX + (slot === 0 ? 2 : -2);
      const spawnZ = slot === 0 ? -4 : 4;
      if (hp) {
        this.fighters.push(
          this.createFighter(hp.id, hp.name, 'blue', hp.style, false, spawnX, spawnZ, 0)
        );
      } else {
        const botPreset = pickBotPreset();
        this.fighters.push(
          this.createFighter(
            `bot_blue_${slot}`,
            botPreset.titleFa,
            'blue',
            botPreset.style,
            true,
            spawnX,
            spawnZ,
            0
          )
        );
      }
    }

    // Build 2 red fighters (humans + AI fill)
    for (let slot = 0; slot < 2; slot++) {
      const hp = redPlayers[slot];
      const spawnX = TEAM_META.red.baseX + (slot === 0 ? -2 : 2);
      const spawnZ = slot === 0 ? -4 : 4;
      if (hp) {
        this.fighters.push(
          this.createFighter(hp.id, hp.name, 'red', hp.style, false, spawnX, spawnZ, Math.PI)
        );
      } else {
        const botPreset = pickBotPreset();
        this.fighters.push(
          this.createFighter(
            `bot_red_${slot}`,
            botPreset.titleFa,
            'red',
            botPreset.style,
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
  }

  public switchFighterStyle(fighterId: string, newStyle: HeroStyle, newName?: string): boolean {
    const f = this.fighters.find((item) => item.id === fighterId);
    if (!f) return false;
    f.style = newStyle;
    if (newName && newName.trim()) {
      f.name = newName.trim().slice(0, 18);
    }
    return true;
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
      hp: BASE_HP,
      maxHp: BASE_HP,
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
      hookCooldown: 0,
      stunTimer: 0,
      hitFlashTimer: 0,
      invulnTimer: 0,
      rallyTimer: 0,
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

    spots.forEach((spot, idx) => {
      const cfg = this.getNpcConfig(spot.kind);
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
        hp: cfg.maxHp,
        maxHp: cfg.maxHp,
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
          maxHp: 52,
          attackPower: 9,
          sudoReward: 34,
          radius: 1.05,
        };
      case 'snowman':
        return {
          nameFa: 'آدم‌برفی عصبانی',
          maxHp: 92,
          attackPower: 13,
          sudoReward: 56,
          radius: 1.35,
        };
      case 'polar_bear':
        return {
          nameFa: 'خرس قطبی',
          maxHp: 116,
          attackPower: 16,
          sudoReward: 68,
          radius: 1.5,
        };
      case 'lion':
        return {
          nameFa: 'شیر جنگل',
          maxHp: 108,
          attackPower: 17,
          sudoReward: 66,
          radius: 1.4,
        };
      case 'grizzly':
        return {
          nameFa: 'خرس گریزلی',
          maxHp: 148,
          attackPower: 20,
          sudoReward: 88,
          radius: 1.65,
        };
      case 'demon':
        return {
          nameFa: 'شیطان آتشین',
          maxHp: 112,
          attackPower: 17,
          sudoReward: 74,
          radius: 1.35,
        };
      case 'yeti':
        return {
          nameFa: 'غارنشین یخی',
          maxHp: 192,
          attackPower: 21,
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
          ? { hp: 85, sudo: 44, radius: 1.35 }
          : item.kind === 'iron'
            ? { hp: 65, sudo: 26, radius: 1.3 }
            : { hp: 45, sudo: 16, radius: 1.2 };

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
    // Explosive Lava Mines specifically in the Volcanic Realm!
    if (this.realm !== 'volcano') return;
    const trapCoords: Array<[number, number]> = [
      [-14, -8],
      [14, 8],
      [-14, 8],
      [14, -8],
      [0, -16],
      [0, 16],
      [-32, -8],
      [32, 8],
      [-22, -32],
      [22, 32],
      [-22, 32],
      [22, -32],
      [-38, 0],
      [38, 0],
    ];
    trapCoords.forEach(([x, z], idx) => {
      this.traps.push({
        id: `trap_${idx}`,
        x,
        z,
        armed: true,
        cooldown: 0,
        radius: 2.35,
      });
    });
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
      rally: input.rally || Boolean(prev?.rally),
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

    // Decay rally beacons
    (['blue', 'red'] as TeamId[]).forEach((t) => {
      if (this.rallyPoints[t].timer > 0) {
        this.rallyPoints[t].timer = Math.max(0, this.rallyPoints[t].timer - clampedDt);
      }
    });

    // Update fighters
    for (const fighter of this.fighters) {
      let input: FighterInput;
      if (fighter.isBot) {
        input = this.computeBotInput(fighter);
      } else {
        input = this.inputs.get(fighter.id) ?? {
          moveX: 0,
          moveZ: 0,
          swing: false,
          smash: false,
          dash: false,
          hook: false,
          rally: false,
        };
        // Clear edge flags after reading
        this.inputs.set(fighter.id, {
          ...input,
          swing: false,
          smash: false,
          dash: false,
          hook: false,
          rally: false,
          emote: undefined,
        });
      }
      this.updateFighter(fighter, input, clampedDt);
    }

    // Fighter-fighter soft body separation
    for (let i = 0; i < this.fighters.length; i++) {
      const a = this.fighters[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.fighters.length; j++) {
        const b = this.fighters[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        const minD = 1.65;
        if (d2 > 0.0001 && d2 < minD * minD) {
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

    // Update Demon Fireballs & Volcano Explosive Traps
    this.updateProjectiles(clampedDt);
    this.updateTraps(clampedDt);

    // Update Ambient Roaming Wildlife Animals
    this.updateAnimals(clampedDt);

    // Update Sudo drops & pickup
    this.updateDrops(clampedDt);

    // Center Frozen Crown Ring strategic control
    this.updateCenterControl(clampedDt);

    // Check win conditions
    if (this.teamSudo.blue >= WIN_SUDO_GOAL) {
      this.winner = 'blue';
    } else if (this.teamSudo.red >= WIN_SUDO_GOAL) {
      this.winner = 'red';
    } else if (this.timeRemaining <= 0) {
      if (this.teamSudo.blue > this.teamSudo.red) this.winner = 'blue';
      else if (this.teamSudo.red > this.teamSudo.blue) this.winner = 'red';
      else this.winner = 'draw';
    }

    return this.getSnapshot(true);
  }

  private updateFighter(f: FighterState, input: FighterInput, dt: number): void {
    f.swingTimer = Math.max(0, f.swingTimer - dt);
    f.swingCooldown = Math.max(0, f.swingCooldown - dt);
    f.smashTimer = Math.max(0, f.smashTimer - dt);
    f.smashCooldown = Math.max(0, f.smashCooldown - dt);
    f.dashTimer = Math.max(0, f.dashTimer - dt);
    f.dashCooldown = Math.max(0, f.dashCooldown - dt);
    f.hookCooldown = Math.max(0, f.hookCooldown - dt);
    f.stunTimer = Math.max(0, f.stunTimer - dt);
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    f.rallyTimer = Math.max(0, f.rallyTimer - dt);

    if (!f.alive) {
      f.respawnTimer -= dt;
      if (f.respawnTimer <= 0) {
        const base = TEAM_META[f.team];
        f.alive = true;
        f.hp = f.maxHp;
        f.stamina = f.maxStamina;
        f.x = base.baseX + (this.rand() - 0.5) * 4;
        f.z = base.baseZ + (this.rand() - 0.5) * 6;
        f.vx = 0;
        f.vz = 0;
        f.invulnTimer = 1.6;
      }
      return;
    }

    // Regenerate stamina smoothly
    const staminaRegen = f.stunTimer > 0 ? 10 : 24 + (f.level - 1) * 1.5;
    f.stamina = Math.min(f.maxStamina, f.stamina + staminaRegen * dt);

    // Passive warm hearth healing at own team camp
    const base = TEAM_META[f.team];
    if (distSq(f.x, f.z, base.baseX, base.baseZ) < 6.5 * 6.5) {
      f.hp = Math.min(f.maxHp, f.hp + 18 * dt);
    }

    // Voice Emotes (Laugh / Oh Yesss / Help Me!)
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

    // Rally ping for teammate (also cries "کمکم کن!")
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

    // Movement with playful icy inertia
    const moveLen = Math.hypot(input.moveX, input.moveZ);
    const mx = moveLen > 0.01 ? input.moveX / Math.max(1, moveLen) : 0;
    const mz = moveLen > 0.01 ? input.moveZ / Math.max(1, moveLen) : 0;

    if (f.stunTimer <= 0) {
      const heroPreset = getHeroPreset(f.style);
      const moveSpeed = (10.8 + Math.min(2.4, (f.level - 1) * 0.22)) * heroPreset.speedMultiplier;
      const accel = f.dashTimer > 0 ? 12 : 42;
      f.vx += (mx * moveSpeed - f.vx) * Math.min(1, accel * dt * 0.22);
      f.vz += (mz * moveSpeed - f.vz) * Math.min(1, accel * dt * 0.22);

      // Update facing
      if (typeof input.aimAngle === 'number' && !Number.isNaN(input.aimAngle)) {
        const diff = angleDiff(input.aimAngle, f.facing);
        f.facing = normalizeAngle(f.facing + diff * Math.min(1, dt * 18));
      } else if (moveLen > 0.15) {
        const targetAngle = Math.atan2(mx, mz);
        const diff = angleDiff(targetAngle, f.facing);
        f.facing = normalizeAngle(f.facing + diff * Math.min(1, dt * 14));
      }

      // Ice Dash (Shift)
      if (input.dash && f.dashCooldown <= 0 && f.stamina >= 20) {
        f.stamina -= 20;
        f.dashCooldown = 1.65;
        f.dashTimer = 0.22;
        f.invulnTimer = Math.max(f.invulnTimer, 0.2);
        const dirX = moveLen > 0.15 ? mx : Math.sin(f.facing);
        const dirZ = moveLen > 0.15 ? mz : Math.cos(f.facing);
        f.vx = dirX * (26 * heroPreset.speedMultiplier);
        f.vz = dirZ * (26 * heroPreset.speedMultiplier);
        this.emitEvent({
          type: 'dash',
          x: f.x,
          z: f.z,
          actorId: f.id,
          team: f.team,
        });
      }

      // Grappling Hook (Q / Hook Button) — yank fleeing enemies straight back to you!
      if (input.hook && f.hookCooldown <= 0 && f.stamina >= 16) {
        f.stamina -= 16;
        f.hookCooldown = 3.8;
        const speed = 46;
        const fx = Math.sin(f.facing);
        const fz = Math.cos(f.facing);
        this.hooks.push({
          id: `hook_${this.nextHookId++}`,
          ownerId: f.id,
          team: f.team,
          x: f.x + fx * 1.2,
          z: f.z + fz * 1.2,
          vx: fx * speed,
          vz: fz * speed,
          returning: false,
          hookedTargetId: null,
          hookedIsNpc: false,
          life: 0.52,
        });
        this.emitEvent({
          type: 'hook_cast',
          x: f.x,
          z: f.z,
          actorId: f.id,
          team: f.team,
        });
      }

      // Hero Unique Magic Special Attack (E / Right Click / Special Button)
      if (input.smash && f.smashCooldown <= 0 && f.stamina >= 28) {
        f.stamina -= 28;
        f.smashCooldown = 2.4;
        f.swingCooldown = Math.max(f.swingCooldown, 0.38);
        this.performHeroSpecial(f);
      }
      // Basic Weapon Attack (Space / Left Click / Right Stick)
      else if (input.swing && f.swingCooldown <= 0 && f.stamina >= 10) {
        f.stamina -= 10;
        const weapon = heroPreset.weapon;
        f.swingCooldown =
          weapon === 'knife'
            ? 0.26
            : weapon === 'scissors'
              ? 0.29
              : weapon === 'sword'
                ? 0.3
                : weapon === 'pistol'
                  ? 0.34
                  : weapon === 'cleaver'
                    ? 0.38
                    : 0.35;
        f.swingTimer = 0.32;
        f.swingCombo = (f.swingCombo + 1) % 3;

        if (weapon === 'pistol') {
          // Oghab-Ali's Pistol: punchy close-quarters shot with fair range matching Chogan reach!
          const fx = Math.sin(f.facing);
          const fz = Math.cos(f.facing);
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
            life: 0.145, // ~4.35 units total reach from hero — matches Chogan reach fairly!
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
          f.vx += Math.sin(f.facing) * 4.2;
          f.vz += Math.cos(f.facing) * 4.2;
          this.performAttack(f, false);
        }
      }
    } else {
      // Ice friction while sliding stunned
      const friction = Math.exp(-3.6 * dt);
      f.vx *= friction;
      f.vz *= friction;
    }

    // Subtle ice drag when idle
    if (moveLen < 0.05 && f.dashTimer <= 0) {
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
    const preset = getHeroPreset(f.style);
    const fx = Math.sin(f.facing);
    const fz = Math.cos(f.facing);

    this.emitEvent({
      type: 'hero_special',
      x: f.x,
      z: f.z,
      actorId: f.id,
      team: f.team,
      heroStyle: f.style,
      phraseFa: preset.specialPhraseFa,
    });

    if (f.style === 'viking') {
      // میرقلی: پرتاب آجر انفجاری (2× main weapon damage + fiery AoE blast!)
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
    } else if (f.style === 'crown') {
      // عقاب‌علی: تیراندازی چرخشی در همه جهات ۳۶۰ درجه (1.5× attack damage!)
      f.smashTimer = 0.56;
      const bulletCount = 12;
      const spd = 28;
      const dmg = Math.round(f.attackPower * 1.5);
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
          life: 0.24, // ~6.7 unit whirlwind gun ring!
          facing: ang,
        });
      }
    } else if (f.style === 'ushanka') {
      // وثوق‌علی: پرتاب کبوتر جادویی ("داش ما خودمون اینکاره‌ایم!" + صدای مرغ!)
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
    } else if (f.style === 'commander') {
      // فرمانده سفیر: پرتاب ۳ چاقوی تاکتیکال سریع در زاویه بادبزنی!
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
    } else if (f.style === 'butcher') {
      // قصاب: پرتاب ساطور چرخشی غول‌پیکر با دمیج دوبرابر و پخش خون!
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
    } else if (f.style === 'zoleikha') {
      // زلیخا: موج قیچیِ رعدآسا (چرخشی، سریع و بُرنده!)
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
    } else {
      // پیتر: چرخ‌چوگان تندباد ("برو کنار بزار باد بیاد!")
      f.smashTimer = 0.62;
      this.performAttack(f, true);
    }
  }

  private performAttack(attacker: FighterState, isSmash: boolean): void {
    const weapon = getHeroPreset(attacker.style).weapon;
    const reach = isSmash ? 4.35 : weapon === 'cleaver' ? 3.95 : weapon === 'knife' ? 3.45 : 3.75;
    const weaponMul =
      isSmash ? 1.75 : weapon === 'cleaver' ? 1.18 : weapon === 'scissors' ? 1.04 : weapon === 'knife' ? 0.94 : 1.0;
    const damage = Math.round(attacker.attackPower * weaponMul);
    const knockback = isSmash ? 23 : weapon === 'cleaver' ? 14.5 : 12.5;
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

    const hitConeDot = isSmash ? -1.1 : 0.12; // 360 deg for smash, ~165 deg generous arc for chogan swing

    // 1. Hit enemy fighters
    for (const target of this.fighters) {
      if (!target.alive || target.team === attacker.team || target.invulnTimer > 0) continue;
      const dx = target.x - attacker.x;
      const dz = target.z - attacker.z;
      const d = Math.hypot(dx, dz);
      if (d > reach + 0.75) continue;
      const nx = d > 0.01 ? dx / d : fx;
      const nz = d > 0.01 ? dz / d : fz;
      const dot = nx * fx + nz * fz;
      if (dot < hitConeDot && d > 1.35) continue;

      const dealtDamage =
        attacker.isBot && !target.isBot ? Math.max(1, Math.round(damage * 0.8)) : damage;
      target.hp -= dealtDamage;
      target.hitFlashTimer = 0.18;
      target.vx += nx * knockback;
      target.vz += nz * knockback;
      if (isSmash) {
        target.stunTimer = Math.max(target.stunTimer, 0.55);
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
        damage,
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

  private getTeammate(f: FighterState): FighterState | undefined {
    return this.fighters.find((other) => other.team === f.team && other.id !== f.id);
  }

  private grantSudo(fighter: FighterState, amount: number): void {
    if (amount <= 0) return;
    fighter.sudo += amount;
    fighter.totalSudoEarned += amount;
    this.teamSudo[fighter.team] += amount;

    // Every 100 Sudo -> Level Up (+10 HP, +10 Stamina, +10 Attack Power)
    const targetLevel = 1 + Math.floor(fighter.totalSudoEarned / SUDO_PER_LEVEL);
    while (fighter.level < targetLevel) {
      fighter.level++;
      fighter.maxHp += 10;
      fighter.maxStamina += 10;
      fighter.attackPower += 10;
      if (fighter.alive) {
        fighter.hp = Math.min(fighter.maxHp, fighter.hp + 40);
        fighter.stamina = Math.min(fighter.maxStamina, fighter.stamina + 40);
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
    const teammate = this.getTeammate(killer);
    const teammateShare = teammate ? Math.floor(totalReward / 2) : 0;
    const killerShare = totalReward - teammateShare;

    this.grantSudo(killer, killerShare);
    if (teammate && teammateShare > 0) {
      this.grantSudo(teammate, teammateShare);
    }

    this.emitEvent({
      type: eventType,
      x,
      z,
      actorId: killer.id,
      teammateId: teammate?.id,
      amount: killerShare,
      teammateAmount: teammateShare,
      team: killer.team,
      ...extra,
    });
  }

  private handleNpcDefeated(killer: FighterState, npc: NpcState): void {
    npc.alive = false;
    npc.windupTimer = 0;
    npc.respawnTimer = npc.kind === 'yeti' ? 28 : npc.kind === 'snowman' ? 20 : 15;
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
    victim.respawnTimer = 4.5;
    victim.stunTimer = 0;
    killer.kills++;

    // Steal 35% of victim's carried Sudo (minimum 30 bounty)
    const stolen = Math.min(victim.sudo, Math.floor(victim.sudo * 0.35));
    victim.sudo = Math.max(0, victim.sudo - stolen);
    this.teamSudo[victim.team] = Math.max(0, this.teamSudo[victim.team] - Math.floor(stolen * 0.5));

    const instantBounty = 34 + Math.floor(stolen * 0.45);
    this.grantSplitSudo(killer, instantBounty, 'player_killed', victim.x, victim.z, {
      targetId: victim.id,
    });

    // Scatter remaining stolen Sudo as gleaming collectible coins on the ice!
    const coinCount = 3;
    const perCoin = Math.max(8, Math.floor((stolen * 0.55 + 18) / coinCount));
    for (let i = 0; i < coinCount; i++) {
      const a = (Math.PI * 2 * i) / coinCount + this.rand() * 0.6;
      this.drops.push({
        id: `drop_${this.nextDropId++}`,
        x: victim.x,
        z: victim.z,
        vx: Math.cos(a) * (7 + this.rand() * 4),
        vz: Math.sin(a) * (7 + this.rand() * 4),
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
    const aggroRange =
      npc.kind === 'demon'
        ? 18.5
        : npc.kind === 'yeti' || npc.kind === 'grizzly'
          ? 13.5
          : npc.kind === 'lion' || npc.kind === 'polar_bear'
            ? 12.5
            : 10.2;
    let target: FighterState | null = null;
    let bestD2 = aggroRange * aggroRange;
    for (const f of this.fighters) {
      if (!f.alive) continue;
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
          const hitRadius = npc.kind === 'yeti' || npc.kind === 'grizzly' ? 4.8 : npc.radius + 2.2;
          if (npc.kind === 'yeti' || npc.kind === 'grizzly') {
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
              f.vx += nx * (npc.kind === 'yeti' || npc.kind === 'grizzly' ? 19 : 12);
              f.vz += nz * (npc.kind === 'yeti' || npc.kind === 'grizzly' ? 19 : 12);
              if (npc.kind === 'yeti' || npc.kind === 'grizzly') {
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
          npc.attackCooldown = npc.kind === 'yeti' || npc.kind === 'grizzly' ? 2.65 : 1.85;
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
          : npc.kind === 'yeti' || npc.kind === 'grizzly'
            ? 3.5
            : npc.radius + 1.6;
      if (d <= attackRange && npc.attackCooldown <= 0) {
        npc.windupTimer = npc.kind === 'demon' ? 0.68 : npc.kind === 'yeti' ? 0.85 : 0.56;
      } else if (d > (npc.kind === 'demon' ? 9.5 : attackRange * 0.85)) {
        const speed =
          npc.kind === 'lion'
            ? 6.3
            : npc.kind === 'penguin'
              ? 5.3
              : npc.kind === 'demon'
                ? 4.9
                : npc.kind === 'polar_bear'
                  ? 5.1
                  : 4.3;
        npc.vx += ((dx / Math.max(0.1, d)) * speed - npc.vx) * Math.min(1, dt * 6);
        npc.vz += ((dz / Math.max(0.1, d)) * speed - npc.vz) * Math.min(1, dt * 6);
      }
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

    // Leash near home camp so NPCs don't wander into spawn
    const hd = Math.hypot(npc.x - npc.homeX, npc.z - npc.homeZ);
    if (hd > 15) {
      npc.x = npc.homeX + ((npc.x - npc.homeX) / hd) * 15;
      npc.z = npc.homeZ + ((npc.z - npc.homeZ) / hd) * 15;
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

        // Check enemy fighter catch (generous catch radius for satisfying hooks on fleeing targets!)
        let caught = false;
        for (const target of this.fighters) {
          if (!target.alive || target.team === h.team || target.invulnTimer > 0) continue;
          if (distSq(h.x, h.z, target.x, target.z) <= 1.9 * 1.9) {
            h.returning = true;
            h.hookedTargetId = target.id;
            h.hookedIsNpc = false;
            h.life = 0.85;
            const dmg = Math.round(owner.attackPower * 0.65);
            target.hp -= dmg;
            target.hitFlashTimer = 0.24;
            target.stunTimer = Math.max(target.stunTimer, 0.7);
            this.emitEvent({
              type: 'hook_hit',
              x: target.x,
              z: target.z,
              actorId: owner.id,
              targetId: target.id,
              damage: dmg,
              comicWord: 'گرفتمت!',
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
            const hitR = npc.radius + 1.15;
            if (distSq(h.x, h.z, npc.x, npc.z) <= hitR * hitR) {
              h.returning = true;
              h.hookedTargetId = npc.id;
              h.hookedIsNpc = true;
              h.life = 0.85;
              const dmg = Math.round(owner.attackPower * 0.65);
              npc.hp -= dmg;
              npc.hitFlashTimer = 0.24;
              this.emitEvent({
                type: 'hook_hit',
                x: npc.x,
                z: npc.z,
                actorId: owner.id,
                targetId: npc.id,
                damage: dmg,
                comicWord: 'بیا اینجا!',
                npcKind: npc.kind,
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
        const pullSpeed = h.hookedTargetId ? 38 : 54;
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
        const dealt =
          attacker?.isBot && !target.isBot ? Math.max(1, Math.round(p.damage * 0.8)) : p.damage;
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

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;

      const attacker = this.fighters.find((f) => f.id === p.ownerId);
      const expired = p.life <= 0 || Math.hypot(p.x, p.z) > ARENA_RADIUS - 1;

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

      // AoE Magic Specials: Brick, Pigeon, Giant Spinning Cleaver, Scissor Wave
      if (
        p.kind === 'brick' ||
        p.kind === 'pigeon' ||
        p.kind === 'cleaver_proj' ||
        p.kind === 'scissor_wave'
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
          const isCleaver = p.kind === 'cleaver_proj';
          const isScissor = p.kind === 'scissor_wave';
          this.triggerProjectileAoE(
            p,
            attacker,
            p.splashRadius ?? (isBrick ? 5.0 : isCleaver ? 4.6 : isScissor ? 3.8 : 3.4),
            isBrick ? 'brick_explode' : 'pigeon_hit',
            isBrick
              ? 'بووووم! آجر!'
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

      // Single-target fast projectiles: Oghab-Ali's Pistol Bullets & Commander Safir's Tactical Daggers!
      if (expired) {
        this.projectiles.splice(i, 1);
        continue;
      }

      let hitBullet = false;
      const spd = Math.max(1, Math.hypot(p.vx, p.vz));
      const nx = p.vx / spd;
      const nz = p.vz / spd;
      const isDagger = p.kind === 'dagger';

      for (const target of this.fighters) {
        if (!target.alive || target.team === p.team || target.invulnTimer > 0) continue;
        if (distSq(p.x, p.z, target.x, target.z) <= (isDagger ? 1.6 : 1.45) ** 2) {
          const dealt =
            attacker?.isBot && !target.isBot ? Math.max(1, Math.round(p.damage * 0.8)) : p.damage;
          target.hp -= dealt;
          target.hitFlashTimer = 0.2;
          target.vx += nx * (isDagger ? 12 : 10);
          target.vz += nz * (isDagger ? 12 : 10);
          this.emitEvent({
            type: 'hit',
            x: target.x,
            z: target.z,
            actorId: p.ownerId,
            targetId: target.id,
            damage: dealt,
            comicWord: isDagger ? 'چاقو!' : 'بنگ!',
            team: p.team,
          });
          if (target.hp <= 0 && attacker) {
            this.handleFighterDefeated(attacker, target);
          }
          hitBullet = true;
          break;
        }
      }

      if (!hitBullet) {
        for (const npc of this.npcs) {
          if (!npc.alive) continue;
          const r = npc.radius + 0.85;
          if (distSq(p.x, p.z, npc.x, npc.z) <= r * r) {
            npc.hp -= p.damage;
            npc.hitFlashTimer = 0.18;
            npc.vx += nx * 8;
            npc.vz += nz * 8;
            this.emitEvent({
              type: 'hit',
              x: npc.x,
              z: npc.z,
              actorId: p.ownerId,
              targetId: npc.id,
              damage: p.damage,
              comicWord: 'تق!',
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
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateTraps(dt: number): void {
    for (const trap of this.traps) {
      if (!trap.armed) {
        trap.cooldown -= dt;
        if (trap.cooldown <= 0) {
          trap.armed = true;
        }
        continue;
      }

      // Check if any living fighter steps over this explosive volcano mine!
      let triggered = false;
      for (const f of this.fighters) {
        if (!f.alive || f.invulnTimer > 0) continue;
        if (distSq(f.x, f.z, trap.x, trap.z) <= trap.radius * trap.radius) {
          triggered = true;
          break;
        }
      }

      if (triggered) {
        trap.armed = false;
        trap.cooldown = 14;
        const blastR = 5.4;
        for (const f of this.fighters) {
          if (!f.alive || f.invulnTimer > 0) continue;
          const dx = f.x - trap.x;
          const dz = f.z - trap.z;
          const d = Math.hypot(dx, dz);
          if (d <= blastR) {
            const dmg = 38;
            f.hp -= dmg;
            f.hitFlashTimer = 0.3;
            f.stunTimer = Math.max(f.stunTimer, 0.45);
            const nx = d > 0.05 ? dx / d : 1;
            const nz = d > 0.05 ? dz / d : 0;
            f.vx += nx * 21;
            f.vz += nz * 21;
            this.emitEvent({
              type: 'trap_explode',
              x: trap.x,
              z: trap.z,
              targetId: f.id,
              damage: dmg,
              comicWord: 'بووووم!',
            });
            if (f.hp <= 0) {
              f.alive = false;
              f.hp = 0;
              f.respawnTimer = 4.2;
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

  private computeBotInput(bot: FighterState): FighterInput {
    const out: FighterInput = {
      moveX: 0,
      moveZ: 0,
      swing: false,
      smash: false,
      dash: false,
      hook: false,
      rally: false,
    };
    if (!bot.alive || bot.stunTimer > 0) return out;

    const baseSkill =
      this.difficulty === 'easy' ? 0.52 : this.difficulty === 'epic' ? 0.92 : 0.72;
    // Keep player's teammate slightly smarter while enemy bots are 20% calmer!
    const skillMul = bot.team === 'blue' ? Math.min(1.0, baseSkill * 1.12) : baseSkill;

    // 1. Retreat to team hearth if low HP
    if (bot.hp < bot.maxHp * 0.28) {
      const base = TEAM_META[bot.team];
      const dx = base.baseX - bot.x;
      const dz = base.baseZ - bot.z;
      const d = Math.hypot(dx, dz);
      if (d > 3.5) {
        out.moveX = dx / d;
        out.moveZ = dz / d;
        if (d > 10 && bot.dashCooldown <= 0 && bot.stamina > 30) {
          out.dash = true;
        }
        return out;
      }
    }

    // 2. Check if teammate issued a Rally command!
    const rally = this.rallyPoints[bot.team];
    const teammate = this.getTeammate(bot);
    if (rally.timer > 0 && teammate && !teammate.isBot) {
      const rd = Math.hypot(rally.x - bot.x, rally.z - bot.z);
      if (rd > 6.5) {
        out.moveX = (rally.x - bot.x) / rd;
        out.moveZ = (rally.z - bot.z) / rd;
        if (rd > 14 && bot.dashCooldown <= 0 && bot.stamina > 35) out.dash = true;
        return out;
      }
    }

    // 3. Pick up nearby Sudo drops first
    let bestDrop: SudoDropState | null = null;
    let bestDropD2 = 12 * 12;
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
      out.moveX = dx / d;
      out.moveZ = dz / d;
      return out;
    }

    // 4. Score best target (enemy fighters, NPCs, crystal/iron/tree)
    let targetX = 0;
    let targetZ = 0;
    let targetRadius = 1.0;
    let isCombatTarget = false;
    let bestScore = -1e9;

    for (const enemy of this.fighters) {
      if (!enemy.alive || enemy.team === bot.team) continue;
      const d = Math.hypot(enemy.x - bot.x, enemy.z - bot.z);
      const score = 46 - d * 1.65 + (enemy.hp < enemy.maxHp * 0.5 ? 20 : 0) + enemy.sudo * 0.12;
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
      // Avoid Yeti if low level unless teammate nearby
      if (npc.kind === 'yeti' && bot.level < 2 && bot.hp < 75) continue;
      const score = 38 + npc.sudoReward * 0.28 - d * 1.55;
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
      const value = res.kind === 'crystal' ? 42 : res.kind === 'iron' ? 28 : 20;
      const score = value - d * 1.45;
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

    if (d > targetRadius + 1.85) {
      out.moveX = dx / Math.max(0.1, d);
      out.moveZ = dz / Math.max(0.1, d);
      out.aimAngle = Math.atan2(dx, dz);
      if (
        isCombatTarget &&
        d > 6.5 &&
        d < 16.5 &&
        bot.hookCooldown <= 0 &&
        bot.stamina >= 25 &&
        this.rand() < 0.025 * skillMul
      ) {
        out.hook = true;
      } else if (d > 14 && bot.dashCooldown <= 0 && bot.stamina > 45 && this.rand() < 0.032 * skillMul) {
        out.dash = true;
      }
    } else {
      out.aimAngle = Math.atan2(dx, dz);
      if (isCombatTarget && bot.smashCooldown <= 0 && bot.stamina >= 35 && this.rand() < 0.1 * skillMul) {
        out.smash = true;
      } else if (bot.swingCooldown <= 0 && this.rand() < 0.36 * skillMul) {
        out.swing = true;
      }
    }

    return out;
  }

  public getSnapshot(flushEvents: boolean): MatchSnapshot {
    const events = flushEvents ? this.pendingEvents.splice(0) : [...this.pendingEvents];
    return {
      tick: this.tick,
      realm: this.realm,
      timeRemaining: this.timeRemaining,
      teamSudo: { ...this.teamSudo },
      centerControlTeam: this.centerControlTeam,
      winner: this.winner,
      fighters: this.fighters.map((f) => ({ ...f })),
      npcs: this.npcs.map((n) => ({ ...n })),
      resources: this.resources.map((r) => ({ ...r })),
      drops: this.drops.map((d) => ({ ...d })),
      hooks: this.hooks.map((h) => ({ ...h })),
      animals: this.animals.map((a) => ({ ...a })),
      traps: this.traps.map((t) => ({ ...t })),
      projectiles: this.projectiles.map((p) => ({ ...p })),
      events,
    };
  }
}
