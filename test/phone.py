"""Runs the real Android app on an emulator and drives its page over the WebView debug port."""
import base64, json, os, re, subprocess, time, urllib.request
import websocket
sh = lambda *a: subprocess.run(["adb", *a], capture_output=True, text=True, timeout=90).stdout
os.makedirs("shots", exist_ok=True)
def shot(n): open(f"shots/{n}.png", "wb").write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True).stdout)
PK = "com.eldocsh.remotebeit"
print(sh("install", "-r", "android/app/build/outputs/apk/debug/app-debug.apk")); sh("logcat", "-c")
sh("shell", "am", "start", "-W", "-n", PK + "/.MainActivity"); time.sleep(8)
pid = sh("shell", "pidof", PK).strip(); assert pid, "app is not running"
sh("forward", "tcp:9333", f"localabstract:webview_devtools_remote_{pid}")
page = json.load(urllib.request.urlopen("http://127.0.0.1:9333/json"))[0]; print("page", page["url"])
def dial():
    pid = sh("shell", "pidof", PK).strip(); assert pid, "app died: " + sh("logcat", "-d", "-b", "crash")[-3000:]
    sh("forward", "tcp:9333", f"localabstract:webview_devtools_remote_{pid}")
    return websocket.create_connection(json.load(urllib.request.urlopen("http://127.0.0.1:9333/json"))[0]["webSocketDebuggerUrl"], suppress_origin=True, timeout=60)
ws = dial(); n = 0
def js(e):
    global n; n += 1
    ws.send(json.dumps({"id": n, "method": "Runtime.evaluate", "params": {"expression": e, "awaitPromise": True, "returnByValue": True, "userGesture": True}}))
    while True:
        r = json.loads(ws.recv())
        if r.get("id") == n:
            assert "exceptionDetails" not in r["result"], r["result"]["exceptionDetails"]
            return r["result"]["result"].get("value")
def ok(c, t): print("ok  " if c else "FAIL", t); assert c, t
want = json.load(open("updates/latest.json"))["version"]; t = time.time()
print("PHONE starts as", js("VERSION"))
while time.time() - t < 90:
    try:
        if js("typeof VERSION==='undefined'?'':VERSION") == want: break
    except (websocket.WebSocketException, OSError) as e: print("PHONE lost the page:", e, "FATAL" in sh("logcat", "-d", "-b", "crash")); time.sleep(3); ws = dial()
    time.sleep(2)
print("PHONE log", [l for l in sh("logcat", "-d").splitlines() if "RemoteElBeit" in l or "remotebeit" in l and " E " in l][-12:], js("VERSION+' '+location.href+' home '+!$('home').hidden+' '+typeof updated"), sh("shell", "run-as", PK, "ls", "files"))
ok(js("VERSION") == want, "phone app updated itself to " + want); time.sleep(3)
ok(js("typeof RTCPeerConnection==='function'&&isSecureContext&&!!crypto.subtle"), "WebRTC and encryption available")
ok(js("document.fonts.load('700 20px Alexandria','كمبيوتر').then(f=>f.length>0&&getComputedStyle($('home')).backgroundColor==='rgb(255, 181, 49)')"), "design and typeface load")
ok(js("!!Native&&!desktop"), "phone mode: " + js("Native.name()")); shot("phone-home")
js("Native.clipSet('hello')"); time.sleep(1); ok(js("Native.clipGet()") is None, "own copy is not echoed")
data = base64.b64encode(b"x" * 1000).decode()
ok(js(f"(()=>{{const i=Native.fileOpen('photo.jpg',1000);return !!i&&Native.fileWrite(i,'{data}')&&Native.fileEnd(i,true)}})()"), "file saved")
ok("photo.jpg" in sh("shell", "ls", "/sdcard/Download"), "file is in Downloads")
ok(js("(()=>{const i=Native.fileOpen('gone.txt',5);return Native.fileEnd(i,false)===false})()") and "gone" not in sh("shell", "ls", "-a", "/sdcard/Download"), "cancelled file removed")
js("Native.wake(JSON.stringify(['aa:bb:cc:dd:ee:ff']))"); time.sleep(2)
ok("wake" not in sh("logcat", "-d", "-s", "RemoteElBeit"), "wake packet sent")
ok(js("new Promise(r=>{const s=new Signal('rb1/test/'+rand(9),()=>null,()=>{},on=>{if(on){s.close();r(true)}});setTimeout(()=>r(false),25000)})"), "relay reachable from the app")
ip = js("Native.ip()"); print("ip", ip); ok(ip.count(".") == 3, "knows its own address")
ok(js("realIp('a=candidate:1 1 udp 2113 ab-c.local 5000 typ host')").split()[4] == ip, "real address replaces the hidden one")
js("$('uname').value='Tester';$('upass').value='meet-" + os.environ["RB_MEET"] + "';$('login').requestSubmit()")
t = time.time()
while time.time() - t < 500 and not js("pcs().some(p=>near.has(p.pc))"): time.sleep(1)
print("MEET found", js("pcs().map(p=>p.name).join()"), int(time.time() - t), "s", js("finder?finder.count():0"), "relays"); shot("phone-found"); js("document.querySelector('.set').click()"); t = time.time(); seen = ""
while time.time() - t < 420 and not js("live&&video.videoWidth>0"):
    s = js("note.textContent+' | relays '+(signal?signal.count():0)+' | '+(pc?pc.connectionState:'-')")
    if s != seen: print("link", int(time.time() - t), s); seen = s
    time.sleep(1)
met = js("live&&video.videoWidth>0"); print("MEET", "PASS" if met else "NO", int(time.time() - t), "s", js("video.videoWidth+'x'+video.videoHeight+' '+$('ping').textContent")); time.sleep(4); js("if(!$('guide').hidden)$('gok').click()"); time.sleep(1); shot("phone-live")
time.sleep(6); print("MEET size", js("video.videoWidth+'x'+video.videoHeight")); print("MEET codec", js("(async()=>{let o='';const s=await pc.getStats();s.forEach(r=>{if(r.type==='inbound-rtp'&&r.kind==='video')o=(s.get(r.codecId)||{}).mimeType+' '+r.decoderImplementation+' '+r.framesPerSecond+' fps'});return o})()"))
js("$('finger').click()"); time.sleep(1); shot("phone-finger"); js("$('finger').click();$('turn').click()"); time.sleep(3); js("$('kbd').click()"); time.sleep(3); shot("phone-typing"); print("typing", js("[typing,scale>=plainScale,innerHeight]+''")); js("$('towin').click()"); time.sleep(3); shot("phone-winkeys"); js("winKb(false);set.kb='phone'"); time.sleep(1); ok(js("innerWidth>innerHeight"), "turns sideways"); shot("phone-wide"); js("$('turn').click()"); time.sleep(2)
js("if(!$('guide').hidden)$('gok').click();leave()"); time.sleep(1)
js("(()=>{const c=document.createElement('canvas');c.width=1280;c.height=720;c.getContext('2d').fillRect(0,0,1280,720);home=()=>{};$('home').hidden=true;$('room').hidden=false;video.srcObject=c.captureStream(5);live=true;guide()})()")
time.sleep(2); shot("phone-guide"); js("$('gok').click()"); time.sleep(1); shot("phone-room")
x, y, d = js("(()=>{const r=$('kbd').getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2,devicePixelRatio])})()") and json.loads(js("(()=>{const r=$('kbd').getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2,devicePixelRatio])})()"))
g = json.loads(js("(()=>{const r=stage.getBoundingClientRect();return JSON.stringify([r.left+60,r.top+60])})()"))
sh("shell", "input", "swipe", *[str(int(v * d)) for v in (g[0], g[1], g[0] + 90, g[1] + 40)], "60")   # a tap right after a fast swipe must still count
sh("shell", "input", "tap", str(int(x * d)), str(int(y * d))); time.sleep(4); print("focus", js("document.activeElement.id+' '+document.hasFocus()+' '+$('room').className+' '+innerHeight")); shot("phone-keyboard")
ok(js("!!$('keys').offsetWidth"), "key row shows"); ok("mInputShown=true" in sh("shell", "dumpsys", "input_method"), "phone keyboard opens"); h = js("innerHeight"); print("height with keyboard", h)
js("live=false;typer.blur()"); time.sleep(1); js("$('file').click()"); time.sleep(4); top = sh("shell", "dumpsys", "activity", "activities"); m = re.search(r"topResumedActivity.*", top); print(m and m.group(0)); ok(m and PK not in m.group(0), "file chooser opens"); shot("phone-files")
sh("shell", "input", "keyevent", "4"); time.sleep(2)
js("document.querySelector('#scan').click()"); time.sleep(3); shot("phone-camera-permission"); ok("permissioncontroller" in sh("shell", "dumpsys", "activity", "activities").split("topResumedActivity")[1][:200], "asks for the camera")
ok("FATAL EXCEPTION" not in sh("logcat", "-d"), "no crash"); print("PHONE PASS")
