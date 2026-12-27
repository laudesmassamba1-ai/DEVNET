package app.devnet;

import android.app.Activity;
import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.DisplayMetrics;
import android.view.Display;
import java.io.ByteArrayOutputStream;

/**
 * Un appel, un direct ou un partage d'écran en cours.
 *
 * Android coupe le micro et la caméra d'une application cachée ; ce service les
 * garde, avec sa notification. Il filme aussi l'écran et tient la dernière
 * image prête pour la page (`pont.js`).
 */
public final class SessionService extends Service {
    private static final int LONG_SIDE = 1600;
    private static final long FRAME_MS = 38;
    private static final Object LOCK = new Object();

    private static byte[] frame;
    private static int turn;
    static volatile boolean filming;
    private static SessionService live;

    private HandlerThread thread;
    private Handler lens;
    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private Bitmap canvas;
    private long shot;

    static void hold(Context context, String what) {
        if (what.isEmpty()) {
            if (!filming) context.stopService(new Intent(context, SessionService.class));
            return;
        }
        Intent intent = new Intent(context, SessionService.class).putExtra("quoi", what);
        try {
            context.startForegroundService(intent);
        } catch (RuntimeException refused) {
            // Permission de micro absente ou application déjà cachée : l'appel continue tant qu'elle est ouverte.
        }
    }

    /** La page a fini de partager ; l'appel, lui, peut continuer. */
    static void endFilm(Context context, String held) {
        SessionService service = live;
        if (service != null) service.stopFilm();
        hold(context, held);
    }

    static void film(Context context, int code, Intent consent) {
        context.startForegroundService(new Intent(context, SessionService.class).putExtra("code", code).putExtra("accord", consent));
    }

    /** Attend une image plus récente que `seen` ; `null` si l'écran n'a pas bougé. */
    static byte[] next(int[] seen) {
        synchronized (LOCK) {
            try {
                if (filming && turn == seen[0]) LOCK.wait(500);
            } catch (InterruptedException stopped) {
                Thread.currentThread().interrupt();
            }
            if (turn == seen[0]) return null;
            seen[0] = turn;
            return frame;
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        String what = intent == null ? "" : intent.getStringExtra("quoi");
        Intent consent = intent == null ? null : intent.getParcelableExtra("accord");
        live = this;
        int types = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
        if (Build.VERSION.SDK_INT >= 30) {
            if (checkSelfPermission("android.permission.RECORD_AUDIO") == PackageManager.PERMISSION_GRANTED) types |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            if (checkSelfPermission("android.permission.CAMERA") == PackageManager.PERMISSION_GRANTED) types |= ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA;
        }
        if (consent != null || filming) types |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
        String title = consent != null || filming ? "Tu partages ton écran" : "direct".equals(what) ? "Direct en cours" : "Appel en cours";
        show(title, "Touche pour revenir dans DevNet.", types);
        if (consent != null) film(intent.getIntExtra("code", Activity.RESULT_CANCELED), consent);
        return START_NOT_STICKY;
    }

    private void show(String title, String text, int types) {
        Alerts.channels(this);
        Notification note = Alerts.running(this, title, text);
        if (Build.VERSION.SDK_INT < 29) {
            startForeground(Alerts.SESSION, note);
            return;
        }
        try {
            startForeground(Alerts.SESSION, note, types);
        } catch (RuntimeException refused) {
            // Micro ou caméra refusés à une application cachée : le son, lui, reste permis.
            startForeground(Alerts.SESSION, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        }
    }

    private void film(int code, Intent consent) {
        stopFilm();
        thread = new HandlerThread("ecran");
        thread.start();
        lens = new Handler(thread.getLooper());
        projection = getSystemService(MediaProjectionManager.class).getMediaProjection(code, consent);
        if (projection == null) {
            MainActivity.shareStopped();
            return;
        }
        MediaProjection mine = projection;
        projection.registerCallback(new MediaProjection.Callback() {
            @Override
            public void onStop() {
                if (projection != mine) return;
                stopFilm();
                MainActivity.shareStopped();
            }
        }, new Handler(getMainLooper()));
        filming = true;
        int[] size = size();
        reader = open(size);
        display = projection.createVirtualDisplay("DevNet", size[0], size[1], size[2],
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.getSurface(), null, lens);
        MainActivity.shareStarted(size[0], size[1]);
    }

    private int[] size() {
        DisplayMetrics screen = new DisplayMetrics();
        getSystemService(DisplayManager.class).getDisplay(Display.DEFAULT_DISPLAY).getRealMetrics(screen);
        float scale = Math.min(1f, (float) LONG_SIDE / Math.max(screen.widthPixels, screen.heightPixels));
        return new int[] {
            Math.round(screen.widthPixels * scale / 2) * 2, Math.round(screen.heightPixels * scale / 2) * 2, screen.densityDpi,
        };
    }

    private ImageReader open(int[] size) {
        ImageReader next = ImageReader.newInstance(size[0], size[1], PixelFormat.RGBA_8888, 3);
        next.setOnImageAvailableListener(this::develop, lens);
        return next;
    }

    /** L'écran a tourné : l'image prend la nouvelle forme sans redemander l'accord. */
    @Override
    public void onConfigurationChanged(Configuration change) {
        if (display == null) return;
        lens.post(() -> {
            if (display == null) return;
            int[] size = size();
            if (reader.getWidth() == size[0] && reader.getHeight() == size[1]) return;
            ImageReader old = reader;
            reader = open(size);
            display.resize(size[0], size[1], size[2]);
            display.setSurface(reader.getSurface());
            old.close();
        });
    }

    private void develop(ImageReader source) {
        try (Image image = source.acquireLatestImage()) {
            if (image == null) return;
            long now = System.currentTimeMillis();
            if (now - shot < FRAME_MS) return;
            shot = now;
            Image.Plane plane = image.getPlanes()[0];
            // Chaque ligne peut dépasser l'image : on lit large, puis on coupe.
            int wide = plane.getRowStride() / plane.getPixelStride();
            if (canvas == null || canvas.getWidth() != wide || canvas.getHeight() != image.getHeight()) {
                canvas = Bitmap.createBitmap(wide, image.getHeight(), Bitmap.Config.ARGB_8888);
            }
            canvas.copyPixelsFromBuffer(plane.getBuffer());
            Bitmap cut = wide == image.getWidth() ? canvas : Bitmap.createBitmap(canvas, 0, 0, image.getWidth(), image.getHeight());
            ByteArrayOutputStream out = new ByteArrayOutputStream(160_000);
            cut.compress(Bitmap.CompressFormat.JPEG, 82, out);
            synchronized (LOCK) {
                frame = out.toByteArray();
                turn += 1;
                LOCK.notifyAll();
            }
        } catch (IllegalStateException closed) {
            // La surface a changé pendant la lecture : l'image suivante arrive.
        }
    }

    private void stopFilm() {
        filming = false;
        synchronized (LOCK) {
            frame = null;
            LOCK.notifyAll();
        }
        if (display != null) display.release();
        if (reader != null) reader.close();
        display = null;
        reader = null;
        MediaProjection old = projection;
        projection = null;
        if (old != null) old.stop();
        if (thread != null) thread.quitSafely();
        thread = null;
    }

    @Override
    public void onDestroy() {
        live = null;
        stopFilm();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
