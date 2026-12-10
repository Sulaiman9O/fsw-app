package app.hisadi.ledger;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Hasadi: save a file where the user chooses (backup / CSV), pick a contact, share an image, open a link. No internet needed. */
@CapacitorPlugin(name = "Hasadi")
public class HasadiPlugin extends Plugin {

    /** Opens Android's "save as" screen; the user picks the folder (Downloads, Drive, ...). */
    @PluginMethod
    public void saveFile(PluginCall call) {
        String name = call.getString("name", "hasadi.json");
        String mime = call.getString("mime", "application/octet-stream");
        if (mime.contains(";")) mime = mime.substring(0, mime.indexOf(';')).trim();
        Intent in = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        in.addCategory(Intent.CATEGORY_OPENABLE);
        in.setType(mime);
        in.putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(call, in, "saveDone");
        } catch (ActivityNotFoundException e) {
            call.reject("no_picker");
        }
    }

    @ActivityCallback
    private void saveDone(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("cancelled");
            return;
        }
        Uri uri = result.getData().getData();
        String b64 = call.getString("b64", null);
        byte[] bytes = b64 != null ? Base64.decode(b64, Base64.DEFAULT) : call.getString("data", "").getBytes(StandardCharsets.UTF_8);
        OutputStream os = null;
        try {
            try { os = getContext().getContentResolver().openOutputStream(uri, "wt"); }
            catch (Exception e) { os = getContext().getContentResolver().openOutputStream(uri, "w"); }
            if (os == null) throw new Exception("no stream");
            os.write(bytes);
            os.flush();
            JSObject ret = new JSObject();
            ret.put("saved", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("write_failed: " + e.getMessage());
        } finally {
            try { if (os != null) os.close(); } catch (Exception ignored) { }
        }
    }

    /** Opens the phone's contacts list; returns the chosen name and number. No contacts permission needed. */
    @PluginMethod
    public void pickContact(PluginCall call) {
        Intent in = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
        try {
            startActivityForResult(call, in, "contactDone");
        } catch (ActivityNotFoundException e) {
            call.reject("no_contacts_app");
        }
    }

    @ActivityCallback
    private void contactDone(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("cancelled");
            return;
        }
        String[] cols = { ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER };
        try (Cursor c = getContext().getContentResolver().query(result.getData().getData(), cols, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                JSObject ret = new JSObject();
                ret.put("name", c.getString(0) == null ? "" : c.getString(0));
                ret.put("tel", c.getString(1) == null ? "" : c.getString(1));
                call.resolve(ret);
                return;
            }
            call.reject("empty");
        } catch (Exception e) {
            call.reject("read_failed: " + e.getMessage());
        }
    }

    /** Shares a picture with text through Android's share sheet (WhatsApp, ...). */
    @PluginMethod
    public void share(PluginCall call) {
        try {
            String b64 = call.getString("b64", "");
            String text = call.getString("text", "");
            String mime = call.getString("mime", "image/jpeg");
            if (!mime.startsWith("image/")) mime = "image/jpeg";
            String ext = mime.endsWith("png") ? ".png" : mime.endsWith("webp") ? ".webp" : ".jpg";
            File dir = new File(getContext().getCacheDir(), "share");
            dir.mkdirs();
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) f.delete();
            File out = new File(dir, "hasadi-ad" + ext);
            try (FileOutputStream fo = new FileOutputStream(out)) { fo.write(Base64.decode(b64, Base64.DEFAULT)); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", out);
            Intent in = new Intent(Intent.ACTION_SEND);
            in.setType(mime);
            in.putExtra(Intent.EXTRA_STREAM, uri);
            if (!text.isEmpty()) in.putExtra(Intent.EXTRA_TEXT, text);
            in.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(in, "مشاركة").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    /** Sends a file (the backup) through Android's share sheet: WhatsApp to anyone, Drive, Bluetooth, Files... */
    @PluginMethod
    public void shareFile(PluginCall call) {
        try {
            String name = call.getString("name", "hasadi-backup.json").replaceAll("[^A-Za-z0-9._-]", "_");
            String data = call.getString("data", "");
            String mime = call.getString("mime", "application/json");
            if (mime.contains(";")) mime = mime.substring(0, mime.indexOf(';')).trim();
            File dir = new File(getContext().getCacheDir(), "share");
            dir.mkdirs();
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) f.delete();
            File out = new File(dir, name);
            try (FileOutputStream fo = new FileOutputStream(out)) { fo.write(data.getBytes(StandardCharsets.UTF_8)); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", out);
            Intent in = new Intent(Intent.ACTION_SEND);
            in.setType(mime);
            in.putExtra(Intent.EXTRA_STREAM, uri);
            in.putExtra(Intent.EXTRA_SUBJECT, name);
            in.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(in, "إرسال النسخة الاحتياطية").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    private WebView printView;

    /** Prints an HTML report through Android's print screen (print or "Save as PDF"). Works offline. */
    @PluginMethod
    public void printHtml(PluginCall call) {
        final String html = call.getString("html", "");
        final String name = call.getString("name", "hasadi-report").replaceAll("[^A-Za-z0-9._-]", "_");
        getActivity().runOnUiThread(() -> {
            try {
                WebView wv = new WebView(getActivity());
                printView = wv;
                wv.setWebViewClient(new WebViewClient() {
                    private boolean done = false;
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        if (done) return;
                        done = true;
                        view.postDelayed(() -> {
                            try {
                                PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                                PrintDocumentAdapter ad = view.createPrintDocumentAdapter(name);
                                pm.print(name, ad, new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                                call.resolve();
                            } catch (Exception e) {
                                call.reject(e.getMessage());
                            }
                        }, 500);
                    }
                });
                wv.loadDataWithBaseURL("file:///android_asset/public/", html, "text/html", "UTF-8", null);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    /** Opens a web link (wa.me) in WhatsApp or the browser. */
    @PluginMethod
    public void openUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://")) { call.reject("bad_url"); return; }
        try {
            Intent in = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            in.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(in);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("no_app");
        }
    }
}
