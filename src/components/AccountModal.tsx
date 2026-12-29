import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  CloudOff,
  Coins,
  LogIn,
  LogOut,
  Swords,
  Trophy,
  UserCircle2,
  X,
} from 'lucide-react';
import { PlayerAccountData } from '../game/accountStore.ts';
import { formatPersianNumber } from '../shared/types.ts';

interface AccountModalProps {
  open: boolean;
  user: User | null;
  account: PlayerAccountData;
  authBusy: boolean;
  authError: string | null;
  onClose: () => void;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onRenameAccount: (username: string) => void;
}

export function AccountModal({
  open,
  user,
  account,
  authBusy,
  authError,
  onClose,
  onGoogleSignIn,
  onSignOut,
  onRenameAccount,
}: AccountModalProps) {
  const [nameInput, setNameInput] = useState(account.username);

  if (!open) return null;

  return (
    <div
      style={{ touchAction: 'pan-y' }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="frost-glass w-full max-w-md rounded-2xl overflow-hidden flex flex-col my-auto">
        <div className="flex items-center justify-between border-b border-sky-200/15 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-300">
              <UserCircle2 className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-black text-white">حساب کاربری و ذخیره ابری</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          {/* Cloud Sync Status Card */}
          <div
            className={`rounded-2xl border p-4 flex items-center gap-3 ${
              user
                ? 'bg-emerald-950/45 border-emerald-400/35'
                : 'bg-slate-950/55 border-sky-300/25'
            }`}
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={account.username}
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-full border-2 border-emerald-300/60 object-cover shrink-0"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-300">
                {user ? <Cloud className="h-6 w-6 text-emerald-300" /> : <CloudOff className="h-6 w-6" />}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-black text-white truncate">
                {user ? user.displayName || account.username : 'حالت مهمان (ذخیره روی دستگاه)'}
              </div>
              <div className="text-[11px] text-sky-200/75 truncate">
                {user
                  ? `${user.email || ''} · همگام‌سازی ابری فعال`
                  : 'برای ذخیره اسکین‌ها، سلاح‌ها و سودو روی همه دستگاه‌ها وارد اکانت شوید'}
              </div>
            </div>
          </div>

          {authError && (
            <div className="rounded-xl bg-rose-950/80 border border-rose-400/45 px-3.5 py-2 text-xs font-bold text-rose-100">
              {authError}
            </div>
          )}

          {/* Username Edit */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-sky-200">نام نمایشی حساب کاربری</label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={24}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="flex-1 rounded-xl bg-slate-950/65 border border-sky-200/20 px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-sky-400"
              />
              <button
                type="button"
                onClick={() => onRenameAccount(nameInput)}
                className="rounded-xl bg-sky-400 hover:bg-sky-300 px-4 py-2 text-xs font-black text-slate-950 transition cursor-pointer"
              >
                ذخیره نام
              </button>
            </div>
          </div>

          {/* Career Stats */}
          <div className="grid grid-cols-3 gap-2 tabular-nums-fa">
            <div className="rounded-xl bg-slate-950/60 border border-white/10 p-3 text-center">
              <Coins className="h-4 w-4 text-amber-300 mx-auto mb-1" />
              <div className="text-base font-black text-amber-300">
                {formatPersianNumber(account.bankSudo)}
              </div>
              <div className="text-[10px] text-sky-200/75">بانک سودو</div>
            </div>
            <div className="rounded-xl bg-slate-950/60 border border-white/10 p-3 text-center">
              <Trophy className="h-4 w-4 text-emerald-300 mx-auto mb-1" />
              <div className="text-base font-black text-emerald-300">
                {formatPersianNumber(account.stats.wins)} / {formatPersianNumber(account.stats.matches)}
              </div>
              <div className="text-[10px] text-sky-200/75">برد / مسابقه</div>
            </div>
            <div className="rounded-xl bg-slate-950/60 border border-white/10 p-3 text-center">
              <Swords className="h-4 w-4 text-rose-300 mx-auto mb-1" />
              <div className="text-base font-black text-rose-300">
                {formatPersianNumber(account.stats.kills)}
              </div>
              <div className="text-[10px] text-sky-200/75">کل ناک‌اوت‌ها</div>
            </div>
          </div>

          {/* Sign In / Sign Out Action */}
          {!user ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={onGoogleSignIn}
              className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 disabled:opacity-55 py-3 text-sm font-black text-slate-950 shadow-lg transition cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              <span>{authBusy ? 'در حال اتصال...' : 'ساخت اکانت / ورود با گوگل (ذخیره ابری)'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignOut}
              className="flex items-center justify-center gap-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 py-2.5 text-xs font-black text-rose-200 transition cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>خروج از حساب کاربری</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
