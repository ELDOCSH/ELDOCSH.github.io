'use strict';
/* Mouse and keyboard through Win32 SendInput. INPUT is 40 bytes on 64-bit Windows. */
const EXT = new Set([0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2C, 0x2D, 0x2E, 0x5B, 0x5C, 0x5D, 0x6F, 0x90, 0xA3, 0xA5]);
const mouse = (flags, x = 0, y = 0, data = 0) => { const b = Buffer.alloc(40); b.writeInt32LE(x, 8); b.writeInt32LE(y, 12); b.writeInt32LE(data, 16); b.writeUInt32LE(flags, 20); return b; };
const kbd = (vk, scan, flags) => { const b = Buffer.alloc(40); b.writeUInt32LE(1, 0); b.writeUInt16LE(vk, 8); b.writeUInt16LE(scan, 10); b.writeUInt32LE(flags, 12); return b; };
const num = (v, a, b) => { v = Number(v); if (!Number.isFinite(v)) throw new TypeError('number'); return Math.min(b, Math.max(a, v)); };

function win32() {
  const koffi = require('koffi'), u = koffi.load('user32.dll');
  const SendInput = u.func('uint32_t __stdcall SendInput(uint32_t n, void *p, int size)');
  const metric = u.func('int __stdcall GetSystemMetrics(int i)'), scan = u.func('uint32_t __stdcall MapVirtualKeyW(uint32_t c, uint32_t t)');
  const Point = koffi.struct({ x: 'int32_t', y: 'int32_t' }), at = u.func('__stdcall', 'WindowFromPoint', 'void*', [Point]), up = u.func('void* __stdcall GetParent(void* w)'), cls = u.func('int __stdcall GetClassNameW(void* w, void* buf, int n)');
  const files = (x, y) => { let w = at({ x, y }); for (let i = 0; w && i < 6; i++, w = up(w)) { const b = Buffer.alloc(128), n = cls(w, b, 64); const c = b.toString('utf16le', 0, n * 2); files.seen.push(c); if (c === 'SHELLDLL_DefView') return true; } return false; }; files.seen = [];   // the desktop or a folder's contents
  return { files, send: list => SendInput(list.length, Buffer.concat(list), 40), metric, scan: vk => scan(vk, 0) };
}
/* rect() gives the shared monitor in physical pixels */
function create(rect, os = win32()) {
  const keys = new Set(), buttons = new Set();
  const key = (vk, down) => { down ? keys.add(vk) : keys.delete(vk); os.send([kbd(vk, os.scan(vk) & 0xFFFF, (down ? 0 : 2) | (EXT.has(vk) ? 1 : 0))]); };
  const button = (b, down) => {
    down ? buttons.add(b) : buttons.delete(b);
    if (b !== 1 && os.metric(23)) b = 2 - b;              // left-handed mouse setting
    os.send([mouse([[2, 4], [0x20, 0x40], [8, 0x10]][b][down ? 0 : 1])]);
  };
  let opened = 0;
  const move = m => {
    const r = rect(), x = r.x + Math.round(num(m.x, 0, 1) * (r.width - 1)), y = r.y + Math.round(num(m.y, 0, 1) * (r.height - 1));
    const L = os.metric(76), T = os.metric(77), W = os.metric(78) || 1, H = os.metric(79) || 1;
    os.send([mouse(0x0001 | 0x4000 | 0x8000, Math.floor(((x - L) * 65536 + 32768) / W), Math.floor(((y - T) * 65536 + 32768) / H))]); return [x, y];
  };
  const text = s => {
    const out = [];
    for (const u of String(s).slice(0, 5000).replace(/\r\n/g, '\n').split('')) {
      if (u === '\n' || u === '\t') { const v = u === '\n' ? 13 : 9; out.push(kbd(v, os.scan(v), 0), kbd(v, os.scan(v), 2)); }
      else out.push(kbd(0, u.charCodeAt(0), 4), kbd(0, u.charCodeAt(0), 6));
    }
    if (out.length) os.send(out);
  };
  return m => {
    try {
      if (m.t === 'm') move(m);
      else if (m.t === 'r') os.send([mouse(1, Math.trunc(num(m.dx, -4000, 4000)), Math.trunc(num(m.dy, -4000, 4000)))]);
      else if (m.t === 'b') { if ('x' in m) move(m); if ([0, 1, 2].includes(m.b)) button(m.b, !!m.d); }
      else if (m.t === 'tap') {         // like a phone: one touch opens, also where Windows wants a double click
        const [x, y] = move(m), once = () => { button(0, true); button(0, false); }, f = os.files?.(x, y);
        if (f && Date.now() - opened < 700) return; once(); if (f) { opened = Date.now(); once(); }
      }
      else if (m.t === 'w') { const dx = Math.trunc(num(m.dx, -2400, 2400)), dy = Math.trunc(num(m.dy, -2400, 2400)); if (dy) os.send([mouse(0x800, 0, 0, -dy)]); if (dx) os.send([mouse(0x1000, 0, 0, dx)]); }
      else if (m.t === 'k') { if (Number.isInteger(m.c) && m.c > 0 && m.c < 255) key(m.c, !!m.d); }
      else if (m.t === 'x') text(m.s);
      else if (m.t === 'up') { for (const k of [...keys]) key(k, false); for (const b of [...buttons]) button(b, false); }  // nothing stays stuck
    } catch (e) { if (!(e instanceof TypeError)) throw e; }
  };
}
module.exports = { create, win32 };
