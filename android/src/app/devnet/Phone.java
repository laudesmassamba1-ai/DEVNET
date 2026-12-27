package app.devnet;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import java.io.IOException;

/** Le son du téléphone : sonnerie, écouteur, haut-parleur, écran éteint à l'oreille. */
final class Phone {
    private final Context context;
    private final Haptics haptics;
    private final AudioManager audio;
    private final PowerManager.WakeLock ear;
    private MediaPlayer bell;

    Phone(Context context, Haptics haptics) {
        this.context = context;
        this.haptics = haptics;
        audio = context.getSystemService(AudioManager.class);
        PowerManager power = context.getSystemService(PowerManager.class);
        ear = power.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)
            ? power.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "devnet:oreille") : null;
    }

    /** Sonne au volume des appels, et respecte le mode silencieux ou vibreur. */
    void ring(boolean on) {
        if (bell != null) {
            bell.release();
            bell = null;
        }
        haptics.stop();
        if (!on) return;
        int mode = audio.getRingerMode();
        if (mode != AudioManager.RINGER_MODE_SILENT) haptics.ring();
        if (mode != AudioManager.RINGER_MODE_NORMAL) return;
        bell = new MediaPlayer();
        try {
            bell.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            bell.setDataSource(context, Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.appel));
            bell.setLooping(true);
            bell.prepare();
            bell.start();
        } catch (IOException silent) {
            bell.release();
            bell = null;
        }
    }

    /** Un appel passe par l'écouteur ; vidéo et direct par le haut-parleur, sauf casque branché. */
    void begin(String what) {
        end();
        if (what.isEmpty() || what.equals("direct")) return;
        audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
        speaker(what.equals("video"));
    }

    void end() {
        if (ear != null && ear.isHeld()) ear.release();
        if (audio.getMode() != AudioManager.MODE_IN_COMMUNICATION) return;
        if (Build.VERSION.SDK_INT >= 31) audio.clearCommunicationDevice();
        else audio.setSpeakerphoneOn(false);
        audio.setMode(AudioManager.MODE_NORMAL);
    }

    void speaker(boolean loud) {
        boolean headset = headset();
        if (Build.VERSION.SDK_INT >= 31) {
            int wanted = loud ? AudioDeviceInfo.TYPE_BUILTIN_SPEAKER : AudioDeviceInfo.TYPE_BUILTIN_EARPIECE;
            audio.clearCommunicationDevice();
            if (!headset) {
                for (AudioDeviceInfo device : audio.getAvailableCommunicationDevices()) {
                    if (device.getType() == wanted) audio.setCommunicationDevice(device);
                }
            }
        } else {
            audio.setSpeakerphoneOn(loud && !headset);
        }
        if (ear == null) return;
        boolean close = !loud && !headset && audio.getMode() == AudioManager.MODE_IN_COMMUNICATION;
        if (close && !ear.isHeld()) ear.acquire(4 * 60 * 60_000L);
        if (!close && ear.isHeld()) ear.release();
    }

    private boolean headset() {
        for (AudioDeviceInfo device : audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            switch (device.getType()) {
                case AudioDeviceInfo.TYPE_WIRED_HEADSET:
                case AudioDeviceInfo.TYPE_WIRED_HEADPHONES:
                case AudioDeviceInfo.TYPE_BLUETOOTH_SCO:
                case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP:
                case AudioDeviceInfo.TYPE_USB_HEADSET:
                case 26: // casque Bluetooth LE
                    return true;
                default:
            }
        }
        return false;
    }
}
