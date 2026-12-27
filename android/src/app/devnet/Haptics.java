package app.devnet;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.VibrationEffect.Composition;
import android.os.Vibrator;
import android.os.VibratorManager;

/**
 * Les sensations de `lib/haptics.ts`, rendues par le moteur du téléphone.
 *
 * Un moteur récent sait jouer des primitives (un tic, un clic, un coup sourd,
 * une montée) : on les compose. Un moteur plus simple reçoit une onde dont on
 * règle durée et force.
 */
final class Haptics {
    private final Vibrator motor;
    private final boolean composes;

    Haptics(Context context) {
        motor = Build.VERSION.SDK_INT >= 31
            ? context.getSystemService(VibratorManager.class).getDefaultVibrator()
            : (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        composes = Build.VERSION.SDK_INT >= 30 && motor.areAllPrimitivesSupported(
            Composition.PRIMITIVE_CLICK, Composition.PRIMITIVE_TICK,
            Composition.PRIMITIVE_QUICK_RISE, Composition.PRIMITIVE_QUICK_FALL);
    }

    void play(String kind) {
        if (motor == null || !motor.hasVibrator()) return;
        send(composes ? composed(kind) : wave(kind));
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
            motor.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH));
        } else {
            motor.vibrate(effect, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).build());
        }
    }

    private VibrationEffect composed(String kind) {
        int click = Composition.PRIMITIVE_CLICK;
        int tick = Composition.PRIMITIVE_TICK;
        int rise = Composition.PRIMITIVE_QUICK_RISE;
        int fall = Composition.PRIMITIVE_QUICK_FALL;
        int thud = Build.VERSION.SDK_INT >= 31 && motor.areAllPrimitivesSupported(Composition.PRIMITIVE_THUD)
            ? Composition.PRIMITIVE_THUD : click;
        Composition out = VibrationEffect.startComposition();
        switch (kind) {
            case "select": return out.addPrimitive(tick, .35f).compose();
            case "medium": return out.addPrimitive(click, .6f).compose();
            case "heavy": return out.addPrimitive(click, 1f).addPrimitive(thud, .7f, 12).compose();
            case "success": return out.addPrimitive(tick, .5f).addPrimitive(click, .9f, 80).compose();
            case "warning": return out.addPrimitive(click, .6f).addPrimitive(click, .6f, 110).compose();
            case "error": return out.addPrimitive(click, .8f).addPrimitive(click, .8f, 60).addPrimitive(thud, 1f, 70).compose();
            case "rise": return out.addPrimitive(rise, .7f).addPrimitive(tick, .6f, 20).compose();
            case "connect": return out.addPrimitive(rise, .6f).addPrimitive(click, 1f, 30).compose();
            case "end": return out.addPrimitive(click, .8f).addPrimitive(fall, .7f, 30).compose();
            default: return out.addPrimitive(tick, .8f).compose();
        }
    }

    private static VibrationEffect wave(String kind) {
        switch (kind) {
            case "select": return VibrationEffect.createOneShot(8, 60);
            case "medium": return VibrationEffect.createOneShot(18, 150);
            case "heavy": return VibrationEffect.createOneShot(32, 255);
            case "success": return waves(new long[] {0, 12, 70, 22}, new int[] {0, 90, 0, 210});
            case "warning": return waves(new long[] {0, 22, 90, 22}, new int[] {0, 160, 0, 160});
            case "error": return waves(new long[] {0, 26, 50, 26, 50, 42}, new int[] {0, 190, 0, 190, 0, 255});
            case "rise": return waves(new long[] {0, 16, 16, 16, 18}, new int[] {0, 40, 90, 150, 220});
            case "connect": return waves(new long[] {0, 20, 40, 34}, new int[] {0, 90, 0, 255});
            case "end": return waves(new long[] {0, 34, 24, 24, 24}, new int[] {0, 220, 130, 70, 30});
            default: return VibrationEffect.createOneShot(11, 100);
        }
    }

    private static VibrationEffect waves(long[] times, int[] strengths) {
        return VibrationEffect.createWaveform(times, strengths, -1);
    }
}
