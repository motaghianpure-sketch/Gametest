import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="frost-glass-soft flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-black text-emerald-200 border border-emerald-400/45 hover:bg-emerald-900/45 transition cursor-pointer whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5 text-emerald-300" />
        <span>نصب بازی</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="frost-glass w-full max-w-sm rounded-2xl p-5 text-right text-slate-100 border border-sky-400/35 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-emerald-300" />
                <h3 className="text-base font-black text-white">نصب مستقیم چوگان جهنمی</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="بستن"
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800/70 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2 text-xs leading-6 text-sky-100/90">
                <p>۱. در مرورگر Safari روی دکمه <strong>Share (اشتراک‌گذاری)</strong> بزنید.</p>
                <p>۲. گزینه <strong>Add to Home Screen</strong> را انتخاب کنید تا بازی تمام‌صفحه نصب شود.</p>
              </div>
            ) : (
              <div className="space-y-2 text-xs leading-6 text-sky-100/90">
                {isInIframe && (
                  <p className="rounded-lg bg-amber-500/15 border border-amber-400/30 p-2.5 text-amber-200">
                    این صفحه الان داخل پیش‌نمایش باز است. لینک مستقیم بازی را در <strong>Chrome</strong> گوشی باز کنید تا دکمه نصب مستقیم (WebAPK) فعال شود.
                  </p>
                )}
                <p>۱. در مرورگر Chrome روی منوی سه‌نقطه (⋮) بالا بزنید.</p>
                <p>۲. گزینه <strong>Install app (نصب برنامه)</strong> را بزنید؛ بازی عین یک اپلیکیشن واقعی روی گوشی نصب و آفلاین هم اجرا می‌شود.</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-xl bg-emerald-600 py-2 text-xs font-black text-white hover:bg-emerald-500 transition cursor-pointer"
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}
    </>
  );
};
