import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AccountModal } from './components/AccountModal.tsx';
import { GameHud } from './components/GameHud.tsx';
import { MenuOverlays, ScreenMode } from './components/MenuOverlays.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { ShopModal, ShopTab } from './components/ShopModal.tsx';
import { TutorialSlides } from './components/TutorialSlides.tsx';
import { WifiLanModal } from './components/WifiLanModal.tsx';
import {
  PlayerAccountData,
  loadLocalAccount,
  loadOrInitCloudAccount,
  scheduleCloudAccountSave,
  signInWithGoogle,
  signOutAccount,
  subscribeAuth,
} from './game/accountStore.ts';
import { soundEngine } from './game/audio.ts';
import {
  HudUpdatePayload,
  IceArenaEngine,
  TrackedSpeechCloud,
} from './game/IceArenaEngine.ts';
import { multiplayerClient } from './game/network.ts';
import { wifiLanClient } from './game/wifiLanClient.ts';
import {
  ARMOR_PRESETS,
  ArmorId,
  CameraMode,
  CustomHeroConfig,
  Difficulty,
  GameSettings,
  HERO_PRESETS,
  HOOK_UPGRADES,
  HeroStyle,
  HeroUpgradeLevels,
  HookUpgradeId,
  MatchRuleMode,
  MatchSnapshot,
  PET_MAX_LEVEL,
  PET_PRESETS,
  PetId,
  PlayerLoadout,
  RANDOM_SKIN_BOX_PRICE,
  RealmId,
  RoomState,
  SHOP_SKINS,
  SPECIAL_WEAPONS,
  SkinId,
  SpecialWeaponId,
  TeamId,
  UPGRADE_DEFS,
  getHeroPreset,
  getPetUpgradeCost,
  getUpgradeCost,
  isHeroPaidLocked,
} from './shared/types.ts';

const STORAGE_KEY_PREFS = 'chogan_yakhi_prefs_v2';

function loadPrefs(): {
  name: string;
  style: HeroStyle;
  difficulty: Difficulty;
  realm: RealmId;
  teamSize: number;
  cameraMode: CameraMode;
  ruleMode: MatchRuleMode;
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PREFS);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{
        name: string;
        style: HeroStyle;
        difficulty: Difficulty;
        realm: RealmId;
        teamSize: number;
        cameraMode: CameraMode;
        ruleMode: MatchRuleMode;
      }>;
      const validStyle =
        parsed.style === 'custom' || HERO_PRESETS.some((h) => h.style === parsed.style)
          ? (parsed.style as HeroStyle)
          : 'beanie';
      const ts = Math.max(2, Math.min(5, Math.floor(parsed.teamSize ?? 3)));
      const cm: CameraMode = parsed.cameraMode === 'third_person' ? 'third_person' : 'topdown';
      const rm: MatchRuleMode =
        parsed.ruleMode === 'gol_koochik' || parsed.ruleMode === 'capture_flag'
          ? parsed.ruleMode
          : 'classic';
      return {
        name: parsed.name || getHeroPreset(validStyle).titleFa,
        style: validStyle,
        difficulty: parsed.difficulty || 'normal',
        realm: parsed.realm || 'glacier',
        teamSize: ts,
        cameraMode: cm,
        ruleMode: rm,
      };
    }
  } catch {
    // ignore
  }
  return {
    name: 'پیتر',
    style: 'beanie',
    difficulty: 'normal',
    realm: 'glacier',
    teamSize: 3,
    cameraMode: 'topdown',
    ruleMode: 'classic',
  };
}

function buildLoadout(acc: PlayerAccountData): PlayerLoadout {
  return {
    skinId: acc.equippedSkin,
    armorId: acc.equippedArmor,
    specialWeaponId: acc.equippedWeapon,
    hookUpgradeId: acc.equippedHook,
    petId: acc.equippedPet,
    petLevel: acc.equippedPet !== 'none' ? (acc.petLevels[acc.equippedPet] ?? 1) : 1,
    customHero: acc.customHero,
    upgrades: acc.upgrades,
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<IceArenaEngine | null>(null);

  const initialPrefs = loadPrefs();
  const [account, setAccount] = useState<PlayerAccountData>(() => loadLocalAccount());
  const safeInitialStyle: HeroStyle = isHeroPaidLocked(initialPrefs.style, account.unlockedHeroes)
    ? 'beanie'
    : initialPrefs.style;
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [screen, setScreen] = useState<ScreenMode>('title');
  const [playerName, setPlayerName] = useState(initialPrefs.name);
  const [heroStyle, setHeroStyle] = useState<HeroStyle>(safeInitialStyle);
  const [realm, setRealm] = useState<RealmId>(initialPrefs.realm);
  const [difficulty, setDifficulty] = useState<Difficulty>(initialPrefs.difficulty);
  const [teamSize, setTeamSize] = useState<number>(initialPrefs.teamSize);
  const [cameraMode, setCameraMode] = useState<CameraMode>(initialPrefs.cameraMode);
  const [ruleMode, setRuleMode] = useState<MatchRuleMode>(initialPrefs.ruleMode);
  const [musicMuted, setMusicMuted] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);

  const [shopOpen, setShopOpen] = useState(false);
  const [shopTab, setShopTab] = useState<ShopTab>('skins');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [wifiOpen, setWifiOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(() => !loadLocalAccount().tutorialDismissed);
  const [lastRewardSudo, setLastRewardSudo] = useState(0);

  const [hud, setHud] = useState<HudUpdatePayload | null>(null);
  const [speechClouds, setSpeechClouds] = useState<TrackedSpeechCloud[]>([]);
  const cloudElsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const [finalSnapshot, setFinalSnapshot] = useState<MatchSnapshot | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState('local_player');

  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [onlinePlayerId, setOnlinePlayerId] = useState<string | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [isOnlineMatch, setIsOnlineMatch] = useState(false);
  const [isWifiMatch, setIsWifiMatch] = useState(false);

  const screenRef = useRef(screen);
  screenRef.current = screen;
  const heroStyleRef = useRef<HeroStyle>(heroStyle);
  heroStyleRef.current = heroStyle;
  const playerNameRef = useRef<string>(playerName);
  playerNameRef.current = playerName;
  const accountRef = useRef<PlayerAccountData>(account);
  accountRef.current = account;
  const userRef = useRef<User | null>(user);
  userRef.current = user;
  const rewardedMatchRef = useRef(false);

  const commitAccount = useCallback((updater: (prev: PlayerAccountData) => PlayerAccountData) => {
    setAccount((prev) => {
      const next = updater(prev);
      accountRef.current = next;
      scheduleCloudAccountSave(userRef.current, next);
      return next;
    });
  }, []);

  // Firebase Auth listener + automatic cloud sync
  useEffect(() => {
    const unsub = subscribeAuth((u) => {
      setUser(u);
      userRef.current = u;
      if (u) {
        void loadOrInitCloudAccount(u, accountRef.current)
          .then((merged) => {
            setAccount(merged);
            accountRef.current = merged;
            engineRef.current?.applySettings(merged.settings);
            engineRef.current?.previewHero(heroStyleRef.current, buildLoadout(merged));
            if (merged.tutorialDismissed) {
              setTutorialOpen(false);
            }
          })
          .catch((err) => {
            console.warn('Cloud account load warning:', err);
          });
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_PREFS,
        JSON.stringify({
          name: playerName,
          style: heroStyle,
          difficulty,
          realm,
          teamSize,
          cameraMode,
          ruleMode,
        })
      );
    } catch {
      // ignore
    }
  }, [playerName, heroStyle, difficulty, realm, teamSize, cameraMode, ruleMode]);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new IceArenaEngine(
      container,
      (payload) => {
        setHud(payload);
        if (payload.snapshot.winner && screenRef.current === 'playing') {
          setFinalSnapshot(payload.snapshot);
          setScreen('gameover');
          if (!rewardedMatchRef.current) {
            rewardedMatchRef.current = true;
            const me = payload.snapshot.fighters.find((f) => f.id === payload.localPlayerId);
            const won = Boolean(me && payload.snapshot.winner === me.team);
            const earned = Math.max(
              12,
              Math.round(((me?.totalSudoEarned ?? 100) * 0.45 + (won ? 260 : 90)) * 0.1)
            );
            setLastRewardSudo(earned);
            commitAccount((prev) => ({
              ...prev,
              bankSudo: prev.bankSudo + earned,
              stats: {
                matches: prev.stats.matches + 1,
                wins: prev.stats.wins + (won ? 1 : 0),
                kills: prev.stats.kills + (me?.kills ?? 0),
              },
            }));
          }
        }
      },
      (clouds) => {
        setSpeechClouds(clouds);
      },
      (clouds) => {
        // Direct GPU DOM update at 60 FPS — zero React re-render overhead on mobile!
        for (let i = 0; i < clouds.length; i++) {
          const c = clouds[i];
          const el = cloudElsRef.current.get(c.id);
          if (!el) continue;
          if (!c.visible) {
            el.style.opacity = '0';
          } else {
            el.style.opacity = String(c.opacity);
            el.style.transform = `translate3d(${c.sx.toFixed(1)}px, ${c.sy.toFixed(1)}px, 0) translate(-50%, -100%) scale(${c.scale.toFixed(3)})`;
          }
        }
      }
    );
    engine.applySettings(accountRef.current.settings);
    engine.setCameraMode(initialPrefs.cameraMode);
    engine.setOnCameraModeChange((mode) => setCameraMode(mode));
    engine.applyRealm(initialPrefs.realm);
    engine.previewHero(initialPrefs.style, buildLoadout(accountRef.current));
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
      multiplayerClient.disconnect();
      wifiLanClient.disconnect();
    };
  }, [commitAccount]);

  // Pause background 3D arena rendering whenever ANY modal covers the screen (zero menu lag + big battery savings!)
  useEffect(() => {
    const anyModalOpen = shopOpen || settingsOpen || accountOpen || tutorialOpen || wifiOpen;
    engineRef.current?.setSuspended(anyModalOpen);
  }, [shopOpen, settingsOpen, accountOpen, tutorialOpen, wifiOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Escape') {
        if (wifiOpen) setWifiOpen(false);
        else if (shopOpen) setShopOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (accountOpen) setAccountOpen(false);
        else if (tutorialOpen) setTutorialOpen(false);
        else if (screenRef.current === 'playing') {
          engineRef.current?.setPaused(true);
          setScreen('paused');
        } else if (screenRef.current === 'paused') {
          engineRef.current?.setPaused(false);
          setScreen('playing');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [wifiOpen, shopOpen, settingsOpen, accountOpen, tutorialOpen]);

  const handleToggleMusic = useCallback(() => {
    soundEngine.unlock();
    const next = !musicMuted;
    setMusicMuted(next);
    soundEngine.setMusicMuted(next);
  }, [musicMuted]);

  const handleToggleSfx = useCallback(() => {
    soundEngine.unlock();
    const next = !sfxMuted;
    setSfxMuted(next);
    soundEngine.setSfxMuted(next);
  }, [sfxMuted]);

  const handleUpdateSettings = useCallback(
    (next: GameSettings) => {
      soundEngine.unlock();
      engineRef.current?.applySettings(next);
      commitAccount((prev) => ({ ...prev, settings: next }));
    },
    [commitAccount]
  );

  const handleRealmChange = useCallback(
    (nextRealm: RealmId) => {
      setRealm(nextRealm);
      engineRef.current?.applyRealm(nextRealm);
      if (roomState) {
        multiplayerClient.changeRealm(nextRealm);
      }
    },
    [roomState]
  );

  const handleTeamSizeChange = useCallback(
    (nextSize: number) => {
      const clamped = Math.max(2, Math.min(5, Math.floor(nextSize || 2)));
      setTeamSize(clamped);
      if (roomState) {
        multiplayerClient.changeTeamSize(clamped);
      }
    },
    [roomState]
  );

  const handleRuleModeChange = useCallback(
    (nextMode: MatchRuleMode) => {
      setRuleMode(nextMode);
      if (roomState) {
        multiplayerClient.changeRuleMode(nextMode);
      }
    },
    [roomState]
  );

  const handleStartOffline = useCallback(() => {
    rewardedMatchRef.current = false;
    setLastRewardSudo(0);
    setIsOnlineMatch(false);
    setIsWifiMatch(false);
    setFinalSnapshot(null);
    setLocalPlayerId('local_player');
    setScreen('playing');
    const loadout = buildLoadout(accountRef.current);
    const activeName =
      heroStyleRef.current === 'custom'
        ? accountRef.current.customHero.name || playerNameRef.current
        : playerNameRef.current;
    engineRef.current?.startOfflineMatch(
      activeName,
      heroStyleRef.current,
      difficulty,
      realm,
      loadout,
      teamSize,
      ruleMode
    );
  }, [difficulty, realm, teamSize, ruleMode]);

  const ensureOnlineConnected = useCallback(async (customHost?: string): Promise<boolean> => {
    setOnlineError(null);
    setOnlineBusy(true);
    try {
      const pid = await multiplayerClient.connect(
        {
          onConnected: (id) => setOnlinePlayerId(id),
          onRoomState: (room) => {
            setRoomState(room);
            setOnlineError(null);
            if (room.realm) {
              setRealm(room.realm);
              engineRef.current?.applyRealm(room.realm);
            }
            if (room.teamSize) {
              setTeamSize(room.teamSize);
            }
            if (room.ruleMode) {
              setRuleMode(room.ruleMode);
            }
          },
          onMatchStarted: (id, snapshot) => {
            rewardedMatchRef.current = false;
            setLastRewardSudo(0);
            setOnlinePlayerId(id);
            setLocalPlayerId(id);
            setIsOnlineMatch(true);
            setIsWifiMatch(false);
            setFinalSnapshot(null);
            setScreen('playing');
            engineRef.current?.startOnlineMatch(id, snapshot, (input) => {
              multiplayerClient.sendInput(input);
            });
          },
          onSnapshot: (snapshot) => {
            engineRef.current?.receiveOnlineSnapshot(snapshot);
          },
          onError: (msg) => {
            setOnlineError(msg);
          },
          onDisconnected: () => {
            setRoomState(null);
            if (screenRef.current === 'online_lobby') {
              setOnlineError('اتصال با سرور قطع شد. دوباره تلاش کنید.');
            }
          },
        },
        customHost
      );
      setOnlinePlayerId(pid);
      setOnlineBusy(false);
      return true;
    } catch (err) {
      setOnlineBusy(false);
      setOnlineError(
        err instanceof Error ? err.message : 'اتصال به سرور آنلاین ناموفق بود.'
      );
      return false;
    }
  }, []);

  const handleOpenOnline = useCallback(() => {
    soundEngine.unlock();
    multiplayerClient.disconnect();
    setRoomState(null);
    setOnlineError(null);
    setScreen('online_lobby');
  }, []);

  const handleConnectLanIp = useCallback(
    async (hostAddress: string) => {
      multiplayerClient.disconnect();
      const ok = await ensureOnlineConnected(hostAddress);
      if (ok) {
        setWifiOpen(false);
        setScreen('online_lobby');
      } else {
        throw new Error('امکان اتصال به این آدرس IP روی وای‌فای وجود ندارد.');
      }
    },
    [ensureOnlineConnected]
  );

  const handleStartWifiMatch = useCallback((pid: string, snapshot: MatchSnapshot) => {
    rewardedMatchRef.current = false;
    setLastRewardSudo(0);
    setLocalPlayerId(pid);
    setIsOnlineMatch(false);
    setIsWifiMatch(true);
    setWifiOpen(false);
    setFinalSnapshot(null);
    setScreen('playing');
    engineRef.current?.startOnlineMatch(pid, snapshot, (input) => {
      wifiLanClient.sendInput(input);
    });
  }, []);

  const handleReceiveWifiSnapshot = useCallback((snapshot: MatchSnapshot) => {
    engineRef.current?.receiveOnlineSnapshot(snapshot);
  }, []);

  const handleCreateRoom = useCallback(async () => {
    const ok = await ensureOnlineConnected();
    if (ok) {
      const styleForNet = heroStyleRef.current === 'custom' ? 'beanie' : heroStyleRef.current;
      multiplayerClient.createRoom(playerNameRef.current, styleForNet, realm, teamSize, ruleMode);
    }
  }, [ensureOnlineConnected, realm, teamSize, ruleMode]);

  const handleJoinRoom = useCallback(
    async (code: string) => {
      const ok = await ensureOnlineConnected();
      if (ok) {
        const styleForNet = heroStyleRef.current === 'custom' ? 'beanie' : heroStyleRef.current;
        multiplayerClient.joinRoom(code, playerNameRef.current, styleForNet);
      }
    },
    [ensureOnlineConnected]
  );

  const handleSwitchTeam = useCallback((team: TeamId) => {
    multiplayerClient.switchTeam(team);
  }, []);

  const handleStartOnlineMatch = useCallback(() => {
    multiplayerClient.startMatch();
  }, []);

  const handleLeaveOnline = useCallback(() => {
    multiplayerClient.leaveRoom();
    multiplayerClient.disconnect();
    setRoomState(null);
    setOnlineError(null);
    setScreen('title');
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.setPaused(true);
    setScreen('paused');
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.setPaused(false);
    setScreen('playing');
  }, []);

  const handleRestart = useCallback(() => {
    if (isWifiMatch) {
      setFinalSnapshot(null);
      engineRef.current?.stopToMenu(realm);
      setScreen('title');
      setWifiOpen(true);
    } else if (isOnlineMatch && roomState) {
      setFinalSnapshot(null);
      engineRef.current?.stopToMenu(realm);
      setScreen('online_lobby');
    } else {
      handleStartOffline();
    }
  }, [isWifiMatch, isOnlineMatch, roomState, realm, handleStartOffline]);

  const handleBackToTitle = useCallback(() => {
    if (isOnlineMatch) {
      multiplayerClient.leaveRoom();
      multiplayerClient.disconnect();
      setRoomState(null);
      setIsOnlineMatch(false);
    }
    if (isWifiMatch) {
      wifiLanClient.disconnect();
      setIsWifiMatch(false);
    }
    setFinalSnapshot(null);
    engineRef.current?.stopToMenu(realm);
    setScreen('title');
  }, [isOnlineMatch, isWifiMatch, realm]);

  const handleStyleChange = useCallback(
    (style: HeroStyle) => {
      if (isHeroPaidLocked(style, accountRef.current.unlockedHeroes)) {
        setShopTab('heroes');
        setShopOpen(true);
        return;
      }
      heroStyleRef.current = style;
      setHeroStyle(style);
      const defaultNames = new Set([
        'پهلوان یخی',
        accountRef.current.customHero.name,
        ...HERO_PRESETS.map((h) => h.titleFa),
      ]);
      let nextName = playerNameRef.current;
      if (style === 'custom') {
        nextName = accountRef.current.customHero.name || 'قهرمان شخصی';
        playerNameRef.current = nextName;
        setPlayerName(nextName);
      } else if (defaultNames.has(nextName.trim()) || !nextName.trim()) {
        nextName = getHeroPreset(style).titleFa;
        playerNameRef.current = nextName;
        setPlayerName(nextName);
      }
      engineRef.current?.switchLocalHero(style, nextName, buildLoadout(accountRef.current));
      if (roomState && style !== 'custom') {
        multiplayerClient.changeStyle(style);
      }
    },
    [roomState]
  );

  // --- SHOP, UPGRADES, CUSTOM HERO & ACCOUNT HANDLERS ---
  const handleBuyHero = useCallback(
    (style: Exclude<HeroStyle, 'custom'>) => {
      const preset = HERO_PRESETS.find((h) => h.style === style);
      const price = preset?.price ?? 0;
      if (!preset || price <= 0) return;
      commitAccount((prev) => {
        if (prev.unlockedHeroes.includes(style) || prev.bankSudo < price) return prev;
        const next: PlayerAccountData = {
          ...prev,
          bankSudo: prev.bankSudo - price,
          unlockedHeroes: [...prev.unlockedHeroes, style],
        };
        heroStyleRef.current = style;
        setHeroStyle(style);
        const nextName = preset.titleFa;
        playerNameRef.current = nextName;
        setPlayerName(nextName);
        engineRef.current?.switchLocalHero(style, nextName, buildLoadout(next));
        soundEngine.playLevelUp();
        return next;
      });
    },
    [commitAccount]
  );
  const handleBuySkin = useCallback(
    (skinId: SkinId) => {
      const preset = SHOP_SKINS.find((s) => s.id === skinId);
      if (!preset) return;
      commitAccount((prev) => {
        if (prev.unlockedSkins.includes(skinId) || prev.bankSudo < preset.price) return prev;
        const next: PlayerAccountData = {
          ...prev,
          bankSudo: prev.bankSudo - preset.price,
          unlockedSkins: [...prev.unlockedSkins, skinId],
          equippedSkin: skinId,
        };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleRollRandomSkin = useCallback((): SkinId | null => {
    const prev = accountRef.current;
    const locked = SHOP_SKINS.filter((s) => !prev.unlockedSkins.includes(s.id));
    if (locked.length === 0 || prev.bankSudo < RANDOM_SKIN_BOX_PRICE) return null;
    const picked = locked[Math.floor(Math.random() * locked.length)];
    commitAccount((cur) => {
      if (cur.bankSudo < RANDOM_SKIN_BOX_PRICE || cur.unlockedSkins.includes(picked.id)) return cur;
      const next: PlayerAccountData = {
        ...cur,
        bankSudo: cur.bankSudo - RANDOM_SKIN_BOX_PRICE,
        unlockedSkins: [...cur.unlockedSkins, picked.id],
        equippedSkin: picked.id,
      };
      engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
      return next;
    });
    return picked.id;
  }, [commitAccount]);

  const handleEquipSkin = useCallback(
    (skinId: SkinId | 'none') => {
      commitAccount((prev) => {
        const next: PlayerAccountData = { ...prev, equippedSkin: skinId };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleBuyArmor = useCallback(
    (armorId: ArmorId) => {
      const preset = ARMOR_PRESETS.find((a) => a.id === armorId);
      if (!preset) return;
      commitAccount((prev) => {
        if (prev.unlockedArmors.includes(armorId) || prev.bankSudo < preset.price) return prev;
        const next: PlayerAccountData = {
          ...prev,
          bankSudo: prev.bankSudo - preset.price,
          unlockedArmors: [...prev.unlockedArmors, armorId],
          equippedArmor: armorId,
        };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleEquipArmor = useCallback(
    (armorId: ArmorId | 'none') => {
      commitAccount((prev) => {
        const next: PlayerAccountData = { ...prev, equippedArmor: armorId };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleBuyWeapon = useCallback(
    (weaponId: SpecialWeaponId) => {
      const preset = SPECIAL_WEAPONS.find((w) => w.id === weaponId);
      if (!preset) return;
      commitAccount((prev) => {
        if (prev.unlockedWeapons.includes(weaponId) || prev.bankSudo < preset.price) return prev;
        const next: PlayerAccountData = {
          ...prev,
          bankSudo: prev.bankSudo - preset.price,
          unlockedWeapons: [...prev.unlockedWeapons, weaponId],
          equippedWeapon: weaponId,
        };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleEquipWeapon = useCallback(
    (weaponId: SpecialWeaponId | 'none') => {
      commitAccount((prev) => {
        const next: PlayerAccountData = { ...prev, equippedWeapon: weaponId };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleBuyHook = useCallback(
    (hookId: Exclude<HookUpgradeId, 'standard'>) => {
      const preset = HOOK_UPGRADES.find((h) => h.id === hookId);
      if (!preset) return;
      commitAccount((prev) => {
        if (prev.unlockedHooks.includes(hookId) || prev.bankSudo < preset.price) return prev;
        const next: PlayerAccountData = {
          ...prev,
          bankSudo: prev.bankSudo - preset.price,
          unlockedHooks: [...prev.unlockedHooks, hookId],
          equippedHook: hookId,
        };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleEquipHook = useCallback(
    (hookId: HookUpgradeId) => {
      commitAccount((prev) => {
        const next: PlayerAccountData = { ...prev, equippedHook: hookId };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleBuyPet = useCallback(
    (petId: PetId) => {
      const preset = PET_PRESETS.find((p) => p.id === petId);
      if (!preset) return;
      commitAccount((prev) => {
        if (prev.unlockedPets.includes(petId) || prev.bankSudo < preset.price) return prev;
        const next: PlayerAccountData = {
          ...prev,
          bankSudo: prev.bankSudo - preset.price,
          unlockedPets: [...prev.unlockedPets, petId],
          equippedPet: petId,
          petLevels: { ...prev.petLevels, [petId]: Math.max(1, prev.petLevels[petId] ?? 1) },
        };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleEquipPet = useCallback(
    (petId: PetId | 'none') => {
      commitAccount((prev) => {
        if (petId !== 'none' && !prev.unlockedPets.includes(petId)) return prev;
        const next: PlayerAccountData = { ...prev, equippedPet: petId };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleUpgradePet = useCallback(
    (petId: PetId) => {
      commitAccount((prev) => {
        if (!prev.unlockedPets.includes(petId)) return prev;
        const curLvl = prev.petLevels[petId] ?? 1;
        const cost = getPetUpgradeCost(curLvl);
        if (curLvl >= PET_MAX_LEVEL || prev.bankSudo < cost) return prev;
        const next: PlayerAccountData = {
          ...prev,
          bankSudo: prev.bankSudo - cost,
          petLevels: { ...prev.petLevels, [petId]: curLvl + 1 },
        };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleBuyUpgrade = useCallback(
    (key: keyof HeroUpgradeLevels) => {
      const def = UPGRADE_DEFS.find((d) => d.key === key);
      if (!def) return;
      commitAccount((prev) => {
        const curLvl = prev.upgrades[key] ?? 0;
        const cost = getUpgradeCost(def, curLvl);
        if (curLvl >= def.maxLevel || prev.bankSudo < cost) return prev;
        const next: PlayerAccountData = {
          ...prev,
          bankSudo: prev.bankSudo - cost,
          upgrades: { ...prev.upgrades, [key]: curLvl + 1 },
        };
        engineRef.current?.switchLocalHero(heroStyleRef.current, playerNameRef.current, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleUpdateCustomHero = useCallback(
    (cfg: CustomHeroConfig) => {
      commitAccount((prev) => {
        const next: PlayerAccountData = { ...prev, customHero: cfg };
        if (heroStyleRef.current === 'custom') {
          setPlayerName(cfg.name || 'قهرمان شخصی');
          playerNameRef.current = cfg.name || 'قهرمان شخصی';
        }
        engineRef.current?.switchLocalHero('custom', cfg.name, buildLoadout(next));
        return next;
      });
    },
    [commitAccount]
  );

  const handleSelectCustomHero = useCallback(() => {
    handleStyleChange('custom');
  }, [handleStyleChange]);

  const handleCreditSudo = useCallback(
    (amount: number) => {
      const safeAmount = Math.max(0, Math.min(500000, Math.round(amount || 0)));
      if (safeAmount <= 0) return;
      commitAccount((prev) => ({
        ...prev,
        bankSudo: Math.min(10000000, prev.bankSudo + safeAmount),
      }));
    },
    [commitAccount]
  );

  const handleGoogleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'ورود با گوگل ناموفق بود.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthError(null);
    await signOutAccount();
  }, []);

  const handleRenameAccount = useCallback(
    (username: string) => {
      const clean = username.trim().slice(0, 24) || 'پهلوان یخی';
      commitAccount((prev) => ({ ...prev, username: clean }));
    },
    [commitAccount]
  );

  const handleDismissTutorialForever = useCallback(() => {
    setTutorialOpen(false);
    commitAccount((prev) => ({ ...prev, tutorialDismissed: true }));
  }, [commitAccount]);

  const handleChangeCameraMode = useCallback((mode: CameraMode) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  }, []);

  const handleToggleCameraMode = useCallback(() => {
    setCameraMode((prev) => {
      const next: CameraMode = prev === 'third_person' ? 'topdown' : 'third_person';
      engineRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#071321]">
      <div ref={canvasMountRef} className="fixed inset-0 h-full w-full" />

      {screen === 'playing' && hud && (
        <GameHud
          hud={hud}
          speechClouds={speechClouds}
          cloudElsRef={cloudElsRef}
          settings={account.settings}
          cameraMode={cameraMode}
          musicMuted={musicMuted}
          sfxMuted={sfxMuted}
          onToggleCameraMode={handleToggleCameraMode}
          onToggleMusic={handleToggleMusic}
          onToggleSfx={handleToggleSfx}
          onPause={handlePause}
          onTouchMove={(x, z) => engineRef.current?.setTouchMove(x, z)}
          onAimStick={(x, z, active, tapSwing) =>
            engineRef.current?.setAimStick(x, z, active, tapSwing)
          }
          onAction={(a) => engineRef.current?.triggerAction(a)}
          onBoostHeld={(held) => engineRef.current?.setBoostHeld(held)}
          onOrbitCamera={(deltaYaw, deltaPitch) =>
            engineRef.current?.orbitCameraBy(deltaYaw, deltaPitch)
          }
          onEmote={(e) => engineRef.current?.triggerEmote(e)}
        />
      )}

      <MenuOverlays
        screen={screen}
        playerName={playerName}
        heroStyle={heroStyle}
        realm={realm}
        difficulty={difficulty}
        teamSize={teamSize}
        ruleMode={ruleMode}
        musicMuted={musicMuted}
        sfxMuted={sfxMuted}
        roomState={roomState}
        onlinePlayerId={onlinePlayerId}
        onlineError={onlineError}
        onlineBusy={onlineBusy}
        finalSnapshot={finalSnapshot}
        liveSnapshot={hud?.snapshot ?? null}
        localPlayerId={localPlayerId}
        account={account}
        user={user}
        lastRewardSudo={lastRewardSudo}
        onChangeName={setPlayerName}
        onChangeStyle={handleStyleChange}
        onChangeRealm={handleRealmChange}
        onChangeDifficulty={setDifficulty}
        onChangeTeamSize={handleTeamSizeChange}
        onChangeRuleMode={handleRuleModeChange}
        onStartOffline={handleStartOffline}
        onOpenOnline={handleOpenOnline}
        onOpenWifi={() => {
          soundEngine.unlock();
          setWifiOpen(true);
        }}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onSwitchTeam={handleSwitchTeam}
        onStartOnlineMatch={handleStartOnlineMatch}
        onLeaveOnline={handleLeaveOnline}
        onResume={handleResume}
        onRestart={handleRestart}
        onBackToTitle={handleBackToTitle}
        onToggleMusic={handleToggleMusic}
        onToggleSfx={handleToggleSfx}
        onOpenShop={(tab) => {
          setShopTab(tab ?? 'skins');
          setShopOpen(true);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
        onOpenTutorial={() => setTutorialOpen(true)}
        onEquipSkin={handleEquipSkin}
        onEquipArmor={handleEquipArmor}
        onEquipWeapon={handleEquipWeapon}
        onEquipPet={handleEquipPet}
        onUpdateSettings={handleUpdateSettings}
        cameraMode={cameraMode}
        onChangeCameraMode={handleChangeCameraMode}
      />

      <WifiLanModal
        open={wifiOpen}
        playerName={playerName}
        heroStyle={heroStyle}
        realm={realm}
        teamSize={teamSize}
        ruleMode={ruleMode}
        onClose={() => setWifiOpen(false)}
        onStartWifiMatch={handleStartWifiMatch}
        onReceiveWifiSnapshot={handleReceiveWifiSnapshot}
        onConnectLanIp={handleConnectLanIp}
      />

      <ShopModal
        open={shopOpen}
        initialTab={shopTab}
        account={account}
        currentHeroStyle={heroStyle}
        onClose={() => setShopOpen(false)}
        onBuyHero={handleBuyHero}
        onSelectHero={handleStyleChange}
        onBuySkin={handleBuySkin}
        onRollRandomSkin={handleRollRandomSkin}
        onEquipSkin={handleEquipSkin}
        onBuyArmor={handleBuyArmor}
        onEquipArmor={handleEquipArmor}
        onBuyWeapon={handleBuyWeapon}
        onEquipWeapon={handleEquipWeapon}
        onBuyHook={handleBuyHook}
        onEquipHook={handleEquipHook}
        onBuyPet={handleBuyPet}
        onEquipPet={handleEquipPet}
        onUpgradePet={handleUpgradePet}
        onBuyUpgrade={handleBuyUpgrade}
        onCreditSudo={handleCreditSudo}
        onUpdateCustomHero={handleUpdateCustomHero}
        onSelectCustomHero={handleSelectCustomHero}
        userId={user?.uid}
      />

      <SettingsModal
        open={settingsOpen}
        settings={account.settings}
        cameraMode={cameraMode}
        onChangeCameraMode={handleChangeCameraMode}
        onChange={handleUpdateSettings}
        onClose={() => setSettingsOpen(false)}
        onOpenTutorial={() => setTutorialOpen(true)}
      />

      <AccountModal
        open={accountOpen}
        user={user}
        account={account}
        authBusy={authBusy}
        authError={authError}
        onClose={() => setAccountOpen(false)}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
        onRenameAccount={handleRenameAccount}
      />

      <TutorialSlides
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onDismissForever={handleDismissTutorialForever}
      />
    </div>
  );
}
