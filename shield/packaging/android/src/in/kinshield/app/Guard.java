package in.kinshield.app;

import android.app.Activity;
import android.app.AppOpsManager;
import android.app.Notification;
import android.app.Person;
import android.app.RemoteInput;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Parcelable;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;
import android.provider.Telephony;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/* KinShield Guard. Hears notifications, and steps in front of a payment app while a scammer is at work.
   This class only carries facts. Every decision is made by guard.html (js/guard-core.js), the same code the tests walk through,
   in a page with no screen that is thrown away when there is nothing to watch. Which app is in front is looked up only while
   something suspicious is going on. Nothing leaves the phone: the app has no internet permission. */
public class Guard extends NotificationListenerService {
    private static final String TAG = "KSGUARD";
    private static final long HOUR = 3600000L;
    // Keep in step with BANKS in guard.py
    private static final Set<String> BANKS = new HashSet<>(Arrays.asList("com.sbi.lotusintouch", "com.sbi.SBIFreedomPlus", "com.csam.icici.bank.imobile", "com.snapwork.hdfc",
        "com.axis.mobile", "com.msf.kbank.mobile", "com.bankofbaroda.mconnect", "com.canarabank.mobility", "com.Version1"));
    // These can open UPI links too, but they are opened for talking all day, so opening one is not a sign of paying
    private static final Set<String> CHAT = new HashSet<>(Arrays.asList("com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger"));
    interface Done { void got(JSONObject r); }

    static Guard me;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final ArrayDeque<String> queue = new ArrayDeque<>();
    private final Map<Integer, Done> waiting = new HashMap<>();
    private final Map<String, JSONObject> ringing = new HashMap<>();
    private final Set<String> live = new HashSet<>();
    private final Map<String, Notification.Action> answers = new HashMap<>(); // the chat app's own reply button, by notification
    private final Map<String, Runnable> due = new HashMap<>();
    private final Map<String, Long> spoke = new HashMap<>();
    private PowerManager.WakeLock awake;
    private WebView brain;
    private boolean ready, looping;
    private int n;
    private long watch, looked, used;
    private String front = "";

    @Override public void onListenerConnected() {
        me = this;
        h.post(() -> {
            JSONArray keys = new JSONArray();
            StatusBarNotification[] now = null;
            try { now = getActiveNotifications(); } catch (Exception ignored) { }
            if (now != null) for (StatusBarNotification s : now) keys.put(s.getKey());
            try { tell(new JSONObject().put("k", "sync").put("keys", keys)); } catch (Exception ignored) { }
            if (now != null) for (StatusBarNotification s : now) read(s);
        });
    }
    @Override public void onListenerDisconnected() { me = null; requestRebind(new ComponentName(this, Guard.class)); }
    @Override public void onDestroy() { me = null; h.removeCallbacksAndMessages(null); drop(); super.onDestroy(); }
    @Override public void onNotificationPosted(StatusBarNotification s) { h.post(() -> read(s)); }
    @Override public void onNotificationRemoved(StatusBarNotification s, RankingMap ranks, int why) {
        onNotificationRemoved(s);
        // the owner tapped it, or read the chat in the app: the Decoy leaves it to them. Right after our own answer the chat app clears it by itself
        if (why == REASON_CLICK || why == REASON_APP_CANCEL) h.post(() -> {
            Long at = spoke.get(s.getKey()); if (!answers.containsKey(s.getKey()) || (why == REASON_APP_CANCEL && at != null && System.currentTimeMillis() - at < 20000)) return;
            Runnable r = due.remove(s.getKey()); if (r != null) h.removeCallbacks(r);
            try { tell(new JSONObject().put("k", "took").put("chat", s.getKey())); } catch (Exception ignored) { }
        });
    }
    @Override public void onNotificationRemoved(StatusBarNotification s) {
        h.post(() -> { ringing.remove(s.getKey()); if (live.remove(s.getKey())) try { tell(new JSONObject().put("k", "end").put("key", s.getKey())); } catch (Exception ignored) { } });
    }

    /* ---------- a notification, as plain facts ---------- */
    private void read(StatusBarNotification s) {
        try {
            Notification m = s.getNotification();
            if (m == null || m.extras == null || getPackageName().equals(s.getPackageName()) || (m.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            Bundle x = m.extras;
            long now = MainActivity.steadyNow(this), wall = System.currentTimeMillis();
            String app = label(s, x), title = str(x.getCharSequence(Notification.EXTRA_TITLE)), text = str(x.getCharSequence(Notification.EXTRA_TEXT));
            if (s.isOngoing() && Arrays.asList(MainActivity.REMOTE).contains(s.getPackageName())) {
                if (live.add(s.getKey())) tell(new JSONObject().put("k", "remote").put("key", s.getKey()).put("app", app));
                return;
            }
            if (Notification.CATEGORY_CALL.equals(m.category) || str(x.getString(Notification.EXTRA_TEMPLATE)).endsWith("CallStyle")) {
                JSONObject e = new JSONObject().put("k", "call").put("key", s.getKey()).put("app", app).put("title", title).put("uri", person(x)).put("video", (title + " " + text).toLowerCase().matches("(?s).*(video|वीडियो|विडियो).*"));
                boolean clock = x.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER) && m.when > wall - 6 * HOUR && m.when <= wall; // the call's own timer
                if (clock || inCall()) { live.add(s.getKey()); tell(e.put("from", clock ? now - (wall - m.when) : now)); }
                else { if (!ringing.containsKey(s.getKey())) ask("ring", new JSONObject(e.toString()), r -> show(r.optJSONObject("view"))); ringing.put(s.getKey(), e); loop(); }
                return;
            }
            Parcelable[] list = x.getParcelableArray(Notification.EXTRA_MESSAGES);
            if (list != null && list.length > 0) {
                for (Parcelable p : list) {
                    if (!(p instanceof Bundle)) continue;
                    Bundle b = (Bundle) p;
                    Person by = Build.VERSION.SDK_INT >= 28 ? (Person) b.getParcelable("sender_person") : null;
                    String who = by != null ? str(by.getName()) : str(b.getCharSequence("sender"));
                    if (who.isEmpty()) continue; // written by the owner
                    message(s, app, who, by != null && Build.VERSION.SDK_INT >= 28 ? str(by.getUri()) : "", str(b.getCharSequence("text")), b.getLong("time"), now, wall);
                }
            } else if (!s.isOngoing() && (Notification.CATEGORY_MESSAGE.equals(m.category) || s.getPackageName().equals(Telephony.Sms.getDefaultSmsPackage(this)))) {
                String big = str(x.getCharSequence(Notification.EXTRA_BIG_TEXT));
                message(s, app, title, person(x), big.length() > text.length() ? big : text, s.getPostTime(), now, wall);
            }
        } catch (Exception e) { Log.w(TAG, "skipped one notification: " + e.getClass().getSimpleName()); }
    }
    private void message(StatusBarNotification s, String app, String who, String uri, String text, long at, long now, long wall) throws Exception {
        if (text.isEmpty()) return;
        long age = Math.max(0, wall - at);
        Notification.Action a = CHAT.contains(s.getPackageName()) ? answer(s.getNotification()) : null; // never SMS: that costs money
        if (a != null) answers.put(s.getKey(), a);
        tell(new JSONObject().put("k", "msg").put("key", s.getKey() + who).put("chat", s.getKey()).put("can", a != null).put("group", s.getNotification().extras.getBoolean("android.isGroupConversation")).put("app", app).put("title", who).put("uri", uri)
            .put("texts", new JSONArray().put(new JSONObject().put("t", text).put("at", now - age).put("n", at))));
    }
    private static Notification.Action answer(Notification m) {
        if (m.actions != null) for (Notification.Action a : m.actions) if (a.actionIntent != null && a.getRemoteInputs() != null) for (RemoteInput r : a.getRemoteInputs()) if (r.getAllowFreeFormInput()) return a;
        return null;
    }
    /* The Decoy's answers. The brain says which chat and how long to wait, and is asked again when the time comes */
    private void plan(JSONArray l) {
        for (int i = 0; l != null && i < l.length(); i++) {
            String chat = l.optJSONObject(i).optString("chat"); long wait = Math.min(180000, Math.max(0, l.optJSONObject(i).optLong("wait")));
            Runnable old = due.remove(chat); if (old != null) h.removeCallbacks(old);
            Runnable r = () -> { due.remove(chat); try { ask("reply", new JSONObject().put("chat", chat), x -> say(chat, x.optString("say"))); } catch (Exception ignored) { } };
            due.put(chat, r); h.postDelayed(r, wait);
            if (awake == null) { awake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kinshield:decoy"); awake.setReferenceCounted(false); }
            awake.acquire(wait + 10000);
        }
    }
    private void say(String chat, String text) {
        Notification.Action a = answers.get(chat);
        if (a == null || text.isEmpty() || text.length() > 240 || text.matches("(?s).*[\\p{Nd}@/₹].*")) return; // a second lock on the door: nothing with a number, an address or a link in it is ever sent
        try {
            Bundle b = new Bundle(); for (RemoteInput r : a.getRemoteInputs()) b.putCharSequence(r.getResultKey(), text);
            Intent i = new Intent(); RemoteInput.addResultsToIntent(a.getRemoteInputs(), i, b);
            spoke.put(chat, System.currentTimeMillis()); a.actionIntent.send(this, 0, i); Log.i(TAG, "decoy answered");
        } catch (Exception e) { Log.w(TAG, "decoy could not answer: " + e.getClass().getSimpleName()); }
    }
    private static String str(Object o) { return o == null ? "" : o.toString(); }
    private String label(StatusBarNotification s, Bundle x) {
        Object ai = x.get("android.appInfo");
        return ai instanceof ApplicationInfo ? str(getPackageManager().getApplicationLabel((ApplicationInfo) ai)) : name(s.getPackageName());
    }
    private String name(String pkg) {
        try { return str(getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0))); } catch (Exception e) { return pkg; }
    }
    private static String person(Bundle x) {
        if (Build.VERSION.SDK_INT < 28) return "";
        Person c = Build.VERSION.SDK_INT >= 31 ? (Person) x.getParcelable("android.callPerson") : null;
        ArrayList<Person> all = x.getParcelableArrayList(Notification.EXTRA_PEOPLE_LIST);
        if (c == null && all != null && !all.isEmpty()) c = all.get(0);
        return c == null ? "" : str(c.getUri());
    }
    private boolean inCall() {
        AudioManager a = (AudioManager) getSystemService(AUDIO_SERVICE);
        int m = a == null ? 0 : a.getMode();
        return m == AudioManager.MODE_IN_CALL || m == AudioManager.MODE_IN_COMMUNICATION;
    }

    /* ---------- the brain: guard.html without a screen ---------- */
    private void tell(JSONObject e) { try { e.put("front", GuardActivity.app()); } catch (Exception ignored) { } ask("event", e, r -> { watch = r.optLong("watch"); used = System.currentTimeMillis(); GuardActivity.update(r.optJSONObject("view")); plan(r.optJSONArray("decoy")); show(r.optJSONObject("people")); if (watch > 0) { recheck = true; loop(); } }); }
    private boolean recheck;
    void ask(String fn, JSONObject arg, Done done) {
        waiting.put(++n, done);
        queue.add("KG.call(" + n + "," + JSONObject.quote(fn) + "," + JSONObject.quote(arg.toString()) + ")");
        if (brain == null) start(); else if (ready) flush();
    }
    private void flush() { while (!queue.isEmpty()) brain.evaluateJavascript(queue.poll(), null); }
    private void start() {
        ready = false;
        brain = new WebView(getApplicationContext());
        brain.getSettings().setJavaScriptEnabled(true);
        brain.getSettings().setDomStorageEnabled(true);
        brain.getSettings().setAllowFileAccess(false);
        brain.addJavascriptInterface(new Bridge(), "GuardNative");
        brain.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return MainActivity.asset(Guard.this, r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == brain) drop(); return true; }
        });
        brain.loadUrl("https://" + MainActivity.HOST + "/guard.html");
    }
    private void drop() { ready = false; waiting.clear(); queue.clear(); if (brain != null) { brain.destroy(); brain = null; } }
    private class Bridge {
        @JavascriptInterface public double now() { return MainActivity.steadyNow(Guard.this); }
        @JavascriptInterface public void ready() { h.post(() -> { if (brain != null) { ready = true; flush(); } }); }
        @JavascriptInterface public void done(int id, String json) {
            h.post(() -> { Done d = waiting.remove(id); if (d != null) try { d.got(new JSONObject(json)); } catch (Exception e) { Log.w(TAG, "bad answer from guard.html"); } });
        }
    }

    /* ---------- which app is in front? Asked only while there is something to watch for ---------- */
    private void loop() { if (!looping) { looping = true; h.post(this::turn); } }
    private void turn() {
        looping = false;
        long now = MainActivity.steadyNow(this);
        boolean on = watch > now;
        if (!ringing.isEmpty() && inCall()) {
            for (Map.Entry<String, JSONObject> r : ringing.entrySet()) { live.add(r.getKey()); try { tell(r.getValue().put("from", now)); } catch (Exception ignored) { } }
            ringing.clear();
        }
        PowerManager p = (PowerManager) getSystemService(POWER_SERVICE);
        boolean lit = p != null && p.isInteractive();
        if (on && lit) look();
        if (on || !ringing.isEmpty()) { looping = true; h.postDelayed(this::turn, lit ? 400 : 3000); }
        else { looked = 0; h.postDelayed(() -> { if (!looping && due.isEmpty() && System.currentTimeMillis() - used > 60000) drop(); }, 90000); } // nothing to watch: give the memory back
    }
    private void look() {
        UsageStatsManager u = (UsageStatsManager) getSystemService(USAGE_STATS_SERVICE);
        long now = System.currentTimeMillis();
        UsageEvents es = u.queryEvents(looked == 0 ? now - HOUR : looked, now + 1000);
        UsageEvents.Event e = new UsageEvents.Event();
        String was = front; boolean moved = false; long last = looked;
        while (es != null && es.getNextEvent(e)) if (e.getEventType() == UsageEvents.Event.MOVE_TO_FOREGROUND && e.getTimeStamp() > looked) { front = e.getPackageName(); last = Math.max(last, e.getTimeStamp()); moved = true; }
        looked = Math.max(last, now - 5000);
        if ((moved || recheck) && pays(front)) opened(front);
        recheck = false;
    }
    private boolean pays(String pkg) {
        if (pkg.equals(getPackageName()) || CHAT.contains(pkg)) return false;
        if (BANKS.contains(pkg)) return true;
        List<ResolveInfo> l = getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_VIEW, Uri.parse("upi://pay")), 0);
        for (ResolveInfo r : l) if (r.activityInfo.packageName.equals(pkg)) return true;
        return false;
    }
    private void opened(String pkg) {
        try {
            ask("opened", new JSONObject().put("app", name(pkg)), r -> {
                JSONObject v = r.optJSONObject("view");
                Log.i(TAG, "payment app opened: " + (v == null ? "?" : v.optString("act")));
                show(v);
            });
        } catch (Exception ignored) { }
    }
    private void show(JSONObject v) {
        if (v == null || "quiet".equals(v.optString("act"))) return;
        try { startActivity(new Intent(this, GuardActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION).putExtra("v", v.toString())); } catch (Exception ignored) { }
    }

    /* ---------- the three switches a person has to turn on ---------- */
    static String status(Context c) {
        try {
            c.getPackageManager().getServiceInfo(new ComponentName(c, Guard.class), 0); // not in the ordinary build
            String on = str(Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners"));
            AppOpsManager ops = (AppOpsManager) c.getSystemService(APP_OPS_SERVICE);
            return new JSONObject().put("hear", on.contains(new ComponentName(c, Guard.class).flattenToString()) || on.contains(new ComponentName(c, Guard.class).flattenToShortString()))
                .put("see", ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName()) == AppOpsManager.MODE_ALLOWED)
                .put("show", Settings.canDrawOverlays(c)).put("up", me != null).toString();
        } catch (Exception e) { return ""; }
    }
    static void setup(Activity a, String which) {
        Uri me = Uri.parse("package:" + a.getPackageName());
        Intent i = "hear".equals(which) ? new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS) : "see".equals(which) ? new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
            : "show".equals(which) ? new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, me) : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me);
        try { a.startActivity(i); } catch (Exception e) { a.startActivity(new Intent(Settings.ACTION_SETTINGS)); }
    }
    /* A family answer the person opened by hand instead of leaving it in WhatsApp */
    static void hear(String text) {
        if (me != null) try { me.tell(new JSONObject().put("k", "msg").put("key", "hand" + System.nanoTime()).put("app", "KinShield").put("title", "Family").put("texts", new JSONArray().put(new JSONObject().put("t", text)))); } catch (Exception ignored) { }
    }
}
