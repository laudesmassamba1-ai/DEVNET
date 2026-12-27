package app.devnet;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Téléphone rallumé ou application mise à jour : la veille reprend si elle était active. */
public final class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (WatchService.wanted(context)) WatchService.start(context);
    }
}
