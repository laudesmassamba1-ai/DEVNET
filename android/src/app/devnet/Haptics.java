package app.devnet;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

/**
 * Les sensations de `lib/haptics.ts`, rendues par le moteur du téléphone.
 *
 * Une onde simple, avec sa durée et sa force : c'est la forme que tous les
 * moteurs rendent. Les primitives composées devenaient inaudibles sur
 * certains téléphones ; l'onde reste franche partout.
 */
final class Haptics {
    private final Vibrator motor;

    Haptics(Context context) {
        motor = Build.VERSION.SDK_INT >= 31
            ? context.getSystemService(VibratorManager.class).getDefaultVibrator()
            : (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
    }

    void play(String kind) {
        if (motor == null || !motor.hasVibrator()) return;
        try {
            send(wave(kind));
        } catch (RuntimeException ignored) {
            /* un moteur qui refuse l'effet ne doit pas couper la page */
        }
    }

    /** La sonnerie d'appel : deux longues, une respiration, tant qu'on ne décroche pas. */
    void ring() {
        if (motor == null || !motor.hasVibrator()) return;
        VibrationEffect effect = VibrationEffect.createWaveform(
            new long[] {0, 420, 180, 420, 180, 700, 2750}, new int[] {0, 255, 0, 255, 0, 200, 0}, 0);
        if (Build.VERSION.SDK_INT >= 33) {
            motor.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_RINGTONE));
        } else {
            motor.vibrate(effect, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
        }
    }

    void stop() {
        if (motor != null) motor.cancel();
    }

    private void send(VibrationEffect effect) {
        if (Build.VERSION.SDK_INT >= 33) {
            // USAGE_MEDIA : le systeme ne classe plus l'onde courte en retour
            // tactile, qu'il coupe quand « Vibrations au toucher » est eteint.
            motor.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_MEDIA));
        } else {
            motor.vibrate(effect, new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        }
    }

    private static VibrationEffect wave(String kind) {
        switch (kind) {
            case "select": return VibrationEffect.createOneShot(12, 120);
            case "light": return VibrationEffect.createOneShot(18, 160);
            case "medium": return VibrationEffect.createOneShot(32, 220);
            case "heavy": return VibrationEffect.createOneShot(55, 255);
            case "success": return waves(new long[] {0, 20, 80, 32}, new int[] {0, 140, 0, 230});
            case "warning": return waves(new long[] {0, 35, 100, 35}, new int[] {0, 190, 0, 190});
            case "error": return waves(new long[] {0, 40, 60, 40, 60, 55}, new int[] {0, 220, 0, 220, 0, 255});
            case "rise": return waves(new long[] {0, 20, 20, 20, 24}, new int[] {0, 80, 120, 180, 255});
            case "connect": return waves(new long[] {0, 28, 55, 45}, new int[] {0, 140, 0, 255});
            case "end": return waves(new long[] {0, 50, 30, 30, 30}, new int[] {0, 240, 150, 90, 40});
            default: return VibrationEffect.createOneShot(20, 160);
        }
    }

    private static VibrationEffect waves(long[] times, int[] strengths) {
        return VibrationEffect.createWaveform(times, strengths, -1);
    }
}
