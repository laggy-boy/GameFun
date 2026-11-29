package com.gamefun.shadow;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Playlist operations shared by file import, MediaStore, and folder scans. */
public final class TrackCatalog {
    private TrackCatalog() { }
    public static final class Track {
        public final String uri, title, source, key;
        public Track(String uri, String title, String source, String key) {
            this.uri = uri; this.title = title; this.source = source; this.key = key;
        }
    }
    public static boolean isMp3(String name, String mime) {
        String type = mime == null ? "" : mime.toLowerCase(Locale.ROOT);
        return (name != null && name.toLowerCase(Locale.ROOT).endsWith(".mp3")) || type.equals("audio/mpeg") || type.equals("audio/mp3") || type.equals("audio/x-mp3");
    }
    public static List<Track> merge(List<Track> previous, Collection<Track> discovered, Set<String> replaceSources) {
        LinkedHashMap<String, Track> unique = new LinkedHashMap<>();
        for (Track track : previous) if (!replaceSources.contains(track.source)) unique.putIfAbsent(track.key, track);
        for (Track track : discovered) unique.putIfAbsent(track.key, track);
        ArrayList<Track> result = new ArrayList<>(unique.values());
        result.sort((a, b) -> { int title = a.title.compareToIgnoreCase(b.title); return title == 0 ? a.uri.compareTo(b.uri) : title; });
        return result;
    }
    public static int indexOf(List<Track> tracks, String currentUri) {
        for (int i = 0; i < tracks.size(); i++) if (tracks.get(i).uri.equals(currentUri)) return i;
        return 0;
    }
    public static int nextVisibleIndex(List<Track> tracks, int requested, int direction, Set<String> hidden) {
        if (tracks.isEmpty()) return -1;
        int index = Math.floorMod(requested, tracks.size());
        int step = direction < 0 ? -1 : 1;
        for (int checked = 0; checked < tracks.size(); checked++) {
            if (!hidden.contains(tracks.get(index).key)) return index;
            index = Math.floorMod(index + step, tracks.size());
        }
        return -1;
    }
    public static Set<String> remapHidden(List<Track> before, List<Track> normalized, Set<String> hidden) {
        java.util.HashSet<String> result = new java.util.HashSet<>(hidden);
        java.util.HashMap<String, String> oldKeys = new java.util.HashMap<>();
        for (Track track : before) oldKeys.put(track.uri, track.key);
        for (Track track : normalized) if (hidden.contains(oldKeys.get(track.uri))) result.add(track.key);
        return result;
    }
}
