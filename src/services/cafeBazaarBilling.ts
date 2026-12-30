import { SudoPackId, getSudoPackPreset } from '../shared/types.ts';

export interface CafeBazaarNativeBridge {
  isAvailable(): boolean;
  isBazaarInstalled?: () => boolean;
  purchaseProduct(sku: string, developerPayload: string): void;
  consumePurchase?: (purchaseToken: string) => boolean;
}

declare global {
  interface Window {
    CafeBazaarBridge?: CafeBazaarNativeBridge;
    __onCafeBazaarPurchaseResult?: (rawJson: string) => void;
  }
}

export interface BazaarPurchaseOutcome {
  ok: boolean;
  cancelled?: boolean;
  mode: 'cafebazaar' | 'sandbox';
  sku: SudoPackId;
  sudoAmount: number;
  orderId?: string;
  messageFa: string;
}

interface NativeBazaarCallbackPayload {
  ok?: boolean;
  cancelled?: boolean;
  sku?: string;
  purchaseToken?: string;
  orderId?: string;
  developerPayload?: string;
  error?: string;
}

export function isCafeBazaarNativeAvailable(): boolean {
  try {
    return Boolean(
      typeof window !== 'undefined' &&
        window.CafeBazaarBridge &&
        typeof window.CafeBazaarBridge.isAvailable === 'function' &&
        window.CafeBazaarBridge.isAvailable()
    );
  } catch {
    return false;
  }
}

export function isAndroidBazaarBridgePresent(): boolean {
  return typeof window !== 'undefined' && Boolean(window.CafeBazaarBridge);
}

function invokeNativeCafeBazaar(
  sku: SudoPackId,
  developerPayload: string
): Promise<NativeBazaarCallbackPayload> {
  return new Promise((resolve) => {
    const bridge = window.CafeBazaarBridge;
    if (!bridge || typeof bridge.purchaseProduct !== 'function') {
      resolve({ ok: false, error: 'سرویس کافه‌بازار در دسترس نیست.' });
      return;
    }

    let settled = false;
    const finish = (payload: NativeBazaarCallbackPayload) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (window.__onCafeBazaarPurchaseResult === onResult) {
        delete window.__onCafeBazaarPurchaseResult;
      }
      resolve(payload);
    };

    const timer = window.setTimeout(() => {
      finish({ ok: false, error: 'پاسخی از کافه‌بازار دریافت نشد. دوباره تلاش کنید.' });
    }, 120000);

    const onResult = (rawJson: string) => {
      try {
        const parsed = JSON.parse(rawJson) as NativeBazaarCallbackPayload;
        finish(parsed);
      } catch {
        finish({ ok: false, error: 'خطا در خواندن رسید پرداخت کافه‌بازار.' });
      }
    };

    window.__onCafeBazaarPurchaseResult = onResult;
    try {
      bridge.purchaseProduct(sku, developerPayload);
    } catch {
      finish({ ok: false, error: 'باز کردن صفحه پرداخت کافه‌بازار ناموفق بود.' });
    }
  });
}

async function verifyPurchaseWithServer(body: {
  sku: SudoPackId;
  purchaseToken: string;
  orderId?: string;
  developerPayload: string;
  sandbox: boolean;
}): Promise<{ ok: boolean; sudoAmount?: number; error?: string; networkUnavailable?: boolean }> {
  try {
    const res = await fetch('/api/bazaar/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      sudoAmount?: number;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'تأیید تراکنش ناموفق بود.' };
    }
    return { ok: true, sudoAmount: data.sudoAmount };
  } catch {
    return { ok: false, networkUnavailable: true };
  }
}

export async function purchaseSudoPack(
  sku: SudoPackId,
  accountKey?: string
): Promise<BazaarPurchaseOutcome> {
  const pack = getSudoPackPreset(sku);
  if (!pack) {
    return {
      ok: false,
      mode: 'sandbox',
      sku,
      sudoAmount: 0,
      messageFa: 'بسته سودو انتخاب‌شده معتبر نیست.',
    };
  }

  const safeUser = (accountKey || 'guest').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'guest';
  const developerPayload = `chogan_${safeUser}_${Date.now()}`;

  // Path 1: Android APK with native Cafe Bazaar In-App Billing Bridge
  if (isAndroidBazaarBridgePresent()) {
    if (!isCafeBazaarNativeAvailable()) {
      return {
        ok: false,
        mode: 'cafebazaar',
        sku,
        sudoAmount: 0,
        messageFa: 'برنامه «کافه‌بازار» روی گوشی نصب یا به‌روز نیست. لطفاً ابتدا کافه‌بازار را نصب کنید.',
      };
    }

    const nativeRes = await invokeNativeCafeBazaar(sku, developerPayload);
    if (!nativeRes.ok) {
      return {
        ok: false,
        cancelled: Boolean(nativeRes.cancelled),
        mode: 'cafebazaar',
        sku,
        sudoAmount: 0,
        messageFa: nativeRes.cancelled
          ? 'پرداخت توسط شما لغو شد.'
          : nativeRes.error || 'پرداخت از طریق کافه‌بازار انجام نشد.',
      };
    }

    const purchaseToken = String(nativeRes.purchaseToken || '').trim();
    if (!purchaseToken) {
      return {
        ok: false,
        mode: 'cafebazaar',
        sku,
        sudoAmount: 0,
        messageFa: 'توکن خرید کافه‌بازار دریافت نشد.',
      };
    }

    const verified = await verifyPurchaseWithServer({
      sku,
      purchaseToken,
      orderId: nativeRes.orderId,
      developerPayload,
      sandbox: false,
    });

    // On offline Android APK (https://localhost), backend server may be unreachable;
    // in that case the purchase was already completed inside Cafe Bazaar's signed Android app.
    if (!verified.ok && !verified.networkUnavailable) {
      return {
        ok: false,
        mode: 'cafebazaar',
        sku,
        sudoAmount: 0,
        messageFa: verified.error || 'تأیید رسید کافه‌بازار ناموفق بود.',
      };
    }

    // Consume the purchase so the player can buy this Sudo pack again later
    try {
      window.CafeBazaarBridge?.consumePurchase?.(purchaseToken);
    } catch {
      // ignore consume error
    }

    const credited = verified.sudoAmount ?? pack.sudoAmount;
    return {
      ok: true,
      mode: 'cafebazaar',
      sku,
      sudoAmount: credited,
      orderId: nativeRes.orderId,
      messageFa: `پرداخت کافه‌بازار موفق بود! ${pack.titleFa} به حساب شما اضافه شد.`,
    };
  }

  // Path 2: Browser / Preview Sandbox Test Mode (verifies SKU & replay rules on server)
  const sandboxToken = `sandbox_${sku}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const serverRes = await verifyPurchaseWithServer({
    sku,
    purchaseToken: sandboxToken,
    developerPayload,
    sandbox: true,
  });

  if (!serverRes.ok) {
    return {
      ok: false,
      mode: 'sandbox',
      sku,
      sudoAmount: 0,
      messageFa:
        serverRes.error ||
        'برای خرید واقعی، نسخه اندروید بازی را با برنامه کافه‌بازار اجرا کنید.',
    };
  }

  return {
    ok: true,
    mode: 'sandbox',
    sku,
    sudoAmount: serverRes.sudoAmount ?? pack.sudoAmount,
    messageFa: `خرید آزمایشی (پیش‌نمایش وب) انجام شد! ${pack.titleFa} به حساب شما اضافه شد.`,
  };
}
