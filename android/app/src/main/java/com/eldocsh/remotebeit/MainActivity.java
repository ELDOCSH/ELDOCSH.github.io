package com.eldocsh.remotebeit;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.IOException;
import java.util.Collections;

public class MainActivity extends Activity {
  // Reserved by Google for in-app pages; served from the APK, never from the network.
  private static final String ORIGIN = "https://appassets.androidplatform.net";
  private WebView web;
  private PermissionRequest waiting;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    web = new WebView(this) {
      @Override public InputConnection onCreateInputConnection(EditorInfo info) {
        InputConnection c = super.onCreateInputConnection(info);
        info.imeOptions |= EditorInfo.IME_FLAG_NO_FULLSCREEN | EditorInfo.IME_FLAG_NO_EXTRACT_UI;
        return c;
      }
    };
    web.setBackgroundColor(Color.rgb(16, 25, 28));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setTextZoom(100);
    web.addJavascriptInterface(new Bridge(), "Native");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        if (!"appassets.androidplatform.net".equals(r.getUrl().getHost())) return null;
        String name = r.getUrl().getLastPathSegment();
        try {
          String type = name.endsWith(".js") ? "text/javascript" : name.endsWith(".html") ? "text/html" : "application/octet-stream";
          return new WebResourceResponse(type, "utf-8", getAssets().open(name));
        } catch (IOException | NullPointerException e) {
          return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), null);
        }
      }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onPermissionRequest(PermissionRequest r) {
        runOnUiThread(() -> {
          String[] camera = {PermissionRequest.RESOURCE_VIDEO_CAPTURE};
          if (!r.getOrigin().toString().startsWith(ORIGIN) || r.getResources().length != 1 || !camera[0].equals(r.getResources()[0])) { r.deny(); return; }
          if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) r.grant(camera);
          else { waiting = r; requestPermissions(new String[] {Manifest.permission.CAMERA}, 1); }
        });
      }
    });
    FrameLayout root = new FrameLayout(this);
    root.setBackgroundColor(Color.rgb(16, 25, 28));
    root.addView(web);
    setContentView(root);
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      root.setOnApplyWindowInsetsListener((v, in) -> {
        Insets i = in.getInsets(WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
        v.setPadding(i.left, i.top, i.right, i.bottom);
        return WindowInsets.CONSUMED;
      });
    }
    web.loadUrl(ORIGIN + "/index.html");
  }

  class Bridge {
    @JavascriptInterface public String name() { return Build.MANUFACTURER + " " + Build.MODEL; }
  }

  @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
    if (waiting == null) return;
    if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) waiting.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
    else waiting.deny();
    waiting = null;
  }

  @Override public void onWindowFocusChanged(boolean focus) {
    super.onWindowFocusChanged(focus);
    if (!focus) return;
    if (Build.VERSION.SDK_INT >= 30) {
      WindowInsetsController c = getWindow().getInsetsController();
      if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
    } else {
      getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN);
    }
  }

  @SuppressWarnings("deprecation")
  @Override public void onBackPressed() {
    web.evaluateJavascript("window.back&&back()", v -> { if (!"true".equals(v)) finish(); });
  }

  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
