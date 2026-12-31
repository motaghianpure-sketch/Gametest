import fs from 'node:fs';
import path from 'node:path';

const runNum = parseInt(process.env.GITHUB_RUN_NUMBER || '1', 10);
const androidDir = path.resolve('android');
const distDir = path.resolve('dist');

if (!fs.existsSync(distDir)) {
  throw new Error('dist/ directory not found. Run "npm run build" first.');
}

// Clean rebuild of native Android project
fs.rmSync(androidDir, { recursive: true, force: true });

function writeFile(relPath, content) {
  const fullPath = path.join(androidDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
}

// 1. Gradle settings & root build files (AGP 8.7.3 + Gradle 8.9 + Java 17)
writeFile(
  'gradle.properties',
  `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=false
android.enableJetifier=false
android.nonTransitiveRClass=true
android.injected.testOnly=false
`
);

writeFile(
  'settings.gradle',
  `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "ChoganJahanami"
include(":app")
`
);

writeFile(
  'build.gradle',
  `plugins {
    id 'com.android.application' version '8.7.3' apply false
}
`
);

// 2. Standard Android Studio release app/build.gradle (Android 5.0 API 21 -> Android 16)
// Uses AGP atomic zipalign + apksig V1+V2+V3 signing with standard JKS keystore
writeFile(
  'app/build.gradle',
  `plugins {
    id 'com.android.application'
}

android {
    namespace 'com.choganjahanami.arena'
    compileSdk 34

    defaultConfig {
        applicationId 'com.choganjahanami.arena'
        minSdk 21
        targetSdk 34
        versionCode ${runNum}
        versionName "2.4.${runNum}"
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }

    signingConfigs {
        release {
            storeFile file('release.keystore')
            storeType 'JKS'
            storePassword 'chogan_release_2026'
            keyAlias 'chogan'
            keyPassword 'chogan_release_2026'
            enableV1Signing true
            enableV2Signing true
            enableV3Signing true
            enableV4Signing false
        }
    }

    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
            shrinkResources false
            debuggable false
        }
    }
}

dependencies {
}
`
);

// 3. Standard AndroidManifest.xml with sensorLandscape lock, VIBRATE haptics, adaptive icon, and Cafe Bazaar billing
writeFile(
  'app/src/main/AndroidManifest.xml',
  `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.VIBRATE" />
    <uses-permission android:name="com.farsitel.bazaar.permission.PAY_THROUGH_BAZAAR" />

    <queries>
        <package android:name="com.farsitel.bazaar" />
    </queries>

    <application
        android:allowBackup="true"
        android:hardwareAccelerated="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/AppTheme"
        android:usesCleartextTraffic="true">

        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|screenLayout|uiMode|density"
            android:exported="true"
            android:hardwareAccelerated="true"
            android:launchMode="singleTask"
            android:screenOrientation="sensorLandscape">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

    </application>

</manifest>
`
);

// 4. Standard Android resources (strings, colors, edge-to-edge fullscreen theme, adaptive launcher icons)
writeFile(
  'app/src/main/res/values/strings.xml',
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">چوگان جهنمی</string>
</resources>
`
);

writeFile(
  'app/src/main/res/values/colors.xml',
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#071321</color>
</resources>
`
);

writeFile(
  'app/src/main/res/values/styles.xml',
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="@android:style/Theme.Material.NoActionBar.Fullscreen">
        <item name="android:windowBackground">@color/ic_launcher_background</item>
        <item name="android:windowFullscreen">true</item>
        <item name="android:windowNoTitle">true</item>
        <item name="android:windowContentOverlay">@null</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>
</resources>
`
);

writeFile(
  'app/src/main/res/values-v28/styles.xml',
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="@android:style/Theme.Material.NoActionBar.Fullscreen">
        <item name="android:windowBackground">@color/ic_launcher_background</item>
        <item name="android:windowFullscreen">true</item>
        <item name="android:windowNoTitle">true</item>
        <item name="android:windowContentOverlay">@null</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
    </style>
</resources>
`
);

const adaptiveIconXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_fg" />
</adaptive-icon>
`;

writeFile('app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml', adaptiveIconXml);
writeFile('app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml', adaptiveIconXml);

// 4.5 Pure-Java Cafe Bazaar IInAppBillingService Binder Helper (zero external Gradle deps!)
writeFile(
  'app/src/main/java/com/choganjahanami/arena/BazaarBillingHelper.java',
  `package com.choganjahanami.arena;

import android.os.Bundle;
import android.os.IBinder;
import android.os.Parcel;
import android.os.RemoteException;

/**
 * Pure Android IBinder wrapper for Cafe Bazaar's standard IInAppBillingService v3 AIDL protocol.
 * Compatible with Android 5.0 (API 21) through Android 16 without external Maven repositories.
 */
public final class BazaarBillingHelper {
    private static final String DESCRIPTOR = "com.android.vending.billing.IInAppBillingService";
    private static final int TRANSACTION_isBillingSupported = IBinder.FIRST_CALL_TRANSACTION;
    private static final int TRANSACTION_getBuyIntent = IBinder.FIRST_CALL_TRANSACTION + 2;
    private static final int TRANSACTION_consumePurchase = IBinder.FIRST_CALL_TRANSACTION + 4;

    private final IBinder remote;

    public BazaarBillingHelper(IBinder remote) {
        this.remote = remote;
    }

    public int isBillingSupported(int apiVersion, String packageName, String type) throws RemoteException {
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(DESCRIPTOR);
            data.writeInt(apiVersion);
            data.writeString(packageName);
            data.writeString(type);
            remote.transact(TRANSACTION_isBillingSupported, data, reply, 0);
            reply.readException();
            return reply.readInt();
        } finally {
            reply.recycle();
            data.recycle();
        }
    }

    public Bundle getBuyIntent(int apiVersion, String packageName, String sku, String type, String developerPayload)
            throws RemoteException {
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(DESCRIPTOR);
            data.writeInt(apiVersion);
            data.writeString(packageName);
            data.writeString(sku);
            data.writeString(type);
            data.writeString(developerPayload);
            remote.transact(TRANSACTION_getBuyIntent, data, reply, 0);
            reply.readException();
            if (reply.readInt() != 0) {
                return Bundle.CREATOR.createFromParcel(reply);
            }
            return null;
        } finally {
            reply.recycle();
            data.recycle();
        }
    }

    public int consumePurchase(int apiVersion, String packageName, String purchaseToken) throws RemoteException {
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(DESCRIPTOR);
            data.writeInt(apiVersion);
            data.writeString(packageName);
            data.writeString(purchaseToken);
            remote.transact(TRANSACTION_consumePurchase, data, reply, 0);
            reply.readException();
            return reply.readInt();
        } finally {
            reply.recycle();
            data.recycle();
        }
    }
}
`
);

// 5. Pure native Android Game Activity serving dist/ from https://localhost (Android 5–16)
// Includes Native Splash Overlay, NativeAppBridge (Haptics/Immersive/Ready), Cafe Bazaar Billing, and Battery Optimization
writeFile(
  'app/src/main/java/com/choganjahanami/arena/MainActivity.java',
  `package com.choganjahanami.arena;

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
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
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
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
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

    private FrameLayout rootContainer;
    private WebView webView;
    private View splashOverlay;
    private boolean splashDismissed = false;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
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

        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(Color.parseColor("#071321"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#071321"));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);
        webView.setLongClickable(false);
        webView.setOnLongClickListener(v -> true);
        webView.setHapticFeedbackEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setNeedInitialFocus(false);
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
        webView.addJavascriptInterface(new NativeAppBridge(), "NativeApp");
        bindCafeBazaarService();

        rootContainer.addView(
                webView,
                new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                )
        );

        splashOverlay = createNativeSplashOverlay();
        rootContainer.addView(
                splashOverlay,
                new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                )
        );

        setContentView(rootContainer);
        enterImmersiveMode();
        webView.loadUrl(START_URL);

        // Failsafe: ensure splash always dismisses even on slow GPUs
        mainHandler.postDelayed(this::dismissSplashOverlay, 4500L);
    }

    private View createNativeSplashOverlay() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.parseColor("#071321"));
        box.setClickable(true);
        box.setFocusable(true);

        TextView title = new TextView(this);
        title.setText("چوگان جهنمی");
        title.setTextColor(Color.parseColor("#F8FAFC"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 30);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView sub = new TextView(this);
        sub.setText("در حال آماده‌سازی میدان نبرد...");
        sub.setTextColor(Color.parseColor("#FBBF24"));
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        sub.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        subLp.topMargin = dp(8);
        subLp.bottomMargin = dp(20);
        box.addView(sub, subLp);

        ProgressBar spinner = new ProgressBar(this);
        spinner.setIndeterminate(true);
        box.addView(spinner);

        return box;
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
        ));
    }

    private void dismissSplashOverlay() {
        runOnUiThread(() -> {
            if (splashDismissed || splashOverlay == null) return;
            splashDismissed = true;
            splashOverlay.animate()
                    .alpha(0f)
                    .setDuration(260L)
                    .withEndAction(() -> {
                        if (splashOverlay != null) {
                            splashOverlay.setVisibility(View.GONE);
                        }
                    })
                    .start();
        });
    }

    private final class NativeAppBridge {
        @JavascriptInterface
        public boolean isNativeAndroid() {
            return true;
        }

        @JavascriptInterface
        public void onGameReady() {
            dismissSplashOverlay();
        }

        @JavascriptInterface
        public void setImmersiveFullscreen() {
            runOnUiThread(MainActivity.this::enterImmersiveMode);
        }

        @JavascriptInterface
        public void hapticImpact(final int durationMs, final int amplitude) {
            try {
                Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (vibrator == null || !vibrator.hasVibrator()) return;
                long dur = Math.max(8L, Math.min(240L, durationMs));
                int amp = Math.max(1, Math.min(255, amplitude));
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(dur, amp));
                } else {
                    //noinspection deprecation
                    vibrator.vibrate(dur);
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void exitGame() {
            runOnUiThread(MainActivity.this::finish);
        }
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
        mainHandler.removeCallbacksAndMessages(null);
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
`
);

// 6. Copy built dist/ web assets into android/app/src/main/assets/public/ (excluding unused debug screenshots)
const publicAssetsDir = path.join(androidDir, 'app/src/main/assets/public');
fs.mkdirSync(publicAssetsDir, { recursive: true });
fs.cpSync(distDir, publicAssetsDir, {
  recursive: true,
  force: true,
  filter: (src) => !src.includes(`${path.sep}aistudio`) && !src.endsWith(`${path.sep}sw.js`),
});

// 7. Copy launcher icon into mipmap folders + adaptive foreground drawable
const srcIcon = fs.existsSync(path.resolve('public/pwa-192x192.png'))
  ? path.resolve('public/pwa-192x192.png')
  : path.resolve('public/pwa-512x512.png');

if (fs.existsSync(srcIcon)) {
  const fgDir = path.join(androidDir, 'app/src/main/res/drawable-nodpi');
  fs.mkdirSync(fgDir, { recursive: true });
  fs.copyFileSync(srcIcon, path.join(fgDir, 'ic_launcher_fg.png'));

  for (const density of ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi']) {
    const dir = path.join(androidDir, 'app/src/main/res', density);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(srcIcon, path.join(dir, 'ic_launcher.png'));
    fs.copyFileSync(srcIcon, path.join(dir, 'ic_launcher_round.png'));
  }
}

console.log(`[generate-android-project] Built standard Android release project (id=com.choganjahanami.arena, minSdk=21, targetSdk=34, compileSdk=34, versionCode=${runNum})`);
