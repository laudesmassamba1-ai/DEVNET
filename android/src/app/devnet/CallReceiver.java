package app.devnet;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.io.IOException;

/** « Refuser », depuis la notification : l'appel s'arrête sans ouvrir l'application. */
public final class CallReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        Alerts.manager(context).cancel(Alerts.CALL);
        String id = intent.getStringExtra("id");
        if (id == null || !id.matches("[0-9a-fA-F-]{36}")) return;
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                Site.ask(context, "/api/calls/" + id, "{\"action\":\"decline\"}");
            } catch (IOException offline) {
                // Sans réseau, l'appel s'éteint seul au bout d'une minute.
            } finally {
                pending.finish();
            }
        }).start();
    }
}
