package com.personaldash.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/**
 * Small on-phone store shared by the app (through WidgetBridgePlugin), the widget and the quick-add screen.
 *  - snapshot: the numbers the widget shows (written by the web app after every change)
 *  - outbox:   expenses typed on the widget's quick-add screen, waiting for the app to import them
 * Everything lives in the app's private storage (SharedPreferences); nothing is sent anywhere from here.
 */
final class WidgetStore {
    private static final String PREFS = "pd_widget";
    private static final String K_SNAP = "snapshot";
    private static final String K_OUT = "outbox";

    private WidgetStore() {}

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static synchronized void saveSnapshot(Context c, String json) {
        prefs(c).edit().putString(K_SNAP, json).apply();
    }

    /** The latest snapshot, or null when the app has not written one yet (or it is unreadable). */
    static synchronized JSONObject snapshot(Context c) {
        String s = prefs(c).getString(K_SNAP, null);
        if (s == null) return null;
        try { return new JSONObject(s); } catch (JSONException e) { return null; }
    }

    static synchronized JSONArray outbox(Context c) {
        String s = prefs(c).getString(K_OUT, "[]");
        try { return new JSONArray(s); } catch (JSONException e) { return new JSONArray(); }
    }

    static synchronized void addToOutbox(Context c, JSONObject entry) {
        JSONArray a = outbox(c);
        a.put(entry);
        prefs(c).edit().putString(K_OUT, a.toString()).commit();   // commit(): written before the screen closes
    }

    /** Removes the given entry ids (called by the app after it has saved them as expenses). */
    static synchronized void ack(Context c, Set<String> ids) {
        JSONArray a = outbox(c), keep = new JSONArray();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && !ids.contains(o.optString("id"))) keep.put(o);
        }
        prefs(c).edit().putString(K_OUT, keep.toString()).commit();
    }

    static Set<String> idsFromJson(String json) {
        Set<String> out = new HashSet<>();
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) out.add(a.optString(i));
        } catch (JSONException e) { /* nothing to remove */ }
        return out;
    }

    /** Redraws every PersonalDash widget on the home screen. */
    static void refreshWidgets(Context c) {
        Context app = c.getApplicationContext();
        AppWidgetManager mgr = AppWidgetManager.getInstance(app);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(app, PersonalWidgetProvider.class));
        if (ids != null && ids.length > 0) PersonalWidgetProvider.update(app, mgr, ids);
    }
}
