package com.eldocsh.remotebeit;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import android.util.Log;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.Iterator;
import java.util.function.Consumer;
import java.util.zip.GZIPInputStream;
import org.json.JSONObject;

/** Fetches newer signed pages for the app. A version that never reports that it started is dropped. */
class Updater {
  private static final int SHELL = 1;
  private static final String HOME = "https://raw.githubusercontent.com/ELDOCSH/ELDOCSH.github.io/remote-elbeit/updates/";
  private static final String KEY = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEMIt9z91MtVcu8LlZ4VPV3xxi9Yy8TrFkUFkaU0LgP+Nd2l3wdPUN08M8IwwhPzb1OaIZTbAWjnx5ZRIgSmGokw==";
  private final Context context;
  private final SharedPreferences prefs;
  private volatile File live;       // null: the pages that came inside the app
  private volatile String version;
  private long lastLook;

  Updater(Context c) {
    context = c.getApplicationContext();
    prefs = context.getSharedPreferences("updates", Context.MODE_PRIVATE);
    if (prefs.getInt("tries", 0) >= 2) prefs.edit().putString("bad", prefs.getString("now", "")).remove("now").putInt("tries", 0).commit();
    version = own();
    use();
  }

  private String own() {
    try { return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName + ".0"; } catch (Exception e) { return "0"; }
  }

  private static long number(String v) {
    long n = 0;
    String[] p = v.split("\\.");
    for (int i = 0; i < 3; i++) n = n * 1000 + (i < p.length ? Long.parseLong(p[i]) : 0);
    return n;
  }

  /** Switches to the newest version on the phone. True when that changed something. */
  boolean use() {
    String now = prefs.getString("now", "");
    if (now.isEmpty() || now.equals(version) || number(now) <= number(own())) return false;
    File dir = new File(context.getFilesDir(), "live-" + now);
    if (!new File(dir, "index.html").exists()) return false;
    prefs.edit().putInt("tries", prefs.getInt("tries", 0) + 1).commit();
    live = dir;
    version = now;
    return true;
  }

  void fine() {
    Log.i("RemoteElBeit", "page is up, version " + version);
    prefs.edit().putInt("tries", 0).apply();
  }

  InputStream open(String name) throws IOException {
    File dir = live;
    if (dir != null) { File f = new File(dir, name); if (f.exists()) return new FileInputStream(f); }
    return context.getAssets().open(name);
  }

  void check(Consumer<String> ready) {
    if (System.currentTimeMillis() - lastLook < 60000) return;
    lastLook = System.currentTimeMillis();
    new Thread(() -> {
      try {
        byte[] text = get("latest.json", 20000);
        Signature s = Signature.getInstance("SHA256withECDSA");
        s.initVerify(KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(Base64.decode(KEY, Base64.DEFAULT))));
        s.update(text);
        if (!s.verify(Base64.decode(get("latest.sig", 1000), Base64.DEFAULT))) throw new SecurityException("bad signature");
        JSONObject m = new JSONObject(new String(text, "UTF-8"));
        String v = m.getString("version");
        Log.i("RemoteElBeit", "running " + version + ", newest " + v);
        if (!v.matches("\\d+\\.\\d+\\.\\d+") || number(v) <= number(version) || v.equals(prefs.getString("bad", "")) || m.getJSONObject("shell").getInt("android") > SHELL) return;
        byte[] data = get("update-" + v + ".gz", 40000000);
        StringBuilder hash = new StringBuilder();
        for (byte b : MessageDigest.getInstance("SHA-256").digest(data)) hash.append(String.format("%02x", b));
        if (!hash.toString().equals(m.getString("sha256"))) throw new SecurityException("damaged");
        JSONObject files = new JSONObject(new String(all(new GZIPInputStream(new ByteArrayInputStream(data)), 64000000), "UTF-8")).getJSONObject("files");
        File tmp = new File(context.getFilesDir(), "incoming"), to = new File(context.getFilesDir(), "live-" + v);
        wipe(tmp);
        tmp.mkdirs();
        for (Iterator<String> i = files.keys(); i.hasNext(); ) {
          String n = i.next();
          if (!n.matches("client/[\\w-]+(\\.[\\w-]+)+")) continue;
          try (OutputStream o = new FileOutputStream(new File(tmp, n.substring(7)))) { o.write(Base64.decode(files.getString(n), Base64.DEFAULT)); }
        }
        wipe(to);
        if (!tmp.renameTo(to)) throw new IOException("rename");
        File[] old = context.getFilesDir().listFiles((d, n) -> n.startsWith("live-") && !n.equals("live-" + v) && !n.equals("live-" + version));
        if (old != null) for (File f : old) wipe(f);
        prefs.edit().putString("now", v).putInt("tries", 0).commit();
        Log.i("RemoteElBeit", "update " + v + " is ready");
        ready.accept(v);
      } catch (Exception e) { Log.w("RemoteElBeit", "update: " + e); }
    }).start();
  }

  private static void wipe(File f) {
    File[] in = f.listFiles();
    if (in != null) for (File x : in) wipe(x);
    f.delete();
  }

  private static byte[] get(String name, int max) throws IOException {
    HttpURLConnection c = (HttpURLConnection) new URL(HOME + name + "?" + System.currentTimeMillis()).openConnection();
    c.setConnectTimeout(15000);
    c.setReadTimeout(60000);
    try (InputStream in = c.getInputStream()) { return all(in, max); } finally { c.disconnect(); }
  }

  private static byte[] all(InputStream in, int max) throws IOException {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    byte[] b = new byte[16384];
    for (int n; (n = in.read(b)) > 0; ) { out.write(b, 0, n); if (out.size() > max) throw new IOException("too big"); }
    return out.toByteArray();
  }
}
