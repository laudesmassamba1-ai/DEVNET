package app.devnet;

import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import org.json.JSONObject;

/**
 * La veille : appels et messages quand l'application est fermée.
 *
 * Le membre l'active avec les notifications. Tant que l'application est à
 * l'écran, la page s'en charge et le service ne demande rien.
 */
public final class WatchService extends Service {
    private static final long AWAKE_MS = 20_000;
    private static final long ASLEEP_MS = 45_000;
    private static final long REFUSED_MS = 15 * 60_000;

    private HandlerThread thread;
    private Handler clock;
    private String ringing = "";

    static SharedPreferences memory(Context context) {
        return context.getSharedPreferences("veille", MODE_PRIVATE);
    }

    static boolean wanted(Context context) {
        return memory(context).getBoolean("active", false);
    }

    static void set(Context context, boolean on) {
        memory(context).edit().putBoolean("active", on).apply();
        if (on) start(context);
        else context.stopService(new Intent(context, WatchService.class));
    }

    static void start(Context context) {
        try {
            context.startForegroundService(new Intent(context, WatchService.class));
        } catch (RuntimeException refused) {
            // Android refuse parfois un démarrage en arrière-plan : on reprend à la prochaine ouverture.
        }
    }

    @Override
    public void onCreate() {
        Alerts.channels(this);
        Notification note = Alerts.running(this, "DevNet veille", "Tes appels et messages arrivent ici.");
        if (Build.VERSION.SDK_INT >= 34) startForeground(Alerts.WATCH, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(Alerts.WATCH, note);
        thread = new HandlerThread("veille");
        thread.start();
        clock = new Handler(thread.getLooper());
        clock.post(this::look);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        return START_STICKY;
    }

    private void look() {
        long next = getSystemService(PowerManager.class).isInteractive() ? AWAKE_MS : ASLEEP_MS;
        if (!MainActivity.visible) {
            try {
                String text = Site.ask(this, "/api/native/veille", null);
                if (text == null) next = REFUSED_MS;
                else read(new JSONObject(text));
            } catch (Exception offline) {
                next = ASLEEP_MS;
            }
        } else if (!ringing.isEmpty()) {
            ringing = "";
            Alerts.manager(this).cancel(Alerts.CALL);
        }
        clock.postDelayed(this::look, ringing.isEmpty() ? next : 3_000);
    }

    private void read(JSONObject state) {
        JSONObject call = state.optJSONObject("call");
        String id = call == null ? "" : call.optString("id");
        if (!id.equals(ringing)) {
            ringing = id;
            if (call == null) Alerts.manager(this).cancel(Alerts.CALL);
            else Alerts.call(this, id, call.optString("title"), call.optBoolean("video"), call.optString("url", "/messages"));
        }
        JSONObject news = state.optJSONObject("news");
        if (news == null) return;
        String last = news.optString("id");
        SharedPreferences memory = memory(this);
        String known = memory.getString("derniere", null);
        if (last.equals(known)) return;
        memory.edit().putString("derniere", last).apply();
        // La première lecture ne dit rien : ces nouvelles étaient déjà là.
        if (known == null) return;
        Alerts.note(this, news.optBoolean("message"), news.optString("title"), news.optString("body"),
            news.optString("url", "/notifications"), news.optBoolean("message") ? "message" : "activite", state.optInt("unread"));
    }

    @Override
    public void onDestroy() {
        thread.quitSafely();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
