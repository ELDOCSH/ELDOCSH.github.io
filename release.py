"""python3 release.py 1.7.1 [check]: packs windows/ and client/ into a signed update in updates/."""
import base64, glob, gzip, hashlib, json, os, sys
from cryptography.hazmat.primitives import hashes, serialization as S
from cryptography.hazmat.primitives.asymmetric import ec
K = '/home/claude/keys/updates.pem'
if not os.path.exists(K):
    fd = os.open(K, os.O_WRONLY | os.O_CREAT, 0o600); os.write(fd, ec.generate_private_key(ec.SECP256R1()).private_bytes(S.Encoding.PEM, S.PrivateFormat.PKCS8, S.NoEncryption())); os.close(fd)
key = S.load_pem_private_key(open(K, 'rb').read(), None); pub = base64.b64encode(key.public_key().public_bytes(S.Encoding.DER, S.PublicFormat.SubjectPublicKeyInfo)).decode()
if sys.argv[1] == 'key': print(pub); sys.exit()
v = sys.argv[1]; files = {}; OUT = sys.argv[2] if len(sys.argv) > 2 else 'staged'     # tested there first, then copied to updates/
for p in glob.glob('windows/*.js') + ['windows/host.html', 'windows/icon.png', 'windows/package.json'] + glob.glob('client/*'):
    n = p[8:] if p.startswith('windows/') else p
    if n == 'boot.js': continue
    b = open(p, 'rb').read()
    if n == 'client/version.js': b = f"const VERSION = '{v}';\n".encode()
    files[n] = base64.b64encode(b).decode()
data = gzip.compress(json.dumps({'files': files}).encode(), 9, mtime=0)
m = json.dumps({'version': v, 'shell': {'windows': 1, 'android': 1}, 'sha256': hashlib.sha256(data).hexdigest()}).encode()
os.makedirs(OUT, exist_ok=True)
for f in glob.glob(OUT + '/*'): os.remove(f)
open(f'{OUT}/update-{v}.gz', 'wb').write(data); open(OUT + '/latest.json', 'wb').write(m); open(OUT + '/latest.sig', 'w').write(base64.b64encode(key.sign(m, ec.ECDSA(hashes.SHA256()))).decode())
print(v, len(files), 'files', len(data) // 1024, 'KB')
