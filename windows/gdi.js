'use strict';
/* The plainest way Windows has to read the screen (GDI), for computers where the modern ways refuse.
   Runs in its own thread so that it never holds up the mouse. */
const { parentPort, workerData } = require('worker_threads'), koffi = require('koffi');
const u = koffi.load('user32.dll'), g = koffi.load('gdi32.dll');
const GetDC = u.func('void* __stdcall GetDC(void* w)'), ReleaseDC = u.func('int __stdcall ReleaseDC(void* w, void* dc)');
const MemDC = g.func('void* __stdcall CreateCompatibleDC(void* dc)'), Bitmap = g.func('void* __stdcall CreateCompatibleBitmap(void* dc, int w, int h)'), Select = g.func('void* __stdcall SelectObject(void* dc, void* o)');
const Blt = g.func('int __stdcall BitBlt(void* d, int x, int y, int w, int h, void* s, int sx, int sy, uint32_t op)'), Bits = g.func('int __stdcall GetDIBits(void* dc, void* bmp, uint32_t from, uint32_t lines, void* out, void* info, uint32_t use)');
const DeleteObject = g.func('int __stdcall DeleteObject(void* o)'), DeleteDC = g.func('int __stdcall DeleteDC(void* dc)');
let rect = workerData, ready = true, last = null, lastAt = 0, dc, mem, bmp, old, size = '', info;
function setup() {
  close(); const { width: w, height: h } = rect; dc = GetDC(null); mem = MemDC(dc); bmp = Bitmap(dc, w, h); old = Select(mem, bmp); size = w + 'x' + h;
  info = Buffer.alloc(44); info.writeUInt32LE(40, 0); info.writeInt32LE(w, 4); info.writeInt32LE(-h, 8); info.writeUInt16LE(1, 12); info.writeUInt16LE(32, 14);
}
function close() { if (!mem) return; Select(mem, old); DeleteObject(bmp); DeleteDC(mem); ReleaseDC(null, dc); mem = null; }
function tick() {
  const t0 = Date.now(); let wait = 16;
  if (ready) try {
    if (!mem || size !== rect.width + 'x' + rect.height) setup();
    const { width: w, height: h } = rect;
    if (!Blt(mem, 0, 0, w, h, dc, rect.x, rect.y, 0x40CC0020)) throw new Error('BitBlt');
    const b = Buffer.allocUnsafeSlow(w * h * 4); Select(mem, old); const n = Bits(mem, bmp, 0, h, b, info, 0); Select(mem, bmp); if (n !== h) throw new Error('GetDIBits');
    if (!last || last.length !== b.length || t0 - lastAt > 1000 || Buffer.compare(last, b)) { last = b; lastAt = t0; ready = false; parentPort.postMessage({ w, h, b }); }
  } catch (e) { close(); parentPort.postMessage({ err: e.message }); wait = 500; }
  setTimeout(tick, Math.max(4, wait - (Date.now() - t0)));
}
parentPort.on('message', m => { if (m === 'next') ready = true; else if (m === 'stop') { close(); process.exit(0); } else rect = m; });
tick();
