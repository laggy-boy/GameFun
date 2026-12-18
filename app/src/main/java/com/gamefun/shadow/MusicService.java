package com.gamefun.shadow;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import java.util.List;
import java.util.Set;

public class MusicService extends Service {
    static volatile boolean playing = false;
    static MusicService instance;
    private MediaPlayer player;
    private SharedPreferences prefs;
    private MediaSession session;
    private AudioManager audio;
    private AudioFocusRequest focus;
    private boolean prepared;
    private String title = "Shadow’s music";
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) { pauseAndStop(); }
    };
    @Override public void onCreate() {
        super.onCreate(); instance = this;
        prefs = getSharedPreferences("gamefun", MODE_PRIVATE);
        audio = (AudioManager) getSystemService(AUDIO_SERVICE);
        session = new MediaSession(this, "Shadow the Cat music");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onSeekTo(long position) { seek(position); }
            @Override public void onPause() { pauseAndStop(); }
            @Override public void onStop() { pauseAndStop(); }
            @Override public void onSkipToNext() { playIndex(prefs.getInt("trackIndex", 0) + 1, false); }
            @Override public void onSkipToPrevious() { playIndex(prefs.getInt("trackIndex", 0) - 1, false, -1, false); }
        });
        session.setActive(true);
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        manager.createNotificationChannel(new NotificationChannel("music", "Music playback", NotificationManager.IMPORTANCE_LOW));
        IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(noisy, filter);
        AudioAttributes attributes = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(attributes)
            .setOnAudioFocusChangeListener(change -> {
                if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) pauseAndStop();
                else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK && player != null) player.setVolume(.1f, .1f);
                else if (change == AudioManager.AUDIOFOCUS_GAIN) updateVolume();
            }).build();
    }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        // Promote immediately, before loading any local file or requesting audio focus.
        showNotification();
        String action = intent == null ? "stop" : intent.getAction();
        int index = prefs.getInt("trackIndex", 0);
        if ("stop".equals(action) || ("toggle".equals(action) && playing)) pauseAndStop();
        else if ("next".equals(action)) playIndex(index + 1, false);
        else if ("previous".equals(action)) playIndex(index - 1, false, -1, false);
        else if ("select".equals(action)) playIndex(intent.getIntExtra("index", 0), false, 1, true);
        else playIndex(index, true);
        return START_NOT_STICKY;
    }
    private void playIndex(int requested, boolean resume) {
        playIndex(requested, resume, 1, false);
    }
    private void playIndex(int requested, boolean resume, int direction, boolean exact) {
        try {
            MusicLibrary library = MusicLibrary.get(this);
            List<TrackCatalog.Track> tracks = library.tracks();
            Set<String> hidden = library.hiddenKeys();
            if (tracks.isEmpty()) { error("Add an audio file first."); return; }
            if (exact && (requested < 0 || requested >= tracks.size() || hidden.contains(tracks.get(requested).key))) { error("This track is hidden or no longer available. Choose a visible track."); return; }
            int index = TrackCatalog.nextVisibleIndex(tracks, requested, direction, hidden);
            if (index < 0) { error("All tracks are hidden. Open Hidden in Music to unhide a track."); return; }
            TrackCatalog.Track track = tracks.get(index);
            title = track.title;
            boolean continuing = resume && index == requested && track.uri.equals(prefs.getString("timelineUri", track.uri));
            int savedPosition = continuing ? prefs.getInt("musicPosition", 0) : 0;
            prefs.edit().putString("timelineUri", track.uri).putInt("timelineDuration",0)
                .putInt("musicPosition",savedPosition).putBoolean("musicPaused",false).apply();
            releasePlayer();
            prefs.edit().putInt("trackIndex", index).putString("musicError", "").apply();
            session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title).putString(MediaMetadata.METADATA_KEY_ARTIST, "Shadow the Cat · Music").build());
            showNotification();
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            player.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            player.setDataSource(this, Uri.parse(track.uri));
            player.setLooping(true);
            player.setOnPreparedListener(p -> {
                if (p != player) return;
                if (library.hiddenKeys().contains(track.key)) { error("This track was hidden. Choose a visible track."); return; }
                if (audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { error("Another app is using audio. Try playing again."); return; }
                prepared = true;
                int duration = Math.max(0, p.getDuration());
                prefs.edit().putInt("timelineDuration",duration).apply();
                session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title)
                    .putString(MediaMetadata.METADATA_KEY_ARTIST, "Shadow the Cat · Music")
                    .putLong(MediaMetadata.METADATA_KEY_DURATION,duration).build());
                if (savedPosition > 0) seek(savedPosition);
                updateVolume(); p.start(); playing = true; prefs.edit().putBoolean("musicPaused", false).apply();
                publishPosition(savedPosition);
                showNotification();
            });
            player.setOnErrorListener((p, what, extra) -> { error("Cannot play this file. It may have moved or use an unsupported format."); return true; });
            player.prepareAsync();
        } catch (Exception e) { error("Cannot open this audio file. Choose it again using Add music."); }
    }
    int position() {
        if (prepared && player != null) {
            try { return player.getCurrentPosition(); } catch (IllegalStateException ignored) { }
        }
        return 0;
    }
    void seek(long target) {
        if (!prepared || player == null) return;
        try {
            int duration = player.getDuration();
            if (duration <= 0) return;
            int goal = (int)Math.max(0, Math.min(duration-1L, target));
            player.seekTo(goal, MediaPlayer.SEEK_CLOSEST);
            publishPosition(goal);
        } catch (IllegalStateException ignored) { }
    }
    private void publishPosition(int position) {
        session.setPlaybackState(new PlaybackState.Builder().setState(PlaybackState.STATE_PLAYING, position, 1f)
            .setActions(PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_STOP | PlaybackState.ACTION_SEEK_TO |
                PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS).build());
    }
    void updateVolume() {
        if (player != null) {
            float volume = prefs.getInt("volume", 70) / 100f;
            player.setVolume(volume, volume);
        }
    }
    private void error(String message) {
        prefs.edit().putString("musicError", message).putBoolean("musicPaused",false).apply();
        playing = false; stopForeground(STOP_FOREGROUND_REMOVE); stopSelf();
    }
    private void pauseAndStop() {
        prefs.edit().putBoolean("musicPaused", true).apply();
        if (player != null && prepared) {
            try { prefs.edit().putInt("musicPosition", player.getCurrentPosition()).apply(); player.pause(); }
            catch (IllegalStateException ignored) { }
        }
        playing = false;
        if (session != null) session.setPlaybackState(new PlaybackState.Builder().setState(PlaybackState.STATE_PAUSED, 0, 0).build());
        stopForeground(STOP_FOREGROUND_REMOVE); stopSelf();
    }
    private PendingIntent control(String action, int request) {
        return PendingIntent.getService(this, request, new Intent(this, MusicService.class).setAction(action), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    private void showNotification() {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(this, "music").setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title).setContentText(playing ? "Playing · Shadow the Cat" : "Loading your music…")
            .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_previous, "Previous", control("previous", 1)).build())
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause, "Pause", control("stop", 2)).build())
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_next, "Next", control("next", 3)).build())
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2)).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(11, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(11, notification);
    }
    private void releasePlayer() {
        playing = false; prepared = false;
        if (player != null) { player.release(); player = null; }
    }
    @Override public void onDestroy() {
        releasePlayer();
        if (session != null) { session.setActive(false); session.release(); }
        audio.abandonAudioFocusRequest(focus);
        unregisterReceiver(noisy);
        instance = null; super.onDestroy();
    }
    @Override public IBinder onBind(Intent intent) { return null; }
}
