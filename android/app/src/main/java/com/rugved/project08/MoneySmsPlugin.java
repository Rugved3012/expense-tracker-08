package com.rugved.project08;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;

/** The home-screen widget and file sharing, for the web app inside the Android shell. No SMS access. */
@CapacitorPlugin(name = "MoneySms")
public class MoneySmsPlugin extends Plugin {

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
