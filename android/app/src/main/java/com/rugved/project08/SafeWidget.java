package com.rugved.project08;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.time.LocalDate;

/** Home-screen widget: today's safe-to-spend number, as the app last worked it out. */
public class SafeWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, views(context));
    }

    static void refreshAll(Context context) {
        AppWidgetManager m = AppWidgetManager.getInstance(context);
        int[] ids = m.getAppWidgetIds(new ComponentName(context, SafeWidget.class));
        for (int id : ids) m.updateAppWidget(id, views(context));
    }

    private static RemoteViews views(Context context) {
        SharedPreferences p = Prefs.get(context);
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_safe);
        String day = p.getString("w_day", "");
        String big = p.getString("w_big", "");
        boolean fresh = !day.isEmpty() && day.equals(LocalDate.now().toString());

        if (big.isEmpty()) {
            v.setTextViewText(R.id.w_label, "Safe to spend today");
            v.setTextViewText(R.id.w_big, "₹ —");
            v.setTextViewText(R.id.w_line, "Open Kitna Bacha to set up your month");
            v.setTextViewText(R.id.w_time, "");
        } else if (!fresh) {
            v.setTextViewText(R.id.w_label, "New day");
            v.setTextViewText(R.id.w_big, "Tap to update");
            v.setTextColor(R.id.w_big, 0xFFFFFFFF);
            v.setTextViewText(R.id.w_line, "Yesterday's number is out of date");
            v.setTextViewText(R.id.w_time, "");
        } else {
            v.setTextViewText(R.id.w_label, p.getString("w_label", "Safe to spend today"));
            v.setTextViewText(R.id.w_big, big);
            v.setTextViewText(R.id.w_line, p.getString("w_line", ""));
            v.setTextViewText(R.id.w_time, p.getString("w_time", ""));
            String tone = p.getString("w_tone", "good");
            int color = "critical".equals(tone) ? 0xFFFFC2CC : "warning".equals(tone) || "serious".equals(tone) ? 0xFFF5C451 : 0xFFFFFFFF;
            v.setTextColor(R.id.w_big, color);
        }

        Intent open = new Intent(context, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(context, 9, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        v.setOnClickPendingIntent(R.id.w_root, pi);
        return v;
    }
}
