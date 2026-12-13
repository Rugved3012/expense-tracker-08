package com.rugved.project08;

import android.Manifest;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.Telephony;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.io.File;
import java.io.FileOutputStream;

/** Bank SMS and the home-screen widget, for the web app inside the Android shell. */
@CapacitorPlugin(
    name = "MoneySms",
    permissions = {
        @Permission(alias = "sms", strings = { Manifest.permission.READ_SMS, Manifest.permission.RECEIVE_SMS }),
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class MoneySmsPlugin extends Plugin {

    /** Bank and UPI payment messages received after sinceMs, newest first. Other messages are never returned. */
    @PluginMethod
    public void readInbox(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) {
            call.reject("SMS permission not granted", "NO_PERMISSION");
            return;
        }
        long since = call.getLong("sinceMs", 0L);
        int limit = Math.max(1, Math.min(call.getInt("limit", 300), 1000));
        JSArray out = new JSArray();
        Uri uri = Telephony.Sms.Inbox.CONTENT_URI;
        String[] cols = { Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE };
        try (Cursor c = getContext().getContentResolver().query(uri, cols, Telephony.Sms.DATE + " > ?", new String[] { String.valueOf(since) }, Telephony.Sms.DATE + " DESC")) {
            if (c != null) {
                int scanned = 0;
                while (c.moveToNext() && out.length() < limit && scanned < 5000) {
                    scanned++;
                    String sender = c.getString(0);
                    String body = c.getString(1);
                    if (!BankSms.isPayment(sender, body)) continue;
                    JSObject m = new JSObject();
                    m.put("sender", sender);
                    m.put("body", body);
                    m.put("date", c.getLong(2));
                    out.put(m);
                }
            }
        } catch (Exception e) {
            call.reject("Could not read messages", "READ_FAILED");
            return;
        }
        JSObject res = new JSObject();
        res.put("messages", out);
        call.resolve(res);
    }

    /** Turns the new-payment notification on or off. */
    @PluginMethod
    public void setListening(PluginCall call) {
        Prefs.get(getContext()).edit().putBoolean("listen", call.getBoolean("on", true)).apply();
        call.resolve();
    }

    /** Saves what the widget shows and redraws every placed widget. */
    @PluginMethod
    public void setWidget(PluginCall call) {
        SharedPreferences.Editor e = Prefs.get(getContext()).edit();
        e.putString("w_day", call.getString("day", ""));
        e.putString("w_big", call.getString("big", ""));
        e.putString("w_label", call.getString("label", ""));
        e.putString("w_line", call.getString("line", ""));
        e.putString("w_tone", call.getString("tone", "good"));
        e.putString("w_time", call.getString("time", ""));
        e.apply();
        SafeWidget.refreshAll(getContext());
        call.resolve();
    }

    /** Asks the launcher to place the widget, where the launcher supports it. */
    @PluginMethod
    public void pinWidget(PluginCall call) {
        JSObject res = new JSObject();
        AppWidgetManager m = AppWidgetManager.getInstance(getContext());
        boolean ok = Build.VERSION.SDK_INT >= 26 && m.isRequestPinAppWidgetSupported();
        if (ok) m.requestPinAppWidget(new ComponentName(getContext(), SafeWidget.class), null, null);
        res.put("supported", ok);
        res.put("placed", m.getAppWidgetIds(new ComponentName(getContext(), SafeWidget.class)).length);
        call.resolve(res);
    }

    /** Opens the Android share sheet with one file (a backup or a Wrapped image). WebViews can't download blobs. */
    @PluginMethod
    public void shareFile(PluginCall call) {
        String name = call.getString("name", "file");
        String data = call.getString("base64", "");
        String mime = call.getString("mime", "application/octet-stream");
        String text = call.getString("text", "");
        if (!name.matches("[A-Za-z0-9._-]{1,80}") || data.isEmpty()) {
            call.reject("Bad file", "BAD_FILE");
            return;
        }
        try {
            File dir = new File(getContext().getCacheDir(), "share");
            if (!dir.exists() && !dir.mkdirs()) throw new Exception("no dir");
            File f = new File(dir, name);
            try (FileOutputStream out = new FileOutputStream(f)) {
                out.write(Base64.decode(data, Base64.DEFAULT));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent send = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (!text.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, text);
            Intent chooser = Intent.createChooser(send, null);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not share the file", "SHARE_FAILED");
        }
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        notifyListeners("resume", new JSObject());
    }
}
