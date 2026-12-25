package com.bargaray.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MediaControls")
public class MediaControlsPlugin extends Plugin {
    private static final int REQ_POST_NOTIFICATIONS = 1401;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        MediaPlaybackService.actionListener = action -> mainHandler.post(() -> {
            JSObject payload = new JSObject();
            payload.put("action", action);
            notifyListeners("mediaAction", payload);
        });
    }

    @Override
    protected void handleOnDestroy() {
        MediaPlaybackService.actionListener = null;
        super.handleOnDestroy();
    }

    private void ensureNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getActivity() != null) {
            if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    getActivity(),
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_POST_NOTIFICATIONS
                );
            }
        }
    }

    @PluginMethod
    public void updateState(PluginCall call) {
        String title = call.getString("title", "BARGARAY");
        String artist = call.getString("artist", "");
        String artworkUrl = call.getString("artworkUrl", "");
        boolean isPlaying = Boolean.TRUE.equals(call.getBoolean("isPlaying", false));
        long positionMs = call.getDouble("positionMs", 0.0).longValue();
        long durationMs = call.getDouble("durationMs", 0.0).longValue();

        if (isPlaying) {
            ensureNotificationPermission();
        }

        Intent intent = new Intent(getContext(), MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_UPDATE);
        intent.putExtra(MediaPlaybackService.EXTRA_TITLE, title);
        intent.putExtra(MediaPlaybackService.EXTRA_ARTIST, artist);
        intent.putExtra(MediaPlaybackService.EXTRA_ARTWORK_URL, artworkUrl);
        intent.putExtra(MediaPlaybackService.EXTRA_POSITION_MS, positionMs);
        intent.putExtra(MediaPlaybackService.EXTRA_DURATION_MS, durationMs);
        intent.putExtra(MediaPlaybackService.EXTRA_IS_PLAYING, isPlaying);

        try {
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (Exception e) {
            call.resolve();
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            Intent intent = new Intent(getContext(), MediaPlaybackService.class);
            intent.setAction(MediaPlaybackService.ACTION_STOP);
            getContext().stopService(intent);
            MediaPlaybackService.isMediaActive = false;
        } catch (Exception ignored) {
            // Ignore cleanup failure
        }
        call.resolve();
    }
}
