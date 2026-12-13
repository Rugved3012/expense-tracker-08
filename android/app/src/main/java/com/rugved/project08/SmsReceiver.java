package com.rugved.project08;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/**
 * When a bank SMS arrives, posts a quiet notification that opens the app,
 * where the message is read, sorted and shown for review.
 * The message itself is not stored here.
 */
public class SmsReceiver extends BroadcastReceiver {
    static final String CHANNEL = "bank_sms";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
        if (!Prefs.get(context).getBoolean("listen", true)) return;
        SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if (parts == null || parts.length == 0) return;
        String sender = parts[0].getDisplayOriginatingAddress();
        StringBuilder body = new StringBuilder();
        for (SmsMessage p : parts) body.append(p.getDisplayMessageBody());
        String text = body.toString();
        if (!BankSms.isPayment(sender, text)) return;
        notify(context, text);
    }

    private static void notify(Context context, String text) {
        NotificationManagerCompat nm = NotificationManagerCompat.from(context);
        if (!nm.areNotificationsEnabled()) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Bank SMS", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("A note when a bank or UPI payment message arrives");
            context.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
        String amt = BankSms.amount(text);
        boolean debit = BankSms.isDebit(text);
        String title = amt == null ? "New bank payment" : (debit ? "₹" + amt + " went out" : "₹" + amt + " came in");
        Intent open = new Intent(context, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(context, 8, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder b = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_rupee)
            .setColor(0xFF5B3FC4)
            .setContentTitle(title)
            .setContentText("Tap to check it and add it to this month")
            .setContentIntent(pi)
            .setAutoCancel(true)
            .setOnlyAlertOnce(true);
        try {
            nm.notify(808, b.build());
        } catch (SecurityException ignored) {
            // notifications not allowed: the app still finds the message next time it opens
        }
    }
}
