import {
  BookOpen,
  Camera,
  Eye,
  Map as MapIcon,
  Music,
  Settings,
  Smartphone,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  CameraMode,
  GameSettings,
  GraphicsQuality,
  formatPersianNumber,
} from '../shared/types.ts';

interface SettingsModalProps {
  open: boolean;
  settings: GameSettings;
  cameraMode: CameraMode;
  onChangeCameraMode: (mode: CameraMode) => void;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
  onOpenTutorial: () => void;
}

export function SettingsModal({
  open,
  settings,
  cameraMode,
  onChangeCameraMode,
  onChange,
  onClose,
  onOpenTutorial,
}: SettingsModalProps) {
  if (!open) return null;

  const update = (patch: Partial<GameSettings>) => {
    onChange({ ...settings, ...patch });
  };

  return (
    <div
      style={{ touchAction: 'pan-y' }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="frost-glass w-full max-w-xl max-h-[90vh] rounded-2xl flex flex-col overflow-hidden my-auto">
        <div className="flex items-center justify-between border-b border-sky-200/15 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/20 border border-sky-300/35 text-sky-300">
              <Settings className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-black text-white">تنظیمات بازی</h2>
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

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
          {/* Graphics Quality */}
          <div className="rounded-xl bg-slate-950/55 border border-white/10 p-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black text-sky-100">کیفیت تصویر</span>
              <span className="text-[11px] text-sky-300/80">
                {settings.quality === 'fast'
                  ? 'روان‌ترین اجرا'
                  : settings.quality === 'medium'
                    ? 'متعادل و روان'
                    : 'جزئیات بالا'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'fast', label: 'کم' },
                { id: 'medium', label: 'متوسط (پیشنهادی)' },
                { id: 'high', label: 'بالا' },
              ] as Array<{ id: GraphicsQuality; label: string }>).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => update({ quality: q.id })}
                  className={`rounded-xl py-2 text-xs font-black transition cursor-pointer ${
                    settings.quality === q.id
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-white/5 text-sky-100/80 hover:bg-white/10'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          {/* Camera Perspective Mode + Zoom Slider */}
          <div className="rounded-xl bg-slate-950/55 border border-white/10 p-3.5 flex flex-col gap-3">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="flex items-center gap-1.5 text-xs font-black text-sky-100">
                  <Camera className="h-4 w-4 text-sky-300" />
                  <span>زاویه دوربین</span>
                </span>
                <span className="text-[11px] text-sky-300/80">کلید V در بازی</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeCameraMode('topdown')}
                  className={`rounded-xl py-2 text-xs font-black transition cursor-pointer ${
                    cameraMode === 'topdown'
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-white/5 text-sky-100/80 hover:bg-white/10'
                  }`}
                >
                  نمای بالا (کلاسیک)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeCameraMode('third_person')}
                  className={`rounded-xl py-2 text-xs font-black transition cursor-pointer ${
                    cameraMode === 'third_person'
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-white/5 text-sky-100/80 hover:bg-white/10'
                  }`}
                >
                  سوم‌شخص سه‌بعدی (پشت سر)
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="flex items-center gap-1.5 text-xs font-black text-sky-100">
                  <span>فاصله دوربین از میدان</span>
                </span>
              <span className="text-xs font-black text-amber-300 tabular-nums-fa">
                {formatPersianNumber(Math.round(settings.cameraZoom))} متر
              </span>
            </div>
            <input
              type="range"
              min={20}
              max={34}
              step={0.5}
              value={settings.cameraZoom}
              onChange={(e) => update({ cameraZoom: Number(e.target.value) })}
              className="w-full accent-sky-400 cursor-pointer"
            />
              <div className="flex justify-between text-[10px] text-sky-200/60 mt-1">
                <span>نزدیک‌تر (۲۰)</span>
                <span>استاندارد (۲۶)</span>
                <span>دید بازتر (۳۴)</span>
              </div>
            </div>
          </div>

          {/* Volume Sliders (Auto-playing soundtrack, volume & mute control only) */}
          <div className="rounded-xl bg-slate-950/55 border border-white/10 p-3.5 flex flex-col gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5 text-xs font-black text-sky-100">
                  <Music className="h-4 w-4 text-amber-300" />
                  <span>صدای موسیقی بازی</span>
                </span>
                <span className="text-xs font-bold text-amber-300 tabular-nums-fa">
                  {formatPersianNumber(Math.round(settings.musicVolume * 100))}٪
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                onChange={(e) => update({ musicVolume: Number(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5 text-xs font-black text-sky-100">
                  <Volume2 className="h-4 w-4 text-sky-300" />
                  <span>صدای افکت‌ها و نبرد</span>
                </span>
                <span className="text-xs font-bold text-sky-300 tabular-nums-fa">
                  {formatPersianNumber(Math.round(settings.sfxVolume * 100))}٪
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => update({ sfxVolume: Number(e.target.value) })}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>
          </div>

          {/* Toggles Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {([
              {
                key: 'bloom',
                label: 'درخشندگی و نورپردازی',
                icon: Sparkles,
                value: settings.bloom,
              },
              {
                key: 'showMinimap',
                label: 'نمایش مینی‌مپ روی صفحه',
                icon: MapIcon,
                value: settings.showMinimap,
              },
              {
                key: 'showIndicators',
                label: 'فلش و تگ دشمنان و دوستان',
                icon: Eye,
                value: settings.showIndicators,
              },
              {
                key: 'vibration',
                label: 'لرزش موبایل هنگام ضربه',
                icon: Smartphone,
                value: settings.vibration,
              },
            ] as const).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => update({ [item.key]: !item.value })}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition cursor-pointer ${
                    item.value
                      ? 'bg-emerald-500/15 border-emerald-400/45 text-white'
                      : 'bg-slate-950/55 border-white/10 text-slate-400'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-sky-300" />
                    <span>{item.label}</span>
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-black ${
                      item.value ? 'bg-emerald-400 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {item.value ? 'روشن' : 'خاموش'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Reopen Tutorial Slides */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenTutorial();
            }}
            className="flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 border border-sky-200/20 py-2.5 text-xs font-black text-sky-100 transition cursor-pointer"
          >
            <BookOpen className="h-4 w-4 text-amber-300" />
            <span>مشاهده دوباره اسلایدهای آموزش بازی</span>
          </button>
        </div>
      </div>
    </div>
  );
}
