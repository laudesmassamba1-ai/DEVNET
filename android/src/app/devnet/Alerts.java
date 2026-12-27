package app.devnet;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Person;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

/** Les notifications : un canal par famille, chacun avec le son de DevNet. */
final class Alerts {
    static final String CALLS = "appels";
    static final String MESSAGES = "messages";
    static final String NEWS = "activite";
    static final String QUIET = "discret";
    static final int SESSION = 1;
    static final int WATCH = 2;
    static final int CALL = 3;
    static final int NOTE = 4;

    /** Prouve qu'une réponse vient bien de notre notification. */
    static final String TOKEN = java.util.UUID.randomUUID().toString();

    private Alerts() {}

    static NotificationManager manager(Context context) {
        return context.getSystemService(NotificationManager.class);
    }

    static void channels(Context context) {
        make(context, CALLS, "Appels", NotificationManager.IMPORTANCE_HIGH, R.raw.appel, AudioAttributes.USAGE_NOTIFICATION_RINGTONE,
            new long[] {0, 420, 180, 420, 180, 700});
        make(context, MESSAGES, "Messages", NotificationManager.IMPORTANCE_HIGH, R.raw.message, AudioAttributes.USAGE_NOTIFICATION,
            new long[] {0, 14, 70, 26});
        make(context, NEWS, "Activité", NotificationManager.IMPORTANCE_DEFAULT, R.raw.alerte, AudioAttributes.USAGE_NOTIFICATION,
            new long[] {0, 18});
        NotificationChannel quiet = new NotificationChannel(QUIET, "En cours", NotificationManager.IMPORTANCE_LOW);
        quiet.setDescription("Appel, direct ou partage d'écran en cours");
        quiet.setShowBadge(false);
        manager(context).createNotificationChannel(quiet);
    }

    private static void make(Context context, String id, String name, int importance, int sound, int usage, long[] vibration) {
        NotificationChannel channel = new NotificationChannel(id, name, importance);
        channel.setSound(Uri.parse("android.resource://" + context.getPackageName() + "/" + sound),
            new AudioAttributes.Builder().setUsage(usage).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        channel.enableVibration(true);
        channel.setVibrationPattern(vibration);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        manager(context).createNotificationChannel(channel);
    }

    static PendingIntent open(Context context, String path, int code) {
        Intent intent = new Intent(context, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("https://" + context.getString(R.string.host) + path))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Notification.Builder base(Context context, String channel) {
        return new Notification.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_mark)
            .setColor(context.getColor(R.color.ember));
    }

    static Notification running(Context context, String title, String text) {
        return base(context, QUIET).setContentTitle(title).setContentText(text)
            .setContentIntent(open(context, "", 10)).setOngoing(true).build();
    }

    static void note(Context context, boolean message, String title, String body, String path, String tag, int unread) {
        Notification.Builder note = base(context, message ? MESSAGES : NEWS)
            .setContentTitle(title).setContentText(body)
            .setCategory(message ? Notification.CATEGORY_MESSAGE : Notification.CATEGORY_SOCIAL)
            .setContentIntent(open(context, path, tag.hashCode())).setAutoCancel(true);
        if (unread > 0) note.setNumber(unread);
        manager(context).notify(tag, NOTE, note.build());
    }

    /** Un appel entrant prend tout l'écran, téléphone verrouillé compris. */
    static void call(Context context, String id, String title, boolean video, String path) {
        PendingIntent show = open(context, path, 11);
        Intent accept = new Intent(context, MainActivity.class).setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("https://" + context.getString(R.string.host) + path))
            .putExtra("repondre", id).putExtra("jeton", TOKEN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent answer = PendingIntent.getActivity(context, 13, accept,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent refuse = PendingIntent.getBroadcast(context, 12,
            new Intent(context, CallReceiver.class).putExtra("id", id),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String text = video ? "Appel vidéo entrant" : "Appel audio entrant";
        Notification.Builder note = base(context, CALLS).setContentTitle(title).setContentText(text)
            .setCategory(Notification.CATEGORY_CALL).setOngoing(true).setTimeoutAfter(60_000)
            .setContentIntent(show).setFullScreenIntent(show, true);
        if (Build.VERSION.SDK_INT >= 31) {
            Person caller = new Person.Builder().setName(title).setImportant(true).build();
            note.setStyle(Notification.CallStyle.forIncomingCall(caller, refuse, answer));
        } else {
            note.addAction(new Notification.Action.Builder(null, "Refuser", refuse).build())
                .addAction(new Notification.Action.Builder(null, "Répondre", answer).build());
        }
        Notification built = note.build();
        // La sonnerie reprend jusqu'à ce qu'on réponde.
        built.flags |= Notification.FLAG_INSISTENT;
        manager(context).notify(CALL, built);
    }
}
