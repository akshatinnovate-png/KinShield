package in.kinshield.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;

/* The screen in front of the payment app. It draws what Guard decided and carries the answer back; it decides nothing itself. */
public class GuardActivity extends Activity {
    private static GuardActivity up;
    private WebView web;
    private String v = "";

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        v = String.valueOf(getIntent().getStringExtra("v"));
        web = new WebView(this);
        web.setBackgroundColor(v.contains("\"act\":\"stop\"") ? 0xFFB92612 : 0xFFFFBF1F); // the right colour before the page has loaded
        web.setFilterTouchesWhenObscured(true);
        if (Build.VERSION.SDK_INT >= 31) getWindow().setHideOverlayWindows(true);
        web.setFitsSystemWindows(true);
        setContentView(web);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.addJavascriptInterface(new Bridge(), "GuardNative");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) { return MainActivity.asset(GuardActivity.this, r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) { return true; }
        });
        web.loadUrl("https://" + MainActivity.HOST + "/guard.html#show");
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); v = String.valueOf(i.getStringExtra("v")); web.evaluateJavascript("KG.show()", null); }
    @Override protected void onStart() { super.onStart(); up = this; }
    @Override protected void onStop() { super.onStop(); if (up == this) up = null; finish(); } // opening the payment app again asks Guard again
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
    @Override public void onBackPressed() { home(); } // back must not lead into the payment app
    private void home() { startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); finish(); }

    /* Something changed while the screen is up: the call ended, or a relative answered */
    static void update(JSONObject now) {
        if (up == null || now == null) return;
        if ("quiet".equals(now.optString("act"))) { up.finish(); return; }
        try { now.put("app", new JSONObject(up.v).optString("app")); } catch (Exception ignored) { }
        up.v = now.toString(); up.web.evaluateJavascript("KG.show()", null);
    }
    private void act(String a) {
        try {
            JSONObject was = new JSONObject(v);
            if ("home".equals(a)) { home(); return; }
            if ("call".equals(a)) { JSONObject c = was.optJSONObject("checker"); startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + (c == null ? "1930" : "+" + c.optString("phone").replaceAll("\\D", ""))))); return; }
            if (Guard.me == null) { finish(); return; } // Guard was switched off meanwhile
            Guard.me.ask(a, new JSONObject().put("app", was.optString("app")), r -> {
                if (r.has("open")) try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(r.optString("open")))); } catch (Exception ignored) { }
                update(r.optJSONObject("view"));
            });
        } catch (Exception ignored) { }
    }
    private class Bridge {
        @JavascriptInterface public String view() { return v; }
        @JavascriptInterface public double now() { return MainActivity.steadyNow(GuardActivity.this); }
        @JavascriptInterface public void act(String a) { runOnUiThread(() -> GuardActivity.this.act(a)); }
    }
}
