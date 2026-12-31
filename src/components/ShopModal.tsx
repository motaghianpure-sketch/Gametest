import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Anchor,
  Check,
  CheckCircle2,
  Coins,
  CreditCard,
  Crown,
  Dices,
  Loader2,
  Lock,
  Palette,
  PawPrint,
  Plus,
  Shield,
  ShoppingBag,
  Sparkles,
  Swords,
  TrendingUp,
  UserCog,
  X,
} from 'lucide-react';
import { PlayerAccountData } from '../game/accountStore.ts';
import {
  ARMOR_PRESETS,
  ArmorId,
  CustomFacialHair,
  CustomHeadgear,
  CustomHeroConfig,
  HERO_PRESETS,
  HOOK_UPGRADES,
  HeroStyle,
  HeroUpgradeLevels,
  HookUpgradeId,
  MYSTIC_POWERS,
  PET_BASE_DAMAGE,
  PET_DAMAGE_PER_UPGRADE,
  PET_MAX_LEVEL,
  PET_PRESETS,
  PetId,
  RANDOM_SKIN_BOX_PRICE,
  SHOP_SKINS,
  SPECIAL_WEAPONS,
  SUDO_PACKS,
  SkinId,
  SpecialWeaponId,
  SudoPackId,
  UPGRADE_DEFS,
  WeaponKind,
  formatPersianNumber,
  getPetDamage,
  getPetUpgradeCost,
  getUpgradeCost,
  isHeroPaidLocked,
} from '../shared/types.ts';
import {
  isAndroidBazaarBridgePresent,
  isCafeBazaarNativeAvailable,
  purchaseSudoPack,
} from '../services/cafeBazaarBilling.ts';
import { HeroPreviewCanvas } from './HeroPreviewCanvas.tsx';
import { ShopShowcaseCanvas } from './ShopShowcaseCanvas.tsx';

export type ShopTab = 'sudo' | 'heroes' | 'pets' | 'skins' | 'armor' | 'weapons' | 'hooks' | 'upgrades' | 'custom';

interface ShopModalProps {
  open: boolean;
  initialTab?: ShopTab;
  account: PlayerAccountData;
  currentHeroStyle: HeroStyle;
  onClose: () => void;
  onBuyHero: (style: Exclude<HeroStyle, 'custom'>) => void;
  onSelectHero: (style: HeroStyle) => void;
  onBuySkin: (skinId: SkinId) => void;
  onRollRandomSkin: () => SkinId | null;
  onEquipSkin: (skinId: SkinId | 'none') => void;
  onBuyArmor: (armorId: ArmorId) => void;
  onEquipArmor: (armorId: ArmorId | 'none') => void;
  onBuyWeapon: (weaponId: SpecialWeaponId) => void;
  onEquipWeapon: (weaponId: SpecialWeaponId | 'none') => void;
  onBuyHook: (hookId: Exclude<HookUpgradeId, 'standard'>) => void;
  onEquipHook: (hookId: HookUpgradeId) => void;
  onBuyPet: (petId: PetId) => void;
  onEquipPet: (petId: PetId | 'none') => void;
  onUpgradePet: (petId: PetId) => void;
  onBuyUpgrade: (key: keyof HeroUpgradeLevels) => void;
  onCreditSudo: (amount: number) => void;
  onUpdateCustomHero: (cfg: CustomHeroConfig) => void;
  onSelectCustomHero: () => void;
  userId?: string;
}

const SKIN_TONES = ['#fce1c6', '#f1c29b', '#d99e73', '#ad724b', '#6d442d', '#cbd5e1'];
const ARMOR_COLORS = [
  '#0284c7',
  '#dc2626',
  '#16a34a',
  '#7c3aed',
  '#d97706',
  '#db2777',
  '#0f172a',
  '#0d9488',
];
const ACCENT_COLORS = [
  '#fbbf24',
  '#38bdf8',
  '#f43f5e',
  '#4ade80',
  '#e879f9',
  '#f97316',
  '#f8fafc',
];

const HEADGEAR_OPTIONS: Array<{ id: CustomHeadgear; label: string }> = [
  { id: 'cyber_visor', label: 'کلاه سایبری' },
  { id: 'viking_horns', label: 'شاخ وایکینگ' },
  { id: 'golden_crown', label: 'تاج طلایی' },
  { id: 'samurai_helm', label: 'کلاه سامورایی' },
  { id: 'ushanka_hat', label: 'کلاه روسی' },
  { id: 'beret_cap', label: 'کلاه نظامی' },
  { id: 'beanie_hat', label: 'کلاه بافتنی' },
];

const FACIAL_OPTIONS: Array<{ id: CustomFacialHair; label: string }> = [
  { id: 'none', label: 'ساده' },
  { id: 'mustache', label: 'سبیل مشتی' },
  { id: 'full_beard', label: 'ریش پرپشت' },
  { id: 'mask', label: 'ماسک نینجا' },
  { id: 'sunglasses', label: 'عینک آفتابی' },
];

const WEAPON_OPTIONS: Array<{ id: WeaponKind; label: string }> = [
  { id: 'sword', label: 'شمشیر' },
  { id: 'mace', label: 'گرز میخ‌دار' },
  { id: 'chogan', label: 'چوگان یخی' },
  { id: 'pistol', label: 'تپانچه' },
  { id: 'rifle', label: 'تک‌تیرانداز' },
  { id: 'staff', label: 'عصای جادو' },
  { id: 'knife', label: 'چاقو تاکتیکال' },
  { id: 'cleaver', label: 'ساطور' },
  { id: 'scissors', label: 'قیچی طلایی' },
];

export function ShopModal({
  open,
  initialTab = 'skins',
  account,
  currentHeroStyle,
  onClose,
  onBuyHero,
  onSelectHero,
  onBuySkin,
  onRollRandomSkin,
  onEquipSkin,
  onBuyArmor,
  onEquipArmor,
  onBuyWeapon,
  onEquipWeapon,
  onBuyHook,
  onEquipHook,
  onBuyPet,
  onEquipPet,
  onUpgradePet,
  onBuyUpgrade,
  onCreditSudo,
  onUpdateCustomHero,
  onSelectCustomHero,
  userId,
}: ShopModalProps) {
  const paidHeroes = HERO_PRESETS.filter((h) => (h.price ?? 0) > 0 && h.style !== 'custom');
  const [tab, setTab] = useState<ShopTab>(initialTab);
  const [randomResult, setRandomResult] = useState<string | null>(null);
  const [buyingSku, setBuyingSku] = useState<SudoPackId | null>(null);
  const [bazaarNotice, setBazaarNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [previewHeroStyle, setPreviewHeroStyle] = useState<Exclude<HeroStyle, 'custom'>>(
    (paidHeroes.find((h) => h.style === currentHeroStyle)?.style ?? paidHeroes[0]?.style ?? 'farhad_kuh') as Exclude<HeroStyle, 'custom'>
  );
  const [previewPetId, setPreviewPetId] = useState<PetId>(
    account.equippedPet !== 'none' ? account.equippedPet : PET_PRESETS[0].id
  );
  const [previewSkinId, setPreviewSkinId] = useState<SkinId>(
    account.equippedSkin !== 'none' ? account.equippedSkin : SHOP_SKINS[0].id
  );
  const [previewArmorId, setPreviewArmorId] = useState<ArmorId>(
    account.equippedArmor !== 'none' ? account.equippedArmor : ARMOR_PRESETS[0].id
  );
  const [previewWeaponId, setPreviewWeaponId] = useState<SpecialWeaponId>(
    account.equippedWeapon !== 'none' ? account.equippedWeapon : SPECIAL_WEAPONS[0].id
  );
  const [previewHookId, setPreviewHookId] = useState<HookUpgradeId>(
    account.equippedHook !== 'standard' ? account.equippedHook : HOOK_UPGRADES[0].id
  );

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      if (account.equippedPet !== 'none') setPreviewPetId(account.equippedPet);
      if (account.equippedSkin !== 'none') setPreviewSkinId(account.equippedSkin);
      if (account.equippedArmor !== 'none') setPreviewArmorId(account.equippedArmor);
      if (account.equippedWeapon !== 'none') setPreviewWeaponId(account.equippedWeapon);
      if (account.equippedHook !== 'standard') setPreviewHookId(account.equippedHook);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const activePreviewHero =
    paidHeroes.find((h) => h.style === previewHeroStyle) ?? paidHeroes[0] ?? HERO_PRESETS[0];
  const activePreviewPet = PET_PRESETS.find((p) => p.id === previewPetId) ?? PET_PRESETS[0];
  const activePreviewSkin = SHOP_SKINS.find((s) => s.id === previewSkinId) ?? SHOP_SKINS[0];
  const activePreviewArmor = ARMOR_PRESETS.find((a) => a.id === previewArmorId) ?? ARMOR_PRESETS[0];
  const activePreviewWeapon = SPECIAL_WEAPONS.find((w) => w.id === previewWeaponId) ?? SPECIAL_WEAPONS[0];
  const activePreviewHook = HOOK_UPGRADES.find((h) => h.id === previewHookId) ?? HOOK_UPGRADES[0];

  const remainingLockedSkins = SHOP_SKINS.filter(
    (s) => !account.unlockedSkins.includes(s.id)
  );

  const handleRollBox = () => {
    const won = onRollRandomSkin();
    if (won) {
      const preset = SHOP_SKINS.find((s) => s.id === won);
      setRandomResult(preset ? `تبریک! اسکین «${preset.titleFa}» باز و فعال شد!` : 'اسکین جدید باز شد!');
      window.setTimeout(() => setRandomResult(null), 3200);
    }
  };

  const handleBuySudoPack = async (sku: SudoPackId) => {
    if (buyingSku) return;
    setBuyingSku(sku);
    setBazaarNotice(null);
    try {
      const outcome = await purchaseSudoPack(sku, userId || account.username);
      if (outcome.ok && outcome.sudoAmount > 0) {
        onCreditSudo(outcome.sudoAmount);
        setBazaarNotice({ ok: true, text: outcome.messageFa });
      } else {
        setBazaarNotice({ ok: false, text: outcome.messageFa });
      }
    } finally {
      setBuyingSku(null);
    }
  };

  const nativeBazaarDetected = isCafeBazaarNativeAvailable();
  const androidBridgePresent = isAndroidBazaarBridgePresent();

  const ch = account.customHero;

  return (
    <div
      style={{ touchAction: 'pan-y' }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="frost-glass w-full max-w-3xl max-h-[90vh] rounded-2xl flex flex-col overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-sky-200/15 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-300">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white">
                فروشگاه، ارتقا و ساخت قهرمان
              </h2>
              <p className="text-[11px] text-sky-200/75">
                اسکین‌ها و سلاح‌های ویژه بلافاصله روی کاراکتر سه‌بعدی شما اعمال می‌شوند
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('sudo')}
              title="خرید بسته سودو از کافه‌بازار"
              className="flex items-center gap-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/45 px-3 py-1.5 text-sm font-black text-amber-300 tabular-nums-fa transition cursor-pointer"
            >
              <Coins className="h-4 w-4" />
              <span>{formatPersianNumber(account.bankSudo)}</span>
              <span className="text-[11px] font-bold text-amber-200/85">سودو</span>
              <span className="flex h-4 w-4 items-center justify-center rounded-md bg-amber-400 text-slate-950">
                <Plus className="h-3 w-3 stroke-[3]" />
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-1 border-b border-sky-200/15 bg-slate-950/45 p-1.5 sm:p-2">
          {([
            { id: 'sudo', label: 'خرید سودو', icon: CreditCard },
            { id: 'heroes', label: `قهرمان (${formatPersianNumber(paidHeroes.length)})`, icon: Crown },
            { id: 'weapons', label: `${formatPersianNumber(SPECIAL_WEAPONS.length)} سلاح`, icon: Swords },
            { id: 'pets', label: 'حیوان (۱۰)', icon: PawPrint },
            { id: 'skins', label: '۱۰ اسکین', icon: Palette },
            { id: 'armor', label: '۱۰ زره', icon: Shield },
            { id: 'hooks', label: '۱۱ قلاب', icon: Anchor },
            { id: 'upgrades', label: 'ارتقاها', icon: TrendingUp },
            { id: 'custom', label: 'شخصی‌سازی', icon: UserCog },
          ] as const).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1 rounded-xl py-2 px-1 text-[10px] sm:text-xs font-black transition cursor-pointer ${
                  active
                    ? t.id === 'sudo'
                      ? 'bg-gradient-to-l from-amber-400 to-emerald-400 text-slate-950'
                      : t.id === 'heroes'
                        ? 'bg-gradient-to-l from-amber-400 via-yellow-300 to-fuchsia-400 text-slate-950'
                        : t.id === 'pets'
                          ? 'bg-gradient-to-l from-emerald-400 to-amber-300 text-slate-950'
                          : 'bg-gradient-to-l from-sky-400 to-teal-400 text-slate-950'
                    : t.id === 'sudo'
                      ? 'text-amber-300 bg-amber-500/10 border border-amber-400/25 hover:bg-amber-500/20'
                      : t.id === 'heroes'
                        ? 'text-yellow-200 bg-amber-500/10 border border-yellow-400/25 hover:bg-amber-500/20'
                        : 'text-sky-100/80 hover:bg-white/10'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {/* TAB -1: CAFE BAZAAR IRAN IN-APP PURCHASE SUDO STORE */}
          {tab === 'sudo' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-gradient-to-l from-emerald-950/80 via-slate-900/90 to-amber-950/65 border border-emerald-400/40 p-4">
                <div className="flex items-center gap-3 text-right">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-300">
                    <CreditCard className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base sm:text-lg font-black text-white">
                        خرید سودو از طریق پرداخت درون‌برنامه‌ای کافه‌بازار
                      </h3>
                      <span className="rounded-md bg-emerald-500/25 border border-emerald-300/45 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                        کافه‌بازار ایران
                      </span>
                    </div>
                    <p className="text-xs text-sky-100/80 mt-0.5">
                      {nativeBazaarDetected
                        ? 'متصل به درگاه امن پرداخت درون‌برنامه‌ای کافه‌بازار — بلافاصله پس از پرداخت، سودو به حسابت اضافه می‌شود.'
                        : androidBridgePresent
                          ? 'برای پرداخت، برنامه «کافه‌بازار» را روی گوشی خود نصب و وارد حساب بازار شوید.'
                          : 'پرداخت امن از طریق کافه‌بازار — بلافاصله پس از خرید، سودو به حسابت اضافه می‌شود.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 rounded-xl bg-slate-950/75 border border-amber-300/35 px-3 py-2 text-xs font-black text-amber-300 shrink-0 tabular-nums-fa">
                  <Coins className="h-4 w-4" />
                  <span>موجودی فعلی: {formatPersianNumber(account.bankSudo)} سودو</span>
                </div>
              </div>

              {bazaarNotice && (
                <div
                  className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs sm:text-sm font-black ${
                    bazaarNotice.ok
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                  }`}
                >
                  {bazaarNotice.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
                  )}
                  <span>{bazaarNotice.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {SUDO_PACKS.map((pack) => {
                  const isBusy = buyingSku === pack.sku;
                  return (
                    <div
                      key={pack.sku}
                      className={`relative flex flex-col justify-between rounded-2xl border-2 p-4 transition ${
                        pack.highlight
                          ? 'bg-gradient-to-b from-amber-950/60 via-slate-950/90 to-slate-950/95 border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.22)]'
                          : 'bg-slate-950/80 border-sky-300/25 hover:border-sky-300/50'
                      }`}
                    >
                      {pack.badgeFa && (
                        <span
                          className="self-start rounded-lg px-2.5 py-0.5 text-[10px] font-black text-slate-950 mb-3"
                          style={{ backgroundColor: pack.accentHex }}
                        >
                          {pack.badgeFa}
                        </span>
                      )}

                      <div>
                        <div className="flex items-center gap-2 mb-1.5">
                          <div
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/20"
                            style={{ backgroundColor: `${pack.accentHex}24`, color: pack.accentHex }}
                          >
                            <Coins className="h-6 w-6" />
                          </div>
                          <div>
                            <div className="text-lg font-black text-white tabular-nums-fa">
                              {pack.titleFa}
                            </div>
                            <div className="text-[11px] font-bold text-sky-200/70">
                              شارژ آنی کیف پول بازی
                            </div>
                          </div>
                        </div>

                        <p className="text-xs text-sky-100/80 leading-relaxed mt-2 mb-4">
                          {pack.subtitleFa}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-white/10 flex flex-col gap-2.5">
                        <div className="flex items-baseline justify-between">
                          <span className="text-[11px] font-bold text-sky-200/75">مبلغ پرداختی:</span>
                          <div className="text-base sm:text-lg font-black text-emerald-300 tabular-nums-fa">
                            {formatPersianNumber(pack.priceToman)}{' '}
                            <span className="text-xs font-bold text-emerald-200/85">تومان</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={buyingSku !== null}
                          onClick={() => handleBuySudoPack(pack.sku)}
                          className={`w-full flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-3 text-xs sm:text-sm font-black transition cursor-pointer disabled:opacity-50 ${
                            pack.highlight
                              ? 'bg-gradient-to-l from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950'
                              : 'bg-gradient-to-l from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950'
                          }`}
                        >
                          {isBusy ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>در حال اتصال به کافه‌بازار...</span>
                            </>
                          ) : (
                            <>
                              <CreditCard className="h-4 w-4" />
                              <span>پرداخت با کافه‌بازار</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-slate-950/65 border border-sky-200/15 px-3.5 py-2.5 text-[11px] text-sky-200/75 leading-relaxed">
                پرداخت از طریق درگاه رسمی شتاب و پرداخت درون‌برنامه‌ای <span className="font-bold text-emerald-300">کافه‌بازار</span> انجام می‌شود و موجودی سودو در اکانت ابری و حافظه دستگاه ذخیره می‌گردد.
              </div>
            </div>
          )}

          {/* TAB: PAID EPIC & LEGENDARY HEROES */}
          {tab === 'heroes' && (
            <div className="flex flex-col gap-3.5">
              <ShopShowcaseCanvas
                item={{
                  kind: 'hero',
                  id: activePreviewHero.style,
                  accentHex: activePreviewHero.accentHex,
                }}
                titleFa={activePreviewHero.titleFa}
                subtitleFa={`سلاح: ${activePreviewHero.weaponNameFa} · جادو: ${activePreviewHero.specialNameFa}`}
                badgeTextFa={
                  activePreviewHero.rarity === 'legendary'
                    ? '★ افسانه‌ای · پولی'
                    : '✦ حماسی · پولی'
                }
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl bg-gradient-to-l from-amber-950/60 via-purple-950/55 to-slate-950/80 border border-amber-300/35 px-4 py-3 text-xs">
                <div className="text-amber-100/90 font-bold">
                  قهرمانان <span className="text-fuchsia-300 font-black">حماسی (اپیک)</span> و{' '}
                  <span className="text-amber-300 font-black">افسانه‌ای (لجندری)</span> اختصاصی با جادوهای ویژه — خرید دائمی با سودو
                </div>
                <button
                  type="button"
                  onClick={() => setTab('sudo')}
                  className="rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1.5 text-[11px] font-black text-slate-950 cursor-pointer shrink-0"
                >
                  خرید سودو
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {paidHeroes.map((hero) => {
                  const styleKey = hero.style as Exclude<HeroStyle, 'custom'>;
                  const owned = !isHeroPaidLocked(hero.style, account.unlockedHeroes);
                  const equipped = currentHeroStyle === hero.style;
                  const isPreviewing = activePreviewHero.style === hero.style;
                  const isLegendary = hero.rarity === 'legendary';
                  const price = hero.price ?? 0;
                  const canAfford = account.bankSudo >= price;
                  return (
                    <div
                      key={hero.style}
                      onClick={() => setPreviewHeroStyle(styleKey)}
                      className={`flex flex-col justify-between rounded-2xl border-2 p-3.5 transition cursor-pointer ${
                        equipped
                          ? 'bg-amber-500/20 border-yellow-300'
                          : isPreviewing
                            ? 'bg-sky-500/15 border-cyan-400'
                            : isLegendary
                              ? 'bg-gradient-to-b from-amber-950/55 to-slate-950/85 border-amber-400/55 hover:border-yellow-300'
                              : 'bg-gradient-to-b from-fuchsia-950/45 to-slate-950/85 border-fuchsia-400/45 hover:border-fuchsia-300'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 border-white/20 bg-slate-900">
                          <img
                            src={hero.portraitUrl}
                            alt={hero.titleFa}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-top"
                          />
                          {!owned && (
                            <span className="absolute bottom-1 left-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-950/85 border border-amber-300/60 text-amber-300">
                              <Lock className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5 mb-1">
                            <h3
                              className={`text-sm font-black truncate ${
                                isLegendary ? 'text-amber-300' : 'text-fuchsia-200'
                              }`}
                            >
                              {hero.titleFa}
                            </h3>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-black shrink-0 ${
                                isLegendary
                                  ? 'bg-gradient-to-l from-amber-400 to-yellow-300 text-slate-950'
                                  : 'bg-gradient-to-l from-fuchsia-500 to-purple-500 text-white'
                              }`}
                            >
                              {isLegendary ? '★ لجندری' : '✦ اپیک'}
                            </span>
                          </div>
                          <div className="text-[11px] font-bold text-sky-200/85">
                            سلاح: {hero.weaponNameFa} · جادو: {hero.specialNameFa}
                          </div>
                          <p className="text-[11px] text-sky-100/75 leading-relaxed mt-1">
                            {hero.subtitleFa}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black text-amber-300 tabular-nums-fa">
                          {owned ? 'باز شده در اکانت شما' : `${formatPersianNumber(price)} سودو`}
                        </span>
                        {owned ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectHero(hero.style);
                            }}
                            className={`rounded-xl px-4 py-1.5 text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                              equipped
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-200 border border-emerald-400/40'
                            }`}
                          >
                            {equipped && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                            <span>{equipped ? 'قهرمان فعال' : 'انتخاب قهرمان'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={(e) => {
                              e.stopPropagation();
                              onBuyHero(styleKey);
                            }}
                            className={`rounded-xl px-4 py-1.5 text-xs font-black transition cursor-pointer tabular-nums-fa disabled:opacity-40 ${
                              isLegendary
                                ? 'bg-gradient-to-l from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950'
                                : 'bg-gradient-to-l from-fuchsia-400 to-purple-400 hover:from-fuchsia-300 hover:to-purple-300 text-slate-950'
                            }`}
                          >
                            خرید · {formatPersianNumber(price)} سودو
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 0: 10 MINI COMPANION PETS (UPGRADEABLE: 10 BASE + 30 PER LEVEL) */}
          {tab === 'pets' && (
            <div className="flex flex-col gap-3.5">
              <ShopShowcaseCanvas
                item={{ kind: 'pet', id: activePreviewPet.id, accentHex: activePreviewPet.badgeColor }}
                titleFa={`${activePreviewPet.emoji} ${activePreviewPet.titleFa}`}
                subtitleFa={`ضربه: ${activePreviewPet.attackNameFa} · ${activePreviewPet.perkFa}`}
                badgeTextFa={activePreviewPet.rarityFa}
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl bg-gradient-to-l from-emerald-950/70 via-teal-950/60 to-sky-950/65 border border-emerald-300/35 p-3.5">
                <div className="flex items-center gap-3 text-right">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400/20 border border-emerald-300/45 text-emerald-300">
                    <PawPrint className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-sm sm:text-base font-black text-white">
                      حیوان یار کوچولوی همراه بازیکن (۱۰ مدل مختلف)
                    </div>
                    <div className="text-xs text-emerald-100/85 tabular-nums-fa">
                      روی هر حیوان کلیک کنید تا مدل سه‌بعدی آن را ببینید · شروع قدرت از{' '}
                      <span className="font-black text-amber-300">{formatPersianNumber(PET_BASE_DAMAGE)}</span>{' '}
                      و با هر ارتقا{' '}
                      <span className="font-black text-emerald-300">+{formatPersianNumber(PET_DAMAGE_PER_UPGRADE)}</span>{' '}
                      قدرت بیشتر!
                    </div>
                  </div>
                </div>
                {account.equippedPet !== 'none' && (
                  <button
                    type="button"
                    onClick={() => onEquipPet('none')}
                    className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold text-white cursor-pointer shrink-0"
                  >
                    استراحت دادن به حیوان
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PET_PRESETS.map((pet) => {
                  const owned = account.unlockedPets.includes(pet.id);
                  const equipped = account.equippedPet === pet.id;
                  const isPreviewing = activePreviewPet.id === pet.id;
                  const level = account.petLevels[pet.id] ?? 1;
                  const isMax = level >= PET_MAX_LEVEL;
                  const currentDmg = getPetDamage(level);
                  const nextDmg = getPetDamage(Math.min(PET_MAX_LEVEL, level + 1));
                  const upgradeCost = getPetUpgradeCost(level);
                  const canAffordBuy = account.bankSudo >= pet.price;
                  const canAffordUpgrade = account.bankSudo >= upgradeCost;
                  return (
                    <div
                      key={pet.id}
                      onClick={() => setPreviewPetId(pet.id)}
                      className={`flex flex-col justify-between rounded-2xl border-2 p-3.5 transition cursor-pointer ${
                        equipped
                          ? 'bg-emerald-500/15 border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.28)]'
                          : isPreviewing
                            ? 'bg-sky-500/15 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.25)]'
                            : owned
                              ? 'bg-slate-950/65 border-emerald-400/35'
                              : 'bg-slate-950/55 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 text-xl shadow"
                              style={{
                                background: `linear-gradient(135deg, ${pet.primaryHex}, ${pet.secondaryHex})`,
                                boxShadow: `0 0 12px ${pet.badgeColor}55`,
                              }}
                            >
                              {pet.emoji}
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-sm font-black text-white truncate">
                                {pet.titleFa}
                              </h3>
                              <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold text-sky-200/80">
                                <span>{pet.speciesFa}</span>
                                <span>·</span>
                                <span>{pet.flying ? 'پرنده/پروازی' : 'همراه زمینی'}</span>
                                <span>·</span>
                                <span className="text-amber-300">{pet.rarityFa}</span>
                              </div>
                            </div>
                          </div>

                          <span className="rounded-lg bg-amber-400/20 border border-amber-300/40 px-2 py-0.5 text-[11px] font-black text-amber-200 shrink-0 tabular-nums-fa">
                            قدرت {formatPersianNumber(currentDmg)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 mb-1.5">
                          <span
                            className="rounded-md px-2 py-0.5 text-[10px] font-black text-slate-950"
                            style={{ backgroundColor: pet.badgeColor }}
                          >
                            ضربه: {pet.attackNameFa}
                          </span>
                          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold text-sky-100 tabular-nums-fa">
                            سطح {formatPersianNumber(level)}/{formatPersianNumber(PET_MAX_LEVEL)}
                          </span>
                        </div>

                        <p className="text-xs text-sky-100/85 leading-relaxed mb-2.5">
                          {pet.perkFa}
                        </p>

                        {/* Upgrade Progress Bar */}
                        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden mb-1">
                          <div
                            className="h-full bg-gradient-to-l from-amber-400 to-emerald-400 transition-all"
                            style={{ width: `${(level / PET_MAX_LEVEL) * 100}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-bold text-sky-200/75 tabular-nums-fa">
                          <span>
                            {isMax
                              ? 'حداکثر قدرت ضربه!'
                              : `ارتقا بعدی: قدرت ${formatPersianNumber(nextDmg)} (+${formatPersianNumber(PET_DAMAGE_PER_UPGRADE)})`}
                          </span>
                          <span>برد {formatPersianNumber(pet.range)}متر</span>
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                        {owned ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onEquipPet(equipped ? 'none' : pet.id)}
                              className={`flex-1 rounded-xl px-3 py-1.5 text-xs font-black transition cursor-pointer flex items-center justify-center gap-1 ${
                                equipped
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-200 border border-emerald-400/40'
                              }`}
                            >
                              {equipped && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                              <span>{equipped ? 'همراه فعال' : 'انتخاب همراه'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isMax || !canAffordUpgrade}
                              onClick={() => onUpgradePet(pet.id)}
                              className="flex-1 rounded-xl bg-gradient-to-l from-sky-400 to-teal-400 hover:from-sky-300 hover:to-teal-300 disabled:opacity-40 px-3 py-1.5 text-xs font-black text-slate-950 transition cursor-pointer tabular-nums-fa whitespace-nowrap"
                            >
                              {isMax
                                ? 'حداکثر سطح'
                                : `ارتقا (+۳۰) · ${formatPersianNumber(upgradeCost)}`}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAffordBuy}
                            onClick={() => onBuyPet(pet.id)}
                            className="w-full rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 px-4 py-2 text-xs font-black text-slate-950 transition cursor-pointer tabular-nums-fa"
                          >
                            خرید حیوان · {formatPersianNumber(pet.price)} سودو (شروع قدرت ۱۰)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 1: 10 SKINS + RANDOM SKIN BOX */}
          {tab === 'skins' && (
            <div className="flex flex-col gap-4">
              <ShopShowcaseCanvas
                item={{ kind: 'skin', id: activePreviewSkin.id, accentHex: activePreviewSkin.glowHex }}
                titleFa={activePreviewSkin.titleFa}
                subtitleFa="پیش‌نمایش زنده زره و شنل اسکین روی قهرمان سه‌بعدی"
                badgeTextFa={activePreviewSkin.rarityFa}
              />

              {/* Random Skin Lucky Box Banner */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl bg-gradient-to-l from-purple-900/60 via-indigo-900/60 to-sky-900/60 border border-purple-300/35 p-4">
                <div className="flex items-center gap-3 text-right">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 border border-amber-300/50 text-amber-300">
                    <Dices className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-sm sm:text-base font-black text-white">
                      جعبه شانسی اسکین رندوم!
                    </div>
                    <div className="text-xs text-purple-100/80">
                      با تخفیف ویژه یکی از {formatPersianNumber(remainingLockedSkins.length)} اسکین باقی‌مانده را شانسی باز کن
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {account.equippedSkin !== 'none' && (
                    <button
                      type="button"
                      onClick={() => onEquipSkin('none')}
                      className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold text-sky-100 transition cursor-pointer"
                    >
                      حذف اسکین فعال
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={
                      remainingLockedSkins.length === 0 ||
                      account.bankSudo < RANDOM_SKIN_BOX_PRICE
                    }
                    onClick={handleRollBox}
                    className="flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 px-4 py-2.5 text-xs sm:text-sm font-black text-slate-950 transition cursor-pointer tabular-nums-fa"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {remainingLockedSkins.length === 0
                        ? 'همه اسکین‌ها باز شد!'
                        : `باز کردن (${formatPersianNumber(RANDOM_SKIN_BOX_PRICE)} سودو)`}
                    </span>
                  </button>
                </div>
              </div>

              {randomResult && (
                <div className="rounded-xl bg-emerald-500/20 border border-emerald-300/50 px-4 py-2.5 text-center text-sm font-black text-emerald-200">
                  {randomResult}
                </div>
              )}

              {/* 10 Skins Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                {SHOP_SKINS.map((skin) => {
                  const owned = account.unlockedSkins.includes(skin.id);
                  const equipped = account.equippedSkin === skin.id;
                  const isPreviewing = activePreviewSkin.id === skin.id;
                  const canAfford = account.bankSudo >= skin.price;
                  return (
                    <div
                      key={skin.id}
                      onClick={() => setPreviewSkinId(skin.id)}
                      className={`flex flex-col justify-between rounded-xl border-2 p-2.5 transition cursor-pointer ${
                        equipped
                          ? 'bg-sky-500/20 border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.28)]'
                          : isPreviewing
                            ? 'bg-sky-500/15 border-cyan-400 shadow-[0_0_14px_rgba(34,211,238,0.25)]'
                            : owned
                              ? 'bg-slate-950/60 border-emerald-400/35'
                              : 'bg-slate-950/50 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div>
                        {/* Visual Armor Swatch Preview */}
                        <div
                          className="relative h-16 w-full rounded-lg mb-2 overflow-hidden border border-white/15 flex items-center justify-center"
                          style={{
                            background: `linear-gradient(135deg, ${skin.primaryHex}, ${skin.secondaryHex})`,
                          }}
                        >
                          <div
                            className="h-8 w-8 rounded-md border-2 shadow-md"
                            style={{
                              backgroundColor: skin.accentHex,
                              borderColor: skin.glowHex,
                              boxShadow: `0 0 12px ${skin.glowHex}`,
                            }}
                          />
                          <span className="absolute top-1 right-1 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
                            {skin.rarityFa}
                          </span>
                        </div>
                        <div className="text-xs font-black text-white truncate">
                          {skin.titleFa}
                        </div>
                      </div>

                      <div className="mt-2.5">
                        {owned ? (
                          <button
                            type="button"
                            onClick={() => onEquipSkin(equipped ? 'none' : skin.id)}
                            className={`w-full rounded-lg py-1.5 text-[11px] font-black transition cursor-pointer flex items-center justify-center gap-1 ${
                              equipped
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-200 border border-emerald-400/40'
                            }`}
                          >
                            {equipped && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                            <span>{equipped ? 'فعال (برداشتن)' : 'پوشیدن'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onBuySkin(skin.id)}
                            className="w-full rounded-lg bg-sky-400/90 hover:bg-sky-300 disabled:opacity-40 py-1.5 text-[11px] font-black text-slate-950 transition cursor-pointer tabular-nums-fa"
                          >
                            خرید · {formatPersianNumber(skin.price)}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 1.5: 10 SHIELDS & ARMORS */}
          {tab === 'armor' && (
            <div className="flex flex-col gap-3">
              <ShopShowcaseCanvas
                item={{ kind: 'armor', id: activePreviewArmor.id, accentHex: activePreviewArmor.badgeColor }}
                titleFa={activePreviewArmor.titleFa}
                subtitleFa={activePreviewArmor.perkFa}
                badgeTextFa={activePreviewArmor.kind === 'shield' ? 'سپر' : 'زره'}
              />

              <div className="flex items-center justify-between gap-2 text-xs text-sky-200/80">
                <span>
                  روی هر سپر یا زره کلیک کنید تا پیش‌نمایش سه‌بعدی آن را بچرخانید و بررسی کنید.
                </span>
                {account.equippedArmor !== 'none' && (
                  <button
                    type="button"
                    onClick={() => onEquipArmor('none')}
                    className="rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1 text-xs font-bold text-white cursor-pointer shrink-0"
                  >
                    برداشتن سپر/زره
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ARMOR_PRESETS.map((ar) => {
                  const owned = account.unlockedArmors.includes(ar.id);
                  const equipped = account.equippedArmor === ar.id;
                  const isPreviewing = activePreviewArmor.id === ar.id;
                  const canAfford = account.bankSudo >= ar.price;
                  return (
                    <div
                      key={ar.id}
                      onClick={() => setPreviewArmorId(ar.id)}
                      className={`flex flex-col justify-between rounded-2xl border-2 p-3.5 transition cursor-pointer ${
                        equipped
                          ? 'bg-sky-500/20 border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.28)]'
                          : isPreviewing
                            ? 'bg-sky-500/15 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.25)]'
                            : owned
                              ? 'bg-slate-950/60 border-emerald-400/35'
                              : 'bg-slate-950/55 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/20"
                              style={{
                                background: `linear-gradient(135deg, ${ar.primaryHex}, ${ar.accentHex})`,
                                boxShadow: `0 0 10px ${ar.badgeColor}66`,
                              }}
                            >
                              <Shield className="h-4 w-4 text-white drop-shadow" />
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-sm font-black text-white truncate">{ar.titleFa}</h3>
                              <span className="text-[10px] font-bold text-sky-200/75">
                                {ar.kind === 'shield' ? 'سپر دفاعی' : 'زره کامل'} · {ar.rarityFa}
                              </span>
                            </div>
                          </div>
                          <span className="rounded-md bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-black text-emerald-300 shrink-0 tabular-nums-fa">
                            +{formatPersianNumber(ar.hpBonus)} جان
                          </span>
                        </div>

                        <p className="text-xs text-sky-100/85 leading-relaxed mb-2">{ar.perkFa}</p>

                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold tabular-nums-fa">
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-sky-200">
                            کاهش آسیب: {formatPersianNumber(Math.round(ar.damageReduction * 100))}٪
                          </span>
                          {ar.thornsPct > 0 && (
                            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-200">
                              بازگشت ضربه: {formatPersianNumber(Math.round(ar.thornsPct * 100))}٪
                            </span>
                          )}
                          {ar.weatherResist > 0 && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                              مقاومت هوا: {formatPersianNumber(Math.round(ar.weatherResist * 100))}٪
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-end">
                        {owned ? (
                          <button
                            type="button"
                            onClick={() => onEquipArmor(equipped ? 'none' : ar.id)}
                            className={`rounded-xl px-4 py-1.5 text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                              equipped
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-200 border border-emerald-400/40'
                            }`}
                          >
                            {equipped && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                            <span>{equipped ? 'فعال (برداشتن)' : 'پوشیدن'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onBuyArmor(ar.id)}
                            className="rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 px-4 py-1.5 text-xs font-black text-slate-950 transition cursor-pointer tabular-nums-fa"
                          >
                            خرید · {formatPersianNumber(ar.price)} سودو
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: SPECIAL WEAPONS (INCLUDING PAID EPIC & LEGENDARY ARSENAL) */}
          {tab === 'weapons' && (
            <div className="flex flex-col gap-3">
              <ShopShowcaseCanvas
                item={{ kind: 'weapon', id: activePreviewWeapon.id, accentHex: activePreviewWeapon.badgeColor }}
                titleFa={activePreviewWeapon.titleFa}
                subtitleFa={activePreviewWeapon.perkFa}
                badgeTextFa={
                  activePreviewWeapon.rarityFa
                    ? activePreviewWeapon.rarityFa
                    : activePreviewWeapon.category === 'gun'
                      ? 'تفنگ'
                      : activePreviewWeapon.category === 'sword'
                        ? 'شمشیر'
                        : 'سنگین'
                }
              />

              <div className="flex items-center justify-between text-xs text-sky-200/80">
                <span>
                  روی هر سلاح کلیک کنید تا مدل سه‌بعدی آن را ببینید · شامل جنگ‌افزارهای حماسی و افسانه‌ای پولی.
                </span>
                {account.equippedWeapon !== 'none' && (
                  <button
                    type="button"
                    onClick={() => onEquipWeapon('none')}
                    className="rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1 text-xs font-bold text-white cursor-pointer shrink-0"
                  >
                    برگشت به سلاح عادی
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SPECIAL_WEAPONS.map((wp) => {
                  const owned = account.unlockedWeapons.includes(wp.id);
                  const equipped = account.equippedWeapon === wp.id;
                  const isPreviewing = activePreviewWeapon.id === wp.id;
                  const canAfford = account.bankSudo >= wp.price;
                  const isLegendaryWp = wp.rarityFa?.includes('افسانه‌ای');
                  const isEpicWp = wp.rarityFa?.includes('حماسی');
                  const catLabel =
                    wp.category === 'gun' ? 'تفنگ' : wp.category === 'sword' ? 'شمشیر' : 'سنگین';
                  return (
                    <div
                      key={wp.id}
                      onClick={() => setPreviewWeaponId(wp.id)}
                      className={`flex flex-col justify-between rounded-2xl border-2 p-4 transition cursor-pointer ${
                        equipped
                          ? 'bg-sky-500/20 border-amber-300'
                          : isPreviewing
                            ? 'bg-sky-500/15 border-cyan-400'
                            : isLegendaryWp
                              ? 'bg-gradient-to-b from-amber-950/50 to-slate-950/80 border-amber-400/55 hover:border-yellow-300'
                              : isEpicWp
                                ? 'bg-gradient-to-b from-fuchsia-950/45 to-slate-950/80 border-fuchsia-400/50 hover:border-fuchsia-300'
                                : owned
                                  ? 'bg-slate-950/60 border-emerald-400/35'
                                  : 'bg-slate-950/55 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-3.5 w-3.5 rounded-full shrink-0"
                              style={{
                                backgroundColor: wp.badgeColor,
                              }}
                            />
                            <h3 className={`text-sm sm:text-base font-black truncate ${isLegendaryWp ? 'text-amber-300' : isEpicWp ? 'text-fuchsia-200' : 'text-white'}`}>
                              {wp.titleFa}
                            </h3>
                            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-black text-sky-200 shrink-0">
                              {catLabel}
                            </span>
                          </div>
                          {wp.rarityFa ? (
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-black shrink-0 ${
                                isLegendaryWp
                                  ? 'bg-gradient-to-l from-amber-400 to-yellow-300 text-slate-950'
                                  : 'bg-gradient-to-l from-fuchsia-500 to-purple-500 text-white'
                              }`}
                            >
                              {isLegendaryWp ? `★ ${wp.rarityFa}` : `✦ ${wp.rarityFa}`}
                            </span>
                          ) : (
                            <span className="rounded-md bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-black text-emerald-300 shrink-0">
                              قدرت متعادل
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-sky-100/85 leading-relaxed">
                          {wp.perkFa}
                        </p>
                      </div>

                      <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-sky-200/75 tabular-nums-fa">
                          سبک حمله: {wp.cooldownMultiplier < 0.88 ? 'سریع' : 'متعادل'}
                        </span>
                        {owned ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEquipWeapon(equipped ? 'none' : wp.id);
                            }}
                            className={`rounded-xl px-4 py-1.5 text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                              equipped
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-200 border border-emerald-400/40'
                            }`}
                          >
                            {equipped && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                            <span>{equipped ? 'در حال استفاده' : 'تجهیز سلاح'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={(e) => {
                              e.stopPropagation();
                              onBuyWeapon(wp.id);
                            }}
                            className="rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 px-4 py-1.5 text-xs font-black text-slate-950 transition cursor-pointer tabular-nums-fa"
                          >
                            خرید · {formatPersianNumber(wp.price)} سودو
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2.5: 8 ELEMENTAL & UPGRADED HOOKS */}
          {tab === 'hooks' && (
            <div className="flex flex-col gap-3">
              <ShopShowcaseCanvas
                item={{ kind: 'hook', id: activePreviewHook.id, accentHex: activePreviewHook.badgeColor }}
                titleFa={activePreviewHook.titleFa}
                subtitleFa={activePreviewHook.perkFa}
                badgeTextFa="قلاب ویژه"
              />

              <div className="flex items-center justify-between text-xs text-sky-200/80">
                <span>
                  روی هر قلاب کلیک کنید تا سر قلاب و زنجیر آن را به‌صورت سه‌بعدی ۳۶۰ درجه ببینید.
                </span>
                {account.equippedHook !== 'standard' && (
                  <button
                    type="button"
                    onClick={() => onEquipHook('standard')}
                    className="rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1 text-xs font-bold text-white cursor-pointer shrink-0"
                  >
                    برگشت به قلاب عادی
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {HOOK_UPGRADES.map((hk) => {
                  const owned = account.unlockedHooks.includes(hk.id);
                  const equipped = account.equippedHook === hk.id;
                  const isPreviewing = activePreviewHook.id === hk.id;
                  const canAfford = account.bankSudo >= hk.price;
                  return (
                    <div
                      key={hk.id}
                      onClick={() => setPreviewHookId(hk.id)}
                      className={`flex flex-col justify-between rounded-2xl border-2 p-4 transition cursor-pointer ${
                        equipped
                          ? 'bg-sky-500/20 border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.28)]'
                          : isPreviewing
                            ? 'bg-sky-500/15 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.25)]'
                            : owned
                              ? 'bg-slate-950/60 border-emerald-400/35'
                              : 'bg-slate-950/55 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-3.5 w-3.5 rounded-full shrink-0"
                              style={{
                                backgroundColor: hk.badgeColor,
                                boxShadow: `0 0 10px ${hk.badgeColor}`,
                              }}
                            />
                            <h3 className="text-sm sm:text-base font-black text-white">
                              {hk.titleFa}
                            </h3>
                          </div>
                          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-black text-amber-300 tabular-nums-fa">
                            دمیج ×{formatPersianNumber(Math.round(hk.damageMult * 100))}٪
                          </span>
                        </div>
                        <p className="text-xs text-sky-100/85 leading-relaxed">
                          {hk.perkFa}
                        </p>
                      </div>

                      <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-sky-200/75 tabular-nums-fa">
                          توقف حریف: {formatPersianNumber(Math.round(hk.stunSec * 10) / 10)} ثانیه
                        </span>
                        {owned ? (
                          <button
                            type="button"
                            onClick={() => onEquipHook(equipped ? 'standard' : hk.id)}
                            className={`rounded-xl px-4 py-1.5 text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                              equipped
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-200 border border-emerald-400/40'
                            }`}
                          >
                            {equipped && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                            <span>{equipped ? 'فعال است' : 'تجهیز قلاب'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onBuyHook(hk.id)}
                            className="rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 px-4 py-1.5 text-xs font-black text-slate-950 transition cursor-pointer tabular-nums-fa"
                          >
                            خرید · {formatPersianNumber(hk.price)} سودو
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: PERMANENT CHARACTER UPGRADES */}
          {tab === 'upgrades' && (
            <div className="flex flex-col gap-3">
              <p className="text-xs text-sky-200/80">
                ارتقاهای دائمی در اکانت شما ذخیره می‌شوند و قدرت تمام کاراکترهای شما را در شروع هر مسابقه بالا می‌برند.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {UPGRADE_DEFS.map((def) => {
                  const lvl = account.upgrades[def.key] ?? 0;
                  const isMax = lvl >= def.maxLevel;
                  const cost = getUpgradeCost(def, lvl);
                  const canAfford = account.bankSudo >= cost;
                  return (
                    <div
                      key={def.key}
                      className="rounded-2xl bg-slate-950/60 border border-sky-200/15 p-4 flex flex-col gap-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-black text-white">{def.titleFa}</div>
                          <div className="text-[11px] text-sky-200/75">{def.descFa}</div>
                        </div>
                        <span className="rounded-lg bg-sky-500/20 border border-sky-400/30 px-2.5 py-1 text-xs font-black text-sky-200 tabular-nums-fa">
                          سطح {formatPersianNumber(lvl)}/{formatPersianNumber(def.maxLevel)}
                        </span>
                      </div>

                      <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-l from-amber-400 to-emerald-400 transition-all"
                          style={{ width: `${(lvl / def.maxLevel) * 100}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] font-bold text-emerald-300">
                          {def.perLevelFa}
                        </span>
                        <button
                          type="button"
                          disabled={isMax || !canAfford}
                          onClick={() => onBuyUpgrade(def.key)}
                          className="rounded-xl bg-gradient-to-l from-sky-400 to-teal-400 hover:from-sky-300 hover:to-teal-300 disabled:opacity-40 px-3.5 py-1.5 text-xs font-black text-slate-950 transition cursor-pointer tabular-nums-fa"
                        >
                          {isMax ? 'حداکثر سطح' : `ارتقا · ${formatPersianNumber(cost)} سودو`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: FULLY CUSTOMIZABLE PLAYER CREATOR */}
          {tab === 'custom' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl bg-sky-950/55 border border-sky-300/30 p-3.5">
                <div>
                  <div className="text-sm font-black text-white">
                    ساخت قهرمان کاملاً شخصی‌سازی شده
                  </div>
                  <div className="text-xs text-sky-200/80">
                    رنگ، کلاه، ریش/ماسک، سلاح، قدرت اسرارآمیز و قلاب دلخواهت را زنده ببین و بساز!
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSelectCustomHero}
                  className={`rounded-xl px-4 py-2.5 text-xs sm:text-sm font-black transition cursor-pointer shrink-0 ${
                    currentHeroStyle === 'custom'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                  }`}
                >
                  {currentHeroStyle === 'custom'
                    ? 'قهرمان شخصی فعال است ✓'
                    : 'انتخاب قهرمان شخصی'}
                </button>
              </div>

              {/* Interactive 3D Live Turntable Preview of Custom Hero, Wings, Aura, Armor & Hook */}
              <HeroPreviewCanvas
                customHero={ch}
                equippedWeapon={account.equippedWeapon}
                equippedArmor={account.equippedArmor}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Name & Colors */}
                <div className="flex flex-col gap-3 rounded-2xl bg-slate-950/55 border border-white/10 p-3.5">
                  <div>
                    <label className="block text-xs font-bold text-sky-200 mb-1">
                      نام قهرمان شخصی
                    </label>
                    <input
                      type="text"
                      maxLength={18}
                      value={ch.name}
                      onChange={(e) =>
                        onUpdateCustomHero({ ...ch, name: e.target.value })
                      }
                      className="w-full rounded-xl bg-slate-900 border border-sky-300/25 px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  <div>
                    <div className="text-xs font-bold text-sky-200 mb-1.5">رنگ پوست</div>
                    <div className="flex flex-wrap gap-2">
                      {SKIN_TONES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => onUpdateCustomHero({ ...ch, skinHex: hex })}
                          className={`h-7 w-7 rounded-full border-2 cursor-pointer transition ${
                            ch.skinHex === hex ? 'border-amber-300 scale-110' : 'border-white/25'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-sky-200 mb-1.5">رنگ اصلی لباس و زره</div>
                    <div className="flex flex-wrap gap-2">
                      {ARMOR_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => onUpdateCustomHero({ ...ch, primaryHex: hex })}
                          className={`h-7 w-7 rounded-full border-2 cursor-pointer transition ${
                            ch.primaryHex === hex ? 'border-amber-300 scale-110' : 'border-white/25'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs font-bold text-sky-200 mb-1.5">رنگ تزیینات</div>
                      <div className="flex flex-wrap gap-1.5">
                        {ACCENT_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => onUpdateCustomHero({ ...ch, accentHex: hex })}
                            className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                              ch.accentHex === hex ? 'border-white scale-110' : 'border-white/20'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-sky-200 mb-1.5">رنگ شال و شنل</div>
                      <div className="flex flex-wrap gap-1.5">
                        {ARMOR_COLORS.slice(0, 7).map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => onUpdateCustomHero({ ...ch, capeHex: hex })}
                            className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                              ch.capeHex === hex ? 'border-white scale-110' : 'border-white/20'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Headgear, Face, Weapon & Magic Special */}
                <div className="flex flex-col gap-3 rounded-2xl bg-slate-950/55 border border-white/10 p-3.5">
                  <div>
                    <div className="text-xs font-bold text-sky-200 mb-1.5">کلاه و سربند</div>
                    <div className="flex flex-wrap gap-1.5">
                      {HEADGEAR_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateCustomHero({ ...ch, headgear: opt.id })}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer transition ${
                            ch.headgear === opt.id
                              ? 'bg-sky-400 text-slate-950 border-sky-200'
                              : 'bg-slate-900/80 text-sky-100 border-white/10 hover:border-sky-300/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-sky-200 mb-1.5">صورت و اکسسوری</div>
                    <div className="flex flex-wrap gap-1.5">
                      {FACIAL_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateCustomHero({ ...ch, facialHair: opt.id })}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer transition ${
                            ch.facialHair === opt.id
                              ? 'bg-amber-400 text-slate-950 border-amber-200'
                              : 'bg-slate-900/80 text-sky-100 border-white/10 hover:border-sky-300/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-sky-200 mb-1.5">سلاح پایه</div>
                    <div className="flex flex-wrap gap-1.5">
                      {WEAPON_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateCustomHero({ ...ch, weapon: opt.id })}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer transition ${
                            ch.weapon === opt.id
                              ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                              : 'bg-slate-900/80 text-sky-100 border-white/10 hover:border-sky-300/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-sky-200 mb-1.5">قدرت جادوی ویژه (E)</div>
                    <div className="flex flex-wrap gap-1.5">
                      {HERO_PRESETS.filter(
                        (h) => h.style !== 'custom' && !isHeroPaidLocked(h.style, account.unlockedHeroes)
                      ).map((h) => {
                        const styleKey = h.style as Exclude<HeroStyle, 'custom'>;
                        return (
                          <button
                            key={h.style}
                            type="button"
                            onClick={() =>
                              onUpdateCustomHero({ ...ch, specialStyle: styleKey })
                            }
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer transition ${
                              ch.specialStyle === styleKey
                                ? 'bg-purple-400 text-slate-950 border-purple-200'
                                : 'bg-slate-900/80 text-sky-100 border-white/10 hover:border-sky-300/40'
                            }`}
                          >
                            {h.specialNameFa}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-amber-300 mb-1.5">
                      قدرت اسرارآمیز اختصاصی (R)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {MYSTIC_POWERS.map((mp) => (
                        <button
                          key={mp.id}
                          type="button"
                          onClick={() => onUpdateCustomHero({ ...ch, mysticPower: mp.id })}
                          title={mp.descFa}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer transition ${
                            ch.mysticPower === mp.id
                              ? 'bg-amber-400 text-slate-950 border-amber-200'
                              : 'bg-slate-900/80 text-sky-100 border-white/10 hover:border-amber-300/40'
                          }`}
                        >
                          {mp.titleFa}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-cyan-300 mb-1.5">
                      نوع قلاب اختصاصی (Q)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateCustomHero({ ...ch, hookUpgrade: 'standard' })}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer transition ${
                          ch.hookUpgrade === 'standard'
                            ? 'bg-sky-300 text-slate-950 border-sky-100'
                            : 'bg-slate-900/80 text-sky-100 border-white/10 hover:border-sky-300/40'
                        }`}
                      >
                        قلاب عادی
                      </button>
                      {HOOK_UPGRADES.map((hk) => (
                        <button
                          key={hk.id}
                          type="button"
                          onClick={() => onUpdateCustomHero({ ...ch, hookUpgrade: hk.id })}
                          title={hk.perkFa}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer transition ${
                            ch.hookUpgrade === hk.id
                              ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                              : 'bg-slate-900/80 text-sky-100 border-white/10 hover:border-cyan-300/40'
                          }`}
                        >
                          {hk.titleFa}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
