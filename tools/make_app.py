import sys
src,dst=sys.argv[1],sys.argv[2]
s=open(src).read()
def rep(a,b):
    global s
    assert a in s,a[:70]; s=s.replace(a,b)
i=s.index('/* ---------- Guardar ---------- */'); j=s.index('showCfg();render();')
s=s[:i]+r'''/* ---------- Guardar ---------- */
function fileOf(it){return new File([it.out],it.outName,{type:it.kind==='img'?'image/jpeg':(it.out.type||'video/mp4')})}
function download(it){const a=document.createElement('a');a.href=it.outUrl;a.download=it.outName;document.body.appendChild(a);a.click();a.remove()}
async function share(list){
  const fs=list.map(fileOf);
  if(navigator.canShare&&navigator.canShare({files:fs})){
    try{await navigator.share({files:fs});return true}catch(e){if(e&&e.name==='AbortError')return false}
  }
  toast('Este navegador no deja compartir. Usa «Descargar».');return false;
}
$('saveAll').addEventListener('click',()=>share(items.filter(i=>i.out)));
$('dlAll').addEventListener('click',async()=>{for(const it of items.filter(i=>i.out)){download(it);await new Promise(r=>setTimeout(r,600))}toast('Guardados en la carpeta Descargas.')});
'''+s[j:]
rep("let tries=0;const getDl=()=>{if(window.claude&&claude.use)claude.use('downloads').then(d=>{dl=d}).catch(()=>{});else if(++tries<40)setTimeout(getDl,250)};getDl();\n","")
rep('''acts=`<div class="acts"><button class="btn sm" data-save="${it.id}">Guardar</button></div>`;''',
    '''acts=`<div class="acts"><button class="btn sm" data-save="${it.id}">Compartir / Guardar</button><button class="btn ghost sm" data-dl="${it.id}">Descargar</button></div>`;''')
rep("if(s)saveOne(items.find(x=>x.id==s.dataset.save));",
    "if(s){const it=items.find(x=>x.id==s.dataset.save);if(it)share([it])}\n  const g=e.target.closest('[data-dl]');if(g){const it=items.find(x=>x.id==g.dataset.dl);if(it){download(it);toast('Guardado en la carpeta Descargas.')}}")
rep('<button class="btn ghost sm" id="saveAll">Guardar todo</button>','<button class="btn ghost sm" id="saveAll">Compartir todo</button><button class="btn ghost sm" id="dlAll">Descargar todo</button>')
rep("$('saveAll').hidden=fin.length<2;","$('saveAll').hidden=$('dlAll').hidden=fin.length<2;")
rep("toast('Listo. Pulsa «Guardar» en cada archivo.')","toast('Listo. Pulsa «Compartir / Guardar» o «Descargar».')")
i=s.index('      <p style="margin:0">Pulsa <b>Guardar</b>'); j=s.index('      <p style="margin:0">Los vídeos se guardan en MP4.')
s=s[:i]+'''      <ol>
        <li><b>Compartir / Guardar:</b> abre el menú del móvil. Elige <b>WhatsApp</b> para enviarlo directamente, o <b>Guardar imagen</b> / <b>Guardar en el dispositivo</b> para tenerlo en la Galería.</li>
        <li><b>Descargar:</b> lo guarda en la carpeta <b>Descargas</b> (en iPhone, en <b>Archivos → Descargas</b>). Los archivos se llaman <b>reducida_</b> + el nombre original.</li>
      </ol>
'''+s[j:]
s=s.replace('dl=null,','')
s=s.replace('Versión 7 · ','').replace('Versión 7','')
# relative icon for header remains inline svg; add manifest links
rep('<meta name="theme-color" content="#121416">','<meta name="theme-color" content="#121416">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon-180.png">')
open(dst,'w').write(s)
