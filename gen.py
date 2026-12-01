#!/usr/bin/env python3
import base64
import pathlib
import shutil
import subprocess

root = pathlib.Path(__file__).resolve().parent
main = root / "app" / "src" / "main"

dirs = [
    "app/src/main/java/ru/multitool/fuellog",
    "app/src/main/res/values",
    "app/src/main/res/drawable",
    "app/src/main/res/mipmap-anydpi-v26",
    "app/src/main/assets",
]
for d in dirs:
    (root / d).mkdir(parents=True, exist_ok=True)

STORE_PASS = "fuellog2026"
KEY_ALIAS = "fuellog"
ks_path = root / "app" / "keystore.jks"
signing_b64 = root / "signing.b64"

if signing_b64.exists():
    ks_path.write_bytes(base64.b64decode(signing_b64.read_text(encoding="utf-8").strip()))
elif not ks_path.exists():
    try:
        subprocess.run(
            [
                "keytool", "-genkeypair",
                "-keystore", str(ks_path),
                "-alias", KEY_ALIAS,
                "-keyalg", "RSA",
                "-keysize", "2048",
                "-validity", "10000",
                "-storepass", STORE_PASS,
                "-keypass", STORE_PASS,
                "-dname", "CN=FuelLog, O=Personal, C=RU",
            ],
            check=True,
            capture_output=True,
        )
        signing_b64.write_text(base64.b64encode(ks_path.read_bytes()).decode("utf-8"), encoding="utf-8")
        print("keystore generated")
    except Exception as exc:
        print("keystore generation failed:", exc)

signed = ks_path.exists()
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
"""

files["app/build.gradle"] = """plugins {
    id 'com.android.application'
}

android {
    namespace 'ru.multitool.fuellog'
    compileSdk 34

    defaultConfig {
        applicationId 'ru.multitool.fuellog'
        minSdk 24
        targetSdk 34
        versionCode 10
        versionName '1.5.2'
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
"""

files["app/src/main/AndroidManifest.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />

    <queries>
        <intent>
            <action android:name="android.speech.RecognitionService" />
        </intent>
    </queries>

    <application
        android:allowBackup="false"
        android:hardwareAccelerated="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/AppTheme">

        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden|screenLayout|smallestScreenSize"
            android:exported="true"
            android:launchMode="singleTask"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>

</manifest>
"""

files["app/src/main/res/values/strings.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Топливо</string>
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
import android.net.Uri;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.OutputStream;

public class MainActivity extends Activity {

    private static final int REQUEST_PICK_FILE = 8001;
    private static final int REQUEST_SAVE_FILE = 8002;

    private WebView web;
    private VoiceBridge voice;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingBytes;
    private String pendingName;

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

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) {
                    fileCallback.onReceiveValue(null);
                }
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(intent, "Выберите файл"), REQUEST_PICK_FILE);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });

        voice = new VoiceBridge(this, web);
        web.addJavascriptInterface(voice, "AndroidVoice");
        web.addJavascriptInterface(new FilesBridge(this), "AndroidFiles");

        web.clearCache(true);
        web.loadUrl("file:///android_asset/index.html?build=" + System.currentTimeMillis());
        setContentView(web);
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
        if (requestCode == REQUEST_PICK_FILE) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                result = new Uri[]{ data.getData() };
            }
            if (fileCallback != null) {
                fileCallback.onReceiveValue(result);
                fileCallback = null;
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

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (voice != null) {
            voice.onPermissionsResult(requestCode, grantResults);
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
            web.destroy();
        }
        super.onDestroy();
    }
}
"""

files["app/src/main/java/ru/multitool/fuellog/FilesBridge.java"] = r"""package ru.multitool.fuellog;

import android.util.Base64;
import android.webkit.JavascriptInterface;

public class FilesBridge {

    private final MainActivity activity;

    public FilesBridge(MainActivity activity) {
        this.activity = activity;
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
        final String safeName = (name == null || name.length() == 0) ? "fuel-log.txt" : name;
        final String safeMime = (mime == null || mime.length() == 0) ? "application/octet-stream" : mime;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.startSave(safeName, safeMime, payload);
            }
        });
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

for path, text in files.items():
    target = root / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text, encoding="utf-8")

src = root / "index.html"
if src.exists():
    shutil.copyfile(src, main / "assets" / "index.html")
    print("index.html -> app/src/main/assets/index.html")

print("project generated:", len(files) + 1, "files; signed:", signed)
