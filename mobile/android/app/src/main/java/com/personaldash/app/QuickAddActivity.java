package com.personaldash.app;

import android.app.Activity;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.InputMethodManager;
import android.widget.ArrayAdapter;
import android.widget.AutoCompleteTextView;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Quick add, opened from the widget's "+". Saves an expense to the on-phone outbox. The app imports it the next time it is opened
 * (so nothing here needs the network or Google sign-in). The lists come from the last snapshot the app wrote.
 */
public class QuickAddActivity extends Activity {
    private EditText amount, note;
    private Spinner cur;
    private AutoCompleteTextView sub, pay;
    private TextView err;
    private List<String> subs = new ArrayList<>();

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private static List<String> list(JSONObject s, String key) {
        List<String> out = new ArrayList<>();
        if (s == null) return out;
        JSONArray a = s.optJSONArray(key);
        if (a != null) for (int i = 0; i < a.length(); i++) { String x = a.optString(i, ""); if (!x.isEmpty()) out.add(x); }
        return out;
    }

    private TextView label(String t) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextSize(13);
        v.setPadding(0, dp(10), 0, dp(2));
        return v;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        setTitle("Add expense");
        JSONObject snap = WidgetStore.snapshot(this);
        subs = list(snap, "subs");
        List<String> curs = list(snap, "curs");
        if (curs.isEmpty()) curs.add("SGD");
        String def = snap == null ? "" : snap.optString("defCur", "");

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(20), dp(12), dp(20), dp(12));

        TextView head = new TextView(this);
        head.setText("Add expense");
        head.setTextSize(20);
        root.addView(head);

        if (snap == null || subs.isEmpty()) {
            TextView t = new TextView(this);
            t.setText("Open PersonalDash once first so the widget knows your categories.");
            t.setPadding(0, dp(12), 0, dp(12));
            root.addView(t);
            Button ok = new Button(this);
            ok.setText("Close");
            ok.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { finish(); } });
            root.addView(ok);
            setContentView(root);
            return;
        }

        root.addView(label("Amount"));
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        amount = new EditText(this);
        amount.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        amount.setHint("0.00");
        row.addView(amount, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        cur = new Spinner(this);
        cur.setAdapter(new ArrayAdapter<String>(this, android.R.layout.simple_spinner_dropdown_item, curs));
        int di = curs.indexOf(def);
        if (di >= 0) cur.setSelection(di);
        row.addView(cur, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(row);

        root.addView(label("Subcategory (pick from the list)"));
        sub = new AutoCompleteTextView(this);
        sub.setAdapter(new ArrayAdapter<String>(this, android.R.layout.simple_dropdown_item_1line, subs));
        sub.setThreshold(1);
        sub.setSingleLine(true);
        sub.setHint("e.g. Coffee shop");
        root.addView(sub);

        List<String> pays = list(snap, "pays");
        if (!pays.isEmpty()) {
            root.addView(label("Payment type (optional)"));
            pay = new AutoCompleteTextView(this);
            pay.setAdapter(new ArrayAdapter<String>(this, android.R.layout.simple_dropdown_item_1line, pays));
            pay.setThreshold(1);
            pay.setSingleLine(true);
            root.addView(pay);
        }

        root.addView(label("Note (optional)"));
        note = new EditText(this);
        note.setSingleLine(true);
        root.addView(note);

        err = new TextView(this);
        err.setTextColor(0xFFB91C1C);
        err.setPadding(0, dp(8), 0, 0);
        root.addView(err);

        LinearLayout btns = new LinearLayout(this);
        btns.setOrientation(LinearLayout.HORIZONTAL);
        btns.setPadding(0, dp(12), 0, 0);
        Button cancel = new Button(this);
        cancel.setText("Cancel");
        cancel.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { finish(); } });
        Button save = new Button(this);
        save.setText("Save");
        save.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { save(); } });
        btns.addView(cancel, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        btns.addView(save, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        root.addView(btns);

        android.widget.ScrollView sv = new android.widget.ScrollView(this);
        sv.addView(root);
        setContentView(sv);
        amount.requestFocus();
        amount.postDelayed(new Runnable() {
            @Override public void run() {
                InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
                if (imm != null) imm.showSoftInput(amount, InputMethodManager.SHOW_IMPLICIT);
            }
        }, 200);
    }

    /** "12.5" and "12,5" both mean 12.5; "1,234.50" means 1234.5. Returns NaN when unreadable. */
    static double parseAmount(String raw) {
        String s = raw.trim().replace(" ", "");
        if (s.isEmpty()) return Double.NaN;
        if (s.contains(",") && s.contains(".")) s = s.replace(",", "");
        else if (s.contains(",")) s = s.replace(",", ".");
        try { return Double.parseDouble(s); } catch (NumberFormatException e) { return Double.NaN; }
    }

    private String matchSub(String typed) {
        String t = typed.trim();
        for (String s : subs) if (s.equalsIgnoreCase(t)) return s;
        return null;
    }

    private void save() {
        double a = parseAmount(amount.getText().toString());
        if (Double.isNaN(a) || a <= 0) { err.setText("Enter an amount above 0."); return; }
        String sc = matchSub(sub.getText().toString());
        if (sc == null) { err.setText("Pick a subcategory from the list."); return; }
        String amt = new java.math.BigDecimal(a).setScale(4, java.math.RoundingMode.HALF_UP).stripTrailingZeros().toPlainString();
        try {
            JSONObject e = new JSONObject();
            e.put("id", "w-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
            e.put("date", new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()));
            e.put("amount", amt);
            e.put("cur", String.valueOf(cur.getSelectedItem()));
            e.put("sub", sc);
            e.put("pay", pay == null ? "" : pay.getText().toString().trim());
            e.put("note", note.getText().toString().trim());
            e.put("at", System.currentTimeMillis());
            WidgetStore.addToOutbox(this, e);
        } catch (JSONException ex) {
            err.setText("Could not save: " + ex.getMessage());
            return;
        }
        WidgetStore.refreshWidgets(this);
        Toast.makeText(this, "Saved. It is added to the app when you next open it.", Toast.LENGTH_LONG).show();
        finish();
    }
}
