package com.choganjahanami.arena;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity {

    private static final String APP_HOST = "localhost";
    private static final String START_URL = "https://localhost/index.html";
    private static final String BAZAAR_PACKAGE = "com.farsitel.bazaar";
    private static final String BAZAAR_ACTION = "ir.cafebazaar.pardakht.InAppBillingService.BIND";
    private static final int REQUEST_CODE_BAZAAR = 4109;

    private WebView webView;
    private long lastBackPressMs = 0L;
    private volatile BazaarBillingHelper bazaarBilling;
    private boolean bazaarServiceBound = false;
    private String pendingBazaarSku = "";

    private final ServiceConnection bazaarConnection = new ServiceConnection() {
        @Override
        public void onServiceConnected(ComponentName name, IBinder service) {
            bazaarBilling = new BazaarBillingHelper(service);
        }

        @Override
        public void onServiceDisconnected(ComponentName name) {
            bazaarBilling = null;
        }
    };

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#071321"));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        final AssetManager assets = getAssets();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null || !APP_HOST.equalsIgnoreCase(uri.getHost())) {
                    return null;
                }
                return serveLocalAsset(assets, uri.getPath());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return false;
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> request.grant(request.getResources()));
            }
        });

        webView.addJavascriptInterface(new CafeBazaarJsBridge(), "CafeBazaarBridge");
        bindCafeBazaarService();

        setContentView(webView);
        enterImmersiveMode();
        webView.loadUrl(START_URL);
    }

    private void bindCafeBazaarService() {
        try {
            Intent serviceIntent = new Intent(BAZAAR_ACTION);
            serviceIntent.setPackage(BAZAAR_PACKAGE);
            bazaarServiceBound = bindService(serviceIntent, bazaarConnection, Context.BIND_AUTO_CREATE);
        } catch (Exception ignored) {
            bazaarServiceBound = false;
        }
    }

    private boolean isPackageInstalled(String pkg) {
        try {
            getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    private void dispatchBazaarResult(final JSONObject payload) {
        runOnUiThread(() -> {
            if (webView == null) return;
            String quoted = JSONObject.quote(payload.toString());
            webView.evaluateJavascript(
                    "window.__onCafeBazaarPurchaseResult && window.__onCafeBazaarPurchaseResult(" + quoted + ");",
                    null
            );
        });
    }

    private final class CafeBazaarJsBridge {
        @JavascriptInterface
        public boolean isBazaarInstalled() {
            return isPackageInstalled(BAZAAR_PACKAGE);
        }

        @JavascriptInterface
        public boolean isAvailable() {
            if (bazaarBilling == null) return false;
            try {
                return bazaarBilling.isBillingSupported(3, getPackageName(), "inapp") == 0;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void purchaseProduct(final String sku, final String developerPayload) {
            runOnUiThread(() -> {
                JSONObject err = new JSONObject();
                try {
                    if (bazaarBilling == null) {
                        err.put("ok", false);
                        err.put("error", "سرویس پرداخت کافه‌بازار متصل نیست. ابتدا کافه‌بازار را نصب یا باز کنید.");
                        dispatchBazaarResult(err);
                        return;
                    }
                    String cleanSku = sku == null ? "" : sku.trim();
                    String cleanPayload = developerPayload == null ? "" : developerPayload.trim();
                    if (!cleanSku.matches("^[a-zA-Z0-9_.-]{3,64}$")) {
                        err.put("ok", false);
                        err.put("error", "شناسه محصول نامعتبر است.");
                        dispatchBazaarResult(err);
                        return;
                    }
                    Bundle buyIntentBundle = bazaarBilling.getBuyIntent(
                            3,
                            getPackageName(),
                            cleanSku,
                            "inapp",
                            cleanPayload
                    );
                    if (buyIntentBundle == null) {
                        err.put("ok", false);
                        err.put("error", "پاسخی از کافه‌بازار دریافت نشد.");
                        dispatchBazaarResult(err);
                        return;
                    }
                    int response = buyIntentBundle.getInt("RESPONSE_CODE", -1);
                    if (response != 0) {
                        err.put("ok", false);
                        err.put("error", "کافه‌بازار آماده خرید نیست (کد " + response + ").");
                        dispatchBazaarResult(err);
                        return;
                    }
                    PendingIntent pendingIntent = buyIntentBundle.getParcelable("BUY_INTENT");
                    if (pendingIntent == null) {
                        err.put("ok", false);
                        err.put("error", "صفحه پرداخت کافه‌بازار قابل باز شدن نیست.");
                        dispatchBazaarResult(err);
                        return;
                    }
                    pendingBazaarSku = cleanSku;
                    startIntentSenderForResult(
                            pendingIntent.getIntentSender(),
                            REQUEST_CODE_BAZAAR,
                            new Intent(),
                            0,
                            0,
                            0
                    );
                } catch (Exception e) {
                    try {
                        err.put("ok", false);
                        err.put("error", "خطا در اجرای پرداخت کافه‌بازار.");
                    } catch (Exception ignored) {
                    }
                    dispatchBazaarResult(err);
                }
            });
        }

        @JavascriptInterface
        public boolean consumePurchase(final String purchaseToken) {
            if (bazaarBilling == null || purchaseToken == null || purchaseToken.trim().isEmpty()) {
                return false;
            }
            try {
                return bazaarBilling.consumePurchase(3, getPackageName(), purchaseToken.trim()) == 0;
            } catch (Exception e) {
                return false;
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQUEST_CODE_BAZAAR) {
            JSONObject out = new JSONObject();
            try {
                if (resultCode == Activity.RESULT_OK && data != null) {
                    int responseCode = data.getIntExtra("RESPONSE_CODE", 0);
                    String purchaseData = data.getStringExtra("INAPP_PURCHASE_DATA");
                    if (responseCode == 0 && purchaseData != null) {
                        JSONObject pJson = new JSONObject(purchaseData);
                        out.put("ok", true);
                        out.put("sku", pJson.optString("productId", pendingBazaarSku));
                        out.put("purchaseToken", pJson.optString("purchaseToken", ""));
                        out.put("orderId", pJson.optString("orderId", ""));
                        out.put("developerPayload", pJson.optString("developerPayload", ""));
                    } else {
                        out.put("ok", false);
                        out.put("cancelled", responseCode == 1);
                        out.put("error", responseCode == 1 ? "پرداخت لغو شد." : "خطای پرداخت کافه‌بازار.");
                    }
                } else {
                    out.put("ok", false);
                    out.put("cancelled", true);
                    out.put("error", "پرداخت توسط کاربر لغو شد.");
                }
            } catch (Exception e) {
                try {
                    out.put("ok", false);
                    out.put("error", "خطا در پردازش رسید کافه‌بازار.");
                } catch (Exception ignored) {
                }
            }
            pendingBazaarSku = "";
            dispatchBazaarResult(out);
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private WebResourceResponse serveLocalAsset(AssetManager assets, String rawPath) {
        String cleanPath = (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath))
                ? "index.html"
                : rawPath.replaceFirst("^/+", "");

        if (cleanPath.contains("..")) {
            return null;
        }

        InputStream stream = null;
        String resolvedPath = cleanPath;

        try {
            stream = assets.open("public/" + cleanPath);
        } catch (IOException e) {
            if (!cleanPath.contains(".")) {
                try {
                    resolvedPath = "index.html";
                    stream = assets.open("public/index.html");
                } catch (IOException ignored) {
                    return null;
                }
            } else {
                return null;
            }
        }

        String mimeType = guessMimeType(resolvedPath);
        String encoding = isTextMime(mimeType) ? "UTF-8" : null;
        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");
        headers.put("Cache-Control", "no-cache");
        return new WebResourceResponse(mimeType, encoding, 200, "OK", headers, stream);
    }

    private static boolean isTextMime(String mime) {
        return mime.startsWith("text/")
                || mime.equals("application/javascript")
                || mime.equals("application/json")
                || mime.equals("image/svg+xml");
    }

    private static String guessMimeType(String path) {
        String lower = path.toLowerCase(Locale.US);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".ttf")) return "font/ttf";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".wav")) return "audio/wav";
        if (lower.endsWith(".ogg")) return "audio/ogg";
        if (lower.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }

    private void enterImmersiveMode() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            //noinspection deprecation
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enterImmersiveMode();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
        }
        enterImmersiveMode();
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.pauseTimers();
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (bazaarServiceBound) {
            try {
                unbindService(bazaarConnection);
            } catch (Exception ignored) {
            }
            bazaarServiceBound = false;
            bazaarBilling = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        long now = System.currentTimeMillis();
        if (now - lastBackPressMs < 2000L) {
            super.onBackPressed();
        } else {
            lastBackPressMs = now;
            Toast.makeText(this, "برای خروج دوباره دکمه بازگشت را بزنید", Toast.LENGTH_SHORT).show();
        }
    }
}
