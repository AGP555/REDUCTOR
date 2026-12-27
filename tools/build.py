"""Uso: python3 tools/build.py CODIGO  -> genera docs/ con la app cifrada."""
import sys,os,json,base64,shutil
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
code=sys.argv[1]; root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out=os.path.join(root,'docs'); os.makedirs(out,exist_ok=True)
app=open(os.path.join(root,'src','app.html'),encoding='utf-8').read()
for k,f in (('<!--ERRORS_JS-->','errors.js'),('<!--DOCS_HTML-->','docs.html'),('<!--DOCS_JS-->','docs.js'),('/*BIG_JS*/','big.js'),('/*CROSS_JS*/','cross.js'),('/*VIEW_JS*/','view.js'),('<!--FOLDER_JS-->','folder.js'),('/*IOSGUIDE*/','iosguide.js')):
    assert k in app; app=app.replace(k,open(os.path.join(root,'src','parts',f),encoding='utf-8').read())
import datetime
ver=base64.urlsafe_b64encode(os.urandom(6)).decode()
stamp=(datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)+datetime.timedelta(hours=1)).strftime('%d/%m/%Y %H:%M')
app=app.replace('__APPVER__',ver).replace('__STAMP__',stamp)
app=app.encode()
sp=os.path.join(root,'tools','salt.txt')
if not os.path.exists(sp): open(sp,'w').write(base64.b64encode(os.urandom(16)).decode())
salt=base64.b64decode(open(sp).read().strip()); iv=os.urandom(12); ITER=600000  # sal fija: al actualizar no se vuelve a pedir el código; ITER=600000
key=PBKDF2HMAC(algorithm=hashes.SHA256(),length=32,salt=salt,iterations=ITER).derive(code.encode())
ct=AESGCM(key).encrypt(iv,app,None)
b=lambda x:base64.b64encode(x).decode()
shell=open(os.path.join(root,'src','shell.html')).read().replace('/*IOSGUIDE*/',open(os.path.join(root,'src','parts','iosguide.js'),encoding='utf-8').read())
shell=shell.replace('__PAYLOAD__',json.dumps({'s':b(salt),'i':b(iv),'n':ITER,'c':b(ct)}))
open(os.path.join(out,'index.html'),'w').write(shell)
shutil.copytree(os.path.join(root,'src','static'),out,dirs_exist_ok=True)
sw=open(os.path.join(root,'src','sw.js')).read().replace('__VER__',ver)
open(os.path.join(out,'sw.js'),'w').write(sw)
open(os.path.join(out,'.nojekyll'),'w').write('')
json.dump({'v':ver,'stamp':stamp},open(os.path.join(out,'version.json'),'w'))
print('ok',len(shell))
