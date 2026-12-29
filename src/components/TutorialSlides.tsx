import { useState } from 'react';
import {
  Anchor,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crosshair,
  Flame,
  Gamepad2,
  MapPin,
  ShoppingBag,
  Sparkles,
  Swords,
  Wind,
  X,
} from 'lucide-react';
import { formatPersianNumber } from '../shared/types.ts';

interface TutorialSlidesProps {
  open: boolean;
  onClose: () => void;
  onDismissForever: () => void;
}

interface SlideItem {
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
  bullets: string[];
  visualType: 'controls' | 'skills' | 'turret' | 'economy' | 'shop';
}

const SLIDES: SlideItem[] = [
  {
    title: 'حرکت و حمله حرفه‌ای',
    subtitle: 'کنترل روان دو جوی‌استیکی روی موبایل و کیبورد روی کامپیوتر',
    badge: 'اسلاید ۱ از ۵',
    accent: 'from-sky-500 to-cyan-400',
    bullets: [
      'جوی‌استیک چپ (یا WASD): حرکت سریع روی زمین و جاخالی دادن از ضربات حریف.',
      'جوی‌استیک راست (یا کلیک چپ / Space): جهت‌گیری دقیق و حمله با سلاح قهرمان شما.',
      'ضربه سوم هر کومبو یک ضربه کوبنده و سنگین با موج شوک است!',
    ],
    visualType: 'controls',
  },
  {
    title: 'جادوی ویژه، قلاب و دَش',
    subtitle: 'هر کاراکتر یک قدرت جادویی منحصربه‌فرد دارد',
    badge: 'اسلاید ۲ از ۵',
    accent: 'from-amber-500 to-orange-500',
    bullets: [
      'دکمه جادو در پایین وسط (کلید E): آجر انفجاری میرقلی، شلیک ۳۶۰ درجه عقاب‌علی، تندباد پیتر، کبوتر وثوق‌علی و...',
      'دکمه قلاب بالای چپ (کلید Q): دشمنان در حال فرار را با زنجیر به سمت خودت بکش!',
      'دکمه دَش بالای راست (کلید Shift): پرش سریع برای فرار از تله یا خروج فوری از پشت تیربار.',
    ],
    visualType: 'skills',
  },
  {
    title: 'تیربار ۶ ثانیه‌ای و ردیابی هوشمند',
    subtitle: 'دیگر هیچ دشمن یا هم‌تیمی را در نقشه گم نمی‌کنی',
    badge: 'اسلاید ۳ از ۵',
    accent: 'from-rose-500 to-amber-500',
    bullets: [
      'یک تفنگ تیربار ثابت به صورت تصادفی در نقشه ظاهر می‌شود؛ نزدیکش برو تا فوراً پشتش بنشینی!',
      'به مدت ۶ ثانیه می‌توانی رگبار سنگین شلیک کنی و حریفان را آبکش کنی (با دَش زودتر پیاده شو).',
      'روی لبه‌های صفحه فلش و تگ قرمز دشمنان، آبی هم‌تیمی و طلایی تیربار + مینی‌مپ همیشه فعال هستند.',
    ],
    visualType: 'turret',
  },
  {
    title: 'جمع‌آوری سودو، ارتقای سطح و پیروزی',
    subtitle: 'مسابقه ۲ به ۲ با زمان طولانی‌تر و همکاری تیمی',
    badge: 'اسلاید ۴ از ۵',
    accent: 'from-emerald-500 to-teal-400',
    bullets: [
      'جان آغازین ۷۰۰ و دمیج ۷۰ است؛ در هر ارتقای سطح جان (+۱۰۰، +۱۷۰، +۳۴۰، +۵۹۰، +۸۵۰) و قدرت (۱۲۰، ۲۱۰، ۳۹۰، ۵۰۰) پلکانی بالا می‌رود!',
      'هر قهرمان یک «قدرت اسرارآمیز» اختصاصی (نامرئی، شفای تیم، سیلی آتشین، پرواز با بال، سرعت صاعقه، کندساز یا خشم) دارد (کلید R).',
      'وقتی دشمن یا هدف وارد برد مؤثر شود، حمله به صورت خودکار و منصفانه انجام می‌شود و بازی هم عمودی و هم افقی قابل اجراست!',
    ],
    visualType: 'economy',
  },
  {
    title: 'فروشگاه، ۵ قلاب جادویی، قهرمان شخصی و اکانت',
    subtitle: 'پیشرفتت را در اکانت ذخیره کن و قهرمان رویایی‌ات را بساز',
    badge: 'اسلاید ۵ از ۵',
    accent: 'from-purple-500 to-pink-500',
    bullets: [
      '۱۰ اسکین جذاب (و جعبه شانسی رندوم)، ۵ سلاح ویژه و ۵ قلاب اختصاصی (برقی، آتشین، جادویی، تیغ‌دار و سنگی) در فروشگاه هست.',
      'در بخش «شخصی‌سازی» ظاهر، اسلحه، قلاب و قدرت اسرارآمیز قهرمان اختصاصی خودت را آزادانه انتخاب کن.',
      'سودوی پایان مسابقات در «بانک سودو» جمع می‌شود و با اکانت گوگل روی همه دستگاه‌ها ذخیره می‌گردد!',
    ],
    visualType: 'shop',
  },
];

export function TutorialSlides({ open, onClose, onDismissForever }: TutorialSlidesProps) {
  const [index, setIndex] = useState(0);

  if (!open) return null;

  const slide = SLIDES[index];
  const isFirst = index === 0;
  const isLast = index === SLIDES.length - 1;

  return (
    <div
      style={{ touchAction: 'pan-y' }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="frost-glass w-full max-w-xl rounded-2xl overflow-hidden flex flex-col my-auto">
        {/* Top Visual Banner */}
        <div className={`relative bg-gradient-to-l ${slide.accent} p-5 text-slate-950`}>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="absolute top-3 left-3 flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/25 hover:bg-slate-950/40 text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="inline-block rounded-lg bg-slate-950/25 px-2.5 py-0.5 text-[11px] font-black text-white">
                {slide.badge}
              </span>
              <h2 className="mt-2 text-xl sm:text-2xl font-black text-white drop-shadow">
                {slide.title}
              </h2>
              <p className="text-xs sm:text-sm font-bold text-white/90 mt-0.5">
                {slide.subtitle}
              </p>
            </div>

            {/* Crisp Visual Icon Cluster */}
            <div className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-2xl bg-slate-950/25 border border-white/30 text-white shadow-lg">
              {slide.visualType === 'controls' && <Gamepad2 className="h-9 w-9" />}
              {slide.visualType === 'skills' && <Flame className="h-9 w-9" />}
              {slide.visualType === 'turret' && <Crosshair className="h-9 w-9" />}
              {slide.visualType === 'economy' && <Coins className="h-9 w-9" />}
              {slide.visualType === 'shop' && <ShoppingBag className="h-9 w-9" />}
            </div>
          </div>
        </div>

        {/* Mini Interactive Element Badges */}
        <div className="p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {slide.visualType === 'controls' && (
              <>
                <span className="flex items-center gap-1 rounded-lg bg-sky-500/20 border border-sky-300/35 px-2.5 py-1 text-xs font-black text-sky-200">
                  <Gamepad2 className="h-3.5 w-3.5" /> جوی‌استیک حرکت
                </span>
                <span className="flex items-center gap-1 rounded-lg bg-rose-500/20 border border-rose-300/35 px-2.5 py-1 text-xs font-black text-rose-200">
                  <Swords className="h-3.5 w-3.5" /> جوی‌استیک حمله
                </span>
              </>
            )}
            {slide.visualType === 'skills' && (
              <>
                <span className="flex items-center gap-1 rounded-lg bg-amber-500/20 border border-amber-300/35 px-2.5 py-1 text-xs font-black text-amber-200">
                  <Flame className="h-3.5 w-3.5" /> ضربه جادویی
                </span>
                <span className="flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-300/35 px-2.5 py-1 text-xs font-black text-emerald-200">
                  <Anchor className="h-3.5 w-3.5" /> قلاب کشنده
                </span>
                <span className="flex items-center gap-1 rounded-lg bg-cyan-500/20 border border-cyan-300/35 px-2.5 py-1 text-xs font-black text-cyan-200">
                  <Wind className="h-3.5 w-3.5" /> دَش سریع
                </span>
              </>
            )}
            {slide.visualType === 'turret' && (
              <>
                <span className="flex items-center gap-1 rounded-lg bg-amber-500/20 border border-amber-300/35 px-2.5 py-1 text-xs font-black text-amber-200">
                  <Crosshair className="h-3.5 w-3.5" /> تیربار ۶ ثانیه‌ای
                </span>
                <span className="flex items-center gap-1 rounded-lg bg-rose-500/20 border border-rose-300/35 px-2.5 py-1 text-xs font-black text-rose-200">
                  <MapPin className="h-3.5 w-3.5" /> فلش دشمنان و دوستان
                </span>
              </>
            )}
            {slide.visualType === 'economy' && (
              <span className="flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-300/35 px-2.5 py-1 text-xs font-black text-emerald-200">
                <Sparkles className="h-3.5 w-3.5" /> هر ۱۰۰ سودو = ارتقای سطح فوری!
              </span>
            )}
            {slide.visualType === 'shop' && (
              <span className="flex items-center gap-1 rounded-lg bg-purple-500/20 border border-purple-300/35 px-2.5 py-1 text-xs font-black text-purple-200">
                <ShoppingBag className="h-3.5 w-3.5" /> ۱۰ اسکین · ۵ سلاح ویژه · قهرمان شخصی
              </span>
            )}
          </div>

          <ul className="flex flex-col gap-2.5">
            {slide.bullets.map((line, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 rounded-xl bg-slate-950/55 border border-white/10 p-3 text-xs sm:text-sm text-sky-50 leading-relaxed"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-400/20 text-[11px] font-black text-sky-300 tabular-nums-fa">
                  {formatPersianNumber(i + 1)}
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>

          {/* Dots & Prev/Next Row */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
              <span>قبلی</span>
            </button>

            <div className="flex items-center gap-1.5">
              {SLIDES.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`اسلاید ${i + 1}`}
                  className={`h-2.5 rounded-full transition-all cursor-pointer ${
                    i === index ? 'w-7 bg-amber-400' : 'w-2.5 bg-white/25 hover:bg-white/45'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => (isLast ? onClose() : setIndex((i) => Math.min(SLIDES.length - 1, i + 1)))}
              className="flex items-center gap-1 rounded-xl bg-sky-400 hover:bg-sky-300 px-4 py-2 text-xs font-black text-slate-950 transition cursor-pointer"
            >
              <span>{isLast ? 'شروع بازی!' : 'بعدی'}</span>
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>

          {/* Exact Requested Permanent Dismiss Button */}
          <div className="border-t border-white/10 pt-3 flex justify-center">
            <button
              type="button"
              onClick={onDismissForever}
              className="w-full rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 py-2.5 text-xs sm:text-sm font-black text-emerald-200 transition cursor-pointer"
            >
              متوجه شدم. دیگر نمایش نده
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
