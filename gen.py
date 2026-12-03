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
android.useAndroidX=true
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
versionCode 23     
        versionName '1.7.1'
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
"""

files["app/src/main/AndroidManifest.xml"] = """<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />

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
</paths>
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
    private static final int REQUEST_STORAGE = 8003;

    private WebView web;
    private VoiceBridge voice;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingBytes;
    private String pendingName;
    private byte[] pendingDownloadBytes;
    private String pendingDownloadName;
    private String pendingDownloadMime;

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
        web.addJavascriptInterface(new FilesBridge(this, web), "AndroidFiles");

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
            else if (ch < 0x20) b.append(String.format("\\u%04x", (int) ch));
            else b.append(ch);
        }
        b.append('\'');
        return b.toString();
    }

    public void appendLog(String level, String msg) {
        try {
            java.io.File f = new java.io.File(getFilesDir(), "fuellog.log");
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
        if (requestCode == REQUEST_STORAGE) {
            if (grantResults.length > 0 && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED && pendingDownloadBytes != null) {
                writeToDownloadsLegacy(pendingDownloadName, pendingDownloadMime, pendingDownloadBytes);
            }
            pendingDownloadBytes = null;
            pendingDownloadName = null;
            pendingDownloadMime = null;
            return;
        }
        if (voice != null) {
            voice.onPermissionsResult(requestCode, grantResults);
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

    public void installApk(final String url, final String name, final String token) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, "Скачиваю обновление…", Toast.LENGTH_SHORT).show();
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        java.io.File apk = null;
                        try {
                            String target = url;
                            for (int hop = 0; hop < 5; hop++) {
                                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(target).openConnection();
                                c.setConnectTimeout(20000);
                                c.setReadTimeout(60000);
                                c.setInstanceFollowRedirects(false);
                                c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android; nullable) AppleWebKit Mobile");
                                c.setRequestProperty("Accept", "*/*");
                                if (token != null && token.length() > 0) {
                                    c.setRequestProperty("Authorization", "Bearer " + token);
                                }
                                c.connect();
                                int code = c.getResponseCode();
                                if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                                    target = c.getHeaderField("Location");
                                    c.disconnect();
                                    continue;
                                }
                                if (code != 200) {
                                    c.disconnect();
                                    throw new Exception("http " + code + " on " + target);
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
                                appendLog("I", "installApk: downloaded " + total + " bytes from " + target);
                                break;
                            }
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
                            appendLog("E", "installApk: no redirect resolved");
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
import android.webkit.WebView;

public class FilesBridge {

    private final MainActivity activity;
    private final WebView web;

    public FilesBridge(MainActivity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    @JavascriptInterface
    public void fetchText(final String callback, final String url, final String token) {
        if (callback == null || callback.length() == 0 || url == null || url.length() == 0) {
            return;
        }
        activity.appendLog("I", "fetchText: GET " + url);
        new Thread(new Runnable() {
            @Override
            public void run() {
                String res = null, err = null;
                try {
                    java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                    c.setInstanceFollowRedirects(true);
                    c.setConnectTimeout(10000);
                    c.setReadTimeout(15000);
                    c.setRequestProperty("Accept", "text/plain, application/vnd.github.raw, application/json");
                    c.setRequestProperty("User-Agent", "fuel-log");
                    if (token != null && token.length() > 0) {
                        c.setRequestProperty("Authorization", "Bearer " + token);
                    }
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
        final String safeName = (name == null || name.length() == 0) ? "fuel-log.txt" : name;
        final String safeMime = (mime == null || mime.length() == 0) ? "application/octet-stream" : mime;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.startSave(safeName, safeMime, payload);
            }
        });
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
        final String safeName = (name == null || name.length() == 0) ? "fuel-log.json" : name;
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

    @JavascriptInterface
    public void downloadAndInstall(final String url, final String name, final String token) {
        if (url == null || url.length() == 0) {
            return;
        }
        activity.installApk(url, name, token);
    }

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
            ((MainActivity) activity).appendLog("I", "voice: onResults len=" + text.length() + " '" + text.replace('\n', ' ').replace('\r', ' ') + "'");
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
    js_dst.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(s, js_dst / s.name)
    copied += 1

import os as _os
token = _os.environ.get("FUEL_LOG_TOKEN", "").strip()
if not token:
    _local = root / "token.txt"
    if _local.exists():
        token = _local.read_text(encoding="utf-8").strip()
cfg_path = js_dst / "config.js"
if token and cfg_path.exists():
    _text = cfg_path.read_text(encoding="utf-8")
    _text = _text.replace(
        'FL.UPDATE_INFO_URL',
        'FL.UPDATE_TOKEN = ' + repr(token) + ';\n' + 'FL.UPDATE_INFO_URL',
        1
    )
    cfg_path.write_text(_text, encoding="utf-8")
    print("update token injected into assets")
else:
    print("update token: none")

print("web assets copied:", copied)

print("project generated:", len(files) + 1, "files; signed:", signed)
