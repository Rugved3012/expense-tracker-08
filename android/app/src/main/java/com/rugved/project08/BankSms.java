package com.rugved.project08;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Decides which text messages are bank or UPI payment messages.
 * Only these ever leave the phone's SMS store and reach the app:
 * personal chats, OTPs and offers are skipped here, in native code.
 */
final class BankSms {
    private BankSms() {}

    // Indian business senders use DLT headers such as "AD-HDFCBK" or "VM-SBIUPI-S".
    // Messages from phone numbers (people) are never read.
    private static final Pattern SENDER = Pattern.compile("^[A-Za-z]{2}-[A-Za-z0-9]{3,9}(-[A-Za-z])?$|^[A-Za-z][A-Za-z0-9]{3,10}$");
    private static final Pattern MONEY = Pattern.compile("(?i)(rs\\.?|inr|₹)\\s*[:.]?\\s*([\\d,]+(?:\\.\\d{1,2})?)");
    // SBI style: "debited by 350.0" with no currency word
    private static final Pattern BARE = Pattern.compile("(?i)\\b(?:debited|credited|spent|sent|paid|withdrawn)\\s+(?:by|for|of|with)\\s+([\\d,]+(?:\\.\\d{1,2})?)\\b");
    private static final Pattern MOVE = Pattern.compile("(?i)\\b(debited|credited|spent|sent|paid|withdrawn|received|deducted|transferred|purchase|auto ?pay|mandate)\\b");
    private static final Pattern NOISE = Pattern.compile("(?i)\\b(otp|one time password|verification code|do not share|apply now|pre-?approved|offer|win)\\b");
    private static final Pattern DEBIT = Pattern.compile("(?i)\\b(debited|spent|sent|paid|withdrawn|deducted|purchase|transferred)\\b");

    static boolean isBankSender(String sender) {
        return sender != null && SENDER.matcher(sender.trim()).matches();
    }

    static boolean isPayment(String sender, String body) {
        if (body == null || !isBankSender(sender)) return false;
        if (!(MONEY.matcher(body).find() || BARE.matcher(body).find()) || !MOVE.matcher(body).find()) return false;
        boolean noisy = NOISE.matcher(body).find();
        return !noisy || body.toLowerCase().contains("debited") || body.toLowerCase().contains("credited");
    }

    static boolean isDebit(String body) {
        return DEBIT.matcher(body).find();
    }

    /** The first amount that is not a balance or a limit, as written (for the notification). */
    static String amount(String body) {
        Matcher m = MONEY.matcher(body);
        while (m.find()) {
            String before = body.substring(Math.max(0, m.start() - 24), m.start()).toLowerCase();
            if (before.matches("(?s).*(bal|balance|avl|available|limit|due)[\\s.:a-z]*$")) continue;
            return trim(m.group(2));
        }
        Matcher b = BARE.matcher(body);
        return b.find() ? trim(b.group(1)) : null;
    }

    private static String trim(String n) {
        if (n.endsWith(".00")) return n.substring(0, n.length() - 3);
        if (n.endsWith(".0")) return n.substring(0, n.length() - 2);
        return n;
    }
}
