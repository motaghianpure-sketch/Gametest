import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud.tsx';
import { MenuOverlays, ScreenMode } from './components/MenuOverlays.tsx';
import { soundEngine } from './game/audio.ts';
import {
  FloatingCallout,
  HudUpdatePayload,
  IceArenaEngine,
} from './game/IceArenaEngine.ts';
import { multiplayerClient } from './game/network.ts';
import {
  Difficulty,
  HERO_PRESETS,
  HeroStyle,
  MatchSnapshot,
  RealmId,
  RoomState,
  TeamId,
  getHeroPreset,
} from './shared/types.ts';

const STORAGE_KEY_PREFS = 'chogan_yakhi_prefs_v2';

function loadPrefs(): {
  name: string;
  style: HeroStyle;
  difficulty: Difficulty;
  realm: RealmId;
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PREFS);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{
        name: string;
        style: HeroStyle;
        difficulty: Difficulty;
        realm: RealmId;
      }>;
      const validStyle = HERO_PRESETS.some((h) => h.style === parsed.style)
        ? (parsed.style as HeroStyle)
        : 'beanie';
      return {
        name: parsed.name || getHeroPreset(validStyle).titleFa,
        style: validStyle,
        difficulty: parsed.difficulty || 'normal',
        realm: parsed.realm || 'glacier',
      };
    }
  } catch {
    // ignore
  }
  return { name: 'پیتر', style: 'beanie', difficulty: 'normal', realm: 'glacier' };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<IceArenaEngine | null>(null);

  const initialPrefs = loadPrefs();
  const [screen, setScreen] = useState<ScreenMode>('title');
  const [playerName, setPlayerName] = useState(initialPrefs.name);
  const [heroStyle, setHeroStyle] = useState<HeroStyle>(initialPrefs.style);
  const [realm, setRealm] = useState<RealmId>(initialPrefs.realm);
  const [difficulty, setDifficulty] = useState<Difficulty>(initialPrefs.difficulty);
  const [musicMuted, setMusicMuted] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [rockTrackIndex, setRockTrackIndex] = useState(0);

  const [hud, setHud] = useState<HudUpdatePayload | null>(null);
  const [callouts, setCallouts] = useState<FloatingCallout[]>([]);
  const [finalSnapshot, setFinalSnapshot] = useState<MatchSnapshot | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState('local_player');

  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [onlinePlayerId, setOnlinePlayerId] = useState<string | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [isOnlineMatch, setIsOnlineMatch] = useState(false);

  const screenRef = useRef(screen);
  screenRef.current = screen;
  const heroStyleRef = useRef<HeroStyle>(heroStyle);
  heroStyleRef.current = heroStyle;
  const playerNameRef = useRef<string>(playerName);
  playerNameRef.current = playerName;

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_PREFS,
        JSON.stringify({ name: playerName, style: heroStyle, difficulty, realm })
      );
    } catch {
      // ignore
    }
  }, [playerName, heroStyle, difficulty, realm]);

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
        }
      },
      (callout) => {
        setCallouts((prev) => [...prev.slice(-14), callout]);
        window.setTimeout(() => {
          setCallouts((prev) => prev.filter((c) => c.id !== callout.id));
        }, callout.big ? 1650 : 1050);
      }
    );
    engine.applyRealm(initialPrefs.realm);
    engine.previewHero(initialPrefs.style);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
      multiplayerClient.disconnect();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Escape') {
        if (screenRef.current === 'playing') {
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
  }, []);

  const handleToggleMusic = useCallback(() => {
    soundEngine.unlock();
    const next = !musicMuted;
    setMusicMuted(next);
    soundEngine.setMusicMuted(next);
  }, [musicMuted]);

  const handleCycleTrack = useCallback(() => {
    soundEngine.unlock();
    const nextIdx = soundEngine.cycleTrack();
    setRockTrackIndex(nextIdx);
    if (musicMuted) {
      setMusicMuted(false);
      soundEngine.setMusicMuted(false);
    }
  }, [musicMuted]);

  const handleToggleSfx = useCallback(() => {
    soundEngine.unlock();
    const next = !sfxMuted;
    setSfxMuted(next);
    soundEngine.setSfxMuted(next);
  }, [sfxMuted]);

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

  const handleStartOffline = useCallback(() => {
    setIsOnlineMatch(false);
    setFinalSnapshot(null);
    setLocalPlayerId('local_player');
    setScreen('playing');
    engineRef.current?.startOfflineMatch(
      playerNameRef.current,
      heroStyleRef.current,
      difficulty,
      realm
    );
  }, [difficulty, realm]);

  const ensureOnlineConnected = useCallback(async (): Promise<boolean> => {
    setOnlineError(null);
    setOnlineBusy(true);
    try {
      const pid = await multiplayerClient.connect({
        onConnected: (id) => setOnlinePlayerId(id),
        onRoomState: (room) => {
          setRoomState(room);
          setOnlineError(null);
          if (room.realm) {
            setRealm(room.realm);
            engineRef.current?.applyRealm(room.realm);
          }
        },
        onMatchStarted: (id, snapshot) => {
          setOnlinePlayerId(id);
          setLocalPlayerId(id);
          setIsOnlineMatch(true);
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
      });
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
    setOnlineError(null);
    setScreen('online_lobby');
  }, []);

  const handleCreateRoom = useCallback(async () => {
    const ok = await ensureOnlineConnected();
    if (ok) {
      multiplayerClient.createRoom(playerNameRef.current, heroStyleRef.current, realm);
    }
  }, [ensureOnlineConnected, realm]);

  const handleJoinRoom = useCallback(
    async (code: string) => {
      const ok = await ensureOnlineConnected();
      if (ok) {
        multiplayerClient.joinRoom(code, playerNameRef.current, heroStyleRef.current);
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
    if (isOnlineMatch && roomState) {
      setFinalSnapshot(null);
      engineRef.current?.stopToMenu(realm);
      setScreen('online_lobby');
    } else {
      handleStartOffline();
    }
  }, [isOnlineMatch, roomState, realm, handleStartOffline]);

  const handleBackToTitle = useCallback(() => {
    if (isOnlineMatch) {
      multiplayerClient.leaveRoom();
      multiplayerClient.disconnect();
      setRoomState(null);
      setIsOnlineMatch(false);
    }
    setFinalSnapshot(null);
    engineRef.current?.stopToMenu(realm);
    setScreen('title');
  }, [isOnlineMatch, realm]);

  const handleStyleChange = useCallback(
    (style: HeroStyle) => {
      heroStyleRef.current = style;
      setHeroStyle(style);
      const defaultNames = new Set(['پهلوان یخی', ...HERO_PRESETS.map((h) => h.titleFa)]);
      let nextName = playerNameRef.current;
      if (defaultNames.has(nextName.trim()) || !nextName.trim()) {
        nextName = getHeroPreset(style).titleFa;
        playerNameRef.current = nextName;
        setPlayerName(nextName);
      }
      engineRef.current?.switchLocalHero(style, nextName);
      if (roomState) {
        multiplayerClient.changeStyle(style);
      }
    },
    [roomState]
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#071321]">
      <div ref={canvasMountRef} className="fixed inset-0 h-full w-full" />

      {screen === 'playing' && hud && (
        <GameHud
          hud={hud}
          callouts={callouts}
          musicMuted={musicMuted}
          sfxMuted={sfxMuted}
          rockTrackIndex={rockTrackIndex}
          onToggleMusic={handleToggleMusic}
          onCycleTrack={handleCycleTrack}
          onToggleSfx={handleToggleSfx}
          onPause={handlePause}
          onTouchMove={(x, z) => engineRef.current?.setTouchMove(x, z)}
          onAimStick={(x, z, active, tapSwing) =>
            engineRef.current?.setAimStick(x, z, active, tapSwing)
          }
          onAction={(a) => engineRef.current?.triggerAction(a)}
          onEmote={(e) => engineRef.current?.triggerEmote(e)}
        />
      )}

      <MenuOverlays
        screen={screen}
        playerName={playerName}
        heroStyle={heroStyle}
        realm={realm}
        difficulty={difficulty}
        musicMuted={musicMuted}
        sfxMuted={sfxMuted}
        rockTrackIndex={rockTrackIndex}
        roomState={roomState}
        onlinePlayerId={onlinePlayerId}
        onlineError={onlineError}
        onlineBusy={onlineBusy}
        finalSnapshot={finalSnapshot}
        localPlayerId={localPlayerId}
        onChangeName={setPlayerName}
        onChangeStyle={handleStyleChange}
        onChangeRealm={handleRealmChange}
        onChangeDifficulty={setDifficulty}
        onStartOffline={handleStartOffline}
        onOpenOnline={handleOpenOnline}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onSwitchTeam={handleSwitchTeam}
        onStartOnlineMatch={handleStartOnlineMatch}
        onLeaveOnline={handleLeaveOnline}
        onResume={handleResume}
        onRestart={handleRestart}
        onBackToTitle={handleBackToTitle}
        onToggleMusic={handleToggleMusic}
        onCycleTrack={handleCycleTrack}
        onToggleSfx={handleToggleSfx}
      />
    </div>
  );
}
