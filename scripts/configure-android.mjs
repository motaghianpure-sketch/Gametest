import fs from 'node:fs';
import path from 'node:path';

const runNum = parseInt(process.env.GITHUB_RUN_NUMBER || '1', 10);

// 1. Ensure universal SDK versions (Android 5.1 through Android 16 compatibility)
const varsPath = path.resolve('android/variables.gradle');
if (fs.existsSync(varsPath)) {
  let vars = fs.readFileSync(varsPath, 'utf8');
  vars = vars.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 22');
  vars = vars.replace(/compileSdkVersion\s*=\s*\d+/, 'compileSdkVersion = 34');
  vars = vars.replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 34');
  fs.writeFileSync(varsPath, vars, 'utf8');
  console.log('[configure-android] Updated android/variables.gradle (minSdk=22, compileSdk=34, targetSdk=34)');
}

// 2. Patch android/app/build.gradle cleanly for universal APK parsing & Java 17 compatibility
const gradlePath = path.resolve('android/app/build.gradle');
let gradle = fs.readFileSync(gradlePath, 'utf8');
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${runNum}`);
gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "1.0.${runNum}"`);

const extraAndroidBlocks = [
  '    compileOptions {',
  '        sourceCompatibility JavaVersion.VERSION_17',
  '        targetCompatibility JavaVersion.VERSION_17',
  '    }',
  '    packaging {',
  '        jniLibs {',
  '            useLegacyPackaging = true',
  '        }',
  '    }',
].join('\n');

const buildTypesReleaseRe = /buildTypes\s*\{\s*release\s*\{/;
if (!buildTypesReleaseRe.test(gradle)) {
  throw new Error('Could not find "buildTypes { release {" in android/app/build.gradle');
}

gradle = gradle.replace(
  buildTypesReleaseRe,
  `${extraAndroidBlocks}\n    buildTypes {\n        release {`
);
fs.writeFileSync(gradlePath, gradle, 'utf8');
console.log('[configure-android] Updated android/app/build.gradle');

// 3. Patch AndroidManifest.xml safely without duplicate attributes
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
const appOpenMatch = manifest.match(/<application\b[^>]*>/);
if (appOpenMatch) {
  let tag = appOpenMatch[0];
  if (!tag.includes('usesCleartextTraffic')) {
    tag = tag.replace('<application', '<application android:usesCleartextTraffic="true"');
  }
  if (!tag.includes('hardwareAccelerated')) {
    tag = tag.replace('<application', '<application android:hardwareAccelerated="true"');
  }
  manifest = manifest.replace(appOpenMatch[0], tag);
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('[configure-android] Patched AndroidManifest.xml');
}

// 4. Copy compact 192x192 PNG launcher icons ONLY into density mipmap-* folders (never mipmap-anydpi-v26)
const srcIcon = fs.existsSync(path.resolve('public/pwa-192x192.png'))
  ? path.resolve('public/pwa-192x192.png')
  : path.resolve('public/pwa-512x512.png');
const resDir = path.resolve('android/app/src/main/res');

if (fs.existsSync(srcIcon) && fs.existsSync(resDir)) {
  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  if (fs.existsSync(anydpiDir)) {
    for (const f of fs.readdirSync(anydpiDir)) {
      if (f.startsWith('ic_launcher') && f.endsWith('.png')) {
        fs.unlinkSync(path.join(anydpiDir, f));
      }
    }
  }

  for (const entry of fs.readdirSync(resDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith('mipmap-') || entry.name.includes('anydpi')) {
      continue;
    }
    const targetDir = path.join(resDir, entry.name);
    for (const webp of ['ic_launcher.webp', 'ic_launcher_round.webp', 'ic_launcher_foreground.webp']) {
      const wp = path.join(targetDir, webp);
      if (fs.existsSync(wp)) fs.unlinkSync(wp);
    }
    fs.copyFileSync(srcIcon, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(srcIcon, path.join(targetDir, 'ic_launcher_round.png'));
    fs.copyFileSync(srcIcon, path.join(targetDir, 'ic_launcher_foreground.png'));
  }

  const bgXml = path.join(resDir, 'values', 'ic_launcher_background.xml');
  if (fs.existsSync(bgXml)) {
    const bgContent = fs.readFileSync(bgXml, 'utf8').replace(/#[0-9a-fA-F]{6,8}/g, '#1A0A06');
    fs.writeFileSync(bgXml, bgContent, 'utf8');
  }
  console.log(`[configure-android] Installed launcher icons from ${path.basename(srcIcon)}`);
}
