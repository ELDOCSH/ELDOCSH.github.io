'use strict';
/* The plainest way Windows has to read the screen (GDI), for computers where the modern ways refuse.
   Runs in its own thread so that it never holds up the mouse, and hands over only the rows that changed. */
const { parentPort, workerData } = require('worker_threads'), koffi = require(workerData.koffi);     // the caller knows where the library is, also after an update
const u = koffi.load('user32.dll'), g = koffi.load('gdi32.dll');
const GetDC = u.func('void* __stdcall GetDC(void* w)'), ReleaseDC = u.func('int __stdcall ReleaseDC(void* w, void* dc)');
const MemDC = g.func('void* __stdcall CreateCompatibleDC(void* dc)'), Section = g.func('void* __stdcall CreateDIBSection(void* dc, void* info, uint32_t use, _Out_ void** bits, void* s, uint32_t o)'), Select = g.func('void* __stdcall SelectObject(void* dc, void* o)');
const Blt = g.func('int __stdcall BitBlt(void* d, int x, int y, int w, int h, void* s, int sx, int sy, uint32_t op)'), Flush = g.func('int __stdcall GdiFlush()');
const DeleteObject = g.func('int __stdcall DeleteObject(void* o)'), DeleteDC = g.func('int __stdcall DeleteDC(void* dc)');
const Copy = koffi.load('kernel32.dll').func('void __stdcall RtlMoveMemory(void* to, void* from, size_t n)');     // Electron forbids looking at Windows' memory in place
const BAND = 16;
let usual = 0, rect = workerData.rect, free = 2, last = null, lastAt = 0, dc, mem, bmp, old, live = null, bitsAt = null, size = '', n = 0, spent = 0, sent = 0, t1 = Date.now();
function setup() {
  close(); const { width: w, height: h } = rect; dc = GetDC(null); mem = MemDC(dc);
  const info = Buffer.alloc(44); info.writeUInt32LE(40, 0); info.writeInt32LE(w, 4); info.writeInt32LE(-h, 8); info.writeUInt16LE(1, 12); info.writeUInt16LE(32, 14);
  const bits = [null]; bmp = Section(dc, info, 0, bits, null, 0); if (!bmp) throw new Error('CreateDIBSection'); old = Select(mem, bmp); bitsAt = bits[0]; live = Buffer.allocUnsafeSlow(w * h * 4); size = w + 'x' + h; last = null;
}
function close() { if (!mem) return; live = null; Select(mem, old); DeleteObject(bmp); DeleteDC(mem); ReleaseDC(null, dc); mem = null; }
function tick() {
  const t0 = Date.now(); let wait = 15;
  if (free > 0) try {
    if (!mem || size !== rect.width + 'x' + rect.height) setup();
    const { width: w, height: h } = rect, row = w * 4;
    if (!Blt(mem, 0, 0, w, h, dc, rect.x, rect.y, 0x40CC0020)) throw new Error('BitBlt'); Flush(); Copy(live, bitsAt, live.length);
    let top = 0, bottom = h;
    if (last) {
      const same = y => live.compare(last, y * row, Math.min(h, y + BAND) * row, y * row, Math.min(h, y + BAND) * row) === 0;
      while (top < h && same(top)) top += BAND;
      if (top < h) { let y = Math.floor((h - 1) / BAND) * BAND; while (y > top && same(y)) y -= BAND; bottom = Math.min(h, y + BAND); }
    } else last = Buffer.allocUnsafeSlow(live.length);
    let jump = false; if (top < h && n) {        // did most of the screen turn into something else, beyond what always moves?
      let c = 0; for (let y = top; y < bottom; y += 32) for (let x = (y >> 5 & 1) * 16; x < w; x += 32) { const i = y * row + x * 4; if (live.readUInt32LE(i) !== last.readUInt32LE(i)) c++; }
      c /= Math.ceil(w / 32) * Math.ceil(h / 32); jump = c > .3 && c - usual > .2; usual += (c - usual) * .08;
    }
    if (top < h) live.copy(last, top * row, top * row, bottom * row);
    if (top < h || t0 - lastAt > 1000) {
      if (top >= h) { top = 0; bottom = BAND; }
      const b = Buffer.allocUnsafeSlow((bottom - top) * row); last.copy(b, 0, top * row, bottom * row); lastAt = t0; free--; sent++; parentPort.postMessage({ w, h, y: top, b, jump }, [b.buffer]);
    }
    n++; spent += Date.now() - t0; if (t0 - t1 > 10000) { parentPort.postMessage({ note: `reader ${n} looks ${sent} sent, ${Math.round(spent / n)} ms each` }); n = spent = sent = 0; t1 = t0; }
  } catch (e) { close(); parentPort.postMessage({ err: e.message }); wait = 500; }
  setTimeout(tick, Math.max(2, wait - (Date.now() - t0)));
}
parentPort.on('message', m => { if (m === 'next') free++; else if (m === 'stop') { close(); process.exit(0); } else rect = m; });
tick();
