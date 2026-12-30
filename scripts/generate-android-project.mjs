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
        versionName "2.3.${runNum}"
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

// 3. Standard AndroidManifest.xml with adaptive + round icon and modern Material fullscreen theme
writeFile(
  'app/src/main/AndroidManifest.xml',
  `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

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
            android:launchMode="singleTask">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

    </application>

</manifest>
`
);

// 4. Standard Android resources (strings, colors, theme style, adaptive launcher icons)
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

// 5. Pure native Android WebView Activity serving dist/ from https://localhost (Android 5–16)
writeFile(
  'app/src/main/java/com/choganjahanami/arena/MainActivity.java',
  `package com.choganjahanami.arena;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity {

    private static final String APP_HOST = "localhost";
    private static final String START_URL = "https://localhost/index.html";
    private WebView webView;
    private long lastBackPressMs = 0L;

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

        setContentView(webView);
        enterImmersiveMode();
        webView.loadUrl(START_URL);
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
        }
        enterImmersiveMode();
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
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
