package com.eldocsh.remotebeit;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;

public class MainActivity extends Activity {
  // Reserved by Google for in-app pages; served from the APK, never from the network.
  private static final String ORIGIN = "https://appassets.androidplatform.net";
  private WebView web;
  private Updater updater;
  private PermissionRequest waiting;
  private ValueCallback<Uri[]> choosing;
  private ClipboardManager clips;
  private long clipSeen;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    updater = new Updater(this);
    web = new WebView(this) {
      @Override public InputConnection onCreateInputConnection(EditorInfo info) {
        InputConnection c = super.onCreateInputConnection(info);
        info.imeOptions |= EditorInfo.IME_FLAG_NO_FULLSCREEN | EditorInfo.IME_FLAG_NO_EXTRACT_UI;
        return c;
      }
    };
    web.setBackgroundColor(Color.rgb(30, 13, 36));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(true); // files picked with the system chooser
    s.setTextZoom(100);
    web.addJavascriptInterface(new Bridge(), "Native");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        if (!"appassets.androidplatform.net".equals(r.getUrl().getHost())) return null;
        String name = r.getUrl().getLastPathSegment();
        try {
          String type = name.endsWith(".js") ? "text/javascript" : name.endsWith(".html") ? "text/html" : name.endsWith(".css") ? "text/css" : name.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
          return new WebResourceResponse(type, "utf-8", updater.open(name));
        } catch (IOException | NullPointerException e) {
          return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), null);
        }
      }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    });
    clips = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
    clips.addPrimaryClipChangedListener(() -> { if (hasWindowFocus()) web.evaluateJavascript("window.clipChanged&&clipChanged()", null); });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public Bitmap getDefaultVideoPoster() { return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888); }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (choosing != null) choosing.onReceiveValue(null);
        choosing = cb;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try { startActivityForResult(i, 2); } catch (ActivityNotFoundException e) { choosing = null; return false; }
        return true;
      }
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
    root.setBackgroundColor(Color.rgb(30, 13, 36));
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
    private final Map<String, Download> open = new ConcurrentHashMap<>();

    /** The page is up and running, so this version may stay; now look for a newer one. */
    @JavascriptInterface public void fine() {
      updater.fine();
      updater.check(v -> runOnUiThread(() -> web.evaluateJavascript("window.updated&&updated()", null)));
    }

    @JavascriptInterface public void reload() { runOnUiThread(() -> { updater.use(); web.loadUrl(ORIGIN + "/index.html"); }); }

    @JavascriptInterface public String name() { return Build.MANUFACTURER + " " + Build.MODEL; }

    /** This phone's own address on the Wi-Fi, or empty when it is not on one. */
    @JavascriptInterface public String ip() {
      try {
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
          if (!n.isUp() || n.isLoopback() || !(n.getName().startsWith("wlan") || n.getName().startsWith("eth"))) continue;
          for (InetAddress a : Collections.list(n.getInetAddresses())) if (a instanceof Inet4Address && a.isSiteLocalAddress()) return a.getHostAddress();
        }
      } catch (SocketException | RuntimeException ignored) { }
      return "";
    }

    @JavascriptInterface public void land(boolean on) {
      runOnUiThread(() -> setRequestedOrientation(on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_FULL_USER));
    }

    @JavascriptInterface public void dim(boolean on) {
      runOnUiThread(() -> {
        WindowManager.LayoutParams p = getWindow().getAttributes();
        p.screenBrightness = on ? 0.01f : WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
        getWindow().setAttributes(p);
      });
    }

    /** New text on the clipboard, or null. Checking the timestamp first avoids needless "pasted" notices. */
    @JavascriptInterface public String clipGet() {
      try {
        ClipDescription d = clips.getPrimaryClipDescription();
        if (d == null || d.getTimestamp() == clipSeen) return null;
        clipSeen = d.getTimestamp();
        if (d.getExtras() != null && d.getExtras().getBoolean("android.content.extra.IS_SENSITIVE")) return null;
        if (!d.hasMimeType("text/*")) return null;
        ClipData c = clips.getPrimaryClip();
        CharSequence t = c == null || c.getItemCount() == 0 ? null : c.getItemAt(0).getText();
        return t == null ? null : t.toString();
      } catch (RuntimeException e) { return null; }
    }

    @JavascriptInterface public void clipSet(String s) {
      runOnUiThread(() -> {
        try {
          clips.setPrimaryClip(ClipData.newPlainText("ريموت البيت", s));
          ClipDescription d = clips.getPrimaryClipDescription();
          if (d != null) clipSeen = d.getTimestamp();
        } catch (RuntimeException ignored) { }
      });
    }

    @JavascriptInterface public String fileOpen(String name, double size) {
      Download d = new Download();
      try {
        String safe = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").replaceAll("^\\.+", "_");
        if (safe.isEmpty()) safe = "file";
        if (Build.VERSION.SDK_INT >= 29) {
          ContentValues v = new ContentValues();
          v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
          int dot = safe.lastIndexOf('.');
          String mime = dot < 0 ? null : MimeTypeMap.getSingleton().getMimeTypeFromExtension(safe.substring(dot + 1).toLowerCase(Locale.ROOT));
          v.put(MediaStore.Downloads.MIME_TYPE, mime == null ? "application/octet-stream" : mime);
          v.put(MediaStore.Downloads.IS_PENDING, 1);
          d.uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
          d.out = getContentResolver().openOutputStream(d.uri);
        } else {
          File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
          if (dir == null || dir.getUsableSpace() < size) return null;
          d.file = new File(dir, safe);
          d.out = new FileOutputStream(d.file);
        }
      } catch (IOException | RuntimeException e) { return null; }
      String id = UUID.randomUUID().toString();
      open.put(id, d);
      return id;
    }

    @JavascriptInterface public boolean fileWrite(String id, String b64) {
      Download d = open.get(id);
      if (d == null) return false;
      try { d.out.write(Base64.decode(b64, Base64.DEFAULT)); return true; } catch (IOException | RuntimeException e) { return false; }
    }

    @JavascriptInterface public boolean fileEnd(String id, boolean ok) {
      Download d = open.remove(id);
      if (d == null) return false;
      try { d.out.close(); } catch (IOException e) { ok = false; }
      try {
        if (d.uri != null) {
          if (ok) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.IS_PENDING, 0);
            getContentResolver().update(d.uri, v, null, null);
          } else getContentResolver().delete(d.uri, null, null);
        } else if (!ok) d.file.delete();
      } catch (RuntimeException e) { return false; }
      return ok;
    }

    /** Wake-on-LAN: 6 bytes of FF, then the network card's address 16 times, to everyone on this Wi-Fi. */
    @JavascriptInterface public void wake(String json) {
      new Thread(() -> {
        try (DatagramSocket socket = new DatagramSocket()) {
          socket.setBroadcast(true);
          List<InetAddress> to = new ArrayList<>();
          to.add(InetAddress.getByName("255.255.255.255"));
          for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!n.isUp() || n.isLoopback()) continue;
            for (InterfaceAddress a : n.getInterfaceAddresses()) if (a.getBroadcast() != null) to.add(a.getBroadcast());
          }
          JSONArray macs = new JSONArray(json);
          for (int round = 0; round < 3; round++) {
            for (int i = 0; i < Math.min(6, macs.length()); i++) {
              String[] hex = macs.getString(i).split(":");
              if (hex.length != 6) continue;
              byte[] b = new byte[102];
              Arrays.fill(b, 0, 6, (byte) 0xFF);
              for (int k = 6; k < 102; k++) b[k] = (byte) Integer.parseInt(hex[k % 6], 16);
              for (InetAddress a : to) for (int port : new int[] {9, 7}) {
                try { socket.send(new DatagramPacket(b, b.length, a, port)); } catch (IOException ignored) { }
              }
            }
            Thread.sleep(400);
          }
        } catch (Exception e) { Log.w("RemoteElBeit", "wake", e); }
      }).start();
    }
  }

  @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
    if (waiting == null) return;
    if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) waiting.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
    else waiting.deny();
    waiting = null;
  }

  private static class Download { Uri uri; File file; OutputStream out; }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    super.onActivityResult(code, result, data);
    if (code != 2 || choosing == null) return;
    Uri[] picked = null;
    if (result == RESULT_OK && data != null) {
      ClipData c = data.getClipData();
      if (c != null) { picked = new Uri[c.getItemCount()]; for (int i = 0; i < picked.length; i++) picked[i] = c.getItemAt(i).getUri(); }
      else if (data.getData() != null) picked = new Uri[] {data.getData()};
    }
    choosing.onReceiveValue(picked);
    choosing = null;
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
