package app.devnet;

import android.webkit.WebResourceResponse;
import java.io.InputStream;

/**
 * La prochaine image de l'écran, attendue au moment où la page la lit.
 *
 * La réponse part tout de suite : le WebView traite ses requêtes l'une après
 * l'autre, et attendre avant de répondre retiendrait aussi l'appel en cours.
 */
final class ScreenStream extends InputStream {
    static final String PATH = "/__natif/image";
    private static final int[] SEEN = {0};

    private byte[] bytes;
    private int at;

    static WebResourceResponse answer() {
        WebResourceResponse response = new WebResourceResponse("image/jpeg", null, new ScreenStream());
        response.setResponseHeaders(java.util.Collections.singletonMap("Cache-Control", "no-store"));
        return response;
    }

    private void load() {
        if (bytes != null) return;
        synchronized (SEEN) {
            byte[] next = SessionService.next(SEEN);
            bytes = next == null ? new byte[0] : next;
        }
    }

    @Override
    public int read() {
        load();
        return at < bytes.length ? bytes[at++] & 0xff : -1;
    }

    @Override
    public int read(byte[] into, int from, int length) {
        load();
        if (at >= bytes.length) return -1;
        int part = Math.min(length, bytes.length - at);
        System.arraycopy(bytes, at, into, from, part);
        at += part;
        return part;
    }
}
