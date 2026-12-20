package com.gamefun.shadow;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private WebView web;
    private ReaderVoice readerVoice;
    private ValueCallback<Uri[]> pdfSelection;
    private static final int PICK_PDF = 45;
    private LocalAi localAi;
    private AppLauncher launcher;
    private SharedPreferences prefs;
    private boolean foreground;
    private static final String ORIGIN = "https://app.gamefun.local/";
    private static final int PICK_AUDIO = 41;
    private static final int PICK_FOLDER = 43, AUDIO_ACCESS = 44;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        prefs = getSharedPreferences("gamefun", MODE_PRIVATE);
        FrameLayout container = new FrameLayout(this);
        container.setBackgroundColor(Color.rgb(16, 14, 25));
        // Android 15+ draws edge to edge: keep all controls inside system bars/cutouts.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            container.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        } else container.setFitsSystemWindows(true);
        launcher = new AppLauncher(this);
        localAi = new LocalAi((id,payload) -> runOnUiThread(() -> { if(web!=null) web.evaluateJavascript("window.NativeAIReply && window.NativeAIReply("+JSONObject.quote(id)+","+JSONObject.quote(payload)+")",null); }));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16, 14, 25));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        web.addJavascriptInterface(new Bridge(), "Android");
        readerVoice = new ReaderVoice(this, web);
        web.addJavascriptInterface(readerVoice, "ReaderVoice");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (pdfSelection != null) pdfSelection.onReceiveValue(null);
                pdfSelection = callback;
                try {
                    Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivityForResult(open, PICK_PDF);
                } catch (android.content.ActivityNotFoundException e) {
                    pdfSelection = null;
                    callback.onReceiveValue(null);
                    message("No document picker available.");
                }
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(ORIGIN);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getPath();
                if ("app.gamefun.local".equals(uri.getHost()) && "https".equals(uri.getScheme()) && path != null) {
                    if (path.equals("/app-icon")) {
                        WebResourceResponse icon = launcher.icon(uri.getQueryParameter("id"));
                        if (icon != null) return icon;
                    }
                    String asset = path.equals("/") ? "index.html" : path.substring(1);
                    if (asset.equals("index.html") || asset.equals("styles.css") || asset.equals("engine.js") || asset.equals("app.js") || asset.equals("valley.svg")
                            || asset.equals("utilities.js") || asset.equals("utilities.css")
                            || asset.equals("ask.js") || asset.equals("reader.js") || asset.equals("reader.css")
                            || asset.equals("pdfjs/pdf.min.mjs") || asset.equals("pdfjs/pdf.worker.min.mjs")) {
                        try {
                            String mime = (asset.endsWith(".js") || asset.endsWith(".mjs")) ? "application/javascript" : asset.endsWith(".css") ? "text/css" : asset.equals("valley.svg") ? "image/svg+xml" : "text/html";
                            return new WebResourceResponse(mime, "UTF-8", getAssets().open(asset));
                        } catch (Exception ignored) { }
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", null, new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView view, String url) {
                view.evaluateJavascript("window.GameFunLifecycle && window.GameFunLifecycle(" + foreground + ")", null);
            }
        });
        container.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(container);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        web.loadUrl(ORIGIN);
        CareReminder.schedule(this);
    }

    private void message(String value) {
        web.evaluateJavascript("window.NativeMessage && window.NativeMessage(" + JSONObject.quote(value) + ")", null);
    }
    public class Bridge {
        @JavascriptInterface public void listApps(int request) {
            launcher.refresh(rows -> runOnUiThread(() -> {
                if (web != null) web.evaluateJavascript("window.ShadowTools?.apps("+request+","+JSONObject.quote(rows)+")",null);
            }));
        }
        @JavascriptInterface public void launchApp(String id) {
            runOnUiThread(() -> {
                if (foreground && web != null && !launcher.open(id)) message("App unavailable. You can remove its shortcut in Edit.");
            });
        }
        @JavascriptInterface public void ollamaModels(String endpoint,String id) { localAi.models(endpoint,id); }
        @JavascriptInterface public void ollamaPdf(String endpoint,String model,String prompt,String id) {
            if (id != null && id.startsWith("pdf-")) localAi.pdf(endpoint,model,prompt,id);
        }
        @JavascriptInterface public void ollamaChat(String endpoint,String model,String messages,String id) { localAi.chat(endpoint,model,messages,id); }
        @JavascriptInterface public void cancelOllama() { localAi.cancel(); }
        @JavascriptInterface public String clockTime() {
            String pattern = android.text.format.DateFormat.is24HourFormat(MainActivity.this) ? "HH:mm:ss" : "hh:mm:ss a";
            return android.text.format.DateFormat.format(pattern, System.currentTimeMillis()).toString();
        }
        @JavascriptInterface public String loadState() { return prefs.getString("state", ""); }
        @JavascriptInterface public boolean saveState(String state) {
            if (state == null || state.length() > 1048576) return false;
            try {
                JSONObject value = new JSONObject(state);
                if (value.optInt("schema") != 1) return false;
                boolean saved = prefs.edit().putString("state", state).commit();
                if (saved) CareReminder.schedule(MainActivity.this);
                return saved;
            } catch (Exception e) { return false; }
        }
        @JavascriptInterface public void pickMusic() {
            runOnUiThread(() -> {
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("audio/*");
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                pick.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                try { startActivityForResult(pick, PICK_AUDIO); }
                catch (Exception e) { message("No audio file picker is installed on this device."); }
            });
        }
        @JavascriptInterface public void scanMusic() {
            runOnUiThread(() -> {
                String permission = Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_AUDIO : Manifest.permission.READ_EXTERNAL_STORAGE;
                if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{permission}, AUDIO_ACCESS);
                else MusicLibrary.get(MainActivity.this).scan(true);
            });
        }
        @JavascriptInterface public void pickMusicFolder() {
            runOnUiThread(() -> {
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                pick.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
                try { startActivityForResult(pick, PICK_FOLDER); }
                catch (Exception e) { message("A folder picker is not available on this device."); }
            });
        }
        @JavascriptInterface public String musicLibrary() { return MusicLibrary.get(MainActivity.this).json(); }
        @JavascriptInterface public boolean hideMusic(String uri, boolean hidden) {
            MusicLibrary library = MusicLibrary.get(MainActivity.this);
            List<TrackCatalog.Track> tracks = library.tracks();
            int current = prefs.getInt("trackIndex", 0);
            boolean currentTrack = current >= 0 && current < tracks.size() && tracks.get(current).uri.equals(uri);
            if (!library.setHidden(uri, hidden)) return false;
            if (hidden && currentTrack) {
                MusicService.playing = false;
                stopService(new Intent(MainActivity.this, MusicService.class));
                int next = TrackCatalog.nextVisibleIndex(tracks, current + 1, 1, library.hiddenKeys());
                prefs.edit().putBoolean("musicPaused",false).putInt("musicPosition", 0).putInt("trackIndex", Math.max(0, next)).apply();
            }
            return true;
        }
        @JavascriptInterface public void musicTime() {
            runOnUiThread(() -> {
                if (web == null || !foreground) return;
                String uri = prefs.getString("timelineUri", "");
                int duration = prefs.getInt("timelineDuration", 0);
                boolean live = MusicService.playing && MusicService.instance != null;
                int position = live ? MusicService.instance.position() : prefs.getInt("musicPosition", 0);
                if (!live && !prefs.getBoolean("musicPaused", false)) duration = 0;
                web.evaluateJavascript("window.NativeSongTime?.(" + JSONObject.quote(uri) + "," +
                    position + "," + duration + "," + live + ")", null);
            });
        }
        @JavascriptInterface public void seekMusic(String uri, int position) {
            runOnUiThread(() -> {
                if (uri == null || !uri.equals(prefs.getString("timelineUri", ""))) return;
                int duration = prefs.getInt("timelineDuration", 0);
                if (duration <= 0) return;
                int target = Math.max(0, Math.min(duration - 1, position));
                if (MusicService.playing && MusicService.instance != null) MusicService.instance.seek(target);
                else if (prefs.getBoolean("musicPaused", false)) prefs.edit().putInt("musicPosition", target).apply();
            });
        }
        @JavascriptInterface public String musicStatus() {
            try {
                return MusicLibrary.get(MainActivity.this).status().toString();
            } catch (Exception ignored) { return "{}"; }
        }
        @JavascriptInterface public void music(String action, int value) {
            if (!(action.equals("toggle") || action.equals("next") || action.equals("previous") || action.equals("stop") || action.equals("select") || action.equals("volume"))) return;
            runOnUiThread(() -> {
                if (action.equals("volume")) {
                    prefs.edit().putInt("volume", Math.max(0, Math.min(100, value))).apply();
                    if (MusicService.instance != null) MusicService.instance.updateVolume();
                    return;
                }
                if (action.equals("stop")) {
                    prefs.edit().putBoolean("musicPaused",false).putInt("musicPosition", 0).apply();
                    stopService(new Intent(MainActivity.this, MusicService.class)); return;
                }
                Intent intent = new Intent(MainActivity.this, MusicService.class).setAction(action).putExtra("index", value);
                try { startForegroundService(intent); }
                catch (Exception e) { message("Open the app to start music playback."); }
            });
        }
        @JavascriptInterface public void requestNotifications() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 42);
                else { CareReminder.schedule(MainActivity.this); message("Care reminders are enabled in Shadow the Cat. Check Android notification settings if needed."); }
            });
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_PDF) {
            Uri file = result == RESULT_OK && data != null ? data.getData() : null;
            if (pdfSelection != null) {
                pdfSelection.onReceiveValue(file != null && "content".equals(file.getScheme())
                    ? new Uri[]{file} : null);
                pdfSelection = null;
            }
            return;
        }
        if (result != RESULT_OK || data == null) return;
        if (request == PICK_FOLDER && data.getData() != null) {
            try {
                getContentResolver().takePersistableUriPermission(data.getData(), Intent.FLAG_GRANT_READ_URI_PERMISSION);
                MusicLibrary.get(this).addFolder(data.getData());
            } catch (Exception e) { message("Could not keep access to this folder. Choose a local music folder."); }
            return;
        }
        if (request == PICK_AUDIO) {
            ArrayList<Uri> uris = new ArrayList<>();
            int count = data.getClipData() != null ? data.getClipData().getItemCount() : 1;
            for (int i = 0; i < count; i++) {
                Uri uri = data.getClipData() != null ? data.getClipData().getItemAt(i).getUri() : data.getData();
                if (uri != null && "content".equals(uri.getScheme())) uris.add(uri);
            }
            MusicLibrary.get(this).importFiles(uris);
        }
    }
    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == 42) message(results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED ? "Care reminders enabled." : "Notifications are off in Android settings. Your progress still saves.");
        if (request == AUDIO_ACCESS) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) MusicLibrary.get(this).scan(true);
            else message("Audio access was not granted. Use Scan a folder or Add files to choose music yourself.");
        }
    }
    @Override protected void onPause() {
        foreground = false;
        if (readerVoice != null) readerVoice.stop();
        if (localAi != null) localAi.cancel();
        if (web != null) web.evaluateJavascript("window.GameFunLifecycle && window.GameFunLifecycle(false)", ignored -> {
            if (!foreground && web != null) { web.onPause(); web.pauseTimers(); }
        });
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        if (web != null) {
            web.onResume(); web.resumeTimers();
            web.evaluateJavascript("window.GameFunLifecycle && window.GameFunLifecycle(true)", null);
        }
    }
    // The platform callback above handles API 33+. This override is only for API 26–32.
    @SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() { handleBack(); }
    private void handleBack() {
        web.evaluateJavascript("window.GameFunBack ? window.GameFunBack() : false", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }
    @Override protected void onDestroy() {
        if (pdfSelection != null) pdfSelection.onReceiveValue(null);
        if (readerVoice != null) readerVoice.close();
        if (localAi != null) localAi.close();
        if (launcher != null) launcher.close();
        if (web != null) { web.removeJavascriptInterface("Android"); web.destroy(); web = null; }
        super.onDestroy();
    }
}
