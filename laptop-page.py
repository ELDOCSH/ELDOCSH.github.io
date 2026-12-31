"""Packs client/ into one HTML file that a laptop can open in Chrome or Edge without installing anything."""
import base64, re, sys
r = lambda f: open('client/' + f, encoding='utf-8').read()
b = lambda f: base64.b64encode(open('client/' + f, 'rb').read()).decode()
css = re.sub(r'url\((font-\w+\.woff2)\)', lambda m: f'url(data:font/woff2;base64,{b(m[1])})', r('style.css'))
h = r('index.html')
h = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>', '''<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';font-src data:;img-src data: blob:;media-src blob: mediastream:;connect-src wss:;worker-src blob:">''', h)
h = h.replace('<link rel="stylesheet" href="style.css">', '<style>' + css + '</style>')
h = re.sub(r'<script src="([\w.]+)"></script>', lambda m: '' if m[1] == 'jsQR.js' else '<script>' + r(m[1]).replace('</script', '<\\/script') + '</script>', h)
assert 'src="' not in re.sub(r'<script>.*?</script>', '', h, flags=re.S)
open(sys.argv[1], 'w', encoding='utf-8').write(h)
