package in.kinshield.app;

import android.Manifest;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.Activity;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.view.accessibility.AccessibilityManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import org.json.JSONArray;
import org.json.JSONObject;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/* KinShield for Android: the web app runs from the APK's assets on a private https origin. The app has no internet permission. */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    private static final long DAY = 24L * 60 * 60 * 1000;
    // Apps a scammer asks people to install to see or control their phone. Keep in step with <queries> in the manifest
    static final String[] REMOTE = {"com.anydesk.anydeskandroid", "com.anydesk.adcontrol.ad1", "com.teamviewer.quicksupport.market", "com.teamviewer.host.market",
        "com.teamviewer.teamviewer.market.mobile", "com.carriez.flutter_hbb", "com.sand.airdroid", "com.sand.airmirror", "com.sand.aircasttv",
        "net.christianbeier.droidvnc_ng", "com.logmein.rescuemobile", "com.zoho.assist.agent", "com.islonline.isllight.mobile.android"};
    protected String start() { return "https://" + HOST + "/index.html"; }
    protected void paid(int result, Intent data) { }
    private Intent arrived;
    private WebView web;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private PermissionRequest pendingPerm;
    private ValueCallback<Uri[]> fileCb;
    private SpeechRecognizer sr;
    private boolean listening = false;
    private String srLang = "en-IN";

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        web.setBackgroundColor(0xFFFFFFFF);
        web.setFilterTouchesWhenObscured(true); // ignore taps while another app covers this one
        if (Build.VERSION.SDK_INT >= 31) getWindow().setHideOverlayWindows(true);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setUserAgentString(s.getUserAgentString() + " KinShieldAndroid/4.0");

        tts = new TextToSpeech(this, st -> ttsReady = st == TextToSpeech.SUCCESS);
        web.addJavascriptInterface(new Native(), "RakshakNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return asset(MainActivity.this, r.getUrl());
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                if ("upi".equals(u.getScheme())) { payWith(u.toString()); return true; }
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest req) {
                runOnUiThread(() -> {
                    ArrayList<String> need = new ArrayList<>();
                    for (String res : req.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res) && !has(Manifest.permission.CAMERA)) need.add(Manifest.permission.CAMERA);
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res) && !has(Manifest.permission.RECORD_AUDIO)) need.add(Manifest.permission.RECORD_AUDIO);
                    }
                    if (need.isEmpty()) req.grant(req.getResources());
                    else { pendingPerm = req; requestPermissions(need.toArray(new String[0]), 7); }
                });
            }
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("image/*");
                try { startActivityForResult(Intent.createChooser(i, "Choose a photo"), 9); }
                catch (Exception e) { fileCb = null; return false; }
                return true;
            }
        });

        if (b == null) arrived = getIntent();
        if (b != null) web.restoreState(b); else web.loadUrl(start());
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        arrived = i;
        web.evaluateJavascript("window.RKNative && RKNative.arrived()", null);
    }

    /* Hand the payment to a real UPI app. We open upi: links too, so we leave ourselves out of the list. */
    private void payWith(String link) {
        Uri u = Uri.parse(link);
        if (!"upi".equals(u.getScheme())) return;
        Intent v = new Intent(Intent.ACTION_VIEW, u);
        ArrayList<ComponentName> ours = new ArrayList<>();
        int others = 0;
        for (ResolveInfo ri : getPackageManager().queryIntentActivities(v, 0)) {
            if (getPackageName().equals(ri.activityInfo.packageName)) ours.add(new ComponentName(ri.activityInfo.packageName, ri.activityInfo.name)); else others++;
        }
        if (others == 0) { web.evaluateJavascript("window.RKNative && RKNative.noUpi()", null); return; }
        Intent c = Intent.createChooser(v, null);
        c.putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, ours.toArray(new ComponentName[0]));
        startActivityForResult(c, 11);
    }

    /* What another app handed us, once: a UPI link, some text, or a photo made small enough to read. */
    private String takeArrived() {
        Intent i = arrived; arrived = null;
        if (i == null || i.getAction() == null) return "";
        try {
            JSONObject o = new JSONObject();
            if (Intent.ACTION_VIEW.equals(i.getAction()) && i.getData() != null && "upi".equals(i.getData().getScheme())) {
                String d = i.getDataString();
                return d.length() > 4000 ? "" : o.put("kind", "pay").put("data", d).toString();
            }
            if (!Intent.ACTION_SEND.equals(i.getAction())) return "";
            Uri p = i.getParcelableExtra(Intent.EXTRA_STREAM);
            if (p != null && "content".equals(p.getScheme())) return o.put("kind", "photo").put("data", photo(p)).toString();
            String s = i.getStringExtra(Intent.EXTRA_SUBJECT), t = i.getStringExtra(Intent.EXTRA_TEXT);
            String all = ((s == null ? "" : s + "\n") + (t == null ? "" : t)).trim();
            return all.isEmpty() ? "" : o.put("kind", "text").put("data", all.substring(0, Math.min(all.length(), 20000))).toString();
        } catch (Exception e) { return ""; }
    }
    private String photo(Uri p) throws Exception {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        try (InputStream in = getContentResolver().openInputStream(p)) { BitmapFactory.decodeStream(in, null, o); }
        o.inSampleSize = 1;
        while (Math.max(o.outWidth, o.outHeight) / o.inSampleSize > 3200) o.inSampleSize *= 2;
        o.inJustDecodeBounds = false;
        Bitmap b;
        try (InputStream in = getContentResolver().openInputStream(p)) { b = BitmapFactory.decodeStream(in, null, o); }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.JPEG, 92, out);
        return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
    }

    /* Time that "set your phone's date to tomorrow" does not move. It counts the time the phone has been on, so it can fall behind
       while the phone is off but never runs ahead. */
    static synchronized long steadyNow(android.content.Context c) {
        SharedPreferences sp = c.getSharedPreferences("clock", MODE_PRIVATE);
        long up = SystemClock.elapsedRealtime(), t = sp.getLong("t", 0), at = sp.getLong("up", 0);
        int boot = Settings.Global.getInt(c.getContentResolver(), Settings.Global.BOOT_COUNT, 0);
        t = t == 0 ? System.currentTimeMillis() : t + (boot == sp.getInt("boot", -1) && up >= at ? up - at : up);
        sp.edit().putLong("t", t).putLong("up", up).putInt("boot", boot).apply();
        return t;
    }

    /* Can someone else see or control this screen? A remote-control app that is switched on, or that arrived in the last day. */
    private String remote() {
        JSONArray out = new JSONArray();
        PackageManager pm = getPackageManager();
        ArrayList<String> on = new ArrayList<>();
        AccessibilityManager am = (AccessibilityManager) getSystemService(ACCESSIBILITY_SERVICE);
        if (am != null) for (AccessibilityServiceInfo s : am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK))
            if (s.getResolveInfo() != null) on.add(s.getResolveInfo().serviceInfo.packageName);
        for (String p : REMOTE) try {
            PackageInfo i = pm.getPackageInfo(p, 0);
            if (on.contains(p) || Math.abs(System.currentTimeMillis() - i.firstInstallTime) < DAY) out.put(String.valueOf(pm.getApplicationLabel(i.applicationInfo)));
        } catch (Exception ignored) { }
        return out.toString();
    }

    private boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code == 8) {
            if (has(Manifest.permission.RECORD_AUDIO)) beginListening(); else { listening = false; js("onError", "'permission'"); }
            return;
        }
        if (code == 7 && pendingPerm != null) {
            ArrayList<String> ok = new ArrayList<>();
            for (String r : pendingPerm.getResources()) {
                if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) && has(Manifest.permission.CAMERA)) ok.add(r);
                if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && has(Manifest.permission.RECORD_AUDIO)) ok.add(r);
            }
            if (ok.isEmpty()) pendingPerm.deny(); else pendingPerm.grant(ok.toArray(new String[0]));
            pendingPerm = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == 9 && fileCb != null) {
            Uri[] out = null;
            if (result == RESULT_OK && data != null && data.getData() != null) out = new Uri[]{data.getData()};
            fileCb.onReceiveValue(out);
            fileCb = null;
        }
        if (code == 11) paid(result, data);
        if (code == 12 && file != null) {
            if (result == RESULT_OK && data != null && data.getData() != null) try (java.io.OutputStream o = getContentResolver().openOutputStream(data.getData())) { o.write(file); } catch (Exception e) { android.widget.Toast.makeText(this, "Could not save the file", android.widget.Toast.LENGTH_LONG).show(); }
            file = null;
        }
    }

    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
    private volatile byte[] file; // waiting for a place to be saved
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { listening = false; if (sr != null) sr.destroy(); if (tts != null) tts.shutdown(); web.destroy(); super.onDestroy(); }

    /* ---------- live call listening: Android's built-in speech recogniser, restarted after every sentence ---------- */
    private void js(String fn, String arg) {
        runOnUiThread(() -> web.evaluateJavascript("window.RKNativeSR && RKNativeSR." + fn + "(" + arg + ")", null));
    }
    private void beginListening() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { listening = false; js("onError", "'unavailable'"); return; }
        if (sr == null) {
            sr = SpeechRecognizer.createSpeechRecognizer(this);
            sr.setRecognitionListener(new RecognitionListener() {
                public void onReadyForSpeech(Bundle p) { }
                public void onBeginningOfSpeech() { }
                public void onRmsChanged(float db) { js("onLevel", String.valueOf(db)); }
                public void onBufferReceived(byte[] b) { }
                public void onEndOfSpeech() { }
                public void onError(int e) {
                    if (e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) { listening = false; js("onError", "'permission'"); return; }
                    restart(e == SpeechRecognizer.ERROR_RECOGNIZER_BUSY ? 600 : 150);
                }
                public void onResults(Bundle r) { send(r, true); restart(50); }
                public void onPartialResults(Bundle r) { send(r, false); }
                public void onEvent(int t, Bundle p) { }
            });
        }
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, srLang);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L);
        try { sr.startListening(i); } catch (Exception ex) { restart(800); }
    }
    private void send(Bundle r, boolean fin) {
        java.util.ArrayList<String> m = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (m != null && !m.isEmpty() && m.get(0) != null && !m.get(0).isEmpty()) js("onResult", JSONObject.quote(m.get(0)) + "," + fin);
    }
    private void restart(long ms) {
        if (!listening) return;
        web.postDelayed(() -> { if (listening) beginListening(); }, ms);
    }

    /* A page of ours, from inside the app. Anything else is not our host and gets no answer: there is no internet permission. */
    static WebResourceResponse asset(android.content.Context c, Uri u) {
        if (!HOST.equals(u.getHost())) return null;
        String p = u.getPath();
        if (p == null || p.equals("/") || p.isEmpty()) p = "/index.html";
        try {
            InputStream in = c.getAssets().open("www" + p);
            Map<String, String> h = new HashMap<>();
            h.put("Cache-Control", "no-cache");
            return new WebResourceResponse(mime(p), "utf-8", 200, "OK", h, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), null);
        }
    }

    private static String mime(String p) {
        String l = p.toLowerCase(Locale.ROOT);
        if (l.endsWith(".html")) return "text/html";
        if (l.endsWith(".js")) return "application/javascript";
        if (l.endsWith(".css")) return "text/css";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".json") || l.endsWith(".webmanifest")) return "application/json";
        if (l.endsWith(".wasm")) return "application/wasm";
        if (l.endsWith(".woff2")) return "font/woff2";
        if (l.endsWith(".jpg")) return "image/jpeg";
        return "application/octet-stream";
    }

    /* Text-to-speech bridge: Android WebView has no speechSynthesis, so the app speaks through this. */
    public class Native {
        @JavascriptInterface public boolean ready() { return ttsReady; }
        @JavascriptInterface public String take() { return takeArrived(); }
        @JavascriptInterface public void pay(String link) { runOnUiThread(() -> payWith(link)); }
        /* a WebView has no downloads: Android asks the person where the file should go */
        @JavascriptInterface public void save(String name, String type, String b64) {
            file = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
            runOnUiThread(() -> { try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name), 12); } catch (Exception e) { file = null; } });
        }
        @JavascriptInterface public double now() { return steadyNow(MainActivity.this); }
        @JavascriptInterface public String remote() { return MainActivity.this.remote(); }
        @JavascriptInterface public void speak(String text, String lang, float rate, float pitch, boolean flush) {
            if (!ttsReady) return;
            Locale loc = lang != null && lang.startsWith("hi") ? new Locale("hi", "IN") : new Locale("en", "IN");
            if (tts.isLanguageAvailable(loc) < TextToSpeech.LANG_AVAILABLE) loc = Locale.ENGLISH;
            tts.setLanguage(loc);
            tts.setSpeechRate(rate);
            tts.setPitch(pitch);
            tts.speak(text, flush ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, "rk" + System.nanoTime());
        }
        @JavascriptInterface public void stop() { if (ttsReady) tts.stop(); }
        // Family Mandate: is a phone or VoIP call in progress? AudioManager.getMode needs no extra permission.
        @JavascriptInterface public boolean inCall() {
            android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
            int m = am == null ? 0 : am.getMode();
            return m == android.media.AudioManager.MODE_IN_CALL || m == android.media.AudioManager.MODE_IN_COMMUNICATION;
        }
        @JavascriptInterface public boolean speaking() { return ttsReady && tts.isSpeaking(); }
        // KinShield Guard: which of its three switches are on. Empty in the ordinary build, which does not contain it.
        @JavascriptInterface public String guardStatus() { return Guard.status(MainActivity.this); }
        @JavascriptInterface public void guardSetup(String which) { runOnUiThread(() -> Guard.setup(MainActivity.this, which)); }
        @JavascriptInterface public void guardHear(String text) { runOnUiThread(() -> Guard.hear(text)); }
        @JavascriptInterface public void startListening(String lang) {
            runOnUiThread(() -> {
                srLang = lang != null && lang.startsWith("hi") ? "hi-IN" : "en-IN";
                listening = true;
                if (has(Manifest.permission.RECORD_AUDIO)) beginListening();
                else requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 8);
            });
        }
        @JavascriptInterface public void stopListening() {
            runOnUiThread(() -> { listening = false; if (sr != null) { sr.cancel(); } });
        }
    }
}
