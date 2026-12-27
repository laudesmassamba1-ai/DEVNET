package app.devnet;

import android.app.DownloadManager;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.MimeTypeMap;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient.FileChooserParams;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.LinkedHashSet;
import java.util.Set;

/** Choisir un fichier, prendre une photo, enregistrer dans Téléchargements. */
final class Files {
    private Files() {}

    /** Le sélecteur du système, avec l'appareil photo quand une image convient. */
    static Intent chooser(FileChooserParams params, Uri photo) {
        Set<String> types = new LinkedHashSet<>();
        boolean image = false;
        for (String accepts : params.getAcceptTypes()) {
            for (String raw : accepts.split(",")) {
                String type = raw.trim();
                if (type.startsWith(".")) type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(type.substring(1));
                if (type == null || type.isEmpty()) continue;
                types.add(type);
                image |= type.startsWith("image/");
            }
        }
        Intent camera = image && photo != null
            ? new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, photo)
                .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION) : null;
        if (camera != null && params.isCaptureEnabled()) return camera;
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType(types.size() == 1 ? types.iterator().next() : "*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
        if (types.size() > 1) pick.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
        Intent chooser = Intent.createChooser(pick, null);
        if (camera != null) chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] {camera});
        return chooser;
    }

    static Uri[] chosen(Intent data) {
        if (data == null) return null;
        ClipData clip = data.getClipData();
        if (clip != null && clip.getItemCount() > 0) {
            Uri[] all = new Uri[clip.getItemCount()];
            for (int i = 0; i < all.length; i++) all[i] = clip.getItemAt(i).getUri();
            return all;
        }
        return data.getData() == null ? null : new Uri[] {data.getData()};
    }

    /** La place d'une photo à prendre ; vide tant que l'appareil photo n'a rien écrit. */
    static Uri newPhoto(ContentResolver resolver) {
        if (Build.VERSION.SDK_INT < 29) return null;
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, "DevNet " + System.currentTimeMillis() + ".jpg");
        values.put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/DevNet");
        try {
            return resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
        } catch (RuntimeException full) {
            return null;
        }
    }

    static boolean written(ContentResolver resolver, Uri photo) {
        try (android.os.ParcelFileDescriptor file = resolver.openFileDescriptor(photo, "r")) {
            return file != null && file.getStatSize() > 0;
        } catch (IOException | RuntimeException missing) {
            return false;
        }
    }

    static void download(Context context, String url, String agent, String disposition, String type) {
        String name = URLUtil.guessFileName(url, disposition, type);
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url)).setTitle(name).setMimeType(type)
            .addRequestHeader("User-Agent", agent)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        String cookies = CookieManager.getInstance().getCookie(url);
        if (cookies != null) request.addRequestHeader("Cookie", cookies);
        if (Build.VERSION.SDK_INT >= 29) request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
        else request.setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, name);
        context.getSystemService(DownloadManager.class).enqueue(request);
    }

    static boolean save(Context context, String wanted, String type, String base64) {
        String name = wanted.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "-");
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT < 29) {
                File file = new File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), name);
                try (OutputStream out = new FileOutputStream(file)) {
                    out.write(bytes);
                }
                return true;
            }
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            if (type != null && !type.isEmpty()) values.put(MediaStore.MediaColumns.MIME_TYPE, type.split(";")[0]);
            Uri place = context.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (place == null) return false;
            try (OutputStream out = context.getContentResolver().openOutputStream(place)) {
                out.write(bytes);
            }
            return true;
        } catch (IOException | RuntimeException failed) {
            return false;
        }
    }
}
