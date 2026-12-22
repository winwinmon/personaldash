package com.personaldash.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** The PersonalDash home-screen widget: this month's spending, the next trip countdown, installments due, and a "+" to add an expense. */
public class PersonalWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager mgr, int[] ids) {
        update(context, mgr, ids);
    }

    static void update(Context ctx, AppWidgetManager mgr, int[] ids) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_main);
        JSONObject s = WidgetStore.snapshot(ctx);
        int waiting = WidgetStore.outbox(ctx).length();
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());

        if (s == null) {
            line(v, R.id.w_main, "Open PersonalDash");
            line(v, R.id.w_sub, "to load your numbers");
            line(v, R.id.w_today, "");
            line(v, R.id.w_top, "");
            line(v, R.id.w_trip, "");
            line(v, R.id.w_due, "");
            line(v, R.id.w_foot, "");
        } else {
            String month = s.optString("month", "");
            boolean stale = !month.isEmpty() && !today.startsWith(month);
            line(v, R.id.w_main, stale ? "—" : s.optString("spent", "—"));
            line(v, R.id.w_sub, stale ? "Open the app to refresh" : "spent in " + s.optString("monthLabel", month));
            // "today" is only shown while the snapshot is from today, so it never shows yesterday's number
            String t = s.optString("today", "");
            line(v, R.id.w_today, !stale && today.equals(s.optString("day", "")) && !t.isEmpty() ? "\uD83E\uDDFE  Today  " + t : "");
            String top = s.optString("top", "");
            line(v, R.id.w_top, !stale && !top.isEmpty() ? "\uD83D\uDCCA  Top  " + top : "");
            String trip = tripLine(s.optJSONArray("trips"), today);
            line(v, R.id.w_trip, trip.isEmpty() ? "" : "\u2708\uFE0F  " + trip);
            int due = s.optInt("due", 0);
            line(v, R.id.w_due, due > 0 ? "\uD83D\uDCB3  " + due + " installment" + (due == 1 ? "" : "s") + " due" : "");
            String foot = "";
            if (waiting > 0) foot = waiting + " waiting to sync (opens with the app)";
            else if (s.optLong("at", 0) > 0) foot = "Updated " + new SimpleDateFormat("d MMM HH:mm", Locale.getDefault()).format(new Date(s.optLong("at")));
            line(v, R.id.w_foot, foot);
        }

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent open = new Intent(ctx, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(ctx, 1, open, flags));
        Intent add = new Intent(ctx, QuickAddActivity.class);
        add.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.w_add, PendingIntent.getActivity(ctx, 2, add, flags));

        mgr.updateAppWidget(ids, v);
    }

    private static void line(RemoteViews v, int id, String text) {
        v.setTextViewText(id, text);
        v.setViewVisibility(id, text == null || text.isEmpty() ? View.GONE : View.VISIBLE);
    }

    /** "Tokyo: in 12 days" / "Tokyo: day 3 of 7" for the first trip that has not ended. Computed here so it stays right without opening the app. */
    private static String tripLine(JSONArray trips, String today) {
        if (trips == null) return "";
        for (int i = 0; i < trips.length(); i++) {
            JSONObject t = trips.optJSONObject(i);
            if (t == null) continue;
            String start = t.optString("start", ""), end = t.optString("end", start), name = t.optString("name", "Trip");
            if (start.isEmpty() || end.compareTo(today) < 0) continue;
            long untilStart = daysBetween(today, start);
            if (untilStart > 0) return name + ": in " + untilStart + (untilStart == 1 ? " day" : " days");
            long len = daysBetween(start, end) + 1, k = daysBetween(start, today) + 1;
            return name + ": day " + k + " of " + len;
        }
        return "";
    }

    static long daysBetween(String a, String b) {
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            Calendar ca = Calendar.getInstance(), cb = Calendar.getInstance();
            ca.setTime(f.parse(a));
            cb.setTime(f.parse(b));
            return Math.round((cb.getTimeInMillis() - ca.getTimeInMillis()) / 86400000.0);
        } catch (java.text.ParseException e) {
            return 0;
        }
    }
}
