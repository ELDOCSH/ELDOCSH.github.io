'use strict';
/* A full Windows keyboard drawn over the picture. Each entry: label, key code, width, Arabic letter. */
const WKB = [
  [['Esc', 27], ...Array.from({ length: 12 }, (_, i) => ['F' + (i + 1), 112 + i]), ['PrtSc', 44, 1.2], ['Del', 46, 1.2]],
  [['`', 192, 1, 'ذ'], ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(n => ['' + n, 48 + n]), ['-', 189], ['=', 187], ['⌫', 8, 2.4]],
  [['Tab', 9, 1.5], ...[...'qwertyuiop'].map((c, i) => [c, c.toUpperCase().charCodeAt(0), 1, 'ضصثقفغعهخح'[i]]), ['[', 219, 1, 'ج'], [']', 221, 1, 'د'], ['\\', 220, 1.9]],
  [['Caps', 20, 1.8], ...[...'asdfghjkl'].map((c, i) => [c, c.toUpperCase().charCodeAt(0), 1, 'شسيبلاتنم'[i]]), [';', 186, 1, 'ك'], ["'", 222, 1, 'ط'], ['Enter', 13, 2.6]],
  [['Shift', 'm16', 2.3], ...[...'zxcvbnm'].map((c, i) => [c, c.toUpperCase().charCodeAt(0), 1, ['ئ', 'ء', 'ؤ', 'ر', 'لا', 'ى', 'ة'][i]]), [',', 188, 1, 'و'], ['.', 190, 1, 'ز'], ['/', 191, 1, 'ظ'], ['Home', 36, 1.35], ['↑', 38], ['End', 35, 1.35]],
  [['Ctrl', 'm17', 1.4], ['Win', 'm91', 1.3], ['Alt', 'm18', 1.3], ['', 32, 4.4], ['ع/En', 'lang', 1.4], ['كيبورد الموبايل', 'phone', 2], ['▾', 'close', 1.2], ['←', 37], ['↓', 40], ['→', 39]],
];
