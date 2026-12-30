import fs from 'node:fs';
import path from 'node:path';

const runNum = parseInt(process.env.GITHUB_RUN_NUMBER || '1', 10);

// 1. Set universal minSdkVersion=22 & targetSdkVersion=34 for Android 5.1–16 compatibility
const varsPath = path.resolve('android/variables.gradle');
if (fs.existsSync(varsPath)) {
  let vars = fs.readFileSync(varsPath, 'utf8');
  vars = vars.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 22');
  vars = vars.replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 34');
  fs.writeFileSync(varsPath, vars, 'utf8');
  console.log('[configure-android] Updated android/variables.gradle (minSdk=22, targetSdk=34)');
}

// 2. Configure native Gradle signingConfigs.release & legacy jniLibs packaging
const gradlePath = path.resolve('android/app/build.gradle');
let gradle = fs.readFileSync(gradlePath, 'utf8');
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${runNum}`);
gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "1.0.${runNum}"`);

const signingAndPackagingBlock = [
  '    signingConfigs {',
  '        release {',
  '            storeFile file("release.keystore")',
  '            storePassword "123456"',
  '            keyAlias "chogan"',
  '            keyPassword "123456"',
  '            enableV1Signing true',
  '            enableV2Signing true',
  '            enableV3Signing true',
  '            enableV4Signing false',
  '        }',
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
  `${signingAndPackagingBlock}\n    buildTypes {\n        release {\n            signingConfig signingConfigs.release\n            debuggable false`
);
fs.writeFileSync(gradlePath, gradle, 'utf8');
console.log('[configure-android] Configured signingConfigs.release in android/app/build.gradle');

// 3. Patch AndroidManifest.xml cleanly without duplicate attributes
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
  if (!tag.includes('extractNativeLibs')) {
    tag = tag.replace('<application', '<application android:extractNativeLibs="true"');
  }
  manifest = manifest.replace(appOpenMatch[0], tag);
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('[configure-android] Patched AndroidManifest.xml');
}

// 4. Copy launcher PNG icons ONLY into density mipmap-* folders (skip mipmap-anydpi-v26)
const srcIcon = path.resolve('public/pwa-512x512.png');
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
  console.log('[configure-android] Installed launcher PNG icons safely across density mipmap folders');
}
