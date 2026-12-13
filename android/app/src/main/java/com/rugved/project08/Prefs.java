package com.rugved.project08;

import android.content.Context;
import android.content.SharedPreferences;

final class Prefs {
    private Prefs() {}

    static SharedPreferences get(Context c) {
        return c.getSharedPreferences("project08", Context.MODE_PRIVATE);
    }
}
