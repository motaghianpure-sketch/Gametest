import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Link2,
  Play,
  Plus,
  Router,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { wifiLanClient } from '../game/wifiLanClient.ts';
import type {
  HeroStyle,
  MatchRuleMode,
  MatchSnapshot,
  RealmId,
  RoomState,
  TeamId,
} from '../shared/types.ts';
import {
  MATCH_RULE_PRESETS,
  MAX_PLAYERS_PER_TEAM,
  REALM_PRESETS,
  TEAM_META,
  formatPersianNumber,
} from '../shared/types.ts';

interface WifiLanModalProps {
  open: boolean;
  playerName: string;
  heroStyle: HeroStyle;
  realm: RealmId;
  ruleMode: MatchRuleMode;
  teamSize: number;
  onClose: () => void;
  onStartWifiMatch: (localPlayerId: string, snapshot: MatchSnapshot) => void;
  onReceiveWifiSnapshot: (snapshot: MatchSnapshot) => void;
  onConnectLanIp: (hostAddress: string) => Promise<void>;
}

interface LanInfoResponse {
  port: number;
  addresses?: string[];
  ips?: string[];
}

export function WifiLanModal({
  open,
  playerName,
  heroStyle,
  realm,
  ruleMode,
  teamSize,
  onClose,
  onStartWifiMatch,
  onReceiveWifiSnapshot,
  onConnectLanIp,
}: WifiLanModalProps) {
  const [tab, setTab] = useState<'p2p' | 'lan_ip'>('p2p');
  const [mode, setMode] = useState<'choose' | 'host' | 'guest'>('choose');
  const [wifiRoom, setWifiRoom] = useState<RoomState | null>(null);
  const [localId, setLocalId] = useState('wifi_host');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Host invite state
  const [pendingSlotId, setPendingSlotId] = useState<string | null>(null);
  const [offerCode, setOfferCode] = useState('');
  const [answerInput, setAnswerInput] = useState('');

  // Guest join state
  const [guestOfferInput, setGuestOfferInput] = useState('');
  const [guestAnswerCode, setGuestAnswerCode] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Local Wi-Fi IP Server tab state
  const [lanAddresses, setLanAddresses] = useState<string[]>([]);
  const [lanPort, setLanPort] = useState(3000);
  const [targetIp, setTargetIp] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (!wifiLanClient.isActive()) {
      setMode('choose');
      setWifiRoom(null);
      setPendingSlotId(null);
      setOfferCode('');
      setAnswerInput('');
      setGuestOfferInput('');
      setGuestAnswerCode('');
      setStatusMsg(null);
    }
    fetch('/api/lan-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: LanInfoResponse | null) => {
        const list = Array.isArray(data?.addresses)
          ? data.addresses
          : Array.isArray(data?.ips)
            ? data.ips
            : [];
        if (list.length > 0) {
          setLanAddresses(list);
          setLanPort(data?.port || 3000);
        }
      })
      .catch(() => {
        // Offline / static host fallback
      });
  }, [open]);

  if (!open) return null;

  const copyText = (text: string, fieldKey: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(fieldKey);
    window.setTimeout(() => setCopiedField(null), 1800);
  };

  const makeCallbacks = () => ({
    onRoomState: (room: RoomState, pid: string) => {
      setWifiRoom(room);
      setLocalId(pid);
    },
    onMatchStarted: (pid: string, snap: MatchSnapshot) => {
      onStartWifiMatch(pid, snap);
    },
    onSnapshot: (snap: MatchSnapshot) => {
      onReceiveWifiSnapshot(snap);
    },
    onStatus: (msg: string) => {
      setStatusMsg(msg);
      setErrorMsg(null);
    },
    onError: (msg: string) => {
      setErrorMsg(msg);
    },
    onDisconnected: () => {
      if (!wifiLanClient.isHost()) {
        setWifiRoom(null);
      }
      setStatusMsg('ارتباط وای‌فای قطع شد.');
    },
  });

  const handleStartHost = () => {
    setErrorMsg(null);
    setStatusMsg('اتاق وای‌فای ساخته شد! برای هر دوست یک «کد دعوت» بساز.');
    setMode('host');
    setPendingSlotId(null);
    setOfferCode('');
    setAnswerInput('');
    wifiLanClient.createHostSession(
      playerName,
      heroStyle,
      realm,
      teamSize,
      makeCallbacks(),
      ruleMode
    );
  };

  const handleGenerateInvite = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const { slotId, offerCode: code } = await wifiLanClient.createInviteOffer();
      setPendingSlotId(slotId);
      setOfferCode(code);
      setAnswerInput('');
      setStatusMsg('کد دعوت آماده شد! آن را برای دوستت بفرست و کد پاسخ او را اینجا وارد کن.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ساخت کد دعوت وای‌فای');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptAnswer = async () => {
    if (!pendingSlotId || !answerInput.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await wifiLanClient.acceptGuestAnswer(pendingSlotId, answerInput.trim());
      setPendingSlotId(null);
      setOfferCode('');
      setAnswerInput('');
      setStatusMsg('در حال برقراری اتصال مستقیم وای‌فای با دوستت...');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'کد پاسخ نامعتبر است.');
    } finally {
      setBusy(false);
    }
  };

  const handleGuestJoin = async () => {
    if (!guestOfferInput.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const answer = await wifiLanClient.joinWithOffer(
        guestOfferInput.trim(),
        playerName,
        heroStyle,
        makeCallbacks()
      );
      setGuestAnswerCode(answer);
      setStatusMsg('کد پاسخ ساخته شد! آن را کپی کن و برای میزبان بفرست تا وارد اتاق شوی.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'کد دعوت میزبان نامعتبر است.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelAndClose = () => {
    if (wifiLanClient.isActive() && wifiRoom?.status !== 'playing') {
      wifiLanClient.disconnect();
      setWifiRoom(null);
      setMode('choose');
    }
    onClose();
  };

  const handleConnectIp = async () => {
    if (!targetIp.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onConnectLanIp(targetIp.trim());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'اتصال به IP میزبان ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const activeTeamSize = wifiRoom?.teamSize ?? teamSize;

  return (
    <div
      style={{ touchAction: 'pan-y' }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="frost-glass w-full max-w-2xl rounded-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-sky-200/15 bg-slate-950/60 px-4 sm:px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-300/40 text-emerald-300">
              <Wifi className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white">
                بازی هات‌اسپات و لن با دوستان (تا ۵ در برابر ۵)
              </h2>
              <p className="text-[11px] text-sky-200/80">
                روی یک هات‌اسپات موبایل یا شبکه لن محلی بدون نیاز به اینترنت بازی کنید
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancelAndClose}
            aria-label="بستن"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-sky-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-sky-200/15 bg-slate-950/40 p-2">
          <button
            type="button"
            onClick={() => setTab('p2p')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition cursor-pointer ${
              tab === 'p2p'
                ? 'bg-emerald-400 text-slate-950'
                : 'text-sky-100/80 hover:bg-white/10'
            }`}
          >
            <Link2 className="h-4 w-4" />
            <span>اتصال مستقیم وای‌فای (بدون اینترنت)</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('lan_ip')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition cursor-pointer ${
              tab === 'lan_ip'
                ? 'bg-sky-400 text-slate-950'
                : 'text-sky-100/80 hover:bg-white/10'
            }`}
          >
            <Router className="h-4 w-4" />
            <span>اتصال با IP وای‌فای (شبکه محلی)</span>
          </button>
        </div>

        <div className="p-4 sm:p-5 flex flex-col gap-3.5 overflow-y-auto">
          {errorMsg && (
            <div className="rounded-xl bg-rose-950/85 border border-rose-400/45 px-3.5 py-2 text-xs font-bold text-rose-100">
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div className="rounded-xl bg-emerald-950/75 border border-emerald-400/40 px-3.5 py-2 text-xs font-bold text-emerald-200">
              {statusMsg}
            </div>
          )}

          {/* TAB 1: DIRECT P2P WEBRTC OVER LOCAL WI-FI / HOTSPOT */}
          {tab === 'p2p' && (
            <>
              {mode === 'choose' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={handleStartHost}
                    className="flex flex-col items-center gap-2 rounded-2xl bg-gradient-to-br from-emerald-500/25 to-teal-900/40 hover:from-emerald-500/35 border border-emerald-300/45 p-5 text-center transition cursor-pointer"
                  >
                    <Crown className="h-8 w-8 text-amber-300" />
                    <div className="text-base font-black text-white">ساخت اتاق میزبان وای‌فای</div>
                    <p className="text-xs text-sky-100/80 leading-relaxed">
                      میزبان شو و تا ۹ دوست (۵ در برابر ۵) را روی همین وای‌فای یا هات‌اسپات دعوت کن.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMode('guest');
                      setGuestOfferInput('');
                      setGuestAnswerCode('');
                      setErrorMsg(null);
                      setStatusMsg(null);
                    }}
                    className="flex flex-col items-center gap-2 rounded-2xl bg-gradient-to-br from-sky-500/25 to-indigo-900/40 hover:from-sky-500/35 border border-sky-300/45 p-5 text-center transition cursor-pointer"
                  >
                    <Users className="h-8 w-8 text-sky-300" />
                    <div className="text-base font-black text-white">ورود به اتاق دوستت</div>
                    <p className="text-xs text-sky-100/80 leading-relaxed">
                      کد دعوت میزبان را وارد کن و کد پاسخ را برایش بفرست تا مستقیم متصل شوی.
                    </p>
                  </button>
                </div>
              )}

              {/* HOST LOBBY */}
              {mode === 'host' && wifiRoom && (
                <div className="flex flex-col gap-3.5">
                  {/* Team Size (2v2 .. 5v5) & Realm */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs font-bold text-sky-200/85 mb-1.5">
                        تعداد بازیکن هر تیم (حداکثر ۵ نفر)
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[2, 3, 4, 5].map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => wifiLanClient.setTeamSize(sz)}
                            className={`rounded-lg py-1.5 text-xs font-black border transition cursor-pointer tabular-nums-fa ${
                              wifiRoom.teamSize === sz
                                ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                                : 'bg-slate-950/55 text-sky-100 border-white/10 hover:border-emerald-300/40'
                            }`}
                          >
                            {formatPersianNumber(sz)}×{formatPersianNumber(sz)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-bold text-sky-200/85 mb-1.5">سرزمین نبرد</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {REALM_PRESETS.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => wifiLanClient.setRealm(r.id)}
                            className={`rounded-lg px-2 py-1.5 text-[11px] font-bold border transition cursor-pointer truncate ${
                              wifiRoom.realm === r.id
                                ? 'bg-sky-500/35 border-sky-300 text-white'
                                : 'bg-slate-950/55 border-white/10 text-sky-200/75'
                            }`}
                          >
                            {r.titleFa}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Match Style Selector */}
                  <div>
                    <div className="text-xs font-bold text-sky-200/85 mb-1.5">سبک بازی</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {MATCH_RULE_PRESETS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => wifiLanClient.setRuleMode(m.id)}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-black border transition cursor-pointer ${
                            (wifiRoom.ruleMode ?? 'classic') === m.id
                              ? 'bg-amber-400 text-slate-950 border-amber-200'
                              : 'bg-slate-950/55 border-white/10 text-sky-200/80'
                          }`}
                        >
                          {m.emoji} {m.titleFa}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Invite a Friend Step */}
                  <div className="rounded-xl bg-slate-950/60 border border-emerald-300/30 p-3 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-emerald-200">
                        دعوت دوست جدید روی وای‌فای ({formatPersianNumber(wifiRoom.players.length)} از{' '}
                        {formatPersianNumber(wifiRoom.teamSize * 2)})
                      </span>
                      <button
                        type="button"
                        disabled={busy || wifiRoom.players.length >= wifiRoom.teamSize * 2}
                        onClick={handleGenerateInvite}
                        className="flex items-center gap-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 px-3 py-1.5 text-xs font-black text-slate-950 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>ساخت کد دعوت</span>
                      </button>
                    </div>

                    {offerCode && (
                      <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-sky-200/80">
                            ۱) این کد دعوت را کپی و برای دوستت بفرست:
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(offerCode, 'offer')}
                            className="flex items-center gap-1 rounded-md bg-amber-400/20 border border-amber-300/40 px-2.5 py-1 text-[11px] font-bold text-amber-200 cursor-pointer"
                          >
                            {copiedField === 'offer' ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{copiedField === 'offer' ? 'کپی شد!' : 'کپی کد دعوت'}</span>
                          </button>
                        </div>
                        <textarea
                          readOnly
                          dir="ltr"
                          rows={2}
                          value={offerCode}
                          className="w-full rounded-lg bg-slate-900/80 border border-white/15 px-2.5 py-1.5 text-[10px] text-sky-100 font-mono"
                        />

                        <div className="text-[11px] text-sky-200/80">
                          ۲) کد پاسخ دوستت را اینجا جای‌گذاری کن:
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            dir="ltr"
                            value={answerInput}
                            onChange={(e) => setAnswerInput(e.target.value)}
                            placeholder="CHOGAN-A:..."
                            className="flex-1 rounded-lg bg-slate-900/90 border border-sky-200/25 px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            disabled={busy || !answerInput.trim()}
                            onClick={handleAcceptAnswer}
                            className="rounded-lg bg-sky-400 hover:bg-sky-300 px-3.5 py-1.5 text-xs font-black text-slate-950 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            تأیید و اتصال
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Team Rosters (Up to 5v5) */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['blue', 'red'] as TeamId[]).map((team) => {
                      const members = wifiRoom.players.filter((p) => p.team === team);
                      const isMyTeam = members.some((m) => m.id === localId);
                      return (
                        <div
                          key={team}
                          className={`rounded-xl p-2.5 border ${
                            team === 'blue'
                              ? 'bg-teal-950/55 border-teal-400/35'
                              : 'bg-rose-950/55 border-rose-400/35'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span
                              className={`text-xs font-black ${
                                team === 'blue' ? 'text-teal-300' : 'text-rose-300'
                              }`}
                            >
                              {TEAM_META[team].nameFa} ({formatPersianNumber(members.length)}/
                              {formatPersianNumber(activeTeamSize)})
                            </span>
                            {!isMyTeam && members.length < activeTeamSize && (
                              <button
                                type="button"
                                onClick={() => wifiLanClient.switchTeam(team)}
                                className="rounded bg-white/15 hover:bg-white/25 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                              >
                                عضویت
                              </button>
                            )}
                          </div>
                          <div className="flex flex-col gap-1">
                            {Array.from({ length: activeTeamSize }).map((_, slotIdx) => {
                              const p = members[slotIdx];
                              return (
                                <div
                                  key={slotIdx}
                                  className="flex items-center justify-between rounded-md bg-slate-950/55 px-2 py-1 text-[11px]"
                                >
                                  {p ? (
                                    <>
                                      <span className="font-bold text-white truncate">
                                        {p.name}
                                        {p.id === localId ? ' (شما)' : ''}
                                      </span>
                                      {p.isHost && <Crown className="h-3 w-3 text-amber-300 shrink-0" />}
                                    </>
                                  ) : (
                                    <span className="text-slate-400">هوش مصنوعی</span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => wifiLanClient.startHostMatch()}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 py-3 text-sm sm:text-base font-black text-slate-950 shadow-lg cursor-pointer"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    <span>
                      شروع نبرد وای‌فای ({formatPersianNumber(wifiRoom.teamSize)} در برابر{' '}
                      {formatPersianNumber(wifiRoom.teamSize)})
                    </span>
                  </button>
                </div>
              )}

              {/* GUEST JOIN FLOW */}
              {mode === 'guest' && (
                <div className="flex flex-col gap-3">
                  {!wifiRoom ? (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-sky-200/85 mb-1">
                          ۱) کد دعوت میزبان را اینجا وارد کن:
                        </label>
                        <textarea
                          dir="ltr"
                          rows={2}
                          value={guestOfferInput}
                          onChange={(e) => setGuestOfferInput(e.target.value)}
                          placeholder="CHOGAN-O:..."
                          className="w-full rounded-xl bg-slate-950/75 border border-sky-200/25 px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={busy || !guestOfferInput.trim()}
                        onClick={handleGuestJoin}
                        className="w-full rounded-xl bg-sky-400 hover:bg-sky-300 py-2.5 text-sm font-black text-slate-950 cursor-pointer disabled:opacity-50"
                      >
                        {busy ? 'در حال ساخت کد پاسخ...' : 'ساخت کد پاسخ و اتصال'}
                      </button>

                      {guestAnswerCode && (
                        <div className="rounded-xl bg-slate-950/60 border border-amber-300/35 p-3 flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-amber-200">
                              ۲) این کد پاسخ را کپی و برای میزبان بفرست:
                            </span>
                            <button
                              type="button"
                              onClick={() => copyText(guestAnswerCode, 'answer')}
                              className="flex items-center gap-1 rounded-md bg-amber-400/25 border border-amber-300/50 px-2.5 py-1 text-xs font-black text-amber-200 cursor-pointer"
                            >
                              {copiedField === 'answer' ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              <span>{copiedField === 'answer' ? 'کپی شد!' : 'کپی کد پاسخ'}</span>
                            </button>
                          </div>
                          <textarea
                            readOnly
                            dir="ltr"
                            rows={2}
                            value={guestAnswerCode}
                            className="w-full rounded-lg bg-slate-900/80 border border-white/15 px-2.5 py-1.5 text-[10px] text-amber-100 font-mono"
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/40 px-3.5 py-2.5 text-xs font-bold text-emerald-200">
                        متصل شدی! سرزمین:{' '}
                        {REALM_PRESETS.find((r) => r.id === wifiRoom.realm)?.titleFa} ·{' '}
                        {formatPersianNumber(wifiRoom.teamSize)} در برابر{' '}
                        {formatPersianNumber(wifiRoom.teamSize)}
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(['blue', 'red'] as TeamId[]).map((team) => {
                          const members = wifiRoom.players.filter((p) => p.team === team);
                          const isMyTeam = members.some((m) => m.id === localId);
                          return (
                            <div
                              key={team}
                              className={`rounded-xl p-2.5 border ${
                                team === 'blue'
                                  ? 'bg-teal-950/55 border-teal-400/35'
                                  : 'bg-rose-950/55 border-rose-400/35'
                              }`}
                            >
                              <div className="flex items-center justify-between mb-1.5">
                                <span
                                  className={`text-xs font-black ${
                                    team === 'blue' ? 'text-teal-300' : 'text-rose-300'
                                  }`}
                                >
                                  {TEAM_META[team].nameFa}
                                </span>
                                {!isMyTeam && members.length < wifiRoom.teamSize && (
                                  <button
                                    type="button"
                                    onClick={() => wifiLanClient.switchTeam(team)}
                                    className="rounded bg-white/15 hover:bg-white/25 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                                  >
                                    عضویت
                                  </button>
                                )}
                              </div>
                              <div className="flex flex-col gap-1">
                                {Array.from({ length: wifiRoom.teamSize }).map((_, idx) => {
                                  const p = members[idx];
                                  return (
                                    <div
                                      key={idx}
                                      className="rounded-md bg-slate-950/55 px-2 py-1 text-[11px] text-white truncate"
                                    >
                                      {p ? `${p.name}${p.id === localId ? ' (شما)' : ''}` : 'هوش مصنوعی'}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="rounded-xl bg-slate-950/55 py-2.5 text-center text-xs font-bold text-sky-200">
                        منتظر شروع بازی توسط میزبان وای‌فای...
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 2: LOCAL WI-FI ROUTER IP SERVER MODE */}
          {tab === 'lan_ip' && (
            <div className="flex flex-col gap-3.5">
              <div className="rounded-xl bg-slate-950/60 border border-sky-300/25 p-3.5 flex flex-col gap-2">
                <div className="text-xs font-black text-sky-200">
                  آدرس IP وای‌فای این دستگاه (برای دوستان روی همین مودم/هات‌اسپات):
                </div>
                {lanAddresses.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    {lanAddresses.map((ip) => {
                      const full = `${ip}:${lanPort}`;
                      return (
                        <div
                          key={ip}
                          className="flex items-center justify-between rounded-lg bg-slate-900/80 border border-white/10 px-3 py-2"
                        >
                          <span dir="ltr" className="font-mono text-sm font-black text-amber-300">
                            {full}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(full, ip)}
                            className="flex items-center gap-1 rounded-md bg-sky-400/20 border border-sky-300/40 px-2.5 py-1 text-xs font-bold text-sky-200 cursor-pointer"
                          >
                            {copiedField === ip ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            <span>{copiedField === ip ? 'کپی شد!' : 'کپی آدرس'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-xs text-sky-200/70">
                    برای بازی بدون سرور، از تب «اتصال مستقیم وای‌فای» استفاده کن.
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-sky-200/85">
                  ورود به وای‌فای میزبان با آدرس IP:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={targetIp}
                    onChange={(e) => setTargetIp(e.target.value)}
                    placeholder="192.168.1.10:3000"
                    className="flex-1 rounded-xl bg-slate-950/75 border border-sky-200/25 px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    disabled={busy || !targetIp.trim()}
                    onClick={handleConnectIp}
                    className="rounded-xl bg-sky-400 hover:bg-sky-300 px-4 py-2.5 text-xs sm:text-sm font-black text-slate-950 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {busy ? 'در حال اتصال...' : 'اتصال به میزبان'}
                  </button>
                </div>
                <p className="text-[11px] text-sky-200/70 leading-relaxed">
                  حداکثر {formatPersianNumber(MAX_PLAYERS_PER_TEAM)} بازیکن در هر تیم (مجموع ۱۰ بازیکن) می‌توانند همزمان روی یک شبکه وای‌فای بازی کنند.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
