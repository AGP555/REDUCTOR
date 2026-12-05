"""Uso: python3 tools/build.py CODIGO  -> genera docs/ con la app cifrada."""
import sys,os,json,base64,shutil
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
code=sys.argv[1]; root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out=os.path.join(root,'docs'); os.makedirs(out,exist_ok=True)
app=open(os.path.join(root,'src','app.html'),'rb').read()
salt=os.urandom(16); iv=os.urandom(12); ITER=600000
key=PBKDF2HMAC(algorithm=hashes.SHA256(),length=32,salt=salt,iterations=ITER).derive(code.encode())
ct=AESGCM(key).encrypt(iv,app,None)
b=lambda x:base64.b64encode(x).decode()
shell=open(os.path.join(root,'src','shell.html')).read()
shell=shell.replace('__PAYLOAD__',json.dumps({'s':b(salt),'i':b(iv),'n':ITER,'c':b(ct)}))
open(os.path.join(out,'index.html'),'w').write(shell)
for f in os.listdir(os.path.join(root,'src','static')):
    shutil.copy(os.path.join(root,'src','static',f),out)
ver=b(os.urandom(6))
sw=open(os.path.join(root,'src','sw.js')).read().replace('__VER__',ver)
open(os.path.join(out,'sw.js'),'w').write(sw)
open(os.path.join(out,'.nojekyll'),'w').write('')
print('ok',len(shell))
