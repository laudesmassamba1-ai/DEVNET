package app.devnet;

import android.content.Context;
import android.webkit.CookieManager;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Une requête à DevNet avec la session de la page. Jamais ailleurs. */
final class Site {
    private Site() {}

    /** Le corps de la réponse, ou `null` si le serveur ne l'a pas donnée. */
    static String ask(Context context, String path, String body) throws IOException {
        String origin = "https://" + context.getString(R.string.host);
        String cookies = CookieManager.getInstance().getCookie(origin);
        if (cookies == null) return null;
        HttpURLConnection link = (HttpURLConnection) new URL(origin + path).openConnection();
        try {
            link.setConnectTimeout(12_000);
            link.setReadTimeout(12_000);
            link.setInstanceFollowRedirects(false);
            link.setRequestProperty("Cookie", cookies);
            link.setRequestProperty("Accept", "application/json");
            if (body != null) {
                link.setRequestMethod("POST");
                link.setDoOutput(true);
                link.setRequestProperty("Content-Type", "application/json");
                link.setRequestProperty("Origin", origin);
                link.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
            }
            if (link.getResponseCode() != 200) return null;
            try (InputStream in = link.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] part = new byte[4096];
                for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
                return out.toString("UTF-8");
            }
        } finally {
            link.disconnect();
        }
    }
}
