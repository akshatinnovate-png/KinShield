package in.kinshield.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsetsController;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/* The screen in front of the payment app. Guard's brain (js/guard-screen.js, guardWords) chose every word; this only draws them, as real
   Android text and buttons. It was a web page once: on Android 16 the page was on the screen but a screen reader often found no words in it.
   This way it also needs no page to load, and follows the text size the person chose for their phone. */
public class GuardActivity extends Activity {
    private static final int INK = 0xFF15171C, WHITE = 0xFFFFFFFF;
    private static GuardActivity up;
    private final Handler h = new Handler(Looper.getMainLooper());
    private JSONObject v = new JSONObject();
    private String drawn = "";
    private long since;
    private Button on;
    private int ink, back;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 31) getWindow().setHideOverlayWindows(true);
        since = MainActivity.steadyNow(this);
        show(getIntent().getStringExtra("v"));
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); since = MainActivity.steadyNow(this); show(i.getStringExtra("v")); }
    @Override protected void onStart() { super.onStart(); up = this; clock.run(); }
    @Override protected void onStop() { super.onStop(); h.removeCallbacks(clock); if (up == this) up = null; finish(); } // opening the payment app again asks Guard again
    @Override public void onBackPressed() { home(); } // back must not lead into the payment app
    private void home() { startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); finish(); }

    /* ---------- drawing ---------- */
    private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private TextView text(LinearLayout in, String s, float sp, int weight, int above, int below) {
        TextView t = new TextView(this); in.addView(style(t, s, sp, weight), at(ViewGroup.LayoutParams.WRAP_CONTENT, above, below)); return t;
    }
    private TextView style(TextView t, String s, float sp, int weight) {
        t.setText(s); t.setTextColor(ink); t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTypeface(Build.VERSION.SDK_INT >= 28 ? Typeface.create(Typeface.SANS_SERIF, weight, false) : weight > 500 ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        return t;
    }
    private LinearLayout.LayoutParams at(int height, int above, int below) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height); p.topMargin = dp(above); p.bottomMargin = dp(below); return p;
    }
    private void line(LinearLayout in) { View l = new View(this); l.setBackgroundColor(ink); in.addView(l, at(dp(2), 0, 0)); }
    private Button key(LinearLayout in, String s, boolean main, String act) {
        Button b = new Button(this, null, 0); style(b, s, 18, 600);
        b.setGravity(Gravity.CENTER); b.setMinHeight(dp(56)); b.setPadding(dp(16), dp(10), dp(16), dp(10)); b.setAllCaps(false); b.setClickable(true); b.setFocusable(true);
        GradientDrawable g = new GradientDrawable(); g.setCornerRadius(dp(18)); if (main) { g.setColor(ink); b.setTextColor(back); } if (main || !"wait".equals(act)) g.setStroke(dp(2), ink); b.setBackground(g);
        b.setFilterTouchesWhenObscured(true); // no other app may lie on top and borrow this tap
        b.setOnClickListener(x -> { if (MainActivity.steadyNow(this) - since > 600) act(act); }); // a tap meant for the app underneath does not answer for them
        in.addView(b, at(ViewGroup.LayoutParams.WRAP_CONTENT, 5, 5)); return b;
    }
    private void show(String json) {
        try { v = new JSONObject(String.valueOf(json)); } catch (Exception e) { finish(); return; }
        JSONObject w = v.optJSONObject("say"); if (w == null) { finish(); return; }
        if (w.toString().equals(drawn)) return; // nothing a person could notice has changed: a screen reader keeps its place
        drawn = w.toString();
        boolean stop = !"ask".equals(w.optString("act")); ink = stop ? WHITE : INK; back = stop ? 0xFFB92612 : 0xFFFFBF1F;
        ScrollView all = new ScrollView(this); all.setFillViewport(true); all.setBackgroundColor(back); all.setFitsSystemWindows(true);
        LinearLayout c = new LinearLayout(this); c.setOrientation(LinearLayout.VERTICAL); c.setPadding(dp(24), dp(20), dp(24), dp(16));
        all.addView(c, new ScrollView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        LinearLayout top = new LinearLayout(this); c.addView(top, at(ViewGroup.LayoutParams.WRAP_CONTENT, 0, 24));
        top.addView(style(new TextView(this), "KinShield", 16, 700), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        top.addView(style(new TextView(this), w.optString("before"), 16, 500));
        TextView head = text(c, w.optString("head"), 38, 700, 0, 20); head.setLineSpacing(0, .98f); if (Build.VERSION.SDK_INT >= 28) head.setAccessibilityHeading(true);
        JSONArray f = w.optJSONArray("fact"), k = w.optJSONArray("keys");
        line(c); if (f != null) { text(c, f.optString(0), 22, 700, 13, 2); text(c, f.optString(1), 16, 400, 0, 13); } line(c);
        text(c, w.optString("p"), 18, 400, 16, 24);
        c.addView(new View(this), new LinearLayout.LayoutParams(1, 0, 1)); // the buttons stay at the bottom, near the thumb
        for (int i = 0; k != null && i < k.length(); i++) {
            JSONObject x = k.optJSONObject(i); if (x == null) continue;
            if (x.has("id")) key(c, x.optString("t"), x.optBoolean("main"), x.optString("id")); else text(c, x.optString("t"), 18, 600, 14, 14).setGravity(Gravity.CENTER);
        }
        on = w.optJSONObject("on") == null ? null : key(c, " ", false, "wait"); tick();
        setContentView(all); setTitle(w.optString("head")); // the title is what a screen reader says first
        getWindow().setStatusBarColor(back); getWindow().setNavigationBarColor(back);
        if (Build.VERSION.SDK_INT >= 30) { WindowInsetsController s = getWindow().getInsetsController(); int dark = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS; if (s != null) s.setSystemBarsAppearance(stop ? 0 : dark, dark); }
        else getWindow().getDecorView().setSystemUiVisibility(stop ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
    }
    private final Runnable clock = new Runnable() { @Override public void run() { h.removeCallbacks(this); tick(); h.postDelayed(this, 500); } };
    private void tick() {
        JSONObject w = v.optJSONObject("say"), o = w == null ? null : w.optJSONObject("on"); if (on == null || o == null) return;
        long until = o.optLong("until"), left = until - MainActivity.steadyNow(this); boolean open = until > 0 && left <= 0;
        String t = until == 0 ? o.optString("shut") : open ? o.optString("open") : o.optString("count").replace("%s", String.format(Locale.ROOT, "%d:%02d", left / 60000, left / 1000 % 60));
        if (!t.contentEquals(on.getText())) on.setText(t);
        if (on.isEnabled() != open) on.setEnabled(open);
    }

    /* ---------- answers ---------- */
    /* Something changed while the screen is up: the call ended, or a relative answered */
    static void update(JSONObject now) {
        if (up == null || now == null || "ring".equals(up.v.optString("act")) || "people".equals(up.v.optString("act"))) return; // these stay until they are read
        if ("quiet".equals(now.optString("act"))) { up.finish(); return; }
        up.show(now.toString());
    }
    static String app() { return up == null ? "" : up.v.optString("app"); }
    private void act(String a) {
        try {
            if ("home".equals(a)) { home(); return; }
            if ("close".equals(a)) { finish(); return; }
            if ("call".equals(a)) { JSONObject c = v.optJSONObject("checker"); startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + (c == null ? v.optString("dial", "1930") : "+" + c.optString("phone").replaceAll("\\D", ""))))); return; }
            if (Guard.me == null) { finish(); return; } // Guard was switched off meanwhile
            Guard.me.ask(a, new JSONObject().put("app", v.optString("app")), r -> {
                if (r.has("open")) try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(r.optString("open")))); } catch (Exception ignored) { }
                update(r.optJSONObject("view"));
            });
        } catch (Exception ignored) { }
    }
}
