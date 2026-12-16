#!/usr/bin/env python3
import base64
import os
import pathlib
import re
import shutil

STORE = (os.environ.get("FUEL_LOG_STORE", "github") or "github").strip().lower()
if STORE not in ("github", "rustore"):
    raise SystemExit("FUEL_LOG_STORE must be github or rustore")

root = pathlib.Path(__file__).resolve().parent
main = root / "app" / "src" / "main"

def load_version():
    vt = root / "version.txt"
    try:
        line = vt.read_text(encoding="utf-8").splitlines()
    except Exception:
        line = []
    text = line[0].strip() if line else ""
    import re as _re
    m = _re.match(r"(\d+)\.(\d+)\.(\d+)(?:[-+](.+))?", text)
    if not m:
        return "1.7.1", 23
    major, minor, patch = int(m.group(1)), int(m.group(2)), int(m.group(3))
    version_code = major * 10000 + minor * 100 + patch
    return text, version_code

APP_VERSION, VERSION_CODE = load_version()

dirs = [
    "app/src/main/java/ru/multitool/fuellog",
    "app/src/main/res/values",
    "app/src/main/res/drawable",
    "app/src/main/res/mipmap-anydpi-v26",
    "app/src/main/assets",
]
for d in dirs:
    (root / d).mkdir(parents=True, exist_ok=True)

STORE_PASS = os.environ.get("FUEL_LOG_STORE_PASS", "").strip()
KEY_ALIAS = os.environ.get("FUEL_LOG_KEY_ALIAS", "fuellog").strip() or "fuellog"
ks_path = root / "app" / "keystore.jks"
def load_keystore():
    env_b64 = os.environ.get("FUEL_LOG_KEYSTORE_B64", "").strip()
    if env_b64:
        ks_path.write_bytes(base64.b64decode(env_b64))
        print("keystore: FUEL_LOG_KEYSTORE_B64")
        return True
    env_path = os.environ.get("FUEL_LOG_KEYSTORE_PATH", "").strip()
    if env_path:
        src = pathlib.Path(env_path)
        if src.exists():
            ks_path.write_bytes(src.read_bytes())
            print("keystore: FUEL_LOG_KEYSTORE_PATH")
            return True
        print("keystore: FUEL_LOG_KEYSTORE_PATH not found:", env_path)
    if ks_path.exists():
        print("keystore: existing app/keystore.jks")
        return True
    return False


has_keystore = load_keystore()
in_ci = os.environ.get("CI", "").strip().lower() in ("1", "true", "yes")
if in_ci and not has_keystore:
    raise SystemExit("signing: no keystore in CI; set FUEL_LOG_KEYSTORE_B64")
if in_ci and not STORE_PASS:
    raise SystemExit("signing: FUEL_LOG_STORE_PASS is empty in CI")

signed = has_keystore and bool(STORE_PASS)
if has_keystore and not STORE_PASS:
    print("keystore: found, but FUEL_LOG_STORE_PASS is empty; APK will be unsigned")

signing_block = ""
signing_line = ""
if signed:
    signing_block = (
        "\n    signingConfigs {\n"
        "        permanent {\n"
        '            storeFile file("keystore.jks")\n'
        '            storePassword "%s"\n'
        '            keyAlias "%s"\n'
        '            keyPassword "%s"\n'
        "        }\n"
        "    }\n" % (STORE_PASS, KEY_ALIAS, STORE_PASS)
    )
    signing_line = "            signingConfig signingConfigs.permanent\n"

files = {}

files["settings.gradle"] = """pluginManagement {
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
rootProject.name = "FuelLog"
include ':app'
"""

files["build.gradle"] = """plugins {
    id 'com.android.application' version '8.5.2' apply false
}
"""

files["gradle.properties"] = """org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.nonTransitiveRClass=true
android.useAndroidX=true
"""

files["app/build.gradle"] = ("""plugins {
    id 'com.android.application'
}

android {
    namespace 'ru.multitool.fuellog'
    compileSdk 34

    defaultConfig {
        applicationId 'ru.multitool.fuellog'
        minSdk 24
        targetSdk 34
        versionCode %d
        versionName '%s'
    }
""" + signing_block + """
    buildTypes {
        debug {
""" + signing_line + """        }
        release {
            minifyEnabled false
""" + signing_line + """        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}

dependencies {
    implementation 'androidx.core:core:1.13.1'
}
""" ) % (VERSION_CODE, APP_VERSION)

files["app/src/main/AndroidManifest.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />

    <queries>
        <intent>
            <action android:name="android.speech.RecognitionService" />
        </intent>
    </queries>

    <application
        android:allowBackup="false"
        android:usesCleartextTraffic="false"
        android:hardwareAccelerated="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/AppTheme">

        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden|screenLayout|smallestScreenSize|uiMode"
            android:exported="true"
            android:launchMode="singleTask"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="fuellog" android:host="add" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="fuellog" android:host="voice" />
            </intent-filter>
        </activity>

        <receiver
            android:name=".FuelGaugeWidget"
            android:exported="true"
            android:label="@string/widget_gauge_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_gauge_info" />
        </receiver>

        <receiver
            android:name=".FuelCompactWidget"
            android:exported="true"
            android:label="@string/widget_compact_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_compact_info" />
        </receiver>

        <receiver
            android:name=".FuelDualWidget"
            android:exported="true"
            android:label="@string/widget_dual_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_dual_info" />
        </receiver>

        <receiver
            android:name=".FuelTrendWidget"
            android:exported="true"
            android:label="@string/widget_trend_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_trend_info" />
        </receiver>

        <receiver
            android:name=".NotifyReceiver"
            android:exported="false" />

        <receiver
            android:name=".NotifyBootReceiver"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="ru.multitool.fuellog.files"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>

</manifest>
"""

files["app/src/main/res/xml/file_paths.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <cache-path name="updates" path="updates/" />
    <cache-path name="camera" path="camera/" />
    <cache-path name="share" path="share/" />
</paths>
"""

files["app/src/main/res/values/strings.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Топливо</string>
    <string name="widget_gauge_label">Прибор · расход</string>
    <string name="widget_compact_label">Компакт · расход</string>
    <string name="widget_dual_label">Два топлива</string>
    <string name="widget_trend_label">Тренд · расход</string>
    <string name="widget_gauge_desc">Средний расход, бак и заправка в один тап</string>
    <string name="widget_compact_desc">Только расход и кнопка добавления</string>
    <string name="widget_dual_desc">Расход и остаток по двум видам топлива</string>
    <string name="widget_trend_desc">Расход и график последних отрезков</string>
    <string name="widget_placeholder">Добавьте заправку</string>
    <string name="widget_avg_short">Средний расход</string>
    <string name="widget_trend_short">Расход</string>
    <string name="widget_action_add">Заправка</string>
    <string name="widget_action_voice">Голос</string>
</resources>
"""

files["app/src/main/res/values/styles.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="@android:style/Theme.DeviceDefault.Light.NoActionBar">
        <item name="android:windowBackground">#E9EBE4</item>
        <item name="android:statusBarColor">#E9EBE4</item>
        <item name="android:navigationBarColor">#E9EBE4</item>
        <item name="android:windowLightStatusBar">true</item>
    </style>
</resources>
"""

files["app/src/main/res/values/colors.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="icon_background">#0F1410</color>
    <color name="widget_bg">#FCFDF9</color>
    <color name="widget_ink">#0F1410</color>
    <color name="widget_ink2">#2C352E</color>
    <color name="widget_muted">#6D776E</color>
    <color name="widget_stroke">#D6DBD0</color>
    <color name="widget_track">#ECEEE6</color>
    <color name="widget_primary">#146C4A</color>
    <color name="widget_primary_ink">#FFFFFF</color>
    <color name="widget_btn_bg">#F3F5EE</color>
    <color name="widget_btn_stroke">#C9D0C2</color>
    <color name="widget_pill_bg">#E2EFE7</color>
    <color name="widget_pill_up_bg">#F8ECDA</color>
    <color name="widget_pill_up_ink">#B4610F</color>
    <color name="widget_tank_start">#E09A26</color>
    <color name="widget_tank_end">#F6C463</color>
</resources>
"""

files["app/src/main/res/drawable/ic_launcher_foreground.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#F0A92A"
        android:pathData="M32,38h44v11h-16.5v27h-11v-27h-16.5z" />
</vector>
"""

files["app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/icon_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
"""

files["app/src/main/java/ru/multitool/fuellog/MainActivity.java"] = r"""package ru.multitool.fuellog;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.OutputStream;

public class MainActivity extends Activity {

    private static final int REQUEST_PICK_FILE = 8001;
    private static final int REQUEST_SAVE_FILE = 8002;
    private static final int REQUEST_STORAGE = 8003;
    private static final int REQUEST_CAPTURE = 8004;
    private static final int REQUEST_CAMERA_PERM = 8005;
    private static final int REQUEST_NOTIFY_PERM = 8006;
    private static final int REQUEST_SAF_SAVE = 8007;
    private static final int REQUEST_SAF_OPEN = 8008;
    private static final int SAF_MAX_BYTES = 32 * 1024 * 1024;

    private WebView web;
    private VoiceBridge voice;
    private ValueCallback<Uri[]> fileCallback;
    private Uri pendingCameraUri;
    private String pendingCaptureMime;
    private byte[] pendingBytes;
    private String pendingName;
    private byte[] pendingDownloadBytes;
    private String pendingDownloadName;
    private String pendingDownloadMime;
    private byte[] pendingSafBytes;
    private String pendingSafName;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        // Мост в Java доступен странице, поэтому file:// не должен ходить в сеть
        // и открывать окна: единственный внешний запрос идёт через FilesBridge.
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) {
                    fileCallback.onReceiveValue(null);
                }
                fileCallback = callback;
                boolean capture = params != null && params.isCaptureEnabled();
                String type = "*/*";
                if (params != null) {
                    String[] accept = params.getAcceptTypes();
                    if (accept != null && accept.length > 0 && accept[0] != null && accept[0].length() > 0) {
                        type = accept[0];
                    }
                }
                if (capture && type.startsWith("image/")) {
                    if (checkSelfPermission(android.Manifest.permission.CAMERA) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                        pendingCaptureMime = type;
                        requestPermissions(new String[]{android.Manifest.permission.CAMERA}, REQUEST_CAMERA_PERM);
                        return true;
                    }
                    launchCamera(type);
                    return true;
                }
                launchPicker(type);
                return true;
            }
        });

        voice = new VoiceBridge(this, web);
        web.addJavascriptInterface(voice, "AndroidVoice");
        web.addJavascriptInterface(new FilesBridge(this, web), "AndroidFiles");
        web.addJavascriptInterface(new ThemeBridge(this), "AndroidTheme");
        web.addJavascriptInterface(new WidgetBridge(this), "AndroidWidget");
        web.addJavascriptInterface(new NotifyBridge(this), "AndroidNotify");

        WidgetStore.capture(this, getIntent());
        NotifyStore.capture(this, getIntent());
        web.clearCache(true);
        web.loadUrl("file:///android_asset/index.html?build=" + System.currentTimeMillis());
        setContentView(web);
    }

    private void launchCamera(String type) {
        try {
            Intent intent = new Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE);
            java.io.File dir = new java.io.File(getCacheDir(), "camera");
            if (!dir.exists()) dir.mkdirs();
            java.io.File photo = new java.io.File(dir, "receipt-" + System.currentTimeMillis() + ".jpg");
            pendingCameraUri = androidx.core.content.FileProvider.getUriForFile(
                    MainActivity.this, getPackageName() + ".files", photo);
            intent.putExtra(android.provider.MediaStore.EXTRA_OUTPUT, pendingCameraUri);
            intent.setClipData(android.content.ClipData.newRawUri("", pendingCameraUri));
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(intent, REQUEST_CAPTURE);
        } catch (Exception e) {
            pendingCameraUri = null;
            launchPicker(type);
        }
    }

    private void launchPicker(String type) {
        try {
            Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(type == null || type.length() == 0 ? "*/*" : type);
            startActivityForResult(Intent.createChooser(intent, "Выберите файл"), REQUEST_PICK_FILE);
        } catch (Exception e) {
            if (fileCallback != null) {
                fileCallback.onReceiveValue(null);
                fileCallback = null;
            }
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (web != null) {
            web.evaluateJavascript("window.FL && FL.applyThemeFromSystem && FL.applyThemeFromSystem()", null);
        }
    }

    public void startSave(String name, String mime, byte[] bytes) {
        pendingBytes = bytes;
        pendingName = name;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mime == null || mime.length() == 0 ? "application/octet-stream" : mime);
        intent.putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(intent, REQUEST_SAVE_FILE);
        } catch (Exception e) {
            pendingBytes = null;
            Toast.makeText(this, "Не удалось открыть окно сохранения", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_CAPTURE) {
            Uri picked = (resultCode == RESULT_OK) ? pendingCameraUri : null;
            pendingCameraUri = null;
            if (fileCallback != null) {
                fileCallback.onReceiveValue(picked != null ? new Uri[]{ picked } : null);
                fileCallback = null;
            }
            return;
        }
        if (requestCode == REQUEST_PICK_FILE) {
            Uri picked = (resultCode == RESULT_OK && data != null && data.getData() != null) ? data.getData() : null;
            if (fileCallback != null) {
                fileCallback.onReceiveValue(picked != null ? new Uri[]{ picked } : null);
                fileCallback = null;
            }
            if (picked != null) {
                final String text = readUriText(picked);
                if (text != null && web != null) {
                    web.post(new Runnable() {
                        @Override
                        public void run() {
                            try {
                                web.evaluateJavascript("if(window.__fuLogImportText)window.__fuLogImportText(" + jsString(text) + ");", null);
                            } catch (Exception ignored) {}
                        }
                    });
                }
            }
            return;
        }
        if (requestCode == REQUEST_SAVE_FILE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                writeFile(data.getData());
            } else {
                pendingBytes = null;
            }
        }
        if (requestCode == REQUEST_SAF_SAVE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                writeSafFile(data.getData());
            } else {
                pendingSafBytes = null;
                pendingSafName = null;
                appendLog("I", "safSave: cancelled");
                notifySafExport(false, "cancel");
            }
            return;
        }
        if (requestCode == REQUEST_SAF_OPEN) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                readSafFile(data.getData());
            } else {
                appendLog("I", "safOpen: cancelled");
                notifySafImportError("cancel");
            }
            return;
        }
    }

    public void startSafSave(String name, String mime, byte[] bytes) {
        pendingSafBytes = bytes;
        pendingSafName = name;
        try {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(mime == null || mime.length() == 0 ? "application/json" : mime);
            intent.putExtra(Intent.EXTRA_TITLE, name);
            startActivityForResult(intent, REQUEST_SAF_SAVE);
        } catch (Exception e) {
            pendingSafBytes = null;
            pendingSafName = null;
            appendLog("E", "safSave: launch failed");
            notifySafExport(false, "launch");
        }
    }

    public void startSafOpen() {
        try {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*");
            startActivityForResult(intent, REQUEST_SAF_OPEN);
        } catch (Exception e) {
            appendLog("E", "safOpen: launch failed");
            notifySafImportError("launch");
        }
    }

    private void writeSafFile(Uri uri) {
        final byte[] bytes = pendingSafBytes;
        final String savedName = pendingSafName;
        pendingSafBytes = null;
        pendingSafName = null;
        if (bytes == null) {
            appendLog("E", "safSave: payload lost");
            notifySafExport(false, "lost");
            return;
        }
        try {
            OutputStream out = null;
            try {
                out = getContentResolver().openOutputStream(uri, "wt");
            } catch (Exception ignored) {
            }
            if (out == null) {
                out = getContentResolver().openOutputStream(uri);
            }
            if (out == null) {
                throw new Exception("no stream");
            }
            out.write(bytes);
            out.flush();
            out.close();
            appendLog("I", "safSave: wrote " + bytes.length + " bytes " + (savedName == null ? "" : savedName));
            notifySafExport(true, "");
        } catch (Exception e) {
            String em = e == null ? "null" : (e.getMessage() == null ? e.toString() : e.getMessage());
            appendLog("E", "safSave: write failed " + em);
            notifySafExport(false, "write");
        }
    }

    private void readSafFile(final Uri uri) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    java.io.InputStream in = getContentResolver().openInputStream(uri);
                    if (in == null) {
                        throw new Exception("no stream");
                    }
                    java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n, total = 0;
                    try {
                        while ((n = in.read(buf)) > 0) {
                            total += n;
                            if (total > SAF_MAX_BYTES) {
                                throw new Exception("too large");
                            }
                            out.write(buf, 0, n);
                        }
                    } finally {
                        in.close();
                    }
                    final String text = new String(out.toByteArray(), "UTF-8");
                    appendLog("I", "safOpen: read " + total + " bytes");
                    notifySafImportText(text);
                } catch (Exception e) {
                    String em = e == null ? "null" : (e.getMessage() == null ? e.toString() : e.getMessage());
                    appendLog("E", "safOpen: read failed " + em);
                    notifySafImportError("read");
                }
            }
        }).start();
    }

    private void notifySafExport(final boolean ok, final String code) {
        if (web == null) return;
        web.post(new Runnable() {
            @Override
            public void run() {
                try {
                    web.evaluateJavascript("window.__flSafExportDone && window.__flSafExportDone("
                            + (ok ? "true" : "false") + "," + jsString(code == null ? "" : code) + ")", null);
                } catch (Exception ignored) {}
            }
        });
    }

    private void notifySafImportText(final String text) {
        if (web == null) return;
        web.post(new Runnable() {
            @Override
            public void run() {
                try {
                    web.evaluateJavascript("window.__flSafImportText && window.__flSafImportText("
                            + jsString(text) + ")", null);
                } catch (Exception ignored) {}
            }
        });
    }

    private void notifySafImportError(final String code) {
        if (web == null) return;
        web.post(new Runnable() {
            @Override
            public void run() {
                try {
                    web.evaluateJavascript("window.__flSafImportError && window.__flSafImportError("
                            + jsString(code == null ? "" : code) + ")", null);
                } catch (Exception ignored) {}
            }
        });
    }

    private void writeFile(Uri uri) {
        try {
            OutputStream out = getContentResolver().openOutputStream(uri);
            if (out == null) {
                throw new Exception("no stream");
            }
            out.write(pendingBytes);
            out.flush();
            out.close();
            Toast.makeText(this, "Сохранено: " + pendingName, Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Toast.makeText(this, "Не удалось сохранить файл", Toast.LENGTH_LONG).show();
        } finally {
            pendingBytes = null;
        }
    }

    private String readUriText(Uri uri) {
        try {
            java.io.InputStream in = getContentResolver().openInputStream(uri);
            if (in == null) return null;
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
            return new String(out.toByteArray(), "UTF-8");
        } catch (Exception e) {
            return null;
        }
    }

    private static String jsString(String s) {
        StringBuilder b = new StringBuilder();
        b.append('\'');
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '\\') b.append("\\\\");
            else if (ch == '\'') b.append("\\'");
            else if (ch == '\n') b.append("\\n");
            else if (ch == '\r') b.append("\\r");
            else if (ch == '\t') b.append("\\t");
            else if (ch < 0x20 || ch == '\u2028' || ch == '\u2029') b.append(String.format("\\u%04x", (int) ch));
            else b.append(ch);
        }
        b.append('\'');
        return b.toString();
    }

    public void appendLog(String level, String msg) {
        try {
            java.io.File f = new java.io.File(getFilesDir(), "fuellog.log");
            if (f.exists() && f.length() > 200000L) {
                java.io.RandomAccessFile raf = new java.io.RandomAccessFile(f, "rw");
                long keep = 100000L;
                byte[] tail = new byte[(int) keep];
                raf.seek(raf.length() - keep);
                raf.readFully(tail);
                raf.setLength(0);
                raf.seek(0);
                raf.write(tail);
                raf.close();
            }
            java.io.FileWriter w = new java.io.FileWriter(f, true);
            w.write(new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss", java.util.Locale.US).format(new java.util.Date())
                    + " [" + level + "] " + msg + "\n");
            w.flush();
            w.close();
        } catch (Exception ignored) {
        }
    }

    public String readLog() {
        try {
            java.io.File f = new java.io.File(getFilesDir(), "fuellog.log");
            if (!f.exists()) return "";
            byte[] b = new byte[(int) f.length()];
            java.io.FileInputStream in = new java.io.FileInputStream(f);
            int r = in.read(b);
            in.close();
            if (r <= 0) return "";
            String s = new String(b, 0, r, "UTF-8");
            if (s.length() > 20000) s = s.substring(s.length() - 20000);
            return s;
        } catch (Exception e) {
            return "";
        }
    }

    public void clearLog() {
        try {
            java.io.File f = new java.io.File(getFilesDir(), "fuellog.log");
            if (f.exists()) f.delete();
        } catch (Exception ignored) {
        }
    }

    public boolean saveToDownloads(String name, String mime, byte[] bytes) {
        if (bytes == null) {
            return false;
        }
        if (android.os.Build.VERSION.SDK_INT >= 29) {
            return writeToDownloadsModern(name, mime, bytes);
        }
        if (checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            pendingDownloadBytes = bytes;
            pendingDownloadName = name;
            pendingDownloadMime = mime;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    requestPermissions(new String[]{android.Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQUEST_STORAGE);
                }
            });
            return false;
        }
        return writeToDownloadsLegacy(name, mime, bytes);
    }

    private boolean writeToDownloadsModern(String name, String mime, byte[] bytes) {
        try {
            String rel = android.os.Environment.DIRECTORY_DOWNLOADS + "/Топливо/";
            try {
                getContentResolver().delete(
                        android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                        android.provider.MediaStore.MediaColumns.DISPLAY_NAME + "=? AND " + android.provider.MediaStore.MediaColumns.RELATIVE_PATH + "=?",
                        new String[]{ name, rel });
            } catch (Exception ignored) {
            }
            android.content.ContentValues cv = new android.content.ContentValues();
            cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
            cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime);
            cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, rel);
            Uri uri = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) {
                return false;
            }
            OutputStream out = getContentResolver().openOutputStream(uri);
            if (out == null) {
                return false;
            }
            out.write(bytes);
            out.flush();
            out.close();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean writeToDownloadsLegacy(String name, String mime, byte[] bytes) {
        try {
            java.io.File dir = new java.io.File(android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS), "Топливо");
            if (!dir.exists()) {
                dir.mkdirs();
            }
            java.io.FileOutputStream out = new java.io.FileOutputStream(new java.io.File(dir, name));
            out.write(bytes);
            out.flush();
            out.close();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_CAMERA_PERM) {
            String mime = pendingCaptureMime == null ? "image/*" : pendingCaptureMime;
            pendingCaptureMime = null;
            if (grantResults.length > 0 && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                launchCamera(mime);
            } else {
                Toast.makeText(this, "Без доступа к камере выберите фото из файлов", Toast.LENGTH_LONG).show();
                launchPicker(mime);
            }
            return;
        }
        if (requestCode == REQUEST_STORAGE) {
            if (grantResults.length > 0 && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED && pendingDownloadBytes != null) {
                writeToDownloadsLegacy(pendingDownloadName, pendingDownloadMime, pendingDownloadBytes);
            }
            pendingDownloadBytes = null;
            pendingDownloadName = null;
            pendingDownloadMime = null;
            return;
        }
        if (requestCode == REQUEST_NOTIFY_PERM) {
            final boolean granted = grantResults.length > 0
                    && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
            if (web != null) {
                web.post(new Runnable() {
                    @Override public void run() {
                        try {
                            web.evaluateJavascript(
                                "window.__flNotifyPerm && window.__flNotifyPerm(" + granted + ")", null);
                        } catch (Exception ignored) {}
                    }
                });
            }
            return;
        }
        if (voice != null) {
            voice.onPermissionsResult(requestCode, grantResults);
        }
    }

    public void requestNotifyPermission() {
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        requestPermissions(new String[]{
                            android.Manifest.permission.POST_NOTIFICATIONS
                        }, REQUEST_NOTIFY_PERM);
                    }
                });
            }
        }
    }

    public void printHtml(final String html) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                final WebView view = new WebView(MainActivity.this);
                view.getSettings().setJavaScriptEnabled(false);
                view.setWebViewClient(new android.webkit.WebViewClient() {
                    @Override
                    public void onPageFinished(WebView v, String url) {
                        try {
                            android.print.PrintManager pm = (android.print.PrintManager) getSystemService(PRINT_SERVICE);
                            String job = "Топливо — отчёт";
                            pm.print(job, v.createPrintDocumentAdapter(job), null);
                        } catch (Exception e) {
                            Toast.makeText(MainActivity.this, "Не удалось открыть печать", Toast.LENGTH_SHORT).show();
                        }
                    }
                });
                view.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
            }
        });
    }

    // >>> updater
    // Ссылка на APK берётся из version.txt, поэтому доверяем только GitHub и https.
    private static boolean isAllowedApkUrl(String url) {
        try {
            java.net.URL u = new java.net.URL(url);
            if (!"https".equalsIgnoreCase(u.getProtocol())) {
                return false;
            }
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase();
            return host.equals("github.com") || host.equals("objects.githubusercontent.com");
        } catch (Exception e) {
            return false;
        }
    }

    public void installApk(final String url, final String name) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, "Скачиваю обновление…", Toast.LENGTH_SHORT).show();
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        java.io.File apk = null;
                        try {
                            if (!isAllowedApkUrl(url)) {
                                throw new Exception("apk host not allowed: " + url);
                            }
                            String api = buildApiUrl(url);
                            java.net.HttpURLConnection c0 = (java.net.HttpURLConnection) new java.net.URL(api).openConnection();
                            c0.setConnectTimeout(20000);
                            c0.setReadTimeout(60000);
                            c0.setInstanceFollowRedirects(true);
                            c0.setRequestProperty("User-Agent", "fuel-log-apk");
                            c0.setRequestProperty("Accept", "application/vnd.github+json");
                            int code0 = c0.getResponseCode();
                            if (code0 < 200 || code0 >= 300) {
                                c0.disconnect();
                                throw new Exception("api " + code0 + " on " + api);
                            }
                            java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                            java.io.InputStream in0 = c0.getInputStream();
                            byte[] buf0 = new byte[16384];
                            int n0;
                            while ((n0 = in0.read(buf0)) > 0) bo.write(buf0, 0, n0);
                            in0.close();
                            c0.disconnect();
                            String json = new String(bo.toByteArray(), "UTF-8");
                            String dl = pickAssetUrl(json);
                            if (dl == null || dl.length() == 0) {
                                appendLog("W", "installApk: no asset in release, direct download");
                                dl = url;
                            }
                            appendLog("I", "installApk: asset " + dl);
                            java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(dl).openConnection();
                            c.setConnectTimeout(20000);
                            c.setReadTimeout(60000);
                            c.setInstanceFollowRedirects(true);
                            c.setRequestProperty("User-Agent", "fuel-log-apk");
                            c.setRequestProperty("Accept", "application/octet-stream");
                            int code = c.getResponseCode();
                            if (code < 200 || code >= 300) {
                                c.disconnect();
                                throw new Exception("http " + code + " on " + dl);
                            }
                            java.io.File dir = new java.io.File(getCacheDir(), "updates");
                            if (!dir.exists()) dir.mkdirs();
                            apk = new java.io.File(dir, name == null || name.length() == 0 ? "app-release.apk" : name);
                            java.io.InputStream in = c.getInputStream();
                            java.io.FileOutputStream out = new java.io.FileOutputStream(apk);
                            byte[] buf = new byte[16384];
                            int n, total = 0;
                            while ((n = in.read(buf)) > 0) {
                                out.write(buf, 0, n);
                                total += n;
                            }
                            out.flush();
                            out.close();
                            in.close();
                            c.disconnect();
                            // Проверяем, что скачался именно APK (ZIP, сигнатура PK\x03\x04),
                            // а не HTML-страница ошибки или чужой файл.
                            java.io.RandomAccessFile probe = new java.io.RandomAccessFile(apk, "r");
                            byte[] magic = new byte[4];
                            int got = probe.read(magic);
                            probe.close();
                            if (got < 4 || magic[0] != 'P' || magic[1] != 'K' || magic[2] != 3 || magic[3] != 4) {
                                apk.delete();
                                throw new Exception("downloaded file is not an apk");
                            }
                            appendLog("I", "installApk: downloaded " + total + " bytes from " + dl);
                        } catch (Exception e) {
                            final String em = e == null ? "null" : (e.getMessage() == null ? e.toString() : e.getMessage());
                            appendLog("E", "installApk: " + em);
                            runOnUiThread(new Runnable() {
                                @Override
                                public void run() {
                                    Toast.makeText(MainActivity.this, "Не удалось скачать обновление", Toast.LENGTH_LONG).show();
                                }
                            });
                            return;
                        }
                        if (apk == null) {
                            appendLog("E", "installApk: no file");
                            return;
                        }
                        final java.io.File fapk = apk;
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                try {
                                    android.net.Uri uri = androidx.core.content.FileProvider.getUriForFile(
                                            MainActivity.this, getPackageName() + ".files", fapk);
                                    android.content.Intent intent = new android.content.Intent(android.content.Intent.ACTION_VIEW);
                                    intent.setDataAndType(uri, "application/vnd.android.package-archive");
                                    intent.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                    intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                                    startActivity(intent);
                                } catch (Exception e) {
                                    String em = e == null ? "null" : (e.getMessage() == null ? e.toString() : e.getMessage());
                                    appendLog("E", "installApk-open: " + em);
                                    Toast.makeText(MainActivity.this, "Не удалось запустить установщик", Toast.LENGTH_LONG).show();
                                }
                            }
                        });
                    }
                }).start();
            }
        });
    }

    private static String buildApiUrl(String url) {
        if (url == null) return null;
        int i = url.indexOf("/releases/download/");
        if (i < 0) return url;
        String head = url.substring(0, i);
        String tail = url.substring(i + "/releases/download/".length());
        String[] parts = tail.split("/", 2);
        if (parts.length != 2) return url;
        String ownerRepo = head.replace("https://github.com/", "").replace("http://github.com/", "");
        return "https://api.github.com/repos/" + ownerRepo + "/releases/tags/" + parts[0];
    }

    private static String pickAssetUrl(String json) {
        String marker = "\"browser_download_url\":";
        int idx = 0;
        while (true) {
            int find = json.indexOf(marker, idx);
            if (find < 0) return null;
            find += marker.length();
            int q1 = json.indexOf('"', find);
            if (q1 < 0) return null;
            int q2 = json.indexOf('"', q1 + 1);
            if (q2 < 0) return null;
            String u = json.substring(q1 + 1, q2);
            if (u != null && u.endsWith(".apk")) return u;
            idx = q2;
        }
    }
    // <<< updater

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        WidgetStore.capture(this, intent);
        NotifyStore.capture(this, intent);
        if (web != null) {
            web.evaluateJavascript("window.__flWidgetAction && window.__flWidgetAction();", null);
            web.evaluateJavascript("window.__flNotifyAction && window.__flNotifyAction();", null);
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (voice != null) {
            voice.destroy();
        }
        if (web != null) {
            web.removeJavascriptInterface("AndroidVoice");
            web.removeJavascriptInterface("AndroidFiles");
            web.removeJavascriptInterface("AndroidWidget");
            web.removeJavascriptInterface("AndroidNotify");
            web.destroy();
        }
        super.onDestroy();
    }
}

class ThemeBridge {
    private final Activity activity;

    public ThemeBridge(Activity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public boolean isNight() {
        int mode = activity.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/FilesBridge.java"] = r"""package ru.multitool.fuellog;

import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

public class FilesBridge {

    private final MainActivity activity;
    private final WebView web;

    public FilesBridge(MainActivity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    // Белый список хостов: fetchText выполняет запрос в обход CORS, поэтому
    // произвольный URL из JS стал бы каналом выгрузки данных.
    private static final String[] NET_HOSTS = {
            "raw.githubusercontent.com", "github.com", "api.github.com", "objects.githubusercontent.com"
    };

    private static boolean isAllowedUrl(String url) {
        try {
            java.net.URL u = new java.net.URL(url);
            if (!"https".equalsIgnoreCase(u.getProtocol())) {
                return false;
            }
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase();
            for (int i = 0; i < NET_HOSTS.length; i++) {
                if (host.equals(NET_HOSTS[i])) {
                    return true;
                }
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    // Имя файла приходит из JS и попадает в Downloads: убираем разделители пути,
    // управляющие символы и «..», иначе запись уходит за пределы папки.
    private static String safeFileName(String name, String fallback) {
        String base = name == null ? "" : name.trim();
        base = base.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
        base = base.replace("..", "_");
        while (base.startsWith(".")) {
            base = base.substring(1);
        }
        if (base.length() == 0) {
            base = fallback;
        }
        if (base.length() > 80) {
            base = base.substring(base.length() - 80);
        }
        return base;
    }

    @JavascriptInterface
    public void fetchText(final String callback, final String url) {
        if (callback == null || callback.length() == 0 || url == null || url.length() == 0) {
            return;
        }
        activity.appendLog("I", "fetchText: GET " + url);
        new Thread(new Runnable() {
            @Override
            public void run() {
                String res = null, err = null;
                try {
                    if (!isAllowedUrl(url)) {
                        throw new Exception("host not allowed");
                    }
                    java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                    c.setInstanceFollowRedirects(true);
                    c.setConnectTimeout(10000);
                    c.setReadTimeout(15000);
                    c.setRequestProperty("Accept", "text/plain, application/vnd.github.raw, application/json");
                    c.setRequestProperty("User-Agent", "fuel-log");
                    int code = c.getResponseCode();
                    java.io.InputStream in = (code >= 200 && code < 300) ? c.getInputStream() : c.getErrorStream();
                    java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                    byte[] buf = new byte[4096];
                    int n;
                    while ((in != null) && (n = in.read(buf)) > 0) out.write(buf, 0, n);
                    if (in != null) in.close();
                    if (code < 200 || code >= 300) {
                        err = "http " + code;
                        activity.appendLog("E", "fetchText: " + err + " for " + url);
                    } else {
                        res = new String(out.toByteArray(), "UTF-8");
                        activity.appendLog("I", "fetchText: ok " + res.length() + " bytes for " + url);
                    }
                } catch (Exception e) {
                    err = e.getMessage();
                    activity.appendLog("E", "fetchText: " + err + " for " + url);
                }
                final String fRes = res, fErr = err;
                activity.runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            StringBuilder js = new StringBuilder();
                            js.append("try{");
                            js.append(callback).append("(");
                            if (fRes != null) { js.append("'").append(jsEscape(fRes)).append("',"); }
                            else { js.append("null,"); }
                            if (fErr != null) { js.append("'").append(jsEscape(fErr)).append("'"); }
                            else { js.append("null"); }
                            js.append(")}catch(e){}");
                            web.evaluateJavascript(js.toString(), null);
                        } catch (Exception ignored) {}
                    }
                });
            }
        }).start();
    }

    private static String jsEscape(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '\\') sb.append("\\\\");
            else if (ch == '\'') sb.append("\\'");
            else if (ch == '\n') sb.append("\\n");
            else if (ch == '\r') sb.append("\\r");
            else if (ch == '\t') sb.append("\\t");
            else if (ch < 0x20) sb.append(String.format("\\u%04x", (int) ch));
            else sb.append(ch);
        }
        return sb.toString();
    }

    @JavascriptInterface
    public void openUrl(String url) {
        try {
            android.content.Intent intent = new android.content.Intent(
                    android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url));
            activity.startActivity(intent);
        } catch (Exception ignored) {
        }
    }

    @JavascriptInterface
    public void save(final String name, final String mime, final String base64) {
        if (base64 == null) {
            return;
        }
        byte[] bytes;
        try {
            bytes = Base64.decode(base64, Base64.DEFAULT);
        } catch (Exception e) {
            return;
        }
        final byte[] payload = bytes;
        final String safeName = safeFileName(name, "fuel-log.txt");
        final String safeMime = (mime == null || mime.length() == 0) ? "application/octet-stream" : mime;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.startSave(safeName, safeMime, payload);
            }
        });
    }

    // SAF-бэкап (2.3.4): текст JSON пишется напрямую, без base64; результат
    // возвращается в JS колбэками __flSafExportDone / __flSafImportText.
    @JavascriptInterface
    public void safSave(final String name, final String mime, final String text) {
        if (text == null) {
            return;
        }
        byte[] bytes;
        try {
            bytes = text.getBytes("UTF-8");
        } catch (Exception e) {
            return;
        }
        final byte[] payload = bytes;
        final String safeName = safeFileName(name, "FuelLog_Backup.json");
        final String safeMime = (mime == null || mime.length() == 0) ? "application/json" : mime;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.startSafSave(safeName, safeMime, payload);
            }
        });
    }

    @JavascriptInterface
    public void safOpen() {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.startSafOpen();
            }
        });
    }

    // Отправка готового файла в выбранное приложение (мессенджер, почта,
    // файловый менеджер). false — файл не записан; если системный лист не
    // открылся, сохранение предлагается сразу, а лист остаётся закрытым.
    @JavascriptInterface
    public boolean shareFile(final String name, final String mime, final String base64) {
        if (base64 == null || base64.length() == 0) {
            return false;
        }
        final String safeMime = safeShareMime(mime);
        if (safeMime == null) {
            activity.appendLog("E", "shareFile: mime rejected");
            return false;
        }
        byte[] bytes;
        try {
            bytes = Base64.decode(base64, Base64.DEFAULT);
        } catch (Exception e) {
            return false;
        }
        final byte[] payload = bytes;
        final boolean isJson = "application/json".equals(safeMime);
        final String safeName = safeFileName(name, isJson ? "fuel-log.json" : "fuel-log.png");
        final java.io.File dir = new java.io.File(activity.getCacheDir(), "share");
        if (!dir.exists() && !dir.mkdirs()) {
            activity.appendLog("E", "shareFile: cache dir failed");
            return false;
        }
        cleanupShareDir(dir, safeName);
        final java.io.File file = new java.io.File(dir, safeName);
        final java.io.File tmp = new java.io.File(dir, safeName + ".tmp");
        try {
            java.io.FileOutputStream out = new java.io.FileOutputStream(tmp);
            out.write(payload);
            out.close();
            // Атомарная замена: получатель не увидит недописанный PNG, если
            // отправку нажали повторно, пока он ещё читает файл.
            if (!tmp.renameTo(file)) {
                file.delete();
                if (!tmp.renameTo(file)) {
                    activity.appendLog("E", "shareFile: rename failed");
                    return false;
                }
            }
        } catch (Exception e) {
            tmp.delete();
            activity.appendLog("E", "shareFile: write failed");
            return false;
        }
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    android.net.Uri uri = androidx.core.content.FileProvider.getUriForFile(
                            activity, "ru.multitool.fuellog.files", file);
                    android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND);
                    send.setType(safeMime);
                    send.putExtra(android.content.Intent.EXTRA_STREAM, uri);
                    // ClipData нужен части почтовых клиентов: иначе grant не доходит.
                    send.setClipData(android.content.ClipData.newRawUri("", uri));
                    send.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    activity.startActivity(
                            android.content.Intent.createChooser(send,
                                    isJson ? "Поделиться резервной копией" : "Поделиться картинкой"));
                    activity.appendLog("I", "shareFile: sent " + payload.length + " bytes");
                } catch (Exception e) {
                    activity.appendLog("E", "shareFile: open chooser failed");
                    try {
                        activity.startSave(safeName, safeMime, payload);
                    } catch (Exception ignored) {
                    }
                    android.widget.Toast.makeText(activity,
                            isJson ? "Не удалось поделиться — сохраните файл" : "Не удалось поделиться — сохраните картинку",
                            android.widget.Toast.LENGTH_SHORT).show();
                }
            }
        });
        return true;
    }

    private static String safeShareMime(String mime) {
        String m = mime == null ? "" : mime.trim().toLowerCase();
        if (m.equals("image/png") || m.equals("image/jpeg")
                || m.equals("application/json") || m.equals("text/plain")) {
            return m;
        }
        return null;
    }

    // Кэш отправки: старые файлы (старше суток) удаляем до записи,
    // текущее имя и недописанные .tmp не трогаем.
    private static void cleanupShareDir(java.io.File dir, String keep) {
        java.io.File[] list = dir.listFiles();
        if (list == null) {
            return;
        }
        long now = System.currentTimeMillis();
        for (int i = 0; i < list.length; i++) {
            java.io.File f = list[i];
            if (!f.isFile() || f.getName().equals(keep)) continue;
            if (now - f.lastModified() > 24L * 60L * 60L * 1000L) {
                f.delete();
            }
        }
    }

    @JavascriptInterface
    public boolean saveToDownloads(final String name, final String mime, final String base64) {
        if (base64 == null) {
            return false;
        }
        byte[] bytes;
        try {
            bytes = Base64.decode(base64, Base64.DEFAULT);
        } catch (Exception e) {
            return false;
        }
        final String safeName = safeFileName(name, "fuel-log.json");
        final String safeMime = (mime == null || mime.length() == 0) ? "application/octet-stream" : mime;
        return activity.saveToDownloads(safeName, safeMime, bytes);
    }

    @JavascriptInterface
    public void shareText(final String title, final String text) {
        try {
            android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND);
            send.setType("text/plain");
            if (title != null) send.putExtra(android.content.Intent.EXTRA_TITLE, title);
            if (text != null) send.putExtra(android.content.Intent.EXTRA_TEXT, text);
            activity.startActivity(android.content.Intent.createChooser(send, title == null ? "Поделиться" : title));
        } catch (Exception ignored) {
        }
    }

    @JavascriptInterface
    public void emailText(final String to, final String subject, final String text) {
        final String addr = (to == null || to.length() == 0) ? "" : to.trim();
        final String subj = subject == null ? "" : subject;
        final String body = text == null ? "" : text;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    android.content.Intent mail = new android.content.Intent(android.content.Intent.ACTION_SEND);
                    mail.setType("message/rfc822");
                    if (addr.length() > 0) mail.putExtra(android.content.Intent.EXTRA_EMAIL, new String[]{addr});
                    mail.putExtra(android.content.Intent.EXTRA_SUBJECT, subj);
                    mail.putExtra(android.content.Intent.EXTRA_TEXT, body);
                    activity.startActivity(android.content.Intent.createChooser(mail, "Отправить на почту"));
                    activity.appendLog("I", "emailText: " + body.length() + " chars to " + addr);
                } catch (Exception e) {
                    String em = e == null ? "null" : e.toString();
                    activity.appendLog("E", "emailText: " + em);
                    try {
                        android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND);
                        send.setType("text/plain");
                        if (addr.length() > 0) send.putExtra(android.content.Intent.EXTRA_EMAIL, new String[]{addr});
                        send.putExtra(android.content.Intent.EXTRA_SUBJECT, subj);
                        send.putExtra(android.content.Intent.EXTRA_TEXT, body);
                        activity.startActivity(android.content.Intent.createChooser(send, "Отправить на почту"));
                    } catch (Exception ignored) {
                    }
                }
            }
        });
    }

    @JavascriptInterface
    public void printHtml(final String base64) {
        if (base64 == null) {
            return;
        }
        String html;
        try {
            html = new String(Base64.decode(base64, Base64.DEFAULT), "UTF-8");
        } catch (Exception e) {
            return;
        }
        activity.printHtml(html);
    }

    // >>> updater
    @JavascriptInterface
    public void downloadAndInstall(final String url, final String name) {
        if (url == null || url.length() == 0) {
            return;
        }
        activity.installApk(url, name);
    }
    // <<< updater

    @JavascriptInterface
    public void log(final String level, final String msg) {
        activity.appendLog(level == null ? "I" : level, msg == null ? "" : msg);
    }

    @JavascriptInterface
    public String getLog() {
        String t = activity.readLog();
        return t == null ? "" : t;
    }

    @JavascriptInterface
    public void clearLog() {
        activity.clearLog();
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/VoiceBridge.java"] = r"""package ru.multitool.fuellog;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import java.util.ArrayList;

public class VoiceBridge {

    private static final int REQUEST_AUDIO = 7001;

    private final Activity activity;
    private final WebView web;
    private SpeechRecognizer recognizer;
    private boolean pendingStart = false;
    private boolean active = false;
    private int errorStreak = 0;

    public VoiceBridge(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    @JavascriptInterface
    public void start() {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                active = true;
                startInternal();
            }
        });
    }

    @JavascriptInterface
    public void stop() {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                active = false;
                if (recognizer != null) {
                    try {
                        recognizer.stopListening();
                    } catch (Exception ignored) {
                    }
                }
            }
        });
    }

    private void restartLater() {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Thread.sleep(350);
                } catch (InterruptedException ignored) {
                }
                activity.runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (active) startInternal();
                    }
                });
            }
        }).start();
    }

    private void startInternal() {
        if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            pendingStart = true;
            activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQUEST_AUDIO);
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
            call("window.__voiceOnError && window.__voiceOnError('unavailable')");
            return;
        }
        if (recognizer == null) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(activity);
            recognizer.setRecognitionListener(new Listener());
        }
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ru-RU");
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        try {
            recognizer.cancel();
            recognizer.startListening(intent);
        } catch (Exception e) {
            call("window.__voiceOnError && window.__voiceOnError('start')");
        }
    }

    public void onPermissionsResult(int requestCode, int[] grantResults) {
        if (requestCode != REQUEST_AUDIO || !pendingStart) {
            return;
        }
        pendingStart = false;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            startInternal();
        } else {
            call("window.__voiceOnError && window.__voiceOnError('9')");
        }
    }

    public void destroy() {
        if (recognizer != null) {
            try {
                recognizer.destroy();
            } catch (Exception ignored) {
            }
            recognizer = null;
        }
    }

    private void call(final String code) {
        web.post(new Runnable() {
            @Override
            public void run() {
                try {
                    web.evaluateJavascript(code, null);
                } catch (Exception ignored) {
                }
            }
        });
    }

    private static String quote(String text) {
        if (text == null) {
            return "''";
        }
        String clean = text.replace("\\", "\\\\")
                .replace("'", "\\'")
                .replace("\n", " ")
                .replace("\r", " ");
        return "'" + clean + "'";
    }

    private static String pick(ArrayList<String> list) {
        if (list == null || list.isEmpty()) {
            return "";
        }
        String first = list.get(0);
        return first == null ? "" : first;
    }

    private class Listener implements RecognitionListener {

        @Override
        public void onReadyForSpeech(Bundle params) {
            call("window.__voiceOnStart && window.__voiceOnStart()");
        }

        @Override
        public void onBeginningOfSpeech() {
        }

        @Override
        public void onRmsChanged(float rmsdB) {
        }

        @Override
        public void onBufferReceived(byte[] buffer) {
        }

        @Override
        public void onEndOfSpeech() {
        }

        @Override
        public void onError(int error) {
            boolean retry = (error == SpeechRecognizer.ERROR_NO_MATCH
                    || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
                    || error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY);
            ((MainActivity) activity).appendLog("E", "voice: onError " + error);
            if (active && retry && errorStreak < 5) {
                errorStreak++;
                restartLater();
                return;
            }
            call("window.__voiceOnError && window.__voiceOnError('" + error + "')");
        }

        @Override
        public void onResults(Bundle results) {
            errorStreak = 0;
            String text = pick(results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION));
            ((MainActivity) activity).appendLog("I", "voice: onResults chars=" + text.length());
            call("window.__voiceOnResult && window.__voiceOnResult(" + quote(text) + ", true)");
            if (active) {
                restartLater();
            } else {
                call("window.__voiceOnEnd && window.__voiceOnEnd()");
            }
        }

        @Override
        public void onPartialResults(Bundle partialResults) {
            String text = pick(partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION));
            if (text.length() > 0) {
                call("window.__voiceOnResult && window.__voiceOnResult(" + quote(text) + ", false)");
            }
        }

        @Override
        public void onEvent(int eventType, Bundle params) {
        }
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/WidgetStore.java"] = r"""package ru.multitool.fuellog;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;

import org.json.JSONObject;

/* Снимок виджета и одноразовое действие с рабочего стола.
   Никаких ссылок на WebView и IndexedDB: только SharedPreferences. */
final class WidgetStore {

    private static final String PREFS = "fuel_widget";
    private static final String KEY_STATE = "state";
    private static final String KEY_ACTION = "action";

    private WidgetStore() { }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void saveState(Context c, String json) {
        if (json == null) return;
        try {
            new JSONObject(json);
        } catch (Exception e) {
            return;
        }
        prefs(c).edit().putString(KEY_STATE, json).apply();
    }

    static JSONObject loadState(Context c) {
        String s = prefs(c).getString(KEY_STATE, "");
        if (s == null || s.length() == 0) return null;
        try {
            return new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    static void setAction(Context c, String action) {
        prefs(c).edit().putString(KEY_ACTION, action == null ? "" : action).apply();
    }

    static String takeAction(Context c) {
        SharedPreferences p = prefs(c);
        String a = p.getString(KEY_ACTION, "");
        if (a != null && a.length() > 0) p.edit().remove(KEY_ACTION).apply();
        return a == null ? "" : a;
    }

    /* fuellog://add?fuel=…  и  fuellog://voice — из PendingIntent виджета. */
    static void capture(Context c, Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri u = intent.getData();
        if (!"fuellog".equals(u.getScheme())) return;
        String host = u.getHost();
        if ("voice".equals(host)) {
            setAction(c, "voice");
            return;
        }
        if ("add".equals(host)) {
            String fuel = u.getQueryParameter("fuel");
            if (fuel != null) {
                fuel = fuel.trim();
                if (fuel.length() > 20) fuel = fuel.substring(0, 20);
            }
            setAction(c, "add|" + (fuel == null ? "" : fuel));
        }
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/WidgetBridge.java"] = r"""package ru.multitool.fuellog;

import android.webkit.JavascriptInterface;

/* Мост AndroidWidget: JS отдаёт снимок и забирает действие. */
public class WidgetBridge {

    private final MainActivity activity;

    public WidgetBridge(MainActivity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public void pushState(String json) {
        try {
            WidgetStore.saveState(activity, json);
            activity.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    WidgetViews.refreshAll(activity);
                }
            });
        } catch (Exception e) {
            activity.appendLog("E", "widget: push " + e);
        }
    }

    @JavascriptInterface
    public String takeAction() {
        try {
            return WidgetStore.takeAction(activity);
        } catch (Exception e) {
            return "";
        }
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/WidgetViews.java"] = r"""package ru.multitool.fuellog;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

/* Сборка RemoteViews и картинок (спидометр, спарклайн).
   Всё, что не смогли отрисовать, деградирует в текстовые заглушки.
   Размер текста и графики подстраивается под реальную высоту ячейки,
   которую сообщает лончер: на разных прошивках 4×2 даёт от 110 до 190 dp.
   Базовые размеры при k = 1 рассчитаны ровно на minHeight (110/40/110 dp),
   поэтому на минимальной ячейке ничего не обрезается. */
final class WidgetViews {

    static final String KIND_GAUGE = "gauge";
    static final String KIND_COMPACT = "compact";
    static final String KIND_DUAL = "dual";
    static final String KIND_TREND = "trend";

    private WidgetViews() { }

    static RemoteViews build(Context c, String kind, int appWidgetId) {
        int layout = R.layout.widget_gauge;
        int defW = 250, defH = 110;
        if (KIND_COMPACT.equals(kind)) { layout = R.layout.widget_compact; defH = 40; }
        else if (KIND_DUAL.equals(kind)) { layout = R.layout.widget_dual; }
        else if (KIND_TREND.equals(kind)) { layout = R.layout.widget_trend; defW = 110; }

        int[] sz = widgetSize(c, appWidgetId, defW, defH);
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        try {
            fill(c, v, kind, appWidgetId, sz[0], sz[1]);
        } catch (Exception e) {
            android.util.Log.e("FuelWidget", "build " + kind + ": " + e);
        }
        v.setOnClickPendingIntent(R.id.w_root, open(c, appWidgetId * 10 + 9));
        return v;
    }

    static void refreshAll(Context c) {
        FuelGaugeWidget.updateAll(c);
        FuelCompactWidget.updateAll(c);
        FuelDualWidget.updateAll(c);
        FuelTrendWidget.updateAll(c);
    }

    /* Портретные размеры ячейки в dp: ширина MIN_WIDTH, высота MAX_HEIGHT
       (так их отдают лончеры); зажимаем в разумные пределы. */
    private static int[] widgetSize(Context c, int id, int defW, int defH) {
        try {
            Bundle o = AppWidgetManager.getInstance(c).getAppWidgetOptions(id);
            int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, defW);
            int h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, defH);
            if (w < defW) w = defW;
            if (h < defH) h = defH;
            if (w > 520) w = 520;
            if (h > 320) h = 320;
            return new int[]{w, h};
        } catch (Exception e) {
            return new int[]{defW, defH};
        }
    }

    private static float clampF(float v, float lo, float hi) {
        return v < lo ? lo : (v > hi ? hi : v);
    }

    private static void sp(RemoteViews v, int viewId, float size) {
        v.setTextViewTextSize(viewId, TypedValue.COMPLEX_UNIT_SP, Math.round(size * 10f) / 10f);
    }

    private static void fill(Context c, RemoteViews v, String kind, int id, int wDp, int hDp) {
        JSONObject s = WidgetStore.loadState(c);
        boolean has = s != null && s.optBoolean("hasData", false);
        JSONObject p = has ? s.optJSONObject("primary") : null;
        JSONObject sec = has ? s.optJSONObject("second") : null;

        if (KIND_GAUGE.equals(kind)) {
            float k = clampF(hDp / 110f, 1f, 1.65f);
            sp(v, R.id.w_label, 9f * k);
            sp(v, R.id.w_avg, 24f * k);
            sp(v, R.id.w_unit, 10f * k);
            sp(v, R.id.w_delta, 9.5f * k);
            sp(v, R.id.w_tank, 10f * k);
            sp(v, R.id.w_range, 10f * k);
            sp(v, R.id.w_add, 11.5f * k);
            sp(v, R.id.w_voice, 11f * k);

            v.setTextViewText(R.id.w_avg, str(p, "avgText", "—"));
            v.setTextViewText(R.id.w_unit, str(p, "unitText", ""));

            String delta = str(p, "deltaText", "");
            v.setTextViewText(R.id.w_delta, delta);
            v.setViewVisibility(R.id.w_delta, delta.length() == 0 ? View.GONE : View.VISIBLE);
            int dir = p == null ? 0 : p.optInt("deltaDir", 0);
            v.setInt(R.id.w_delta, "setBackgroundResource",
                    dir > 0 ? R.drawable.widget_pill_up : R.drawable.widget_pill);
            v.setTextColor(R.id.w_delta,
                    resColor(c, dir > 0 ? R.color.widget_pill_up_ink : R.color.widget_primary));

            String tank = str(p, "tankText", "");
            /* Без данных строка бака остаётся видимой: в ней же заглушка
               «Добавьте заправку», иначе пустой виджет ничего не объясняет. */
            boolean showTank = has ? (tank.length() > 0) : true;
            v.setViewVisibility(R.id.w_tankrow, showTank ? View.VISIBLE : View.GONE);
            v.setTextViewText(R.id.w_tank, tank);
            v.setTextViewText(R.id.w_range, tank.length() > 0
                    ? str(p, "rangeText", "")
                    : (has ? "" : c.getString(R.string.widget_placeholder)));
            v.setProgressBar(R.id.w_tankbar, 100, p == null ? 0 : clampPct(p.optInt("pct", 0)), false);

            int color = colorOf(c, p, R.color.widget_primary);
            float value = p == null ? 0f : (float) p.optDouble("gaugeValue", 0d);
            float max = p == null ? 2f : (float) p.optDouble("gaugeMax", 2d);
            int gw = Math.round(clampF(Math.min(126f * k, wDp * 0.46f), 72f, 150f));
            int gh = Math.round(clampF(Math.min(gw * 0.64f, (hDp - 42f) * 0.85f), 40f, 96f));
            v.setImageViewBitmap(R.id.w_gauge,
                    gauge(c, gw, gh, value, max, color, str(p, "label", "")));

            v.setOnClickPendingIntent(R.id.w_add, action(c, id * 10 + 1, "fuellog://add"));
            v.setOnClickPendingIntent(R.id.w_voice, action(c, id * 10 + 2, "fuellog://voice"));

        } else if (KIND_COMPACT.equals(kind)) {
            float k = clampF(hDp / 40f, 1f, 1.45f);
            sp(v, R.id.w_avg, 21f * k);
            sp(v, R.id.w_unit, 10.5f * k);
            sp(v, R.id.w_delta, 9.5f * k);
            sp(v, R.id.w_add, Math.min(24f, 20f * k));
            v.setTextViewText(R.id.w_avg, str(p, "avgText", "—"));
            v.setTextViewText(R.id.w_unit,
                    has ? str(p, "unitText", "") : c.getString(R.string.widget_placeholder));
            String delta = str(p, "deltaText", "");
            v.setTextViewText(R.id.w_delta, delta);
            v.setViewVisibility(R.id.w_delta, delta.length() == 0 ? View.GONE : View.VISIBLE);
            int mini = Math.round(clampF(26f * k, 24f, 38f));
            v.setImageViewBitmap(R.id.w_mini,
                    gauge(c, mini, mini,
                            p == null ? 0f : (float) p.optDouble("gaugeValue", 0d),
                            p == null ? 2f : (float) p.optDouble("gaugeMax", 2d),
                            colorOf(c, p, R.color.widget_primary), ""));
            v.setOnClickPendingIntent(R.id.w_add, action(c, id * 10 + 1, "fuellog://add"));

        } else if (KIND_DUAL.equals(kind)) {
            float k = clampF(hDp / 110f, 1f, 1.55f);
            sp(v, R.id.w_fuel1, 10f * k);
            sp(v, R.id.w_avg1, 20f * k);
            sp(v, R.id.w_unit1, 9.5f * k);
            sp(v, R.id.w_note1, 10f * k);
            sp(v, R.id.w_fuel2, 10f * k);
            sp(v, R.id.w_avg2, 20f * k);
            sp(v, R.id.w_unit2, 9.5f * k);
            sp(v, R.id.w_note2, 10f * k);
            sp(v, R.id.w_add1, 11.5f * k);
            sp(v, R.id.w_add2, 11.5f * k);
            String l1 = str(p, "label", "");
            v.setTextViewText(R.id.w_fuel1, l1);
            v.setTextViewText(R.id.w_avg1, str(p, "avgText", "—"));
            v.setTextViewText(R.id.w_unit1, str(p, "unitText", ""));
            v.setTextViewText(R.id.w_note1, joinNote(str(p, "tankText", ""), str(p, "rangeText", "")));
            v.setTextColor(R.id.w_fuel1, colorOf(c, p, R.color.widget_ink2));
            v.setProgressBar(R.id.w_bar1, 100, p == null ? 0 : clampPct(p.optInt("pct", 0)), false);

            if (sec == null) {
                v.setViewVisibility(R.id.w_col2, View.GONE);
                v.setViewVisibility(R.id.w_add2, View.GONE);
                v.setOnClickPendingIntent(R.id.w_add1, action(c, id * 10 + 1, "fuellog://add"));
                if (!has) v.setTextViewText(R.id.w_note1, c.getString(R.string.widget_placeholder));
            } else {
                v.setViewVisibility(R.id.w_col2, View.VISIBLE);
                v.setTextViewText(R.id.w_fuel2, str(sec, "label", ""));
                v.setTextViewText(R.id.w_avg2, str(sec, "avgText", "—"));
                v.setTextViewText(R.id.w_unit2, str(sec, "unitText", ""));
                v.setTextViewText(R.id.w_note2, joinNote(str(sec, "tankText", ""), str(sec, "rangeText", "")));
                v.setTextColor(R.id.w_fuel2, colorOf(c, sec, R.color.widget_ink2));
                v.setProgressBar(R.id.w_bar2, 100, clampPct(sec.optInt("pct", 0)), false);
                v.setViewVisibility(R.id.w_add2, View.VISIBLE);
                v.setOnClickPendingIntent(R.id.w_add1,
                        action(c, id * 10 + 1, "fuellog://add?fuel=" + Uri.encode(str(p, "label", ""))));
                v.setOnClickPendingIntent(R.id.w_add2,
                        action(c, id * 10 + 2, "fuellog://add?fuel=" + Uri.encode(str(sec, "label", ""))));
            }

        } else {
            float k = clampF(Math.min(wDp, hDp) / 110f, 1f, 1.4f);
            sp(v, R.id.w_label, 9f * k);
            sp(v, R.id.w_avg, 22f * k);
            sp(v, R.id.w_unit, 9.5f * k);
            sp(v, R.id.w_delta, 9f * k);
            sp(v, R.id.w_add, Math.min(16f, 12f * k));
            v.setTextViewText(R.id.w_avg, str(p, "avgText", "—"));
            v.setTextViewText(R.id.w_unit, str(p, "unitText", ""));
            String delta = str(p, "deltaText", "");
            v.setTextViewText(R.id.w_delta, delta);
            v.setViewVisibility(R.id.w_delta, delta.length() == 0 ? View.GONE : View.VISIBLE);
            int dir = p == null ? 0 : p.optInt("deltaDir", 0);
            v.setInt(R.id.w_delta, "setBackgroundResource",
                    dir > 0 ? R.drawable.widget_pill_up : R.drawable.widget_pill);
            v.setTextColor(R.id.w_delta,
                    resColor(c, dir > 0 ? R.color.widget_pill_up_ink : R.color.widget_primary));

            Bitmap sparkBm = null;
            JSONArray tr = s == null ? null : s.optJSONArray("trend");
            if (tr != null && tr.length() >= 2) {
                float[] vals = new float[tr.length()];
                for (int i = 0; i < tr.length(); i++) vals[i] = (float) tr.optDouble(i, 0d);
                int sw = Math.round(clampF(wDp - 20f, 50f, 150f));
                int sh = Math.round(clampF(hDp * 0.30f, 14f, 40f));
                sparkBm = spark(c, vals, colorOf(c, p, R.color.widget_primary), sw, sh);
            }
            v.setViewVisibility(R.id.w_spark, sparkBm == null ? View.GONE : View.VISIBLE);
            if (sparkBm != null) v.setImageViewBitmap(R.id.w_spark, sparkBm);
            if (!has) v.setTextViewText(R.id.w_unit, c.getString(R.string.widget_placeholder));
            v.setOnClickPendingIntent(R.id.w_add, action(c, id * 10 + 1, "fuellog://add"));
        }
    }

    private static String str(JSONObject o, String key, String def) {
        return o == null ? def : o.optString(key, def);
    }

    private static int clampPct(int v) {
        return v < 0 ? 0 : (v > 100 ? 100 : v);
    }

    private static String joinNote(String a, String b) {
        if (a == null) a = "";
        if (b == null) b = "";
        if (a.length() == 0) return b;
        if (b.length() == 0) return a;
        return a + " · " + b;
    }

    private static int resColor(Context c, int id) {
        return c.getResources().getColor(id, c.getTheme());
    }

    private static int colorOf(Context c, JSONObject o, int fallbackId) {
        int fallback = resColor(c, fallbackId);
        if (o == null) return fallback;
        String hex = o.optString("color", "");
        if (hex.length() == 0) return fallback;
        try {
            return Color.parseColor(hex);
        } catch (Exception e) {
            return fallback;
        }
    }

    private static PendingIntent action(Context c, int code, String uri) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(uri), c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, code, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent open(Context c, int code) {
        Intent i = new Intent(c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, code, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /* Спидометр: дуга 180…360°, стрелка, подпись вида топлива. */
    private static Bitmap gauge(Context c, int wDp, int hDp,
                                float value, float max, int color, String label) {
        float d = c.getResources().getDisplayMetrics().density;
        int w = Math.max(1, Math.round(wDp * d));
        int h = Math.max(1, Math.round(hDp * d));
        Bitmap bm = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bm);

        boolean tiny = wDp < 40;
        float stroke = (tiny ? 2.2f : 5.5f) * d;
        float cx = w / 2f;
        float cy = h - (tiny || label == null || label.length() == 0 ? stroke / 2f + d : 11f * d);
        float r = Math.min(cx - stroke / 2f - d, cy - stroke / 2f - d);
        if (r < stroke) r = stroke;
        RectF oval = new RectF(cx - r, cy - r, cx + r, cy + r);

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(stroke);
        p.setColor(resColor(c, R.color.widget_track));
        cv.drawArc(oval, 180f, 180f, false, p);

        float frac = max > 0f ? value / max : 0f;
        if (frac < 0f) frac = 0f;
        if (frac > 1f) frac = 1f;
        if (frac > 0f) {
            p.setColor(color);
            cv.drawArc(oval, 180f, 180f * frac, false, p);
        }

        if (!tiny) {
            double a = Math.toRadians(180d + 180d * frac);
            float rr = r * 0.78f;
            float nx = (float) (cx + rr * Math.cos(a));
            float ny = (float) (cy + rr * Math.sin(a));
            Paint n = new Paint(Paint.ANTI_ALIAS_FLAG);
            n.setStyle(Paint.Style.STROKE);
            n.setStrokeCap(Paint.Cap.ROUND);
            n.setStrokeWidth(2f * d);
            n.setColor(color);
            cv.drawLine(cx, cy, nx, ny, n);
            n.setStyle(Paint.Style.FILL);
            cv.drawCircle(cx, cy, 2.8f * d, n);
        }

        if (label != null && label.length() > 0 && !tiny) {
            Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
            t.setColor(resColor(c, R.color.widget_muted));
            t.setTextAlign(Paint.Align.CENTER);
            t.setTextSize(8f * d);
            cv.drawText(label, cx, h - 1.5f * d, t);
        }
        return bm;
    }

    /* Спарклайн: линия и лёгкая заливка под ней. */
    private static Bitmap spark(Context c, float[] vals, int color, int wDp, int hDp) {
        if (vals == null || vals.length < 2) return null;
        float d = c.getResources().getDisplayMetrics().density;
        int w = Math.max(1, Math.round(wDp * d));
        int h = Math.max(1, Math.round(hDp * d));
        Bitmap bm = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bm);

        float min = vals[0], max = vals[0];
        for (int i = 1; i < vals.length; i++) {
            if (vals[i] < min) min = vals[i];
            if (vals[i] > max) max = vals[i];
        }
        if (max - min < 0.01f) max = min + 0.01f;

        float padX = 1.5f * d;
        float padY = 3f * d;
        Path line = new Path();
        for (int i = 0; i < vals.length; i++) {
            float x = padX + (w - 2f * padX) * i / (vals.length - 1f);
            float y = h - padY - (h - 2f * padY) * ((vals[i] - min) / (max - min));
            if (i == 0) line.moveTo(x, y);
            else line.lineTo(x, y);
        }

        Path area = new Path(line);
        area.lineTo(w - padX, h);
        area.lineTo(padX, h);
        area.close();

        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setStyle(Paint.Style.FILL);
        fill.setColor(Color.argb(26, Color.red(color), Color.green(color), Color.blue(color)));
        cv.drawPath(area, fill);

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(1.8f * d);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
        p.setColor(color);
        cv.drawPath(line, p);
        return bm;
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/FuelWidgetBase.java"] = r"""package ru.multitool.fuellog;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;

abstract class FuelWidgetBase extends AppWidgetProvider {

    protected abstract String kind();

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            manager.updateAppWidget(id, WidgetViews.build(context, kind(), id));
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager,
                                          int appWidgetId, Bundle newOptions) {
        manager.updateAppWidget(appWidgetId, WidgetViews.build(context, kind(), appWidgetId));
    }

    static void updateAll(Context context, Class<? extends AppWidgetProvider> cls, String kind) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, cls));
        for (int id : ids) manager.updateAppWidget(id, WidgetViews.build(context, kind, id));
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/FuelGaugeWidget.java"] = r"""package ru.multitool.fuellog;

import android.content.Context;

public class FuelGaugeWidget extends FuelWidgetBase {

    @Override
    protected String kind() { return WidgetViews.KIND_GAUGE; }

    static void updateAll(Context c) {
        FuelWidgetBase.updateAll(c, FuelGaugeWidget.class, WidgetViews.KIND_GAUGE);
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/FuelCompactWidget.java"] = r"""package ru.multitool.fuellog;

import android.content.Context;

public class FuelCompactWidget extends FuelWidgetBase {

    @Override
    protected String kind() { return WidgetViews.KIND_COMPACT; }

    static void updateAll(Context c) {
        FuelWidgetBase.updateAll(c, FuelCompactWidget.class, WidgetViews.KIND_COMPACT);
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/FuelDualWidget.java"] = r"""package ru.multitool.fuellog;

import android.content.Context;

public class FuelDualWidget extends FuelWidgetBase {

    @Override
    protected String kind() { return WidgetViews.KIND_DUAL; }

    static void updateAll(Context c) {
        FuelWidgetBase.updateAll(c, FuelDualWidget.class, WidgetViews.KIND_DUAL);
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/FuelTrendWidget.java"] = r"""package ru.multitool.fuellog;

import android.content.Context;

public class FuelTrendWidget extends FuelWidgetBase {

    @Override
    protected String kind() { return WidgetViews.KIND_TREND; }

    static void updateAll(Context c) {
        FuelWidgetBase.updateAll(c, FuelTrendWidget.class, WidgetViews.KIND_TREND);
    }
}
"""

files["app/src/main/res/values-night/colors.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="widget_bg">#151B16</color>
    <color name="widget_ink">#EEF2EA</color>
    <color name="widget_ink2">#C9D2C7</color>
    <color name="widget_muted">#9AA79C</color>
    <color name="widget_stroke">#2C352C</color>
    <color name="widget_track">#242D25</color>
    <color name="widget_primary">#5ED694</color>
    <color name="widget_primary_ink">#0C120D</color>
    <color name="widget_btn_bg">#1E261F</color>
    <color name="widget_btn_stroke">#3A463A</color>
    <color name="widget_pill_bg">#1D2F24</color>
    <color name="widget_pill_up_bg">#332415</color>
    <color name="widget_pill_up_ink">#F0B24A</color>
    <color name="widget_tank_start">#E09A26</color>
    <color name="widget_tank_end">#F6C463</color>
</resources>
"""

files["app/src/main/res/drawable/widget_card.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="24dp" />
    <solid android:color="@color/widget_bg" />
    <stroke android:width="1dp" android:color="@color/widget_stroke" />
</shape>
"""

files["app/src/main/res/drawable/widget_btn.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="9dp" />
    <solid android:color="@color/widget_btn_bg" />
    <stroke android:width="1dp" android:color="@color/widget_btn_stroke" />
</shape>
"""

files["app/src/main/res/drawable/widget_btn_primary.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="9dp" />
    <solid android:color="@color/widget_primary" />
</shape>
"""

files["app/src/main/res/drawable/widget_btn_round.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="99dp" />
    <solid android:color="@color/widget_primary" />
</shape>
"""

files["app/src/main/res/drawable/widget_pill.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="99dp" />
    <solid android:color="@color/widget_pill_bg" />
</shape>
"""

files["app/src/main/res/drawable/widget_pill_up.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="99dp" />
    <solid android:color="@color/widget_pill_up_bg" />
</shape>
"""

files["app/src/main/res/drawable/widget_tank.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:id="@android:id/background">
        <shape android:shape="rectangle">
            <corners android:radius="99dp" />
            <solid android:color="@color/widget_track" />
        </shape>
    </item>
    <item android:id="@android:id/progress">
        <clip>
            <shape android:shape="rectangle">
                <corners android:radius="99dp" />
                <gradient
                    android:startColor="@color/widget_tank_start"
                    android:endColor="@color/widget_tank_end"
                    android:angle="0" />
            </shape>
        </clip>
    </item>
</layer-list>
"""

files["app/src/main/res/drawable/widget_tank_gas.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:id="@android:id/background">
        <shape android:shape="rectangle">
            <corners android:radius="99dp" />
            <solid android:color="@color/widget_track" />
        </shape>
    </item>
    <item android:id="@android:id/progress">
        <clip>
            <shape android:shape="rectangle">
                <corners android:radius="99dp" />
                <gradient
                    android:startColor="#3F8FC4"
                    android:endColor="#6FC0EC"
                    android:angle="0" />
            </shape>
        </clip>
    </item>
</layer-list>
"""

files["app/src/main/res/layout/widget_gauge.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/w_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:paddingLeft="10dp"
    android:paddingRight="10dp"
    android:paddingTop="6dp"
    android:paddingBottom="6dp"
    android:background="@drawable/widget_card">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <TextView
            android:id="@+id/w_label"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:maxLines="1"
            android:ellipsize="end"
            android:includeFontPadding="false"
            android:text="@string/widget_avg_short"
            android:textAllCaps="true"
            android:textColor="@color/widget_muted"
            android:textSize="9sp" />

        <TextView
            android:id="@+id/w_delta"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/widget_pill"
            android:includeFontPadding="false"
            android:maxLines="1"
            android:paddingLeft="6dp"
            android:paddingRight="6dp"
            android:paddingTop="2dp"
            android:paddingBottom="2dp"
            android:text="▼ 0,34"
            android:textColor="@color/widget_primary"
            android:textSize="9.5sp" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:layout_marginTop="2dp"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical"
            android:gravity="center_vertical">

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:orientation="horizontal"
                android:gravity="bottom">

                <TextView
                    android:id="@+id/w_avg"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:includeFontPadding="false"
                    android:fontFamily="sans-serif-medium"
                    android:maxLines="1"
                    android:text="8,4"
                    android:textColor="@color/widget_ink"
                    android:textSize="24sp" />

                <TextView
                    android:id="@+id/w_unit"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:layout_marginLeft="4dp"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:paddingBottom="3dp"
                    android:text="л/100"
                    android:textColor="@color/widget_muted"
                    android:textSize="10sp" />
            </LinearLayout>

            <LinearLayout
                android:id="@+id/w_tankrow"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="3dp"
                android:orientation="horizontal"
                android:gravity="center_vertical">

                <TextView
                    android:id="@+id/w_tank"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:text="В баке 62%"
                    android:textColor="@color/widget_muted"
                    android:textSize="10sp" />

                <ProgressBar
                    android:id="@+id/w_tankbar"
                    style="?android:attr/progressBarStyleHorizontal"
                    android:layout_width="40dp"
                    android:layout_height="4dp"
                    android:layout_marginLeft="5dp"
                    android:max="100"
                    android:progress="62"
                    android:indeterminate="false"
                    android:progressDrawable="@drawable/widget_tank" />

                <TextView
                    android:id="@+id/w_range"
                    android:layout_width="0dp"
                    android:layout_height="wrap_content"
                    android:layout_marginLeft="5dp"
                    android:layout_weight="1"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:ellipsize="end"
                    android:text="~410 км"
                    android:textColor="@color/widget_muted"
                    android:textSize="10sp" />
            </LinearLayout>
        </LinearLayout>

        <ImageView
            android:id="@+id/w_gauge"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="0.78"
            android:layout_marginLeft="5dp"
            android:scaleType="fitCenter"
            android:contentDescription="@string/widget_gauge_desc" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:orientation="horizontal">

        <TextView
            android:id="@+id/w_add"
            android:layout_width="0dp"
            android:layout_height="30dp"
            android:layout_weight="1"
            android:background="@drawable/widget_btn_primary"
            android:gravity="center"
            android:maxLines="1"
            android:text="@string/widget_action_add"
            android:textColor="@color/widget_primary_ink"
            android:textSize="11.5sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/w_voice"
            android:layout_width="76dp"
            android:layout_height="30dp"
            android:layout_marginLeft="5dp"
            android:background="@drawable/widget_btn"
            android:gravity="center"
            android:maxLines="1"
            android:text="@string/widget_action_voice"
            android:textColor="@color/widget_ink2"
            android:textSize="11sp" />
    </LinearLayout>
</LinearLayout>
"""

files["app/src/main/res/layout/widget_compact.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/w_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="horizontal"
    android:gravity="center_vertical"
    android:paddingLeft="12dp"
    android:paddingRight="8dp"
    android:paddingTop="4dp"
    android:paddingBottom="4dp"
    android:background="@drawable/widget_card">

    <ImageView
        android:id="@+id/w_mini"
        android:layout_width="26dp"
        android:layout_height="26dp"
        android:scaleType="fitCenter"
        android:contentDescription="@string/widget_compact_desc" />

    <TextView
        android:id="@+id/w_avg"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginLeft="8dp"
        android:includeFontPadding="false"
        android:fontFamily="sans-serif-medium"
        android:maxLines="1"
        android:text="8,4"
        android:textColor="@color/widget_ink"
        android:textSize="21sp" />

    <TextView
        android:id="@+id/w_unit"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginLeft="4dp"
        android:includeFontPadding="false"
        android:maxLines="1"
        android:text="л/100"
        android:textColor="@color/widget_muted"
        android:textSize="10.5sp" />

    <TextView
        android:id="@+id/w_delta"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginLeft="8dp"
        android:background="@drawable/widget_pill"
        android:includeFontPadding="false"
        android:paddingLeft="6dp"
        android:paddingRight="6dp"
        android:paddingTop="2dp"
        android:paddingBottom="2dp"
        android:maxLines="1"
        android:text="▼ 0,34"
        android:textColor="@color/widget_primary"
        android:textSize="9.5sp" />

    <TextView
        android:layout_width="0dp"
        android:layout_height="1dp"
        android:layout_weight="1" />

    <TextView
        android:id="@+id/w_add"
        android:layout_width="32dp"
        android:layout_height="32dp"
        android:background="@drawable/widget_btn_round"
        android:gravity="center"
        android:includeFontPadding="false"
        android:text="+"
        android:textColor="@color/widget_primary_ink"
        android:textSize="20sp"
        android:textStyle="bold" />
</LinearLayout>
"""

files["app/src/main/res/layout/widget_dual.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/w_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:paddingLeft="10dp"
    android:paddingRight="10dp"
    android:paddingTop="5dp"
    android:paddingBottom="5dp"
    android:background="@drawable/widget_card">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:orientation="horizontal">

        <LinearLayout
            android:id="@+id/w_col1"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:orientation="vertical"
            android:gravity="center_vertical">

            <TextView
                android:id="@+id/w_fuel1"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:ellipsize="end"
                android:text="АИ-95"
                android:textColor="@color/widget_ink2"
                android:textSize="10sp"
                android:textStyle="bold" />

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:orientation="horizontal"
                android:gravity="bottom">

                <TextView
                    android:id="@+id/w_avg1"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:includeFontPadding="false"
                    android:fontFamily="sans-serif-medium"
                    android:maxLines="1"
                    android:text="7,6"
                    android:textColor="@color/widget_ink"
                    android:textSize="20sp" />

                <TextView
                    android:id="@+id/w_unit1"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:layout_marginLeft="4dp"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:paddingBottom="3dp"
                    android:text="л/100"
                    android:textColor="@color/widget_muted"
                    android:textSize="9.5sp" />
            </LinearLayout>

            <ProgressBar
                android:id="@+id/w_bar1"
                style="?android:attr/progressBarStyleHorizontal"
                android:layout_width="match_parent"
                android:layout_height="4dp"
                android:layout_marginTop="3dp"
                android:max="100"
                android:progress="58"
                android:indeterminate="false"
                android:progressDrawable="@drawable/widget_tank" />

            <TextView
                android:id="@+id/w_note1"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:ellipsize="end"
                android:text="В баке 58% · ~402 км"
                android:textColor="@color/widget_muted"
                android:textSize="10sp" />
        </LinearLayout>

        <LinearLayout
            android:id="@+id/w_col2"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:layout_marginLeft="10dp"
            android:orientation="vertical"
            android:gravity="center_vertical">

            <TextView
                android:id="@+id/w_fuel2"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:ellipsize="end"
                android:text="Газ"
                android:textColor="@color/widget_ink2"
                android:textSize="10sp"
                android:textStyle="bold" />

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:orientation="horizontal"
                android:gravity="bottom">

                <TextView
                    android:id="@+id/w_avg2"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:includeFontPadding="false"
                    android:fontFamily="sans-serif-medium"
                    android:maxLines="1"
                    android:text="9,9"
                    android:textColor="@color/widget_ink"
                    android:textSize="20sp" />

                <TextView
                    android:id="@+id/w_unit2"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:layout_marginLeft="4dp"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:paddingBottom="3dp"
                    android:text="л/100"
                    android:textColor="@color/widget_muted"
                    android:textSize="9.5sp" />
            </LinearLayout>

            <ProgressBar
                android:id="@+id/w_bar2"
                style="?android:attr/progressBarStyleHorizontal"
                android:layout_width="match_parent"
                android:layout_height="4dp"
                android:layout_marginTop="3dp"
                android:max="100"
                android:progress="41"
                android:indeterminate="false"
                android:progressDrawable="@drawable/widget_tank_gas" />

            <TextView
                android:id="@+id/w_note2"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:ellipsize="end"
                android:text="В баке 41% · ~168 км"
                android:textColor="@color/widget_muted"
                android:textSize="10sp" />
        </LinearLayout>
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="6dp"
        android:orientation="horizontal">

        <TextView
            android:id="@+id/w_add1"
            android:layout_width="0dp"
            android:layout_height="30dp"
            android:layout_weight="1"
            android:background="@drawable/widget_btn_primary"
            android:gravity="center"
            android:maxLines="1"
            android:text="+ Заправка"
            android:textColor="@color/widget_primary_ink"
            android:textSize="11.5sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/w_add2"
            android:layout_width="0dp"
            android:layout_height="30dp"
            android:layout_weight="1"
            android:layout_marginLeft="5dp"
            android:background="@drawable/widget_btn"
            android:gravity="center"
            android:maxLines="1"
            android:text="+ Заправка"
            android:textColor="@color/widget_ink2"
            android:textSize="11.5sp" />
    </LinearLayout>
</LinearLayout>
"""

files["app/src/main/res/layout/widget_trend.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/w_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:paddingLeft="8dp"
    android:paddingRight="8dp"
    android:paddingTop="6dp"
    android:paddingBottom="6dp"
    android:background="@drawable/widget_card">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <TextView
            android:id="@+id/w_label"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:includeFontPadding="false"
            android:maxLines="1"
            android:ellipsize="end"
            android:text="@string/widget_trend_short"
            android:textAllCaps="true"
            android:textColor="@color/widget_muted"
            android:textSize="9sp" />

        <TextView
            android:id="@+id/w_add"
            android:layout_width="22dp"
            android:layout_height="22dp"
            android:background="@drawable/widget_btn_round"
            android:gravity="center"
            android:includeFontPadding="false"
            android:text="+"
            android:textColor="@color/widget_primary_ink"
            android:textSize="12sp"
            android:textStyle="bold" />
    </LinearLayout>

    <TextView
        android:id="@+id/w_avg"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="2dp"
        android:includeFontPadding="false"
        android:fontFamily="sans-serif-medium"
        android:maxLines="1"
        android:text="8,4"
        android:textColor="@color/widget_ink"
        android:textSize="22sp" />

    <TextView
        android:id="@+id/w_unit"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:includeFontPadding="false"
        android:maxLines="1"
        android:text="л/100"
        android:textColor="@color/widget_muted"
        android:textSize="9.5sp" />

    <TextView
        android:id="@+id/w_delta"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="2dp"
        android:background="@drawable/widget_pill"
        android:includeFontPadding="false"
        android:maxLines="1"
        android:paddingLeft="5dp"
        android:paddingRight="5dp"
        android:paddingTop="2dp"
        android:paddingBottom="2dp"
        android:text="▼ 0,34"
        android:textColor="@color/widget_primary"
        android:textSize="9sp" />

    <ImageView
        android:id="@+id/w_spark"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:layout_marginTop="3dp"
        android:minHeight="12dp"
        android:scaleType="fitCenter"
        android:contentDescription="@string/widget_trend_desc" />
</LinearLayout>
"""

files["app/src/main/res/xml/widget_gauge_info.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:minResizeWidth="180dp"
    android:minResizeHeight="110dp"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_gauge"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen" />
"""

files["app/src/main/res/xml/widget_compact_info.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="40dp"
    android:minResizeWidth="180dp"
    android:minResizeHeight="40dp"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_compact"
    android:resizeMode="horizontal"
    android:widgetCategory="home_screen" />
"""

files["app/src/main/res/xml/widget_dual_info.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:minResizeWidth="250dp"
    android:minResizeHeight="110dp"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_dual"
    android:resizeMode="horizontal"
    android:widgetCategory="home_screen" />
"""

files["app/src/main/res/xml/widget_trend_info.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="110dp"
    android:minHeight="110dp"
    android:minResizeWidth="110dp"
    android:minResizeHeight="110dp"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_trend"
    android:resizeMode="none"
    android:widgetCategory="home_screen" />
"""

files["app/src/main/res/xml-v31/widget_gauge_info.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:minResizeWidth="180dp"
    android:minResizeHeight="110dp"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_gauge"
    android:previewLayout="@layout/widget_gauge"
    android:description="@string/widget_gauge_desc"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen" />
"""

files["app/src/main/res/xml-v31/widget_compact_info.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="40dp"
    android:minResizeWidth="180dp"
    android:minResizeHeight="40dp"
    android:targetCellWidth="4"
    android:targetCellHeight="1"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_compact"
    android:previewLayout="@layout/widget_compact"
    android:description="@string/widget_compact_desc"
    android:resizeMode="horizontal"
    android:widgetCategory="home_screen" />
"""

files["app/src/main/res/xml-v31/widget_dual_info.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:minResizeWidth="250dp"
    android:minResizeHeight="110dp"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_dual"
    android:previewLayout="@layout/widget_dual"
    android:description="@string/widget_dual_desc"
    android:resizeMode="horizontal"
    android:widgetCategory="home_screen" />
"""

files["app/src/main/res/xml-v31/widget_trend_info.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="110dp"
    android:minHeight="110dp"
    android:minResizeWidth="110dp"
    android:minResizeHeight="110dp"
    android:targetCellWidth="2"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_trend"
    android:previewLayout="@layout/widget_trend"
    android:description="@string/widget_trend_desc"
    android:resizeMode="none"
    android:widgetCategory="home_screen" />
"""

files["app/src/main/res/drawable/ic_stat_fuel.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M6,2h12v20l-6,-4l-6,4z" />
</vector>
"""

files["app/src/main/java/ru/multitool/fuellog/NotifyStore.java"] = r"""package ru.multitool.fuellog;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;

/* Расписание уведомлений и одноразовое действие из уведомления.
   IndexedDB нативному коду недоступен: сроки считает JS и присылает сюда
   уже готовые абсолютные метки времени. */
final class NotifyStore {

    private static final String PREFS = "fuel_notify";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_SCHEDULE = "schedule";
    private static final String KEY_ACTION = "action";

    private NotifyStore() { }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean isEnabled(Context c) {
        return prefs(c).getBoolean(KEY_ENABLED, false);
    }

    static void setEnabled(Context c, boolean en) {
        prefs(c).edit().putBoolean(KEY_ENABLED, en).apply();
    }

    static String getSchedule(Context c) {
        return prefs(c).getString(KEY_SCHEDULE, "");
    }

    static void setSchedule(Context c, String json) {
        prefs(c).edit().putString(KEY_SCHEDULE, json == null ? "" : json).apply();
    }

    static void setAction(Context c, String a) {
        prefs(c).edit().putString(KEY_ACTION, a == null ? "" : a).apply();
    }

    static String takeAction(Context c) {
        SharedPreferences p = prefs(c);
        String a = p.getString(KEY_ACTION, "");
        if (a != null && a.length() > 0) p.edit().remove(KEY_ACTION).apply();
        return a == null ? "" : a;
    }

    /* fuellog://reminders, fuellog://reminder-done?id=…, fuellog://reminder-snooze?id=… */
    static void capture(Context c, Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri u = intent.getData();
        if (!"fuellog".equals(u.getScheme())) return;
        String host = u.getHost();
        if ("reminders".equals(host)) {
            setAction(c, "reminders");
            return;
        }
        String id = u.getQueryParameter("id");
        if (id == null) id = "";
        if (id.length() > 64) id = id.substring(0, 64);
        if ("reminder-done".equals(host)) {
            setAction(c, "done|" + id);
        } else if ("reminder-snooze".equals(host)) {
            setAction(c, "snooze|" + id);
        }
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/NotifyScheduler.java"] = r"""package ru.multitool.fuellog;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import org.json.JSONArray;
import org.json.JSONObject;

/* Ставит один будильник на ближайший триггер. Точные будильники не нужны:
   setAndAllowWhileIdle работает в Doze и не требует SCHEDULE_EXACT_ALARM. */
final class NotifyScheduler {

    private NotifyScheduler() { }

    static JSONArray parse(String s) {
        if (s == null || s.length() == 0) return new JSONArray();
        try { return new JSONArray(s); } catch (Exception e) { return new JSONArray(); }
    }

    static void reschedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent i = new Intent(c, NotifyReceiver.class);
        PendingIntent pi = PendingIntent.getBroadcast(c, 9001, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        if (!NotifyStore.isEnabled(c)) return;
        JSONArray arr = parse(NotifyStore.getSchedule(c));
        long now = System.currentTimeMillis();
        long next = Long.MAX_VALUE;
        for (int k = 0; k < arr.length(); k++) {
            JSONObject o = arr.optJSONObject(k);
            if (o == null) continue;
            long at = o.optLong("at", 0);
            if (at > now && at < next) next = at;
        }
        if (next == Long.MAX_VALUE) return;
        try {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
        } catch (Exception e) {
            try { am.set(AlarmManager.RTC_WAKEUP, next, pi); } catch (Exception ignored) {}
        }
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/NotifyHelper.java"] = r"""package ru.multitool.fuellog;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;

final class NotifyHelper {
    static final String CHANNEL = "fuel_reminders";
    static final String CHANNEL_NAME = "Напоминания о сроках";

    private NotifyHelper() { }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(
                CHANNEL, CHANNEL_NAME, NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Сроки ТО, страховки и налогов");
        nm.createNotificationChannel(ch);
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/NotifyReceiver.java"] = r"""package ru.multitool.fuellog;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

public class NotifyReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!NotifyStore.isEnabled(context)) return;
        JSONArray all = NotifyScheduler.parse(NotifyStore.getSchedule(context));
        long now = System.currentTimeMillis();
        JSONArray rest = new JSONArray();
        boolean changed = false;
        for (int k = 0; k < all.length(); k++) {
            JSONObject o = all.optJSONObject(k);
            if (o == null) { changed = true; continue; }
            long at = o.optLong("at", 0);
            if (at <= now) {
                post(context, o);
                changed = true;
            } else {
                rest.put(o);
            }
        }
        if (changed) NotifyStore.setSchedule(context, rest.toString());
        NotifyScheduler.reschedule(context);
    }

    private static void post(Context c, JSONObject o) {
        if (Build.VERSION.SDK_INT >= 33
                && c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                   != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        NotifyHelper.ensureChannel(c);
        String id = o.optString("id", "");
        if (id.length() > 64) id = id.substring(0, 64);
        String title = o.optString("title", "");
        if (title.length() == 0) title = "Напоминание";
        if (title.length() > 120) title = title.substring(0, 120);
        String text = o.optString("text", "");
        if (text.length() > 300) text = text.substring(0, 300);
        int req = id.hashCode();

        PendingIntent open = activity(c, req, "fuellog://reminders");
        PendingIntent done = activity(c, req + 1,
                "fuellog://reminder-done?id=" + Uri.encode(id));
        PendingIntent snooze = activity(c, req + 2,
                "fuellog://reminder-snooze?id=" + Uri.encode(id));

        NotificationCompat.Builder b = new NotificationCompat.Builder(c, NotifyHelper.CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_fuel)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setContentIntent(open)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .addAction(R.drawable.ic_stat_fuel, "Выполнено", done)
                .addAction(R.drawable.ic_stat_fuel, "Отложить", snooze);
        try {
            NotificationManagerCompat.from(c).notify(req, b.build());
        } catch (Exception ignored) {
        }
    }

    private static PendingIntent activity(Context c, int req, String data) {
        Intent i = new Intent(c, MainActivity.class);
        i.setData(Uri.parse(data));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, req, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/NotifyBootReceiver.java"] = r"""package ru.multitool.fuellog;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class NotifyBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String a = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a)
                || "android.intent.action.MY_PACKAGE_REPLACED".equals(a)) {
            NotifyScheduler.reschedule(context);
        }
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/NotifyBridge.java"] = r"""package ru.multitool.fuellog;

import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

/* Мост AndroidNotify: JS присылает готовое расписание и забирает действие. */
public class NotifyBridge {

    private final MainActivity activity;

    public NotifyBridge(MainActivity activity) { this.activity = activity; }

    private static String clip(String s, int max) {
        if (s == null) return "";
        s = s.trim();
        return s.length() > max ? s.substring(0, max) : s;
    }

    @JavascriptInterface
    public void sync(String json) {
        try {
            JSONArray src = new JSONArray(json);      // бросает при мусоре
            if (src.length() > 64) throw new Exception("too many triggers");
            JSONArray out = new JSONArray();
            for (int i = 0; i < src.length(); i++) {
                JSONObject o = src.optJSONObject(i);
                if (o == null) continue;
                long at = o.optLong("at", 0);
                if (at <= 0) continue;
                JSONObject t = new JSONObject();
                t.put("id", clip(o.optString("id", ""), 64));
                t.put("at", at);
                t.put("title", clip(o.optString("title", "Напоминание"), 120));
                t.put("text", clip(o.optString("text", ""), 300));
                out.put(t);
            }
            NotifyStore.setSchedule(activity, out.toString());
            NotifyScheduler.reschedule(activity);
        } catch (Exception e) {
            activity.appendLog("E", "notify: sync " + e);
        }
    }

    @JavascriptInterface
    public void setEnabled(boolean en) {
        try {
            NotifyStore.setEnabled(activity, en);
            NotifyScheduler.reschedule(activity);
            activity.appendLog("I", "notify: enabled=" + en);
        } catch (Exception e) {
            activity.appendLog("E", "notify: enabled " + e);
        }
    }

    @JavascriptInterface
    public boolean isEnabled() {
        try { return NotifyStore.isEnabled(activity); } catch (Exception e) { return false; }
    }

    @JavascriptInterface
    public void requestPermission() {
        try { activity.requestNotifyPermission(); } catch (Exception e) {
            activity.appendLog("E", "notify: perm " + e);
        }
    }

    @JavascriptInterface
    public String takeAction() {
        try { return NotifyStore.takeAction(activity); } catch (Exception e) { return ""; }
    }
}
"""

# ---- widget resources ----
if STORE == "rustore":
    man = files["app/src/main/AndroidManifest.xml"]
    man = man.replace('    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n', "")
    if "REQUEST_INSTALL_PACKAGES" in man:
        raise SystemExit("rustore: REQUEST_INSTALL_PACKAGES still in manifest")
    files["app/src/main/AndroidManifest.xml"] = man

    fpaths = files["app/src/main/res/xml/file_paths.xml"]
    fpaths = fpaths.replace('    <cache-path name="updates" path="updates/" />\n', "")
    files["app/src/main/res/xml/file_paths.xml"] = fpaths

    for key in (
        "app/src/main/java/ru/multitool/fuellog/MainActivity.java",
        "app/src/main/java/ru/multitool/fuellog/FilesBridge.java",
    ):
        src = files[key]
        src = re.sub(r"[ \t]*// >>> updater.*?// <<< updater\n?", "", src, flags=re.S)
        if "installApk" in src or "downloadAndInstall" in src:
            raise SystemExit("rustore: updater block survived in " + key)
        files[key] = src
    print("store build: updater removed from manifest and java")

for path, text in files.items():
    target = root / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text, encoding="utf-8")

assets_dir = main / "assets"
assets_dir.mkdir(parents=True, exist_ok=True)

copied = 0
web_sources = [
    ("index.html", assets_dir / "index.html"),
    ("styles.css", assets_dir / "styles.css"),
]
for src_rel, dst in web_sources:
    s = root / src_rel
    if s.exists():
        shutil.copyfile(s, dst)
        copied += 1

js_dst = assets_dir / "js"
for s in sorted((root / "js").glob("*.js")) if (root / "js").exists() else []:
    if s.name == "update-store.js":
        continue
    if s.name == "update.js" and STORE == "rustore":
        continue
    js_dst.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(s, js_dst / s.name)
    copied += 1

if STORE == "rustore":
    shutil.copyfile(root / "js" / "update-store.js", js_dst / "update.js")
    copied += 1
    idx_path = assets_dir / "index.html"
    _html = idx_path.read_text(encoding="utf-8")
    _old_btn = '<button class="primary wide" type="button" id="btnUpdate">Проверить обновление</button>'
    _new_btn = '<button class="primary wide" type="button" id="btnUpdate">Открыть в RuStore</button>'
    _old_note = "Приложение проверит последнюю версию и предложит скачать APK, если она новее."
    _new_note = "Обновления выходят в RuStore — кнопка откроет карточку приложения."
    _old_install = '<button type="button" class="primary" id="updateInstall">Скачать и установить</button>'
    _new_install = '<button type="button" class="primary" id="updateInstall">Открыть в RuStore</button>'
    if _old_btn not in _html or _old_note not in _html or _old_install not in _html:
        raise SystemExit("rustore: update UI text not found in index.html")
    _html = _html.replace(_old_btn, _new_btn).replace(_old_note, _new_note).replace(_old_install, _new_install)
    idx_path.write_text(_html, encoding="utf-8")
    print("store build: update UI switched to RuStore")

cfg_path = js_dst / "config.js"
if cfg_path.exists():
    import re as _re
    _text = cfg_path.read_text(encoding="utf-8")
    _text = _re.sub(r'FL\.APP_VERSION\s*=\s*"[^"]*"',
                    'FL.APP_VERSION = "%s"' % APP_VERSION, _text, count=1)
    if STORE == "rustore":
        _text = _re.sub(r'FL\.UPDATE_INFO_URL[^\n]*\n', "", _text)
        if "UPDATE_INFO_URL" in _text:
            raise SystemExit("rustore: UPDATE_INFO_URL still in assets/config.js")
    cfg_path.write_text(_text, encoding="utf-8")
    print("app version injected into assets")

print("web assets copied:", copied)

print("project generated:", len(files) + 1, "files; signed:", signed, "store:", STORE)
