package com.bargaray.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MediaPlaybackService extends Service {
    public static final String CHANNEL_ID = "bargaray_media_playback";
    public static final int NOTIFICATION_ID = 4102;

    public static final String ACTION_UPDATE = "com.bargaray.app.ACTION_UPDATE";
    public static final String ACTION_PLAY = "com.bargaray.app.ACTION_PLAY";
    public static final String ACTION_PAUSE = "com.bargaray.app.ACTION_PAUSE";
    public static final String ACTION_TOGGLE = "com.bargaray.app.ACTION_TOGGLE";
    public static final String ACTION_NEXT = "com.bargaray.app.ACTION_NEXT";
    public static final String ACTION_PREV = "com.bargaray.app.ACTION_PREV";
    public static final String ACTION_STOP = "com.bargaray.app.ACTION_STOP";

    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_ARTIST = "artist";
    public static final String EXTRA_IS_PLAYING = "isPlaying";
    public static final String EXTRA_ARTWORK_URL = "artworkUrl";
    public static final String EXTRA_POSITION_MS = "positionMs";
    public static final String EXTRA_DURATION_MS = "durationMs";

    public interface ActionListener {
        void onMediaAction(String action);
    }

    public static volatile ActionListener actionListener = null;
    public static volatile boolean isMediaActive = false;

    private MediaSession mediaSession;
    private PowerManager.WakeLock wakeLock;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;

    private Bitmap fallbackArt;
    private Bitmap currentArtwork;
    private String loadedArtworkUrl = "";
    private final ExecutorService artworkExecutor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private String currentTitle = "BARGARAY";
    private String currentArtist = "";
    private boolean currentIsPlaying = false;
    private long currentPositionMs = 0L;
    private long currentDurationMs = 0L;

    private final AudioManager.OnAudioFocusChangeListener focusChangeListener = focusChange -> {
        if (focusChange == AudioManager.AUDIOFOCUS_LOSS
            || focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            currentIsPlaying = false;
            dispatchAction("pause");
            updateWakeLock(false);
            updateForeground();
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        audioManager = (AudioManager) getSystemService(AUDIO_SERVICE);

        // Load real PNG drawable so lock-screen art is never null (adaptive XML mipmap returns null)
        int artResId = getResources().getIdentifier("bargaray_art", "drawable", getPackageName());
        if (artResId != 0) {
            fallbackArt = BitmapFactory.decodeResource(getResources(), artResId);
        }
        if (fallbackArt == null) {
            fallbackArt = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
        }
        currentArtwork = fallbackArt;

        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "BARGARAY::MediaPlayback");
            wakeLock.setReferenceCounted(false);
        }

        mediaSession = new MediaSession(this, "BARGARAYMediaSession");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                dispatchAction("play");
            }

            @Override
            public void onPause() {
                dispatchAction("pause");
            }

            @Override
            public void onSkipToNext() {
                dispatchAction("next");
            }

            @Override
            public void onSkipToPrevious() {
                dispatchAction("previous");
            }

            @Override
            public void onStop() {
                dispatchAction("stop");
                stopPlaybackService();
            }
        });
        mediaSession.setActive(true);
    }

    private void dispatchAction(String action) {
        ActionListener listener = actionListener;
        if (listener != null) {
            listener.onMediaAction(action);
        }
    }

    private void requestAudioFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (focusRequest == null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build();
                    focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(attrs)
                        .setOnAudioFocusChangeListener(focusChangeListener)
                        .build();
                }
                audioManager.requestAudioFocus(focusRequest);
            } else {
                audioManager.requestAudioFocus(
                    focusChangeListener,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN
                );
            }
        } catch (Exception ignored) {
            // Ignore audio focus restrictions
        }
    }

    private void abandonAudioFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            } else {
                audioManager.abandonAudioFocus(focusChangeListener);
            }
        } catch (Exception ignored) {
            // Ignore
        }
    }

    private void fetchArtworkIfNeeded(String artworkUrl) {
        if (artworkUrl == null || artworkUrl.trim().isEmpty()) {
            loadedArtworkUrl = "";
            currentArtwork = fallbackArt;
            return;
        }
        String trimmed = artworkUrl.trim();
        if (trimmed.equals(loadedArtworkUrl)) {
            return;
        }
        if (!trimmed.startsWith("https://")) {
            return;
        }
        loadedArtworkUrl = trimmed;
        currentArtwork = fallbackArt;

        artworkExecutor.execute(() -> {
            HttpURLConnection conn = null;
            InputStream stream = null;
            try {
                URL url = new URL(trimmed);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setDoInput(true);
                conn.connect();
                if (conn.getResponseCode() >= 200 && conn.getResponseCode() < 300) {
                    stream = conn.getInputStream();
                    Bitmap decoded = BitmapFactory.decodeStream(stream);
                    if (decoded != null && trimmed.equals(loadedArtworkUrl)) {
                        mainHandler.post(() -> {
                            currentArtwork = decoded;
                            if (isMediaActive) {
                                updateForeground();
                            }
                        });
                    }
                }
            } catch (Exception ignored) {
                // Keep fallback artwork
            } finally {
                try {
                    if (stream != null) stream.close();
                } catch (Exception ignored) {
                }
                if (conn != null) conn.disconnect();
            }
        });
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_STICKY;
        }
        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            dispatchAction("stop");
            stopPlaybackService();
            return START_NOT_STICKY;
        }
        if (ACTION_NEXT.equals(action)) {
            dispatchAction("next");
            return START_STICKY;
        }
        if (ACTION_PREV.equals(action)) {
            dispatchAction("previous");
            return START_STICKY;
        }
        if (ACTION_PLAY.equals(action)) {
            currentIsPlaying = true;
            requestAudioFocus();
            updateWakeLock(true);
            dispatchAction("play");
            updateForeground();
            return START_STICKY;
        }
        if (ACTION_PAUSE.equals(action)) {
            currentIsPlaying = false;
            updateWakeLock(false);
            dispatchAction("pause");
            updateForeground();
            return START_STICKY;
        }
        if (ACTION_TOGGLE.equals(action)) {
            currentIsPlaying = !currentIsPlaying;
            if (currentIsPlaying) {
                requestAudioFocus();
            }
            updateWakeLock(currentIsPlaying);
            dispatchAction(currentIsPlaying ? "play" : "pause");
            updateForeground();
            return START_STICKY;
        }

        String title = intent.getStringExtra(EXTRA_TITLE);
        String artist = intent.getStringExtra(EXTRA_ARTIST);
        String artworkUrl = intent.getStringExtra(EXTRA_ARTWORK_URL);
        if (title != null && !title.isEmpty()) {
            currentTitle = title;
        }
        if (artist != null) {
            currentArtist = artist;
        }
        if (intent.hasExtra(EXTRA_POSITION_MS)) {
            currentPositionMs = Math.max(0L, intent.getLongExtra(EXTRA_POSITION_MS, 0L));
        }
        if (intent.hasExtra(EXTRA_DURATION_MS)) {
            currentDurationMs = Math.max(0L, intent.getLongExtra(EXTRA_DURATION_MS, 0L));
        }
        currentIsPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, currentIsPlaying);
        isMediaActive = true;

        if (currentIsPlaying) {
            requestAudioFocus();
        }
        updateWakeLock(currentIsPlaying);
        fetchArtworkIfNeeded(artworkUrl);
        updateForeground();
        return START_STICKY;
    }

    private void updateWakeLock(boolean playing) {
        try {
            if (wakeLock == null) return;
            if (playing && !wakeLock.isHeld()) {
                wakeLock.acquire(4 * 60 * 60 * 1000L);
            } else if (!playing && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
            // Ignore wake lock errors on restricted devices
        }
    }

    private void updateForeground() {
        updateMediaSessionState();
        Notification notification = buildNotification();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                );
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (Exception ignored) {
            try {
                startForeground(NOTIFICATION_ID, notification);
            } catch (Exception ignored2) {
                // Ignore if OS denies foreground promotion
            }
        }
    }

    private void updateMediaSessionState() {
        if (mediaSession == null) return;
        MediaMetadata.Builder meta = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist.isEmpty() ? "BARGARAY" : currentArtist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "BARGARAY");
        if (currentDurationMs > 0L) {
            meta.putLong(MediaMetadata.METADATA_KEY_DURATION, currentDurationMs);
        }
        Bitmap art = currentArtwork != null ? currentArtwork : fallbackArt;
        if (art != null) {
            meta.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
        }
        mediaSession.setMetadata(meta.build());

        long actions = PlaybackState.ACTION_PLAY
            | PlaybackState.ACTION_PAUSE
            | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_NEXT
            | PlaybackState.ACTION_SKIP_TO_PREVIOUS
            | PlaybackState.ACTION_STOP;
        int state = currentIsPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
        long pos = currentDurationMs > 0L ? currentPositionMs : PlaybackState.PLAYBACK_POSITION_UNKNOWN;
        PlaybackState playbackState = new PlaybackState.Builder()
            .setActions(actions)
            .setState(state, pos, currentIsPlaying ? 1.0f : 0.0f)
            .build();
        mediaSession.setPlaybackState(playbackState);
    }

    private PendingIntent makeServiceAction(String action, int requestCode) {
        Intent intent = new Intent(this, MediaPlaybackService.class);
        intent.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getService(this, requestCode, intent, flags);
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(this, 100, openIntent, flags);

        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            builder = new Notification.Builder(this, CHANNEL_ID);
        } else {
            builder = new Notification.Builder(this);
        }

        int playPauseIcon = currentIsPlaying
            ? android.R.drawable.ic_media_pause
            : android.R.drawable.ic_media_play;
        String playPauseLabel = currentIsPlaying ? "ڕاوەستان" : "لێدان";

        Notification.Action prevAction = new Notification.Action.Builder(
            android.R.drawable.ic_media_previous,
            "بەری",
            makeServiceAction(ACTION_PREV, 101)
        ).build();

        Notification.Action playPauseAction = new Notification.Action.Builder(
            playPauseIcon,
            playPauseLabel,
            makeServiceAction(currentIsPlaying ? ACTION_PAUSE : ACTION_PLAY, 102)
        ).build();

        Notification.Action nextAction = new Notification.Action.Builder(
            android.R.drawable.ic_media_next,
            "دیڤدا",
            makeServiceAction(ACTION_NEXT, 103)
        ).build();

        Notification.Action stopAction = new Notification.Action.Builder(
            android.R.drawable.ic_menu_close_clear_cancel,
            "گرتن",
            makeServiceAction(ACTION_STOP, 104)
        ).build();

        Notification.MediaStyle style = new Notification.MediaStyle()
            .setMediaSession(mediaSession.getSessionToken())
            .setShowActionsInCompactView(0, 1, 2);

        builder
            .setContentTitle(currentTitle)
            .setContentText(currentArtist.isEmpty() ? "BARGARAY" : currentArtist)
            .setSubText("BARGARAY")
            .setSmallIcon(android.R.drawable.stat_sys_headset)
            .setContentIntent(contentIntent)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(currentIsPlaying)
            .setShowWhen(false)
            .setStyle(style)
            .addAction(prevAction)
            .addAction(playPauseAction)
            .addAction(nextAction)
            .addAction(stopAction);

        Bitmap art = currentArtwork != null ? currentArtwork : fallbackArt;
        if (art != null) {
            builder.setLargeIcon(art);
        }

        return builder.build();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "لێدانا سترانان - BARGARAY",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("کۆنترۆلا سترانان د باکگراوندی دا");
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private void stopPlaybackService() {
        isMediaActive = false;
        abandonAudioFocus();
        updateWakeLock(false);
        stopForeground(true);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        isMediaActive = false;
        abandonAudioFocus();
        updateWakeLock(false);
        artworkExecutor.shutdownNow();
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
