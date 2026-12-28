package app.devnet;

import android.webkit.JavascriptInterface;

/**
 * `window.DevNetNatif` : ce que la page peut demander au téléphone.
 *
 * Même contrat que `lib/native.ts`. Android appelle ces méthodes hors du fil
 * de l'interface ; tout ce qui touche l'écran y repasse par `run`.
 */
final class Bridge {
    private final MainActivity app;

    Bridge(MainActivity app) {
        this.app = app;
    }

    private void run(Runnable task) {
        app.runOnUiThread(task);
    }

    @JavascriptInterface
    public String version() {
        return MainActivity.VERSION;
    }

    @JavascriptInterface
    public String marges() {
        return app.edges();
    }

    @JavascriptInterface
    public void pleinEcran(boolean known) {
        run(() -> app.setEdgeToEdge(known));
    }

    @JavascriptInterface
    public void vibrer(String kind) {
        run(() -> app.haptics.play(kind));
    }

    @JavascriptInterface
    public void sonner(boolean on) {
        run(() -> app.phone.ring(on));
    }

    @JavascriptInterface
    public void tenir(String what) {
        run(() -> app.hold(what == null ? "" : what));
    }

    @JavascriptInterface
    public void hautParleur(boolean on) {
        run(() -> app.phone.speaker(on));
    }

    @JavascriptInterface
    public void barres(boolean dark) {
        run(() -> app.setBars(dark));
    }

    @JavascriptInterface
    public void badge(int count) {
        if (count <= 0) run(() -> app.clearNotes());
    }

    @JavascriptInterface
    public void notifier(String title, String body, String url, String tag) {
        String path = url != null && url.startsWith("/") && !url.startsWith("//") ? url : "/notifications";
        Alerts.note(app, path.startsWith("/messages") || path.startsWith("/groups"), title, body, path, tag == null ? "devnet" : tag, 0);
    }

    @JavascriptInterface
    public void ouvrir(String url) {
        run(() -> app.openOutside(url));
    }

    @JavascriptInterface
    public void veille(boolean on) {
        WatchService.set(app, on);
    }

    @JavascriptInterface
    public boolean veilleActive() {
        return WatchService.wanted(app);
    }

    @JavascriptInterface
    public boolean notificationsPermises() {
        return Alerts.manager(app).areNotificationsEnabled();
    }

    @JavascriptInterface
    public void demanderNotifications() {
        run(() -> app.askNotifications());
    }

    @JavascriptInterface
    public void partager(String title, String url) {
        run(() -> app.share(title, url));
    }

    @JavascriptInterface
    public String repondre() {
        return app.answering;
    }

    @JavascriptInterface
    public void enregistrer(String name, String type, String base64) {
        app.saveFile(name, type, base64);
    }

    @JavascriptInterface
    public void ecran(boolean on) {
        run(() -> app.shareScreen(on));
    }
}
