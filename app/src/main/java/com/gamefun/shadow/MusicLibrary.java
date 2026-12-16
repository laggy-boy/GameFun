package com.gamefun.shadow;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/** All I/O runs off the activity thread; no track count limit is imposed. */
final class MusicLibrary {
    private static MusicLibrary instance;
    static synchronized MusicLibrary get(Context context) {
        if (instance == null) instance = new MusicLibrary(context.getApplicationContext());
        return instance;
    }
    private final Context context;
    private final SharedPreferences prefs;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy = new AtomicBoolean(false);
    private volatile String notice = "";
    private List<TrackCatalog.Track> cached;
    private String presentationJson;
    private long presentationRevision = -1;
    private MusicLibrary(Context context) { this.context = context; prefs = context.getSharedPreferences("gamefun", Context.MODE_PRIVATE); }

    synchronized List<TrackCatalog.Track> tracks() {
        if (cached == null) {
            cached = new ArrayList<>();
            try {
                JSONArray array = new JSONArray(prefs.getString("tracks", "[]"));
                for (int i = 0; i < array.length(); i++) {
                    JSONObject t = array.getJSONObject(i);
                    String uri = t.getString("uri");
                    cached.add(new TrackCatalog.Track(uri, t.optString("title", "Audio track"), t.optString("source", "manual"), t.optString("key", uri)));
                }
            } catch (Exception ignored) { }
        }
        return new ArrayList<>(cached);
    }
    synchronized Set<String> hiddenKeys() { return new HashSet<>(prefs.getStringSet("hiddenTracks", new HashSet<>())); }
    synchronized boolean setHidden(String uri, boolean hidden) {
        for (TrackCatalog.Track track : tracks()) {
            if (!track.uri.equals(uri)) continue;
            Set<String> keys = hiddenKeys();
            if (hidden) keys.add(track.key);
            else { keys.remove(track.key); keys.remove(track.uri); }
            return prefs.edit().putStringSet("hiddenTracks", keys).putString("musicError", "").putLong("libraryRevision", prefs.getLong("libraryRevision", 0) + 1).commit();
        }
        return false;
    }
    synchronized String json() {
        long revision = prefs.getLong("libraryRevision", 0);
        if (presentationJson != null && presentationRevision == revision) return presentationJson;
        try {
            Set<String> hidden = hiddenKeys();
            JSONArray array = new JSONArray();
            for (TrackCatalog.Track track : tracks()) {
                JSONObject t = new JSONObject(); t.put("uri", track.uri); t.put("title", track.title); t.put("hidden", hidden.contains(track.key)); array.put(t);
            }
            presentationJson = array.toString(); presentationRevision = revision;
            return presentationJson;
        } catch (Exception ignored) { return "[]"; }
    }
    synchronized JSONObject status() throws Exception {
        List<TrackCatalog.Track> all = tracks();
        int index = prefs.getInt("trackIndex", 0);
        JSONObject status = new JSONObject();
        status.put("playing", MusicService.playing);
        status.put("paused", prefs.getBoolean("musicPaused", false));
        status.put("index", index);
        status.put("title", index >= 0 && index < all.size() ? all.get(index).title : "");
        status.put("volume", prefs.getInt("volume", 70));
        status.put("error", prefs.getString("musicError", ""));
        status.put("total", all.size());
        status.put("revision", prefs.getLong("libraryRevision", 0));
        status.put("scanning", busy.get());
        status.put("notice", notice);
        return status;
    }
    private void store(List<TrackCatalog.Track> found, Set<String> replaced) throws Exception {
        List<TrackCatalog.Track> before = tracks();
        List<TrackCatalog.Track> normalized = new ArrayList<>();
        for (TrackCatalog.Track track : before) normalized.add(new TrackCatalog.Track(track.uri, track.title, track.source, track.key.startsWith("media:") ? track.key : key(Uri.parse(track.uri))));
        List<TrackCatalog.Track> merged = TrackCatalog.merge(normalized, found, replaced);
        JSONArray array = new JSONArray();
        for (TrackCatalog.Track track : merged) {
            JSONObject t = new JSONObject(); t.put("uri", track.uri); t.put("title", track.title); t.put("source", track.source); t.put("key", track.key); array.put(t);
        }
        synchronized (this) {
            int oldIndex = prefs.getInt("trackIndex", 0);
            String current = oldIndex >= 0 && oldIndex < before.size() ? before.get(oldIndex).uri : "";
            Set<String> hidden = TrackCatalog.remapHidden(before, normalized, hiddenKeys());
            if (!prefs.edit().putString("tracks", array.toString()).putInt("trackIndex", TrackCatalog.indexOf(merged, current))
                .putStringSet("hiddenTracks", hidden).putLong("libraryRevision", prefs.getLong("libraryRevision", 0) + 1).commit()) throw new IllegalStateException("Library save failed");
            cached = merged;
        }
    }
    private String key(Uri uri) {
        if (Build.VERSION.SDK_INT >= 29 && DocumentsContract.isDocumentUri(context, uri)) {
            try { Uri media = MediaStore.getMediaUri(context, uri); if (media != null) uri = media; }
            catch (Exception ignored) { }
        }
        List<String> path = uri.getPathSegments();
        if ("media".equals(uri.getAuthority()) && path.size() >= 4 && path.get(1).equals("audio") && path.get(2).equals("media"))
            return "media:" + (path.get(0).equals("internal") ? "internal" : "external") + ":" + uri.getLastPathSegment();
        return uri.toString();
    }
    void importFiles(List<Uri> uris) {
        if (!busy.compareAndSet(false, true)) return;
        notice = "Adding your music…";
        worker.execute(() -> {
            try {
                ArrayList<TrackCatalog.Track> found = new ArrayList<>();
                int skipped = 0;
                for (Uri uri : uris) {
                    try {
                        context.getContentResolver().takePersistableUriPermission(uri, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        String name = "Audio track";
                        try (Cursor cursor = context.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                            if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) name = cursor.getString(0);
                        }
                        found.add(new TrackCatalog.Track(uri.toString(), name, "manual", key(uri)));
                    } catch (Exception e) { skipped++; }
                }
                store(found, new HashSet<>());
                notice = "Library updated: " + tracks().size() + " tracks." + (skipped > 0 ? " Some files could not retain access; try a local file or Scan a folder." : "");
            } catch (Exception e) { notice = "Could not save the music library. Check available device storage."; }
            finally { busy.set(false); }
        });
    }
    void addFolder(Uri tree) {
        Set<String> folders = new HashSet<>(prefs.getStringSet("musicFolders", new HashSet<>()));
        folders.add(tree.toString()); prefs.edit().putStringSet("musicFolders", folders).apply();
        scan(false);
    }
    void scan(boolean device) {
        if (!busy.compareAndSet(false, true)) return;
        notice = "Scanning MP3 files…";
        worker.execute(() -> {
            ArrayList<TrackCatalog.Track> found = new ArrayList<>();
            HashSet<String> replace = new HashSet<>();
            int failures = 0;
            try {
                if (device) {
                    try { List<TrackCatalog.Track> audio = scanDevice(); found.addAll(audio); replace.add("device"); }
                    catch (Exception e) { failures++; }
                }
                for (String folder : prefs.getStringSet("musicFolders", new HashSet<>())) {
                    try { List<TrackCatalog.Track> audio = scanFolder(Uri.parse(folder)); found.addAll(audio); replace.add("folder:" + folder); }
                    catch (Exception e) { failures++; }
                }
                store(found, replace);
                notice = "Scan complete: " + tracks().size() + " tracks. No track limit." + (failures > 0 ? " Some locations could not be read. Grant audio access or choose the folder again." : "");
            } catch (Exception e) { notice = "The scan could not be saved. Your existing library is unchanged."; }
            finally { busy.set(false); }
        });
    }
    private List<TrackCatalog.Track> scanDevice() {
        ArrayList<TrackCatalog.Track> found = new ArrayList<>();
        Uri collection = Build.VERSION.SDK_INT >= 29 ? MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL) : MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        String[] columns = {MediaStore.Audio.Media._ID, MediaStore.Audio.Media.DISPLAY_NAME, MediaStore.Audio.Media.MIME_TYPE};
        // No IS_MUSIC filter: include MP3s classified as recordings, alarms, etc.
        try (Cursor cursor = context.getContentResolver().query(collection, columns, null, null, null)) {
            if (cursor == null) throw new IllegalStateException("No media cursor");
            while (cursor.moveToNext()) {
                String name = cursor.getString(1), mime = cursor.getString(2);
                if (!TrackCatalog.isMp3(name, mime)) continue;
                Uri uri = ContentUris.withAppendedId(collection, cursor.getLong(0));
                found.add(new TrackCatalog.Track(uri.toString(), name == null ? "MP3 track" : name, "device", key(uri)));
            }
        }
        return found;
    }
    private List<TrackCatalog.Track> scanFolder(Uri tree) {
        ContentResolver resolver = context.getContentResolver();
        ArrayList<TrackCatalog.Track> found = new ArrayList<>();
        ArrayDeque<String> pending = new ArrayDeque<>();
        HashSet<String> visited = new HashSet<>();
        pending.add(DocumentsContract.getTreeDocumentId(tree));
        String[] columns = {DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE};
        while (!pending.isEmpty()) {
            String directory = pending.removeFirst();
            if (!visited.add(directory)) continue;
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, directory);
            try (Cursor cursor = resolver.query(children, columns, null, null, null)) {
                if (cursor == null) throw new IllegalStateException("No folder cursor");
                while (cursor.moveToNext()) {
                    String id = cursor.getString(0), name = cursor.getString(1), mime = cursor.getString(2);
                    if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) pending.add(id);
                    else if (TrackCatalog.isMp3(name, mime)) {
                        Uri uri = DocumentsContract.buildDocumentUriUsingTree(tree, id);
                        found.add(new TrackCatalog.Track(uri.toString(), name == null ? "MP3 track" : name, "folder:" + tree, key(uri)));
                    }
                }
            }
        }
        return found;
    }
}
