package app.devnet;

import android.Manifest;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.media.projection.MediaProjectionConfig;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

/** La fenêtre de DevNet : le site, bord à bord, avec ce que le téléphone sait faire en plus. */
public final class MainActivity extends Activity {
    static final String VERSION = "2.0.0";
    static volatile boolean visible;
    private static MainActivity current;

    private static final int ASK_MEDIA = 1;
    private static final int ASK_NOTES = 2;
    private static final int PICK_FILE = 3;
    private static final int PICK_SCREEN = 4;

    Haptics haptics;
    Phone phone;

    private String origin;
    private String bridge;
    private FrameLayout frame;
    private WebView web;
    private View cinema;
    private WebChromeClient.CustomViewCallback cinemaEnd;
    private PermissionRequest asking;
    private ValueCallback<Uri[]> picking;
    private Uri photo;
    private String held = "";
    private ImageView cover;
    private boolean edgeToEdge = true;
    private boolean darkBars = true;
    private volatile String edges = "[0,0,0,0]";
    private WindowInsets insets;
    volatile String answering = "";

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        current = this;
        origin = "https://" + getString(R.string.host);
        bridge = asset("pont.js");
        haptics = new Haptics(this);
        phone = new Phone(this, haptics);
        Alerts.channels(this);

        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        if (Build.VERSION.SDK_INT >= 28) {
            getWindow().getAttributes().layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setNavigationBarContrastEnforced(false);
            getWindow().setStatusBarContrastEnforced(false);
        }

        frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.ground));
        setContentView(frame);
        frame.setOnApplyWindowInsetsListener((view, next) -> {
            insets = next;
            layout();
            return next.consumeSystemWindowInsets();
        });
        // Le même logo que l'écran de lancement du système, jusqu'à la première image du site.
        cover = new ImageView(this);
        cover.setBackgroundColor(getColor(R.color.ground));
        cover.setImageResource(R.drawable.ic_splash);
        cover.setScaleType(ImageView.ScaleType.CENTER);
        frame.addView(cover, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        cover.postDelayed(this::uncover, 6_000);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }

        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return screenOrNull(request);
            }
        });
        build();
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(origin + destination(getIntent(), "/feed"));
        if (WatchService.wanted(this)) WatchService.start(this);
    }

    private void uncover() {
        ImageView old = cover;
        cover = null;
        if (old != null) old.animate().alpha(0f).setDuration(220).withEndAction(() -> frame.removeView(old));
    }

    /** Le site dans sa vue. Refait à neuf si Android a repris la mémoire de la page. */
    private void build() {
        web = new WebView(this) {
            @Override
            protected void onWindowVisibilityChanged(int state) {
                // En appel ou en direct, la page continue de tourner derrière les autres applications.
                super.onWindowVisibilityChanged(held.isEmpty() ? state : View.VISIBLE);
            }
        };
        web.setBackgroundColor(getColor(R.color.ground));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " DevNetAndroid/" + VERSION);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.addJavascriptInterface(new Bridge(this), "DevNetNatif");
        web.setWebViewClient(new Page());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener((url, agent, disposition, type, size) -> {
            if (ours(Uri.parse(url))) Files.download(this, url, agent, disposition, type);
            else openOutside(url);
        });
        frame.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private boolean ours(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && getString(R.string.host).equals(uri.getHost());
    }

    private WebResourceResponse screenOrNull(WebResourceRequest request) {
        return ours(request.getUrl()) && ScreenStream.PATH.equals(request.getUrl().getPath()) ? ScreenStream.answer() : null;
    }

    private String asset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] part = new byte[8192];
            for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
            return out.toString("UTF-8");
        } catch (IOException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    // ── D'où l'on vient ──

    /** L'écran demandé par une notification, un raccourci, un lien ou un partage. */
    private String destination(Intent intent, String fallback) {
        if (intent == null) return fallback;
        if (Intent.ACTION_SEND.equals(intent.getAction())) {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            String title = intent.getStringExtra(Intent.EXTRA_SUBJECT);
            return "/feed?compose=1&titre=" + Uri.encode(title == null ? "" : title) + "&texte=" + Uri.encode(text == null ? "" : text);
        }
        if (Alerts.TOKEN.equals(intent.getStringExtra("jeton"))) answering = intent.getStringExtra("repondre");
        Uri uri = intent.getData();
        if (!ours(uri) || uri.getPath() == null || uri.getPath().isEmpty()) return fallback;
        if (uri.getQueryParameter("call") != null) overLock(true);
        return uri.getEncodedPath() + (uri.getEncodedQuery() == null ? "" : "?" + uri.getEncodedQuery());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String path = destination(intent, null);
        if (path == null) return;
        // La page change d'écran elle-même ; sinon on la charge.
        web.evaluateJavascript("!window.dispatchEvent(new CustomEvent('devnet:ouvrir',{detail:" + JSONObject.quote(path) + ",cancelable:true}))",
            done -> { if (!"true".equals(done)) web.loadUrl(origin + path); });
    }

    /** Un appel s'affiche par-dessus l'écran verrouillé, le temps de l'appel. */
    private void overLock(boolean on) {
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(on);
            setTurnScreenOn(on);
        }
    }

    // ── Bords de l'écran ──

    String edges() {
        return edges;
    }

    void setEdgeToEdge(boolean known) {
        edgeToEdge = known;
        layout();
    }

    private void layout() {
        if (insets == null) return;
        int top;
        int right;
        int bottom;
        int left;
        int keyboard;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            top = bars.top;
            right = bars.right;
            bottom = bars.bottom;
            left = bars.left;
            keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom;
        } else {
            top = insets.getSystemWindowInsetTop();
            right = insets.getSystemWindowInsetRight();
            bottom = insets.getStableInsetBottom();
            left = insets.getSystemWindowInsetLeft();
            keyboard = insets.getSystemWindowInsetBottom() > bottom ? insets.getSystemWindowInsetBottom() : 0;
        }
        if (cinema != null) {
            frame.setPadding(0, 0, 0, 0);
            return;
        }
        // Le clavier pousse la page ; il recouvre la barre de gestes, qui ne compte plus.
        if (keyboard > 0) bottom = 0;
        if (edgeToEdge) frame.setPadding(0, 0, 0, keyboard);
        else frame.setPadding(left, top, right, Math.max(bottom, keyboard));
        float density = getResources().getDisplayMetrics().density;
        String values = edgeToEdge
            ? String.format(Locale.ROOT, "%.1f,%.1f,%.1f,%.1f", top / density, right / density, bottom / density, left / density)
            : "0,0,0,0";
        edges = "[" + values + "]";
        run("window.__natifMarges?.(" + values + ")");
    }

    void setBars(boolean dark) {
        darkBars = dark;
        if (Build.VERSION.SDK_INT >= 30) {
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) controller.setSystemBarsAppearance(dark ? 0 : light, light);
        } else {
            View decor = getWindow().getDecorView();
            int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int flags = decor.getSystemUiVisibility();
            decor.setSystemUiVisibility(dark ? flags & ~light : flags | light);
        }
    }

    // ── Appel, direct, partage d'écran ──

    void hold(String what) {
        held = what;
        answering = "";
        boolean lit = what.equals("video") || what.equals("direct");
        if (lit) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        phone.begin(what);
        SessionService.hold(this, what);
        if (what.isEmpty()) overLock(false);
    }

    void shareScreen(boolean on) {
        if (!on) {
            SessionService.endFilm(this, held);
            return;
        }
        MediaProjectionManager manager = getSystemService(MediaProjectionManager.class);
        Intent ask = Build.VERSION.SDK_INT >= 34
            ? manager.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay())
            : manager.createScreenCaptureIntent();
        start(ask, PICK_SCREEN);
    }

    static void shareStarted(int width, int height) {
        MainActivity app = current;
        if (app != null) app.runOnUiThread(() -> app.run("window.__natifEcran?.(" + width + "," + height + ")"));
    }

    static void shareStopped() {
        MainActivity app = current;
        if (app != null) app.runOnUiThread(() -> app.run("window.__natifEcranFini?.()"));
    }

    private void run(String script) {
        if (web != null) web.evaluateJavascript(script, null);
    }

    /** Quitter l'application pendant un appel vidéo ou un direct : l'image reste, en petit. */
    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (!(held.equals("video") || held.equals("direct")) || SessionService.filming) return;
        if (!getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) return;
        boolean wide = getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE || held.equals("direct");
        try {
            enterPictureInPictureMode(new PictureInPictureParams.Builder().setAspectRatio(wide ? new Rational(16, 9) : new Rational(9, 16)).build());
        } catch (RuntimeException refused) {
            // Miniature désactivée dans les réglages : le son continue.
        }
    }

    @Override
    public void onPictureInPictureModeChanged(boolean small, Configuration configuration) {
        super.onPictureInPictureModeChanged(small, configuration);
        run("document.documentElement.toggleAttribute('data-pip'," + small + ")");
    }

    // ── Ce que la page demande ──

    void clearNotes() {
        for (android.service.notification.StatusBarNotification note : Alerts.manager(this).getActiveNotifications()) {
            if (note.getId() == Alerts.NOTE) Alerts.manager(this).cancel(note.getTag(), Alerts.NOTE);
        }
    }

    void askNotifications() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            && !getPreferences(MODE_PRIVATE).getBoolean("notes", false)) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("notes", true).apply();
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTES);
        } else if (!Alerts.manager(this).areNotificationsEnabled()) {
            // Déjà refusées une fois : seul l'écran du système peut les rétablir.
            start(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName()), 0);
        }
    }

    void share(String title, String url) {
        start(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain")
            .putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, url), null), 0);
    }

    void saveFile(String name, String type, String base64) {
        boolean done = Files.save(this, name, type, base64);
        runOnUiThread(() -> Toast.makeText(this, done ? "Enregistré dans Téléchargements" : "Enregistrement impossible", Toast.LENGTH_SHORT).show());
    }

    void openOutside(String url) {
        Uri uri = Uri.parse(url == null ? "" : url);
        String scheme = uri.getScheme();
        if (scheme == null || !(scheme.equals("https") || scheme.equals("http") || scheme.equals("mailto") || scheme.equals("tel"))) return;
        Intent intent = new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE);
        // Une adresse de DevNet doit partir au navigateur, pas revenir ici.
        if (ours(uri)) intent.setPackage(browser());
        start(intent, 0);
    }

    private String browser() {
        Intent any = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.org")).addCategory(Intent.CATEGORY_BROWSABLE);
        ResolveInfo first = getPackageManager().resolveActivity(any, PackageManager.MATCH_DEFAULT_ONLY);
        if (first != null && !first.activityInfo.packageName.equals("android")) return first.activityInfo.packageName;
        List<ResolveInfo> all = getPackageManager().queryIntentActivities(any, PackageManager.MATCH_ALL);
        return all.isEmpty() ? null : all.get(0).activityInfo.packageName;
    }

    private boolean start(Intent intent, int code) {
        try {
            startActivityForResult(intent.addFlags(Intent.FLAG_ACTIVITY_NO_USER_ACTION), code);
            return true;
        } catch (ActivityNotFoundException none) {
            Toast.makeText(this, "Aucune application pour ouvrir ça", Toast.LENGTH_SHORT).show();
            return false;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == PICK_SCREEN) {
            if (result == RESULT_OK && data != null) SessionService.film(this, result, data);
            else shareStopped();
        }
        if (code == PICK_FILE && picking != null) {
            Uri[] files = result == RESULT_OK ? Files.chosen(data) : null;
            if (photo != null) {
                if (files == null && result == RESULT_OK && Files.written(getContentResolver(), photo)) files = new Uri[] {photo};
                else getContentResolver().delete(photo, null, null);
                photo = null;
            }
            picking.onReceiveValue(files);
            picking = null;
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (code == ASK_MEDIA && asking != null) grant();
    }

    private boolean has(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    /** Rend à la page ce que le membre a accepté, et rien d'autre. */
    private void grant() {
        List<String> allowed = new ArrayList<>();
        for (String resource : asking.getResources()) {
            if (resource.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE) && has(Manifest.permission.CAMERA)) allowed.add(resource);
            if (resource.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE) && has(Manifest.permission.RECORD_AUDIO)) allowed.add(resource);
        }
        if (allowed.isEmpty()) asking.deny();
        else asking.grant(allowed.toArray(new String[0]));
        asking = null;
        if (!held.isEmpty()) SessionService.hold(this, held);
    }

    // ── Retour ──

    private void back() {
        if (cinema != null) {
            endCinema();
            return;
        }
        // Une feuille ouverte se ferme d'abord ; un appel, lui, passe en arrière-plan.
        web.evaluateJavascript("(()=>{if(document.querySelector('.call-stage[aria-modal=\"true\"]'))return 'fond';"
            + "if(document.querySelector('[aria-modal=\"true\"]')){(document.activeElement||document.body).dispatchEvent("
            + "new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));return 'feuille'}return ''})()", answer -> {
                if ("\"feuille\"".equals(answer)) return;
                if ("\"fond\"".equals(answer) || !web.canGoBack()) moveTaskToBack(true);
                else web.goBack();
            });
    }

    @Override
    public void onBackPressed() {
        back();
    }

    private void endCinema() {
        if (cinema == null) return;
        frame.removeView(cinema);
        cinema = null;
        web.setVisibility(View.VISIBLE);
        if (cinemaEnd != null) cinemaEnd.onCustomViewHidden();
        cinemaEnd = null;
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        hideBars(false);
        setBars(darkBars);
        layout();
    }

    private void hideBars(boolean hide) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller == null) return;
            controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (hide) controller.hide(WindowInsets.Type.systemBars());
            else controller.show(WindowInsets.Type.systemBars());
        } else {
            View decor = getWindow().getDecorView();
            int gone = View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            int flags = decor.getSystemUiVisibility();
            decor.setSystemUiVisibility(hide ? flags | gone : flags & ~gone);
        }
    }

    // ── Vie de la fenêtre ──

    @Override
    protected void onStart() {
        super.onStart();
        visible = true;
        web.onResume();
    }

    @Override
    protected void onStop() {
        super.onStop();
        visible = false;
        CookieManager.getInstance().flush();
        if (held.isEmpty()) {
            web.onPause();
            overLock(false);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        web.saveState(state);
    }

    @Override
    protected void onDestroy() {
        phone.ring(false);
        phone.end();
        if (current == this) current = null;
        stopService(new Intent(this, SessionService.class));
        frame.removeAllViews();
        web.destroy();
        super.onDestroy();
    }

    private final class Page extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame() || ours(request.getUrl())) return false;
            openOutside(request.getUrl().toString());
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            return screenOrNull(request);
        }

        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
            view.evaluateJavascript(bridge, null);
        }

        @Override
        public void onPageCommitVisible(WebView view, String url) {
            view.evaluateJavascript(bridge, null);
            uncover();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            view.loadDataWithBaseURL(origin, asset("hors-ligne.html").replace("{{suite}}", request.getUrl().toString().replace("\"", "%22").replace("<", "%3C")),
                "text/html", "utf-8", null);
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            String url = view.getUrl();
            hold("");
            frame.removeView(view);
            view.destroy();
            build();
            web.loadUrl(ours(url == null ? null : Uri.parse(url)) ? url : origin + "/feed");
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            if (!ours(request.getOrigin())) {
                request.deny();
                return;
            }
            asking = request;
            List<String> missing = new ArrayList<>();
            for (String resource : request.getResources()) {
                if (resource.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE) && !has(Manifest.permission.CAMERA)) missing.add(Manifest.permission.CAMERA);
                if (resource.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE) && !has(Manifest.permission.RECORD_AUDIO)) missing.add(Manifest.permission.RECORD_AUDIO);
            }
            if (missing.isEmpty()) grant();
            else requestPermissions(missing.toArray(new String[0]), ASK_MEDIA);
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            if (asking == request) asking = null;
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (picking != null) picking.onReceiveValue(null);
            picking = callback;
            photo = has(Manifest.permission.CAMERA) ? Files.newPhoto(getContentResolver()) : null;
            if (start(Files.chooser(params, photo), PICK_FILE)) return true;
            picking = null;
            if (photo != null) getContentResolver().delete(photo, null, null);
            photo = null;
            return false;
        }

        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            endCinema();
            cinema = view;
            cinemaEnd = callback;
            view.setBackgroundColor(Color.BLACK);
            frame.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            web.setVisibility(View.INVISIBLE);
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_USER);
            hideBars(true);
            layout();
        }

        @Override
        public void onHideCustomView() {
            endCinema();
        }
    }
}
